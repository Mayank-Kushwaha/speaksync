import { useCallback, useEffect, useRef, useState } from 'react';
import { isRetryableStatus, OUTBOX_MAX_ENTRIES, pruneOutbox, retryDelayMs } from '../lib/outbox-utils.js';
import { outboxAll, outboxDelete, outboxPut } from './outbox.js';

/**
 * Keeps failed clips (or texts whose save failed) and sends them later:
 * when the device comes back online, when the page is shown again, and on a
 * backoff timer. process(entry) does the real work and throws on failure.
 */
export function useOutbox({ enabled, process, onDropped }) {
  const [count, setCount] = useState(0);
  const running = useRef(false);
  const timer = useRef(0);
  const processRef = useRef(process);
  processRef.current = process;
  const droppedRef = useRef(onDropped);
  droppedRef.current = onDropped;

  const refreshCount = useCallback(async () => {
    try {
      setCount((await outboxAll()).length);
    } catch {
      setCount(0);
    }
  }, []);

  const flush = useCallback(async () => {
    if (!enabled || running.current || !navigator.onLine) return;
    running.current = true;
    clearTimeout(timer.current);
    try {
      const { keep, expired } = pruneOutbox(await outboxAll());
      for (const e of expired) await outboxDelete(e.id);

      for (const entry of keep) {
        if (entry.nextAt > Date.now()) continue;
        try {
          await processRef.current(entry);
          await outboxDelete(entry.id);
        } catch (err) {
          if (!isRetryableStatus(err.status)) {
            await outboxDelete(entry.id);
            droppedRef.current?.(err.message);
            continue;
          }
          const attempts = (entry.attempts || 0) + 1;
          await outboxPut({ ...entry, attempts, nextAt: Date.now() + retryDelayMs(attempts, err.retryAfterSec) });
          break; // still offline or rate limited: the rest would fail the same way
        }
      }

      // Schedule the next try for whatever is left.
      const left = await outboxAll();
      if (left.length) {
        const soonest = Math.min(...left.map((e) => e.nextAt || 0));
        timer.current = setTimeout(flush, Math.max(5000, soonest - Date.now()));
      }
    } catch {
      /* IndexedDB unavailable (e.g. private mode); nothing to retry */
    } finally {
      running.current = false;
      refreshCount();
    }
  }, [enabled, refreshCount]);

  /** Queue an entry: { kind: 'audio', blob, type } or { kind: 'text', text, durationSec }. */
  const add = useCallback(
    async (entry) => {
      const all = await outboxAll();
      if (all.length >= OUTBOX_MAX_ENTRIES) throw new Error('The offline queue is full. Reconnect to send the waiting clips first.');
      await outboxPut({ ...entry, id: crypto.randomUUID(), createdAt: Date.now(), attempts: 0, nextAt: Date.now() + 15_000 });
      refreshCount();
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 15_000);
    },
    [flush, refreshCount]
  );

  useEffect(() => {
    if (!enabled) return undefined;
    flush();
    const onOnline = () => flush();
    const onVisible = () => document.visibilityState === 'visible' && flush();
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(timer.current);
    };
  }, [enabled, flush]);

  return { count, add, flush };
}
