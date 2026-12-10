// The core's `runs` service (0318, run-kit's RunsService): this device's runs, for the component that shares them
// with the workspace's other devices (the code component), and what it shares shown with them (runsOf, pendingOf,
// clear), told to the pages in the run broker's words (run-messages.ts, 0627). Features open before the runner is
// made: what they ask to be told waits here for it.
import type { ChunkRef, RunRecord, RunsService, SharedRuns } from '@kuraa-writer/run-kit';
import type { RoomMessage } from '@kuraa-writer/session/server';
import { runsMessage } from './run-messages.js';
import type { Runner } from './runner.js';

export interface HostRunsDeps {
  /** The host's runner, once made. */
  runner: () => Runner | undefined;
  /** The space a path is kept in, or null (0066). */
  spaceOf: (path: string) => string | null;
  /** Tell everyone with a document open. */
  broadcastPath: (path: string, message: RoomMessage) => void;
  /** Runs of a document waiting here for another device that is offline (0368, step 5). */
  waiting: (path: string) => Promise<RunRecord[]>;
  log: (m: string) => void;
}

export class HostRuns {
  /** Other devices' runs, as the component sharing them has them; null while none does. */
  shared: SharedRuns | null = null;
  private readonly onRun = new Set<(run: RunRecord) => void>();
  private readonly onCache = new Set<() => void>();
  private stops: (() => void)[] = [];

  constructor(private readonly d: HostRunsDeps) {}

  /** The runner is made: what it does told to those listening. */
  attach(runner: Runner): void {
    for (const stop of this.stops.splice(0)) stop();
    this.stops.push(
      runner.onRun((run) => this.tell(this.onRun, run)),
      runner.onCacheChanged(() => this.tell(this.onCache)),
    );
  }

  /**
   * A document's runs as people see them: the latest of each chunk run here,
   * and those the workspace's other devices published (0058), as the component
   * sharing them has them (0319), less those cleared anywhere.
   */
  async runsOf(path: string): Promise<RunRecord[]> {
    const shared = this.shared;
    const hidden = shared ? await shared.hidden() : new Set<string>();
    const own = ((await this.d.runner()?.outputs(path)) ?? []).filter((r) => !hidden.has(r.id));
    return shared ? [...own, ...(await shared.runs(path))] : own;
  }

  /** Runs of a document waiting or under way: this device's, and other devices' as they tell (0062), and those waiting here for another. */
  async pendingOf(path: string): Promise<RunRecord[]> {
    const waiting = await this.d.waiting(path);
    return [...(this.d.runner()?.pending(path) ?? []), ...((await this.shared?.pending(path)) ?? []), ...waiting];
  }

  /** Clear one chunk's outputs, or all of a document's: this device's, and those other devices published (for every device). */
  async clear(path: string, chunk?: ChunkRef): Promise<void> {
    const own = (await this.d.runner()?.clear(path, chunk)) ?? [];
    // The other devices connected stop showing this device's at once (0062); the rest, once it publishes.
    this.shared?.cleared(own);
    const ids = [...own, ...((await this.shared?.hide(path, chunk)) ?? [])];
    if (ids.length) this.d.broadcastPath(path, runsMessage(path, { type: 'runs-removed', path, ids }));
  }

  private tell<A extends unknown[]>(fns: Set<(...a: A) => void>, ...a: A): void {
    for (const fn of [...fns]) {
      try {
        fn(...a);
      } catch (e) {
        this.d.log(`runs: a component failed on what it was told: ${(e as Error).message}`);
      }
    }
  }

  service(): RunsService {
    const listen = <F>(set: Set<F>, fn: F) => {
      set.add(fn);
      return () => void set.delete(fn);
    };
    return {
      // Not a space's documents' (0066): what is shared goes to every device of the workspace. Their runs stay here.
      cached: async () => {
        const runner = this.d.runner();
        return runner ? (await runner.cached()).filter((c) => !this.d.spaceOf(c.path)) : [];
      },
      pending: (path) => this.d.runner()?.pending(path) ?? [],
      forget: async (ids) => (await this.d.runner()?.forgetRuns(new Set(ids))) ?? [],
      onCacheChanged: (fn) => listen(this.onCache, fn),
      onRun: (fn) => listen(this.onRun, fn),
      changed: (path, added, removed) => {
        for (const run of added) this.d.broadcastPath(path, runsMessage(path, { type: 'run', run }));
        if (removed.length) this.d.broadcastPath(path, runsMessage(path, { type: 'runs-removed', path, ids: removed }));
      },
      share: (shared) => {
        this.shared = shared;
        return () => {
          if (this.shared === shared) this.shared = null;
        };
      },
    };
  }
}
