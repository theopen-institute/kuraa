// Your servers (decision 0442): a server paired with you once, by pairing words, takes an invite link for a server
// from any computer of yours, with nothing typed on it. And its owner and admins (0451): identities it knows, who hand
// it workspaces the same way, the owner saying who the admins are.
//
// - The line the words carry, `kuraa-server:…` (serverLine.ts): the server's name and key, the DHT key it listens on
//   for this, and a pairing (an id, and a secret made for it), or a claim to a role.
// - The server listens on the DHT under a key pair made from its signing key (the same at each start, nothing kept);
//   a computer connects to it by that key (HyperDHT's connect: Noise, so only the server answers as it, and no one
//   else reads what is said).
// - One message each way, JSON on a Protomux channel: `add` (the pairing, or an identity, and the link) answered
//   `joining` or `refused`; `unpair` answered `unpaired` or `refused`; and 0451's `claim`, `people`, `admin-words`,
//   `remove-admin` and `owner`.
// - An identity (`as`, 0451): its name, its log, and its key's signature over this connection's handshake hash, so a
//   signature taken from one connection says nothing on another.
import c from 'compact-encoding';
import crypto from 'hypercore-crypto';
import HyperDHT, { type KeyPair, type NoiseSocket } from 'hyperdht';
import Protomux from 'protomux';
import { hkdf } from '../crypto.js';
import { bootstrapNode, useDht } from './dht.js';
import { readEvent, resolve, type KeyEvent } from './kel.js';
import { PAIR_ID, SECRET } from './serverLine.js';

export { checkLine, newClaim, newPairing, readServerLine, serverLine, type ServerLine } from './serverLine.js';

export const SERVER_ADD_PROTOCOL = 'kuraa-server-add/1';
/** How long one exchange may take once asked. */
const EXCHANGE_MS = 20_000;
/** Requests a server answers from one address in a minute. */
const PER_MINUTE = 10;
const ID = /^[0-9a-f]{64}$/;
/** An identity's log, sent whole: at most this many events. */
const MAX_EVENTS = 1000;

/** The key pair a server listens on for links: made from its signing key's secret, the same at each start. */
export function addKeyPair(signingSecret: Uint8Array): KeyPair {
  return HyperDHT.keyPair(hkdf('sha256', signingSecret, SERVER_ADD_PROTOCOL, 'listen/1', 32));
}

/** A role on a server (0451). */
export type ServerPeopleRole = 'owner' | 'admin';

/** An identity's word for a request (0451), as sent: its name, its log, and its signature over this connection. */
export interface AsIdentity {
  name: string;
  events: unknown[];
  proof: string;
}

/** An identity, as a computer of its person holds it: enough to sign for a request. */
export interface IdentitySigner {
  name: string;
  events: KeyEvent[];
  secretKey: Buffer;
}

/** An identity a request was checked to come from (0451): its id, name and log, and the key that signed. */
export interface CheckedIdentity {
  id: string;
  name: string;
  events: KeyEvent[];
  key: string;
}

/** A person with a role, as a server lists them. */
export interface ServerPerson {
  id: string;
  name: string;
}

/** A request, as a computer of yours sends it (`as` added as it is sent, where it signs as an identity). */
export type AddRequest =
  | { t: 'add'; pair?: string; secret?: string; link: string; by: string; as?: AsIdentity }
  | { t: 'unpair'; pair: string; secret: string }
  | { t: 'claim'; claim: string; as?: AsIdentity }
  | { t: 'people'; as?: AsIdentity }
  | { t: 'admin-words'; as?: AsIdentity }
  | { t: 'remove-admin'; id: string; as?: AsIdentity }
  | { t: 'owner'; id: string; as?: AsIdentity };

/** The server's answer. */
export type AddAnswer =
  | { t: 'joining' }
  | { t: 'unpaired' }
  | { t: 'claimed'; role: ServerPeopleRole }
  | { t: 'people'; owner: ServerPerson | null; admins: ServerPerson[]; you: ServerPeopleRole | null }
  | { t: 'words'; code: string; expires: number }
  | { t: 'done' }
  | { t: 'refused'; message: string };

const ANSWERS = new Set(['joining', 'unpaired', 'claimed', 'people', 'words', 'done']);

/** What an identity signs for a request on a connection (0451): the protocol, the connection's handshake hash, its name. */
const proofMessage = (hash: Buffer, name: string) => Buffer.concat([Buffer.from(`${SERVER_ADD_PROTOCOL}\0as\0`), hash, Buffer.from(name, 'utf8')]);

/** An identity's word for a request on the connection whose handshake hash is `hash`. */
export function identityProof(hash: Buffer, who: IdentitySigner): AsIdentity {
  return { name: who.name, events: who.events, proof: crypto.sign(proofMessage(hash, who.name), who.secretKey).toString('hex') };
}

/**
 * An identity's word, checked (0451): its log whole and not in dispute, and its key now signed over this connection's
 * handshake hash. Null where not. Whether a later log replaced that key is the server's to see (people.ts).
 */
export function checkIdentity(v: unknown, hash: Buffer | null): CheckedIdentity | null {
  const x = v as Partial<AsIdentity> | null;
  if (!hash || !x || typeof x.name !== 'string' || !x.name.trim() || x.name.length > 200 || typeof x.proof !== 'string' || !/^[0-9a-f]{128}$/.test(x.proof)) return null;
  if (!Array.isArray(x.events) || !x.events.length || x.events.length > MAX_EVENTS) return null;
  const events = x.events.map(readEvent);
  if (events.some((e) => !e)) return null;
  const state = resolve(events as KeyEvent[]);
  if (!state || state.disputed) return null;
  if (!crypto.verify(proofMessage(hash, x.name), Buffer.from(x.proof, 'hex'), Buffer.from(state.current, 'hex'))) return null;
  return { id: state.id, name: x.name.trim(), events: state.events, key: state.current };
}

