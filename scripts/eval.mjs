#!/usr/bin/env node
// Accuracy harness (task 1). Sends every recording in samples/ through several
// Groq Whisper settings and scores each result against its reference text.
//
//   npm run eval:init            write the sentences to read aloud into samples/
//   npm run eval -- --dry-run    check samples and quota use without calling Groq
//   npm run eval                 run, then write samples/results.md and results.json
//
// Options: --fresh (ignore the cache), --configs v3/en+prompt,turbo/hi,
//          --dir <folder> (default: samples)
//
// Successful responses are cached in samples/.cache, so re-running only sends
// new or changed recordings and costs no quota for the rest.

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { MAX_FILE_BYTES, transcribe } from '../lib/groq.js';
import { charErrors, rate, romanShare, wordErrors } from '../lib/metrics.js';
import { DEFAULT_PROMPT_VERSION } from '../lib/prompt.js';
import {
  AUDIO_TYPES,
  buildReport,
  cacheKey,
  compareToBaseline,
  PRODUCTION_CONFIG_ID,
  parseSampleName,
  pct,
  pickWinner,
  selectConfigs,
  sha256,
  summarize,
  summaryTable,
} from './eval-lib.mjs';

// Groq free-tier limits for each Whisper model, as listed at
// https://console.groq.com/docs/rate-limits. Your console shows your exact limits.
const FREE_REQUESTS_PER_DAY = 100;
const FREE_AUDIO_SECONDS_PER_HOUR = 1800;
const MIN_BILLED_SECONDS = 10; // every request is billed as at least 10 s
const MIN_INTERVAL_MS = 6500; // 10 requests/min per model, with a margin

// Sentences to read aloud. Names follow <language>-<volume>-<nn>. No numbers,
// because "das" vs "10" would count as an error without telling us anything.
const SENTENCES = {
  'en-normal-01': 'Create a React hook that fetches the user profile and caches it in local storage.',
  'en-normal-02': 'Refactor the login form so the submit button is disabled while the request is pending.',
  'en-quiet-01': 'Add a loading skeleton to the dashboard and remove the old spinner component.',
  'en-quiet-02': 'Write unit tests for the date formatting helper and cover the empty input case.',
  'en-whisper-01': 'Rename the config file and update every import that points to it.',
  'en-whisper-02': 'Check why the build fails on Vercel but works on my machine.',
  'hinglish-normal-01': 'Is component mein useEffect hata do aur data ko server se fetch karo.',
  'hinglish-normal-02': 'Login page ka button mobile par chhota dikh raha hai, usko thoda bada kar do.',
  'hinglish-normal-03': 'Supabase table mein ek naya column add karo jo created at time store kare.',
  'hinglish-quiet-01': 'API se error aa raha hai, pehle console log check karo phir fix batao.',
  'hinglish-quiet-02': 'Dark mode toggle header mein daal do aur preference local storage mein save karo.',
  'hinglish-quiet-03': 'Yeh function bahut slow hai, isko optimize karo aur extra loop hata do.',
  'hinglish-whisper-01': 'Saare TypeScript errors theek karo lekin logic bilkul mat badalna.',
  'hinglish-whisper-02': 'Commit message likh do aur changes ko main branch par push kar do.',
  'hi-normal-01': 'Kal subah sabse pehle mujhe yaad dila dena ki report bhejni hai.',
  'hi-normal-02': 'Aaj ka kaam khatam karke main ghar ke liye nikal raha hoon.',
  'hi-quiet-01': 'Is hafte humein naya feature poora karna hai aur sabko batana hai.',
  'hi-quiet-02': 'Mujhe thoda samay chahiye, main aapko shaam tak jawab deta hoon.',
  'hi-whisper-01': 'Dhyan se suno, yeh baat kisi aur ko mat batana.',
  'hi-whisper-02': 'Main abhi meeting mein hoon, baad mein baat karte hain.',
};

if (typeof process.loadEnvFile === 'function' && existsSync('.env')) process.loadEnvFile('.env');

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'dry-run': { type: 'boolean', default: false },
    fresh: { type: 'boolean', default: false },
    configs: { type: 'string' },
    dir: { type: 'string', default: 'samples' },
  },
});

const command = positionals[0] ?? 'run';
const dir = resolve(opts.dir);
// Numbers only (no transcripts), so it is safe to commit.
const BASELINE_FILE = resolve('eval-baseline.json');

