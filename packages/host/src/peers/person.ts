// A person's keys (docs/decisions/0035-identities-and-signing-keys.md,
// 0066-permissions-without-a-centre.md).
//
// - Their identity: a stable ID (kel.ts: the hash of its first event) with a
//   key that may change. One per person, kept outside any workspace
//   (~/.kuraa/person.json, or KURAA_PERSON), with its log of events. It signs
//   no commits: it vouches for their signing keys, and revokes them. Taken to
//   another computer (export, import), that one can vouch for its own key.
// - Its recovery key: the key the identity committed to, the one that may
//   replace its key (lost, or stolen). Made beside it (recovery.json; its secret
//   half in the system's key store where the app has one, 0577), to be copied
//   somewhere safe and then removed from this computer (recoverySaved): while it
//   is here, whoever takes the computer takes both, and losing it loses both.
// - Their signing key on each computer (below): what signs their commits there.
import { AsyncLocalStorage } from 'node:async_hooks';
import { copyFile, mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import crypto from 'hypercore-crypto';
import { approveDeviceMessage, approveMessage, approveWhoDeviceMessage, approveWhoMessage, keyNameMessage, revokeKeyMessage, vouchMessage } from './records.js';
import { eventHash, incept, move, moveBody, moveText, nextDigest, readEvent, resolve, rotate, vouchCounts, type IdentityState, type KeyEvent, type Move, type UnsignedMove } from './kel.js';
import { P256_KEY, ED25519_KEY, edSigner, verifyHex } from './keyKinds.js';
import type { PresentVouch } from './present.js';
import { createOnly, keyFromSecret, keyJson, writePrivate, type KeyPair } from '../keys.js';
import { renameOver, writeAtomic } from '../files.js';
import { systemKeyStore } from '../credentials.js';
import { createPairOnly, forgetKeyFile, outOfStore, readPair, signingPair, SIGNING, storedPair, writePair, type StoredPair } from '../storedKeys.js';
import { HttpError } from '../errors.js';

export interface Person {
  name: string;
  /** The identity's key now: what it signs with. */
  publicKey: Buffer;
  /**
   * Its secret half, where this computer has it in hand (0454): from the file (development, a host with no app), held in
   * memory, or a line pasted for this act; null where it has none (identityKeyOf says so), or where it is in the
   * system's key store (`inStore`), read only for an act the person starts (0578: identityKey).
   */
  secretKey: Buffer | null;
  /**
   * The name of its secret half in the system's key store, where it is kept there (0454) and not in hand: read only for
   * an act the person starts, asking for their presence (0578: unlocked, identityKey). `holdsIdentity` says either.
   */
  inStore?: { name: string; file: string };
  /** The identity's ID: never changes. */
  id: string;
  /** Its log (kel.ts), as this computer knows it. */
  events: KeyEvent[];
  /**
   * Kept here and nowhere else (0454): made here, moved here, or kept only here when asked. An identity copied to
   * several devices before (a line pasted, an older Kuraa) is not, until it is moved to a key made here.
   */
  only?: boolean;
}

/**
 * Where this computer keeps its one person's key (KURAA_PERSON, else ~/.kuraa/person.json): on a device several
 * people use, the first person's, beside which the others' folders are (0402).
 */
export function homePersonFile(): string {
  return process.env.KURAA_PERSON || join(homedir(), '.kuraa', 'person.json');
}

/** Whether this process keeps several people, each hub given whose it is (0479): then no one is "the" person. */
let several = false;

/**
 * Where this computer keeps its person's key (homePersonFile). Refused in a process that keeps several people (0479,
 * `severalPeople`), where each hub is given its person's file: a default would be the first person's, and so act as
 * them for someone else.
 */
export function personFile(): string {
  if (several) throw new Error('This device keeps several people: whose keys are these? Each hub is given its person’s file (0479)');
  return homePersonFile();
}

/** From now on this process keeps several people (0479): personFile() is refused, each hub given its own. `false`: tests, after. */
export function severalPeople(on = true): void {
  several = on;
}

/**
 * This device's own people (0402, 0479), by their folder: what their names in the key store begin with, and where what
 * the store does with theirs is said (their hub's log).
 */
const peopleHere = new Map<string, { prefix: string; log?: (m: string) => void }>();

/**
 * The person kept at `file` is one of this device's own (DeviceHub), whose names in the key store begin with `prefix`
 * (`people/<folder>/`, nothing for the first person): their identity's key goes in the store, not a seat's file.
 */
export function personHere(file: string, prefix: string, log?: (m: string) => void): void {
  peopleHere.set(dirname(file), { prefix, ...(log ? { log } : {}) });
}

/**
 * What a name in the key store begins with for something kept at `path` (a person's file, a credential beside it): its
 * person's prefix, and its path from their folder; null where it is no person's of this device's (a seat's, a file
 * elsewhere).
 */
export function keyStorePlace(path: string): { prefix: string; rel: string; log?: (m: string) => void } | null {
  // The nearest person's folder: the first person's holds everyone else's (`people/<folder>/` beside their keys).
  let found: { prefix: string; rel: string; log?: (m: string) => void } | null = null;
  for (const [dir, { prefix, log }] of peopleHere) {
    const rel = relative(dir, path);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel) && (!found || rel.length < found.rel.length)) found = { prefix, rel, ...(log ? { log } : {}) };
  }
  if (found) return found;
  if (several) return null;
  const rel = relative(dirname(homePersonFile()), path);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? { prefix: '', rel } : null;
}

/** Where this computer keeps the identity's recovery key until the person says it is saved elsewhere. */
export function recoveryFile(person = personFile()): string {
  return join(dirname(person), 'recovery.json');
}

/**
 * The recovery key waiting to be saved (0577), kept as this device's keys are (0576, storedKeys.ts): its secret half in
 * the system's key store as `recovery/<public key>` where the app has one, the file keeping the public half and the
 * name; files alone where there is no app. A file that cannot be read is never written over.
 */
const RECOVERY: StoredPair = { kind: 'recovery', pair: keyFromSecret, damaged: 'refuse', confirm: 'use your recovery key' };

/** Whether `f` keeps a key's secret half itself (from before the key store kept it), not only its name there. */
async function secretInFile(f: string): Promise<boolean> {
  try {
    return typeof (JSON.parse(await readFile(f, 'utf8')) as { secretKey?: unknown }).secretKey === 'string';
  } catch {
    return false;
  }
}

/** The public half of the recovery key kept in `f`, read without its secret half; null where none is kept there. */
async function recoveryPublicAt(f: string): Promise<string | null> {
  try {
    const v = JSON.parse(await readFile(f, 'utf8')) as { publicKey?: unknown; secretKey?: unknown };
    if (typeof v.publicKey === 'string' && /^[0-9a-f]{64}$/.test(v.publicKey)) return v.publicKey;
    return keyFromSecret(v.secretKey)?.publicKey.toString('hex') ?? null;
  } catch {
    return null;
  }
}

/**
 * The next recovery key (recovery.next.json) put in recovery.json's place (0453, M4): the key that was there, used in
 * the recovery (its secret the identity's key now, kept as that), taken out of the key store.
 */
async function takeNextRecovery(file: string): Promise<void> {
  const was = await readFile(recoveryFile(file), 'utf8').then((t) => (JSON.parse(t) as { keyStore?: unknown }).keyStore, () => null);
  const next = await readFile(nextRecoveryFile(file), 'utf8').then((t) => (JSON.parse(t) as { keyStore?: unknown }).keyStore, () => null);
  await renameOver(nextRecoveryFile(file), recoveryFile(file));
  if (typeof was === 'string' && was !== next) await outOfStore(was, recoveryFile(file));
}

/**
 * The person's word that the recovery key is kept elsewhere (0453, M4): the digest it was committed to by, so a key
 * missing here reads as missing, not saved, unless they said it was saved (and a recovery since asks again).
 */
function savedMarkFile(person: string): string {
  return join(dirname(person), 'recovery-saved.json');
}

/**
 * That the recovery key was made on this computer (0453, M4), by the digest it was committed to by: only here can it be
 * missing; elsewhere it is wherever the identity was made.
 */
function madeMarkFile(person: string): string {
  return join(dirname(person), 'recovery-made.json');
}

const markOf = (f: string) => readFile(f, 'utf8').then((t) => (JSON.parse(t) as { next?: unknown }).next, () => null);
const lastNext = (p: Person) => p.events[p.events.length - 1]!.next;

/** The next recovery key, written before the identity that commits to it (0453, M4), until it takes recovery.json's place. */
function nextRecoveryFile(person: string): string {
  return join(dirname(person), 'recovery.next.json');
}

/** A log, checked: its events, its ID, and that `key` (where given) is its key now. Null if not. */
function checkLog(list: unknown, key: KeyPair | null): { id: string; events: KeyEvent[]; current: string } | null {
  if (!Array.isArray(list)) return null;
  const state = resolve(list.map(readEvent).filter((e): e is KeyEvent => !!e));
  if (!state || state.disputed || (key && state.current !== key.publicKey.toString('hex'))) return null;
  return { id: state.id, events: state.events, current: state.current };
}

// Where the identity's secret half is kept (0454) -------------------------------
//
// On a device's app: in the system's key store (the Keychain, Credential Manager, the Secret Service; this device only),
// never in a file: person.json keeps the name and the log, the public half, and the name of its secret in the store.
// Where the app has no key store, nowhere: the person keeps the identity line and pastes it for an act that needs it
// (withIdentityLine: held for that act, never written), and one made or brought here is held in memory until the host
// stops. Development (`KURAA_PERSON`) and a host with no app (a server's, the command line's, `pnpm dev`) keep it in
// the file, as before; a person kept in a file from before is moved to the store as it is first read (where there is
// none, it stays in its file until there is: the only copy is never let go of).

/** Where the identity's secret half is kept: the system's key store, its file, or memory alone. */
export type IdentityHome = 'store' | 'file' | 'memory';

let underApp = false;
let development = false;

/**
 * Whether this host runs under a device's app (set by the hub, 0454), where the identity's key is never written to a
 * file; `dev`, that it is development all the same (`KURAA_PERSON`, the tests'), which keeps it in its file.
 */
export function identityUnderApp(app: boolean, dev = !!process.env.KURAA_PERSON): void {
  underApp = app;
  development = dev;
}

/** Where the identity kept at `file` keeps its secret half. Another file than this computer's (a seat's) keeps it there. */
export function identityHome(file = personFile()): IdentityHome {
  const ours = peopleHere.has(dirname(file)) || (!several && file === homePersonFile());
  if (!underApp || development || !ours) return 'file';
  return systemKeyStore() ? 'store' : 'memory';
}

/**
 * Whether this device's own keys kept in `dir` (a person's folder: its signing key, box key and settings keys, 0576)
 * keep their secret halves in the key store: where the identity's would (identityHome), never in memory alone.
 */
export function deviceKeysInStore(dir: string): boolean {
  const ours = peopleHere.has(dir) || (!several && dir === dirname(homePersonFile()));
  return underApp && !development && ours && !!systemKeyStore();
}

