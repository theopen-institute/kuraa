// The office format's service in the host (decision 0219): its host half's `service` (format-kit's FormatService, 0428 §6)
// for the `office` shown type.
// Each workspace keeps its open documents here, one LibreOffice document for each file anyone has open, with a
// LibreOfficeKit view for each page looking at it (a viewer: its own cursor and selection). The page asks for tiles
// (PNGs), posts its input, and long-polls for what LibreOffice says to its view.
//
// Saving writes the file whole, in its own format, and commits it (FormatServiceContext.write). A binary file's
// every version is kept whole in git, so it is saved a few seconds after the last change, at most every two
// minutes, when its last viewer leaves, and at once when asked. A file changed elsewhere since it was read (pulled,
// or written by another program) is never overwritten: what was typed is saved beside it as a copy, and said.
//
// A viewer of a text document may read it aloud (0693): a view of reading's own for it (reading.ts), made when first
// asked for and let go with the viewer, gives its text, where stretches of it are, and where a point is in it.
import { createHash, randomBytes } from 'node:crypto';
import type { FileVersion } from '@kuraa-writer/format-kit';
import type { FormatResponse, FormatRoute, FormatService, FormatServiceContext, FormatServiceSession } from '@kuraa-writer/format-kit/host';
import { fontsDir, libreofficeDir, libreofficeDownload, fetchLibreoffice, fetchProgress } from './download.js';
import { HostOfficeEngine } from './engine/host-engine.js';
import { KEY, LOK, TILE_PX, type OfficeDocumentInfo, type OfficeEvent, type OfficeInput } from './engine/protocol.js';
import { OfficeFonts } from './fonts.js';
import { encodePng } from './png.js';
import { officeFormatOf } from './index.js';
import { Reading } from './reading.js';
import { contentParts, withPropertiesOf } from './properties.js';

/** How long after the last change a document is saved, and how often at most. */
const SAVE_AFTER_MS = 4000;
const SAVE_EVERY_MS = 120_000;
/** How long a long poll waits for something to say. */
const POLL_MS = 25_000;
/** A viewer not heard from in this long has gone (its page closed without saying). */
const VIEWER_GONE_MS = 90_000;
/** How long a document no one is looking at stays open (a page reloaded comes back to it). */
const CLOSE_AFTER_MS = 30_000;
/** What a view keeps of what it was told, for a page that missed some. */
const KEEP_EVENTS = 400;

/** Events the service itself says to a view, beside LibreOffice's (negative, so never one of its types). */
export const SAID = {
  /** Saved: `{ "path": …, "copy": null | the copy's path }`. */
  SAVED: -1,
  /** Something went wrong, in words for people. */
  PROBLEM: -2,
  /** LibreOffice stopped: the document is gone, to be opened again. */
  GONE: -3,
} as const;

interface Viewer {
  id: string;
  view: number;
  events: OfficeEvent[];
  n: number;
  waiting: Set<() => void>;
  seen: number;
  /** The person looking may not change the file: only what changes nothing reaches LibreOffice (the mouse, moving about). */
  readOnly?: boolean;
  /** Its view of reading's own (0693), once asked for. */
  reading?: Reading;
}

interface OpenDocument {
  /** Its path; a past version's (1160), its commit before its path then, as no file's is. */
  path: string;
  /** A past version, only looked at: never saved. */
  past: boolean;
  format: string;
  doc: number;
  viewers: Map<string, Viewer>;
  /**
   * What the file held when it was read, or last saved here, but for its properties (`contentHash`): a file that
   * is not this was changed elsewhere. Its properties alone changed (set from Document settings, 0766) is not.
   */
  hash: string;
  modified: boolean;
  lastSaved: number;
  saveTimer: NodeJS.Timeout | null;
  closeTimer: NodeJS.Timeout | null;
  saving: Promise<void>;
  /** Who changed it last, for the commit. */
  by: { name: string; email: string } | null;
}

