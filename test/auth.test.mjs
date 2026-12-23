import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { authConfig, bearerToken, clearAuthCache, githubIdentity, verifyUser } from '../lib/auth.js';
import { handleTranscribe } from '../lib/transcribe-handler.js';

const MY_ID = '103451383';
const env = {
  GROQ_API_KEY: 'test-key',
  VITE_SUPABASE_URL: 'https://abc.supabase.co/',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  ALLOWED_GITHUB_IDS: ` ${MY_ID} `,
};
const cfg = authConfig(env);

const userWith = (githubId, extra = {}) => ({
  id: 'uuid-1',
  user_metadata: { user_name: 'someone' },
  identities: [{ provider: 'github', id: githubId, identity_id: 'x', identity_data: { provider_id: githubId, sub: githubId, user_name: 'login' } }],
  ...extra,
});
const supabaseReturns = (status, body) => async () =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => clearAuthCache());

test('authConfig trims values and parses the allow-list', () => {
  assert.equal(cfg.configured, true);
  assert.equal(cfg.url, 'https://abc.supabase.co');
  assert.deepEqual([...cfg.allowed], [MY_ID]);
  assert.equal(authConfig({}).configured, false);
});

test('bearerToken reads only a well-formed Authorization header', () => {
  const req = (v) => new Request('http://x/', { headers: v ? { authorization: v } : {} });
  assert.equal(bearerToken(req('Bearer abc.def')), 'abc.def');
  assert.equal(bearerToken(req('bearer abc')), 'abc');
  assert.equal(bearerToken(req('Basic abc')), null);
  assert.equal(bearerToken(req()), null);
});

test('githubIdentity uses server-written identities, never user_metadata', () => {
  assert.deepEqual(githubIdentity(userWith(MY_ID)), { id: MY_ID, login: 'login' });
  // A user can edit user_metadata, so claiming my login there must not help.
  const spoof = { user_metadata: { user_name: 'Mayank-Kushwaha', provider_id: MY_ID }, identities: [] };
  assert.equal(githubIdentity(spoof), null);
  assert.equal(githubIdentity(null), null);
});

test('verifyUser calls Supabase with the token and publishable key', async () => {
  let seen;
  const fetchImpl = async (url, init) => ((seen = { url, init }), supabaseReturns(200, userWith(MY_ID))());
  const out = await verifyUser('tok', cfg, fetchImpl);
  assert.equal(out.ok, true);
  assert.equal(out.user.githubId, MY_ID);
  assert.equal(seen.url, 'https://abc.supabase.co/auth/v1/user');
  assert.equal(seen.init.headers.Authorization, 'Bearer tok');
  assert.equal(seen.init.headers.apikey, 'sb_publishable_test');
});

test('verifyUser rejects other GitHub accounts and expired tokens', async () => {
  const other = await verifyUser('tok', cfg, supabaseReturns(200, userWith('999')));
  assert.deepEqual([other.ok, other.status], [false, 403]);
  const expired = await verifyUser('tok2', cfg, supabaseReturns(401, { msg: 'invalid JWT' }));
  assert.deepEqual([expired.ok, expired.status], [false, 401]);
  const down = await verifyUser('tok3', cfg, supabaseReturns(500, {}));
  assert.deepEqual([down.ok, down.status], [false, 502]);
  const offline = await verifyUser('tok4', cfg, async () => {
    throw new TypeError('fetch failed');
  });
  assert.deepEqual([offline.ok, offline.status], [false, 502]);
});

test('an empty allow-list lets no one in', async () => {
  const closed = authConfig({ ...env, ALLOWED_GITHUB_IDS: '' });
  const out = await verifyUser('tok', closed, supabaseReturns(200, userWith(MY_ID)));
  assert.equal(out.ok, false);
});

test('a verified token is cached, failures are not', async () => {
  let calls = 0;
  const ok = async () => (calls++, supabaseReturns(200, userWith(MY_ID))());
  await verifyUser('tok', cfg, ok);
  await verifyUser('tok', cfg, ok);
  assert.equal(calls, 1);

  let failCalls = 0;
  const bad = async () => (failCalls++, supabaseReturns(200, userWith('999'))());
  await verifyUser('other', cfg, bad);
  await verifyUser('other', cfg, bad);
  assert.equal(failCalls, 2);
});

// --- the API with sign-in configured ---

const post = (headers = {}) =>
  new Request('http://localhost/api/transcribe', {
    method: 'POST',
    headers: { 'content-type': 'audio/webm', ...headers },
    body: new Uint8Array([1, 2, 3]),
  });

// Routes Supabase and Groq calls to separate fakes.
const router = (user, groqCalls) => async (url) => {
  if (String(url).includes('/auth/v1/user')) return supabaseReturns(200, user)();
  groqCalls.push(url);
  return supabaseReturns(200, { text: 'ok', segments: [] })();
};

test('the API rejects requests without a token before calling Groq', async () => {
  const groq = [];
  const res = await handleTranscribe(post(), { env, fetchImpl: router(userWith(MY_ID), groq) });
  assert.equal(res.status, 401);
  assert.equal(groq.length, 0);
});

test('the API rejects another GitHub account before calling Groq', async () => {
  const groq = [];
  const res = await handleTranscribe(post({ authorization: 'Bearer t1' }), { env, fetchImpl: router(userWith('999'), groq) });
  assert.equal(res.status, 403);
  assert.equal(groq.length, 0);
});

test('the API transcribes for the allowed account', async () => {
  const groq = [];
  const res = await handleTranscribe(post({ authorization: 'Bearer t2' }), { env, fetchImpl: router(userWith(MY_ID), groq) });
  assert.equal(res.status, 200);
  assert.equal(groq.length, 1);
});

test('sign-in configured without an allow-list is a server error, not open access', async () => {
  const res = await handleTranscribe(post({ authorization: 'Bearer t3' }), {
    env: { ...env, ALLOWED_GITHUB_IDS: '' },
    fetchImpl: router(userWith(MY_ID), []),
  });
  assert.equal(res.status, 500);
});
