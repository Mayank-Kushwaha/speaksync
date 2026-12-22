// Scoring helpers for transcripts: word error rate (WER), character error rate
// (CER) and the share of letters written in Roman script.

const LATIN = /[A-Za-z]/g;
const DEVANAGARI = /[\u0900-\u097F]/g;

// Lowercase, drop apostrophes and punctuation, collapse whitespace. Letters,
// combining marks (Devanagari matras) and digits are kept.
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

// Levenshtein distance over two sequences, keeping only two rows in memory.
function editDistance(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let cur = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

const words = (text) => {
  const n = normalize(text);
  return n ? n.split(' ') : [];
};

export function wordErrors(ref, hyp) {
  const r = words(ref);
  return { edits: editDistance(r, words(hyp)), refLen: r.length };
}

export function charErrors(ref, hyp) {
  const r = [...normalize(ref)];
  return { edits: editDistance(r, [...normalize(hyp)]), refLen: r.length };
}

export const rate = ({ edits, refLen }) => (refLen ? edits / refLen : edits ? 1 : 0);

// Corpus-level rate: total edits over total reference length, the standard way
// to report WER across many utterances.
export function corpusRate(list) {
  let edits = 0;
  let refLen = 0;
  for (const e of list) {
    edits += e.edits;
    refLen += e.refLen;
  }
  return rate({ edits, refLen });
}

// 1 = all Roman letters, 0 = all Devanagari, null = no letters at all.
export function romanShare(text) {
  const s = String(text ?? '');
  const latin = (s.match(LATIN) || []).length;
  const deva = (s.match(DEVANAGARI) || []).length;
  return latin + deva ? latin / (latin + deva) : null;
}