/** What a file holds besides its properties (0766), as a hash: the same for two files whose properties alone differ. */
const contentHash = (b: Uint8Array) => {
  const h = createHash('sha256');
  for (const part of contentParts(b)) h.update(part);
  return h.digest('hex');
};
const today = () => new Date().toISOString().slice(0, 10);

let engine: HostOfficeEngine | null = null;
/** One LibreOffice for the whole host process, every workspace's documents in it. */
function sharedEngine(log: (m: string) => void): HostOfficeEngine {
  engine ??= new HostOfficeEngine({ dir: libreofficeDir, log: (m) => log(m) });
  return engine;
}

let fonts: OfficeFonts | null = null;
/** The fonts documents name beyond LibreOffice's own (0765), found and fetched for the whole host process. */
function sharedFonts(log: (m: string) => void): OfficeFonts {
  fonts ??= new OfficeFonts({ libreoffice: libreofficeDir, cache: fontsDir(), log: (m) => log(m) });
  return fonts;
}

class OfficeSession implements FormatServiceSession {
  private readonly docs = new Map<string, OpenDocument>();
  private readonly viewers = new Map<string, OpenDocument>();
  private readonly opening = new Map<string, Promise<OpenDocument>>();
  /** Why a viewer's document was closed under it (1152), said as it next asks: it may have been between two questions as it was told. */
  private readonly closedFor = new Map<string, string>();
  private readonly engine: HostOfficeEngine;
  private readonly unhook: (() => void)[] = [];
  private readonly sweep: NodeJS.Timeout;
  routes: FormatRoute[];

  constructor(private readonly ctx: FormatServiceContext) {
    this.engine = sharedEngine((m) => ctx.log(m));
    this.unhook.push(this.engine.onEvent((doc, view, type, payload) => this.told(doc, view, type, payload)));
    this.unhook.push(this.engine.onStopped((why) => this.gone(why)));
    this.sweep = setInterval(() => this.sweepViewers(), 15_000);
    this.sweep.unref();
    this.routes = [
      { method: 'GET', path: 'status', handle: () => this.status() },
      { method: 'POST', path: 'download', handle: () => this.download() },
      { method: 'POST', path: 'open', handle: (r) => this.open(r.body, r.person) },
      { method: 'GET', path: 'info', handle: (r) => this.info(r.query) },
      { method: 'GET', path: 'tile', handle: (r) => this.tile(r.query) },
      { method: 'GET', path: 'thumbnail', handle: (r) => this.thumbnail(r.query) },
      { method: 'GET', path: 'headers', handle: (r) => this.headers(r.query) },
      { method: 'POST', path: 'input', handle: (r) => this.input(r.body, r.person) },
      { method: 'GET', path: 'events', handle: (r) => this.events(r.query, r.signal) },
      { method: 'GET', path: 'selection', handle: (r) => this.selection(r.query) },
      // Reading a text document (0693): its text, where stretches of it are on the page, where a point is in it.
      { method: 'GET', path: 'read-text', handle: (r) => this.readText(r.query) },
      { method: 'POST', path: 'read-stretches', handle: (r) => this.readStretches(r.body) },
      { method: 'POST', path: 'read-offset', handle: (r) => this.readOffset(r.body) },
      { method: 'POST', path: 'save', handle: (r) => this.saveNow(r.body, r.person) },
      { method: 'POST', path: 'close', handle: (r) => this.closeViewer(r.body) },
    ];
  }

  // ---- routes ---------------------------------------------------------------------------------------------------

  private status(): FormatResponse {
    return { json: { here: !!libreofficeDir(), downloading: fetchProgress(), downloadBytes: libreofficeDownload.downloadBytes, version: libreofficeDownload.version } };
  }

  private download(): FormatResponse {
    if (!libreofficeDir()) fetchLibreoffice().catch((e: Error) => this.ctx.log(`could not download LibreOffice: ${e.message}`));
    return this.status();
  }

