// A Zotero library, kept as a copy on this computer (decision 0177): every item
// and collection once, then only what changed since the library's last version
// (`since`, Last-Modified-Version, and /deleted for what was taken away).
// Searching and browsing read the copy, so they work offline and ask Zotero
// nothing as people type.
//
// Only items that can be cited are kept whole: notes, attachments and
// annotations are remembered by version, type and the item they belong to, so
// an item can say how many it has, and they are not fetched again.
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import type { CslItem, PdfAnnotation, PdfAnnotationWritten, PdfMarkWrite, ReferenceCollection, ReferenceItem, ReferenceLibrary, ReferenceNote, ReferenceNoteRead, ReferenceFile, ReferenceNoteWriting, ReferenceQuery } from '@kuraa-writer/references/contract';
import { annotationOf, keyFor, made, written } from './annotations.js';
import { drawMark } from './pdf-marks.js';
import { ZoteroApi, type ApiOptions } from './api.js';
import { markdownToNote, noteTitle, noteToMarkdown, roundTrip } from './note.js';

/** How many items one request fetches: the most Zotero gives. */
const BATCH = 50;
/** Items that are not cited: they are kept by version, type and parent only. */
const NOT_CITED = new Set(['note', 'attachment', 'annotation']);
/** The copy's own format: a copy of another is made again. 2: collections, and items' collections, type, date added, parent. 3: notes' text. 4: attachments' title, type, file name, kind and address. 5: attachments' MD5 (0251). */
const FORMAT = 5;

interface Kept {
  /** The item's version. */
  v: number;
  /** As CSL JSON; absent for what is not cited. */
  csl?: CslItem;
  /** Its own citation key, if it has one. */
  ck?: string | null;
  /** Its Zotero type ('journalArticle', 'note'). */
  t?: string;
  /** The collections it is in. */
  c?: string[];
  /** When it was added (ISO). */
  a?: string;
  /** A note's text, as Zotero saves it (its HTML). */
  n?: string;
  /** An attachment's title, type, file name, link mode and address, as Zotero says them. */
  f?: { title?: string; type?: string; name?: string; mode?: string; url?: string; md5?: string };
  /** The item it belongs to (a note's, an attachment's). */
  p?: string;
}

interface KeptCollection {
  v: number;
  name: string;
  parent: string | null;
}

interface Copy {
  format?: number;
  /** The library's version the copy is at (0: none yet). */
  version: number;
  updated: string | null;
  items: Record<string, Kept>;
  collections?: Record<string, KeptCollection>;
}

interface ZoteroItem {
  key: string;
  version: number;
  data?: { itemType?: string; citationKey?: unknown; extra?: unknown; collections?: unknown; dateAdded?: unknown; parentItem?: unknown; note?: unknown; title?: unknown; contentType?: unknown; filename?: unknown; linkMode?: unknown; url?: unknown; md5?: unknown };
  csljson?: CslItem;
}

interface ZoteroCollection {
  key: string;
  version: number;
  data?: { name?: unknown; parentCollection?: unknown };
}

/** A library's id as Zotero's paths name it: `users/123`, `groups/456`. */
export const LIBRARY = /^(users|groups)\/\d{1,20}$/;

/** The citation key an item says it has: Zotero 8's own field, else Better BibTeX's line in Extra. */
export function ownCitationKey(data: ZoteroItem['data']): string | null {
  const own = typeof data?.citationKey === 'string' ? data.citationKey.trim() : '';
  if (own && !/\s/.test(own)) return own;
  const extra = typeof data?.extra === 'string' ? data.extra : '';
  return /^\s*Citation Key:\s*(\S+)\s*$/im.exec(extra)?.[1] ?? null;
}

/** Letters without their accents, in lower case, for matching what was typed. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The family names of an item's authors (or editors), in order. */
export function familyNames(csl: CslItem): string[] {
  const names = (Array.isArray(csl.author) && csl.author.length ? csl.author : Array.isArray(csl.editor) ? csl.editor : []) as unknown[];
  return names.map((n) => {
    const p = (n ?? {}) as Record<string, unknown>;
    return String(p.family ?? p.literal ?? p.given ?? '').trim();
  }).filter(Boolean);
}

