import { useCallback, useEffect, useRef, useState } from 'react';
import { COLUMNS, dbErrorMessage, deviceLabel, LIST_LIMIT, mergeTranscripts } from '../lib/transcripts.js';
import { supabase } from './supabase.js';

const DEVICE = deviceLabel(navigator.userAgent);
const HISTORY_MS = 7 * 24 * 60 * 60 * 1000;

// supabase-js reports a network failure as an error with no Postgres code.
function dbError(err) {
  const e = new Error(dbErrorMessage(err));
  e.status = err?.code ? 400 : undefined;
  return e;
}

/**
 * Transcripts shared across devices. Loads the newest rows, then listens for
 * inserts and deletes over Supabase Realtime. Row Level Security limits both
 * to the signed-in user's own rows.
 */
export function useTranscripts(enabled) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('off'); // off | connecting | live | error
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false); // first load finished (shows skeletons until then)
  const mine = useRef(new Set()); // ids saved from this device, so they aren't flagged as new

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('transcripts')
      .select(COLUMNS)
      // Same 7-day window the nightly cleanup enforces.
      .gte('created_at', new Date(Date.now() - HISTORY_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT);
    setLoaded(true);
    if (err) {
      setError(dbErrorMessage(err));
      return;
    }
    setError('');
    setItems((list) => mergeTranscripts(data, list));
  }, []);

  useEffect(() => {
    if (!enabled || !supabase) {
      setStatus('off');
      return undefined;
    }
    setStatus('connecting');
    load();

    const channel = supabase
      .channel('transcripts-sync')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transcripts' }, ({ new: row }) => {
        const fresh = !mine.current.has(row.id);
        setItems((list) => mergeTranscripts([{ ...row, fresh }], list));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'transcripts' }, ({ old }) => {
        setItems((list) => list.filter((i) => i.id !== old.id));
      })
      .subscribe((s) => {
        if (s === 'SUBSCRIBED') {
          setStatus('live');
          load(); // catch anything saved while the connection was down
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
          setStatus('error');
        } else if (s === 'CLOSED') {
          setStatus('connecting');
        }
      });

    // Phones drop sockets while the screen is off; reload when the page is seen again.
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [enabled, load]);

  /** Save a transcript; every other signed-in device receives it live. */
  const save = useCallback(async ({ text, durationSec }) => {
    if (!text) return null;
    const { data, error: err } = await supabase
      .from('transcripts')
      .insert({ text, duration_sec: durationSec ?? null, device: DEVICE })
      .select(COLUMNS)
      .single();
    if (err) throw dbError(err);
    mine.current.add(data.id);
    setItems((list) => mergeTranscripts([data], list));
    return data;
  }, []);

  const remove = useCallback(async (id) => {
    const { error: err } = await supabase.from('transcripts').delete().eq('id', id);
    if (err) throw dbError(err);
    setItems((list) => list.filter((i) => i.id !== id));
  }, []);

  const markSeen = useCallback((id) => {
    setItems((list) => list.map((i) => (i.id === id && i.fresh ? { ...i, fresh: false } : i)));
  }, []);

  return { items, status, error, loaded, save, remove, markSeen };
}
