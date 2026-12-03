// Kuraa's own folder in a person's reMarkable cloud (decision 0181), and the only
// calls the component makes there. A pairing may read, change and delete
// everything in the person's cloud; Kuraa keeps itself to this: make a folder
// inside `Kuraa`, add a document inside it; list the library (its names and
// folders, to browse in the Devices view), and read a document when it is opened
// there or is under `Kuraa`. Nothing that moves, renames, changes or deletes is
// reachable: `Cloud` is the part of rmapi-js this file is given, and nothing else
// of the component holds a client. One exception, since 0252 (step 3): a document's
// pages edited from Kuraa (`edit`), given what writes pages (`PageWriter`) only for
// that, which the core lets happen only while the person allows it: edits added to
// the pages edited, nothing else of the document or the library touched.
//
// Every call has a time limit, and the library is listed here, not by rmapi-js's
// listItems(): that asks for every item's files at once (530–600 requests for the
// owner's 397 items) with no time limit on any, and on reMarkable's cloud one of
// them stalls in about half of all listings, so the listing never finishes (the
// spike; docs/decisions/0181-devices.md). Here each item's metadata is read with
// at most `concurrency` requests at once (64 at once never stalled there), each
// with a time limit, tried again where it is not answered. Reading changes
// nothing, so it is tried again; adding, which might have gone through, is not.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crdtKey, GenerationError, rmColors, type ItemRef, type remarkable } from 'rmapi-js';
import type { DeviceHighlight, DeviceInk, DrawnDocument, LibraryEntry, MarkedPage, OpenedDocument, PageEdit, PdfPage, SentItem } from '@kuraa/run-kit';
import { blankScene, editedPage, KURAA_AUTHOR, pageForm } from './edit.js';
import { placeInk } from './place.js';
import { DPI, hexOf, inkMarks, strokesOf } from './ink.js';

/** A box on a page, in points: `x` from its middle, `y` from its top. */
type Rect = { x: number; y: number; w: number; h: number };
import { notebookBlocks } from './notebook.js';
import { blankPage, drawnPage } from './pages.js';

/** rmapi-js's client (its class is not exported by name). */
export type Remarkable = Awaited<ReturnType<typeof remarkable>>;
/** A page file read as version 6 (a scene). */
export type RmScene = Extract<Awaited<ReturnType<Remarkable['getRmPages']>> extends Map<string, infer P> ? P : never, { version: 6 }>;

/** What of rmapi-js the folder uses: reading, making a folder, adding a document. No call that changes or removes. */
export type Cloud = Pick<Remarkable, 'listRefs' | 'getMetadata' | 'getContent' | 'getRmPages' | 'putFolder' | 'putPdf' | 'putEpub' | 'getPdf' | 'getEpub'>;

/**
 * What writes a document's pages (0252, step 3): its pages put (each replaced by the page with Kuraa's edits added),
 * its `.content` changed (Kuraa named among its authors), and a page file's bytes read as they are (kept before each
 * write). Given to `edit` alone.
 */
export type PageWriter = Pick<Remarkable, 'putRmPages' | 'updateDocument'> & { raw: Pick<Remarkable['raw'], 'getEntries' | 'getHash'> };

/** A page as a document's `.content` lists it: its id, the PDF's page it shows (none for a page added on the tablet). */
export interface ContentPage { id: string; redir?: { value: number }; template?: { value: string }; deleted?: { value: number } }

/** A document's `.content`, as far as its pages go: either layout. */
export interface PagedContent {
  fileType?: unknown;
  /** The tablet's own layout (`formatVersion` 2): each page with its PDF page, template, and whether deleted. */
  cPages?: { pages?: ContentPage[]; uuids?: { first: string; second: number }[] } & Record<string, unknown>;
  /** The older layout (`formatVersion` 1), as a PDF sent by rmapi-js has it until the tablet writes its `.content` again: page ids in order… */
  pages?: unknown;
  /** …and the PDF's page each shows, −1 for a page added on the tablet. */
  redirectionPageMap?: unknown;
}

