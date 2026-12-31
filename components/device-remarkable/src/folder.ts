// Kuraa's own folder in a person's reMarkable cloud (decision 0181), and the only
// calls the component makes there. A pairing may read, change and delete
// everything in the person's cloud; Kuraa keeps itself to this: make a folder
// inside `Kuraa`, add a document inside it; list the library (its names and
// folders, to browse in the Devices view), and read a document when it is opened
// there or is under `Kuraa`. Nothing that moves, renames, changes or deletes is
// reachable: `Cloud` (cloud.ts) is all of the cloud this file is given, and nothing
// else of the component holds a client. One exception, since 0252 (step 3): a
// document's pages edited from Kuraa (`edit`), given what writes pages
// (`PageWriter`) only for that, which the core lets happen only while the person
// allows it: edits added to the pages edited, nothing else of the document or the
// library touched. Another, since 0390: a folder made anywhere, and folders and
// documents moved to the trash (`makeFolderIn`, `trash`), as the person asks in the
// Devices view, given what changes the library (`LibraryWriter`) only for those, and
// only while the person allows changing the device from Kuraa; and, for a folder
// linked whole (0465, step 2), items moved and renamed and notebooks made
// (`moveInto`, `renameItem`, `makeNotebookIn`); and a PDF or an EPUB the person drops on
// a folder there (`addFileIn`, 0720). Nothing is deleted for good.
//
// Since 0277 the library (rmapi-js 15) keeps a time limit on every request, tries
// again what may be tried again, and keeps at most so many requests in flight: the
// listing 0181 did here itself, around 14.4.3, is the library's again.
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { blocks as rmBlocks, GenerationConflictError, HashChangedError, type DocumentContent } from 'rmapi-js/lazy';
import type { DeviceHighlight, DeviceInk, DrawnDocument, LibraryEntry, MarkedPage, OpenedDocument, PageEdit, PdfPage, SentItem } from '@kuraa-writer/devices/contract';
import type { At, Cloud, Item, LibraryWriter, PageWriter } from './cloud.js';
import { authorsOf, blankScene, editedPage, KURAA_AUTHOR } from './edit.js';
import { placeInk } from './place.js';
import { DPI, hexOf, inkMarks, strokesOf } from './ink.js';
import { notebookBlocks } from './notebook.js';
import { blankPage, drawnPage } from './pages.js';
import { colourName, key, Scene } from './scene.js';

/** A box on a page, in points: `x` from its middle, `y` from its top. */
type Rect = { x: number; y: number; w: number; h: number };

/** A page as a document's `.content` lists it: its id, the PDF's page it shows (none for a page added on the tablet). */
export interface ContentPage { id: string; redir?: { value: number }; template?: { value: string } }

/**
 * A document's pages in order, deleted ones left out, from either layout of its `.content`: the tablet's own
 * (`cPages`), or the older one (`pages` and `redirectionPageMap`, as a PDF sent keeps it until the tablet writes its
 * `.content` again), where a PDF's pages are its own in order unless a map says otherwise, and a notebook's pages show
 * none.
 */
export function pagesOf(content: DocumentContent): ContentPage[] {
  const list = content.pageList();
  if (list) {
    return list.pages.filter((p) => !p.deleted?.value).map((p) => ({
      id: p.id,
      ...(p.redir ? { redir: { value: p.redir.value } } : {}),
      ...(p.template ? { template: { value: p.template.value } } : {}),
    }));
  }
  const ids = content.pages();
  if (!ids) return [];
  const map = content.redirectionPageMap();
  const document = content.fileType === 'pdf' || content.fileType === 'epub';
  return ids.map((id, i): ContentPage => {
    const to = map ? map[i] : document ? i : undefined;
    return { id, ...(typeof to === 'number' && to >= 0 ? { redir: { value: to } } : {}) };
  });
}

/** The longest name a folder made in Kuraa may have (0390). */
const MOST_NAME = 200;

/** How many copies of a page, as it was before Kuraa wrote to it, are kept on this computer. */
const KEPT_BEFORE = 5;

/** The folder at the top of the library Kuraa keeps to. */
export const TOP = 'Kuraa';

