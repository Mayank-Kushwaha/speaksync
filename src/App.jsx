import { Coffee, GithubLogo, SignOut } from '@phosphor-icons/react';
import { useSpeakSync } from './useSpeakSync.js';
import Recorder from './Recorder.jsx';
import TranscriptList from './TranscriptList.jsx';
import { LINKS } from './links.js';
import { ThemeToggle } from './theme.jsx';
import './app.css';

export default function App() {
  const { auth, synced, ready, sync, outbox, remaining, localItems, onAudio, autoCopy, setAutoCopyPref, copyNote } =
    useSpeakSync();
  const { markSeen } = sync;

  const status =
    outbox.count > 0 || remaining != null ? (
      <div className="rec-status">
        {outbox.count > 0 && (
          <span className="pill warn" role="status">
            {outbox.count} waiting to send
          </span>
        )}
        {remaining != null && <span className="pill">{remaining} Groq requests left today</span>}
      </div>
    ) : null;

  const autoCopyToggle = (
    <label className="switch" title="New text from another device goes straight to the clipboard">
      <input type="checkbox" checked={autoCopy} onChange={(e) => setAutoCopyPref(e.target.checked)} />
      <span className="switch-track" aria-hidden="true" />
      <span>Auto-copy new text</span>
    </label>
  );

  return (
    <div className="app">
      <header className="app-bar">
        <div className="app-wrap app-bar-inner">
          <a className="brand" href="/">
            <img src="/icon.svg" alt="" width="28" height="28" />
            SpeakSync
          </a>
          <div className="top-actions">
            {synced && auth.login && <span className="who">{auth.login}</span>}
            <ThemeToggle />
            {synced && (
              <button type="button" className="small ghost" onClick={auth.signOut} aria-label="Sign out">
                <SignOut size={16} />
                <span className="hide-sm">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="app-wrap app-main">
        {auth.state === 'loading' && (
          <div className="rec-panel skeleton-panel" aria-label="Loading">
            <span className="sk sk-circle" />
            <div className="rec-main">
              <span className="sk sk-md" />
              <span className="sk" />
            </div>
          </div>
        )}

        {auth.state === 'signed-out' && (
          <section className="signin">
            <img src="/icon.svg" alt="" width="56" height="56" className="signin-icon" />
            <h1>Sign in to SpeakSync</h1>
            <p className="muted">Use the GitHub account that owns this app. Your transcripts sync to every device you sign in on.</p>
            <button type="button" className="github" onClick={auth.signIn}>
              <GithubLogo size={20} weight="fill" /> Sign in with GitHub
            </button>
            <p className="signin-note">
              Returns to <code>{window.location.origin}/app</code>, which must be on the Supabase Redirect URLs list.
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

        {ready && <Recorder onAudio={onAudio} status={status} />}

        {synced && sync.error && (
          <p role="alert" className="error">
            {sync.error}
          </p>
        )}

        {synced && (
          <>
            <TranscriptList
              items={sync.items}
              status={sync.status}
              loaded={sync.loaded}
              onCopied={markSeen}
              onDelete={sync.remove}
              aside={autoCopyToggle}
            />
            {copyNote && (
              <p className="status-line" role="status">
                {copyNote}
              </p>
            )}
            <p className="retention">Transcripts are kept for 7 days, then deleted automatically.</p>
          </>
        )}

        {auth.state === 'disabled' && localItems.length > 0 && <TranscriptList items={localItems} title="This session" />}
      </main>

      <footer className="app-wrap app-foot">
        <a href="/">About SpeakSync</a>
        <a href={LINKS.repo} target="_blank" rel="noopener noreferrer">
          <GithubLogo size={14} /> Source
        </a>
        <a href={LINKS.coffee} target="_blank" rel="noopener noreferrer">
          <Coffee size={14} /> Buy me a coffee
        </a>
      </footer>
    </div>
  );
}
