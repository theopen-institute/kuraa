// What a device remembers of the others between runs (0053, 0071, 0099, 0112): where servers take TCP, relays named,
// when each device was last seen, what each server last said of its kuraa (0293), kept in .git/kuraa/shared/hints.json, soon after each change (once for a burst of them)
// and at closing; and what a member's hello says about reaching it. Part of a workspace's node (node.ts), which reads
// and changes the hints themselves (data) and reaches its DHT through HintsContext.
import { readFile } from 'node:fs/promises';
import { writeAtomic } from '../base/files.js';
import type { ControlMessage } from './link.js';
import { dhtNodeAt, startFromToo } from './dht.js';
import { heardOffers, sameOffers, type OffersHeard } from './offers.js';
import { readWakes, type WakeHeard } from './wake.js';
import { isRelayKey } from './relay.js';
import { parseAddress } from './tcp.js';
import { mayDialHint } from './connections.js';
import { isHexKey } from './shapes.js';
import { inState } from '../base/stateFolder.js';

/** What a device remembers of the others between runs (.git/kuraa/shared/hints.json): where servers take TCP, relays named, when each was last seen, what each server runs. */
export interface Hints {
  tcp: Record<string, string[]>;
  relays: string[];
  seen: Record<string, number>;
  /** When each device last held this device's latest work (0551): its branch, as it said it, had this one's in it. */
  synced: Record<string, number>;
  /** What each of the workspace's servers last said of its kuraa, by its key (noteServer, 0293). */
  servers: Record<string, ServerHeard>;
  /** What each member's device last said it offers to do (0368), by its key (noteOffers). */
  offers: Record<string, OffersHeard>;
  /** Where each phone of the workspace can be woken, and the branches it last said (0400, wake.ts), by its key. */
  wakes: Record<string, WakeHeard>;
}

/** What a server last said of its kuraa in its hello (0293): an update of this device that would not sync with it is warned of. */
export interface ServerHeard {
  /** The protocol it speaks, and the oldest it syncs in (0121). */
  protocol: number;
  min: number;
  /** Its release, or null: not said. */
  release: string | null;
  /** That it updates itself to each release (0284): never warned of. */
  updatesItself: boolean;
  /** When it said so, ms. */
  at: number;
}

const NONE = (): Hints => ({ tcp: {}, relays: [], seen: {}, synced: {}, servers: {}, offers: {}, wakes: {} });

/** What the hints reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface HintsContext {
  stateDir(): string;
  log(m: string): void;
  /** The swarm's DHT node, once there is one. */
  dht(): Parameters<typeof startFromToo>[0] | undefined;
  /** Whether a device is a server's, as the policy says (0099): the only devices whose DHT node is started from. */
  isServerDevice(key: string): boolean;
  /** Whether a DHT node at this computer's own address is started from (NodeOptions.dialThisComputer, 0977). */
  dialThisComputer(): boolean;
}

export class HintsStore {
  /** The hints as they are now: read at start (read), changed in place by the node, kept (save). */
  data: Hints = NONE();
  private hintsTimer: NodeJS.Timeout | undefined;

  constructor(private readonly ctx: HintsContext) {}

  private get hintsFile(): string {
    return inState(this.ctx.stateDir(), 'hints.json');
  }

  /** The hints kept by the last run, as they are now. */
  async read(): Promise<void> {
    this.data = await hintsAt(this.hintsFile);
  }

  /** Kept soon (once for a burst of changes). Not once the node has closed (flush): nothing is written after. */
  save(): void {
    if (this.flushed) return;
    clearTimeout(this.hintsTimer);
    this.hintsTimer = setTimeout(() => void writeAtomic(this.hintsFile, JSON.stringify(this.data), { mode: 0o600 }).catch(() => undefined), 1000);
    this.hintsTimer.unref();
  }

  /**
   * Closing: kept now, if they were to be kept soon, and never again. A hello or a link's end still being taken in as
   * the node closes noted hints after, and they were written a second later into a folder that may be going by then (a
   * server started afresh, its copies removed: a file made in .git/kuraa as it was removed, ENOTEMPTY).
   */
  private flushed = false;

  async flush(): Promise<void> {
    this.flushed = true;
    if (this.hintsTimer) {
      clearTimeout(this.hintsTimer);
      await writeAtomic(this.hintsFile, JSON.stringify(this.data), { mode: 0o600 }).catch(() => undefined);
    }
  }

  /**
   * What a server of the workspace said of its kuraa (0293): its protocol, the oldest it syncs in, its release, whether it
   * updates itself. Kept, so that after a restart this device knows before the server is reached again.
   */
  noteServer(key: string, heard: Omit<ServerHeard, 'at'>): void {
    const before = this.data.servers[key];
    const same = before && before.protocol === heard.protocol && before.min === heard.min && before.release === heard.release && before.updatesItself === heard.updatesItself;
    // Kept again only when it changed, or a day on: a server's hello comes again on every change it has.
    if (same && Date.now() - before.at < 86_400_000) return;
    this.data.servers[key] = { ...heard, at: Date.now() };
    this.save();
  }

