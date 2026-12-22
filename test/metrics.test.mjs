import assert from 'node:assert/strict';
import { test } from 'node:test';
import { charErrors, corpusRate, normalize, rate, romanShare, wordErrors } from '../lib/metrics.js';

test('normalize drops case, punctuation and apostrophes', () => {
  assert.equal(normalize("Hello, World!  It's  done."), 'hello world its done');
});

test('normalize keeps Devanagari letters and matras', () => {
  assert.equal(normalize('नमस्ते!'), 'नमस्ते');
});

test('identical text has no word errors', () => {
  assert.deepEqual(wordErrors('Fix the bug.', 'fix the bug'), { edits: 0, refLen: 3 });
});

test('counts substitutions, deletions and insertions as one edit each', () => {
  assert.equal(wordErrors('fix the bug', 'fix a bug').edits, 1);
  assert.equal(wordErrors('a b c', 'a c').edits, 1);
  assert.equal(wordErrors('a b c', 'a b c d').edits, 1);
});

test('an empty hypothesis misses every reference word', () => {
  assert.deepEqual(wordErrors('kal meeting hai', ''), { edits: 3, refLen: 3 });
});

test('character errors forgive small spelling differences', () => {
  const c = charErrors('hata do', 'hataa do');
  assert.equal(c.edits, 1);
  assert.ok(rate(c) < 0.2);
});

test('rate handles an empty reference', () => {
  assert.equal(rate({ edits: 0, refLen: 0 }), 0);
  assert.equal(rate({ edits: 2, refLen: 0 }), 1);
});

test('corpusRate weights by reference length', () => {
  assert.equal(corpusRate([{ edits: 2, refLen: 10 }, { edits: 0, refLen: 10 }]), 0.1);
});

test('romanShare separates Roman from Devanagari', () => {
  assert.equal(romanShare('kal meeting hai'), 1);
  assert.equal(romanShare('कल मीटिंग'), 0);
  assert.equal(romanShare('ok नम'), 0.5);
  assert.equal(romanShare('123 ...'), null);
});
