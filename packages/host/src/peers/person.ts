// A person's keys (docs/decisions/0035-identities-and-signing-keys.md,
// 0066-permissions-without-a-centre.md).
//
// - Their identity: a stable ID (kel.ts: the hash of its first event) with a
//   key that may change. One per person, kept outside any workspace
//   (~/.kuraa/people/<folder>/person.json, 0705, or KURAA_PERSON), with its log of events. It signs
//   no commits: it vouches for their signing keys, and revokes them. Taken to
//   another computer (export, import), that one can vouch for its own key.
// - Its recovery key: the key the identity committed to, the one that may
//   replace its key (lost, or stolen). Made beside it (recovery.json; its secret
//   half in the system's key store where the app has one, 0577), to be copied
//   somewhere safe and then removed from this computer (recoverySaved): while it
//   is here, whoever takes the computer takes both, and losing it loses both.
// - Their signing key on each computer (below): what signs their commits there.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import crypto from 'hypercore-crypto';
import { keyNameMessage, revokeKeyMessage, statementMessage, vouchMessage } from './records.js';
import { incept, move, nextDigest, readEvent, resolve, rotate, type IdentityState, type KeyEvent } from './kel.js';
import { edSigner } from './keyKinds.js';
import { backupKeyOf, backupNamed, backupOf, type BackupKeys } from './backupKey.js';
import { backupXwingHere, backupXwingOf, keepBackupXwing, nameBackupXwing, type BackupXwing } from './backupXwing.js';
import { readVouched } from './approvals.js';
import { boxKeys, xwingKeys } from '../boxKey.js';
import { keepXwingNamed, nameXwing, xwingNamedHere, xwingWord } from './xwingNamed.js';
import { forgetRevoked, keepRevoked, revokedFile, revokedKeys, revokeKey, type Revoked } from './revoked.js';
import { adoptLog, keepMoveInPending, keepVouched, type AskedKey, movedAway, movedWithout, moveHere, moveInPending, moveOffer, newerLog, requestKey, stopMove, takeFromServer, takeMove, type MoveInPending, type ServerMoveOffer } from './holder.js';
import { createOnly, keyFromSecret, keyJson, writePrivate, type KeyPair, type SecretPair } from './base/keys.js';
import { renameOver, writeAtomic } from './base/files.js';
import { systemKeyStore } from '../credentials.js';
import { folderStoreOf } from '../folderStores.js';
import { createPairOnly, forgetKeyFile, outOfStore, ownSigningKeys, readPair, signingPair, writePair, type StoredPair } from '../storedKeys.js';
import { HttpError } from './base/errors.js';
import { KEY_FORMAT, NewerData, writtenByNewer } from './base/newerData.js';
import { isHexKey } from './shapes.js';
import { readLine } from './lines.js';
import { readRecoveryKeyLine, RECOVERY_PREFIX, recoveryKeyLine } from '@kuraa-writer/kernel/recovery-key';
import { checkActs, hold, signer, signHex, type HeldKey, type SigningKey } from '../signer.js';
import { actPermits, actWords, type ActSaid } from '../signerActs.js';