export interface Limits {
  /** The longest a request may wait for its answer, or the next piece of it, before it is given up (and tried again). */
  requestMs: number;
  /** How many times a request that failed in passing (the network, a 5xx) is tried again, where that is safe. */
  retries: number;
  /** The most requests in flight at once. */
  concurrency: number;
  /** How many times an edit of pages is read and written again, where the document changed meanwhile. */
  tries: number;
  /** How long a fresh listing stands for the calls after it (ms; 0287): 10 s unless said. */
  fresh?: number;
}

/**
 * Measured on the owner's library (406 items, 2026-12-03; 0277): a first listing is two rounds of small reads, each
 * item's index and then its metadata, each read about half a second whatever else is in flight, so the time is the
 * rounds' reads over how many go at once: 20 s at 32, 9 s at 96, little less at 128. The time limit applies only to
 * small reads and downloads (a download's restarts with each piece that arrives; uploads have none), so it bounds what
 * a read the cloud never answers costs a round, as one now and then does: 15 s, several times the slowest answered.
 */
export const LIMITS: Limits = { requestMs: 15_000, retries: 3, concurrency: 96, tries: 3 };

/**
 * Highlight fragments joined into passages: a fragment that starts where the one before it ends (give or take the
 * space between lines), in the same colour, goes on it. In the page's order where they say where they start. A
 * passage keeps every fragment's boxes (`rects`), where they have them.
 */
export function joined<T extends { id: string; text: string; colour: string; start?: number; length: number; rects?: unknown[] }>(fragments: T[]): T[] {
  const placed = fragments.every((f) => f.start !== undefined) ? [...fragments].sort((a, b) => a.start! - b.start!) : fragments;
  const out: T[] = [];
  for (const f of placed) {
    const last = out[out.length - 1];
    if (last && last.colour === f.colour && last.start !== undefined && f.start !== undefined && f.start >= last.start + last.length - 1 && f.start <= last.start + last.length + 3) {
      const rects = last.rects && f.rects ? { rects: [...last.rects, ...f.rects] } : {};
      out[out.length - 1] = { ...last, text: `${last.text.trimEnd()} ${f.text.trimStart()}`, length: f.start + f.length - last.start, ...rects };
    } else out.push({ ...f });
  }
  return out;
}

/** `fn` over `items`, at most `n` at once, in order. */
export async function pool<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

/** Whether an item is in the library: not in the trash, nor in a folder that is (nor in one that is gone). */
function alive(items: Item[]): (e: Item) => boolean {
  const byId = new Map(items.map((e) => [e.id, e]));
  return (e) => {
    for (let at: Item | undefined = e, n = 0; at && n < 64; n++) {
      if (at.parent === 'trash') return false;
      if (!at.parent) return true;
      at = byId.get(at.parent);
    }
    return false;
  };
}

/** A page's file read; null where it is not version 6. */
const sceneOf = (bytes: Uint8Array | undefined | null) => (bytes ? Scene.read(bytes) : null);

/** The folder's ids, remembered on this computer (in the component's own folder there) so they need not be looked for each time. */
interface Remembered { top?: string }

/**
 * Where the folder's own choices are kept (its top folder's id, 0823): lost, a second Kuraa folder would be made on the
 * tablet, so kept as the host keeps a part's files (written whole, never a cache the system may clear), where it can be.
 */
export interface FolderMemory {
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

export class KuraaFolder {
  /**
   * Documents found anywhere in the library by `findDocument` (0251: a PDF linked to a reference library's, wherever
   * the person keeps it): their file and marks may be read, as those under the top folder may. Nothing else outside it.
   */
  constructor(private readonly cloud: Cloud, private readonly cacheDir: string, private readonly memory: FolderMemory, private readonly limits: Limits = LIMITS, private readonly dpi = DPI, private readonly found = new Set<string>()) {}

  private async remembered(): Promise<Remembered> {
    try {
      return (JSON.parse((await this.memory.read()) ?? '{}') as Remembered) ?? {};
    } catch {
      return {};
    }
  }

  private async remember(r: Remembered): Promise<void> {
    await this.memory.write(JSON.stringify(r));
  }

  /** Every item in the library (its name, its folder, whether it is one). */
  private list(refresh = false): Promise<Item[]> {
    return this.cloud.list(refresh);
  }

  /** The top folder, if it is there (not in the trash). */
  private top(items: Item[], id?: string): Item | undefined {
    const live = items.filter((e) => e.folder && e.parent !== 'trash');
    return (id ? live.find((e) => e.id === id && !e.parent) : undefined) ?? live.find((e) => !e.parent && e.name === TOP);
  }

