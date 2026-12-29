// libgit2 on threads of its own (0266): the host's side. A repository whose every call goes to a worker
// (libgitWorker.ts), where libgit2 holds that thread, not the host's (which relays live editing, and answers the page):
// a few workers for every call, each repository on one of them always (its calls in order, and what it makes there with
// it), so that one workspace's slow call (a listing of a large folder) never holds up another's (0739: on the iPhone,
// five workspaces opening on one worker waited a second each); and one more for the few long ones (a pack made or taken
// in, housekeeping, a zip), so they never hold up the rest. A call costs some 15–25 µs more than made in place; the
// host's thread is never held.
//
// What a worker cannot take stays here: serving git to git (a stream; the git program's, beside libgit2, where there
// is one). Where no worker can start (a build that has none: setLibgitWorker), libgit2 runs here, as it did.
//
// Or the long calls alone on a thread (KURAA_GIT_THREAD=long, the notes host's, 0601): every other call in place, and
// the worker started for a long one and let go once idle, so that no second engine is held for calls of milliseconds,
// and housekeeping or a pack made for another device still never holds the host's thread.
import * as os from 'node:os';
import { Worker } from 'node:worker_threads';
import { NotHere, type Quarantine, type Repository, type Served } from './repository.js';
import type { GitProgram } from './gitProgram.js';
import { LibgitRepository } from './repositoryLibgit.js';
import { libgitWorkerData, takeEarlyWorker } from './libgitEarly.js';
import { carried, landed } from './wire.js';

// —— What goes between the two sides ——

export type FromHost =
  | { t: 'open'; h: number; dir: string; env: Record<string, string>; program: boolean }
  // The first number a worker gives what it makes, first to a worker started again: on from the last given (1000 B10).
  | { t: 'numbers'; from: number }
  | { t: 'close'; h: number }
  // Its arguments as they are, or as JSON where that carries them quicker (wire.ts).
  | { t: 'call'; id: number; h: number; method: string; args?: unknown[]; json?: string }
  | { t: 'chunk'; stream: number; value: Uint8Array }
  | { t: 'end'; stream: number }
  // The stream failed here (a link closed, a bound passed): the worker's taking of it fails with this (1000 B10).
  | { t: 'streamFail'; stream: number; error: WireError }
  | { t: 'reply'; reply: number; value: unknown }
  | { t: 'replyFail'; reply: number; error: WireError };
export interface WireError {
  name: string;
  message: string;
  code?: string;
  notHere: boolean;
}
export type ToHost =
  // What it gave as it is, or as JSON (wire.ts).
  | { t: 'done'; id: number; value?: unknown; json?: string }
  | { t: 'fail'; id: number; error: WireError }
  | { t: 'cb'; call: number; fn: number; args: unknown[]; reply: number }
  | { t: 'pull'; stream: number }
  // What the worker's console said, for the host's, whose lines the device's log keeps (deviceStart.ts; 1093).
  | { t: 'said'; level: 'log' | 'info' | 'warn' | 'error'; text: string };
/** A repository made in a worker (a quarantine's, one for merging), as the host is told of it. */
export interface Opened {
  __repo: number;
  dir: string;
  program: boolean;
}

/**
 * Where each thing the host asks of a repository is done: `here` (on the host's thread: what is had without libgit2, or
 * streams), on the `folder`'s worker, or on the worker for what may take `long` (seconds, on a large workspace). Every
 * member of the contract has its line, checked by the types: one added to Repository is said here too, and nothing else
 * of LibgitRepository's can be asked for across the threads (1000 S5). A quarantine is made on the long calls' worker,
 * so that the pack taken into it, its check and its keeping are there too.
 *
 * What stands for a repository, each by a Proxy, and why each: `fetchingFirst` (peers/letGo.ts), over whichever is
 * beneath, has a few calls first fetch past versions this device let go of, from devices only the host's thread reaches;
 * beneath it, by how git is run here (repositoryAt.ts), one of ThreadedRepository (every call sent by its name, with
 * nothing of libgit2 here to have methods), `longOnThread` (a LibgitRepository here, its long calls sent) or
 * LibgitRepository itself. The two that send are never one over the other.
 */
