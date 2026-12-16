// What a pairing that failed saw of the network (0836): said under its plain sentence, as the lines after its first,
// which the app shows behind Details and the log keeps whole. Two computers on one network that could not reach each
// other otherwise leave nothing to go on: whether the offer was found, what each try to reach it ran into, and how
// this computer stands on the network (its public address, its router, its addresses on the local network).
import { networkInterfaces } from 'node:os';
import type HyperDHT from 'hyperdht';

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

/** One try to reach an offer: the offer's key (short), and why it failed, if it did. */
interface Try { key: string; why: string | null; opened: boolean }

/**
 * `dht`, its connections watched: each try to reach an offer kept with why it failed, which Hyperswarm keeps to itself
 * (it only counts them). The same node, its every other use passed through.
 */
export function watchedConnects(dht: HyperDHT): { dht: HyperDHT; tries: Try[] } {
  const tries: Try[] = [];
  const watched = new Proxy(dht, {
    get(t, prop) {
      if (prop !== 'connect') return Reflect.get(t, prop) as unknown;
      return (publicKey: Buffer, opts?: Parameters<HyperDHT['connect']>[1]) => {
        const socket = t.connect(publicKey, opts);
        const at: Try = { key: Buffer.isBuffer(publicKey) ? publicKey.toString('hex').slice(0, 8) : String(publicKey).slice(0, 8), why: null, opened: false };
        tries.push(at);
        socket.on('open', () => (at.opened = true));
        socket.on('error', (e: Error & { code?: unknown }) => {
          at.why ??= typeof e.code === 'string' ? e.code : e.message || 'an error';
        });
        return socket;
      };
    },
  });
  return { dht: watched, tries };
}

/** A failed try's reason as said: in plain words where known, with HyperDHT's own code. */
const whyOf = (why: string | null) => (why === null ? 'it closed without saying why' : SAID[why] ? `${SAID[why]} (${why})` : why);

/** The tries to reach an offer, each with why it failed: by offer, as the same offer may have been tried more than once. */
export function triesLines(tries: Try[]): string[] {
  const byKey = new Map<string, Try[]>();
  for (const t of tries) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);
  const lines: string[] = [];
  for (const [key, all] of byKey) {
    const failed = all.filter((t) => !t.opened);
    const reasons = [...new Set(failed.map((t) => whyOf(t.why)))];
    lines.push(`The offer from ${key}…: tried ${all.length === 1 ? 'once' : `${all.length} times`}${failed.length < all.length ? `, reached ${all.length - failed.length === 1 ? 'once' : `${all.length - failed.length} times`}` : ''}${reasons.length ? `; ${reasons.join('; ')}` : ''}`);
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