  /** The folders below the top one an item is in, by name; null if it is not under it. */
  private pathOf(items: Item[], top: string, parent: string): string[] | null {
    const names: string[] = [];
    for (let at = parent, n = 0; at && n < 64; n++) {
      if (at === top) return names.reverse();
      const f = items.find((e) => e.id === at);
      if (!f || !f.folder) return null;
      names.push(f.name);
      at = f.parent;
    }
    return null;
  }

  /** The folder `path` below the top one, made where it is not there (and the top one too). */
  private async folder(path: string[]): Promise<string> {
    let items = await this.list(true);
    const r = await this.remembered();
    let top = this.top(items, r.top)?.id;
    if (!top) {
      top = (await this.cloud.makeFolder(TOP, '')).id;
      items = await this.list(true);
    }
    if (r.top !== top) await this.remember({ ...r, top });
    let at = top;
    for (const name of path) {
      const found = items.find((e) => e.folder && e.parent === at && e.name === name);
      at = found ? found.id : (await this.cloud.makeFolder(name, at)).id;
    }
    return at;
  }

  /** Add a document in `path` below the top folder. Never replaces: a name already there is another document. */
  async add(bytes: Uint8Array, format: 'pdf' | 'epub', name: string, path: string[]): Promise<SentItem> {
    const parent = await this.folder(path);
    const ref = await this.cloud.addDocument(name, bytes, format, parent);
    return { id: ref.id, version: ref.hash, name, folder: path };
  }

  /** What a document is, by its `.content`: a PDF, an EPUB, or a notebook. */
  private static formatOf(content: DocumentContent): 'pdf' | 'epub' | 'notebook' {
    const type = content.fileType;
    return type === 'pdf' || type === 'epub' ? type : 'notebook';
  }

  /** The documents under the top folder, each with the folders below it it is in. */
  async documents(): Promise<(SentItem & { format: 'pdf' | 'epub' | 'notebook' })[]> {
    const items = await this.list(true);
    const top = this.top(items, (await this.remembered()).top);
    if (!top) return [];
    const under = items.flatMap((e) => {
      const folder = e.folder ? null : this.pathOf(items, top.id, e.parent);
      return folder ? [{ e, folder }] : [];
    });
    // What each is (a PDF, an EPUB, a notebook): read only for those under the top folder.
    return pool(under, this.limits.concurrency, async ({ e, folder }) => {
      const format = KuraaFolder.formatOf(await this.cloud.content(e));
      return { id: e.id, version: e.hash, name: e.name, folder, format };
    });
  }

  /**
   * The marks made on a document sent, page by page: its highlights, read from each page's own file (a Paper Pro
   * keeps them there, as highlight items of the page's scene, not in files of their own; a passage over several lines
   * is one fragment a line, and fragments that follow on, in one colour, are joined); then its ink (ink.ts), each placed
   * by the words of the page of the PDF it was made on (0242: `textOf`, the PDF's text where it lies), where it is on
   * one.
   */
  async marks(item: SentItem, textOf?: (read: () => Promise<Uint8Array>) => Promise<PdfPage[] | null>): Promise<MarkedPage[]> {
    const doc = await this.reachable(item);
    const ref = { id: doc.id, hash: doc.version };
    const content = await this.cloud.content(ref);
    const files = await this.cloud.pages(ref);
    const out: MarkedPage[] = [];
    for (const p of pagesOf(content)) {
      const page = sceneOf(files.get(p.id));
      if (!page) continue;
      const fragments: { id: string; text: string; colour: string; start?: number; length: number; rects: Rect[] }[] = [];
      // A fragment's boxes are in the page's units, as ink's points are: in points, `x` from the page's middle (0251).
      const k = this.dpi / 72;
      const r3 = (n: number) => Math.round(n * 1000) / 1000;
      for (const b of page.of('highlight')) {
        const { item: it } = b.body.value;
        if (!it.value || it.deletedLength) continue;
        const g = it.value;
        if (!g.text.text.trim()) continue;
        const rects = g.rectangles.map((r) => ({ x: r3(r.x / k), y: r3(r.y / k), w: r3(r.width / k), h: r3(r.height / k) }));
        fragments.push({ id: key(it.itemId), text: g.text.text, colour: colourName(g.color) ?? 'yellow', ...(g.start !== undefined ? { start: g.start } : {}), length: g.length ?? g.text.text.length, rects });
      }
      const highlights = joined(fragments).map((f): DeviceHighlight => ({
        kind: 'highlight', id: `${p.id}:${f.id}`, text: f.text, colour: f.colour, hex: hexOf(f.colour),
        ...(f.start !== undefined ? { start: f.start } : {}), ...(f.rects.length ? { rects: f.rects } : {}),
      }));
      const marks: (DeviceHighlight | DeviceInk)[] = [...highlights, ...inkMarks(p.id, strokesOf(page.blocks), this.dpi)];
      if (marks.length) out.push({ id: p.id, page: typeof p.redir?.value === 'number' ? p.redir.value : null, marks });
    }
    // Ink on a page of the PDF: what text it is about, by the words of that page.
    const placed = out.some((m) => m.page !== null && m.marks.some((x) => x.kind === 'ink' && x.box));
    const text = placed && textOf && doc.format === 'pdf' ? await textOf(() => this.fileOf(doc)).catch(() => null) : null;
    if (text) {
      for (const m of out) {
        const page = m.page === null ? undefined : text[m.page];
        if (!page) continue;
        for (const x of m.marks) {
          if (x.kind !== 'ink' || !x.box) continue;
          x.about = placeInk(page, { x0: page.width / 2 + x.box.x, y0: x.box.y, x1: page.width / 2 + x.box.x + x.box.w, y1: x.box.y + x.box.h });
        }
      }
    }
    return out;
  }