/**
 * An identity checked against its log as the server last kept it (0451): the two together, the later wins. Null where
 * the key that signed is no longer its key there (replaced by a recovery, 0433, which this computer had not heard of),
 * or the two disagree; else the identity, with the log as far as either knows it.
 */
export function withKnownLog(who: CheckedIdentity, known: unknown[] | undefined): CheckedIdentity | null {
  const kept = (known ?? []).map(readEvent).filter((e): e is KeyEvent => !!e);
  const state = resolve([...kept, ...who.events], who.id);
  if (!state || state.disputed || state.current !== who.key) return null;
  return { ...who, events: state.events };
}

function channelOn(socket: NoiseSocket, onmessage: (m: unknown) => void, onclose: () => void) {
  const mux = Protomux.from(socket);
  const channel = mux.createChannel({ protocol: SERVER_ADD_PROTOCOL, onclose })!;
  const message = channel.addMessage({ encoding: c.json, onmessage });
  channel.open();
  return { send: (m: unknown) => message.send(m) };
}

const pairingOf = (r: Record<string, unknown>) => typeof r.pair === 'string' && PAIR_ID.test(r.pair) && typeof r.secret === 'string' && SECRET.test(r.secret);

/** A request as received, or null where it is not one. */
function requestOf(m: unknown): AddRequest | null {
  if (!m || typeof m !== 'object') return null;
  const r = m as Record<string, unknown>;
  const as = r.as && typeof r.as === 'object' ? { as: r.as as AsIdentity } : {};
  if (r.t === 'add' && typeof r.link === 'string' && r.link.length <= 64 * 1024) {
    // A pairing, an identity, or both (0451).
    const pair = pairingOf(r) ? { pair: r.pair as string, secret: r.secret as string } : {};
    if (!('pair' in pair) && !('as' in as)) return null;
    return { t: 'add', ...pair, link: r.link, by: typeof r.by === 'string' ? r.by.slice(0, 200) : '', ...as };
  }
  if (r.t === 'unpair' && pairingOf(r)) return { t: 'unpair', pair: r.pair as string, secret: r.secret as string };
  if (!('as' in as)) return null;
  if (r.t === 'claim' && typeof r.claim === 'string' && SECRET.test(r.claim)) return { t: 'claim', claim: r.claim, ...as };
  if (r.t === 'people' || r.t === 'admin-words') return { t: r.t, ...as };
  if ((r.t === 'remove-admin' || r.t === 'owner') && typeof r.id === 'string' && ID.test(r.id)) return { t: r.t, id: r.id, ...as };
  return null;
}

export interface ListenOptions {
  /** DHT bootstrap servers (none: the public network), as the server's devices use. */
  bootstrap?: unknown[];
  keyPair: KeyPair;
  /** What to answer a request: `who`, the identity it was checked to come from (0451), if it said one. */
  answer: (r: AddRequest, who: CheckedIdentity | null) => Promise<AddAnswer>;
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
        const who = r.t !== 'unpair' && r.as ? checkIdentity(r.as, socket.handshakeHash) : null;
        if (r.t !== 'unpair' && r.as && !who) a = { t: 'refused', message: 'your identity’s word for this could not be checked: update the app' };
        else {
          try {
            a = await o.answer(r, who);
          } catch (e) {
            a = { t: 'refused', message: (e as Error).message };
          }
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

export interface AskOptions {
  bootstrap?: unknown[];
  ms?: number;
  name?: string;
  /** Asking as this identity (0451): its word signed over the connection, once it is open. */
  as?: IdentitySigner;
}

/** A computer's side: one request to the server listening under `at`, and its answer. */
export async function askServer(at: string, request: AddRequest, o: AskOptions = {}): Promise<AddAnswer> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  const who = o.name ? `“${o.name}”` : 'The server';
  const unreached = () => new ServerAskError(`${who} was not reached: see that it runs, and is up to date`, 'unreached');
  try {
    return await new Promise<AddAnswer>((resolveAsk, reject) => {
      const socket = dht.connect(Buffer.from(at, 'hex'));
      let settled = false;
      const done = (e: Error | null, a?: AddAnswer) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (e) reject(e);
        else resolveAsk(a!);
      };
      const timer = setTimeout(() => done(unreached()), o.ms ?? EXCHANGE_MS);
      timer.unref?.();
      socket.on('error', () => done(unreached()));
      const ch = channelOn(socket, (m) => {
        const a = m as AddAnswer | null;
        if (a && typeof a.t === 'string' && ANSWERS.has(a.t)) done(null, a);
        else if (a?.t === 'refused' && typeof a.message === 'string') done(new ServerAskError(`${who} refused: ${a.message}`, 'refused'));
        else done(new ServerAskError(`${who} gave an answer this app does not read: update it`, 'refused'));
      }, () => done(new ServerAskError(`${who} closed the connection without answering: update it`, 'unreached')));
      if (!o.as) ch.send(request);
      else {
        const as = o.as;
        // Signed over the handshake hash: known once the connection is open.
        void socket.opened.then((open) => {
          if (!open || !socket.handshakeHash) return done(unreached());
          ch.send({ ...request, as: identityProof(socket.handshakeHash, as) });
        }, () => done(unreached()));
      }
    });
  } finally {
    await dht.destroy().catch(() => undefined);
  }
}