const WHERE = {
  dir: 'here', program: 'here', setAuthor: 'here', close: 'here', serveHttp: 'here',
  gitDir: 'folder', isRepo: 'folder', isRepoTop: 'folder', topLevel: 'folder', init: 'folder', forMerging: 'folder', letGo: 'folder',
  setting: 'folder', settings: 'folder', settingsMatching: 'folder', ownSettings: 'folder', setSetting: 'folder', addSetting: 'folder',
  unsetSetting: 'folder', remotes: 'folder', addRemote: 'folder', removeRemote: 'folder',
  resolve: 'folder', commitAt: 'folder', treeAt: 'folder', objectAt: 'folder', commitsAt: 'folder', branch: 'folder', head: 'folder',
  refs: 'folder', setRef: 'folder', deleteRef: 'folder', setRefs: 'folder',
  has: 'folder', missing: 'folder', fileAt: 'folder', read: 'folder', readMany: 'folder', typesOf: 'folder', commit: 'folder',
  rawCommit: 'folder', commits: 'folder', list: 'folder', writeBlob: 'folder', writeObject: 'folder', writeBlobs: 'folder', hashFiles: 'folder',
  writeTree: 'folder', emptyTree: 'folder', writeCommit: 'folder', writeRawCommit: 'folder', commitFiles: 'folder', size: 'folder',
  isAncestor: 'folder', mergeBases: 'folder', mergeBase: 'folder', log: 'folder', fileLog: 'folder', walk: 'folder', count: 'folder',
  roots: 'folder', changes: 'folder', changesOf: 'folder',
  files: 'folder', status: 'folder', ignoredOf: 'folder', stage: 'folder', unstage: 'folder', indexTree: 'folder', checkoutFiles: 'folder',
  checkoutBranch: 'folder', fastForward: 'folder', commitAll: 'folder',
  fetch: 'folder', push: 'folder',
  writePack: 'long', writePackLeaving: 'long', binaryFiles: 'long', quarantine: 'long', takePack: 'long', unpack: 'long', tidy: 'long', stopTidying: 'long',
  dropVersions: 'long', keepOnly: 'long', objectIds: 'long', zip: 'long',
} as const satisfies Record<keyof Repository, 'here' | 'folder' | 'long'>;
/** Where `key` is done; null where the contract has no such member (`then`, `toJSON` and the like). */
const whereOf = (key: PropertyKey) => (typeof key === 'string' && Object.hasOwn(WHERE, key) ? WHERE[key as keyof Repository] : null);

// —— The workers ——

/**
 * Where the worker's module is: where KURAA_GIT_WORKER says (a build's, packed beside it: the host under Bare's,
 * host-bare), else the source, in development and tests (with tsx); else none, and libgit2 runs on the host's thread.
 */
let entry: string | URL | null = process.env.KURAA_GIT_WORKER || (import.meta.url.endsWith('.ts') ? new URL('./libgitWorker.ts', import.meta.url) : null);

/** Where a build put the worker's module (or none: libgit2 runs on the host's thread). */
export function setLibgitWorker(where: string | URL | null): void {
  entry = where;
}

/** Whether repositories may be had off the host's thread here: every call on libgit2's threads. */
export function libgitThreads(): boolean {
  const asked = process.env.KURAA_GIT_THREAD;
  return entry !== null && asked !== '0' && asked !== 'long';
}

/** Whether only the long calls go to a thread here, started for them and let go once idle (KURAA_GIT_THREAD=long). */
export function libgitLongOnly(): boolean {
  return entry !== null && process.env.KURAA_GIT_THREAD === 'long';
}

/** How long a thread started for the long calls alone is kept with none out (libgitLongOnly). */
const LET_GO_MS = 30_000;