/** An item's year as CSL has it ('2020'), or ''. */
export function yearOf(csl: CslItem): string {
  const issued = (csl.issued ?? {}) as Record<string, unknown>;
  const parts = issued['date-parts'];
  const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
  if (first !== undefined && first !== null && String(first).trim()) return String(first).trim();
  return /\d{4}/.exec(String(issued.raw ?? issued.literal ?? ''))?.[0] ?? '';
}

/** What an item has under it: its notes and attachments counted, and its files. */
interface Children {
  notes: number;
  attachments: number;
  files: ReferenceFile[];
}

/** An attachment as one of an item's files: kept at Zotero (imported), on someone's disk (linked), or a web link. */
function fileOf(key: string, f: NonNullable<Kept['f']>): ReferenceFile {
  const kind = f.mode === 'linked_url' ? 'link' : f.mode === 'linked_file' ? 'linked' : 'stored';
  return { key, title: f.title ?? f.name ?? key, type: f.type ?? '', name: f.name ?? null, kind, ...(f.url ? { url: f.url } : {}), ...(f.md5 ? { md5: f.md5 } : {}) };
}

/** An attachment's details, as the copy keeps them. */
function attachmentOf(data: ZoteroItem['data']): Kept['f'] {
  const s = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const out = { title: s(data?.title), type: s(data?.contentType), name: s(data?.filename), mode: s(data?.linkMode), url: s(data?.url), md5: s(data?.md5) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Kept['f'];
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

interface Entry {
  id: string;
  key: string;
  ck: string | null;
  csl: CslItem;
  kept: Kept;
  first: string;
  title: string;
  year: string;
  text: string;
}

/** What a library is opened with: its folder for copies, the log, and the type notes are read and written in. */
export interface ZoteroContext {
  /** A folder of its own on this computer, for the copies it keeps (its part's cache folder). */
  cacheDir: string;
  log(message: string): void;
  /** Pandoc Markdown as the host has it (`formats`, 0426 H6), asked as a note is read or written; throws, in words, where it has none. */
  type(): DocumentType;
}

export class ZoteroLibrary implements ReferenceLibrary {
  private readonly api: ZoteroApi;
  private readonly copyFile: string;
  private copy: Copy | null = null;
  private loading: Promise<Copy> | null = null;
  private updating: Promise<void> | null = null;
  /** What searching and browsing read, made once per change of the copy: the items cited, and each one's notes and attachments. */
  private index: { entries: Entry[]; children: Map<string, Children> } | null = null;

  constructor(key: string, private readonly library: string, private readonly ctx: ZoteroContext, o: ApiOptions = {}) {
    if (!LIBRARY.test(library)) throw new Error(`Not a Zotero library: ${library}`);
    this.api = new ZoteroApi(key, o);
    this.copyFile = join(ctx.cacheDir, `${library.replace('/', '-')}.json`);
  }

  /** An item's address, which never changes. */
  private address(key: string): string {
    return `http://zotero.org/${this.library}/items/${key}`;
  }

  /** Where Zotero's own app shows an item. */
  private openIn(key: string): string {
    const [kind, id] = this.library.split('/');
    return kind === 'users' ? `zotero://select/library/items/${key}` : `zotero://select/groups/${id}/items/${key}`;
  }

  private load(): Promise<Copy> {
    if (this.copy) return Promise.resolve(this.copy);
    const none = (): Copy => ({ format: FORMAT, version: 0, updated: null, items: {}, collections: {} });
    this.loading ??= readFile(this.copyFile, 'utf8').then((text) => {
      const c = JSON.parse(text) as Copy;
      if (typeof c.version !== 'number' || !c.items || typeof c.items !== 'object') throw new Error('not a copy');
      if (c.format === FORMAT) return c;
      // A copy kept before notes' text (2), attachments' details (3) or their MD5 (4) were: those fetched again (every
      // item's version asked anew, theirs changed so they differ), the rest as it is.
      if (c.format === 2 || c.format === 3 || c.format === 4) {
        const again = (k: Kept) => (k.t === 'note' && c.format === 2) || k.t === 'attachment';
        const items: Record<string, Kept> = {};
        for (const [key, k] of Object.entries(c.items)) items[key] = again(k) ? { ...k, v: -1 } : k;
        return { ...c, format: FORMAT, version: 0, items };
      }
      // One kept before collections were: made again, from the start.
      return none();
    }).catch(none).then((c) => (this.copy = c));
    return this.loading;
  }

  /** The copy written whole, readable only by this computer's person, or not at all. */
  private async save(c: Copy): Promise<void> {
    await mkdir(this.ctx.cacheDir, { recursive: true });
    const tmp = `${this.copyFile}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify(c), { mode: 0o600 });
      await rename(tmp, this.copyFile);
    } catch (e) {
      await rm(tmp, { force: true });
      throw e;
    }
  }

  update(): Promise<void> {
    this.updating ??= this.bringUpToDate().finally(() => {
      this.updating = null;
    });
    return this.updating;
  }

  private async bringUpToDate(): Promise<void> {
    const c = await this.load();
    const base = `/${this.library}`;
    const since = c.version;
    const versions = await this.api.get<Record<string, number>>(`${base}/items`, { since, format: 'versions' }, since ? { 'If-Modified-Since-Version': String(since) } : {});
    if (versions.status === 304) {
      c.updated = new Date().toISOString();
      await this.save(c);
      return;
    }
    const changed = Object.entries(versions.body ?? {}).filter(([key, v]) => c.items[key]?.v !== v).map(([key]) => key);
    const items = { ...c.items };
    for (let i = 0; i < changed.length; i += BATCH) {
      const keys = changed.slice(i, i + BATCH);
      const got = await this.api.get<ZoteroItem[]>(`${base}/items`, { itemKey: keys.join(','), include: 'data,csljson', limit: BATCH });
      for (const it of got.body ?? []) {
        if (typeof it?.key !== 'string' || typeof it.version !== 'number') continue;
        const type = it.data?.itemType ?? '';
        const parent = str(it.data?.parentItem);
        items[it.key] = NOT_CITED.has(type) || !it.csljson
          ? { v: it.version, t: type, ...(parent ? { p: parent } : {}), ...(type === 'note' && typeof it.data?.note === 'string' ? { n: it.data.note } : {}), ...(type === 'attachment' ? { f: attachmentOf(it.data) } : {}) }
          : { v: it.version, csl: it.csljson, ck: ownCitationKey(it.data), t: type, c: strings(it.data?.collections), ...(str(it.data?.dateAdded) ? { a: str(it.data?.dateAdded) } : {}) };
      }
    }
    // Its collections, the same way: their versions, then those that changed.
    const collections = { ...(c.collections ?? {}) };
    const cv = await this.api.get<Record<string, number>>(`${base}/collections`, { since, format: 'versions' });
    const changedCollections = Object.entries(cv.body ?? {}).filter(([key, v]) => collections[key]?.v !== v).map(([key]) => key);
    for (let i = 0; i < changedCollections.length; i += BATCH) {
      const keys = changedCollections.slice(i, i + BATCH);
      const got = await this.api.get<ZoteroCollection[]>(`${base}/collections`, { collectionKey: keys.join(','), limit: BATCH });
      for (const col of got.body ?? []) {
        if (typeof col?.key !== 'string' || typeof col.version !== 'number') continue;
        collections[col.key] = { v: col.version, name: String(col.data?.name ?? ''), parent: str(col.data?.parentCollection) ?? null };
      }
    }
    if (since) {
      const deleted = await this.api.get<{ items?: string[]; collections?: string[] }>(`${base}/deleted`, { since });
      for (const key of deleted.body?.items ?? []) delete items[key];
      for (const key of deleted.body?.collections ?? []) delete collections[key];
    }
    const next: Copy = { format: FORMAT, version: versions.version ?? since, updated: new Date().toISOString(), items, collections };
    await this.save(next);
    this.copy = next;
    this.index = null;
  }

  updated(): string | null {
    return this.copy?.updated ?? null;
  }

  size(): number {
    return this.copy ? Object.values(this.copy.items).filter((k) => k.csl).length : 0;
  }

  private async indexed() {
    const c = await this.load();
    if (this.index) return this.index;
    const children = new Map<string, Children>();
    for (const [key, k] of Object.entries(c.items)) {
      if (!k.p || (k.t !== 'note' && k.t !== 'attachment')) continue;
      const n = children.get(k.p) ?? { notes: 0, attachments: 0, files: [] };
      if (k.t === 'note') n.notes++;
      else {
        n.attachments++;
        n.files.push(fileOf(key, k.f ?? {}));
      }
      children.set(k.p, n);
    }
    const entries = Object.entries(c.items).flatMap(([key, k]): Entry[] => {
      if (!k.csl) return [];
      const names = familyNames(k.csl);
      const title = String(k.csl.title ?? '');
      const year = yearOf(k.csl);
      return [{
        id: this.address(key),
        key,
        ck: k.ck ?? null,
        csl: k.csl,
        kept: k,
        first: fold(names[0] ?? title),
        title: fold(title),
        year,
        text: fold([k.ck ?? '', ...names, year, title, String(k.csl['container-title'] ?? '')].join(' ')),
      }];
    });
    this.index = { entries, children };
    return this.index;
  }

  /** How well an entry matches what was typed: 0 its own key, 1 its first author, 2 otherwise; -1 not at all. */
  private static score(words: string[], e: Entry): number {
    if (!words.length) return 2;
    if (e.ck && fold(e.ck).startsWith(words.join(' '))) return 0;
    if (!words.every((w) => e.text.includes(w))) return -1;
    return e.first.startsWith(words[0]!) ? 1 : 2;
  }

  private itemOf(e: Entry, children: Map<string, Children>): ReferenceItem {
    const n = children.get(e.key);
    return {
      id: e.id,
      citationKey: e.ck,
      csl: e.csl,
      ...(e.kept.c ? { collections: e.kept.c } : {}),
      ...(e.kept.t ? { kind: e.kept.t } : {}),
      ...(e.kept.a ? { added: e.kept.a } : {}),
      notes: n?.notes ?? 0,
      attachments: n?.attachments ?? 0,
      files: n?.files ?? [],
      openIn: this.openIn(e.key),
    };
  }

  async search(text: string, limit: number): Promise<ReferenceItem[]> {
    const words = fold(text).split(/\s+/).filter(Boolean);
    const { entries, children } = await this.indexed();
    return entries
      .map((e) => ({ e, s: ZoteroLibrary.score(words, e) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || a.e.first.localeCompare(b.e.first) || a.e.year.localeCompare(b.e.year))
      .slice(0, limit)
      .map(({ e }) => this.itemOf(e, children));
  }

  async item(id: string): Promise<ReferenceItem | null> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!id.startsWith(prefix)) return null;
    const { entries, children } = await this.indexed();
    const e = entries.find((x) => x.key === id.slice(prefix.length));
    return e ? this.itemOf(e, children) : null;
  }

  async collections(): Promise<ReferenceCollection[]> {
    const c = await this.load();
    const { entries } = await this.indexed();
    const sizes = new Map<string, number>();
    for (const e of entries) for (const col of e.kept.c ?? []) sizes.set(col, (sizes.get(col) ?? 0) + 1);
    return Object.entries(c.collections ?? {})
      .map(([id, k]) => ({ id, name: k.name, parent: k.parent && c.collections?.[k.parent] ? k.parent : null, size: sizes.get(id) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async items(q: ReferenceQuery): Promise<{ total: number; items: ReferenceItem[] }> {
    const words = fold(q.text ?? '').split(/\s+/).filter(Boolean);
    const { entries, children } = await this.indexed();
    const by = q.sort ?? 'author';
    const order = (a: { e: Entry; s: number }, b: { e: Entry; s: number }) => {
      if (words.length && a.s !== b.s) return a.s - b.s;
      if (by === 'year') return b.e.year.localeCompare(a.e.year) || a.e.first.localeCompare(b.e.first);
      if (by === 'title') return a.e.title.localeCompare(b.e.title);
      if (by === 'added') return (b.e.kept.a ?? '').localeCompare(a.e.kept.a ?? '');
      return a.e.first.localeCompare(b.e.first) || a.e.year.localeCompare(b.e.year);
    };
    const found = entries
      .filter((e) => !q.collection || e.kept.c?.includes(q.collection))
      .map((e) => ({ e, s: ZoteroLibrary.score(words, e) }))
      .filter((x) => x.s >= 0)
      .sort(order);
    const start = Math.max(0, q.start);
    return { total: found.length, items: found.slice(start, start + Math.max(0, q.limit)).map(({ e }) => this.itemOf(e, children)) };
  }

  /** An item's notes; with `null`, the library's notes on their own (no item's). */
  async notes(item: string | null): Promise<ReferenceNote[]> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (item !== null && !item.startsWith(prefix)) return [];
    const parent = item === null ? undefined : item.slice(prefix.length);
    const c = await this.load();
    return Object.entries(c.items)
      .filter(([, k]) => k.t === 'note' && k.p === parent && typeof k.n === 'string')
      .map(([key, k]) => ({ id: this.address(key), parent: item, title: noteTitle(k.n!), version: k.v }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async image(note: string, key: string): Promise<{ bytes: Uint8Array; type: string } | null> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!note.startsWith(prefix) || !/^[A-Z0-9]{8}$/.test(key)) return null;
    // Only an image the note names: its own attachment's file, nothing else of the library.
    const n = (await this.load()).items[note.slice(prefix.length)];
    if (n?.t !== 'note' || !n.n?.includes(`data-attachment-key="${key}"`)) return null;
    return this.api.download(`/${this.library}/items/${key}/file`);
  }

  /** One of the item's own attachments kept at Zotero, as the copy has it: nothing else of the library (no link, no file on someone's disk, no other item's). */
  private async stored(item: string, key: string) {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!item.startsWith(prefix) || !/^[A-Z0-9]{8}$/.test(key)) return null;
    const k = (await this.load()).items[key];
    if (k?.t !== 'attachment' || k.p !== item.slice(prefix.length) || k.f?.mode === 'linked_url' || k.f?.mode === 'linked_file') return null;
    // Kept on this computer once fetched, by its version: fetched again only once it changes.
    return { k, kept: join(this.ctx.cacheDir, 'files', `${this.library.replace('/', '-')}-${key}-${k.v}`) };
  }

  async file(item: string, key: string): Promise<{ bytes: Uint8Array; type: string; name: string | null } | null> {
    const f = await this.fileStream(item, key);
    if (!f) return null;
    const pieces: Uint8Array[] = [];
    for await (const piece of f.body) pieces.push(piece);
    return { bytes: new Uint8Array(Buffer.concat(pieces)), type: f.type, name: f.name };
  }

  /**
   * The file as it comes (0185): from this computer where kept, else from Zotero, written to this computer as it
   * arrives and kept once it is whole (a file stopped before it is whole is not kept).
   */
  async fileStream(item: string, key: string): Promise<{ type: string; name: string | null; size: number | null; body: AsyncIterable<Uint8Array> } | null> {
    const found = await this.stored(item, key);
    if (!found) return null;
    const { k, kept } = found;
    const name = k.f?.name ?? null;
    const size = await stat(kept).then((s) => s.size, () => null);
    if (size !== null) {
      return {
        type: k.f?.type || 'application/octet-stream',
        name,
        size,
        body: (async function* () {
          for await (const piece of createReadStream(kept)) yield piece as Uint8Array;
        })(),
      };
    }
    const got = await this.api.downloadStream(`/${this.library}/items/${key}/file`, 300 * 1024 * 1024);
    await mkdir(join(this.ctx.cacheDir, 'files'), { recursive: true });
    const part = `${kept}.${randomBytes(6).toString('hex')}.part`;
    async function* body(): AsyncGenerator<Uint8Array> {
      const out = await open(part, 'w', 0o600);
      let whole = false;
      try {
        for await (const piece of got.body) {
          await out.write(piece);
          yield piece;
        }
        whole = true;
      } finally {
        await out.close();
        if (whole) await rename(part, kept);
        else await rm(part, { force: true });
      }
    }
    return { type: k.f?.type || got.type || 'application/octet-stream', name, size: got.size, body: body() };
  }

  async note(id: string, keyOf: (uri: string) => string | null, o: { imageSrc?(key: string): string } = {}): Promise<ReferenceNoteRead | null> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!id.startsWith(prefix)) return null;
    const k = (await this.load()).items[id.slice(prefix.length)];
    if (!k || k.t !== 'note' || typeof k.n !== 'string') return null;
    const type = this.ctx.type();
    const read = noteToMarkdown(type, k.n, keyOf, o.imageSrc ? { imageSrc: o.imageSrc } : {});
    // Whether it goes to a document and back unchanged: its citations named back by the keys `keyOf` gave them.
    const byKey = new Map(read.cites.map((uri) => [keyOf(uri), uri] as const).filter((e): e is [string, string] => !!e[0]));
    const trip = roundTrip(type, k.n, keyOf, { uriOf: (key) => byKey.get(key) ?? null });
    return {
      note: { id, parent: k.p ? this.address(k.p) : null, title: noteTitle(k.n), version: k.v },
      markdown: read.markdown,
      shown: read.shown,
      cites: read.cites,
      lost: read.lost,
      why: trip.why,
      images: read.images,
    };
  }

  async updateNote(id: string, markdown: string, version: number, w: ReferenceNoteWriting): Promise<{ version: number } | { changed: true } | { cannot: string[] }> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!id.startsWith(prefix)) throw new Error('That note is not in this library.');
    const key = id.slice(prefix.length);
    const written = markdownToNote(this.ctx.type(), markdown, w);
    if (written.cannot.length) return { cannot: written.cannot };
    // Nothing sent that would change nothing: the note as the copy has it at that version, the same.
    const k = (await this.load()).items[key];
    if (k?.v === version && k.n === written.html) return { version };
    const r = await this.api.patch(`/${this.library}/items/${key}`, { note: written.html }, version);
    if (r.status === 412) return { changed: true };
    // The copy brought up to date, so it holds the note as Zotero has it now.
    await this.update().catch(() => undefined);
    return { version: r.version ?? (await this.load()).items[key]?.v ?? version };
  }

  async addNote(parent: string | null, markdown: string, w: ReferenceNoteWriting): Promise<{ note: ReferenceNote } | { cannot: string[] }> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (parent !== null && !parent.startsWith(prefix)) throw new Error('That item is not in this library.');
    const written = markdownToNote(this.ctx.type(), markdown, w);
    if (written.cannot.length) return { cannot: written.cannot };
    // Nothing: an empty note, as Zotero's own New Note makes one (0239), to be written in place.
    // A token of its own, so the same note sent again after a lost answer is not added twice.
    const token = randomBytes(16).toString('hex');
    const r = await this.api.post<{ successful?: Record<string, { key?: string; version?: number }>; failed?: Record<string, { message?: string }> }>(
      `/${this.library}/items`,
      [{ itemType: 'note', note: written.html, tags: [], ...(parent ? { parentItem: parent.slice(prefix.length) } : {}) }],
      { 'Zotero-Write-Token': token },
    );
    const failed = r.body?.failed?.['0'];
    if (failed) throw new Error(`Zotero did not take the note: ${failed.message ?? 'no reason given'}.`);
    const made = r.body?.successful?.['0'];
    if (!made?.key || typeof made.version !== 'number') throw new Error('Zotero did not say it took the note.');
    // The copy brought up to date, so it holds the note as Zotero has it.
    await this.update().catch(() => undefined);
    return { note: { id: this.address(made.key), parent, title: noteTitle(written.html), version: made.version } };
  }

  // -------------------------------------------------------------------------------------------------------------
  // Annotations on its PDFs (0251): a tablet's marks written as Zotero's own.

  async fileByHash(md5: string): Promise<{ item: string; key: string } | null> {
    const want = md5.toLowerCase();
    for (const [key, k] of Object.entries((await this.load()).items)) {
      if (k.t !== 'attachment' || k.f?.md5?.toLowerCase() !== want || k.f.mode === 'linked_url' || k.f.mode === 'linked_file') continue;
      return { item: this.address(k.p ?? key), key };
    }
    return null;
  }

  async annotations(file: string): Promise<PdfAnnotation[]> {
    const out: PdfAnnotation[] = [];
    for (let start = 0; ; start += BATCH) {
      const page = await this.api.get<{ key?: unknown; version?: unknown; data?: Record<string, unknown> }[]>(`/${this.library}/items/${file}/children`, { itemType: 'annotation', limit: BATCH, start });
      for (const it of page.body ?? []) {
        const a = annotationOf(it);
        if (a) out.push(a);
      }
      if ((page.body ?? []).length < BATCH || start + BATCH >= (page.total ?? 0)) return out;
    }
  }

  async writeAnnotations(file: string, writes: { mark: PdfMarkWrite; version?: number }[]): Promise<PdfAnnotationWritten[]> {
    const out: PdfAnnotationWritten[] = new Array(writes.length);
    const base = `/${this.library}/items`;
    // Each mark drawn as Zotero's reader draws one made in it (pdf-marks.ts); one that says nowhere it lies, refused.
    const drawn = writes.map((w, i) => {
      const a = drawMark(w.mark);
      if (!a) out[i] = { failed: 'It says nowhere on the page it lies.' };
      return a;
    });
    // New ones, as many at once as Zotero takes, each with the key its mark gives it.
    const fresh = writes.flatMap((w, i) => (w.version === undefined && drawn[i] ? [{ a: drawn[i], i }] : []));
    for (let n = 0; n < fresh.length; n += BATCH) {
      const batch = fresh.slice(n, n + BATCH);
      const r = await this.api.post<{ successful?: Record<string, { key?: string; version?: number }>; failed?: Record<string, { code?: number; message?: string }> }>(
        base,
        batch.map(({ a }) => made(file, a)),
        // Sent again as it was if a gateway lost it (api.ts): the token makes Zotero do it once.
        { 'Zotero-Write-Token': randomBytes(16).toString('hex') },
      );
      for (const [j, { a, i }] of batch.entries()) {
        const won = r.body?.successful?.[String(j)];
        const lost = r.body?.failed?.[String(j)];
        if (won?.key && typeof won.version === 'number') out[i] = { id: won.key, version: won.version, colour: String(made(file, a).annotationColor) };
        else if (lost?.code === 412) {
          // Made from the same mark before: there already, at its version now.
          const key = keyFor(a.from);
          const there = await this.api.get<{ version?: number }>(`${base}/${key}`).catch(() => null);
          out[i] = typeof there?.body?.version === 'number' ? { exists: { id: key, version: there.body.version } } : { failed: lost.message ?? 'Zotero refused it.' };
        } else out[i] = { failed: lost?.message ?? 'Zotero did not say it took it.' };
      }
    }
    // Changes, one at a time, each only if still at the version it was sent at.
    for (const [i, w] of writes.entries()) {
      const a = drawn[i];
      if (w.version === undefined || !a) continue;
      const key = keyFor(a.from);
      const fields = written(a);
      const r = await this.api.patch(`${base}/${key}`, fields, w.version, { gone: true });
      const colour = typeof fields.annotationColor === 'string' ? { colour: fields.annotationColor } : {};
      out[i] = r.status === 412 ? { changed: true } : r.status === 404 ? { gone: true } : { id: key, version: r.version ?? w.version, ...colour };
    }
    return out;
  }

  async deleteAnnotation(id: string, version: number): Promise<'deleted' | 'changed' | 'gone'> {
    const r = await this.api.delete(`/${this.library}/items/${id}`, version);
    return r.status === 412 ? 'changed' : r.status === 404 ? 'gone' : 'deleted';
  }

  async deleted(since: number): Promise<{ ids: string[]; version: number }> {
    const r = await this.api.get<{ items?: string[] }>(`/${this.library}/deleted`, { since });
    return { ids: (r.body?.items ?? []).filter((k): k is string => typeof k === 'string'), version: r.version ?? since };
  }

  close(): void {
    this.index = null;
  }
}
