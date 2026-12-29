// A lock file held by one process on a computer: your settings' store (0205), a server's folder (0099, 0121), and a
// workspace's folder, by the hosts of one process (0613 L8: holdFolder). It
// names its holder's process and when the computer started, so that one left by a process before a restart of the
// computer, whose number another may have now, is not held (0121). Both runtimes have what it asks: a process's number
// and whether one runs, and how long the computer has been up (Bare's os and process have both).
//
// Not proper-lockfile: its lock is held by touching it every few seconds, and one not touched within its limit is
// taken; a laptop asleep, or a phone's app put away, would lose it on waking. And it takes a stale one away and makes
// its own in two steps, so two taking over at once can each take the other's away (the race takeLock closes).
import { readFileSync } from 'node:fs';
import { link, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { uptime } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { runProgramSync } from './programs.js';
import { stateDirIn } from './base/stateFolder.js';

/** When this computer started, in ms since 1970 (to a second or so: it is said by its uptime). */
export function bootedAt(): number {
  return Math.round((Date.now() - uptime() * 1000) / 1000) * 1000;
}

let theBoot: string | null | undefined;

/**
 * This start of the computer, as its kernel names it, where it does (0832): Linux's and Android's boot_id, macOS's
 * boot session. Unlike bootedAt, the same however the clock is set meanwhile. Null where there is none to read
 * (Windows, a phone's app): there the start's time alone says.
 */
export function bootId(): string | null {
  if (theBoot !== undefined) return theBoot;
  theBoot = null;
  try {
    if (process.platform === 'linux' || process.platform === 'android') theBoot = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() || null;
    else if (process.platform === 'darwin') theBoot = runProgramSync('sysctl', ['-n', 'kern.bootsessionuuid'], { timeout: 2000 }).trim() || null;
    // eslint-disable-next-line kuraa/read-not-absent -- none read: the start's time alone says, as before
  } catch {
    // None to read: the start's time says, as it did.
  }
  if (theBoot && !/^[\w-]+$/.test(theBoot)) theBoot = null;
  return theBoot;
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
 * started. Else 0: a lock with no start in it was written by a Kuraa long gone (before 0121, or your settings' store
 * before 0497). The start told by the kernel's name for it where the lock and this computer both have one (0832): a
 * clock set an hour on meanwhile (by hand, or set right at last) never makes a running holder's lock look left from a
 * start before; by when it began, as before, where either has none.
 */
export function lockHolder(text: string): number {
  const [pidText, bootText, bootName] = text.trim().split(/\s+/).filter((t) => !t.startsWith(AS));
  const pid = Number(pidText);
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return 0;
  const here = bootId();
  if (bootName && here) {
    if (bootName !== here) return 0;
  } else if (!bootText || Math.abs(Number(bootText) - bootedAt()) >= SAME_BOOT_MS) return 0;
  return processAlive(pid) ? pid : 0;
}

/**
 * Whether a lock's text was written under another start of this computer than this one: its holder did not let go of
 * it, and the computer has started since (as lockHolder tells the start: by the kernel's name where both have one,
 * else by when it began).
 */
export function fromAnotherStart(text: string): boolean {
  const [pidText, bootText, bootName] = text.trim().split(/\s+/).filter((t) => !t.startsWith(AS));
  if (!Number.isInteger(Number(pidText)) || !bootText) return false;
  const here = bootId();
  if (bootName && here) return bootName !== here;
  return Number.isFinite(Number(bootText)) && Math.abs(Number(bootText) - bootedAt()) >= SAME_BOOT_MS;
}

/**
 * Whether the computer went down, or was started again, with this workspace's folder held (1081): the lock of the Kuraa
 * that last held it is there still, from another start of the computer. Asked before the folder is held (holdFolder).
 * A Kuraa that was only killed, as a phone's is whenever its system wants the room, left its lock under this start:
 * what it had written, the system kept.
 */
export async function heldAcrossRestart(gitDir: string): Promise<boolean> {
  // eslint-disable-next-line kuraa/read-not-absent -- most often none is there
  const text = await readFile(join(stateDirIn(gitDir), 'host.lock'), 'utf8').catch(() => '');
  return !!text && fromAnotherStart(text);
}

/** What says, in a lock, which program holds it (`as=kuraa`): last, where a Kuraa that does not know it passes over it. */
const AS = 'as=';

/** Which program a lock's text says holds it (lockText's `as`); null where it says none. */
function lockProgram(text: string): string | null {
  return text.trim().split(/\s+/).find((t) => t.startsWith(AS))?.slice(AS.length) || null;
}

/**
 * What this process writes in a lock it holds: its number, when the computer started, and the kernel's name for that
 * start where it has one (read by a Kuraa before 0832 as the first two alone); and which program it is, where several
 * hold the same lock (`as`, a word: 1000 S1).
 */
export function lockText(as?: string): string {
  const id = bootId();
  return `${process.pid} ${bootedAt()}${id ? ` ${id}` : ''}${as ? ` ${AS}${as}` : ''}\n`;
}

/**
 * Hold `file` for this process, unless another holds it still (lockHolder). Either how to let it go (the file taken
 * away only while it is still this process's), or the process that holds it, and which program that is where it says.
 */
export async function lockForProcess(file: string, o: { mode?: number; as?: string } = {}): Promise<{ release: () => Promise<void> } | { heldBy: number; as?: string }> {
  let heldBy = 0;
  let as: string | null = null;
  const took = await takeLock(file, lockText(o.as), (text) => {
    as = lockProgram(text);
    return (heldBy = lockHolder(text)) !== 0;
  }, o);
  if (!took) return { heldBy, ...(as ? { as } : {}) };
  return {
    release: async () => {
      // eslint-disable-next-line kuraa/read-not-absent -- errs toward not removing
      const text = await readFile(file, 'utf8').catch(() => '');
      if (Number(text.trim().split(/\s+/)[0]) === process.pid) await rm(file, { force: true });
    },
  };
}

/** Locks held by this process for several holders in it (holdShared), by file. */
const shared = new Map<string, { holders: number; taken: Promise<() => Promise<void>> }>();
/** Locks being let go of by this process, by file: taken again only once they are. */
const lettingGo = new Map<string, Promise<void>>();

/**
 * Hold `file` for this process (lockForProcess), shared by every holder in it: taken by the first, let go of by the
 * last. Refused, with `refused`'s error, where another process holds it. How to let go of it, once for each hold.
 */
export async function holdShared(file: string, refused: (heldBy: number) => Error): Promise<() => Promise<void>> {
  // (Nothing awaited between the last look at what is being let go of and the lock found or begun.)
  for (let going = lettingGo.get(file); going; going = lettingGo.get(file)) await going;
  let lock = shared.get(file);
  if (!lock) {
    const taken = lockForProcess(file).then((r) => {
      if ('heldBy' in r) throw refused(r.heldBy);
      return r.release;
    });
    const made = { holders: 0, taken };
    taken.catch(() => {
      if (shared.get(file) === made) shared.delete(file);
    });
    shared.set(file, made);
    lock = made;
  }
  const held = lock;
  held.holders++;
  try {
    await held.taken;
  } catch (e) {
    held.holders--;
    throw e;
  }
  let done = false;
  return async () => {
    if (done) return;
    done = true;
    if (--held.holders > 0) return;
    if (shared.get(file) === held) shared.delete(file);
    const going: Promise<void> = held.taken.then((release) => release()).catch(() => undefined).finally(() => {
      if (lettingGo.get(file) === going) lettingGo.delete(file);
    });
    lettingGo.set(file, going);
    await going;
  };
}

/**
 * A workspace's folder held by the hosts of this process (0613 L8), by `.git/kuraa/host.lock` in its git folder
 * (`gitDir`): a host in another process (the command line's, a notes app's, another app's) refused, saying so, rather
 * than two leading its rooms and taking each other's marks. In one process a hub keeps one to a folder itself (0479).
 * Not held where KURAA_SHARE_FOLDERS=1 says to share them (`pnpm try`'s pnpm dev, serving your pnpm dev's workspaces
 * beside it, and saying so).
 */
export async function holdFolder(gitDir: string): Promise<() => Promise<void>> {
  if (process.env.KURAA_SHARE_FOLDERS === '1') return async () => undefined;
  await mkdir(stateDirIn(gitDir), { recursive: true });
  // At the top of Kuraa's folder, not in one of those it is sorted into (1066): a Kuraa from before holds it by the same file.
  const file = join(stateDirIn(gitDir), 'host.lock');
  // Its lock there, and not this process's: the Kuraa that last held the folder did not close (killed, or the computer
  // went down). Only then may git's index lock be one it left. Every close lets go of it, on Node and on Bare alike
  // (holdShared's last holder removes the file; a phone's host put to sleep keeps it, and is its holder still; one
  // the system then ends leaves it, which is this case). Where its holder runs still, holdShared refuses below, before
  // any lock of git's is looked at; two hubs of this process starting on it at once are both before their first git.
  // eslint-disable-next-line kuraa/read-not-absent -- most often none is there
  const left = !shared.has(file) && !!(await stat(file).catch(() => null));
  const letGo = await holdShared(file, (pid) => new Error(`This workspace is open in another Kuraa on this computer (process ${pid}). Close it there, then open it here.`));
  await clearRefLocks(gitDir, { index: left });
  return letGo;
}

/** A lock of git's older than this was left by one that stopped: git holds a lock of its own for a moment only. */
const REF_LOCK_STALE_MS = 10_000;

/**
 * Git's locks on HEAD and the branches, left by a Kuraa killed in the middle of a commit, taken away as the folder is
 * held (the audit of 24 December): git never clears them, and every commit after failed for good ("failed to lock
 * file"), in your settings' store too. Only those of a while ago: a git outside the app may be writing now.
 *
 * The index's lock too (`index`; 1040's trials, where a device stopped as it brought files in took in no change
 * after: "Another git process seems to be running"), but only where the Kuraa that last held the folder did not
 * close: unlike a branch's, the index's lock is held for minutes by a person's own git (a commit with its editor
 * open, a long add), and one of a while ago may be held now. One too new to tell is looked at once more when it
 * would be old, so a Kuraa started again at once after it was killed is not left with it.
 *
 * The config's lock with it, and at once however new (the trials again: a device killed as it wrote the config and
 * started half a second later could not open the workspace, "failed to lock file … config.lock", and nothing tried
 * again): git holds it for the moment of one write, so one found where the last Kuraa did not close is that Kuraa's. A
 * person's own `git config` at that very moment would lose that one write (its rename finds no file), and nothing else.
 */
export async function clearRefLocks(gitDir: string, o: { index?: boolean } = {}, again = true): Promise<void> {
  const heads = join(gitDir, 'refs', 'heads');
  // eslint-disable-next-line kuraa/read-not-absent -- no branches yet: nothing locked
  const names = await readdir(heads).catch(() => [] as string[]);
  const locks = [join(gitDir, 'HEAD.lock'), join(gitDir, 'packed-refs.lock'), ...(o.index ? [join(gitDir, 'index.lock')] : []), ...names.filter((n) => n.endsWith('.lock')).map((n) => join(heads, n))];
  if (o.index) await rm(join(gitDir, 'config.lock'), { force: true });
  let young = false;
  for (const file of locks) {
    // eslint-disable-next-line kuraa/read-not-absent -- most often none is there
    const at = await stat(file).catch(() => null);
    if (!at?.isFile()) continue;
    if (Date.now() - at.mtimeMs > REF_LOCK_STALE_MS) await rm(file, { force: true });
    else young = true;
  }
  if (young && again) setTimeout(() => void clearRefLocks(gitDir, o, false).catch(() => undefined), REF_LOCK_STALE_MS + 1000).unref?.();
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
    // eslint-disable-next-line kuraa/read-not-absent -- errs toward not removing
    const seen = await readFile(file, 'utf8').catch(() => null);
    // Let go of meanwhile: tried again.
    if (seen === null) continue;
    if (held(seen)) return false;
    // A lock left by one gone is taken away only by whoever holds the takeover, and only if it is still the one seen:
    // moving away a lock not known to be stale (another's, placed a moment ago) would let a third place its own
    // meanwhile, and two hold it.
    const takeover = `${file}.takeover`;
    if (!(await placeLock(takeover, me, o.mode))) {
      // eslint-disable-next-line kuraa/read-not-absent -- errs toward not taking over
      const since = await stat(takeover).then((st) => Date.now() - st.mtimeMs, () => 0);
      // One that took over and is gone itself leaves it: let go of once it is plainly old.
      if (since > TAKEOVER_MS) await rm(takeover, { force: true });
      else await new Promise((r) => setTimeout(r, 5 + Math.random() * 20));
      continue;
    }
    try {
      // eslint-disable-next-line kuraa/read-not-absent -- errs toward not removing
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
  // eslint-disable-next-line kuraa/write-whole -- made afresh, then linked to its name: the lock is there whole or not at all
  await writeFile(tmp, text, options);
  try {
    await link(tmp, file);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') return false;
    // A disk that keeps no links (some shared or removable ones): made only if there is none, written at once.
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    // eslint-disable-next-line kuraa/write-whole -- a lock made only where none is; one left cut short is read as stale
    return writeFile(file, text, { ...options, flag: 'wx' }).then(() => true, (err: NodeJS.ErrnoException) => {
      if (err.code === 'EEXIST') return false;
      throw err;
    });
  } finally {
    await rm(tmp, { force: true });
  }
}
