// An engine's packages for this workspace (0045, 0136): Runner's packages (0831 R10b). Listed, installed and removed
// (the Packages panel, install.packages() in a chunk), restored as a session opens, and those a session used from the
// environment recorded: one operation at a time per workspace, each committing what it changed, crediting who asked.
import type { Engine, PackageContext, PackageInfo, PackageResult } from '@kuraa-writer/run-kit';
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import { runsMessage } from './run-messages.js';
import type { RunEnvironment, RunOptions } from './run-environment.js';

/** The most packages remembered as already passed on to be recorded as used from the environment (0136). */
const MAX_RECORDED = 10_000;

export class RunPackages {
  private installs: Promise<unknown> = Promise.resolve();
  private recorded = new Set<string>();

  constructor(private readonly environment: RunEnvironment, private readonly o: {
    options: RunOptions | undefined;
    /** To everyone with any document of the workspace open. */
    broadcastAll: (message: RoomMessage) => void;
    /** Commit workspace files an engine changed (its package manifest), crediting `by`: an engine's before kuraa.run.engines 1.2. */
    commit: (paths: string[], message: string, by: PresenceUser | null) => Promise<void>;
    /** Write a workspace file (an engine's package manifest) and commit it, crediting `by`, in the host's turn (1000 R3). */
    write: (path: string, text: string, message: string, by: PresenceUser | null) => Promise<void>;
    log: (m: string) => void;
  }) {}

  /** What a package manager works with, for this workspace, crediting `by`. */
  private async packageContext(engine: Engine, by: PresenceUser | null): Promise<PackageContext> {
    await this.environment.available();
    return {
      ...this.environment.context(engine, await this.environment.config()),
      log: (m) => this.o.log(`${engine.id} packages: ${m}`),
      commit: (paths, message) => this.o.commit(paths, message, by),
      write: (path, text, message) => this.o.write(path, text, message, by),
    };
  }

  /** One package operation at a time per workspace. */
  private queueInstall<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.installs.then(fn, fn);
    this.installs = run.catch(() => undefined);
    return run;
  }

  private packagesOf(engineId: string): Engine & { packages: NonNullable<Engine['packages']> } {
    const engine = this.environment.engines.find((e) => e.id === engineId);
    if (!engine?.packages) throw new Error(`No engine here manages ${engineId} packages.`);
    return engine as Engine & { packages: NonNullable<Engine['packages']> };
  }

  async listPackages(engineId: string): Promise<PackageInfo[]> {
    const engine = this.packagesOf(engineId);
    return engine.packages.list(await this.packageContext(engine, null));
  }

  async installPackages(engineId: string, refs: string[], by: PresenceUser | null): Promise<PackageResult> {
    if (!this.o.options?.allowInstalls) return { ok: false, message: 'Installing packages is off. Turn it on in Settings › Components › Running code.', log: '', restart: false };
    const engine = this.packagesOf(engineId);
    const result = await this.queueInstall(async () => engine.packages.install(await this.packageContext(engine, by), refs));
    this.o.broadcastAll(runsMessage(null, { type: 'packages', engine: engine.id, message: result.message }));
    return result;
  }

  async removePackages(engineId: string, names: string[], by: PresenceUser | null): Promise<PackageResult> {
    if (!this.o.options?.allowInstalls) return { ok: false, message: 'Changing packages is off. Turn it on in Settings › Components › Running code.', log: '', restart: false };
    const engine = this.packagesOf(engineId);
    const result = await this.queueInstall(async () => engine.packages.remove(await this.packageContext(engine, by), names));
    this.o.broadcastAll(runsMessage(null, { type: 'packages', engine: engine.id, message: result.message }));
    return result;
  }

  /** Install what the workspace's manifest lists (a fresh clone, or another machine), as a session opens, in turn. */
  restore(engine: Engine, pkgs: NonNullable<Engine['packages']>, status: (m: string) => void): Promise<PackageResult | null> {
    return this.queueInstall(async () => {
      const pctx = await this.packageContext(engine, null);
      return pkgs.restore({ ...pctx, status });
    });
  }

  /** Record packages a session used from the environment (0136), those not already passed on, crediting `by`. */
  recordUsed(engine: Engine, used: { name: string; version: string }[], by: PresenceUser | null): void {
    const fresh = used.filter((p) => !this.recorded.has(`${engine.id}:${p.name}@${p.version}`));
    if (!fresh.length || !engine.packages) return;
    for (const p of fresh) this.recorded.add(`${engine.id}:${p.name}@${p.version}`);
    // A process can name packages without end: the oldest are forgotten (and, named again, asked again: recording twice changes nothing).
    for (const key of this.recorded) {
      if (this.recorded.size <= MAX_RECORDED) break;
      this.recorded.delete(key);
    }
    void this.queueInstall(async () => engine.packages!.recordUsed(await this.packageContext(engine, by), fresh))
      .catch((e: Error) => this.o.log(`could not record packages: ${e.message}`));
  }
}
