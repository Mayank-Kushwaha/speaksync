import { useState } from 'react';
import { mimeForFileName } from '../lib/audio-types.js';
import { formatClock, levelPercent, MAX_RECORDING_MS, shouldSend } from '../lib/recorder-utils.js';
import { transcribeBlob } from './api.js';
import { useRecorder } from './useRecorder.js';

const BOOST_KEY = 'speaksync:boost';

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true">
      <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

/** Records, transcribes, then hands the result to onResult (which saves or lists it). */
export default function Recorder({ onResult }) {
  const [boost, setBoost] = useState(() => localStorage.getItem(BOOST_KEY) !== 'off');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function send(blob, contentType) {
    setBusy(true);
    setNotice('');
    try {
      const data = await transcribeBlob(blob, contentType);
      if (!data.text) {
        setNotice('No words were recognised in that clip.');
        return;
      }
      await onResult(data);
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
  const toggle = () => (recording ? rec.stop() : rec.start());

  function setBoostPref(on) {
    setBoost(on);
    localStorage.setItem(BOOST_KEY, on ? 'on' : 'off');
  }

  return (
    <>
      <section className="recorder" aria-label="Recorder">
        <button
          type="button"
          className={`mic ${recording ? 'live' : ''}`}
          onClick={toggle}
          disabled={rec.state === 'starting' || busy}
          aria-pressed={recording}
          aria-label={recording ? 'Stop recording' : 'Start recording'}
        >
          {recording ? <StopIcon /> : <MicIcon />}
        </button>

        <div className="meter" aria-hidden="true">
          <div className="meter-fill" style={{ width: `${recording ? levelPercent(rec.level) : 0}%` }} />
        </div>

        <p className="clock" aria-live="polite">
          {recording
            ? `${formatClock(rec.elapsedMs)} / ${formatClock(MAX_RECORDING_MS)}`
            : busy
              ? 'Transcribing…'
              : rec.state === 'starting'
                ? 'Starting mic…'
                : 'Ready'}
        </p>

        <label className="toggle">
          <input type="checkbox" checked={boost} disabled={recording} onChange={(e) => setBoostPref(e.target.checked)} />
          Voice boost for quiet speech and whispers
        </label>
      </section>

      {(rec.error || notice) && (
        <p role="alert" className="error">
          {rec.error || notice}
        </p>
      )}

      <details className="card">
        <summary>Test a saved recording</summary>
        <label className="file">
          <span>Audio file (webm, ogg, opus, m4a, mp3, wav, flac; up to 4 MB)</span>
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
      </details>
    </>
  );
}
