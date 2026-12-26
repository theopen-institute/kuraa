// What another device says on a link, checked once for its shape as it arrives (0613 2D, 0249's "one checked shape
// and bound"): one schema for each kind of message (`ControlMessage`, link.ts), and for each of a room's (rooms.ts),
// applied in `PeerLink.deliver` before anything takes it. A message not of its shape is dropped there, and said in the
// log; the handlers take messages of their shape, and check only what the shape cannot: who may say it, signatures,
// whether it is news.
//
// The schemas keep what they do not know of (loose objects): a device of a later release may say more, and what is
// passed on through others (a room's base, lead, pass) goes on whole. A kind of message, or of room message, this
// release does not know is dropped without a word, as before: a later release's.
//
// Some fields are read by readers of their own, which take what they can of them and leave the rest, and are only
// typed loosely here, so that a hello is never dropped for them: branches (link.ts, readHeads, readData), what a device
// offers (offers.ts), where it is woken (wake.ts), the records it sends or shows (records.ts, each a signed record
// checked as it is taken), work asked for (work.ts, read by its kind), a server device's ask (yoursAsk.ts), a view of a session
// (leadership.ts).
import * as z from 'zod';
import { commit, hexKey, signature } from './shapes.js';
import type { ControlMessage } from './link.js';

/** The longest a room's key (branch, path and type version, apart by NULs) and a session's id are taken (0136): longer than any made. */
export const ROOM_KEY_MOST = 16 * 1024;
export const SESSION_ID_MOST = 256;
/** The longest id a message names itself by (an ask and its answer, something passed on once). */
const ID_MOST = 64;

/** Bytes, as they come on the rooms and data channels (link.ts, roomFrame: Buffers). */
const bytes = z.custom<Buffer>((v) => v instanceof Uint8Array, 'not bytes');
/** Bytes of a length (a signature). */
const bytesOf = (n: number) => z.custom<Buffer>((v) => v instanceof Uint8Array && v.length === n, `not ${n} bytes`);
/**
 * The most bytes of a room's state vector taken (0807, 0136's open item): a pair of numbers (a Yjs client and its clock,
 * some 10 bytes) for each client that wrote in the session, a client for each time a page opened the document there: so
 * some 25,000 of them, far past any session. A device keeps those it is told by each writer and the last commits said
 * (CLAIMS_MOST), so a few MB at most, where a state vector of 15 MB (a frame's most) each was some hundreds.
 */
export const STATE_VECTOR_MOST = 256 * 1024;
const stateVector = z.custom<Buffer>((v) => v instanceof Uint8Array && v.length <= STATE_VECTOR_MOST, 'not a state vector');
const id = z.string().max(ID_MOST);
/** Branches, spaces or device data as a device says it has them (name → commit): read by readHeads and readData. */
const refs = z.record(z.string(), z.string());
// A field of any shape that may be left out is `z.unknown().optional()`: zod takes `z.unknown()` alone as one that must
// be there (a hello without `wake` would have been dropped).

const hello = z.looseObject({
  type: z.literal('hello'),
  workspace: z.string(),
  forkedFrom: z.string().nullish(),
  name: z.string().optional(),
  protocol: z.number().int().optional(),
  minProtocol: z.number().int().optional(),
  version: z.string().optional(),
  updatesItself: z.boolean().optional(),
  belongs: z.string().optional(),
  was: z.object({ key: z.string(), signature: z.string() }).optional(),
  link: z.string().optional(),
  merges: z.string(),
  rooms: z.number().int().optional(),
  digest: z.string(),
  heads: refs.optional(),
  refsSeq: z.number().optional(),
  packs: z.number().optional(),
  offers: z.array(z.unknown()).optional(),
  wake: z.unknown().optional(),
  spaces: refs.optional(),
  data: refs.optional(),
  sealed: refs.optional(),
  relay: z.string().optional(),
  relayPublic: z.boolean().optional(),
  relays: z.array(z.string()).optional(),
  tcp: z.array(z.string()).optional(),
  dht: z.string().optional(),
  proof: z.array(z.unknown()).optional(),
  signer: z.string().optional(),
  linkProof: z.string().optional(),
  holderProof: z.string().optional(),
});

const welcome = z.looseObject({
  type: z.literal('welcome'),
  name: z.string(),
  members: z.array(z.looseObject({ key: hexKey, name: z.string() })),
  branch: z.string(),
  records: z.array(z.unknown()),
  secret: z.string().regex(/^[0-9a-f]{32,128}$/).optional(),
  parts: z.number().int().positive().optional(),
});

/** A room's messages (rooms.ts), by their op. */
const room = <Op extends string, S extends z.ZodRawShape>(op: Op, shape: S) =>
  z.looseObject({ type: z.literal('room'), op: z.literal(op), key: z.string().max(ROOM_KEY_MOST), ...shape });
