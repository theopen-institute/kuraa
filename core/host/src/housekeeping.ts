// A repository's housekeeping where there is no git program to do it (0256): a phone's, or a computer's without
// git. Git's own (`gc --auto`) is used wherever there is one (0248).
//
// Only the half that cannot lose anything: objects gathered into a pack, and then taken away only where the new
// pack holds them. Loose objects (each commit's blobs, trees and commit; small fetches kept loose, peers/packs.ts)
// are packed once there are many, and packs gathered into one once there are many; an object nothing reaches is
// kept as it is (git's prune, with its grace periods, is not done here).
//
// The new pack is written by libgit2's pack builder straight into the pack folder (never whole in memory), through its
// indexer, which reads every object in it, works out each one's id from what it holds, and writes the pack's index
// only once all are sound. So an id in that index is an object the pack holds, whole: only those are taken away, a
// loose object's file or a pack every one of whose objects it holds. The new pack is written to disk (fsync) before
// anything is taken away.
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isThereFollowing } from './base/files.js';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { packIndexHas, packIndexIds } from './pack-index.js';

/** git's defaults: `gc.auto` (loose objects, about), `gc.autoPackLimit` (packs). */
export const LOOSE_LIMIT = 6700;
export const PACK_LIMIT = 50;
/** The least loose objects take up before they are packed for outweighing the packs (1088), as a chain's whole pack (0868). */
export const LOOSE_LEAST = 4 * 1024 * 1024;
/** What loose objects take up that is packed however large the packs beside them are: 70 MB of packs left tens of MB loose. */
export const LOOSE_MOST = 32 * 1024 * 1024;
/** How much is packed at a time where Kuraa does it (looseBatches, 1088): about a second, of what no compression makes smaller. */
export const BATCH = 16 * 1024 * 1024;

/**
 * What is gathered of too many packs in one go (1157): the smallest up to this, a second or a few of libgit2's thread,
 * which every fetch waits for meanwhile. All but the largest at once took as long as the history is large, each time.
 * The rest have their turn later, should there still be too many.
 */
export const GATHER_MOST = 64 * 1024 * 1024;

