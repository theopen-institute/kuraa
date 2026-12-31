// What this device's network is like, and the relays (0053, 0099, 0112, relay.ts): the relay it offers the members
// (the process's, once it is up), the relay to go through to a device not reached directly, where others reach it
// over TCP and its DHT node, and how hard connecting from here is. Part of a workspace's node (node.ts), which it
// reaches through NetworkContext.
import type { PeerLink } from './link.js';
import type { Hints } from './hints.js';
import { isRelayKey, type Relay } from './relay.js';
import { parseAddress } from './tcp.js';

/** The swarm's DHT node, as this reads it. */
interface DhtState {
  randomized: boolean;
  firewalled: boolean;
}

/** What the network view reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface NetworkContext {
  /** The swarm's DHT node, once there is a swarm. */
  dht(): DhtState | undefined;
  links(): Map<string, PeerLink>;
  /** The node's workspace's id. */
  workspace(): string;
  hints(): Hints;
  /** NodeOptions: relays named in the settings, the public address, the DHT port, and whether to serve the DHT. */
  relays(): string[] | undefined;
  publicAddressOption(): string | undefined;
  dhtPort(): number | undefined;
  serveDht(): boolean | undefined;
  /** Taking connections over TCP (tcp.ts), once it does. */
  tcp(): { port: number } | null;
  /** On the local network (lan.ts), once it is. */
  onLan(): boolean;
  /** A device joining by a link (NodeOptions.joining): it names a relay its link names at once (0850). */
  joining(): boolean;
}

/** One of `keys`, at random, as a relay's key; null if none. */
const pick = (keys: string[]): Buffer | null => (keys.length ? Buffer.from(keys[Math.floor(Math.random() * keys.length)]!, 'hex') : null);

export class NetworkView {
  /** The relay this device offers the other members (relay.ts): the process's, shared by its workspaces. */
  private relay: Relay | null = null;
  private releaseRelay: ((quitting: boolean) => Promise<void>) | null = null;

  constructor(private readonly ctx: NetworkContext) {}

  /** The relay offered, once it is up (nodeTransport.ts, start). */
  offer(r: { relay: Relay; release(quitting: boolean): Promise<void> }): void {
    this.relay = r.relay;
    this.releaseRelay = r.release;
  }

  /** The node is closing: the relay let go of, if this one held it. */
  async release(quitting: boolean): Promise<void> {
    await this.releaseRelay?.(quitting);
  }

  /** This computer's DHT node, where members can start from it: a server's, on its public address and fixed DHT port. */
  get dhtAddress(): string | null {
    const at = parseAddress(this.publicAddress) ?? (this.ctx.publicAddressOption() ? { host: this.ctx.publicAddressOption()!.trim(), port: 0 } : null);
    if (!at || !this.ctx.dhtPort() || this.ctx.serveDht() === false) return null;
    return `${at.host.includes(':') ? `[${at.host}]` : at.host}:${this.ctx.dhtPort()}`;
  }

  /**
   * The relay to go through to a device that cannot be reached directly (relay.ts), as Hyperswarm asks for one: dialling
   * (`force` true or false), or answering a device that came (no `force`: it does not say who came).
   *
   * - When the last try failed in a way a relay helps with (`force`), or always when this computer's network is the
   *   kind that makes direct connections hard: one of those the members connected here offer, else one named.
   * - Answering whoever came, or dialling as a device joining, from behind a router (0850): a relay that keeps its key
   *   (a server's, or one named), never a member's own, whose key is told only to members (0112). HyperDHT tries the
   *   direct way beside it, keeps whichever works first, and leaves the relay once the direct way works.
   *
   * Null where there is none, or none is wanted.
   */
  relayFor(force?: boolean): Buffer | null {
    if (force || this.ctx.dht()?.randomized) return pick(this.relayCandidates());
    if ((force === undefined || this.ctx.joining()) && this.ctx.dht()?.firewalled !== false) return pick(this.keptRelays());
    return null;
  }

  /**
   * Relays to go through, best first: those members with a public address offer
   * (anyone can reach them), else any members offer; else those named in the
   * settings, here or by a member (hello, relays).
   */
  private relayCandidates(): string[] {
    const mine = this.relay?.key;
    const offering = [...this.ctx.links().values()].filter((l) => l.accepted && l.hello?.workspace === this.ctx.workspace() && isRelayKey(l.hello.relay) && l.hello.relay !== mine);
    const open = offering.filter((l) => l.hello?.relayPublic).map((l) => l.hello!.relay!);
    if (open.length) return open;
    if (offering.length) return offering.map((l) => l.hello!.relay!);
    return this.keptRelays();
  }

  /**
   * Relays that keep their key (0850), which anyone may be told: named in the settings, here or by a member (hello,
   * relays: a server names its own), and the link's for a device joining. Never this device's own.
   */
  private keptRelays(): string[] {
    const mine = this.relay?.key;
    return [...new Set([...(this.ctx.relays() ?? []), ...this.ctx.hints().relays])].filter((k) => isRelayKey(k) && k !== mine);
  }

  /** This device's relay, where it keeps its key and is on a public address (a server's, 0850): named as relays in settings are. */
  get relayKept(): string | null {
    return this.relay?.kept && this.relayPublic ? this.relay.key : null;
  }

  /** The relays this device names to its members (hello, relays) and in invite links: its own kept one, and those named in its settings. */
  named(): string[] {
    return [...new Set([...(this.relayKept ? [this.relayKept] : []), ...(this.ctx.relays() ?? [])])].filter(isRelayKey);
  }

  /** The relay this device offers members, if it does (a network where it is of use: not randomized). */
  get relayOffered(): string | null {
    return this.relay && !this.ctx.dht()?.randomized ? this.relay.key : null;
  }

  /** Whether the relay offered is on a public address (no router in the way): the best kind. */
  get relayPublic(): boolean {
    return !!this.relayOffered && this.ctx.dht()?.firewalled === false;
  }

  /** Where others reach this device over TCP, as said (with peerPort for a host given alone); null if nowhere. */
  get publicAddress(): string | null {
    const a = this.ctx.publicAddressOption()?.trim();
    const tcp = this.ctx.tcp();
    if (!a || !tcp) return null;
    return parseAddress(a) ? a : `${a}:${tcp.port}`;
  }

  /**
   * What this computer's network is like, as far as connecting goes: open (a
   * public address), behind a router (connects directly), hard (a router that
   * changes ports: slow, or through a relay), or unreachable (the DHT cannot be
   * reached: UDP blocked, or no network; only the local network and servers
   * over TCP then).
   */
  network(): { kind: 'starting' | 'open' | 'router' | 'hard' | 'unreachable'; tcp: string | null; lan: boolean } {
    const dht = this.ctx.dht() as unknown as { online?: boolean; bootstrapped?: boolean; firewalled: boolean; randomized: boolean; toArray?(): unknown[] } | undefined;
    const tcp = this.publicAddress;
    const lan = this.ctx.onLan();
    if (!dht) return { kind: 'starting', tcp, lan };
    if (dht.online === false || (dht.bootstrapped && !(dht.toArray?.().length ?? 1))) return { kind: 'unreachable', tcp, lan };
    if (!dht.bootstrapped) return { kind: 'starting', tcp, lan };
    return { kind: dht.randomized ? 'hard' : dht.firewalled ? 'router' : 'open', tcp, lan };
  }

  /**
   * Whether this computer is behind a router that changes its port for each
   * connection: connecting directly through one takes a few tries, one every
   * 20 s or so. Known once the network has been reached.
   */
  get slowNetwork(): boolean {
    return !!this.ctx.dht()?.randomized;
  }
}