const session = z.string().min(1).max(SESSION_ID_MOST);
const roomOps = {
  open: room('open', { session, sv: stateVector.optional(), base: commit.nullish(), people: z.array(z.unknown()).optional(), was: z.string().max(SESSION_ID_MOST).optional(), leader: hexKey.nullish() }),
  sync: room('sync', { session, sv: stateVector.optional(), update: bytes.optional(), base: commit.nullish(), people: z.array(z.unknown()).optional(), leader: hexKey.nullish() }),
  // Signed by the device it was made on (0807, `sig`); or a sync's changes, passed on (`sync`).
  update: room('update', { update: bytes, by: z.unknown().optional(), origin: hexKey.optional(), sig: bytesOf(64).optional(), sync: z.literal(true).optional() }),
  awareness: room('awareness', { update: bytes }),
  close: room('close', { base: commit.nullish(), at: stateVector.optional() }),
  base: room('base', { session, commit, sv: stateVector.optional(), handover: z.boolean().optional(), at: stateVector.optional(), by: hexKey.optional(), id: id.optional() }),
  want: room('want', { id }),
  state: room('state', { id, session: z.string().max(SESSION_ID_MOST).nullish(), state: bytes.optional(), base: commit.nullish() }),
  version: room('version', { id, message: z.string().max(2000), to: hexKey.optional(), from: hexKey.optional() }),
  versioned: room('versioned', { id, commit: commit.nullable(), to: hexKey.optional(), from: hexKey.optional() }),
  view: room('view', { session, device: hexKey, seq: z.number(), sees: z.array(z.unknown()), holds: z.unknown().optional(), leader: hexKey.nullish(), paused: z.boolean().optional() }),
  views: room('views', { session, views: z.array(z.unknown()) }),
  lead: room('lead', { session, id, from: hexKey, to: hexKey, base: commit.nullish(), at: stateVector.optional(), sig: signature.optional() }),
  pass: room('pass', { session, id, over: hexKey, to: hexKey, sig: signature.optional() }),
};

/** One schema for each kind of message on a link. */
const kinds = {
  hello,
  welcome,
  refs: z.looseObject({ type: z.literal('refs'), heads: refs.optional(), data: refs.optional(), spaces: refs.optional(), sealed: refs.optional(), refsSeq: z.number().optional() }),
  records: z.looseObject({ type: z.literal('records'), records: z.array(z.unknown()), unheld: z.array(hexKey).optional() }),
  ops: z.looseObject({ type: z.literal('ops'), ids: z.array(hexKey) }),
  want: z.looseObject({ type: z.literal('want'), have: z.array(z.string()), reply: z.boolean().optional() }),
  also: z.looseObject({ type: z.literal('also'), entries: z.array(z.looseObject({ t: z.string(), k: hexKey })) }),
  present: z.looseObject({ type: z.literal('present'), keys: z.array(hexKey) }),
  health: z.looseObject({ type: z.literal('health'), freeBytes: z.number().nonnegative().optional(), lastFetch: z.number().nonnegative().optional(), lowOnSpace: z.boolean().optional(), web: z.string().optional(), logs: z.record(z.string(), z.number().int().nonnegative()).optional(), chains: z.record(z.string(), z.string()).optional() }),
  // What is asked, under its kind's name, is that kind's to read (work.ts).
  work: z.looseObject({ type: z.literal('work'), id }),
  worked: z.looseObject({ type: z.literal('worked'), id, ok: z.boolean(), why: z.string().optional(), record: z.record(z.string(), z.unknown()).optional() }),
  'work-stop': z.looseObject({ type: z.literal('work-stop'), path: z.string().min(1) }),
  'work-unwanted': z.looseObject({ type: z.literal('work-unwanted'), id }),
  yours: z.looseObject({ type: z.literal('yours'), id: z.string().max(40), ask: z.unknown() }),
  'yours-answer': z.looseObject({ type: z.literal('yours-answer'), id: z.string().max(40), ok: z.boolean(), why: z.string().optional(), answer: z.unknown().optional() }),
  bye: z.looseObject({ type: z.literal('bye'), reason: z.string() }),
  room: z.looseObject({ type: z.literal('room'), op: z.string() }),
  data: z.looseObject({ type: z.literal('data'), shelf: z.string(), frame: z.object({ meta: z.record(z.string(), z.unknown()), data: z.array(bytes) }) }),
  // TRANSITION(0868, until 0.35): the pack logs' message, with sealedPacks.ts.
  'pack-logs': z.looseObject({ type: z.literal('pack-logs'), logs: z.array(z.unknown()) }),
  // The workspace's secret, handed to a device in (0916, node.ts handSecret).
  secret: z.looseObject({ type: z.literal('secret'), secret: z.string().regex(/^[0-9a-f]{64}$/) }),
  'space-keys': z.looseObject({ type: z.literal('space-keys'), have: z.record(z.string(), hexKey).optional(), records: z.array(z.unknown()).optional(), reply: z.boolean().optional() }),
} satisfies { [K in ControlMessage['type']]: z.ZodType<Extract<ControlMessage, { type: K }>> };

/** What became of a message checked: taken (of its shape), dropped as not of it (`why`), or of a kind not known here. */
export type Checked = { m: ControlMessage } | { why: string } | { unknown: true };

/** The first thing wrong with a value, as zod says it, in a few words: the field, and what. */
function whyNot(e: z.ZodError): string {
  const i = e.issues[0];
  return i ? `${i.path.join('.') || 'it'}: ${i.message}`.slice(0, 200) : 'not of its shape';
}

/** A message from another device, checked against the schema of its kind (and a room's, of its op). */
export function checkMessage(v: unknown): Checked {
  const type = v && typeof v === 'object' ? (v as { type?: unknown }).type : undefined;
  if (typeof type !== 'string' || !Object.hasOwn(kinds, type)) return { unknown: true };
  const schema = type === 'room' ? roomSchema((v as { op?: unknown }).op) : kinds[type as keyof typeof kinds];
  if (!schema) return { unknown: true };
  const r = schema.safeParse(v);
  return r.success ? { m: r.data as ControlMessage } : { why: whyNot(r.error) };
}

function roomSchema(op: unknown): z.ZodType | null {
  return typeof op === 'string' && Object.hasOwn(roomOps, op) ? roomOps[op as keyof typeof roomOps] : null;
}
