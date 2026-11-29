// Words, for searching (0152): a text cut into the terms it is indexed by, in any language.
//
// Every script gets the same base: words cut at what is not a letter, mark or digit; case and the
// width of characters made one (NFKC); accents taken off letters of the scripts where they are
// accents (Latin, Greek, Cyrillic, Arabic's and Hebrew's vowel marks), never off those where marks
// are letters (Devanagari's vowel signs, say). Where words are not cut by spaces, Chinese and
// Japanese are indexed by pairs of characters (and each run's last character on its own), so a word
// is found inside a longer one; Thai, Lao, Khmer and Burmese are cut into words by the system's own
// word breaker (Intl.Segmenter). On top of that, where a document's language has a Snowball stemmer
// (28 of them), words are indexed by their stem: "tides" and "tide" are one term.
//
// A document's language is its header's (`lang: de`), or else detected from its words (franc).
// Each term keeps where it is in the text, so what was found is shown as it is written.

/** A term and where in the text the word it is made from is (UTF-16 offsets, end exclusive). */
export interface Token {
  term: string;
  start: number;
  end: number;
}

type Stem = (word: string) => string;

/** The languages with a stemmer, by their two-letter code (ISO 639-1), each loaded when first wanted. */
const STEMMERS: Record<string, () => Promise<{ stemmer: Stem }>> = {
  ar: () => import('@orama/stemmers/arabic'),
  bg: () => import('@orama/stemmers/bulgarian'),
  da: () => import('@orama/stemmers/danish'),
  de: () => import('@orama/stemmers/german'),
  el: () => import('@orama/stemmers/greek'),
  en: () => import('@orama/stemmers/english'),
  es: () => import('@orama/stemmers/spanish'),
  fi: () => import('@orama/stemmers/finnish'),
  fr: () => import('@orama/stemmers/french'),
  ga: () => import('@orama/stemmers/irish'),
  hi: () => import('@orama/stemmers/indian'),
  hu: () => import('@orama/stemmers/hungarian'),
  hy: () => import('@orama/stemmers/armenian'),
  id: () => import('@orama/stemmers/indonesian'),
  it: () => import('@orama/stemmers/italian'),
  lt: () => import('@orama/stemmers/lithuanian'),
  ne: () => import('@orama/stemmers/nepali'),
  nl: () => import('@orama/stemmers/dutch'),
  no: () => import('@orama/stemmers/norwegian'),
  pt: () => import('@orama/stemmers/portuguese'),
  ro: () => import('@orama/stemmers/romanian'),
  ru: () => import('@orama/stemmers/russian'),
  sa: () => import('@orama/stemmers/sanskrit'),
  sr: () => import('@orama/stemmers/serbian'),
  sv: () => import('@orama/stemmers/swedish'),
  ta: () => import('@orama/stemmers/tamil'),
  tr: () => import('@orama/stemmers/turkish'),
  uk: () => import('@orama/stemmers/ukrainian'),
};

/** franc's codes (ISO 639-3) for the languages with a stemmer. */
const FROM_639_3: Record<string, string> = {
  arb: 'ar', ara: 'ar', bul: 'bg', dan: 'da', deu: 'de', ell: 'el', eng: 'en', spa: 'es', fin: 'fi', fra: 'fr',
  gle: 'ga', hin: 'hi', hun: 'hu', hye: 'hy', ind: 'id', ita: 'it', lit: 'lt', npi: 'ne', nep: 'ne', nld: 'nl',
  nob: 'no', nno: 'no', nor: 'no', por: 'pt', ron: 'ro', rus: 'ru', san: 'sa', srp: 'sr', swe: 'sv', tam: 'ta',
  tur: 'tr', ukr: 'uk',
};
/** Two-letter codes that mean a language with a stemmer under another code. */
const ALIASES: Record<string, string> = { nb: 'no', nn: 'no' };

const loaded = new Map<string, Stem>();

/** Whether a language (by code) is stemmed. */
export const stemmed = (lang: string | null): boolean => !!lang && lang in STEMMERS;

/** Load a language's stemmer, if it has one, so that analyze() can stem it. */
export async function loadStemmer(lang: string | null): Promise<void> {
  if (!lang || !(lang in STEMMERS) || loaded.has(lang)) return;
  loaded.set(lang, (await STEMMERS[lang]!()).stemmer);
}

