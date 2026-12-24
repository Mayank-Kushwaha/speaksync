import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRetryableStatus, OUTBOX_MAX_AGE_MS, pruneOutbox, retryDelayMs } from '../lib/outbox-utils.js';

test('retries offline, rate limits and temporary server failures only', () => {
  for (const s of [undefined, null, 0, 408, 429, 499, 502, 503, 504]) assert.equal(isRetryableStatus(s), true, String(s));
  for (const s of [400, 401, 403, 413, 415, 422, 500]) assert.equal(isRetryableStatus(s), false, String(s));
});

test('retryDelayMs honours Retry-After, else backs off to a 10-minute cap', () => {
  assert.equal(retryDelayMs(1, 42), 42_000);
  assert.equal(retryDelayMs(1), 15_000);
  assert.equal(retryDelayMs(2), 30_000);
  assert.equal(retryDelayMs(3), 60_000);
  assert.equal(retryDelayMs(20), 600_000);
});

test('pruneOutbox keeps entries oldest first and drops ones past 7 days', () => {
  const now = 10 * OUTBOX_MAX_AGE_MS;
  const { keep, expired } = pruneOutbox(
    [
      { id: 'new', createdAt: now - 1000 },
      { id: 'old', createdAt: now - OUTBOX_MAX_AGE_MS - 1 },
      { id: 'mid', createdAt: now - 60_000 },
    ],
    now
  );
  assert.deepEqual(keep.map((e) => e.id), ['mid', 'new']);
  assert.deepEqual(expired.map((e) => e.id), ['old']);
});
