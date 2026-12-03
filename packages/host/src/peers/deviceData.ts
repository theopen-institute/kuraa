// Data each device keeps of its own for a component, shared with the workspace's other devices (0318; what 0058 and
// 0062 built for run outputs, made one service for any component).
//
// Each component that keeps some (its shelf, by its id) has, on each device, a ref of that device's own,
// `refs/kuraa/data/<shelf>/<device key>`: outside the branches (never checked out, merged, pushed to backups or to the
// online copy), with no parent (each publish replaces the last, so nothing piles up: git's cleanup takes what no ref
// holds any more), and signed with the device's signing key, as its commits are. Devices fetch each other's, keep the
// newest of each device's they hear of (directly or passed on by another) if that device signed it and it is no larger
// than the shelf allows, and tell the component. A device writes only its own refs, so two never conflict.
//
// What the component publishes is its own: files in a tree, which it reads as it likes. What happens meanwhile goes as
// it happens on the link's data channel (link.ts), to the devices with a document open or to every one, the link
// proving which device sent it; git stays what every device ends up with.
//
// What a shelf holds goes to every device of the workspace, whatever spaces each may read (0066): nothing of a space's
// documents belongs in it.
import type { Repository } from '../repository.js';
import type { KeyPair } from '../keys.js';
import { signCommitObject, splitSignature, sshSigner } from '../signing.js';

/** Each device's data for each shelf: `refs/kuraa/data/<shelf>/<device key>`. */
export const DATA = 'refs/kuraa/data/';
/** Where a fetch from a device puts the data refs it has, before they are checked and taken. */
export const fetchedFrom = (remote: string) => `refs/kuraa/fetched/${remote}/`;
/** The refspec that fetches them. */
export const dataRefspec = (remote: string) => `+${DATA}*:${fetchedFrom(remote)}*`;

/** The most a shelf may hold, on any device, in bytes. */
export const MAX_SHELF_BYTES = 65 * 1024 * 1024;
/** The most one message sent as it happens may carry, in bytes (its fields and its bytes). */
export const MAX_LIVE_BYTES = 8 * 1024 * 1024;

const KEY = /^[0-9a-f]{64}$/;
/** A shelf's name: its component's id. */
export const SHELF = /^[a-z][a-z0-9-]{0,40}(?:\.[a-z][a-z0-9-]{0,40})?$/;

/** A file of a shelf's tree, to publish: its bytes, or a blob already in the repository (one the last publish wrote). */
export interface DataFile { path: string; content?: Buffer; oid?: string }

/** A device's data for a shelf, as taken. */
export interface Published {
  /** The device's key. */
  key: string;
  /** Its commit. */
  oid: string;
  /** When it was published (seconds): the newest of a device's wins. */
  at: number;
  /** Its files: path, blob and size. */
  files: { path: string; oid: string; size: number }[];
}

/** A message sent as it happens: its fields as JSON, and bytes beside them. */
export interface LiveFrame { meta: Record<string, unknown>; data: Buffer[] }

export interface DeviceDataDeps {
  git: Repository;
  /** This device's key. */
  myKey: string;
  /** The key this device's commits are signed with. */
  signing: () => Promise<KeyPair>;
  /** The workspace's other devices: key and name. */
  members: () => Promise<{ key: string; name: string }[]>;
  /** The signing key a device says it signs with (hex), or null if it has not said. */
  signerOf: (device: string) => Promise<string | null>;
  /** This device's data, or what it took from others, changed: tell the other devices. */
  announce: () => void;
  /** Send the connected devices a shelf's message as it happens: to those with `path` open, or, with null, to every one. */
  live?: (shelf: string, frame: LiveFrame, path: string | null) => void;
  log: (m: string) => void;
}

