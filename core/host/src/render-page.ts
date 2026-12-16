// Where a host that runs no WebAssembly (an iPhone's) has its renders' programs run (0300): the app's render page, a
// page of its own with a policy of its own, which connects to the hub (RENDER_PAGE_PATH) with its access code and runs
// each job it is handed in a worker. Renders are given this as their RendererContext.webAssembly. One page at a time:
// a page that connects takes over from the one before, whose jobs fail. What the page runs, and the files it loads
// them from, are the renderers' (their `page`, kuraa.run.renderers 1.0, 0426 H7): the host imports none. The page also
// runs OPAQUE's steps for pairing words (0171) where the host cannot (opaque(): @serenity-kit/opaque is WebAssembly).
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { ProgramJob, ProgramRun, RendererPage, RenderPageFile, WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { pack, unpack, type DoneHead, type OpaqueStep, type PageSays } from '@kuraa-writer/kernel/render-wire';

/** The most a page may send at once: what a job writes (a book as EPUB with its images). */
const MAX_MESSAGE = 1024 * 1024 * 1024;

/** A job's run, or an OPAQUE step's output, awaited. */
interface Waiting {
  resolve(answer: unknown): void;
  reject(e: Error): void;
}

export class RenderPage implements WebAssemblyJobs {
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });
  private page: { ws: WebSocket; programs: string[] } | null = null;
  /**
   * The programs the last page had: a render that comes while the page connects (again) is told what it will have.
   * Before any page, those the hub serves it (the app opens the page as it starts: a render may come first).
   */
  private had: string[] | null = null;
  private readonly waiting = new Map<number, Waiting>();
  private readonly pageWaiters = new Set<() => void>();
  private nextId = 1;
  private closed = false;

  constructor(private readonly o: {
    /** Whether a token given is the hub's access code. */
    allowed(token: string): boolean;
    log(m: string): void;
    /** How long a job waits for a page to connect (the app opening it, or opening it again), in ms. */
    connectMs?: number;
    /** How long a page has to say who it is, in ms. */
    helloMs?: number;
    /** The programs the hub serves the page, said before any page has connected. */
    served?(): string[];
  }) {}

  get programs(): string[] {
    return this.page?.programs ?? this.had ?? this.o.served?.() ?? [];
  }

  /** Whether a page is there now. */
  get connected(): boolean {
    return !!this.page;
  }

  /** A WebSocket upgrade to RENDER_PAGE_PATH: the page let in once it gives the access code. */
  take(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    if (this.closed) return void socket.destroy();
    this.server.handleUpgrade(req, socket, head, (ws) => this.welcome(ws));
  }

  private welcome(ws: WebSocket): void {
    ws.on('error', () => ws.terminate());
    const late = setTimeout(() => ws.close(4401, 'No token'), this.o.helloMs ?? 10_000);
    ws.once('message', (data, binary) => {
      clearTimeout(late);
      let hello: PageSays | null = null;
      try {
        hello = binary ? null : (JSON.parse(String(data)) as PageSays);
      } catch { /* refused below */ }
      if (hello?.type !== 'hello' || typeof hello.token !== 'string' || !this.o.allowed(hello.token)) return ws.close(4401, 'Unauthorized');
      const programs = Array.isArray(hello.programs) ? hello.programs.filter((p): p is string => typeof p === 'string') : [];
      this.letIn(ws, programs);
    });
    ws.on('close', () => clearTimeout(late));
  }

  private letIn(ws: WebSocket, programs: string[]): void {
    if (this.closed || ws.readyState !== ws.OPEN) return;
    const before = this.page;
    this.page = { ws, programs };
    this.had = programs;
    if (before) {
      this.failAll('The render page was opened again.');
      before.ws.close(1000, 'Another render page');
    }
    this.o.log(`render page: here, with ${programs.join(', ') || 'no programs'}`);
    ws.on('message', (data, binary) => this.heard(data, binary));
    ws.on('close', () => {
      if (this.page?.ws !== ws) return;
      this.page = null;
      this.failAll('The render page closed.');
      this.o.log('render page: gone');
    });
    ws.send(JSON.stringify({ type: 'ready' }));
    for (const wake of this.pageWaiters) wake();
  }

  private heard(data: RawData, binary: boolean): void {
    if (binary) {
      const bytes = Array.isArray(data) ? Buffer.concat(data) : Buffer.isBuffer(data) ? data : Buffer.from(data);
      const done = unpack<DoneHead>(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      if (done?.head.type !== 'done') return;
      const w = this.waiting.get(done.head.id);
      if (!w) return;
      this.waiting.delete(done.head.id);
      w.resolve({ code: Number(done.head.code), files: done.files, said: String(done.head.said ?? ''), ...(done.head.error ? { error: String(done.head.error) } : {}) });
      return;
    }
    let said: PageSays;
    try {
      said = JSON.parse(String(data)) as PageSays;
    } catch {
      return;
    }
    if (said?.type === 'failed' || said?.type === 'answer') {
      const w = this.waiting.get(said.id);
      if (!w) return;
      this.waiting.delete(said.id);
      if (said.type === 'answer') w.resolve(said.output);
      else w.reject(new Error(String(said.message)));
    }
  }

  private failAll(why: string): void {
    for (const w of this.waiting.values()) w.reject(new Error(why));
    this.waiting.clear();
  }

  /** The page, once it is there: waited for a while (the app opening it), else none. */
  private async pageNow(signal: AbortSignal): Promise<WebSocket | null> {
    if (this.page) return this.page.ws;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.pageWaiters.delete(done);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, this.o.connectMs ?? 20_000);
      this.pageWaiters.add(done);
      signal.addEventListener('abort', done);
    });
    // Narrowed to none above, by TypeScript; a page may have connected meanwhile.
    return (this.page as RenderPage['page'])?.ws ?? null;
  }

  async run(job: ProgramJob, signal: AbortSignal): Promise<ProgramRun> {
    if (this.closed) throw new Error('The host is closing.');
    const ws = await this.pageNow(signal);
    if (signal.aborted) throw new Error('Stopped.');
    if (!ws) throw new Error('the render page is not open');
    const id = this.nextId++;
    return new Promise<ProgramRun>((resolve, reject) => {
      const stop = () => {
        if (!this.waiting.delete(id)) return;
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'stop', id }));
        reject(new Error('Stopped.'));
      };
      this.waiting.set(id, {
        resolve: (r) => {
          signal.removeEventListener('abort', stop);
          resolve(r as ProgramRun);
        },
        reject: (e) => {
          signal.removeEventListener('abort', stop);
          reject(e);
        },
      });
      signal.addEventListener('abort', stop);
      ws.send(pack({ type: 'job', id, program: job.program, args: job.args }, job.files), { binary: true }, (e) => {
        if (!e) return;
        const w = this.waiting.get(id);
        this.waiting.delete(id);
        w?.reject(new Error(`the render page could not be given the job: ${e.message}`));
      });
    });
  }

  /**
   * One of OPAQUE's steps (pairing words, 0171), run in the page: for a host with no WebAssembly, where
   * @serenity-kit/opaque cannot run. The page waited for a while if it is not there yet, like a job's.
   */
  async opaque(step: OpaqueStep, input: unknown): Promise<unknown> {
    if (this.closed) throw new Error('The host is closing.');
    const ws = await this.pageNow(new AbortController().signal);
    if (!ws) throw new Error('Pairing words need the app open on this device (its render page is not open)');
    const id = this.nextId++;
    return new Promise<unknown>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      ws.send(JSON.stringify({ type: 'opaque', id, step, input }), (e) => {
        if (!e) return;
        this.waiting.delete(id);
        reject(new Error(`the render page could not be given the step: ${e.message}`));
      });
    });
  }

  close(): void {
    this.closed = true;
    this.failAll('The host is closing.');
    for (const wake of this.pageWaiters) wake();
    this.page?.ws.close(1001, 'Closing');
    this.page = null;
    this.server.close();
  }
}

