import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanTranscript, isHallucinated, removeFillers, tidy } from '../lib/cleanup.js';
import { buildPrompt, estimateTokens, parseVocab, PROMPT_TOKEN_LIMIT, ROMAN_PROMPT } from '../lib/prompt.js';

const seg = (text, extra = {}) => ({ text, avg_logprob: -0.2, no_speech_prob: 0.01, compression_ratio: 1.2, ...extra });

test("Whisper's skip rule: high no-speech probability with low confidence", () => {
  assert.equal(isHallucinated(seg('hello', { no_speech_prob: 0.8, avg_logprob: -1.3 })), true);
  // Either signal alone is not enough.
  assert.equal(isHallucinated(seg('hello', { no_speech_prob: 0.8, avg_logprob: -0.3 })), false);
  assert.equal(isHallucinated(seg('hello', { no_speech_prob: 0.1, avg_logprob: -1.3 })), false);
});

test('repetition loops are dropped', () => {
  assert.equal(isHallucinated(seg('wow wow wow wow', { compression_ratio: 3.1 })), true);
});

test('a doubtful "Thank you." is dropped, a confident one is kept', () => {
  assert.equal(isHallucinated(seg(' Thank you.', { no_speech_prob: 0.45 })), true);
  assert.equal(isHallucinated(seg(' Thank you.', { no_speech_prob: 0.02 })), false);
});

test('cleanTranscript rebuilds text only when segments were dropped', () => {
  const kept = cleanTranscript({ text: 'Fix the bug.', segments: [seg(' Fix the bug.')] });
  assert.deepEqual(kept, { text: 'Fix the bug.', dropped: 0, transliterated: false });

  const out = cleanTranscript({
    text: 'Fix the bug. Thank you.',
    segments: [seg(' Fix the bug.'), seg(' Thank you.', { no_speech_prob: 0.7, avg_logprob: -1.2 })],
  });
  assert.equal(out.text, 'Fix the bug.');
  assert.equal(out.dropped, 1);
});

test('cleanTranscript converts stray Devanagari', () => {
  const out = cleanTranscript({ text: 'Login page का button', segments: [] });
  assert.equal(out.text, 'Login page ka button');
  assert.equal(out.transliterated, true);
});

test('fillers go, real words that contain them stay', () => {
  assert.equal(tidy(removeFillers('Um, is component mein uh useEffect hata do.')), 'Is component mein useEffect hata do.');
  assert.equal(tidy(removeFillers('Humein umbrella chahiye, hmm.')), 'Humein umbrella chahiye.');
});

test('tidy fixes spacing around punctuation and capitalises', () => {
  assert.equal(tidy('  api se error ,phir fix karo .  '), 'Api se error, phir fix karo.');
  assert.equal(tidy('version 2,5 hai'), 'Version 2,5 hai');
});

test('buildPrompt with no terms is exactly the tested prompt', () => {
  assert.equal(buildPrompt(), ROMAN_PROMPT);
});

test('buildPrompt adds new terms, skips duplicates and stays under the Groq limit', () => {
  const p = buildPrompt(parseVocab('SpeakSync, Stashwise, react, SpeakSync'));
  assert.ok(p.endsWith('SpeakSync, Stashwise.'));
  assert.equal(p.match(/SpeakSync/g).length, 1);

  const huge = buildPrompt(Array.from({ length: 200 }, (_, i) => `Term${i}`));
  assert.ok(estimateTokens(huge) <= 200);
  assert.ok(estimateTokens(huge) < PROMPT_TOKEN_LIMIT);
});
