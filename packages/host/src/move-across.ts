// A file or folder moved to another workspace of the same hub (0393): copied into the other workspace, committed
// there, and only then taken out of this one, so that a move cut off part way leaves two copies, never none. What a
// move within a workspace carries goes with it (its companion folders, 0082; its own files, 0109; a folder's order
// file, 0093); what belongs to the workspace it leaves does not: its history stays there, its permissions and spaces
// are not carried (it takes those of the folder it lands in), and links to it from documents left behind are left as
// they are, and said. Someone else's own files beside a document (their comments, 0082) go with it where the other
// workspace lets this person add them (one shared with no one); where it does not, or where this one keeps them
// theirs, they stay here.

import { lstatSync } from 'node:fs';
import { readFile, readdir, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ownerOf } from '@kuraa-writer/feature-kit';
import { filesFolderOf } from '@kuraa-writer/kernel';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { followOrders, ordersAfterDelete } from './order.js';

/** The most a move carries at once, in bytes: it is read whole before it is written. */
export const MAX_MOVE_BYTES = 512 * 1024 * 1024;

/** What became of a move: where it went, documents here whose links to it were left as they were, and others' own files that stayed. */
export interface MovedAcross {
  path: string;
  left: string[];
  stayed: string[];
}

/** Whether something is at a path, a link (even one pointing nowhere) included. */
function lexists(abs: string): boolean {
  try {
    lstatSync(abs);
    return true;
  } catch {
    return false;
  }
}

/** Remove the empty folders under a folder, and it if that leaves it empty. */
async function removeEmptyFolders(abs: string): Promise<void> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(abs, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) if (e.isDirectory()) await removeEmptyFolders(join(abs, e.name));
  await rmdir(abs).catch(() => undefined);
}

/**
 * Move `path` (a file, or a folder with everything in it) from the workspace `from` into `folder` ('' the top) of the
 * workspace `to`. `names` are the two workspaces' names, for the commits.
 */
export async function moveAcross(from: Host, path: string, to: Host, folder: string, names: { from: string; to: string }): Promise<MovedAcross> {
  const rel = from.relPath(path.replace(/\/+$/, ''), { link: 'self' });
  const into = folder.replace(/\/+$/, '');
  if (!rel || rel === '.kuraa' || rel.startsWith('.kuraa/')) throw new HttpError(400, 'That is not a file or folder of the workspace’s to move');
  const abs = from.resolvePath(rel, { link: 'self' });
  if (!lexists(abs)) throw new HttpError(404, 'No such file or folder');
  const stat = lstatSync(abs);
  if (stat.isSymbolicLink()) throw new HttpError(400, 'A link cannot be moved to another workspace');
  const isFolder = stat.isDirectory();
  const dest = `${into ? `${into}/` : ''}${rel.slice(rel.lastIndexOf('/') + 1)}`;
  if (lexists(to.resolvePath(to.relPath(dest), { link: 'self' }))) throw new HttpError(409, `${dest} is there already in ${names.to}`);
  const target = (p: string) => dest + p.slice(rel.length);

  // What goes: a folder's files, all of them; a file, with what is kept beside it (its companions, everyone's own files
  // in them, and its own files).
  const listed = await from.listFiles();
  const own = filesFolderOf(rel);
  // Those on the disk: git's list may still name one deleted a moment ago.
  const paths = (isFolder
    ? listed.filter((p) => p.startsWith(`${rel}/`))
    : [rel, ...(await from.features.filesOf(rel)), ...listed.filter((p) => p.startsWith(`${own}/`))]).filter((p) => lexists(from.resolvePath(p, { link: 'self' })));
  for (const p of paths) {
    if (lstatSync(from.resolvePath(p, { link: 'self' }), { throwIfNoEntry: false })?.isSymbolicLink()) throw new HttpError(400, `${p} is a link: a link cannot be moved to another workspace`);
  }
  // Each must be this person's to take out of here, but others' own files (which then stay).
  const mayTake = async (p: string) => !from.peers || (await from.peers.access(p)).canWrite;
  for (const p of paths) {
    if (!ownerOf(p) && !(await mayTake(p))) throw new HttpError(403, `You may not move ${p} out of ${names.from}`);
  }
  // Others' own files go only where the other workspace lets this person add them; theirs are judged there, as here.
  const carried: string[] = [];
  for (const p of paths) {
    if (ownerOf(p) && to.peers && !(await to.peers.access(target(p))).canWrite) continue;
    carried.push(p);
  }

  let result: MovedAcross | null = null;
  await from.serial(async () => {
    await from.requireWritable();
    // Saved first: what is typed in it is in the file before it is read.
    if (isFolder) await from.dropRoomsUnder(rel);
    else await from.dropRoom(rel);
    for (const c of from.features.foldersOf(rel)) await from.dropRoomsUnder(c);
    await from.dropRoomsUnder(own);
    let size = 0;
    const files: { path: string; bytes: Uint8Array }[] = [];
    for (const p of carried) {
      const bytes = await readFile(from.resolvePath(p, { link: 'self' }));
      size += bytes.length;
      if (size > MAX_MOVE_BYTES) throw new HttpError(413, `That is more than ${MAX_MOVE_BYTES / 1024 / 1024} MB to move at once: move what is in it a part at a time`);
      files.push({ path: target(p), bytes });
    }
    // Documents here that link to it, left as they are (they would lead nowhere now): found as a move within the
    // workspace finds those it would write again.
    const gone = `.kuraa/moved-away/${rel}`;
    const moving = new Set(paths);
    const inside = (p: string) => p === rel || p.startsWith(`${rel}/`) || moving.has(p);
    const left = (await from.rewriteReferences([[rel, gone]], async () => false)).left.filter((p) => !inside(p));
    // There first: refused there (a name taken meanwhile, a folder this person may not add to), nothing changes here.
    if (files.length) await to.createFiles(files, { message: `Move ${rel} here from ${names.from}`, asIs: true });
    // Then out of here: what went, but others' own files this workspace keeps theirs.
    const taken: string[] = [];
    const stayed: string[] = [];
    const going = new Set(carried);
    for (const p of paths) {
      if (going.has(p) && (!ownerOf(p) || (await mayTake(p)))) taken.push(p);
      else stayed.push(p);
    }
    for (const p of taken) await rm(from.resolvePath(p, { link: 'self' }), { force: true, maxRetries: 5 });
    if (isFolder) await removeEmptyFolders(abs);
    else for (const f of [...from.features.foldersOf(rel), own]) await removeEmptyFolders(from.resolvePath(f, { link: 'self' }));
    await from.commitPaths(taken, `Move ${rel} to ${names.to}`);
    result = { path: dest, left, stayed };
  });
  await followOrders(from, (orders) => ordersAfterDelete(orders, rel), `Order after moving ${rel} to ${names.to}`);
  void from.features.emit('delete', { path: rel, folder: isFolder });
  return result!;
}
