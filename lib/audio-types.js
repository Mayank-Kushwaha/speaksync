// Audio formats Groq accepts (https://console.groq.com/docs/speech-to-text),
// mapped to the MIME types browsers and recorders report for them.

export const EXT_TO_MIME = {
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.mp4': 'audio/mp4',
  '.mpeg': 'audio/mpeg',
  '.mpga': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg', // WhatsApp voice notes: Opus in an Ogg container
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
};

// MIME type (without parameters such as ";codecs=opus") to the file extension
// Groq uses to detect the format.
const MIME_TO_EXT = {
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'm4a',
  'video/mp4': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
  'video/webm': 'webm',
};

export function extForMime(contentType) {
  const base = String(contentType || '').split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[base] ?? null;
}

export function mimeForFileName(name) {
  const m = /\.[a-z0-9]+$/i.exec(String(name || ''));
  return m ? EXT_TO_MIME[m[0].toLowerCase()] ?? null : null;
}
