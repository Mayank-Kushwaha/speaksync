import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GroqError, MAX_FILE_BYTES, MODELS, transcribe } from '../lib/groq.js';

const audio = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const base = { audio, filename: 'clip.webm', model: MODELS.accurate, apiKey: 'test-key' };

test('sends the documented fields and returns trimmed text', async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, init };
    return json(
      {
        text: ' kal meeting hai ',
        language: 'english',
        duration: 2.5,
        segments: [{ start: 0, end: 2.5, text: 'kal meeting hai', avg_logprob: -0.2, no_speech_prob: 0.01, compression_ratio: 1.1, tokens: [1, 2] }],
      },
      200,
      { 'x-ratelimit-remaining-requests': '97' }
    );
  };
  const out = await transcribe({ ...base, language: 'en', prompt: 'hint', fetchImpl });

  assert.equal(seen.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.equal(seen.init.headers.Authorization, 'Bearer test-key');
  const form = seen.init.body;
  assert.equal(form.get('model'), 'whisper-large-v3');
  assert.equal(form.get('language'), 'en');
  assert.equal(form.get('prompt'), 'hint');
  assert.equal(form.get('response_format'), 'verbose_json');
  assert.equal(form.get('temperature'), '0');
  assert.equal(form.get('file').name, 'clip.webm');

  assert.equal(out.text, 'kal meeting hai');
  assert.equal(out.remainingRequests, '97');
  assert.equal(out.segments[0].no_speech_prob, 0.01);
  assert.equal(out.segments[0].tokens, undefined);
});

test('omits language and prompt for auto-detect', async () => {
  let form;
  await transcribe({ ...base, fetchImpl: async (_, init) => ((form = init.body), json({ text: 'ok' })) });
  assert.equal(form.has('language'), false);
  assert.equal(form.has('prompt'), false);
});

test('retries a 429 after the retry-after delay', async () => {
  const waits = [];
  let calls = 0;
  const out = await transcribe({
    ...base,
    fetchImpl: async () => (++calls === 1 ? json({}, 429, { 'retry-after': '2' }) : json({ text: 'ok' })),
    sleep: async (ms) => waits.push(ms),
  });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [2000]);
  assert.equal(out.text, 'ok');
});

test('fails fast on a long rate-limit wait instead of sleeping', async () => {
  let slept = false;
  await assert.rejects(
    transcribe({
      ...base,
      fetchImpl: async () => json({ error: { message: 'Rate limit reached' } }, 429, { 'retry-after': '3600' }),
      sleep: async () => {
        slept = true;
      },
    }),
    (e) => e instanceof GroqError && e.status === 429 && /Rate limit reached/.test(e.message)
  );
  assert.equal(slept, false);
});

test('rejects oversized files and missing keys before calling Groq', async () => {
  const fetchImpl = async () => assert.fail('fetch should not be called');
  await assert.rejects(transcribe({ ...base, audio: { size: MAX_FILE_BYTES + 1 }, fetchImpl }), (e) => e.status === 413);
  await assert.rejects(transcribe({ ...base, apiKey: '', fetchImpl }), /GROQ_API_KEY is not set/);
});
