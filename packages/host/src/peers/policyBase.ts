// A workspace's base (0504): one Autobase, in which each device appends to its own log and every device puts them all
// in one order, the same everywhere, a part of it settled for good once the indexers have signed it. What goes in,
// and who writes and settles, are the policy's (step 3): the host keeps it in baseKeeper.ts, and Identity's policy is
// worked out over its order.
//
// Its store is under the workspace's .git/kuraa/, beside records.json (baseDir), encrypted with a key made of the one
// given (the workspace's secret). Each device works the whole order out itself, never taking a settled view from its
// peers (no fast-forward: a device behind would read it from them entry by entry, and wait for ever once they are gone).
//
// The entries are JSON objects, opaque here. Who may write and who settles follows from them alone, as Autobase needs
// (its `apply` may read only the base): the caller's `members` rule, given the order so far, says which writers' keys
// write and which of them are indexers, and after each batch the base is brought to match. It never removes the last
// indexer (Autobase refuses): that one stays until another is named.
import Autobase, { type ApplyHost, type ApplyNode, type ViewCore } from 'autobase';
import Corestore from 'corestore';
import type { Duplex } from 'node:stream';
import { join } from 'node:path';
import { hkdf } from '../base/crypto.js';

/** A JSON object, as an entry is. */
export type BaseEntry = Record<string, unknown>;

/** An entry where it falls in the order, with the writer (its log's key, hex) that appended it. */
export interface OrderItem<T extends BaseEntry = BaseEntry> {
  entry: T;
  writer: string;
}

/** Who writes and who of them settles, by their logs' keys (hex). An indexer is a writer too. */
export interface BaseMembers {
  writers: readonly string[];
  indexers: readonly string[];
}

/** The members the order so far says: pure, the same on every device for the same order. */
export type MembersRule<T extends BaseEntry = BaseEntry> = (order: readonly OrderItem<T>[]) => BaseMembers;

export interface PolicyBaseOptions<T extends BaseEntry = BaseEntry> {
  /** The base's key (hex or bytes), to join one another device made; null to make one (or open one made here). */
  bootstrap: Buffer | string | null;
  /** What the base is encrypted with (step 3: its own key, in the workspace's `base` record); every device gives it. */
  encryptionKey: Uint8Array | string;
  members: MembersRule<T>;
  /** How often an indexer signs what it has (ms); 0: only when `ack` is called. 1 s by default. */
  ackInterval?: number;
  log?: (message: string) => void;
}

/** Where a workspace's base is kept: beside records.json, in its .git/kuraa/ (the state folder). */
export function baseDir(stateDir: string): string {
  return join(stateDir, 'base');
}

/**
 * Indexers, as an odd number, from those who may settle in the order given (the first, the one that made the
 * workspace): one while there are one or two, three from three (0504).
 */
export function oddIndexers(candidates: readonly string[]): string[] {
  return candidates.slice(0, candidates.length < 3 ? 1 : 3);
}

/** The base's key for its encryption, made of the one given (never the secret itself, which Autobase keeps on disk). */
function baseKey(given: Uint8Array | string): Buffer {
  return hkdf('sha256', given, 'kuraa policy base', '0504', 32);
}

const isEntry = (v: unknown): v is BaseEntry => typeof v === 'object' && v !== null && !Array.isArray(v);

const hex = (b: Buffer) => b.toString('hex');

/** How long an entry not here is asked of the peers before it is looked for here again (read). */
const ASK_MS = 1000;

type View = ViewCore<OrderItem>;

export class PolicyBase<T extends BaseEntry = BaseEntry> {
  private readonly base: Autobase<View>;
  /** The view as `apply` last left it: read again only where it was cut back (a reordering) or not yet read. */
  private applied: OrderItem<T>[] = [];
  /** The members the rule said for the order up to `length`. */
  private said: { length: number; members: BaseMembers } | null = null;
  private readonly listeners = new Set<() => void>();
  private closed = false;