class Thread {
  constructor(
    /** How long it is kept idle before its worker is let go; never, where null. */
    private readonly letGo: () => number | null = () => null,
  ) {}
  private worker: Worker | null = null;
  private letGoTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;
  private readonly calls = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; fns: ((...a: unknown[]) => unknown)[] }>();
  private readonly streams = new Map<number, AsyncIterator<Uint8Array>>();
  /** What each repository the host opened is, so a worker started again opens it again. */
  private readonly opened = new Map<number, Extract<FromHost, { t: 'open' }>>();
  /**
   * The number after the last a worker here gave what it made (a worker's own are from 2^30): a worker started again
   * numbers on from it, so that a handle of the one before (a quarantine dropped in `finally`) names nothing there,
   * never what it made since (1000 B10).
   */
  private madeFrom = 2 ** 30;

  /** Started now, ahead of its first call. */
  warm(): void {
    this.start();
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const ts = String(entry).endsWith('.ts');
    // The one a build's entry started before the host's code was evaluated (libgitEarly.ts), else one now.
    const w = takeEarlyWorker(entry) ?? new Worker(entry!, {
      // The source, in development: TypeScript, by tsx.
      // (tsx found from here, not from where the process runs: a host may run in a folder of its own.)
      ...(ts ? { execArgv: ['--import', import.meta.resolve('tsx')] } : {}),
      workerData: libgitWorkerData(),
    });
    w.on('message', (m: ToHost) => this.heard(m));
    const lost = (why: Error) => {
      if (this.worker !== w) return;
      this.worker = null;
      for (const [id, c] of this.calls) {
        this.calls.delete(id);
        c.reject(new Error(`libgit2's thread stopped: ${why.message}`));
      }
    };
    w.on('error', lost);
    w.on('exit', (code) => lost(new Error(`it ended (${code})`)));
    this.worker = w;
    this.idle();
    w.postMessage({ t: 'numbers', from: this.madeFrom } satisfies FromHost);
    for (const o of this.opened.values()) w.postMessage(o);
    return w;
  }

  /** With no call out, never what keeps the process going: it ends when the host does; let go after a while, if asked. */
  private idle(): void {
    if (this.calls.size) return;
    (this.worker as { unref?: () => void } | null)?.unref?.();
    const ms = this.letGo();
    if (ms === null || !this.worker) return;
    if (this.letGoTimer) clearTimeout(this.letGoTimer);
    this.letGoTimer = setTimeout(() => {
      this.letGoTimer = null;
      const w = this.worker;
      if (!w || this.calls.size) return;
      // Its repositories stay in `opened`: a worker started again opens them again.
      this.worker = null;
      void w.terminate();
    }, ms);
    (this.letGoTimer as { unref?: () => void }).unref?.();
  }

  /** A repository the host opened, opened on this thread too: once (a long call asks for it each time). */
  open(o: Extract<FromHost, { t: 'open' }>): void {
    if (this.opened.has(o.h)) return;
    this.opened.set(o.h, o);
    this.worker?.postMessage(o);
  }

  close(h: number): void {
    this.opened.delete(h);
    this.worker?.postMessage({ t: 'close', h } satisfies FromHost);
  }

  call(h: number, method: string, args: unknown[], wrap: (v: unknown) => unknown): Promise<unknown> {
    if (this.letGoTimer) clearTimeout(this.letGoTimer);
    this.letGoTimer = null;
    const w = this.start();
    const id = this.nextId++;
    const fns: ((...a: unknown[]) => unknown)[] = [];
    const sent = args.map((a) => this.outgoing(a, fns));
    return new Promise((resolve, reject) => {
      this.calls.set(id, { resolve: (v) => resolve(wrap(v)), reject, fns });
      // Kept going while a call is out, as a process the git program runs is.
      (w as { ref?: () => void }).ref?.();
      const c = carried(sent);
      w.postMessage({ t: 'call', id, h, method, ...('json' in c ? { json: c.json } : { args: sent }) } satisfies FromHost);
    });
  }

  /** An argument as it can go: callbacks and streams by number, repositories of a worker's by theirs. */
  private outgoing(a: unknown, fns: ((...a: unknown[]) => unknown)[]): unknown {
    if (typeof a === 'function') return { __fn: fns.push(a as (...x: unknown[]) => unknown) - 1 };
    if (a instanceof ThreadedRepository) {
      a.openOn(this);
      return { __ref: a.handle };
    }
    if (Array.isArray(a)) return a.map((x) => this.outgoing(x, fns));
    if (!a || typeof a !== 'object' || ArrayBuffer.isView(a) || a instanceof Date || a instanceof Map) return a;
    if (Symbol.asyncIterator in a) {
      const s = this.nextId++;
      this.streams.set(s, (a as AsyncIterable<Uint8Array>)[Symbol.asyncIterator]());
      return { __stream: s };
    }
    return Object.fromEntries(Object.entries(a).map(([k, x]) => [k, this.outgoing(x, fns)]));
  }

  private heard(m: ToHost): void {
    if (m.t === 'pull') return void this.pull(m.stream);
    if (m.t === 'cb') return void this.answer(m);
    if (m.t === 'said') return console[m.level](m.text);
    const c = this.calls.get(m.id);
    if (!c) return;
    this.calls.delete(m.id);
    this.idle();
    if (m.t === 'done') {
      // As JSON: no bytes in it to make Buffers of.
      const got = landed(m);
      this.sawMade(got.value);
      c.resolve(got.plain ? got.value : buffers(got.value));
    }
    else c.reject(rebuilt(m.error));
  }

  /** The numbers of what the worker made, as it gives them (register, libgitWorker.ts): the next one after them. */
  private sawMade(v: unknown): void {
    if (!v || typeof v !== 'object') return;
    const o = v as { __repo?: unknown; __quarantine?: unknown; repo?: unknown };
    for (const h of [o.__repo, o.__quarantine]) if (typeof h === 'number' && h >= this.madeFrom) this.madeFrom = h + 1;
    if (typeof o.__quarantine === 'number') this.sawMade(o.repo);
  }

  /** A callback the worker called (a commit's signing, a fetch's progress): made here, and what it gave said back. */
  private async answer(m: Extract<ToHost, { t: 'cb' }>): Promise<void> {
    try {
      const fn = this.calls.get(m.call)?.fns[m.fn];
      const value = fn ? await fn(...m.args.map(buffers)) : undefined;
      this.worker?.postMessage({ t: 'reply', reply: m.reply, value } satisfies FromHost);
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      this.worker?.postMessage({ t: 'replyFail', reply: m.reply, error: { name: err.name, message: err.message, code: (err as NodeJS.ErrnoException).code, notHere: err instanceof NotHere } } satisfies FromHost);
    }
  }

  /** The next piece of a stream the worker takes; its end, once there is no more. */
  private async pull(s: number): Promise<void> {
    const it = this.streams.get(s);
    if (!it) return;
    try {
      const r = await it.next();
      if (r.done) {
        this.streams.delete(s);
        this.worker?.postMessage({ t: 'end', stream: s } satisfies FromHost);
      } else this.worker?.postMessage({ t: 'chunk', stream: s, value: r.value } satisfies FromHost);
    } catch (e) {
      this.streams.delete(s);
      const err = e instanceof Error ? e : new Error(String(e));
      this.worker?.postMessage({ t: 'streamFail', stream: s, error: { name: err.name, message: err.message, code: (err as NodeJS.ErrnoException).code, notHere: err instanceof NotHere } } satisfies FromHost);
    }
  }
}

