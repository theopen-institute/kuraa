// The office engine in the host (decision 0219): LibreOffice in a worker thread (worker-script.ts), one for the
// whole host process, started when a document is first opened and stopped when the host stops. Every workspace's
// documents are open in it, each by an id the engine gives. If LibreOffice stops (it ran out of memory, say), every
// request waiting is refused with why, and the next open starts it again.
//
// The fonts documents need beyond LibreOffice's own (0763, fonts.ts) are given to it as it starts, where its fontconfig
// looks; one asked for while it runs is carried in by a document of its own that embeds it (LibreOffice takes a
// document's embedded fonts as it opens it, and lets them go when it closes it, so that one is never closed).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { strToU8, zipSync } from 'fflate';
import type { FontFile } from '../fonts.js';
import { TILE_PX, headersOf, type Headers, type OfficeDocumentInfo, type OfficeEngine, type OfficeInput, type Thumbnail, type TileRequest } from './protocol.js';
import { threadScript, WORKER } from './worker-script.js';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
type Listener = (doc: number, view: number, type: number, payload: string) => void;

export class HostOfficeEngine implements OfficeEngine {
  private worker: Worker | null = null;
  private threadFile: string | null = null;
  private starting: Promise<void> | null = null;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private readonly listeners = new Set<Listener>();
  private readonly stoppedListeners = new Set<(why: string) => void>();

  /** Every font asked for, by its path: each start gives LibreOffice all of them. */
  private readonly fonts = new Map<string, FontFile>();
  /** Those this run of LibreOffice has. */
  private given = new Set<string>();
  /** How many fonts documents of their own carried in, this run (each carried by a name of its own). */
  private carried = 0;

  /** `dir`: where LibreOffice is (soffice.js, .wasm, .data and its metadata), asked each time it starts. */
  constructor(private readonly o: { dir: () => string | null; log: (m: string) => void }) {}

  private start(): Promise<void> {
    if (this.worker && !this.starting) return Promise.resolve();
    if (this.starting) return this.starting;
    const dir = this.o.dir();
    if (!dir) return Promise.reject(new Error('LibreOffice is not on this computer: download it first.'));
    // What each of LibreOffice's threads loads, written for this run (it names where LibreOffice is).
    let threadFile: string;
    try {
      const at = mkdtempSync(join(tmpdir(), 'kuraa-office-'));
      threadFile = join(at, 'thread.cjs');
      writeFileSync(threadFile, threadScript(dir, TILE_PX));
    } catch (e) {
      return Promise.reject(e as Error);
    }
    this.threadFile = threadFile;
    const fonts = [...this.fonts.keys()];
    this.given = new Set(fonts);
    this.carried = 0;
    const worker = new Worker(WORKER, { eval: true, workerData: { dir, threadFile, fonts } });
    this.worker = worker;
    worker.on('message', (m: { id?: number; ok?: boolean; value?: unknown; error?: string; event?: { doc: number; view: number; type: number; payload: string }; log?: string; fatal?: string }) => {
      if (m.log !== undefined) return this.o.log(m.log);
      if (m.fatal) return this.stopped(worker, m.fatal);
      if (m.event) {
        for (const l of this.listeners) l(m.event.doc, m.event.view, m.event.type, m.event.payload);
        return;
      }
      const p = m.id !== undefined ? this.pending.get(m.id) : undefined;
      if (!p) return;
      this.pending.delete(m.id!);
      if (m.ok) p.resolve(m.value);
      else p.reject(new Error(m.error ?? 'LibreOffice failed.'));
    });
    worker.on('error', (e: Error) => this.stopped(worker, `LibreOffice stopped: ${e.message}`));
    worker.on('exit', (code) => this.stopped(worker, `LibreOffice stopped (${code}).`));
    const began = Date.now();
    this.starting = this.send<boolean>('init', []).then(
      () => {
        this.starting = null;
        this.o.log(`LibreOffice started in ${Date.now() - began} ms`);
      },
      (e: Error) => {
        this.starting = null;
        void worker.terminate();
        throw e;
      },
    );
    return this.starting;
  }

  /** The worker is gone: whatever waited on it is refused, and whoever keeps documents in it told. */
  private stopped(worker: Worker, why: string): void {
    if (this.worker !== worker) return;
    this.worker = null;
    this.removeThreadFile();
    this.o.log(why);
    for (const p of this.pending.values()) p.reject(new Error(why));
    this.pending.clear();
    for (const l of this.stoppedListeners) l(why);
  }

