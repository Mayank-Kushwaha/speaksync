import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROMAN_PROMPT } from '../lib/prompt.js';
import {
  cacheKey,
  compareToBaseline,
  CONFIGS,
  DEFAULT_CONFIG_IDS,
  parseSampleName,
  pickWinner,
  PRODUCTION_CONFIG_ID,
  selectConfigs,
  summarize,
} from '../scripts/eval-lib.mjs';

test('parseSampleName reads language and volume from the file name', () => {
  assert.deepEqual(parseSampleName('hinglish-quiet-01'), { lang: 'hinglish', volume: 'quiet', group: 'hinglish-quiet' });
  assert.equal(parseSampleName('my-recording').group, 'other');
});

test('cacheKey changes with the setting and is stable for the same input', () => {
  const [a, b] = CONFIGS;
  assert.equal(cacheKey('h', a), cacheKey('h', a));
  assert.notEqual(cacheKey('h', a), cacheKey('h', b));
  assert.notEqual(cacheKey('h', a), cacheKey('other', a));
});

test('selectConfigs rejects unknown setting names', () => {
  assert.equal(selectConfigs('v3/hi').length, 1);
  assert.throws(() => selectConfigs('v3/xx'), /Unknown setting "v3\/xx"/);
});

test('selectConfigs defaults to the prompt comparison, "all" gives every setting', () => {
  assert.deepEqual(selectConfigs().map((c) => c.id), DEFAULT_CONFIG_IDS);
  assert.equal(selectConfigs('all').length, CONFIGS.length);
});

test('the production setting is large-v3 + language=en with the API prompt', () => {
  const prod = CONFIGS.find((c) => c.id === PRODUCTION_CONFIG_ID);
  assert.ok(prod, 'API prompt must match an eval setting');
  assert.equal(prod.model, 'whisper-large-v3');
  assert.equal(prod.language, 'en');
  assert.equal(prod.prompt, ROMAN_PROMPT);
});

const base = { n: 20, errors: 0, wer: 0.083, cer: 0.019, roman: 1 };

test('compareToBaseline passes equal or better results and small wobbles', () => {
  assert.equal(compareToBaseline(base, base).ok, true);
  assert.equal(compareToBaseline({ ...base, wer: 0.07 }, base).ok, true);
  assert.equal(compareToBaseline({ ...base, wer: 0.1 }, base).ok, true); // within 2 points
});

test('compareToBaseline fails on real drops, errors, missing recordings or Devanagari', () => {
  assert.match(compareToBaseline({ ...base, wer: 0.12 }, base).problems.join(), /WER/);
  assert.match(compareToBaseline({ ...base, cer: 0.04 }, base).problems.join(), /CER/);
  assert.match(compareToBaseline({ ...base, errors: 1 }, base).problems.join(), /failed/);
  assert.match(compareToBaseline({ ...base, n: 15 }, base).problems.join(), /15 of 20/);
  assert.match(compareToBaseline({ ...base, roman: 0.6 }, base).problems.join(), /Roman/);
});

const row = (config, edits, roman, extra = {}) => ({
  config,
  wordErr: { edits, refLen: 10 },
  charErr: { edits, refLen: 40 },
  roman,
  latencyMs: 300,
  ...extra,
});

test('pickWinner ignores settings that write Devanagari or had errors', () => {
  const summary = summarize([
    row('roman-ok', 2, 1),
    row('roman-ok', 0, 1),
    row('devanagari', 0, 0),
    row('flaky', 0, 1),
    { config: 'flaky', error: 'Groq 500' },
  ]);
  const byId = Object.fromEntries(summary.map((s) => [s.config, s]));
  assert.equal(byId['roman-ok'].wer, 0.1);
  assert.equal(byId.flaky.errors, 1);
  assert.equal(pickWinner(summary).config, 'roman-ok');
});

test('pickWinner returns null when nothing qualifies', () => {
  assert.equal(pickWinner(summarize([row('devanagari', 0, 0)])), null);
});

test('the Roman prompt stays well under the 224-token Groq limit', () => {
  // Rough guard: English-like text averages over one token per word, so 100
  // words leaves plenty of room.
  assert.ok(ROMAN_PROMPT.split(/\s+/).length <= 100);
});
