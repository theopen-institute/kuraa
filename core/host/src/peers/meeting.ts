// The meeting point (0806, step 2): where a device with nothing but your recovery key finds your identity's log and your
// workspaces. Your servers wait for you there, and so do the servers keeping a server device of yours.
//
// - The topic is made from the backup key your log names now (backupKey.ts), which the recovery key makes again: a
//   device that has the recovery key in hand looks it up on the DHT, and each server announces it for each of its people.
//   The backup key is no secret (every workspace you are in has your log), so a member could see that a server waits there.
//   They can learn nothing more: the server answers only the backup key's holder, and seals what it says to it.
// - A server listens under a key pair of its own for this, made from its signing key (the same at each start, nothing
//   kept), apart from the one it takes requests from your devices on (serverAdd.ts). It announces that key pair under each
//   topic, again every few minutes, as the DHT forgets an announcement in time.
// - One message each way, JSON on a Protomux channel. The ask is the backup key, with its XEdDSA signature (xeddsa.ts) over
//   this connection's handshake hash. A signature taken from one connection therefore says nothing on another, and only the
//   recovery key's holder can ask. The answer is `met`, sealed to the backup key's X-Wing half where it is named
//   (backupXwing.ts), else to the backup key itself: whom the backup key is, your log, and the workspaces of yours the server
//   holds, each as a computer of yours copies it (a DeviceSource, from the server's own device in it); and what your
//   settings' store is taken by, where a server device of yours keeps a copy. Otherwise the answer is `none`.
// - What is found is checked by the device asking it: the log must be the identity the recovery key is for, whole and not in
//   dispute, and it must name this backup key now. Nothing a server says is believed beyond that. Its workspaces are copied
//   as any are, by their own devices' word.
// - Each person in a workspace has a meeting place there too (0828): made from the workspace's ID, which an invite link
//   carries, and their backup key, and every device in the workspace waits at it, a member's as a server's. It answers
//   the holder of that backup key in the same way, with their log and the workspaces of theirs it holds (`member` where
//   it is no server). So a device given a link by someone you work with finds you where no server of yours answers: the
//   one process, pushed (your servers, found from the key or by their address) or pulled (a link handed to you). A link
//   alone finds no one there: whoever looks must know a backup key of someone in it too.
import c from 'compact-encoding';
import HyperDHT, { type KeyPair, type NoiseSocket } from 'hyperdht';
import Protomux from 'protomux';
import { openSealedTo, sealToKey } from '../boxKey.js';
import { hashing, hkdf } from '../base/crypto.js';
import { xeddsaSign, xeddsaVerify } from '../xeddsa.js';
import { backupKeyOf, backupNamed } from './backupKey.js';
import { backupXwingOf } from './backupXwing.js';
import { bootstrapNode, useDht } from './dht.js';
import { readEvent, resolve, type KeyEvent } from './kel.js';
import { isHexKey } from './shapes.js';
import { portableOf, type PortableWorkspace } from './portable.js';

export const MEETING_PROTOCOL = 'kuraa-meet/1';
/** What the answer is sealed for (signerCore.ts, OpenedFor). */
const PURPOSE = 'kuraa-meeting';
/** How long one exchange may take once connected. */
const EXCHANGE_MS = 20_000;
/**
 * How long a device looks for servers at the meeting point, and waits on their answers: longer than HyperDHT tries to open
 * a connection between a phone hotspot and a home (1126: some 35 s, by chance among its ports), which ends it itself.
 */
export const MEETING_LOOK_MS = 40_000;
/** Asks a server answers from one address in a minute. */
const PER_MINUTE = 10;
/** How often a server announces its people's topics again: well inside the DHT's twenty minutes. */
const ANNOUNCE_MS = 10 * 60_000;
/** The most servers a device asks at once. */
const ASK_AT_ONCE = 8;
/** The most an answer may be (its sealed text): a log, and each workspace's records. */
const MAX_ANSWER = 32 * 1024 * 1024;
const MAX_EVENTS = 1000;
const MAX_WORKSPACES = 1000;

/** Where the holder of a backup key (hex) finds their servers: its topic on the DHT. */
export function meetingTopic(backup: string): Buffer {
  return hashing('sha256').update(`${MEETING_PROTOCOL}\0topic\0`).update(Buffer.from(backup, 'hex')).digest();
}