  /** The folders an item is in from the library's top, by name. */
  private static foldersOf(items: Item[], e: Item): string[] {
    const folder: string[] = [];
    for (let at = e.parent, n = 0; at && n < 64; n++) {
      const f = items.find((x) => x.id === at && x.folder);
      if (!f) break;
      folder.unshift(f.name);
      at = f.parent;
    }
    return folder;
  }

  /**
   * A document anywhere in the library that is a notebook, by its id (0233: browsed, then brought in or linked): its
   * version, name and the folders it is in from the library's top; null where it is gone, in the trash, or a PDF or
   * an EPUB. Reads what it is (its content's type), nothing more.
   */
  async findNotebook(id: string): Promise<SentItem | null> {
    const items = await this.list(true);
    const e = items.find((x) => x.id === id && !x.folder);
    if (!e || !alive(items)(e)) return null;
    if (KuraaFolder.formatOf(await this.cloud.content(e)) !== 'notebook') return null;
    return { id: e.id, version: e.hash, name: e.name, folder: KuraaFolder.foldersOf(items, e) };
  }

  /** A notebook anywhere in the library (0233; before, only under the top folder): its pages in order, each its page file's scene (null for a page with none). */
  async notebook(item: SentItem): Promise<(Scene | null)[]> {
    const items = await this.list(true);
    const e = items.find((x) => x.id === item.id && !x.folder);
    if (!e || !alive(items)(e)) throw new Error(`${item.name} is no longer in your reMarkable’s library.`);
    const content = await this.cloud.content(e);
    if (KuraaFolder.formatOf(content) !== 'notebook') throw new Error(`${item.name} is not a notebook.`);
    return this.scenes(e, content);
  }

  /** A notebook's pages in order, each its page file's scene (null for a page with none). */
  private async scenes(ref: At, content: DocumentContent): Promise<(Scene | null)[]> {
    const files = await this.cloud.pages(ref);
    return pagesOf(content).map((p) => sceneOf(files.get(p.id)));
  }

  /**
   * The whole library, to browse: every folder and document not in the trash (nor in a folder that is), by name and
   * folder, never its content; and the top folder's id, where there is one.
   */
  async library(): Promise<{ entries: LibraryEntry[]; own: string | null; trashed: LibraryEntry[] }> {
    const items = await this.list(true);
    const listed = (e: Item): LibraryEntry => {
      const ms = Number(e.modified);
      return { id: e.id, name: e.name, parent: e.parent, folder: e.folder, modified: e.modified && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null, version: e.hash };
    };
    const entries = items.filter(alive(items)).map(listed);
    return { entries, trashed: items.filter((e) => e.parent === 'trash').map(listed), own: this.top(items, (await this.remembered()).top)?.id ?? null };
  }

