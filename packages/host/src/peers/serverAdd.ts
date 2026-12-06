// Your servers (decision 0442): a server paired with you once, by pairing words, takes an invite link for a server
// from any computer of yours, with nothing typed on it.
//
// - The line the words carry, `kuraa-server:…` (serverLine.ts): the server's name and key, the DHT key it listens on
//   for this, and a pairing (an id, and a secret made for it).
// - The server listens on the DHT under a key pair made from its signing key (the same at each start, nothing kept);
//   a computer connects to it by that key (HyperDHT's connect: Noise, so only the server answers as it, and no one
//   else reads what is said).
// - One message each way, JSON on a Protomux channel: `add` (the pairing, and the link) answered `joining` or
//   `refused`; `unpair` answered `unpaired` or `refused`.
import c from 'compact-encoding';
import HyperDHT, { type KeyPair, type NoiseSocket } from 'hyperdht';
import Protomux from 'protomux';
import { hkdf } from '../crypto.js';
import { bootstrapNode, useDht } from './dht.js';
import { PAIR_ID, SECRET } from './serverLine.js';

export { checkLine, newPairing, readServerLine, serverLine, type ServerLine } from './serverLine.js';

export const SERVER_ADD_PROTOCOL = 'kuraa-server-add/1';
/** How long one exchange may take once asked. */
const EXCHANGE_MS = 20_000;
/** Requests a server answers from one address in a minute. */
const PER_MINUTE = 10;

/** The key pair a server listens on for links: made from its signing key's secret, the same at each start. */
export function addKeyPair(signingSecret: Uint8Array): KeyPair {
  return HyperDHT.keyPair(hkdf('sha256', signingSecret, SERVER_ADD_PROTOCOL, 'listen/1', 32));
}

/** A request, as a computer of yours sends it. */
export type AddRequest =
  | { t: 'add'; pair: string; secret: string; link: string; by: string }
  | { t: 'unpair'; pair: string; secret: string };

/** The server's answer. */
export type AddAnswer =
  | { t: 'joining' }
  | { t: 'unpaired' }
  | { t: 'refused'; message: string };

function channelOn(socket: NoiseSocket, onmessage: (m: unknown) => void, onclose: () => void) {
  const mux = Protomux.from(socket);
  const channel = mux.createChannel({ protocol: SERVER_ADD_PROTOCOL, onclose })!;
  const message = channel.addMessage({ encoding: c.json, onmessage });
  channel.open();
  return { send: (m: unknown) => message.send(m) };
}

/** A request as received, or null where it is not one. */
function requestOf(m: unknown): AddRequest | null {
  if (!m || typeof m !== 'object') return null;
  const r = m as Record<string, unknown>;
  if (typeof r.pair !== 'string' || !PAIR_ID.test(r.pair) || typeof r.secret !== 'string' || !SECRET.test(r.secret)) return null;
  if (r.t === 'add' && typeof r.link === 'string' && r.link.length <= 64 * 1024) return { t: 'add', pair: r.pair, secret: r.secret, link: r.link, by: typeof r.by === 'string' ? r.by.slice(0, 200) : '' };
  if (r.t === 'unpair') return { t: 'unpair', pair: r.pair, secret: r.secret };
  return null;
}

export interface ListenOptions {
  /** DHT bootstrap servers (none: the public network), as the server's devices use. */
  bootstrap?: unknown[];
  keyPair: KeyPair;
  /** What to answer a request. */
  answer: (r: AddRequest) => Promise<AddAnswer>;
  log?: (m: string) => void;
}

/** A server's side: listening for requests under its key pair, until closed. */
export async function listenForAdds(o: ListenOptions): Promise<{ close(): Promise<void> }> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  const asked = new Map<string, { count: number; since: number }>();
  const sockets = new Set<NoiseSocket>();
  const server = dht.createServer(undefined, (socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => sockets.delete(socket));
    const giveUp = setTimeout(() => socket.destroy(), EXCHANGE_MS);
    giveUp.unref?.();
    let answered = false;
    const ch = channelOn(socket, (m) => void (async () => {
      if (answered) return void socket.destroy();
      answered = true;
      const from = socket.rawStream?.remoteHost ?? socket.remotePublicKey.toString('hex');
      const now = Date.now();
      const seen = asked.get(from);
      const n = seen && now - seen.since < 60_000 ? seen : { count: 0, since: now };
      n.count++;
      asked.set(from, n);
      if (asked.size > 1000) for (const [k, v] of asked) if (now - v.since >= 60_000) asked.delete(k);
      let a: AddAnswer;
      const r = requestOf(m);
      if (n.count > PER_MINUTE) a = { t: 'refused', message: 'Too many requests: try again in a minute' };
      else if (!r) a = { t: 'refused', message: 'Not a request this server takes' };
      else {
        try {
          a = await o.answer(r);
        } catch (e) {
          a = { t: 'refused', message: (e as Error).message };
        }
      }
      ch.send(a);
      // The answer given time to leave before the connection goes.
      setTimeout(() => socket.end(), 200).unref?.();
    })(), () => {
      clearTimeout(giveUp);
      socket.destroy();
    });
  });
  await server.listen(o.keyPair);
  return {
    close: async () => {
      for (const s of sockets) s.destroy();
      await server.close().catch(() => undefined);
      await dht.destroy().catch(() => undefined);
    },
  };
}

/** Why asking a server failed: not reached, or it refused (its words). */
export class ServerAskError extends Error {
  constructor(message: string, readonly reason: 'unreached' | 'refused') {
    super(message);
  }
}

/** A computer's side: one request to the server listening under `at`, and its answer. */
export async function askServer(at: string, request: AddRequest, o: { bootstrap?: unknown[]; ms?: number; name?: string } = {}): Promise<AddAnswer> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  const who = o.name ? `“${o.name}”` : 'The server';
  try {
    return await new Promise<AddAnswer>((resolve, reject) => {
      const socket = dht.connect(Buffer.from(at, 'hex'));
      let settled = false;
      const done = (e: Error | null, a?: AddAnswer) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (e) reject(e);
        else resolve(a!);
      };
      const timer = setTimeout(() => done(new ServerAskError(`${who} was not reached: see that it runs, and is up to date`, 'unreached')), o.ms ?? EXCHANGE_MS);
      timer.unref?.();
      socket.on('error', () => done(new ServerAskError(`${who} was not reached: see that it runs, and is up to date`, 'unreached')));
      const ch = channelOn(socket, (m) => {
        const a = m as AddAnswer | null;
        if (a?.t === 'joining' || a?.t === 'unpaired') done(null, a);
        else if (a?.t === 'refused' && typeof a.message === 'string') done(new ServerAskError(`${who} refused: ${a.message}`, 'refused'));
        else done(new ServerAskError(`${who} gave an answer this app does not read: update it`, 'refused'));
      }, () => done(new ServerAskError(`${who} closed the connection without answering: update it`, 'unreached')));
      ch.send(request);
    });
  } finally {
    await dht.destroy().catch(() => undefined);
  }
}