export interface Gathering {
  /** The repository's objects folder (`.git/objects`). */
  objects: string;
  /** Loose objects, about, past which they are packed; 0: never (as `gc.auto` 0). */
  looseLimit?: number;
  /** Packs past which they are gathered into one; 0: never (as `gc.autoPackLimit` 0). */
  packLimit?: number;
  /** A pack of these objects (deltas found; an id it cannot read, left out), written with its index into the pack folder: its name (`pack-<id>`), or null where none was. */
  write(ids: string[]): string | null;
  /** A pack's file whose index was lost indexed again, its index written beside it (0832): whether it was. */
  index?(packFile: string): boolean;
  /** What packs gathered for being too many are together at the most, in bytes (GATHER_MOST). */
  most?: number;
  /** Every pack gathered (but those kept), the largest too: where they hold the same objects again (0956). */
  all?: boolean;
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
function looseEstimate(objects: string): number {
  try {
    return readdirSync(join(objects, '17')).filter((f) => HEX38.test(f)).length * 256;
    // eslint-disable-next-line kuraa/read-not-absent -- gathered later
  } catch {
    return 0;
  }
}

/**
 * Whether loose objects that take up `loose` on disk outweigh the packs (1088), and are LOOSE_LEAST at least. Loose, each
 * version of a file is whole; packed, most are what differs from another. git counts them alone, so a few hundred
 * versions of a large file took more than twice what the whole history does packed, and were not due. Beside large
 * packs, LOOSE_MOST is enough.
 */
export function outweighsPacks(objects: string, loose: number): boolean {
  return loose > Math.max(LOOSE_LEAST, Math.min(LOOSE_MOST, packsIn(objects).reduce((n, p) => n + p.size, 0)));
}

/** The loose objects, each with what it takes up and when it was written. */
async function weighed(objects: string): Promise<{ id: string; size: number; at: number }[]> {
  const out: { id: string; size: number; at: number }[] = [];
  // eslint-disable-next-line kuraa/read-not-absent -- weighed as less: packed later
  for (const dir of (await readdir(objects).catch(() => [] as string[])).filter((d) => HEX2.test(d))) out.push(...await weighedIn(objects, dir));
  return out;
}

/** The same, of one of the 256 folders they are in. */
async function weighedIn(objects: string, dir: string): Promise<{ id: string; size: number; at: number }[]> {
  // eslint-disable-next-line kuraa/read-not-absent -- weighed as less: packed later
  const files = (await readdir(join(objects, dir)).catch(() => [] as string[])).filter((f) => HEX38.test(f));
  // eslint-disable-next-line kuraa/read-not-absent -- packed meanwhile, or weighed as less: packed later
  return Promise.all(files.map((f) => stat(join(objects, dir, f)).then((s) => ({ id: dir + f, size: s.size, at: s.mtimeMs }), () => ({ id: dir + f, size: 0, at: 0 }))));
}

/** The loose objects of one of the 256 folders, as last weighed: what they take up, and when the folder last changed then. */
export type Weighed = Map<string, { at: number; bytes: number }>;
/** A folder changed this lately may change again within the same tick of the disk's clock: weighed anew. */
const SETTLED_MS = 2000;

/**
 * What the loose objects take up, in bytes: those that are packed for their weight (looseBatches). Asked each time
 * housekeeping is, after every few commits and every fetch, so each folder is weighed again only where it changed since
 * (1157): an object is never written over, and one come or gone changes its folder's time.
 */
export async function looseBytes(objects: string, before: Weighed = new Map()): Promise<number> {
  let total = 0;
  // eslint-disable-next-line kuraa/read-not-absent -- weighed as less: packed later
  for (const dir of (await readdir(objects).catch(() => [] as string[])).filter((d) => HEX2.test(d))) {
    // eslint-disable-next-line kuraa/read-not-absent -- gone meanwhile
    const at = await stat(join(objects, dir)).then((s) => s.mtimeMs, () => null);
    if (at === null) continue;
    const known = before.get(dir);
    if (known?.at === at) {
      total += known.bytes;
      continue;
    }
    const bytes = (await weighedIn(objects, dir)).reduce((n, o) => n + (o.size > BATCH ? 0 : o.size), 0);
    if (Date.now() - at > SETTLED_MS) before.set(dir, { at, bytes });
    total += bytes;
  }
  return total;
}

/**
 * The loose objects in groups of `most` bytes at the most, to be packed one group at a time (1088): all at once held
 * libgit2's thread for seconds, and every fetch with it. One larger is left loose, and out of the weight (1093): packing
 * it took three times its size in memory, and most so large are of a kind nothing makes smaller. In the order they were written, so that
 * versions of a file made one after another are in one pack, each most of what the one before is.
 */
export async function looseBatches(objects: string, most = BATCH): Promise<string[][]> {
  const out: string[][] = [];
  let bytes = 0;
  for (const o of (await weighed(objects)).filter((x) => x.size <= most).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) {
    if (!out.length || bytes + o.size > most) {
      out.push([]);
      bytes = 0;
    }
    out.at(-1)!.push(o.id);
    bytes += o.size;
  }
  return out;
}

/** These loose objects packed, and the file of each taken away where the new pack holds it: how many went. */
export function packLoose(objects: string, ids: string[], write: Gathering['write']): number {
  const made = written(objects, write(ids));
  if (!made) return 0;
  const packDir = join(objects, 'pack');
  const holds = new Set(indexIds(join(packDir, `${made.name}.idx`)));
  for (const ext of ['pack', 'idx']) durable(join(packDir, `${made.name}.${ext}`));
  durable(packDir);
  return removeLoose(objects, ids.filter((id) => holds.has(id)));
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
      // eslint-disable-next-line kuraa/read-not-absent -- left out, so never taken away
    } catch {
      continue;
    }
    out.push({ name: m[1]!, size, kept: files.has(`${m[1]}.keep`) || files.has(`${m[1]}.promisor`) });
  }
  return out.sort((a, b) => a.size - b.size);
}