/** The programs the renderers have for the page here, each once, in the order they were loaded. */
export function renderPagePrograms(pages: readonly RendererPage[]): string[] {
  return [...new Set(pages.flatMap((p) => p.programs()))];
}

/** A file of the render tools, as the first renderer to give it has it; null where none does. */
async function renderPageFile(pages: readonly RendererPage[], name: string): Promise<RenderPageFile | null> {
  for (const p of pages) {
    const file = await p.file(name);
    if (file) return file;
  }
  return null;
}

/**
 * A render tool's name as asked (under RENDER_TOOLS_PATH, as the URL has it), decoded; null for one no renderer could
 * mean (0792 A5): escapes that are not UTF-8, an empty part, `.` or `..`, a backslash or a NUL. What a renderer's
 * `file()` is given is a name of its own list, never a path to follow.
 */
export function renderToolName(asked: string): string | null {
  let name: string;
  try {
    name = decodeURIComponent(asked);
  } catch {
    return null;
  }
  return name.split('/').some((p) => !p || p === '.' || p === '..' || p.includes('\\') || p.includes('\0')) ? null : name;
}

/** One of the programs the page runs (RENDER_TOOLS_PATH), by its name as asked, as this host's renderers have it; 404 for anything else. */
export async function serveRenderTool(asked: string, res: ServerResponse, pages: readonly RendererPage[]): Promise<void> {
  const name = renderToolName(asked);
  const tool = name === null ? null : await renderPageFile(pages, name);
  if (!tool) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return void res.end('Not found');
  }
  if (tool.text !== undefined) {
    res.writeHead(200, { 'content-type': tool.type, 'cache-control': 'no-cache' });
    return void res.end(tool.text);
  }
  const st = await stat(tool.file!);
  res.writeHead(200, { 'content-type': tool.type, 'content-length': String(st.size), 'cache-control': 'no-cache' });
  createReadStream(tool.file!).on('error', () => res.destroy()).pipe(res);
}