  private async open(body: unknown, person: { name: string; email: string } | null): Promise<FormatResponse> {
    const path = typeof (body as { path?: unknown })?.path === 'string' ? (body as { path: string }).path : '';
    if (!path || !this.ctx.isOfType(path)) return { status: 400, json: { error: 'Not an office document here.' } };
    if (!libreofficeDir()) return { status: 409, json: { needs: 'libreoffice', ...(this.status().json as object) } };
    const version = versionIn(body);
    const format = officeFormatOf(version?.path ?? path);
    if (!format) return { status: 400, json: { error: 'Not an office document here.' } };
    const d = await (version ? this.documentAt(`${version.commit}\0/${version.path}`, format, () => this.ctx.readAt(version)) : this.documentAt(path, format));
    const view = d.viewers.size ? await this.engine.createView(d.doc) : await this.firstView(d);
    const v: Viewer = { id: randomBytes(12).toString('hex'), view, events: [], n: 0, waiting: new Set(), seen: Date.now() };
    d.viewers.set(v.id, v);
    this.viewers.set(v.id, d);
    if (d.closeTimer) clearTimeout(d.closeTimer);
    d.closeTimer = null;
    d.by ??= person;
    const info = await this.engine.info(d.doc, view);
    const readOnly = d.past || !(await this.ctx.canWrite(path));
    v.readOnly = readOnly;
    return { json: { viewer: v.id, info: { ...info, modified: d.modified }, tilePx: TILE_PX, readOnly } };
  }

