// Pure helpers for the in-browser recorder, kept free of browser APIs so they
// can be unit tested in Node.

// First format the browser can record wins. Opus is the best speech codec at
// low bitrates; Chrome/Edge/Android record WebM, Firefox Ogg, and Safari MP4
// (AAC). Groq accepts all three.
export const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm',
];

/** @param {(type: string) => boolean} isTypeSupported  MediaRecorder.isTypeSupported */
export function pickMimeType(isTypeSupported) {
  return MIME_CANDIDATES.find((t) => isTypeSupported(t)) ?? '';
}

// 32 kbps mono is plenty for speech and keeps a 5-minute clip near 1.2 MB, a
// fraction of the 320 kbps MP3s from task 1, so uploads are much faster.
export const AUDIO_BITS_PER_SECOND = 32_000;
export const MAX_RECORDING_MS = 5 * 60 * 1000;

/** RMS level of float PCM samples in dBFS (0 = full scale). */
export function rmsDb(samples) {
  if (!samples.length) return -Infinity;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

// Starting points for detecting speech after the voice boost; task 7 tunes
// them on real quiet and whispered recordings.
export const SPEECH_DB = -48;
export const MIN_SPEECH_MS = 300;

/** Tracks how long the signal was above the speech threshold. */
export class SpeechMeter {
  constructor(thresholdDb = SPEECH_DB) {
    this.thresholdDb = thresholdDb;
    this.speechMs = 0;
    this.measuredMs = 0;
    this.peakDb = -Infinity;
  }

  add(db, ms) {
    this.measuredMs += ms;
    if (db >= this.thresholdDb) this.speechMs += ms;
    if (db > this.peakDb) this.peakDb = db;
  }
}

/**
 * Skip uploading clips with no speech, which saves quota and avoids Whisper
 * inventing text over silence. If the meter missed most of the clip (the
 * browser pauses animation frames when the page is hidden), send it anyway
 * rather than lose real speech.
 */
export function shouldSend({ speechMs, measuredMs, elapsedMs }) {
  if (measuredMs < elapsedMs * 0.5) return true;
  return speechMs >= MIN_SPEECH_MS;
}

/** dBFS to a 0-100 meter value over a -60..0 dB range. */
export function levelPercent(db) {
  if (!Number.isFinite(db)) return 0;
  return Math.round(Math.min(100, Math.max(0, ((db + 60) / 60) * 100)));
}

/** 65000 -> "1:05" */
export function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Human message for getUserMedia failures. */
export function micErrorMessage(err, secureContext = true) {
  if (!secureContext) {
    return 'The microphone only works over HTTPS or on localhost. On your phone, open the address from "npm run dev:phone".';
  }
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access was blocked. Allow it in the browser’s site settings, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No microphone was found on this device.';
    case 'NotReadableError':
      return 'The microphone is busy in another app. Close it and try again.';
    default:
      return `Could not start recording: ${err?.message || 'unknown error'}`;
  }
}
