// A workspace's git folder beside its folder, not in it (docs/decisions/0700-a-workspaces-history-beside-its-folder.md):
// the git folder (its history, settings, and what this computer keeps for the workspace) kept on the folder's disk,
// outside it, in a `.kuraa` folder of this account's, in its person's folder there (0705: `~/.kuraa/people/<folder>/repositories`
// on the computer's own disk, `<disk>/.kuraa/<account>/people/<folder>/repositories` on another), the folder holding only a pointer to it (`.git`, a file: `gitdir:
// <path>`, git's own way), and the git folder recording the folder it belongs to (`kuraa.folder`), so that an open tells
// a folder moved by hand from a duplicate, and a copy from elsewhere (its pointer leading nowhere) from both.
import { randomBytes } from './base/crypto.js';
import { chmod, cp, lstat, mkdir, readdir, readFile, realpath, rename, rm, stat } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { absent, syncTree, writeAtomic } from './base/files.js';
import { homePersonFile, kuraaHome } from './peers/index.js';
import { repositoryAt } from './repositoryAt.js';

/** The git folder's record of the folder it belongs to: Kuraa's own, never git's `core.worktree` (with which git in a duplicate would work on the original). */
export const FOLDER_SETTING = 'kuraa.folder';

/** The folder in a `.kuraa` folder that the git folders kept beside their workspaces are in. */
export const REPOSITORIES = 'repositories';

/**
 * Where the git folders of a person's workspaces on the computer's own disk are kept: `repositories` in the folder
 * their identity is kept in (0705: `~/.kuraa/people/<folder>/repositories`), or where KURAA_REPOSITORIES says (`pnpm
 * dev`, beside its workspaces). Tests, whose KURAA_PERSON is a folder of their own, keep theirs there.
 */
export function defaultRepositories(personFile = homePersonFile()): string {
  return process.env.KURAA_REPOSITORIES || join(dirname(personFile), REPOSITORIES);
}

/**
 * Where `home` (a person's repositories on the computer's own disk) is under `~/.kuraa`, for the same place under
 * `<disk>/.kuraa/<account>` on another (0705: `people/<folder>/repositories`); `repositories` where it is not there.
 */
function placeInKuraa(home: string): string {
  const rel = relative(kuraaHome(), home);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel : REPOSITORIES;
}

/** What an open finds of a folder's git folder. */
export type RepositoryState =
  /** No `.git` at all: not a repository (or one further up). */
  | { kind: 'none' }
  /** A `.git` folder in it, as any repository: left where it is (a folder someone keeps so, or one from before). */
  | { kind: 'inside' }
  /** Kept beside it, and recording this folder. */
  | { kind: 'here'; gitDir: string }
  /** A pointer to a git folder that records no folder of Kuraa's: one someone keeps that way themselves. */
  | { kind: 'theirs'; gitDir: string }
  /** Recording a folder that is gone, or no longer points to it: this one was moved by hand. */
  | { kind: 'moved'; gitDir: string; from: string }
  /** Recording another folder, still there and pointing to it: this one is a duplicate, on the same git folder. */
  | { kind: 'duplicate'; gitDir: string; of: string }
  /** A pointer leading nowhere: a copy from elsewhere (sent, or synced from another computer), its git folder not here. */
  | { kind: 'nowhere'; pointer: string };

/** Where a folder's `.git` pointer leads (resolved), or null where `.git` is no pointer file. */
export async function pointerOf(folder: string): Promise<string | null> {
  // No pointer only where there is none: one that cannot be read is thrown (0832), never taken for a folder with no
  // history, whose `.git` may then be taken away.
  const at = await lstat(join(folder, '.git')).catch((e) => absent(e, null));
  if (!at?.isFile()) return null;
  const text = await readFile(join(folder, '.git'), 'utf8').catch((e) => absent(e, null));
  if (text === null) return null;
  const said = /^gitdir:\s*(.+?)\s*$/m.exec(text)?.[1];
  if (!said) return null;
  return isAbsolute(said) ? said : resolve(folder, said);
}

