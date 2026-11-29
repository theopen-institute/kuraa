// An index of words (0152): which documents hold each term, and how often, ranked by BM25 (each term weighed by how
// rare it is, a match in a short text counting for more than one in a long one). A document's title and name are a
// second field, weighed above its text. Terms are found as they are, by prefix, or one or two letters off.
//
// Kept apart from how terms are made (analyze.ts) and from the workspace (workspace.ts): given terms, it only counts
// them, so another engine could take its place. Nothing here reads files.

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

interface Postings {
  ids: number[];
  /** How often the term is in the text, and in the title and name. */
  body: number[];
  head: number[];
}

interface Doc {
  bodyLength: number;
  headLength: number;
  /** How many terms it has postings for (counted as dead when it goes). */
  terms: number;
}

const K1 = 1.2;
const B_BODY = 0.75;
const B_HEAD = 0.5;
/** A title's or name's word counts for this many of the text's. */
const HEAD_WEIGHT = 3;
/** What a term found by its start, or with a typo, counts for beside the term itself. */
const PREFIX_WEIGHT = 0.5;
const TYPO_WEIGHT = 0.4;
/** At most this many terms stand for a prefix or a word with typos (the most common first). */
const MAX_EXPANSION = 200;

export class WordIndex {
  private readonly postings = new Map<string, Postings>();
  private readonly docs = new Map<number, Doc>();
  private bodyTotal = 0;
  private headTotal = 0;
  /** Postings of documents taken away, not yet cleared out. */
  private dead = 0;
  private live = 0;
  /** Every term, sorted (for prefixes), made again when terms were added. */
  private vocabulary: string[] = [];
  private sorted = true;

  get size(): number {
    return this.docs.size;
  }

  has(id: number): boolean {
    return this.docs.has(id);
  }

  /** A document's terms: those of its text, and those of its title and name. Its id must be new. */
  add(id: number, body: readonly string[], head: readonly string[]): void {
    if (this.docs.has(id)) throw new Error(`document ${id} is already indexed`);
    const counts = new Map<string, [number, number]>();
    for (const t of body) {
      const c = counts.get(t);
      if (c) c[0]++;
      else counts.set(t, [1, 0]);
    }
    for (const t of head) {
      const c = counts.get(t);
      if (c) c[1]++;
      else counts.set(t, [0, 1]);
    }
    for (const [term, [b, h]] of counts) {
      let p = this.postings.get(term);
      if (!p) {
        this.postings.set(term, (p = { ids: [], body: [], head: [] }));
        this.sorted = false;
      }
      p.ids.push(id);
      p.body.push(b);
      p.head.push(h);
    }
    this.docs.set(id, { bodyLength: body.length, headLength: head.length, terms: counts.size });
    this.bodyTotal += body.length;
    this.headTotal += head.length;
    this.live += counts.size;
  }

  /** Take a document away (its postings are cleared out later, all at once). */
  remove(id: number): void {
    const d = this.docs.get(id);
    if (!d) return;
    this.docs.delete(id);
    this.bodyTotal -= d.bodyLength;
    this.headTotal -= d.headLength;
    this.live -= d.terms;
    this.dead += d.terms;
    if (this.dead > 50_000 && this.dead > this.live / 2) this.compact();
  }

  /** The postings of documents taken away cleared out, and terms no document has any more. */
  compact(): void {
    for (const [term, p] of this.postings) {
      let n = 0;
      for (let i = 0; i < p.ids.length; i++) {
        if (!this.docs.has(p.ids[i]!)) continue;
        p.ids[n] = p.ids[i]!;
        p.body[n] = p.body[i]!;
        p.head[n] = p.head[i]!;
        n++;
      }
      if (n === 0) {
        this.postings.delete(term);
        this.sorted = false;
      } else {
        p.ids.length = p.body.length = p.head.length = n;
      }
    }
    this.dead = 0;
  }

