// The workspace's words, indexed (0154): in memory while the workspace is open, and kept on this device between starts
// (the feature's store: never synced or committed). Built, or taken back and checked against the files, in the
// background a moment after the workspace opens (or at the first search, which waits for it); then kept as files change:
// what a room writes (save), what a merge brings (merge), what changes on the disk (disk: another program, git run
// outside the app, a branch switched). Before each search, files added or gone are taken in (the list of files is
// asked again), and open documents are indexed as their rooms have them now, so what was typed a moment ago is found.
import { createHash } from 'node:crypto';
import type { FeatureContext, Json } from '@kuraa/feature-kit/host';
import type { AsPlainObject } from 'minisearch';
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

/** What is kept between starts, under this name: its format changes whenever what is indexed, or how, changes. */
const KEPT = 'index';
const KEPT_FORMAT = 1;
/** Kept this long after the index last changed, and as the workspace closes. */
const KEEP_AFTER_MS = 30_000;

interface Kept {
  format: number;
  nextId: number;
  /** Each file: its path, id, text's hash and language. */
  files: [string, number, string, string | null][];
  index: AsPlainObject;
}

const hashOf = (text: string) => createHash('sha1').update(text).digest('base64');
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');

/** A text is gone through for the words found this much at a time (cut at the end of a line). */
const CHUNK = 4000;

/**
 * Where a text has the terms found (each with the query's word it answers), added to `marks` (which may hold the
 * phrases found already). The text is gone through a part at a time, and no further once MAX_FILE_LINES lines have
 * every word and phrase found in it: those are the best lines, all that is listed. Whether it was gone through whole.
 */
function findWords(text: string, lang: string | null, terms: Map<string, number>, marks: Mark[]): boolean {
  const groups = new Set([...terms.values(), ...marks.map((m) => m[2])]).size;
  const ends: number[] = [];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) ends.push(i);
  const lineOf = (at: number) => {
    let lo = 0;
    let hi = ends.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (ends[m]! < at) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const byLine = new Map<number, Set<number>>();
  let full = 0;
  const note = (at: number, k: number) => {
    const line = lineOf(at);
    let set = byLine.get(line);
    if (!set) byLine.set(line, (set = new Set()));
    if (set.has(k)) return;
    set.add(k);
    if (set.size === groups) full++;
  };
  for (const m of marks) note(m[0], m[2]);
  for (let start = 0; start < text.length;) {
    if (full >= MAX_FILE_LINES) return false;
    let end = text.indexOf('\n', start + CHUNK);
    end = end < 0 ? text.length : end + 1;
    scan(text.slice(start, end), lang, (term, s, e) => {
      const k = terms.get(term);
      if (k === undefined) return;
      marks.push([start + s, start + e, k]);
      note(start + s, k);
    });
    start = end;
  }
  return true;
}

export class WorkspaceIndex {
  private words = new WordIndex();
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
  private restored = false;
  /** Changed since it was last kept. */
  private unkept = false;
  private keepTimer: ReturnType<typeof setTimeout> | undefined;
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

  /** Stop, keeping the index as it is. */
  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.keepTimer);
    await this.serial(() => this.keep()).catch((e: unknown) => this.ctx.log(`could not keep the index: ${(e as Error).message}`));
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
        const whole = terms.size ? findWords(got.text, this.entries.get(path)?.lang ?? null, terms, marks) : true;
        const { lines, more } = linesOf(got.text, marks, true, MAX_FILE_LINES);
        files.push({ path, ...described(this.ctx, path, got.text), live: got.live, lines, more: more || !whole });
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
    if (!this.restored) {
      this.restored = true;
      await this.restore();
    }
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
    if (this.unkept && !this.closed) {
      clearTimeout(this.keepTimer);
      this.keepTimer = setTimeout(() => void this.serial(() => this.keep()).catch((e: unknown) => this.ctx.log(`could not keep the index: ${(e as Error).message}`)), KEEP_AFTER_MS);
      this.keepTimer.unref?.();
    }
  }

  /** The index as it was last kept, if it was kept in this format: every file is still read, and checked against it. */
  private async restore(): Promise<void> {
    const kept = (await this.ctx.store.get(KEPT).catch(() => null)) as unknown as Kept | null;
    if (!kept || kept.format !== KEPT_FORMAT) return;
    try {
      const words = new WordIndex(kept.index);
      for (const [, , , lang] of kept.files) await loadStemmer(lang);
      this.words = words;
      for (const [path, id, hash, lang] of kept.files) {
        this.entries.set(path, { id, hash, lang });
        this.paths.set(id, path);
        if (stemmed(lang)) this.langs.set(lang!, (this.langs.get(lang!) ?? 0) + 1);
      }
      this.nextId = kept.nextId;
    } catch (e) {
      this.ctx.log(`the index kept could not be taken back, so it is made again: ${(e as Error).message}`);
    }
  }

  /** The index kept, if it changed since it was last. */
  private async keep(): Promise<void> {
    if (!this.unkept) return;
    this.unkept = false;
    const kept: Kept = { format: KEPT_FORMAT, nextId: this.nextId, files: [...this.entries].map(([path, e]) => [path, e.id, e.hash, e.lang]), index: this.words.save() };
    await this.ctx.store.set(KEPT, kept as unknown as Json);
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
    this.unkept = true;
  }

  private drop(path: string): void {
    const e = this.entries.get(path);
    if (!e) return;
    this.unkept = true;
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
