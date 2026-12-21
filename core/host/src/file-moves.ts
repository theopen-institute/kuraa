// A file or folder renamed, moved or deleted as the file tree does it (0093, 0109, 0069, 0397): the host's, called by
// its routes (`PATCH /api/files`, `DELETE /api/files`) and by a feature's workspace part (`ctx.rename`, `ctx.remove`:
// kuraa.host 6.1, 0465), so both do it one way.
import { randomBytes } from './base/crypto.js';
import { lstat, mkdir, readdir, rmdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { ownerOf } from '@kuraa-writer/host-kit';
import { filesFolderOf } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { HttpError, NotAllowed } from './base/errors.js';
import { exists, isThere, renameOver, unportablePath } from './base/files.js';
import type { HostPorts } from './host-ports.js';
import type { Turn } from './base/serial.js';
import { movedTrailer } from './merging.js';
import type { OnBase } from './committer.js';
import { followOrders, orderFileOf, ordersAfterDelete, ordersAfterRename, readOrders } from './order.js';

/** What renaming and deleting need of the host (0792 R1: its port). */
export type MovesHost = Pick<HostPorts, 'branchName' | 'carrySpaces' | 'checkTitle' | 'commitIntoSpace' | 'commitPaths' | 'deleted' | 'dropRoom' | 'dropRoomsUnder' | 'features' | 'git' | 'listFiles' | 'log' | 'peers' | 'requireWritable' | 'resolvePath' | 'rewriteReferences' | 'serial' | 'setTitle' | 'spaceOf' | 'spaces' | 'typeFor' | 'workspaceFiles'>;

/** Whether something is at a path, a link (even one pointing nowhere) included. */
export function lexists(abs: string): boolean {
  // A failure to look but "no such file" is thrown (0832): never taken for a name free to move or write to.
  return isThere(abs);
}

/** Refuse a new name that some computer the workspace goes to could not hold (files.ts). */
export function checkPortable(path: string): void {
  const why = unportablePath(path);
  if (why) throw new HttpError(400, why);
}

/**
 * What a move's commit says on the workspace's own branch where some of what moved is in a space (0960): a file there,
 * or a folder only its files are in. Its readers may not read it, so the commit there names none of its paths: no
 * message saying it, no `Kuraa-Moved` trailer, which a merge of the workspace's own branch never needs for a file it
 * does not hold (0222; the space's own commit says it). The moves of what the branch holds are said as ever. Undefined
 * where nothing that moved is in a space: the commit says the same everywhere. `what`: what moved, as the message says
 * it. Asked before the moves are carried.
 */
export async function movesOnBase(host: Pick<MovesHost, 'git' | 'spaces'>, pairs: readonly (readonly [string, string])[], what: string): Promise<OnBase | undefined> {
  const entries = host.spaces?.ids().length ? host.spaces.entries() : [];
  if (!entries.length) return undefined;
  const inSpace = (p: string) => entries.some(([f]) => f === p || f.startsWith(`${p}/`));
  const asked = pairs.filter(([from]) => inSpace(from)).map(([from]) => from);
  if (!asked.length) return undefined;
  // What the branch holds at a path, or under it (a folder some of whose files are the workspace's own), is its to say.
  const held = (await host.git.list('HEAD', { recursive: true, paths: asked, mayFail: true })).map((e) => e.path);
  const onBase = (p: string) => held.some((h) => h === p || h.startsWith(`${p}/`));
  const unsaid = pairs.filter(([from]) => asked.includes(from) && !onBase(from));
  if (!unsaid.length) return undefined;
  const said = pairs.filter((p) => !unsaid.includes(p));
  return { message: `Links follow ${what}`, extra: said.map(([a, b]) => movedTrailer(a, b)) };
}

/**
 * Refused before anything is written (1000 R1), where this person may not change one of the paths a move or delete
 * changes, as the gate will judge its commit (Peers.mayChangeHere): a file, or each file in a folder but others' own
 * files (0082: kept where they are by a delete, carried unchanged with their documents by a move, which the gate takes
 * from anyone). `to`: where a move takes them.
 */
async function mayChangeAll(host: Pick<MovesHost, 'features' | 'listFiles' | 'peers'>, path: string, isFolder: boolean, to?: string): Promise<void> {
  const peers = host.peers;
  if (!peers) return;
  const me = host.features.person();
  const files = isFolder ? (await host.listFiles()).filter((p) => p.startsWith(`${path}/`) && (ownerOf(p) === null || ownerOf(p) === me)) : [];
  for (const p of [path, ...files]) {
    if (!(await peers.mayChangeHere(p))) throw new NotAllowed(`You may not change ${p}`);
    const next = to === undefined ? null : `${to}${p.slice(path.length)}`;
    if (next !== null && !(await peers.mayChangeHere(next))) throw new NotAllowed(`You may not make ${next}`);
  }
}

/** Remove the empty folders under a folder, and it if that leaves it empty. */
async function removeEmptyFolders(abs: string): Promise<void> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(abs, { withFileTypes: true });
    // eslint-disable-next-line kuraa/read-not-absent -- nothing removed
  } catch {
    return;
  }
  for (const e of entries) if (e.isDirectory()) await removeEmptyFolders(join(abs, e.name));
  await rmdir(abs).catch(() => undefined);
}

