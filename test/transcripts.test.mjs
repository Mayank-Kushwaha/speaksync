import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dbErrorMessage, deviceLabel, mergeTranscripts } from '../lib/transcripts.js';

const row = (id, minute, extra = {}) => ({ id, text: id, created_at: `2026-12-24T10:${String(minute).padStart(2, '0')}:00Z`, ...extra });

test('mergeTranscripts dedupes by id, keeps the incoming copy and sorts newest first', () => {
  const current = [row('a', 1), row('b', 2)];
  const out = mergeTranscripts([row('b', 2, { fresh: true }), row('c', 3)], current);
  assert.deepEqual(out.map((r) => r.id), ['c', 'b', 'a']);
  assert.equal(out.find((r) => r.id === 'b').fresh, true);
});

test('mergeTranscripts caps the list', () => {
  const many = Array.from({ length: 10 }, (_, i) => row(`r${i}`, i));
  assert.equal(mergeTranscripts(many, [], 3).length, 3);
  assert.deepEqual(mergeTranscripts(many, [], 3).map((r) => r.id), ['r9', 'r8', 'r7']);
});

test('mergeTranscripts ignores rows without an id', () => {
  assert.equal(mergeTranscripts([null, { text: 'x' }], [row('a', 1)]).length, 1);
});

test('deviceLabel', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'iPhone');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari'), 'Android phone');
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140'), 'computer');
});

test('dbErrorMessage points to the migration when the table is missing', () => {
  assert.match(dbErrorMessage({ code: 'PGRST205', message: 'x' }), /001_transcripts\.sql/);
  assert.match(dbErrorMessage({ code: '42P01', message: 'x' }), /001_transcripts\.sql/);
  assert.match(dbErrorMessage({ code: '42501' }), /refused/);
  assert.equal(dbErrorMessage({ message: 'boom' }), 'boom');
});
