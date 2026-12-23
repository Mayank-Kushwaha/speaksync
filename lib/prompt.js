// Whisper treats the prompt as the text that came just before the audio, so it
// copies its script and spelling. Writing it in Roman Hinglish with the tech
// words I use steers output toward Roman script and correct term spelling.
// Tested in task 1 (samples/results.md): with whisper-large-v3 and
// language=en it gave 100% Roman output and 10.6% WER.
export const ROMAN_PROMPT =
  'Haan, toh aaj ka kaam yeh hai. Is React component mein useEffect hata do aur ' +
  'TypeScript types add karo. API endpoint Supabase se data fetch karega, phir ' +
  'Vercel par deploy kar dena. Next.js, Tailwind CSS, GitHub, npm, JSON, async await, console log.';

// Groq limits the prompt to 224 tokens. Whisper's tokenizer averages roughly
// 3-4 characters per token on this kind of text, so 3 characters per token is
// a safe overestimate, and 200 leaves margin under the limit.
export const PROMPT_TOKEN_LIMIT = 224;
const TOKEN_BUDGET = 200;
export const estimateTokens = (text) => Math.ceil(text.length / 3);

const MAX_TERM_LENGTH = 40;

/**
 * Base prompt plus my own vocabulary (project and tool names), added until the
 * token budget is used. With no terms this returns exactly the tested prompt.
 * @param {string[]} terms
 */
export function buildPrompt(terms = []) {
  let prompt = ROMAN_PROMPT;
  const seen = new Set();
  for (const raw of terms) {
    const term = String(raw)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, MAX_TERM_LENGTH);
    const key = term.toLowerCase();
    if (!term || seen.has(key) || prompt.toLowerCase().includes(key)) continue;
    const next = `${prompt.replace(/\.$/, ',')} ${term}.`;
    if (estimateTokens(next) > TOKEN_BUDGET) break;
    prompt = next;
    seen.add(key);
  }
  return prompt;
}

// Comma-separated list from an environment variable, e.g.
// STT_VOCAB="SpeakSync, Stashwise, Lumina, MapLibre".
export const parseVocab = (value) => (value ? String(value).split(',') : []);