/** Whether two paths name one file (or folder): the same one on disk, as on a file system that ignores case. */
async function sameFile(a: string, b: string): Promise<boolean> {
  try {
    const x = await lstat(a);
    const y = await lstat(b);
    return x.ino === y.ino && x.dev === y.dev;
    // eslint-disable-next-line kuraa/read-not-absent -- errs toward a clash, refused
  } catch {
    return false;
  }
}

/**
 * A file or folder renamed or moved, as the file tree does it: its companions and own files with it, its spaces'
 * files where they go (0069), references to it following (0109), the orders following (0093), one commit (credited to
 * `by`, where given; `message` where given, else said as a move or a rename). `title` (a document's): set in the same
 * commit; `to` the same as `from`, only the title. Relative paths, as the host has them. Throws an `HttpError` saying
 * why where it cannot be (nothing there, something at `to`, not portable, a folder into itself, permissions).
 */
export async function renameFile(host: MovesHost, from: string, to: string, o: { title?: string; message?: string; by?: PresenceUser[] } = {}): Promise<{ commit: string | null; left: string[] }> {
  const title = o.title;
  // A link is renamed itself (never what it points to).
  const absFrom = host.resolvePath(from, { link: 'self' });
  const absTo = host.resolvePath(to);
  if (!lexists(absFrom)) throw new HttpError(404, 'No such file or folder');
  if (title !== undefined) {
    // Checked as the kind of file it will be (a text file renamed to a document gets its first title).
    if (!host.typeFor(to)?.header?.title) throw new HttpError(400, `${to} would not be a document with a title`);
    await host.checkTitle(from, title, to);
  }
  if (to === from) {
    if (title === undefined) throw new HttpError(400, 'Nothing to change');
    const commit = await host.serial(async (turn) => {
      await host.requireWritable();
      await host.setTitle(turn, from, title);
      return host.commitPaths(turn, [from], o.message ?? `Retitle ${from}: ${title}`, o.by ?? []);
    });
    return { commit, left: [] };
  }
  checkPortable(to);
  // Only the case changed (drama to Drama): on a file system that ignores case (macOS, Windows) the new
  // name is there already, as this same file, and is no clash.
  const caseOnly = from.toLowerCase() === to.toLowerCase() && (await sameFile(absFrom, absTo));
  if ((await exists(absTo)) && !caseOnly) throw new HttpError(409, `${to} already exists`);
  // A folder moves with everything in it, but never into itself.
  const isFolder = (await lstat(absFrom)).isDirectory();
  if (isFolder && to.startsWith(`${from}/`)) throw new HttpError(400, 'A folder cannot move into itself');
  // Only the folder changed: a move. Otherwise (the name changed too) a rename.
  const moveOnly = dirname(from) !== dirname(to) && basename(from) === basename(to);
  // Its permissions go with it (0069): refused, rather than left behind, where this person cannot carry them.
  const why = host.peers ? await host.peers.whyNotMove(from, isFolder) : null;
  if (why) throw new HttpError(403, why);
  // Not this person's to change (1000 R1): refused as they ask, not committed and found not kept after.
  await mayChangeAll(host, from, isFolder, to);
  // What is kept beside a file goes with it (0082): its companion folders, everyone's files in them, unchanged; a folder's go with it anyway.
  // And its own files (0109: `report.md.files/`), all of them.
  const companions = isFolder ? [] : [...host.features.foldersOf(from), filesFolderOf(from)].filter((c) => lexists(host.resolvePath(c, { link: 'self' }))).map((c) => [c, `${to}${c.slice(from.length)}`] as const);
  // Documents whose references to what moved are not this person's to write again (0109): left as they are, and said.
  let left: string[] = [];
  for (const [, c] of companions) if (lexists(host.resolvePath(c, { link: 'self' })) && !caseOnly) throw new HttpError(409, `${c} already exists`);
  const commit = await host.serial(async (turn) => {
    await host.requireWritable();
    // Asked before the spaces' files are carried to where they go.
    const onBase = await movesOnBase(host, [[from, to], ...companions], isFolder ? 'a moved folder' : 'a moved file');
    if (isFolder) await host.dropRoomsUnder(turn, from, to);
    else await host.dropRoom(turn, from, to);
    for (const [c] of companions) await host.dropRoomsUnder(turn, c);
    await mkdir(dirname(absTo), { recursive: true });
    if (caseOnly) {
      // Through a name of its own, so every file system takes the new case (git.stage and
      // commitPaths then record it, the old name as gone).
      const aside = `${absFrom}.kuraa-rename-${randomBytes(4).toString('hex')}`;
      await renameOver(absFrom, aside);
      await renameOver(aside, absTo);
    } else await renameOver(absFrom, absTo);
    for (const [c, next] of companions) {
      if (caseOnly) {
        const aside = `${host.resolvePath(c)}.kuraa-rename-${randomBytes(4).toString('hex')}`;
        await renameOver(host.resolvePath(c), aside);
        await renameOver(aside, host.resolvePath(next));
      } else await renameOver(host.resolvePath(c), host.resolvePath(next));
    }
    if (title !== undefined && !isFolder) await host.setTitle(turn, to, title);
    // Files of spaces stay in their spaces, at their new paths (0069).
    await host.carrySpaces(turn, from, to, isFolder);
    for (const [c, next] of companions) await host.carrySpaces(turn, c, next, true);
    // References follow (0109): to what moved, in every document that names it, and from the document that moved.
    const mayChange = async (p: string) => !host.peers || (await host.peers.access(p)).canWrite;
    const refs = await host.rewriteReferences(turn, [[from, to], ...companions], mayChange);
    left = refs.left;
    // Said in the commit (0222), so a merge takes another device's change to the file to where it went, though the move changed it too.
    const moves = [[from, to] as const, ...companions].map(([a, b]) => movedTrailer(a, b));
    const message = o.message ?? (moveOnly ? `Move ${from} to ${dirname(to) === '.' ? 'the top level' : `${dirname(to)}/`}` : `Rename ${from} to ${to}`);
    return host.commitPaths(turn, [from, to, ...companions.flat(), ...refs.changed], message, o.by ?? [], moves, onBase ? { onBase } : {});
  });
  if (host.peers) await host.peers.moved(from, to, isFolder);
  // The orders follow (0093): the new name where the old was, or out of one folder's and at the start of another's (0306).
  await followOrders(host, (orders) => ordersAfterRename(orders, from, to), `Order after renaming ${from}`);
  void host.features.emit('rename', { from, to, folder: isFolder });
  return { commit, left };
}

