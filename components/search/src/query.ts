// What is searched for (0154): its words, each to be found in any of its forms, its phrases in quotes, to be found
// as they are written, and its patterns between slashes (0593), regular expressions.
import { analyze, stemmed, termOf, unspaced } from './analyze.js';
import { compile, withoutPatterns, type Pattern, type PatternPart } from './patterns.js';
import { quotedParts } from './quotes.js';
import type { Clause } from './words.js';

export interface Query {
  /** One for each word: a document must hold every one. */
  clauses: Clause[];
  /** Phrases a document must hold as written (whatever their case). */
  phrases: string[];
  /** Regular expressions a document must have a match of (whatever its case). */
  patterns: Pattern[];
}

const WORD_END = /[\p{L}\p{M}\p{N}]$/u;
const LETTERS = /^\p{L}+$/u;

/** How many letters a word may be off, by its length: none for short words, where one letter makes another word. */
const typosFor = (term: string) => (!LETTERS.test(term) || unspaced(term) ? 0 : term.length >= 9 ? 2 : term.length >= 5 ? 1 : 0);

/** A word's forms: as it is (accents off, in lower case), and its stem in each language searched. */
function forms(word: string, langs: readonly string[]): string[] {
  return [...new Set([termOf(word, null), ...langs.filter(stemmed).map((l) => termOf(word, l))])];
}

/**
 * A query as clauses, phrases and patterns (a PatternError thrown where one is not a regular expression). `langs`: the
 * languages of the documents searched (each word is also searched for by its stem in each). The last word, if the query
 * ends in it, is taken to be still being typed: words starting with it are found too. A query of no words at all (`->`,
 * `.*`) and no pattern is one phrase.
 */
export function parseQuery(query: string, langs: readonly string[], taken?: PatternPart[]): Query {
  // Its patterns first (patterns.ts): they may hold quotes and spaces; a slash in a phrase is the phrase's. `taken`: they
  // were taken out of the query already (before its conditions were).
  const { patterns: typed, rest: q } = taken ? { patterns: taken, rest: query } : withoutPatterns(query);
  const patterns = typed.filter((p) => p.source).map((p) => compile(p.source, false));
  // Its phrases in quotes (quotes.ts: straight or typographic, or one not closed yet, being typed), each a space in the rest.
  const phrases: string[] = [];
  let rest = '';
  let from = 0;
  for (const p of quotedParts(q)) {
    const phrase = p.inner.trim();
    if (phrase) phrases.push(phrase);
    rest += `${q.slice(from, p.start)} `;
    from = p.end;
  }
  rest += q.slice(from);
  const clauses: Clause[] = [];
  for (const p of phrases) {
    for (const t of analyze(p, null, true)) clauses.push({ terms: unspaced(t.term) ? [t.term] : forms(p.slice(t.start, t.end), langs) });
  }
  const words = analyze(rest, null, true);
  // Being typed: the query ends in its last word (not in a space, nor in a phrase, which leaves a space in `rest`).
  const typing = WORD_END.test(q);
  words.forEach((t, i) => {
    const last = typing && i === words.length - 1 && t.end === rest.length;
    if (unspaced(t.term)) {
      // One character of Chinese or Japanese is found where it begins a pair (or ends a run).
      clauses.push({ terms: [t.term], prefix: last || Array.from(t.term).length === 1 });
      return;
    }
    const terms = forms(rest.slice(t.start, t.end), langs);
    clauses.push({ terms, prefix: last, typos: typosFor(terms[0]!) });
  });
  if (!clauses.length && !phrases.length && !typed.length && q.trim()) phrases.push(q.trim());
  return { clauses, phrases, patterns };
}