  private send<T>(op: string, args: unknown[], transfer: ArrayBuffer[] = []): Promise<T> {
    const worker = this.worker;
    if (!worker) return Promise.reject(new Error('LibreOffice is not running.'));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      worker.postMessage({ id, op, args }, transfer);
    });
  }

  private async call<T>(op: string, args: unknown[], transfer: ArrayBuffer[] = []): Promise<T> {
    await this.start();
    return this.send<T>(op, args, transfer);
  }

  /**
   * Fonts a document is to be drawn with, beside LibreOffice's own: given as it starts, or now, while it runs, by a
   * document of their own (one LibreOffice will not take as embedded, its maker allowing no editing with it, waits for
   * its next start).
   */
  async useFonts(files: FontFile[]): Promise<void> {
    for (const f of files) this.fonts.set(f.path, f);
    if (this.starting) await this.starting.catch(() => undefined);
    if (!this.worker) return;
    const fresh = files.filter((f) => !this.given.has(f.path));
    if (!fresh.length) return;
    for (const f of fresh) this.given.add(f.path);
    try {
      const carrier = fontCarrier(fresh, this.carried);
      this.carried += fresh.length;
      await this.send('load', ['kuraa-fonts.odt', carrier], [carrier.buffer as ArrayBuffer]);
    } catch (e) {
      this.o.log(`could not give LibreOffice ${fresh.map((f) => f.family).join(', ')} while it runs: ${(e as Error).message}`);
    }
  }

  async load(name: string, bytes: Uint8Array): Promise<{ doc: number; view: number; info: OfficeDocumentInfo }> {
    // A copy of its own to hand over (a Buffer's slice is a view of a pool that cannot be).
    const copy = new Uint8Array(bytes);
    return this.call('load', [name, copy], [copy.buffer as ArrayBuffer]);
  }

  createView(doc: number): Promise<number> {
    return this.call('createView', [doc]);
  }

  async destroyView(doc: number, view: number): Promise<void> {
    await this.call('destroyView', [doc, view]);
  }

  info(doc: number, view: number): Promise<OfficeDocumentInfo> {
    return this.call('info', [doc, view]);
  }

  tile(doc: number, view: number, t: TileRequest): Promise<Uint8Array> {
    return this.call('tile', [doc, view, t]);
  }

  thumbnail(doc: number, view: number, part: number, width: number): Promise<Thumbnail> {
    return this.call('thumbnail', [doc, view, part, width]);
  }

  async headers(doc: number, view: number, a: { x: number; y: number; w: number; h: number }): Promise<Headers> {
    return headersOf(await this.call('headers', [doc, view, a.x, a.y, a.w, a.h]));
  }

  async input(doc: number, view: number, input: OfficeInput[]): Promise<void> {
    await this.call('input', [doc, view, input]);
  }

  selection(doc: number, view: number): Promise<string> {
    return this.call('selection', [doc, view]);
  }

  save(doc: number, format: string): Promise<Uint8Array> {
    return this.call('save', [doc, format]);
  }

  async close(doc: number): Promise<void> {
    if (!this.worker) return;
    await this.send('close', [doc]).catch(() => undefined);
  }

  onEvent(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Be told when LibreOffice stops on its own: every document open in it is gone. Returns how to stop. */
  onStopped(fn: (why: string) => void): () => void {
    this.stoppedListeners.add(fn);
    return () => this.stoppedListeners.delete(fn);
  }

  /** Whether it is running now. */
  get running(): boolean {
    return !!this.worker && !this.starting;
  }

  async shutdown(): Promise<void> {
    const worker = this.worker;
    if (!worker) return;
    this.worker = null;
    for (const p of this.pending.values()) p.reject(new Error('LibreOffice was stopped.'));
    this.pending.clear();
    await worker.terminate();
    this.removeThreadFile();
  }

  private removeThreadFile(): void {
    if (!this.threadFile) return;
    rmSync(dirname(this.threadFile), { recursive: true, force: true });
    this.threadFile = null;
  }
}

const ODF = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"';
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * An empty text document embedding these fonts, each a face of its own name, counted from `first`: LibreOffice keeps
 * each embedded font by its family and that name.
 */
export function fontCarrier(files: FontFile[], first = 0): Uint8Array {
  const parts: Record<string, Uint8Array> = { mimetype: strToU8('application/vnd.oasis.opendocument.text') };
  const faces: string[] = [];
  const entries: string[] = [];
  files.forEach((f, i) => {
    const name = `Fonts/${i}.${/\.(otf|ttc|otc)$/i.exec(f.path)?.[1]?.toLowerCase() ?? 'ttf'}`;
    parts[name] = new Uint8Array(readFileSync(f.path));
    faces.push(`<style:font-face style:name="kuraa-${first + i}" svg:font-family="${attr(f.family)}"><svg:font-face-src><svg:font-face-uri xlink:href="${name}" xlink:type="simple"><svg:font-face-format svg:string="truetype"/></svg:font-face-uri></svg:font-face-src></style:font-face>`);
    entries.push(`<manifest:file-entry manifest:full-path="${name}" manifest:media-type="application/x-font-ttf"/>`);
  });
  parts['META-INF/manifest.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>${entries.join('')}</manifest:manifest>`);
  parts['content.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><office:document-content ${ODF} office:version="1.3"><office:font-face-decls>${faces.join('')}</office:font-face-decls><office:body><office:text><text:p/></office:text></office:body></office:document-content>`);
  // Stored (ODF's mimetype must be; the fonts gain little from deflating).
  return zipSync(parts, { level: 0 });
}