  /**
   * What each document named is, by its `.content` (0465: a folder linked whole), read several at once: the library's
   * copy keeps each small file by its hash, so a document read once is not asked for again until it changes. Those
   * gone, in the trash, or folders left out.
   */
  async formats(ids: string[]): Promise<Record<string, 'pdf' | 'epub' | 'notebook'>> {
    const items = await this.list(true);
    const live = alive(items);
    const wanted = new Set(ids);
    const docs = items.filter((e) => wanted.has(e.id) && !e.folder && live(e));
    const read = await pool(docs, this.limits.concurrency, async (e) => [e.id, KuraaFolder.formatOf(await this.cloud.content(e))] as const);
    return Object.fromEntries(read);
  }

  /** A document anywhere in the library, as it is now: the item, or an error in words where it is gone. */
  private async live(id: string): Promise<Item> {
    const items = await this.list(true);
    const item = items.find((x) => x.id === id && !x.folder);
    if (!item || !alive(items)(item)) throw new Error('That document is no longer in your reMarkable’s library.');
    return item;
  }

  /** A document anywhere in the library, read now (opened in the Devices view): its file, or a notebook's pages. */
  async open(id: string): Promise<OpenedDocument> {
    const item = await this.live(id);
    const content = await this.cloud.content(item);
    const format = KuraaFolder.formatOf(content);
    if (format !== 'notebook') return { name: item.name, format, bytes: await this.cloud.body(item, format) };
    return { name: item.name, format: 'notebook', pages: notebookBlocks(await this.scenes(item, content)) };
  }

  /**
   * A document anywhere in the library, its pages as the tablet draws them (0252, step 2): each page's strokes,
   * highlights and typed text, in the order the document has them (a page deleted on the tablet left out).
   */
  async pages(id: string): Promise<DrawnDocument> {
    const item = await this.live(id);
    const content = await this.cloud.content(item);
    const format = KuraaFolder.formatOf(content);
    const files = await this.cloud.pages(item);
    const pages = pagesOf(content).map((p) => {
      const info = { id: p.id, pdfPage: format !== 'notebook' && typeof p.redir?.value === 'number' ? p.redir.value : null, template: p.template?.value || null };
      const scene = sceneOf(files.get(p.id));
      return scene ? drawnPage(scene, info) : blankPage(info);
    });
    return { name: item.name, format, version: item.hash, dpi: this.dpi, pages };
  }

  /**
   * Edits made in Kuraa written to a document's pages (0252, step 3), as edits of their own (edit.ts), to the document
   * as the cloud has it now: read, edited, and written at the version read, again where the cloud changed meanwhile.
   * Each page edited is kept first, as it was, on this computer (`before/<document>/<page>.<time>.rm`, the last few).
   */
  async edit(id: string, edits: PageEdit[], writer: PageWriter): Promise<{ version: string; added: string[] }> {
    if (!edits.length) throw new Error('Nothing to write.');
    for (let attempt = 1; ; attempt++) {
      const item = await this.live(id);
      let ref: At = { id: item.id, hash: item.hash };
      const content = await this.cloud.content(ref);
      // The older layout (as a PDF sent keeps it, the tablet too once it has marked it): no authors in its `.content`,
      // each page naming its own; Kuraa named in the pages alone, the `.content` left as it is.
      const list = content.pageList();
      const older = !list && !!content.pages();
      const pages = new Set(pagesOf(content).map((p) => p.id));
      const byPage = new Map<string, PageEdit[]>();
      for (const e of edits) {
        if (!pages.has(e.page)) throw new Error('That page is no longer in the document on your reMarkable.');
        byPage.set(e.page, [...(byPage.get(e.page) ?? []), e]);
      }
      const files = await this.cloud.pages(ref);
      const scenes = new Map<string, Scene | null>([...files].map(([p, b]) => [p, Scene.read(b)]));
      // Kuraa's number among the document's authors: its own where it has one, else the next. In the older layout, as
      // its pages name them: the one a page gives Kuraa, else one above every page's.
      const uuids = older ? pageAuthors(scenes) : (list?.authors ?? []).map((a) => ({ first: a.uuid, second: a.author }));
      const known = uuids.find((u) => u.first === KURAA_AUTHOR);
      const author = known?.second ?? Math.max(1, ...uuids.map((u) => u.second)) + 1;
      const skeleton = [...scenes.values()].find((s): s is Scene => !!s)?.blocks ?? null;
      const written = new Map<string, Uint8Array>();
      const added: string[] = [];
      for (const [page, mine] of byPage) {
        const now = scenes.get(page);
        if (files.has(page) && !now) throw new Error('That page is in an older format Kuraa does not write.');
        const e = editedPage(now ? now.blocks : blankScene(skeleton), mine, author);
        written.set(page, new rmBlocks.BlocksPage(e.blocks).toBytes());
        added.push(...e.added);
      }
      await this.keepBefore(ref, [...byPage.keys()], files);
      try {
        if (!known && !older) ref = await writer.nameAuthor(ref, KURAA_AUTHOR, author);
        ref = await writer.putPages(ref, written);
        // In the order the edits were given: each page's strokes and highlights in its turn, as they were given.
        const adds = (e: PageEdit) => e.kind === 'stroke' || e.kind === 'highlight';
        const order = edits.filter(adds);
        const byOrder = [...byPage.entries()].flatMap(([page, mine]) => mine.filter(adds).map((e) => ({ page, e })));
        const ids = order.map((e) => added[byOrder.findIndex((x) => x.e === e)]!);
        return { version: ref.hash, added: ids };
      } catch (e) {
        // The document or the library changed while it was being written: read again and write again, a few times.
        if ((e instanceof HashChangedError || e instanceof GenerationConflictError) && attempt < this.limits.tries) continue;
        throw e;
      }
    }
  }

