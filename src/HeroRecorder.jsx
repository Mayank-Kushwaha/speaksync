import { useState } from 'react';
import { ArrowRight, Check, Copy, Desktop, DeviceMobile, GitFork, GithubLogo, Microphone, PencilSimple } from '@phosphor-icons/react';
import { formatWhen } from '../lib/transcripts.js';
import HeroSkeleton from './HeroSkeleton.jsx';
import { LINKS } from './links.js';
import Recorder from './Recorder.jsx';
import { useSpeakSync } from './useSpeakSync.js';
import './app.css';

// Latest transcript, with copy and a local edit. Mirrors the /app card.
export function Latest({ item, onCopied }) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const [forId, setForId] = useState(item.id);
  if (forId !== item.id) {
    // A newer transcript arrived: show it, drop the old edit.
    setForId(item.id);
    setDraft(item.text);
    setEditing(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      onCopied?.(item.id);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; the text stays selectable */
    }
  }

  const phone = /phone|iphone/i.test(item.device || '');
  return (
    <div className={`item latest hrec-latest ${item.fresh ? 'fresh' : ''}`}>
      <div className="hrec-latest-head">
        <span className="tcard-device">
          {phone ? <DeviceMobile size={14} /> : <Desktop size={14} />}
          {item.fresh ? `New from ${item.device || 'another device'}` : 'Latest'}
        </span>
        {item.created_at && <time dateTime={item.created_at}>{formatWhen(item.created_at)}</time>}
      </div>
      {editing ? (
        <textarea
          className="edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={Math.min(8, Math.max(3, Math.ceil(draft.length / 48)))}
          aria-label="Edit before copying"
          autoFocus
        />
      ) : (
        <p className="item-text">{draft}</p>
      )}
      <div className="row">
        <button type="button" className="small" onClick={copy}>
          {copied ? <Check size={16} weight="bold" /> : <Copy size={16} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          className="icon-btn sm"
          onClick={() => setEditing((v) => !v)}
          aria-pressed={editing}
          aria-label={editing ? 'Done editing' : 'Edit before copying'}
          title={editing ? 'Done editing' : 'Edit before copying'}
        >
          {editing ? <Check size={16} /> : <PencilSimple size={16} />}
        </button>
        <a className="hrec-all" href="/app">
          All transcripts <ArrowRight size={14} />
        </a>
      </div>
    </div>
  );
}

function Example() {
  return (
    <div className="item latest hrec-latest is-example">
      <div className="hrec-latest-head">
        <span className="tcard-device">
          <DeviceMobile size={14} /> Example
        </span>
      </div>
      <p className="item-text">Login page ka button mobile par chhota hai, usko thoda bada kar do aur dark mode bhi check karo.</p>
    </div>
  );
}

/** The working recorder in the landing-page hero. */
export default function HeroRecorder() {
  const { auth, synced, ready, sync, outbox, onAudio } = useSpeakSync();
  const latest = synced ? sync.items[0] : null;

  return (
    <div className={`demo hero-rec ${synced ? 'signed-in' : ''}`}>
      {auth.state === 'loading' && <HeroSkeleton />}

      {ready && (
        <>
          <Recorder variant="hero" onAudio={onAudio} />
          {outbox.count > 0 && (
            <p className="hrec-queue" role="status">
              {outbox.count} waiting to send. It goes out automatically when you reconnect.
            </p>
          )}
          {sync.error && (
            <p role="alert" className="hrec-alert">
              {sync.error}
            </p>
          )}
          {latest ? (
            <Latest item={latest} onCopied={sync.markSeen} />
          ) : (
            <div className="hrec-empty">
              {synced && !sync.loaded ? 'Loading your latest transcript.' : 'Your latest transcript appears here, on every signed-in device.'}
            </div>
          )}
        </>
      )}

      {auth.state === 'signed-out' && (
        <div className="hrec-signin">
          <div className="hrec-mic is-idle" aria-hidden="true">
            <Microphone size={32} weight="fill" />
          </div>
          <p className="hrec-signin-title">Sign in to start recording</p>
          <button type="button" className="github" onClick={auth.signIn}>
            <GithubLogo size={20} weight="fill" /> Sign in with GitHub
          </button>
          {auth.error && (
            <p role="alert" className="hrec-alert">
              Sign-in failed: {auth.error}
            </p>
          )}
          <p className="hrec-note">
            This copy is private to its owner.{' '}
            <a href={LINKS.fork} target="_blank" rel="noopener noreferrer">
              <GitFork size={13} /> Fork it
            </a>{' '}
            to run your own, free.
          </p>
          <Example />
        </div>
      )}
    </div>
  );
}


