# SpeakSync

Dictate on your phone, paste on your PC.

I speak a prompt into my phone, and when I stop, the text shows up on every device I'm signed in to, so I can copy it on my office PC and paste it into the IDE. It handles English, Hindi and Hinglish, and always writes Hindi in Roman script ("kal meeting hai, API fix kar do").

## Status

- Task 1 (accuracy test): done. `whisper-large-v3` + `language=en` + the Roman Hinglish prompt won with 10.6% WER and 100% Roman output.
- Task 2 (transcribe API): done. `npm run dev`, open the page, upload a recording, get clean Roman text back.
- Next: task 3, recording in the browser.

## Transcribe API

`POST /api/transcribe` with the raw audio as the body and its `Content-Type` (`audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, `audio/wav`, `audio/flac`). Up to 4 MB.

```json
{
  "text": "Login page ka button mobile par chota dikh raha hai, usko thoda bada karto.",
  "raw": "…Whisper's original text…",
  "durationSec": 8.9,
  "droppedSegments": 0,
  "transliterated": false,
  "model": "whisper-large-v3",
  "groqMs": 2504,
  "totalMs": 2530
}
```

What it does to the Whisper output (`lib/cleanup.js`):

- Drops segments invented over silence, using Whisper's own rule (`no_speech_prob > 0.6` and `avg_logprob < -1.0`) and repetition loops (`compression_ratio > 2.4`). Phrases like "Thank you." are dropped only when the segment already looks like silence.
- Removes filler sounds (um, uh, erm, hmm).
- Converts any Devanagari to Hinglish-style Roman (`lib/transliterate.js`) as a safety net.
- Fixes spacing around punctuation and capitalises the first letter.

Errors come back as `{ "error": "…" }`: 405 (not POST), 413 (over 4 MB), 415 (not audio), 429 with `Retry-After` (Groq rate limit), 502 (Groq failed). There is no turbo fallback, because turbo translated Hindi into English in task 1.

The API refuses to run on a Vercel deployment (503) until sign-in exists in task 4, so the Groq key can't be used by anyone who finds the URL. Locally, `npm run dev` serves it through Vite, so no Vercel CLI is needed.

## Stack

| Part | Choice |
|---|---|
| App | React 19 + Vite 7, installable PWA |
| API | Vercel serverless functions (keeps the Groq key off the client) |
| Speech-to-text | Groq Whisper `whisper-large-v3`, falling back to `whisper-large-v3-turbo` |
| Login and sync | Supabase Auth (Sign in with GitHub) + Supabase Realtime |
| History | 7 days, then deleted by a daily `pg_cron` job |

Audio goes to Groq only. No other AI service receives raw audio.

## Plan

1. Accuracy test harness: compare Groq models and language settings on my own recordings.
2. `/api/transcribe` with Roman-script cleanup and hallucination filtering.
3. In-browser recorder with gain boost and silence trimming for quiet speech.
4. GitHub login, single-user lock, authenticated API.
5. Realtime sync to the PC with a one-click Copy.
6. History, 7-day cleanup, offline queue.
7. Quiet-voice tuning and an accuracy regression set.
8. PWA install, deploy, portfolio card.

## Run locally

```bash
npm install
npm run check-key   # confirms the Groq key, uses no audio quota
npm run dev         # http://localhost:5173
npm test
```

## Accuracy test (task 1)

The harness sends my own recordings through six Groq settings and scores each against the text I actually said:

| Setting | Model | `language` | Prompt |
|---|---|---|---|
| `v3/en+prompt`, `turbo/en+prompt` | large-v3 / turbo | `en` | Roman Hinglish (`lib/prompt.js`) |
| `v3/auto+prompt`, `turbo/auto+prompt` | large-v3 / turbo | auto-detect | Roman Hinglish |
| `v3/hi`, `turbo/hi` | large-v3 / turbo | `hi` | none |

1. Copy `.env.example` to `.env` and add a free key from https://console.groq.com/keys.
2. `npm run eval:init` writes 20 sentences to `samples/*.txt` (English, Hindi and Hinglish; normal, quiet and whispered).
3. Record each sentence into an audio file with the same name, for example `samples/hinglish-quiet-01.m4a`. Any phone voice recorder works. Accepted formats: flac, m4a, mp3, mp4, mpeg, mpga, ogg, wav, webm. "quiet" means speaking softly at a normal distance, and "whisper" means whispering.
4. `npm run eval -- --dry-run` checks the files and shows how much quota the run will use.
5. `npm run eval` runs everything and writes `samples/results.md`.

The report lists word error rate (WER), character error rate (CER), the share of Roman-script letters, and median latency for each setting, broken down by language and volume. It recommends the most accurate setting that writes Roman script at least 95% of the time.

20 recordings make 120 requests, 60 per model. Groq's free tier allows 100 requests a day per model, and the run paces itself under 10 requests a minute, so it takes about 7 minutes. Results are cached in `samples/.cache`, so a re-run only sends new or changed recordings.

Things to look for in the report:

- **`hi` settings at 0% Roman:** Whisper wrote Devanagari, so those settings can't be used as-is.
- **`en` settings with 100% Roman but high WER on `hi-*` samples:** Whisper translated the Hindi into English instead of writing it in Roman letters. The per-sample table shows this directly.

`samples/` is git-ignored, so recordings and transcripts never leave this machine except to Groq.