  /** A folder made by the person in Kuraa (0390), named `name`, in `parent` ('' at the top) anywhere in the library: it, as listed. */
  async makeFolderIn(name: string, parent: string, writer: LibraryWriter): Promise<LibraryEntry> {
    const named = name.trim();
    if (!named) throw new Error('A folder needs a name.');
    if (named.length > MOST_NAME) throw new Error(`A folder’s name can be at most ${MOST_NAME} characters.`);
    let at: At | null = null;
    if (parent) {
      const items = await this.list(true);
      const p = items.find((x) => x.id === parent && x.folder);
      if (!p || !alive(items)(p)) throw new Error('That folder is no longer in your reMarkable’s library.');
      at = { id: p.id, hash: p.hash };
    }
    const made = await writer.makeFolder(named, at);
    return { id: made.id, name: named, parent, folder: true, modified: null };
  }

  /**
   * Folders and documents anywhere in the library moved to the trash as the person asks in Kuraa (0390), in one write: a
   * folder with all that is in it (what is in a folder asked for is not moved on its own: it goes with its folder, as on
   * the tablet). Never deleted for good: the tablet takes them out of its trash again. Those gone already, or in the trash
   * already, let be; one changed meanwhile moved as it is now. How many were moved.
   */
  async trash(ids: string[], writer: LibraryWriter): Promise<{ trashed: number }> {
    const asked = new Set(ids);
    let trashed = 0;
    for (let attempt = 1; ; attempt++) {
      const items = await this.list(true);
      const byId = new Map(items.map((e) => [e.id, e]));
      const live = alive(items);
      /** Whether a folder above it is asked for too: then it goes with that one. */
      const within = (e: Item) => {
        for (let at = byId.get(e.parent), n = 0; at && n < 64; at = byId.get(at.parent), n++) if (asked.has(at.id)) return true;
        return false;
      };
      const moving = [...asked].map((id) => byId.get(id)).filter((e): e is Item => !!e && live(e) && !within(e));
      if (!moving.length) return { trashed };
      try {
        const r = await writer.trash(moving.map((e) => ({ id: e.id, hash: e.hash })));
        trashed += r.done.length;
        // One changed on another device meanwhile was not moved: read again, and moved as it is now.
        if (!r.changed.length) return { trashed };
        if (attempt >= this.limits.tries) throw new Error('Your reMarkable changed meanwhile. Try again.');
        asked.clear();
        for (const id of r.changed) asked.add(id);
      } catch (e) {
        if ((e instanceof HashChangedError || e instanceof GenerationConflictError) && attempt < this.limits.tries) continue;
        throw e;
      }
    }
  }

