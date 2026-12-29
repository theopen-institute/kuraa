// libgit2 on a thread of its own (0266): the worker's side. It holds each repository the host opened (LibgitRepository,
// with the git program beside it where there is one, as repositoryAt makes it), and what they make (a quarantine, a
// repository for merging), each by a number the host's side knows it by; it answers each call made of one, in the
// order the calls come. Under Node a worker_threads worker; under Bare, bare-worker (the same names, mapped).
import { format } from 'node:util';
import { parentPort, workerData } from 'node:worker_threads';
import { libgit, libgitError } from '@kuraa-writer/git-native';
import { LibgitRepository } from './repositoryLibgit.js';
import { GitProgram } from './gitProgram.js';
import { NotHere, type Quarantine, type Repository } from './repository.js';
import type { FromHost, ToHost, Opened, WireError } from './repositoryThreaded.js';
import { carried } from './wire.js';

const port = parentPort!;
// What the host's process has set for libgit2 (where its module is), where this thread has no environment of its own.
for (const [k, v] of Object.entries((workerData as { env?: Record<string, string> } | null)?.env ?? {})) process.env[k] ??= v;
const lg = libgit();

/** Each object the host may call, by its number: repositories, and quarantines. */
const objects = new Map<number, Repository | Quarantine>();
/**
 * The next number of an object made here (the host numbers what it opens below 2^30; these, from there): a worker started
 * again told where the last left off ('numbers'), so that a handle from before names nothing here (1000 B10).
 */
let made = 2 ** 30;
/** Streams the host is sending (takePack's), each a queue of what came and a wait for more. */
const streams = new Map<number, { chunks: Uint8Array[]; ended: boolean; failed?: Error; wake: (() => void) | null }>();

const send = (m: ToHost) => port.postMessage(m);
// What is said here, said by the host (1093): its console is the one the device's log keeps.
for (const level of ['log', 'info', 'warn', 'error'] as const) console[level] = (...args: unknown[]) => send({ t: 'said', level, text: format(...args) });
/** Callbacks called on the host's thread, waiting for what they give. */
const replies = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
let nextReply = 1;

function wireError(e: unknown): WireError {
  const err = e instanceof Error ? e : new Error(String(e));
  return { name: err.name, message: err.message, code: (err as NodeJS.ErrnoException).code, notHere: err instanceof NotHere };
}

/** An object made here, given a number, and said to the host as what it is. */
function register(value: unknown): unknown {
  if (value instanceof LibgitRepository) {
    // One number for one repository, however often it is given (one for merging is kept, and given again).
    let h = numbered.get(value);
    if (h === undefined) {
      h = made++;
      numbered.set(value, h);
      objects.set(h, value);
    }
    return { __repo: h, dir: value.dir, program: value.program !== null } satisfies Opened;
  }
  if (value && typeof value === 'object' && 'repo' in value && 'keep' in value && 'drop' in value) {
    const q = value as Quarantine;
    const h = made++;
    objects.set(h, q);
    const repo = register(q.repo) as Opened;
    quarantined.set(h, repo.__repo);
    return { __quarantine: h, repo };
  }
  return value;
}

/** The number of each repository made here. */
const numbered = new WeakMap<object, number>();
/** Each quarantine's repository's number: both let go of once it is dropped. */
const quarantined = new Map<number, number>();

/** A quarantine dropped: it and its repository let go of, the repository closed (its folder is gone). */
function done(h: number): void {
  const repo = quarantined.get(h);
  quarantined.delete(h);
  objects.delete(h);
  if (repo === undefined) return;
  const r = objects.get(repo);
  objects.delete(repo);
  if (r && 'close' in r) r.close();
}