/**
 * A document's pages in order, deleted ones left out, from either layout of its `.content`. In the older one a PDF's
 * pages are its own in order where it gives no map; a notebook's pages show none.
 */
export function pagesOf(content: PagedContent): ContentPage[] {
  if (content.cPages?.pages) return content.cPages.pages.filter((p) => !p.deleted?.value);
  if (!Array.isArray(content.pages)) return [];
  const map = Array.isArray(content.redirectionPageMap) ? content.redirectionPageMap : null;
  const document = content.fileType === 'pdf' || content.fileType === 'epub';
  return content.pages.flatMap((id, i): ContentPage[] => {
    if (typeof id !== 'string') return [];
    const to = map ? map[i] : document ? i : undefined;
    return [{ id, ...(typeof to === 'number' && to >= 0 ? { redir: { value: to } } : {}) }];
  });
}

/**
 * The authors a document's pages name (the older layout keeps them there alone), as `.content`'s `cPages.uuids` gives
 * them: each UUID in `.content`'s form (`pageForm` turns it either way), with its number.
 */
function pageAuthors(files: Map<string, { version: number }>): { first: string; second: number }[] {
  const out = new Map<number, string>();
  for (const f of files.values()) {
    if (f.version !== 6) continue;
    for (const b of (f as RmScene).blocks) {
      if (b.type !== 'authorIds') continue;
      for (const [n, uuid] of b.authors) if (!out.has(n)) out.set(n, pageForm(uuid));
    }
  }
  return [...out].map(([second, first]) => ({ first, second }));
}

/** How many copies of a page, as it was before Kuraa wrote to it, are kept on this computer. */
const KEPT_BEFORE = 5;

/** The folder at the top of the library Kuraa keeps to. */
export const TOP = 'Kuraa';

export interface Limits {
  /** The longest reading the library's list, or one item's metadata, may take before it is tried again. */
  listMs: number;
  /** The longest adding a document or a folder, or reading a document's file, may take. */
  callMs: number;
  /** How many times a read is tried. */
  tries: number;
  /** The most items read at once. */
  concurrency: number;
}

export const LIMITS: Limits = { listMs: 30_000, callMs: 120_000, tries: 3, concurrency: 32 };

export class TimedOut extends Error {}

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

