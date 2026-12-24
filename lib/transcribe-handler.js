// POST /api/transcribe: raw audio in the body, JSON transcript out.
// Shared by the Vercel function (api/transcribe.js) and the Vite dev server.
import { extForMime } from './audio-types.js';
import { authConfig, bearerToken, verifyUser } from './auth.js';
import { cleanTranscript } from './cleanup.js';
import { GroqError, MODELS, transcribe } from './groq.js';
import { buildPrompt, parseVocab } from './prompt.js';

// Vercel rejects request bodies over 4.5 MB. Opus at ~24 kbps fits about 20
// minutes in 4 MB; the recorder caps clips at 5 minutes.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

// Task 1 settled the settings: large-v3 + language=en + Roman prompt was the
// only setting with 100% Roman output, and turbo sometimes translated Hindi
// into English, so there is deliberately no turbo fallback.
const MODEL = MODELS.accurate;
const LANGUAGE = 'en';

// Keep the function short-lived: one quick retry, never a long sleep. On a
// rate limit the client gets 429 + Retry-After and can queue the clip.
const MAX_RETRIES = 1;
const MAX_WAIT_MS = 5000;

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const fail = (status, error, headers) => json(status, { error }, headers);

/**
 * @param {Request} request
 * @param {{ env?: Record<string, string | undefined>, fetchImpl?: typeof fetch }} [deps]
 */
export async function handleTranscribe(request, { env = process.env, fetchImpl = fetch } = {}) {
  if (request.method !== 'POST') return fail(405, 'Use POST.', { allow: 'POST' });

  // Sign-in is checked before the body is read, so strangers can't spend
  // bandwidth or Groq quota. Without Supabase settings the API only runs
  // locally; a deployment would be open to anyone who finds the URL.
  const auth = authConfig(env);
  if (auth.configured) {
    if (!auth.allowed.size) return fail(500, 'The server is missing ALLOWED_GITHUB_IDS.');
    const token = bearerToken(request);
    if (!token) return fail(401, 'Sign in first.');
    const check = await verifyUser(token, auth, fetchImpl);
    if (!check.ok) return fail(check.status, check.error);
  } else if (env.VERCEL) {
    return fail(503, 'Sign-in is not configured, so the API is disabled on deployments.');
  }

  const apiKey = env.GROQ_API_KEY;
  if (!apiKey) return fail(500, 'The server is missing GROQ_API_KEY.');

  const ext = extForMime(request.headers.get('content-type'));
  if (!ext) return fail(415, 'Send audio as the request body with an audio Content-Type (webm, ogg, m4a, mp3, wav or flac).');

  const declared = Number(request.headers.get('content-length'));
  if (declared > MAX_UPLOAD_BYTES) return fail(413, 'The recording is over 4 MB.');

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return fail(413, 'The recording is over 4 MB.');
  if (bytes.byteLength === 0) return fail(400, 'The request body is empty.');

  const started = performance.now();
  let result;
  try {
    result = await transcribe({
      audio: new Blob([bytes], { type: request.headers.get('content-type') }),
      filename: `clip.${ext}`,
      model: MODEL,
      language: LANGUAGE,
      prompt: buildPrompt(parseVocab(env.STT_VOCAB)),
      apiKey,
      fetchImpl,
      maxRetries: MAX_RETRIES,
      maxWaitMs: MAX_WAIT_MS,
      signal: request.signal,
    });
  } catch (err) {
    if (!(err instanceof GroqError)) {
      if (err?.name === 'AbortError') return fail(499, 'The request was cancelled.');
      console.error('transcribe failed:', err);
      return fail(502, 'Could not reach the speech service.');
    }
    if (err.status === 429) {
      const seconds = Math.max(1, Math.ceil((err.retryAfterMs ?? 60_000) / 1000));
      return fail(429, 'The speech service rate limit was reached. Try again shortly.', { 'retry-after': String(seconds) });
    }
    if (err.status === 413) return fail(413, 'The recording is too large for the speech service.');
    // Auth problems are the server's, not the caller's; don't echo Groq's text.
    if (err.status === 401 || err.status === 403) {
      console.error('Groq rejected the API key:', err.message);
      return fail(502, 'The speech service rejected the server configuration.');
    }
    if (err.status === 400) return fail(422, 'The speech service could not read this audio.');
    console.error('Groq error:', err.message);
    return fail(502, 'The speech service failed. Try again.');
  }

  const clean = cleanTranscript(result);
  return json(200, {
    text: clean.text,
    raw: result.text,
    durationSec: result.duration,
    droppedSegments: clean.dropped,
    transliterated: clean.transliterated,
    model: MODEL,
    groqMs: result.latencyMs,
    // Groq's x-ratelimit-remaining-requests: requests left today for this model.
    remainingRequests: result.remainingRequests == null ? null : Number(result.remainingRequests),
    totalMs: Math.round(performance.now() - started),
  });
}
