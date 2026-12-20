// Data each device keeps of its own for a component, shared with the workspace's other devices (0319; what 0058 and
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
//
// The host's, carried on the channel the sync core gives (peers/data.ts, 0601 §5 step 5): Peers is given a maker of it
// (PeerData), and gives it the channel (DataChannel) as syncing starts.
import { FEATURE_ID, type DataMessage, type DeviceDataFile, type DeviceDataShelf, type PublishedData } from '@kuraa-writer/host-kit';
import type { Repository } from './repository.js';
import { signCommitObject, splitSignature, sshSigner } from './signing.js';
import { DATA, dataRefs, fetchedFrom, type DataChannel, type PeerData } from './peers/data.js';
import { isHexKey } from './peers/shapes.js';

/** The most a shelf may hold, on any device, in bytes. */
export const MAX_SHELF_BYTES = 65 * 1024 * 1024;
/** The most one message sent as it happens may carry, in bytes (its fields and its bytes). */
export const MAX_LIVE_BYTES = 8 * 1024 * 1024;

/** A shelf's name: its component's id (the channel's names are such: peers/data.ts). */
export const SHELF = FEATURE_ID;

/** A file of a shelf's tree, to publish: its bytes, or a blob already in the repository (one the last publish wrote). */
export type DataFile = DeviceDataFile;
/** A device's data for a shelf, as taken. */
export type Published = PublishedData;
/** A message sent as it happens: its fields as JSON, and bytes beside them. */
export type LiveFrame = DataMessage;

/** What device data works with: the repository, and the channel the peer layer gives (live, liveTo and whose may be left out, in tests: no one's known then). */
export interface DeviceDataDeps extends Omit<DataChannel, 'live' | 'liveTo' | 'whose'> {
  git: Repository;
  live?: DataChannel['live'];
  liveTo?: DataChannel['liveTo'];
  whose?: DataChannel['whose'];
}

/** One shelf: a component's data on each device (the feature contract's: WorkspaceContext.deviceData). */
export type Shelf = DeviceDataShelf;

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
  opened: Set<(key: string, path: string) => void>;
}

export class DeviceData implements PeerData {
  private readonly shelves = new Map<string, ShelfState>();
  private chain: Promise<unknown> = Promise.resolve();

  /** `close`: what syncing stopping does beside (the host's shelves let go of it). */
  constructor(private readonly d: DeviceDataDeps, private readonly onClose: () => void = () => undefined) {}

