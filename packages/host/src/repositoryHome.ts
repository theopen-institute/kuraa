// A workspace's git folder beside its folder, not in it (docs/decisions/0700-a-workspaces-history-beside-its-folder.md):
// the git folder (its history, settings, and what this computer keeps for the workspace) kept on the folder's disk,
// outside it, in a `.kuraa` folder of this account's, in its person's folder there (0705: `~/.kuraa/people/<folder>/repositories`
// on the computer's own disk, `<disk>/.kuraa/<account>/people/<folder>/repositories` on another), the folder holding only a pointer to it (`.git`, a file: `gitdir:
// <path>`, git's own way), and the git folder recording the folder it belongs to (`kuraa.folder`), so that an open tells
// a folder moved by hand from a duplicate, and a copy from elsewhere (its pointer leading nowhere) from both.
import { randomBytes } from './crypto.js';
import { cp, lstat, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homePersonFile, kuraaHome } from './peers/person.js';
import { lockForProcess } from './processLock.js';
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
  let text: string;
  try {
    if (!(await lstat(join(folder, '.git'))).isFile()) return null;
    text = await readFile(join(folder, '.git'), 'utf8');
  } catch {
    return null;
  }
  const said = /^gitdir:\s*(.+?)\s*$/m.exec(text)?.[1];
  if (!said) return null;
  return isAbsolute(said) ? said : resolve(folder, said);
}

const isDir = async (path: string): Promise<boolean> => (await stat(path).catch(() => null))?.isDirectory() ?? false;

const real = async (path: string): Promise<string> => realpath(path).catch(() => resolve(path));

/** The device (disk) a path is on: its own, or its nearest folder's that is there. */
async function diskOf(path: string): Promise<number> {
  let here = resolve(path);
  while (!(await stat(here).catch(() => null))) here = dirname(here);
  return (await stat(here)).dev;
}

