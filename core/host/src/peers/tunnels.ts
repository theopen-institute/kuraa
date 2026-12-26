// Tunnels: another device's connection, carried on a link (link.ts, 0053, 0071, 0099): through a device connected
// to both when two cannot reach each other directly, and between two computers' devices of another workspace over
// the one link they have (also). End to end, the two run Noise inside: the device in between reads nothing. Part of
// a workspace's node (node.ts), which it reaches through TunnelsContext; this computer's nodes find each other's
// tunnels here.
import { keyedHashing } from '../base/crypto.js';
import { pipeline, type Duplex } from 'node:stream';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import type { SecretPair } from '../base/keys.js';
import type { WorkspaceIdentity } from './config.js';
import type { Identity } from './identity.js';
import type { PeerLink, TunnelAsk } from './link.js';
import { lanKeyFor } from './topics.js';

/** How many of a computer's other workspaces it says it is in, at most (0053, 0099: a server holds many). */
const MAX_ALSO = 1024;

/** The most tunnels a device passes on for one other device at once. */
const MAX_PASSED_ON = 16;

/** Two buffers of the same length, xored. */
function xor(a: Buffer, b: Buffer): Buffer {
  const out = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i]! ^ b[i % b.length]!;
  return out;
}

/**
 * This computer's devices: every workspace's node in this process, by key, for
 * each computer (tests run several in one process). A tunnel for one of them
 * ends here; and over one link to another computer, the others find the
 * workspaces they share with it (also).
 */
const computers = new Map<string, Set<Tunnels>>();
const localNodes = (computer: string) => computers.get(computer) ?? computers.set(computer, new Set()).get(computer)!;

/** What tunnels reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface TunnelsContext {
  /** Which computer the node is on (tests run several in one process). */
  computer(): string;
  myKey(): string;
  key(): SecretPair;
  /** The node's workspace, once it has started. */
  ws(): WorkspaceIdentity | undefined;
  closing(): boolean;
  links(): Map<string, PeerLink>;
  readonly identity: Identity;
  /** Out of the workspace since it was let in (node.ts, isOut). */
  isOut(key: string): boolean;
  refuse(key: string): boolean;
  /** A link to the device, not closed. */
  live(key: string): boolean;
  /** Devices being connected to over TCP, or through a tunnel, now. */
  ownDialling(): Set<string>;
  /** A connection of the node's own, once the other end has proved its key: a link like any other (node.ts, ownOpened). */
  ownOpened(stream: NoiseSecretStream, kind: 'tunnel', done: () => void, expect?: string, also?: boolean): void;
}

export class Tunnels {
  /** Tunnels this device passes on now, for each device that asked. */
  private readonly passing = new Map<string, number>();
  /** Links this device has answered an `also` on, so the device there connects (heardAlso). */
  private readonly alsoAnswered = new WeakSet<PeerLink>();

  constructor(private readonly ctx: TunnelsContext) {}

  /** This node, among this computer's (it has started): tunnels for it end here. */
  register(): void {
    localNodes(this.ctx.computer()).add(this);
  }

  /** This node no longer among this computer's (it is closing), unless another took its place. */
  unregister(): void {
    localNodes(this.ctx.computer()).delete(this);
  }

  /** The other workspaces of this computer that devices connected here share with it: over the same links. */
  sayAlsoToOthers(): void {
    for (const other of localNodes(this.ctx.computer())) if (other !== this) for (const l of other.ctx.links().values()) if (l.accepted) other.sayAlso(l);
  }

  /**
   * Go through `via` to a device: `via` passes the bytes on to it (it is
   * connected to both), or, for another workspace of the computer at the other
   * end, takes them itself. End to end, the two run Noise inside: `via` reads
   * nothing. A connection made directly later takes its place (connected).
   */
  tunnelTo(key: string, via: PeerLink, also = false): void {
    if (this.ctx.closing() || key === this.ctx.myKey() || this.ctx.isOut(key) || this.ctx.live(key) || this.ctx.ownDialling().has(key) || via.closed) return;
    this.ctx.ownDialling().add(key);
    // For another workspace of the two computers: said which, as only a device that knows its secret can tell (sayAlso).
    const code = also ? this.alsoCode(key, this.ctx.myKey()) : null;
    const raw = via.openTunnel({ to: key, from: this.ctx.myKey(), ...(also ? { also: true } : {}), ...(code ? { code } : {}) });
    const stream = new NoiseSecretStream(true, raw, { keyPair: this.ctx.key(), remotePublicKey: Buffer.from(key, 'hex'), keepAlive: 5000 });
    this.ctx.ownOpened(stream, 'tunnel', () => this.ctx.ownDialling().delete(key), key, also);
  }