/** What marks an error as libgit2's, said by the worker, not the worker's own (longOnThread). */
const SAID = Symbol('said by the worker');

/** An error as the worker said it, made again: NotHere as itself, a code where it had one. */
function rebuilt(w: WireError): Error {
  const e: Error & { code?: string; [SAID]?: true } = w.notHere ? Object.assign(new NotHere(''), { message: w.message }) : new Error(w.message);
  e[SAID] = true;
  if (!w.notHere) e.name = w.name;
  if (w.code !== undefined) e.code = w.code;
  return e;
}

/** What came across, its bytes Buffers again (a worker's message gives them as Uint8Array). */
function buffers(v: unknown): unknown {
  if (v instanceof Uint8Array) return Buffer.isBuffer(v) ? v : Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v)) return v.map(buffers);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, buffers(x)]));
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, buffers(x)]));
}

/**
 * How many workers every call is shared out among (KURAA_GIT_THREADS, else one fewer than the processors there are, at
 * most three, at least one): each a second engine with libgit2 in it, so few.
 */
function poolSize(): number {
  const asked = Number(process.env.KURAA_GIT_THREADS);
  if (Number.isInteger(asked) && asked >= 1) return asked;
  let processors = 1;
  try {
    // Under Bare, whichever of the two its os has.
    processors = (os.availableParallelism as (() => number) | undefined)?.() ?? os.cpus().length;
  } catch {
    // Not said here: one.
  }
  return Math.min(3, Math.max(1, processors - 1));
}

const pool: Thread[] = [];
/** The worker each folder's repositories are on: always the same one, so a folder's calls stay in order. */
const placed = new Map<string, Thread>();
/** How many folders each worker has. */
const folders = new Map<Thread, number>();

