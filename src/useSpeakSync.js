import { useCallback, useEffect, useRef, useState } from 'react';
import { isRetryableStatus } from '../lib/outbox-utils.js';
import { transcribeBlob } from './api.js';
import { useAuth } from './useAuth.js';
import { useOutbox } from './useOutbox.js';
import { useTranscripts } from './useTranscripts.js';

const AUTO_COPY_KEY = 'speaksync:autocopy';
const TITLE = 'SpeakSync';

/**
 * Everything the recorder needs: sign-in, synced transcripts, the offline
 * outbox and the record → transcribe → save pipeline. Used by both the
 * landing-page hero and the /app page.
 */
export function useSpeakSync({ titleBadge = true } = {}) {
  const auth = useAuth();
  const synced = auth.state === 'signed-in';
  const sync = useTranscripts(synced);
  // Local mode (no sign-in configured): keep this session's results in memory only.
  const [localItems, setLocalItems] = useState([]);
  const [remaining, setRemaining] = useState(null);
  const [autoCopy, setAutoCopy] = useState(() => localStorage.getItem(AUTO_COPY_KEY) === 'on');
  const [copyNote, setCopyNote] = useState('');
  const { save, markSeen } = sync;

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
    if (!titleBadge) return;
    document.title = freshCount ? `(${freshCount}) New · ${TITLE}` : TITLE;
  }, [freshCount, titleBadge]);

  // Auto-copy: put new text from another device on the clipboard. Browsers
  // only allow that while the tab is focused, so wait for focus if needed.
  const newest = sync.items[0];
  const autoCopied = useRef(null);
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

  return {
    auth,
    synced,
    ready: synced || auth.state === 'disabled',
    sync,
    outbox,
    remaining,
    localItems,
    onAudio,
    autoCopy,
    setAutoCopyPref,
    copyNote,
  };
}
