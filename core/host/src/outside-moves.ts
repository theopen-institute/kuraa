// A move made in the file browser (0800): a file gone from one place and found at another in one sweep of what changed
// outside the app (outside-files.ts, 0373), where that is plain, done as a move in the app is (file-moves.ts): what is
// kept beside a document goes with it (0082, 0109), its spaces' files stay in their spaces, references follow, and
// the commit says the move (0222). Before, it was one file gone and one new, and the document's comments, codings and
// pictures were left under its old name.
import { isUtf8 } from 'node:buffer';
import { lstat, mkdir, rmdir } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { documentOfFiles, filesFolderOf } from '@kuraa-writer/kernel';
import { lexists, movesOnBase } from './file-moves.js';
import { readNoFollow, renameOver, TREE_READ_MOST, unportablePath } from './base/files.js';
import { idCarried } from './document-ids.js';
import type { HostPorts } from './host-ports.js';
import { movedTrailer } from './merging.js';
import { followOrders, ordersAfterRename } from './order.js';
import type { Turn } from './base/serial.js';

/** A file changed outside the app, as the sweep found it (outside-files.ts). */
export interface Changed {
  path: string;
  kind: 'new' | 'changed' | 'gone';
}

/** A folder kept beside a moved document (a companion, 0082; its own files, 0109): where it was, where it goes. */
export interface Beside {
  from: string;
  to: string;
  /** Still at the old name, to be moved here; else the file browser moved it with its document. */
  carry: boolean;
}

/** A move found among what changed outside the app. */
export interface OutsideMove {
  from: string;
  to: string;
  beside: Beside[];
  /** The changed files in folders the file browser moved with it (`beside`, not `carry`): committed with it. */
  files: string[];
}

/** The share of lines two texts have in common at which a file of the same name is taken for the one moved (as git takes a rename). */
const SIMILAR = 0.5;

/** The share of their lines two texts have in common, as many times as each has it: 1 the same lines, 0 none. */
export function similarity(a: string, b: string): number {
  const lines = (t: string) => t.split('\n');
  const [x, y] = [lines(a), lines(b)];
  const count = new Map<string, number>();
  for (const l of x) count.set(l, (count.get(l) ?? 0) + 1);
  let common = 0;
  for (const l of y) {
    const n = count.get(l) ?? 0;
    if (n > 0) {
      common++;
      count.set(l, n - 1);
    }
  }
  return common / Math.max(x.length, y.length);
}

/** Moves made in the file browser, found and done. */
export class OutsideMoves {
  constructor(private readonly host: Pick<HostPorts, 'carrySpaces' | 'commitPaths' | 'commitIntoSpace' | 'dropRoomsUnder' | 'features' | 'git' | 'log' | 'peers' | 'refFor' | 'requireWritable' | 'resolvePath' | 'rewriteReferences' | 'serial' | 'spaceOf' | 'spaces' | 'textAt' | 'typeFor' | 'workspaceFiles'>) {}

  /** A file kept beside a document (a companion's, or one of its own files): never matched alone, it goes with its document. */
  private beside(path: string): boolean {
    return this.host.features.documentOf(path) !== null || documentOfFiles(path) !== null;
  }