/**
 * A language as a header names it (BCP 47: `en-GB`, `pt-BR`, `de`; or a name pandoc would not take, which is kept as
 * given): its language code, in lower case. Undefined for none.
 */
export function declaredLanguage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const code = value.trim().toLowerCase().split(/[-_]/)[0]!;
  return ALIASES[code] ?? code;
}

/** Fewer characters than this are too few to tell a language by. */
const DETECT_MIN = 40;
/** At most this much of a text is looked at to tell its language. */
const DETECT_SAMPLE = 800;

let francModule: typeof import('franc') | null = null;
/** Load what tells a language from a text. */
export async function loadDetector(): Promise<void> {
  francModule ??= await import('franc');
}

/**
 * The language of a text's words, as a two-letter code where it has one (`en`, `de`), or franc's three-letter code
 * (`pol`, `cmn`); null where it cannot be told (too few words). loadDetector() first.
 */
export function detectLanguage(words: string): string | null {
  if (!francModule) throw new Error('loadDetector() first');
  const sample = words.slice(0, DETECT_SAMPLE);
  if (sample.replace(/[^\p{L}]/gu, '').length < DETECT_MIN) return null;
  // Scots is told from English by few words, and short English is often taken for it (Scots has no stemmer).
  const code = francModule.franc(sample, { minLength: DETECT_MIN, ignore: ['sco'] });
  return code === 'und' ? null : (FROM_639_3[code] ?? code);
}

// ---------------------------------------------------------------------------
// Cutting a text into terms

/** Characters of the scripts not cut into words by spaces. */
const PAIRED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const SEGMENTED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/** Longer words are not indexed (an address, a key, an encoded image). */
const MAX_WORD = 60;

let segmenter: Intl.Segmenter | null = null;

/** Terms already worked out, by language: most words of a text are words it has had before. */
const terms = new Map<string, Map<string, string>>();
/** Forgotten past this many words in a language (a cache, not a dictionary). */
const MAX_REMEMBERED = 200_000;

/** A language's terms worked out so far, and its stemmer: one per language, for many words. */
interface Terms {
  known: Map<string, string>;
  stem: Stem | undefined;
}

function termsOf(lang: string | null): Terms {
  const key = lang && loaded.has(lang) ? lang : '';
  let known = terms.get(key);
  if (!known) terms.set(key, (known = new Map()));
  return { known, stem: key ? loaded.get(key) : undefined };
}

function termIn(t: Terms, word: string): string {
  const had = t.known.get(word);
  if (had !== undefined) return had;
  const lower = word.normalize('NFKC').toLowerCase();
  // Words with digits are names of things (2026, b12, covid19): kept whole.
  const term = fold(t.stem && !/\d/.test(lower) ? t.stem(lower) : lower);
  if (t.known.size >= MAX_REMEMBERED) t.known.clear();
  t.known.set(word, term);
  return term;
}

/** A word's term: in lower case (NFKC), stemmed in its language, its accents taken off. */
export function termOf(word: string, lang: string | null): string {
  return termIn(termsOf(lang), word);
}

/** Where accents are accents, not letters: they come off. */
const ACCENTED = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hebrew}]/u;
const MARK = /\p{M}/u;
const PLAIN = /^[a-z0-9]*$/;
const LETTERS: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i', ς: 'σ', ſ: 's', 'ـ': '' };
const ALEF = /[أإآٱ]/g;

/** A term without its accents (in lower case already), and with letters written in more than one way made one. */
export function fold(term: string): string {
  if (PLAIN.test(term)) return term;
  let out = '';
  let base = '';
  for (const ch of term.normalize('NFD')) {
    if (MARK.test(ch)) {
      if (!ACCENTED.test(base)) out += ch;
      continue;
    }
    base = ch;
    out += LETTERS[ch] ?? ch;
  }
  return out.normalize('NFC').replace(ALEF, 'ا');
}

/**
 * Terms of a run of Chinese or Japanese: each pair of characters, and the last on its own (so one character is found
 * by prefix). In a query, a run of more than one is its pairs alone (its last character need not end a run where found).
 */
