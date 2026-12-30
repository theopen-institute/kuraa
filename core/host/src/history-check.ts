// This device's own copy of a workspace's history, checked whole, and mended where it can be (0826). What another device
// sends is checked as it comes (objectCheck.ts); what is here could still be damaged after (a disk's fault, a file cut
// short by a stop before 0809's syncing, a pack broken by another program), and was found only when something read it,
// failing then, and every sync after. Now each history this device holds (the workspace's own branches, and each space's)
// is walked as a pack from another device is, every commit and tree read:
// - lightly as the host starts, and each day, each file looked for;
// - in full, each file read too (libgit2 checking it against its id), where the history is in doubt (1081): the computer
//   went down with the workspace open, the folder is a copy of what it was (restored, say), or a check or a read found
//   something wrong. Not by the calendar: what nothing reads is read through a little at a time (history-walk.ts).
// A file not here or damaged, and not let go of on purpose (0756), is fetched again from a device that keeps a whole
// copy (the way past versions let go of are), a damaged one taken out first: libgit2 writes no object it takes itself
// to have. Where the check still fails (a commit or tree damaged, or a file whose pack holds others stored against it),
// the whole of that history is asked of a whole copy, by a pack that leaves out nothing this device says it has (it says
// it has nothing), and every damaged object read from it by its id (0860). What cannot be mended (no whole copy to ask,
// or none that has it) is said: the log, and the page.
import { copyFile, link, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { absent, isThereFollowing, readBytesIfThere, syncTree, writeAtomic } from './base/files.js';
import { blobId, objectId } from './git.js';
import { indexIds, packsIn } from './housekeeping.js';
import { checkReached, type LetGoItem, unaccountedFor, unreadableOf, type WholeCopies } from './peers/index.js';
import { SPACES } from './base/spaceRefs.js';
import type { Repository } from './repository.js';
import { inState, stateDirIn } from './base/stateFolder.js';
import type { Walk } from './history-walk.js';

/** How a check went: when, in full or not, what it mended, and what it could not (null: nothing). */
export interface HistoryChecked {
  at: string;
  full: boolean;
  /** When it was last checked in full. */
  fullAt?: string;
  mended: number;
  problem: string | null;
  /** Why the history is in doubt (1081), until a check in full has run. */
  doubt?: string;
  /** The folder its objects are in, as the disk numbers it: another number is a copy of the folder (1081). */
  folder?: number;
  /** A pass through everything, under way (history-walk.ts); and when the last one ended. */
  walk?: Walk;
  readAt?: string;
}

export interface HistoryCheckHost {
  readonly git: Pick<Repository, 'refs' | 'typesOf' | 'walk' | 'readMany' | 'missing' | 'writeBlob' | 'writeObject' | 'dropVersions' | 'gitDir'>;
  /** The devices keeping whole copies it can reach now; null where none. */
  wholeCopies(): WholeCopies | null;
  /** Its turn to change the repository (the host's serial). */
  turn<T>(fn: () => Promise<T>): Promise<T>;
  log(message: string): void;
}

/** Where the last check's outcome is kept, beside the history. */
const checkedFile = async (git: HistoryCheckHost['git']) => inState(stateDirIn(await git.gitDir()), 'history-checked.json');

/** The last check, as kept; null where none was. */
export async function lastChecked(git: HistoryCheckHost['git']): Promise<HistoryChecked | null> {
  try {
    return JSON.parse(await readFile(await checkedFile(git), 'utf8')) as HistoryChecked;
    // eslint-disable-next-line kuraa/read-not-absent -- runs one check more
  } catch {
    return null;
  }
}

/** What is kept being changed, by file: one change at a time, as a check and a step of the walk both keep theirs. */
const keeping = new Map<string, Promise<unknown>>();

/** What is kept of the checks changed (`change` is given what is kept, or what a first check would keep), and kept. */
export async function keepChecked(git: HistoryCheckHost['git'], change: (was: HistoryChecked) => HistoryChecked): Promise<HistoryChecked> {
  const file = await checkedFile(git);
  const next = (keeping.get(file) ?? Promise.resolve()).then(async () => {
    const now = change((await lastChecked(git)) ?? { at: new Date().toISOString(), full: false, mended: 0, problem: null });
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, JSON.stringify(now)).catch(() => undefined);
    return now;
  });
  const settled = next.catch(() => undefined).finally(() => {
    if (keeping.get(file) === settled) keeping.delete(file);
  });
  keeping.set(file, settled);
  return next;
}