/**
 * A file or folder deleted, as the file tree does it: taken into the hold, so it can be undone (0397); its own files
 * (0109) and the deleter's own companions with it, others' left theirs (0082); its place in its folder's order kept for
 * the undo, and the order following (0093). One commit (`message` where given; credited to `by`). Its commit and the
 * undo's id. Throws an `HttpError` where nothing is there.
 */
export async function deleteFile(host: MovesHost, path: string, o: { message?: string; by?: PresenceUser[] } = {}): Promise<{ commit: string | null; undo: string | null }> {
  // A link is deleted itself (never what it points to).
  const abs = host.resolvePath(path, { link: 'self' });
  if (!lexists(abs)) throw new HttpError(404, 'No such file');
  const isFolder = (await lstat(abs)).isDirectory();
  // Not this person's to change (1000 R1): refused as they ask, before it is taken into the hold.
  await mayChangeAll(host, path, isFolder);
  // What is kept beside a file: only the deleter's own goes with it; others' stay, theirs (0082).
  const companions = isFolder ? [] : await host.features.ownFilesOf(path);
  // Its own files (0109: `report.md.files/`) are the document's: they go with it, all of them.
  const own = isFolder ? null : filesFolderOf(path);
  const ownFiles = own && lexists(host.resolvePath(own, { link: 'self' })) ? own : null;
  // A folder: everything in it but others' own files, which stay where they are, theirs.
  const me = host.features.person();
  const theirs = isFolder ? (await host.listFiles()).filter((p) => p.startsWith(`${path}/`) && ownerOf(p) !== null && ownerOf(p) !== me) : [];
  // Where it stood in its folder's order (0093), to be put back there by an undo (0397).
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const name = path.slice(folder ? folder.length + 1 : 0);
  const order = (await readOrders(host.workspaceFiles, [orderFileOf(folder)])).get(folder);
  const place = order?.includes(name) ? { folder, name, after: order[order.indexOf(name) - 1] ?? null } : null;
  // Taken away into the hold rather than removed, so it can be undone (0397); moved, so retried while Windows says
  // busy (another program has a file open, for a moment) as a removal was.
  const holding = await host.deleted.begin(path, place);
  let undo: string | null = null;
  const commit = await host.serial(async (turn) => {
    await host.requireWritable();
    try {
      // A folder's open rooms go with it.
      if (isFolder) await host.dropRoomsUnder(turn, path);
      else await host.dropRoom(turn, path);
      // Which space each file of one taken is in (0613 H1): an undo puts it back there, never onto the workspace's own branch.
      const inSpaces = async (paths: string[]) => {
        if (host.spaces?.ids().length) holding.inSpaces((await host.spaces.spacesOf(paths, await host.branchName())).inSpaces);
      };
      let commit: string | null;
      if (theirs.length) {
        const gone = (await host.listFiles()).filter((p) => p.startsWith(`${path}/`) && !theirs.includes(p));
        await inSpaces(gone);
        for (const p of gone) await holding.take(p);
        await removeEmptyFolders(abs);
        commit = await host.commitPaths(turn, gone, o.message ?? `Delete ${path} (but others’ own files in it)`, o.by ?? []);
      } else {
        await inSpaces([path, ...companions, ...(ownFiles ? [ownFiles] : [])]);
        await holding.take(path);
        for (const c of companions) {
          await holding.take(c);
          await holding.tidyAbove(c);
        }
        if (ownFiles) {
          await host.dropRoomsUnder(turn, ownFiles);
          await holding.take(ownFiles);
        }
        commit = await host.commitPaths(turn, [path, ...companions, ...(ownFiles ? [ownFiles] : [])], o.message ?? `Delete ${path}`, o.by ?? []);
      }
      undo = await holding.keep();
      return commit;
    } catch (e) {
      // Not deleted after all: what was taken is put back, as it was.
      await holding.giveBack();
      throw e;
    }
  });
  await followOrders(host, (orders) => ordersAfterDelete(orders, path), `Order after deleting ${path}`);
  void host.features.emit('delete', { path, folder: isFolder });
  return { commit, undo };
}