function pairs(run: string, at: number, out: Token[], query: boolean): void {
  const chars = Array.from(run);
  let offset = at;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const next = chars[i + 1];
    if (next !== undefined) out.push({ term: fold((c + next).normalize('NFKC')), start: offset, end: offset + c.length + next.length });
    else if (!query || chars.length === 1) out.push({ term: fold(c.normalize('NFKC')), start: offset, end: offset + c.length });
    offset += c.length;
  }
}

/** Terms of a run of Thai, Lao, Khmer or Burmese: its words, as the system cuts them. */
function segmented(run: string, at: number, out: Token[]): void {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  for (const s of segmenter.segment(run)) {
    if (s.isWordLike) out.push({ term: fold(s.segment.normalize('NFKC').toLowerCase()), start: at + s.index, end: at + s.index + s.segment.length });
  }
}

/** How a part of a run is cut into terms. */
type Cut = 'paired' | 'segmented' | 'spaced';

/** A run of word characters that mixes scripts with and without spaces: each part as its script is cut. */
function mixed(run: string, at: number, t: Terms, out: Token[], query: boolean): void {
  let start = 0;
  let kind = null as Cut | null;
  const flush = (end: number) => {
    if (kind === null || end === start) return;
    const part = run.slice(start, end);
    if (kind === 'paired') pairs(part, at + start, out, query);
    else if (kind === 'segmented') segmented(part, at + start, out);
    else if (part.length <= MAX_WORD) out.push({ term: termIn(t, part), start: at + start, end: at + end });
  };
  let i = 0;
  for (const ch of run) {
    // A mark goes with what it marks.
    const k: Cut = MARK.test(ch) && kind ? kind : PAIRED.test(ch) ? 'paired' : SEGMENTED.test(ch) ? 'segmented' : 'spaced';
    if (k !== kind) {
      flush(i);
      start = i;
      kind = k;
    }
    i += ch.length;
  }
  flush(run.length);
}

/** What each UTF-16 unit of the Basic Multilingual Plane is, worked out once each: */
const UNKNOWN = 0;
/** not of a word, */
const OTHER = 1;
/** of a word of a script with spaces, */
const SPACED = 2;
/** or of one without. */
const UNSPACED_UNIT = 3;
const units = new Uint8Array(0x10000);
const ONE_WORD_CHAR = /^[\p{L}\p{M}\p{N}]$/u;

function classOf(ch: string): number {
  return !ONE_WORD_CHAR.test(ch) ? OTHER : UNSPACED.test(ch) ? UNSPACED_UNIT : SPACED;
}

/**
 * A text's terms, in order, each with where its word is: given to `emit`. Load the language's stemmer first
 * (loadStemmer). `query`: the text is what is searched for (see pairs()). Most texts are mostly ASCII: their characters
 * are told apart without a regular expression, and others from a table filled as they are met.
 */
export function scan(text: string, lang: string | null, emit: (term: string, start: number, end: number) => void, query = false): void {
  const n = text.length;
  const t = termsOf(lang);
  let i = 0;
  while (i < n) {
    // To the start of a word.
    let start = -1;
    let unspacedRun = false;
    while (i < n) {
      const c = text.charCodeAt(i);
      let k: number;
      let width = 1;
      if (c < 0x80) k = (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) ? SPACED : OTHER;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < n) {
        // Beyond the plane: rare, asked each time.
        width = 2;
        k = classOf(text.slice(i, i + 2));
      } else {
        k = units[c]!;
        if (k === UNKNOWN) units[c] = k = classOf(text[i]!);
      }
      if (k === OTHER) {
        if (start >= 0) break;
      } else {
        if (start < 0) start = i;
        if (k === UNSPACED_UNIT) unspacedRun = true;
      }
      i += width;
    }
    if (start < 0) return;
    const run = text.slice(start, i);
    if (unspacedRun) {
      const out: Token[] = [];
      mixed(run, start, t, out, query);
      for (const o of out) emit(o.term, o.start, o.end);
    } else if (run.length <= MAX_WORD) emit(termIn(t, run), start, i);
  }
}

/** A text's terms, in order, each with where its word is (see scan()). */
export function analyze(text: string, lang: string | null, query = false): Token[] {
  const out: Token[] = [];
  scan(text, lang, (term, start, end) => out.push({ term, start, end }), query);
  return out;
}

/** Whether a term is of a script cut without spaces (searched for as it is, never with a typo allowed). */
export const unspaced = (term: string): boolean => UNSPACED.test(term);
