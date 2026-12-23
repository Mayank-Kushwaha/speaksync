// Minimal client for Groq's OpenAI-compatible transcription endpoint.
// Docs: https://console.groq.com/docs/speech-to-text
// Uses the platform fetch/FormData/Blob, so it runs in Node 20+ and on Vercel
// without an SDK.

export const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';

export const MODELS = {
  accurate: 'whisper-large-v3',
  fast: 'whisper-large-v3-turbo',
};

// Free-tier upload limit per the Groq docs.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

// Default for how long a rate-limit wait may be before giving up. Longer waits
// (e.g. a daily limit) fail fast instead of blocking for an hour. The API
// passes a much smaller value so a serverless function never sleeps long.
const DEFAULT_MAX_WAIT_MS = 60_000;

export class GroqError extends Error {
  constructor(message, status, retryAfterMs) {
    super(message);
    this.name = 'GroqError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelayMs(res, attempt) {
  const seconds = Number(res.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000 * 2 ** attempt;
}

/**
 * Transcribe one audio clip.
 * @param {object} o
 * @param {Blob} o.audio            the recording
 * @param {string} o.filename       name with a supported extension (webm, m4a, wav, ...)
 * @param {string} o.model          a MODELS value
 * @param {string} [o.language]     ISO-639-1 code such as 'en' or 'hi'; omit for auto-detect
 * @param {string} [o.prompt]       style and spelling hint, max 224 tokens
 * @param {string} o.apiKey
 * @param {number} [o.maxRetries]   retries on 429/5xx
 * @param {number} [o.maxWaitMs]    longest rate-limit wait to sit through
 * @param {AbortSignal} [o.signal]  cancels the upstream request
 */
export async function transcribe({
  audio,
  filename,
  model,
  language,
  prompt,
  apiKey,
  fetchImpl = fetch,
  sleep = wait,
  maxRetries = 3,
  maxWaitMs = DEFAULT_MAX_WAIT_MS,
  signal,
}) {
  if (!apiKey) throw new GroqError('GROQ_API_KEY is not set', 0);
  if (audio.size > MAX_FILE_BYTES) {
    throw new GroqError(
      `Audio is ${(audio.size / 1048576).toFixed(1)} MB; the free-tier limit is 25 MB`,
      413
    );
  }

  for (let attempt = 0; ; attempt++) {
    const form = new FormData();
    form.append('file', audio, filename);
    form.append('model', model);
    form.append('response_format', 'verbose_json');
    form.append('temperature', '0');
    if (language) form.append('language', language);
    if (prompt) form.append('prompt', prompt);

    const started = performance.now();
    const res = await fetchImpl(GROQ_TRANSCRIBE_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal,
    });
    const latencyMs = Math.round(performance.now() - started);

    if (res.ok) {
      const data = await res.json();
      return {
        text: (data.text || '').trim(),
        language: data.language ?? null,
        duration: data.duration ?? null,
        // Kept for hallucination filtering later: high no_speech_prob or a low
        // avg_logprob usually marks text invented over silence.
        segments: (data.segments || []).map((s) => ({
          start: s.start,
          end: s.end,
          text: s.text,
          avg_logprob: s.avg_logprob,
          no_speech_prob: s.no_speech_prob,
          compression_ratio: s.compression_ratio,
        })),
        latencyMs,
        remainingRequests: res.headers.get('x-ratelimit-remaining-requests'),
      };
    }

    const retryable = res.status === 429 || res.status >= 500;
    const delay = retryDelayMs(res, attempt);
    if (retryable && attempt < maxRetries && delay <= maxWaitMs) {
      await sleep(delay);
      continue;
    }

    let detail = '';
    try {
      detail = (await res.json())?.error?.message || '';
    } catch {
      /* body was not JSON */
    }
    throw new GroqError(
      `Groq ${res.status}${detail ? `: ${detail}` : ''}`,
      res.status,
      retryable ? delay : undefined
    );
  }
}
