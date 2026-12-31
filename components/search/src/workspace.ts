// The workspace's words, indexed (0154): in memory while the workspace is open, and kept on this device between starts
// (the feature's store: never synced or committed). Built, or taken back and checked against the files, in the
// background a moment after the workspace opens (or at the first search, which waits for it); then kept as files change:
// what a room writes (save), what a merge brings (merge), what changes on the disk (disk: another program, git run
// outside the app, a branch switched). Before each search, files added or gone are taken in (the list of files is
// asked again), and open documents are indexed as their rooms have them now, so what was typed a moment ago is found.
// With each file, what it is searched by beside its words (0203): its facts (./properties.ts), kept with it.
// Files shown as they are (0213: PDFs) are indexed by the text their format reads, which the host reads and keeps:
// read one at a time, in the background, never waited for by a search, which finds what has been read so far and
// says how many are still being read. A file found to have no text at all is not read again until it changes.
import { createHash } from 'node:crypto';
import type { WorkspaceContext, FileChange, HistoryCommit, Json } from '@kuraa-writer/host-kit';
import type { AsPlainObject } from 'minisearch';
import { proseWords } from '@kuraa-writer/feature-kit/workspace';
import { historiesFrom, readSet, setFolder, withEdited, type FileHistory, type Property } from '@kuraa-writer/sets/contract';
import { declaredLanguage, detectLanguage, loadDetector, loadStemmer, scan, stemmed } from './analyze.js';
import { parseQuery, type Query } from './query.js';
import { PatternError, withoutPatterns } from './patterns.js';
import { addedList, editableFields, holds, needsHistory, plainFields, propertyList, shownValues, takeConditions, type AddedKey, type Fact, type Facts, type PropertyList } from './properties.js';
import { PROPERTIES, type PropertySource } from './contract.js';
import { ADDED_KEY, builtIn, KINDS, type Condition, type PropertyKind } from './keys.js';
import { described, linesOf, occurrences, READ_AT_ONCE, searchable, textOf, type FileText, type Mark, type SearchFile, type SearchResult } from './search.js';
import { WordIndex } from './words.js';

/** The files a search by words lists at a time (the best first), and the most lines of each (the best: the panel shows the first few). */
export const PAGE = 30;
export const MAX_FILE_LINES = 20;
/** The most files a search shown as a list has (0220). */
export const LIST_MAX = 1000;

interface Entry {
  id: number;
  hash: string;
  lang: string | null;
  facts: Facts;
  /** A file shown as it is, indexed by the text its format reads (0213). */
  shown?: boolean;
}

/**
 * What is kept between starts, under this name, at this format (the feature's `format`, 0417 §4): it goes up whenever
 * what is indexed, or how, changes, and what was kept at an older one is let go (`migrate`), to be made again.
 */
export const KEPT = 'index';
export const KEPT_FORMAT = 4;
/** Kept this long after the index last changed, and as the workspace closes. */
const KEEP_AFTER_MS = 30_000;

interface Kept {
  nextId: number;
  /** Each file: its path, id, text's hash and language, and its facts (0203). */
  files: [string, number, string, string | null, Facts, shown?: boolean][];
  index: AsPlainObject;
}

const hashOf = (text: string) => createHash('sha1').update(text).digest('base64');
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** A file indexed by its fields alone (a picture). */
const NO_TEXT: FileText = { text: '', live: false };

/** Whether a path is the fields kept beside a file (0766): `report.pdf.files/fields.yml`. */
const isFieldsFile = (path: string) => path.endsWith('.files/fields.yml');

/** The history's commits are asked for again at most this often: a search asks at each pause in typing (0203). */
const LOG_FOR_MS = 5000;

/** Another component is waited for this long for its properties' values (0218): then taken as saying nothing. */
export const ADDED_WAIT_MS = 4000;

/** A property another component adds (0218), as Search takes it. */
interface Added extends AddedKey {
  kind: PropertyKind;
  about: string;
  source: PropertySource;
}

/** A value as it is kept and compared: text, a number, true or false, or a list of text and numbers; else nothing. */
function plainValue(v: unknown): Json | undefined {
  if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return v;
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x))) as Json[];
  return undefined;
}

/** A shown file's language is told from this many of its first characters (0213: a PDF may be long). */
const SHOWN_SAMPLE = 20_000;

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