/** `p`, or a TimedOut after `ms` (whose timer also keeps the process waiting for it). */
async function within<T>(ms: number, what: string, p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut(`reMarkable’s cloud did not answer ${what} in ${Math.round(ms / 1000)} seconds.`)), ms);
  });
  try {
    return await Promise.race([p, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** An item of the library, as the folder needs it: never its content. */
interface Item {
  id: string;
  /** Its version: the hash of its state, another once anything of it changes. */
  hash: string;
  name: string;
  /** Its folder's id: '' at the top, 'trash' in the trash. */
  parent: string;
  folder: boolean;
  /** When it last changed (ms since 1970, as the cloud writes it), where it says. */
  modified?: string;
}

/** `fn` over `items`, at most `n` at once, in order. */
async function pool<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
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

/** The folder's ids, remembered on this computer (in the component's own folder there) so they need not be looked for each time. */
interface Remembered { top?: string }

export class KuraaFolder {
  /**
   * Documents found anywhere in the library by `findDocument` (0251: a PDF linked to a reference library's, wherever
   * the person keeps it): their file and marks may be read, as those under the top folder may. Nothing else outside it.
   */
  constructor(private readonly cloud: Cloud, private readonly cacheDir: string, private readonly limits: Limits = LIMITS, private readonly dpi = DPI, private readonly found = new Set<string>()) {}

  private async remembered(): Promise<Remembered> {
    try {
      return JSON.parse(await readFile(join(this.cacheDir, 'folder.json'), 'utf8')) as Remembered;
    } catch {
      return {};
    }
  }

  private async remember(r: Remembered): Promise<void> {
    await writeFile(join(this.cacheDir, 'folder.json'), JSON.stringify(r));
  }

  /** A read, with a time limit, tried again where it is not answered. */
  private async read<T>(what: string, fn: (attempt: number) => Promise<T>): Promise<T> {
    let last: Error | null = null;
    for (let i = 0; i < this.limits.tries; i++) {
      try {
        return await within(this.limits.listMs, what, fn(i));
      } catch (e) {
        last = e as Error;
        if (!(e instanceof TimedOut)) throw e;
      }
    }
    throw last!;
  }

  /** Every item in the library (its name, its folder, whether it is one), each item's metadata read at most `concurrency` at once. */
  private async list(refresh = false): Promise<Item[]> {
    const what = 'with the list of your documents';
    const refs = await this.read(what, (i) => this.cloud.listRefs(refresh || i > 0));
    return pool(refs, this.limits.concurrency, async (ref) => {
      const m = await this.read(what, () => this.cloud.getMetadata(ref));
      return { id: ref.id, hash: ref.hash, name: m.visibleName, parent: m.parent ?? '', folder: m.type === 'CollectionType', ...(m.lastModified ? { modified: m.lastModified } : {}) };
    });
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
    let items = await this.list();
    const r = await this.remembered();
    let top = this.top(items, r.top)?.id;
    if (!top) {
      top = (await within(this.limits.callMs, 'when making the Kuraa folder', this.cloud.putFolder(TOP, { parent: '' }))).id;
      items = await this.list(true);
    }
    if (r.top !== top) await this.remember({ ...r, top });
    let at = top;
    for (const name of path) {
      const found = items.find((e) => e.folder && e.parent === at && e.name === name);
      at = found ? found.id : (await within(this.limits.callMs, `when making the folder ${name}`, this.cloud.putFolder(name, { parent: at }))).id;
    }
    return at;
  }

  /** Add a document in `path` below the top folder. Never replaces: a name already there is another document. */
  async add(bytes: Uint8Array, format: 'pdf' | 'epub', name: string, path: string[]): Promise<SentItem> {
    const parent = await this.folder(path);
    const what = `when adding ${name}`;
    const ref: ItemRef = format === 'pdf'
      ? await within(this.limits.callMs, what, this.cloud.putPdf(name, bytes, { parent }))
      : await within(this.limits.callMs, what, this.cloud.putEpub(name, bytes, { parent }));
    return { id: ref.id, version: ref.hash, name, folder: path };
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
      const content = await this.read(`with ${e.name}`, () => this.cloud.getContent({ id: e.id, hash: e.hash }));
      const type = (content as { fileType?: unknown }).fileType;
      const format = type === 'pdf' || type === 'epub' ? type : 'notebook';
      return { id: e.id, version: e.hash, name: e.name, folder, format };
    });
  }

  /**
   * The marks made on a document sent, page by page: its highlights, read from each page's own file (a Paper Pro
   * keeps them there, as glyph items of the page's scene, not in files of their own; a passage over several lines is
   * one fragment a line, and fragments that follow on, in one colour, are joined); then its ink (ink.ts), each placed
   * by the words of the page of the PDF it was made on (0242: `textOf`, the PDF's text where it lies), where it is on
   * one.
   */
  async marks(item: SentItem, textOf?: (read: () => Promise<Uint8Array>) => Promise<PdfPage[] | null>): Promise<MarkedPage[]> {
    const doc = await this.reachable(item);
    const ref = { id: doc.id, hash: doc.version };
    const content = await this.read(`with ${doc.name}`, () => this.cloud.getContent(ref)) as PagedContent;
    const pages = await within(this.limits.callMs, `with the pages of ${doc.name}`, this.cloud.getRmPages(ref));
    const out: MarkedPage[] = [];
    for (const p of pagesOf(content)) {
      const page = pages.get(p.id);
      if (!page || page.version !== 6) continue;
      const fragments: { id: string; text: string; colour: string; start?: number; length: number; rects: Rect[] }[] = [];
      // A fragment's boxes are in the page's units, as ink's points are: in points, `x` from the page's middle (0251).
      const k = this.dpi / 72;
      const r3 = (n: number) => Math.round(n * 1000) / 1000;
      for (const b of page.blocks) {
        if (b.type !== 'sceneGlyphItem' || !b.item.value || b.item.deletedLength) continue;
        const g = b.item.value;
        if (!g.text.trim()) continue;
        const rects = (g.rectangles ?? []).map((r) => ({ x: r3(r.x / k), y: r3(r.y / k), w: r3(r.w / k), h: r3(r.h / k) }));
        fragments.push({ id: crdtKey(b.item.itemId), text: g.text, colour: rmColors[g.color as keyof typeof rmColors] ?? 'yellow', ...(g.start !== undefined ? { start: g.start } : {}), length: g.length, rects });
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

  /**
   * A document anywhere in the library that is a notebook, by its id (0233: browsed, then brought in or linked): its
   * version, name and the folders it is in from the library's top; null where it is gone, in the trash, or a PDF or
   * an EPUB. Reads what it is (its content's type), nothing more.
   */
  async findNotebook(id: string): Promise<SentItem | null> {
    const items = await this.list(true);
    const e = items.find((x) => x.id === id && !x.folder);
    if (!e || !alive(items)(e)) return null;
    const content = await this.read(`with ${e.name}`, () => this.cloud.getContent({ id: e.id, hash: e.hash })) as { fileType?: unknown };
    if (content.fileType === 'pdf' || content.fileType === 'epub') return null;
    const folder: string[] = [];
    for (let at = e.parent, n = 0; at && n < 64; n++) {
      const f = items.find((x) => x.id === at && x.folder);
      if (!f) break;
      folder.unshift(f.name);
      at = f.parent;
    }
    return { id: e.id, version: e.hash, name: e.name, folder };
  }

  /** A notebook anywhere in the library (0233; before, only under the top folder): its pages in order, each its page file's scene (null for a page with none). */
  async notebook(item: SentItem): Promise<(RmScene | null)[]> {
    const items = await this.list(true);
    const e = items.find((x) => x.id === item.id && !x.folder);
    if (!e || !alive(items)(e)) throw new Error(`${item.name} is no longer in your reMarkable’s library.`);
    const ref = { id: e.id, hash: e.hash };
    const content = await this.read(`with ${e.name}`, () => this.cloud.getContent(ref)) as PagedContent;
    if (content.fileType === 'pdf' || content.fileType === 'epub') throw new Error(`${item.name} is not a notebook.`);
    return this.scenes(ref, e.name, content);
  }

  /** A notebook's pages in order, each its page file's scene (null for a page with none). */
  private async scenes(ref: { id: string; hash: string }, name: string, content: PagedContent): Promise<(RmScene | null)[]> {
    const pages = await within(this.limits.callMs, `with the pages of ${name}`, this.cloud.getRmPages(ref));
    return pagesOf(content).map((p) => {
      const page = pages.get(p.id);
      return page && page.version === 6 ? page : null;
    });
  }

  /**
   * The whole library, to browse: every folder and document not in the trash (nor in a folder that is), by name and
   * folder, never its content; and the top folder's id, where there is one.
   */
  async library(): Promise<{ entries: LibraryEntry[]; own: string | null }> {
    const items = await this.list(true);
    const entries = items.filter(alive(items)).map((e): LibraryEntry => {
      const ms = Number(e.modified);
      return { id: e.id, name: e.name, parent: e.parent, folder: e.folder, modified: e.modified && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null };
    });
    return { entries, own: this.top(items, (await this.remembered()).top)?.id ?? null };
  }

  /** A document anywhere in the library, read now (opened in the Devices view): its file, or a notebook's pages. */
  async open(id: string): Promise<OpenedDocument> {
    const items = await this.list(true);
    const item = items.find((x) => x.id === id && !x.folder);
    if (!item || !alive(items)(item)) throw new Error('That document is no longer in your reMarkable’s library.');
    const ref = { id: item.id, hash: item.hash };
    const content = await this.read(`with ${item.name}`, () => this.cloud.getContent(ref)) as PagedContent;
    if (content.fileType === 'pdf') return { name: item.name, format: 'pdf', bytes: await within(this.limits.callMs, `with ${item.name}`, this.cloud.getPdf(ref)) };
    if (content.fileType === 'epub') return { name: item.name, format: 'epub', bytes: await within(this.limits.callMs, `with ${item.name}`, this.cloud.getEpub(ref)) };
    return { name: item.name, format: 'notebook', pages: notebookBlocks(await this.scenes(ref, item.name, content)) };
  }

  /**
   * A document anywhere in the library, its pages as the tablet draws them (0252, step 2): each page's strokes,
   * highlights and typed text, in the order the document has them (a page deleted on the tablet left out).
   */
  async pages(id: string): Promise<DrawnDocument> {
    const items = await this.list(true);
    const item = items.find((x) => x.id === id && !x.folder);
    if (!item || !alive(items)(item)) throw new Error('That document is no longer in your reMarkable’s library.');
    const ref = { id: item.id, hash: item.hash };
    const content = await this.read(`with ${item.name}`, () => this.cloud.getContent(ref)) as PagedContent;
    const format = content.fileType === 'pdf' || content.fileType === 'epub' ? content.fileType : 'notebook';
    const files = await within(this.limits.callMs, `with the pages of ${item.name}`, this.cloud.getRmPages(ref));
    const pages = pagesOf(content).map((p) => {
      const info = { id: p.id, pdfPage: format !== 'notebook' && typeof p.redir?.value === 'number' ? p.redir.value : null, template: p.template?.value || null };
      const scene = files.get(p.id);
      return scene && scene.version === 6 ? drawnPage(scene, info) : blankPage(info);
    });
    return { name: item.name, format, version: item.hash, dpi: this.dpi, pages };
  }

  /**
   * Edits made in Kuraa written to a document's pages (0252, step 3), as edits of their own (edit.ts), to the document
   * as the cloud has it now: read, edited, and written at the generation read, again where the cloud changed meanwhile.
   * Each page edited is kept first, as it was, on this computer (`before/<document>/<page>.<time>.rm`, the last few).
   */
  async edit(id: string, edits: PageEdit[], writer: PageWriter): Promise<{ version: string; added: string[] }> {
    if (!edits.length) throw new Error('Nothing to write.');
    for (let attempt = 1; ; attempt++) {
      const items = await this.list(true);
      const item = items.find((x) => x.id === id && !x.folder);
      if (!item || !alive(items)(item)) throw new Error('That document is no longer in your reMarkable’s library.');
      let ref: ItemRef = { id: item.id, hash: item.hash };
      const content = await this.read(`with ${item.name}`, () => this.cloud.getContent(ref)) as PagedContent;
      // The older layout (as a PDF rmapi-js sent keeps it, the tablet too once it has marked it): no authors in its
      // `.content`, each page naming its own; Kuraa named in the pages alone, the `.content` left as it is.
      const older = !content.cPages && Array.isArray(content.pages);
      const pages = new Set(pagesOf(content).map((p) => p.id));
      const byPage = new Map<string, PageEdit[]>();
      for (const e of edits) {
        if (!pages.has(e.page)) throw new Error('That page is no longer in the document on your reMarkable.');
        byPage.set(e.page, [...(byPage.get(e.page) ?? []), e]);
      }
      const files = await within(this.limits.callMs, `with the pages of ${item.name}`, this.cloud.getRmPages(ref));
      // Kuraa's number among the document's authors: its own where it has one, else the next. In the older layout, as
      // its pages name them: the one a page gives Kuraa, else one above every page's.
      const uuids = older ? pageAuthors(files) : content.cPages?.uuids ?? [];
      const known = uuids.find((u) => u.first === KURAA_AUTHOR);
      const author = known?.second ?? Math.max(1, ...uuids.map((u) => u.second)) + 1;
      const skeleton = [...files.values()].find((f): f is RmScene => f.version === 6)?.blocks ?? null;
      const written = new Map<string, RmScene>();
      const added: string[] = [];
      for (const [page, mine] of byPage) {
        const now = files.get(page);
        if (now && now.version !== 6) throw new Error('That page is in an older format Kuraa does not write.');
        const e = editedPage(now ? now.blocks : blankScene(skeleton), mine, author);
        // A page is written from its blocks alone (rmapi-js serialises a scene's `blocks`).
        written.set(page, { version: 6, blocks: e.blocks } as unknown as RmScene);
        added.push(...e.added);
      }
      await this.keepBefore(ref, [...byPage.keys()], writer);
      try {
        if (!known && !older) ref = await within(this.limits.callMs, `with ${item.name}`, writer.updateDocument(ref, { cPages: { ...content.cPages, uuids: [...uuids, { first: KURAA_AUTHOR, second: author }] } } as never, true));
        ref = await within(this.limits.callMs, `when writing to ${item.name}`, writer.putRmPages(ref, written, true));
        // In the order the edits were given: each page's strokes and highlights in its turn, as they were given.
        const adds = (e: PageEdit) => e.kind === 'stroke' || e.kind === 'highlight';
        const order = edits.filter(adds);
        const byOrder = [...byPage.entries()].flatMap(([page, mine]) => mine.filter(adds).map((e) => ({ page, e })));
        const ids = order.map((e) => added[byOrder.findIndex((x) => x.e === e)]!);
        return { version: ref.hash, added: ids };
      } catch (e) {
        // The library changed while it was being written: read again and write again, a few times.
        if (e instanceof GenerationError && attempt < this.limits.tries) continue;
        throw e;
      }
    }
  }

  /** Each page about to be written, as it is now, kept on this computer (the last few of each). */
  private async keepBefore(ref: ItemRef, pages: string[], writer: PageWriter): Promise<void> {
    const { entries } = await within(this.limits.callMs, 'with the document’s files', writer.raw.getEntries(ref));
    const dir = join(this.cacheDir, 'before', ref.id);
    await mkdir(dir, { recursive: true });
    for (const page of pages) {
      const entry = entries.find((x) => x.id === `${ref.id}/${page}.rm`);
      if (!entry) continue;
      const bytes = await within(this.limits.callMs, 'with a page', writer.raw.getHash(entry));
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
    const content = await this.read(`with ${e.name}`, () => this.cloud.getContent({ id: e.id, hash: e.hash })) as { fileType?: unknown };
    if (content.fileType !== 'pdf' && content.fileType !== 'epub') return null;
    const folder: string[] = [];
    for (let at = e.parent, n = 0; at && n < 64; n++) {
      const f = items.find((x) => x.id === at && x.folder);
      if (!f) break;
      folder.unshift(f.name);
      at = f.parent;
    }
    this.found.add(e.id);
    return { id: e.id, version: e.hash, name: e.name, folder, format: content.fileType };
  }

  /** The file of a document `documents` listed. */
  fileOf(doc: SentItem & { format: 'pdf' | 'epub' | 'notebook' }): Promise<Uint8Array> {
    if (doc.format === 'notebook') throw new Error(`${doc.name} is a notebook, not a document Kuraa sent.`);
    const ref = { id: doc.id, hash: doc.version };
    return within(this.limits.callMs, `with ${doc.name}`, doc.format === 'pdf' ? this.cloud.getPdf(ref) : this.cloud.getEpub(ref));
  }
}
