// Whisper treats the prompt as the text that came just before the audio, so it
// copies its script and spelling. Writing it in Roman Hinglish with the tech
// words I use steers output toward Roman script and correct term spelling.
// Groq caps prompts at 224 tokens; this is well under that.
export const ROMAN_PROMPT =
  'Haan, toh aaj ka kaam yeh hai. Is React component mein useEffect hata do aur ' +
  'TypeScript types add karo. API endpoint Supabase se data fetch karega, phir ' +
  'Vercel par deploy kar dena. Next.js, Tailwind CSS, GitHub, npm, JSON, async await, console log.';
