// One person's keys on this device, bound to their identity's file (PersonKeys, 0479, 0719), and whom a device is for
// (DeviceFor): the identity's acts (person.ts), who holds it (holder.ts) and the keys it revoked (revoked.ts), each
// given that file, never a default. Split out of person.ts (0792 R3), so that person.ts and holder.ts do not import
// each other.
import { dirname } from 'node:path';
import type { KeyEvent } from './kel.js';
import type { SecretPair } from '../base/keys.js';
import type { SigningKey } from '../signer.js';
import {
  createPerson, deleteKeys, goesOnWord, handoverWord, identityHome, keepOwnVouch, nameBackupXwingWith, ownRevocation, personInfo, readPerson, recoverPerson, recoveryJudged, recoveryLine, recoverySaved, recoveryState,
  renamePerson, revokeKey, sayName, signingFile, signingKey, vouchedHere, type KeysKnown, type Person, type Vouched,
} from './person.js';
import { successorSaid } from './successor.js';
import { forgetRevoked, keepRevoked, revokedFile, revokedKeys, type Revoked } from './revoked.js';
import {
  adoptLog, keepMoveInPending, keepVouched, movedAway, moveHere, moveInPending, moveOffer, newerLog, requestKey, stopMove, takeFromServer, takeMove, type AskedKey, type MoveInPending,
  type ServerMoveOffer,
} from './holder.js';

/**
 * One person's keys on this device (0479, 0719): their identity, its recovery key, this device's signing key, its vouch
 * and the keys they revoked, all kept beside their identity's `file`, which it cannot be made without. Made once, where
 * their hub or host starts, and handed down to everything that acts on their keys: nothing falls back on a default,
 * which on a device several people use would be the first person's. Its acts are person.ts's, holder.ts's and revoked.ts's,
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
  readonly nameBackupXwingWith = (line: string) => nameBackupXwingWith(line, this.file);
  readonly recoverPerson = (line: string, keep: string[], undo: readonly string[] = [], heard: readonly KeyEvent[] = []) => recoverPerson(line, keep, this.file, undo, heard);
  readonly recoveryJudged = (line: string, heard: readonly KeyEvent[] = []) => recoveryJudged(line, heard, this.file);
  readonly signingKey = () => signingKey(signingFile(this.file));
  readonly revokedKeys = () => revokedKeys(revokedFile(this.file));
  readonly forgetRevoked = (keys: string[]) => forgetRevoked(keys, revokedFile(this.file));
  readonly keepRevoked = (entry: Revoked) => keepRevoked(entry, revokedFile(this.file));
  readonly ownRevocation = () => ownRevocation(this.file);
  readonly revokeKey = (key: string, o: { lost?: boolean } = {}) => revokeKey(key, this.file, o);
  readonly handoverWord = (ask: Parameters<typeof handoverWord>[0], given?: Person | null) => handoverWord(ask, this.file, given);
  /** This identity's word that it goes on in a workspace as another (1010); and this device's person as said to one that goes on as them. */
  readonly goesOnWord = (ask: Parameters<typeof goesOnWord>[0], given?: Person | null) => goesOnWord(ask, this.file, given);
  readonly successorSaid = (device: string) => successorSaid(device, this.file);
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
  readonly personInfo = (known: string[] = [], about?: KeysKnown, o?: { removedSaid?: boolean }) => personInfo(known, about, this.file, o);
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
