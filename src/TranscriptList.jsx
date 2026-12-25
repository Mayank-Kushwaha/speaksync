import { useEffect, useState } from 'react';
import { ArrowCounterClockwise, Check, Copy, Desktop, DeviceMobile, PencilSimple, Trash } from '@phosphor-icons/react';
import { formatWhen } from '../lib/transcripts.js';

function DeviceIcon({ device }) {
  return /phone|iphone/i.test(device || '') ? <DeviceMobile size={14} /> : <Desktop size={14} />;
}

function TranscriptCard({ item, onCopied, onDelete }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Edits stay on this device and only change what gets copied.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const edited = draft !== item.text;

  // A delete confirmation that isn't answered cancels itself.
  useEffect(() => {
    if (!confirming) return undefined;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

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
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    try {
      await onDelete(item.id);
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <li className={`tcard ${item.fresh ? 'fresh' : ''} ${deleting ? 'leaving' : ''}`}>
      <header className="tcard-head">
        <span className="tcard-device">
          <DeviceIcon device={item.device} />
          {item.device ? item.device[0].toUpperCase() + item.device.slice(1) : 'This device'}
        </span>
        <span className="tcard-meta">
          {item.fresh && <span className="badge">New</span>}
          {item.created_at && <time dateTime={item.created_at}>{formatWhen(item.created_at)}</time>}
          {item.duration_sec ? <span className="tcard-dur">{Number(item.duration_sec).toFixed(1)} s</span> : null}
        </span>
      </header>

      {editing ? (
        <textarea
          className="edit tcard-edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={Math.min(12, Math.max(4, Math.ceil(draft.length / 42)))}
          aria-label="Edit before copying"
          autoFocus
        />
      ) : (
        <p className="tcard-text">{draft}</p>
      )}

      <footer className="tcard-foot">
        <button type="button" className="small tcard-copy" onClick={copy}>
          {copied ? <Check size={16} weight="bold" /> : <Copy size={16} />}
          {copied ? 'Copied' : edited ? 'Copy edited' : 'Copy'}
        </button>
        <div className="tcard-tools">
          {edited && !editing && (
            <button type="button" className="icon-btn sm" onClick={() => setDraft(item.text)} aria-label="Undo edits" title="Undo edits">
              <ArrowCounterClockwise size={16} />
            </button>
          )}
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
          {onDelete && (
            <button
              type="button"
              className={`icon-btn sm ${confirming ? 'danger wide' : ''}`}
              onClick={del}
              disabled={deleting}
              aria-label={confirming ? 'Confirm delete' : 'Delete transcript'}
              title={confirming ? 'Click again to delete' : 'Delete'}
            >
              <Trash size={16} />
              {confirming && <span>Delete?</span>}
            </button>
          )}
        </div>
      </footer>
    </li>
  );
}

const STATUS_TEXT = {
  live: 'Synced live',
  connecting: 'Connecting',
  error: 'Sync offline, retrying',
};

export default function TranscriptList({ items, status, loaded = true, onCopied, onDelete, title = 'Transcripts', aside }) {
  return (
    <section className="tsec" aria-labelledby="tsec-title">
      <div className="tsec-head">
        <div className="tsec-title">
          <h2 id="tsec-title">{title}</h2>
          {items.length > 0 && <span className="tsec-count">{items.length}</span>}
          {STATUS_TEXT[status] && (
            <span className={`sync ${status}`} role="status">
              <span className="dot" aria-hidden="true" /> {STATUS_TEXT[status]}
            </span>
          )}
        </div>
        {aside}
      </div>

      {!loaded ? (
        <ul className="tgrid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="tcard skeleton">
              <span className="sk sk-sm" />
              <span className="sk" />
              <span className="sk" />
              <span className="sk sk-md" />
            </li>
          ))}
        </ul>
      ) : items.length === 0 ? (
        <div className="tempty">
          <p className="tempty-title">No transcripts yet</p>
          <p className="muted">Record on any signed-in device and the text shows up here, on every device.</p>
        </div>
      ) : (
        <ul className="tgrid">
          {items.map((item) => (
            <TranscriptCard key={item.id} item={item} onCopied={onCopied} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </section>
  );
}