/** Secret halves made or brought here with nowhere to keep them, by public key: until the host stops. */
const heldHere = new Map<string, Buffer>();
/** Identity keys pasted for the act in hand (withIdentityLine). */
const pastedNow = new AsyncLocalStorage<KeyPair[]>();

/**
 * Said where an act needs the identity's key and this computer has none: the person pastes their identity line, and
 * the page asks again with it (`x-kuraa-identity`: pastedFor). 428, saying `needIdentity`.
 */
export class IdentityKeyNeeded extends HttpError {
  readonly needIdentity = true;
  constructor(message = 'Your identity’s key is not kept on this device: paste your identity line to do this') {
    super(428, message);
  }
}

/** The header a request carries an identity line pasted in (withIdentityLine), for that request alone. */
export const IDENTITY_LINE_HEADER = 'x-kuraa-identity';

/** Answer a request with the identity line it carries, if any (IDENTITY_LINE_HEADER); refused (400) where it is not one. */
export function pastedFor<T>(headers: Record<string, string | string[] | undefined>, act: () => Promise<T>): Promise<T> {
  const line = headers[IDENTITY_LINE_HEADER];
  if (typeof line !== 'string' || !line) return act();
  try {
    return withIdentityLine(line, act);
  } catch (e) {
    return Promise.reject(new HttpError(400, (e as Error).message));
  }
}

/**
 * The identity's key pair, in hand, to sign with; IdentityKeyNeeded where this computer has not its secret half, and
 * IdentityNotAsked where it is in the key store, not read for an act (0578: identityKey, unlocked).
 */
export function identityKeyOf(p: Person): KeyPair {
  if (!p.secretKey) throw p.inStore ? new IdentityNotAsked() : new IdentityKeyNeeded();
  return { publicKey: p.publicKey, secretKey: p.secretKey };
}

/**
 * Do `act` with the identity line pasted (exportPerson's), its key held for that act alone and never written: what
 * reads the identity in it finds its secret half, where the line's key is the identity's now.
 */
export function withIdentityLine<T>(line: string, act: () => Promise<T>): Promise<T> {
  const { key } = decodeLine(line, 'kuraa-id', 'an identity');
  return pastedNow.run([...(pastedNow.getStore() ?? []), key], act);
}

/**
 * Do `act` with the identity's key given by the server keeping it (0611: lent for the password), held for that act
 * alone and never written, as a line pasted is.
 */
export function withIdentityKey<T>(secret: string, act: () => Promise<T>): Promise<T> {
  const key = keyFromSecret(secret);
  if (!key) throw new Error('That is not your identity’s key');
  return pastedNow.run([...(pastedNow.getStore() ?? []), key], act);
}

// The person's presence for an act (0578) ----------------------------------------
//
// Where the identity's key is in the system's key store, it is read only for an act the person has just started
// (adding a device, Move…, approving a sign-in, removing a device, copying the identity's line…), and the app asks
// them first that it is them (Touch ID or the Mac's password, Face ID or the passcode, Windows Hello: the platform's
// `keyStore.unlock`), its dialog saying what the act is. Read once for the act, held for it alone (identityAct), then
// let go of: the host keeps it in memory no longer. What runs without the person (syncing, saying this device's key in
// a workspace, asking your servers) never reads it: this device's own signing key says it, vouched for by the identity
// once (vouchOwn), as a device vouched for by the holder does.

/** Whether this device holds the identity's key: in hand (file, memory, pasted), or in the key store (`inStore`). */
export const holdsIdentity = (p: Person): boolean => !!p.secretKey || !!p.inStore;

/** An act the person started (identityAct): what the system's dialog says of it, and the identity keys read for it. */
interface Act {
  reason: string;
  keys: Map<string, Buffer>;
  over: boolean;
}
const acting = new AsyncLocalStorage<Act>();

/**
 * Keys read for an approval on a server lent to the next act with the same tag (identityAct's `lend`, `borrow`): asking
 * whether a sign-in is yours and approving it are two requests, one act, asked for once. For as long as the code itself
 * is good for (two minutes, 0454), or until it is approved.
 */
const lent = new Map<string, { keys: Map<string, Buffer>; timer: NodeJS.Timeout }>();
const LENT_MS = 120_000;

/**
 * Do `act`, which the person has just started, in which the identity's key may be read from the key store (identityKey),
 * asking for their presence at most once, the system's dialog saying `reason` (it finishes "Kuraa is trying to …").
 * Whatever was read is let go of as it ends. `lend`: kept for the next act with that tag (two minutes at most);
 * `borrow`: taken from the act before with that tag, and not lent on.
 */
export async function identityAct<T>(reason: string, act: () => Promise<T>, o: { lend?: string; borrow?: string } = {}): Promise<T> {
  const a: Act = { reason, keys: new Map(), over: false };
  const tag = o.borrow ?? o.lend;
  const before = tag ? lent.get(tag) : undefined;
  if (before && tag) {
    clearTimeout(before.timer);
    lent.delete(tag);
    for (const [k, v] of before.keys) a.keys.set(k, v);
  }
  try {
    return await acting.run(a, act);
  } finally {
    a.over = true;
    if (o.lend && !o.borrow && a.keys.size) {
      const keys = new Map(a.keys);
      const tag = o.lend;
      lent.set(tag, { keys, timer: setTimeout(() => lent.delete(tag), LENT_MS).unref() });
    }
    a.keys.clear();
  }
}

/** The act in hand, if any and not over. */
const actNow = (): Act | null => {
  const a = acting.getStore();
  return a && !a.over ? a : null;
};

/** A key in hand for the act in hand (made, recovered, pasted, read): not asked for again in it. */
function remember(key: KeyPair): void {
  actNow()?.keys.set(key.publicKey.toString('hex'), key.secretKey);
}

/** The identity's key where it is in hand without asking: its file, memory, a line pasted, or read for the act in hand. Null where not. */
export function identityInHand(p: Person): KeyPair | null {
  if (p.secretKey) return { publicKey: p.publicKey, secretKey: p.secretKey };
  const read = actNow()?.keys.get(p.publicKey.toString('hex'));
  return read ? { publicKey: p.publicKey, secretKey: read } : null;
}

/** Refused (403) where the person did not say it was them when asked (0578): nothing was done. Its kind, for the page's words. */
export class IdentityNotConfirmed extends HttpError {
  readonly code = 'KURAA_NOT_CONFIRMED';
  constructor() {
    super(403, 'You did not confirm it was you, so nothing was done');
  }
}

/**
 * Asked for the identity's key in the key store outside an act the person started (0578): something that runs without
 * them, which must say what it says another way (this device's vouched key), never ask.
 */
export class IdentityNotAsked extends Error {
  constructor() {
    super('Your identity’s key is read only for something you do yourself');
  }
}

/**
 * The identity's key, to sign with: in hand, or read from the key store for the act in hand (identityAct), asking for the
 * person's presence once in it. IdentityKeyNeeded where this device has it nowhere; IdentityNotConfirmed where they
 * declined; IdentityNotAsked outside an act.
 */
export async function identityKey(p: Person): Promise<KeyPair> {
  const inHand = identityInHand(p);
  if (inHand) return inHand;
  if (!p.inStore) throw new IdentityKeyNeeded();
  const a = actNow();
  const ks = systemKeyStore();
  if (!a) throw new IdentityNotAsked();
  if (!ks) throw new IdentityKeyNeeded();
  let text: string | null;
  try {
    text = ks.store.unlock ? await ks.store.unlock(p.inStore.name, a.reason) : await ks.store.get(p.inStore.name);
  } catch (e) {
    if ((e as { presenceDeclined?: unknown }).presenceDeclined === true) throw new IdentityNotConfirmed();
    ks.log(`identity: the key store did not give its key: ${(e as Error).message}`);
    throw new HttpError(500, `The system's key store did not give your identity’s key: ${(e as Error).message}`);
  }
  const k = keyFromSecret(text);
  if (!k || !k.publicKey.equals(p.publicKey)) throw new HttpError(500, 'The system’s key store does not have your identity’s key as this device knows it');
  a.keys.set(p.publicKey.toString('hex'), k.secretKey);
  // This device's own vouch made as the identity is now (its key, its name), while the key is in hand (vouchOwn).
  await vouchOwn({ ...p, secretKey: k.secretKey }, p.inStore.file).catch((e: Error) => ks.log(`identity: this device’s own vouch not kept: ${e.message}`));
  return k;
}

/** `p` with its key in hand for the act in hand (identityKey), for what signs at once (vouchFor, approveFor, moveOffer…). */
export async function unlocked(p: Person): Promise<Person> {
  const k = await identityKey(p);
  return { ...p, secretKey: k.secretKey };
}

/**
 * This device's own signing key vouched for by the identity it keeps in the key store (0578), kept beside it as a device
 * vouched for keeps its vouch (vouched.json): what it says in each workspace and to your servers without asking for the
 * key. Made again where the identity's key or name is not the one it was made with. Only where the key store keeps the
 * identity: a file or memory has it in hand.
 */
async function vouchOwn(p: Person, file: string): Promise<void> {
  if (!p.secretKey || identityHome(file) !== 'store') return;
  const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
  const now = await vouchedHere(file);
  if (now && now.id === p.id && now.personKey === p.publicKey.toString('hex') && now.name === p.name && !now.held) return;
  await writePrivate(vouchedFile(file), JSON.stringify(vouchFor(p, signing)));
}

/**
 * A vouch for this device's signing key by the identity's key now, as a workspace already has it (0578: kept before
 * this device kept one of its own), kept as its own; whether it was. Only where the key store keeps the identity.
 */
export async function keepOwnVouch(v: Vouched, file = personFile()): Promise<boolean> {
  const p = await readPerson(file);
  if (!p?.inStore || v.id !== p.id || v.personKey !== p.publicKey.toString('hex') || v.held) return false;
  const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
  if (!readVouched({ ...v, events: p.events }, signing)) return false;
  await writePrivate(vouchedFile(file), JSON.stringify({ ...v, events: p.events }));
  return true;
}

/**
 * This device's signing key vouched for by `key`, the identity's key now, held for an act (a vault opened, 0620), and
 * kept as its own vouch: what it shows the vault's server of itself. The vouch, or null where `key` is not the identity's.
 */
export async function keepVouchBy(key: KeyPair, file = personFile()): Promise<Vouched | null> {
  const p = await readPerson(file);
  if (!p || !p.publicKey.equals(key.publicKey) || holdsIdentity(p)) return null;
  const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
  const v = vouchFor({ ...p, secretKey: key.secretKey }, signing);
  await writePrivate(vouchedFile(file), JSON.stringify(v));
  return v;
}

/** Whether the identity kept in the key store has a name its own vouch does not say yet (renamed: Say it, 0578). */
async function nameToSay(p: Person, file: string): Promise<boolean> {
  if (!p.inStore) return false;
  const v = await vouchedHere(file);
  return !!v && v.id === p.id && v.name !== p.name;
}

/**
 * The identity's name as it is now said by its key, for this device's own key (0578: renamed while its key is in the
 * key store, 0292): asks for the person's presence in the act in hand.
 */