  /**
   * Folders and documents anywhere in the library moved into the folder `parent` ('' at the top) as the person moves
   * them in a folder linked whole (0465, step 2), in one write; as `trash` moves them: what is in a folder asked for goes
   * with it, those gone or in the trash let be, one changed meanwhile moved as it is now. Never a folder into itself or
   * one in it. How many were moved. `from` the trash (1134): what was put in it taken out, and nothing else moved.
   */
  async moveInto(ids: string[], parent: string, writer: LibraryWriter, from: 'library' | 'trash' = 'library'): Promise<{ moved: number }> {
    const asked = new Set(ids);
    let moved = 0;
    for (let attempt = 1; ; attempt++) {
      const items = await this.list(true);
      const byId = new Map(items.map((e) => [e.id, e]));
      const live = alive(items);
      let to: At | null = null;
      if (parent) {
        const p = byId.get(parent);
        if (!p || !p.folder || !live(p)) throw new Error('That folder is no longer in your reMarkable’s library.');
        to = { id: p.id, hash: p.hash };
        for (let at: Item | undefined = p, n = 0; at && n < 64; at = byId.get(at.parent), n++) {
          if (asked.has(at.id)) throw new Error('A folder cannot be moved into itself, or into a folder in it.');
        }
      }
      const within = (e: Item) => {
        for (let at = byId.get(e.parent), n = 0; at && n < 64; at = byId.get(at.parent), n++) if (asked.has(at.id)) return true;
        return false;
      };
      const goes = (e: Item) => (from === 'trash' ? e.parent === 'trash' : live(e) && !within(e) && e.parent !== parent);
      const moving = [...asked].map((id) => byId.get(id)).filter((e): e is Item => !!e && goes(e));
      if (!moving.length) return { moved };
      try {
        const r = await writer.move(moving.map((e) => ({ id: e.id, hash: e.hash })), to);
        moved += r.done.length;
        if (!r.changed.length) return { moved };
        if (attempt >= this.limits.tries) throw new Error('Your reMarkable changed meanwhile. Try again.');
        asked.clear();
        for (const id of r.changed) asked.add(id);
      } catch (e) {
        if ((e instanceof HashChangedError || e instanceof GenerationConflictError) && attempt < this.limits.tries) continue;
        throw e;
      }
    }
  }

  /** A folder or document anywhere in the library renamed (0465, step 2): it, as listed. Throws, in words, where it is gone. */
  async renameItem(id: string, name: string, writer: LibraryWriter): Promise<LibraryEntry> {
    const named = name.trim();
    if (!named) throw new Error('It needs a name.');
    if (named.length > MOST_NAME) throw new Error(`A name can be at most ${MOST_NAME} characters.`);
    for (let attempt = 1; ; attempt++) {
      const items = await this.list(true);
      const e = items.find((x) => x.id === id);
      if (!e || !alive(items)(e)) throw new Error('That is no longer in your reMarkable’s library.');
      if (e.name === named) return { id: e.id, name: e.name, parent: e.parent, folder: e.folder, modified: null, version: e.hash };
      try {
        const at = await writer.rename({ id: e.id, hash: e.hash }, named);
        return { id: e.id, name: named, parent: e.parent, folder: e.folder, modified: null, version: at.hash };
      } catch (err) {
        if ((err instanceof HashChangedError || err instanceof GenerationConflictError) && attempt < this.limits.tries) continue;
        throw err;
      }
    }
  }

  /**
   * A notebook made in the folder `parent` ('' at the top), `pages` blank pages in it (at least one), for a document made
   * in a folder linked whole (0465, step 2) to be typed into: it, as listed, with its version.
   */
  async makeNotebookIn(name: string, parent: string, pages: number, writer: LibraryWriter): Promise<LibraryEntry> {
    const named = name.trim();
    if (!named) throw new Error('A notebook needs a name.');
    if (named.length > MOST_NAME) throw new Error(`A notebook’s name can be at most ${MOST_NAME} characters.`);
    let at: At | null = null;
    if (parent) {
      const items = await this.list(true);
      const p = items.find((x) => x.id === parent && x.folder);
      if (!p || !alive(items)(p)) throw new Error('That folder is no longer in your reMarkable’s library.');
      at = { id: p.id, hash: p.hash };
    }
    const made = await writer.makeNotebook(named, at, Math.min(Math.max(1, Math.floor(pages) || 1), 100));
    return { id: made.id, name: named, parent, folder: false, modified: null, version: made.hash };
  }

