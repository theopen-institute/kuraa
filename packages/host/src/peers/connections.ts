// Connections of this layer's own (0053, 0071, 0121): on the local network and over TCP (dialled, or taken by the
// listener), and tunnels once open (tunnels.ts): each a link like any other once the other end has proved its key,
// not replaced by one through the DHT, and gone once quiet. Part of a workspace's node (node.ts), which listens
// (startTcp) and reaches what is here through Connections; this reaches the node through ConnectionsContext.
import { lookup } from 'node:dns/promises';
import { isIP, type Socket } from 'node:net';
import { networkInterfaces } from 'node:os';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import type { SwarmConnection } from 'hyperswarm';
import type { KeyPair } from '../keys.js';
import type { Identity } from './identity.js';
import type { Hints } from './hints.js';
import type { PeerLink } from './link.js';
import { dialTcp, parseAddress } from './tcp.js';

/** How a device is connected here: on the local network, over TCP to a public address, through another device, or by the DHT. */
export type Via = 'lan' | 'tcp' | 'tunnel' | 'internet';

/** On the local network, how long the device with the higher key waits for the lower to connect before it does (0071: the lower one's firewall may refuse). */
const LAN_FALLBACK_MS = 5_000;

/** How long a connection of this layer's own (local network, TCP, tunnel) may stay quiet before it counts as gone: three keepalives. */
export const QUIET_MS = 15_000;

/** Addresses on a local network (private, link-local, this computer): a TCP connection from one is on the local network. */
const LOCAL_ADDRESS = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.|::1$|f[cd][0-9a-f]{2}:|fe80:|::ffff:(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.))/i;

/** Members' address hints (0243): dialled a few at a time, and at most so many a minute; past so many waiting, passed over. */
const HINTS_AT_ONCE = 3;
const HINTS_A_MINUTE = 20;
const HINTS_WAITING_MOST = 64;

/** An IPv4 address as a number; null if it is not one. */
function ipv4(a: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.some((p) => p > 255) ? null : parts.reduce((n, p) => n * 256 + p, 0);
}

