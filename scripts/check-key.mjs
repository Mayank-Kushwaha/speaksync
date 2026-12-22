#!/usr/bin/env node
// Confirms GROQ_API_KEY works by listing models (free, uses no audio quota)
// and checks that both Whisper models are available to this key.
//   npm run check-key
import { existsSync } from 'node:fs';
import { MODELS } from '../lib/groq.js';

if (typeof process.loadEnvFile === 'function' && existsSync('.env')) process.loadEnvFile('.env');

const key = process.env.GROQ_API_KEY;
if (!key) {
  console.error('GROQ_API_KEY is missing. Copy .env.example to .env and add a key from https://console.groq.com/keys');
  process.exit(1);
}

const res = await fetch('https://api.groq.com/openai/v1/models', {
  headers: { Authorization: `Bearer ${key}` },
});
if (!res.ok) {
  const detail = await res.json().catch(() => null);
  console.error(`Key rejected: HTTP ${res.status}${detail?.error?.message ? ` (${detail.error.message})` : ''}`);
  process.exit(1);
}

const ids = new Set((await res.json()).data.map((m) => m.id));
let ok = true;
for (const model of Object.values(MODELS)) {
  const found = ids.has(model);
  ok &&= found;
  console.log(`${found ? 'ok     ' : 'MISSING'} ${model}`);
}
console.log(ok ? 'Key works and both Whisper models are available.' : 'Key works, but a Whisper model is missing for this account.');
process.exitCode = ok ? 0 : 1;
