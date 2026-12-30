// Files and names that work on every computer a workspace goes to, Windows too. In the sync core's leaf (src/base,
// 0792 R2).
import { isUtf8 } from 'node:buffer';
import { randomBytes } from './crypto.js';
import { constants, lstatSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { access, chmod, cp, link, lstat, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { HttpError } from './errors.js';

/** Names Windows keeps for devices, with or without an extension (nul.txt is the device too). */
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;

/** Whether Windows keeps this name (one path segment) for a device. */
export function reservedName(name: string): boolean {
  return RESERVED.test(name);
}

// Whether a path has a character no workspace path has (0966): the kernel's, with the one confinement of a path (1000 R3).
export { unnameable } from '@kuraa-writer/kernel/workspace-paths';

/**
 * Why a new workspace path (relative, with '/') could not be a file on every
 * computer, or null if it could. Windows refuses some characters and the names
 * it keeps, and drops dots and spaces at the end of a name; a file made with one
 * elsewhere could not be checked out on Windows.
 */
export function unportablePath(path: string): string | null {
  for (const part of path.split('/')) {
    // DEL too, as a control character (0966: a tree naming one is refused from another device).
    if (/[<>:"\\|?*\x00-\x1f\x7f]/.test(part)) return `“${part}”: names cannot have any of < > : " \\ | ? * (Windows does not allow them)`;
    if (/[. ]$/.test(part)) return `“${part}”: names cannot end with a dot or a space (Windows drops them)`;
    if (reservedName(part)) return `“${part}”: Windows keeps that name for a device`;
  }
  return null;
}

/** A file's bytes, refusing a symbolic link as its last part (where the system can tell). */
export async function readNoFollow(abs: string): Promise<Buffer> {
  const fh = await open(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    return await fh.readFile();
  } finally {
    await fh.close();
  }
}

/**
 * A workspace path (relative, with '/') as the disk names what it finds there (0158): where the file system takes a
 * name in another case, or another form of its accents, for a file it has under another (macOS, Windows), the name
 * it has, part by part; as given where the disk has it so, or has nothing there. So one file is never two (two rooms
 * trading each other's writes as outside changes, and git, which minds case, committing neither).
 */
export function spelledOnDisk(dir: string, rel: string): string {
  try {
    lstatSync(join(dir, rel));
    // eslint-disable-next-line kuraa/read-not-absent -- spelled as given, which the disk still finds
  } catch {
    return rel;
  }
  const fold = (n: string) => n.normalize('NFC').toLowerCase();
  const parts: string[] = [];
  let at = dir;
  for (const part of rel.split('/')) {
    let names: string[];
    try {
      names = readdirSync(at);
      // eslint-disable-next-line kuraa/read-not-absent -- spelled as given, which the disk still finds
    } catch {
      return rel;
    }
    const name = names.includes(part) ? part : names.find((n) => n.normalize('NFC') === part.normalize('NFC')) ?? names.find((n) => fold(n) === fold(part));
    if (name === undefined) return rel;
    parts.push(name);
    at = join(at, name);
  }
  return parts.join('/');
}

// A file written whole or not at all, the one way (0338, 0818): the kernel's, which a component writing a workspace file
// itself writes by too (run-kit's writeWorkspaceFile, 1000 R3).
export { keepMode, renameOver, writeAtomic } from '@kuraa-writer/kernel/write-whole';
import { writeAtomic } from '@kuraa-writer/kernel/write-whole';

/** Each file's work in this process, in the order asked: the last of it, settled. */
const turns = new Map<string, Promise<unknown>>();

/**
 * Work on one file in its turn (1000 S6: the one queue): after whatever this process asked of the file before, whether a
 * change read and written (JsonStore), a whole write (writePrivate) or a ring of keys changed (settingsRing). Within its
 * turn the work never asks another turn of the same file, which would wait for itself. Per process: another process's
 * writes are not waited for (only `you.lock` and a workspace's lock hold a file across processes).
 */
export function inTurn<R>(file: string, work: () => Promise<R>): Promise<R> {
  const run = (turns.get(file) ?? Promise.resolve()).then(work);
  const settled = run.catch(() => undefined);
  turns.set(file, settled);
  void settled.then(() => {
    if (turns.get(file) === settled) turns.delete(file);
  });
  return run;
}

/**
 * How the workspace's disk tells two names apart (1000 R4): a path folded so that two spellings the disk takes for one
 * file (`Notes.md` and `notes.md` where it ignores case; `café` composed and decomposed on a Mac, whose disks find a name
 * by either form of its accents) fold the same, and two it keeps apart do not. Case: asked of the disk once, at the
 * workspace's folder or the nearest folder above it with a letter in its name, whether that name in the other case is
 * the same folder; the system's way where none is (a Mac and Windows ignore it). Accents: by the system (Apple's disks
 * find either form; Linux's and Windows' keep them apart).
 */
export function namesFoldedBy(dir: string): (path: string) => string {
  const forms = process.platform === 'darwin' || (process.platform as string) === 'ios';
  const cases = caseIgnoredAt(dir) ?? (process.platform === 'darwin' || process.platform === 'win32');
  return (path) => {
    const p = forms ? path.normalize('NFC') : path;
    return cases ? p.toLowerCase() : p;
  };
}

/** Whether the disk ignores case at `dir`, told by the nearest folder (it, or one above) with a cased letter in its name; null where none has one, or it cannot be looked at. */
function caseIgnoredAt(dir: string): boolean | null {
  for (let at = dir; dirname(at) !== at; at = dirname(at)) {
    const name = basename(at);
    const other = name === name.toLowerCase() ? name.toUpperCase() : name.toLowerCase();
    if (other === name) continue;
    try {
      const a = lstatSync(at, { bigint: true });
      const b = lstatSync(join(dirname(at), other), { bigint: true, throwIfNoEntry: false });
      return !!b && a.dev === b.dev && a.ino === b.ino;
      // eslint-disable-next-line kuraa/read-not-absent -- not known: the system's way, then
    } catch {
      return null;
    }
  }
  return null;
}

const notUtf8 = (path: string) => `${path} is not saved as UTF-8 text (perhaps Latin-1 or another older encoding): the app cannot edit it without changing its characters. Save it as UTF-8 elsewhere to edit it here.`;

/** A workspace file's text; refused if it is not UTF-8 (it would come back with its characters changed). */
export async function readText(abs: string, path: string): Promise<string> {
  return utf8Text(await readNoFollow(abs), path);
}

/** A workspace file's bytes as its text; refused if they are not UTF-8 (readText's). */
export function utf8Text(bytes: Buffer, path: string): string {
  if (!isUtf8(bytes)) throw new HttpError(415, notUtf8(path));
  return bytes.toString('utf8');
}

/** A temporary name of writeAtomic's (`.<name>.kuraa-tmp-<8 hex>`), a path's last part or the whole path. */
export const TEMPORARY_NAME = /(^|\/)\.[^/]+\.kuraa-tmp-[0-9a-f]{8}$/;

/** What git, libgit2, or this device's own quarantine is writing in a git folder: a file's lock, an object or pack not named yet, work not taken in yet (quarantine.ts). */
const GIT_TEMPORARY = /(\.lock|(^|\/)tmp_[^/]+|_git2_[^/]+|(^|\/)objects\/incoming-[^/]+)$/;

/** How often a copy of a folder in use is begun again, as a file in it went while it was copied. */
const COPY_TRIES = 5;

/**
 * A folder copied to `to`, a new one, while its host has it open: syncing goes on writing in its git folder (`git`)
 * meanwhile (1070). What is only being written is left out: a temporary name of Kuraa's, or in the git folder, one of
 * git's; elsewhere such a name is the person's own file, and is copied. Its objects last (0832): they are only added
 * to, so every ref copied names what is copied after it; and its packs last of those, as an object loose no longer is in
 * one by then. Any other file that goes meanwhile may be one repacked into another, so it is never passed over: the copy
 * is begun again.
 */
export async function copyInUse(from: string, to: string, git: string, o: { mode?: number } = {}): Promise<void> {
  const parts = [from, join(git, 'objects'), join(git, 'objects', 'pack')];
  const settled = (src: string): boolean => {
    const slashed = src.replaceAll('\\', '/');
    const inGit = relative(git, src);
    return !TEMPORARY_NAME.test(slashed) && (inGit.startsWith('..') || isAbsolute(inGit) || !GIT_TEMPORARY.test(slashed));
  };
  const how = { recursive: true, preserveTimestamps: true, verbatimSymlinks: true } as const;
  await mkdir(dirname(to), { recursive: true });
  for (let tries = 1; ; tries++) {
    // Never into one that is there: what is taken away below is only what was made here.
    await mkdir(to, { mode: o.mode ?? (await stat(from)).mode & 0o777 });
    try {
      for (const [i, part] of parts.entries()) {
        if (i > 0 && !(await stat(part).then(() => true, (e) => absent(e, false)))) continue;
        await cp(part, join(to, relative(from, part)), { ...how, filter: (src) => (src === part || !parts.includes(src)) && settled(src) });
      }
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || tries >= COPY_TRIES) throw e;
      await rm(to, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}

/**
 * A file's text, or null where there is no such file. Any other failure to read it (a disk's error, too many files open,
 * no permission) is thrown, never taken for no file: a store read as empty and written back would lose all it held (0809).
 */
export async function readIfThere(abs: string): Promise<string | null> {
  try {
    return await readFile(abs, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/** A file's bytes, or null where there is no such file; any other failure thrown, as readIfThere (0832). */
export async function readBytesIfThere(abs: string): Promise<Buffer | null> {
  try {
    return await readFile(abs);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/** readIfThere, at once: for a store read as it is asked for (0832). */
export function readIfThereSync(abs: string): string | null {
  try {
    return readFileSync(abs, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/**
 * Whether anything is at a path (a link itself, not where it points). Only "no such file" (or a folder on the way that
 * is a file) is nothing: any other failure to look (a disk's error, a permission) is thrown, never taken for a file
 * gone, which would be committed as deleted and deleted on every device (0832).
 */
export function isThere(abs: string): boolean {
  try {
    lstatSync(abs);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return false;
    throw e;
  }
}

/**
 * Whether something is at a path, following a link there as existsSync does (a link to nothing is nothing). Unlike
 * existsSync, only "no such file" (or a folder on the way that is a file) is nothing: any other failure to look (a disk's
 * error, a permission, too many files open) is thrown, never taken for a name free to write to, a file gone, or a key
 * never made (0832).
 */
export function isThereFollowing(abs: string): boolean {
  try {
    statSync(abs);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return false;
    throw e;
  }
}

/** isThere without stopping the host: only "no such file" is nothing, any other failure to look thrown (0832). */
export async function isThereAsync(abs: string): Promise<boolean> {
  return lstat(abs).then(() => true, (e) => absent(e, false));
}

/**
 * For a read's catch: `none` where there is no such file (or a folder on the way is a file), else the error thrown on, as a
 * failure to read is never taken for nothing there (0832): `.catch((e) => absent(e, []))`.
 */
export function absent<T>(e: unknown, none: T): T {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT' || code === 'ENOTDIR') return none;
  throw e;
}

/** The name a file that cannot be read as what it holds is set aside under, beside it. */
const asideName = (abs: string) => `${abs}.unreadable-${new Date().toISOString().replace(/[:.]/g, '-')}`;

/**
 * A file that could be read but not as what it should hold (not JSON, not its shape) set aside beside it
 * (`<name>.unreadable-<time>`), so that what is written in its place never writes over it (0809, 0832): where it went.
 */
export async function setAsideUnreadable(abs: string): Promise<string> {
  const to = asideName(abs);
  await rename(abs, to);
  return to;
}

/** setAsideUnreadable, at once. */
export function setAsideUnreadableSync(abs: string): string {
  const to = asideName(abs);
  renameSync(abs, to);
  return to;
}

/**
 * Written as writeAtomic writes it, saying what it wrote over: the file's bytes as they were the moment before it took
 * the name (a link to them made just before), or null where there was none (0809). Its caller, which read the file
 * before, tells from them whether something wrote there meanwhile (an editor, a sync program), and keeps that.
 */
export async function writeAtomicOver(abs: string, text: string | Buffer, o: { executable?: boolean; mode?: number } = {}): Promise<Buffer | null> {
  const was = join(dirname(abs), `.${basename(abs)}.kuraa-tmp-${randomBytes(4).toString('hex')}`);
  let linked = false;
  const justBefore = async () => {
    linked = await link(abs, was).then(() => true, () => false);
  };
  try {
    await writeAtomic(abs, text, { ...o, justBefore });
    return linked ? await readFile(was) : null;
  } finally {
    if (linked) await rm(was, { force: true });
  }
}

/**
 * A folder put on the disk itself before what it replaces goes (0809, 0818): each file in it synced, and each folder
 * (where the system lets one be), its own too; `within: false`, the folder's names alone (a file or folder renamed into
 * it). On Windows a file is synced only where it opens to be written (FlushFileBuffers refuses one opened to read, and
 * git's objects are read-only there): one that does not is left to the disk, never a reason to fail the move.
 */
export async function syncTree(dir: string, o: { within?: boolean } = {}): Promise<void> {
  if (o.within ?? true) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const at = join(dir, e.name);
      if (e.isDirectory()) await syncTree(at);
      else if (e.isFile()) await syncFile(at);
    }
  }
  // A folder's names: on Windows a folder cannot be opened so, and on macOS it gives nothing; not worth failing for.
  const fh = await open(dir, 'r').catch(() => null);
  if (fh) await fh.sync().catch(() => undefined).finally(() => void fh.close());
}

async function syncFile(at: string): Promise<void> {
  const windows = process.platform === 'win32';
  const fh = await open(at, windows ? 'r+' : 'r').catch((e: NodeJS.ErrnoException) => {
    if (windows && (e.code === 'EPERM' || e.code === 'EACCES' || e.code === 'EBUSY')) return null;
    throw e;
  });
  if (!fh) return;
  try {
    await fh.sync();
  } finally {
    await fh.close();
  }
}

/**
 * A folder its owner alone may open (0579): made so where it is not there, made so where others may read it (a folder
 * made before, at the system's default, 0755). On a Mac and Linux only: Windows keeps a person's profile to them. A
 * folder of another user's, or a link, is left as it is.
 */
export async function keepToOwner(abs: string): Promise<void> {
  if (process.platform === 'win32') return;
  await mkdir(abs, { recursive: true, mode: 0o700 });
  const s = await lstat(abs);
  if (!s.isDirectory() || (process.getuid && s.uid !== process.getuid())) return;
  if ((s.mode & 0o077) !== 0) await chmod(abs, 0o700);
}

/**
 * A folder made where the folder it goes in is there, never that one too: a workspace's `.git/kuraa`, so that what is
 * written there late (a record a device sent as the workspace was taken away) fails rather than make its folder again,
 * holding nothing of git (0151). One there already is fine.
 */
export async function makeFolderIn(abs: string): Promise<void> {
  try {
    await mkdir(abs);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
  }
}

/**
 * Whether a folder is at a path (not a link to one). As isThere: a failure to look but "no such file" is thrown (0832),
 * never a folder taken for gone, and its documents with it.
 */
export function isFolder(abs: string): boolean {
  try {
    return lstatSync(abs).isDirectory();
  } catch (e) {
    return absent(e, false);
  }
}

/**
 * Whether something is at a path, not following a link there (a link to nothing is something). As isThere: a failure to
 * look is thrown, never taken for a name free to write to (0832).
 */
export function present(abs: string): boolean {
  return isThere(abs);
}

/**
 * Whether something is at a path, following a link there as existsSync does (a link to nothing is nothing), without
 * stopping the host. Any failure to look is taken for nothing there: for what is only shown or looked for. Where a wrong
 * answer would write, delete or commit (the saving path: a room's file, a copy waiting for its history), isThereAsync,
 * which throws what is not "no such file" (0832, 1000 R3).
 */
export async function exists(abs: string): Promise<boolean> {
  return access(abs).then(() => true, () => false);
}

/**
 * The most a file added to a folder may be (0297): 50 MB, where GitHub starts to warn of a file, since git keeps every
 * version of it for good, on every device the workspace goes to. Here, not in writing.ts, which brings the API's
 * schemas (zod's whole `z`), so that the notes host, which commits what is written outside (outside-files.ts), need not.
 */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** The largest file the file list reads for its title and conflicts (Host.treeEntry): larger ones are listed without them. */
export const TREE_READ_MOST = 8 * 1024 * 1024;

/** What a folder moved to another disk is set aside as, while it is removed (moveFolder): `.git.kuraa-moved-away-3f9a2c`. */
export const MOVED_AWAY = '.kuraa-moved-away-';

/**
 * Move a folder, or copy and remove it where it cannot be moved (another disk): every folder Kuraa moves goes so (1089).
 * Copied, it is copied under a name of its own beside where it goes, put on the disk itself, and only then given its name
 * and the original removed (0809): a copy cut short (a full disk, a stop) is never where the folder is looked for, and the
 * original is never removed before the copy is whole and lasting.
 */
export async function moveFolder(from: string, to: string): Promise<void> {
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
  await rm(gone, { recursive: true, force: true, maxRetries: 5 });
}
