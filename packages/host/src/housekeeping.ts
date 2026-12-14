// A repository's housekeeping where there is no git program to do it (0256): a phone's, or a computer's without
// git. Git's own (`gc --auto`) is used wherever there is one (0248).
//
// Only the half that cannot lose anything: objects gathered into a pack, and then taken away only where the new
// pack holds them. Loose objects (each commit's blobs, trees and commit; small fetches kept loose, peers/packs.ts)
// are packed once there are many, and packs gathered into one once there are many; an object nothing reaches is
// kept as it is (git's prune, with its grace periods, is not done here).
//
// The new pack is taken in as any pack is (libgit2's indexer), which reads every object in it, works out each
// one's id from what it holds, and writes the pack's index only once all are sound. So an id in that index is an
// object the pack holds, whole: only those are taken away, a loose object's file or a pack every one of whose
// objects it holds. The new pack is written to disk (fsync) before anything is taken away.
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { packIndex } from './quarantine.js';

/** git's defaults: `gc.auto` (loose objects, about), `gc.autoPackLimit` (packs). */
export const LOOSE_LIMIT = 6700;
export const PACK_LIMIT = 50;

export interface Gathering {
  /** The repository's objects folder (`.git/objects`). */
  objects: string;
  /** Loose objects, about, past which they are packed; 0: never (as `gc.auto` 0). */
  looseLimit?: number;
  /** Packs past which they are gathered into one; 0: never (as `gc.autoPackLimit` 0). */
  packLimit?: number;
  /** A pack of these objects, as git writes one (deltas found); an id it cannot read, left out. */
  build(ids: string[]): Buffer;
  /** A pack taken in: checked and indexed, as a fetched one is. */
  take(pack: Buffer): void;
}

export interface Gathered {
  /** Objects in the new pack. */
  packed: number;
  /** Loose objects taken away, now in the new pack. */
  looseRemoved: number;
  /** Packs taken away, every object of each now in the new pack. */
  packsRemoved: number;
}

interface Pack { name: string; size: number; kept: boolean }

const HEX2 = /^[0-9a-f]{2}$/;
const HEX38 = /^[0-9a-f]{38}$/;

/** The loose objects there are, about, as git counts them: those in one of the 256 folders, times 256. */
export function looseEstimate(objects: string): number {
  try {
    return readdirSync(join(objects, '17')).filter((f) => HEX38.test(f)).length * 256;
  } catch {
    return 0;
  }
}

/** Every loose object's id. */
export function looseIds(objects: string): string[] {
  const out: string[] = [];
  for (const dir of safeList(objects)) {
    if (!HEX2.test(dir)) continue;
    for (const f of safeList(join(objects, dir))) if (HEX38.test(f)) out.push(dir + f);
  }
  return out;
}

/** The packs there are (each with its index), by size; those with a `.keep` beside them never gathered. */
export function packsIn(objects: string): Pack[] {
  const dir = join(objects, 'pack');
  const files = new Set(safeList(dir));
  const out: Pack[] = [];
  for (const f of files) {
    const m = /^(pack-[0-9a-f]+)\.pack$/.exec(f);
    if (!m || !files.has(`${m[1]}.idx`)) continue;
    let size: number;
    try {
      size = statSync(join(dir, f)).size;
    } catch {
      continue;
    }
    out.push({ name: m[1]!, size, kept: files.has(`${m[1]}.keep`) || files.has(`${m[1]}.promisor`) });
  }
  return out.sort((a, b) => a.size - b.size);
}

/** The ids a pack's index lists (quarantine.ts's packIndex). */
export function indexIds(file: string): string[] {
  return packIndex(readFileSync(file), 20, file);
}

/**
 * Housekeeping where due: loose objects packed once there are more than `looseLimit` (about), and packs
 * gathered into one once there are more than `packLimit` (all but the largest, and those kept). Null where
 * nothing was due.
 */
