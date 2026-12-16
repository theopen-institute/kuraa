// Words, for searching (0154): a text cut into the terms it is indexed by, in any language.
//
// Every script gets the same base: words as the system's word breaker cuts them (Intl.Segmenter: ICU, by Unicode's
// rules); case and the width of characters made one (NFKC); accents taken off letters of the scripts where they are
// accents (Latin, Greek, Cyrillic, Arabic's and Hebrew's vowel marks), never off those where marks are letters
// (Devanagari's vowel signs, say). Chinese and Japanese are indexed by pairs of characters, as Lucene's CJK bigram
// filter does, so a word is found inside a longer one. On top of that, where a document's language has a Snowball
// stemmer (28 of them), words are indexed by their stem: "tides" and "tide" are one term.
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
const PAIRED = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/**
 * What is not a letter, mark or digit inside a word: ICU keeps "l'eau", "don't", "13.45" and "U.S." whole, and they are
 * cut there (so "eau" is found in "l'eau", and a table of figures is not a dictionary of its numbers).
 */
const INSIDE = /[^\p{L}\p{M}\p{N}]/u;
const PARTS = /[\p{L}\p{M}\p{N}]+/gu;
/** Longer words are not indexed (an address, a key, an encoded image). */
const MAX_WORD = 60;

let segmenter: Intl.Segmenter | null = null;

/**
 * Whether ICU's word breaker can be used here. A Node built with ICU's English data alone (`small-icu`: the desktop
 * app's own, 0135) has none of its rules, and making an Intl.Segmenter there crashes the process outright (signal 11:
 * the desktop app's hub stopped on the first document it indexed). There, words are cut by Unicode's letters and
 * digits instead (fallbackSegments): the same for words between spaces; Thai, Lao, Khmer and Burmese, which need the
 * word breaker's dictionaries, are cut at spaces and punctuation alone. A page always has the system's own ICU.
 */
const hasWordBreaker = (): boolean =>
  !(globalThis as { process?: { config?: { variables?: { icu_small?: unknown } } } }).process?.config?.variables?.icu_small && typeof Intl.Segmenter === 'function';
let wordBreaker = hasWordBreaker();
/** For tests: as on a Node without ICU's word breaker (false), or as it is here (null). */
export function useWordBreaker(on: boolean | null): void {
  wordBreaker = on ?? hasWordBreaker();
}

/** Chinese and Japanese runs, then runs of letters, marks and digits: words where there is no word breaker. */
const FALLBACK_WORDS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[\p{L}\p{M}\p{N}])+/gu;

/** A text cut as Intl.Segmenter cuts it, where it cannot be used (see wordBreaker): words, and what is between them. */
function* fallbackSegments(text: string): Generator<{ segment: string; index: number; isWordLike: boolean }> {
  let at = 0;
  for (const m of text.matchAll(FALLBACK_WORDS)) {
    if (m.index > at) yield { segment: text.slice(at, m.index), index: at, isWordLike: false };
    yield { segment: m[0], index: m.index, isWordLike: true };
    at = m.index + m[0].length;
  }
  if (at < text.length) yield { segment: text.slice(at), index: at, isWordLike: false };
}

/** A text's words and what is between them: by ICU's word breaker where it can be used, else fallbackSegments. */
function segmentsOf(text: string): Iterable<{ segment: string; index: number; isWordLike?: boolean }> {
  if (!wordBreaker) return fallbackSegments(text);
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  return segmenter.segment(text);
}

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
 * Terms of a run of Chinese or Japanese, as Lucene's CJK bigram filter makes them: each pair of characters, and the
 * last on its own (so one character is found by prefix), whatever words the word breaker cut it into. In a query, a
 * run of more than one is its pairs alone (its last character need not end a run where it is found).
 */
function pairs(run: string, at: number, emit: (term: string, start: number, end: number) => void, query: boolean): void {
  const chars = Array.from(run);
  let offset = at;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const next = chars[i + 1];
    if (next !== undefined) emit(fold((c + next).normalize('NFKC')), offset, offset + c.length + next.length);
    else if (!query || chars.length === 1) emit(fold(c.normalize('NFKC')), offset, offset + c.length);
    offset += c.length;
  }
}

/**
 * A text's terms, in order, each with where its word is: given to `emit`. Words are as the system's word breaker
 * (Intl.Segmenter: ICU, by Unicode's rules, with dictionaries for Thai, Lao, Khmer and Burmese) cuts them, or, where
 * there is none (wordBreaker), by Unicode's letters and digits; Chinese and
 * Japanese in pairs of characters (pairs()). Load the language's stemmer first (loadStemmer). `query`: the text is
 * what is searched for.
 */
export function scan(text: string, lang: string | null, emit: (term: string, start: number, end: number) => void, query = false): void {
  const t = termsOf(lang);
  // Chinese and Japanese words next to each other, as one run.
  let run = '';
  let runAt = 0;
  const flush = () => {
    if (run) pairs(run, runAt, emit, query);
    run = '';
  };
  for (const s of segmentsOf(text)) {
    if (!s.isWordLike) {
      flush();
      continue;
    }
    const word = s.segment;
    if (PAIRED.test(word)) {
      if (!run) runAt = s.index;
      run += word;
      continue;
    }
    flush();
    if (word.length > MAX_WORD) continue;
    if (!INSIDE.test(word)) {
      emit(termIn(t, word), s.index, s.index + word.length);
      continue;
    }
    for (const m of word.matchAll(PARTS)) emit(termIn(t, m[0]), s.index + m.index, s.index + m.index + m[0].length);
  }
  flush();
}

/** A text's terms, in order, each with where its word is (see scan()). */
export function analyze(text: string, lang: string | null, query = false): Token[] {
  const out: Token[] = [];
  scan(text, lang, (term, start, end) => out.push({ term, start, end }), query);
  return out;
}

/** Whether a term is of a script cut without spaces (searched for as it is, never with a typo allowed). */
export const unspaced = (term: string): boolean => UNSPACED.test(term);
