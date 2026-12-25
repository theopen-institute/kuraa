// Pairing words (0171): a line that would otherwise be pasted (an invite link, a
// server's, a device's request) handed from one computer to another by a short code read out or typed,
// such as `maple guitar sunset ocean`, while both are online.
//
// The code is four words: the first two a nameplate, the others the secret. The
// nameplate is no secret: it says where the two meet, a DHT topic made from it, as
// found by anyone who knows or guesses it (a topic made from the secret words would
// give them away: anyone seeing it announced could try every pair against it); of two
// words, so no one can watch every place to meet (0702, M16). The
// secret words never leave either computer: the two
// prove to each other they know them by OPAQUE (a password-authenticated key
// exchange, @serenity-kit/opaque), which also gives them a key no one else has; the
// line goes over that key. Whoever has not the words learns from a try only that
// its guess was wrong, and each try costs one of the few the code allows. Nothing
// about the line changes: what arrives is the line as made, read as if pasted.
//
// Asking a device of yours (0454: the new device shows the words, the holder types them): a `device` or `move` offer
// carries a request (the new device's signing key; the key it would hold your identity by), and the computer typing
// the words answers it with a reply (a vouch, or a move signed so far), sealed under the same key; the offering one
// answers that with a last word (a move signed whole) and the code is spent. Each side does what the other's message
// asks only once it has it, so either may stop between, and nothing is kept by halves. The request is shown to the
// person typing before it is answered (0473 W4), so both sides wait for them then (ASK_MS), not the exchange's limit.
//
// The computer offering the code is OPAQUE's server: it registers the password with
// itself (the record never leaves it), and each computer that connects is a client
// logging in. A try is spent when the server answers a login, since the client can
// tell from that answer alone whether its words were right.
//
// @serenity-kit/opaque is WebAssembly, which an iPhone's host has none of (Bare, V8 without a JIT): there OPAQUE's
// steps run in the app's render page (0300), whose WebKit compiles it, by the `opaque` option. The steps are the same
// either way, so the two sides need not run them alike.
import { hkdf, keyedHashing, openWith, randomBytes, sameSecret, sealWith } from '../base/crypto.js';
import { opaqueSteps, type OpaqueRunner } from './opaque.js';
import c from 'compact-encoding';
import type HyperDHT from 'hyperdht';
import Hyperswarm, { type SwarmConnection } from 'hyperswarm';
import Protomux from 'protomux';
import crypto from 'hypercore-crypto';
import { NAMEPLATE_WORDS, PAIR_CODE_WORDS, formatWords, parseWords, randomWords } from './words.js';
import { bootstrapNode, useDht } from './dht.js';
import { hereLines, triesLines, watchedConnects } from './pair-diagnosis.js';
import { isHexKey } from './shapes.js';

export const PAIR_PROTOCOL = 'kuraa-pair/2';

/** What a code can hand over, by the line's prefix. */
export type PairKind = 'invite' | 'server' | 'device' | 'move';
/**
 * A server's line (0442): its name, where to reach it, and a pairing with it (serverAdd.ts). A device's (0454): a new
 * device asking your identity's holder to vouch for its key; one asking to hold your identity from now on.
 */
const PREFIX: Record<PairKind, string> = { invite: 'kuraa-invite:', server: 'kuraa-server:', device: 'kuraa-device:', move: 'kuraa-move:' };
const KINDS = new Set<string>(Object.keys(PREFIX));
/** The kinds answered (0454): the line a request, the redeemer's reply to it, and the offerer's last word to that. */
const ANSWERED = new Set<PairKind>(['device', 'move']);
/** Whether a code of this kind asks for an answer from whoever types it (redeemPairing's `respond`). */
export const isAnswered = (kind: PairKind): boolean => ANSWERED.has(kind);

/** How many secret words a code has after its nameplate: 2 of 2048 (22 bits), against at most ATTEMPTS tries. */
export const WORDS = PAIR_CODE_WORDS - NAMEPLATE_WORDS;
/** Answers to logins an offer gives before it gives up: a guesser's tries, and an honest joiner's typos. */
export const ATTEMPTS = 3;
/** How long an offer stands, unless told otherwise. */
export const OFFER_MS = 10 * 60_000;
/** How long a redeemer looks for the offer, unless told otherwise. */
export const REDEEM_MS = 60_000;
/** How long one exchange may take once connected. */
const EXCHANGE_MS = 20_000;
/**
 * How long a device's request may wait, once its line is open on the computer that typed the words, for its person to
 * say it is theirs (0473 W4): what asks is shown there before anything is answered.
 */
