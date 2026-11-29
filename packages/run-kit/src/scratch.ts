// Scratch folders: a process's to write, so whatever it left there (all it was
// allowed to write, folders closed to everyone) must not be the next process's,
// nor stop it from starting (0135).
import { randomBytes } from 'node:crypto';
import { chmod, lstat, mkdir, readdir, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/**
 * Remove what is in a folder, keeping the folder: Podman on a Mac can see a
 * folder removed and made again moments later as missing. A folder closed to
 * its owner (`Sys.chmod("/scratch/a", "000")`) is opened first. Throws if
 * something in it cannot be removed even so.
 */
export async function emptyDir(dir: string): Promise<void> {
  try {
    await removeAll(dir);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code !== 'EACCES' && code !== 'EPERM') throw e;
    await openUp(dir);
    await removeAll(dir);
  }
}

async function removeAll(dir: string): Promise<void> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw e;
  }
  await Promise.all(names.map((n) => rm(join(dir, n), { recursive: true, force: true })));
}

/** Give its owner back a folder and every folder in it (a link is never followed: it is removed as a link). */
async function openUp(dir: string): Promise<void> {
  const st = await lstat(dir).catch(() => null);
  if (!st?.isDirectory()) return;
  await chmod(dir, (st.mode & 0o777) | 0o700).catch(() => undefined);
  const found = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of found) if (e.isDirectory()) await openUp(join(dir, e.name));
}

/** A fresh folder made beside one that could not be emptied: its name, a dot, eight hex digits. */
const FRESH = /^\.[0-9a-f]{8}$/;

/**
 * A scratch folder, there and empty: `dir`, made if need be and emptied
 * (emptyDir). If it cannot be emptied (files that are not this user's to
 * remove), a fresh folder beside it, and that one's path: what code left behind
 * never stops the next process. Fresh folders made before are removed, as far
 * as they can be. One caller at a time for a folder.
 */
export async function emptiedDir(dir: string, empty: (dir: string) => Promise<void> = emptyDir): Promise<string> {
  await mkdir(dir, { recursive: true });
  const parent = dirname(dir);
  const name = basename(dir);
  for (const n of await readdir(parent).catch(() => [] as string[])) {
    if (!n.startsWith(name) || !FRESH.test(n.slice(name.length))) continue;
    const old = join(parent, n);
    await emptyDir(old).then(() => rm(old, { recursive: true, force: true })).catch(() => undefined);
  }
  try {
    await empty(dir);
    return dir;
  } catch {
    const fresh = `${dir}.${randomBytes(4).toString('hex')}`;
    await mkdir(fresh);
    return fresh;
  }
}