/** The properties other components add that conditions ask after, with a value to compare (`code:` alone asks nothing yet). */
function askedOf(conditions: readonly Condition[], added: ReadonlyMap<string, Added>): Added[] {
  const out = new Set<Added>();
  for (const c of conditions) {
    if (!c.from || (!c.value && c.to === undefined)) continue;
    const p = added.get(c.key === 'has' ? c.value : c.key);
    if (p) out.add(p);
  }
  return [...out];
}

export class WorkspaceIndex {
  private words = new WordIndex();
  private readonly entries = new Map<string, Entry>();
  private readonly paths = new Map<number, string>();
  private nextId = 1;
  /** How many documents are in each language. */
  private readonly langs = new Map<string, number>();
  /** How many files have each header field, by its key in lower case: the keys a condition may be on (0203). */
  private readonly keys = new Map<string, number>();
  /** The history's commits, newest first, as last asked (and when), and what each changed (a commit never changes). */
  private log: { at: number; commits: HistoryCommit[] } | null = null;
  private readonly commitChanges = new Map<string, FileChange[]>();
  /** Files that may have changed since they were indexed; or any of them may have (`everything`). */
  private readonly stale = new Set<string>();
  private everything = false;
  /** Files that are not text, to be asked for the text their format reads (0213: PDFs), in the background. */
  private readonly shownToRead = new Set<string>();
  /** Whether those are being read now; which one, and whether it changed while it was. */
  private readingShown: Promise<void> | null = null;
  private shownNow: string | null = null;
  private shownChanged = false;
  /** Files with no text at all (not text, and no shown type's either), as they were last read: not read again until they change. */
  private readonly noText = new Set<string>();
  /** Documents opened in rooms here (asked for their text as it is now, until they have none). */
  private readonly rooms = new Set<string>();
  private built = false;
  private restored = false;
  /**
   * Let go of while memory was short (letGo): what is kept on the disk is all there was, read back at the next search;
   * files that changed meanwhile marked stale, and read then.
   */
  private away = false;
  /** Searches and listings under way, which read the index beside the queue: none is let go of while one is. */
  private using = 0;
  /** Changed since it was last kept. */
  private unkept = false;
  private keepTimer: ReturnType<typeof setTimeout> | undefined;
  /** Its changes to the index, one at a time (the part's queue, 0417 §4). */
  private readonly serial: <T>(fn: () => Promise<T>) => Promise<T>;
  private closed = false;

  constructor(private readonly ctx: WorkspaceContext) {
    this.serial = ctx.serial();
  }

  /** A room opened a document here. */
  opened(path: string): void {
    this.rooms.add(path);
  }

  /** A file's text, as written now. */
  saved(path: string, text: string): void {
    if (!this.built) return;
    if (this.away) {
      this.stale.add(path);
      return;
    }
    void this.serial(() => this.put(path, text)).catch((e: unknown) => this.ctx.log(`could not index ${path}: ${(e as Error).message}`));
  }

  /** Files that may have changed (all of them: `everything`); a file's fields beside it (0766), that file. */
  changed(paths: readonly string[], everything = false): void {
    for (const at of paths) {
      const p = (isFieldsFile(at) && this.ctx.belongsTo(at)) || at;
      this.stale.add(p);
      this.noText.delete(p);
      if (p === this.shownNow) this.shownChanged = true;
    }
    if (everything) {
      this.everything = true;
      this.noText.clear();
      if (this.shownNow) this.shownChanged = true;
    }
    // A merge, a branch switched, git run outside the app: the history may be another.
    this.log = null;
  }

  /** Files committed: those that are not documents, and their fields (1115), which no save or merge tells of. */
  committed(paths: readonly string[]): void {
    const told = paths.filter((p) => isFieldsFile(p) || !this.ctx.typeOf(p));
    if (told.length) this.changed(told);
  }

  /** Build the index if it is not built yet. */
  build(): Promise<void> {
    return this.serial(() => this.update());
  }

  /** Whether a file shown as it is has been read, and is indexed by its text (0213): exact search reads only those. */
  hasShown(path: string): boolean {
    return this.entries.get(path)?.shown === true;
  }