  /**
   * The moves among what changed: each file gone matched to the one new file that is plainly it, by its bytes (any
   * name), else by its name and much of its text, else by the id both carry (0182: renamed and edited at once); never
   * where two could be. Not one the person could not make in the
   * app (a file with permissions of its own, moved by someone not an admin, 0069), nor to a name another computer
   * could not keep.
   */
  async find(_turn: Turn, changed: readonly Changed[]): Promise<OutsideMove[]> {
    const gone = changed.filter((c) => c.kind === 'gone' && !this.beside(c.path)).map((c) => c.path);
    const added = changed.filter((c) => c.kind === 'new' && !this.beside(c.path) && !unportablePath(c.path)).map((c) => c.path);
    if (!gone.length || !added.length) return [];
    const pairs: [string, string][] = [];
    const take = (from: string, to: string) => {
      pairs.push([from, to]);
      gone.splice(gone.indexOf(from), 1);
      added.splice(added.indexOf(to), 1);
    };
    // By their bytes: what was committed at the old name, where it was committed (a space's ref, or the branch's).
    const blobs = new Map<string, string>();
    const byRef = new Map<string, string[]>();
    for (const p of gone) byRef.set(this.host.refFor(p), [...(byRef.get(this.host.refFor(p)) ?? []), p]);
    for (const [ref, paths] of byRef) for (const e of await this.host.git.list(ref, { paths, mayFail: true })) blobs.set(e.path, e.oid);
    const hashes = new Map((await this.host.git.hashFiles(added)).map((h, i) => [added[i]!, h] as const));
    const groups = new Map<string, { gone: string[]; added: string[] }>();
    const group = (oid: string) => groups.get(oid) ?? groups.set(oid, { gone: [], added: [] }).get(oid)!;
    for (const p of gone) if (blobs.get(p)) group(blobs.get(p)!).gone.push(p);
    for (const p of added) if (hashes.get(p)) group(hashes.get(p)!).added.push(p);
    for (const g of groups.values()) {
      if (!g.gone.length || !g.added.length) continue;
      if (g.gone.length === 1 && g.added.length === 1) take(g.gone[0]!, g.added[0]!);
      // Copies of one file moved together: each by its name, where that names one of each.
      else for (const from of g.gone) {
        const named = (ps: string[]) => ps.filter((p) => basename(p) === basename(from));
        const [to] = named(g.added);
        if (named(g.gone).length === 1 && named(g.added).length === 1 && to) take(from, to);
      }
    }
    // By its name and much of its text: one file of the name gone and one new, edited a little as it went.
    for (const from of [...gone]) {
      const named = (ps: string[]) => ps.filter((p) => basename(p) === basename(from));
      const [to] = named(added);
      if (!to || named(gone).length !== 1 || named(added).length !== 1) continue;
      const was = await this.host.textAt(this.host.refFor(from), from).catch(() => null);
      const now = await this.readText(to);
      if (was !== null && now !== null && similarity(was, now) >= SIMILAR) take(from, to);
    }
    // By the id in its header: one gone that had it and one new that has it.
    if (gone.length && added.length) {
      const byId = new Map<string, { gone: string[]; added: string[] }>();
      const carried = (path: string, text: string | null, side: 'gone' | 'added') => {
        const id = text === null ? null : idCarried(this.host, path, text);
        if (!id) return;
        const both = byId.get(id) ?? { gone: [], added: [] };
        both[side].push(path);
        byId.set(id, both);
      };
      for (const p of gone) carried(p, await this.host.textAt(this.host.refFor(p), p).catch(() => null), 'gone');
      for (const p of added) carried(p, await this.readText(p), 'added');
      for (const { gone: [from, ...more], added: [to, ...others] } of byId.values()) if (from && to && !more.length && !others.length) take(from, to);
    }
    const out: OutsideMove[] = [];
    for (const [from, to] of pairs) {
      // As the sweep judges a file (outside-files.ts, whyNot): this person must be one who may change it, there and here.
      if (this.host.peers && (!(await this.host.peers.access(from)).canWrite || !(await this.host.peers.access(to)).canWrite)) continue;
      if (this.host.peers && (await this.host.peers.whyNotMove(from, false))) continue;
      out.push(this.with(from, to, changed));
    }
    return out;
  }

  /** A file's text on the disk, if it is text and not too large to read for this. */
  private async readText(path: string): Promise<string | null> {
    const abs = this.host.resolvePath(path, { link: 'self' });
    // eslint-disable-next-line kuraa/read-not-absent -- not taken for a move: a delete and a new file
    const st = await lstat(abs).catch(() => null);
    if (!st?.isFile() || st.size > TREE_READ_MOST) return null;
    const bytes = await readNoFollow(abs).catch(() => null);
    return bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
  }

  /** A move with what is kept beside its document: still at the old name (carried), or moved by the file browser with it. */
  private with(from: string, to: string, changed: readonly Changed[]): OutsideMove {
    const beside: Beside[] = [];
    const files: string[] = [];
    const at = (p: string) => lexists(this.host.resolvePath(p, { link: 'self' }));
    for (const c of [...this.host.features.foldersOf(from), filesFolderOf(from)]) {
      const next = `${to}${c.slice(from.length)}`;
      if (at(c) && !at(next)) beside.push({ from: c, to: next, carry: true });
      else if (!at(c) && at(next)) {
        beside.push({ from: c, to: next, carry: false });
        for (const x of changed) if (x.path.startsWith(`${c}/`) || x.path.startsWith(`${next}/`)) files.push(x.path);
      }
    }
    return { from, to, beside, files };
  }

