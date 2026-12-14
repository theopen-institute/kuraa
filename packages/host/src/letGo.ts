// Past versions of large files a device let go of, fetched when something reads them (0745).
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
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { hashing, randomBytes } from './crypto.js';
import type { Repository, TreeEntry } from './repository.js';
import { SPACES } from './spaces.js';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/** A file this large or larger has its past versions let go of where the device's setting says (0745). */
export const LARGE_FILE_BYTES = 1 << 20;
/** Challenges worked out for each version before it is let go of: one asked then, the rest kept for later. */
const CHALLENGES = 4;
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
}

/** Versions wanted from a whole copy; the bytes of each it gives. One it cannot give is left out of the answer. */
export type FetchVersions = (wanted: { oid: string; item: LetGoItem }[]) => Promise<Map<string, Buffer>>;

/** The whole copies a device can reach now (peers/transfer.ts). */
export interface WholeCopies {
  get: FetchVersions;
  /** The answer to each version's word, from a whole copy that says it has it; none where none does. */
  prove(asked: { oid: string; item: LetGoItem; word: string }[]): Promise<Map<string, string>>;
}

/** The answer to a challenge about `bytes`: what a device keeps before it lets them go, and a whole copy gives. */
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
export const letGoFile = (gitDir: string) => join(gitDir, 'kuraa', 'let-go.json');

const lists = new Map<string, LetGoList>();

/** The one list of a history, shared by everything that opens it (housekeeping adds to the list readers use). */
export function letGoListFor(gitDir: string): LetGoList {
  // By the folder itself, however it was named (on a Mac, /var is /private/var).
  const dir = existsSync(gitDir) ? realpathSync(gitDir) : gitDir;
  let list = lists.get(dir);
  if (!list) lists.set(dir, (list = new LetGoList(letGoFile(dir))));
  return list;
}

/** The device's list of versions it let go of, for one repository. */
export class LetGoList {
  private items: Map<string, LetGoItem> | null = null;

  constructor(private readonly file: string) {}

  /** Read again from the disk (after housekeeping let more go). */
  async load(): Promise<void> {
    if (!existsSync(this.file)) {
      this.items = new Map();
      return;
    }
    const kept = JSON.parse(await readFile(this.file, 'utf8')) as { version: 1; items: Record<string, LetGoItem> };
    this.items = new Map(Object.entries(kept.items ?? {}));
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

  /** Add versions let go of (housekeeping's, once a whole copy has confirmed each). */
  async add(items: Map<string, LetGoItem>): Promise<void> {
    const all = await this.all();
    for (const [oid, item] of items) all.set(oid, item);
    await this.save();
  }

  /** Take away versions that are on the device again. */
  async remove(oids: string[]): Promise<void> {
    const all = await this.all();
    let changed = false;
    for (const o of oids) changed = all.delete(o) || changed;
    if (changed) await this.save();
  }

  private async save(): Promise<void> {
    const all = await this.all();
    await mkdir(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, `${JSON.stringify({ version: 1, items: Object.fromEntries(all) })}\n`);
    await rename(tmp, this.file);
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
 * kept: taken off the list until housekeeping lets them go again. Without `fetch` (no whole copy reachable), what
 * needs one is refused before anything is done, saying which.
 */
export function fetchingFirst(repo: Repository, fetch: () => FetchVersions | null): Repository {
  const inflight = new Map<string, Promise<void>>();
  let listed: Promise<LetGoList> | null = null;
  const theList = () => (listed ??= repo.gitDir().then(letGoListFor));
  /** Whether anything was let go of: where nothing was, every call is the repository's own, as it is. */
  const anyLetGo = async () => (await (await theList()).size()) > 0;

  /** Every one of `oids` on the device, fetched where it was let go of. */
  async function ensure(oids: (string | null | undefined)[]): Promise<void> {
    const list = await theList();
    const wanted: { oid: string; item: LetGoItem }[] = [];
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
    }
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
    const kept: string[] = [];
    for (const { oid } of wanted) {
      const bytes = got.get(oid);
      if (!bytes) continue;
      // Written as any object, so its id is what its bytes make it: a whole copy cannot send something else.
      const written = await repo.writeBlob(bytes);
      if (written === oid) kept.push(oid);
    }
    await (await theList()).remove(kept);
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
 * One round of letting go (0745), housekeeping's: the past versions of files of `minBytes` or more that no ref's tree
 * has now (no branch, space, peer's or Kuraa's own), found in what each commit of the workspace's branches and spaces
 * changed, each with where a whole copy finds it (its space, that commit, its path). Each is read, its challenges
 * worked out, and one of them asked of the whole copies: only a version one answers rightly is put in the list, and
 * only once the list is saved is it taken out of the history's objects. Versions a merge alone brought are kept.
 */
export async function letGoRound(repo: Repository, copies: WholeCopies, o: { minBytes?: number } = {}): Promise<{ versions: number; bytes: number }> {
  const min = o.minBytes ?? LARGE_FILE_BYTES;
  const list = letGoListFor(await repo.gitDir());
  const refs = await repo.refs();
  // What any ref's tree has now: never let go of.
  const held = new Set<string>();
  for (const tip of new Set(refs.map((r) => r.oid))) for (const e of await repo.list(tip, { recursive: true, mayFail: true })) if (e.type === 'blob') held.add(e.oid);
  // The workspace's branches ('') and each space's: where a whole copy is asked for them.
  const spaces = new Map<string, string[]>();
  for (const r of refs) {
    const space = r.name.startsWith('refs/heads/') ? '' : new RegExp(`^${SPACES}([^/]+)/heads/`).exec(r.name)?.[1];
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
  let versions = 0;
  let bytes = 0;
  const all = [...large];
  for (let at = 0; at < all.length; at += BATCH) {
    const asked: { oid: string; item: LetGoItem; word: string }[] = [];
    for (const [oid, item] of all.slice(at, at + BATCH)) {
      const data = await repo.read(oid);
      item.challenges = Array.from({ length: CHALLENGES }, () => {
        const word = randomBytes(16).toString('hex');
        return { word, proof: proofOf(word, data) };
      });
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
    await list.add(confirmed);
    await repo.dropVersions([...confirmed.keys()]);
    versions += confirmed.size;
    for (const item of confirmed.values()) bytes += item.size;
  }
  return { versions, bytes };
}
