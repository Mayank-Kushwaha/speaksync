# SpeakSync

Dictate on your phone, paste on your PC.

I speak a prompt into my phone, and when I stop, the text shows up on every device I'm signed in to, so I can copy it on my office PC and paste it into the IDE. It handles English, Hindi and Hinglish, and always writes Hindi in Roman script ("kal meeting hai, API fix kar do").

## Status

Scaffold only. See the plan below.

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
npm run dev
```

Copy `.env.example` to `.env` and add a Groq key once the API exists (task 2).