  /**
   * A tunnel asked for on a link to this device: for a device of this computer
   * (this workspace's or another's), taken here; for one this device is
   * connected to in this workspace, passed on, for a member of it.
   */
  tunnelAsked(link: PeerLink, ask: TunnelAsk, stream: Duplex): void {
    // Nor for, nor to, a device out since it was let in (isOut), while it is let go of.
    if (!link.accepted || this.ctx.closing() || this.ctx.isOut(link.key) || this.ctx.isOut(ask.to)) return void stream.destroy();
    // This computer's device under that key: this workspace's, where it has one (several workspaces may be under one
    // key, 1040); else another workspace's, the one the ask's code names where it names one (sayAlso).
    const under = [...localNodes(this.ctx.computer())].filter((n) => n.ctx.myKey() === ask.to && !n.ctx.closing());
    const here = under.find((n) => n.ctx.ws()?.id === this.ctx.ws()!.id) ?? (ask.code ? under.find((n) => n.alsoCode(ask.to, ask.from) === ask.code) : under[0]);
    if (here) {
      if (here.ctx.ws()?.id === this.ctx.ws()!.id) return here.tunnelArrived(ask.from, stream, !!ask.also);
      // Another workspace's device on this computer (one link per pair of computers): only for a device that is in
      // that workspace, as its own records say. Else any device let in here would reach every workspace's (0099).
      void here.ctx.identity.members().then(
        (ms) => (ms.some((m) => m.key === ask.from) ? here.tunnelArrived(ask.from, stream, !!ask.also) : stream.destroy()),
        () => stream.destroy(),
      );
      return;
    }
    const next = this.ctx.links().get(ask.to);
    const passing = this.passing.get(link.key) ?? 0;
    if (ask.from !== link.key || link.hello?.workspace !== this.ctx.ws()!.id || !next?.accepted || next.hello?.workspace !== this.ctx.ws()!.id || passing >= MAX_PASSED_ON) return void stream.destroy();
    this.passing.set(link.key, passing + 1);
    const onward = next.openTunnel({ to: ask.to, from: ask.from });
    // Counted until both ways are done (one way ending first is a half close: bytes still go the other).
    let open = 2;
    const end = () => {
      if (--open) return;
      const left = (this.passing.get(link.key) ?? 1) - 1;
      if (left > 0) this.passing.set(link.key, left);
      else this.passing.delete(link.key);
    };
    pipeline(stream, onward, end);
    pipeline(onward, stream, end);
  }

  /** This workspace's code between two devices, for a tunnel asked on another workspace's link: from its secret, none without. */
  alsoCode(to: string, from: string): string | null {
    const secret = this.ctx.ws()?.secret;
    return secret ? keyedHashing('sha256', lanKeyFor(secret)).update(`kuraa also tunnel\0${to}\0${from}`).digest('hex').slice(0, 32) : null;
  }

  /** A tunnel from another device has reached this one: a link like any other, once it proves it is `from`. */
  tunnelArrived(from: string, stream: Duplex, also = false): void {
    if (this.ctx.closing() || this.ctx.refuse(from) || this.ctx.live(from)) return void stream.destroy();
    this.ctx.ownOpened(new NoiseSecretStream(false, stream, { keyPair: this.ctx.key(), keepAlive: 5000 }), 'tunnel', () => undefined, from, also);
  }

  /**
   * Tell a device connected here which of this computer's other workspaces this
   * computer is in (also), so that if its computer is in one too, the two
   * connect for it over this link instead of finding each other anew. Each is
   * told as a code from that workspace's secret: only a device that knows it
   * can tell which, and learn this computer's device in it.
   */
  sayAlso(link: PeerLink): void {
    const entries = [];
    for (const n of localNodes(this.ctx.computer())) {
      if (n === this || !n.ctx.ws()?.secret) continue;
      const k = lanKeyFor(n.ctx.ws()!.secret);
      const pad = keyedHashing('sha256', k).update(`kuraa also key\0${this.ctx.myKey()}\0${link.key}`).digest();
      entries.push({ t: keyedHashing('sha256', k).update(`kuraa also\0${this.ctx.myKey()}\0${link.key}`).digest('hex').slice(0, 32), k: xor(Buffer.from(n.ctx.myKey(), 'hex'), pad).toString('hex') });
    }
    if (entries.length) link.send({ type: 'also', entries: entries.slice(0, MAX_ALSO) });
  }

  /** A device said which other workspaces its computer is in: for each this computer is in too, the lower key connects, through this link. */
  heardAlso(link: PeerLink, entries: { t: string; k: string }[]): void {
    const said = new Map<string, string>();
    for (const e of entries.slice(0, MAX_ALSO)) said.set(e.t, e.k);
    for (const n of localNodes(this.ctx.computer())) {
      if (n === this || !n.ctx.ws()?.secret || n.ctx.closing()) continue;
      const k = lanKeyFor(n.ctx.ws()!.secret);
      const enc = said.get(keyedHashing('sha256', k).update(`kuraa also\0${link.key}\0${this.ctx.myKey()}`).digest('hex').slice(0, 32));
      if (!enc) continue;
      const pad = keyedHashing('sha256', k).update(`kuraa also key\0${link.key}\0${this.ctx.myKey()}`).digest();
      const theirs = xor(Buffer.from(enc, 'hex'), pad).toString('hex');
      if (theirs === n.ctx.myKey() || n.ctx.live(theirs)) continue;
      if (n.ctx.myKey() < theirs) n.tunnelTo(theirs, link, true);
      // The other connects: it hears of this computer's workspaces in turn (once a link).
      else if (!this.alsoAnswered.has(link)) {
        this.alsoAnswered.add(link);
        this.sayAlso(link);
      }
    }
  }
}