  private async tile(q: URLSearchParams): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    const num = (k: string) => Number(q.get(k));
    const t = { part: num('part') | 0, col: num('col') | 0, row: num('row') | 0, tileTwips: Math.round(num('tw')) };
    if (t.col < 0 || t.row < 0 || !(t.tileTwips >= 60 && t.tileTwips <= 100_000)) return { status: 400, json: { error: 'Not a tile.' } };
    const rgba = await this.engine.tile(d.doc, v.view, t);
    return { bytes: encodePng(rgba, TILE_PX, TILE_PX), type: 'image/png' };
  }

  private async info(q: URLSearchParams): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    return { json: { info: { ...(await this.engine.info(d.doc, v.view)), modified: d.modified } } };
  }

  /** A whole part drawn small (a slide's thumbnail), as a PNG. */
  private async thumbnail(q: URLSearchParams): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    const part = Number(q.get('part')), width = Number(q.get('width'));
    if (!Number.isInteger(part) || part < 0 || !(width >= 16 && width <= 512)) return { status: 400, json: { error: 'Not a thumbnail.' } };
    const t = await this.engine.thumbnail(d.doc, v.view, part, width);
    return { bytes: encodePng(t.rgba, t.width, t.height), type: 'image/png' };
  }

  /** A spreadsheet's row and column headers over an area of the sheet shown (twips). */
  private async headers(q: URLSearchParams): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((k) => Number(q.get(k)));
    if (![x, y, w, h].every((n) => Number.isFinite(n) && n! >= 0 && n! <= 1e9)) return { status: 400, json: { error: 'Not an area.' } };
    return { json: await this.engine.headers(d.doc, v.view, { x: x!, y: y!, w: w!, h: h! }) };
  }

  private async input(body: unknown, person: { name: string; email: string } | null): Promise<FormatResponse> {
    const b = body as { viewer?: unknown; input?: unknown } | undefined;
    const { d, v } = this.viewerOf(typeof b?.viewer === 'string' ? b.viewer : null);
    let list = Array.isArray(b?.input) ? (b.input as OfficeInput[]).filter(validInput) : [];
    // One who may only read it moves about and selects; LibreOffice's views are not read-only of themselves here.
    if (v.readOnly) list = list.filter((e) => e.kind === 'mouse' || e.kind === 'part' || e.kind === 'area' || (e.kind === 'key' && isMovement(e.keyCode)));
    if (person) d.by = person;
    await this.engine.input(d.doc, v.view, list);
    return { json: {} };
  }

  private async events(q: URLSearchParams, signal: AbortSignal): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    const after = Number(q.get('after') ?? 0) || 0;
    const answer = (): FormatResponse => {
      v.seen = Date.now();
      // Missed more than is kept: the page draws everything again.
      const reset = v.events.length > 0 && v.events[0]!.n > after + 1 && after < v.n;
      return { json: { events: v.events.filter((e) => e.n > after), next: v.n, reset, modified: d.modified } };
    };
    if (v.n > after) return answer();
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        v.waiting.delete(done);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, POLL_MS);
      v.waiting.add(done);
      signal.addEventListener('abort', done);
    });
    return answer();
  }

  private async selection(q: URLSearchParams): Promise<FormatResponse> {
    const { d, v } = this.viewerOf(q.get('viewer'));
    return { json: { text: await this.engine.selection(d.doc, v.view) } };
  }

  /** A viewer's reading (0693), made when first asked for: only of a text document (a spreadsheet's or slides' is not read). */
  private async readingOf(viewer: string | null): Promise<Reading> {
    const { d, v } = this.viewerOf(viewer);
    if (!v.reading) {
      const info = await this.engine.info(d.doc, v.view);
      if (info.kind !== 'text') throw Object.assign(new Error('Only a text document is read aloud.'), { status: 409 });
      v.reading ??= new Reading(this.engine, d.doc, () => this.engine.info(d.doc, v.view));
    }
    return v.reading;
  }

  private async readText(q: URLSearchParams): Promise<FormatResponse> {
    return { json: { text: await (await this.readingOf(q.get('viewer'))).text() } };
  }

  private async readStretches(body: unknown): Promise<FormatResponse> {
    const b = body as { viewer?: unknown; ranges?: unknown } | undefined;
    const ranges = Array.isArray(b?.ranges) ? b.ranges.filter((r): r is [number, number] => Array.isArray(r) && r.length === 2 && r.every((n) => Number.isInteger(n) && n >= 0)).slice(0, 64) : [];
    const reading = await this.readingOf(typeof b?.viewer === 'string' ? b.viewer : null);
    return { json: { stretches: await reading.stretches(ranges) } };
  }

  private async readOffset(body: unknown): Promise<FormatResponse> {
    const b = body as { viewer?: unknown; x?: unknown; y?: unknown } | undefined;
    if (typeof b?.x !== 'number' || typeof b?.y !== 'number' || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return { status: 400, json: { error: 'A point is wanted: x and y, in twips.' } };
    const reading = await this.readingOf(typeof b.viewer === 'string' ? b.viewer : null);
    return { json: { offset: await reading.offsetAt(Math.round(b.x), Math.round(b.y)) } };
  }

  private async saveNow(body: unknown, person: { name: string; email: string } | null): Promise<FormatResponse> {
    const { d } = this.viewerOf(typeof (body as { viewer?: unknown })?.viewer === 'string' ? (body as { viewer: string }).viewer : null);
    if (person) d.by = person;
    await this.save(d, true);
    return { json: { modified: d.modified } };
  }

  private async closeViewer(body: unknown): Promise<FormatResponse> {
    const id = typeof (body as { viewer?: unknown })?.viewer === 'string' ? (body as { viewer: string }).viewer : null;
    const d = id ? this.viewers.get(id) : undefined;
    if (d && id) await this.leave(d, id);
    return { json: {} };
  }

  // ---- documents ------------------------------------------------------------------------------------------------

  private viewerOf(id: string | null): { d: OpenDocument; v: Viewer } {
    const d = id ? this.viewers.get(id) : undefined;
    const v = d && id ? d.viewers.get(id) : undefined;
    if (!d || !v) {
      const why = id && this.closedFor.get(id);
      if (why) this.closedFor.delete(id);
      throw Object.assign(new Error(why || 'That document is no longer open. Open it again.'), { status: 410 });
    }
    v.seen = Date.now();
    return { d, v };
  }

  /** The document open for a file, opened (once, however many ask at once) if it is not. */
  private async documentAt(path: string, format: string, past?: () => Promise<Uint8Array>): Promise<OpenDocument> {
    const open = this.docs.get(path);
    if (open) return open;
    let p = this.opening.get(path);
    if (!p) {
      p = (async () => {
        const bytes = await (past ? past() : this.ctx.read(path));
        // Its fonts first, so it is laid out in them from the start.
        try {
          await this.engine.useFonts(await sharedFonts((m) => this.ctx.log(m)).forDocument(bytes, this.ctx.options().googleFonts !== false));
        } catch (e) {
          this.ctx.log(`the fonts ${path} names were not looked for: ${(e as Error).message}`);
        }
        const { doc, view } = await this.engine.load(path.slice(path.lastIndexOf('/') + 1), bytes);
        const d: OpenDocument = { path, past: !!past, format, doc, viewers: new Map(), hash: contentHash(bytes), modified: false, lastSaved: 0, saveTimer: null, closeTimer: null, saving: Promise.resolve(), by: null };
        // The first view, made with the document, is kept for the first viewer.
        this.firstViews.set(doc, view);
        this.docs.set(path, d);
        return d;
      })().finally(() => this.opening.delete(path));
      this.opening.set(path, p);
    }
    return p;
  }

  private readonly firstViews = new Map<number, number>();
  private async firstView(d: OpenDocument): Promise<number> {
    const view = this.firstViews.get(d.doc);
    if (view === undefined) return this.engine.createView(d.doc);
    this.firstViews.delete(d.doc);
    return view;
  }

  /** What LibreOffice said to a view, kept for its viewer and given to its long poll. */
  private told(doc: number, view: number, type: number, payload: string): void {
    const d = [...this.docs.values()].find((x) => x.doc === doc);
    if (!d) return;
    if (type === LOK.STATE_CHANGED && payload.startsWith('.uno:ModifiedStatus=')) {
      const now = payload.endsWith('=true');
      if (now && !d.modified) this.changed(d);
      d.modified = now;
    }
    for (const v of d.viewers.values()) {
      if (v.view === view) this.say(v, type, payload);
      else if (v.reading?.owns(view)) v.reading.told(type, payload);
    }
  }

  private say(v: Viewer, type: number, payload: string): void {
    v.events.push({ n: ++v.n, type, payload });
    if (v.events.length > KEEP_EVENTS) v.events.splice(0, v.events.length - KEEP_EVENTS);
    for (const w of [...v.waiting]) w();
  }

  private sayAll(d: OpenDocument, type: number, payload: unknown): void {
    for (const v of d.viewers.values()) this.say(v, type, JSON.stringify(payload));
  }

  /** It has changes: saved a while after the last, at most every SAVE_EVERY_MS. */
  private changed(d: OpenDocument): void {
    if (d.saveTimer) clearTimeout(d.saveTimer);
    const wait = Math.max(SAVE_AFTER_MS, d.lastSaved + SAVE_EVERY_MS - Date.now());
    d.saveTimer = setTimeout(() => {
      d.saveTimer = null;
      void this.save(d, false).catch(() => undefined);
    }, wait);
    d.saveTimer.unref();
  }

  /** Saved, one save at a time; `always`: even with no changes LibreOffice knows of (asked for). */
  private save(d: OpenDocument, always: boolean): Promise<void> {
    const next = d.saving.then(async () => {
      if (d.past || (!d.modified && !always)) return;
      if (!this.docs.has(d.path)) return;
      try {
        const saved = await this.engine.save(d.doc, d.format);
        d.modified = false;
        d.lastSaved = Date.now();
        const disk = await this.ctx.read(d.path).catch(() => null);
        const now = disk && contentHash(disk);
        // Its properties as the disk has them (0766): set from Document settings while it was open, which
        // LibreOffice, holding those it read, would otherwise write over.
        const bytes = disk ? withPropertiesOf(saved, disk) : saved;
        const name = d.path.slice(d.path.lastIndexOf('/') + 1);
        if (now !== null && now !== d.hash) {
          // Changed elsewhere since it was read: what was typed goes beside it, never over it.
          const copy = await copyPath(d.path, today(), async (p) => this.ctx.isOfType(p) && !this.docs.has(p) && !(await this.ctx.read(p).then(() => true, () => false)));
          await this.ctx.write(copy, bytes, { message: `Keep the edits to ${name} made while it changed elsewhere`, by: d.by });
          this.sayAll(d, SAID.SAVED, { path: d.path, copy });
          this.ctx.log(`${d.path} changed elsewhere. Your edits are saved as ${copy}`);
          return;
        }
        await this.ctx.write(d.path, bytes, { message: `Edit ${name}`, by: d.by });
        d.hash = contentHash(bytes);
        this.sayAll(d, SAID.SAVED, { path: d.path, copy: null });
      } catch (e) {
        const why = (e as Error).message;
        this.ctx.log(`could not save ${d.path}: ${why}`);
        this.sayAll(d, SAID.PROBLEM, { message: `It could not be saved: ${why}` });
        throw e;
      }
    });
    d.saving = next.catch(() => undefined);
    return next;
  }

  private async leave(d: OpenDocument, id: string): Promise<void> {
    const v = d.viewers.get(id);
    if (!v) return;
    d.viewers.delete(id);
    this.viewers.delete(id);
    for (const w of [...v.waiting]) w();
    await v.reading?.close();
    if (d.viewers.size) {
      await this.engine.destroyView(d.doc, v.view).catch(() => undefined);
      return;
    }
    // The last one: saved now, closed a while later unless someone comes back.
    await this.save(d, false).catch(() => undefined);
    this.firstViews.set(d.doc, v.view);
    if (d.closeTimer) clearTimeout(d.closeTimer);
    d.closeTimer = setTimeout(() => void this.closeDocument(d), CLOSE_AFTER_MS);
    d.closeTimer.unref();
  }

  private async closeDocument(d: OpenDocument): Promise<void> {
    if (d.viewers.size || this.docs.get(d.path) !== d) return;
    await this.save(d, false).catch(() => undefined);
    if (d.viewers.size) return;
    this.docs.delete(d.path);
    this.firstViews.delete(d.doc);
    if (d.saveTimer) clearTimeout(d.saveTimer);
    await this.engine.close(d.doc);
  }

  private sweepViewers(): void {
    const now = Date.now();
    for (const d of this.docs.values()) {
      for (const v of d.viewers.values()) if (!v.waiting.size && now - v.seen > VIEWER_GONE_MS) void this.leave(d, v.id);
    }
  }

  /** LibreOffice stopped: every document open in it is gone; each viewer is told, to open it again. */
  private gone(why: string): void {
    for (const d of this.docs.values()) {
      if (d.saveTimer) clearTimeout(d.saveTimer);
      if (d.closeTimer) clearTimeout(d.closeTimer);
      this.sayAll(d, SAID.GONE, { message: d.modified ? `${why} What was typed since it was last saved is lost.` : why });
      for (const id of d.viewers.keys()) this.viewers.delete(id);
    }
    this.docs.clear();
    this.firstViews.clear();
  }

  /**
   * A file about to be used by another program (1152): saved where it was changed, and with `close` closed here, its
   * viewers told, as LibreOffice and the other app would otherwise each save their own text.
   */
  async handOver(path: string, o: { close: boolean; why?: string }): Promise<void> {
    const named = (p: string) => !path || p === path || p.startsWith(`${path}/`);
    await Promise.all([...this.opening].filter(([p]) => named(p)).map(([, opened]) => opened.catch(() => undefined)));
    for (const d of [...this.docs.values()].filter((x) => !x.past && named(x.path))) {
      if (!o.close) {
        await this.save(d, false);
        continue;
      }
      await this.save(d, false);
      const why = o.why ?? 'it was opened in another app.';
      this.sayAll(d, SAID.GONE, { message: why });
      for (const id of d.viewers.keys()) {
        this.viewers.delete(id);
        this.closedFor.set(id, why);
      }
      d.viewers.clear();
      if (d.closeTimer) clearTimeout(d.closeTimer);
      // What was typed in that moment saved too, as it closes.
      await this.closeDocument(d);
    }
  }

  async close(): Promise<void> {
    clearInterval(this.sweep);
    for (const u of this.unhook) u();
    for (const d of [...this.docs.values()]) {
      if (d.saveTimer) clearTimeout(d.saveTimer);
      if (d.closeTimer) clearTimeout(d.closeTimer);
      await this.save(d, false).catch(() => undefined);
      await this.engine.close(d.doc);
    }
    this.docs.clear();
  }
}

