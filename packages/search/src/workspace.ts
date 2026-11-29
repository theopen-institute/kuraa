// The workspace's words, indexed (0152): kept on this device, in memory, for as long as the workspace is open. Built
// in the background a moment after it opens (or at the first search, which waits for it); then kept as files change:
// what a room writes (save), what a merge brings (merge), what changes on the disk (disk: another program, git run
// outside the app, a branch switched). Before each search, files added or gone are taken in (the list of files is
// asked again), and open documents are indexed as their rooms have them now, so what was typed a moment ago is found.
import { createHash } from 'node:crypto';
import type { FeatureContext } from '@kuraa/feature-kit/host';
import { declaredLanguage, detectLanguage, loadDetector, loadStemmer, scan, stemmed } from './analyze.js';
import { parseQuery } from './query.js';
import { described, linesOf, occurrences, READ_AT_ONCE, searchable, textOf, type Mark, type SearchFile, type SearchResult } from './search.js';
import { WordIndex } from './words.js';

/** The files a search by words lists at a time (the best first), and the most lines of each (the best: the panel shows the first few). */
export const PAGE = 30;
export const MAX_FILE_LINES = 20;

interface Entry {
  id: number;
  hash: string;
  lang: string | null;
}

const hashOf = (text: string) => createHash('sha1').update(text).digest('base64');
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');

export class WorkspaceIndex {
  private readonly words = new WordIndex();
  private readonly entries = new Map<string, Entry>();
  private readonly paths = new Map<number, string>();
  private nextId = 1;
  /** How many documents are in each language. */
  private readonly langs = new Map<string, number>();
  /** Files that may have changed since they were indexed; or any of them may have (`everything`). */
  private readonly stale = new Set<string>();
  private everything = false;
  /** Documents opened in rooms here (asked for their text as it is now, until they have none). */
  private readonly rooms = new Set<string>();
  private built = false;
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;

  constructor(private readonly ctx: FeatureContext) {}

  /** A room opened a document here. */
  opened(path: string): void {
    this.rooms.add(path);
  }

  /** A file's text, as written now. */
  saved(path: string, text: string): void {
    if (!this.built) return;
    void this.serial(() => this.put(path, text)).catch((e: unknown) => this.ctx.log(`could not index ${path}: ${(e as Error).message}`));
  }

  /** Files that may have changed (all of them: `everything`). */
  changed(paths: readonly string[], everything = false): void {
    for (const p of paths) this.stale.add(p);
    if (everything) this.everything = true;
  }

  /** Build the index if it is not built yet. */
  build(): Promise<void> {
    return this.serial(() => this.update());
  }

  close(): void {
    this.closed = true;
  }

