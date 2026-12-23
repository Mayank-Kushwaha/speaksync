// Client for POST /api/transcribe.
export async function transcribeBlob(blob, contentType = blob.type) {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'content-type': contentType || 'application/octet-stream' },
    body: blob,
  });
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