export const ASK_MS = 2 * 60_000;
/** After wrong words, how long a redeemer waits for another offer on the nameplate before saying so. */
const WRONG_GRACE_MS = 5_000;
/**
 * How often a redeemer looks for the offer again (0748): Hyperswarm looks once as it joins, then every ten minutes, so
 * an offer announced a moment after that one look would not be found in the minute a redeemer waits.
 */
const LOOK_MS = 3_000;
/** How many times an offer tries to be announced before it says it could not be (0748): a try that fails is not retried by Hyperswarm for ten minutes. */
const ANNOUNCE_TRIES = 3;
/** Offers on the same nameplate a redeemer tries before it stops (another's offer on the same word, or a decoy). */
const PEERS_TRIED = 4;
/** OPAQUE's key stretching: the record never leaves memory, so stretching guards little; the light setting. */
const STRETCH = 'memory-constrained' as const;
const USER = 'kuraa-pair';

export { localOpaque, opaqueSteps, type OpaqueRunner } from './opaque.js';

/** A code: its nameplate (the first words, where the two meet, by a space) and its secret words. */
export interface PairCode { nameplate: string; words: string[] }

const ofWords = (all: string[]): PairCode => ({ nameplate: all.slice(0, NAMEPLATE_WORDS).join(' '), words: all.slice(NAMEPLATE_WORDS) });

/** A new code. */
export const makeCode = (): PairCode => ofWords(randomWords(PAIR_CODE_WORDS));

export const formatCode = (code: PairCode) => formatWords([...code.nameplate.split(' '), ...code.words]);

/** A code as typed (as words.ts reads words), or null if it is not one. */
export function parseCode(typed: string): PairCode | null {
  const words = parseWords(typed, PAIR_CODE_WORDS);
  return words ? ofWords(words) : null;
}

const topicOf = (nameplate: string) => crypto.hash(Buffer.from(`${PAIR_PROTOCOL}\0topic\0${nameplate}`));
const passwordOf = (code: PairCode) => `${PAIR_PROTOCOL}\0${code.nameplate}\0${code.words.join(' ')}`;

/** The keys the exchange's session key gives: one for the line, one for saying it arrived. */
function keysOf(sessionKey: string) {
  const ikm = Buffer.from(sessionKey, 'base64url');
  const key = (info: string) => hkdf('sha256', ikm, Buffer.alloc(0), `${PAIR_PROTOCOL} ${info}`, 32);
  return { box: key('line'), got: key('got') };
}

/** What a sealed message is (its kind, and for an answered kind which of its three: the line, `reply`, `last`), bound to it. */
type Label = PairKind | `${PairKind}/reply` | `${PairKind}/last`;

function seal(key: Buffer, kind: Label, line: string): { nonce: string; box: string } {
  const nonce = randomBytes(12);
  const box = sealWith('chacha20-poly1305', key, nonce, line, Buffer.from(`${PAIR_PROTOCOL}\0${kind}`));
  return { nonce: nonce.toString('base64url'), box: box.toString('base64url') };
}

function open(key: Buffer, kind: Label, nonce: string, box: string): string | null {
  return openWith('chacha20-poly1305', key, Buffer.from(nonce, 'base64url'), Buffer.from(box, 'base64url'), Buffer.from(`${PAIR_PROTOCOL}\0${kind}`))?.toString('utf8') ?? null;
}

const gotMac = (key: Buffer) => keyedHashing('sha256', key).update(`${PAIR_PROTOCOL}\0got`).digest();

/** The messages of an exchange, each one JSON on the pairing channel. */
type Message =
  | { t: 'start'; request: string }
  | { t: 'response'; response: string }
  | { t: 'finish'; request: string }
  | { t: 'line'; kind: PairKind; nonce: string; box: string }
  | { t: 'reply'; nonce: string; box: string }
  | { t: 'last'; nonce: string; box: string }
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
  /** DHT bootstrap servers, as `host:port` or nodes (none: the public network); the process's DHT node for them. */
  bootstrap?: unknown[];
  /** Where OPAQUE's steps run (none: here; a host without WebAssembly, its render page's). */
  opaque?: OpaqueRunner;
  /**
   * Relays that keep their key, by key (0850, 0867): an offer names one in its answer to whoever comes (an invite
   * link's: its workspace's server's), and the words typed name one as they connect (your workspaces' servers'), so the
   * two go through it where they cannot connect directly. HyperDHT tries the direct way beside it, keeps whichever works
   * first, and leaves the relay once the direct way works. The words' exchange stays between the two (OPAQUE): a relay
   * passes on only what it cannot read.
   */
  relays?: string[];
}

