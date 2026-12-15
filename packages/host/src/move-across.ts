// A file or folder moved to another workspace of the same hub (0393): copied into the other workspace, committed
// there, and only then taken out of this one, so that a move cut off part way leaves two copies, never none. What a
// move within a workspace carries goes with it (its companion folders, 0082; its own files, 0109; a folder's order
// file, 0093); what belongs to the workspace it leaves does not: its history stays there, its permissions and spaces
// are not carried (it takes those of the folder it lands in), and links to it from documents left behind are left as
// they are, and said. Someone else's own files beside a document (their comments, 0082) go with it where the other
// workspace lets this person add them (one shared with no one); where it does not, or where this one keeps them
// theirs, they stay here. Once there, the workspace it lands in is told what arrived and from where (0798,
// `kuraa.moved-in`), so that what of a component's own it needs can follow it (coding: the codes its codings name).

import { lstatSync } from 'node:fs';
import { lstat, readdir, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ownerOf } from '@kuraa-writer/feature-kit';
import { filesFolderOf, isAppPath } from '@kuraa-writer/kernel';
import { HttpError } from './errors.js';
import { workspaceKey } from './imports.js';
import type { HostPorts } from './host-ports.js';
import { followOrders, ordersAfterDelete } from './order.js';

/** What a move across workspaces needs of each host (0792 R1: its port). */
type AcrossHost = Pick<HostPorts, 'commitIntoSpace' | 'commitPaths' | 'createFiles' | 'dropRoom' | 'dropRoomsUnder' | 'features' | 'git' | 'listFiles' | 'log' | 'peers' | 'readPathBytes' | 'relPath' | 'requireWritable' | 'resolvePath' | 'rewriteReferences' | 'serial' | 'workspaceFiles'>;

/** The most a move carries at once, in bytes: it is read whole before it is written. */
export const MAX_MOVE_BYTES = 512 * 1024 * 1024;

/**
 * What became of a move: where it went, documents here whose links to it were left as they were, others' own files that
 * stayed, and what the components there did as it arrived (0798: codes brought to the codebook), in sentences.
 */