export function gather(o: Gathering): Gathered | null {
  const looseLimit = o.looseLimit ?? LOOSE_LIMIT;
  const packLimit = o.packLimit ?? PACK_LIMIT;
  const before = packsIn(o.objects);
  const free = before.filter((p) => !p.kept);
  const tooManyLoose = looseLimit > 0 && looseEstimate(o.objects) > looseLimit;
  const tooManyPacks = packLimit > 0 && free.length > packLimit;
  if (!tooManyLoose && !tooManyPacks) return null;
  const packDir = join(o.objects, 'pack');
  // The packs to gather: all but the largest (and those kept), where there are too many.
  const gathered = tooManyPacks ? free.slice(0, -1) : [];
  const fromPacks = new Map<string, string[]>(gathered.map((p) => [p.name, indexIds(join(packDir, `${p.name}.idx`))]));
  const loose = looseIds(o.objects);
  const ids = [...new Set([...loose, ...[...fromPacks.values()].flat()])];
  if (!ids.length) return null;

  o.take(o.build(ids));
  // The new pack: the one not there before (or, made of exactly what one there held, that one).
  const named = new Set(before.map((p) => p.name));
  const made = packsIn(o.objects).find((p) => !named.has(p.name)) ?? null;
  const holds = new Set(made ? indexIds(join(packDir, `${made.name}.idx`)) : []);
  if (made) {
    for (const ext of ['pack', 'idx']) durable(join(packDir, `${made.name}.${ext}`));
    durable(packDir);
  } else {
    // What the build made is a pack already here: what is in it is whatever that pack holds.
    for (const p of before) for (const id of indexIds(join(packDir, `${p.name}.idx`))) holds.add(id);
  }

  let looseRemoved = 0;
  const emptied = new Set<string>();
  for (const id of loose) {
    if (!holds.has(id)) continue;
    rmSync(join(o.objects, id.slice(0, 2), id.slice(2)), { force: true });
    emptied.add(id.slice(0, 2));
    looseRemoved++;
  }
  for (const dir of emptied) {
    try {
      rmdirSync(join(o.objects, dir));
    } catch { /* not empty: another written meanwhile */ }
  }
  let packsRemoved = 0;
  for (const [name, inIt] of fromPacks) {
    if (!made || name === made.name || !inIt.every((id) => holds.has(id))) continue;
    // Its index first: a reader finds a pack by its index, and an index must never be there without its pack.
    for (const ext of ['idx', 'pack', 'rev', 'bitmap', 'mtimes']) {
      try {
        rmSync(join(packDir, `${name}.${ext}`), { force: true });
      } catch { /* in use (Windows): left, and gathered again later */ }
    }
    if (!existsSync(join(packDir, `${name}.pack`))) packsRemoved++;
  }
  return { packed: holds.size, looseRemoved, packsRemoved };
}

export interface Dropping {
  /** The repository's objects folder (`.git/objects`). */
  objects: string;
  /** The objects to take away: past versions a whole copy has confirmed it holds, in the device's list (0756). */
  drop: ReadonlySet<string>;
  /** A pack of these objects, as git writes one (deltas found); an id it cannot read, left out. */
  build(ids: string[]): Buffer;
  /** A pack taken in: checked and indexed, as a fetched one is. */
  take(pack: Buffer): void;
}

/**
 * Objects taken away (0756: past versions let go of), the only housekeeping that removes what nothing else holds. A
 * loose one's file removed; a pack that holds one written again without it, and taken away only once the new pack
 * holds every other object it held (as `gather` takes packs away). Packs kept (`.keep`) are left as they are. How many
 * of `drop` are no longer here, how many packs were written again, and those written again whose old files are still
 * held open, index and all, with what of `drop` they hold, to be taken away by a later round.
 */
