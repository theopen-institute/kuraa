// Pairing words (0171): a line that would otherwise be pasted (an invite link, an
// identity) handed from one computer to another by a short code read out or typed,
// such as `maple guitar sunset`, while both are online.
//
// The code is three words: the first a nameplate, the others the secret. The
// nameplate is no secret: it says where the two meet, a DHT topic made from it, as
// found by anyone who knows or guesses it (a topic made from the secret words would
// give them away: anyone seeing it announced could try every pair against it). The
// secret words never leave either computer: the two
// prove to each other they know them by OPAQUE (a password-authenticated key
// exchange, @serenity-kit/opaque), which also gives them a key no one else has; the
// line goes over that key. Whoever has not the words learns from a try only that
// its guess was wrong, and each try costs one of the few the code allows. Nothing
// about the line changes: what arrives is the line as made, read as if pasted.
//
// The computer offering the code is OPAQUE's server: it registers the password with
// itself (the record never leaves it), and each computer that connects is a client
// logging in. A try is spent when the server answers a login, since the client can
// tell from that answer alone whether its words were right.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import * as opaque from '@serenity-kit/opaque';
import c from 'compact-encoding';
import Hyperswarm, { type SwarmConnection } from 'hyperswarm';
import Protomux from 'protomux';
import crypto from 'hypercore-crypto';
import { useDht } from './dht.js';

export const PAIR_PROTOCOL = 'kuraa-pair/1';

/** What a code can hand over, by the line's prefix. */
export type PairKind = 'invite' | 'identity';
const PREFIX: Record<PairKind, string> = { invite: 'kuraa-invite:', identity: 'kuraa-id:' };

/** How many secret words a code has after its nameplate: 2 of 2048 (22 bits), against at most ATTEMPTS tries. */
export const WORDS = 2;
/** Answers to logins an offer gives before it gives up: a guesser's tries, and an honest joiner's typos. */
export const ATTEMPTS = 3;
/** How long an offer stands, unless told otherwise. */
export const OFFER_MS = 10 * 60_000;
/** How long a redeemer looks for the offer, unless told otherwise. */
export const REDEEM_MS = 60_000;
/** How long one exchange may take once connected. */
const EXCHANGE_MS = 20_000;
/** After wrong words, how long a redeemer waits for another offer on the nameplate before saying so. */
const WRONG_GRACE_MS = 5_000;
/** Offers on the same nameplate a redeemer tries before it stops (another's offer on the same word, or a decoy). */
const PEERS_TRIED = 4;
/** OPAQUE's key stretching: the record never leaves memory, so stretching guards little; the light setting. */
const STRETCH = 'memory-constrained' as const;
const USER = 'kuraa-pair';

/** A code: its nameplate (the first word, where the two meet) and its secret words. */
export interface PairCode { nameplate: string; words: string[] }

const word = () => wordlist[randomInt(wordlist.length)]!;

/** A new code. */
export function makeCode(): PairCode {
  return { nameplate: word(), words: Array.from({ length: WORDS }, word) };
}

export const formatCode = (code: PairCode) => [code.nameplate, ...code.words].join(' ');

/**
 * A code as typed: its words in any case, by spaces, hyphens or commas. A word
 * may be given by its first four letters, which no other word in the list
 * shares. Null if it is not one.
 */
export function parseCode(typed: string): PairCode | null {
  const parts = typed.trim().toLowerCase().split(/[\s,.-]+/).filter(Boolean);
  if (parts.length !== WORDS + 1) return null;
  const words: string[] = [];
  for (const p of parts) {
    const w = wordlist.includes(p) ? p : p.length >= 4 ? wordlist.find((x) => x.startsWith(p.slice(0, 4))) : undefined;
    if (!w) return null;
    words.push(w);
  }
  return { nameplate: words[0]!, words: words.slice(1) };
}