/** The past version a page asks to open (1160), if it asks for one. */
function versionIn(body: unknown): FileVersion | null {
  const v = (body as { version?: { commit?: unknown; path?: unknown } } | undefined)?.version;
  return typeof v?.commit === 'string' && typeof v.path === 'string' ? { commit: v.commit, path: v.path } : null;
}

/** Keys that move the cursor or select, changing nothing (arrows, Home, End, the page keys), with any modifiers. */
function isMovement(keyCode: number): boolean {
  const key = keyCode & 0x0fff;
  return key >= KEY.DOWN && key <= KEY.PAGEDOWN;
}

/** Input as the page may send it: of a known kind, with the fields it needs. */
function validInput(e: unknown): e is OfficeInput {
  const x = e as { kind?: unknown } | null;
  if (!x || typeof x !== 'object') return false;
  const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const i = e as Record<string, unknown>;
  switch (x.kind) {
    case 'key': return (i.type === 'down' || i.type === 'up') && n(i.charCode) && n(i.keyCode);
    case 'mouse': return ['down', 'up', 'move'].includes(i.type as string) && n(i.x) && n(i.y) && n(i.count) && n(i.buttons) && n(i.modifier);
    // Only .uno: commands, never a macro or a URL LibreOffice would open.
    case 'command': return typeof i.command === 'string' && /^\.uno:[A-Za-z0-9]+$/.test(i.command) && (i.args === undefined || (typeof i.args === 'object' && i.args !== null));
    case 'text': return typeof i.text === 'string' && i.text.length <= 100_000;
    case 'part': return n(i.part);
    case 'area': return n(i.x) && n(i.y) && n(i.w) && n(i.h);
    default: return false;
  }
}

