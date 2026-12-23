import { useEffect, useState } from 'react';
import { authEnabled, supabase } from './supabase.js';

/** Session state: 'loading' | 'signed-out' | 'signed-in' | 'disabled' (no Supabase settings). */
export function useAuth() {
  const [state, setState] = useState(authEnabled ? 'loading' : 'disabled');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return undefined;

    // A failed GitHub sign-in comes back with ?error_description=... in the URL.
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get('error_description');
    if (oauthError) {
      setError(oauthError);
      window.history.replaceState(null, '', window.location.pathname);
    }

    const apply = (session) => {
      setUser(session?.user ?? null);
      setState(session ? 'signed-in' : 'signed-out');
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function signIn() {
    setError('');
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      // Come back to this exact address (localhost or the phone's LAN URL).
      // It must be on the Redirect URLs list in Supabase.
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (err) setError(err.message);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  const login = user?.user_metadata?.user_name || user?.email || null;
  return { state, login, error, signIn, signOut };
}