/** The ids a pack's index lists. */
export function indexIds(file: string): string[] {
  return packIndexIds(readFileSync(file), file);
}

/** The pack `write` made, where it is one here with its index (else none: nothing is taken away for it). */
function written(objects: string, name: string | null): Pack | null {
  return name ? (packsIn(objects).find((p) => p.name === name) ?? null) : null;
}

/** The smallest of these packs (smallest first), together no larger than `most`; two at least, and never the largest. */
function smallest(packs: Pack[], most: number): Pack[] {
  let bytes = 0;
  return packs.slice(0, -1).filter((p, i) => (bytes += p.size) <= most || i < 2);
}

/** Every object in this folder, loose or in a pack its index lists, whether it can be read or not. */
export function allIds(objects: string): string[] {
  return [...new Set([...looseIds(objects), ...packsIn(objects).flatMap((p) => indexIds(join(objects, 'pack', `${p.name}.idx`)))])];
}

/**
 * Housekeeping where due: loose objects packed once there are more than `looseLimit` (about), and packs
 * gathered into one once there are more than `packLimit` (the smallest, as `most` allows). Null where
 * nothing was due.
 */
export function gather(o: Gathering): Gathered | null {
  const looseLimit = o.looseLimit ?? LOOSE_LIMIT;
  const packLimit = o.packLimit ?? PACK_LIMIT;
  const before = packsIn(o.objects);
  const free = before.filter((p) => !p.kept);
  const tooManyLoose = looseLimit > 0 && looseEstimate(o.objects) > looseLimit;
  const tooManyPacks = (packLimit > 0 && free.length > packLimit) || (!!o.all && free.length > 1);
  if (!tooManyLoose && !tooManyPacks) return null;
  const packDir = join(o.objects, 'pack');
  // The packs to gather: the smallest, where there are too many, as many as GATHER_MOST allows (never the largest, nor
  // those kept); all of them where asked.
  const gathered = tooManyPacks ? (o.all ? free : smallest(free, o.most ?? GATHER_MOST)) : [];
  const fromPacks = new Map<string, string[]>(gathered.map((p) => [p.name, indexIds(join(packDir, `${p.name}.idx`))]));
  const loose = looseIds(o.objects);
  const ids = [...new Set([...loose, ...[...fromPacks.values()].flat()])];
  if (!ids.length) return null;
  // A pack's file left by an earlier round whose index went (held open on Windows then): taken away now.
  leftWithoutIndex(packDir, o.index);

  // The new pack, by the name its writer gives it: never one another writer added meanwhile (a fetch kept). Made of
  // exactly what one here held, it is that one, and holds what it holds.
  const made = written(o.objects, o.write(ids));
  const holds = new Set(made ? indexIds(join(packDir, `${made.name}.idx`)) : []);
  if (made) {
    for (const ext of ['pack', 'idx']) durable(join(packDir, `${made.name}.${ext}`));
    durable(packDir);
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
    // In use (Windows): left, and gathered again later, or its file alone taken away later.
    takePackAway(packDir, name);
    // eslint-disable-next-line kuraa/read-not-absent -- a count only
    if (!existsSync(join(packDir, `${name}.pack`))) packsRemoved++;
  }
  return { packed: holds.size, looseRemoved, packsRemoved };
}

/**
 * Loose objects a pack holds too, taken away, as git's `prune-packed` (0956): a pack taken in (a fetch, another device's
 * sealed pack) holds objects this device wrote loose before, which no housekeeping takes away until `gc --auto` comes
 * to its 6,700, nor libgit2's ever (0248, 0256). Only what an index lists, read whole, is taken away, so nothing is lost,
 * whether or not past versions were let go of here (0756). How many.
 */