if (command === 'init') await init();
else if (command === 'run') await run();
else if (command === 'baseline' || command === 'check') await regression(command);
else {
  console.error(`Unknown command "${command}". Use "init", "run", "baseline" or "check".`);
  process.exitCode = 1;
}

// baseline: score the production setting and save it as the bar to beat.
// check: score it again and fail (exit 1) if accuracy dropped. Cached results
// are reused, so a check costs no quota unless the prompt or recordings change.
async function regression(mode) {
  if (!PRODUCTION_CONFIG_ID) {
    console.error('The API prompt matches no eval setting. Add it to CONFIGS in scripts/eval-lib.mjs.');
    process.exitCode = 1;
    return;
  }
  const summary = await run({ only: PRODUCTION_CONFIG_ID });
  const current = summary?.find((s) => s.config === PRODUCTION_CONFIG_ID);
  if (!current) {
    process.exitCode = 1;
    return;
  }

  if (mode === 'baseline') {
    const saved = {
      config: PRODUCTION_CONFIG_ID,
      promptVersion: DEFAULT_PROMPT_VERSION,
      n: current.n,
      wer: current.wer,
      cer: current.cer,
      roman: current.roman,
      savedAt: new Date().toISOString(),
    };
    await writeFile(BASELINE_FILE, `${JSON.stringify(saved, null, 2)}\n`);
    console.log(`Baseline saved: WER ${pct(saved.wer)}, CER ${pct(saved.cer)}, Roman ${pct(saved.roman)} (${saved.n} recordings).`);
    return;
  }

  if (!existsSync(BASELINE_FILE)) {
    console.error('No eval-baseline.json yet. Run "npm run eval:baseline" first.');
    process.exitCode = 1;
    return;
  }
  const baseline = JSON.parse(await readFile(BASELINE_FILE, 'utf8'));
  const { ok, problems } = compareToBaseline(current, baseline);
  console.log(`Baseline (${baseline.promptVersion}): WER ${pct(baseline.wer)}, CER ${pct(baseline.cer)}`);
  console.log(`Now (${DEFAULT_PROMPT_VERSION}):      WER ${pct(current.wer)}, CER ${pct(current.cer)}, Roman ${pct(current.roman)}`);
  if (ok) {
    console.log('PASS: accuracy is at or better than the baseline.');
  } else {
    for (const p of problems) console.error(`FAIL: ${p}`);
    process.exitCode = 1;
  }
}

async function init() {
  await mkdir(dir, { recursive: true });
  let created = 0;
  for (const [name, text] of Object.entries(SENTENCES)) {
    const file = join(dir, `${name}.txt`);
    if (existsSync(file)) continue;
    await writeFile(file, `${text}\n`);
    created++;
  }
  console.log(`${created} reference file(s) written to ${dir} (existing files kept).`);
  console.log('Record each sentence into an audio file with the same name, e.g. hinglish-quiet-01.m4a');
}

async function loadSamples() {
  if (!existsSync(dir)) return { samples: [], skipped: [`${dir} does not exist; run "npm run eval:init"`] };
  const samples = [];
  const skipped = [];
  for (const file of (await readdir(dir)).sort()) {
    const ext = extname(file).toLowerCase();
    if (!AUDIO_TYPES[ext]) continue;
    const name = file.slice(0, -ext.length);
    const refPath = join(dir, `${name}.txt`);
    if (!existsSync(refPath)) {
      skipped.push(`${file}: no ${name}.txt reference`);
      continue;
    }
    const ref = (await readFile(refPath, 'utf8')).trim();
    if (!ref) {
      skipped.push(`${file}: ${name}.txt is empty`);
      continue;
    }
    const bytes = await readFile(join(dir, file));
    if (bytes.length > MAX_FILE_BYTES) {
      skipped.push(`${file}: over the 25 MB free-tier limit`);
      continue;
    }
    samples.push({ name, file, ext, bytes, ref, ...parseSampleName(name) });
  }
  return { samples, skipped };
}