  /**
   * Memory short (0401): the index kept on the disk (if it changed), then let go of here, with the history asked for;
   * read back at the next search, which reads again only the files changed meanwhile. Not while a search reads it, nor
   * before it is built.
   */
  letGo(): Promise<void> {
    return this.serial(async () => {
      this.log = null;
      this.commitChanges.clear();
      // Not while files shown as they are are read into it in the background (readShown): they go in as they come.
      if (!this.built || this.away || this.closed || this.using || this.readingShown) return;
      clearTimeout(this.keepTimer);
      try {
        await this.keep();
      } catch (e) {
        this.unkept = true;
        throw e;
      }
      if (this.using) return;
      this.words = new WordIndex();
      this.entries.clear();
      this.paths.clear();
      this.langs.clear();
      this.keys.clear();
      this.restored = false;
      this.away = true;
    });
  }

  /** Stop, keeping the index as it is. */
  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.keepTimer);
    await this.serial(() => this.keep()).catch((e: unknown) => this.ctx.log(`could not keep the index: ${(e as Error).message}`));
  }

  /** What the workspace can be narrowed by (0217): its header fields and sets' properties, with the values in use; its folders and types. */
  async properties(): Promise<PropertyList> {
    this.using++;
    try {
      return await this.listProperties();
    } finally {
      this.using--;
    }
  }

  private async listProperties(): Promise<PropertyList> {
    await this.build();
    const sets = await this.sets();
    const list = propertyList([...this.entries].map(([path, e]) => ({ path, ...e.facts })), sets, this.names());
    const added = this.added();
    if (!added.size) return list;
    const values = await this.addedValues([...added.values()], [...this.entries.keys()]);
    return { ...list, added: addedList([...added.values()], values) };
  }

  /** What the components in use call headers' fields (1118), by key: the first to name one is followed. */
  private names(): Map<string, string> {
    const out = new Map<string, string>();
    for (const { value } of this.ctx.contributions?.(PROPERTIES) ?? []) {
      for (const [key, name] of Object.entries(value?.names?.() ?? {})) {
        const k = key.toLowerCase();
        if (!out.has(k) && typeof name === 'string' && name.trim()) out.set(k, name.trim());
      }
    }
    return out;
  }

  /**
   * The properties the components in use add (0218), by key: each as its component says, where its key is one (small
   * letters, digits, dashes), not a built-in's, and not one added first by a component listed before it.
   */
  private added(): Map<string, Added> {
    const out = new Map<string, Added>();
    for (const { from, value } of this.ctx.contributions?.(PROPERTIES) ?? []) {
      if (!value || !Array.isArray(value.properties) || typeof value.values !== 'function') continue;
      for (const p of value.properties) {
        const key = typeof p?.key === 'string' ? p.key : '';
        const why = !ADDED_KEY.test(key) ? 'is not one (small letters, digits and dashes, from a letter)'
          : builtIn(key) ? 'is a built-in’s'
          : out.has(key) ? `is ${out.get(key)!.from}’s already`
          : !KINDS.includes(p.kind) ? `has no kind Search knows (${KINDS.join(', ')})` : null;
        if (why) {
          this.refused(`${from}: its property ${JSON.stringify(key)} ${why}: passed over`);
          continue;
        }
        out.set(key, { key, from, kind: p.kind, about: typeof p.about === 'string' ? p.about : '', source: value });
      }
    }
    return out;
  }

  /** Said once: what was passed over of another component's properties. */
  private readonly told = new Set<string>();
  private refused(message: string): void {
    if (this.told.has(message)) return;
    this.told.add(message);
    this.ctx.log(message);
  }

  /**
   * The values other components give for their properties (0218), for these files: each component asked once, for its
   * keys among these, not waited for beyond ADDED_WAIT_MS; what it gives taken as plain values, for its own keys and
   * these files alone.
   */
  private async addedValues(props: readonly Added[], paths: readonly string[]): Promise<Map<string, { [key: string]: Json }>> {
    const out = new Map<string, { [key: string]: Json }>();
    const bySource = new Map<PropertySource, Added[]>();
    for (const p of props) bySource.set(p.source, [...(bySource.get(p.source) ?? []), p]);
    const wanted = new Set(paths);
    await Promise.all([...bySource].map(async ([source, ps]) => {
      const keys = ps.map((p) => p.key);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<undefined>((resolve) => {
        timer = setTimeout(() => {
          this.ctx.log(`${ps[0]!.from}: its properties (${keys.join(', ')}) not given within ${ADDED_WAIT_MS / 1000} s: taken as nothing`);
          resolve(undefined);
        }, ADDED_WAIT_MS);
      });
      const got = await Promise.race([Promise.resolve(source.values(paths, keys)).catch(() => undefined), late]);
      clearTimeout(timer);
      if (!got || typeof got !== 'object') return;
      for (const [path, values] of Object.entries(got)) {
        if (!wanted.has(path) || !values || typeof values !== 'object' || Array.isArray(values)) continue;
        for (const key of keys) {
          const v = plainValue((values as { [key: string]: unknown })[key]);
          if (v === undefined) continue;
          const at = out.get(path) ?? {};
          at[key] = v;
          out.set(path, at);
        }
      }
    }));
    return out;
  }

  /**
   * The documents with every word of a query (in any of its forms), best first, each with the lines it is found on: a
   * page of them, after the first `from`. As a list (`list`, 0220: a saved search shown as one): up to LIST_MAX of
   * them, each with its title and values but no lines, its text read only where a phrase or a pattern must be found in it.
   */
  async search(q: string, from = 0, o: { list?: boolean } = {}): Promise<SearchResult> {
    this.using++;
    try {
      return await this.find(q, from, o);
    } finally {
      this.using--;
    }
  }

  private async find(q: string, from: number, o: { list?: boolean }): Promise<SearchResult> {
    await this.build();
    const sets = await this.sets();
    const setKeys = new Set([...sets.values()].flatMap((ps) => ps.map((p) => p.key.toLowerCase())));
    const added = this.added();
    // Patterns first (0593): what is between slashes is never a condition (`/tag:\w+/`).
    const { patterns: typed, rest: unpatterned } = withoutPatterns(q);
    const { conditions, rest } = takeConditions(unpatterned, (key) => this.keys.has(key.toLowerCase()) || setKeys.has(key.toLowerCase()), (key) => added.get(key.toLowerCase()) ?? null);
    let query: Query;
    try {
      query = parseQuery(rest, [...this.langs.keys()], typed);
    } catch (e) {
      // A pattern that is not a regular expression (being typed, or not one RE2 reads): said, and nothing searched for.
      if (e instanceof PatternError) return { mode: 'words', files: [], truncated: false, problem: e.message, ...(conditions.length ? { conditions } : {}) };
      throw e;
    }
    // Phrases and patterns are found only by reading each file.
    const reads = query.phrases.length > 0 || query.patterns.length > 0;
    const setOf = (path: string, facts: Facts) => (facts.fields ? (sets.get(folderOf(path)) ?? null) : null);
    const today = new Date();
    // Each file's history, where a condition is on it.
    let histories = needsHistory(conditions) ? await this.histories([...this.entries.keys()]) : null;
    let addedValues: Map<string, { [key: string]: Json }> | null = null;
    const fact = (path: string) => ({ path, ...this.entries.get(path)!.facts, history: histories?.get(path) ?? null, added: addedValues?.get(path) ?? null });
    const kept = (id: number) => {
      const path = this.paths.get(id)!;
      const f = fact(path);
      return conditions.every((c) => holds(f, c, setOf(path, f), today));
    };
    // Files still being read (0213) counted as the index is asked, not once the answer is made: one indexed meanwhile
    // (readShown, beside this search while it reads the files found) is not in this answer, which must say so.
    const reading = this.shownToRead.size;
    let hits = query.clauses.length
      ? this.words.search(query.clauses)
      : [...this.paths.keys()].sort((a, b) => this.paths.get(a)!.localeCompare(this.paths.get(b)!)).map((id) => ({ id, score: 0, matched: [] as Set<string>[] }));
    // Other components' properties (0218), where a condition is on one: asked of them for the files found so far.
    const asked = askedOf(conditions, added);
    if (asked.length) addedValues = await this.addedValues(asked, hits.map((h) => this.paths.get(h.id)!));
    if (conditions.length) hits = hits.filter((h) => kept(h.id));
    // Conditions alone, every one still waiting for its value: nothing is asked for yet.
    const alone = !query.clauses.length && !reads;
    if (alone && conditions.every((c) => !c.value)) hits = [];
    // Conditions alone, nothing to rank them by: the file changed last first (those with no history last, by path).
    if (alone && hits.length) {
      histories ??= await this.histories(hits.map((h) => this.paths.get(h.id)!));
      const when = (id: number) => histories?.get(this.paths.get(id)!)?.modified?.date ?? '';
      hits = hits.map((h) => ({ h, at: when(h.id) })).sort((a, b) => (a.at === b.at ? 0 : !a.at ? 1 : !b.at ? -1 : a.at < b.at ? 1 : -1)).map((x) => x.h);
    }
    // Without phrases or patterns, every file found is listed: those before the page need not be read.
    const total = reads ? null : hits.length;
    let skip = from;
    if (!reads) {
      hits = hits.slice(from);
      skip = 0;
    }
    /** In a list, the fields it may be changed by (1117). */
    const editable = (f: Fact) => {
      const fields = editableFields(f, conditions, setOf(f.path, f));
      return fields.length ? { fields } : {};
    };
    const files: SearchFile[] = [];
    let truncated = false;
    const page = o.list ? LIST_MAX : PAGE;
    // A list without phrases or patterns: what the index keeps of each file is enough.
    if (o.list && !reads) {
      for (const h of hits.slice(0, page)) {
        const path = this.paths.get(h.id)!;
        const f = fact(path);
        const values = shownValues(f, conditions, setOf(path, f));
        files.push({ path, type: f.type, ...(this.ctx.typeOf(path)?.header?.title ? { title: f.title } : {}), live: false, lines: [], more: false, ...(values.length ? { values } : {}), ...editable(f) });
      }
      return { mode: 'words', files, truncated: hits.length > page, total, ...(conditions.length ? { conditions } : {}) };
    }
    for (let i = 0; i < hits.length && !truncated; i += READ_AT_ONCE) {
      const batch = hits.slice(i, i + READ_AT_ONCE).map((h) => ({ h, path: this.paths.get(h.id)! }));
      const read = await Promise.all(batch.map(async (b) => ({ ...b, got: (await textOf(this.ctx, b.path, this.rooms.has(b.path))) ?? (this.hasShown(b.path) ? NO_TEXT : null) })));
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
        // Each pattern found (0593), or the file is not one.
        query.patterns.forEach((p, k) => {
          if (!every) return;
          const at = p.find(got.text, 1000);
          if (!at.length) every = false;
          for (const [s, e] of at) marks.push([s, e, query.clauses.length + query.phrases.length + k]);
        });
        if (!every) continue;
        if (skip > 0) {
          skip--;
          continue;
        }
        if (files.length >= page) {
          truncated = true;
          break;
        }
        const terms = new Map<string, number>();
        h.matched.forEach((set, k) => {
          for (const t of set) if (!terms.has(t)) terms.set(t, k);
        });
        const whole = terms.size ? findWords(got.text, this.entries.get(path)?.lang ?? null, terms, marks) : true;
        const { lines, more } = linesOf(got.text, marks, true, MAX_FILE_LINES, got.pages);
        const f = fact(path);
        const values = shownValues(f, conditions, setOf(path, f));
        files.push({ path, ...described(this.ctx, path, got.text), live: got.live, lines: o.list ? [] : lines, more: !o.list && (more || !whole), ...(values.length ? { values } : {}), ...(o.list ? editable(f) : {}) });
      }
    }
    return { mode: 'words', files, truncated, total, ...(conditions.length ? { conditions } : {}), ...(reading ? { reading } : {}) };
  }

  /**
   * Files' histories (0166, read as a set's columns from it are): when each was made and last changed, by whom, and
   * everyone who changed it; what is open and not committed yet as changed now. None where the history cannot be read.
   */
  private async histories(paths: readonly string[]): Promise<Map<string, FileHistory> | null> {
    try {
      if (!this.log || Date.now() - this.log.at > LOG_FOR_MS) this.log = { at: Date.now(), commits: await this.ctx.history.log({ merges: false }) };
      const commits = this.log.commits;
      const todo = commits.map((c) => c.id).filter((id) => !this.commitChanges.has(id));
      if (todo.length) {
        const asked = await this.ctx.history.changes(todo);
        for (const id of todo) this.commitChanges.set(id, asked[id] ?? []);
      }
      return withEdited(historiesFrom(paths, commits, (id) => this.commitChanges.get(id) ?? [], { people: true }), await this.ctx.edited());
    } catch (e) {
      this.ctx.log(`could not read the history: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * The workspace's document sets (0142), each folder's properties: a document in one is searched by them as its list
   * shows them (0203). Read at each search, as they are few and small. A column from a document's history (0166) is
   * not one yet.
   */
  private async sets(): Promise<Map<string, Property[]>> {
    const out = new Map<string, Property[]>();
    const files = (await this.ctx.list()).filter((p) => setFolder(p) !== null);
    await Promise.all(files.map(async (file) => {
      const text = await this.ctx.read(file, { maxBytes: 256 * 1024 }).catch(() => null);
      if (text === null) return;
      const folder = setFolder(file)!;
      const properties = readSet(folder, text).properties.filter((p) => !p.key.includes('.'));
      if (properties.length) out.set(folder, properties);
    }));
    return out;
  }


  /** The index brought up to date with the files, and open documents with their rooms. */
  private async update(): Promise<void> {
    if (this.closed) return;
    if (!this.restored) {
      this.restored = true;
      await this.restore();
      // Back after memory was short, and what was kept could not be read: every file read again.
      if (this.away && !this.entries.size) this.built = false;
    }
    // Back after memory was short: what was kept is the index as it was, so only what changed since is read.
    this.away = false;
    const paths = await searchable(this.ctx);
    const now = new Set(paths);
    for (const p of [...this.entries.keys()]) if (!now.has(p)) this.drop(p);
    for (const p of [...this.noText]) if (!now.has(p)) this.noText.delete(p);
    for (const p of [...this.shownToRead]) if (!now.has(p)) this.shownToRead.delete(p);
    if (!this.built || this.everything) this.noText.clear();
    const toRead = paths.filter((p) => !this.noText.has(p) && !this.shownToRead.has(p) && (!this.built || this.everything || !this.entries.has(p) || this.stale.has(p) || this.rooms.has(p)));
    this.stale.clear();
    this.everything = false;
    for (let i = 0; i < toRead.length && !this.closed; i += READ_AT_ONCE) {
      const read = await Promise.all(toRead.slice(i, i + READ_AT_ONCE).map(async (path) => {
        const room = this.rooms.has(path);
        // Not a shown file's text here: that may take a while, and is read in the background.
        const got = await textOf(this.ctx, path, room, false);
        // A room that has gone: its file is what there is now.
        if (room && !got?.live) this.rooms.delete(path);
        return { path, got };
      }));
      for (const { path, got } of read) {
        if (got) await this.put(path, got.text);
        // Not text: perhaps a file shown as it is, with text its format reads (its entry, if it has one, kept till then).
        else this.shownToRead.add(path);
      }
    }
    this.built = true;
    if (this.shownToRead.size && !this.readingShown && !this.closed) {
      this.readingShown = this.readShown().finally(() => {
        this.readingShown = null;
      });
    }
    if (this.unkept && !this.closed) this.keepSoon();
  }

  /**
   * Files that are not text read for the text their format reads (0213: PDFs), one at a time (the host reads one at a
   * time anyway), each indexed as it comes; those with none dropped, and not read again until they change.
   */
  private async readShown(): Promise<void> {
    while (this.shownToRead.size && !this.closed) {
      const path = this.shownToRead.values().next().value!;
      this.shownNow = path;
      this.shownChanged = false;
      const got = await this.ctx.shownText(path).catch((e: unknown) => {
        this.ctx.log(`could not read the text of ${path}: ${(e as Error).message}`);
        return null;
      });
      this.shownNow = null;
      await this.serial(async () => {
        // Changed while it was read: read again (its turn after the others). Gone meanwhile: nothing to index.
        if (this.shownChanged && this.shownToRead.delete(path)) {
          this.shownToRead.add(path);
          return;
        }
        if (this.closed || !this.shownToRead.has(path)) return;
        // Still to read until it is in the index: a search meanwhile (which runs beside this once the index is built)
        // says so, and asks again, rather than taking an answer without it as whole.
        try {
          // One with no text its format reads (a picture), by the fields it was given.
          if (got || Object.keys((await this.ctx.fields(path)) ?? {}).length) await this.put(path, got?.text ?? '', true);
          else {
            this.drop(path);
            this.noText.add(path);
          }
        } finally {
          this.shownToRead.delete(path);
        }
      }).catch((e: unknown) => this.ctx.log(`could not index ${path}: ${(e as Error).message}`));
    }
    if (this.unkept && !this.closed) this.keepSoon();
  }

  /** The index as it was last kept (at this format: the host migrated it first): every file is still read, and checked against it. */
  private async restore(): Promise<void> {
    const kept = (await this.ctx.kept(KEPT).json().catch(() => null)) as unknown as Kept | null;
    if (!kept) return;
    try {
      const words = new WordIndex(kept.index);
      for (const [, , , lang] of kept.files) await loadStemmer(lang);
      this.words = words;
      for (const [path, id, hash, lang, facts, shown] of kept.files) {
        this.entries.set(path, { id, hash, lang, facts, ...(shown ? { shown } : {}) });
        this.paths.set(id, path);
        this.count(lang, facts, 1);
      }
      this.nextId = kept.nextId;
    } catch (e) {
      this.ctx.log(`the index kept could not be taken back, so it is made again: ${(e as Error).message}`);
    }
  }

  /** The index kept a while from now (again from now, if that was asked already). */
  private keepSoon(): void {
    clearTimeout(this.keepTimer);
    this.keepTimer = setTimeout(() => void this.serial(() => this.keep()).catch((e: unknown) => this.ctx.log(`could not keep the index: ${(e as Error).message}`)), KEEP_AFTER_MS);
    this.keepTimer.unref?.();
  }

  /** The index kept, if it changed since it was last. */
  private async keep(): Promise<void> {
    if (!this.unkept) return;
    this.unkept = false;
    const kept: Kept = { nextId: this.nextId, files: [...this.entries].map(([path, e]) => (e.shown ? [path, e.id, e.hash, e.lang, e.facts, true] : [path, e.id, e.hash, e.lang, e.facts])), index: this.words.save() };
    await this.ctx.kept(KEPT).setJson(kept as unknown as Json);
  }

  /** A file indexed with this text (if it is not already): `shown`, the text a shown file's format reads (0213). */
  private async put(path: string, text: string, shown = false): Promise<void> {
    const type = this.ctx.typeOf(path);
    // Of a file that is not a document, the fields it was given (0766, 1115): in it or beside it.
    const given = type?.header ? null : await this.ctx.fields(path);
    const own = given && Object.keys(given).length ? given : null;
    const hash = hashOf(own ? `${text}\0${JSON.stringify(own)}` : text);
    const had = this.entries.get(path);
    if (had?.hash === hash && !!had.shown === shown) return;
    const lang = await this.languageOf(path, text, had?.lang ?? null, shown);
    await loadStemmer(lang);
    const title = (type?.header ? type.header.title?.read(text) : typeof own?.title === 'string' ? own.title.trim() : null) ?? '';
    const fields = type?.header ? (type.header.read(text) ?? {}) : own;
    const facts: Facts = { fields: fields && plainFields(fields), ...(own ? { file: true } : {}), words: proseWords(type, text), title: title || null, type: type?.id ?? null, typeLabel: type?.label ?? null };
    const body: string[] = [];
    scan(text, lang, (term) => body.push(term));
    const head: string[] = [];
    scan(`${title} ${nameOf(path)}`, lang, (term) => head.push(term));
    if (had) this.drop(path);
    const id = this.nextId++;
    this.words.add(id, body, head);
    this.entries.set(path, { id, hash, lang, facts, ...(shown ? { shown } : {}) });
    this.paths.set(id, path);
    this.count(lang, facts, 1);
    this.unkept = true;
  }

  /** A file's language and header fields counted in (1) or out (-1). */
  private count(lang: string | null, facts: Facts, by: 1 | -1): void {
    const add = (map: Map<string, number>, key: string) => {
      const n = (map.get(key) ?? 0) + by;
      if (n > 0) map.set(key, n);
      else map.delete(key);
    };
    if (stemmed(lang)) add(this.langs, lang!);
    for (const k of Object.keys(facts.fields ?? {})) add(this.keys, k.toLowerCase());
  }

  private drop(path: string): void {
    const e = this.entries.get(path);
    if (!e) return;
    this.unkept = true;
    this.words.remove(e.id);
    this.entries.delete(path);
    this.paths.delete(e.id);
    this.count(e.lang, e.facts, -1);
  }

  /**
   * A file's language: its header's (`lang`), else told from its words, for a document of prose (once: `told`, what
   * it was told to be before, is kept, so a document being typed is not told again at each word). Other files (code,
   * data) have none: their words are indexed as they are. A file shown as it is (`shown`, 0213: a PDF) is prose: told
   * from its first words.
   */
  private async languageOf(path: string, text: string, told: string | null, shown = false): Promise<string | null> {
    const type = this.ctx.typeOf(path);
    const declared = declaredLanguage(type?.header?.read(text)?.lang);
    if (declared) return declared;
    if ((!type?.prose && !shown) || !text) return null;
    if (told) return told;
    await loadDetector();
    return detectLanguage(type?.prose ? type.prose(text) : text.slice(0, SHOWN_SAMPLE));
  }
}