export function prunePacked(objects: string): number {
  const loose = looseIds(objects);
  if (!loose.length) return 0;
  const packDir = join(objects, 'pack');
  const held = new Set<string>();
  for (const p of packsIn(objects)) {
    let idx: Buffer;
    try {
      idx = readFileSync(join(packDir, `${p.name}.idx`));
      // eslint-disable-next-line kuraa/read-not-absent -- taken away meanwhile: its objects left loose
    } catch {
      continue;
    }
    for (const id of packIndexHas(idx, loose.filter((x) => !held.has(x)), p.name)) held.add(id);
  }
  return removeLoose(objects, held);
}

/**
 * How many of the packs' entries another, larger pack holds too (0956): a pack taken in whole (another device's whole
 * sealed pack, the history entire) holds again what is here, and neither git's housekeeping nor Kuraa's gathers packs
 * until there are 50. Each pack's ids looked up in those after it, never all held at once. Of all the entries.
 */
export function packedAgain(objects: string): { again: number; entries: number } {
  const packDir = join(objects, 'pack');
  const packs = packsIn(objects).filter((p) => !p.kept);
  let again = 0;
  let entries = 0;
  const idx = (name: string) => readFileSync(join(packDir, `${name}.idx`));
  for (const [i, p] of packs.entries()) {
    let ids: string[];
    try {
      ids = indexIds(join(packDir, `${p.name}.idx`));
    } catch {
      continue;
    }
    entries += ids.length;
    let left = ids;
    for (const later of packs.slice(i + 1)) {
      if (!left.length) break;
      let found: Set<string>;
      try {
        found = packIndexHas(idx(later.name), left, later.name);
      } catch {
        continue;
      }
      again += found.size;
      left = left.filter((id) => !found.has(id));
    }
  }
  return { again, entries };
}

/** These loose objects' files removed, and the folders they leave empty: how many went. */
function removeLoose(objects: string, ids: Iterable<string>): number {
  let n = 0;
  const emptied = new Set<string>();
  for (const id of ids) {
    try {
      rmSync(join(objects, id.slice(0, 2), id.slice(2)));
      n++;
      emptied.add(id.slice(0, 2));
    } catch { /* gone already, or in use (Windows): taken away by a later round */ }
  }
  for (const dir of emptied) {
    try {
      rmdirSync(join(objects, dir));
    } catch { /* not empty */ }
  }
  return n;
}

export interface Keeping {
  /** The repository's objects folder. */
  objects: string;
  /** The objects to keep: every other is taken away (0956: the sealed repository's, by what Kuraa keeps of its chains). */
  keep: ReadonlySet<string>;
  /**
   * A loose object not kept, younger than this, left: a fetch writes each object as it comes, before a ref names it
   * (as git's prune leaves what is younger than two weeks).
   */
  graceMs: number;
  /** As Gathering's: a pack of these objects written into the pack folder, its name, or null. */
  write(ids: string[]): string | null;
  /** As Gathering's: a pack whose index was lost indexed again. */
  index?(packFile: string): boolean;
  /** Packs whose objects are all kept, past which all but the largest are gathered with the rest. */
  packLimit?: number;
}

export interface KeptOnly {
  /** Objects taken away, loose or packed. */
  dropped: number;
  /** Objects in the new pack (those kept that were loose, or in a pack taken away). */
  packed: number;
  /** Packs taken away, each holding what was not kept, or gathered. */
  packsRemoved: number;
}

/**
 * Only `keep` kept (0956), where what git reaches is not what is to be kept: the sealed repository's commits name other
 * chains' commits as parents (0868, item 3), so git's own collection keeps every whole pack any chain ever named, and its
 * repack fails once one is taken away. Every pack holding an object not kept is written again without it (with the kept
 * loose objects, into one new pack), and taken away once the new pack holds every kept object it held; kept loose objects
 * packed, and taken away once packed; loose objects not kept taken away, once older than the grace. Packs kept (`.keep`)
 * are left as they are. Nothing kept is taken away unless a pack's index lists it, read whole.
 */
