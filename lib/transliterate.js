// Devanagari (Hindi) to Hinglish-style Roman script.
//
// This is a safety net: the tested Groq setting (language=en + Roman prompt)
// already returns Roman script, but a stray Devanagari word should still come
// out readable. It follows common Hinglish spelling ("kaam", "karna", "main",
// "hoon") rather than a scholarly scheme, and applies Hindi schwa deletion so
// "करना" becomes "karna", not "karanaa".

const VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e',
};

const MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};

const CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};

// Consonant + nukta (Unicode normalisation always splits the precomposed forms).
const NUKTA = { 'क': 'q', 'ख': 'kh', 'ग': 'gh', 'ज': 'z', 'ड': 'd', 'ढ': 'dh', 'फ': 'f', 'य': 'y' };

const NUKTA_SIGN = '़';
const VIRAMA = '्';
const NASALS = new Set(['ं', 'ँ']);
const VISARGA = 'ः';
const DIGITS = '०१२३४५६७८९';
const DEVANAGARI_RUN = /[\u0900-\u097F]+/g;

// Final long vowels are written short in Hinglish: "karna", "nahi", "tu".
const FINAL_SHORT = { aa: 'a', ee: 'i', oo: 'u' };
// Nasalised vowels: "main", "mein", "hain", "hoon", "haan".
const NASAL_VOWEL = { a: 'an', aa: 'aan', i: 'in', ee: 'in', u: 'un', oo: 'oon', e: 'ein', ai: 'ain', o: 'on', au: 'aun' };

// Split one Devanagari word into units: a consonant cluster member or an
// independent vowel, each with its vowel (null after a virama).
function units(word) {
  const out = [];
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const last = out[out.length - 1];
    if (CONSONANTS[ch]) {
      const nukta = chars[i + 1] === NUKTA_SIGN;
      if (nukta) i++;
      out.push({
        cons: nukta ? NUKTA[ch] ?? CONSONANTS[ch] : CONSONANTS[ch],
        base: ch,
        vowel: 'a',
        inherent: true,
        joined: last?.vowel === null, // follows a virama, i.e. part of a cluster
        nasal: false,
        tail: '',
      });
    } else if (VOWELS[ch]) {
      out.push({ cons: '', vowel: VOWELS[ch], inherent: false, joined: false, nasal: false, tail: '' });
    } else if (MATRAS[ch] && last?.cons) {
      last.vowel = MATRAS[ch];
      last.inherent = false;
    } else if (ch === VIRAMA && last?.cons) {
      last.vowel = null;
      last.inherent = false;
    } else if (NASALS.has(ch) && last) {
      last.nasal = true;
    } else if (ch === VISARGA && last) {
      last.tail += 'h';
    } else if (DIGITS.includes(ch)) {
      out.push({ cons: '', vowel: '', literal: String(DIGITS.indexOf(ch)), inherent: false, nasal: false, tail: '' });
    } else if (ch === 'ॐ') {
      out.push({ cons: '', vowel: 'om', inherent: false, nasal: false, tail: '' });
    }
    // Other signs (e.g. a stray nukta) are dropped.
  }
  return out;
}

const hasVowel = (u) => u && (u.vowel || u.literal);

function deleteSchwas(us) {
  const n = us.length;
  if (n < 2) return; // "न" stays "na"

  // Word-final inherent "a" is silent ("ghar"), unless it ends a consonant
  // cluster ("mitra") where dropping it is unpronounceable.
  const last = us[n - 1];
  if (last.inherent && !last.joined && !last.nasal) last.vowel = '';

  // Medial: VC(a)CV -> VCCV, scanning right to left so each deletion changes
  // the context for the one before it ("samajhna", "karna", "apna").
  for (let i = n - 2; i >= 1; i--) {
    const u = us[i];
    if (!u.inherent || u.nasal || u.joined) continue;
    const next = us[i + 1];
    if (hasVowel(us[i - 1]) && next.cons && hasVowel(next) && !next.joined) u.vowel = '';
  }
}

function wordToRoman(word) {
  const us = units(word);
  deleteSchwas(us);
  let out = '';
  us.forEach((u, i) => {
    if (u.literal) {
      out += u.literal;
      return;
    }
    const isLast = i === us.length - 1;
    const next = us[i + 1];
    // च्छ is written "chh" in Hinglish ("achha"), not "chchh".
    let cons = u.vowel === null && u.base === 'च' && next?.base === 'छ' ? '' : u.cons;
    let vowel = u.vowel || '';
    if (u.nasal) {
      // Before a labial the nasal is an "m" ("kampyootar"); at a vowel's end
      // it is part of the vowel ("main", "hoon").
      const labial = next && ['p', 'ph', 'b', 'bh', 'm'].includes(next.cons);
      vowel = labial ? `${vowel}m` : NASAL_VOWEL[vowel] ?? `${vowel}n`;
    } else if (isLast && FINAL_SHORT[vowel] && (u.cons || us.length > 1)) {
      // "ka", "ja", "bhi"; a lone vowel letter keeps its length ("aa").
      vowel = FINAL_SHORT[vowel];
    }
    out += cons + vowel + u.tail;
  });
  return out;
}

export function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text ?? ''));
}

export function devanagariToRoman(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/॥|।/g, '.')
    .replace(DEVANAGARI_RUN, (run) => wordToRoman(run));
}
