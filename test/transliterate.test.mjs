import assert from 'node:assert/strict';
import { test } from 'node:test';
import { devanagariToRoman, hasDevanagari } from '../lib/transliterate.js';

const cases = [
  ['मैं घर जा रहा हूँ', 'main ghar ja raha hoon'],
  ['कल मीटिंग है', 'kal meeting hai'],
  ['करना', 'karna'], // medial schwa deletion
  ['समझना', 'samajhna'], // right-to-left deletion
  ['अपना काम', 'apna kaam'],
  ['बहुत', 'bahut'], // word-final schwa
  ['समय', 'samay'],
  ['में', 'mein'],
  ['हैं', 'hain'],
  ['थोड़ा', 'thoda'], // nukta form of ड
  ['ज़रूर', 'zaroor'], // nukta form of ज
  ['अच्छा', 'achha'],
  ['न', 'na'], // single consonant keeps its vowel
  ['मित्र', 'mitra'], // cluster at word end keeps its vowel
];

for (const [input, expected] of cases) {
  test(`${input} -> ${expected}`, () => {
    assert.equal(devanagariToRoman(input), expected);
  });
}

test('leaves Roman text and punctuation alone, converts danda and digits', () => {
  assert.equal(devanagariToRoman('API se error आया। ५ baar'), 'API se error aaya. 5 baar');
});

test('hasDevanagari', () => {
  assert.equal(hasDevanagari('kal meeting hai'), false);
  assert.equal(hasDevanagari('kal मीटिंग'), true);
});