/** What an offer is made with besides: as words typed are (relays, 0850). */
export type OfferOptions = PairOptions;

/** A relay from these to name as a connection is made, at random; none where there is none. */
function relayAmong(relays: string[]): () => Buffer | null {
  const keys = relays.filter(isHexKey).slice(0, 4);
  return () => (keys.length ? Buffer.from(keys[Math.floor(Math.random() * keys.length)]!, 'hex') : null);
}

/** How an offer ended: the line taken, no one in time, too many wrong tries, or called off. */
export type OfferEnd = 'paired' | 'expired' | 'refused' | 'cancelled';

export interface PairOffer {
  /** The code to read out or show, as `maple guitar sunset ocean`. */
  code: string;
  /** Once the offer stands: findable by the code. */
  ready: Promise<void>;
  done: Promise<OfferEnd>;
  cancel(): Promise<void>;
  /**
   * What the offer saw of the network (0836), for the log: how many computers reached it (a try that failed reaches
   * none), and how this computer stood on the network once it was offered.
   */
  seen(): { reached: number; here: string[] };
}

/**
 * How long a swarm made ahead for the next offer (0837) waits to be taken before it is let go of: for *Make another*,
 * or a link chosen in a dialog just opened.
 */
const AHEAD_MS = 3 * 60_000;
/** Swarms made ahead, listening already, by the DHT they are on (useDht's bootstrap servers): one at most for each. */
const ahead = new Map<string, { made: Promise<Listening | null>; timer: ReturnType<typeof setTimeout> }>();
const dhtOf = (bootstrap: unknown[] | undefined) => (bootstrap ? JSON.stringify(bootstrap.map(bootstrapNode)) : 'public');

/**
 * A swarm listening, and its handle on the process's DHT node (what the offer says it saw of the network, 0836); `via`,
 * the relays named in its answers (0850), set by the offer that takes it.
 */
interface Listening { swarm: Hyperswarm; dht: HyperDHT; via: { relays: string[] } }

/** A swarm on the process's DHT node, listening: its own key announced, found by whoever comes to its topic. */
async function listening(bootstrap: unknown[] | undefined): Promise<Listening> {
  const dht = await useDht(bootstrap?.map(bootstrapNode));
  const via = { relays: [] as string[] };
  // A relay named in its answer to whoever comes (0850): they go through it too, while HyperDHT tries the direct way
  // beside it and keeps whichever works first.
  const swarm = new Hyperswarm({ dht, relayThrough: () => (via.relays.length ? Buffer.from(via.relays[Math.floor(Math.random() * via.relays.length)]!, 'hex') : null) });
  // No offer's yet: no one knows a topic of it, and whoever connects is let go of.
  swarm.on('connection', (conn) => conn.destroy());
  try {
    await swarm.listen();
  } catch (e) {
    await swarm.destroy().catch(() => undefined);
    throw e;
  }
  return { swarm, dht, via };
}

/**
 * Make a swarm ahead for the next offer on this DHT (0837), if none is made: its own key announced now, so that an
 * offer waits for its nameplate's announce alone, half what it did. Let go of if not taken in AHEAD_MS.
 */
export function offerAhead(o: Pick<PairOptions, 'bootstrap'> = {}): void {
  const id = dhtOf(o.bootstrap);
  const had = ahead.get(id);
  if (had) return void had.timer.refresh();
  const made = listening(o.bootstrap).catch(() => null);
  const timer = setTimeout(() => {
    if (ahead.get(id)?.made === made) ahead.delete(id);
    void made.then((m) => m?.swarm.destroy()).catch(() => undefined);
  }, AHEAD_MS);
  timer.unref?.();
  ahead.set(id, { made, timer });
}