/** The worker a folder's repositories go to: its own, else the one with fewest folders, started as it is first asked. */
function threadFor(dir: string): Thread {
  const had = placed.get(dir);
  if (had) return had;
  if (!pool.length) pool.push(threads.every);
  const size = poolSize();
  while (pool.length < size) pool.push(new Thread());
  const t = pool.reduce((a, b) => ((folders.get(b) ?? 0) < (folders.get(a) ?? 0) ? b : a));
  placed.set(dir, t);
  folders.set(t, (folders.get(t) ?? 0) + 1);
  return t;
}

const threads = { every: new Thread(), long: new Thread(() => (libgitLongOnly() ? LET_GO_MS : null)) };

/**
 * libgit2's thread started as the host starts, not at its first call, so that it is ready by then (0358: a host under
 * Bare waited some 60 ms for it, a second engine and the worker's bundle loaded; Node a little). Unheld, as when idle.
 * A build's entry starts it sooner still, before the host's code is evaluated (libgitEarly.ts).
 */
export function startLibgitThread(): void {
  if (libgitThreads()) threads.every.warm();
}
/** Repositories the host opened and no longer holds: closed on the threads too. */
const unheld = new FinalizationRegistry<{ h: number; thread: Thread }>(({ h, thread }) => {
  thread.close(h);
  threads.long.close(h);
});
/** The host's numbers for what it opens (a worker's own are from 2^30). */
let nextHandle = 1;

// —— A repository on libgit2's thread ——

/**
 * A repository whose calls are made on libgit2's thread (or, for the long ones, its second): as LibgitRepository is,
 * every method of Repository; `program`, the git program beside it where there is one, here.
 */
export class ThreadedRepository {
  private constructor(
    readonly dir: string,
    readonly handle: number,
    /** The git program beside libgit2, where this computer has it: what streams (serving git to git) goes to it here. */
    readonly program: GitProgram | null,
    /** Opened by the host (so the second thread can open it too), not made by a worker. */
    private readonly own: { env: Record<string, string> } | null,
    /** The worker its calls are made on: its folder's (threadFor), or the one that made it. */
    private readonly thread: Thread,
  ) {}

  /** Opened on `thread` too, where a call made there is given it (one folder's repository passed to another's). */
  openOn(thread: Thread): void {
    if (thread === this.thread) return;
    // What a worker made is that worker's alone, and its number may be another's on `thread`.
    if (!this.own) throw new Error('A repository made on one of libgit2’s threads cannot be given to another');
    thread.open({ t: 'open', h: this.handle, dir: this.dir, env: this.own.env, program: this.program !== null });
  }

  /** A repository at `dir`, on libgit2's threads. */
  static at(dir: string, env: Record<string, string>, program: GitProgram | null): Repository {
    const h = nextHandle++;
    const thread = threadFor(dir);
    thread.open({ t: 'open', h, dir, env, program: program !== null });
    const repo = new ThreadedRepository(dir, h, program, { env }, thread).proxy();
    // Let go of there once nothing here holds it: one never closed (most are not) was freed by the collector, in place.
    unheld.register(repo, { h, thread });
    return repo;
  }

  /** As the worker made it (a quarantine's repository, one for merging). */
  private static made(o: Opened, program: GitProgram | null, thread: Thread): Repository {
    return new ThreadedRepository(o.dir, o.__repo, o.program ? program : null, null, thread).proxy();
  }

  /** Every Repository method, made on a thread; what is here, here. */
  private proxy(): Repository {
    return new Proxy(this, {
      get: (target, key, receiver) => {
        const where = whereOf(key);
        if (where === null || where === 'here') return Reflect.get(target, key, receiver);
        return (...args: unknown[]) => target.call(key as keyof Repository, args);
      },
    }) as unknown as Repository;
  }

  /** Whether housekeeping was ever asked for here: else there is none to stop, and no thread started to say so. */
  private tidied = false;

