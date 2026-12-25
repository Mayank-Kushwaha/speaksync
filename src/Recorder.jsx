import { useState } from 'react';
import { Microphone, Stop, UploadSimple } from '@phosphor-icons/react';
import { mimeForFileName } from '../lib/audio-types.js';
import { formatClock, levelPercent, MAX_RECORDING_MS, shouldSend } from '../lib/recorder-utils.js';
import { useRecorder } from './useRecorder.js';

const BOOST_KEY = 'speaksync:boost';
const BARS = 24;

/**
 * Records a clip and hands it to onAudio(blob, contentType), which sends it and
 * resolves with a message to show (or nothing). status is extra info shown
 * under the controls (queue, quota).
 */
export default function Recorder({ onAudio, status, variant = 'panel' }) {
  const [boost, setBoost] = useState(() => localStorage.getItem(BOOST_KEY) !== 'off');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function send(blob, contentType) {
    setBusy(true);
    setNotice('');
    try {
      setNotice((await onAudio(blob, contentType)) || '');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  const rec = useRecorder({
    boost,
    onClip(blob, stats) {
      if (!shouldSend(stats)) {
        setNotice('No speech detected, so nothing was sent. Speak closer to the mic or turn on voice boost.');
        return;
      }
      if (stats.capped) setNotice('Stopped at the 5-minute limit.');
      send(blob);
    },
  });

  const recording = rec.state === 'recording';
  const level = recording ? levelPercent(rec.level) : 0;
  const toggle = () => (recording ? rec.stop() : rec.start());

  function setBoostPref(on) {
    setBoost(on);
    localStorage.setItem(BOOST_KEY, on ? 'on' : 'off');
  }

  const state = recording ? 'Recording' : busy ? 'Transcribing' : rec.state === 'starting' ? 'Starting mic' : 'Ready';
  const hint = recording
    ? 'Tap again to stop and send.'
    : busy
      ? 'Turning your voice into text.'
      : 'Tap the mic and speak in English, Hindi or Hinglish.';

  if (variant === 'hero') {
    // Compact layout for the landing-page hero: big mic, animated bars whose
    // height follows the live input level, state + timer, boost switch.
    const amp = recording ? Math.max(0.15, level / 100) : 0;
    return (
      <div className={`hrec ${recording ? 'is-live' : ''} ${busy ? 'is-busy' : ''}`}>
        <button
          type="button"
          className="hrec-mic"
          onClick={toggle}
          disabled={rec.state === 'starting' || busy}
          aria-pressed={recording}
          aria-label={recording ? 'Stop recording' : 'Start recording'}
        >
          {recording ? <Stop size={30} weight="fill" /> : <Microphone size={32} weight="fill" />}
        </button>
        <div className={`hrec-bars ${recording ? 'moving' : ''}`} style={{ '--amp': amp }} aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${(i % 8) * 85}ms` }} />
          ))}
        </div>
        <p className="hrec-state" aria-live="polite">
          {state}
          <span>{formatClock(recording ? rec.elapsedMs : 0)}</span>
        </p>
        <label className="switch hrec-boost">
          <input type="checkbox" checked={boost} disabled={recording} onChange={(e) => setBoostPref(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span>Voice boost</span>
        </label>
        {(rec.error || notice) && (
          <p role="alert" className="hrec-alert">
            {rec.error || notice}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className={`rec-panel ${recording ? 'is-live' : ''} ${busy ? 'is-busy' : ''}`} aria-label="Recorder">
      <button
        type="button"
        className="rec-mic"
        onClick={toggle}
        disabled={rec.state === 'starting' || busy}
        aria-pressed={recording}
        aria-label={recording ? 'Stop recording' : 'Start recording'}
      >
        {recording ? <Stop size={34} weight="fill" /> : <Microphone size={36} weight="fill" />}
      </button>

      <div className="rec-main">
        <div className="rec-state">
          <span className="rec-title" aria-live="polite">
            {state}
          </span>
          <span className="rec-clock">
            {formatClock(recording ? rec.elapsedMs : 0)} / {formatClock(MAX_RECORDING_MS)}
          </span>
        </div>
        {/* Bars light up from the left as the input gets louder. */}
        <div className="rec-meter" aria-hidden="true">
          {Array.from({ length: BARS }, (_, i) => (
            <span key={i} className={(i + 1) / BARS <= level / 100 ? 'on' : ''} />
          ))}
        </div>
        <p className="rec-hint">{hint}</p>
        {status}
      </div>

      <div className="rec-controls">
        <label className="switch">
          <input type="checkbox" checked={boost} disabled={recording} onChange={(e) => setBoostPref(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span>Voice boost</span>
        </label>
        <label className={`btn ghost small upload ${busy || recording ? 'is-disabled' : ''}`}>
          <UploadSimple size={16} /> Upload audio
          <input
            type="file"
            accept="audio/*,.opus,.m4a"
            disabled={busy || recording}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              // Windows often reports .m4a/.opus with an empty or odd type.
              if (file) send(file, mimeForFileName(file.name) || file.type);
            }}
          />
        </label>
      </div>

      {(rec.error || notice) && (
        <p role="alert" className="rec-alert">
          {rec.error || notice}
        </p>
      )}
    </section>
  );
}