  /**
   * That a device held this device's latest work at `at` (0551). Kept at once where it is the last word (`last`: its
   * link closing), else every five minutes at most, as it is noted each minute while it holds it.
   */
  noteSynced(key: string, at: number, last = false): void {
    const was = this.data.synced[key] ?? 0;
    if (at <= was) return;
    this.data.synced[key] = at;
    if (last || at - (this.savedSynced.get(key) ?? 0) >= 5 * 60_000) {
      this.savedSynced.set(key, at);
      this.save();
    }
  }

  /** When each device's synced time was last kept (noteSynced). */
  private readonly savedSynced = new Map<string, number>();

  /** DHT nodes named that the DHT cannot take (noteHints), said once each. */
  private readonly dhtPassedOver = new Set<string>();

  /** What a member's device says it offers (0368): kept, with when, if it changed (and its time, at most once an hour if not). */
  noteOffers(key: string, offers: unknown): void {
    const now = heardOffers(offers);
    const was = this.data.offers[key];
    if (was && sameOffers(was.offers, now) && Date.now() - was.at < 3600_000) return;
    this.data.offers[key] = { offers: now, at: Date.now() };
    this.save();
  }

  /** What a member's hello says about reaching it: its servers' TCP addresses, relays named in its settings, its DHT node to start from. Whether its addresses changed. */
  noteHints(key: string, h: Extract<ControlMessage, { type: 'hello' }>): boolean {
    const tcpBefore = JSON.stringify(this.data.tcp[key] ?? []);
    const before = JSON.stringify([this.data.tcp[key] ?? [], this.data.relays]);
    // Said only to devices it is paired with: a hello without it says nothing either way.
    if (Array.isArray(h.tcp)) {
      const tcp = h.tcp.filter((a) => parseAddress(a)).slice(0, 4);
      if (tcp.length) this.data.tcp[key] = tcp;
      else delete this.data.tcp[key];
    }
    const relays = (Array.isArray(h.relays) ? h.relays : []).filter(isRelayKey);
    if (relays.length) this.data.relays = [...new Set([...relays, ...this.data.relays])].slice(0, 8);
    if (JSON.stringify([this.data.tcp[key] ?? [], this.data.relays]) !== before) this.save();
    // A server's DHT node: started from, as from the bootstrap servers (and kept, dht.ts). The DHT takes an IPv4
    // address alone: a name (a server's --public-address) is looked up first, and one it cannot take is passed over,
    // never thrown here, where it would stop this hello and the link with it. Only a server's (0970: any member's was
    // taken, the node shared by every workspace of the process then sending to wherever it said), and only at an
    // address this device would dial a member's word to (connections.ts, mayDialHint): this computer's own only where
    // the node may dial it (0977).
    const at = this.ctx.isServerDevice(key) ? parseAddress(h.dht) : null;
    if (at) {
      void dhtNodeAt(at).then((found) => {
        const node = found && mayDialHint(found.host, { thisComputer: this.ctx.dialThisComputer() }) ? found : null;
        if (!node) {
          // Said once: each hello names it again.
          if (!this.dhtPassedOver.has(at.host)) this.ctx.log(`peers: ${h.dht} is no DHT node to start from (not an IPv4 address, nor a name with one, or one on a network this device is not on, or this computer's own): passed over`);
          this.dhtPassedOver.add(at.host);
          return;
        }
        const dht = this.ctx.dht();
        if (dht) startFromToo(dht, node);
      }).catch((e: Error) => this.ctx.log(`peers: could not start from the DHT node at ${h.dht}: ${e.message}`));
    }
    return JSON.stringify(this.data.tcp[key] ?? []) !== tcpBefore;
  }
}

/** The hints kept in a file, as a run left them: none where there are none, or they cannot be read. */
export async function hintsAt(file: string): Promise<Hints> {
  try {
    const h = JSON.parse(await readFile(file, 'utf8')) as Partial<Hints>;
    return { tcp: h.tcp ?? {}, relays: h.relays ?? [], seen: h.seen ?? {}, synced: h.synced && typeof h.synced === 'object' ? h.synced : {}, servers: h.servers && typeof h.servers === 'object' ? h.servers : {}, offers: readHeard(h.offers), wakes: readWakes(h.wakes) };
    // eslint-disable-next-line kuraa/read-not-absent -- network hints and last-seen times
  } catch {
    return NONE();
  }
}

/** What was kept of devices' offers (0368): each read as another device's would be, bounded. */
function readHeard(v: unknown): Record<string, OffersHeard> {
  const out: Record<string, OffersHeard> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [key, h] of Object.entries(v as Record<string, unknown>).slice(0, 1024)) {
    const x = h as { offers?: unknown; at?: unknown } | null;
    if (isHexKey(key) && x && typeof x.at === 'number') out[key] = { offers: heardOffers(x.offers), at: x.at };
  }
  return out;
}
