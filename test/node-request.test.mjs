import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWebHeaders } from '../lib/node-request.js';

test('skips HTTP/2 pseudo-headers that a web Headers object rejects', () => {
  // What Node reports for a browser request over HTTPS (HTTP/2).
  const h = toWebHeaders({
    ':method': 'POST',
    ':path': '/api/transcribe',
    ':scheme': 'https',
    ':authority': '10.211.64.78:5173',
    'content-type': 'audio/webm;codecs=opus',
    'content-length': '35000',
  });
  assert.equal(h.get('content-type'), 'audio/webm;codecs=opus');
  assert.equal(h.get('content-length'), '35000');
  assert.equal([...h.keys()].some((k) => k.startsWith(':')), false);
});

test('joins repeated headers and drops undefined values', () => {
  const h = toWebHeaders({ accept: ['audio/webm', 'audio/ogg'], 'x-missing': undefined });
  assert.equal(h.get('accept'), 'audio/webm, audio/ogg');
  assert.equal(h.has('x-missing'), false);
});
