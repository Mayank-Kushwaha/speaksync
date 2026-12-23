// Converts Node's IncomingMessage headers into a web Headers object.
// Over HTTPS browsers use HTTP/2, which adds pseudo-headers (":method",
// ":path", ...) that a web Headers object rejects, so they are skipped.
export function toWebHeaders(nodeHeaders) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(nodeHeaders)) {
    if (v === undefined || k.startsWith(':')) continue;
    headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  }
  return headers;
}