export async function sayName(file = personFile()): Promise<void> {
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  await vouchOwn(await unlocked(p), file);
}

type Kept = { name?: unknown; secretKey?: unknown; events?: unknown; keyStore?: unknown; id?: unknown; only?: unknown };

async function keptAt(file: string): Promise<Kept | null> {
  try {
    const v = JSON.parse(await readFile(file, 'utf8')) as unknown;
    return v && typeof v === 'object' ? (v as Kept) : null;
  } catch {
    return null;
  }
}

/**
 * The secret half of `current`, where it is in hand: pasted for this act, the file, memory. Or the name of it in the
 * system's key store, where this device's app keeps it there (identityHome): never read here (0578), only for an act the
 * person starts, asking for their presence (identityKey). Neither under `pnpm dev` beside the app (0575): its line is
 * asked for.
 */
function secretOf(kept: Kept, current: string, file: string): { secretKey: Buffer | null; inStore?: { name: string; file: string } } {
  const pasted = pastedNow.getStore()?.find((k) => k.publicKey.toString('hex') === current);
  if (pasted) return { secretKey: pasted.secretKey };
  const inFile = keyFromSecret(kept.secretKey);
  if (inFile && inFile.publicKey.toString('hex') === current) return { secretKey: inFile.secretKey };
  const held = heldHere.get(current);
  if (held) return { secretKey: held };
  const named = typeof kept.keyStore === 'string' && (kept.keyStore === `identity/${current}` || kept.keyStore.endsWith(`/identity/${current}`));
  if (named && identityHome(file) === 'store') return { secretKey: null, inStore: { name: kept.keyStore as string, file } };
  return { secretKey: null };
}

export async function readPerson(file = personFile()): Promise<Person | null> {
  const p = await keptAt(file);
  if (!p || typeof p.name !== 'string') return null;
  const k = keyFromSecret(p.secretKey);
  if (p.events === undefined) return k ? upgrade(file, p.name, k) : null;
  const log = checkLog(p.events, k);
  if (!log) return null;
  const person: Person = { name: p.name, id: log.id, events: log.events, publicKey: Buffer.from(log.current, 'hex'), ...secretOf(p, log.current, file), ...(p.only === true ? { only: true } : {}) };
  // Kept in its file from before, where a key store is to keep it now: moved, and the file written without it. Never
  // to memory alone (an app with no key store): that would lose the only copy when Kuraa closes.
  if (k && identityHome(file) === 'store') {
    await write(file, person).catch((e: Error) => systemKeyStore(file)?.log(`identity: not yet moved to the key store: ${e.message}`));
  }
  return person;
}

/**
 * An identity kept before identities had logs: given one, from its key and a
 * recovery key made now. The same for every process upgrading it at once: the
 * recovery key is made once (keys.ts), and the first event is dated 0.
 */
async function upgrade(file: string, name: string, k: KeyPair): Promise<Person> {
  const recovery = await storedPair(recoveryFile(file), RECOVERY, () => crypto.keyPair());
  const events = [incept(k, recovery, 0)];
  const p: Person = { name, ...k, ...logOf(events, k) };
  await write(file, p);
  return p;
}

/**
 * What person.json says of `p`, its secret half kept where it is to be first (identityHome): in the file only there;
 * in the key store, named by its public key, the file naming it; in memory. `before`: what the file said, whose
 * key-store name stays where this computer has not the secret half (another program's host, `pnpm dev`, beside the app).
 */
async function personBody(file: string, p: Person, before: Kept | null): Promise<{ body: string; stored: string | null }> {
  const fields = { name: p.name, id: p.id, events: p.events, ...(p.only && holdsIdentity(p) ? { only: true } : {}) };
  const pub = p.publicKey.toString('hex');
  const home = identityHome(file);
  if (home === 'file' && p.secretKey) return { body: keyJson({ publicKey: p.publicKey, secretKey: p.secretKey }, fields), stored: null };
  if (home === 'store' && p.secretKey) {
    const ks = systemKeyStore()!;
    const name = `${keyStorePlace(file)?.prefix ?? ''}identity/${pub}`;
    await ks.store.set(name, p.secretKey.toString('hex'));
    return { body: JSON.stringify({ ...fields, publicKey: pub, keyStore: name }), stored: name };
  }
  if (home === 'memory' && p.secretKey) heldHere.set(pub, p.secretKey);
  const named = before && before.id === p.id && typeof before.keyStore === 'string' && before.keyStore.endsWith(`/${pub}`) ? { keyStore: before.keyStore } : {};
  return { body: JSON.stringify({ ...fields, publicKey: pub, ...named }), stored: null };
}

/** The identity written beside its file and renamed over it (0453, M5): the only copy of its key is never half written. */
async function write(file: string, given: Person): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const before = await keptAt(file);
  // A key in hand only for this request (a line pasted, or lent by the server keeping the identity, 0611), which this
  // device did not keep before: never written, here or in the key store, whatever act writes the person meanwhile.
  const p = given.secretKey && lentOnly(given, before) ? { ...given, secretKey: null } : given;
  const { body, stored } = await personBody(file, p, before);
  // Beside it, flushed, then renamed over it (0473, L1: writeAtomic), so neither a crash nor a power cut leaves it
  // half written or empty.
  await writeAtomic(file, body, { mode: 0o600 });
  // The same identity's key before (moved, recovered) taken out of the store; another identity's stays, kept aside.
  const ks = systemKeyStore();
  if (ks && stored && before?.id === p.id && typeof before.keyStore === 'string' && before.keyStore !== stored) await ks.store.remove(before.keyStore).catch(() => undefined);
  // Its key in hand (made, moved, recovered, pasted): the act in hand has it, and this device's own key is vouched for
  // by it, for what is said without asking (0578).
  if (p.secretKey) {
    remember({ publicKey: p.publicKey, secretKey: p.secretKey });
    await vouchOwn(p, file);
  }
}

/** Whether `p`'s key is in hand only as pasted or lent for this request: not in the file, memory or key store before. */
function lentOnly(p: Person, before: Kept | null): boolean {
  const pub = p.publicKey.toString('hex');
  if (!pastedNow.getStore()?.some((k) => k.publicKey.toString('hex') === pub)) return false;
  if (keyFromSecret(before?.secretKey)?.publicKey.toString('hex') === pub || heldHere.has(pub)) return false;
  const named = before?.keyStore;
  return !(typeof named === 'string' && (named === `identity/${pub}` || named.endsWith(`/identity/${pub}`)));
}

/** Made only where no identity is kept (createOnly), its secret half kept first where it is kept (personBody): false, and that undone, where one was. */
async function createOnlyPerson(file: string, p: Person): Promise<boolean> {
  const { body, stored } = await personBody(file, p, null);
  if (await createOnly(file, body)) {
    if (p.secretKey) await vouchOwn(p, file);
    return true;
  }
  if (stored) await systemKeyStore()?.store.remove(stored).catch(() => undefined);
  return false;
}

/**
 * Give the identity kept at `file` a new name (0292: the name in your settings), its keys and log as they are; null
 * where none is kept here. Written beside it and renamed over it, so the key in it is never half written.
 */
export async function renamePerson(name: string, file = personFile()): Promise<Person | null> {
  const to = name.trim();
  if (!to) throw new Error('A person needs a name');
  const p = await readPerson(file);
  if (!p || p.name === to) return p;
  const renamed: Person = { ...p, name: to };
  await write(file, renamed);
  return renamed;
}