/** Where edits to a file changed elsewhere are kept: beside it, `report (edited 2026-12-01).docx`, a number added if that is taken. */
export async function copyPath(path: string, date: string, free: (p: string) => boolean | Promise<boolean>): Promise<string> {
  const slash = path.lastIndexOf('/') + 1;
  const dot = path.lastIndexOf('.');
  const stem = path.slice(0, dot > slash ? dot : path.length);
  const ext = dot > slash ? path.slice(dot) : '';
  for (let n = 1; n < 1000; n++) {
    const p = `${stem} (edited ${date}${n > 1 ? ` ${n}` : ''})${ext}`;
    if (await free(p)) return p;
  }
  throw new Error(`The edits to ${path} could not be saved as a copy.`);
}

/** The office format's service: LibreOffice in the host for `office` documents. */
export const officeService: FormatService = {
  label: 'LibreOffice',
  downloads: [libreofficeDownload],
  acknowledges: [{ name: 'LibreOffice', licence: 'MPL-2.0', url: 'https://www.libreoffice.org', about: 'Opening and saving Word, Excel, PowerPoint and OpenDocument files.', group: 'programs' }],
  open: (ctx) => new OfficeSession(ctx),
};

/** Stop the shared LibreOffice (tests, and a host process stopping). */
export async function stopOffice(): Promise<void> {
  const e = engine;
  engine = null;
  await e?.shutdown();
}

export type { OfficeDocumentInfo };
