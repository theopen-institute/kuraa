// The order of a folder's files and folders, as people arrange them (0093): a
// plain file in the folder, `.kuraa-order`, one name per line, read by anyone
// and by any tool. It lives where what it orders lives, so it moves with its
// folder, is read by those who read the folder (in the folder's space, 0069),
// and goes when the folder goes. What it does not name comes before what it
// does, as the views sort it (0306); a name of nothing there is passed over,
// and left out when it is next written. What is made in an arranged folder, or
// moved into one, is named at its start at once (0306), so it stays where it
// first showed.

import { mkdir, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ORDER_FILE, orderedFolder, orderFileOf, parseOrder } from '@kuraa-writer/feature-kit';
import { NotAllowed } from './base/errors.js';
import { exists, writeAtomic } from './base/files.js';
import type { Turn } from './base/serial.js';
import type { WorkspaceFiles } from './workspace-files.js';

// The file's name and how it is read are the contract's (0126), for components to read it as the core does.
export { ORDER_FILE, orderedFolder, orderFileOf, parseOrder };

const HEADER = '# The order of this folder in Kuraa: one file or folder name per line; others come first, by name.\n';

/** An order file's text: null (no file) for no names. */
export function formatOrder(names: readonly string[]): string | null {
  return names.length ? HEADER + names.map((n) => `${n}\n`).join('') : null;
}

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/**
 * How the orders change when a file or folder is renamed or moved (`from` to
 * `to`), by folder: in its own folder, the new name where the old was; moved
 * to another, out of the old folder's order and, where the new folder has an
 * order, at its start (0306). Only the folders whose order changes. A folder's own
 * order file moves with it, so what is inside it needs nothing.
 */
export function ordersAfterRename(orders: ReadonlyMap<string, readonly string[]>, from: string, to: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const [fromDir, toDir] = [folderOf(from), folderOf(to)];
  const was = orders.get(fromDir);
  if (fromDir === toDir) {
    if (was?.includes(nameOf(from))) out.set(fromDir, was.map((n) => (n === nameOf(from) ? nameOf(to) : n)).filter((n, i, all) => all.indexOf(n) === i));
    return out;
  }
  if (was?.includes(nameOf(from))) out.set(fromDir, was.filter((n) => n !== nameOf(from)));
  const into = orders.get(toDir);
  if (into && !into.includes(nameOf(to))) out.set(toDir, [nameOf(to), ...into]);
  return out;
}

/** How the orders change when a file or folder is deleted: out of its folder's order. */
export function ordersAfterDelete(orders: ReadonlyMap<string, readonly string[]>, path: string): Map<string, string[]> {
  const dir = folderOf(path);
  const was = orders.get(dir);
  return was?.includes(nameOf(path)) ? new Map([[dir, was.filter((n) => n !== nameOf(path))]]) : new Map();
}

/**
 * How the orders change when a deleted file or folder is put back (0397): `name` in `folder`'s order again, after
 * `after` (null: first), where the folder is still arranged and does not name it already; at the start where `after`
 * is no longer named.
 */
export function ordersAfterRestore(orders: ReadonlyMap<string, readonly string[]>, folder: string, name: string, after: string | null): Map<string, string[]> {
  const was = orders.get(folder);
  if (!was || was.includes(name)) return new Map();
  const at = after === null ? 0 : was.indexOf(after) + 1;
  return new Map([[folder, [...was.slice(0, at), name, ...was.slice(at)]]]);
}

/**
 * How the orders change when files or folders are made (0306): each new thing
 * named at the start of its folder's order, where that folder has one, the
 * last made first; and a new folder it was made in (`isNewFolder`: an import's)
 * likewise in the folder above, up to the first folder that was there before
 * or is named already. What is not shown in the file tree is passed over: the
 * app's own files (a name beginning with `.`, as a new folder's `.gitkeep`), and
 * what `hidden` says is kept beside a document.
 */
export function ordersAfterCreate(
  orders: ReadonlyMap<string, readonly string[]>,
  paths: readonly string[],
  o: { hidden?: (path: string) => boolean; isNewFolder?: (folder: string) => boolean } = {},
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const path of paths) {
    if (o.hidden?.(path)) continue;
    const parts = path.split('/');
    if (parts.slice(0, -1).some((p) => p.startsWith('.'))) continue;
    for (let i = parts.length - 1; i >= 0; i--) {
      const name = parts[i]!;
      // Above the thing made: only through folders made with it.
      if (i < parts.length - 1 && !(o.isNewFolder?.(parts.slice(0, i + 1).join('/')) ?? false)) break;
      if (name.startsWith('.')) continue;
      const folder = parts.slice(0, i).join('/');
      const was = out.get(folder) ?? orders.get(folder);
      if (!was) continue;
      if (was.includes(name)) break;
      out.set(folder, [name, ...was]);
    }
  }
  return out;
}