export function keepOnly(o: Keeping): KeptOnly {
  const packDir = join(o.objects, 'pack');
  leftWithoutIndex(packDir, o.index);
  const packs = packsIn(o.objects);
  const idsOf = new Map(packs.map((p) => [p.name, indexIds(join(packDir, `${p.name}.idx`))]));
  const clean: Pack[] = [];
  const dirty: string[] = [];
  for (const p of packs) {
    if (p.kept || idsOf.get(p.name)!.every((id) => o.keep.has(id))) clean.push(p);
    else dirty.push(p.name);
  }
  // Too many packs that need nothing taken away: all but the largest gathered too (packsIn: by size).
  const free = clean.filter((p) => !p.kept);
  if (free.length > (o.packLimit ?? 8)) {
    for (const p of free.slice(0, -1)) {
      dirty.push(p.name);
      clean.splice(clean.indexOf(p), 1);
    }
  }
  const inClean = new Set(clean.flatMap((p) => idsOf.get(p.name)!));
  const toPack = new Set<string>();
  const looseKept: string[] = [];
  const looseGone: string[] = [];
  const now = Date.now();
  for (const id of looseIds(o.objects)) {
    if (o.keep.has(id)) {
      looseKept.push(id);
      if (!inClean.has(id)) toPack.add(id);
      continue;
    }
    try {
      if (now - statSync(join(o.objects, id.slice(0, 2), id.slice(2))).mtimeMs < o.graceMs) continue;
      // eslint-disable-next-line kuraa/read-not-absent -- gone meanwhile: nothing to take away
    } catch {
      continue;
    }
    looseGone.push(id);
  }
  for (const name of dirty) for (const id of idsOf.get(name)!) if (o.keep.has(id) && !inClean.has(id)) toPack.add(id);

  const made = toPack.size ? written(o.objects, o.write([...toPack])) : null;
  const holds = new Set(made ? indexIds(join(packDir, `${made.name}.idx`)) : []);
  if (made) {
    for (const ext of ['pack', 'idx']) durable(join(packDir, `${made.name}.${ext}`));
    durable(packDir);
  }
  const elsewhere = (id: string) => inClean.has(id) || holds.has(id);
  const dropped = new Set<string>();
  let packsRemoved = 0;
  for (const name of dirty) {
    if (made && name === made.name) continue;
    const ids = idsOf.get(name)!;
    // A kept object the new pack does not hold (one not to be read): the pack left as it is.
    if (!ids.every((id) => !o.keep.has(id) || elsewhere(id))) continue;
    if (!takePackAway(packDir, name)) continue;
    packsRemoved++;
    for (const id of ids) if (!o.keep.has(id)) dropped.add(id);
  }
  removeLoose(o.objects, looseKept.filter(elsewhere));
  removeLoose(o.objects, looseGone);
  for (const id of looseGone) dropped.add(id);
  return { dropped: dropped.size, packed: holds.size, packsRemoved };
}