/** Let go of the swarms made ahead (a host closing; tests). */
export async function dropAhead(): Promise<void> {
  const all = [...ahead.values()];
  ahead.clear();
  for (const a of all) clearTimeout(a.timer);
  await Promise.all(all.map((a) => a.made.then((m) => m?.swarm.destroy()).catch(() => undefined)));
}

/**
 * A swarm listening, for an offer: the one made ahead on its DHT, if there is one, else one made now. The offer's own
 * handler for connections is to be added: the one turning them away is taken off.
 */
async function swarmFor(bootstrap: unknown[] | undefined): Promise<Listening> {
  const id = dhtOf(bootstrap);
  const had = ahead.get(id);
  let made: Listening | null = null;
  if (had) {
    ahead.delete(id);
    clearTimeout(had.timer);
    made = await had.made;
    if (made?.swarm.destroyed) made = null;
  }
  made ??= await listening(bootstrap);
  made.swarm.removeAllListeners('connection');
  return made;
}

/**
 * Offer `line` (an invite link, a server's line, a device's request) to whoever types the code made
 * here, until it is taken, `ms` passes, or ATTEMPTS logins were answered
 * without it being taken. A kind answered (0454): `answer` takes the reply and
 * gives the last word; the offer is taken once it has, and stands if it throws.
 */
