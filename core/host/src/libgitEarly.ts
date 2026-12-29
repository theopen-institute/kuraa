// libgit2's thread (0266) started before the host's code is evaluated (0358): a build's entry imports this first
// (`@kuraa-writer/host/early`), so that the worker's engine and its bundle load while the host's code does, not after, when
// its first call would wait for them (some 60 ms under Bare). repositoryThreaded.ts takes the worker at that call.
// Only where a build names the worker (KURAA_GIT_WORKER); this module imports nothing of the host's, so that it runs
// at once.
import { Worker } from 'node:worker_threads';

/** When the first of the host's code ran (1091): what comes before is the engine's start and the reading of its bundle. */
export const codeBegan = Date.now();

/** What a worker of libgit2's is started with, early or not. */
export function libgitWorkerData(): { env: Record<string, string> } {
  return { env: { KURAA_GIT_NATIVE: process.env.KURAA_GIT_NATIVE ?? '' } };
}

let early: { where: string; worker: Worker; failed: boolean } | null = null;

/** The worker started early for `where`, if one was and it has not failed: given once. */
export function takeEarlyWorker(where: string | URL | null): Worker | null {
  const e = early;
  early = null;
  if (!e || e.failed || String(where) !== e.where) {
    if (e && !e.failed) void e.worker.terminate();
    return null;
  }
  return e.worker;
}

const where = process.env.KURAA_GIT_WORKER;
// Not where libgit2 is in place (0), nor where its long calls alone are on a thread, started for them (long).
if (where && process.env.KURAA_GIT_THREAD !== '0' && process.env.KURAA_GIT_THREAD !== 'long') {
  try {
    const worker = new Worker(where, { workerData: libgitWorkerData() });
    const e = { where, worker, failed: false };
    // A worker that failed before it was taken is not taken: the first call starts another, and says why if it fails.
    worker.on('error', () => (e.failed = true));
    worker.on('exit', () => (e.failed = true));
    // Never what keeps the process going, until a call is out.
    (worker as { unref?: () => void }).unref?.();
    early = e;
  } catch {
    // Started at the first call instead.
  }
}