  /**
   * Do the moves, as the app does one (file-moves.ts, renameFile), the file itself already moved: what is kept beside
   * each carried, rooms on it closed first; spaces' files kept in their spaces; references followed where this person
   * may change them; one commit saying each move. What is to follow once this turn is done: permissions, folders'
   * orders, components told (each takes a turn of its own).
   */
  async commit(turn: Turn, moves: readonly OutsideMove[]): Promise<() => Promise<void>> {
    const pairs = moves.flatMap((m) => [[m.from, m.to] as const, ...m.beside.map((b) => [b.from, b.to] as const)]);
    // Asked before the spaces' files are carried to where they go (0960).
    const onBase = await movesOnBase(this.host, pairs, moves.length > 1 ? 'moved files' : 'a moved file');
    for (const m of moves) {
      for (const b of m.beside.filter((x) => x.carry)) {
        await this.host.dropRoomsUnder(turn, b.from);
        await mkdir(dirname(this.host.resolvePath(b.to)), { recursive: true });
        await renameOver(this.host.resolvePath(b.from, { link: 'self' }), this.host.resolvePath(b.to));
        // The folder it was in, where the document's going left it empty (never the workspace's own).
        if (dirname(b.from) !== '.') await rmdir(dirname(this.host.resolvePath(b.from))).catch(() => undefined);
      }
      await this.host.carrySpaces(turn, m.from, m.to, false);
      for (const b of m.beside) await this.host.carrySpaces(turn, b.from, b.to, true);
    }
    const mayChange = async (p: string) => !this.host.peers || (await this.host.peers.access(p)).canWrite;
    const refs = await this.host.rewriteReferences(turn, pairs, mayChange);
    for (const p of refs.left) this.host.log(`${p} still points to where a file moved outside the app was: it is not this person's to change`);
    const paths = [...new Set([...pairs.flat(), ...moves.flatMap((m) => m.files), ...refs.changed])];
    const commit = await this.host.commitPaths(turn, paths, message(moves), [], pairs.map(([a, b]) => movedTrailer(a, b)), onBase ? { onBase } : {});
    if (commit) this.host.log(`committed a move made outside the app: ${message(moves)}`);
    return async () => {
      for (const m of moves) {
        if (this.host.peers) await this.host.peers.moved(m.from, m.to, false).catch((e: Error) => this.host.log(`permissions did not follow ${m.to}: ${e.message}`));
        await followOrders(this.host, (orders) => ordersAfterRename(orders, m.from, m.to), `Order after moving ${m.from}`);
        void this.host.features.emit('rename', { from: m.from, to: m.to, folder: false });
      }
    };
  }
}

/** A move's commit named as the app names one: `Move a.md to ch/`, `Rename a.md to b.md`; several, by how many. */
export function message(moves: readonly Pick<OutsideMove, 'from' | 'to'>[]): string {
  const name = (p: string) => basename(p);
  const folder = (p: string) => (dirname(p) === '.' ? 'the top level' : `${dirname(p)}/`);
  const moveOnly = (m: Pick<OutsideMove, 'from' | 'to'>) => dirname(m.from) !== dirname(m.to) && name(m.from) === name(m.to);
  if (moves.length === 1) {
    const m = moves[0]!;
    return moveOnly(m) ? `Move ${m.from} to ${folder(m.to)}` : `Rename ${m.from} to ${m.to}`;
  }
  const listed = moves.length <= 3 ? moves.map((m) => name(m.from)).join(', ') : `${moves.slice(0, 2).map((m) => name(m.from)).join(', ')} and ${moves.length - 2} more`;
  const into = new Set(moves.map((m) => dirname(m.to)));
  if (moves.every(moveOnly) && into.size === 1) return `Move ${listed} to ${folder(moves[0]!.to)}`;
  return `Move or rename ${listed}`;
}
