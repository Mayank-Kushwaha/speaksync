import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_BITS_PER_SECOND,
  MAX_RECORDING_MS,
  micErrorMessage,
  pickMimeType,
  rmsDb,
  SpeechMeter,
} from '../lib/recorder-utils.js';

// Browser processing is turned off: noise suppression tends to erase
// whispers, and automatic gain "pumps". The boost chain below handles level.
// These are ideal (not exact) constraints, so unsupported ones are ignored.
const CONSTRAINTS = {
  audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
};

// Voice boost: +6 dB, then a gentle compressor that lifts quiet speech
// relative to loud speech. Task 7 tunes these on real recordings.
const BOOST_GAIN = 2;
const COMPRESSOR = { threshold: -24, knee: 12, ratio: 4, attack: 0.003, release: 0.25 };

/**
 * Tap-to-record hook. onClip(blob, stats) runs after each recording stops.
 * @param {{ boost: boolean, onClip: (blob: Blob, stats: object) => void }} o
 */
export function useRecorder({ boost, onClip }) {
  const [state, setState] = useState('idle'); // idle | starting | recording
  const [level, setLevel] = useState(-Infinity);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState('');
  const session = useRef(null);
  const onClipRef = useRef(onClip);
  onClipRef.current = onClip;

  const cleanup = useCallback(() => {
    const s = session.current;
    if (!s) return;
    cancelAnimationFrame(s.raf);
    clearInterval(s.timer);
    s.stream.getTracks().forEach((t) => t.stop());
    s.ctx.close().catch(() => {});
    s.wakeLock?.release().catch(() => {});
    session.current = null;
  }, []);

  const stop = useCallback(() => {
    const s = session.current;
    if (s?.recorder.state === 'recording') s.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (session.current) return;
    setError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError(micErrorMessage(null, false));
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('This browser cannot record audio. Use a current Chrome, Edge, Firefox or Safari.');
      return;
    }

    setState('starting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    } catch (err) {
      setError(micErrorMessage(err));
      setState('idle');
      return;
    }

    try {
      // Created inside the tap handler, so mobile browsers allow audio to start.
      const ctx = new AudioContext();
      await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = new AnalyserNode(ctx, { fftSize: 2048 });

      let recordStream = stream;
      if (boost) {
        const gain = new GainNode(ctx, { gain: BOOST_GAIN });
        const comp = new DynamicsCompressorNode(ctx, COMPRESSOR);
        const dest = ctx.createMediaStreamDestination();
        source.connect(gain).connect(comp);
        comp.connect(analyser);
        comp.connect(dest);
        recordStream = dest.stream;
      } else {
        source.connect(analyser);
      }

      const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(recordStream, {
        ...(mimeType && { mimeType }),
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      });
      const chunks = [];
      const meter = new SpeechMeter();
      const startedAt = performance.now();

      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const elapsed = performance.now() - startedAt;
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        const stats = {
          elapsedMs: elapsed,
          speechMs: meter.speechMs,
          measuredMs: meter.measuredMs,
          peakDb: meter.peakDb,
          capped: elapsed >= MAX_RECORDING_MS - 500,
        };
        cleanup();
        setState('idle');
        setLevel(-Infinity);
        onClipRef.current(blob, stats);
      };
      recorder.onerror = (e) => {
        setError(`Recording failed: ${e.error?.message || 'unknown error'}`);
        cleanup();
        setState('idle');
      };

      // Level meter and speech detection, about every animation frame.
      const buf = new Float32Array(analyser.fftSize);
      let last = performance.now();
      let lastPaint = 0;
      const tick = (now) => {
        if (!session.current) return;
        analyser.getFloatTimeDomainData(buf);
        const db = rmsDb(buf);
        meter.add(db, now - last);
        last = now;
        if (now - lastPaint > 60) {
          setLevel(db);
          lastPaint = now;
        }
        session.current.raf = requestAnimationFrame(tick);
      };

      // Elapsed clock and the 5-minute cap. An interval keeps running when
      // animation frames pause in a background tab.
      const timer = setInterval(() => {
        const e = performance.now() - startedAt;
        setElapsedMs(e);
        if (e >= MAX_RECORDING_MS) stop();
      }, 250);

      let wakeLock = null;
      try {
        wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
      } catch {
        /* not supported or denied; recording still works */
      }

      session.current = { stream, ctx, recorder, timer, wakeLock, raf: 0 };
      recorder.start(1000);
      session.current.raf = requestAnimationFrame(tick);
      setElapsedMs(0);
      setState('recording');
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      cleanup();
      setError(`Could not start recording: ${err.message}`);
      setState('idle');
    }
  }, [boost, cleanup, stop]);

  // Release the mic if the component unmounts mid-recording.
  useEffect(() => cleanup, [cleanup]);

  return { state, level, elapsedMs, error, start, stop };
}
