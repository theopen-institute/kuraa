// Past versions of large files a device let go of, fetched when something reads them (0756): the sync core's (0792 R2).
//
// A device keeps every commit and tree, and every file in the workspace now; it may let go of past versions of large
// files, which stay in the history (the same commits, ids and signatures) and are fetched from a whole copy when
// opened. libgit2 is not changed and never fetches: the host fetches first, before it asks libgit2 for what it will
// read, so nothing waits on the network on libgit2's thread (0266). A read nobody foresaw fails as it would for any
// object git lacks, naming it.
//
// The device's list of what it let go of is kept beside its history (`<git dir>/kuraa/let-go.json`): each version's
// type and size, answered from it without fetching, and where to ask for it (its space, a commit of the space's
// history that has it, and the path there), as a whole copy checks a fetch against what the asker may read.
import { realpathSync } from 'node:fs';
import { link, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { hashing, randomBytes } from '../base/crypto.js';
import { writeAtomic, isThereFollowing } from '../base/files.js';
import type { Quarantine, Repository, TreeEntry } from '../repository.js';
import { spaceOfRef } from '../base/spaceRefs.js';
import { inState, stateDirIn } from '../base/stateFolder.js';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/** A file this large or larger has its past versions let go of where the device's setting says (0756). */
export const LARGE_FILE_BYTES = 1 << 20;
/** Challenges worked out for each version before it is let go of: one asked then, the rest kept for later. */
const CHALLENGES = 4;
/** A challenge's word, in bytes (said as hex): a whole copy answers only a word of this length. */
export const WORD_BYTES = 32;
/** Versions read, proved and let go of at a time. */
const BATCH = 64;

/** A version let go of: what is said of it without it, and where to ask for it. */
export interface LetGoItem {
  type: 'blob';
  size: number;
  /** The space whose history has it ('' for the workspace's own). */
  space: string;
  /** A commit of that history whose tree has it at `path`. */
  commit: string;
  path: string;
  /** Challenges about it, worked out while it was here, to ask a whole copy now and then (each asked once). */
  challenges?: { word: string; proof: string }[];
  // TRANSITION(0868, until 0.41): one let go of on a carrier's word, fetched back at the next round (PastVersionsKeeping).
  /**
   * Let go of in a sealed space before 0868's step 7, on the word of a carrier that held it in a pack log unopened: the
   * pack that holds it whole (the log, the pack's envelope's index, its entry's place), whose blocks are fetched and
   * opened here. Its challenges are about those blocks, and are asked of no one.
   */
  sealed?: { log: string; at: number; entry: [number, number] };
}

/** Versions wanted from a whole copy; the bytes of each it gives. One it cannot give is left out of the answer. */
export type FetchVersions = (wanted: { oid: string; item: LetGoItem }[]) => Promise<Map<string, Buffer>>;

/** The whole copies a device can reach now (peers/transfer.ts). */
export interface WholeCopies {
  get: FetchVersions;
  /** The answer to each version's word, from a whole copy that says it has it; none where none does. */
  prove(asked: { oid: string; item: LetGoItem; word: string }[]): Promise<Map<string, string>>;
  /**
   * Set where none that may read is linked now, carriers alone: they hold a sealed space unopened, so nothing is let go
   * of on their word (0868, step 7), and what once was (LetGoItem.sealed) is all they are asked for.
   */
  carriersOnly?: true;
  /** How many bytes fetching back may bring now: the room on the disk, less what a fetch leaves free. */
  room?(): Promise<number>;
  /**
   * The whole of a space's history ('' for the workspace's own), as a whole copy has it (0860): its pack, in a quarantine
   * that sees nothing here, for this device's damaged commits, trees and files to be read from by their ids; dropped by
   * the caller. Null where none could give it.
   */
  history?(space: string): Promise<Quarantine | null>;
}

/** How whole copies last answered for what this device let go of (0756), for Health: when, how many asked, how they answered. */
export interface PastVersionsChecked {
  at: number;
  asked: number;
  wrong: number;
  unanswered: number;
}

/**
 * A workspace's past versions, for its Health (0744, 0756): the device's mode, what is let go of, how whole copies last
 * answered for it, and what could not be fetched back (when, how many). Facts alone.
 */
export interface PastVersionsHealth {
  fetched: boolean;
  letGo: { versions: number; bytes: number };
  checked: PastVersionsChecked | null;
  lacking: { at: number; versions: number } | null;
}

/**
 * What Health says of past versions beyond the lists (0744, 0756): each history's last answers from the whole copies and
 * what could not be fetched back, by its git folder, since Kuraa started here. The device's (device.ts, 0831 R7): every
 * workspace's host and node on it note and read the same.
 */
export class PastVersionsFacts {
  private readonly checks = new Map<string, PastVersionsChecked>();
  private readonly lacks = new Map<string, { at: number; versions: number }>();

  /** How a history's whole copies last answered: kept where any was asked. */
  noteChecked(gitDir: string, c: Omit<PastVersionsChecked, 'at'>): void {
    if (c.asked) this.checks.set(gitDir, { at: Date.now(), ...c });
  }

  checked(gitDir: string): PastVersionsChecked | null {
    return this.checks.get(gitDir) ?? null;
  }

  /** What a history could not fetch back (how many), or (0) that it lacks none now. */
  noteLacking(gitDir: string, versions: number): void {
    if (versions) this.lacks.set(gitDir, { at: Date.now(), versions });
    else this.lacks.delete(gitDir);
  }

  lacking(gitDir: string): { at: number; versions: number } | null {
    return this.lacks.get(gitDir) ?? null;
  }

  /** Nothing held any more: the device closing. */
  close(): void {
    this.checks.clear();
    this.lacks.clear();
  }
}

/** A history's past versions, for its workspace's Health: the device's facts of it (`facts`), and its setting (`fetched`). */
export async function pastVersionsHealth(repo: Repository, facts: PastVersionsFacts, fetched: boolean): Promise<PastVersionsHealth> {
  const gitDir = await repo.gitDir();
  const all = await letGoListFor(gitDir).entries().catch(() => [] as [string, LetGoItem][]);
  return {
    fetched,
    letGo: { versions: all.length, bytes: all.reduce((n, [, item]) => n + item.size, 0) },
    checked: facts.checked(gitDir),
    lacking: facts.lacking(gitDir),
  };
}

/** The answer to a challenge about `bytes`: what a device keeps before it lets them go, and a whole copy gives. */
/** Challenges about `data` (a version, or the blocks that hold it as sealed): a random word each, and its answer. */
export function challengesFor(data: Buffer, count = CHALLENGES): { word: string; proof: string }[] {
  return Array.from({ length: count }, () => {
    const word = randomBytes(WORD_BYTES).toString('hex');
    return { word, proof: proofOf(word, data) };
  });
}

export function proofOf(word: string, bytes: Buffer): string {
  return hashing('sha256').update(Buffer.from(word, 'hex')).update(bytes).digest('hex');
}

/** Versions this device let go of and could not have when they were read. */
export class NotOnDevice extends Error {
  constructor(
    readonly versions: { oid: string; path: string }[],
    why: string,
  ) {
    const said = versions.slice(0, 3).map((v) => `${v.path} (${v.oid.slice(0, 7)})`).join(', ');
    super(`Not on this device: ${said}${versions.length > 3 ? ` and ${versions.length - 3} more` : ''}. ${why}`);
    this.name = 'NotOnDevice';
  }
}

/** Where a repository's list is: beside its history, in Kuraa's own folder in it. */
export const letGoFile = (gitDir: string) => inState(stateDirIn(gitDir), 'let-go.json');

const lists = new Map<string, LetGoList>();

/**
 * A history's folder as the system names it, however it was given: on a Mac /var is /private/var; on Windows a short
 * name (RUNNER~1, as the temporary folder's often is) is its long one, and the slashes and letters' case are the
 * system's (the native realpath; where there is none, as under Bare, the JavaScript one).
 */
function folderItself(gitDir: string): string {
  if (!isThereFollowing(gitDir)) return gitDir;
  return (realpathSync.native ?? realpathSync)(gitDir);
}

/** The one list of a history, shared by everything that opens it (housekeeping adds to the list readers use). */
/**
 * For checkReached's `blobs` (0804): of the files not here, those neither in `also` (a pack's left out) nor let go of on
 * this device.
 */
export function unaccountedFor(gitDir: string, also: ReadonlySet<string> = new Set()): (absent: string[]) => Promise<string[]> {
  return async (absent) => {
    const rest = absent.filter((a) => !also.has(a));
    if (!rest.length || !isThereFollowing(letGoFile(gitDir))) return rest;
    const list = letGoListFor(gitDir);
    const out: string[] = [];
    for (const a of rest) if (!(await list.get(a))) out.push(a);
    return out;
  };
}

export function letGoListFor(gitDir: string): LetGoList {
  // By the folder itself, however it was named (on a Mac, /var is /private/var).
  const dir = folderItself(gitDir);
  let list = lists.get(dir);
  if (!list) lists.set(dir, (list = new LetGoList(letGoFile(dir))));
  return list;
}

/** The device's list of versions it let go of, for one repository. */
/** Where a list is kept as it was before its last change: read where the list itself cannot be (0815). */
const lastOf = (file: string) => `${file}.last`;

/**
 * A list written whole, on the disk before it takes its name (writeAtomic: 0815, as the host writes every file it
 * writes whole), the one it replaces kept as `.last` first: what the versions let go of are can never be lost to a stop.
 */
async function writeList(file: string, text: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  if (isThereFollowing(file)) {
    await rm(lastOf(file), { force: true });
    await link(file, lastOf(file)).catch(() => undefined);
  }
  await writeAtomic(file, text);
}

export class LetGoList {
  private items: Map<string, LetGoItem> | null = null;
  private readonly told = new Set<(holds: boolean) => void>();

  constructor(private readonly file: string) {}

  /**
   * `fn` told each time the device comes to have let some version go, or none any more (0771: it says so to the others,
   * for the owner's Health); the returned function stops it.
   */
  onHolds(fn: (holds: boolean) => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }

  /** Whether any version is let go of. */
  async holds(): Promise<boolean> {
    return (await this.all()).size > 0;
  }

  private tellIf(before: number): void {
    const now = this.items?.size ?? 0;
    if (!before !== !now) for (const t of this.told) t(now > 0);
  }

  /**
   * Read again from the disk (after housekeeping let more go). One that cannot be read (cut short by a stop) is read from
   * the list as it was before its last change (`.last`, 0815); where neither can be, it is set aside and none is read:
   * the versions it named cannot be read here then, the rest of the workspace can, and whole copies hold those.
   */
  async load(): Promise<void> {
    const before = this.items?.size ?? 0;
    const read = async (file: string) => new Map(Object.entries((JSON.parse(await readFile(file, 'utf8')) as { version: 1; items: Record<string, LetGoItem> }).items ?? {}));
    if (!isThereFollowing(this.file)) this.items = new Map();
    else {
      try {
        this.items = await read(this.file);
      } catch (e) {
        const last = await read(lastOf(this.file)).catch(() => null);
        if (last) this.items = last;
        else {
          const aside = `${this.file}.unreadable-${Date.now()}`;
          await rename(this.file, aside).catch(() => undefined);
          console.error(`past versions: the list of those let go of could not be read (${(e as Error).message}): set aside as ${aside}`);
          this.items = new Map();
        }
      }
    }
    this.tellIf(before);
  }

  private async all(): Promise<Map<string, LetGoItem>> {
    if (!this.items) await this.load();
    return this.items!;
  }

  async get(oid: string): Promise<LetGoItem | undefined> {
    return (await this.all()).get(oid);
  }

  async size(): Promise<number> {
    return (await this.all()).size;
  }

  /** Every version let go of, with what is said of it. */
  async entries(): Promise<[string, LetGoItem][]> {
    return [...(await this.all())];
  }

  /** Each version's next challenge, taken off it (asked once only); none where it has none left. */
  async takeChallenges(oids: string[]): Promise<Map<string, { word: string; proof: string }>> {
    const all = await this.all();
    const out = new Map<string, { word: string; proof: string }>();
    for (const oid of oids) {
      const c = all.get(oid)?.challenges?.shift();
      if (c) out.set(oid, c);
    }
    if (out.size) await this.save();
    return out;
  }

  /**
   * Half the challenges a version keeps (rounded down), taken off it, for another device that lets it go too (0769: a
   * pack that leaves it out): each still asked once only, by one device or the other. None where it keeps fewer than two.
   */
  async giveChallenges(oid: string): Promise<{ word: string; proof: string }[]> {
    const item = (await this.all()).get(oid);
    const n = Math.floor((item?.challenges?.length ?? 0) / 2);
    if (!n) return [];
    const given = item!.challenges!.splice(0, n);
    await this.save();
    return given;
  }

  /** Add versions let go of (housekeeping's, once a whole copy has confirmed each). */
  async add(items: Map<string, LetGoItem>): Promise<void> {
    const all = await this.all();
    const before = all.size;
    for (const [oid, item] of items) all.set(oid, item);
    await this.save();
    this.tellIf(before);
  }

  /**
   * Take away versions that are on the device again. The list emptied, its file goes too: the device keeps every
   * version again, and is as one that never let go (git's own housekeeping and fetch where it has them).
   */
  async remove(oids: string[]): Promise<void> {
    const all = await this.all();
    const before = all.size;
    let changed = false;
    for (const o of oids) changed = all.delete(o) || changed;
    if (!changed) return;
    await this.save();
    this.tellIf(before);
  }

  private saving: Promise<void> = Promise.resolve();

  /**
   * The list written as it is now, one write at a time: two at once wrote the same temporary file, and the second's
   * rename found it gone (a round's challenges taken as an audit took others). Emptied, its file goes.
   */
  private save(): Promise<void> {
    const run = this.saving.then(async () => {
      const all = await this.all();
      if (!all.size) return void (await Promise.all([rm(this.file, { force: true }), rm(lastOf(this.file), { force: true })]));
      await writeList(this.file, `${JSON.stringify({ version: 1, items: Object.fromEntries(all) })}\n`);
    });
    this.saving = run.catch(() => undefined);
    return run;
  }
}

/** How long a version fetched when opened stays on the device after it was last opened (0756: as in a cache). */
export const KEPT_OPENED_MS = 30 * 86_400_000;
/** A version read again is kept from then, said to the disk once a day at most. */
const RENEWED_MS = 86_400_000;

export const openedFile = (gitDir: string) => inState(stateDirIn(gitDir), 'opened.json');

/** A version kept as opened: when it was last opened, and its size. */
interface Opened {
  at: number;
  bytes: number;
}

const openedLists = new Map<string, OpenedList>();

/** The one list of versions fetched when opened for a history, shared by every repository of it in this process. */
export function openedListFor(gitDir: string): OpenedList {
  // By the folder itself, however it was named, as letGoListFor: one list, whoever asks.
  const dir = folderItself(gitDir);
  let l = openedLists.get(dir);
  if (!l) openedLists.set(dir, (l = new OpenedList(openedFile(dir))));
  return l;
}

/**
 * The versions this device fetched when they were opened (0756), each with when it was last opened: kept here
 * KEPT_OPENED_MS from then, as in a cache, after which housekeeping lets it go again. Apart from the list of what was let
 * go of, whose file says that the device let go (letGoFile): a device whose versions are all back has none.
 */
export class OpenedList {
  private at: Map<string, Opened> | null = null;

  constructor(private readonly file: string) {}

  private async all(): Promise<Map<string, Opened>> {
    if (this.at) return this.at;
    let kept: Record<string, unknown> = {};
    try {
      kept = (JSON.parse(await readFile(this.file, 'utf8')) as { version: 1; opened?: Record<string, unknown> }).opened ?? {};
      // eslint-disable-next-line kuraa/read-not-absent -- cache of versions fetched when opened
    } catch {
      // None yet, or not to be read: nothing kept as opened.
    }
    const read = (v: unknown): Opened | null => {
      const o = v as Partial<Opened> | null;
      return o && typeof o.at === 'number' && typeof o.bytes === 'number' ? { at: o.at, bytes: o.bytes } : null;
    };
    return (this.at ??= new Map(Object.entries(kept).flatMap(([oid, v]) => {
      const o = ID.test(oid) ? read(v) : null;
      return o ? [[oid, o] as const] : [];
    })));
  }

  async size(): Promise<number> {
    return (await this.all()).size;
  }

  /** How many versions are kept as opened, and their bytes (0769: said in Settings › Host). */
  async held(): Promise<{ versions: number; bytes: number }> {
    const all = [...(await this.all()).values()];
    return { versions: all.length, bytes: all.reduce((n, o) => n + o.bytes, 0) };
  }

  /**
   * Versions fetched as they were opened (`fetched`, with their sizes), or read again: kept from `now`. Only those
   * listed, unless fetched.
   */
  async opened(oids: string[], o: { fetched?: boolean; now?: number; sizes?: Map<string, number> } = {}): Promise<void> {
    const all = await this.all();
    const now = o.now ?? Date.now();
    let changed = false;
    for (const oid of oids) {
      const was = all.get(oid);
      if (was === undefined ? !o.fetched : now - was.at < RENEWED_MS) continue;
      all.set(oid, { at: now, bytes: o.sizes?.get(oid) ?? was?.bytes ?? 0 });
      changed = true;
    }
    if (changed) await this.save();
  }

  /** The versions kept now, opened within KEPT_OPENED_MS of `now`; those opened longer ago are taken off. */
  async kept(now = Date.now()): Promise<Set<string>> {
    const all = await this.all();
    let changed = false;
    for (const [oid, o] of all) {
      if (now - o.at < KEPT_OPENED_MS) continue;
      all.delete(oid);
      changed = true;
    }
    if (changed) await this.save();
    return new Set(all.keys());
  }

  /** None kept as opened any more (0769, *Let them go now*): the next round lets them go as any other. */
  async clear(): Promise<void> {
    const all = await this.all();
    if (!all.size) return;
    all.clear();
    await this.save();
  }

  private saving: Promise<void> = Promise.resolve();

  /** Written as it is now, one write at a time, as the list of what was let go of is (LetGoList.save). */
  private save(): Promise<void> {
    const run = this.saving.then(async () => {
      const all = await this.all();
      if (!all.size) return rm(this.file, { force: true });
      await mkdir(dirname(this.file), { recursive: true });
      await writeAtomic(this.file, `${JSON.stringify({ version: 1, opened: Object.fromEntries(all) })}\n`);
    });
    this.saving = run.catch(() => undefined);
    return run;
  }
}

const sources = new Map<string, () => WholeCopies | null>();

/**
 * Where a workspace's versions let go of are fetched from: its node's whole copies (peers/transfer.ts), said as the
 * node starts. The returned function takes it back (as the node closes), where no other has been said since.
 */
export function setVersionSource(dir: string, source: () => WholeCopies | null): () => void {
  sources.set(dir, source);
  return () => {
    if (sources.get(dir) === source) sources.delete(dir);
  };
}

/** The whole copies a workspace's node reaches now; null where it has no node, or no whole copy is linked. */
export function versionSourceFor(dir: string): WholeCopies | null {
  return sources.get(dir)?.() ?? null;
}

/**
 * `repo`, with the versions in `list` fetched (by `fetch`) before anything reads them, and their sizes and kinds said
 * from the list. Fetched versions are written into the repository as any object is, checked against their ids, and
 * kept as opened (OpenedList): taken off the list, each read of one keeping it longer, until housekeeping lets it go
 * again. Without `fetch` (no whole copy reachable), what needs one is refused before anything is done, saying which.
 */
export function fetchingFirst(repo: Repository, fetch: () => FetchVersions | null, of?: { list: () => Promise<LetGoList>; opened: () => Promise<OpenedList>; inflight: Map<string, Promise<void>> }): Repository {
  // A repository for merging (forMerging: the same objects, other settings) shares its history's lists and fetches.
  const inflight = of?.inflight ?? new Map<string, Promise<void>>();
  let listed: Promise<LetGoList> | null = null;
  let openedListed: Promise<OpenedList> | null = null;
  const theList = of?.list ?? (() => (listed ??= repo.gitDir().then(letGoListFor)));
  const theOpened = of?.opened ?? (() => (openedListed ??= repo.gitDir().then(openedListFor)));
  /**
   * Whether anything was let go of, or fetched when opened (each read of one keeps it longer): where neither, every
   * call is the repository's own, as it is.
   */
  const anyLetGo = async () => (await (await theList()).size()) > 0 || (await (await theOpened()).size()) > 0;

  /** Every one of `oids` on the device, fetched where it was let go of. */
  async function ensure(oids: (string | null | undefined)[]): Promise<void> {
    const list = await theList();
    const wanted: { oid: string; item: LetGoItem }[] = [];
    const here: string[] = [];
    const waits: Promise<void>[] = [];
    for (const oid of new Set(oids)) {
      if (!oid || !ID.test(oid)) continue;
      const busy = inflight.get(oid);
      if (busy) {
        waits.push(busy);
        continue;
      }
      const item = await list.get(oid);
      if (item && !(await repo.has(oid))) wanted.push({ oid, item });
      else if (!item) here.push(oid);
    }
    // Here, fetched when opened before: kept longer, read again.
    await (await theOpened()).opened(here);
    // Asked meanwhile by another read: waited for, not fetched twice (from here on, nothing awaits before it is set).
    for (const w of wanted.splice(0)) {
      const busy = inflight.get(w.oid);
      if (busy) waits.push(busy);
      else wanted.push(w);
    }
    if (wanted.length) {
      const done = fetchNow(wanted);
      for (const w of wanted) inflight.set(w.oid, done);
      waits.push(done.finally(() => wanted.forEach((w) => inflight.delete(w.oid))));
    }
    await Promise.all(waits);
  }

  async function fetchNow(wanted: { oid: string; item: LetGoItem }[]): Promise<void> {
    const from = fetch();
    const missing = (oids: Set<string>, why: string) =>
      new NotOnDevice(wanted.filter((w) => oids.has(w.oid)).map((w) => ({ oid: w.oid, path: w.item.path })), why);
    if (!from) throw missing(new Set(wanted.map((w) => w.oid)), 'No device that keeps the whole history can be reached.');
    const got = await from(wanted);
    // Kept as opened before it is written (0815): a round letting versions go now passes over it.
    const coming = wanted.filter((w) => got.has(w.oid));
    await (await theOpened()).opened(coming.map((w) => w.oid), { fetched: true, sizes: new Map(coming.map((w) => [w.oid, got.get(w.oid)!.length])) });
    const kept: string[] = [];
    for (const { oid } of wanted) {
      const bytes = got.get(oid);
      if (!bytes) continue;
      // Written as any object, so its id is what its bytes make it: a whole copy cannot send something else.
      const written = await repo.writeBlob(bytes);
      if (written === oid) kept.push(oid);
    }
    await (await theList()).remove(kept);
    // One a round dropped between its look and this one's mark (it had looked first): written again, now unlisted.
    for (const oid of kept) if (!(await repo.has(oid))) await repo.writeBlob(got.get(oid)!);
    const lacking = new Set(wanted.map((w) => w.oid).filter((o) => !kept.includes(o)));
    if (lacking.size) throw missing(lacking, 'The device that keeps the whole history did not give it.');
  }

  /**
   * The id at `path` in `rev`, from its tree alone. libgit2's revparse of `rev:path` reads the object it names, so it
   * finds nothing for a version let go of, as if the file were not there.
   */
  async function idAt(rev: string, path: string): Promise<string | null> {
    return (await repo.list(rev, { paths: [path], mayFail: true })).find((e) => e.path === path)?.oid ?? null;
  }

  /** The id a name is: an id, a `rev:path`, or any other rev. */
  async function idOf(name: string): Promise<string | null> {
    if (ID.test(name)) return name;
    const at = name.indexOf(':');
    return at > 0 ? idAt(name.slice(0, at), name.slice(at + 1)) : repo.resolve(name);
  }

  /** The versions a whole-tree checkout of `rev` will write. */
  async function toWrite(rev: string): Promise<string[]> {
    const to = await repo.treeAt(rev);
    if (!to) return [];
    const changes = await repo.changes(await repo.treeAt('HEAD'), to);
    return changes.flatMap((c) => (c.new && !c.new.mode.startsWith('160') ? [c.new.oid] : []));
  }

  const over: Partial<Repository> = {
    async forMerging() {
      return fetchingFirst(await repo.forMerging(), fetch, { list: theList, opened: theOpened, inflight });
    },
    async resolve(rev) {
      const id = await repo.resolve(rev);
      return id ?? (rev.includes(':') && (await anyLetGo()) ? idOf(rev) : null);
    },
    async objectAt(rev, path) {
      const id = await repo.objectAt(rev, path);
      return id ?? ((await anyLetGo()) ? idAt(rev, path) : null);
    },
    async has(rev) {
      if (await repo.has(rev)) return true;
      return ID.test(rev) && (await (await theList()).get(rev)) !== undefined;
    },
    async typesOf(oids) {
      const out = await repo.typesOf(oids);
      if (!(await anyLetGo())) return out;
      const list = await theList();
      for (const [o, t] of out) if (t === null && ID.test(o)) out.set(o, (await list.get(o))?.type ?? null);
      return out;
    },
    async list(rev, o) {
      const entries: TreeEntry[] = await repo.list(rev, o);
      if (!o?.sizes || !(await anyLetGo())) return entries;
      const list = await theList();
      for (const e of entries) if (e.type === 'blob' && e.size === undefined) e.size = (await list.get(e.oid))?.size;
      return entries;
    },
    async fileAt(rev, path) {
      if (await anyLetGo()) await ensure([await idAt(rev, path)]);
      return repo.fileAt(rev, path);
    },
    async read(oid) {
      if (await anyLetGo()) await ensure([await idOf(oid)]);
      return repo.read(oid);
    },
    async readMany(names) {
      if (await anyLetGo()) await ensure(await Promise.all(names.map(idOf)));
      return repo.readMany(names);
    },
    async zip(tree, prefix) {
      if (await anyLetGo()) await ensure((await repo.list(tree, { recursive: true })).filter((e) => e.type === 'blob').map((e) => e.oid));
      return repo.zip(tree, prefix);
    },
    async checkoutFiles(rev, paths) {
      if (await anyLetGo()) await ensure(await Promise.all(paths.map((p) => idAt(rev, p))));
      return repo.checkoutFiles(rev, paths);
    },
    async checkoutBranch(branch, start) {
      if (await anyLetGo()) await ensure(await toWrite(start));
      return repo.checkoutBranch(branch, start);
    },
    async fastForward(commit) {
      try {
        if (await anyLetGo()) await ensure(await toWrite(commit));
      } catch (e) {
        return { ok: false, said: (e as Error).message };
      }
      return repo.fastForward(commit);
    },
  };

  // The repository's own for everything else, called on it (not on this), as its callers had it.
  return new Proxy(repo, {
    get: (target, key) => {
      if (typeof key === 'string' && Object.hasOwn(over, key)) return over[key as keyof Repository];
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
}

/**
 * One round of letting go (0756), housekeeping's: the past versions of files of `minBytes` or more that no ref's tree
 * has now (no branch, space, peer's or Kuraa's own), found in what each commit of the workspace's branches and spaces
 * changed, each with where a whole copy finds it (its space, that commit, its path). Each is read, its challenges
 * worked out, and one of them asked of the whole copies: only a version one answers rightly is put in the list, and
 * only once the list is saved is it taken out of the history's objects. Versions a merge alone brought are kept.
 */
export async function letGoRound(
  repo: Repository, copies: WholeCopies, o: { minBytes?: number; now?: number; turn?: <T>(fn: () => Promise<T>) => Promise<T> } = {},
): Promise<{ versions: number; bytes: number }> {
  const min = o.minBytes ?? LARGE_FILE_BYTES;
  const list = letGoListFor(await repo.gitDir());
  const refs = await repo.refs();
  // What any ref's tree has now: never let go of.
  const held = new Set<string>();
  const seen = new Map<string, string>();
  const holding = async () => {
    for (const r of await repo.refs()) {
      if (seen.get(r.name) === r.oid) continue;
      seen.set(r.name, r.oid);
      for (const e of await repo.list(r.oid, { recursive: true, mayFail: true })) if (e.type === 'blob') held.add(e.oid);
    }
  };
  await holding();
  // Taken out in the host's turn, what a ref's tree holds read again first (0804): a commit made, or work brought in,
  // while the whole copies were asked (a file put back as it was) holds a version this round found no tree had.
  const turn = o.turn ?? (<T>(fn: () => Promise<T>) => fn());
  const opened = openedListFor(await repo.gitDir());
  const drop = (oids: string[], listed?: Map<string, LetGoItem>) => turn(async () => {
    await holding();
    // And, read again here, what the list and the versions opened say now (0815): one opened since this round looked
    // (fetched back, and taken off the list) is kept, never dropped unlisted, where nothing would know to fetch it.
    const keptOpened = new Set(await opened.kept(o.now));
    const go: string[] = [];
    for (const oid of oids) {
      if (held.has(oid) || keptOpened.has(oid)) continue;
      if (!listed?.has(oid) && !(await list.get(oid))) continue;
      go.push(oid);
    }
    if (listed) {
      for (const oid of oids) if (!go.includes(oid)) listed.delete(oid);
      if (listed.size) await list.add(listed);
    }
    if (go.length) await repo.dropVersions(go);
    return go.length;
  });
  // The workspace's branches ('') and each space's: where a whole copy is asked for them.
  const spaces = new Map<string, string[]>();
  for (const r of refs) {
    const space = spaceOfRef(r.name);
    if (space !== undefined) spaces.set(space, [...(spaces.get(space) ?? []), r.oid]);
  }
  const found = new Map<string, Omit<LetGoItem, 'size' | 'type'>>();
  for (const [space, tips] of spaces) {
    const commits = (await repo.walk(tips)).map((c) => c.oid);
    for (let at = 0; at < commits.length; at += 256) {
      for (const [commit, changes] of await repo.changesOf(commits.slice(at, at + 256))) {
        for (const c of changes) {
          const v = c.new;
          if (!v || !/^100(644|755)$/.test(v.mode) || held.has(v.oid) || found.has(v.oid) || (await list.get(v.oid))) continue;
          found.set(v.oid, { space, commit, path: c.path });
        }
      }
    }
  }
  // Their sizes, from their trees, each commit's at once; only those large enough.
  const byCommit = new Map<string, string[]>();
  for (const [oid, f] of found) byCommit.set(f.commit, [...(byCommit.get(f.commit) ?? []), oid]);
  const large = new Map<string, LetGoItem>();
  for (const [commit, oids] of byCommit) {
    const paths = oids.map((oid) => found.get(oid)!.path);
    for (const e of await repo.list(commit, { paths, sizes: true, mayFail: true })) {
      const f = found.get(e.oid);
      if (f && f.commit === commit && e.size !== undefined && e.size >= min) large.set(e.oid, { type: 'blob', size: e.size, ...f });
    }
  }
  // Fetched when opened within KEPT_OPENED_MS: kept, as in a cache; those opened longer ago let go of again.
  for (const oid of await openedListFor(await repo.gitDir()).kept(o.now)) large.delete(oid);
  // Listed, and here again whole (0769: a snapshot of another's log taken in holds what it held): taken out again, as
  // listed, unless a branch has it now. dropVersions takes out only those it finds.
  const again = (await list.entries()).map(([oid]) => oid).filter((oid) => !held.has(oid));
  if (again.length) await drop(again);
  let versions = 0;
  let bytes = 0;
  const all = [...large];
  for (let at = 0; at < all.length; at += BATCH) {
    const asked: { oid: string; item: LetGoItem; word: string }[] = [];
    for (const [oid, item] of all.slice(at, at + BATCH)) {
      item.challenges = challengesFor(await repo.read(oid));
      asked.push({ oid, item, word: item.challenges[0]!.word });
    }
    const proofs = await copies.prove(asked);
    const confirmed = new Map<string, LetGoItem>();
    for (const { oid, item } of asked) {
      const [first, ...rest] = item.challenges!;
      if (proofs.get(oid) === first!.proof) confirmed.set(oid, { ...item, challenges: rest });
    }
    if (!confirmed.size) continue;
    // Listed first: a version gone and not listed would be lost to the device's reads; one listed and still here is
    // only read from here (fetchingFirst fetches none it has).
    await drop([...confirmed.keys()], confirmed);
    versions += confirmed.size;
    for (const item of confirmed.values()) bytes += item.size;
  }
  return { versions, bytes };
}

/**
 * The device's setting (Settings › Host, 0756): past versions of large files fetched when opened (let go of where a
 * whole copy proves it has them), or kept on this device (and any let go of fetched back). One for all the workspaces
 * of the hub that keeps it: given to each workspace's host and node, which read it and follow it as it changes.
 */
export class PastVersionsSetting {
  private on: boolean;
  private readonly told = new Set<() => void>();

  constructor(fetched = false) {
    this.on = fetched;
  }

  /** Whether past versions are fetched when opened; else kept on this device. */
  get fetched(): boolean {
    return this.on;
  }

  /** Changed: everyone following it told. The same again, no one. */
  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    for (const t of [...this.told]) t();
  }

  /** `fn` told each time it changes (a node says again what it offers: `keep`, 0756); the returned function stops it. */
  onChange(fn: () => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }
}

/** Fetched back at a time, about: what a whole copy sends is held whole until it is written. */
const BACK_BYTES = 64 << 20;

/**
 * Every version in the device's list fetched back from the whole copies, a batch at a time, each checked against its
 * id; the list emptied as they come (its file gone with the last), while there is room on the disk. How many came back,
 * and how many did not, noted in the device's `facts` for Health where given.
 */
export async function fetchBack(repo: Repository, copies: WholeCopies, o: { only?: (item: LetGoItem) => boolean; facts?: PastVersionsFacts } = {}): Promise<{ back: number; lacking: number }> {
  const gitDir = await repo.gitDir();
  const list = letGoListFor(gitDir);
  const all = (await list.entries()).filter(([, item]) => !o.only || o.only(item));
  let back = 0;
  for (let at = 0; at < all.length;) {
    const batch: { oid: string; item: LetGoItem }[] = [];
    let bytes = 0;
    while (at < all.length && (!batch.length || bytes + all[at]![1].size <= BACK_BYTES)) {
      const [oid, item] = all[at++]!;
      batch.push({ oid, item });
      bytes += item.size;
    }
    if (copies.room && bytes > (await copies.room())) break;
    // One here already (fetched when read) is only taken off the list. By `missing`, not `has`, which says those let go
    // of are had (fetchingFirst): the host's own repository is asked.
    const gone = new Set(await repo.missing(batch.map((b) => b.oid)));
    const kept = batch.map((b) => b.oid).filter((oid) => !gone.has(oid));
    const got = await copies.get(batch.filter((b) => gone.has(b.oid)));
    for (const [oid, data] of got) if ((await repo.writeBlob(data)) === oid) kept.push(oid);
    await list.remove(kept);
    back += kept.length;
  }
  const lacking = all.length - back;
  if (lacking) o.facts?.noteLacking(gitDir, lacking);
  else if (!(await list.size())) o.facts?.noteLacking(gitDir, 0);
  return { back, lacking };
}

/**
 * Every version let go of brought back, before the history goes where no whole copy of it is (1071: a duplicate, or a
 * fork). `dir`: the workspace's folder, by which its node's whole copies are found. Those lacking still, by their ID,
 * each with its file's path, and whether for want of room on the disk; what kept them away goes to `log`.
 */
export async function madeWhole(repo: Repository, dir: string, log: (said: string) => void): Promise<{ lacking: Map<string, string>; noRoom: boolean }> {
  const list = letGoListFor(await repo.gitDir());
  if (!(await list.size())) return { lacking: new Map(), noRoom: false };
  const copies = versionSourceFor(dir);
  if (copies) {
    const { back } = await fetchBack(repo, copies).catch((e: Error) => (log(`past versions: ${e.message}`), { back: 0 }));
    if (back) log(`past versions: ${back} fetched back, for a copy to have them`);
  }
  const left = await list.entries();
  // What the next batch would take (fetchBack), which it stops at where there is no room for it.
  const bytes = Math.max(left[0]?.[1].size ?? 0, Math.min(BACK_BYTES, left.reduce((n, [, item]) => n + item.size, 0)));
  return { lacking: new Map(left.map(([oid, item]) => [oid, item.path])), noRoom: !!copies?.room && bytes > (await copies.room()) };
}

/**
 * A few versions let go of, each asked of the whole copies by its next challenge (0756, *Whole copies* 5): whether
 * every one was answered rightly. None asked (nothing let go of, no challenge left), true. How they answered noted in
 * the device's `facts` for Health where given.
 */
export async function audit(repo: Repository, copies: WholeCopies, o: { count?: number; facts?: PastVersionsFacts } = {}): Promise<boolean> {
  const list = letGoListFor(await repo.gitDir());
  const open = (await list.entries()).filter(([, item]) => item.challenges?.length && !item.sealed);
  const picked: [string, LetGoItem][] = [];
  for (let n = o.count ?? 2; n > 0 && open.length; n--) picked.push(...open.splice(randomBytes(4).readUInt32BE(0) % open.length, 1));
  if (!picked.length) return true;
  const challenges = await list.takeChallenges(picked.map(([oid]) => oid));
  const asked = picked.flatMap(([oid, item]) => (challenges.has(oid) ? [{ oid, item, word: challenges.get(oid)!.word }] : []));
  const proofs = await copies.prove(asked);
  const wrong = asked.filter((a) => proofs.has(a.oid) && proofs.get(a.oid) !== challenges.get(a.oid)!.proof).length;
  const unanswered = asked.filter((a) => !proofs.has(a.oid)).length;
  o.facts?.noteChecked(await repo.gitDir(), { asked: asked.length, wrong, unanswered });
  return asked.every((a) => proofs.get(a.oid) === challenges.get(a.oid)!.proof);
}

/**
 * A workspace's past versions kept as the device's setting says (0756), now and then and as the setting changes:
 * fetched when opened, a whole copy audited and then a round of letting go; kept, any let go of fetched back. A whole
 * copy that answers a challenge wrongly, or not at all, is said, and what was let go of fetched back while it can be.
 * Nothing where no whole copy is reached now.
 */
export class PastVersionsKeeping {
  private timer: NodeJS.Timeout | undefined;
  private busy: Promise<void> | null = null;
  /**
   * `setting`: the device's (its hub's), as it is when a round asks; its node tells it as it changes (`settingChanged`).
   * Default: kept. `facts`: the device's, where how the whole copies answered and what could not come back is
   * kept for Health.
   */
  constructor(private readonly o: { repo: () => Repository; copies: () => WholeCopies | null; log(said: string): void; setting?: () => PastVersionsSetting; facts?: () => PastVersionsFacts | undefined; everyMs?: number; turn?: <T>(fn: () => Promise<T>) => Promise<T> }) {
    this.soon(10 * 60_000);
  }

  /** The device's setting changed: a round soon, to let go or fetch back. */
  settingChanged(): void {
    this.soon(60_000);
  }

  private soon(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.round().finally(() => this.soon(this.o.everyMs ?? 6 * 3600_000)), ms);
    this.timer.unref?.();
  }

  /** One round now (or the one under way). */
  round(): Promise<void> {
    return (this.busy ??= this.roundNow().catch((e: Error) => this.o.log(`past versions: ${e.message}`)).finally(() => (this.busy = null)));
  }

  private async roundNow(): Promise<void> {
    const copies = this.o.copies();
    if (!copies) return;
    const repo = this.o.repo();
    const list = letGoListFor(await repo.gitDir());
    const facts = this.o.facts?.();
    const fetchedWhenOpened = this.o.setting?.().fetched ?? false;
    // Those let go of on a carrier's word (LetGoItem.sealed) back first, whatever the setting: let go of again below, on
    // the word of a whole copy that reads them.
    if ((await list.entries()).some(([, item]) => item.sealed)) {
      const r = await fetchBack(repo, copies, { only: (item) => !!item.sealed, ...(facts ? { facts } : {}) });
      if (!r.lacking) facts?.noteLacking(await repo.gitDir(), 0);
      this.o.log(`past versions: ${r.back} let go of on a carrier's word fetched back${r.lacking ? `, ${r.lacking} not to be had now` : ''}`);
    }
    if (copies.carriersOnly) return;
    // The versions let go of asked again; how they were answered kept for Health.
    if (fetchedWhenOpened && (await audit(repo, copies, facts ? { facts } : {}))) {
      const r = await letGoRound(repo, copies, this.o.turn ? { turn: this.o.turn } : {});
      if (r.versions) this.o.log(`past versions: let go of ${r.versions} (${Math.round(r.bytes / 1048576)} MB), a whole copy has them`);
      return;
    }
    if (!(await list.size())) return;
    if (fetchedWhenOpened) this.o.log('past versions: a whole copy did not answer for what it holds rightly: fetching back what was let go of');
    const r = await fetchBack(repo, copies, facts ? { facts } : {});
    this.o.log(`past versions: ${r.back} fetched back${r.lacking ? `, ${r.lacking} not to be had now` : ''}`);
  }

  /**
   * Who reads what changed (0756): what was let go of in a space this device's person reads no more fetched back now,
   * while it is still to be had. `reads`: whether they read a space now. How many came, and how many could not.
   */
  async unread(reads: (space: string) => boolean): Promise<{ back: number; lacking: number } | null> {
    const copies = this.o.copies();
    if (!copies) return null;
    const repo = this.o.repo();
    const list = letGoListFor(await repo.gitDir());
    if (!(await list.entries()).some(([, item]) => item.space && !reads(item.space))) return null;
    const facts = this.o.facts?.();
    const r = await fetchBack(repo, copies, { only: (item) => !!item.space && !reads(item.space), ...(facts ? { facts } : {}) });
    this.o.log(`past versions: ${r.back} of spaces no longer read fetched back${r.lacking ? `, ${r.lacking} not to be had now` : ''}`);
    return r;
  }

  close(): void {
    clearTimeout(this.timer);
  }
}