  private constructor(
    private readonly store: Corestore,
    bootstrap: Buffer | null,
    private readonly o: PolicyBaseOptions<T>,
  ) {
    this.base = new Autobase<View>(store, bootstrap, {
      valueEncoding: 'json',
      ackInterval: o.ackInterval ?? 1000,
      encryptionKey: baseKey(o.encryptionKey),
      fastForward: false,
      open: (s) => s.get({ name: 'order', valueEncoding: 'json' }) as unknown as View,
      apply: (nodes, view, host) => this.apply(nodes, view, host),
    });
    this.base.on('update', () => {
      for (const fn of this.listeners) fn();
    });
    this.base.on('error', (e) => this.o.log?.(`policy base: ${e.message}`));
    this.base.on('warning', (e) => this.o.log?.(`policy base: ${e.message}`));
  }

  /** The base kept in `dir` (baseDir), made there if it is not. */
  static async open<T extends BaseEntry = BaseEntry>(dir: string, o: PolicyBaseOptions<T>): Promise<PolicyBase<T>> {
    const bootstrap = o.bootstrap === null ? null : typeof o.bootstrap === 'string' ? Buffer.from(o.bootstrap, 'hex') : o.bootstrap;
    const store = new Corestore(dir);
    const pb = new PolicyBase<T>(store, bootstrap, o);
    try {
      await pb.base.ready();
    } catch (e) {
      await store.close().catch(() => undefined);
      throw e;
    }
    return pb;
  }

  /** The base's key (hex): what another device joins it by. */
  get key(): string {
    return hex(this.base.key);
  }

  /** This device's log in the base (hex): what the members rule names it by. */
  get writerKey(): string {
    return hex(this.base.local.key);
  }

  /** Whether this device may append (the rule names it a writer). */
  get writable(): boolean {
    return this.base.writable;
  }

  /** Whether this device settles (the rule names it an indexer). */
  get isIndexer(): boolean {
    return this.base.isIndexer;
  }

  /**
   * The writers settling counts on now (hex): most of them must sign. Those the order says (`members`) become them
   * only once most of these have signed that, so they can differ for a while, or for good (most of them gone).
   */
  get settlers(): string[] {
    return (this.base.linearizer?.indexers ?? []).map((w) => hex(w.core.key));
  }

  /** How many entries are in the order. */
  get length(): number {
    return this.base.view.length;
  }

  /** How many of them, from the first, are settled: their order never changes again. */
  get settled(): number {
    return this.base.view.signedLength;
  }

  /** Append an entry to this device's log: in the order here at once, settled once the indexers have it. */
  async append(entry: T): Promise<void> {
    if (!isEntry(entry)) throw new TypeError('policy base: an entry is a JSON object');
    await this.base.append(entry);
  }

  /** How many nodes this device's own log holds: what it has written to the base, empty nodes too. */
  get wrote(): number {
    return this.base.local.length;
  }

  /**
   * Write an empty node to this device's log, as an indexer's acknowledgement is: it counts as this device writing
   * (Autobase leaves an indexer named beside a former one idle until it writes), and goes in no order (apply passes
   * over what is no entry), so nothing is kept of it but the node.
   */
  async nudge(): Promise<void> {
    await this.base.append(null);
  }

  /** The whole order, as it stands here. */
  async order(): Promise<OrderItem<T>[]> {
    const view = this.base.view;
    const out: OrderItem<T>[] = [];
    for (let i = 0; i < view.length; i++) {
      const item = await this.read(view, i);
      if (item) out.push(item as OrderItem<T>);
    }
    return out;
  }

  /**
   * An entry of the order. Hypercore (11.41) may miss a block for a moment while Autobase commits its view (its own
   * `_get` says so: a moveTo meanwhile), and then asks the peers for it and waits until one sends it: for good, where
   * none has it (one this device made, settling alone), with everything behind it held up (Identity's work in turn: a
   * device letting no one in, 0138's test). So it is looked for here first, and asked of the peers (a block signed
   * elsewhere may be theirs to give) only for a while at a time, looked for here again in between. Null where the view
   * was cut back meanwhile (a reordering). Only the view as `order` reads it: `apply`'s, Autobase's batch, is read as it
   * gives it (read so, settling stalled now and then in policy-base.test).
   */
  private async read(view: View, i: number): Promise<OrderItem | null> {
    for (;;) {
      if (i >= view.length) return null;
      const here = await view.get(i, { wait: false });
      if (here !== null) return here;
      try {
        return await view.get(i, { timeout: ASK_MS });
      } catch (e) {
        if ((e as { code?: string }).code !== 'REQUEST_TIMEOUT') throw e;
      }
    }
  }

