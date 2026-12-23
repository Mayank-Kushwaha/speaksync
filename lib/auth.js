// Server-side sign-in check for the API.
//
// The browser signs in with GitHub through Supabase Auth and sends its access
// token as "Authorization: Bearer <token>". The server asks Supabase who the
// token belongs to (GET /auth/v1/user, the same call supabase-js getUser()
// makes) and lets the request through only if the GitHub account is on the
// ALLOWED_GITHUB_IDS list. The check fails closed: an empty list allows no one.
import { createHash } from 'node:crypto';

const VERIFY_TIMEOUT_MS = 5000;

// A token checked in the last minute is trusted again without another call to
// Supabase, which saves a round trip on every clip. Signing out or a revoked
// token takes effect within this window.
const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 50;
const cache = new Map();

export function authConfig(env) {
  const url = (env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const allowed = new Set(
    String(env.ALLOWED_GITHUB_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return { configured: Boolean(url && key), url, key, allowed };
}

export function bearerToken(request) {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '');
  return m ? m[1] : null;
}

// GitHub's numeric user id, read from the identity Supabase stored at sign-in.
// user_metadata is deliberately not used: users can change it themselves with
// updateUser(), but identities are written only by the auth server.
export function githubIdentity(user) {
  const ident = (user?.identities || []).find((i) => i.provider === 'github');
  if (!ident) return null;
  const data = ident.identity_data || {};
  const id = String(data.provider_id ?? data.sub ?? ident.id ?? '').trim();
  return id ? { id, login: data.user_name || data.preferred_username || null } : null;
}

const tokenKey = (token) => createHash('sha256').update(token).digest('hex');

function remember(key, user) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { user, expires: Date.now() + CACHE_TTL_MS });
}

export function clearAuthCache() {
  cache.clear();
}

/**
 * @returns {Promise<{ ok: true, user: { id: string, githubId: string, login: string | null } }
 *                  | { ok: false, status: 401 | 403 | 502, error: string }>}
 */
export async function verifyUser(token, cfg, fetchImpl = fetch) {
  const key = tokenKey(token);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return { ok: true, user: hit.user };

  let res;
  try {
    res = await fetchImpl(`${cfg.url}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: cfg.key },
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, status: 502, error: 'Could not reach the sign-in service.' };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, status: 401, error: 'Your session has expired. Sign in again.' };
  }
  if (!res.ok) return { ok: false, status: 502, error: 'The sign-in service failed. Try again.' };

  const github = githubIdentity(await res.json().catch(() => null));
  if (!github || !cfg.allowed.has(github.id)) {
    return { ok: false, status: 403, error: 'This GitHub account is not allowed to use SpeakSync.' };
  }

  const user = { githubId: github.id, login: github.login };
  remember(key, user);
  return { ok: true, user };
}