/**
 * Folders' orders after a change (a rename, a deletion, files made), written in
 * a commit of their own. What was done is done: an order that cannot be
 * written is said in the log, and what it should have named shown as the views
 * show what an order does not name.
 */
export async function followOrders(host: OrderHost, change: (orders: Map<string, string[]>) => Map<string, string[]>, message: string, listed?: string[]): Promise<void> {
  try {
    // The workspace's files, as the caller has just listed them where it has (each listing reads the whole index).
    const next = change(await readOrders(host.workspaceFiles, (listed ?? (await host.workspaceFiles.list())).filter((p) => orderedFolder(p) !== null)));
    await writeOrders(host, next, message);
  } catch (e) {
    host.log(`could not update the order after a change: ${(e as Error).message}`);
  }
}

/** What reading and writing orders needs of the host: its files to read them (workspace-files.ts, 0632), and to write and commit them. */
export interface OrderHost {
  readonly workspaceFiles: Pick<WorkspaceFiles, 'list' | 'read'>;
  log(message: string): void;
  resolvePath(path: string): string;
  serial<T>(fn: (turn: Turn) => Promise<T>): Promise<T>;
  requireWritable(): Promise<void>;
  commitPaths(turn: Turn, paths: string[], message: string): Promise<string | null>;
  commitIntoSpace(turn: Turn, id: string, paths: string[], message: string): Promise<string | null>;
  /** The space a file is in (null: the workspace's own, or none). */
  spaceOf(path: string): string | null;
  readonly peers: { spaceForNew(path: string): Promise<string | null>; access(path: string): Promise<{ canWrite: boolean }> } | null;
}

/** The orders of the folders among `paths` that have one, by folder ('' for the top). */
export async function readOrders(files: Pick<WorkspaceFiles, 'read'>, paths: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const p of paths) {
    const folder = orderedFolder(p);
    if (folder === null) continue;
    const text = await files.read(p).then((b) => b.toString('utf8'), () => null);
    if (text !== null) out.set(folder, parseOrder(text));
  }
  return out;
}

/**
 * Write folders' orders (none: the file removed) and commit them, each in its
 * folder's space. With `check`, refused (NotAllowed) where this person may not
 * change one of the folders.
 */
export async function writeOrders(host: OrderHost, orders: ReadonlyMap<string, readonly string[]>, message: string, o: { check?: boolean } = {}): Promise<string | null> {
  if (!orders.size) return null;
  const asked = [...orders].map(([folder, names]) => ({ folder, path: orderFileOf(folder), names }));
  if (o.check && host.peers) {
    for (const f of asked) if (!(await host.peers.access(f.path)).canWrite) throw new NotAllowed(`You may not change the order of ${f.folder ? `${f.folder}/` : 'the top level'}`);
  }
  const files: FolderFile[] = [];
  for (const f of asked) {
    const { there, space } = await spaceForFolderFile(host, f.path);
    // Naming no file read by other people than the order is (0938, step 1b): a private file's name is never in a
    // folder's order everyone reads. What it does not name comes first, as the views sort it.
    const names = f.names.filter((n) => {
      const of = host.spaceOf(f.folder ? `${f.folder}/${n}` : n);
      return of === null || of === space;
    });
    const text = formatOrder(names);
    if (there && text === (await host.workspaceFiles.read(f.path).then((b) => b.toString('utf8'), () => null))) continue;
    files.push({ path: f.path, text, there, space });
  }
  return writeFolderFiles(host, files, message);
}

/** A file about its folder (its order; its icon, 1131) to be written: its text (null: removed), whether it is there, and the space it is in, or is made in. */
export interface FolderFile {
  path: string;
  text: string | null;
  there: boolean;
  space: string | null;
}

/** Whether a folder's file is there, and its space: made in a folder fewer read, theirs (0069), as a new file's is. */
export async function spaceForFolderFile(host: OrderHost, path: string): Promise<Pick<FolderFile, 'there' | 'space'>> {
  const there = await exists(host.resolvePath(path));
  return { there, space: there ? host.spaceOf(path) : host.peers ? await host.peers.spaceForNew(path) : null };
}

/** Files about their folders written, or removed, and committed, each into its space. */
export async function writeFolderFiles(host: OrderHost, files: readonly FolderFile[], message: string): Promise<string | null> {
  if (!files.length) return null;
  return host.serial(async (turn) => {
    await host.requireWritable();
    let commit: string | null = null;
    const rest: string[] = [];
    for (const f of files) {
      const abs = host.resolvePath(f.path);
      if (f.text === null) {
        await rm(abs, { force: true });
      } else {
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, f.text);
      }
      if (f.space && !f.there && f.text !== null) commit = (await host.commitIntoSpace(turn, f.space, [f.path], message)) ?? commit;
      else rest.push(f.path);
    }
    if (rest.length) commit = (await host.commitPaths(turn, rest, message)) ?? commit;
    return commit;
  });
}
