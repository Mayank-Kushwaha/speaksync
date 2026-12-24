import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleTranscribe, MAX_UPLOAD_BYTES } from '../lib/transcribe-handler.js';
import { ROMAN_PROMPT } from '../lib/prompt.js';

const env = { GROQ_API_KEY: 'test-key' };
const audio = new Uint8Array([1, 2, 3, 4]);
const post = (body = audio, headers = { 'content-type': 'audio/webm;codecs=opus' }) =>
  new Request('http://localhost/api/transcribe', { method: 'POST', headers, body });

const groqOk = (body) => async () =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const noFetch = async () => assert.fail('Groq should not be called');

test('only POST is allowed', async () => {
  const res = await handleTranscribe(new Request('http://localhost/api/transcribe'), { env, fetchImpl: noFetch });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
});

test('refuses to run on a Vercel deployment until sign-in exists', async () => {
  const res = await handleTranscribe(post(), { env: { ...env, VERCEL: '1' }, fetchImpl: noFetch });
  assert.equal(res.status, 503);
});

test('reports a missing API key without calling Groq', async () => {
  const res = await handleTranscribe(post(), { env: {}, fetchImpl: noFetch });
  assert.equal(res.status, 500);
});

test('rejects non-audio, empty and oversized bodies', async () => {
  assert.equal((await handleTranscribe(post(audio, { 'content-type': 'text/plain' }), { env, fetchImpl: noFetch })).status, 415);
  assert.equal((await handleTranscribe(post(new Uint8Array()), { env, fetchImpl: noFetch })).status, 400);
  const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
  assert.equal((await handleTranscribe(post(big), { env, fetchImpl: noFetch })).status, 413);
});

test('sends the task 1 settings to Groq and returns cleaned text', async () => {
  let form;
  const fetchImpl = async (url, init) => {
    form = init.body;
    return groqOk({
      text: ' Um, login page ka button chhota hai. Thank you.',
      duration: 4.2,
      segments: [
        { text: ' Um, login page ka button chhota hai.', avg_logprob: -0.2, no_speech_prob: 0.02, compression_ratio: 1.1 },
        { text: ' Thank you.', avg_logprob: -1.4, no_speech_prob: 0.8, compression_ratio: 1.0 },
      ],
    })();
  };
  const res = await handleTranscribe(post(), { env, fetchImpl });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');

  assert.equal(form.get('model'), 'whisper-large-v3');
  assert.equal(form.get('language'), 'en');
  assert.equal(form.get('prompt'), ROMAN_PROMPT);
  assert.equal(form.get('file').name, 'clip.webm');

  const body = await res.json();
  assert.equal(body.text, 'Login page ka button chhota hai.');
  assert.equal(body.droppedSegments, 1);
  assert.equal(body.durationSec, 4.2);
});

test("passes Groq's remaining daily requests through as a number", async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ text: 'ok', segments: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-ratelimit-remaining-requests': '87' },
    });
  const body = await (await handleTranscribe(post(), { env, fetchImpl })).json();
  assert.equal(body.remainingRequests, 87);
});

test('maps .m4a uploads from iPhone to the right file name', async () => {
  let name;
  const fetchImpl = async (_, init) => ((name = init.body.get('file').name), groqOk({ text: 'ok', segments: [] })());
  await handleTranscribe(post(audio, { 'content-type': 'audio/x-m4a' }), { env, fetchImpl });
  assert.equal(name, 'clip.m4a');
});

test('passes a Groq rate limit through as 429 with Retry-After', async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ error: { message: 'Rate limit reached' } }), {
      status: 429,
      headers: { 'retry-after': '42' },
    });
  const res = await handleTranscribe(post(), { env, fetchImpl });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '42');
});

test('hides Groq auth errors from the caller', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ error: { message: 'Invalid API Key gsk_abc' } }), { status: 401 });
  const original = console.error;
  console.error = () => {};
  try {
    const res = await handleTranscribe(post(), { env, fetchImpl });
    assert.equal(res.status, 502);
    assert.doesNotMatch(await res.text(), /gsk_|Invalid API Key/);
  } finally {
    console.error = original;
  }
});
