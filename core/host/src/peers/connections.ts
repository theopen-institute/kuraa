// Connections of this layer's own (0053, 0071, 0121): on the local network and over TCP (dialled, or taken by the
// listener), and tunnels once open (tunnels.ts): each a link like any other once the other end has proved its key,
// not replaced by one through the DHT, and gone once quiet. Part of a workspace's node (node.ts), which listens
// (startTcp) and reaches what is here through Connections; this reaches the node through ConnectionsContext.
import { lookup } from 'node:dns/promises';
import { isIP, type Socket } from 'node:net';
import ipaddr, { type IPv4, type IPv6 } from 'ipaddr.js';
import { networkInterfaces } from 'node:os';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import PQueue from 'p-queue';
import type { SwarmConnection } from 'hyperswarm';
import type { SecretPair } from '../base/keys.js';
import type { Identity } from './identity.js';
import type { Hints } from './hints.js';
import type { PeerLink } from './link.js';
import { Asking, type Asker, type Shown } from './asking.js';
import { dialTcp, parseAddress } from './tcp.js';
import type { JoinReport } from './joinReport.js';

/** How a device is connected here: on the local network, over TCP to a public address, through another device, or by the DHT. */
export type Via = 'lan' | 'tcp' | 'tunnel' | 'internet';

/** On the local network, how long the device with the higher key waits for the lower to connect before it does (0071: the lower one's firewall may refuse). */
const LAN_FALLBACK_MS = 5_000;

/** How long a connection of this layer's own (local network, TCP, tunnel) may stay quiet before it counts as gone: three keepalives. */
export const QUIET_MS = 15_000;


/** Members' address hints (0243): dialled a few at a time, and at most so many a minute; past so many waiting, passed over. */
const HINTS_AT_ONCE = 3;
const HINTS_A_MINUTE = 20;
const HINTS_WAITING_MOST = 64;

/** An address as ipaddr.js reads it, an IPv4 one in IPv6's mapped form as itself; null if it is not one. */
function addressOf(a: string): IPv4 | IPv6 | null {
  try {
    return ipaddr.process(a.replace(/%.*$/, ''));
  } catch {
    return null;
  }
}

/** Whether an address is a public one (0970): none on one network only (LOCAL_RANGES), nor one no one is at (NO_ONE). */
export function isPublicAddress(address: string): boolean {
  return addressOf(address)?.range() === 'unicast';
}

/** Ranges on one network only, where an address means a device there: private, link-local, this computer, a carrier's NAT. */
const LOCAL_RANGES = new Set(['private', 'uniqueLocal', 'linkLocal', 'loopback', 'carrierGradeNat']);
/** Ranges no one is at: dialled never. */
const NO_ONE = new Set(['unspecified', 'multicast', 'broadcast', 'reserved']);

/** This computer's network interfaces, as node:os gives them. */
type Interfaces = ReturnType<typeof networkInterfaces>;

/**
 * Whether an address is this computer's own (0977): its loopback (127/8, ::1), or an address one of its interfaces has.
 * `interfaces`: this computer's (tests give others).
 */
export function isThisComputer(address: string, interfaces: Interfaces = networkInterfaces()): boolean {
  const ip = addressOf(address);
  if (!ip) return false;
  if (ip.range() === 'loopback') return true;
  const said = ip.toNormalizedString();
  return Object.values(interfaces).flat().some((i) => {
    const own = i?.address ? addressOf(i.address) : null;
    return !!own && own.kind() === ip.kind() && own.toNormalizedString() === said;
  });
}

/**
 * Whether a device may dial an address another device's word gave (0243): any public address; one in a private or
 * local range (10/8, 172.16/12, 192.168/16, 100.64/10, 169.254/16, fc00::/7, fe80::/10) only where this device is on
 * that network (an interface of its own is in it); never an address no one is at (0/8, multicast, reserved); and never
 * this computer's own (its loopback, 127/8 and ::1, or an address of one of its interfaces: 0977) unless `thisComputer`
 * (NodeOptions.dialThisComputer: tests, and a server and a device on one computer). `interfaces`: this computer's
 * (tests give others). The ranges as ipaddr.js names them (0340).
 */
export function mayDialHint(address: string, o: { interfaces?: Interfaces; thisComputer?: boolean } = {}): boolean {
  const interfaces = o.interfaces ?? networkInterfaces();
  const ip = addressOf(address);
  if (!ip) return false;
  const range = ip.range();
  if (NO_ONE.has(range)) return false;
  if (isThisComputer(address, interfaces)) return !!o.thisComputer;
  if (!LOCAL_RANGES.has(range)) return true;
  return Object.values(interfaces).flat().some((i) => {
    if (!i?.cidr) return false;
    try {
      const [net, bits] = ipaddr.parseCIDR(i.cidr);
      return net.kind() === ip.kind() && ip.match(net, bits);
    } catch {
      return false;
    }
  });
}