const topicOf = (nameplate: string) => crypto.hash(Buffer.from(`${PAIR_PROTOCOL}\0topic\0${nameplate}`));
const passwordOf = (code: PairCode) => `${PAIR_PROTOCOL}\0${code.nameplate}\0${code.words.join(' ')}`;

/** The keys the exchange's session key gives: one for the line, one for saying it arrived. */
function keysOf(sessionKey: string) {
  const ikm = Buffer.from(sessionKey, 'base64url');
  const key = (info: string) => Buffer.from(hkdfSync('sha256', ikm, Buffer.alloc(0), `${PAIR_PROTOCOL} ${info}`, 32));
  return { box: key('line'), got: key('got') };
}

function seal(key: Buffer, kind: PairKind, line: string): { nonce: string; box: string } {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(`${PAIR_PROTOCOL}\0${kind}`));
  const box = Buffer.concat([cipher.update(line, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { nonce: nonce.toString('base64url'), box: box.toString('base64url') };
}

function open(key: Buffer, kind: PairKind, nonce: string, box: string): string | null {
  try {
    const bytes = Buffer.from(box, 'base64url');
    const decipher = createDecipheriv('chacha20-poly1305', key, Buffer.from(nonce, 'base64url'), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(`${PAIR_PROTOCOL}\0${kind}`));
    decipher.setAuthTag(bytes.subarray(bytes.length - 16));
    return Buffer.concat([decipher.update(bytes.subarray(0, bytes.length - 16)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

const gotMac = (key: Buffer) => createHmac('sha256', key).update(`${PAIR_PROTOCOL}\0got`).digest();

/** The messages of an exchange, each one JSON on the pairing channel. */
type Message =
  | { t: 'start'; request: string }
  | { t: 'response'; response: string }
  | { t: 'finish'; request: string }
  | { t: 'line'; kind: PairKind; nonce: string; box: string }
  | { t: 'got'; mac: string };

/** One exchange's channel on a connection: messages in order, and its end. */
function channelOn(conn: SwarmConnection, onmessage: (m: Message) => void, onclose: () => void) {
  const mux = Protomux.from(conn);
  const channel = mux.createChannel({ protocol: PAIR_PROTOCOL, onclose })!;
  const message = channel.addMessage({ encoding: c.json, onmessage: (m) => onmessage(m as Message) });
  channel.open();
  return { send: (m: Message) => message.send(m), close: () => channel.close() };
}

export interface PairOptions {
  /** DHT bootstrap servers (none: the public network). */
  bootstrap?: unknown[];
}

/** How an offer ended: the line taken, no one in time, too many wrong tries, or called off. */
export type OfferEnd = 'paired' | 'expired' | 'refused' | 'cancelled';

export interface PairOffer {
  /** The code to read out or show, as `maple guitar sunset`. */
  code: string;
  /** Once the offer stands: findable by the code. */
  ready: Promise<void>;
  done: Promise<OfferEnd>;
  cancel(): Promise<void>;
}

/**
 * Offer `line` (an invite link or an identity) to whoever types the code made
 * here, until it is taken, `ms` passes, or ATTEMPTS logins were answered
 * without it being taken.
 */
export function offerPairing(kind: PairKind, line: string, o: PairOptions & { ms?: number } = {}): PairOffer {
  if (!line.startsWith(PREFIX[kind])) throw new Error(`Not ${kind === 'invite' ? 'an invite link' : 'an identity'} (it starts with ${PREFIX[kind]})`);
  const code = makeCode();
  let finish!: (end: OfferEnd) => void;
  const done = new Promise<OfferEnd>((resolve) => (finish = resolve));
  let ended = false;
  let answered = 0;
  let swarm: Hyperswarm | null = null;
  const conns = new Set<SwarmConnection>();
  const end = async (how: OfferEnd) => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    for (const conn of conns) conn.destroy();
    await swarm?.destroy().catch(() => undefined);
    finish(how);
  };
  const timer = setTimeout(() => void end('expired'), o.ms ?? OFFER_MS);
  timer.unref?.();

  const ready = (async () => {
    await opaque.ready;
    const password = passwordOf(code);
    // The record, made here and kept here: the server's own registration of the password.
    const serverSetup = opaque.server.createSetup();
    const reg = opaque.client.startRegistration({ password });
    const { registrationResponse } = opaque.server.createRegistrationResponse({ serverSetup, userIdentifier: USER, registrationRequest: reg.registrationRequest });
    const { registrationRecord } = opaque.client.finishRegistration({ password, registrationResponse, clientRegistrationState: reg.clientRegistrationState, keyStretching: STRETCH });
    const dht = await useDht(o.bootstrap);
    if (ended) return void (await dht.destroy());
    swarm = new Hyperswarm({ dht });
    swarm.on('connection', (conn) => {
      if (ended) return void conn.destroy();
      conns.add(conn);
      conn.on('error', () => undefined);
      conn.on('close', () => conns.delete(conn));
      const giveUp = setTimeout(() => conn.destroy(), EXCHANGE_MS);
      giveUp.unref?.();
      let state: string | null = null;
      let keys: ReturnType<typeof keysOf> | null = null;
      const ch = channelOn(conn, (m) => {
        try {
          if (m?.t === 'start' && state === null && !keys && typeof m.request === 'string') {
            if (answered >= ATTEMPTS) return void conn.destroy();
            // The try is spent here: the answer alone tells the client whether its words were right.
            answered++;
            const r = opaque.server.startLogin({ serverSetup, registrationRecord, startLoginRequest: m.request, userIdentifier: USER });
            state = r.serverLoginState;
            ch.send({ t: 'response', response: r.loginResponse });
          } else if (m?.t === 'finish' && state && typeof m.request === 'string') {
            const { sessionKey } = opaque.server.finishLogin({ serverLoginState: state, finishLoginRequest: m.request });
            state = null;
            keys = keysOf(sessionKey);
            ch.send({ t: 'line', kind, ...seal(keys.box, kind, line) });
          } else if (m?.t === 'got' && keys && typeof m.mac === 'string') {
            const mac = Buffer.from(m.mac, 'base64url');
            const want = gotMac(keys.got);
            if (mac.length === want.length && timingSafeEqual(mac, want)) void end('paired');
            else conn.destroy();
          } else conn.destroy();
        } catch {
          conn.destroy();
        }
      }, () => {
        clearTimeout(giveUp);
        conn.destroy();
        // The last try answered, and its exchange over without the line taken.
        if (!ended && answered >= ATTEMPTS && ![...conns].some((x) => x !== conn)) void end('refused');
      });
    });
    const discovery = swarm.join(topicOf(code.nameplate), { server: true, client: false });
    await discovery.flushed();
  })();
  ready.catch(() => void end('cancelled'));
  return { code: formatCode(code), ready, done, cancel: () => end('cancelled') };
}

/** Why a redemption failed, said to whoever typed the code. */
export class PairError extends Error {
  constructor(message: string, readonly reason: 'code' | 'nobody' | 'words') {
    super(message);
  }
}

/**
 * The line offered under the code typed, fetched from the computer offering it,
 * with its kind. Refused if the code is not one, no one offers it in `ms`, or
 * the words are wrong.
 */
export async function redeemPairing(typed: string, o: PairOptions & { ms?: number } = {}): Promise<{ kind: PairKind; line: string }> {
  const code = parseCode(typed);
  if (!code) throw new PairError(`Not a pairing code: ${WORDS + 1} words, as maple guitar sunset`, 'code');
  await opaque.ready;
  const password = passwordOf(code);
  const dht = await useDht(o.bootstrap);
  const swarm = new Hyperswarm({ dht });
  try {
    return await new Promise<{ kind: PairKind; line: string }>((resolve, reject) => {
      let tried = 0;
      let wrong = 0;
      let busy = false;
      const waiting: SwarmConnection[] = [];
      let grace: NodeJS.Timeout | undefined;
      const fail = (e: PairError) => {
        clearTimeout(timer);
        clearTimeout(grace);
        reject(e);
      };
      const timer = setTimeout(() => fail(wrong
        ? new PairError('The words do not match the code (or it was used, or has expired): check them, or ask for a new code', 'words')
        : new PairError('No computer is offering this code: check the first word, and that the other computer still shows the code', 'nobody')), o.ms ?? REDEEM_MS);
      timer.unref?.();

      // One offer at a time, so a decoy or another's offer on the same first word costs the right one nothing.
      const next = () => {
        if (busy) return;
        const conn = waiting.shift();
        if (!conn) return;
        if (tried >= PEERS_TRIED) return void conn.destroy();
        busy = true;
        tried++;
        let settled = false;
        const done = (ok: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(giveUp);
          busy = false;
          if (!ok) {
            conn.destroy();
            if (tried >= PEERS_TRIED && wrong) fail(new PairError('The words do not match the code: check them, or ask for a new code', 'words'));
            else next();
            // Wrong words, and no other offer on the first word waiting: said soon, not when the search would end.
            if (wrong && !busy) {
              clearTimeout(grace);
              grace = setTimeout(() => {
                if (!busy && !waiting.length) fail(new PairError('The words do not match the code: check them, or ask for a new code', 'words'));
              }, WRONG_GRACE_MS);
              grace.unref?.();
            }
          }
        };
        const giveUp = setTimeout(() => done(false), EXCHANGE_MS);
        giveUp.unref?.();
        const start = opaque.client.startLogin({ password });
        let keys: ReturnType<typeof keysOf> | null = null;
        const ch = channelOn(conn, (m) => {
          try {
            if (m?.t === 'response' && !keys && typeof m.response === 'string') {
              const r = opaque.client.finishLogin({ clientLoginState: start.clientLoginState, loginResponse: m.response, password, keyStretching: STRETCH });
              if (!r) {
                wrong++;
                return done(false);
              }
              keys = keysOf(r.sessionKey);
              ch.send({ t: 'finish', request: r.finishLoginRequest });
            } else if (m?.t === 'line' && keys && (m.kind === 'invite' || m.kind === 'identity') && typeof m.nonce === 'string' && typeof m.box === 'string') {
              const line = open(keys.box, m.kind, m.nonce, m.box);
              if (line === null || !line.startsWith(PREFIX[m.kind])) return done(false);
              ch.send({ t: 'got', mac: gotMac(keys.got).toString('base64url') });
              settled = true;
              clearTimeout(giveUp);
              clearTimeout(timer);
              clearTimeout(grace);
              // Whatever kind it is: the code is spent now, so a line of another kind than the caller expected is
              // still given back (to say so, or use), never dropped.
              resolve({ kind: m.kind, line });
            } else done(false);
          } catch {
            done(false);
          }
        }, () => done(false));
        ch.send({ t: 'start', request: start.startLoginRequest });
      };

      // Each offer tried once: Hyperswarm dials a device again when its connection closes, and each login an offer
      // answers spends one of its few tries, so one mistyped code would otherwise cost several.
      const seen = new Set<string>();
      swarm.on('connection', (conn, info) => {
        conn.on('error', () => undefined);
        info.ban(true);
        const key = conn.remotePublicKey.toString('hex');
        if (seen.has(key)) return void conn.destroy();
        seen.add(key);
        waiting.push(conn);
        next();
      });
      swarm.join(topicOf(code.nameplate), { server: false, client: true });
    });
  } finally {
    // The 'got' given time to leave before the connection goes.
    await new Promise((r) => setTimeout(r, 200));
    await swarm.destroy().catch(() => undefined);
  }
}
