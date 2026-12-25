// Pure helpers for scripts/eval.mjs, split out so they can be unit tested.
import { createHash } from 'node:crypto';
import { MODELS } from '../lib/groq.js';
import { corpusRate } from '../lib/metrics.js';
import { PROMPTS, ROMAN_PROMPT as DEFAULT_PROMPT } from '../lib/prompt.js';

const ROMAN_PROMPT = PROMPTS.v1;

// Upload types Groq accepts, per its speech-to-text docs.
export { EXT_TO_MIME as AUDIO_TYPES } from '../lib/audio-types.js';

// Ordered so consecutive requests alternate between models; each model has its
// own per-minute limit, so the waits overlap.
export const CONFIGS = [
  { id: 'v3/en+prompt', model: MODELS.accurate, language: 'en', prompt: ROMAN_PROMPT },
  { id: 'turbo/en+prompt', model: MODELS.fast, language: 'en', prompt: ROMAN_PROMPT },
  { id: 'v3/auto+prompt', model: MODELS.accurate, language: null, prompt: ROMAN_PROMPT },
  { id: 'turbo/auto+prompt', model: MODELS.fast, language: null, prompt: ROMAN_PROMPT },
  { id: 'v3/hi', model: MODELS.accurate, language: 'hi', prompt: null },
  { id: 'turbo/hi', model: MODELS.fast, language: 'hi', prompt: null },
  // Task 7: same as v3/en+prompt with the everyday-Hindi prompt.
  { id: 'v3/en+prompt2', model: MODELS.accurate, language: 'en', prompt: PROMPTS.v2 },
];

// Settings compared by default: task 1 kept every option; from task 7 on only
// large-v3 + language=en is in use, so the default run compares prompts.
export const DEFAULT_CONFIG_IDS = ['v3/en+prompt', 'v3/en+prompt2'];

// The setting the API actually uses: large-v3, language=en, default prompt.
export const PRODUCTION_CONFIG_ID = CONFIGS.find(
  (c) => c.model === MODELS.accurate && c.language === 'en' && c.prompt === DEFAULT_PROMPT
)?.id;

/**
 * Compare a production run against the saved baseline. Small tolerances absorb
 * one-word wobbles; anything worse fails.
 */
export function compareToBaseline(current, baseline, { werSlack = 0.02, cerSlack = 0.01, minRoman = 0.95 } = {}) {
  const problems = [];
  if (current.errors > 0) problems.push(`${current.errors} request(s) failed`);
  if (current.n < baseline.n) problems.push(`only ${current.n} of ${baseline.n} recordings were scored`);
  if (current.wer > baseline.wer + werSlack) problems.push(`WER ${pct(current.wer)} is worse than the baseline ${pct(baseline.wer)}`);
  if (current.cer > baseline.cer + cerSlack) problems.push(`CER ${pct(current.cer)} is worse than the baseline ${pct(baseline.cer)}`);
  if (current.roman == null || current.roman < minRoman) problems.push(`Roman output ${pct(current.roman)} is under ${pct(minRoman)}`);
  return { ok: problems.length === 0, problems };
}

export function selectConfigs(list) {
  if (!list) return CONFIGS.filter((c) => DEFAULT_CONFIG_IDS.includes(c.id));
  if (list === 'all') return CONFIGS;
  return list.split(',').map((raw) => {
    const id = raw.trim();
    const found = CONFIGS.find((c) => c.id === id);
    if (!found) {
      throw new Error(`Unknown setting "${id}". Valid: ${CONFIGS.map((c) => c.id).join(', ')}`);
    }
    return found;
  });
}

const NAME_RE = /^(en|hi|hinglish)-(normal|quiet|whisper)-\d+$/;

export function parseSampleName(name) {
  const m = NAME_RE.exec(name);
  return m
    ? { lang: m[1], volume: m[2], group: `${m[1]}-${m[2]}` }
    : { lang: 'other', volume: 'other', group: 'other' };
}

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export const cacheKey = (fileHash, { model, language, prompt }) =>
  sha256([fileHash, model, language || 'auto', prompt || ''].join('|')).slice(0, 32);

const median = (nums) => {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

// One row per setting: corpus WER/CER, mean Roman share, median latency.
export function summarize(rows) {
  const byConfig = new Map();
  for (const r of rows) {
    if (!byConfig.has(r.config)) byConfig.set(r.config, []);
    byConfig.get(r.config).push(r);
  }
  return [...byConfig].map(([config, list]) => {
    const ok = list.filter((r) => !r.error);
    const romans = ok.map((r) => r.roman).filter((v) => v != null);
    return {
      config,
      n: ok.length,
      errors: list.length - ok.length,
      wer: ok.length ? corpusRate(ok.map((r) => r.wordErr)) : null,
      cer: ok.length ? corpusRate(ok.map((r) => r.charErr)) : null,
      roman: romans.length ? romans.reduce((a, b) => a + b, 0) / romans.length : null,
      latencyMs: median(ok.map((r) => r.latencyMs)),
    };
  });
}

// Lowest WER among settings that write Roman script reliably and had no errors;
// latency breaks ties.
export function pickWinner(summary, minRoman = 0.95) {
  return (
    summary
      .filter((s) => s.n > 0 && s.errors === 0 && s.roman != null && s.roman >= minRoman)
      .sort((a, b) => a.wer - b.wer || a.latencyMs - b.latencyMs)[0] ?? null
  );
}

export const pct = (x) => (x == null ? '-' : `${(x * 100).toFixed(1)}%`);

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ');

function table(header, body) {
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n');
}

export function summaryTable(summary) {
  return table(
    ['Setting', 'WER', 'CER', 'Roman', 'Median latency', 'OK', 'Errors'],
    summary.map((s) => [
      s.config,
      pct(s.wer),
      pct(s.cer),
      pct(s.roman),
      s.latencyMs == null ? '-' : `${s.latencyMs} ms`,
      s.n,
      s.errors,
    ])
  );
}

export function buildReport({ rows, summary, winner }) {
  const configs = summary.map((s) => s.config);
  const groups = [...new Set(rows.map((r) => r.group))].sort();
  const groupWer = (group, config) => {
    const ok = rows.filter((r) => r.group === group && r.config === config && !r.error);
    return ok.length ? pct(corpusRate(ok.map((r) => r.wordErr))) : '-';
  };

  const samples = [...new Set(rows.map((r) => r.sample))];
  const details = samples.map((name) => {
    const list = rows.filter((r) => r.sample === name);
    return [
      `### ${name}`,
      '',
      `Reference: ${list[0].ref}`,
      '',
      table(
        ['Setting', 'WER', 'Output'],
        list.map((r) => [
          r.config,
          r.error ? 'error' : pct(corpusRate([r.wordErr])),
          r.error ? r.error : r.text,
        ])
      ),
    ].join('\n');
  });

  return [
    '# SpeakSync accuracy report',
    '',
    `Generated ${new Date().toISOString()}. WER and CER are corpus-level (total edits / total reference length). Roman is the share of letters in Roman script.`,
    '',
    '## Summary',
    '',
    summaryTable(summary),
    '',
    winner
      ? `**Best Roman-script setting:** ${winner.config} (WER ${pct(winner.wer)}, median ${winner.latencyMs} ms).`
      : '**No setting produced reliable Roman-script output (95%+) without errors.**',
    '',
    '## WER by sample group',
    '',
    table(['Group', ...configs], groups.map((g) => [g, ...configs.map((c) => groupWer(g, c))])),
    '',
    '## Per sample',
    '',
    details.join('\n\n'),
    '',
  ].join('\n');
}
