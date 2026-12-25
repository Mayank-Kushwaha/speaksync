import { useEffect, useState } from 'react';
import { authEnabled, supabase } from './supabase.js';

/** Session state: 'loading' | 'signed-out' | 'signed-in' | 'disabled' (no Supabase settings). */
export function useAuth() {
  const [state, setState] = useState(authEnabled ? 'loading' : 'disabled');
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return undefined;

    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get('error_description');
    const returning = oauthError || params.has('code');

    const apply = (session) => {
      setUser(session?.user ?? null);
      setState(session ? 'signed-in' : 'signed-out');
    };

    // initialize() finishes the GitHub redirect (swaps ?code= for a session)
    // and reports why if that failed, which getSession() does not.
    supabase.auth.initialize().then(async ({ error: initError }) => {
      if (oauthError) setError(oauthError);
      else if (initError) {
        setError(
          /code verifier/i.test(initError.message)
            ? 'Sign-in came back to a different address than it started from. Open the app at the address on the Supabase Redirect URLs list and try again.'
            : initError.message
        );
      }
      // Drop the one-time ?code= so a reload doesn't retry it.
      if (returning) window.history.replaceState(null, '', window.location.pathname);
      const { data } = await supabase.auth.getSession();
      apply(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function signIn() {
    setError('');
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      // Come back to this exact address (localhost or the phone's LAN URL).
      // It must be on the Redirect URLs list in Supabase.
      // Return to the page sign-in started from ("/" hero or "/app").
      options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
    });
    if (err) setError(err.message);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  const login = user?.user_metadata?.user_name || user?.email || null;
  return { state, login, error, signIn, signOut };
}