export function dropObjects(o: Dropping): { dropped: number; packsRewritten: number; held: { name: string; ids: string[] }[] } {
  const gone = new Set<string>();
  const emptied = new Set<string>();
  for (const id of looseIds(o.objects)) {
    if (!o.drop.has(id)) continue;
    rmSync(join(o.objects, id.slice(0, 2), id.slice(2)), { force: true });
    emptied.add(id.slice(0, 2));
    gone.add(id);
  }
  for (const dir of emptied) {
    try {
      rmdirSync(join(o.objects, dir));
    } catch { /* not empty */ }
  }
  const packDir = join(o.objects, 'pack');
  leftWithoutIndex(packDir);
  let packsRewritten = 0;
  const stillIn = new Set<string>();
  const held: { name: string; ids: string[] }[] = [];
  /** What the other packs, those holding none of `drop`, hold. */
  const elsewhere = (name: string): Set<string> => {
    const out = new Set<string>();
    for (const x of packsIn(o.objects)) {
      if (x.name === name) continue;
      const xs = indexIds(join(packDir, `${x.name}.idx`));
      if (!xs.some((id) => o.drop.has(id))) for (const id of xs) out.add(id);
    }
    return out;
  };
  for (const p of packsIn(o.objects)) {
    const ids = indexIds(join(packDir, `${p.name}.idx`));
    const dropping = ids.filter((id) => o.drop.has(id));
    if (!dropping.length) continue;
    if (p.kept) {
      for (const id of dropping) stillIn.add(id);
      continue;
    }
    const keep = ids.filter((id) => !o.drop.has(id));
    // Already written again by an earlier round whose old pack was held open (Windows): not written once more, so
    // packs do not pile up round by round; only taken away.
    if (keep.length && keep.every((id) => elsewhere(p.name).has(id))) keep.length = 0;
    if (keep.length) {
      const named = new Set(packsIn(o.objects).map((x) => x.name));
      o.take(o.build(keep));
      const made = packsIn(o.objects).find((x) => !named.has(x.name));
      const holds = new Set(made ? indexIds(join(packDir, `${made.name}.idx`)) : []);
      // Not all of the rest in it (one not to be read): the old pack left as it is.
      if (!made || !keep.every((id) => holds.has(id))) {
        for (const id of dropping) stillIn.add(id);
        continue;
      }
      for (const ext of ['pack', 'idx']) durable(join(packDir, `${made.name}.${ext}`));
      durable(packDir);
    }
    if (takePackAway(packDir, p.name)) {
      packsRewritten++;
      for (const id of dropping) gone.add(id);
    } else {
      for (const id of dropping) stillIn.add(id);
      held.push({ name: p.name, ids: dropping });
    }
  }
  for (const id of stillIn) gone.delete(id);
  return { dropped: gone.size, packsRewritten, held };
}

/**
 * A pack's files removed, the index first, so no reader takes a pack without one. Whether it is gone: its index is,
 * so neither git nor libgit2 reads it again (both find packs by their indexes). On Windows the pack's own file, held
 * open by a repository that read it, is left: taken away by a later round (`leftWithoutIndex`).
 */
export function takePackAway(packDir: string, name: string): boolean {
  for (const ext of ['idx', 'pack', 'rev', 'bitmap', 'mtimes']) {
    try {
      rmSync(join(packDir, `${name}.${ext}`), { force: true });
    } catch { /* in use (Windows) */ }
  }
  return !existsSync(join(packDir, `${name}.idx`));
}

/** How long a pack's file is left without its index before it is taken as one whose index went: one being written
 * has its index written after it, within moments. */
const LEFT_MS = 60 * 60 * 1000;

/** A pack's files whose index went (`takePackAway`, its file held open then) taken away, once an hour old. */
function leftWithoutIndex(packDir: string): void {
  const files = new Set(safeList(packDir));
  for (const f of files) {
    const m = /^(pack-[0-9a-f]+)\.pack$/.exec(f);
    if (!m || files.has(`${m[1]}.idx`)) continue;
    try {
      if (Date.now() - statSync(join(packDir, f)).mtimeMs < LEFT_MS) continue;
    } catch {
      continue;
    }
    takePackAway(packDir, m[1]!);
  }
}

/** A file or folder written to the disk itself, not only to the system's cache. */
function durable(path: string): void {
  let fd: number | null = null;
  try {
    fd = openSync(path, 'r');
    fsyncSync(fd);
  } catch { /* a folder cannot be on some systems (Windows): its files were */ } finally {
    if (fd !== null) closeSync(fd);
  }
}

function safeList(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}
