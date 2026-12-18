// The kits built and packed by one test file at a time. Two tests build them as they would be published
// (component-test's outside.test.ts, the host's outside-component.test.ts): a build empties a kit's dist first, so one
// packing while the other builds packed kits with no declarations (0.28.1's candidate, once 0684 put both in one job).
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LOCK = join(import.meta.dirname, '../..', 'node_modules', '.kuraa-kits-build.lock');
/** A lock older than this was left by a run that died holding it. */
const STALE_MS = 15 * 60_000;
const nap = new Int32Array(new SharedArrayBuffer(4));

/** Runs `work` (building and packing kits) while no other test file does. */
export function withKitsBuilt<T>(work: () => T): T {
  for (;;) {
    try {
      mkdirSync(LOCK);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > STALE_MS) rmSync(LOCK, { recursive: true, force: true });
      } catch {
        // Let go of between the two: tried again.
      }
      Atomics.wait(nap, 0, 0, 250);
    }
  }
  try {
    return work();
  } finally {
    rmSync(LOCK, { recursive: true, force: true });
  }
}