export interface Person {
  name: string;
  /** The identity's key now: what it signs with. */
  publicKey: Buffer;
  /**
   * Its secret half, where this computer has it in hand (0454): from the file (development, a host with no app), held in
   * memory; null where it has none (identityKeyOf says so), or where it is in the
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
}

/**
 * This device's own Kuraa folder (`~/.kuraa`; KURAA_PERSON's folder in development and the tests): its list of people
 * and each one's folder (0402, 0705), what the DHT and relays keep, the format of what is in it (0644).
 */
export function kuraaHome(): string {
  return process.env.KURAA_PERSON ? dirname(process.env.KURAA_PERSON) : join(homedir(), '.kuraa');
}

const PERSON_FOLDER = /^[0-9a-f]{16}$/;

/**
 * Where this computer keeps its person's key (KURAA_PERSON, else in ~/.kuraa): on a device several people use, whoever
 * is signed in in the app's window, each in a folder of their own (0705: `people/<folder>/person.json`); on one whose
 * first person was not yet moved into one, or with no list, `~/.kuraa/person.json`, where one person always was.
 */
export function homePersonFile(): string {
  if (process.env.KURAA_PERSON) return process.env.KURAA_PERSON;
  const home = kuraaHome();
  const before = join(home, 'person.json');
  let signedIn: unknown;
  try {
    signedIn = (JSON.parse(readFileSync(join(home, 'people.json'), 'utf8')) as { signedIn?: unknown }).signedIn;
  } catch {
    return before;
  }
  if (typeof signedIn !== 'string' || !PERSON_FOLDER.test(signedIn)) return before;
  const theirs = join(home, 'people', signedIn, 'person.json');
  // Their move cut short (0705, DevicePeople.settle), their identity's file not moved yet: where it still is.
  return !existsSync(theirs) && existsSync(before) ? before : theirs;
}

/** What names in the key store begin with for what is kept in `dir`: `people/<folder>/` for a person's folder in ~/.kuraa (0705), else nothing. */
function prefixOfDir(dir: string): string {
  const rel = relative(join(kuraaHome(), 'people'), dir);
  return PERSON_FOLDER.test(rel) ? `people/${rel}/` : '';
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
 * (`people/<folder>/`, nothing for the first person): their identity's key goes in the store, not a server device's file.
 */
export function personHere(file: string, prefix: string, log?: (m: string) => void): void {
  peopleHere.set(dirname(file), { prefix, ...(log ? { log } : {}) });
}

/**
 * What a name in the key store begins with for something kept at `path` (a person's file, a credential beside it): its
 * person's prefix, and its path from their folder; null where it is no person's of this device's (a server device's, a file
 * elsewhere).
 */
export function keyStorePlace(path: string): { prefix: string; rel: string; log?: (m: string) => void } | null {
  // A folder given a store of its own (0709: a server device): named after it.
  const folder = folderStoreOf(path);
  if (folder) return { prefix: folder.prefix, rel: folder.rel, log: folder.log };
  // The nearest person's folder: the first person's holds everyone else's (`people/<folder>/` beside their keys).
  let found: { prefix: string; rel: string; log?: (m: string) => void } | null = null;
  for (const [dir, { prefix, log }] of peopleHere) {
    const rel = relative(dir, path);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel) && (!found || rel.length < found.rel.length)) found = { prefix, rel, ...(log ? { log } : {}) };
  }
  if (found) return found;
  if (several) return null;
  const dir = dirname(homePersonFile());
  const rel = relative(dir, path);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? { prefix: prefixOfDir(dir), rel } : null;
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
    if (isHexKey(v.publicKey)) return v.publicKey;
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

/**
 * The person's word that they do not have the recovery key to renew their identity with (0736): the digest of the
 * recovery key it was said of, so Settings › You stops asking to renew it until a recovery commits to another.
 */
function renewDeclinedFile(person: string): string {
  return join(dirname(person), 'renew-declined.json');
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
// Where the app has no key store, in memory until the host stops (0702: never pasted, as its key is never copied: its
// recovery key brings it back). Development (`KURAA_PERSON`) and a host with no app (a server's, the command line's, `pnpm dev`) keep it in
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

/** Where the identity kept at `file` keeps its secret half. Another file than this computer's (a server device's) keeps it there. */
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
  // A folder given a store of its own (0709): its keys go in it, wherever it is.
  if (folderStoreOf(dir)) return true;
  const ours = peopleHere.has(dir) || (!several && dir === dirname(homePersonFile()));
  return underApp && !development && ours && !!systemKeyStore();
}

/** Secret halves made or brought here with nowhere to keep them, by public key: until the host stops. */
const heldHere = new Map<string, Buffer>();
/**
 * Said where an act needs the identity's key and this device does not hold it (0702: one holder, its key never copied
 * nor pasted): done on the device that holds it. 428, saying `needIdentity`, which an account's grant answers (the
 * server signing the act itself) and nothing else does.
 */
export class IdentityKeyNeeded extends HttpError {
  readonly needIdentity = true;
  constructor(message = 'Your identity is kept on another device of yours: do this there') {
    super(428, message);
  }
}

/**
 * The identity's key pair, in hand, to sign with; IdentityKeyNeeded where this computer has not its secret half, and
 * IdentityNotAsked where it is in the key store, not read for an act (0578: identityKey, unlocked).
 */
export function identityKeyOf(p: Person): SigningKey {
  const inHand = identityInHand(p);
  if (!inHand) throw p.inStore ? new IdentityNotAsked() : new IdentityKeyNeeded();
  return inHand;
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

/** Whether this device holds the identity's key: in hand (file, memory), or in the key store (`inStore`). */
export const holdsIdentity = (p: Person): boolean => !!p.secretKey || !!p.inStore;

/**
 * An act the person started (identityAct): what the system's dialog says of it, and the identity keys read for it, which
 * the signer holds for it alone (0743, step 1c), by their public halves.
 */
interface Act {
  reason: string;
  held: Set<string>;
  over: boolean;
  /** Whether what runs while the key is held for an act (whileIdentityHeld) ran in it: once an act. */
  heldRan?: boolean;
  /** What it is, declared (0743, step 5): the dialog's words made from it, and what the identity's key signs in it. */
  said?: ActSaid;
  /** The identity's keys read for it from the key store (identityKey), which sign only what it signs. */
  read: Set<string>;
}

/** An act as declared: what it said, else this device's own word alone, in the host's words. */
const saidOf = (a: Act): ActSaid => a.said ?? { t: 'own', what: a.reason };

// What a key read for an act signs, checked here as the app's signer checks it (signerActs.ts), whichever signer
// answers: an act declared wrongly is refused in development and the tests, not first by a person's app.
checkActs((key, message) => {
  const a = actNow();
  if (!a?.read.has(key)) return null;
  const said = saidOf(a);
  return actPermits(said, message, (k) => ownSigningKeys.has(k)) ? null : `your identity's key was read to ${actWords(said)}, which signs no such message`;
});
const acting = new AsyncLocalStorage<Act>();

/** How many acts in hand hold each key the signer holds for acts: let go of as the last of them ends. */
const heldForActs = new Map<string, number>();

/** A key the signer holds for `a`, until it ends: given to it here, or read into it by the app's key store (0743). */
function holdForAct(a: Act, key: SecretPair | HeldKey): void {
  if (key.secretKey) hold('sign', { publicKey: key.publicKey, secretKey: key.secretKey });
  const pub = key.publicKey.toString('hex');
  if (a.held.has(pub)) return;
  a.held.add(pub);
  heldForActs.set(pub, (heldForActs.get(pub) ?? 0) + 1);
}

/**
 * Do `act`, which the person has just started, in which the identity's key may be read from the key store (identityKey),
 * asking for their presence at most once, the system's dialog saying `reason` (it finishes "Kuraa is trying to …").
 * Whatever was read is let go of as it ends, never kept for another (0702, low: keys lent from one request to the next
 * went with the approvals that lent them).
 */
export async function identityAct<T>(reason: string, act: () => Promise<T>, said?: ActSaid): Promise<T> {
  const a: Act = { reason, held: new Set(), over: false, read: new Set(), ...(said ? { said } : {}) };
  try {
    return await acting.run(a, act);
  } finally {
    a.over = true;
    for (const pub of a.held) {
      const left = (heldForActs.get(pub) ?? 1) - 1;
      if (left > 0) heldForActs.set(pub, left);
      else {
        heldForActs.delete(pub);
        signer().forget('sign', pub);
      }
    }
    a.held.clear();
  }
}

/**
 * What the act in hand is, said where it is known only once the act has begun (a key made for it): before the
 * identity's key is read for it, which is then held for what it says.
 */
export function declareAct(said: ActSaid): void {
  const a = actNow();
  if (a && !a.read.size) a.said = said;
}

/** The act in hand, if any and not over. */
const actNow = (): Act | null => {
  const a = acting.getStore();
  return a && !a.over ? a : null;
};

/** A key in hand for the act in hand (made, recovered, lent by a server, read): not asked for again in it. */
function remember(key: SecretPair): void {
  const a = actNow();
  if (a) holdForAct(a, key);
}

/**
 * The identity's key where it is in hand without asking: its file or memory (its secret with it), or read for the act in
 * hand (held by the signer, its public half alone). Null where not.
 */
export function identityInHand(p: Person): SigningKey | null {
  if (p.secretKey) return { publicKey: p.publicKey, secretKey: p.secretKey };
  return actNow()?.held.has(p.publicKey.toString('hex')) ? { publicKey: p.publicKey } : null;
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
export async function identityKey(p: Person): Promise<SigningKey> {
  const inHand = identityInHand(p);
  if (inHand) {
    // In its file (development, a host with no app's key store): in hand without asking, so in any act.
    if (p.secretKey) await runWhileHeld(p);
    return inHand;
  }
  if (!p.inStore) throw new IdentityKeyNeeded();
  const a = actNow();
  const ks = systemKeyStore();
  if (!a) throw new IdentityNotAsked();
  if (!ks) throw new IdentityKeyNeeded();
  // Read into the app's signer, never given to the host (0743, step 2), where the app's is the signer this host asks.
  const intoSigner = signer().kind !== 'in-host' && ks.store.unlockHold ? ks.store.unlockHold.bind(ks.store) : null;
  // The act declared (0743, step 5): the app's signer words its dialog from it, and signs with the key only what it
  // signs; where the host reads the key itself, its dialog says the same words.
  const said = saidOf(a);
  let text: string | boolean | null;
  try {
    text = intoSigner
      ? await intoSigner(p.inStore.name, a.reason, p.publicKey.toString('hex'), JSON.stringify(said))
      : ks.store.unlock ? await ks.store.unlock(p.inStore.name, actWords(said)) : await ks.store.get(p.inStore.name);
  } catch (e) {
    if ((e as { presenceDeclined?: unknown }).presenceDeclined === true) throw new IdentityNotConfirmed();
    ks.log(`identity: the key store did not give its key: ${(e as Error).message}`);
    throw new HttpError(500, `The system's key store did not give your identity’s key: ${(e as Error).message}`);
  }
  // Gone from the key store (0702, M7: removed by hand, the keychain reset, a backup restored without it): this device
  // no longer says it holds the identity, so the ways back (recovering it, another device moving it here) are open.
  if (text === null) {
    await forgetKeyStore(p.inStore.file, p.inStore.name).catch((e: Error) => ks.log(`identity: could not forget a key store item that is gone: ${e.message}`));
    throw new IdentityKeyNeeded('Your identity’s key is no longer in this computer’s key store: recover your identity with your recovery key, or move it here from a device that has it');
  }
  const k = text === true ? { publicKey: p.publicKey } : keyFromSecret(text);
  if (!k || !k.publicKey.equals(p.publicKey)) throw new HttpError(500, 'The system’s key store does not have your identity’s key as this device knows it');
  holdForAct(a, k);
  a.read.add(p.publicKey.toString('hex'));
  // This device's own vouch made as the identity is now (its key, its name), while the key is held for the act (vouchOwn).
  await vouchOwn(p, p.inStore.file).catch((e: Error) => ks.log(`identity: this device’s own vouch not kept: ${e.message}`));
  await nameOwnXwing(p, p.inStore.file).catch((e: Error) => ks.log(`identity: this device’s X-Wing key not named: ${e.message}`));
  await runWhileHeld(p);
  return { publicKey: p.publicKey };
}

/**
 * What else is done while the identity's key is held for an act, whatever the act: your devices' X-Wing keys named
 * (0755: hub-person.ts, nameXwings), which the signer signs only with each device's own word for its key; the holder's
 * carries (0754). Each hub adds its own, and takes them away as it closes. Once an act, the first time the key is had
 * in it; what they sign with it, any act's words permit.
 */
const whileHeld = new Set<(p: Person) => Promise<unknown>>();
export function whileIdentityHeld(f: (p: Person) => Promise<unknown>): () => void {
  whileHeld.add(f);
  return () => whileHeld.delete(f);
}

async function runWhileHeld(p: Person): Promise<void> {
  const a = actNow();
  if (!a || a.heldRan || !whileHeld.size) return;
  a.heldRan = true;
  for (const f of [...whileHeld]) await f(p).catch((e: Error) => systemKeyStore()?.log(`identity: what runs while its key is held did not: ${e.message}`));
}

/** `p`, its key in hand for the act in hand (identityKey: held by the signer for it), for what signs at once (vouchFor, moveOffer…). */
export async function unlocked(p: Person): Promise<Person & { key: SigningKey }> {
  return { ...p, key: await identityKey(p) };
}

/**
 * This device's own signing key vouched for by the identity it keeps in the key store (0578), kept beside it as a device
 * vouched for keeps its vouch (vouched.json): what it says in each workspace and to your servers without asking for the
 * key. Made again where the identity's key or name is not the one it was made with. Only where the key store keeps the
 * identity: a file or memory has it in hand.
 */
async function vouchOwn(p: Person, file: string): Promise<void> {
  if (!identityInHand(p) || identityHome(file) !== 'store') return;
  const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
  // As a device, naming its box key (0702); made again where an older one does not.
  const box = (await boxKeys(file)).publicKey.toString('hex');
  const now = await vouchedHere(file);
  // TRANSITION(0713, until 0.31): a vouch from before numbering, or naming no box (0702), made again: those clauses go
  // Numbered (0713): one from before made again, past the number of the one kept.
  if (now && now.id === p.id && now.personKey === p.publicKey.toString('hex') && now.name === p.name && !now.held && now.box === box && now.n !== undefined) return;
  await writePrivate(vouchedFile(file), JSON.stringify(vouchFor(p, signing, p.name, { box, after: now?.n })));
}

/**
 * This device's X-Wing key named by the identity it keeps in the key store (0755), as its own vouch is (vouchOwn): in any
 * act, while the key is held for it; again where the identity's key changed. Said in each workspace (self.ts).
 */
async function nameOwnXwing(p: Person, file: string): Promise<void> {
  if (!identityInHand(p) || identityHome(file) !== 'store') return;
  const signing = await signingKey(signingFile(file));
  const k = signing.publicKey.toString('hex');
  const xwing = (await xwingKeys(file)).publicKey.toString('hex');
  const now = await xwingNamedHere(k, xwing, file);
  if (now && now.person === p.id && now.personKey === p.publicKey.toString('hex')) return;
  await keepXwingNamed(nameXwing(p, k, xwing, xwingWord(signing, xwing), now?.n), file);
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

type Kept = { name?: unknown; secretKey?: unknown; events?: unknown; keyStore?: unknown; id?: unknown };

/** The key store's name for the identity's key taken out of its file, where it still names `name` (identityKey: gone there). */
async function forgetKeyStore(file: string, name: string): Promise<void> {
  const kept = await keptAt(file);
  if (!kept || kept.keyStore !== name) return;
  const { keyStore: _gone, ...rest } = kept;
  await writeAtomic(file, JSON.stringify(rest), { mode: 0o600 });
}

async function keptAt(file: string): Promise<Kept | null> {
  try {
    const v = JSON.parse(await readFile(file, 'utf8')) as unknown;
    return v && typeof v === 'object' ? (v as Kept) : null;
  } catch {
    return null;
  }
}

/**
 * The secret half of `current`, where it is in hand: the file, memory. Or the name of it in the system's key store,
 * where this device's app keeps it there (identityHome): never read here (0578), only for an act the person starts,
 * asking for their presence (identityKey). Neither under `pnpm dev` beside the app (0575): it is done in the app.
 */
function secretOf(kept: Kept, current: string, file: string): { secretKey: Buffer | null; inStore?: { name: string; file: string } } {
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
  // Of a form after this code's (0644): a newer Kuraa's identity, said so, never read as none (a new one made in its place).
  if (p && writtenByNewer(p as Record<string, unknown>, { fields: [], usable: true })) throw new NewerData(file);
  if (!p || typeof p.name !== 'string') return null;
  const k = keyFromSecret(p.secretKey);
  // An identity kept before identities had logs (0066): no longer given one here (0754), but never read as none, so
  // that nothing is made in its place. Kuraa 0.30 gives it its log.
  if (p.events === undefined) {
    if (k) throw new Error(`${file} holds an identity from a much older Kuraa, which this one no longer brings up to date. Open it once with Kuraa 0.30, then with this one: nothing is lost.`);
    return null;
  }
  const log = checkLog(p.events, k);
  if (!log) return null;
  const person: Person = { name: p.name, id: log.id, events: log.events, publicKey: Buffer.from(log.current, 'hex'), ...secretOf(p, log.current, file) };
  // Kept in its file from before, where a key store is to keep it now: moved, and the file written without it. Never
  // to memory alone (an app with no key store): that would lose the only copy when Kuraa closes.
  if (k && identityHome(file) === 'store') {
    await write(file, person).catch((e: Error) => systemKeyStore(file)?.log(`identity: not yet moved to the key store: ${e.message}`));
  }
  return person;
}

/**
 * What person.json says of `p`, its secret half kept where it is to be first (identityHome): in the file only there;
 * in the key store, named by its public key, the file naming it; in memory. `before`: what the file said, whose
 * key-store name stays where this computer has not the secret half (another program's host, `pnpm dev`, beside the app).
 */
async function personBody(file: string, p: Person, before: Kept | null): Promise<{ body: string; stored: string | null }> {
  const fields = { name: p.name, id: p.id, events: p.events };
  const pub = p.publicKey.toString('hex');
  const home = identityHome(file);
  if (home === 'file' && p.secretKey) return { body: keyJson({ publicKey: p.publicKey, secretKey: p.secretKey }, fields), stored: null };
  if (home === 'store' && p.secretKey) {
    const ks = systemKeyStore()!;
    const name = `${keyStorePlace(file)?.prefix ?? ''}identity/${pub}`;
    await ks.store.set(name, p.secretKey.toString('hex'));
    return { body: JSON.stringify({ ...fields, publicKey: pub, keyStore: name, format: KEY_FORMAT }), stored: name };
  }
  if (home === 'memory' && p.secretKey) heldHere.set(pub, p.secretKey);
  const named = before && before.id === p.id && typeof before.keyStore === 'string' && before.keyStore.endsWith(`/${pub}`) ? { keyStore: before.keyStore } : {};
  return { body: JSON.stringify({ ...fields, publicKey: pub, ...named, format: KEY_FORMAT }), stored: null };
}

/** The identity written beside its file and renamed over it (0453, M5): the only copy of its key is never half written. */
async function write(file: string, given: Person): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const before = await keptAt(file);
  const p = given;
  const { body, stored } = await personBody(file, p, before);
  // Beside it, flushed, then renamed over it (0473, L1: writeAtomic), so neither a crash nor a power cut leaves it
  // half written or empty.
  await writeAtomic(file, body, { mode: 0o600 });
  // The same identity's key before (moved, recovered) taken out of the store; another identity's stays, kept aside.
  const ks = systemKeyStore();
  if (ks && stored && before?.id === p.id && typeof before.keyStore === 'string' && before.keyStore !== stored) await ks.store.remove(before.keyStore).catch(() => undefined);
  // Its key in hand (made, moved, recovered): the act in hand has it, and this device's own key is vouched for
  // by it, for what is said without asking (0578).
  if (p.secretKey) {
    remember({ publicKey: p.publicKey, secretKey: p.secretKey });
    await vouchOwn(p, file);
  }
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
  // Naming the recovery key's backup key (0702, 0073).
  const events = [incept(k, recovery, Date.now(), backupOf(recovery))];
  const p: Person = { name: name.trim(), ...k, ...logOf(events, k) };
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
  // Its backup key's X-Wing half named while the recovery key is in hand (0806, step 4).
  await keepBackupXwing(nameBackupXwing(p.id, recovery), file);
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
  if (!isHexKey(hex)) throw new Error('Not a key');
  return { publicKey: Buffer.from(hex, 'hex') };
};

/**
 * A new identity whose recovery key was made somewhere else (0170: in the
 * browser of someone who only uses one), of which only the public half is given:
 * the identity commits to it, and nothing of it is kept here.
 */
export async function createPersonFor(name: string, recoveryPublic: string, file: string, backup?: string): Promise<Person> {
  if (!name.trim()) throw new Error('A person needs a name');
  const recovery = publicKeyOf(recoveryPublic);
  const k = crypto.keyPair();
  const events = [incept(k, recovery, Date.now(), backup)];
  const p: Person = { name: name.trim(), ...k, ...logOf(events, k) };
  if (!(await createOnlyPerson(file, p))) throw new Error(`There is a person's key already: ${file}`);
  return p;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 512;

/** Your settings' workspace as one of your computers hands it to another (with its vouch for a device: 0454). */
export interface YouGiven {
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
  from: { key: string; name: string; tcp?: string };
  seal?: string;
}

/** Your settings' workspace as given (YouGiven), checked to be of its shape; null where it is not. */
export function youOf(v: unknown): YouGiven | null {
  if (!isObject(v) || !isObject(v.workspace) || !isObject(v.from)) return null;
  const w = v.workspace;
  const f = v.from;
  if (!isText(w.id) || !isText(w.secret) || !isText(w.branch) || !Array.isArray(w.records) || !isText(f.key) || typeof f.name !== 'string') return null;
  const orNull = (x: unknown) => (isText(x) ? x : null);
  return {
    workspace: { id: w.id, secret: w.secret, forkedFrom: orNull(w.forkedFrom), genesis: orNull(w.genesis), branch: w.branch, records: w.records },
    from: { key: f.key, name: f.name, ...(isText(f.tcp) ? { tcp: f.tcp } : {}) },
    // The key what you share among your computers is sealed with (0206), where one is given.
    ...(isHexKey(v.seal) ? { seal: v.seal } : {}),
  };
}

/**
 * A recovery key's line, read (0761): whose identity, its name, the key, and, in a line of the form before, the log it
 * carried. Refused where it is no recovery key, or a damaged one.
 */
function readRecoveryKey(line: string): { id: string; name: string; key: SecretPair; events: KeyEvent[] } {
  const t = line.trim();
  if (!t.startsWith(RECOVERY_PREFIX)) throw new Error(`Not a recovery key (it starts with ${RECOVERY_PREFIX})`);
  const short = readRecoveryKeyLine(t);
  if (short) return { id: short.id, name: short.name, key: crypto.keyPair(Buffer.from(short.seed, 'hex')), events: [] };
  // TRANSITION(0761, until 0.33): a recovery key of the form before, its identity's whole log in it as JSON
  const v = readLine(t, 'kuraa-recovery');
  const key = v ? keyFromSecret(v.secretKey) : null;
  const events = v && Array.isArray(v.events) ? (v.events as unknown[]).map(readEvent).filter((e): e is KeyEvent => !!e) : [];
  const id = resolve(events)?.id;
  if (!v || typeof v.name !== 'string' || !key || !id) throw new Error('This recovery key is damaged');
  return { id, name: v.name, key, events };
}

/**
 * The identity's keys up to the event that committed to the recovery key `recovery` (its public half, hex), that event's
 * own included: its keys when the recovery key was made, before anyone could have taken one it replaces (0708). The log
 * names that point itself, the first event to say the key's hash as `next` (0761), so the line need not carry the log.
 */
export function keysWhenMade(events: readonly KeyEvent[], recovery: string): string[] {
  const digest = nextDigest(recovery);
  const at = events.findIndex((e) => e.next === digest);
  return at < 0 ? [] : events.slice(0, at + 1).map((e) => e.key);
}

/**
 * Keep here an identity this person is replacing this computer's with (recovered
 * here by its recovery key): the one here, if another, is kept aside (person.json.replaced-<time>), with its recovery key if not yet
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

/** Whether two logs are the same, event for event (0702, M4: logs compared as they are, never by length). */
export const sameLog = (a: readonly KeyEvent[], b: readonly KeyEvent[]): boolean => a.length === b.length && a.every((e, i) => e.sig === b[i]!.sig);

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
  // Made elsewhere (moved here, or before this was kept): it is wherever the identity was made.
  if ((await markOf(madeMarkFile(file))) !== lastNext(p)) return 'saved';
  return (await markOf(savedMarkFile(file))) === lastNext(p) ? 'saved' : 'missing';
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
async function recoveryKeyHere(file: string): Promise<SecretPair | null> {
  const at = await recoveryHereAt(file);
  // Its public half checked against the secret's as it is read (readPair).
  return at ? readPair(at, RECOVERY) : null;
}

/**
 * The recovery key as one line, to keep somewhere safe (printed, a password manager): with it the identity's key can be
 * replaced, on any device that knows the identity (0761). Whose identity, its name, and the key's seed: of a length fixed
 * when the key was made, the same line however the identity's log grows after. Null if it is no longer on this computer.
 */
export async function recoveryLine(file = personFile()): Promise<string | null> {
  const p = await readPerson(file);
  const k = await recoveryKeyHere(file);
  if (!p || !k) return null;
  // In hand now (shown to save, or to renew with): its backup key's X-Wing half named, where it is not yet (0806, step 4).
  await backupXwingFrom(p, k, file).catch(() => null);
  return recoveryKeyLine({ id: p.id, name: p.name, seed: k.secretKey.subarray(0, 32).toString('hex') });
}

/** The person does not have the recovery key to renew their identity with (0736): asked no more, until a recovery. */
export async function renewDeclined(file = personFile()): Promise<void> {
  const p = await readPerson(file);
  if (!p) throw new Error('No identity is kept on this computer');
  await writePrivate(renewDeclinedFile(file), JSON.stringify({ next: lastNext(p) }));
}

/**
 * The backup key's X-Wing half named by a recovery key in hand (0806, step 4), where its backup key is the one the
 * identity's log names now, and kept beside the identity; null where it is another's, or one the log names no more.
 */
async function backupXwingFrom(p: Person, recovery: { secretKey: Buffer }, file: string): Promise<BackupXwing | null> {
  const backup = backupNamed(p.events);
  if (!backup || backupOf(recovery) !== backup) return null;
  const kept = await backupXwingHere(p.id, backup, file);
  if (kept) return kept;
  const s = nameBackupXwing(p.id, recovery);
  await keepBackupXwing(s, file);
  return s;
}

/**
 * The backup key's X-Wing half named with the recovery key pasted (0806, step 4): for an identity made before it was,
 * once. Nothing rotates, nothing is said but the statement (backupXwing.ts). Refused where the key is not the one the
 * identity's log commits to now.
 */
export async function nameBackupXwingWith(line: string, file = personFile()): Promise<BackupXwing> {
  const p = await readPerson(file);
  if (!p) throw new Error('No identity is kept on this computer');
  const { id, key } = readRecoveryKey(line);
  if (id !== p.id) throw new Error('This recovery key is for another identity');
  const s = await backupXwingFrom(p, key, file);
  if (!s) throw new Error('This recovery key is not the one your identity commits to now: it was used, or replaced by a later one');
  return s;
}

/**
 * Whether Settings › You asks for the recovery key once (0806, step 4): the backup key the identity's log names has no
 * X-Wing half named yet, kept here or found in a workspace (self.ts keeps it then).
 */
async function backupXwingAsked(p: Person, file: string): Promise<boolean> {
  const backup = backupNamed(p.events);
  return !!backup && !(await backupXwingHere(p.id, backup, file));
}

// TRANSITION(0702, until 0.31): renewing an identity whose log names no backup key, with renewDeclined and Settings › You's prompt
/** Whether Settings › You asks to renew the identity (0702, 3d): held here, its log naming no backup key, and not declined (0736). */
async function renewAsked(p: Person, file: string): Promise<boolean> {
  return holdsIdentity(p) && backupNamed(p.events) === null && (await markOf(renewDeclinedFile(file))) !== lastNext(p);
}

/** The person has kept the recovery key elsewhere: remove it from this computer. */
export async function recoverySaved(file = personFile()): Promise<void> {
  const p = await readPerson(file);
  if (!p) throw new Error('No identity is kept on this computer');
  // Theirs to say (0702, low): where the identity is in the key store, its dialog asks that it is them first, as for any
  // act on it; nothing else could take the only copy here away.
  if (p.inStore && !identityInHand(p)) await identityAct('remove your recovery key from this device, as you saved it elsewhere', () => identityKey(p));
  // Their word, kept first (M4): where the key is not here (saved before this was asked, or lost), it is what they say.
  await writePrivate(savedMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  // Taken out with its file: the key store's copy too (0577).
  await forget(recoveryFile(file));
}

/** Whose a recovery key is (recoveryLine), read without using it: refused if it is not one. */
export function readRecoveryLine(line: string): { id: string; name: string } {
  const { id, name } = readRecoveryKey(line);
  return { id, name };
}

/**
 * The backup key a recovery key's line makes again (0702, 0806), and its X-Wing half (0806, step 4): what is sealed to the
 * identity's backup, opened with the recovery key alone.
 */
export function backupsOfLine(line: string): BackupKeys[] {
  const { key } = readRecoveryKey(line);
  return [backupKeyOf(key), backupXwingOf(key)];
}

/** Said where nothing on this device knows the identity a recovery key is for (0761): its log is not in the key. */
export const RECOVERY_UNKNOWN = 'This device knows nothing of this identity yet: recover on a device that has your identity, or one of your workspaces';

/**
 * A recovery key's identity and log, judged with every event of it `heard` (the workspaces', 0702 principle 4) and this
 * device's: refused where nothing here knows the identity (0761), where its log commits to no such key, and where a
 * rotation known anywhere revealed it already (0702, H2), as it would rotate a second time at a place it rotated once, a
 * dispute nothing settles. Its key, its identity's log as it is now, whose it is, and its keys when the recovery key was
 * made (`made`, keysWhenMade).
 */
export async function recoveryJudged(line: string, heard: readonly KeyEvent[] = [], file = personFile()): Promise<{ id: string; name: string; key: SecretPair; state: IdentityState; now: Person | null; made: string[] }> {
  const { id, name, key, events } = readRecoveryKey(line);
  const now = await readPerson(file);
  const all = [...events, ...heard, ...(now?.id === id ? now.events : [])];
  const pub = key.publicKey.toString('hex');
  if (all.some((e) => e.t === 'rot' && e.id === id && e.key === pub)) throw new Error('This recovery key was used before, and your identity was recovered with it then: use the recovery key you saved after that');
  const state = resolve(all, id);
  if (!state) throw new Error(RECOVERY_UNKNOWN);
  const made = keysWhenMade(state.events, pub);
  if (!made.length) throw new Error('Your identity’s log, as this device knows it, names no such recovery key: it may be damaged, or newer than what this device has heard');
  return { id, name, key, state, now, made };
}

/**
 * Recover an identity with its recovery key (recoveryLine), on any computer, as one procedure (0702): its log gathered
 * first (`heard`, every event the workspaces have) and judged with the line's and this device's (recoveryJudged); the
 * rotation made after it, `keep` listing the signing keys that are still the person's (their other computers'; this
 * computer's is vouched for anew); then the identity moved to a key made here (M3), so the printed recovery key is
 * never the identity's key, and a new recovery key made here, to save. What the old key vouched for and is not kept
 * stops counting, on every device alike. Replaces any other identity on this computer, as importing does.
 */
export async function recoverPerson(line: string, keep: string[], file = personFile(), undo: readonly string[] = [], heard: readonly KeyEvent[] = []): Promise<Person> {
  const { name, key, state, now } = await recoveryJudged(line, heard, file);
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
  const kept = [...new Set([...keep, ...undo])].filter((k) => k !== oldKey && !revoked.has(k));
  // Naming the next recovery key's backup key (0702, 0073).
  const rotated = [...state.events, rotate(state.events, key, nextRecovery, kept, Date.now(), backupOf(nextRecovery))];
  // On to a key made here (0702, M3): the recovery key, printed or pasted, signs the rotation and nothing after.
  const here = crypto.keyPair();
  const log = [...rotated, await move(rotated, edSigner(key), edSigner(here), kept)];
  const p: Person = { name, ...here, ...logOf(log, here) };
  // The next recovery key kept before the identity that commits to it (0453, M4): stopped between the two, the identity
  // is as it was, or its next key is here (recoveryKeyHere takes it up).
  await writePair(nextRecoveryFile(file), nextRecovery, RECOVERY);
  await writePrivate(madeMarkFile(file), JSON.stringify({ next: lastNext(p) }));
  await replace(file, p);
  // A recovery key left here by another identity: kept aside (replace). This identity's was the key just used: let go of.
  await takeNextRecovery(file);
  // The next recovery key's backup key's X-Wing half named while it is in hand (0806, step 4).
  await keepBackupXwing(nameBackupXwing(p.id, nextRecovery), file);
  if (oldKey) {
    // The old key's revocation, by the identity's key now: kept, and said in each workspace as it syncs; then a new key.
    await keepRevoked({ key: oldKey, proof: signHex('identity', here, revokeKeyMessage(oldKey)), by: here.publicKey.toString('hex') }, revokedFile(file));
    await forget(signing);
    await signingKey(signing);
    // The new signing key vouched for, as the old one was (write).
    await vouchOwn(p, file);
  }
  return p;
}

// A computer approved from another (0170) ---------------------------------------
//
// A computer whose person's identity is on another computer, which vouched for
// its signing key without the identity being copied to it (0035: "approving a
// new computer from one that has it, without copying"): a server device, its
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
  /** The identity's signature over vouchProofMessage: its statement where numbered (0713), else vouchMessage(key, id, name, held, box), hex. */
  proof: string;
  /** The key is held by a server (0174: a server device): marked in what the identity signed, so it changes nothing about the workspace. */
  held?: true;
  /** The device's box key (0454), named in what the identity signed (0702): its statement as a device, which alone counts from rules 17 on. */
  box?: string;
  /**
   * The statement's number (0713), with a box key only: what the identity signed, with what the key is among its
   * person's devices and the server device it signs in through where said (0550's key name and server device, joined in).
   */
  n?: number;
  keyName?: string;
  server?: string;
}

/**
 * A statement's number (0713): the time as the identity signs it, past `after` (the highest it signed for that key that
 * the signer knows of), so a later statement is never numbered below an earlier one by a clock set back.
 */
export const statementNumber = (after = 0) => Math.max(Date.now(), Math.floor(after) + 1);

/**
 * Vouch, as this identity, for a signing key another computer holds (0170): what that computer keeps. With `box`, the
 * device's box key (0454), as a device's statement (0702), numbered (0713: statementNumber, past `after`), with what
 * the key is among its person's devices and the server device it signs in through, where said: the only vouch that
 * counts from rules 17 on. Without, the vouch of before (held, or a browser's present key).
 */
export function vouchFor(p: Person, key: string, name = p.name, o: { held?: boolean; box?: string; keyName?: string; server?: string; after?: number } = {}): Vouched {
  if (!isHexKey(key) || (o.box !== undefined && !isHexKey(o.box)) || (o.server !== undefined && !isHexKey(o.server))) throw new Error('Not a key');
  if (o.keyName !== undefined && (!o.keyName.trim() || o.keyName.includes('\0') || o.keyName.length > 200)) throw new Error('Not a name');
  const held = o.held === true && o.box === undefined;
  const pk = p.publicKey.toString('hex');
  if (o.box === undefined) {
    const proof = signHex('identity', identityKeyOf(p), vouchMessage(key, p.id, name, held));
    return { id: p.id, name, personKey: pk, events: p.events, proof, ...(held ? { held: true as const } : {}) };
  }
  const n = statementNumber(o.after);
  const keyName = o.keyName, server = keyName !== undefined ? o.server : undefined;
  const proof = signHex('identity', identityKeyOf(p), statementMessage(key, p.id, name, o.box, keyName, server, n));
  return { id: p.id, name, personKey: pk, events: p.events, proof, box: o.box, n, ...(keyName !== undefined ? { keyName } : {}), ...(server !== undefined ? { server } : {}) };
}

/**
 * Say, as this identity, what one of its keys is among its devices where no device says so itself (0550: a browser's
 * present key): what to call it, and the server device it signs in through (its key), signed (keyNameMessage), hex.
 */
export function keyNameFor(p: Person, key: string, name: string, server: string | null = null): string {
  if (!isHexKey(key) || (server !== null && !isHexKey(server))) throw new Error('Not a key');
  if (!name.trim() || name.includes('\0') || name.length > 200) throw new Error('Not a name');
  return signHex('identity', identityKeyOf(p), keyNameMessage(key, p.id, name, server ?? ''));
}

/** Where a device vouched for keeps its vouch, beside its person's file. */
export function vouchedFile(person = personFile()): string {
  return join(dirname(person), 'vouched.json');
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
export function signingKey(file = signingFile()): Promise<HeldKey> {
  return signingPair(file);
}

/**
 * A person's signing keys as workspaces know them (0433: your devices in Account): each key that is theirs, with the
 * names of the devices signing with it, whether a server holds it (0174), and when one of them was last seen (ms;
 * null: not known); and their keys revoked, or left behind when their identity was recovered (cut).
 */
export interface KeysKnown {
  /** `within`: the server device a browser's key signs in through (its key), as its person's identity said (0550); null: not said. */
  /** `stated`: as a device of its person's (0702), in any of the workspaces; absent: not said (as false). */
  /** `boxes`: the box keys its statements as a device name (0708: where to seal to it), in any of the workspaces. */
  keys: { key: string; names: string[]; held: boolean; stated?: boolean; seen: number | null; within?: string | null; boxes?: string[] }[];
  cut: string[];
  /** Keys revoked, by which of the identity's keys, with the names of the devices that signed with them (0454). */
  revoked?: { key: string; by: string; names: string[] }[];
}

/** What several workspaces know of a person's keys (KeysKnown), as one: names together, held if any says so, the latest seen. */
export function keysTogether(all: KeysKnown[]): KeysKnown {
  const keys = new Map<string, { key: string; names: string[]; held: boolean; stated?: boolean; seen: number | null; within?: string | null; boxes?: string[] }>();
  for (const k of all.flatMap((a) => a.keys)) {
    const had = keys.get(k.key);
    keys.set(k.key, had
      ? { key: k.key, names: [...new Set([...had.names, ...k.names])], held: had.held || k.held, stated: !!(had.stated || k.stated), seen: had.seen === null ? k.seen : k.seen === null ? had.seen : Math.max(had.seen, k.seen), within: had.within ?? k.within ?? null, boxes: [...new Set([...(had.boxes ?? []), ...(k.boxes ?? [])])] }
      : { ...k, names: [...new Set(k.names)], boxes: [...new Set(k.boxes ?? [])] });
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
   * or null: nowhere; where it is here, it is here alone (0702: the holder keeps it alone, never copied).
   * `nameToSay`: renamed while its key is in the key store, the new name not yet said by it (0578: Say it).
   * `movedWithout`: when a move of the identity from this device's key, which this device never made, was seen (0702,
   * M6): its key kept, until the person stops the move (holder.ts, stopMove) or recovers the identity.
   * `backupXwing`: 'asked' where its backup key's X-Wing half is not yet named (0806, step 4), the recovery key wanted once.
   * `renew`: from before its log named a backup key (0702, 3d), and not declined (0736); `ownedAlone`, with it, the
   * workspaces it owns with no one else in them, which a lost identity's successor founds again (0738).
   */
  identity: { name: string; id: string; key: string; recovery: 'here' | 'saved' | 'missing'; keyHere: IdentityHome | null; nameToSay?: true; movedWithout?: number; renew?: true; ownedAlone?: string[]; backupXwing?: 'asked' } | null;
  /**
   * Your keys: this computer's, and those workspaces know to be yours, but those revoked. Each with the names of the
   * devices signing with it (0332's, as your workspaces know them), whether a server holds it (a server device, 0174), and when
   * one of them was last seen (ms; null: not known) (0433). A browser's key, which no device signs with, by what your
   * identity said it is, and `within`: the server device it signs in through (its key; null: not said) (0550).
   */
  keys: { key: string; thisComputer: boolean; names: string[]; held: boolean; stated: boolean; seen: number | null; within: string | null }[];
  /**
   * This computer's signing key was revoked by your identity (0433: removed from another of your devices), as revoked.json
   * here or any workspace's records say: signing in again (POST /api/person/again) gives it a new one.
   */
  removed: boolean;
  /**
   * Removed only as a device vouched for before statements (0702, 0727): this computer's key is no longer counted as
   * yours, but nothing revoked it. Signing in again (a statement for it, or a new key) brings it back.
   */
  addedBefore?: true;
  /**
   * This device's own keys (its signing and box keys, the settings keys, its workspaces' device keys) and its credentials
   * are kept in files: under the app, with no key store to keep them (0576; the identity's own, in memory: keyHere).
   */
  keysInFiles?: true;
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
  // Still yours by the vouches of before (keysOf lists no key revoked), but stated nowhere (0727).
  const said = about.keys.find((k) => k.key === signing);
  const addedBefore = removed && !revoked.has(signing) && !!said && said.stated === false;
  // This computer's always, removed or not (0433: the first of your devices, said to be removed).
  const keys = [...new Set([signing, ...(p ? known : [])])].filter((k) => k === signing || !revoked.has(k));
  const of = new Map(about.keys.map((k) => [k.key, k]));
  return {
    signing,
    identity: p && { name: p.name, id: p.id, key: p.publicKey.toString('hex'), recovery: await recoveryState(file), keyHere: holdsIdentity(p) ? identityHome(file) : null, ...((await nameToSay(p, file)) ? { nameToSay: true as const } : {}), ...(await movedWithoutSeen(p, file)), ...((await renewAsked(p, file)) ? { renew: true as const } : {}), ...((await backupXwingAsked(p, file)) ? { backupXwing: 'asked' as const } : {}) },
    keys: keys.map((key) => ({ key, thisComputer: key === signing, names: of.get(key)?.names ?? [], held: of.get(key)?.held ?? false, stated: of.get(key)?.stated ?? false, seen: of.get(key)?.seen ?? null, within: of.get(key)?.within ?? null })),
    removed,
    ...(addedBefore ? { addedBefore: true as const } : {}),
    ...(identityHome(file) === 'memory' ? { keysInFiles: true as const } : {}),
  };
}

/** A move this device never made, as personInfo says it: only while this device still holds the identity. */
async function movedWithoutSeen(p: Person, file: string): Promise<{ movedWithout?: number }> {
  const m = holdsIdentity(p) ? await movedWithout(file) : null;
  return m ? { movedWithout: m.seen } : {};
}

/** Said where an identity's line is pasted (0702): retired, as its key is never copied. */
export const LINE_RETIRED = 'Your identity’s line is no longer taken (0702: its key is never copied): use the words this device shows, typed on the device holding your identity, or your recovery key';


// A person's keys deleted from a device (0402, step 3) -------------------------
//
// Signing out of a device may take everything secret of the person's with them: their identity, its recovery key if
// still here, this device's signing key (revoked first, by their identity), the key their shared settings are sealed
// with, and any identity kept aside here. Their settings' store and their workspaces' copies may stay: signing in again
// (from another device, or with the recovery key) finds them and uses them again, with a new signing key.

/** The files of a person's keys, in their folder; each with any copy of it kept aside (`.replaced-<time>`). */
const KEY_FILES = ['person.json', 'recovery.json', 'recovery.next.json', 'recovery-saved.json', 'recovery-made.json', 'signing.json', 'revoked.json', 'you-seal.key', 'settings-key.json', 'settings-key-anew.json', 'settings-signed.json', 'box.json', 'xwing.json', 'xwing-named.json', 'vouched.json'];

/**
 * This device's signing key revoked by the identity kept at `file` (revokeKey refuses it: it is in use), for each
 * workspace to say before the keys go; null where no identity is kept there.
 */
export async function ownRevocation(file = personFile()): Promise<Revoked | null> {
  const p = await readPerson(file);
  if (!p) return null;
  const key = (await signingKey(signingFile(file))).publicKey.toString('hex');
  return { key, proof: signHex('identity', await identityKey(p), revokeKeyMessage(key)), by: p.publicKey.toString('hex') };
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
 * One person's keys on this device (0479, 0719): their identity, its recovery key, this device's signing key, its vouch
 * and the keys they revoked, all kept beside their identity's `file`, which it cannot be made without. Made once, where
 * their hub or host starts, and handed down to everything that acts on their keys: nothing falls back on a default,
 * which on a device several people use would be the first person's. Its acts are the functions above and holder.ts's,
 * bound to that file (own properties, so that a copy of it, `{ ...keys }`, keeps them).
 */
export class PersonKeys {
  /** Their folder: everything of theirs is kept in it, beside their identity's file. */
  readonly dir: string;

  constructor(readonly file: string) {
    if (!file) throw new Error('Whose keys are these? A person’s keys are kept beside their identity’s file (0719)');
    this.dir = dirname(file);
  }

  readonly personFile = (): string => this.file;
  readonly readPerson = () => readPerson(this.file);
  readonly createPerson = (name: string) => createPerson(name, this.file);
  readonly renamePerson = (name: string) => renamePerson(name, this.file);
  readonly recoveryState = () => recoveryState(this.file);
  readonly recoveryLine = () => recoveryLine(this.file);
  readonly recoverySaved = () => recoverySaved(this.file);
  readonly renewDeclined = () => renewDeclined(this.file);
  readonly nameBackupXwingWith = (line: string) => nameBackupXwingWith(line, this.file);
  readonly recoverPerson = (line: string, keep: string[], undo: readonly string[] = [], heard: readonly KeyEvent[] = []) => recoverPerson(line, keep, this.file, undo, heard);
  readonly recoveryJudged = (line: string, heard: readonly KeyEvent[] = []) => recoveryJudged(line, heard, this.file);
  readonly signingKey = () => signingKey(signingFile(this.file));
  readonly revokedKeys = () => revokedKeys(revokedFile(this.file));
  readonly forgetRevoked = (keys: string[]) => forgetRevoked(keys, revokedFile(this.file));
  readonly keepRevoked = (entry: Revoked) => keepRevoked(entry, revokedFile(this.file));
  readonly ownRevocation = () => ownRevocation(this.file);
  readonly revokeKey = (key: string, o: { lost?: boolean } = {}) => revokeKey(key, this.file, o);
  readonly vouchedHere = () => vouchedHere(this.file);
  readonly requestKey = () => requestKey(this.file);
  readonly keepVouched = (v: unknown, asked: AskedKey) => keepVouched(v, asked, asked.file ?? this.file);
  readonly moveHere = () => moveHere(this.file);
  readonly takeMove = (given: unknown, key: SecretPair, at = this.file) => takeMove(given, key, at);
  readonly movedAway = (given: unknown, to: string) => movedAway(given, to, this.file);
  readonly adoptLog = (events: KeyEvent[]) => adoptLog(events, this.file);
  readonly moveOffer = (p: Person, to: string, keep: string[]) => moveOffer(p, to, keep, this.file);
  readonly moveInPending = () => moveInPending(this.file);
  readonly keepMoveInPending = (m: MoveInPending | null) => keepMoveInPending(m, this.file);
  /** Whether the identity's log, as the workspaces have it (`heard`), went on from this device's: to follow first (principle 4). */
  readonly behindLog = (p: Person, heard: readonly KeyEvent[]) => newerLog(p.events, heard, p.id) !== null;
  readonly stopMove = (keep: string[]) => stopMove(keep, this.file);
  readonly takeFromServer = (offer: ServerMoveOffer, made: { to: SecretPair; next: SecretPair }) => takeFromServer(offer, made, this.file);
  readonly keepOwnVouch = (v: Vouched) => keepOwnVouch(v, this.file);
  readonly sayName = () => sayName(this.file);
  readonly personInfo = (known: string[] = [], about?: KeysKnown) => personInfo(known, about, this.file);
  readonly identityHome = () => identityHome(this.file);
  readonly deleteKeys = () => deleteKeys(this.file);
}

/**
 * Whom a device is for, and how it signs (0035, 0170, 0479): their keys (PersonKeys), what is given in place of reading
 * them (a person in memory, or none on a server; a server device's vouch, signing key and revoked keys), and which
 * computer it is on to the others in this process. Every way a workspace's node is made (a host's peers, a join, a
 * copy) carries them alike (deviceFor).
 */
export interface DeviceFor {
  /** This computer's person's identity (person.ts); undefined: the one this computer keeps, if any. Tests give theirs. */
  person?: Person | null;
  /**
   * Told once this node made this computer an identity, there being none (Self.ensurePerson, 0066): for the hub to
   * open what waits on one (your settings, 0205), as it does when the identity is made from a page.
   */
  personMade?: () => void;
  /** A person whose identity is on another computer, which vouched for this one's signing key (person.ts, 0170): not with `person`. */
  vouched?: Vouched;
  /** This computer's signing key for its person; undefined: the one this computer keeps (made on first use). Tests give theirs. */
  signing?: SigningKey;
  /** Where the keys this computer's person revoked are kept; undefined: beside this computer's identity (person.ts). */
  revokedFile?: string;
  /**
   * Whose device this is: their keys, beside their identity's file (PersonKeys, 0719), what is read of them where nothing
   * else is given (their identity, signing and box keys, vouch, revoked keys). Always given: never a default (0479).
   */
  keys: PersonKeys;
  /** Tests: which computer this device is on (devices of one computer reach each other's workspaces over one link). Default: this one. */
  computer?: string;
}

/** The person a device is for: as given (none on a server, given null), else read from their file (DeviceFor). */
export const personOf = async (given: Pick<DeviceFor, 'person'>, keys: PersonKeys): Promise<Person | null> =>
  given.person === null ? null : (given.person ?? (await keys.readPerson()));

/** Of options that say whom a device is for, those (DeviceFor), with whose keys they are. */
export const deviceFor = (o: Partial<Omit<DeviceFor, 'keys'>>, keys: PersonKeys): DeviceFor => ({
  keys, person: o.person, personMade: o.personMade, vouched: o.vouched, signing: o.signing, revokedFile: o.revokedFile, computer: o.computer,
});

/**
 * This module's own, for holder.ts alone (who holds your identity among your devices, 0454, split out of this one,
 * 0613): the identity written and what is kept of it read, a file put aside, the keys held in memory until the host
 * stops, and the recovery key's next file, its mark and its taking recovery.json's place. Not for anyone else.
 */
export const personOwn = { write, aside, keptAt, heldHere, nextRecoveryFile, madeMarkFile, lastNext, takeNextRecovery, RECOVERY };