  private call(method: keyof Repository, args: unknown[]): Promise<unknown> {
    if (method === 'tidy') this.tidied = true;
    if (method === 'stopTidying' && !this.tidied) return Promise.resolve();
    const long = WHERE[method] === 'long' && this.own !== null;
    if (long) threads.long.open({ t: 'open', h: this.handle, dir: this.dir, env: this.own!.env, program: this.program !== null });
    const thread = long ? threads.long : this.thread;
    const done = thread.call(this.handle, method, args, (v) => this.wrap(v, thread));
    // Packs housekeeping took away on the long calls' thread are let go of on the other too, which holds them open
    // till its next reopening, some 5,000 calls on (0613 L21).
    if (!long || (method !== 'tidy' && method !== 'dropVersions' && method !== 'keepOnly')) return done;
    // After letting versions go, whatever it says it dropped: a pack left without its index may have been taken away.
    return done.then(async (gone) => {
      if (gone || method === 'dropVersions' || method === 'keepOnly') await this.thread.call(this.handle, 'letGo', [], (v) => v).catch(() => undefined);
      return gone;
    });
  }

  /** A worker's repositories and quarantines, as the host's: every call of them made on the worker that made them. */
  private wrap(v: unknown, thread: Thread): unknown {
    if (v && typeof v === 'object' && '__repo' in v) return ThreadedRepository.made(v as Opened, this.program, thread);
    if (v && typeof v === 'object' && '__quarantine' in v) {
      const q = v as { __quarantine: number; repo: Opened };
      const h = q.__quarantine;
      return {
        repo: ThreadedRepository.made(q.repo, this.program, thread),
        ids: async () => (await thread.call(h, 'ids', [], (x) => x)) as string[],
        keep: async () => void (await thread.call(h, 'keep', [], (x) => x)),
        drop: async () => void (await thread.call(h, 'drop', [], (x) => x)),
      } satisfies Quarantine;
    }
    return v;
  }

  setAuthor(who: { name: string; email: string }): void {
    void this.call('setAuthor', [who]).catch(() => undefined);
    this.program?.setAuthor(who);
  }

  close(): void {
    this.thread.close(this.handle);
    // Only what the host opened is on both: a number a worker gave is another's on the other worker (1000 S5).
    if (this.own) threads.long.close(this.handle);
    this.program?.close();
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    if (!this.program) throw new NotHere('Serving git over HTTP');
    return this.program.serveHttp(env, o);
  }
}

// —— In place, the long calls on a thread (KURAA_GIT_THREAD=long) ——

/** Whether the thread for the long calls could not be had here: they are made in place from then on. */
let longFailed = false;

/**
 * A repository at `dir` in place, its long calls (a pack made, housekeeping, a zip) made on libgit2's second thread,
 * started for them and let go once idle (libgitLongOnly). A pack taken in and an unpack stay in place: theirs is a
 * quarantine's repository, made here, and they go a piece at a time. Where the thread cannot be had (a worker that does
 * not start: Bare on JavaScriptCore), in place, as the rest.
 */
export function longOnThread(repo: LibgitRepository, env: Record<string, string>): Repository {
  const h = nextHandle++;
  const opened = { t: 'open', h, dir: repo.dir, env, program: repo.program !== null } satisfies FromHost;
  const onThread = (key: PropertyKey) => whereOf(key) === 'long' && key !== 'quarantine' && key !== 'takePack' && key !== 'unpack';
  let tidied = false;
  const wrapped = new Proxy(repo, {
    get: (target, key, receiver) => {
      if (key === 'close') return () => (threads.long.close(h), target.close());
      if (typeof key !== 'string' || !onThread(key)) return Reflect.get(target, key, receiver);
      const here = (Reflect.get(target, key, receiver) as (...a: unknown[]) => Promise<unknown>).bind(target);
      return async (...args: unknown[]) => {
        if (key === 'tidy') tidied = true;
        if (longFailed || (key === 'stopTidying' && !tidied)) return here(...args);
        try {
          threads.long.open(opened);
          const done = await threads.long.call(h, key, args, (v) => v);
          // Packs housekeeping took away there, let go of here too (0613 L21); and those written again without what
          // was let go of (0756).
          if ((key === 'tidy' || key === 'dropVersions' || key === 'keepOnly') && done) await target.letGo();
          return done;
        } catch (e) {
          // libgit2's failure, said by the worker, is the call's; the worker's own (it did not start, or stopped) is
          // the thread's: made here, then and from then on.
          if ((e as { [SAID]?: true })[SAID]) throw e;
          longFailed = true;
          return here(...args);
        }
      };
    },
  }) as unknown as Repository;
  unheld.register(wrapped, { h, thread: threads.long });
  return wrapped;
}
