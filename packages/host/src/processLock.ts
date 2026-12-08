// A lock file held by one process on a computer: your settings' store (0205) and a server's folder (0099, 0121). It
// names its holder's process and when the computer started, so that one left by a process before a restart of the
// computer, whose number another may have now, is not held (0121). Both runtimes have what it asks: a process's number
// and whether one runs, and how long the computer has been up (Bare's os and process have both).
//
// Not proper-lockfile: its lock is held by touching it every few seconds, and one not touched within its limit is
// taken; a laptop asleep, or a phone's app put away, would lose it on waking. And it takes a stale one away and makes
// its own in two steps, so two taking over at once can each take the other's away (the race takeLock closes).
import { link, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { uptime } from 'node:os';
import { randomBytes } from './crypto.js';

/** When this computer started, in ms since 1970 (to a second or so: it is said by its uptime). */
export function bootedAt(): number {
  return Math.round((Date.now() - uptime() * 1000) / 1000) * 1000;
}

/** Whether a process is running (one that has gone: no). */
export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** How far apart two readings of when the computer started may be and be the same start (uptime drifts a little). */
const SAME_BOOT_MS = 120_000;

/**
 * The process a lock's text names, where it holds it still: another process, running, since this computer last
 * started. Else 0. A lock with no start in it (one written before 0121, or by your settings' store before 0492) is
 * taken to be of this start.
 */
export function lockHolder(text: string): number {
  const [pidText, bootText] = text.trim().split(/\s+/);
  const pid = Number(pidText);
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return 0;
  if (bootText && Math.abs(Number(bootText) - bootedAt()) >= SAME_BOOT_MS) return 0;
  return processAlive(pid) ? pid : 0;
}

/** What this process writes in a lock it holds: its number, and when the computer started. */
export function lockText(): string {
  return `${process.pid} ${bootedAt()}\n`;
}

/**
 * Hold `file` for this process, unless another holds it still (lockHolder). Either how to let it go (the file taken
 * away only while it is still this process's), or the process that holds it.
 */
export async function lockForProcess(file: string, o: { mode?: number } = {}): Promise<{ release: () => Promise<void> } | { heldBy: number }> {
  let heldBy = 0;
  const took = await takeLock(file, lockText(), (text) => (heldBy = lockHolder(text)) !== 0, o);
  if (!took) return { heldBy };
  return {
    release: async () => {
      const text = await readFile(file, 'utf8').catch(() => '');
      if (Number(text.trim().split(/\s+/)[0]) === process.pid) await rm(file, { force: true });
    },
  };
}

/**
 * Take a lock file, naming `me` in it, unless one is there whose holder is `held` still (0205). Made whole or not at
 * all: written aside, then linked to its name, which fails where one is there, so no one reads one half made. One left
 * by a holder gone is taken away only as it was read: moved aside, which one process alone does, and put back if what
 * was moved is another's made since, so that two taking it over at once never each take the other's new one away and
 * both hold it. Whether it is held now.
 */
export async function takeLock(file: string, me: string, held: (text: string) => boolean, o: { mode?: number } = {}): Promise<boolean> {
  for (let tries = 0; tries < 50; tries++) {
    if (await placeLock(file, me, o.mode)) return true;
    const seen = await readFile(file, 'utf8').catch(() => null);
    // Let go of meanwhile: tried again.
    if (seen === null) continue;
    if (held(seen)) return false;
    // A lock left by one gone is taken away only by whoever holds the takeover, and only if it is still the one seen:
    // moving away a lock not known to be stale (another's, placed a moment ago) would let a third place its own
    // meanwhile, and two hold it.
    const takeover = `${file}.takeover`;
    if (!(await placeLock(takeover, me, o.mode))) {
      const since = await stat(takeover).then((st) => Date.now() - st.mtimeMs, () => 0);
      // One that took over and is gone itself leaves it: let go of once it is plainly old.
      if (since > TAKEOVER_MS) await rm(takeover, { force: true });
      else await new Promise((r) => setTimeout(r, 5 + Math.random() * 20));
      continue;
    }
    try {
      if ((await readFile(file, 'utf8').catch(() => null)) === seen) await rm(file, { force: true });
    } finally {
      await rm(takeover, { force: true });
    }
  }
  return false;
}

/** How old a takeover of a stale lock is let be before it is taken to be left by one gone (taking over takes ms). */
const TAKEOVER_MS = 10_000;

/** A lock file made, holding `text`, only if there is none: whether it was. */
async function placeLock(file: string, text: string, mode?: number): Promise<boolean> {
  const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  const options = mode === undefined ? {} : { mode };
  await writeFile(tmp, text, options);
  try {
    await link(tmp, file);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') return false;
    // A disk that keeps no links (some shared or removable ones): made only if there is none, written at once.
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    return writeFile(file, text, { ...options, flag: 'wx' }).then(() => true, (err: NodeJS.ErrnoException) => {
      if (err.code === 'EEXIST') return false;
      throw err;
    });
  } finally {
    await rm(tmp, { force: true });
  }
}
