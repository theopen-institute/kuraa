// What a pairing or a join that failed saw of the network (0836, 0921): said under its plain sentence, as the lines after
// its first, which the app shows behind Details and the log keeps whole. Two computers on one network that could not reach each
// other otherwise leave nothing to go on: whether the offer was found, what each try to reach it ran into, and how
// this computer stands on the network (its public address, its router, its addresses on the local network).
import { networkInterfaces } from 'node:os';
import type HyperDHT from 'hyperdht';
import type { JoinReport } from './joinReport.js';

/** HyperDHT's reasons a connection was not made, in plain words. */
const SAID: Record<string, string> = {
  PEER_NOT_FOUND: 'nothing answers there any more: the code was closed on that computer, or it went offline',
  PEER_CONNECTION_FAILED: 'no connection could be made to it',
  HOLEPUNCH_PROBE_TIMEOUT: 'nothing came back from it: a firewall, a VPN, or Kuraa’s Local Network permission turned off (on a Mac: System Settings › Privacy & Security › Local Network) may be in the way, on either computer',
  HOLEPUNCH_ABORTED: 'trying to connect directly was given up: a firewall or a VPN may be in the way, on either computer',
  HOLEPUNCH_DOUBLE_RANDOMIZED_NATS: 'both routers change the port for each connection, so no direct connection gets through',
  CANNOT_HOLEPUNCH: 'its router lets no direct connection through',
  REMOTE_NOT_HOLEPUNCHABLE: 'its router lets no direct connection through',
  REMOTE_NOT_HOLEPUNCHING: 'it did not try to connect back',
  REMOTE_ABORTED: 'it gave up the connection',
  HANDSHAKE_UNFINISHED: 'it did not finish the first exchange',
  HANDSHAKE_INVALID: 'its first exchange could not be read',
  SERVER_INCOMPATIBLE: 'it runs a version of the network this computer cannot talk to',
  SERVER_ERROR: 'it answered with an error',
  RELAY_ABORTED: 'the computer relaying between the two gave up',
  SUSPENDED: 'this computer’s network was paused (asleep, or offline)',
  NODE_DESTROYED: 'this computer stopped looking',
};

/** One try to reach an offer or a device: its key (short), and why it failed, if it did. */
export interface Try { key: string; why: string | null; opened: boolean }

/** Tries kept at the most: a join dials for minutes, and only what they ran into matters. */
const MAX_TRIES = 64;

/**
 * `dht`, its connections watched: each try to reach an offer kept with why it failed, which Hyperswarm keeps to itself
 * (it only counts them). The same node, its every other use passed through.
 */
export function watchedConnects(dht: HyperDHT, tries: Try[] = [], report?: JoinReport): { dht: HyperDHT; tries: Try[] } {
  const watched = new Proxy(dht, {
    get(t, prop) {
      if (prop !== 'connect') return Reflect.get(t, prop) as unknown;
      return (publicKey: Buffer, opts?: Parameters<HyperDHT['connect']>[1]) => {
        const socket = t.connect(publicKey, opts);
        watchTry(tries, report, publicKey, opts, socket);
        return socket;
      };
    },
  });
  return { dht: watched, tries };
}

/** One try to reach a device through the DHT kept (watchedConnects; a device's swarm tells each as it is made: deviceSwarm.ts). */
export function watchTry(tries: Try[], report: JoinReport | undefined, publicKey: Buffer, opts: unknown, made: unknown): void {
  const socket = made as { on(e: string, fn: (...a: never[]) => void): unknown };
  const at: Try = { key: Buffer.isBuffer(publicKey) ? publicKey.toString('hex').slice(0, 8) : String(publicKey).slice(0, 8), why: null, opened: false };
  tries.push(at);
  if (tries.length > MAX_TRIES) tries.splice(0, tries.length - MAX_TRIES);
  // A join's report (0996): the try, with the relay Hyperswarm gave it to fall back on, if any, and how it ended.
  const relay = (opts as { relayThrough?: unknown } | undefined)?.relayThrough;
  const ended = report?.tried('DHT', `${at.key}…${Buffer.isBuffer(relay) ? `, relay ${relay.toString('hex').slice(0, 8)}… at hand` : ''}`);
  socket.on('open', () => {
    at.opened = true;
    const raw = (socket as unknown as { rawStream?: { remoteHost?: string; remotePort?: number } }).rawStream;
    ended?.(true, raw?.remoteHost ? `at ${raw.remoteHost}:${raw.remotePort}` : '');
  });
  socket.on('error', (e: Error & { code?: unknown }) => {
    at.why ??= typeof e.code === 'string' ? e.code : e.message || 'an error';
    ended?.(false, whyOf(at.why));
  });
  socket.on('close', () => ended?.(false, whyOf(at.why)));
}

/** A failed try's reason as said: in plain words where known, with HyperDHT's own code. */
const whyOf = (why: string | null) => (why === null ? 'it closed without saying why' : SAID[why] ? `${SAID[why]} (${why})` : why);