/** Whether a TCP connection is from the local network (private, link-local, this computer): a carrier's NAT is not. */
const fromLocalNetwork = (address: string): boolean => {
  const range = addressOf(address)?.range();
  return range !== undefined && range !== 'carrierGradeNat' && LOCAL_RANGES.has(range);
};

/** What connections of this layer's own reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface ConnectionsContext {
  myKey(): string;
  key(): SecretPair;
  /** This workspace's tags on a connection with a device (asking.ts, Asker.tags). */
  tags(key: string): string[];
  shows(key: string): Promise<Shown | undefined>;
  mayAsk(key: string, shown: Shown | undefined): Promise<boolean>;
  closing(): boolean;
  links(): Map<string, PeerLink>;
  readonly identity: Identity;
  hints(): Hints;
  /** The node's swarm, once there is one (Hyperswarm bans whom its firewall refused). */
  swarm(): unknown;
  refuse(key: string): boolean;
  /** Out of the workspace since it was let in (node.ts, isOut). */
  isOut(key: string): boolean;
  /** Tests: whether this device can reach a device directly (NodeOptions.direct). */
  direct(key: string): boolean | undefined;
  /**
   * Whether a member's address for a device may be this computer's own (0977): where the node is told it may
   * (NodeOptions.dialThisComputer), or where this computer named that address itself (NodeOptions.ownHints).
   */
  mayDialThisComputer(key: string, address: string): boolean;
  /** A link for this workspace on a connection whose other end proved its key (node.ts, linkUp). */
  linkUp(conn: SwarmConnection, key: string, letGo: () => void, tag: string, before?: boolean): void;
  /** Joining: where each try is said for the join's report (0996). */
  report?(): JoinReport | undefined;
  log(m: string): void;
}

/** The workspaces taking connections over TCP in this process, by their device's key (taking): one key may have several (1040). */
const takers = new Map<string, Set<Connections>>();

export class Connections {
  /** On the local network: devices with a lower key heard of, to connect to if they do not (lanFound). */
  private readonly lanLater = new Map<string, NodeJS.Timeout>();
  /** Tunnels between two computers' devices over a link they have for another workspace (also): kept, as a direct link is (keepsOwn). */
  private readonly alsoStreams = new WeakSet<object>();
  /** Connections of this layer's own, and how each came: local network, TCP, a tunnel. */
  private readonly kinds = new WeakMap<object, Exclude<Via, 'internet'>>();
  /** Devices being connected to over TCP, or through a tunnel, now. */
  readonly ownDialling = new Set<string>();

  constructor(private readonly ctx: ConnectionsContext) {}

  /** How a connection of this layer's own came; undefined for one through the DHT. */
  kindOf(conn: object): Exclude<Via, 'internet'> | undefined {
    return this.kinds.get(conn);
  }

  /** Whether a connection is one of this layer's own. */
  isOwn(conn: object): boolean {
    return this.kinds.has(conn);
  }

  /** Whether a device has a link here that is not to be replaced by one through the DHT: on the local network, over TCP, or through a link between the two computers (also). */
  keepsOwn(key: string): boolean {
    const link = this.ctx.links().get(key);
    if (!link || link.closed) return false;
    const kind = this.kinds.get(link.conn);
    return kind === 'lan' || kind === 'tcp' || this.alsoStreams.has(link.conn);
  }

  /** Let Hyperswarm connect to a device again: it bans whomever the firewall refused while a link of this layer's own was open (0071). */
  unban(key: string): void {
    if (this.ctx.refuse(key)) return;
    const peers = (this.ctx.swarm() as { peers?: Map<string, { ban(v: boolean): void }> } | null)?.peers;
    peers?.get(key)?.ban(false);
  }

  /** A link to the device, not closed. */
  live(key: string): boolean {
    const link = this.ctx.links().get(key);
    return !!link && !link.closed;
  }

  /** A device of the workspace said where it is on the local network: connected to, if this one has the lower key and is not connected to it. */
  lanFound(key: string, host: string, port: number): void {
    const address = `${host.includes(':') ? `[${host}]` : host}:${port}`;
    if (this.ctx.myKey() < key) return void this.dialTcpTo(key, address, 'lan');
    // The other connects; if it has not in a few seconds (its firewall, say, refuses what it sends), this one does.
    if (this.lanLater.has(key) || this.live(key)) return;
    const t = setTimeout(() => {
      this.lanLater.delete(key);
      if (!this.live(key)) this.dialTcpTo(key, address, 'lan');
    }, LAN_FALLBACK_MS);
    t.unref();
    this.lanLater.set(key, t);
  }

