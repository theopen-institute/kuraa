// An index of words (0154): MiniSearch, given the terms analyze.ts makes (so it neither cuts nor changes words
// itself). It ranks by BM25+, a document's title and name (its `head`) weighed three times its text; finds terms as
// they are, by prefix, and some letters off; and is kept between starts as a plain object (toJSON, loadJS).
//
// Kept apart from how terms are made (analyze.ts) and from the workspace (workspace.ts), so another engine could take
// its place. Nothing here reads files.
import MiniSearch, { type AsPlainObject, type Query } from 'minisearch';

/** One word of a query: any of its forms (its stem in each language searched, say) may match. */
export interface Clause {
  terms: string[];
  /** Also terms that start with one of these (the word being typed). */
  prefix?: boolean;
  /** Also terms this many letters off (0: none). */
  typos?: number;
}

export interface Hit {
  id: number;
  score: number;
  /** The terms of the document that matched, for each clause (to show where). */
  matched: Set<string>[];
}

interface Doc {
  id: number;
  /** Terms, each followed by a space. */
  body: string;
  head: string;
}

const split = (s: string) => s.split(' ');
const OPTIONS = {
  fields: ['head', 'body'],
  // Terms are made by analyze.ts: taken as they come.
  tokenize: split,
  processTerm: (t: string) => t || null,
  // What was taken away is cleaned out of the index in one go, not in steps with waits between (as it does by itself): a
  // document added in a wait changes the tree under it, which throws, and it never cleans again (1124). When: as by itself.
  autoVacuum: { batchSize: Infinity, minDirtCount: 20, minDirtFactor: 0.1 },
  searchOptions: {
    tokenize: (s: string) => [s],
    processTerm: (t: string) => t,
    boost: { head: 3 },
    // What a term found by its start, or some letters off, counts for beside the term itself.
    weights: { prefix: 0.5, fuzzy: 0.4 },
  },
};

export class WordIndex {
  private mini: MiniSearch<Doc>;

  constructor(saved?: AsPlainObject) {
    this.mini = saved ? MiniSearch.loadJS<Doc>(saved, OPTIONS) : new MiniSearch<Doc>(OPTIONS);
  }

  get size(): number {
    return this.mini.documentCount;
  }

  /** A document's terms: those of its text, and those of its title and name. Its id must be new. */
  add(id: number, body: readonly string[], head: readonly string[]): void {
    this.mini.add({ id, body: body.join(' '), head: head.join(' ') });
  }

  /** Take a document away. */
  remove(id: number): void {
    if (this.mini.has(id)) this.mini.discard(id);
  }

  /** The documents that match every clause, best first. */
  search(clauses: readonly Clause[]): Hit[] {
    if (!clauses.length) return [];
    const query: Query = {
      combineWith: 'AND',
      queries: clauses.map((c) => ({ combineWith: 'OR', queries: c.terms, prefix: !!c.prefix, fuzzy: c.typos ?? 0 })),
    };
    return this.mini.search(query).map((r) => ({ id: r.id as number, score: r.score, matched: byClause(clauses, r.terms) }));
  }

  /** The index as a plain object, to keep (WordIndex(saved) takes it back). */
  save(): AsPlainObject {
    return this.mini.toJSON();
  }
}

/**
 * Which clause each of a document's matched terms answers: one of its forms, or a form it starts with (being typed);
 * any other was found some letters off, and is put with the first clause that allows that.
 */
function byClause(clauses: readonly Clause[], terms: readonly string[]): Set<string>[] {
  const out = clauses.map(() => new Set<string>());
  for (const t of terms) {
    let i = clauses.findIndex((c) => c.terms.includes(t));
    if (i < 0) i = clauses.findIndex((c) => c.prefix && c.terms.some((f) => t.startsWith(f)));
    if (i < 0) i = Math.max(0, clauses.findIndex((c) => (c.typos ?? 0) > 0));
    out[i]!.add(t);
  }
  return out;
}