/** An IPv6 address as a number; null if it is not one. */
function ipv6(a: string): bigint | null {
  if (isIP(a) !== 6) return null;
  let text = a.toLowerCase().replace(/%.*$/, '');
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail) {
    const v4 = ipv4(tail[1]!)!;
    text = text.slice(0, -tail[1]!.length) + `${(v4 >>> 16).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const [head, rest] = text.split('::') as [string, string | undefined];
  const left = head ? head.split(':') : [];
  const right = rest ? rest.split(':') : [];
  const groups = rest === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  return groups.reduce((n, g) => (n << 16n) + BigInt(parseInt(g || '0', 16)), 0n);
}

const inV4 = (a: number, net: string, bits: number) => bits === 0 || a >>> (32 - bits) === ipv4(net)! >>> (32 - bits);
const inV6 = (a: bigint, net: string, bits: number) => a >> BigInt(128 - bits) === ipv6(net)! >> BigInt(128 - bits);

/**
 * Whether a device may dial an address a member's word gave (0243): any public address; one in a private or local
 * range (10/8, 172.16/12, 192.168/16, 100.64/10, 169.254/16, 127/8, fc00::/7, fe80::/10, ::1) only where this device
 * is on that network (an interface of its own is in it); never an address no one is at (0/8, multicast, reserved).
 * `interfaces`: this computer's (tests give others).
 */
export function mayDialHint(address: string, interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces()): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  const v4 = ipv4(mapped ? mapped[1]! : address);
  const ours = Object.values(interfaces).flat().filter((i): i is NonNullable<typeof i> => !!i?.cidr);
  if (v4 !== null) {
    if (inV4(v4, '0.0.0.0', 8) || inV4(v4, '224.0.0.0', 4) || inV4(v4, '240.0.0.0', 4)) return false;
    const local = [['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['100.64.0.0', 10], ['169.254.0.0', 16], ['127.0.0.0', 8]] as const;
    if (!local.some(([net, bits]) => inV4(v4, net, bits))) return true;
    return ours.some((i) => i.family === 'IPv4' && inV4(v4, i.address, Number(i.cidr!.split('/')[1])));
  }
  const v6 = ipv6(address);
  if (v6 === null) return false;
  if (v6 === 0n || inV6(v6, 'ff00::', 8)) return false;
  if (!(v6 === 1n || inV6(v6, 'fc00::', 7) || inV6(v6, 'fe80::', 10))) return true;
  return ours.some((i) => i.family === 'IPv6' && inV6(v6, i.address, Number(i.cidr!.split('/')[1])));
}

/** What connections of this layer's own reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface ConnectionsContext {
  myKey(): string;
  key(): KeyPair;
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
  /** A connection whose other end proved its key: a link (node.ts, connected). */
  connected(conn: SwarmConnection): void;
  log(m: string): void;
}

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
    (this.ctx.swarm() as { peers?: Map<string, { ban(v: boolean): void }> } | null)?.peers?.get(key)?.ban(false);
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
    this.ownOpened(dialTcp(at.host, at.port, key, this.ctx.key()), kind, () => {
      this.ownDialling.delete(key);
      settled?.();
    });
    return true;
  }

  /** Members' servers this device knows take TCP (hints), for those not connected. */
  async dialKnown(): Promise<void> {
    for (const m of await this.ctx.identity.members()) for (const a of this.ctx.hints().tcp[m.key] ?? []) this.dialHint(m.key, a);
  }

  /** Members' address hints waiting to be dialled, those dialling, and when each of the last minute's began. */
  private readonly hintsWaiting: { key: string; address: string }[] = [];
  private hintsDialling = 0;
  private hintsBegun: number[] = [];
  private hintsLater: NodeJS.Timeout | undefined;
  /** Addresses passed over, said once each. */
  private readonly hintsRefused = new Set<string>();

  /**
   * Dial an address a member's word gave (its hello's servers, an invite link's): every device takes them, so one
   * member could have them all dial what it names (0243). Only where `mayDialHint` lets it (a name looked up first),
   * a few at a time, and at most so many a minute.
   */
  dialHint(key: string, address: string): void {
    if (this.ctx.closing() || this.hintsWaiting.length >= HINTS_WAITING_MOST || this.hintsWaiting.some((h) => h.key === key && h.address === address)) return;
    this.hintsWaiting.push({ key, address });
    this.dialHints();
  }

  private dialHints(): void {
    if (this.ctx.closing()) {
      this.hintsWaiting.length = 0;
      return;
    }
    const now = Date.now();
    this.hintsBegun = this.hintsBegun.filter((t) => now - t < 60_000);
    while (this.hintsDialling < HINTS_AT_ONCE && this.hintsWaiting.length && this.hintsBegun.length < HINTS_A_MINUTE) {
      const h = this.hintsWaiting.shift()!;
      this.hintsBegun.push(now);
      this.hintsDialling++;
      void this.dialHintNow(h.key, h.address).catch(() => undefined).finally(() => {
        this.hintsDialling--;
        this.dialHints();
      });
    }
    if (this.hintsWaiting.length && this.hintsBegun.length >= HINTS_A_MINUTE && !this.hintsLater) {
      this.hintsLater = setTimeout(() => {
        this.hintsLater = undefined;
        this.dialHints();
      }, 60_000 - (now - this.hintsBegun[0]!));
      this.hintsLater.unref();
    }
  }

  private async dialHintNow(key: string, address: string): Promise<void> {
    const at = parseAddress(address);
    if (!at) return;
    const found = isIP(at.host) ? [at.host] : (await lookup(at.host, { all: true }).catch(() => [])).map((r) => r.address);
    const ip = found.find((a) => mayDialHint(a));
    if (!ip) {
      if (!this.hintsRefused.has(address)) this.ctx.log(`peers: not dialling ${address}, said to reach ${key.slice(0, 8)}…: ${found.length ? 'an address on a network this device is not on' : 'not found'}`);
      this.hintsRefused.add(address);
      return;
    }
    await new Promise<void>((settled) => {
      if (!this.dialTcpTo(key, `${isIP(ip) === 6 ? `[${ip}]` : ip}:${at.port}`, 'tcp', settled)) settled();
    });
  }

  tcpAccept(sock: Socket, settled: () => void): void {
    const kind = LOCAL_ADDRESS.test(sock.remoteAddress ?? '') ? 'lan' : 'tcp';
    const stream = new NoiseSecretStream(false, sock, { keyPair: this.ctx.key(), keepAlive: 5000 });
    // Counted, by the listener, until it is let in (0121): said so at its hello (hello).
    this.settles.set(stream, settled);
    stream.once('close', () => this.settles.delete(stream));
    this.ownOpened(stream, kind, () => undefined);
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
  ownOpened(stream: NoiseSecretStream, kind: Exclude<Via, 'internet'>, done: () => void, expect?: string, also = false): void {
    stream.on('error', () => undefined);
    // Gone quiet (both ends send keepalives every 5 s): the other end is asleep or off the network, and the
    // link closes, rather than seeming open until TCP gives up many minutes later. The handshake too.
    stream.setTimeout(QUIET_MS);
    void stream.opened.then((ok) => {
      done();
      const key = stream.remotePublicKey?.toString('hex');
      if (!ok || !key || (expect && key !== expect) || this.ctx.closing() || this.ctx.refuse(key) || (this.live(key) && !this.replaces(key, stream, kind)) || (kind !== 'tunnel' && this.ctx.direct(key) === false)) return void stream.destroy();
      (stream as unknown as { rawStream?: { setTimeout?(ms: number): void } }).rawStream?.setTimeout?.(0);
      this.kinds.set(stream, kind);
      if (also) this.alsoStreams.add(stream);
      this.ctx.connected(stream as unknown as SwarmConnection);
    }, () => {
      done();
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
  }
}
