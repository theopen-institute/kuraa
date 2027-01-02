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
 * files (0082: asked of apart by a delete, othersGoing; carried unchanged with their documents by a move, which the gate takes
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

/** Whether a path is another person's own file (0082), and not this host's person's. */
export function othersOwn(host: Pick<MovesHost, 'features'>): (path: string) => boolean {
  const me = host.features.person();
  return (p) => ownerOf(p) !== null && ownerOf(p) !== me;
}

/**
 * Others' own files that go with what is deleted (1120): those kept beside a document deleted with them, or beside none.
 * Not those whose document stays (a companion folder deleted alone): theirs alone to change (0082); nor any the rules
 * keep this person from. Judged as every device judges them once the documents are gone: as any file.
 */
async function othersGoing(host: Pick<MovesHost, 'features' | 'listFiles' | 'peers'>, path: string, isFolder: boolean): Promise<{ going: string[]; staying: string[] }> {
  const all = isFolder ? (await host.listFiles()).filter((p) => p.startsWith(`${path}/`)) : await host.features.filesOf(path);
  const going: string[] = [];
  const staying: string[] = [];
  for (const p of all.filter(othersOwn(host))) {
    const may = !host.peers || (await host.peers.mayChangeHere(p, { going: (doc) => doc === path || doc.startsWith(`${path}/`) }));
    (may ? going : staying).push(p);
  }
  return { going, staying };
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

/** A file or folder to rename or move, looked at and allowed (`planned`). */
interface Move {
  from: string;
  to: string;
  isFolder: boolean;
  /** Only the case changes: on a file system that ignores case, the new name is there already, as this same file. */
  caseOnly: boolean;
}

/** Look at a rename or a move before anything is written: an `HttpError` saying why where it cannot be. */
async function planned(host: MovesHost, from: string, to: string): Promise<Move> {
  // A link is renamed itself (never what it points to).
  const absFrom = host.resolvePath(from, { link: 'self' });
  const absTo = host.resolvePath(to);
  if (!lexists(absFrom)) throw new HttpError(404, 'No such file or folder');
  checkPortable(to);
  // Only the case changed (drama to Drama): on a file system that ignores case (macOS, Windows) the new
  // name is there already, as this same file, and is no clash.
  const caseOnly = from.toLowerCase() === to.toLowerCase() && (await sameFile(absFrom, absTo));
  if ((await exists(absTo)) && !caseOnly) throw new HttpError(409, `${to} already exists`);
  // A folder moves with everything in it, but never into itself.
  const isFolder = (await lstat(absFrom)).isDirectory();
  if (isFolder && to.startsWith(`${from}/`)) throw new HttpError(400, 'A folder cannot move into itself');
  // Its permissions go with it (0069): refused, rather than left behind, where this person cannot carry them.
  const why = host.peers ? await host.peers.whyNotMove(from, isFolder) : null;
  if (why) throw new HttpError(403, why);
  // Not this person's to change (1000 R1): refused as they ask, not committed and found not kept after.
  await mayChangeAll(host, from, isFolder, to);
  const move = { from, to, isFolder, caseOnly };
  companionsOf(host, move);
  return move;
}

/**
 * What is kept beside a file goes with it (0082): its companion folders, everyone's files in them, unchanged; a folder's
 * go with it anyway. And its own files (0109: `report.md.files/`), all of them. Each as where it is and where it goes:
 * an `HttpError` where something is there already.
 */
function companionsOf(host: MovesHost, { from, to, isFolder, caseOnly }: Move): (readonly [string, string])[] {
  if (isFolder) return [];
  const own = [...host.features.foldersOf(from), filesFolderOf(from)].filter((c) => lexists(host.resolvePath(c, { link: 'self' })));
  return own.map((c) => {
    const next = `${to}${c.slice(from.length)}`;
    if (!caseOnly && lexists(host.resolvePath(next, { link: 'self' }))) throw new HttpError(409, `${next} already exists`);
    return [c, next] as const;
  });
}

/** Move one on disk, in the turn, with what is kept beside it: what moved, itself first. */
async function moveOnDisk(turn: Turn, host: MovesHost, move: Move): Promise<(readonly [string, string])[]> {
  const { from, to, isFolder, caseOnly } = move;
  // Looked for again, in the turn: gone since it was planned, moved or deleted here or on another device (1161).
  if (!lexists(host.resolvePath(from, { link: 'self' }))) throw new HttpError(404, 'No such file or folder');
  if (isFolder) await host.dropRoomsUnder(turn, from, to);
  else await host.dropRoom(turn, from, to);
  // Looked for now, in the turn: a comment made a moment before is written as its room closes (1125).
  const pairs = [[from, to] as const, ...companionsOf(host, move)];
  for (const [c] of pairs.slice(1)) await host.dropRoomsUnder(turn, c);
  await mkdir(dirname(host.resolvePath(to)), { recursive: true });
  for (const [a, b] of pairs) {
    const [absA, absB] = [host.resolvePath(a, { link: 'self' }), host.resolvePath(b)];
    if (caseOnly) {
      // Through a name of its own, so every file system takes the new case (git.stage and
      // commitPaths then record it, the old name as gone).
      const aside = `${absA}.kuraa-rename-${randomBytes(4).toString('hex')}`;
      await renameOver(absA, aside);
      await renameOver(aside, absB);
    } else await renameOver(absA, absB);
  }
  return pairs;
}

/**
 * Moves looked at already, done in one turn and one commit: their spaces' files where they go (0069), references to
 * them following (0109), then the orders (0093). One that cannot be after all is `refused` and the others are done.
 * `left`: documents whose references to what moved are not this person's to write again (0109), left as they are.
 */
async function moveAll(host: MovesHost, moves: readonly Move[], o: { title?: string; message: string; by?: PresenceUser[] }): Promise<{ commit: string | null; left: string[]; refused: { from: string; error: unknown }[] }> {
  let left: string[] = [];
  const refused: { from: string; error: unknown }[] = [];
  const done: Move[] = [];
  const commit = await host.serial(async (turn) => {
    await host.requireWritable();
    const pairs: (readonly [string, string])[] = [];
    for (const move of moves) {
      try {
        pairs.push(...(await moveOnDisk(turn, host, move)));
        done.push(move);
      } catch (error) {
        refused.push({ from: move.from, error });
      }
    }
    const [first] = done;
    if (!first) return null;
    // Asked before the spaces' files are carried to where they go.
    const onBase = await movesOnBase(host, pairs, done.length > 1 ? 'moved files' : first.isFolder ? 'a moved folder' : 'a moved file');
    if (o.title !== undefined && !first.isFolder) await host.setTitle(turn, first.to, o.title);
    // Files of spaces stay in their spaces, at their new paths (0069).
    await host.carrySpaces(turn, pairs);
    // References follow (0109): to what moved, in every document that names it, and from the documents that moved.
    const mayChange = async (p: string) => !host.peers || (await host.peers.access(p)).canWrite;
    const refs = await host.rewriteReferences(turn, pairs, mayChange);
    left = refs.left;
    // Said in the commit (0222), so a merge takes another device's change to the file to where it went, though the move changed it too.
    return host.commitPaths(turn, [...pairs.flat(), ...refs.changed], o.message, o.by ?? [], pairs.map(([a, b]) => movedTrailer(a, b)), { moved: pairs, ...(onBase ? { onBase } : {}) });
  });
  if (host.peers) for (const m of done) await host.peers.moved(m.from, m.to, m.isFolder);
  // The orders follow (0093): the new name where the old was, or out of one folder's and at the start of another's (0306).
  if (done[0]) await followOrders(host, (orders) => done.reduce((now, m) => ordersAfterRename(now, m.from, m.to), orders), `Order after renaming ${done.length > 1 ? `${done.length} files` : done[0].from}`);
  for (const m of done) void host.features.emit('rename', { from: m.from, to: m.to, folder: m.isFolder });
  return { commit, left, refused };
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
  if (!lexists(host.resolvePath(from, { link: 'self' }))) throw new HttpError(404, 'No such file or folder');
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
  // Only the folder changed: a move. Otherwise (the name changed too) a rename.
  const moveOnly = dirname(from) !== dirname(to) && basename(from) === basename(to);
  const message = o.message ?? (moveOnly ? `Move ${from} to ${dirname(to) === '.' ? 'the top level' : `${dirname(to)}/`}` : `Rename ${from} to ${to}`);
  const { commit, left, refused } = await moveAll(host, [await planned(host, from, to)], { ...(title !== undefined ? { title } : {}), message, ...(o.by ? { by: o.by } : {}) });
  if (refused[0]) throw refused[0].error;
  return { commit, left };
}

/**
 * Several files or folders renamed or moved, each as `renameFile` does one, in one commit (1149). Those that cannot be
 * are left where they are, and returned with why; so is one into the place of another, or inside another that moves.
 */
export async function renameFiles(host: MovesHost, moves: readonly { from: string; to: string }[], o: { message?: string; by?: PresenceUser[] } = {}): Promise<{ from: string; why: string }[]> {
  const refused: { from: string; why: string }[] = [];
  const plans: Move[] = [];
  for (const { from, to } of moves) {
    try {
      if (plans.some((m) => m.to.toLowerCase() === to.toLowerCase())) throw new HttpError(409, `${to} already exists`);
      if (plans.some((m) => m.from === from || from.startsWith(`${m.from}/`) || m.from.startsWith(`${from}/`))) throw new HttpError(400, `${from} moves already`);
      plans.push(await planned(host, from, to));
    } catch (e) {
      refused.push({ from, why: (e as Error).message });
    }
  }
  if (!plans.length) return refused;
  const r = await moveAll(host, plans, { message: o.message ?? `Move ${plans.length} files`, ...(o.by ? { by: o.by } : {}) });
  return [...refused, ...r.refused.map(({ from, error }) => ({ from, why: (error as Error).message }))];
}

/**
 * A file or folder deleted, as the file tree does it: taken into the hold, so it can be undone (0397); its own files
 * (0109) and what is kept beside it with it, everyone's (1120); its place in its folder's order kept for the undo, and
 * the order following (0093). One commit (`message` where given; credited to `by`), and one after it for others' own
 * files: theirs alone while their document is there (0082), anyone's who may change files there once it is gone, so
 * every device takes them, one of an older version too. Its commit and the undo's id. Throws an `HttpError` where
 * nothing is there.
 */
export async function deleteFile(host: MovesHost, path: string, o: { message?: string; by?: PresenceUser[] } = {}): Promise<{ commit: string | null; undo: string | null }> {
  // A link is deleted itself (never what it points to).
  const abs = host.resolvePath(path, { link: 'self' });
  if (!lexists(abs)) throw new HttpError(404, 'No such file');
  const isFolder = (await lstat(abs)).isDirectory();
  // Not this person's to change (1000 R1): refused as they ask, before it is taken into the hold.
  await mayChangeAll(host, path, isFolder);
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
      // What is kept beside a file goes with it: the deleter's own in its commit, others' in one after it (1120).
      // Looked for now, in the turn: a comment made a moment before is written by the one before it.
      const { going, staying } = await othersGoing(host, path, isFolder);
      const companions = isFolder ? [] : await host.features.ownFilesOf(path);
      // Its own files (0109: `report.md.files/`) are the document's: they go with it, all of them.
      const own = isFolder ? null : filesFolderOf(path);
      const ownFiles = own && lexists(host.resolvePath(own, { link: 'self' })) ? own : null;
      // Which space each file of one taken is in (0613 H1): an undo puts it back there, never onto the workspace's own branch.
      const inSpaces = async (paths: string[]) => {
        if (host.spaces?.ids().length) holding.inSpaces((await host.spaces.spacesOf(paths, await host.branchName())).inSpaces);
      };
      let commit: string | null;
      if (isFolder && (going.length || staying.length)) {
        const others = new Set([...going, ...staying]);
        const gone = (await host.listFiles()).filter((p) => p.startsWith(`${path}/`) && !others.has(p));
        await inSpaces([...gone, ...going]);
        if (staying.length) {
          for (const p of [...gone, ...going]) await holding.take(p);
          await removeEmptyFolders(abs);
        } else await holding.take(path);
        commit = gone.length ? await host.commitPaths(turn, gone, o.message ?? `Delete ${path}${staying.length ? ' (but others’ own files in it)' : ''}`, o.by ?? []) : null;
      } else {
        await inSpaces([path, ...companions, ...going, ...(ownFiles ? [ownFiles] : [])]);
        await holding.take(path);
        for (const c of [...companions, ...going]) {
          await holding.take(c);
          await holding.tidyAbove(c);
        }
        if (ownFiles) {
          await host.dropRoomsUnder(turn, ownFiles);
          await holding.take(ownFiles);
        }
        commit = await host.commitPaths(turn, [path, ...companions, ...(ownFiles ? [ownFiles] : [])], o.message ?? `Delete ${path}`, o.by ?? []);
      }
      // Their documents gone now: others' own files with them, and whatever of a folder is still to be taken out of git.
      if (going.length) {
        const theirs = await host.commitPaths(turn, isFolder && !staying.length ? [path] : going, `Delete what others kept beside ${path}`, o.by ?? []);
        commit ??= theirs;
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
 * where its folder's readers say (0069), as a file made there is; the rest the workspace's own. Others' own files
 * first, in a commit before their documents' (1120): taken from whoever puts them back while no document is beside
 * them, as their deletion was. Its last commit. The
 * clashes looked at first (DeletedFiles.clashes). Credited to `by` (0902), whoever put it back, where given.
 */
export async function commitRestored(turn: Turn, host: MovesHost, undo: string, held: { path: string; spaces: ReadonlyMap<string, string> }, by: PresenceUser[] = []): Promise<string | null> {
  const isOthers = othersOwn(host);
  const paths = await host.deleted.putBack(undo, isOthers);
  const message = `Restore ${held.path}`;
  const bySpace = new Map<string, string[]>();
  const theirs: string[] = [];
  // What was put back is in no commit now: each file of it untracked (a space's, no longer kept from plain git, too).
  for (const p of await host.git.files({ others: true, tracked: false, paths })) {
    const id = held.spaces.get(p) ?? (host.peers ? await host.peers.spaceForNew(p) : null);
    if (id) bySpace.set(id, [...(bySpace.get(id) ?? []), p]);
    else if (isOthers(p)) theirs.push(p);
  }
  let commit: string | null = null;
  const first = `Restore what others kept beside ${held.path}`;
  for (const [id, files] of bySpace) {
    const [others, rest] = [files.filter(isOthers), files.filter((p) => !isOthers(p))];
    if (others.length) commit = (await host.commitIntoSpace(turn, id, others, first, by)) ?? commit;
    if (rest.length) commit = (await host.commitIntoSpace(turn, id, rest, message, by)) ?? commit;
  }
  if (theirs.length) commit = (await host.commitPaths(turn, theirs, first, by)) ?? commit;
  // The rest, the workspace's own: the spaces' files, read again, are kept from plain git once more.
  return (await host.commitPaths(turn, paths, message, by)) ?? commit;
}
