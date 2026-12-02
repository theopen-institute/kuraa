// What a device remembers of the others between runs (0053, 0071, 0099, 0112): where servers take TCP, relays named,
// when each device was last seen, kept in .git/kuraa/hints.json, soon after each change (once for a burst of them)
// and at closing; and what a member's hello says about reaching it. Part of a workspace's node (node.ts), which reads
// and changes the hints themselves (data) and reaches its DHT through HintsContext.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ControlMessage } from './link.js';
import { dhtNodeAt } from './dht.js';
import { isRelayKey } from './relay.js';
import { parseAddress } from './tcp.js';

/** What a device remembers of the others between runs (.git/kuraa/hints.json): where servers take TCP, relays named, when each was last seen. */
export interface Hints {
  tcp: Record<string, string[]>;
  relays: string[];
  seen: Record<string, number>;
}

/** What the hints reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface HintsContext {
  stateDir(): string;
  log(m: string): void;
  /** The swarm's DHT node, once there is one. */
  dht(): unknown;
}

export class HintsStore {
  /** The hints as they are now: read at start (read), changed in place by the node, kept (save). */
  data: Hints = { tcp: {}, relays: [], seen: {} };
  private hintsTimer: NodeJS.Timeout | undefined;

  constructor(private readonly ctx: HintsContext) {}

  private get hintsFile(): string {
    return join(this.ctx.stateDir(), 'hints.json');
  }

  /** The hints kept by the last run, as they are now. */
  async read(): Promise<void> {
    this.data = await this.readHints();
  }

  private async readHints(): Promise<Hints> {
    try {
      const h = JSON.parse(await readFile(this.hintsFile, 'utf8')) as Partial<Hints>;
      return { tcp: h.tcp ?? {}, relays: h.relays ?? [], seen: h.seen ?? {} };
    } catch {
      return { tcp: {}, relays: [], seen: {} };
    }
  }

  /** Kept soon (once for a burst of changes). */
  save(): void {
    clearTimeout(this.hintsTimer);
    this.hintsTimer = setTimeout(() => void writeFile(this.hintsFile, JSON.stringify(this.data), { mode: 0o600 }).catch(() => undefined), 1000);
    this.hintsTimer.unref();
  }

  /** Closing: kept now, if they were to be kept soon. */
  async flush(): Promise<void> {
    if (this.hintsTimer) {
      clearTimeout(this.hintsTimer);
      await writeFile(this.hintsFile, JSON.stringify(this.data), { mode: 0o600 }).catch(() => undefined);
    }
  }

  /** DHT nodes named that the DHT cannot take (noteHints), said once each. */
  private readonly dhtPassedOver = new Set<string>();

  /** What a member's hello says about reaching it: its servers' TCP addresses, relays named in its settings, its DHT node to start from. */
  noteHints(key: string, h: Extract<ControlMessage, { type: 'hello' }>): void {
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
    // never thrown here, where it would stop this hello and the link with it.
    const at = parseAddress(h.dht);
    if (at) {
      void dhtNodeAt(at).then((node) => {
        if (!node) {
          // Said once: each hello names it again.
          if (!this.dhtPassedOver.has(at.host)) this.ctx.log(`peers: ${h.dht} is no DHT node to start from (not an IPv4 address, nor a name with one): passed over`);
          this.dhtPassedOver.add(at.host);
          return;
        }
        (this.ctx.dht() as { addNode?(n: { host: string; port: number }): void } | undefined)?.addNode?.(node);
      }).catch((e: Error) => this.ctx.log(`peers: could not start from the DHT node at ${h.dht}: ${e.message}`));
    }
  }
}