/** One shelf: a component's data on each device. */
export interface Shelf {
  readonly id: string;
  /** Replace this device's with these files: a commit signed by it. Its commit, or null if nothing changed. */
  publish(files: DataFile[]): Promise<string | null>;
  /** What this device last published: its files, or null if it has published none. */
  mine(): Promise<Published | null>;
  /** The other devices' taken so far. */
  others(): Promise<Published[]>;
  /** Blobs by id (missing ones left out). */
  read(oids: string[]): Promise<Map<string, Buffer>>;
  /** The workspace's devices, other than this one: key and name. */
  members(): Promise<{ key: string; name: string }[]>;
  /** Be told when another device's is taken (newer than the last). Returns how to stop. */
  onTaken(fn: (p: Published) => void): () => void;
  /** Be told when a device is out of the workspace: its data here is gone. Returns how to stop. */
  onGone(fn: (key: string) => void): () => void;
  /** Send a message as it happens, to the devices with `path` open, or to every one; false if it is too large. */
  send(frame: LiveFrame, path: string | null): boolean;
  /** Be told what a connected device sent as it happened (the link proves which). Returns how to stop. */
  onMessage(fn: (from: string, frame: LiveFrame) => void): () => void;
  /** Be told when a connected device goes. Returns how to stop. */
  onDisconnected(fn: (key: string) => void): () => void;
}

interface ShelfState {
  shelf: Shelf;
  maxBytes: number;
  /** Each device's taken: its commit and when it was published. */
  taken: Map<string, { oid: string; at: number }>;
  /** Each device's commit last judged and not taken for good (older, too large, or not signed by it). */
  passed: Map<string, string>;
  /** Each device's commit fetched but not taken (its ref moved meanwhile): fetched and judged again (0071). */
  failed: Map<string, string>;
  taken_: Set<(p: Published) => void>;
  gone: Set<(key: string) => void>;
  messages: Set<(from: string, frame: LiveFrame) => void>;
  disconnected: Set<(key: string) => void>;
}

