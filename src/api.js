import { accessToken } from './supabase.js';

// Client for POST /api/transcribe. Sends the Supabase access token when signed in.
// Errors carry .status (undefined when the request never got a response, i.e.
// offline) and .retryAfterSec, which the outbox uses to decide on a retry.
export async function transcribeBlob(blob, contentType = blob.type) {
  const headers = { 'content-type': contentType || 'application/octet-stream' };
  const token = await accessToken();
  if (token) headers.authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch('/api/transcribe', { method: 'POST', headers, body: blob });
  } catch {
    throw new Error('No connection to the server.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const retry = Number(res.headers.get('retry-after'));
    const base = data.error || `HTTP ${res.status}`;
    const err = new Error(retry ? `${base} Wait ${retry} s.` : base);
    err.status = res.status;
    err.retryAfterSec = retry || undefined;
    throw err;
  }
  return data;
}
