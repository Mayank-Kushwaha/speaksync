# SpeakSync

Dictate on your phone, paste on your PC.

I speak a prompt into my phone, and when I stop, the text shows up on every device I'm signed in to, so I can copy it on my office PC and paste it into the IDE. It handles English, Hindi and Hinglish, and always writes Hindi in Roman script ("kal meeting hai, API fix kar do").

## Status

- Task 1 (accuracy test): done. `whisper-large-v3` + `language=en` + the Roman Hinglish prompt won with 10.6% WER and 100% Roman output.
- Task 2 (transcribe API): done. `npm run dev`, open the page, upload a recording, get clean Roman text back.
- Task 3 (recorder): done. Tap the mic, speak, tap again; the text appears below.
- Task 4 (sign-in): done. GitHub sign-in through Supabase; the API only serves GitHub accounts on `ALLOWED_GITHUB_IDS`.
- Task 5 (sync): done. Every transcript is saved to Supabase and appears live on every signed-in device.
- Task 6 (daily use): done. 7-day cleanup, offline queue, edit before copy, auto-copy, tab alert, Groq quota.
- Task 7 (accuracy): done. Prompt v2 cut WER from 10.6% to 8.3%; `npm run eval:check` guards against regressions.
- Task 8 (ship): live at https://stt.mayank-kushwaha.in.
- Landing page at `/`, the app at `/app`. Light and dark themes (follows the system until you pick one).

## Install on the phone (PWA)

The app has a web manifest and a service worker (`public/sw.js`), so it installs like an app and opens with no signal. The service worker caches only the app shell. API calls and Supabase always go to the network, and clips recorded offline wait in the outbox. Once deployed, open the site in Chrome on Android and choose **⋮ → Add to Home screen → Install**. On iPhone, use Safari → Share → **Add to Home Screen**.

## Deploy to Vercel

`vercel.json` sets the build, a 30 s limit for `/api/transcribe`, and security headers: a strict Content-Security-Policy (scripts, styles and connections only to this site and the Supabase project), `Permissions-Policy: microphone=(self)`, HSTS, `nosniff` and `noindex`. `npm run build && npm run preview` serves the production build with the same headers on http://localhost:4173, so policy problems show up before deploying.

1. At https://vercel.com/new import the `speaksync` GitHub repo (grant Vercel access to it if asked). Vercel detects Vite.
2. Before the first deploy, add Environment Variables (Production and Preview):
   - `GROQ_API_KEY`
   - `ALLOWED_GITHUB_IDS` = `103451383`
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
   - optional `STT_VOCAB`
3. Deploy. In **Settings → Domains** add `stt.mayank-kushwaha.in` and create the DNS record Vercel shows (a CNAME for `stt`) at your domain's DNS provider.
4. In Supabase **Authentication → URL Configuration**: set Site URL to `https://stt.mayank-kushwaha.in` and add `https://stt.mayank-kushwaha.in/**` to Redirect URLs. Keep the local entries for development.
5. Sign in on the PC and the phone at `https://stt.mayank-kushwaha.in`, install it on the phone, then turn off **Allow new users to sign up** in Supabase.

`VITE_*` values are compiled into the page at build time, so redeploy after changing them. If the Supabase project changes, update its address in the Content-Security-Policy in `vercel.json`.

## Accuracy tuning (task 7)

Prompt v2 (`lib/prompt.js`) adds everyday Hindi in Roman script to the tech Hinglish of v1. The phrases are general, not copied from the test sentences. Same 20 recordings, `whisper-large-v3`, `language=en`:

| Group | v1 | v2 |
|---|---|---|
| All (WER / CER) | 10.6% / 2.4% | **8.3% / 1.9%** |
| hi-normal | 37.5% | 20.8% |
| hi-whisper | 25.0% | 10.0% |
| hinglish-whisper | 17.4% | 13.0% |
| en-whisper | 0.0% | 4.2% ("import" heard as "input") |
| hinglish-quiet | 2.4% | 4.9% ("aa" heard as "a") |

Both stay at 100% Roman script. Fixed by v2: "pehre" → "pehle", "hun/ho" → "hoon", "baat mein" → "baad mein", "pilkul" → "bilkul", "hai" → "hain". Still wrong: "main" (I) often comes out as "mein" (in), and whispered "badalna" as "padal na".

### Regression check

```bash
npm run eval:baseline   # save the current production score to eval-baseline.json (committed, numbers only)
npm run eval:check      # re-score and exit 1 if WER rises over 2 points, CER over 1 point, or Roman drops under 95%
```

Results are cached per recording and prompt, so a check costs no Groq quota unless the prompt or the recordings change. Run it after any change to the prompt or cleanup.

## Daily-use features