/**
 * A held delete put back (0397) and committed into the history each file was in (0613 H1): a space's file into its
 * space, as the delete found it, never onto the workspace's own branch, which every member fetches; one new to git
 * where its folder's readers say (0069), as a file made there is; the rest the workspace's own. Its last commit. The
 * clashes looked at first (DeletedFiles.clashes). Credited to `by` (0902), whoever put it back, where given.
 */
export async function commitRestored(turn: Turn, host: MovesHost, undo: string, held: { path: string; spaces: ReadonlyMap<string, string> }, by: PresenceUser[] = []): Promise<string | null> {
  const paths = await host.deleted.putBack(undo);
  const message = `Restore ${held.path}`;
  const bySpace = new Map<string, string[]>();
  // What was put back is in no commit now: each file of it untracked (a space's, no longer kept from plain git, too).
  for (const p of await host.git.files({ others: true, tracked: false, paths })) {
    const id = held.spaces.get(p) ?? (host.peers ? await host.peers.spaceForNew(p) : null);
    if (id) bySpace.set(id, [...(bySpace.get(id) ?? []), p]);
  }
  let commit: string | null = null;
  for (const [id, files] of bySpace) commit = (await host.commitIntoSpace(turn, id, files, message, by)) ?? commit;
  // The rest, the workspace's own: the spaces' files, read again, are kept from plain git once more.
  return (await host.commitPaths(turn, paths, message, by)) ?? commit;
}