/** The history put in doubt (1081), and why: the next check is in full. The first reason is kept. */
export async function doubt(git: HistoryCheckHost['git'], why: string): Promise<void> {
  await keepChecked(git, (was) => (was.doubt ? was : { ...was, doubt: why }));
}

/** Whether the next check is to be in full: the history is in doubt (1081). */
export async function fullDue(git: HistoryCheckHost['git']): Promise<boolean> {
  return !!(await lastChecked(git))?.doubt;
}

/**
 * The folder its objects are in looked at (1081): where the disk numbers it otherwise than when it was last looked at,
 * it is a copy of that folder (restored from a backup, copied to another disk), and its history is in doubt. Moved on
 * its own disk it is the same folder still.
 */
export async function folderLookedAt(git: HistoryCheckHost['git']): Promise<void> {
  // eslint-disable-next-line kuraa/read-not-absent -- no number to read: nothing said
  const ino = (await stat(join(await git.gitDir(), 'objects')).catch(() => null))?.ino;
  if (!ino) return;
  await keepChecked(git, (was) => (was.folder === ino ? was : { ...was, folder: ino, ...(was.folder && !was.doubt ? { doubt: 'its folder is a copy of the one last checked' } : {}) }));
}

/** The histories this device holds, by space ('' for the workspace's own): their tips. */
async function histories(git: HistoryCheckHost['git']): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const r of await git.refs('refs/heads/', SPACES)) {
    const space = r.name.startsWith(SPACES) ? r.name.slice(SPACES.length).split('/')[0]! : '';
    out.set(space, [...new Set([...(out.get(space) ?? []), r.oid])]);
  }
  return out;
}

/**
 * Whether the history in this git folder is whole (1000 B8), as the light check at a start looks: every commit and tree
 * read, each file looked for, those let go of on purpose (0756) not missed. Null where it is, else what is wrong (no
 * history at all, too). Reads only: nothing mended, nothing kept of it.
 */
