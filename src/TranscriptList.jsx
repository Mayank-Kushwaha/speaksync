import { useState } from 'react';
import { formatWhen } from '../lib/transcripts.js';

function TranscriptItem({ item, latest, onCopied, onDelete }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  // Edits stay on this device and only change what gets copied.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const edited = draft !== item.text;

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

  async function del() {
    setBusy(true);
    try {
      await onDelete(item.id);
    } catch {
      setBusy(false);
    }
  }

  return (
    <li className={`item ${latest ? 'latest' : ''} ${item.fresh ? 'fresh' : ''}`}>
      {item.fresh && <span className="badge">New from {item.device || 'another device'}</span>}
      {editing ? (
        <textarea
          className="edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={Math.min(10, Math.max(3, Math.ceil(draft.length / 60)))}
          aria-label="Edit before copying"
          autoFocus
        />
      ) : (
        <p className="item-text">{draft}</p>
      )}
      <div className="row">
        <button type="button" className={latest ? '' : 'small'} onClick={copy}>
          {copied ? 'Copied' : edited ? 'Copy edited' : 'Copy'}
        </button>
        <button type="button" className="small ghost" onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
          {editing ? 'Done' : 'Edit'}
        </button>
        {edited && !editing && (
          <button type="button" className="small ghost" onClick={() => setDraft(item.text)}>
            Undo edits
          </button>
        )}
        {onDelete && (
          <button type="button" className="small ghost" onClick={del} disabled={busy} aria-label="Delete transcript">
            Delete
          </button>
        )}
        <span className="muted">
          {item.created_at ? formatWhen(item.created_at) : ''}
          {item.device ? ` · ${item.device}` : ''}
          {item.duration_sec ? ` · ${Number(item.duration_sec).toFixed(1)} s` : ''}
        </span>
      </div>
    </li>
  );
}

const STATUS_TEXT = {
  live: 'Synced live',
  connecting: 'Connecting…',
  error: 'Sync offline, retrying',
};

export default function TranscriptList({ items, status, onCopied, onDelete, title = 'Transcripts' }) {
  return (
    <section aria-label="Transcripts">
      <div className="list-head">
        <h2>{title}</h2>
        {STATUS_TEXT[status] && (
          <span className={`sync ${status}`} role="status">
            <span className="dot" aria-hidden="true" /> {STATUS_TEXT[status]}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="muted">Nothing yet. Record on any signed-in device and it shows up here.</p>
      ) : (
        <ul className="list">
          {items.map((item, i) => (
            <TranscriptItem key={item.id} item={item} latest={i === 0} onCopied={onCopied} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </section>
  );
}
