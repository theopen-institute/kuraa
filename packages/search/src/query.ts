// What is searched for (0154): its words, each to be found in any of its forms, and its phrases in quotes, to be found
// as they are written.
import { analyze, stemmed, termOf, unspaced } from './analyze.js';
import type { Clause } from './words.js';

export interface Query {
  /** One for each word: a document must hold every one. */
  clauses: Clause[];
  /** Phrases a document must hold as written (whatever their case). */
  phrases: string[];
}

/** A phrase in quotes, straight or typographic, or one whose quote is not closed yet (being typed). */
const QUOTED = /"([^"]*)"|“([^”]*)”|„([^“”]*)[“”]|«([^»]*)»|"([^"]*)$|“([^”]*)$|„([^“”]*)$|«([^»]*)$/g;
const WORD_END = /[\p{L}\p{M}\p{N}]$/u;
const LETTERS = /^\p{L}+$/u;

/** How many letters a word may be off, by its length: none for short words, where one letter makes another word. */
const typosFor = (term: string) => (!LETTERS.test(term) || unspaced(term) ? 0 : term.length >= 9 ? 2 : term.length >= 5 ? 1 : 0);

/** A word's forms: as it is (accents off, in lower case), and its stem in each language searched. */
function forms(word: string, langs: readonly string[]): string[] {
  return [...new Set([termOf(word, null), ...langs.filter(stemmed).map((l) => termOf(word, l))])];
}

/**
 * A query as clauses and phrases. `langs`: the languages of the documents searched (each word is also searched for
 * by its stem in each). The last word, if the query ends in it, is taken to be still being typed: words starting with
 * it are found too. A query of no words at all (`->`, `.*`) is one phrase.
 */
export function parseQuery(q: string, langs: readonly string[]): Query {
  const phrases: string[] = [];
  const rest = q.replace(QUOTED, (...m: unknown[]) => {
    const phrase = (m.slice(1, 9).find((x) => typeof x === 'string') as string).trim();
    if (phrase) phrases.push(phrase);
    return ' ';
  });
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
  if (!clauses.length && !phrases.length && q.trim()) phrases.push(q.trim());
  return { clauses, phrases };
}