export function offerPairing(kind: PairKind, line: string, o: OfferOptions & { ms?: number; answer?: (reply: string) => Promise<string> } = {}): PairOffer {
  if (!line.startsWith(PREFIX[kind])) throw new Error(`Not ${kind === 'invite' ? 'an invite link' : kind === 'server' ? 'a server’s line' : 'a device’s request'} (it starts with ${PREFIX[kind]})`);
  if (isAnswered(kind) !== !!o.answer) throw new Error(isAnswered(kind) ? 'A device’s request is answered' : 'Only a device’s request is answered');
  const code = makeCode();
  let finish!: (end: OfferEnd) => void;
  const done = new Promise<OfferEnd>((resolve) => (finish = resolve));
  let ended = false;
  let answered = 0;
  let swarm: Hyperswarm | null = null;
  const conns = new Set<SwarmConnection>();
  let reached = 0;
  let here: string[] = [];
  /** An answer being done (`answer`): whether it was. */
  let answering: Promise<boolean> | null = null;
  const end = async (how: OfferEnd) => {
    // Called off, or out of time, as its answer is done (1035): the answer stands, and is told to the other device. A
    // page that let go of the words meanwhile cut that device off, which said this one did not finish, though it had.
    if (how !== 'paired' && answering && (await answering)) return;
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    for (const conn of conns) conn.destroy();
    await swarm?.destroy().catch(() => undefined);
    finish(how);
  };
  const timer = setTimeout(() => void end('expired'), o.ms ?? OFFER_MS);
  timer.unref?.();

  const opaque = opaqueSteps(o.opaque);
  const ready = (async () => {
    const password = passwordOf(code);
    // Its swarm listening (made ahead, or now: its own key announced) while OPAQUE's record is made (0837).
    const listened = swarmFor(o.bootstrap);
    listened.catch(() => undefined);
    let serverSetup: string, registrationRecord: string;
    try {
      // The record, made here and kept here: the server's own registration of the password.
      serverSetup = await opaque.createSetup();
      const reg = await opaque.startRegistration({ password });
      const { registrationResponse } = await opaque.createRegistrationResponse({ serverSetup, userIdentifier: USER, registrationRequest: reg.registrationRequest });
      ({ registrationRecord } = await opaque.finishRegistration({ password, registrationResponse, clientRegistrationState: reg.clientRegistrationState, keyStretching: STRETCH }));
    } catch (e) {
      void listened.then((m) => m.swarm.destroy()).catch(() => undefined);
      throw e;
    }
    const { swarm: made, dht, via } = await listened;
    if (ended) return void (await made.destroy().catch(() => undefined));
    via.relays = (o.relays ?? []).filter(isHexKey).slice(0, 4);
    swarm = made;
    swarm.on('connection', (conn) => {
      if (ended) return void conn.destroy();
      reached++;
      conns.add(conn);
      conn.on('error', () => undefined);
      conn.on('close', () => conns.delete(conn));
      let giveUp = setTimeout(() => conn.destroy(), EXCHANGE_MS);
      giveUp.unref?.();
      let state: string | null = null;
      let keys: ReturnType<typeof keysOf> | null = null;
      /** An answered kind's last word sent: taken, once it is acknowledged or the connection ends. */
      let lastSent = false;
      // A step running (OPAQUE's, which may be in the render page): the next message waits for it, in order.
      let busy = false;
      const ch = channelOn(conn, (m) => void (async () => {
        if (busy) return void conn.destroy();
        busy = true;
        try {
          if (m?.t === 'start' && state === null && !keys && typeof m.request === 'string') {
            if (answered >= ATTEMPTS) return void conn.destroy();
            // The try is spent here: the answer alone tells the client whether its words were right.
            answered++;
            const r = await opaque.serverStartLogin({ serverSetup, registrationRecord, startLoginRequest: m.request, userIdentifier: USER });
            state = r.serverLoginState;
            ch.send({ t: 'response', response: r.loginResponse });
          } else if (m?.t === 'finish' && state && typeof m.request === 'string') {
            const { sessionKey } = await opaque.serverFinishLogin({ serverLoginState: state, finishLoginRequest: m.request });
            state = null;
            keys = keysOf(sessionKey);
            ch.send({ t: 'line', kind, ...seal(keys.box, kind, line) });
            // A request (0473 W4): its reply waits for a person on the other computer to say this device is theirs.
            if (o.answer) {
              clearTimeout(giveUp);
              giveUp = setTimeout(() => conn.destroy(), ASK_MS + EXCHANGE_MS);
              giveUp.unref?.();
            }
          } else if (m?.t === 'reply' && keys && o.answer && typeof m.nonce === 'string' && typeof m.box === 'string') {
            const reply = open(keys.box, `${kind}/reply`, m.nonce, m.box);
            if (reply === null) return void conn.destroy();
            // Its answer, done here before the last word goes: thrown, the exchange ends and the offer stands.
            const doing = o.answer(reply);
            answering = doing.then(() => true, () => false);
            const last = await doing.catch((e: unknown) => {
              answering = null;
              throw e;
            });
            lastSent = true;
            ch.send({ t: 'last', ...seal(keys.box, `${kind}/last`, last) });
            // Gone before it could be told: done here all the same.
            if (conn.destroyed) void end('paired');
          } else if (m?.t === 'got' && keys && (!o.answer || lastSent) && typeof m.mac === 'string') {
            const mac = Buffer.from(m.mac, 'base64url');
            const want = gotMac(keys.got);
            if (mac.length === want.length && sameSecret(mac, want)) void end('paired');
            else conn.destroy();
          } else conn.destroy();
        } catch {
          conn.destroy();
        } finally {
          busy = false;
        }
      })(), () => {
        clearTimeout(giveUp);
        conn.destroy();
        // Its answer done here, and the last word sent: taken, whether or not its acknowledgement came.
        if (lastSent) void end('paired');
        // The last try answered, and its exchange over without the line taken.
        if (!ended && answered >= ATTEMPTS && ![...conns].some((x) => x !== conn)) void end('refused');
      });
    });
    const discovery = swarm.join(topicOf(code.nameplate), { server: true, client: false });
    // Findable before the words are shown (0748): an announce that failed tried again, else said.
    let announced = await discovery.flushed();
    for (let i = 1; !announced && i < ANNOUNCE_TRIES && !ended; i++) {
      await new Promise((r) => setTimeout(r, 1_000));
      if (!ended) announced = await discovery.refresh().then((ok) => ok !== false, () => false);
    }
    here = hereLines(dht);
    if (!announced && !ended) throw new Error('This computer could not reach the network. Check that it is online, and try again.');
  })();
  ready.catch(() => void end('cancelled'));
  return { code: formatCode(code), ready, done, cancel: () => end('cancelled'), seen: () => ({ reached, here }) };
}

/**
 * Why a redemption failed, said to whoever typed the code: not a code; no offer found; wrong words; an offer found but
 * not paired with (0748: not reached, or its exchange did not finish).
 */
export class PairError extends Error {
  constructor(message: string, readonly reason: 'code' | 'nobody' | 'words' | 'failed') {
    super(message);
  }
}

/**
 * The line offered under the code typed, fetched from the computer offering it,
 * with its kind. Refused if the code is not one, no one offers it in `ms`,
 * the words are wrong, or the offer found could not be paired with. A kind answered (0454): `respond` makes the reply to the
 * line, and the offerer's last word comes back with it (`last`); without
 * `respond`, the line comes back unanswered (to say it was typed in the wrong place).
 */