/** The top of the disk `path` is on: going up while the device stays the same. */
async function diskTop(path: string): Promise<string> {
  let here = resolve(path);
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
 * Where a git folder goes beside `folder`, and whether that is on its disk: on the disk `home` is on (its person's
 * `~/.kuraa/people/<folder>/repositories`), `home`; on another disk, the same place under `.kuraa/<account>` at its top
 * (0705: `<disk>/.kuraa/<account>` is to that disk what `~/.kuraa` is to the computer's own), for this account alone;
 * where that cannot be written (a network share, a locked disk), `home` after all, on another disk.
 */
export async function repositoriesFor(folder: string, home: string): Promise<{ dir: string; sameDisk: boolean }> {
  if ((await diskOf(folder)) === (await diskOf(home))) return { dir: home, sameDisk: true };
  const mine = join(await diskTop(folder), '.kuraa', account());
  try {
    await mkdir(mine, { recursive: true, mode: 0o700 });
    const there = join(mine, placeInKuraa(home));
    await mkdir(there, { recursive: true });
    return { dir: there, sameDisk: true };
  } catch {
    return { dir: home, sameDisk: false };
  }
}

/** A git folder kept beside its folder, given back: the pointer written (the full path) and the folder recorded in it. */
async function pointTo(folder: string, gitDir: string): Promise<void> {
  // The pointer is written in place of what was there: a `.git` file is git's own pointer to a git folder elsewhere.
  await writeFile(join(folder, '.git'), `gitdir: ${gitDir.split(sep).join('/')}\n`);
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

/** Move a folder, or copy and remove it where it cannot be moved (another disk). */
async function moveDir(from: string, to: string): Promise<void> {
  try {
    await rename(from, to);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
    await cp(from, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
    await rm(from, { recursive: true, force: true });
  }
}

/**
 * Keep a folder's history beside it: its `.git` folder moved out, on the same disk, and a pointer left in its place.
 * Where the history went. Nothing holds the repository meanwhile (the hub's own, before its host starts).
 */
export async function moveRepositoryOut(folder: string, home: string): Promise<string> {
  const dot = join(folder, '.git');
  if (!(await lstat(dot)).isDirectory()) throw new Error(`${folder}'s history is not in it`);
  const to = await newPlace(folder, home);
  await moveDir(dot, to);
  try {
    await pointTo(folder, to);
  } catch (e) {
    // Never a folder left with no history: moved back, as it was.
    await rm(dot, { force: true }).catch(() => undefined);
    await moveDir(to, dot);
    throw e;
  }
  return to;
}

/** The first commit of a workspace Kuraa makes (workspace.ts, initWorkspace), the same since its first day: a joined or copied one has it too. */
const FIRST_COMMIT = 'Initialise workspace';

// TRANSITION(0700, until 0.30): used only to find and move workspaces made before 0700
/**
 * Whether a repository is one Kuraa made (0700 step 4: one made before 0700 moved beside its folder): its first commit
 * is Kuraa's. A repository someone keeps (a coder's, opened with Open a folder…) has a first commit of its own: where
 * its git folder is, is its owner's to say.
 */
export async function madeByKuraa(folder: string): Promise<boolean> {
  const git = repositoryAt(folder);
  const head = await git.head();
  if (!head) return false;
  const [first] = await git.walk([head]);
  return !!first && (await git.commit(first.oid))?.message.trim() === FIRST_COMMIT;
}

// TRANSITION(0700, until 0.30): git folders moved out of workspaces made before 0700
/**
 * A workspace made before 0700, its git folder still in it, moved beside it (step 4), as it opens: only one Kuraa made
 * (madeByKuraa), on a disk with a place for it (repositoriesFor: not the computer's own disk for a network share's
 * folder), and only while no other Kuraa on this computer has it open (its host's lock, held through the move). Where
 * its history went, or null where it stays.
 */
export async function moveOutIfFree(folder: string, home: string): Promise<string | null> {
  if ((await repositoryState(folder)).kind !== 'inside') return null;
  if (!(await repositoriesFor(folder, home)).sameDisk) return null;
  if (!(await madeByKuraa(folder))) return null;
  await mkdir(join(folder, '.git', 'kuraa'), { recursive: true });
  const lock = await lockForProcess(join(folder, '.git', 'kuraa', 'host.lock'));
  if ('heldBy' in lock) return null;
  let to: string;
  try {
    to = await moveRepositoryOut(folder, home);
  } catch (e) {
    await lock.release();
    throw e;
  }
  // The lock moved with it: let go of where it is now.
  await rm(join(to, 'kuraa', 'host.lock'), { force: true });
  return to;
}

// TRANSITION(0705, until 0.31): with moveHistoryHome
/**
 * Whether a git folder is in a folder of repositories every person's went in before 0705: `~/.kuraa/repositories`, or
 * `<disk>/.kuraa/<account>/repositories`; never a person's own (`…/people/<folder>/repositories`), nor one development
 * names (KURAA_REPOSITORIES).
 */
function inSharedPlace(gitDir: string): boolean {
  const dir = dirname(gitDir);
  if (basename(dir) !== REPOSITORIES) return false;
  const above = dirname(dir);
  return above === kuraaHome() || basename(dirname(above)) === '.kuraa';
}

// TRANSITION(0705, until 0.31): histories moved from where everyone's were kept into their person's folder
/**
 * A git folder kept where everyone's were before 0705, moved into its person's (`home`, or its place on the folder's
 * disk) as its workspace opens: renamed on the same disk, and pointed to, only while no other Kuraa on this computer has
 * it open (its host's lock, held through the move). Where it went, or null where it stays (anywhere else, its person's
 * place on another disk, one by that name there already).
 */
export async function moveHistoryHome(folder: string, home: string): Promise<string | null> {
  const s = await repositoryState(folder, home);
  if (s.kind !== 'here' || !inSharedPlace(s.gitDir)) return null;
  const place = await repositoriesFor(folder, home);
  if (!place.sameDisk || (await real(place.dir)) === (await real(dirname(s.gitDir)))) return null;
  if ((await diskOf(place.dir)) !== (await diskOf(s.gitDir))) return null;
  const to = join(place.dir, basename(s.gitDir));
  if (await lstat(to).catch(() => null)) return null;
  await mkdir(join(s.gitDir, 'kuraa'), { recursive: true });
  const lock = await lockForProcess(join(s.gitDir, 'kuraa', 'host.lock'));
  if ('heldBy' in lock) return null;
  try {
    await mkdir(place.dir, { recursive: true, mode: 0o700 });
    await rename(s.gitDir, to);
  } catch (e) {
    await lock.release();
    throw e;
  }
  try {
    await pointTo(folder, to);
  } catch (e) {
    // Never a folder left pointing nowhere: moved back, and pointed to, as it was.
    await rename(to, s.gitDir);
    await writeFile(join(folder, '.git'), `gitdir: ${s.gitDir.split(sep).join('/')}\n`);
    await lock.release();
    throw e;
  }
  // The lock moved with it: let go of where it is now.
  await rm(join(to, 'kuraa', 'host.lock'), { force: true });
  return to;
}

/**
 * Bring a folder's history back into it (before the folder is put away, 0545: the Trash, or the kept folder, holds the
 * whole workspace, put back whole). Nothing where its history is in it already, or nowhere.
 */
export async function bringRepositoryIn(folder: string): Promise<void> {
  const gitDir = await pointerOf(folder);
  if (!gitDir || !(await isDir(gitDir))) return;
  await rm(join(folder, '.git'), { force: true });
  await moveDir(gitDir, join(folder, '.git'));
  await repositoryAt(folder).unsetSetting(FOLDER_SETTING).catch(() => undefined);
}

/**
 * A folder deleted for good, with its history beside it (0700: the history goes where its folder goes): a person's
 * workspaces removed as they sign out, or as they are forgotten (0402). Never a history another folder shares (a
 * duplicate's), nor one its person keeps that way themselves (`theirs`). The folder first: where it cannot go, nor does
 * its history.
 */
export async function removeWithHistory(folder: string): Promise<void> {
  const s = await repositoryState(folder).catch((): RepositoryState => ({ kind: 'none' }));
  await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  if (s.kind === 'here' || s.kind === 'moved') await rm(s.gitDir, { recursive: true, force: true, maxRetries: 3 });
}

/** A duplicate given a history of its own: the one it shared copied beside it, and pointed to. Where it went. */
export async function separateRepository(folder: string, home: string): Promise<string> {
  const shared = await pointerOf(folder);
  if (!shared || !(await isDir(shared))) throw new Error(`${folder} has no history beside it to copy`);
  const to = await newPlace(folder, home);
  await cp(shared, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
  await pointTo(folder, to);
  return to;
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
  await writeFile(join(folder, '.git'), `gitdir: ${there.split(sep).join('/')}\n`);
  return there;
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
  const homes = [kuraaHome()];
  if (home) {
    const h = resolve(home).split(sep);
    // `<Kuraa home>/people/<folder>/repositories` (0705), or `<Kuraa home>/repositories`.
    if (h.at(-1) === REPOSITORIES) homes.unshift(h.at(-3) === 'people' ? h.slice(0, -3).join(sep) : h.slice(0, -1).join(sep));
  }
  const places = [...(home ? [join(home, name)] : []), ...homes.map((k) => join(k, ...tail)), ...(process.env.KURAA_REPOSITORIES ? [join(process.env.KURAA_REPOSITORIES, name)] : [])];
  for (const there of new Set(places)) {
    if (resolve(there) === resolve(pointer) || !(await isDir(there))) continue;
    await writeFile(join(folder, '.git'), `gitdir: ${there.split(sep).join('/')}\n`);
    return there;
  }
  return null;
}

/**
 * What an open finds of a folder's history (the table in 0700): read only, but for a pointer found again on a renamed
 * disk or in a Kuraa home that moved (0716; `home`, the repositories folder its hub keeps them in now).
 */
export async function repositoryState(folder: string, home?: string): Promise<RepositoryState> {
  const dot = join(folder, '.git');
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