/**
 * Where the devices of a workspace (its ID) wait for one of its people, by the backup key (hex) their log names now
 * (0828): their meeting place there on the DHT, found by the holder of that key given a link to the workspace. Made from
 * both, so that a link alone (forwarded, or kept by someone since taken out) shows no one which devices wait there.
 */
export function meetingPlaceOf(workspace: string, backup: string): Buffer {
  return hashing('sha256').update(`${MEETING_PROTOCOL}\0workspace\0`).update(workspace).update('\0').update(Buffer.from(backup, 'hex')).digest();
}

/** The key pair a server waits under at the meeting point: made from its signing key's secret, the same at each start. */
export function meetKeyPair(signingSecret: Uint8Array): KeyPair {
  return HyperDHT.keyPair(hkdf('sha256', signingSecret, MEETING_PROTOCOL, 'listen/1', 32));
}

/** What the backup key signs to ask on a connection: the protocol, the connection's handshake hash, and the key. */
const askMessage = (hash: Buffer, backup: string) => Buffer.concat([Buffer.from(`${MEETING_PROTOCOL}\0ask\0`), hash, Buffer.from(backup, 'hex')]);

/** A workspace as a device of it gives it to be copied (the hub's DeviceSource): what a copy is made by, and from whom. */
export interface MetSource {
  workspace: PortableWorkspace;
  from: { key: string; name: string };
}

/** A workspace of yours a server holds, as a computer of yours copies it: from the server's own device in it. */
export interface MetWorkspace extends MetSource {
  name: string;
}

/** What a server at the meeting point says to the holder of the backup key, sealed to it. */
export interface Met {
  /** The identity whose backup key this is (its ID), its name, and its log as the server knows it. */
  person: string;
  name: string;
  events: KeyEvent[];
  /** The workspaces of yours it holds. */
  workspaces: MetWorkspace[];
  /**
   * Your settings' store, where a server device of yours keeps a copy there: what it is taken by, as the computer of yours
   * that gave it to the server device said it (no key to open it: the recovery key opens it, 0806 step 1).
   */
  you: MetSource | null;
  /** The server: its signing key, as your servers name it, and its name; or the device that answered, where `member`. */
  server: { key: string; name: string };
  /** Answered by a device of someone you work with, at a workspace's meeting place (0828), not by a server. */
  member?: true;
}

/** What a server answers for a backup key: what it says, and the key to seal it to (its X-Wing half: 0871). */
export interface MeetingAnswer {
  met: Met;
  sealTo: string;
}

type Ask = { t: 'ask'; backup: string; proof: string };
type Answer = { t: 'met'; sealed: string } | { t: 'none' } | { t: 'refused'; message: string };

function channelOn(socket: NoiseSocket, onmessage: (m: unknown) => void, onclose: () => void) {
  const mux = Protomux.from(socket);
  const channel = mux.createChannel({ protocol: MEETING_PROTOCOL, onclose })!;
  const message = channel.addMessage({ encoding: c.json, onmessage });
  channel.open();
  return { send: (m: unknown) => message.send(m) };
}

const isAsk = (m: unknown): m is Ask => {
  const x = m as Partial<Ask> | null;
  return !!x && x.t === 'ask' && isHexKey(x.backup) && typeof x.proof === 'string' && /^[0-9a-f]{128}$/.test(x.proof);
};

export interface MeetingListenOptions {
  /** DHT bootstrap servers (none: the public network). */
  bootstrap?: unknown[];
  /** The process's DHT node, as the server's workspaces make it (serverAdd.ts, ListenOptions). */
  dht?: { port?: number; ephemeral?: boolean };
  keyPair: KeyPair;
  /** The backup keys (hex) of the people it waits for: each one's topic announced. */
  backups: () => Promise<string[]>;
  /** The workspaces (their IDs) whose meeting places it waits at too, each for a backup key of someone in it (0828). */
  places?: () => Promise<{ workspace: string; backup: string }[]>;
  /** What to say to the holder of a backup key, or null where the server has nothing for it. */
  answer: (backup: string) => Promise<MeetingAnswer | null>;
  log?: (m: string) => void;
}

/** A server at the meeting point: its people's topics announced, and the holders of their backup keys answered. */
export interface MeetingPoint {
  /** Its people's topics as they are now (a person paired or let in, a log that names a new backup key): those new announced, those no longer its taken back. */
  refresh(): Promise<void>;
  close(): Promise<void>;
}