  /**
   * A PDF or an EPUB the person drops on a folder in Kuraa (0720), named `name`, in `parent` ('' at the top) anywhere in
   * the library: it, as listed, with its version. Never replaces: a name already there is another document.
   */
  async addFileIn(name: string, bytes: Uint8Array, format: 'pdf' | 'epub', parent: string, writer: LibraryWriter): Promise<LibraryEntry> {
    const named = name.trim();
    if (!named) throw new Error('A document needs a name.');
    if (named.length > MOST_NAME) throw new Error(`A document’s name can be at most ${MOST_NAME} characters.`);
    let at: At | null = null;
    if (parent) {
      const items = await this.list(true);
      const p = items.find((x) => x.id === parent && x.folder);
      if (!p || !alive(items)(p)) throw new Error('That folder is no longer in your reMarkable’s library.');
      at = { id: p.id, hash: p.hash };
    }
    const made = await writer.addDocument(named, bytes, format, at);
    return { id: made.id, name: named, parent, folder: false, modified: null, version: made.hash };
  }

  /** Each page about to be written, as it is now, kept on this computer (the last few of each). */
  private async keepBefore(ref: At, pages: string[], files: Map<string, Uint8Array>): Promise<void> {
    const dir = join(this.cacheDir, 'before', ref.id);
    await mkdir(dir, { recursive: true });
    for (const page of pages) {
      const bytes = files.get(page);
      if (!bytes) continue;
      await writeFile(join(dir, `${page}.${Date.now()}.rm`), bytes, { mode: 0o600 });
      const old = (await readdir(dir)).filter((f) => f.startsWith(`${page}.`)).sort().slice(0, -KEPT_BEFORE);
      for (const f of old) await rm(join(dir, f), { force: true });
    }
  }

  /** A document's file, as sent; only one under the top folder, or found (`findDocument`). */
  async file(item: SentItem): Promise<Uint8Array> {
    return this.fileOf(await this.reachable(item));
  }

  /** A document under the top folder, or one found anywhere (`findDocument`), as it is now; throws, in words, where it is neither. */
  private async reachable(item: SentItem): Promise<SentItem & { format: 'pdf' | 'epub' | 'notebook' }> {
    const doc = (await this.documents()).find((d) => d.id === item.id);
    if (doc) return doc;
    if (this.found.has(item.id)) {
      const there = await this.findDocument(item.id);
      if (there) return there;
      throw new Error(`${item.name} is no longer in your reMarkable’s library.`);
    }
    throw new Error(`${item.name} is no longer in the Kuraa folder on your reMarkable.`);
  }

  /**
   * A PDF or EPUB anywhere in the library, by its id (0251: one linked, which the person may keep in any folder): its
   * version, name, format and the folders it is in from the library's top; null where it is gone, in the trash, or a
   * notebook. Reads what it is (its content's type), nothing more; its file and marks may be read from then on.
   */
  async findDocument(id: string): Promise<(SentItem & { format: 'pdf' | 'epub' }) | null> {
    const items = await this.list(true);
    const e = items.find((x) => x.id === id && !x.folder);
    if (!e || !alive(items)(e)) return null;
    const format = KuraaFolder.formatOf(await this.cloud.content(e));
    if (format === 'notebook') return null;
    this.found.add(e.id);
    return { id: e.id, version: e.hash, name: e.name, folder: KuraaFolder.foldersOf(items, e), format };
  }

  /** The file of a document `documents` listed. */
  fileOf(doc: SentItem & { format: 'pdf' | 'epub' | 'notebook' }): Promise<Uint8Array> {
    if (doc.format === 'notebook') throw new Error(`${doc.name} is a notebook, not a document Kuraa sent.`);
    return this.cloud.body({ id: doc.id, hash: doc.version }, doc.format);
  }
}

/**
 * The authors a document's pages name (the older layout keeps them there alone), as `.content`'s `cPages.uuids` gives
 * them: each UUID in `.content`'s form, with its number.
 */
function pageAuthors(scenes: Map<string, Scene | null>): { first: string; second: number }[] {
  const out = new Map<number, string>();
  for (const s of scenes.values()) if (s) for (const [n, uuid] of authorsOf(s.blocks)) if (!out.has(n)) out.set(n, uuid);
  return [...out].map(([second, first]) => ({ first, second }));
}
