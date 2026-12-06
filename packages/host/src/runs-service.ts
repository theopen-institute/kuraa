// The core's `runs` service (0318, run-kit's RunsService): this device's runs, for the component that shares them
// with the workspace's other devices (the code component), and what it shares shown with them (runsOf, pendingOf,
// clearRuns). Features open before the runner is made: what they ask to be told waits here for it.
import type { RunRecord, RunsService, SharedRuns } from '@kuraa-writer/run-kit';
import type { RoomMessage } from '@kuraa-writer/session/server';
import type { Runner } from './runner.js';

export interface HostRunsDeps {
  /** The host's runner, once made. */
  runner: () => Runner | undefined;
  /** The space a path is kept in, or null (0066). */
  spaceOf: (path: string) => string | null;
  /** Tell everyone with a document open. */
  broadcastPath: (path: string, message: RoomMessage) => void;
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
        for (const run of added) this.d.broadcastPath(path, { type: 'run', run });
        if (removed.length) this.d.broadcastPath(path, { type: 'runs-removed', path, ids: removed });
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
