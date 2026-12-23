import { useState } from 'react';
import { mimeForFileName } from '../lib/audio-types.js';

// Task 2 test page: upload a recording, get the cleaned transcript back.
// The in-browser recorder replaces this in task 3.
export default function App() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | busy | done | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function send() {
    if (!file) return;
    setStatus('busy');
    setError('');
    setResult(null);
    setCopied(false);
    const started = performance.now();
    try {
      // Windows often reports .m4a/.opus files with an empty or odd type, so
      // fall back to the extension.
      const type = mimeForFileName(file.name) || file.type || 'application/octet-stream';
      const res = await fetch('/api/transcribe', { method: 'POST', headers: { 'content-type': type }, body: file });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResult({ ...data, roundTripMs: Math.round(performance.now() - started) });
      setStatus('done');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
    } catch {
      setError('The browser blocked clipboard access. Select the text and copy it manually.');
    }
  }

  return (
    <main className="shell">
      <h1>SpeakSync</h1>
      <p>Dictate on your phone, paste on your PC.</p>

      <section className="card" aria-labelledby="upload-heading">
        <h2 id="upload-heading">Test a recording</h2>
        <label className="file">
          <span>Audio file (webm, ogg, opus, m4a, mp3, wav, flac; up to 4 MB)</span>
          <input
            type="file"
            accept="audio/*,.opus,.m4a"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setStatus('idle');
            }}
          />
        </label>
        <button type="button" onClick={send} disabled={!file || status === 'busy'}>
          {status === 'busy' ? 'Transcribing…' : 'Transcribe'}
        </button>

        <p role="status" aria-live="polite" className={status === 'error' ? 'error' : 'muted'}>
          {status === 'error' ? error : ''}
        </p>

        {result && (
          <div className="result">
            <textarea readOnly value={result.text} rows={4} aria-label="Transcript" />
            <div className="row">
              <button type="button" onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              <span className="muted">
                {result.durationSec?.toFixed(1)} s audio · Groq {result.groqMs} ms · round trip {result.roundTripMs} ms
                {result.droppedSegments ? ` · ${result.droppedSegments} silent segment(s) dropped` : ''}
                {result.transliterated ? ' · Devanagari converted' : ''}
              </span>
            </div>
            {result.raw !== result.text && (
              <details>
                <summary>Raw Whisper output</summary>
                <p className="muted">{result.raw}</p>
              </details>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