export async function notWhole(git: Repository, gitDir: string): Promise<string | null> {
  try {
    const held = await histories(git);
    if (!held.size) return 'it holds no history';
    const letGo = unaccountedFor(gitDir);
    for (const tips of held.values()) {
      const said = await checkReached(git, tips, [], { readBlobs: false, blobs: (absent) => letGo(absent) });
      if (said) return said;
    }
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/**
 * Check this device's history (`full`: every file read too), mending what can be: its outcome, kept for the next start
 * and the page. Never throws: what went wrong is its problem.
 */
export async function checkHistory(h: HistoryCheckHost, o: { full: boolean }): Promise<HistoryChecked> {
  const gitDir = await h.git.gitDir();
  const letGo = unaccountedFor(gitDir);
  let mended = 0;
  let problem: string | null = null;
  try {
    mended += await finishMending(h);
    for (const [space, tips] of await histories(h.git)) {
      const which = space ? `a space's history (${space})` : "the workspace's history";
      const types = await h.git.typesOf(tips);
      const commits = tips.filter((t) => types.get(t) === 'commit');
      if (!commits.length) continue;
      // Files the check could not mend by themselves (no whole copy had them, or they would not be taken out).
      const unmended = new Set<string>();
      // A commit gone from the middle of it stops the walk itself (libgit2's own words then).
      const check = () => checkReached(h.git as Repository, commits, [], {
        readBlobs: o.full,
        blobs: async (absent, where) => {
          // Let go of on purpose (0756): fetched when opened, not mended.
          const lost = await letGo(absent);
          if (!lost.length) return [];
          const fixed = await mend(h, space, lost, where);
          mended += fixed.size;
          const left = lost.filter((id) => !fixed.has(id));
          for (const id of left) unmended.add(id);
          return left;
        },
      }).catch((e: Error) => e.message);
      let said = await check();
      if (said) {
        // The whole of this history from a whole copy (0860): a commit or tree, and what a damaged pack holds, mended.
        const fixed = await mendWhole(h, space, letGo, [...unmended]).catch((e: Error) => {
          h.log(`history checked: the whole history could not be had to mend it: ${e.message}`);
          return 0;
        });
        if (fixed) {
          mended += fixed;
          said = await check();
        }
      }
      if (said) {
        problem = `${which}: ${said}`;
        break;
      }
    }
  } catch (e) {
    problem = (e as Error).message;
  }
  const at = new Date().toISOString();
  // What a light check finds that it had not found before puts the history in doubt: the next is in full (1081). One in
  // full ends the doubt, and is a pass through everything the history reaches.
  const checked = await keepChecked(h.git, (was) => {
    const { doubt: _doubt, walk: _walk, ...rest } = was;
    const found = mended || (problem && problem !== was.problem) ? 'a check found something missing or damaged' : undefined;
    return o.full
      ? { ...rest, at, full: true, fullAt: at, readAt: at, mended, problem }
      : { ...was, at, full: false, mended, problem, ...(found && !was.doubt ? { doubt: found } : {}) };
  });
  if (mended) h.log(`history checked: ${mended} file${mended > 1 ? 's' : ''} damaged or missing, mended from a whole copy`);
  if (problem) h.log(`history checked: ${problem}${h.wholeCopies() ? '' : ' (no device keeping a whole copy could be reached to mend it)'}`);
  return checked;
}

/**
 * Where the copies of damaged files are kept while they are mended (0832): on the disk before the damaged one is taken
 * out, so that a stop between the two leaves the copy here, never only on another device.
 */
const mendingFolder = async (git: HistoryCheckHost['git']) => inState(stateDirIn(await git.gitDir()), 'mending');

/** A copy kept while it was mended, as its id says (null: none, or not the bytes of that id). */
async function keptCopy(git: HistoryCheckHost['git'], id: string): Promise<Buffer | null> {
  const bytes = await readBytesIfThere(join(await mendingFolder(git), id));
  return bytes && blobId(bytes) === id ? bytes : null;
}

/**
 * Files not here or damaged, fetched again from a whole copy (or kept here from a mending cut short), each where it was
 * found (its commit and path): those mended. Only bytes that are what their id says (0832), and in the turn, those
 * still not to be read: a damaged one is kept as its copy on the disk, then taken out (libgit2 takes itself to have it,
 * and writes no copy over it), then the copy written.
 */
async function mend(h: HistoryCheckHost, space: string, ids: string[], where: (oid: string) => { commit: string; path: string } | undefined): Promise<Set<string>> {
  const got = new Map<string, Buffer>();
  for (const id of ids) {
    const kept = await keptCopy(h.git, id);
    if (kept) got.set(id, kept);
  }
  const copies = h.wholeCopies();
  const wanted = ids.filter((id) => !got.has(id)).flatMap((oid) => {
    const at = where(oid);
    return at ? [{ oid, item: { type: 'blob', size: 0, space, commit: at.commit, path: at.path } satisfies LetGoItem }] : [];
  });
  if (copies && wanted.length) {
    const fetched = await copies.get(wanted).catch(() => new Map<string, Buffer>());
    for (const [id, bytes] of fetched) {
      if (blobId(bytes) === id) got.set(id, bytes);
      else h.log(`history checked: a whole copy sent bytes that are not ${id}: not mended from them`);
    }
  }
  if (!got.size) return new Set();
  const folder = await mendingFolder(h.git);
  return h.turn(async () => {
    // Read again in the turn: mended meanwhile (brought in, or by another check) is left as it is.
    const still = new Set(await unreadableOf(h.git, [...got.keys()]));
    const missing = new Set(await h.git.missing([...still]));
    const damaged = [...still].filter((id) => !missing.has(id));
    if (damaged.length) {
      await mkdir(folder, { recursive: true });
      for (const id of damaged) await writeAtomic(join(folder, id), got.get(id)!);
      await h.git.dropVersions(damaged);
    }
    const fixed = new Set<string>();
    for (const id of still) if ((await h.git.writeBlob(got.get(id)!)) === id) fixed.add(id);
    // Mended only where it can be read now: one that could not be taken out (its pack holds others stored against it:
    // dropObjects leaves such a pack as it is) is still the damaged one, for mendWhole (0860).
    for (const id of await unreadableOf(h.git, [...fixed])) fixed.delete(id);
    for (const id of got.keys()) if (fixed.has(id) || !still.has(id)) await rm(join(folder, id), { force: true });
    return fixed;
  });
}

/** A kept copy's name: the id, and the kind where it is not a file (0860: `<id>.tree`, `<id>.commit`). */
const KEPT = /^([0-9a-f]{40}|[0-9a-f]{64})(?:\.(blob|tree|commit|tag))?$/;

/**
 * Copies kept from a mending cut short (a stop between taking the damaged file out and writing its copy): written now,
 * where still missing; let go of once the history has them. How many were written.
 */
async function finishMending(h: HistoryCheckHost): Promise<number> {
  const folder = await mendingFolder(h.git);
  const names = (await readdir(folder).catch((e) => absent(e, [] as string[]))).filter((n) => KEPT.test(n));
  if (!names.length) return 0;
  return h.turn(async () => {
    let written = 0;
    for (const name of names) {
      const [, id, kind] = KEPT.exec(name)!;
      const type = (kind ?? 'blob') as 'blob' | 'tree' | 'commit' | 'tag';
      const read = await readBytesIfThere(join(folder, name));
      const bytes = read && objectId(type, read, id!.length) === id ? read : null;
      if (bytes && (await h.git.missing([id!])).length && (await h.git.writeObject(type, bytes)) === id) written++;
      // Kept while the history lacks it still; one not what its name says is no copy of it.
      if (bytes && (await h.git.missing([id!])).length) continue;
      await rm(join(folder, name), { force: true });
    }
    return written;
  });
}

/**
 * The ids of these that `repo` lacks, cannot read, or reads as other bytes than the id says, whatever their kind (0860):
 * a few at a time, and one at a time where a few together cannot be read.
 */
async function damagedOf(repo: HistoryCheckHost['git'], ids: string[]): Promise<string[]> {
  const out: string[] = [];
  const bad = async (batch: string[]): Promise<string[] | null> => {
    try {
      const got = await repo.readMany(batch);
      return batch.filter((id) => {
        const o = got.get(id);
        return !o || objectId(o.type, o.data, id.length) !== id;
      });
    } catch {
      return null;
    }
  };
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const b = await bad(batch);
    if (b) out.push(...b);
    else for (const id of batch) out.push(...((await bad([id])) ?? [id]));
  }
  return out;
}

/**
 * The packs that hold any of these kept apart as they are, with their indexes (1089), before they are taken out: a second
 * name for the same file, or a copy where the disk gives none. On the disk itself as it returns, and thrown where they
 * could not be kept, so that nothing is taken out. The folder they are in: nothing reads it, nor takes anything from it.
 */
async function keepPacks(git: HistoryCheckHost['git'], ids: Set<string>): Promise<string> {
  const gitDir = await git.gitDir();
  const folder = inState(stateDirIn(gitDir), 'damaged-packs');
  const objects = join(gitDir, 'objects');
  await mkdir(folder, { recursive: true });
  for (const p of packsIn(objects)) {
    const idx = join(objects, 'pack', `${p.name}.idx`);
    if (!isThereFollowing(idx) || !indexIds(idx).some((id) => ids.has(id))) continue;
    for (const name of [`${p.name}.idx`, `${p.name}.pack`]) {
      const from = join(objects, 'pack', name);
      const to = join(folder, name);
      if (isThereFollowing(to)) continue;
      const writing = `${to}.part`;
      await rm(writing, { force: true });
      await link(from, writing).catch(() => copyFile(from, writing));
      await rename(writing, to);
    }
  }
  await syncTree(folder);
  return folder;
}

/**
 * Mend a history from the whole of it, as a whole copy has it (0860), where the check of it fails still: its commits and
 * trees read here, every object it holds looked for here, and the files the check could not mend (`unmended`) are what
 * is damaged; then every object of a pack here that holds one of those, read too, so that those stored against a damaged
 * one are found with it. Each is read from the whole copy's pack by its id, kept on the disk (0832), then, in the turn,
 * the damaged ones taken out (with the pack's others that cannot be read either, as the pack cannot be written again
 * without them; that pack kept apart, 1089) and the copies written. How many were mended.
 */
async function mendWhole(h: HistoryCheckHost, space: string, letGo: (absent: string[]) => Promise<string[]>, unmended: string[]): Promise<number> {
  const copies = h.wholeCopies();
  if (!copies?.history) return 0;
  const held = await copies.history(space);
  if (!held) return 0;
  try {
    const theirs = held.repo;
    const ids = await held.ids();
    const all = new Set(ids);
    const kinds = await theirs.typesOf(ids);
    const files = ids.filter((id) => kinds.get(id) === 'blob');
    // What is wrong here: commits and trees (few, and small) read; files looked for, those let go of on purpose left.
    const damaged = new Set([
      ...(await damagedOf(h.git, ids.filter((id) => kinds.get(id) !== 'blob'))),
      ...(await letGo(await h.git.missing(files))),
      ...unmended.filter((id) => all.has(id)),
    ]);
    if (!damaged.size) return 0;
    // A pack here holding one of them: every object in it read, those stored against a damaged one damaged too.
    const objects = join(await h.git.gitDir(), 'objects');
    const pack = join(objects, 'pack');
    const lost = new Set<string>();
    for (const p of packsIn(objects)) {
      const idx = join(pack, `${p.name}.idx`);
      if (!isThereFollowing(idx)) continue;
      const inPack = indexIds(idx);
      if (!inPack.some((id) => damaged.has(id))) continue;
      for (const id of await damagedOf(h.git, inPack.filter((x) => !damaged.has(x)))) {
        if (all.has(id)) damaged.add(id);
        else lost.add(id);
      }
    }
    // The copies, each what its id says.
    const got = new Map<string, { type: 'blob' | 'tree' | 'commit' | 'tag'; data: Buffer }>();
    const read = await theirs.readMany([...damaged]).catch(() => new Map<string, { type: string; data: Buffer } | null>());
    for (const id of damaged) {
      const o = read.get(id);
      if (o && /^(blob|tree|commit|tag)$/.test(o.type) && objectId(o.type, o.data, id.length) === id) got.set(id, o as { type: 'blob' | 'tree' | 'commit' | 'tag'; data: Buffer });
    }
    if (!got.size) return 0;
    const folder = await mendingFolder(h.git);
    return await h.turn(async () => {
      // Read again in the turn: mended meanwhile (brought in, or by another check) is left as it is.
      const still = new Set(await damagedOf(h.git, [...got.keys()]));
      if (!still.size) return 0;
      await mkdir(folder, { recursive: true });
      for (const id of still) await writeAtomic(join(folder, `${id}.${got.get(id)!.type}`), got.get(id)!.data);
      // Those of a damaged pack that no whole copy's history has and that still cannot be read: taken out with it, as the
      // pack cannot be written again without them; missing from now on, which a check of another history may mend. The
      // pack is kept (1089): one only stored against a damaged object is sound itself, and may be the last there is.
      const missing = new Set(await h.git.missing([...lost]));
      const goingToo = await damagedOf(h.git, [...lost].filter((id) => !missing.has(id)));
      const kept = goingToo.length ? await keepPacks(h.git, new Set(goingToo)) : '';
      await h.git.dropVersions([...still, ...goingToo]);
      if (goingToo.length) h.log(`history checked: ${goingToo.length} damaged object${goingToo.length > 1 ? 's' : ''} that no whole copy of this history has, taken out with the pack that held ${goingToo.length > 1 ? 'them' : 'it'}; that pack is kept in ${kept}`);
      const fixed = new Set<string>();
      for (const id of still) {
        const c = got.get(id)!;
        if ((await h.git.writeObject(c.type, c.data)) === id) fixed.add(id);
      }
      for (const id of await damagedOf(h.git, [...fixed])) fixed.delete(id);
      for (const id of fixed) await rm(join(folder, `${id}.${got.get(id)!.type}`), { force: true });
      return fixed.size;
    });
  } finally {
    await held.drop();
  }
}