- **7-day history:** run [`supabase/migrations/002_retention.sql`](supabase/migrations/002_retention.sql) once in the SQL Editor. It schedules a `pg_cron` job that deletes transcripts older than 7 days every night at 03:00 UTC. The app also only loads the last 7 days.
- **Offline queue:** if a clip can't be sent (no signal, Groq rate limit, server down), it's stored in the browser's IndexedDB and sent automatically when the connection is back, when the page is opened again, or on a backoff timer (15 s doubling to 10 min, or Groq's Retry-After). If the text was produced but saving failed, only the text is queued, so the clip isn't billed twice. Up to 20 entries, dropped after 7 days.
- **Edit before copy:** Edit changes the text on this device only, then Copy copies the edited version.
- **Auto-copy (PC):** with the toggle on, new text from another device goes straight to the clipboard. Browsers only allow this while the tab is focused, so in a background tab it copies the moment you switch back.
- **Tab alert:** the tab title shows `(1) New` until you copy the new text.
- **Quota:** the requests Groq says are left today appear under the mic.

## Sync setup (one time)

In the Supabase dashboard open **SQL Editor → New query**, paste [`supabase/migrations/001_transcripts.sql`](supabase/migrations/001_transcripts.sql) and click **Run**. It creates:

- a `transcripts` table (text, duration, device, time),
- Row Level Security so a signed-in user only reads, adds and deletes their own rows, and signed-out visitors get nothing,
- Realtime streaming of inserts and deletes.

Each device saves its transcript straight to the table with its own sign-in token, and the other devices receive it over Supabase Realtime. The newest one sits at the top with a large Copy button; transcripts from another device are marked "New from …" until copied. When a phone wakes up or the connection drops and returns, the list reloads so nothing is missed.

## Sign-in setup (one time)

1. **Supabase project:** create a free project at https://supabase.com/dashboard. From **Project Settings → API Keys**, copy the Project URL and the **publishable** key (`sb_publishable_…`) into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Don't use the secret key; the app never needs it.
2. **GitHub OAuth app:** in Supabase open **Authentication → Sign In / Providers → GitHub** and copy the **Callback URL** (`https://<project-ref>.supabase.co/auth/v1/callback`). Then at https://github.com/settings/developers choose **New OAuth App**:
   - Application name: `SpeakSync`
   - Homepage URL: `http://localhost:5173`
   - Authorization callback URL: the Supabase callback URL
   - Leave **Enable Device Flow** unchecked, register, then **Generate a new client secret**.
3. **Connect them:** back in Supabase's GitHub provider, turn it on, paste the Client ID and Client Secret, and save.
4. **Redirect URLs:** in **Authentication → URL Configuration** set Site URL to `http://localhost:5173` and add these Redirect URLs:
   - `http://localhost:5173/**`
   - `https://<pc-wifi-ip>:5173/**` (for the phone, e.g. `https://10.211.64.78:5173/**`)
5. **Allow-list:** set `ALLOWED_GITHUB_IDS` in `.env` to your GitHub numeric id (`gh api users/<login> --jq .id`).
6. Restart `npm run dev` / `npm run dev:phone`, sign in once on each device.
7. **Lock it:** after your first sign-in, turn off **Allow new users to sign up** in Supabase (Authentication → Sign In / Providers → User Signups). The allow-list already blocks other accounts from the API; this also stops them creating accounts at all.

### How the check works

- The browser signs in with GitHub (PKCE flow) and sends its Supabase access token with every upload.
- The API asks Supabase who the token belongs to (`GET /auth/v1/user`) before reading the audio, so strangers can't spend bandwidth or Groq quota.
- It matches the GitHub numeric id from the user's **identities**, which only the auth server writes. It ignores `user_metadata`, because users can edit that themselves.
- An empty allow-list allows no one. A verified token is trusted for 60 seconds to save a round trip per clip.
- With no Supabase settings the app runs in local-only mode, and the API refuses to run on Vercel.

## Recording on your phone

Browsers only allow the microphone on HTTPS or `localhost`. The phone reaches the PC by its Wi-Fi address, so it needs HTTPS:

```bash
npm run cert        # once: self-signed certificate for localhost + this PC's Wi-Fi IP (valid 30 days)
npm run dev:phone   # serves https://<pc-ip>:5173 on the local network
```

1. Phone and PC on the same Wi-Fi. Some office networks block devices from reaching each other; a phone hotspot works as a fallback.
2. On the phone, open the `Network:` address that `dev:phone` prints, for example `https://10.211.64.78:5173`.
3. The browser warns that the certificate isn't trusted, because it's self-signed. Choose Advanced → Proceed (Chrome) or Show Details → visit this website (Safari).
4. Tap the mic and allow microphone access.

If the PC's Wi-Fi address changes, run `npm run cert` again. Until sign-in exists (task 4), anyone on the same network can use the dev API, so use it on a network you trust.

### How recording works

- Records Opus at 32 kbps (WebM on Chrome/Android, Ogg on Firefox, MP4/AAC on Safari). A 9-second clip is about 35 KB instead of the 350 KB MP3s from task 1, so uploads are much faster.
- Browser noise suppression and auto gain are switched off: noise suppression tends to erase whispers. **Voice boost** (on by default) adds +6 dB and gentle compression instead.
- A level meter shows the mic is hearing you. Clips with no speech aren't sent, which saves quota and avoids Whisper inventing text over silence.
- Keeps the screen awake while recording and stops at 5 minutes.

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
