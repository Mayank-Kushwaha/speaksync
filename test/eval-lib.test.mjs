import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROMAN_PROMPT } from '../lib/prompt.js';
import { cacheKey, CONFIGS, parseSampleName, pickWinner, selectConfigs, summarize } from '../scripts/eval-lib.mjs';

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
