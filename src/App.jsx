import { useState } from 'react';
import { useAuth } from './useAuth.js';
import { useTranscripts } from './useTranscripts.js';
import Recorder from './Recorder.jsx';
import TranscriptList from './TranscriptList.jsx';

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export default function App() {
  const auth = useAuth();
  const synced = auth.state === 'signed-in';
  const sync = useTranscripts(synced);
  // Local mode (no sign-in configured): keep this session's results in memory only.
  const [localItems, setLocalItems] = useState([]);

  async function onResult(data) {
    if (synced) {
      await sync.save(data);
      return;
    }
    const item = { id: crypto.randomUUID(), text: data.text, duration_sec: data.durationSec, created_at: new Date().toISOString() };
    setLocalItems((list) => [item, ...list].slice(0, 20));
  }

  return (
    <main className="shell">
      <header className="top">
        <div>
          <h1>SpeakSync</h1>
          <p className="muted">Tap, speak in English, Hindi or Hinglish, tap again.</p>
        </div>
        {auth.state === 'signed-in' && (
          <button type="button" className="small ghost" onClick={auth.signOut}>
            Sign out{auth.login ? ` ${auth.login}` : ''}
          </button>
        )}
      </header>

      {auth.state === 'loading' && <p className="muted center">Checking sign-in…</p>}

      {auth.state === 'signed-out' && (
        <section className="signin">
          <p>Sign in with the GitHub account that owns this app.</p>
          <button type="button" className="github" onClick={auth.signIn}>
            <GitHubIcon /> Sign in with GitHub
          </button>
          <p className="muted">
            Returns to <code>{window.location.origin}/</code>. This exact address must be on the Supabase Redirect URLs
            list, or Supabase sends you to its Site URL instead.
          </p>
        </section>
      )}

      {auth.error && (
        <p role="alert" className="error">
          Sign-in failed: {auth.error}
        </p>
      )}

      {auth.state === 'disabled' && (
        <p className="notice">Local mode: sign-in isn’t configured, so this only works on your own network.</p>
      )}

      {(synced || auth.state === 'disabled') && <Recorder onResult={onResult} />}

      {synced && sync.error && (
        <p role="alert" className="error">
          {sync.error}
        </p>
      )}

      {synced && (
        <TranscriptList items={sync.items} status={sync.status} onCopied={sync.markSeen} onDelete={sync.remove} />
      )}

      {auth.state === 'disabled' && localItems.length > 0 && <TranscriptList items={localItems} title="This session" />}
    </main>
  );
}