export interface Dropping {
  /** The repository's objects folder (`.git/objects`). */
  objects: string;
  /** The objects to take away: past versions a whole copy has confirmed it holds, in the device's list (0756). */
  drop: ReadonlySet<string>;
  /** As Gathering's: a pack of these objects written into the pack folder, its name, or null. */
  write(ids: string[]): string | null;
  /** As Gathering's: a pack whose index was lost indexed again. */
  index?(packFile: string): boolean;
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
  leftWithoutIndex(packDir, o.index);
  let packsRewritten = 0;
  const stillIn = new Set<string>();
  const held: { name: string; ids: string[] }[] = [];
  /** What the other packs, those holding none of `drop`, hold: read once a pack asks, not once for each of its ids. */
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
    if (keep.length) {
      const others = elsewhere(p.name);
      if (keep.every((id) => others.has(id))) keep.length = 0;
    }
    if (keep.length) {
      const made = written(o.objects, o.write(keep));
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
 * open by a repository that read it, is left, marked as let go of (`.let-go`, 0832): taken away by a later round
 * (`leftWithoutIndex`), which takes away no other pack without its index.
 */
function takePackAway(packDir: string, name: string): boolean {
  // A multi-pack index (git's maintenance writes one) names the pack: taken away first, as one naming a pack that is
  // gone fails git's reads of it (0956, App Testing's). git makes it again as it needs; each pack has its own index.
  for (const f of safeList(packDir)) {
    if (!f.startsWith('multi-pack-index')) continue;
    try {
      rmSync(join(packDir, f), { force: true });
    } catch { /* in use (Windows): taken away by a later round */ }
  }
  for (const ext of ['idx', 'pack', 'rev', 'bitmap', 'mtimes']) {
    try {
      rmSync(join(packDir, `${name}.${ext}`), { force: true });
    } catch { /* in use (Windows) */ }
  }
  const indexGone = !isThereFollowing(join(packDir, `${name}.idx`));
  if (!indexGone) return false;
  if (isThereFollowing(join(packDir, `${name}.pack`))) {
    // eslint-disable-next-line kuraa/write-whole -- an empty mark: there or not
    writeFileSync(join(packDir, `${name}.let-go`), '');
  } else rmSync(join(packDir, `${name}.let-go`), { force: true });
  return true;
}

/** How long a pack's file is left without its index before it is taken as one whose index was lost: one being
 * written has its index written after it, within moments. */
const LEFT_MS = 60 * 60 * 1000;
/** How long a pack git or libgit2 left half written is kept: one being written is never so old. git's own prune keeps them two weeks. */
const HALF_WRITTEN_MS = 24 * 60 * 60 * 1000;

/**
 * Packs' files without their index. One this housekeeping let go of (`takePackAway`, its file held open then, marked)
 * taken away. Any other, an hour old, had its index lost, not taken away (0832): it may hold the only copy of what it
 * holds. Indexed again where `index` can (libgit2's indexer reads each object whole, as a fetched pack's); else left
 * as it is, where no reader looks at it, and indexed again by a later round.
 */
function leftWithoutIndex(packDir: string, index?: (packFile: string) => boolean): number {
  let indexed = 0;
  const files = new Set(safeList(packDir));
  for (const f of files) {
    const m = /^(pack-[0-9a-f]+)\.pack$/.exec(f);
    if (!m || files.has(`${m[1]}.idx`)) continue;
    if (files.has(`${m[1]}.let-go`)) {
      takePackAway(packDir, m[1]!);
      continue;
    }
    try {
      if (Date.now() - statSync(join(packDir, f)).mtimeMs < LEFT_MS) continue;
      // eslint-disable-next-line kuraa/read-not-absent -- not indexed now; nothing taken away
    } catch {
      continue;
    }
    try {
      if (index?.(join(packDir, f))) indexed++;
    } catch { /* one cut short or damaged: left as it is */ }
  }
  // What git left of a pack it failed to write (a full disk, 1088: a repack asked for each time what is loose doubles),
  // and libgit2 of one it was stopped at (a phone's app ended, 1093).
  for (const f of files) {
    if (!/^(?:tmp_(?:pack|idx|rev)|pack_git2)_/.test(f)) continue;
    try {
      if (Date.now() - statSync(join(packDir, f)).mtimeMs > HALF_WRITTEN_MS) rmSync(join(packDir, f), { force: true });
      // eslint-disable-next-line kuraa/read-not-absent -- nothing taken away
    } catch { /* gone already, or in use (Windows): taken away by a later round */ }
  }
  // A mark whose pack is gone.
  for (const f of files) {
    const m = /^(pack-[0-9a-f]+)\.let-go$/.exec(f);
    if (m && !files.has(`${m[1]}.pack`)) rmSync(join(packDir, f), { force: true });
  }
  return indexed;
}

/**
 * Packs without their index looked at (leftWithoutIndex), wherever housekeeping is done, by Kuraa or by a git program
 * (which neither indexes nor takes away such a pack): how many were indexed again, to be read from now on.
 */
export function packsWithoutIndex(objects: string, index: (packFile: string) => boolean): number {
  return leftWithoutIndex(join(objects, 'pack'), index);
}

/** A file or folder written to the disk itself, not only to the system's cache. */
export function durable(path: string): void {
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
    // eslint-disable-next-line kuraa/read-not-absent -- fewer gathered; only what a pack holds is removed
  } catch {
    return [];
  }
}
