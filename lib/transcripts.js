// Pure helpers for the synced transcript list.

export const LIST_LIMIT = 30;
export const COLUMNS = 'id,text,duration_sec,device,created_at';

/** Merge rows into a list: unique by id, newest first, capped. */
export function mergeTranscripts(incoming, current, limit = LIST_LIMIT) {
  const byId = new Map();
  for (const row of [...incoming, ...current]) {
    if (row?.id && !byId.has(row.id)) byId.set(row.id, row);
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit);
}

/** Short device label stored with each transcript. */
export function deviceLabel(userAgent = '') {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'iPhone';
  if (/Android/i.test(userAgent)) return 'Android phone';
  if (/Mobi/i.test(userAgent)) return 'phone';
  return 'computer';
}

/** Readable message for Supabase database errors. */
export function dbErrorMessage(error) {
  const code = error?.code;
  // 42P01: Postgres "relation does not exist"; PGRST205: table missing from the API schema cache.
  if (code === '42P01' || code === 'PGRST205') {
    return 'The transcripts table does not exist yet. Run supabase/migrations/001_transcripts.sql in the Supabase SQL Editor.';
  }
  // 42501: permission denied (grants or Row Level Security).
  if (code === '42501') return 'The database refused access. Sign out and in again; if it persists, re-run the migration.';
  return error?.message || 'Database error.';
}

/** "10:41 pm" today, otherwise "24 Dec, 10:41 pm". */
export function formatWhen(iso, now = new Date()) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === now.toDateString()
    ? time
    : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}
