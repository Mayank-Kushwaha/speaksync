import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatClock,
  levelPercent,
  micErrorMessage,
  MIN_SPEECH_MS,
  pickMimeType,
  rmsDb,
  shouldSend,
  SpeechMeter,
} from '../lib/recorder-utils.js';
import { extForMime } from '../lib/audio-types.js';

test('pickMimeType prefers Opus and falls back to MP4 for Safari', () => {
  const chrome = new Set(['audio/webm;codecs=opus', 'audio/webm']);
  const firefox = new Set(['audio/ogg;codecs=opus', 'audio/webm;codecs=opus']);
  const safari = new Set(['audio/mp4', 'audio/mp4;codecs=mp4a.40.2']);
  assert.equal(pickMimeType((t) => chrome.has(t)), 'audio/webm;codecs=opus');
  assert.equal(pickMimeType((t) => firefox.has(t)), 'audio/webm;codecs=opus');
  assert.equal(pickMimeType((t) => safari.has(t)), 'audio/mp4;codecs=mp4a.40.2');
  assert.equal(pickMimeType(() => false), '');
});

test('every recordable format maps to a file type the API accepts', () => {
  for (const t of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']) {
    assert.ok(extForMime(t), t);
  }
});

test('rmsDb: full-scale square wave is 0 dB, half amplitude about -6 dB, silence is -Infinity', () => {
  assert.equal(rmsDb(new Float32Array([1, -1, 1, -1])), 0);
  assert.ok(Math.abs(rmsDb(new Float32Array([0.5, -0.5])) - -6.02) < 0.01);
  assert.equal(rmsDb(new Float32Array(8)), -Infinity);
  assert.equal(rmsDb(new Float32Array()), -Infinity);
});

test('SpeechMeter counts only time above the threshold', () => {
  const m = new SpeechMeter(-48);
  m.add(-60, 100);
  m.add(-30, 200);
  m.add(-47, 50);
  assert.equal(m.measuredMs, 350);
  assert.equal(m.speechMs, 250);
  assert.equal(m.peakDb, -30);
});

test('shouldSend skips silent clips but never drops a clip it could not measure', () => {
  assert.equal(shouldSend({ speechMs: 0, measuredMs: 5000, elapsedMs: 5000 }), false);
  assert.equal(shouldSend({ speechMs: MIN_SPEECH_MS, measuredMs: 5000, elapsedMs: 5000 }), true);
  // Page was hidden most of the time, so the meter has little data.
  assert.equal(shouldSend({ speechMs: 0, measuredMs: 1000, elapsedMs: 10000 }), true);
});

test('levelPercent maps -60..0 dB to 0..100 and clamps', () => {
  assert.equal(levelPercent(-Infinity), 0);
  assert.equal(levelPercent(-60), 0);
  assert.equal(levelPercent(-30), 50);
  assert.equal(levelPercent(6), 100);
});

test('formatClock', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(65_400), '1:05');
  assert.equal(formatClock(300_000), '5:00');
});

test('micErrorMessage explains the common failures', () => {
  assert.match(micErrorMessage(null, false), /HTTPS/);
  assert.match(micErrorMessage({ name: 'NotAllowedError' }), /blocked/);
  assert.match(micErrorMessage({ name: 'NotFoundError' }), /No microphone/);
  assert.match(micErrorMessage({ name: 'NotReadableError' }), /busy/);
});
