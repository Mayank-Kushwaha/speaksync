import { useCallback, useEffect, useRef, useState } from 'react';
import { isRetryableStatus } from '../lib/outbox-utils.js';
import { transcribeBlob } from './api.js';
import { useAuth } from './useAuth.js';
import { useOutbox } from './useOutbox.js';
import { useTranscripts } from './useTranscripts.js';
import { Coffee, GithubLogo, SignOut } from '@phosphor-icons/react';
import Recorder from './Recorder.jsx';
import TranscriptList from './TranscriptList.jsx';
import { LINKS } from './links.js';
import { ThemeToggle } from './theme.jsx';
import './app.css';

const AUTO_COPY_KEY = 'speaksync:autocopy';
const TITLE = 'SpeakSync';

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
  const [remaining, setRemaining] = useState(null);
  const [autoCopy, setAutoCopy] = useState(() => localStorage.getItem(AUTO_COPY_KEY) === 'on');
  const [copyNote, setCopyNote] = useState('');
  const { save } = sync;

  const transcribe = useCallback(async (blob, type) => {
    const data = await transcribeBlob(blob, type);
    if (data.remainingRequests != null) setRemaining(data.remainingRequests);
    return data;
  }, []);

  const outbox = useOutbox({
    enabled: synced,
    // Sends one queued entry. If the text was produced but saving failed, the
    // text is queued instead, so the clip isn't transcribed (and billed) twice.
    process: async (entry) => {
      if (entry.kind === 'text') {
        await save(entry);
        return;
      }
      const data = await transcribe(entry.blob, entry.type);
      if (!data.text) return;
      try {
        await save(data);
      } catch (err) {
        if (!isRetryableStatus(err.status)) throw err;
        await outbox.add({ kind: 'text', text: data.text, durationSec: data.durationSec });
      }
    },
    onDropped: (msg) => setCopyNote(`A queued clip was dropped: ${msg}`),
  });

  /** Recorder callback: returns a message to show, or nothing. */
  async function onAudio(blob, type) {
    let data;
    try {
      data = await transcribe(blob, type);
    } catch (err) {
      if (synced && isRetryableStatus(err.status)) {
        await outbox.add({ kind: 'audio', blob, type: type || blob.type });
        return `${err.message} The clip is saved and will be sent automatically.`;
      }
      throw err;
    }
    if (!data.text) return 'No words were recognised in that clip.';

    if (!synced) {
      const item = { id: crypto.randomUUID(), text: data.text, duration_sec: data.durationSec, created_at: new Date().toISOString() };
      setLocalItems((list) => [item, ...list].slice(0, 20));
      return null;
    }
    try {
      await save(data);
    } catch (err) {
      if (!isRetryableStatus(err.status)) throw err;
      await outbox.add({ kind: 'text', text: data.text, durationSec: data.durationSec });
      return 'Transcribed, but the sync service is unreachable. It will sync automatically.';
    }
    return null;
  }

  // Tab title shows how many transcripts arrived from other devices and
  // haven't been copied yet, so a background tab on the PC signals new text.
  const freshCount = sync.items.filter((i) => i.fresh).length;
  useEffect(() => {
    document.title = freshCount ? `(${freshCount}) New · ${TITLE}` : TITLE;
  }, [freshCount]);

  // Auto-copy: put new text from another device on the clipboard. Browsers
  // only allow that while the tab is focused, so wait for focus if needed.
  const newest = sync.items[0];
  const autoCopied = useRef(null);
  const { markSeen } = sync;
  useEffect(() => {
    if (!autoCopy || !newest?.fresh || autoCopied.current === newest.id) return undefined;
    const copy = () => {
      autoCopied.current = newest.id;
      navigator.clipboard
        .writeText(newest.text)
        .then(() => {
          markSeen(newest.id);
          setCopyNote('New text copied to the clipboard.');
        })
        .catch(() => setCopyNote('Auto-copy was blocked by the browser. Click Copy instead.'));
    };
    if (document.hasFocus()) {
      copy();
      return undefined;
    }
    window.addEventListener('focus', copy, { once: true });
    return () => window.removeEventListener('focus', copy);
  }, [autoCopy, newest, markSeen]);

  function setAutoCopyPref(on) {
    setAutoCopy(on);
    localStorage.setItem(AUTO_COPY_KEY, on ? 'on' : 'off');
  }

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

  const ready = synced || auth.state === 'disabled';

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
              <GitHubIcon /> Sign in with GitHub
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