async function run({ only } = {}) {
  let configs;
  try {
    configs = selectConfigs(only ?? opts.configs);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }
  const { samples, skipped } = await loadSamples();
  for (const s of skipped) console.warn(`skip  ${s}`);
  if (!samples.length) {
    console.error(`No usable recordings in ${dir}. Run "npm run eval:init", then record each sentence.`);
    process.exitCode = 1;
    return;
  }

  const cacheDir = join(dir, '.cache');
  const jobs = [];
  for (const s of samples) {
    const fileHash = sha256(s.bytes);
    for (const c of configs) jobs.push({ s, c, cachePath: join(cacheDir, `${cacheKey(fileHash, c)}.json`) });
  }
  const toSend = jobs.filter((j) => opts.fresh || !existsSync(j.cachePath));

  console.log(
    `${samples.length} recording(s) x ${configs.length} setting(s) = ${jobs.length} result(s); ` +
      `${jobs.length - toSend.length} cached, ${toSend.length} to send`
  );
  const perModel = {};
  for (const j of toSend) perModel[j.c.model] = (perModel[j.c.model] || 0) + 1;
  for (const [model, n] of Object.entries(perModel)) {
    const billed = n * MIN_BILLED_SECONDS;
    console.log(`  ${model}: ${n} request(s), at least ${billed} billed audio seconds`);
    if (n > FREE_REQUESTS_PER_DAY) console.warn(`  warning: over the free ${FREE_REQUESTS_PER_DAY} requests/day for this model`);
    if (billed > FREE_AUDIO_SECONDS_PER_HOUR) console.warn(`  warning: may exceed the free ${FREE_AUDIO_SECONDS_PER_HOUR} audio seconds/hour`);
  }
  if (toSend.length) {
    const minutes = Math.ceil((Math.max(...Object.values(perModel)) * MIN_INTERVAL_MS) / 60000);
    console.log(`  about ${minutes} min, paced to stay under 10 requests/min per model`);
  }
  if (opts['dry-run']) return;

  const apiKey = process.env.GROQ_API_KEY;
  if (toSend.length && !apiKey) {
    console.error('GROQ_API_KEY is missing. Copy .env.example to .env and add a key from https://console.groq.com/keys');
    process.exitCode = 1;
    return;
  }

  await mkdir(cacheDir, { recursive: true });
  const lastCall = {};
  const exhausted = new Set();
  const remaining = {};
  const rows = [];

  for (const [i, { s, c, cachePath }] of jobs.entries()) {
    const row = { sample: s.name, group: s.group, config: c.id, ref: s.ref };
    const tag = `[${i + 1}/${jobs.length}] ${s.name.padEnd(20)} ${c.id.padEnd(18)}`;
    try {
      let out;
      if (!opts.fresh && existsSync(cachePath)) {
        out = JSON.parse(await readFile(cachePath, 'utf8'));
        row.cached = true;
      } else if (exhausted.has(c.model)) {
        throw new Error(`skipped, ${c.model} is rate limited`);
      } else {
        const waitMs = (lastCall[c.model] ?? 0) + MIN_INTERVAL_MS - Date.now();
        if (waitMs > 0) await sleep(waitMs);
        lastCall[c.model] = Date.now();
        out = await transcribe({
          audio: new Blob([s.bytes], { type: AUDIO_TYPES[s.ext] }),
          filename: s.file,
          model: c.model,
          language: c.language,
          prompt: c.prompt,
          apiKey,
        });
        await writeFile(cachePath, JSON.stringify(out));
        if (out.remainingRequests != null) remaining[c.model] = out.remainingRequests;
      }
      row.text = out.text;
      row.latencyMs = out.latencyMs;
      row.wordErr = wordErrors(s.ref, out.text);
      row.charErr = charErrors(s.ref, out.text);
      row.roman = romanShare(out.text);
      console.log(`${tag} WER ${pct(rate(row.wordErr)).padStart(6)}  ${String(out.latencyMs).padStart(5)} ms${row.cached ? '  (cached)' : ''}`);
    } catch (err) {
      row.error = err.message;
      if (err.status === 429) exhausted.add(c.model);
      console.warn(`${tag} error: ${err.message}`);
    }
    rows.push(row);
  }

  const summary = summarize(rows);
  const winner = pickWinner(summary);
  await writeFile(join(dir, 'results.md'), buildReport({ rows, summary, winner }));
  await writeFile(join(dir, 'results.json'), JSON.stringify({ summary, rows }, null, 2));

  console.log(`\n${summaryTable(summary)}\n`);
  console.log(
    winner
      ? `Best Roman-script setting: ${winner.config} (WER ${pct(winner.wer)}, median ${winner.latencyMs} ms)`
      : 'No setting produced reliable Roman-script output (95%+) without errors.'
  );
  for (const [model, n] of Object.entries(remaining)) console.log(`Groq requests left today for ${model}: ${n}`);
  console.log(`Full report: ${join(dir, 'results.md')}`);
  return summary;
}