/** A server's side: waiting at its people's topics under its key pair, until closed. */
export async function listenAtMeeting(o: MeetingListenOptions): Promise<MeetingPoint> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode), o.dht);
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
      let a: Answer;
      if (n.count > PER_MINUTE) a = { t: 'refused', message: 'Too many requests: try again in a minute' };
      else if (!isAsk(m)) a = { t: 'refused', message: 'Not a request this server takes' };
      else if (!socket.handshakeHash || !xeddsaVerify(Buffer.from(m.backup, 'hex'), askMessage(socket.handshakeHash, m.backup), Buffer.from(m.proof, 'hex'))) {
        a = { t: 'refused', message: 'Not asked by the holder of this key' };
      } else {
        try {
          const found = await o.answer(m.backup);
          a = found ? { t: 'met', sealed: sealToKey(found.sealTo, Buffer.from(JSON.stringify(found.met)), PURPOSE) } : { t: 'none' };
        } catch (e) {
          o.log?.(`meeting point: not answered (${(e as Error).message})`);
          a = { t: 'none' };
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

  // Its people's topics, and its workspaces' meeting places, announced under its key pair; one no longer its taken back.
  // As they change, only those not announced yet (or that could not be); every few minutes, each again.
  let announced = new Set<string>();
  let failing = false;
  let closed = false;
  let refreshing: Promise<void> = Promise.resolve();
  const announce = async (again: boolean) => {
    const topics = [
      ...(await o.backups().catch(() => [])).filter(isHexKey).map(meetingTopic),
      ...(await (o.places?.() ?? Promise.resolve([])).catch(() => [] as { workspace: string; backup: string }[])).filter((p) => isHexKey(p.backup)).map((p) => meetingPlaceOf(p.workspace, p.backup)),
    ];
    const now = new Set(topics.map((t) => t.toString('hex')));
    const before = announced;
    announced = new Set([...now].filter((t) => before.has(t)));
    const failed: string[] = [];
    await Promise.all([...now].filter((t) => again || !before.has(t)).map((t) => dht.announce(Buffer.from(t, 'hex'), o.keyPair).finished()
      .then(() => void announced.add(t), (e: Error) => {
        announced.delete(t);
        failed.push(e.message);
      })));
    // Tried again at each look, on a network that stops UDP too: said as it begins.
    if (failed.length && !failing) o.log?.(`meeting point: ${failed.length} not announced (${failed[0]})`);
    failing = failed.length > 0;
    await Promise.all([...before].filter((t) => !now.has(t)).map((t) => dht.unannounce(Buffer.from(t, 'hex'), o.keyPair).catch(() => undefined)));
  };
  const inTurn = (again: boolean) => (refreshing = refreshing.then(() => (closed ? undefined : announce(again))));
  const refresh = () => inTurn(false);
  await refresh();
  const timer = setInterval(() => void inTurn(true), ANNOUNCE_MS);
  timer.unref?.();
  return {
    refresh,
    close: async () => {
      closed = true;
      clearInterval(timer);
      await refreshing.catch(() => undefined);
      for (const s of sockets) s.destroy();
      await server.close().catch(() => undefined);
      await dht.destroy().catch(() => undefined);
    },
  };
}

const isDevice = (v: unknown): v is { key: string; name: string } => {
  const d = v as { key?: unknown; name?: unknown } | null;
  return !!d && isHexKey(d.key) && typeof d.name === 'string' && d.name.length <= 500;
};

/**
 * What a server said, read and checked for the identity `id` and the backup key `backup`: the log whole, not in dispute,
 * that identity's, naming this backup key now; everything else of the right shape. Null where it is not.
 */
export function readMet(v: unknown, id: string, backup: string): Met | null {
  const x = v as Partial<Record<keyof Met, unknown>> | null;
  if (!x || x.person !== id || typeof x.name !== 'string' || x.name.length > 200) return null;
  if (!Array.isArray(x.events) || !x.events.length || x.events.length > MAX_EVENTS) return null;
  const events = x.events.map(readEvent);
  if (events.some((e) => !e)) return null;
  const state = resolve(events as KeyEvent[], id);
  if (!state || state.disputed || backupNamed(state.events) !== backup) return null;
  if (!Array.isArray(x.workspaces) || x.workspaces.length > MAX_WORKSPACES) return null;
  const workspaces: MetWorkspace[] = [];
  for (const w of x.workspaces as Partial<MetWorkspace>[]) {
    const workspace = portableOf(w?.workspace);
    if (!w || !workspace || !isDevice(w.from) || typeof w.name !== 'string' || w.name.length > 500) return null;
    workspaces.push({ workspace, from: { key: w.from.key, name: w.from.name }, name: w.name });
  }
  let you: Met['you'] = null;
  if (x.you != null) {
    const y = x.you as Partial<MetSource>;
    const workspace = portableOf(y.workspace);
    if (!workspace || !isDevice(y.from)) return null;
    you = { workspace, from: { key: y.from.key, name: y.from.name } };
  }
  const s = x.server as { key?: unknown; name?: unknown } | null;
  if (!isDevice(s) || s.name.length > 200) return null;
  return { person: id, name: x.name, events: state.events, workspaces, you, server: { key: s.key, name: s.name }, ...(x.member === true ? { member: true as const } : {}) };
}

/** A server found at the meeting point: the key it waits under, and what it said. */
export interface MetAt {
  at: string;
  met: Met;
}

export interface MeetingAskOptions {
  bootstrap?: unknown[];
  /** How long to look and wait for answers, in all (default MEETING_LOOK_MS). */
  ms?: number;
  /**
   * The workspace (its ID) whose meeting place is asked (0828: from a link someone gave), instead of the backup key's
   * topic, where your servers wait.
   */
  workspace?: string;
}

/**
 * A device's side, with the recovery key of the identity `id` in hand: the servers waiting at its backup key's topic
 * (or the devices at a workspace's meeting place, `workspace`) found, each asked, and what each said, opened and checked
 * (readMet). None found, or none that answered: an empty list.
 */
export async function askMeetingPoint(id: string, recovery: { secretKey: Buffer }, o: MeetingAskOptions = {}): Promise<MetAt[]> {
  const backupPair = backupKeyOf(recovery);
  const xwingPair = backupXwingOf(recovery);
  const backup = backupPair.publicKey.toString('hex');
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  const found: MetAt[] = [];
  const until = Date.now() + (o.ms ?? MEETING_LOOK_MS);
  try {
    const asking = new Set<Promise<void>>();
    const seen = new Set<string>();
    const lookup = dht.lookup(o.workspace !== undefined ? meetingPlaceOf(o.workspace, backup) : meetingTopic(backup));
    const stop = setTimeout(() => lookup.destroy(), Math.max(0, until - Date.now()));
    stop.unref?.();
    try {
      for await (const reply of lookup) {
        for (const peer of reply.peers ?? []) {
          const at = Buffer.from(peer.publicKey).toString('hex');
          if (seen.has(at)) continue;
          seen.add(at);
          while (asking.size >= ASK_AT_ONCE) await Promise.race(asking);
          const p: Promise<void> = askOne(dht, peer.publicKey, backup, backupPair.secretKey, Math.max(1000, until - Date.now()))
            .then((sealed) => {
              const met = sealed ? opened(sealed, id, backup, xwingPair) : null;
              if (met) found.push({ at, met });
            })
            .finally(() => asking.delete(p));
          asking.add(p);
        }
      }
    } catch {
      // Looked for as long as it may be: what was found is asked still.
    } finally {
      clearTimeout(stop);
    }
    await Promise.all(asking);
    return found;
  } finally {
    backupPair.secretKey.fill(0);
    xwingPair.secretKey.fill(0);
    await dht.destroy().catch(() => undefined);
  }
}

/** How long a server's web side is given to say the key it waits under. */
const INFO_MS = 10_000;

/**
 * The key a server waits under at the meeting point, as its web side says it (`/auth/api/info`, `meet`), by its address
 * as you would type it (`kuraa.example.org`, or a whole https:// address); null where it says none, or is not reached.
 */
export async function meetKeyAt(address: string): Promise<string | null> {
  const a = address.trim();
  let origin: string;
  try {
    const u = new URL(/^https?:\/\//i.test(a) ? a : `https://${a}`);
    origin = u.origin;
  } catch {
    return null;
  }
  try {
    const res = await fetch(`${origin}/auth/api/info`, { signal: AbortSignal.timeout(INFO_MS), headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const v = (await res.json()) as { meet?: unknown };
    return isHexKey(v?.meet) ? v.meet : null;
  } catch {
    return null;
  }
}

/**
 * One server asked, by the key it waits under at the meeting point (`at`, hex: as its web side's /info says it, `meet`),
 * where a device is given its address rather than finding it: what it said, opened and checked; null where it said
 * nothing for this key, or was not reached.
 */
export async function askMeetingAt(at: string, id: string, recovery: { secretKey: Buffer }, o: MeetingAskOptions = {}): Promise<Met | null> {
  if (!isHexKey(at)) return null;
  const backupPair = backupKeyOf(recovery);
  const xwingPair = backupXwingOf(recovery);
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  try {
    const sealed = await askOne(dht, Buffer.from(at, 'hex'), backupPair.publicKey.toString('hex'), backupPair.secretKey, o.ms ?? MEETING_LOOK_MS);
    return sealed ? opened(sealed, id, backupPair.publicKey.toString('hex'), xwingPair) : null;
  } finally {
    backupPair.secretKey.fill(0);
    xwingPair.secretKey.fill(0);
    await dht.destroy().catch(() => undefined);
  }
}

/** A sealed answer opened with the backup key's X-Wing half (0871), and checked (readMet); null where it is not one. */
function opened(sealed: string, id: string, backup: string, xwingPair: { publicKey: Buffer; secretKey: Buffer }): Met | null {
  const plain = openSealedTo(xwingPair, sealed, PURPOSE);
  if (!plain) return null;
  try {
    return readMet(JSON.parse(plain.toString('utf8')), id, backup);
  } catch {
    return null;
  }
}

/** One server asked, as the backup key's holder: its sealed answer, or null (none, refused, not reached within `ms`). */
function askOne(dht: HyperDHT, at: Buffer, backup: string, secret: Buffer, ms: number): Promise<string | null> {
  return new Promise((done) => {
    const socket = dht.connect(Buffer.from(at));
    let settled = false;
    const end = (sealed: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      done(sealed);
    };
    let timer = setTimeout(() => end(null), ms);
    timer.unref?.();
    socket.on('error', () => end(null));
    const ch = channelOn(socket, (m) => {
      const a = m as Answer | null;
      end(a?.t === 'met' && typeof a.sealed === 'string' && a.sealed.length <= MAX_ANSWER ? a.sealed : null);
    }, () => end(null));
    void socket.opened.then((open) => {
      if (!open || !socket.handshakeHash) return end(null);
      if (settled) return;
      clearTimeout(timer);
      timer = setTimeout(() => end(null), Math.min(ms, EXCHANGE_MS));
      timer.unref?.();
      // The secret used now, while it is in hand: asked over this connection alone.
      ch.send({ t: 'ask', backup, proof: xeddsaSign(secret, askMessage(socket.handshakeHash, backup)).toString('hex') } satisfies Ask);
    }, () => end(null));
  });
}

/**
 * What several servers (and members' devices, 0828) said, together: the longest log (each checked already, so each the same identity's), and each
 * workspace once, from every server that holds it (the first one's as it is copied; the others beside it).
 */
export function together(found: readonly MetAt[]): { person: string; name: string; events: KeyEvent[]; workspaces: { src: MetWorkspace; also: { key: string; name: string }[] }[]; you: NonNullable<Met['you']>[]; servers: Met['server'][]; members: Met['server'][] } | null {
  if (!found.length) return null;
  const longest = found.reduce((a, b) => (b.met.events.length > a.met.events.length ? b : a)).met;
  const workspaces = new Map<string, { src: MetWorkspace; also: { key: string; name: string }[] }>();
  for (const { met } of found) {
    for (const w of met.workspaces) {
      const had = workspaces.get(w.workspace.id);
      if (!had) workspaces.set(w.workspace.id, { src: w, also: [] });
      else if (had.src.from.key !== w.from.key && !had.also.some((d) => d.key === w.from.key)) had.also.push(w.from);
    }
  }
  return {
    person: longest.person,
    name: longest.name,
    events: longest.events,
    workspaces: [...workspaces.values()],
    you: found.flatMap(({ met }) => (met.you ? [met.you] : [])),
    servers: found.filter(({ met }) => !met.member).map(({ met }) => met.server),
    members: found.filter(({ met }) => met.member).map(({ met }) => met.server),
  };
}
