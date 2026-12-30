// libgit2's threads (0266, 0739) started before the host's code is evaluated (0358): a build's entry imports this first
// (`@kuraa-writer/host/early`), so that each worker's engine and its bundle load while the host's code does, not after, when
// its first call would wait for them (on an iPhone some 190 ms each, one after the other: 1097). repositoryThreaded.ts
// takes one as each of its threads is first asked.
// Only where a build names the worker (KURAA_GIT_WORKER); this module imports nothing of the host's, so that it runs
// at once.
import * as os from 'node:os';
import { Worker } from 'node:worker_threads';

/** When the first of the host's code ran (1094): what comes before is the engine's start and the reading of its bundle. */
export const codeBegan = Date.now();

/** What a worker of libgit2's is started with, early or not. */
export function libgitWorkerData(): { env: Record<string, string> } {
  return { env: { KURAA_GIT_NATIVE: process.env.KURAA_GIT_NATIVE ?? '' } };
}

/**
 * How many workers every call is shared out among (KURAA_GIT_THREADS, else one fewer than the processors there are, at
 * most three, at least one): each a second engine with libgit2 in it, so few.
 */
export function libgitPoolSize(): number {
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

const early: { where: string; worker: Worker; failed: boolean }[] = [];

/** A worker started early for `where`, if one is left that has not failed: each given once. */
export function takeEarlyWorker(where: string | URL | null): Worker | null {
  for (let e = early.shift(); e; e = early.shift()) {
    if (e.failed) continue;
    if (String(where) === e.where) return e.worker;
    void e.worker.terminate();
  }
  return null;
}

const where = process.env.KURAA_GIT_WORKER;
// Not where libgit2 is in place (0), nor where its long calls alone are on a thread, started for them (long).
if (where && process.env.KURAA_GIT_THREAD !== '0' && process.env.KURAA_GIT_THREAD !== 'long') {
  try {
    // All of them (1097): a person's settings are a folder too, so with two workspaces each has one.
    for (let n = libgitPoolSize(); n > 0; n--) {
      const worker = new Worker(where, { workerData: libgitWorkerData() });
      const e = { where, worker, failed: false };
      // A worker that failed before it was taken is not taken: the first call starts another, and says why if it fails.
      worker.on('error', () => (e.failed = true));
      worker.on('exit', () => (e.failed = true));
      // Never what keeps the process going, until a call is out.
      (worker as { unref?: () => void }).unref?.();
      early.push(e);
    }
  } catch {
    // Started at the first call instead.
  }
}
