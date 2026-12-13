// One Kuraa on this computer keeps a thing in step with a device at a time (0581). The desktop app, a `pnpm dev`, a
// server: each that holds the person's pairing and the same workspace (or the same link) would otherwise ask the
// device's cloud the same things on its own clock, twice as often, and reMarkable's cloud refused them both (429).
//
// What is kept in step (a workspace's linked notebooks and folders, a PDF link's document on the tablet) is a scope,
// held by one process at a time in a file of its own in Devices' folder of this computer's cache (`ctx.cacheDir()`:
// the same for every Kuraa of this computer's person; a server device has its own). The holder renews it at each of its
// rounds; another takes it over once the holder has stopped (its process gone), let it go (`release`, as it closes) or
// not renewed it for a while (LEASE_MS). Only the clock's rounds ask: what the person asks for (Keep now, the Devices
// view) is done by whichever Kuraa they ask, as before. Where the file cannot be read or written, each keeps on its own.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** How long a holder that does not renew keeps a scope. Rounds come every minute or two, resting at most fifteen. */
export const LEASE_MS = 20 * 60_000;

/** Whether this process keeps scopes in step, each held by one process on this computer at a time. */
export interface Keepers {
  /**
   * Whether this process keeps `scope` in step now: true where it holds it, or takes it (no holder, or one stopped
   * or lapsed); renewed then. False while another process holds it.
   */
  mine(scope: string): boolean;
  /** The scopes this process holds, let go (as it closes): another takes them at its next round. */
  release(): void;
}

interface Held {
  pid: number;
  at: number;
}

export interface KeepersOptions {
  leaseMs?: number;
  now?: () => number;
  pid?: number;
  /** Whether a process is running (a test's own, else `process.kill(pid, 0)`). */
  alive?: (pid: number) => boolean;
}

/** Whether process `pid` runs: one of another user's (EPERM) does. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Scopes held in files in `dir` (made as first needed), one each, named by the scope's hash. */
export function computerKeepers(dir: string, o: KeepersOptions = {}): Keepers {
  const leaseMs = o.leaseMs ?? LEASE_MS;
  const now = o.now ?? Date.now;
  const pid = o.pid ?? process.pid;
  const alive = o.alive ?? running;
  /** The files of the scopes this process holds, and when it last renewed each. */
  const mineAt = new Map<string, number>();
  const fileOf = (scope: string) => join(dir, `${createHash('sha256').update(scope).digest('hex').slice(0, 24)}.json`);
  const read = (file: string): Held | null => {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8')) as Partial<Held>;
      return typeof j.pid === 'number' && typeof j.at === 'number' ? { pid: j.pid, at: j.at } : null;
    } catch {
      return null;
    }
  };
  const write = (file: string, h: Held) => {
    mkdirSync(dir, { recursive: true });
    const tmp = `${file}.${pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(h), { mode: 0o600 });
    renameSync(tmp, file);
  };
  return {
    mine(scope) {
      const file = fileOf(scope);
      try {
        const t = now();
        const held = read(file);
        if (held && held.pid !== pid && alive(held.pid) && t - held.at < leaseMs) {
          mineAt.delete(file);
          return false;
        }
        // Renewed now and then, not at every round: a quarter of the lease.
        if (held?.pid === pid && t - held.at < leaseMs / 4) return true;
        write(file, { pid, at: t });
        // Two taking it at once: the last one's rename stands, and the other sees it is not its own.
        const won = read(file)?.pid === pid;
        if (won) mineAt.set(file, t);
        return won;
      } catch {
        // Nothing kept here: kept in step by this process, as each did before.
        return true;
      }
    },
    release() {
      for (const file of mineAt.keys()) {
        try {
          if (read(file)?.pid === pid) rmSync(file, { force: true });
        } catch { /* lapses on its own */ }
      }
      mineAt.clear();
    },
  };
}

/** Every scope this process's: for a host that keeps nothing shared (a test's, or no cache folder). */
export const ALWAYS_KEEPER: Keepers = { mine: () => true, release: () => undefined };
