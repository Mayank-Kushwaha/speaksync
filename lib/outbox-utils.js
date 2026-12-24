// Rules for the offline outbox: what to retry, when, and for how long.

export const OUTBOX_MAX_ENTRIES = 20;
// Matches the 7-day history: a clip older than that would be deleted anyway.
export const OUTBOX_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Worth retrying later: no response at all (offline), rate limited, or a
 * temporary server failure. Not worth it: bad audio, signed out, not allowed.
 */
export function isRetryableStatus(status) {
  if (status === undefined || status === null || status === 0) return true;
  return status === 408 || status === 429 || status === 499 || status === 502 || status === 503 || status === 504;
}

/** Wait before the next attempt: honour Retry-After, else 15 s doubling to 10 min. */
export function retryDelayMs(attempts, retryAfterSec) {
  if (retryAfterSec > 0) return retryAfterSec * 1000;
  return Math.min(15_000 * 2 ** Math.max(0, attempts - 1), 10 * 60_000);
}

/** Split entries into ones to keep (oldest first) and ones too old to send. */
export function pruneOutbox(entries, now = Date.now()) {
  const sorted = [...entries].sort((a, b) => a.createdAt - b.createdAt);
  const expired = sorted.filter((e) => now - e.createdAt > OUTBOX_MAX_AGE_MS);
  const keep = sorted.filter((e) => now - e.createdAt <= OUTBOX_MAX_AGE_MS);
  return { keep, expired };
}