/** Move a file aside (`<file>.replaced-<time>`), keeping it: a key in it may be the only copy. */
async function aside(file: string): Promise<void> {
  try {
    await rename(file, `${file}.replaced-${Date.now()}`);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}

/** A new person's identity, kept at `file`, with its recovery key beside it; refused if there is one already (it would be lost). */
export async function createPerson(name: string, file = personFile()): Promise<Person> {
  if (!name.trim()) throw new Error('A person needs a name');
  if (await readPerson(file)) throw new Error(`There is a person's key already: ${file}`);
  const k = crypto.keyPair();
  const recovery = crypto.keyPair();
  const events = [incept(k, recovery)];
  const p: Person = { name: name.trim(), ...k, ...logOf(events, k), only: true };
  // Made here, marked before the identity is kept (0473, M4): stopped before its recovery key is, You says the key is
  // missing, never saved. A mark for an identity another made at once in its place is for no identity here: harmless.
  // Its folder made first, as createOnly would make it (a person's folder on a device several people use, 0402).
  await mkdir(dirname(file), { recursive: true });
  await writePrivate(madeMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  if (!(await createOnlyPerson(file, p))) throw new Error(`There is a person's key already: ${file}`);
  // Written only once the identity is this one's (two made at once: the other's is refused above).
  // A recovery key left by an identity no longer here: kept aside, never lost.
  await aside(recoveryFile(file));
  // Its recovery key written, or the identity not kept (0453, M4): one committed to a key kept nowhere could never be recovered.
  const kept = await createPairOnly(recoveryFile(file), recovery, RECOVERY).catch(() => false);
  if (!kept) {
    await forget(file);
    throw new Error('The recovery key could not be kept beside the identity, so no identity was made: try again');
  }
  return p;
}

/** A log made here, of `key`: its ID and events. */
function logOf(events: KeyEvent[], key: KeyPair): { id: string; events: KeyEvent[] } {
  const log = checkLog(events, key)!;
  return { id: log.id, events: log.events };
}

/** A key file taken out (an identity's, a device key's: storedKeys.ts), and its secret half from the key store where it names one. */
const forget = (file: string): Promise<void> => forgetKeyFile(file);

/** A public key as hex: 32 bytes. */
const publicKeyOf = (hex: string): { publicKey: Buffer } => {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('Not a key');
  return { publicKey: Buffer.from(hex, 'hex') };
};

/**
 * A new identity whose recovery key was made somewhere else (0170: in the
 * browser of someone who only uses one), of which only the public half is given:
 * the identity commits to it, and nothing of it is kept here.
 */
export async function createPersonFor(name: string, recoveryPublic: string, file: string): Promise<Person> {
  if (!name.trim()) throw new Error('A person needs a name');
  const recovery = publicKeyOf(recoveryPublic);
  const k = crypto.keyPair();
  const events = [incept(k, recovery)];
  const p: Person = { name: name.trim(), ...k, ...logOf(events, k), only: true };
  if (!(await createOnlyPerson(file, p))) throw new Error(`There is a person's key already: ${file}`);
  return p;
}

/**
 * The identity as one line, to take to another computer: anyone who has it can act as this person (until they
 * recover it). With `you`, your settings' workspace too (0205), as a device of it here knows it, for the other
 * computer to take it from this one; an older Kuraa reading the line passes it over.
 */
export function exportPerson(p: Person, you?: unknown): string {
  return `kuraa-id:${Buffer.from(JSON.stringify({ name: p.name, secretKey: identityKeyOf(p).secretKey.toString('hex'), events: p.events, ...(you ? { you } : {}) })).toString('base64url')}`;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 512;

/**
 * Your settings' workspace as an identity line carries it (exportPerson's `you`), checked to be of its shape; null
 * where the line carries none, or one that is not (an older Kuraa's line, or a damaged one).
 */
export function youOfLine(code: string): YouOfLine | null {
  const m = /^kuraa-id:([A-Za-z0-9_-]+)$/.exec(code.trim());
  if (!m) return null;
  let v: unknown;
  try {
    v = (JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as { you?: unknown }).you;
  } catch {
    return null;
  }
  return youOf(v);
}

/** Your settings' workspace as one of your computers hands it to another (exportPerson's `you`, a device's vouch: 0454). */
export interface YouOfLine {
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
  from: { key: string; name: string; tcp?: string };
  seal?: string;
}

/** Your settings' workspace as given (YouOfLine), checked to be of its shape; null where it is not. */
export function youOf(v: unknown): YouOfLine | null {
  if (!isObject(v) || !isObject(v.workspace) || !isObject(v.from)) return null;
  const w = v.workspace;
  const f = v.from;
  if (!isText(w.id) || !isText(w.secret) || !isText(w.branch) || !Array.isArray(w.records) || !isText(f.key) || typeof f.name !== 'string') return null;
  const orNull = (x: unknown) => (isText(x) ? x : null);
  return {
    workspace: { id: w.id, secret: w.secret, forkedFrom: orNull(w.forkedFrom), genesis: orNull(w.genesis), branch: w.branch, records: w.records },
    from: { key: f.key, name: f.name, ...(isText(f.tcp) ? { tcp: f.tcp } : {}) },
    // The key what you share among your computers is sealed with (0206), where the line carries one.
    ...(typeof v.seal === 'string' && /^[0-9a-f]{64}$/.test(v.seal) ? { seal: v.seal } : {}),
  };
}

function decodeLine(code: string, prefix: string, what: string): { name: string; key: KeyPair; events: unknown } {
  const m = new RegExp(`^${prefix}:([A-Za-z0-9_-]+)$`).exec(code.trim());
  if (!m) throw new Error(`Not ${what} (it starts with ${prefix}:)`);
  let v: { name?: unknown; secretKey?: unknown; events?: unknown };
  try {
    v = JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as typeof v;
  } catch {
    throw new Error(`This ${what.replace(/^an? /, '')} is damaged`);
  }
  const key = keyFromSecret(v.secretKey);
  if (typeof v.name !== 'string' || !key) throw new Error(`This ${what.replace(/^an? /, '')} is damaged`);
  return { name: v.name, key, events: v.events };
}

/**
 * Keep here an identity this person is replacing this computer's with (another's
 * from their other computer, or the same recovered): the one here, if another,
 * is kept aside (person.json.replaced-<time>), with its recovery key if not yet
 * saved, and this computer's signing key is made anew, for the new identity.
 */
async function replace(file: string, p: Person): Promise<void> {
  const now = await readPerson(file);
  if (now && now.id !== p.id) {
    await copyFile(file, `${file}.replaced-${Date.now()}`);
    await aside(recoveryFile(file));
    await forget(signingFile(file));
  }
  await write(file, p);
}

/** Keep a person's identity exported on another computer here (exportPerson). */
export async function importPerson(code: string, file = personFile()): Promise<Person> {
  const { name, key, events } = decodeLine(code, 'kuraa-id', 'an identity');
  if (events === undefined) throw new Error('This identity was copied from an older kuraa: copy it again there');
  const log = checkLog(events, key);
  if (!log) throw new Error('This identity is damaged, or was recovered since it was copied: copy it again');
  const now = await readPerson(file);
  // The line's key in hand for the act it is pasted for (0578): not asked for again from the key store.
  if (log.current === key.publicKey.toString('hex')) remember(key);
  // The same identity, as this computer knows it already, or later: nothing older replaces it. Where only its public
  // half is here (a device vouched for, 0454), the line's key is held here, if it is the identity's key now.
  if (now && now.id === log.id && now.events.length > log.events.length) {
    if (holdsIdentity(now)) return now;
    throw new Error('This line is from before your identity moved or was recovered: copy it again from the device keeping it');
  }
  if (now && now.id === log.id && now.events.length === log.events.length && holdsIdentity(now)) return now;
  // The same identity recovered elsewhere since: the recovery key here was the one used, and is its key now. Only that
  // (0473, M3): after a move the identity waits for the same recovery key, which may be here alone; and even a used one
  // is kept aside, never deleted.
  if (now && now.id === log.id && (await recoveryUsed(file, log.events))) await aside(recoveryFile(file));
  const p: Person = { name, ...key, id: log.id, events: log.events };
  await replace(file, p);
  return p;
}

/** Whether the identity's recovery key is still on this computer ('here': to copy somewhere safe) or not ('saved'). */
export async function recoveryState(file = personFile()): Promise<'here' | 'saved' | 'missing'> {
  const at = await recoveryHereAt(file);
  if (at) {
    // One kept whole in its file from before moved into the key store as it is read (0577); one in the store already is
    // not read (0578: its secret is given only once the person says it is them, and this is asked as Settings opens).
    if (await secretInFile(at)) await readPair(at, RECOVERY).catch(() => undefined);
    return 'here';
  }
  const p = await readPerson(file);
  if (!p) return 'saved';
  // Made elsewhere (imported, or before this was kept): it is wherever the identity was made.
  if ((await markOf(madeMarkFile(file))) !== lastNext(p)) return 'saved';
  return (await markOf(savedMarkFile(file))) === lastNext(p) ? 'saved' : 'missing';
}

/** Whether the recovery key here, if any, is one `events` no longer waits for (used in a recovery, or another's). */
async function recoveryUsed(file: string, events: KeyEvent[]): Promise<boolean> {
  const at = recoveryFile(file);
  const there = await readFile(at, 'utf8').then(() => true, () => false);
  if (!there) return false;
  const pub = await recoveryPublicAt(at);
  return !pub || nextDigest(pub) !== events[events.length - 1]!.next;
}

/**
 * Where on this computer the recovery key the identity committed to is kept (its public half read, not its secret):
 * recovery.json, or a recovery's next key not yet in its place, put there now; null where it is not here.
 */
async function recoveryHereAt(file: string): Promise<string | null> {
  const p = await readPerson(file);
  if (!p) return null;
  const next = lastNext(p);
  const waits = async (f: string) => {
    const pub = await recoveryPublicAt(f);
    return !!pub && nextDigest(pub) === next;
  };
  if (await waits(recoveryFile(file))) return recoveryFile(file);
  // A recovery stopped after its identity was written and before its next key took recovery.json's place (M4).
  if (!(await waits(nextRecoveryFile(file)))) return null;
  await takeNextRecovery(file).catch(() => undefined);
  return (await waits(recoveryFile(file))) ? recoveryFile(file) : nextRecoveryFile(file);
}

/**
 * The recovery key on this computer, if it is the one the identity committed to: from the key store where its file
 * names it (refused, KeyStoreUnavailable, where the store cannot give it now).
 */
async function recoveryKeyHere(file: string): Promise<KeyPair | null> {
  const at = await recoveryHereAt(file);
  // Its public half checked against the secret's as it is read (readPair).
  return at ? readPair(at, RECOVERY) : null;
}

/**
 * The recovery key as one line, to keep somewhere safe (printed, a password
 * manager): with it the identity's key can be replaced, on any computer. It
 * carries the identity's log, which is all a recovery needs: the log cannot
 * change without using this key. Null if it is no longer on this computer.
 */
export async function recoveryLine(file = personFile()): Promise<string | null> {
  const p = await readPerson(file);
  const k = await recoveryKeyHere(file);
  if (!p || !k) return null;
  return `kuraa-recovery:${Buffer.from(JSON.stringify({ name: p.name, secretKey: k.secretKey.toString('hex'), events: p.events })).toString('base64url')}`;
}

/** The person has kept the recovery key elsewhere: remove it from this computer. */
export async function recoverySaved(file = personFile()): Promise<void> {
  const p = await readPerson(file);
  if (!p) throw new Error('No identity is kept on this computer');
  // Their word, kept first (M4): where the key is not here (saved before this was asked, or lost), it is what they say.
  await writePrivate(savedMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  // Taken out with its file: the key store's copy too (0577).
  await forget(recoveryFile(file));
}

/** Whose an identity line is (exportPerson), read without keeping it: refused if it is not one, or is not whole. */
export function readIdentityLine(line: string): { id: string; name: string } {
  const { name, key, events } = decodeLine(line, 'kuraa-id', 'an identity');
  const log = checkLog(events, key);
  if (!log) throw new Error('This identity is damaged, or was recovered since it was copied: copy it again');
  return { id: log.id, name };
}

/** Whose a recovery key is (recoveryLine), read without using it: refused if it is not one. */
export function readRecoveryLine(line: string): { id: string; name: string } {
  const { name, events } = decodeLine(line, 'kuraa-recovery', 'a recovery key');
  const state = Array.isArray(events) ? resolve((events as unknown[]).map(readEvent).filter((e): e is KeyEvent => !!e)) : null;
  if (!state) throw new Error('This recovery key is damaged');
  return { id: state.id, name };
}

/**
 * Recover an identity with its recovery key (recoveryLine), on any computer:
 * the recovery key becomes the identity's key, a new recovery key is made here
 * (to save, as the first), and `keep` lists the signing keys that are still
 * the person's (their other computers'; this computer's is vouched for anew).
 * What the old key vouched for and is not kept stops counting, on every device
 * alike. Replaces any other identity on this computer, as importing does.
 */
export async function recoverPerson(line: string, keep: string[], file = personFile(), undo: readonly string[] = []): Promise<Person> {
  const { name, key, events } = decodeLine(line, 'kuraa-recovery', 'a recovery key');
  if (!Array.isArray(events)) throw new Error('This recovery key is damaged');
  const known = (events as unknown[]).map(readEvent).filter((e): e is KeyEvent => !!e);
  const now = await readPerson(file);
  const state = resolve(now ? [...known, ...now.events] : known);
  if (!state) throw new Error('This recovery key is damaged');
  // This computer's signing key, where it is this identity's: made anew below (0453, H1), as whoever had the key
  // replaced may have revoked it, and a revocation by that key stands for the keys it vouched for. Not kept as theirs.
  const signing = signingFile(file);
  const old = now?.id === state.id ? await readFile(signing, 'utf8').then(() => signingKey(signing), () => null) : null;
  const oldKey = old?.publicKey.toString('hex') ?? null;
  // Checked before anything here changes (a recovery key already used, or another identity's, is refused).
  const nextRecovery = crypto.keyPair();
  // Not a key this device revoked (0473, L5), which the workspaces may not have heard of yet, so still list as theirs;
  // but those the person takes back (`undo`: what the replaced key revoked).
  const revoked = new Set((await revokedKeys(revokedFile(file))).map((r) => r.key).filter((k) => !undo.includes(k)));
  const log = [...state.events, rotate(state.events, key, nextRecovery, [...new Set([...keep, ...undo])].filter((k) => k !== oldKey && !revoked.has(k)), Date.now())];
  const p: Person = { name, ...key, ...logOf(log, key), only: true };
  // The next recovery key kept before the identity that commits to it (0453, M4): stopped between the two, the identity
  // is as it was, or its next key is here (recoveryKeyHere takes it up).
  await writePair(nextRecoveryFile(file), nextRecovery, RECOVERY);
  await writePrivate(madeMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  await replace(file, p);
  // A recovery key left here by another identity: kept aside (replace). This identity's was the key just used: let go of.
  await takeNextRecovery(file);
  if (oldKey) {
    // The old key's revocation, by the identity's key now: kept, and said in each workspace as it syncs; then a new key.
    await keepRevoked({ key: oldKey, proof: crypto.sign(revokeKeyMessage(oldKey), key.secretKey).toString('hex'), by: key.publicKey.toString('hex') }, revokedFile(file));
    await forget(signing);
    await signingKey(signing);
    // The new signing key vouched for, as the old one was (write).
    await vouchOwn(p, file);
  }
  return p;
}

/**
 * Recover an identity kept here with its recovery key (0170: a seat's, for
 * someone who only uses a browser), the next recovery key made somewhere else,
 * of which only the public half is given: the key used becomes the identity's,
 * kept here as before; the next is theirs alone. Only the identity kept at
 * `file`: another's recovery key is refused, and nothing here changes.
 */
export async function recoverPersonFor(line: string, keep: string[], nextRecoveryPublic: string, file: string): Promise<Person> {
  const { name, key } = decodeLine(line, 'kuraa-recovery', 'a recovery key');
  const now = await readPerson(file);
  if (!now) throw new Error('No identity is kept here to recover');
  const state = resolve(now.events);
  if (!state || nextDigest(key.publicKey.toString('hex')) !== state.events[state.events.length - 1]!.next) throw new Error('This recovery key is not the one this identity is waiting for (another identity’s, or one used already)');
  const log = [...state.events, rotate(state.events, key, publicKeyOf(nextRecoveryPublic), keep, Date.now())];
  const p: Person = { name: now.name || name, ...key, ...logOf(log, key), only: true };
  await write(file, p);
  return p;
}

// A computer approved from another (0170) ---------------------------------------
//
// A computer whose person's identity is on another computer, which vouched for
// its signing key without the identity being copied to it (0035: "approving a
// new computer from one that has it, without copying"): a seat on a server, its
// person signing in from their own computer. It knows who it is for, and their
// signature saying its key is theirs, which it says in each workspace; it cannot
// vouch for keys or revoke them itself.

/** Who a computer approved from another is for, and their identity's word that its signing key is theirs. */
export interface Vouched {
  id: string;
  name: string;
  /** The identity's key that signed (its key then). */
  personKey: string;
  /** The identity's log, as the computer that vouched knew it. */
  events: KeyEvent[];
  /** The identity's signature over vouchMessage(key, id, name, held), hex. */
  proof: string;
  /** The key is held by a server (0174: a seat): marked in what the identity signed, so it changes nothing about the workspace. */
  held?: true;
}

/** Vouch, as this identity, for a signing key another computer holds (0170): what that computer keeps. */
export function vouchFor(p: Person, key: string, name = p.name, o: { held?: boolean } = {}): Vouched {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Not a key');
  const held = o.held === true;
  return { id: p.id, name, personKey: p.publicKey.toString('hex'), events: p.events, proof: crypto.sign(vouchMessage(key, p.id, name, held), identityKeyOf(p).secretKey).toString('hex'), ...(held ? { held: true as const } : {}) };
}

/**
 * Say, as this identity, what one of its keys is among its devices where no device says so itself (0550: a browser's
 * present key): what to call it, and the seat it signs in through (its key), signed (keyNameMessage), hex.
 */
export function keyNameFor(p: Person, key: string, name: string, seat: string | null = null): string {
  if (!/^[0-9a-f]{64}$/.test(key) || (seat !== null && !/^[0-9a-f]{64}$/.test(seat))) throw new Error('Not a key');
  if (!name.trim() || name.includes('\0') || name.length > 200) throw new Error('Not a name');
  return crypto.sign(keyNameMessage(key, p.id, name, seat ?? ''), identityKeyOf(p).secretKey).toString('hex');
}

// A device vouched for by your identity's holder (0454) ---------------------------
//
// One place holds your identity; another device of yours shows three words (a `kuraa-device:` request with its
// signing key and its name), the holder types them and answers with its vouch for that key and your settings' workspace.
// The device keeps the identity's public half (person.json: name, ID, log) and the vouch (vouched.json), which it
// says in each workspace as a seat says its own (0170); it signs nothing as the identity.

/** Where a device vouched for keeps its vouch, beside its person's file. */
export function vouchedFile(person = personFile()): string {
  return join(dirname(person), 'vouched.json');
}

/** A device's request to be vouched for, as its words carry it: its signing key and what it is called. */
export function deviceRequest(signing: string, name: string): string {
  if (!/^[0-9a-f]{64}$/.test(signing)) throw new Error('Not a key');
  return `kuraa-device:${Buffer.from(JSON.stringify({ signing, name: name.slice(0, 200) })).toString('base64url')}`;
}

/** A device's request (deviceRequest), read; refused where it is not one. */
export function readDeviceRequest(line: string): { signing: string; name: string } {
  const m = /^kuraa-device:([A-Za-z0-9_-]+)$/.exec(line.trim());
  const v = ((): { signing?: unknown; name?: unknown } | null => {
    try {
      return m ? (JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as { signing?: unknown; name?: unknown }) : null;
    } catch {
      return null;
    }
  })();
  if (!v || typeof v.signing !== 'string' || !/^[0-9a-f]{64}$/.test(v.signing) || typeof v.name !== 'string') throw new Error('Not a device’s request');
  return { signing: v.signing, name: v.name.slice(0, 200) };
}

/**
 * The signing key a device asks to be vouched for with (0454): its own, where no identity is kept here; else one made
 * for the request, taken up only once vouched for (keepVouched), so no key is vouched for by two identities (whose
 * would be no one's) and a request never answered changes nothing.
 */
export async function requestKey(file = personFile()): Promise<{ key: KeyPair; pending: boolean; file: string }> {
  if (await readPerson(file)) return { key: crypto.keyPair(), pending: true, file };
  return { key: await signingKey(signingFile(file)), pending: false, file };
}

/**
 * Keep here what the holder answered a device's request with (0454): its vouch for the key asked with (requestKey),
 * checked, and the identity's public half. Another identity kept here is put aside (person.json.replaced-<time>), as
 * importing one did; this one held here is refused (it would let go of its key).
 */
export async function keepVouched(v: unknown, asked: { key: KeyPair; pending: boolean; file?: string }, file = asked.file ?? personFile()): Promise<Person> {
  const vouched = readVouched(v, asked.key.publicKey.toString('hex'));
  if (!vouched) throw new Error('That answer does not vouch for this device’s key');
  const now = await readPerson(file);
  if (now && holdsIdentity(now) && now.id === vouched.id) throw new Error('Your identity is held on this device already');
  if (now && now.id !== vouched.id) {
    await copyFile(file, `${file}.replaced-${Date.now()}`);
    await aside(recoveryFile(file));
  }
  const state = resolve(vouched.events)!;
  const p: Person = { name: vouched.name, id: vouched.id, events: state.events, publicKey: Buffer.from(state.current, 'hex'), secretKey: null };
  // The key asked with, this device's from now on; its vouch beside it; then the identity, which says it is done.
  if (asked.pending) await writePair(signingFile(file), asked.key, SIGNING);
  await writePrivate(vouchedFile(file), JSON.stringify(vouched));
  if (!now || now.id !== vouched.id || now.events.length < state.events.length) await write(file, p);
  return (await readPerson(file)) ?? p;
}

/** The vouch kept here for this device's signing key (keepVouched), checked; null where there is none, or it is for another key. */
export async function vouchedHere(file = personFile()): Promise<Vouched | null> {
  try {
    const key = (await signingKey(signingFile(file))).publicKey.toString('hex');
    return readVouched(JSON.parse(await readFile(vouchedFile(file), 'utf8')), key);
  } catch {
    return null;
  }
}

// Your identity moved to another device of yours (0454: Move…) ---------------------------
//
// The device to become the holder shows words: a `kuraa-move:` request, with a new identity key made there, its signing
// key and its name. The holder types them and answers with the move to that key, signed by the identity's key now, and
// the log it goes on from; the new holder signs it too, keeps its key and the log with the move, and answers with the
// event; the old holder takes it in and goes on as a device vouched for. Whatever it still had of the key, or any copy
// of it anywhere, is worth nothing from then on. A device that sees the move in a workspace does the same (adoptLog).

/** A device's request to keep your identity (moveRequest): the key made for it, its signing key, its name. */
export interface MoveRequest {
  key: string;
  signing: string;
  name: string;
}

export function moveRequest(r: MoveRequest): string {
  return `kuraa-move:${Buffer.from(JSON.stringify({ key: r.key, signing: r.signing, name: r.name.slice(0, 200) })).toString('base64url')}`;
}

/** A move request, read; refused where it is not one. */
export function readMoveRequest(line: string): MoveRequest {
  const m = /^kuraa-move:([A-Za-z0-9_-]+)$/.exec(line.trim());
  const v = ((): Partial<Record<keyof MoveRequest, unknown>> | null => {
    try {
      return m ? (JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as Partial<Record<keyof MoveRequest, unknown>>) : null;
    } catch {
      return null;
    }
  })();
  if (!v || typeof v.key !== 'string' || !isIdentityKey(v.key) || typeof v.signing !== 'string' || !/^[0-9a-f]{64}$/.test(v.signing) || typeof v.name !== 'string') {
    throw new Error('Not a device’s request to keep your identity');
  }
  return { key: v.key, signing: v.signing, name: v.name.slice(0, 200) };
}

/** What the holder answers a move request with: the move, signed by the identity's key now, and the log it goes on from. */
export interface MoveOffer {
  move: UnsignedMove & { sig: string };
  events: KeyEvent[];
}

/** The holder's half of a move to `to` (0454), keeping `keep` as your signing keys. */
export function moveOffer(p: Person, to: string, keep: string[]): MoveOffer {
  const unsigned = moveBody(p.events, p.publicKey.toString('hex'), to, keep);
  return { move: { ...unsigned, sig: crypto.sign(moveText(unsigned), identityKeyOf(p).secretKey).toString('hex') }, events: p.events };
}

/**
 * Where your identity may be moved to this device: one that keeps its public half only (a device vouched for), and
 * somewhere to keep its key (a key store, or the file in development). The key it would move to, made now.
 */
export async function moveHere(file = personFile()): Promise<{ key: KeyPair; person: Person; file: string }> {
  const person = await readPerson(file);
  if (!person) throw new Error('You are not signed in on this device: sign in first, then move your identity here');
  if (holdsIdentity(person)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in: keep it where it is, and paste its line here when it is asked for');
  return { key: crypto.keyPair(), person, file };
}

/** The new holder's half (0454): the holder's move (moveOffer) signed with the key made here (moveHere), and kept. The event, for the holder. */
export async function takeMove(given: unknown, key: KeyPair, file = personFile()): Promise<Move> {
  const g = given as Partial<MoveOffer> | null;
  const events = Array.isArray(g?.events) ? g.events.map(readEvent) : [];
  if (!events.length || events.some((e) => !e)) throw new Error('That is not your identity’s log');
  const now = await readPerson(file);
  if (!now) throw new Error('You are not signed in on this device');
  const state = resolve(events as KeyEvent[]);
  if (!state || state.id !== now.id || !logGoesOn(state.events, now.events)) throw new Error('That move is not of your identity as this device knows it');
  const m = g?.move as (Partial<Move> & { sig?: unknown }) | undefined;
  const pub = key.publicKey.toString('hex');
  if (!m || m.t !== 'mov' || m.key !== pub || typeof m.sig !== 'string') throw new Error('That move is not to the key this device made for it');
  const { sig, ...unsigned } = m;
  const event = readEvent({ ...m, keySig: crypto.sign(moveText(unsigned as UnsignedMove), key.secretKey).toString('hex') });
  void sig;
  if (!event || event.t !== 'mov') throw new Error('That move is not signed by your identity’s key');
  const after = resolve([...state.events, event]);
  if (!after || after.disputed || after.current !== pub) throw new Error('That move does not follow your identity’s log');
  // Held here now: no longer a device vouched for by another (its own key vouched for by the key it keeps now, where
  // that is in the key store: write).
  await rm(vouchedFile(file), { force: true });
  await write(file, { name: now.name, id: now.id, events: after.events, publicKey: key.publicKey, secretKey: key.secretKey, only: true });
  return event;
}

/** The old holder's half (0454): the move as the new holder signed it (to `to`), taken in, and the key let go of here. */
export async function movedAway(given: unknown, to: string, file = personFile()): Promise<Person> {
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  const event = readEvent(given);
  if (!event || event.t !== 'mov' || event.key !== to) throw new Error('That is not the move to the device asking');
  const after = resolve([...p.events, event]);
  if (!after || after.disputed || after.current !== to) throw new Error('That move does not follow your identity’s log');
  return letGo(p, after.events, file);
}

// Your identity taken back from the server that kept it (0611) ---------------------------
//
// A server keeping an identity in its control (its accounts) gives a device of its person's the key it holds, and the
// recovery key where it made the identity. The device rotates to that recovery key, committing to one made here, where
// the server had it, then moves the identity to a key made here: nothing the server kept is worth anything after, and
// the identity is kept here as one made here is (its new recovery key to save, as after a recovery).

/** What the server keeping an identity gives a device of its person's to take it (0611). */
export interface HeldGiven {
  events: unknown;
  /** The identity's key, and its recovery key where the server made the identity (secret halves, hex). */
  key: string;
  recovery: string | null;
}

/**
 * The identity taken from the server that kept it (0611), keeping `keep` as your signing keys: the events that take it
 * from the server's keys (a rotation, where it had the recovery key, and a move to a key made here), for the server.
 */
export async function takeFromServer(given: HeldGiven, keep: string[], file = personFile()): Promise<{ person: Person; events: KeyEvent[] }> {
  const now = await readPerson(file);
  if (!now) throw new Error('Sign in with your account first, then keep your identity on this device');
  if (holdsIdentity(now)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in: keep it where it is');
  const events = Array.isArray(given.events) ? given.events.map(readEvent) : [];
  const state = events.length && !events.some((e) => !e) ? resolve(events as KeyEvent[]) : null;
  if (!state || state.disputed || state.id !== now.id || !logGoesOn(state.events, now.events)) throw new Error('That is not your identity as this device knows it');
  const held = keyFromSecret(given.key);
  if (!held || held.publicKey.toString('hex') !== state.current) throw new Error('That is not your identity’s key as the server keeps it');
  const to = crypto.keyPair();
  let log = state.events;
  let from = edSigner(held);
  let next: KeyPair | null = null;
  if (given.recovery !== null) {
    const recovery = keyFromSecret(given.recovery);
    if (!recovery) throw new Error('That is not your identity’s recovery key');
    next = crypto.keyPair();
    log = [...log, rotate(log, recovery, next, keep)];
    from = edSigner(recovery);
  }
  log = [...log, await move(log, from, edSigner(to), keep)];
  const p: Person = { name: now.name, id: now.id, events: log, publicKey: to.publicKey, secretKey: to.secretKey, only: true };
  // The next recovery key kept before the identity that commits to it (0453, M4), as a recovery keeps it.
  if (next) {
    await writePair(nextRecoveryFile(file), next, RECOVERY);
    await writePrivate(madeMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  }
  // Held here now: no longer a device vouched for by another.
  await rm(vouchedFile(file), { force: true });
  await write(file, p);
  if (next) await takeNextRecovery(file);
  return { person: p, events: log.slice(state.events.length) };
}

/**
 * A log that goes on from the one kept here, as your devices say it (0454): a move to another device, or a recovery
 * made on one. Taken in; where the identity's key is another now, whatever this device had of it let go of, as the
 * old holder does. Null where it does not go on from this one (another identity's, a dispute, nothing new).
 */
export async function adoptLog(events: KeyEvent[], file = personFile()): Promise<Person | null> {
  const p = await readPerson(file);
  const state = resolve(events);
  if (!p || !state || state.disputed || state.id !== p.id || state.events.length <= p.events.length || !logGoesOn(state.events, p.events)) return null;
  return letGo(p, state.events, file);
}

/**
 * The identity's log `events` kept here, its key no longer this device's: first this device's own signing key vouched
 * for by the key it had (a vouch that counts while the identity keeps the signing key, kel.ts: vouchCounts), then its
 * public half written, and its secret half taken out of the key store and memory.
 */
async function letGo(p: Person, events: KeyEvent[], file: string): Promise<Person> {
  const state = resolve(events)!;
  const was = p.publicKey.toString('hex');
  // Its own vouch is kept already where the key is in the key store (0578: vouchOwn), so none is asked for here; where
  // the key is in hand, one is made with it.
  const inHand = identityInHand(p);
  if (inHand && state.current !== was && !(await vouchedHere(file))) {
    const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
    await writePrivate(vouchedFile(file), JSON.stringify(vouchFor({ ...p, secretKey: inHand.secretKey }, signing)));
  }
  const same = state.current === was;
  const q: Person = { name: p.name, id: p.id, events: state.events, publicKey: Buffer.from(state.current, 'hex'), secretKey: same ? p.secretKey : null, ...(same && p.inStore ? { inStore: p.inStore } : {}) };
  const before = await keptAt(file);
  await write(file, q);
  if (!same) {
    if (typeof before?.keyStore === 'string') await systemKeyStore()?.store.remove(before.keyStore).catch(() => undefined);
    heldHere.delete(was);
  }
  return q;
}

/**
 * Your identity kept on this device and nowhere else (0454: existing identities, copied to several devices before):
 * moved to a key made here, keeping `keep` as your signing keys, so any copy anywhere is worth nothing, and the
 * devices that had one let it go as they see the move (adoptLog).
 */
export async function keepOnlyHere(keep: string[], file = personFile()): Promise<Person> {
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in');
  const from = await identityKey(p);
  const to = crypto.keyPair();
  const event = await move(p.events, edSigner(from), edSigner(to), keep);
  const q: Person = { name: p.name, id: p.id, events: [...p.events, event], publicKey: to.publicKey, secretKey: to.secretKey, only: true };
  await write(file, q);
  heldHere.delete(p.publicKey.toString('hex'));
  return q;
}

/** This identity's approval of one sign-in on a server (records.ts, approveMessage; 0453, C1), hex. */
export function approveFor(p: Person, server: string, code: string, seat: string): string {
  for (const k of [server, code, seat]) if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('Not a key');
  return crypto.sign(approveMessage(server, code, seat, p.id), identityKeyOf(p).secretKey).toString('hex');
}

/** An identity's key, of either kind (0454). */
const isIdentityKey = (k: string) => ED25519_KEY.test(k) || P256_KEY.test(k);

/** Whether `approval` is the approval of a vouch's identity, by its key now, of this sign-in. */
export function approvalCounts(v: Vouched, approval: unknown, server: string, code: string, seat: string): boolean {
  return typeof approval === 'string' && /^[0-9a-f]{128}$/.test(approval)
    && verifyHex(v.personKey, approveMessage(server, code, seat, v.id), approval);
}

/** Who this identity is, to a server, for one code there (records.ts, approveWhoMessage; 0453, L1). */
export function whoFor(p: Person, server: string, code: string): { person: string; personKey: string; proof: string } {
  for (const k of [server, code]) if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('Not a key');
  return { person: p.id, personKey: p.publicKey.toString('hex'), proof: crypto.sign(approveWhoMessage(server, code, p.id), identityKeyOf(p).secretKey).toString('hex') };
}

/**
 * A device's word to a server where the identity's key is not here (0473 W3): its key, the identity's vouch for it and
 * the identity's log, signed by the device for one code on that server. Refused (IdentityKeyNeeded) for a key a server
 * holds, or one vouched for by another identity.
 */
export interface DeviceWord { person: string; events: KeyEvent[]; device: { key: string; personKey: string; name: string; vouch: string }; proof: string }
/** This device's key and the identity's vouch for it, as vouchedHere gives it. */
export interface DeviceSigner { key: KeyPair; vouched: Vouched }
export function deviceWhoFor(p: Person, d: DeviceSigner, server: string, code: string): DeviceWord {
  for (const k of [server, code]) if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('Not a key');
  if (d.vouched.held || d.vouched.id !== p.id) throw new IdentityKeyNeeded();
  const key = d.key.publicKey.toString('hex');
  return {
    person: p.id,
    events: p.events,
    device: { key, personKey: d.vouched.personKey, name: d.vouched.name, vouch: d.vouched.proof },
    proof: crypto.sign(approveWhoDeviceMessage(server, code, p.id, key), d.key.secretKey).toString('hex'),
  };
}
/** A device's approval of one sign-in on a server, into the place its identity has there (0473 W3), hex. */
export function deviceApproveFor(p: Person, d: DeviceSigner, server: string, code: string, seat: string): string {
  for (const k of [server, code, seat]) if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('Not a key');
  return crypto.sign(approveDeviceMessage(server, code, seat, p.id, d.key.publicKey.toString('hex')), d.key.secretKey).toString('hex');
}

/**
 * A device's word (deviceWhoFor), checked against the identity's log as a server knows it (0473 W3): the log given goes
 * on from it and is not in dispute, the identity vouched for the device's key and the log still keeps that vouch (a
 * recovery leaving the device out ends it), and the device signed for this code on this server. The person and the
 * device's key, or null. Whether the key was revoked since is the server's to see (its workspaces).
 */
export function deviceWhoCounts(w: unknown, known: readonly KeyEvent[], server: string, code: string): { person: string; key: string } | null {
  const x = w as Partial<DeviceWord> | null;
  const d = x?.device as Partial<DeviceWord['device']> | undefined;
  if (!x || typeof x.person !== 'string' || typeof x.proof !== 'string' || !/^[0-9a-f]{128}$/.test(x.proof) || !Array.isArray(x.events) || !x.events.length || x.events.length > 1000) return null;
  if (!d || typeof d.key !== 'string' || !/^[0-9a-f]{64}$/.test(d.key) || typeof d.personKey !== 'string' || !isIdentityKey(d.personKey)
    || typeof d.name !== 'string' || d.name.length > 200 || typeof d.vouch !== 'string' || !/^[0-9a-f]{128}$/.test(d.vouch)) return null;
  const events = x.events.map(readEvent);
  if (events.some((e) => !e) || !logGoesOn(events as KeyEvent[], known)) return null;
  const state = resolve(events as KeyEvent[]);
  if (!state || state.disputed || state.id !== x.person) return null;
  if (!verifyHex(d.personKey, vouchMessage(d.key, state.id, d.name), d.vouch) || !vouchCounts(state, d.personKey, d.key)) return null;
  if (!verifyHex(d.key, approveWhoDeviceMessage(server, code, state.id, d.key), x.proof)) return null;
  return { person: state.id, key: d.key };
}

/** Whether `approval` is a device's (`device`, checked by deviceWhoCounts) approval of this sign-in into `seat`'s place. */
export function deviceApprovalCounts(device: string, approval: unknown, server: string, code: string, seat: string, person: string): boolean {
  return typeof approval === 'string' && /^[0-9a-f]{128}$/.test(approval) && verifyHex(device, approveDeviceMessage(server, code, seat, person, device), approval);
}

/** Whether `who` (whoFor) is the identity whose log is `known`, by its key now, for this code on this server. */
export function whoCounts(who: unknown, known: readonly KeyEvent[], server: string, code: string): who is { person: string; personKey: string; proof: string } {
  const w = who as { person?: unknown; personKey?: unknown; proof?: unknown } | null;
  if (!w || typeof w.person !== 'string' || typeof w.personKey !== 'string' || typeof w.proof !== 'string' || !isIdentityKey(w.personKey) || !/^[0-9a-f]{128}$/.test(w.proof)) return false;
  const state = resolve([...known]);
  if (!state || state.disputed || state.id !== w.person || state.current !== w.personKey) return false;
  return verifyHex(w.personKey, approveWhoMessage(server, code, w.person), w.proof);
}

/**
 * Whether a log given (an approval's, 0453 C1) goes on from one known: each known event in it, in place, and none
 * fewer. A log cut short (before a recovery) is a way a superseded key would still pass for the identity's key now.
 */
export function logGoesOn(given: readonly KeyEvent[], known: readonly KeyEvent[]): boolean {
  if (given.length < known.length) return false;
  return known.every((e, i) => eventHash(e) === eventHash(given[i]!));
}

/** A vouch for `key`, checked: its log whole, signed by the identity's key now. Null if not one. */
export function readVouched(v: unknown, key: string): Vouched | null {
  const r = checkVouched(v, key);
  return 'vouched' in r ? r.vouched : null;
}

/**
 * A vouch for `key`, checked as readVouched does; if it is not one, which check it failed, in words for the person
 * whose approval it was (a server says it to them).
 */
export function checkVouched(v: unknown, key: string): { vouched: Vouched } | { why: string } {
  const x = v as Partial<Vouched> | null;
  if (!x || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name.trim() || typeof x.personKey !== 'string' || typeof x.proof !== 'string' || !Array.isArray(x.events)
    || !isIdentityKey(x.personKey) || !/^[0-9a-f]{128}$/.test(x.proof)) {
    return { why: 'The approval is not in a form this release reads: the app and this one may be too far apart (update the older)' };
  }
  const events = x.events.map(readEvent);
  if (events.some((e) => !e)) return { why: 'Your identity’s log has a change this release does not read: the app may be newer than this one (update it)' };
  const state = resolve(events as KeyEvent[]);
  if (!state) return { why: 'Your identity’s log, as the app sent it, does not hold together' };
  if (state.disputed) return { why: 'Your identity is in dispute (two different changes were made to it): recover it with your recovery key' };
  if (state.id !== x.id) return { why: 'The approval names an identity its log is not' };
  if (state.current !== x.personKey) return { why: 'The approval was signed with a key your identity no longer uses: approve again from a computer that has it as it is now' };
  const held = x.held === true;
  const signed = (h: boolean) => verifyHex(x.personKey!, vouchMessage(key, x.id!, x.name!, h), x.proof!);
  if (!signed(held)) {
    // Signed, but as held (0174) where this release reads it as not, or the other way: two releases apart.
    if (signed(!held)) return { why: 'The approval is signed as for a key held by a server, which this release reads differently: the app and this one are releases apart (update the older)' };
    return { why: 'The approval is not signed for this seat’s key: start again in the browser, for a new code' };
  }
  return { vouched: { id: x.id, name: x.name, personKey: x.personKey, events: events as KeyEvent[], proof: x.proof, ...(held ? { held: true as const } : {}) } };
}

/** An identity's log as given whole (0174: made in a browser), each event checked, resolved; null if it is not one. */
export function resolveLog(events: unknown[]): IdentityState | null {
  const read = events.map(readEvent);
  if (!read.length || read.some((e) => !e)) return null;
  return resolve(read as KeyEvent[]);
}

/**
 * A present key's vouch (0174, step 2), checked against the identity's word for a seat (`v`): the same identity,
 * key and name, signed by that key (its key now) and by the present key itself. Null if not one.
 */
export function readPresentVouch(p: unknown, v: Vouched): PresentVouch | null {
  const x = p as Partial<PresentVouch> | null;
  if (!x || typeof x.key !== 'string' || !/^[0-9a-f]{64}$/.test(x.key) || typeof x.proof !== 'string' || typeof x.keyProof !== 'string') return null;
  if (!/^[0-9a-f]{128}$/.test(x.proof) || !/^[0-9a-f]{128}$/.test(x.keyProof)) return null;
  const m = vouchMessage(x.key, v.id, v.name);
  if (!verifyHex(v.personKey, m, x.proof) || !crypto.verify(m, Buffer.from(x.keyProof, 'hex'), Buffer.from(x.key, 'hex'))) return null;
  // What it is among their devices, where the identity said (0550): kept only as it signed it, else left out.
  const seat = typeof x.seat === 'string' && /^[0-9a-f]{64}$/.test(x.seat) ? x.seat : undefined;
  const named = typeof x.keyName === 'string' && x.keyName.trim() && !x.keyName.includes('\0') && x.keyName.length <= 200 && typeof x.keyNameProof === 'string' && /^[0-9a-f]+$/.test(x.keyNameProof)
    && verifyHex(v.personKey, keyNameMessage(x.key, v.id, x.keyName, seat ?? ''), x.keyNameProof);
  return { key: x.key, person: v.id, personKey: v.personKey, name: v.name, proof: x.proof, keyProof: x.keyProof, ...(named ? { keyName: x.keyName!, ...(seat ? { seat } : {}), keyNameProof: x.keyNameProof! } : {}) };
}

// This computer's signing key, for this person (0035) ---------------------------
//
// One per person per computer (per login): made on first use, beside the
// person's key, never copied anywhere. It signs the commits this person makes
// here; their identity (the person's key above) vouches for it, so their work
// counts as theirs from each of their computers, and a lost one can be revoked.

/** Where this computer keeps this person's signing key: beside their person's key. */
export function signingFile(person = personFile()): string {
  return join(dirname(person), 'signing.json');
}

/**
 * This computer's signing key, made the first time it is asked for: its secret half in the system's key store where the
 * app offers one (0576: storedKeys.ts), else in its file.
 */
export function signingKey(file = signingFile()): Promise<KeyPair> {
  return signingPair(file);
}

/** Signing keys this person has revoked (lost computers), with their signature, kept here and published to each workspace. */
export function revokedFile(person = personFile()): string {
  return join(dirname(person), 'revoked.json');
}

export interface Revoked {
  key: string;
  proof: string;
  /** The identity's key that signed it; none: kept before identities had logs, signed by their first key. */
  by?: string;
  /** The device may be in someone else's hands (0454): said with the revocation in each workspace. */
  lost?: true;
}

const isRevoked = (r: Partial<Revoked> | null): r is Revoked => !!r && typeof r.key === 'string' && typeof r.proof === 'string' && (r.by === undefined || typeof r.by === 'string') && (r.lost === undefined || r.lost === true);

export async function revokedKeys(file = revokedFile()): Promise<Revoked[]> {
  try {
    return (JSON.parse(await readFile(file, 'utf8')) as Partial<Revoked>[]).filter(isRevoked);
  } catch {
    return [];
  }
}

/** Each revoked list's changes in turn (0453, M5): two at once in this process would each write back what it read. */
const revoking = new Map<string, Promise<unknown>>();

/**
 * Revocations kept here taken back (0454: a recovery undoing what the key it replaced revoked, where the person said
 * it was not theirs): no longer said from this device. Said already, they count for nothing once the recovery keeps
 * those keys (kel.ts, revocationCounts).
 */
export async function forgetRevoked(keys: string[], file = revokedFile()): Promise<void> {
  if (!keys.length) return;
  const gone = new Set(keys);
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const list = await revokedKeys(file);
    if (list.some((r) => gone.has(r.key))) await writePrivate(file, JSON.stringify(list.filter((r) => !gone.has(r.key)), null, 1));
  });
  revoking.set(file, turn);
  await turn;
}

/** Whether `proof` is `key`'s own revocation of itself (0454: a browser signed out), as who.ts counts one. */
export function revokedByItself(key: string, proof: string): boolean {
  return /^[0-9a-f]{64}$/.test(key) && /^[0-9a-f]{128}$/.test(proof) && verifyHex(key, revokeKeyMessage(key), proof);
}

export async function keepRevoked(entry: Revoked, file = revokedFile()): Promise<void> {
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    let text: string | null = null;
    try {
      text = await readFile(file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    let list: Revoked[] = [];
    if (text !== null) {
      // A damaged list is not written over (its revocations would be lost): said, for someone to look at.
      try {
        list = (JSON.parse(text) as Partial<Revoked>[]).filter(isRevoked);
      } catch {
        throw new Error(`${file} is damaged, so this revocation was not kept: move it aside and try again`);
      }
    }
    if (list.some((r) => r.key === entry.key)) return;
    await writePrivate(file, JSON.stringify([...list, entry], null, 1));
  });
  revoking.set(file, turn);
  await turn;
}

/**
 * Revoke one of this person's signing keys (a lost computer's): what it signs
 * stops counting as theirs on each device as the revocation reaches it; what a
 * device already has stays theirs. Their identity's signature, kept here; each
 * workspace says so as it next syncs.
 */
export async function revokeKey(key: string, file = personFile(), o: { lost?: boolean } = {}): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Not a key');
  const p = await readPerson(file);
  if (!p) throw new Error('Only your identity can revoke your keys, and it is not on this computer');
  if (key === (await signingKey(signingFile(file))).publicKey.toString('hex')) throw new Error('That is this computer\'s key');
  // Lost or stolen (0454): said with the revocation, so every workspace the device was in makes its secret anew.
  await keepRevoked({ key, proof: crypto.sign(revokeKeyMessage(key), (await identityKey(p)).secretKey).toString('hex'), by: p.publicKey.toString('hex'), ...(o.lost ? { lost: true as const } : {}) }, revokedFile(file));
}

/**
 * A person's signing keys as workspaces know them (0433: your devices in Account): each key that is theirs, with the
 * names of the devices signing with it, whether a server holds it (0174), and when one of them was last seen (ms;
 * null: not known); and their keys revoked, or left behind when their identity was recovered (cut).
 */
export interface KeysKnown {
  /** `within`: the seat a browser's key signs in through (its key), as its person's identity said (0550); null: not said. */
  keys: { key: string; names: string[]; held: boolean; seen: number | null; within?: string | null }[];
  cut: string[];
  /** Keys revoked, by which of the identity's keys, with the names of the devices that signed with them (0454). */
  revoked?: { key: string; by: string; names: string[] }[];
}

/** What several workspaces know of a person's keys (KeysKnown), as one: names together, held if any says so, the latest seen. */
export function keysTogether(all: KeysKnown[]): KeysKnown {
  const keys = new Map<string, { key: string; names: string[]; held: boolean; seen: number | null; within?: string | null }>();
  for (const k of all.flatMap((a) => a.keys)) {
    const had = keys.get(k.key);
    keys.set(k.key, had
      ? { key: k.key, names: [...new Set([...had.names, ...k.names])], held: had.held || k.held, seen: had.seen === null ? k.seen : k.seen === null ? had.seen : Math.max(had.seen, k.seen), within: had.within ?? k.within ?? null }
      : { ...k, names: [...new Set(k.names)] });
  }
  const revoked = new Map<string, { key: string; by: string; names: string[] }>();
  for (const r of all.flatMap((a) => a.revoked ?? [])) {
    const had = revoked.get(`${r.key}\0${r.by}`);
    revoked.set(`${r.key}\0${r.by}`, had ? { ...had, names: [...new Set([...had.names, ...r.names])] } : r);
  }
  return { keys: [...keys.values()], cut: [...new Set(all.flatMap((a) => a.cut))], revoked: [...revoked.values()] };
}

/** You on this computer, as the app shows it (personInfo). */
export interface PersonInfo {
  /** This computer's signing key. */
  signing: string;
  /**
   * `keyHere` (0454): where this device keeps the identity's key (the key store, its file, memory until the host stops),
   * or null: nowhere. `only`: kept here and nowhere else (made, moved or recovered here, or kept only here when asked).
   * `nameToSay`: renamed while its key is in the key store, the new name not yet said by it (0578: Say it).
   */
  identity: { name: string; id: string; key: string; recovery: 'here' | 'saved' | 'missing'; keyHere: IdentityHome | null; only: boolean; nameToSay?: true } | null;
  /**
   * Your keys: this computer's, and those workspaces know to be yours, but those revoked. Each with the names of the
   * devices signing with it (0332's, as your workspaces know them), whether a server holds it (a seat, 0174), and when
   * one of them was last seen (ms; null: not known) (0433). A browser's key, which no device signs with, by what your
   * identity said it is, and `within`: the seat it signs in through (its key; null: not said) (0550).
   */
  keys: { key: string; thisComputer: boolean; names: string[]; held: boolean; seen: number | null; within: string | null }[];
  /**
   * This computer's signing key was revoked by your identity (0433: removed from another of your devices), as revoked.json
   * here or any workspace's records say: signing in again (POST /api/person/again) gives it a new one.
   */
  removed: boolean;
}

/**
 * You on this computer, as the app shows it: its signing key, your identity if here, and your keys `known` to
 * workspaces, with what they know of each (`about`, 0433).
 */
export async function personInfo(known: string[] = [], about: KeysKnown = { keys: [], cut: [] }, file = personFile()): Promise<PersonInfo> {
  const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
  const p = await readPerson(file);
  const revoked = new Set((await revokedKeys(revokedFile(file))).map((r) => r.key));
  const removed = !!p && (revoked.has(signing) || about.cut.includes(signing));
  // This computer's always, removed or not (0433: the first of your devices, said to be removed).
  const keys = [...new Set([signing, ...(p ? known : [])])].filter((k) => k === signing || !revoked.has(k));
  const of = new Map(about.keys.map((k) => [k.key, k]));
  return {
    signing,
    identity: p && { name: p.name, id: p.id, key: p.publicKey.toString('hex'), recovery: await recoveryState(file), keyHere: holdsIdentity(p) ? identityHome(file) : null, only: holdsIdentity(p) && p.only === true, ...((await nameToSay(p, file)) ? { nameToSay: true as const } : {}) },
    keys: keys.map((key) => ({ key, thisComputer: key === signing, names: of.get(key)?.names ?? [], held: of.get(key)?.held ?? false, seen: of.get(key)?.seen ?? null, within: of.get(key)?.within ?? null })),
    removed,
  };
}

/**
 * Sign in again on a device whose signing key its identity revoked (0433: removed from another device of yours): only
 * as the identity kept here (another's is refused, saying whose), with its line (exportPerson) or its recovery key
 * (recoveryLine). Any newer log the line carries is taken (a recovery key recovers it, keeping `known`, the keys
 * workspaces know to be yours, but this device's old one); this device's old signing key stays revoked, by the
 * identity's word kept here; and it is given a new one, which each workspace's copy shows as it starts again.
 */
export async function signInAgain(line: string, known: string[], file = personFile()): Promise<Person> {
  const now = await readPerson(file);
  if (!now) throw new Error('No identity is kept on this device: sign in as on a new one');
  const typed = line.trim();
  const recovering = typed.startsWith('kuraa-recovery:');
  const who = recovering ? readRecoveryLine(typed) : readIdentityLine(typed);
  if (who.id !== now.id) throw new Error(`These are ${who.name || 'someone else'}’s keys, not ${now.name}’s: sign in again with ${now.name}’s`);
  // Recovered: this computer's signing key made anew in the recovery, its old one revoked there.
  if (recovering) return recoverPerson(typed, known, file);
  const signing = signingFile(file);
  const had = await readFile(signing, 'utf8').then(() => true, () => false);
  await importPerson(typed, file);
  // The old key's revocation, as the identity says it now: kept here, and said in each workspace as it syncs.
  const revocation = had ? await ownRevocation(file) : null;
  if (revocation) await keepRevoked(revocation, revokedFile(file));
  await forget(signing);
  await signingKey(signing);
  // The new signing key vouched for by the identity's key (the line's, in hand: importPerson).
  const after = (await readPerson(file))!;
  const inHand = identityInHand(after);
  if (inHand) await vouchOwn({ ...after, secretKey: inHand.secretKey }, file);
  return after;
}

// A person's keys deleted from a device (0402, step 3) -------------------------
//
// Signing out of a device may take everything secret of the person's with them: their identity, its recovery key if
// still here, this device's signing key (revoked first, by their identity), the key their shared settings are sealed
// with, and any identity kept aside here. Their settings' store and their workspaces' copies may stay: signing in again
// (from another device, or with the recovery key) finds them and uses them again, with a new signing key.

/** The files of a person's keys, in their folder; each with any copy of it kept aside (`.replaced-<time>`). */
const KEY_FILES = ['person.json', 'recovery.json', 'recovery.next.json', 'recovery-saved.json', 'recovery-made.json', 'signing.json', 'revoked.json', 'you-seal.key', 'settings-key.json', 'box.json', 'vouched.json'];

/**
 * This device's signing key revoked by the identity kept at `file` (revokeKey refuses it: it is in use), for each
 * workspace to say before the keys go; null where no identity is kept there.
 */
export async function ownRevocation(file = personFile()): Promise<Revoked | null> {
  const p = await readPerson(file);
  if (!p) return null;
  const key = (await signingKey(signingFile(file))).publicKey.toString('hex');
  return { key, proof: crypto.sign(revokeKeyMessage(key), (await identityKey(p)).secretKey).toString('hex'), by: p.publicKey.toString('hex') };
}

/** Delete the keys kept beside `file` (KEY_FILES, and their copies kept aside, and any half written). Their names. */
export async function deleteKeys(file = personFile()): Promise<string[]> {
  const dir = dirname(file);
  const names = await readdir(dir).catch(() => [] as string[]);
  const gone = names.filter((n) => KEY_FILES.some((k) => n === k || n.startsWith(`${k}.replaced-`) || (n.startsWith(`${k}.`) && n.endsWith('.tmp'))));
  // An identity's secret half in the key store (0454) goes with the file naming it.
  for (const n of gone) await forget(join(dir, n));
  return gone;
}

/**
 * The acts above on one person's keys, kept at `file` (0479): what a hub of theirs uses, on a device where several
 * people's hubs run in one process, so that no default is anyone else's. The rest of this module beside them.
 */
export function personAt(file: string) {
  return {
    personFile: () => file,
    readPerson: () => readPerson(file),
    createPerson: (name: string) => createPerson(name, file),
    renamePerson: (name: string) => renamePerson(name, file),
    importPerson: (code: string) => importPerson(code, file),
    recoveryState: () => recoveryState(file),
    recoveryLine: () => recoveryLine(file),
    recoverySaved: () => recoverySaved(file),
    recoverPerson: (line: string, keep: string[], undo: readonly string[] = []) => recoverPerson(line, keep, file, undo),
    signInAgain: (line: string, known: string[]) => signInAgain(line, known, file),
    signingKey: () => signingKey(signingFile(file)),
    revokedKeys: () => revokedKeys(revokedFile(file)),
    forgetRevoked: (keys: string[]) => forgetRevoked(keys, revokedFile(file)),
    keepRevoked: (entry: Revoked) => keepRevoked(entry, revokedFile(file)),
    ownRevocation: () => ownRevocation(file),
    revokeKey: (key: string, o: { lost?: boolean } = {}) => revokeKey(key, file, o),
    vouchedHere: () => vouchedHere(file),
    requestKey: () => requestKey(file),
    keepVouched: (v: unknown, asked: { key: KeyPair; pending: boolean; file?: string }) => keepVouched(v, asked, asked.file ?? file),
    moveHere: () => moveHere(file),
    takeMove: (given: unknown, key: KeyPair, at = file) => takeMove(given, key, at),
    movedAway: (given: unknown, to: string) => movedAway(given, to, file),
    adoptLog: (events: KeyEvent[]) => adoptLog(events, file),
    keepOnlyHere: (keep: string[]) => keepOnlyHere(keep, file),
    takeFromServer: (given: HeldGiven, keep: string[]) => takeFromServer(given, keep, file),
    keepOwnVouch: (v: Vouched) => keepOwnVouch(v, file),
    keepVouchBy: (key: KeyPair) => keepVouchBy(key, file),
    sayName: () => sayName(file),
    personInfo: (known: string[] = [], about?: KeysKnown) => personInfo(known, about, file),
    identityHome: () => identityHome(file),
    deleteKeys: () => deleteKeys(file),
  };
}
export type PersonAt = ReturnType<typeof personAt>;