const isDir = async (path: string): Promise<boolean> => (await stat(path).catch((e) => absent(e, null)))?.isDirectory() ?? false;

const real = async (path: string): Promise<string> => realpath(path).catch(() => resolve(path));

/** The device (disk) a path is on: its own, or its nearest folder's that is there. */
async function diskOf(path: string): Promise<number> {
  let here = resolve(path);
  // eslint-disable-next-line kuraa/read-not-absent -- a move across disks refused
  while (!(await stat(here).catch(() => null))) here = dirname(here);
  return (await stat(here)).dev;
}

/** The top of the disk `path` is on: going up while the device stays the same. */
async function diskTop(path: string): Promise<string> {
  let here = resolve(path);
  // eslint-disable-next-line kuraa/read-not-absent -- where a history is placed; nothing removed
  while (!(await stat(here).catch(() => null))) here = dirname(here);
  const dev = (await stat(here)).dev;
  for (;;) {
    const up = dirname(here);
    if (up === here || (await stat(up)).dev !== dev) return here;
    here = up;
  }
}

/** This account's name, as a folder's: the git folders of one account apart from another's on a shared disk. */
function account(): string {
  try {
    return userInfo().username.replace(/[^A-Za-z0-9._-]/g, '_') || 'me';
  } catch {
    return 'me';
  }
}

/**
 * Whether a folder is this account's alone, made so where it is not there: never a link, nor another account's (one who
 * may write at a shared disk's top could have made `.kuraa/<account>` first, to read the histories put in it: security
 * audit of 2026-12-20, F-4); one of its own that others may open is made its alone. Windows keeps no owner by number:
 * a link refused only.
 */
export async function mineAlone(dir: string): Promise<boolean> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const s = await lstat(dir);
  if (!s.isDirectory()) return false;
  if (process.platform === 'win32' || !process.getuid) return true;
  if (s.uid !== process.getuid()) return false;
  if ((s.mode & 0o077) !== 0) await chmod(dir, 0o700);
  return true;
}

/**
 * Where a git folder goes beside `folder`, and whether that is on its disk: on the disk `home` is on (its person's
 * `~/.kuraa/people/<folder>/repositories`), `home`; on another disk, the same place under `.kuraa/<account>` at its top
 * (0705: `<disk>/.kuraa/<account>` is to that disk what `~/.kuraa` is to the computer's own), for this account alone;
 * where that cannot be written (a network share, a locked disk), or is not this account's alone (mineAlone), `home`
 * after all, on another disk.
 */
export async function repositoriesFor(folder: string, home: string): Promise<{ dir: string; sameDisk: boolean }> {
  if ((await diskOf(folder)) === (await diskOf(home))) return { dir: home, sameDisk: true };
  const mine = join(await diskTop(folder), '.kuraa', account());
  try {
    if (!(await mineAlone(mine))) return { dir: home, sameDisk: false };
    const there = join(mine, placeInKuraa(home));
    await mkdir(there, { recursive: true });
    return { dir: there, sameDisk: true };
  } catch {
    return { dir: home, sameDisk: false };
  }
}

/**
 * A folder's pointer to its git folder, written whole or not at all (0818): one cut short by a stop (a file of no length,
 * as a disk that writes late leaves it) would leave the folder seeming to have no history.
 */
async function writePointer(folder: string, gitDir: string, name = '.git'): Promise<void> {
  await writeAtomic(join(folder, name), `gitdir: ${gitDir.split(sep).join('/')}\n`);
}

/** A git folder kept beside its folder, given back: the pointer written (the full path) and the folder recorded in it. */
async function pointTo(folder: string, gitDir: string): Promise<void> {
  // The pointer is written in place of what was there: a `.git` file is git's own pointer to a git folder elsewhere.
  await writePointer(folder, gitDir);
  await repositoryAt(folder).setSetting(FOLDER_SETTING, await real(folder));
}

