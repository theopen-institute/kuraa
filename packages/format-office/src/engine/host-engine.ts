// The office engine in the host (decision 0219): LibreOffice in a worker thread (worker-script.ts), one for the
// whole host process, started when a document is first opened and stopped when the host stops. Every workspace's
// documents are open in it, each by an id the engine gives. If LibreOffice stops (it ran out of memory, say), every
// request waiting is refused with why, and the next open starts it again.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Worker } from 'node:worker_threads';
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
    const worker = new Worker(WORKER, { eval: true, workerData: { dir, threadFile } });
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
