// Whisper treats the prompt as the text that came just before the audio, so it
// copies its script and spelling. Writing it in Roman Hinglish with the words
// I use steers output toward Roman script and correct spelling.
//
// v1 (task 1): mostly tech Hinglish. With whisper-large-v3 + language=en it
//   gave 100% Roman output and 10.6% WER on my 20 recordings.
// v2 (task 7): v1 plus everyday Hindi in Roman script (main/mein, hoon, pehle,
//   baad mein, bilkul), aimed at the errors task 1 found. Written as general
//   phrases, not copied from the test sentences, so the score stays honest.
export const PROMPTS = {
  v1:
    'Haan, toh aaj ka kaam yeh hai. Is React component mein useEffect hata do aur ' +
    'TypeScript types add karo. API endpoint Supabase se data fetch karega, phir ' +
    'Vercel par deploy kar dena. Next.js, Tailwind CSS, GitHub, npm, JSON, async await, console log.',
  v2:
    'Haan, toh main abhi yeh kaam kar raha hoon. Mujhe lagta hai pehle bug theek karna chahiye, ' +
    'phir baad mein dekhenge. Bilkul sahi hai, kuch aur mat badlo. Is React component mein ' +
    'useEffect hata do aur TypeScript types add karo. API endpoint Supabase se data fetch karega, ' +
    'phir Vercel par deploy kar dena. Next.js, Tailwind CSS, GitHub, npm, JSON, async await, console log.',
};

// The prompt the API uses. Task 7 on my 20 recordings: v2 cut WER from 10.6%
// to 8.3% and CER from 2.4% to 1.9%, both at 100% Roman output.
export const DEFAULT_PROMPT_VERSION = 'v2';
export const ROMAN_PROMPT = PROMPTS[DEFAULT_PROMPT_VERSION];

// Groq limits the prompt to 224 tokens. Whisper's tokenizer averages roughly
// 3-4 characters per token on this kind of text, so 3 characters per token is
// a safe overestimate, and 200 leaves margin under the limit.
export const PROMPT_TOKEN_LIMIT = 224;
const TOKEN_BUDGET = 200;
export const estimateTokens = (text) => Math.ceil(text.length / 3);

const MAX_TERM_LENGTH = 40;

/**
 * Base prompt plus my own vocabulary (project and tool names), added until the
 * token budget is used. With no terms this returns the base prompt unchanged.
 * @param {string[]} terms
 * @param {string} [base]
 */
export function buildPrompt(terms = [], base = ROMAN_PROMPT) {
  let prompt = base;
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