  /** The documents that match every clause, best first. */
  search(clauses: readonly Clause[]): Hit[] {
    if (!clauses.length || !this.docs.size) return [];
    const perClause = clauses.map((c) => this.expand(c));
    // The rarest first: fewer documents to go through.
    const order = perClause.map((_, i) => i).sort((a, b) => this.reach(perClause[a]!) - this.reach(perClause[b]!));
    let hits: Map<number, Hit> | null = null;
    for (const i of order) {
      const found = new Map<number, { score: number; terms: Set<string> }>();
      for (const { term, weight } of perClause[i]!) {
        const p = this.postings.get(term)!;
        const idf = this.idf(p);
        for (let k = 0; k < p.ids.length; k++) {
          const id = p.ids[k]!;
          if (hits && !hits.has(id)) continue;
          const d = this.docs.get(id);
          if (!d) continue;
          const s = weight * idf * this.saturate(p.body[k]!, p.head[k]!, d);
          const f = found.get(id);
          // A clause scores by the best of its terms, so a short prefix that matches many terms counts once.
          if (!f) found.set(id, { score: s, terms: new Set([term]) });
          else {
            f.score = Math.max(f.score, s);
            f.terms.add(term);
          }
        }
      }
      const next = new Map<number, Hit>();
      for (const [id, f] of found) {
        const h = hits?.get(id) ?? { id, score: 0, matched: clauses.map(() => new Set<string>()) };
        h.score += f.score;
        h.matched[i] = f.terms;
        next.set(id, h);
      }
      hits = next;
      if (!hits.size) return [];
    }
    return [...hits!.values()].sort((a, b) => b.score - a.score || a.id - b.id);
  }

  /** How many postings a clause's terms have. */
  private reach(terms: { term: string }[]): number {
    let n = 0;
    for (const { term } of terms) n += this.postings.get(term)!.ids.length;
    return n;
  }

  private idf(p: Postings): number {
    // Postings of removed documents are still counted until they are cleared out: near enough.
    const df = Math.min(p.ids.length, this.docs.size);
    return Math.log(1 + (this.docs.size - df + 0.5) / (df + 0.5));
  }

  /** BM25F: the counts in each field, each against its field's usual length, then saturated. */
  private saturate(body: number, head: number, d: Doc): number {
    const n = this.docs.size;
    const avgBody = this.bodyTotal / n || 1;
    const avgHead = this.headTotal / n || 1;
    const tf = body / (1 - B_BODY + (B_BODY * d.bodyLength) / avgBody) + (HEAD_WEIGHT * head) / (1 - B_HEAD + (B_HEAD * d.headLength) / avgHead);
    return (tf * (K1 + 1)) / (K1 + tf);
  }

  /** A clause's terms in the index, each with what it counts for. */
  private expand(c: Clause): { term: string; weight: number }[] {
    const out = new Map<string, number>();
    const put = (term: string, weight: number) => {
      if (this.postings.has(term) && (out.get(term) ?? 0) < weight) out.set(term, weight);
    };
    for (const t of c.terms) put(t, 1);
    if (c.prefix) for (const t of c.terms) for (const x of this.withPrefix(t)) put(x, PREFIX_WEIGHT);
    if (c.typos) for (const t of c.terms) for (const x of this.near(t, c.typos)) put(x, TYPO_WEIGHT);
    return [...out].map(([term, weight]) => ({ term, weight }));
  }

  private vocab(): string[] {
    if (!this.sorted) {
      this.vocabulary = [...this.postings.keys()].sort();
      this.sorted = true;
    }
    return this.vocabulary;
  }

  /** The most common terms that start with a prefix (not the prefix itself). */
  private withPrefix(prefix: string): string[] {
    const v = this.vocab();
    let lo = 0;
    let hi = v.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (v[m]! < prefix) lo = m + 1;
      else hi = m;
    }
    const out: string[] = [];
    for (let i = lo; i < v.length && v[i]!.startsWith(prefix); i++) if (v[i] !== prefix) out.push(v[i]!);
    return this.mostCommon(out);
  }

  /** The most common terms at most `max` letters (insertions, deletions, substitutions) from a term. */
  private near(term: string, max: number): string[] {
    const out: string[] = [];
    for (const v of this.vocab()) {
      if (Math.abs(v.length - term.length) > max || v === term) continue;
      if (distance(term, v, max) <= max) out.push(v);
    }
    return this.mostCommon(out);
  }

  private mostCommon(terms: string[]): string[] {
    if (terms.length <= MAX_EXPANSION) return terms;
    return terms.sort((a, b) => this.postings.get(b)!.ids.length - this.postings.get(a)!.ids.length).slice(0, MAX_EXPANSION);
  }
}

/** Levenshtein distance, given up (max + 1) once it is over `max`. */
export function distance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}