/** The tries to reach an offer (or, `what`, a device), each with why it failed: by key, as one may be tried more than once. */
export function triesLines(tries: Try[], what = 'The offer from'): string[] {
  const byKey = new Map<string, Try[]>();
  for (const t of tries) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);
  const lines: string[] = [];
  for (const [key, all] of byKey) {
    const failed = all.filter((t) => !t.opened);
    const reasons = [...new Set(failed.map((t) => whyOf(t.why)))];
    lines.push(`${what} ${key}…: tried ${all.length === 1 ? 'once' : `${all.length} times`}${failed.length < all.length ? `, reached ${all.length - failed.length === 1 ? 'once' : `${all.length - failed.length} times`}` : ''}${reasons.length ? `; ${reasons.join('; ')}` : ''}`);
  }
  return lines;
}

/** This computer's addresses on its local networks (IPv4, not its own loopback), by network interface. */
function localAddresses(): string[] {
  try {
    return Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => `${a.address} (${name})`));
  } catch {
    return [];
  }
}

/** How this computer stands on the network, as its DHT node sees it and its interfaces say. */
export function hereLines(dht: HyperDHT): string[] {
  const lines: string[] = [];
  if (!dht.online) lines.push('This computer: offline, as far as the network can tell');
  const where = dht.host ? `seen from the internet as ${dht.host}${dht.port ? `:${dht.port}` : ''}` : 'its address on the internet not known yet';
  const router = dht.firewalled ? 'behind a router or firewall' : 'reachable directly';
  const port = dht.randomized ? '; its router changes the port for each connection, so others reach it only with help' : '';
  lines.push(`This computer: ${where}, ${router}${port}`);
  const lan = localAddresses();
  lines.push(lan.length ? `This computer on its local network: ${lan.join(', ')}` : 'This computer: on no local network');
  return lines;
}

/** HyperDHT's reasons that come only once the other computer has answered (through another): it is on, and no direct connection got through. */
const ANSWERED = new Set(['HOLEPUNCH_PROBE_TIMEOUT', 'HOLEPUNCH_ABORTED', 'HOLEPUNCH_DOUBLE_RANDOMIZED_NATS', 'CANNOT_HOLEPUNCH', 'REMOTE_NOT_HOLEPUNCHABLE', 'REMOTE_NOT_HOLEPUNCHING']);

/** Told where a try to reach a device found it on, and no connection got through to it (1157). */
export function whenNotReached(made: unknown, told: () => void): void {
  const socket = made as { on(e: 'error', fn: (e: Error & { code?: unknown }) => void): unknown };
  socket.on('error', (e) => {
    if (typeof e.code === 'string' && ANSWERED.has(e.code)) told();
  });
}

/** HyperDHT's reasons that mean the other computer was found, but no connection got through to it. */
const FOUND_NOT_REACHED = new Set(['PEER_CONNECTION_FAILED', 'HOLEPUNCH_PROBE_TIMEOUT', 'HOLEPUNCH_ABORTED', 'HOLEPUNCH_DOUBLE_RANDOMIZED_NATS', 'CANNOT_HOLEPUNCH', 'REMOTE_NOT_HOLEPUNCHABLE', 'REMOTE_NOT_HOLEPUNCHING', 'RELAY_ABORTED']);

/**
 * Why a join reached no device of the workspace, in a sentence for the person (0921): the network the sim found said
 * as the cause where it is one, not the link. `network` is this computer's (network.ts: hard, a router that changes its
 * port for each connection; unreachable, the DHT not reached at all); `throughServer`, whether the link names a server
 * or a relay to go through; `maker`, the key of the device that made the link: reached, and saying nothing, it does not
 * take the link (1135: a device does not answer one that is used or ended, 1040), whatever other tries met.
 */
export function unreached(tries: readonly Try[], network: string, throughServer: boolean, maker?: string): string {
  if (maker && tries.some((t) => t.opened && t.key === maker.slice(0, 8))) {
    return 'Could not join. The sender’s device did not take this link. It may be used or expired. Ask for a new one.';
  }
  if (network === 'unreachable') {
    return `Could not join. This network blocks Kuraa${throughServer ? ', and the workspace’s server did not answer' : ''}. Try another network, such as a home Wi-Fi or a phone’s.`;
  }
  const failed = tries.filter((t) => !t.opened && t.why && FOUND_NOT_REACHED.has(t.why));
  if (failed.length) {
    if (failed.some((t) => t.why === 'HOLEPUNCH_DOUBLE_RANDOMIZED_NATS') || network === 'hard') {
      return `Could not join. This network and theirs allow no direct connection. Try another network${throughServer ? '' : ', or ask them to add a server to the workspace'}.`;
    }
    return 'Could not join. A firewall or a VPN may be in the way. Turn any VPN off, or try another network.';
  }
  return 'Could not join. No device was online to let you in. Try again when the sender has Kuraa open, or ask for a new link.';
}
