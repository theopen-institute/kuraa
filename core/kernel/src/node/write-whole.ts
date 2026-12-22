// A file written whole or not at all (0338, 0818), the one way: the host's (src/base/files.ts gives it on) and a
// component's that writes a workspace file itself (run-kit's writeWorkspaceFile, through ConfinedPaths.write; 1000 R3).
// The kernel's Node half: on Node, and in Bare on a phone, whose bundle maps `node:*` to its own (0265); never on a page.
import { randomBytes } from 'node:crypto';
import { link, lstat, open, rename, rm, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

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
 * Write a file whole or not at all: a new file beside it, on the disk for sure, then renamed over it. With the
 * permissions the file had (a script stays one, a private file private, and git commits no change of mode), or
 * as a commit has it (`executable`: a space's file brought in), or as `mode` says (0600: a key, readable by its owner
 * alone, from the moment it is made). The one way the host writes a file whole (0338): its temporary name is one the
 * watcher and the leftover sweep know (`.kuraa-tmp-`), it never follows a link (0037: renamed over it, not into
 * where it points), and a busy file on Windows is waited for (renameOver). `exclusive`: made only where nothing is there
 * (as `writeFile`'s `wx`), else EEXIST and nothing written: linked to its name, which fails where one is (0613 L7).
 */
export async function writeAtomic(abs: string, text: string | Uint8Array, o: { executable?: boolean; mode?: number; exclusive?: boolean; justBefore?: () => Promise<void> } = {}): Promise<void> {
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

/** A file written aside given its name only where nothing has it: linked (EEXIST where one is), the one aside let go. */
async function placeExclusive(tmp: string, abs: string): Promise<void> {
  try {
    await link(tmp, abs);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    // A disk that keeps no links (some shared or removable ones): looked at, then renamed, a moment apart.
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    // Free only where there is no such file (0832): one that could not be looked at is never renamed over.
    const there = await lstat(abs).then(
      () => true,
      (e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return false;
        throw e;
      },
    );
    if (there) throw Object.assign(new Error(`EEXIST: file already exists, ${abs}`), { code: 'EEXIST' });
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