/** A new place for a git folder beside `folder`, named for it and a few random letters (`Novel-3f9a2c.git`). */
async function newPlace(folder: string, home: string): Promise<string> {
  const { dir } = await repositoriesFor(folder, home);
  // For this account alone, as `~/.kuraa` is: its keys are in it.
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name = basename(resolve(folder)).replace(/[^\p{L}\p{N} ._-]/gu, '_').slice(0, 60) || 'workspace';
  return join(dir, `${name}-${randomBytes(3).toString('hex')}.git`);
}

/**
 * Move a folder, or copy and remove it where it cannot be moved (another disk). Copied, it is copied under a name of its
 * own beside where it goes, put on the disk itself, and only then given its name and the original removed (0809): a
 * copy cut short (a full disk, a stop) is never where the history is looked for, and the original is never removed
 * before the copy is whole and lasting.
 */
async function moveDir(from: string, to: string): Promise<void> {
  try {
    await rename(from, to);
    return;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
  }
  const copying = `${to}.kuraa-copying-${randomBytes(3).toString('hex')}`;
  try {
    await cp(from, copying, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
    await syncTree(copying);
    await rename(copying, to);
    await syncTree(dirname(to), { within: false });
  } catch (e) {
    await rm(copying, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  // The original set aside whole before it is removed (1000 A16): a stop as it is removed leaves no folder half gone
  // under its own name (a `.git` that seems a broken history).
  const gone = `${from}${MOVED_AWAY}${randomBytes(3).toString('hex')}`;
  await rename(from, gone);
  await rm(gone, { recursive: true, force: true });
}

/** What a folder moved to another disk was set aside as, while it is removed (moveDir): `.git.kuraa-moved-away-3f9a2c`. */
const MOVED_AWAY = '.kuraa-moved-away-';

/** Where a history moving out of its folder goes, as its pointer, written beside it before it moves (moveRepositoryOut). */
const MOVING_OUT = '.git.kuraa-moving-out';


/**
 * Keep a folder's history beside it: its `.git` folder moved out, on the same disk, and a pointer left in its place.
 * Where the history went. Nothing holds the repository meanwhile (the hub's own, before its host starts).
 */
export async function moveRepositoryOut(folder: string, home: string): Promise<string> {
  const dot = join(folder, '.git');
  if (!(await lstat(dot)).isDirectory()) throw new Error(`${folder}'s history is not in it`);
  const to = await newPlace(folder, home);
  // Its pointer written first, beside it (MOVING_OUT, 1000 A16), and put in its place once it has gone whole: a stop
  // on the way leaves the history in the folder, or moved with its pointer beside the folder's `.git`, which the next
  // look at the folder finishes (repositoryState); never a folder with neither.
  await writePointer(folder, to, MOVING_OUT);
  try {
    await moveDir(dot, to);
    await finishMovingOut(folder);
  } catch (e) {
    // Never a folder left with no history: moved back, as it was.
    if (!(await isDir(dot)) && (await isDir(to))) {
      await rm(dot, { force: true }).catch(() => undefined);
      await moveDir(to, dot);
    }
    await rm(join(folder, MOVING_OUT), { force: true }).catch(() => undefined);
    throw e;
  }
  return to;
}

/**
 * A history moving out of its folder (moveRepositoryOut), its pointer beside the folder's `.git` (MOVING_OUT), given
 * its place: where it has gone whole, the pointer put in place of `.git` and this folder recorded; where it has not (a
 * stop before it went), the pointer let go of, and any copy of it begun elsewhere, as the history is still in the
 * folder. Whether it was there to finish.
 */
async function finishMovingOut(folder: string): Promise<boolean> {
  const ready = join(folder, MOVING_OUT);
  const text = await readFile(ready, 'utf8').catch((e) => absent(e, null));
  if (text === null) return false;
  const said = /^gitdir:\s*(.+?)\s*$/m.exec(text)?.[1];
  const to = said ? resolve(folder, said) : null;
  const dot = join(folder, '.git');
  const there = await lstat(dot).catch((e) => absent(e, null));
  if (there || !to || !(await isDir(to))) {
    // The history still in the folder (or the pointer in place already): a copy of it whole elsewhere is let go of.
    if (there?.isDirectory() && to && (await isDir(to))) await rm(to, { recursive: true, force: true });
    await rm(ready, { force: true });
    return false;
  }
  await rename(ready, dot);
  // What is left of the history set aside as it was removed (moveDir, to another disk) goes too.
  for (const name of await readdir(folder)) if (name.startsWith(`.git${MOVED_AWAY}`)) await rm(join(folder, name), { recursive: true, force: true });
  await repositoryAt(folder).setSetting(FOLDER_SETTING, await real(folder));
  return true;
}

/** Where a history brought back into its folder is, whole, before it takes the pointer's place (bringRepositoryIn). */
const BRINGING_IN = '.git.kuraa-bringing-in';

/**
 * Bring a folder's history back into it (before the folder is put away, 0545: the Trash, or the kept folder, holds the
 * whole workspace, put back whole). Nothing where its history is in it already, or nowhere. The history moved into the
 * folder whole under a name of its own first, and only then the pointer let go of and the history given its name
 * (0832): a stop on the way leaves the pointer leading to it, or the history whole beside the pointer, which the next
 * look at the folder finishes (repositoryState); never a folder with neither.
 */
export async function bringRepositoryIn(folder: string): Promise<void> {
  const gitDir = await pointerOf(folder);
  if (!gitDir || !(await isDir(gitDir))) return;
  await moveDir(gitDir, join(folder, BRINGING_IN));
  await finishBringingIn(folder);
  await repositoryAt(folder).unsetSetting(FOLDER_SETTING).catch(() => undefined);
}

/**
 * A history brought into its folder whole (BRINGING_IN), given its place: the pointer it replaces taken away, and it
 * named `.git`. Whether it was there to finish; left as it is where `.git` is a folder already (said by the caller's log).
 */
async function finishBringingIn(folder: string): Promise<boolean> {
  const brought = join(folder, BRINGING_IN);
  if (!(await isDir(brought))) return false;
  const dot = join(folder, '.git');
  const there = await lstat(dot).catch((e) => absent(e, null));
  if (there?.isDirectory()) throw new Error(`${folder} has a history in it and another brought in beside it (${BRINGING_IN}): both left as they are`);
  if (there) await rm(dot, { force: true });
  await rename(brought, dot);
  return true;
}

/**
 * A folder deleted for good, with its history beside it (0700: the history goes where its folder goes): a person's
 * workspaces removed as they sign out, or as they are forgotten (0402). Never a history another folder shares (a
 * duplicate's), nor one its person keeps that way themselves (`theirs`). Nor one another folder points to (0832): a
 * workspace this device lists (`others`: those not removed with it; null where a list could not be read, and none
 * then is removed), or a folder beside it (a copy made in Finder, never opened in Kuraa). The folder first: where it
 * cannot go, nor does its history.
 */
export async function removeWithHistory(folder: string, o: { others?: readonly string[] | null } = {}): Promise<void> {
  const s = await repositoryState(folder).catch((): RepositoryState => ({ kind: 'none' }));
  const history = s.kind === 'here' || s.kind === 'moved' ? s.gitDir : null;
  const sharedWith = history ? await pointedToBy(history, folder, o.others) : null;
  await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  if (history && !sharedWith) await rm(history, { recursive: true, force: true, maxRetries: 3 });
}

/**
 * Another folder that points to `history`, of `others` and those beside `folder`, where there is one: its path, or
 * "unknown" where it cannot be told (a list not read, a pointer that could not be). Null: none does.
 */
async function pointedToBy(history: string, folder: string, others: readonly string[] | null | undefined): Promise<string | null> {
  if (others === null) return 'unknown';
  const mine = await real(history);
  const self = resolve(folder);
  // eslint-disable-next-line kuraa/read-not-absent -- none beside it read: those the device lists still asked
  const beside = await readdir(dirname(self)).then((names) => names.map((n) => join(dirname(self), n)), () => []);
  for (const other of new Set([...(others ?? []).map((f) => resolve(f)), ...beside])) {
    if (other === self) continue;
    let pointer: string | null;
    try {
      pointer = await pointerOf(other);
    } catch {
      return 'unknown';
    }
    if (pointer && (await isDir(pointer)) && (await real(pointer)) === mine) return other;
  }
  return null;
}

/**
 * A duplicate given a history of its own: the one it shared copied beside it, and pointed to. Where it went. Copied in
 * `turn` (the original's host's, where one has it open), its refs before its objects (0832): objects are only added to
 * meanwhile, so every ref copied names what is copied after it; the copy under a name of its own until it is whole and
 * on the disk, and only then named and pointed to, so that a stop leaves the duplicate on the history it shared, never
 * pointing to one cut short.
 */
export async function separateRepository(folder: string, home: string, turn?: (copy: () => Promise<void>) => Promise<void>): Promise<string> {
  const shared = await pointerOf(folder);
  if (!shared || !(await isDir(shared))) throw new Error(`${folder} has no history beside it to copy`);
  const to = await newPlace(folder, home);
  const copying = `${to}.kuraa-copying-${randomBytes(3).toString('hex')}`;
  const how = { recursive: true, preserveTimestamps: true, verbatimSymlinks: true } as const;
  const copy = async () => {
    await mkdir(copying, { recursive: true, mode: 0o700 });
    const names = await readdir(shared);
    for (const name of names) if (name !== 'objects') await cp(join(shared, name), join(copying, name), how);
    if (names.includes('objects')) await cp(join(shared, 'objects'), join(copying, 'objects'), how);
  };
  try {
    await (turn ? turn(copy) : copy());
    // The original's host's lock is its own: the copy is another history, opened by its own host.
    await rm(join(copying, 'kuraa', 'host.lock'), { force: true });
    await syncTree(copying);
    await rename(copying, to);
    await syncTree(dirname(to), { within: false });
  } catch (e) {
    await rm(copying, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  await pointTo(folder, to);
  return to;
}

/** Whether the history `gitDir` records this folder as the one it belongs to: asked of the git folder itself, whatever the folder points to. */
export async function recordsFolder(gitDir: string, folder: string): Promise<boolean> {
  return (await repositoryAt(gitDir).setting(FOLDER_SETTING).catch(() => null)) === (await real(folder));
}

/** A folder's pointer written again to its own history (1000 B8), which records it already (recordsFolder): nothing else of either touched. */
export async function pointBack(folder: string, gitDir: string): Promise<void> {
  await writePointer(folder, gitDir);
}

/** A pointer that leads nowhere, taken away: the folder is its files, to be made a workspace as any. */
export async function dropPointer(folder: string, home?: string): Promise<void> {
  if ((await repositoryState(folder, home)).kind === 'nowhere') await rm(join(folder, '.git'), { force: true });
}

/** The history records this folder from now on (a move followed). */
export async function followMove(folder: string): Promise<void> {
  await repositoryAt(folder).setSetting(FOLDER_SETTING, await real(folder));
}

/**
 * A pointer that leads nowhere, found again where the disk it named was renamed or mounted elsewhere (`Archive` →
 * `Archive 1`): the same place under `.kuraa/` at the top of this folder's disk. The pointer written anew; null if not.
 */
async function foundOnDisk(folder: string, pointer: string): Promise<string | null> {
  const parts = pointer.split(/[\\/]/);
  const at = parts.lastIndexOf('.kuraa');
  if (at < 0) return null;
  const there = join(await diskTop(folder), ...parts.slice(at));
  if (!(await isDir(there))) return null;
  await writePointer(folder, there);
  return there;
}

/** The Kuraa homes a history may be under: the one `home` (the repositories folder a hub keeps them in) is in, and this one. */
function kuraaHomes(home?: string): string[] {
  const homes = [kuraaHome()];
  if (home) {
    const h = resolve(home).split(sep);
    // `<Kuraa home>/people/<folder>/repositories` (0705), or `<Kuraa home>/repositories`.
    if (h.at(-1) === REPOSITORIES) homes.unshift(h.at(-3) === 'people' ? h.slice(0, -3).join(sep) : h.slice(0, -1).join(sep));
  }
  return homes;
}

/**
 * Whether a pointer that leads nowhere was written on another computer (1000 B8), as far as can be told: it names the
 * folder of a person (`people/<folder>/repositories`, 0705) no one here has. A person's folder is named at random as it
 * is made on each device, so the same person's on another computer has another name, though both computers' home
 * folders may be called the same. Not so (this computer's) where the folder it was kept in is here, wherever the Kuraa
 * home has moved, or where it names no such folder: its history is lost, not elsewhere.
 */
export async function pointerFromElsewhere(pointer: string, home?: string): Promise<boolean> {
  const parts = pointer.split(/[\\/]/).filter(Boolean);
  const at = parts.length - 2;
  if (at < 2 || parts[at] !== REPOSITORIES || parts[at - 2] !== 'people') return false;
  if (await isDir(dirname(pointer))) return false;
  for (const k of kuraaHomes(home)) if (await isDir(join(k, 'people', parts[at - 1]!))) return false;
  return true;
}

/**
 * A pointer that leads nowhere, found again where the Kuraa home it named has moved (0716): an iPhone app is given a new
 * container at each install and update, and its path with it; a computer's home folder may be renamed. Looked for in
 * `home`, the repositories folder the hub keeps them in now, by its name; and at the same place under the Kuraa home
 * `home` is in, and under this one (`people/<folder>/repositories/<name>.git`, or `repositories/<name>.git`, where
 * everyone's were before 0705). The pointer written anew; null if not.
 */
async function foundInHome(folder: string, pointer: string, home?: string): Promise<string | null> {
  const parts = pointer.split(/[\\/]/).filter(Boolean);
  const at = parts.length - 2;
  if (at < 0 || parts[at] !== REPOSITORIES) return null;
  const name = parts[at + 1]!;
  const tail = parts.slice(at >= 2 && parts[at - 2] === 'people' ? at - 2 : at);
  const homes = kuraaHomes(home);
  const places = [...(home ? [join(home, name)] : []), ...homes.map((k) => join(k, ...tail)), ...(process.env.KURAA_REPOSITORIES ? [join(process.env.KURAA_REPOSITORIES, name)] : [])];
  for (const there of new Set(places)) {
    if (resolve(there) === resolve(pointer) || !(await isDir(there))) continue;
    await writePointer(folder, there);
    return there;
  }
  return null;
}

/**
 * What an open finds of a folder's history (the table in 0700): read only, but for a pointer found again on a renamed
 * disk or in a Kuraa home that moved (0716; `home`, the repositories folder its hub keeps them in now), and a history
 * brought back in that a stop left beside its pointer, given its place (0832).
 */
export async function repositoryState(folder: string, home?: string): Promise<RepositoryState> {
  const dot = join(folder, '.git');
  // A history brought back in that a stop left beside its pointer (0832), or one moving out that a stop left with its
  // pointer beside it (1000 A16): given its place now.
  await finishBringingIn(folder);
  await finishMovingOut(folder);
  // eslint-disable-next-line kuraa/read-not-absent -- taken as none: nothing removed, noted again at the next open
  const what = await lstat(dot).catch(() => null);
  if (!what) return { kind: 'none' };
  if (!what.isFile()) return { kind: 'inside' };
  const pointer = await pointerOf(folder);
  if (!pointer) return { kind: 'nowhere', pointer: '' };
  let gitDir = pointer;
  if (!(await isDir(gitDir))) {
    const found = (await foundOnDisk(folder, pointer)) ?? (await foundInHome(folder, pointer, home));
    if (!found) return { kind: 'nowhere', pointer };
    gitDir = found;
  }
  const recorded = await repositoryAt(folder).setting(FOLDER_SETTING).catch(() => null);
  if (!recorded) return { kind: 'theirs', gitDir };
  const here = await real(folder);
  if (recorded === here) return { kind: 'here', gitDir };
  // The recorded folder still there, pointing to the same history: two folders on one.
  const theirs = await pointerOf(recorded);
  if (theirs && (await isDir(theirs)) && (await real(theirs)) === (await real(gitDir))) return { kind: 'duplicate', gitDir, of: recorded };
  return { kind: 'moved', gitDir, from: recorded };
}
