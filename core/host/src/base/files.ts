// Files and names that work on every computer a workspace goes to, Windows too. In the sync core's leaf (src/base,
// 0792 R2).
import { isUtf8 } from 'node:buffer';
import { randomBytes } from './crypto.js';
import { constants, lstatSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { access, chmod, link, lstat, mkdir, open, readdir, readFile, rename, rm, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { HttpError } from './errors.js';

/** Names Windows keeps for devices, with or without an extension (nul.txt is the device too). */
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;

/** Whether Windows keeps this name (one path segment) for a device. */
export function reservedName(name: string): boolean {
  return RESERVED.test(name);
}

/**
 * Whether a path, or a name, has a character no workspace path has (0966): a backslash, a folder's separator on Windows
 * (so that `a\b` there is another file than the `a\b` a Mac may name), or a control character (a new line, a tab,
 * DEL). Refused in what other devices send (objectCheck.ts, gate.ts) and by the host's paths (workspace-paths.ts), and
 * left out of the workspace's files where one is made outside the app.
 */
export const unnameable = (path: string): boolean => /[\\\x00-\x1f\x7f]/.test(path);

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

const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);

/**
 * Rename `from` over `to`. On Windows that fails while another program has `to`
 * open (a virus scanner, the search indexer, an editor), or another rename onto
 * it is under way, usually only for a moment: try again for about a second.
 */
export async function renameOver(from: string, to: string): Promise<void> {
  for (let wait = 10; ; wait *= 2) {
    try {
      return await rename(from, to);
    } catch (e) {
      if (process.platform !== 'win32' || !BUSY.has((e as NodeJS.ErrnoException).code ?? '') || wait > 1000) throw e;
      await new Promise((r) => setTimeout(r, wait));
    }
  }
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
 * Give a file written to be renamed over another (`fh`, open) the permissions
 * that one has: a script stays one, a file only its owner reads stays so, and
 * git sees no change of mode. Where nothing is there, or a link, the new file's
 * own, as the umask makes them. `executable`: as a commit has the file (a
 * space's, brought in: 0066), execute set where it may be read, or taken away.
 */
export async function keepMode(fh: FileHandle, target: string, executable?: boolean): Promise<void> {
  // eslint-disable-next-line kuraa/read-not-absent -- only the file's mode
  const there = await lstat(target).catch(() => null);
  const was = there?.isFile() ? there : null;
  let mode = (was ?? (await fh.stat())).mode & 0o7777;
  if (executable === true) mode |= (mode & 0o444) >> 2;
  else if (executable === false) mode &= ~0o111;
  if (was || executable !== undefined) await fh.chmod(mode);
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
 * Write a file whole or not at all: a new file beside it, on the disk for sure, then renamed over it. With the
 * permissions the file had (a script stays one, a private file private, and git commits no change of mode), or
 * as a commit has it (`executable`: a space's file brought in), or as `mode` says (0600: a key, readable by its owner
 * alone, from the moment it is made). The one way the host writes a file whole (0338): its temporary name is one the
 * watcher and the leftover sweep know (`.kuraa-tmp-`), it never follows a link (0037: renamed over it, not into
 * where it points), and a busy file on Windows is waited for (renameOver). `exclusive`: made only where nothing is there
 * (as `writeFile`'s `wx`), else EEXIST and nothing written: linked to its name, which fails where one is (0613 L7).
 */
export async function writeAtomic(abs: string, text: string | Buffer, o: { executable?: boolean; mode?: number; exclusive?: boolean; justBefore?: () => Promise<void> } = {}): Promise<void> {
  const tmp = join(dirname(abs), `.${basename(abs)}.kuraa-tmp-${randomBytes(4).toString('hex')}`);
  try {
    const fh = await open(tmp, 'wx', o.mode ?? 0o666);
    try {
      if (o.mode !== undefined) await fh.chmod(o.mode);
      else await keepMode(fh, abs, o.executable);
      await fh.writeFile(text);
      await fh.sync();
    } finally {
      await fh.close();
    }
    await o.justBefore?.();
    if (o.exclusive) await placeExclusive(tmp, abs);
    else await renameOver(tmp, abs);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  await syncFolder(dirname(abs));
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

/** A file written aside given its name only where nothing has it: linked (EEXIST where one is), the one aside let go. */
async function placeExclusive(tmp: string, abs: string): Promise<void> {
  try {
    await link(tmp, abs);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    // A disk that keeps no links (some shared or removable ones): looked at, then renamed, a moment apart.
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    // Free only where there is no such file (0832): one that could not be looked at is never renamed over.
    if (await lstat(abs).then(() => true, (e) => absent(e, false))) throw Object.assign(new Error(`EEXIST: file already exists, ${abs}`), { code: 'EEXIST' });
    return renameOver(tmp, abs);
  }
  await rm(tmp, { force: true });
}

/**
 * A folder's names made to last (fsync), a file renamed into it: on Linux, where a rename is on the disk only once its
 * folder is. Not on macOS, where it doubled a small write (2.5 ms to 5, measured 2026-12-10): Node's sync there is
 * F_FULLFSYNC (libuv's), which puts the drive's cache on the disk itself, so the file's own sync before its rename has
 * its bytes there, and APFS keeps its renames in order in its journal: a stop leaves the old file or the new, each
 * whole (0832: the word here before, that no sync on macOS reaches the disk, was wrong). Nor on Windows, where a folder
 * cannot be opened so. Not worth failing a write for.
 */
async function syncFolder(dir: string): Promise<void> {
  if (process.platform !== 'linux' && process.platform !== 'android') return;
  const fh = await open(dir, 'r').catch(() => null);
  if (!fh) return;
  await fh.sync().catch(() => undefined);
  await fh.close().catch(() => undefined);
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

/** Whether something is at a path, following a link there as existsSync does (a link to nothing is nothing), without stopping the host. */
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