export async function redeemPairing(typed: string, o: PairOptions & { ms?: number; respond?: (kind: PairKind, line: string) => Promise<string> } = {}): Promise<{ kind: PairKind; line: string; last?: string }> {
  const code = parseCode(typed);
  if (!code) throw new PairError(`Not a pairing code: ${PAIR_CODE_WORDS} words, as maple guitar sunset ocean`, 'code');
  const opaque = opaqueSteps(o.opaque);
  const password = passwordOf(code);
  // The first offer's login begun before looking for it: where OPAQUE cannot run (no render page), said now.
  let first: Awaited<ReturnType<typeof opaque.clientStartLogin>> | null = await opaque.clientStartLogin({ password });
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  // Each try to reach an offer kept with why it failed (0836), to be said with the failure.
  const { dht: watched, tries } = watchedConnects(dht);
  // Named at once, not only once a direct try failed (0867, as a joining device names its link's, 0850): the other is
  // then reached through it where the two cannot connect directly, whichever of them is behind the harder router.
  const swarm = new Hyperswarm({ dht: watched, ...(o.relays?.some(isHexKey) ? { relayThrough: relayAmong(o.relays) } : {}) });
  const begun = Date.now();
  try {
    return await new Promise<{ kind: PairKind; line: string; last?: string }>((resolve, reject) => {
      let tried = 0;
      let wrong = 0;
      let busy = false;
      /** Why the last exchange with an offer ended without its line, where it was not wrong words. */
      let broke: string | null = null;
      const waiting: SwarmConnection[] = [];
      let grace: NodeJS.Timeout | undefined;
      const stop = () => {
        clearTimeout(timer);
        clearTimeout(grace);
        clearInterval(looking);
      };
      const fail = (e: Error) => {
        stop();
        reject(e);
      };
      // What failed, said as it was (0748): wrong words; an offer reached whose exchange did not finish; one found but
      // never reached (a router between the two, a VPN, a permission, a code closed); none found. Under it (0836), on
      // lines of their own (the app's Details), what was seen of the network: each try and why it failed, and how this
      // computer stands on it.
      const failure = () => {
        if (wrong) return new PairError('The words do not match, or the code was used or has expired. Check them, or ask for a new code.', 'words');
        const seen = (...lines: string[]) => ['', ...lines, ...triesLines(tries), ...hereLines(dht)].join('\n');
        if (tried) return new PairError(`Pairing with the other computer did not finish${broke ? ` (${broke})` : ''}. Try again, or show a new code there.${seen()}`, 'failed');
        if (swarm.stats.connects.client.attempted) return new PairError(`The other computer was found but not reached. Check that it still shows the code, that no VPN is on, and that Kuraa can use the local network on both.${seen('On a Mac: System Settings › Privacy & Security › Local Network')}`, 'failed');
        return new PairError(`No computer is offering this code. Check the first two words, and that the other computer still shows it.${seen(`No offer found under the first two words in ${Math.round((Date.now() - begun) / 1000)} s of looking`)}`, 'nobody');
      };
      const timer = setTimeout(() => fail(failure()), o.ms ?? REDEEM_MS);
      timer.unref?.();

      // One offer at a time, so a decoy or another's offer on the same first words costs the right one nothing.
      const next = () => {
        if (busy) return;
        const conn = waiting.shift();
        if (!conn) return;
        if (tried >= PEERS_TRIED) return void conn.destroy();
        busy = true;
        tried++;
        let settled = false;
        const done = (ok: boolean, why?: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(giveUp);
          busy = false;
          if (!ok) {
            conn.destroy();
            if (why) broke = why;
            // Gone while its request was shown here (0473 W4): the search is over, so said now.
            if (shown) return fail(new PairError(asked ? 'The other device did not finish. Show its words again there, and type them here.' : 'The other device stopped waiting. Show its words again there, and type them here.', 'nobody'));
            if (tried >= PEERS_TRIED && wrong) fail(new PairError('The words do not match. Check them, or ask for a new code.', 'words'));
            else next();
            // No other offer on the first words waiting: said soon, not when the search would end (0748: what failed,
            // wrong words or an exchange that did not finish).
            if (!busy) {
              clearTimeout(grace);
              grace = setTimeout(() => {
                if (!busy && !waiting.length) fail(failure());
              }, WRONG_GRACE_MS);
              grace.unref?.();
            }
          }
        };
        let giveUp = setTimeout(() => done(false, 'it did not answer in time'), EXCHANGE_MS);
        giveUp.unref?.();
        /** An answered kind's line shown to `respond` (0473 W4): its person deciding, with no limit here but theirs. */
        let shown = false;
        let keys: ReturnType<typeof keysOf> | null = null;
        let start: Awaited<ReturnType<typeof opaque.clientStartLogin>> | null = null;
        /** An answered kind's line, replied to: waiting for the last word. */
        let asked: { kind: PairKind; line: string } | null = null;
        const settle = (got: { kind: PairKind; line: string; last?: string }) => {
          settled = true;
          clearTimeout(giveUp);
          stop();
          resolve(got);
        };
        const ch = channelOn(conn, (m) => void (async () => {
          try {
            if (m?.t === 'response' && start && !keys && typeof m.response === 'string') {
              const r = await opaque.clientFinishLogin({ clientLoginState: start.clientLoginState, loginResponse: m.response, password, keyStretching: STRETCH });
              if (settled) return;
              if (!r) {
                wrong++;
                return done(false);
              }
              keys = keysOf(r.sessionKey);
              ch.send({ t: 'finish', request: r.finishLoginRequest });
            } else if (m?.t === 'line' && keys && !asked && KINDS.has(m.kind) && typeof m.nonce === 'string' && typeof m.box === 'string') {
              const line = open(keys.box, m.kind, m.nonce, m.box);
              if (line === null || !line.startsWith(PREFIX[m.kind])) return done(false, 'what it sent could not be read');
              if (isAnswered(m.kind)) {
                // Not to be answered here (typed where another kind was asked for): given back, to say so.
                if (!o.respond) return settle({ kind: m.kind, line });
                // Shown to its person (0473 W4): the search ends here, and `respond` takes as long as they do (ASK_MS
                // on the other side); refused, or thrown, the redemption ends with its reason.
                shown = true;
                clearTimeout(giveUp);
                stop();
                let reply: string;
                try {
                  reply = await o.respond(m.kind, line);
                } catch (e) {
                  if (settled) return;
                  settled = true;
                  conn.destroy();
                  return fail(e as Error);
                }
                if (settled) return;
                asked = { kind: m.kind, line };
                ch.send({ t: 'reply', ...seal(keys.box, `${m.kind}/reply`, reply) });
                giveUp = setTimeout(() => done(false, 'it did not answer in time'), EXCHANGE_MS);
                giveUp.unref?.();
                return;
              }
              ch.send({ t: 'got', mac: gotMac(keys.got).toString('base64url') });
              // Whatever kind it is: the code is spent now, so a line of another kind than the caller expected is
              // still given back (to say so, or use), never dropped.
              settle({ kind: m.kind, line });
            } else if (m?.t === 'last' && keys && asked && typeof m.nonce === 'string' && typeof m.box === 'string') {
              const last = open(keys.box, `${asked.kind}/last`, m.nonce, m.box);
              if (last === null) return done(false, 'what it sent could not be read');
              ch.send({ t: 'got', mac: gotMac(keys.got).toString('base64url') });
              settle({ ...asked, last });
            } else done(false, 'it sent something unexpected');
          } catch (e) {
            done(false, (e as Error).message);
          }
        })(), () => done(false, 'the connection closed'));
        const begun = first ? Promise.resolve(first) : opaque.clientStartLogin({ password });
        first = null;
        void begun.then((s) => {
          if (settled) return;
          start = s;
          ch.send({ t: 'start', request: s.startLoginRequest });
        }, (e: Error) => done(false, e.message));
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
      const discovery = swarm.join(topicOf(code.nameplate), { server: false, client: true });
      // Looked for again until found or the time is up (0748), not only once as it joins: the offer may be announced a
      // moment later (a computer that has only just joined the network), or the first look may miss it.
      const looking = setInterval(() => void discovery.refresh().catch(() => undefined), LOOK_MS);
      looking.unref?.();
    });
  } finally {
    // The 'got' given time to leave before the connection goes.
    await new Promise((r) => setTimeout(r, 200));
    await swarm.destroy().catch(() => undefined);
  }
}