export interface MovedAcross {
  path: string;
  left: string[];
  stayed: string[];
  notes: string[];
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

/** Nothing there (as lstatSync's `throwIfNoEntry: false` has it): undefined; any other error thrown. */
function noEntry(e: NodeJS.ErrnoException): undefined {
  if (e.code === 'ENOENT' || (process.platform === 'win32' && e.code === 'ENOTDIR')) return undefined;
  throw e;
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

/** A move checked, before anything is done: what goes, and where. */
interface Planned {
  rel: string;
  abs: string;
  isFolder: boolean;
  dest: string;
  own: string;
  /** Every file that goes with it, here. */
  paths: string[];
  /** Those of them that go there (others' own files only where the other workspace lets this person add them). */
  carried: string[];
  target: (p: string) => string;
}

/** Whether this person may take a file out of a workspace. */
const mayTakeFrom = (from: AcrossHost) => async (p: string) => !from.peers || (await from.peers.access(p)).canWrite;

/**
 * Move `path` (a file, or a folder with everything in it) from the workspace `from` into `folder` ('' the top) of the
 * workspace `to`. `names` are the two workspaces' names, for the commits.
 */
export async function moveAcross(from: AcrossHost, path: string, to: AcrossHost, folder: string, names: { from: string; to: string }): Promise<MovedAcross> {
  const { landed, ...moved } = await carry(from, to, await plan(from, path, to, folder, names), names);
  return { ...moved, notes: await toldOfArrival(from, to, landed, names) };
}

/** The workspace moved into told what arrived, and from where (0798): what its components say they did. */
async function toldOfArrival(from: AcrossHost, to: AcrossHost, landed: string[], names: { from: string; to: string }): Promise<string[]> {
  if (!landed.length) return [];
  const key = await workspaceKey(from).catch(() => null);
  return key ? to.features.movedIn(landed, { workspace: key, name: names.from }) : [];
}

/** What became of several moved at once: where each went, and what they left behind, as for one. */
export interface MovedAllAcross {
  paths: string[];
  left: string[];
  stayed: string[];
  notes: string[];
}

/**
 * Several files and folders chosen together (0150) moved into one folder ('' the top) of another workspace: each
 * checked before any goes (a name taken there, two of one name, a link, one not this person's to move), so that one
 * refused moves none; then each moved as one is, in turn. What is in a folder moved, or kept beside a document moved,
 * goes with it, and is not moved again.
 */
export async function moveAllAcross(from: AcrossHost, paths: string[], to: AcrossHost, folder: string, names: { from: string; to: string }): Promise<MovedAllAcross> {
  const rels = [...new Set(paths.map((p) => p.replace(/\/+$/, '')).filter(Boolean))];
  const within = (p: string, r: string) => p.startsWith(`${r}/`);
  const outer = rels.filter((p) => !rels.some((r) => r !== p && within(p, r)));
  if (!outer.length) throw new HttpError(400, 'Nothing to move');
  const plans: Planned[] = [];
  for (const p of outer) plans.push(await plan(from, p, to, folder, names));
  // Kept beside one that is moved (a companion, its own files): goes with it.
  const carriedBy = (q: Planned, p: string) => q.paths.some((f) => f === p || within(f, p));
  const going = plans.filter((p) => !plans.some((q) => q !== p && carriedBy(q, p.rel)));
  const dests = new Set<string>();
  for (const p of going) {
    if (dests.has(p.dest)) throw new HttpError(409, `Two named ${p.dest.slice(p.dest.lastIndexOf('/') + 1)} cannot both go into ${folder.replace(/\/+$/, '') || 'the top level'} of ${names.to}`);
    dests.add(p.dest);
  }
  const moved: Carried[] = [];
  for (const p of going) moved.push(await carry(from, to, p, names));
  const notes = await toldOfArrival(from, to, moved.flatMap((m) => m.landed), names);
  // A document linking to one moved, itself moved after: not left behind.
  const gone = (d: string) => going.some((p) => d === p.rel || within(d, p.rel) || p.paths.includes(d));
  return {
    paths: moved.map((m) => m.path),
    left: [...new Set(moved.flatMap((m) => m.left))].filter((d) => !gone(d)),
    stayed: moved.flatMap((m) => m.stayed),
    notes,
  };
}

/** A move of `path` into `folder` ('' the top) of `to`, checked: refused (HttpError) where it cannot be done. */
async function plan(from: AcrossHost, path: string, to: AcrossHost, folder: string, names: { from: string; to: string }): Promise<Planned> {
  const rel = from.relPath(path.replace(/\/+$/, ''), { link: 'self' });
  const into = folder.replace(/\/+$/, '');
  if (!rel || isAppPath(rel)) throw new HttpError(400, 'That is not a file or folder of the workspace’s to move');
  const abs = from.resolvePath(rel, { link: 'self' });
  if (!lexists(abs)) throw new HttpError(404, `No such file or folder: ${rel}`);
  const stat = await lstat(abs);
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
    if ((await lstat(from.resolvePath(p, { link: 'self' })).catch(noEntry))?.isSymbolicLink()) throw new HttpError(400, `${p} is a link: a link cannot be moved to another workspace`);
  }
  // Each must be this person's to take out of here, but others' own files (which then stay).
  const mayTake = mayTakeFrom(from);
  for (const p of paths) {
    if (!ownerOf(p) && !(await mayTake(p))) throw new HttpError(403, `You may not move ${p} out of ${names.from}`);
  }
  // Others' own files go only where the other workspace lets this person add them; theirs are judged there, as here.
  const carried: string[] = [];
  for (const p of paths) {
    if (ownerOf(p) && to.peers && !(await to.peers.access(target(p))).canWrite) continue;
    carried.push(p);
  }
  return { rel, abs, isFolder, dest, own, paths, carried, target };
}

/** A move done, before the workspace it went to is told: what became of it, and the paths it landed at there. */
type Carried = Omit<MovedAcross, 'notes'> & { landed: string[] };

/** A move checked (`plan`) done: there first, then out of here. */
async function carry(from: AcrossHost, to: AcrossHost, planned: Planned, names: { from: string; to: string }): Promise<Carried> {
  const { rel, abs, isFolder, dest, own, paths, carried, target } = planned;
  const mayTake = mayTakeFrom(from);

  let result: Carried | null = null;
  await from.serial(async (turn) => {
    await from.requireWritable();
    // Saved first: what is typed in it is in the file before it is read.
    if (isFolder) await from.dropRoomsUnder(rel);
    else await from.dropRoom(rel);
    for (const c of from.features.foldersOf(rel)) await from.dropRoomsUnder(c);
    await from.dropRoomsUnder(own);
    let size = 0;
    const files: { path: string; bytes: Uint8Array }[] = [];
    for (const p of carried) {
      const bytes = await from.readPathBytes(p);
      size += bytes.length;
      if (size > MAX_MOVE_BYTES) throw new HttpError(413, `That is more than ${MAX_MOVE_BYTES / 1024 / 1024} MB to move at once: move what is in it a part at a time`);
      files.push({ path: target(p), bytes });
    }
    // Documents here that link to it, left as they are (they would lead nowhere now): found as a move within the
    // workspace finds those it would write again.
    const gone = `.kuraa/moved-away/${rel}`;
    const moving = new Set(paths);
    const inside = (p: string) => p === rel || p.startsWith(`${rel}/`) || moving.has(p);
    const left = (await from.rewriteReferences(turn, [[rel, gone]], async () => false)).left.filter((p) => !inside(p));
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
    result = { path: dest, left, stayed, landed: files.map((f) => f.path) };
  });
  await followOrders(from, (orders) => ordersAfterDelete(orders, rel), `Order after moving ${rel} to ${names.to}`);
  void from.features.emit('delete', { path: rel, folder: isFolder });
  return result!;
}