  /**
   * The documents with every word of a query (in any of its forms), best first, each with the lines it is found on: a
   * page of them, after the first `from`.
   */
  async search(q: string, from = 0): Promise<SearchResult> {
    await this.build();
    const query = parseQuery(q, [...this.langs.keys()]);
    let hits = query.clauses.length
      ? this.words.search(query.clauses)
      : [...this.paths.keys()].sort((a, b) => this.paths.get(a)!.localeCompare(this.paths.get(b)!)).map((id) => ({ id, score: 0, matched: [] as Set<string>[] }));
    // Without phrases, every file found is listed: those before the page need not be read.
    const total = query.phrases.length ? null : hits.length;
    let skip = from;
    if (!query.phrases.length) {
      hits = hits.slice(from);
      skip = 0;
    }
    const files: SearchFile[] = [];
    let truncated = false;
    for (let i = 0; i < hits.length && !truncated; i += READ_AT_ONCE) {
      const batch = hits.slice(i, i + READ_AT_ONCE).map((h) => ({ h, path: this.paths.get(h.id)! }));
      const read = await Promise.all(batch.map(async (b) => ({ ...b, got: await textOf(this.ctx, b.path, this.rooms.has(b.path)) })));
      for (const { h, path, got } of read) {
        if (!got) continue;
        const marks: Mark[] = [];
        // Each phrase as written, or the file is not one.
        let every = true;
        query.phrases.forEach((p, k) => {
          const at = occurrences(got.text, p, false, 1000);
          if (!at.length) every = false;
          for (const [s, e] of at) marks.push([s, e, query.clauses.length + k]);
        });
        if (!every) continue;
        if (skip > 0) {
          skip--;
          continue;
        }
        if (files.length >= PAGE) {
          truncated = true;
          break;
        }
        const terms = new Map<string, number>();
        h.matched.forEach((set, k) => {
          for (const t of set) if (!terms.has(t)) terms.set(t, k);
        });
        if (terms.size) {
          scan(got.text, this.entries.get(path)?.lang ?? null, (term, start, end) => {
            const k = terms.get(term);
            if (k !== undefined) marks.push([start, end, k]);
          });
        }
        const { lines, more } = linesOf(got.text, marks, true, MAX_FILE_LINES);
        files.push({ path, ...described(this.ctx, path, got.text), live: got.live, lines, more });
      }
    }
    return { mode: 'words', files, truncated, total };
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** The index brought up to date with the files, and open documents with their rooms. */
  private async update(): Promise<void> {
    if (this.closed) return;
    const paths = await searchable(this.ctx);
    const now = new Set(paths);
    for (const p of [...this.entries.keys()]) if (!now.has(p)) this.drop(p);
    const toRead = paths.filter((p) => !this.built || this.everything || !this.entries.has(p) || this.stale.has(p) || this.rooms.has(p));
    this.stale.clear();
    this.everything = false;
    for (let i = 0; i < toRead.length && !this.closed; i += READ_AT_ONCE) {
      const read = await Promise.all(toRead.slice(i, i + READ_AT_ONCE).map(async (path) => {
        const room = this.rooms.has(path);
        const got = await textOf(this.ctx, path, room);
        // A room that has gone: its file is what there is now.
        if (room && !got?.live) this.rooms.delete(path);
        return { path, got };
      }));
      for (const { path, got } of read) {
        if (got) await this.put(path, got.text);
        else this.drop(path);
      }
    }
    this.built = true;
  }

  /** A file indexed with this text (if it is not already). */
  private async put(path: string, text: string): Promise<void> {
    const hash = hashOf(text);
    const had = this.entries.get(path);
    if (had?.hash === hash) return;
    const lang = await this.languageOf(path, text, had?.lang ?? null);
    await loadStemmer(lang);
    const type = this.ctx.typeOf(path);
    const title = type?.title?.read(text) ?? '';
    const body: string[] = [];
    scan(text, lang, (term) => body.push(term));
    const head: string[] = [];
    scan(`${title} ${nameOf(path)}`, lang, (term) => head.push(term));
    if (had) this.drop(path);
    const id = this.nextId++;
    this.words.add(id, body, head);
    this.entries.set(path, { id, hash, lang });
    this.paths.set(id, path);
    if (stemmed(lang)) this.langs.set(lang!, (this.langs.get(lang!) ?? 0) + 1);
  }

  private drop(path: string): void {
    const e = this.entries.get(path);
    if (!e) return;
    this.words.remove(e.id);
    this.entries.delete(path);
    this.paths.delete(e.id);
    if (e.lang && this.langs.has(e.lang)) {
      const n = this.langs.get(e.lang)! - 1;
      if (n > 0) this.langs.set(e.lang, n);
      else this.langs.delete(e.lang);
    }
  }

  /**
   * A file's language: its header's (`lang`), else told from its words, for a document of prose (once: `told`, what
   * it was told to be before, is kept, so a document being typed is not told again at each word). Other files (code,
   * data) have none: their words are indexed as they are.
   */
  private async languageOf(path: string, text: string, told: string | null): Promise<string | null> {
    const type = this.ctx.typeOf(path);
    const declared = declaredLanguage(type?.header?.read(text)?.lang);
    if (declared) return declared;
    if (!type?.prose) return null;
    if (told) return told;
    await loadDetector();
    return detectLanguage(type.prose(text));
  }
}
