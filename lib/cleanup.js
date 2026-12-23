// Post-processing for a Groq Whisper result: drop text invented over silence,
// remove filler sounds, convert any stray Devanagari to Roman, tidy spacing.
import { devanagariToRoman, hasDevanagari } from './transliterate.js';

// Whisper's own skip rule (openai/whisper, transcribe.py): a segment is treated
// as silence when no_speech_prob > 0.6 and avg_logprob < -1.0. A compression
// ratio above 2.4 means the text repeats itself, a typical failure loop.
const NO_SPEECH_PROB = 0.6;
const LOGPROB_FLOOR = -1.0;
const COMPRESSION_MAX = 2.4;

// Phrases Whisper is known to produce over silence or background noise. They
// are only dropped from segments that already look doubtful, so a real
// "thank you" still gets through.
const SILENCE_PHRASES = new Set([
  'thank you',
  'thanks',
  'thank you so much',
  'thanks for watching',
  'thank you for watching',
  'please subscribe',
  'subscribe',
  'bye',
  'you',
]);
const DOUBTFUL_NO_SPEECH = 0.3;

const plain = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

export function isHallucinated(seg) {
  if (seg.compression_ratio > COMPRESSION_MAX) return true;
  if (seg.no_speech_prob > NO_SPEECH_PROB && seg.avg_logprob < LOGPROB_FLOOR) return true;
  return seg.no_speech_prob > DOUBTFUL_NO_SPEECH && SILENCE_PHRASES.has(plain(seg.text || ''));
}

// "um", "umm", "uh", "erm", "hmm" as standalone words, with a trailing comma.
const FILLERS = /(^|[\s,.!?])(?:u+m+|u+h+|e+r+m+|h+m+)(?=$|[\s,.!?])[,]?/gi;

export function removeFillers(text) {
  return text.replace(FILLERS, '$1');
}

export function tidy(text) {
  let t = text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1') // no space before punctuation
    .replace(/([,.!?;:])\1+/g, '$1') // ",," -> ","
    .replace(/[,;:]+([.!?])/g, '$1') // ",." left after removing a filler -> "."
    .replace(/([.!?])[,;:]+/g, '$1')
    .replace(/([,;:])(?=[^\s\d])/g, '$1 ') // one space after a comma
    .replace(/^[\s,.;:!?]+/, '') // nothing left dangling at the start
    .trim();
  if (/^[a-z]/.test(t)) t = t[0].toUpperCase() + t.slice(1);
  return t;
}

/**
 * @param {{ text: string, segments?: Array }} result  output of lib/groq.js transcribe()
 * @returns {{ text: string, dropped: number, transliterated: boolean }}
 */
export function cleanTranscript(result) {
  const segments = result.segments || [];
  const kept = segments.filter((s) => !isHallucinated(s));
  const dropped = segments.length - kept.length;

  // Groq's top-level text keeps Whisper's own spacing; only rebuild from
  // segments when some were dropped.
  let text = dropped ? kept.map((s) => (s.text || '').trim()).join(' ') : result.text || '';

  const transliterated = hasDevanagari(text);
  if (transliterated) text = devanagariToRoman(text);

  return { text: tidy(removeFillers(text)), dropped, transliterated };
}