export class DeviceData {
  private readonly shelves = new Map<string, ShelfState>();
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: DeviceDataDeps) {}

  /** One change at a time: publishing, taking a device's. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn);
    this.chain = next.catch(() => undefined);
    return next;
  }

  /** Tell each listener, one that throws never keeping the others from it. */
  private tell<A extends unknown[]>(fns: Set<(...a: A) => void>, what: string, ...a: A): void {
    for (const fn of [...fns]) {
      try {
        fn(...a);
      } catch (e) {
        this.d.log(`device data: a component failed on ${what}: ${(e as Error).message}`);
      }
    }
  }

  /** A component's shelf, holding at most `maxBytes` on each device (MAX_SHELF_BYTES at the most). */
  shelf(id: string, o: { maxBytes: number }): Shelf {
    if (!SHELF.test(id)) throw new Error(`${id} is not a shelf's name`);
    const had = this.shelves.get(id);
    if (had) return had.shelf;
    const s: ShelfState = {
      shelf: null as unknown as Shelf,
      maxBytes: Math.min(Math.max(0, o.maxBytes), MAX_SHELF_BYTES),
      taken: new Map(), passed: new Map(), failed: new Map(),
      taken_: new Set(), gone: new Set(), messages: new Set(), disconnected: new Set(),
    };
    const own = `${DATA}${id}/${this.d.myKey}`;
    const listen = <F>(set: Set<F>, fn: F) => {
      set.add(fn);
      return () => void set.delete(fn);
    };
    s.shelf = {
      id,
      publish: (files) => this.serial(() => this.publishNow(id, own, files, s.maxBytes)),
      mine: async () => {
        const oid = await this.d.git.resolve(own);
        return oid ? this.published(this.d.myKey, oid) : null;
      },
      others: async () => {
        const members = new Set((await this.d.members()).map((m) => m.key));
        const out: Published[] = [];
        for (const { name, oid } of await this.d.git.refs(`${DATA}${id}/`)) {
          const key = name.slice(`${DATA}${id}/`.length);
          if (key === this.d.myKey || !members.has(key)) continue;
          const p = await this.published(key, oid).catch(() => null);
          if (!p || this.size(p) > s.maxBytes) continue;
          s.taken.set(key, { oid, at: p.at });
          out.push(p);
        }
        return out;
      },
      read: (oids) => readObjects(this.d.git, oids),
      members: async () => (await this.d.members()).filter((m) => m.key !== this.d.myKey),
      onTaken: (fn) => listen(s.taken_, fn),
      onGone: (fn) => listen(s.gone, fn),
      send: (frame, path) => {
        if (!this.d.live || frameBytes(frame) > MAX_LIVE_BYTES) return false;
        this.d.live(id, frame, path);
        return true;
      },
      onMessage: (fn) => listen(s.messages, fn),
      onDisconnected: (fn) => listen(s.disconnected, fn),
    };
    this.shelves.set(id, s);
    return s.shelf;
  }

  /** Every data ref here, by `<shelf>/<device key>`: this device's, and the others' it took. */
  refs(): Promise<Record<string, string>> {
    return dataRefs(this.d.git);
  }

  // ---------------------------------------------------------------------------
  // Publishing this device's

  private async publishNow(id: string, own: string, files: DataFile[], maxBytes: number): Promise<string | null> {
    const git = this.d.git;
    const before = await git.resolve(own);
    if (!before && !files.length) return null;
    // Dated after the last this device published, whatever its clock says now (0071): the others take the newest by date.
    const last = before ? (await this.readCommit(before))?.at ?? 0 : 0;
    const made = await git.writeSnapshot(files, { message: `${id}\n`, committer: 'kuraa <>', time: Math.max(Math.floor(Date.now() / 1000), last + 1) });
    if (before && (await git.treeAt(made)) === (await git.treeAt(before))) return null;
    // No more than the others take: what they would refuse is not published.
    const size = (await this.list(made)).reduce((n, f) => n + f.size, 0);
    if (size > maxBytes) throw new Error(`${id}’s data would hold ${Math.round(size / 1024)} KiB, more than it may (${Math.round(maxBytes / 1024)} KiB)`);
    const raw = await git.rawCommit(made);
    if (!raw) throw new Error(`git has no commit ${made}`);
    const signed = await git.writeRawCommit(signCommitObject(raw, await this.d.signing()));
    await git.setRef(own, signed, { expect: before });
    this.d.announce();
    return signed;
  }

  // ---------------------------------------------------------------------------
  // Taking other devices'

  /**
   * Whether fetching from a device that says it has these data refs would
   * bring any this device lacks: a commit it does not have, of a member's, for
   * a shelf of a component in use here.
   */
  async lacks(theirs: Record<string, string> | null): Promise<boolean> {
    if (!theirs) return false;
    const members = new Set((await this.d.members()).map((m) => m.key));
    const unknown: string[] = [];
    for (const [name, oid] of Object.entries(theirs)) {
      const [id, key] = name.split('/');
      const s = id ? this.shelves.get(id) : undefined;
      if (!s || !key || key === this.d.myKey || !members.has(key) || s.taken.get(key)?.oid === oid || s.passed.get(key) === oid) continue;
      // One fetched before but not taken then is fetched and judged again (0071).
      if (s.failed.get(key) === oid) return true;
      unknown.push(oid);
    }
    if (!unknown.length) return false;
    const types = await this.d.git.typesOf(unknown);
    return [...types.values()].some((t) => t === null);
  }

  /**
   * Take the data refs just fetched from a device (`remote`, key `from`): of
   * each member's, for each shelf here, the newest, if signed with that
   * member's signing key (or, if it has not said which, fetched from that
   * member itself) and no larger than the shelf allows. Its component is told.
   */
  adopt(remote: string, from: string): Promise<void> {
    return this.serial(() => this.adoptNow(remote, from));
  }

  private async adoptNow(remote: string, from: string): Promise<void> {
    const git = this.d.git;
    const prefix = fetchedFrom(remote);
    const members = new Map((await this.d.members()).map((m) => [m.key, m.name]));
    let changed = false;
    for (const { name: ref, oid } of await git.refs(prefix)) {
      const [id, key, ...rest] = ref.slice(prefix.length).split('/');
      const s = id ? this.shelves.get(id) : undefined;
      if (!s || !key || rest.length || key === this.d.myKey || !members.has(key)) continue;
      const now = s.taken.get(key) ?? (await this.current(id!, key));
      if (now?.oid === oid) continue;
      const commit = await this.readCommit(oid);
      if (!commit) continue;
      const signer = await this.d.signerOf(key);
      if (signer ? commit.signer !== signer : key !== from) {
        if (s.passed.get(key) !== oid) this.d.log(`device data: ${remote} passed on ${id} data of ${members.get(key)} not signed by it; not taken`);
        s.passed.set(key, oid);
        continue;
      }
      if (now && (commit.at < now.at || (commit.at === now.at && oid < now.oid))) {
        s.passed.set(key, oid);
        continue;
      }
      const p = await this.published(key, oid, commit.at).catch((e: Error) => {
        this.d.log(`device data: could not read ${members.get(key)}’s ${id} data: ${e.message}`);
        return null;
      });
      if (!p) {
        s.failed.set(key, oid);
        continue;
      }
      // More than the shelf allows: not taken for good, nor fetched again to be judged.
      if (this.size(p) > s.maxBytes) {
        if (s.passed.get(key) !== oid) this.d.log(`device data: ${members.get(key)}’s ${id} data holds more than it may; not taken`);
        s.passed.set(key, oid);
        continue;
      }
      const moved = await git.setRef(`${DATA}${id}/${key}`, oid, { expect: now?.oid ?? null, mayFail: true });
      if (!moved) {
        s.failed.set(key, oid);
        continue;
      }
      s.failed.delete(key);
      s.taken.set(key, { oid, at: commit.at });
      this.tell(s.taken_, `${members.get(key)}’s data`, p);
      changed = true;
    }
    // Devices no longer in the workspace: their data goes, on every shelf.
    for (const { name: ref } of await git.refs(DATA)) {
      const [id, key] = ref.slice(DATA.length).split('/');
      if (!id || !key || key === this.d.myKey || members.has(key)) continue;
      await git.deleteRef(ref, { mayFail: true });
      const s = this.shelves.get(id);
      if (!s) continue;
      s.taken.delete(key);
      this.tell(s.gone, 'a device gone', key);
      changed = true;
    }
    if (changed) this.d.announce();
  }

  /** What a device's data ref here holds now, and when it was published. */
  private async current(id: string, key: string): Promise<{ oid: string; at: number } | null> {
    const oid = await this.d.git.resolve(`${DATA}${id}/${key}`);
    if (!oid) return null;
    return { oid, at: (await this.readCommit(oid))?.at ?? 0 };
  }

  /** Something a connected device sent as it happened: for a shelf here, from a member, no larger than one is sent. */
  async receive(from: string, id: string, frame: LiveFrame): Promise<void> {
    const s = this.shelves.get(id);
    if (!s || from === this.d.myKey || !KEY.test(from) || frameBytes(frame) > MAX_LIVE_BYTES) return;
    if (!(await this.d.members()).some((m) => m.key === from)) return;
    this.tell(s.messages, 'a message', from, frame);
  }

  /** A connected device went away. */
  disconnected(key: string): void {
    for (const s of this.shelves.values()) this.tell(s.disconnected, 'a device going', key);
  }

  private size(p: Published): number {
    return p.files.reduce((n, f) => n + f.size, 0);
  }

  private async published(key: string, oid: string, at?: number): Promise<Published> {
    const when = at ?? (await this.readCommit(oid))?.at ?? 0;
    return { key, oid, at: when, files: await this.list(oid) };
  }

  private async readCommit(oid: string): Promise<{ at: number; signer: string | null } | null> {
    const raw = await this.d.git.rawCommit(oid);
    if (!raw) return null;
    const at = Number(/^committer .* (\d+) [+-]\d{4}$/m.exec(raw.toString('utf8'))?.[1]);
    if (!Number.isFinite(at)) return null;
    const parts = splitSignature(raw);
    return { at, signer: parts ? sshSigner(parts.payload, parts.armored) : null };
  }

  /** The files of a commit's tree: path, blob and size. */
  private async list(oid: string): Promise<{ path: string; oid: string; size: number }[]> {
    return (await this.d.git.list(oid, { recursive: true, sizes: true })).filter((e) => e.type === 'blob').map((e) => ({ path: e.path, oid: e.oid, size: e.size ?? 0 }));
  }
}

/** The data refs a repository has: `<shelf>/<device key>` → commit. */
export async function dataRefs(git: Repository): Promise<Record<string, string>> {
  const refs: Record<string, string> = {};
  for (const { name, oid } of await git.refs(DATA)) {
    const [id, key, ...rest] = name.slice(DATA.length).split('/');
    if (id && SHELF.test(id) && key && KEY.test(key) && !rest.length) refs[`${id}/${key}`] = oid;
  }
  return refs;
}

/** How many bytes a message takes: its fields as JSON, and its bytes. */
function frameBytes(f: LiveFrame): number {
  return f.data.reduce((n, b) => n + (Buffer.isBuffer(b) ? b.length : 0), 0) + Buffer.byteLength(JSON.stringify(f.meta) ?? '');
}

/** Objects by id, read with one git process: id → bytes (missing ones left out). */
async function readObjects(git: Repository, oids: string[]): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  if (!oids.length) return out;
  for (const [oid, o] of await git.readMany(oids)) if (o) out.set(oid, o.data);
  return out;
}
