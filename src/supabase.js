import { createClient } from '@supabase/supabase-js';

// Both values are public by design (the publishable key only reaches what
// Row Level Security allows). Without them the app runs in local-only mode.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const authEnabled = Boolean(url && key);

export const supabase = authEnabled
  ? createClient(url, key, {
      auth: {
        // PKCE sends a one-time code back instead of tokens in the URL.
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/** Current access token, refreshed by supabase-js when it is close to expiry. */
export async function accessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