  /** Called whenever the order changes here (entries applied, or some put back in another order). */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Replicate the base over a connection: a link's (PeerLink.conn, a Noise stream), its channels beside the link's own
   * on its protomux; or true/false for a stream of its own (initiator or not), to pipe to another's.
   */
  replicate(stream: Duplex | boolean): Duplex {
    return this.base.replicate(stream);
  }

  /** Take in what peers have, and apply it. */
  update(): Promise<void> {
    return this.base.update();
  }

  /**
   * Sign the order as this device has it now, if it is an indexer or named one (it becomes one only once it has signed
   * or written); nothing otherwise. Every writer does it every `ackInterval` by itself.
   */
  ack(): Promise<void> {
    return this.base.ack();
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.listeners.clear();
    await this.base.close();
    await this.store.close();
  }

  /** Autobase's `apply`: each entry put in the order, then the writers and indexers brought to what the order says. */
  private async apply(nodes: ApplyNode[], view: View, host: ApplyHost): Promise<void> {
    const items = await this.appliedFrom(view);
    const before = this.membersAt(items);
    for (const node of nodes) {
      if (!isEntry(node.value)) continue;
      const item: OrderItem<T> = { entry: node.value as T, writer: hex(node.from.key) };
      await view.append(item as OrderItem);
      items.push(item);
    }
    await this.match(before, this.membersAt(items), host);
  }

  /** The order as the view holds it now: only apply appends to it, so between batches it can only have been cut back. */
  private async appliedFrom(view: View): Promise<OrderItem<T>[]> {
    if (this.applied.length > view.length) {
      this.applied.length = view.length;
      // Put back in another order: what the rule said may be of another order of the same length.
      this.said = null;
    }
    for (let i = this.applied.length; i < view.length; i++) this.applied.push((await view.get(i)) as OrderItem<T>);
    return this.applied;
  }

  private membersAt(items: readonly OrderItem<T>[]): BaseMembers {
    if (this.said?.length === items.length) return this.said.members;
    let members: BaseMembers;
    try {
      members = this.o.members(items);
    } catch (e) {
      // A rule that fails changes nothing (the same on every device, as the rule is the same).
      this.o.log?.(`policy base: the members rule failed: ${(e as Error).message}`);
      members = this.said?.members ?? { writers: [], indexers: [] };
    }
    this.said = { length: items.length, members };
    return members;
  }

  /**
   * The base's writers brought to `after`: those named added (indexers first, so that one replacing the last indexer
   * is there before it goes), then those no longer named removed and indexers no longer named made writers, each only
   * where Autobase lets it go (not the last indexer). `before` says whom the rule named so far, to remove.
   */
  private async match(before: BaseMembers, after: BaseMembers, host: ApplyHost): Promise<void> {
    const indexers = new Set(after.indexers);
    const writers = new Set([...after.indexers, ...after.writers]);
    const sys = host.system;
    for (const key of [...indexers, ...[...writers].filter((k) => !indexers.has(k))]) {
      const m = await sys.get(Buffer.from(key, 'hex'));
      const want = indexers.has(key);
      if (!m || m.isRemoved || (want && !m.isIndexer)) await host.addWriter(Buffer.from(key, 'hex'), { indexer: want });
    }
    const named = new Set([...before.writers, ...before.indexers, ...sys.indexers.map((i) => hex(i.key))]);
    for (const key of named) {
      const k = Buffer.from(key, 'hex');
      const m = await sys.get(k);
      if (!m || m.isRemoved) continue;
      if (!writers.has(key)) {
        if (host.removeable(k)) await host.removeWriter(k);
      } else if (m.isIndexer && !indexers.has(key) && host.removeable(k)) await host.addWriter(k, { indexer: false });
    }
  }
}