  close(): void {
    this.onClose();
  }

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
      taken_: new Set(), gone: new Set(), messages: new Set(), disconnected: new Set(), opened: new Set(),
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
      whose: (device, paths = []) => (this.d.whose ? this.d.whose(device, [...paths]) : Promise.resolve(null)),
      onTaken: (fn) => listen(s.taken_, fn),
      onGone: (fn) => listen(s.gone, fn),
      send: (frame, path) => {
        if (!this.d.live || frameBytes(frame) > MAX_LIVE_BYTES) return false;
        this.d.live(id, frame, path);
        return true;
      },
      sendTo: (device, frame) => (!!this.d.liveTo && frameBytes(frame) <= MAX_LIVE_BYTES ? this.d.liveTo(id, frame, device) : false),
      onMessage: (fn) => listen(s.messages, fn),
      onDisconnected: (fn) => listen(s.disconnected, fn),
      onOpened: (fn) => listen(s.opened, fn),
      // Ready from the first: DeviceShelves tells a component's as syncing starts.
      onReady: () => () => undefined,
    };
    this.shelves.set(id, s);
    // Its own signed by a key this device signs with no longer: signed again, now (resignNow).
    void this.serial(() => this.resignNow(id, own, s.maxBytes)).catch((e: Error) => this.d.log(`device data: this device’s ${id} data not signed again: ${e.message}`));
    return s.shelf;
  }

  /** Done with what it was asked to do so far: publishing, taking, signing again. */
  settled(): Promise<void> {
    return this.chain.then(() => undefined);
  }

  /** Every data ref here, by `<shelf>/<device key>`: this device's, and the others' it took. */
  refs(): Promise<Record<string, string>> {
    return dataRefs(this.d.git);
  }

  // ---------------------------------------------------------------------------
  // Publishing this device's

  /**
   * This device's data signed by a key it signs with no longer (its key changed since it last published: its identity
   * recovered, its key made again): the same files published again, signed by the key it signs with now. The others
   * take a device's data only as signed by that key (adoptNow), and a shelf whose files do not change is not published
   * again by its component, so it was refused everywhere for good (the trial, 2026-12-19).
   */
  private async resignNow(id: string, own: string, maxBytes: number): Promise<void> {
    const before = await this.d.git.resolve(own);
    if (!before) return;
    const mine = (await this.d.signing()).publicKey.toString('hex');
    if ((await this.readCommit(before))?.signer === mine) return;
    const files = (await this.list(before)).map((f) => ({ path: f.path, oid: f.oid }));
    if (await this.publishNow(id, own, files, maxBytes, true)) this.d.log(`device data: this device’s ${id} data signed again, by the key it signs with now`);
  }

  private async publishNow(id: string, own: string, files: DataFile[], maxBytes: number, resign = false): Promise<string | null> {
    const git = this.d.git;
    const before = await git.resolve(own);
    if (!before && !files.length) return null;
    // Dated after the last this device published, whatever its clock says now (0071): the others take the newest by date.
    const last = before ? (await this.readCommit(before))?.at ?? 0 : 0;
    const changes = files.map((f) => (f.oid ? { path: f.path, entry: { mode: '100644', oid: f.oid } } : { path: f.path, content: Buffer.isBuffer(f.content) ? f.content : Buffer.from(f.content!.buffer, f.content!.byteOffset, f.content!.byteLength) }));
    // These files and nothing else, with no parent; the committer its author too, at UTC. Signed as it is made (0613
    // 2B): never stored unsigned beside it.
    const who = { name: 'kuraa', email: '', time: Math.max(Math.floor(Date.now() / 1000), last + 1), zone: '+0000' };
    const key = await this.d.signing();
    const beforeTree = before ? await git.treeAt(before) : null;
    const made = await git.commitFiles({
      base: null, parents: [], changes, message: `${id}\n`, author: who, committer: who, sign: (raw) => signCommitObject(raw, key), always: true,
      accept: async (tree) => {
        if (tree === beforeTree && !resign) return false;
        // No more than the others take: what they would refuse is not published.
        const size = (await this.list(tree)).reduce((n, f) => n + f.size, 0);
        if (size > maxBytes) throw new Error(`${id}’s data would hold ${Math.round(size / 1024)} KiB, more than it may (${Math.round(maxBytes / 1024)} KiB)`);
        return true;
      },
      ref: own, expect: before,
    });
    if (!made) return null;
    this.d.announce();
    return made.commit;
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
   * `at`: where they are, if not where a fetch puts them (0757: taken from a
   * device's sealed packs of the everyone-space).
   */
  adopt(remote: string, from: string, at?: string): Promise<void> {
    return this.serial(() => this.adoptNow(remote, from, at ?? fetchedFrom(remote)));
  }

  private async adoptNow(remote: string, from: string, prefix: string): Promise<void> {
    const git = this.d.git;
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
    if (!s || from === this.d.myKey || !isHexKey(from) || frameBytes(frame) > MAX_LIVE_BYTES) return;
    if (!(await this.d.members()).some((m) => m.key === from)) return;
    this.tell(s.messages, 'a message', from, frame);
  }

  /** A connected device opened a document here. */
  opened(key: string, path: string): void {
    for (const s of this.shelves.values()) this.tell(s.opened, 'a document opened', key, path);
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

  /** The files of a commit's tree (or a tree's): path, blob and size. */
  private async list(oid: string): Promise<{ path: string; oid: string; size: number }[]> {
    return (await this.d.git.list(oid, { recursive: true, sizes: true })).filter((e) => e.type === 'blob').map((e) => ({ path: e.path, oid: e.oid, size: e.size ?? 0 }));
  }
}

/** How many bytes a message takes: its fields as JSON, and its bytes. */
function frameBytes(f: LiveFrame): number {
  return f.data.reduce((n, b) => n + (b instanceof Uint8Array ? b.byteLength : 0), 0) + Buffer.byteLength(JSON.stringify(f.meta) ?? '');
}

/** Objects by id, read with one git process: id → bytes (missing ones left out). */
async function readObjects(git: Repository, oids: string[]): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  if (!oids.length) return out;
  for (const [oid, o] of await git.readMany(oids)) if (o) out.set(oid, o.data);
  return out;
}

/**
 * Each component's shelf (WorkspaceContext.deviceData) for as long as the host runs, whether its workspace is synced
 * or not: each joined to the device data while syncing runs (attach, detach: Peers), and told it is ready then. Until
 * then nothing is published, and there are no other devices' and no messages.
 */
export class DeviceShelves {
  private data: DeviceData | null = null;
  private readonly ports = new Map<string, Port>();

  constructor(private readonly log: (m: string) => void) {}

  /** A component's shelf, holding at most `maxBytes` of each device's. */
  shelf(id: string, maxBytes: number): Shelf {
    const had = this.ports.get(id);
    if (had) return had.shelf;
    const p: Port = { id, maxBytes, real: null, stops: [], taken: new Set(), gone: new Set(), ready: new Set(), messages: new Set(), disconnected: new Set(), opened: new Set(), shelf: null as unknown as Shelf };
    const listen = <F>(set: Set<F>, fn: F) => {
      set.add(fn);
      return () => void set.delete(fn);
    };
    p.shelf = {
      id,
      publish: (files) => (p.real ? p.real.publish(files) : Promise.resolve(null)),
      mine: () => (p.real ? p.real.mine() : Promise.resolve(null)),
      others: () => (p.real ? p.real.others() : Promise.resolve([])),
      read: (oids) => (p.real ? p.real.read(oids) : Promise.resolve(new Map())),
      members: () => (p.real ? p.real.members() : Promise.resolve([])),
      whose: (device, paths) => (p.real ? p.real.whose(device, paths) : Promise.resolve(null)),
      send: (message, path) => p.real?.send(message, path) ?? false,
      sendTo: (device, message) => p.real?.sendTo(device, message) ?? false,
      onOpened: (fn) => listen(p.opened, fn),
      onTaken: (fn) => listen(p.taken, fn),
      onGone: (fn) => listen(p.gone, fn),
      onReady: (fn) => listen(p.ready, fn),
      onMessage: (fn) => listen(p.messages, fn),
      onDisconnected: (fn) => listen(p.disconnected, fn),
    };
    this.ports.set(id, p);
    if (this.data) this.join(p, this.data);
    return p.shelf;
  }

  /** Syncing started: every shelf joined to the device data, and its component told. */
  attach(data: DeviceData): void {
    this.detach();
    this.data = data;
    for (const p of this.ports.values()) this.join(p, data);
  }

  /** Syncing stopped. */
  detach(): void {
    this.data = null;
    for (const p of this.ports.values()) {
      for (const stop of p.stops.splice(0)) stop();
      p.real = null;
    }
  }

  private join(p: Port, data: DeviceData): void {
    const real = data.shelf(p.id, { maxBytes: p.maxBytes });
    p.real = real;
    p.stops.push(
      real.onTaken((d) => this.tell(p.taken, p.id, d)),
      real.onGone((key) => this.tell(p.gone, p.id, key)),
      real.onMessage((from, m) => this.tell(p.messages, p.id, from, m)),
      real.onDisconnected((key) => this.tell(p.disconnected, p.id, key)),
      real.onOpened((key, path) => this.tell(p.opened, p.id, key, path)),
    );
    this.tell(p.ready, p.id);
  }

  private tell<A extends unknown[]>(fns: Set<(...a: A) => void>, id: string, ...a: A): void {
    for (const fn of [...fns]) {
      try {
        fn(...a);
      } catch (e) {
        this.log(`device data: ${id} failed on what it was told: ${(e as Error).message}`);
      }
    }
  }
}

interface Port {
  id: string;
  maxBytes: number;
  shelf: Shelf;
  /** The device data's shelf, while syncing runs. */
  real: Shelf | null;
  stops: (() => void)[];
  taken: Set<(d: Published) => void>;
  gone: Set<(key: string) => void>;
  ready: Set<() => void>;
  messages: Set<(from: string, m: LiveFrame) => void>;
  disconnected: Set<(key: string) => void>;
  opened: Set<(key: string, path: string) => void>;
}