/** What the host sent, made what the call takes: its callbacks, its streams, and objects of here by their numbers. */
function revive(v: unknown, call: number): unknown {
  if (Array.isArray(v)) return v.map((x) => revive(x, call));
  // Bytes, Buffers again (a message gives them as Uint8Array; libgit2's binding takes Buffers alone).
  if (v instanceof Uint8Array) return Buffer.isBuffer(v) ? v : Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, revive(x, call)]));
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v) || v instanceof Date) return v;
  const o = v as Record<string, unknown>;
  // A callback: called there, on the host's thread; what it gives (a commit's signature) comes back.
  if (typeof o.__fn === 'number') {
    return (...args: unknown[]) =>
      new Promise((resolve, reject) => {
        const reply = nextReply++;
        replies.set(reply, { resolve, reject });
        send({ t: 'cb', call, fn: o.__fn as number, args, reply });
      });
  }
  if (typeof o.__ref === 'number') return objects.get(o.__ref);
  if (typeof o.__stream === 'number') return incoming(o.__stream);
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, revive(x, call)]));
}

/** A stream the host sends, piece by piece: each asked for as the last is taken (one in flight). */
async function* incoming(s: number): AsyncGenerator<Uint8Array> {
  const st: { chunks: Uint8Array[]; ended: boolean; failed?: Error; wake: (() => void) | null } = { chunks: [], ended: false, wake: null };
  streams.set(s, st);
  try {
    for (;;) {
      if (!st.chunks.length && !st.ended) {
        send({ t: 'pull', stream: s });
        await new Promise<void>((r) => (st.wake = r));
      }
      const c = st.chunks.shift();
      if (c) yield c;
      // Failed on the host's side: thrown here, its cause said, never taken as the stream's end (1000 B10).
      else if (st.failed) throw st.failed;
      else if (st.ended) return;
    }
  } finally {
    streams.delete(s);
  }
}

function open(h: number, dir: string, env: Record<string, string>, program: boolean): void {
  if (!lg) throw new Error(`libgit2 is not here, on its thread: ${libgitError()}`);
  // Opened again (the thread started again): the one before closed, never left open beside it.
  const before = objects.get(h);
  if (before && 'close' in before) before.close();
  objects.set(h, new LibgitRepository(lg, dir, env, program ? GitProgram.at(dir, env) : null));
}

port.on('message', (m: FromHost) => {
  switch (m.t) {
    case 'numbers':
      made = Math.max(made, m.from);
      return;
    case 'open':
      try {
        open(m.h, m.dir, m.env, m.program);
      } catch {
        // Said at the first call of it, where there is someone to tell.
      }
      return;
    case 'close': {
      const o = objects.get(m.h);
      objects.delete(m.h);
      if (o && 'close' in o) o.close();
      return;
    }
    case 'reply':
    case 'replyFail': {
      const r = replies.get(m.reply);
      replies.delete(m.reply);
      if (m.t === 'reply') r?.resolve(revive(m.value, 0));
      else r?.reject(Object.assign(new Error(m.error.message), { name: m.error.name, code: m.error.code }));
      return;
    }
    case 'chunk':
    case 'end':
    case 'streamFail': {
      const st = streams.get(m.stream);
      if (!st) return;
      if (m.t === 'chunk') st.chunks.push(m.value);
      else if (m.t === 'streamFail') st.failed = Object.assign(new Error(m.error.message), { name: m.error.name, code: m.error.code });
      else st.ended = true;
      const wake = st.wake;
      st.wake = null;
      wake?.();
      return;
    }
    case 'call': {
      const target = objects.get(m.h) as unknown as Record<string, (...a: unknown[]) => unknown> | undefined;
      void (async () => {
        try {
          if (!target) throw new Error(lg ? `No repository ${m.h} on libgit2's thread` : `libgit2 is not here, on its thread: ${libgitError()}`);
          const fn = target[m.method];
          if (typeof fn !== 'function') throw new Error(`A repository has no ${m.method}`);
          const args = (m.json !== undefined ? JSON.parse(m.json) : m.args) as unknown[];
          const value = await fn.apply(target, args.map((a) => revive(a, m.id)));
          // Dropped (as every quarantine is, last, kept or not): let go of.
          if (quarantined.has(m.h) && m.method === 'drop') done(m.h);
          // As it is, or as JSON where that carries it quicker (wire.ts).
          send({ t: 'done', id: m.id, ...carried(register(value)) });
        } catch (e) {
          send({ t: 'fail', id: m.id, error: wireError(e) });
        }
      })();
      return;
    }
  }
});