  /**
   * Connect to a device over TCP (on the local network, or to a server), unless connected or connecting to it.
   * Whether it was dialled; `settled`, once it is connected or not.
   */
  dialTcpTo(key: string, address: string, kind: 'lan' | 'tcp' = 'tcp', settled?: () => void): boolean {
    const at = parseAddress(address);
    if (!at || this.ctx.closing() || key === this.ctx.myKey() || this.ctx.isOut(key) || this.live(key) || this.ownDialling.has(key) || this.ctx.direct(key) === false) return false;
    this.ownDialling.add(key);
    // Joining: the try said in the join's report (0996), as it ends.
    const ended = this.ctx.report?.()?.tried(kind === 'lan' ? 'local network' : 'TCP', `${address} (${key.slice(0, 8)}…)`);
    this.ownOpened(dialTcp(at.host, at.port, key, this.ctx.key()), kind, (ok, why) => {
      this.ownDialling.delete(key);
      ended?.(ok, ok ? '' : why);
      settled?.();
    });
    return true;
  }

  /** Members' servers this device knows take TCP (hints), for those not connected. */
  async dialKnown(): Promise<void> {
    for (const m of await this.ctx.identity.members()) for (const a of this.ctx.hints().tcp[m.key] ?? []) this.dialHint(m.key, a);
  }

  /**
   * Members' address hints dialled a few at a time, and at most so many in any minute (p-queue); and those waiting,
   * each once.
   */
  private readonly hints = new PQueue({ concurrency: HINTS_AT_ONCE, intervalCap: HINTS_A_MINUTE, interval: 60_000, strict: true });
  private readonly hintsWaiting = new Set<string>();
  /** Addresses passed over, said once each. */
  private readonly hintsRefused = new Set<string>();

  /**
   * Dial an address a member's word gave (its hello's servers, an invite link's): every device takes them, so one
   * member could have them all dial what it names (0243). Only where `mayDialHint` lets it (a name looked up first;
   * this computer's own address only where `mayDialThisComputer` says, 0977),
   * a few at a time, and at most so many a minute.
   */
  dialHint(key: string, address: string): void {
    const hint = `${key} ${address}`;
    if (this.ctx.closing() || this.hints.size >= HINTS_WAITING_MOST || this.hintsWaiting.has(hint)) return;
    this.hintsWaiting.add(hint);
    void this.hints.add(async () => {
      this.hintsWaiting.delete(hint);
      if (!this.ctx.closing()) await this.dialHintNow(key, address);
    }).catch(() => undefined);
  }

  private async dialHintNow(key: string, address: string): Promise<void> {
    const at = parseAddress(address);
    if (!at) return;
    const found = isIP(at.host) ? [at.host] : (await lookup(at.host, { all: true }).catch(() => [])).map((r) => r.address);
    const thisComputer = this.ctx.mayDialThisComputer(key, address);
    const ip = found.find((a) => mayDialHint(a, { thisComputer }));
    if (!ip) {
      const why = !found.length ? 'not found' : !thisComputer && found.some((a) => isThisComputer(a)) ? 'this computer\'s own address' : 'an address on a network this device is not on';
      if (!this.hintsRefused.has(address)) this.ctx.log(`peers: not dialling ${address}, said to reach ${key.slice(0, 8)}…: ${why}`);
      this.ctx.report?.()?.tried('TCP', `${address} (${key.slice(0, 8)}…)`)(false, `not dialled: ${why}`);
      this.hintsRefused.add(address);
      return;
    }
    await new Promise<void>((settled) => {
      if (!this.dialTcpTo(key, `${isIP(ip) === 6 ? `[${ip}]` : ip}:${at.port}`, 'tcp', settled)) settled();
    });
  }

  /**
   * A connection over TCP for this device's key. Several workspaces may be under the one key (1040): once the other
   * end has proved its key, the connection is the workspace's whose channel it opens (link.ts, linkTag), a link like
   * any other there, unless there is one.
   */
  tcpAccept(sock: Socket, settled: () => void): void {
    const kind = fromLocalNetwork(sock.remoteAddress ?? '') ? 'lan' : 'tcp';
    const stream = new NoiseSecretStream(false, sock, { keyPair: this.ctx.key(), keepAlive: 5000 });
    stream.on('error', () => undefined);
    stream.setTimeout(QUIET_MS);
    const mine = this.ctx.myKey();
    void stream.opened.then((ok) => {
      const key = stream.remotePublicKey?.toString('hex');
      if (!ok || !key) return void stream.destroy();
      (stream as unknown as { rawStream?: { setTimeout?(ms: number): void } }).rawStream?.setTimeout?.(0);
      // The workspaces under this key that take TCP connections now: each answers when the other end asks for it.
      const askers = () => [...(takers.get(mine) ?? [this])].map((c) => c.asker(stream, kind, settled));
      new Asking(stream as unknown as SwarmConnection, key, askers, () => stream.destroy(), () => askers()[0]).start([]);
    }, () => stream.destroy());
  }

  /** This workspace as a connection of its own asks it (asking.ts): it takes the link unless it has one that stays, and the listener is told once it is let in. */
  private readonly askers = new WeakMap<object, Asker>();
  private asker(stream: NoiseSecretStream, kind: Exclude<Via, 'internet'>, settled?: () => void): Asker {
    let a = this.askers.get(stream);
    if (!a) {
      a = {
        tags: (key) => this.ctx.tags(key),
        shows: (key) => this.ctx.shows(key),
        mayAsk: (key, shown) => this.ctx.mayAsk(key, shown),
        refuses: (key) => {
          const has = this.ctx.links().get(key);
          return (!!has && !has.closed && (has.conn as unknown) === stream) || this.ctx.refuse(key) || (this.live(key) && !this.replaces(key, stream, kind)) || (kind !== 'tunnel' && this.ctx.direct(key) === false);
        },
        closing: () => this.ctx.closing(),
        connected: (conn, tag, letGo, before) => {
          this.kinds.set(stream, kind);
          // Counted, by the listener, until it is let in (0121): said so at its hello (hello).
          if (settled) this.settles.set(stream, settled);
          this.ctx.linkUp(conn, conn.remotePublicKey.toString('hex'), letGo, tag, before);
        },
      };
      this.askers.set(stream, a);
    }
    return a;
  }

  /** Whether this workspace takes connections over TCP now (transport.ts): among those its key's connections may be for. */
  taking(on: boolean): void {
    const mine = this.ctx.myKey();
    const set = takers.get(mine) ?? new Set<Connections>();
    if (on) takers.set(mine, set.add(this));
    else if (set.delete(this) && !set.size) takers.delete(mine);
  }

  /** TCP connections not let in yet, and how to tell the listener they are (tcp.ts, 0121). */
  private readonly settles = new WeakMap<object, () => void>();

  /** A connection let in: the listener counts it no longer (0121). */
  settle(conn: object): void {
    this.settles.get(conn)?.();
    this.settles.delete(conn);
  }

  /**
   * A connection of this layer's own (local network, TCP, a tunnel): once the
   * other end has proved its key (`expect`, if known), a link like any other,
   * unless there is one.
   */
  ownOpened(stream: NoiseSecretStream, kind: Exclude<Via, 'internet'>, done: (ok: boolean, why: string) => void, expect?: string, also = false): void {
    // Its first error kept, to say why it did not open (a join's report, 0996): refused, timed out, closed.
    let error = '';
    stream.on('error', (e: Error & { code?: string }) => {
      error ||= e.code ?? e.message;
    });
    // Gone quiet (both ends send keepalives every 5 s): the other end is asleep or off the network, and the
    // link closes, rather than seeming open until TCP gives up many minutes later. The handshake too.
    stream.setTimeout(QUIET_MS);
    void stream.opened.then((ok) => {
      done(ok, error || 'closed before the first exchange ended');
      const key = stream.remotePublicKey?.toString('hex');
      if (!ok || !key || (expect && key !== expect) || this.ctx.closing()) return void stream.destroy();
      (stream as unknown as { rawStream?: { setTimeout?(ms: number): void } }).rawStream?.setTimeout?.(0);
      if (also) this.alsoStreams.add(stream);
      // This workspace asks for the device on it, and answers where the other end asks (a tunnel is opened at both ends).
      const a = this.asker(stream, kind);
      if (a.refuses(key)) return void stream.destroy();
      new Asking(stream as unknown as SwarmConnection, key, () => [a], () => stream.destroy(), () => a).start([a]);
    }, (e: Error) => {
      done(false, error || e.message);
      stream.destroy();
    });
  }

  /**
   * Whether a connection of this layer's own takes the place of the link a
   * device has (0071): when both dialled each other at once over the local
   * network or TCP, each end keeps the same one, the one the lower key started
   * (as Hyperswarm does), rather than each its own, which closes both.
   */
  private replaces(key: string, stream: NoiseSecretStream, kind: Exclude<Via, 'internet'>): boolean {
    const had = this.ctx.links().get(key)!.conn as unknown as { isInitiator?: boolean };
    const hadKind = this.kinds.get(had);
    if (kind === 'tunnel' || !hadKind || hadKind === 'tunnel') return false;
    const lowerStarted = (c: { isInitiator?: boolean }) => !!c.isInitiator === this.ctx.myKey() < key;
    return lowerStarted(stream as unknown as { isInitiator?: boolean }) && !lowerStarted(had);
  }

  /** The node is closing: no device dialled later on the local network. */
  close(): void {
    for (const t of this.lanLater.values()) clearTimeout(t);
    this.hints.clear();
    this.hintsWaiting.clear();
  }
}
