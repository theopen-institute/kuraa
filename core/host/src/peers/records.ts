// Signed records (docs/decisions/0031-signed-membership.md, 0072).
//
// What devices tell each other about the workspace, each signed by the device
// that made it, kept, and passed on, so it reaches every device through any
// other. Which devices are in is not said by any record of its own (0072): a
// device is in where it signs with a key (signs) a person vouched for (vouch),
// and the policy has that person in the workspace, the key not dropped or
// revoked. Records signed in themselves by people's and keys' own signatures
// (key-event, vouch, revoke-key, signs, policy) are taken whoever made or
// passed them on; the rest (link, revoke-link) only from a device in. From
// a device not known to be in, only those about it, and only if they show it is
// in (Identity.proven): nothing else a stranger sends is kept, or passed on.
// Pairing records and removals from before 0072 (add, remove), keys held by a
// server in their own word (held, 0174) and witnesses of a change in a
// person's log (witness, 0454) are no longer taken (0712: the old judging gone),
// as any record of no known kind. An acknowledgement (ack) says
// how much of the policy a device holds: removals it holds are confirmed, in
// the app's words, by its person; it decides nothing.
//
// For attribution only, who wrote what: the signing key the commits made on a
// device are signed with (signs, carrying that key's own signature, so no
// device can claim a key it does not hold; the latest of each device counts),
// this key is a person's (vouch: with their identity's signature and the key's
// own), and this one no longer is (revoke-key, with their identity's
// signature; 0035). Any member may pass these on. A person is their identity's
// ID, whose key may change (0066, kel.ts): its events travel as records too
// (key-event), and a vouch or revocation names which of its keys signed it.
//
// Finding each other (0050): an invite link a member made, and the topic its
// holders look the workspace up by (link: no secret in it, so a link revoked or
// expired says nothing of where the devices are), which every member announces
// while the link lets people in. The workspace's secret, made anew when a device
// is removed so that it can no longer find the others, is carried sealed by the
// removal itself (0916, workspaceSecret.ts): the last removal that counts in the log says it.
//
// Attestations (attest: email checks by a verifier) are no longer taken since
// 0078: one from an older device is refused, as any record of no known kind.
//
// The remotes in git's config, and the links revoked in workspace.json (1066),
// are what the records taken say, applied.
import { hashing } from '../base/crypto.js';
import crypto from 'hypercore-crypto';
import * as z from 'zod';
import { eventHash, eventIdentity, keyEvent, type KeyEvent } from './kel.js';
import { accountAskText, accountGivenText, accountGoneText, accountYouText, bindingDeviceText, bindingText, serverInfoText, keyNameText, revokeKeyText, signedList, signedText, statementText, vouchText, xwingKeyText, xwingStatementText } from '@kuraa-writer/kernel/signed';
import { entrySigned, handoverMessage, readEntry, sealedSecret, sealedSecretText, signedOp, WORKSPACE_ID, type PolicyEntry, type SealedSecret, type SignedEntry, type SignedOp } from './policyOps.js';
import { absent, commit, hexKey, parsed, signature } from './shapes.js';
import { identityKey, verifyHex } from './keyKinds.js';
import { signHex, type Role, type SigningKey } from '../signer.js';
import { backupXwingHolds } from './backupXwing.js';
import { personKeyText } from '@kuraa-writer/kernel/signed';

export type RecordKind = 'revoke-link' | 'signs' | 'vouch' | 'revoke-key' | 'link' | 'key-event' | 'policy' | 'ack' | 'checkpoint' | 'continues' | 'founded' | 'joined' | 'fork' | 'handed' | 'xwing' | 'backup-xwing' | 'moved' | 'person-key' | 'person-key-for' | 'secret-for';

export interface MemberRecord {
  v: 1;
  kind: RecordKind;
  /** The workspace it is about (a record of one workspace means nothing in another, or in a fork). */
  workspace: string;
  /**
   * revoke-link, link: a link id. signs, vouch, revoke-key: a signing key. key-event, person-key: the identity's ID.
   * policy: the operation's hash. moved: the device key its maker is under now. person-key-for: whom the person's key is
   * sealed to: a signing key of theirs, or their identity's ID for their backup key's X-Wing half.
   */
  subject: string;
  /** vouch: what the person is called. revoke-link: 'used', for a link for one person that let them in. */
  name?: string;
  /** vouch, revoke-key: the person's identity (its ID). */
  person?: string;
  /** vouch, revoke-key: which of the identity's keys signed (`proof`). */
  personKey?: string;
  /** key-event: one event of the identity's log (kel.ts), as it was signed. */
  event?: KeyEvent;
  /** revoke-key: the commits (branch tips) its maker's device had when it said so: what the key signed among them still counts (its cutoff, 0066). */
  heads?: string[];
  /** revoke-key: of those, the spaces' tips, said apart since protocol 34 (1000 A1, as a removal's `inSpaces`): `heads` is then the workspace's own alone. */
  inSpaces?: string[];
  /** revoke-key: the policy operations its maker's device had: those the key signed among them still count (0072). ack: the policy operations its maker's device holds (all they descend from too). */
  policyHeads?: string[];
  /** policy: the operation (policy.ts), the operations its maker had seen, the signing key that signed it (`proof`), and its maker (0918: `person`; `n` in one made before 1067). */
  /** The operation, as its signer made it (SignedOp: a form from before too, read as today's by policyEntry). */
  op?: SignedOp;
  parents?: string[];
  signer?: string;
  /** signs: the signing key's signature (signsMessage); vouch, revoke-key: the person's (vouchMessage, revokeKeyMessage). Hex. */
  proof?: string;
  /** vouch: the signing key's own signature over the same (vouchMessage). Hex. */
  keyProof?: string;
  /** vouch: the key is held by a server (0174), as the identity signed it (vouchMessage's held form): it counts for nothing (0702). */
  held?: true;
  /**
   * vouch: the device's box key (X25519, hex; 0454), as the identity and the key itself signed it (vouchMessage's
   * device form, 0702): the key is one of its person's devices. Only such a vouch counts from rules 17 on (the break).
   */
  box?: string;
  /**
   * vouch: what the key is among its person's devices, where no device signing with it says so (a browser's present
   * key: 0174), and the server device it signs in through (its key), as the identity signed them (`keyNameProof`: keyNameMessage).
   */
  keyName?: string;
  server?: string;
  keyNameProof?: string;
  /**
   * vouch: the statement's number (0713), as the identity signed it with the rest (statementMessage, `proof`): with it,
   * a statement naming its box key, its key name and server device inside what the identity signed (no `keyNameProof`), and the
   * key's own word (`keyProof`) 0702's (vouchMessage with the box). signs: the binding's number, as the signing key
   * signed it with the device, its log and its name (bindingMessage). Of several, the higher counts, not the later
   * `at`; none (made before): 0.
   */
  n?: number;
  /**
   * xwing (0755): the device's X-Wing key (ML-KEM-768 with X25519, hex), as its identity named it (`proof`:
   * xwingStatementMessage, numbered `n`) and the device said it (`keyProof`: xwingKeyMessage, by the key, `subject`).
   * Where to seal to it against a quantum computer; an older device knows no such kind, and seals as before.
   * backup-xwing (0806): a person's backup key's X-Wing half (backupXwing.ts), the identity its `subject`, the backup key
   * (X25519) its `box`, and the backup key's own XEdDSA signature its `proof`.
   */
  xwing?: string;
  /**
   * person-key (1041): a person's own sealing key, an X-Wing key (`xwing`), as their identity named it (`proof`:
   * personKeyMessage, numbered `n`, by `personKey`).
   * person-key-for (1041): that key sealed (`sealed`) to an X-Wing key of the person's (`subject`'s, as their identity
   * named it; or their backup key's half), by a device of theirs that has it; `of` says which key to which
   * (personKey.ts, personKeyFor), `n` its maker's number (the later of two for one key and recipient is kept: a key of before stays beside the one now).
   * secret-for (1041, 2a): the workspace's secret (its hash, `of`) sealed to a person's key (`subject`: what lockboxes
   * name it by, spaceKeys.ts) named after the removal that carries the secret was made, by a device of `person`'s
   * that holds it: one for each maker's person and recipient. Whoever opens it checks it against the hash that counts.
   */
  of?: string;
  sealed?: string;
  /**
   * revoke-key: the device may be in someone else's hands (0454: lost or stolen), as the person's device says, with its
   * signature over the record.
   */
  lost?: true;
  /**
   * revoke-key (0916): the workspace's secret made anew with it, sealed to each remaining device, where a device of the
   * workspace signs with the key revoked (the removal carries the secret: workspaceSecret.ts).
   */
  secret?: SealedSecret;
  /** ack, link, revoke-link: the genesis the workspace was pinned to where it was made (1020): one of a log of before is not taken again where the log has begun again (judge). */
  under?: string;
  /** link: the topic the link's holders look the workspace up by, hex. */
  topic?: string;
  /** link: when it stops letting people in (ms since 1970); 0: never. */
  expires?: number;
  /**
   * signs: the device's log in the workspace's base, which 0504 kept and 0903 ended, hex: read as it was signed, said no more.
   * checkpoint: the signing key it makes the chain's next writer, said by the writer (checkpoints.ts: the writing passed on).
   */
  writer?: string;
  /** signs: the device it binds, where another of its person's said it for it (1041: carried into a workspace the device has no copy of); none, its maker. */
  device?: string;
  /** signs: that device's own word for the binding (its key's signature: bindingDeviceMessage), with `device`. */
  deviceProof?: string;
  /** person-key: the signing keys of theirs the key is never sealed to, as the identity signed them (sorted; personKey.ts). */
  without?: string[];
  /** checkpoint (0903; its ID the subject): the checkpoint it follows (its ID); none, the first. */
  previous?: string;
  /** checkpoint: the records it places after `previous`, in order, each by its key (recordKey). */
  placed?: string[];
  /** checkpoint: what it says the log makes up to its last place (1013; log.ts, logState). One from before says none, and is read by no device. */
  state?: string;
  /**
   * continues (0686): `subject`, a removal from the workspace (a policy operation's hash) that took out someone who lost
   * their identity; `person`, the identity that takes their place; `signer`, a signing key of whoever recognised it,
   * whose `proof` signs continuesMessage. Said only: what the policy gives each is its operations'.
   *
   * founded (0689): the workspace forked (0688, 1069) as `subject`, the fork's ID (of one made before 1069, its genesis), by whoever's signing key is
   * `signer`, in the place of `person`, the owner who lost their identity; `places`, each other one's groups and roles
   * as they were, to give back as they come. `proof` signs foundedMessage. Made before its maker leaves, so those who
   * stay know where it went on; kept as the copies go on in it, so anyone there who may gives the places back.
   * Since 0753 a claim of ownership: `contests`, the claimant does not say they are the owner (no place swapped), the
   * claim made against the owner's; absent, they say they are (reclaiming), as every one before 0753 did.
   *
   * joined (0753): `person` goes on in the claim `subject`, named as above, leaving this workspace for it; `signer`,
   * a signing key of theirs, whose `proof` signs joinedMessage. Made before their device leaves, so those who stay see
   * who joined each claim.
   *
   * fork (1070): a fork of this workspace's family that its maker knows of, being in both: `subject`, its ID; `from`, the
   * workspace it was forked from; `person`, who made it; `made`, when, as its own beginning says (forksKnown.ts).
   *
   * handed (1152): the fork `subject`, a claim of ownership made in its owner's place, handed back to that owner under
   * their new identity, `person`: said in it as it is, and told its family as a fork is. A device from before reads it
   * as no known kind.
   */
  places?: [string, string, 'admin' | 'member'][];
  /** founded (0753): the claim contests the owner's place rather than reclaiming it. */
  contests?: true;
  /** fork: the workspace it was forked from, by its ID. */
  from?: string;
  /** fork: when it was made (ms). */
  made?: number;
  /** The device that made it, hex key. */
  by: string;
  /** When (ms), as the device that made it says: which key a device last said it signs with, and a person's latest name. */
  at: number;
  /** `by`'s signature over the rest, hex. */
  sig: string;
}

function message(r: Omit<MemberRecord, 'sig'>): Buffer {
  // A link's topic and expiry only where there are any: records made before them are signed as they were.
  const link = r.topic !== undefined ? [r.topic, r.expires ?? 0] : [];
  // Likewise the identity's key, and an event (by its hash: the event is signed in itself).
  const person = r.personKey !== undefined ? ['personKey', r.personKey] : [];
  const event = r.event !== undefined ? ['event', eventHash(r.event)] : [];
  // A policy operation is signed in itself, and named by its hash (the subject), which covers it.
  const policy = r.signer !== undefined ? ['signer', r.signer] : [];
  const heads = r.heads !== undefined ? ['heads', signedList(r.heads)] : [];
  const inSpaces = r.inSpaces !== undefined ? ['inSpaces', signedList(r.inSpaces)] : [];
  const policyHeads = r.policyHeads !== undefined ? ['policyHeads', signedList(r.policyHeads)] : [];
  const held = r.held ? ['held'] : [];
  const box = r.box !== undefined ? ['box', r.box] : [];
  const lost = r.lost ? ['lost'] : [];
  // A device's log in the base (0504, read still), and a checkpoint's (0903): only where there are any, as the rest.
  const writer = r.writer !== undefined ? ['writer', r.writer] : [];
  const previous = r.previous !== undefined ? ['previous', r.previous] : [];
  const placed = r.placed !== undefined ? ['placed', signedList(r.placed)] : [];
  // What a key is among its person's devices (a vouch's), likewise.
  const places = r.places !== undefined ? ['places', JSON.stringify(r.places)] : [];
  const contests = r.contests ? ['contests'] : [];
  const keyName = r.keyName !== undefined ? ['keyName', r.keyName, r.server ?? '', r.keyNameProof ?? ''] : [];
  // A statement's or binding's number (0713), likewise.
  const n = r.n !== undefined ? ['n', r.n] : [];
  // A device's X-Wing key (0755), likewise.
  const xwing = r.xwing !== undefined ? ['xwing', r.xwing] : [];
  // The secret a revocation carries (0916), likewise.
  const secret = r.secret !== undefined ? ['secret', ...sealedSecretText(r.secret)] : [];
  // The genesis an ack, a link or its revocation was made under (1020), likewise.
  const under = r.under !== undefined ? ['under', r.under] : [];
  // A person's key sealed to a device of theirs (1041), likewise.
  const sealed = r.sealed !== undefined ? ['sealed', r.of ?? '', r.sealed] : [];
  // The device a binding is of, said by another (1041), likewise.
  const device = r.device !== undefined ? ['device', r.device, r.deviceProof ?? ''] : [];
  // The keys a person's own key is never sealed to (1041), likewise.
  const without = r.without !== undefined ? ['without', signedList(r.without)] : [];
  // Which workspace a fork told of is of, and when it was made (1070), likewise.
  const from = r.from !== undefined ? ['from', r.from, r.made ?? 0] : [];
  return Buffer.from(signedText('kuraa-record', r.v, r.kind, r.workspace, r.subject, r.name ?? '', r.by, r.at, r.proof ?? '', r.person ?? '', r.keyProof ?? '', ...link, ...person, ...event, ...policy, ...heads, ...inSpaces, ...policyHeads, ...held, ...box, ...lost, ...writer, ...previous, ...keyName, ...places, ...n, ...contests, ...xwing, ...placed, ...secret, ...under, ...sealed, ...device, ...without, ...from));
}

/** What a signing key signed to say a device signs with it, before bindings were numbered (0713: read, never made). */
export const signsMessage = (device: string) => Buffer.from(signedText('kuraa-signs', device));
/** What a signing key signs to bind a device to it in a workspace (0713): the device, its log in the base, its name, numbered. */
export const bindingMessage = (device: string, writer: string | undefined, name: string | undefined, n: number) => Buffer.from(bindingText(device, writer, name, n));
/** What the device a binding names signs for it (1041): the device, the signing key and the binding's number. */
export const bindingDeviceMessage = (device: string, key: string, n: number) => Buffer.from(bindingDeviceText(device, key, n));
/** What a `signs` record's proof signs: its binding (0713) where numbered, else the device alone, as before. */
export const signsProofMessage = (r: Pick<MemberRecord, 'by' | 'device' | 'writer' | 'name' | 'n'>) => (r.n !== undefined ? bindingMessage(aboutOf(r), r.writer, r.name, r.n) : signsMessage(aboutOf(r)));
/** What a person's identity (its key, for its ID) and a signing key both sign to say the key is theirs (in every workspace). */
// Held by a server (0174): another message, so the mark is in what the identity signs, and cannot be taken off. With
// the device's box key (0702), its statement as a device, which alone counts from rules 17 on.
export const vouchMessage = (key: string, person: string, name: string, held = false, box?: string) => Buffer.from(vouchText(key, person, name, held, box));
/**
 * A statement's number (0713): the time as the identity signs it, past `after` (the highest it signed for that key that
 * the signer knows of), so a later statement is never numbered below an earlier one by a clock set back.
 */
export const statementNumber = (after = 0) => Math.max(Date.now(), Math.floor(after) + 1);
/**
 * The number in what a signing key signs for a `continues`, `founded` or `joined` (1013, the seventh audit: of several
 * the higher counts, as with a statement, where the date its passer-on gave had decided); none in one made before.
 */
// TRANSITION(1013, until 0.39): the forms with no number read, the later by date between two of them (recordIndex.ts, saidLater).
const numbered = (n: number | undefined): (string | number)[] => (n !== undefined ? ['n', n] : []);
/** A device's statement (0713): what a person's identity signs, numbered, to say a key is one of its person's devices, with its box key, key name and server device. */
export const statementMessage = (key: string, person: string, name: string, box: string, keyName: string | undefined, server: string | undefined, n: number) =>
  Buffer.from(statementText(key, person, name, box, keyName, server, n));
/** What a device's signing key signs to say its X-Wing key (0755). */
export const xwingKeyMessage = (key: string, xwing: string) => Buffer.from(xwingKeyText(key, xwing));
/** What a person's identity signs to name a device's X-Wing key (0755), with the device's own word for it. */
export const xwingStatementMessage = (key: string, person: string, xwing: string, n: number, keyProof: string) => Buffer.from(xwingStatementText(key, person, xwing, n, keyProof));
/**
 * What the identity's proof of a vouch signs (0713): its statement, where numbered; else 0702's statement or the vouch
 * before it (vouchMessage). The key's own proof is over vouchMessage either way.
 */
export const vouchProofMessage = (key: string, v: { person: string; name: string; held?: boolean; box?: string; keyName?: string; server?: string; n?: number }) =>
  v.n !== undefined && v.box !== undefined ? statementMessage(key, v.person, v.name, v.box, v.keyName, v.server, v.n) : vouchMessage(key, v.person, v.name, v.held === true, v.box);
/** What a person's identity signs to say what one of its keys is among their devices, and the server device it signs in through ('': none). */
export const keyNameMessage = (key: string, person: string, name: string, server = '') => Buffer.from(keyNameText(key, person, name, server));
/**
 * What a signing key signs to say that a removal from the workspace (`removal`, a policy operation's hash) took out
 * someone whose place an identity (`person`) takes (0686): they lost their identity, and this is theirs now.
 */
export const continuesMessage = (workspace: string, removal: string, person: string, n?: number) => Buffer.from(signedText('kuraa-continues', workspace, removal, person, ...numbered(n)));
/**
 * What a signing key signs to say the workspace was forked as `fork` in the place of its owner (`owner`),
 * with the places to give back (0689).
 */
export const foundedMessage = (workspace: string, fork: string, owner: string, places: [string, string, string][], contests = false, n?: number) => Buffer.from(signedText('kuraa-founded', workspace, fork, owner, JSON.stringify(places), ...(contests ? ['contests'] : []), ...numbered(n)));
/** What a signing key signs to say its person goes on in the claim `fork`, leaving the workspace for it (0753). */
export const joinedMessage = (workspace: string, fork: string, person: string, n?: number) => Buffer.from(signedText('kuraa-joined', workspace, fork, person, ...numbered(n)));
/** What a device signs to hand the server keeping its person's identity their settings' workspace (0611); `you` as JSON, `at` when (0709). */
export const accountYouMessage = (server: string, email: string, you: string, at: number) => Buffer.from(accountYouText(server, email, hashing('sha256').update(you).digest('hex'), at));
/** What the identity signs to tell the server keeping it that a device of theirs was removed (0611). */
export const accountGoneMessage = (server: string, person: string, key: string) => Buffer.from(accountGoneText(server, person, key));
/** What a device of a person's signs to ask the server keeping their identity one thing of their account's (0702). */
export const accountAskMessage = (server: string, email: string, what: string, at: number) => Buffer.from(accountAskText(server, email, what, at));
/** What a server signs of its sign-in page's word for it (0709, `/auth/api/info`). */
export const serverInfoMessage = (origin: string, key: string, at: string) => Buffer.from(serverInfoText(origin, key, at));
/** What a device of a person's signs to ask the server keeping their identity which workspaces it gives them (0698). */
export const accountGivenMessage = (server: string, email: string, at: number) => Buffer.from(accountGivenText(server, email, at));
/**
 * A checkpoint's ID: the hash of what it says (the one it follows, what it places, what it says the log makes, and
 * the writer it appoints). Checked as its record is read (readRecord), and as the chain is (checkpoints.ts).
 */
export function checkpointId(previous: string | null, placed: readonly string[], state: string | undefined, appoints?: { n: number; key: string }, passes?: string): string {
  return hashing('sha256').update(`checkpoint\0${previous ?? ''}\0${placed.join('\0')}${state ? `\0state\0${state}` : ''}${appoints ? `\0writer\0${appoints.n}\0${appoints.key}` : ''}${passes ? `\0passes\0${passes}` : ''}`).digest('hex');
}

/**
 * What a signing key signs to say a checkpoint (0940): the checkpoint, by its ID, which covers what it places and the
 * one before it, in its workspace. Whose the checkpoint is: the key's person's, whatever its device says it signs with later.
 */
export const checkpointMessage = (workspace: string, id: string) => Buffer.from(signedText('kuraa-checkpoint', workspace, id));
/** What a person's identity signs to say a signing key is no longer theirs. */
export const revokeKeyMessage = (key: string) => Buffer.from(revokeKeyText(key));

export const sign = (message: Buffer, key: SigningKey, role: Role) => signHex(role, key, message);

/** Whether a record is one a device makes about itself (signs; ack, 0072; moved, 1040): the latest of each device counts. */
export const aboutItself = (k: RecordKind) => k === 'signs' || k === 'ack' || k === 'moved';
/** The device such a record is about: its maker, or the device a binding names (1041: its proof is the signing key's over that device, and the device's own beside it, so no one binds a device to a key, nor a key to a device, that did not sign it). */
export const aboutOf = (r: Pick<MemberRecord, 'by' | 'device'>) => r.device ?? r.by;

/**
 * Whether a record is one a person makes, with their identity's signature (vouch, revoke-key, xwing, person-key): any
 * member may pass it on; or one their devices make for one of them (person-key-for). Of those that say the same, the
 * latest is kept (recordStore.ts).
 */
export const byPerson = (k: RecordKind) => k === 'vouch' || k === 'revoke-key' || k === 'xwing' || k === 'person-key' || k === 'person-key-for' || k === 'secret-for';

/** A policy record's operation as it was signed (its hash and signature checked on it). */
export const signedEntry = (r: MemberRecord): SignedEntry => ({ id: r.subject, op: r.op!, parents: r.parents!, signer: r.signer!, proof: r.proof!, ...(r.person !== undefined ? { person: r.person } : {}), ...(r.n !== undefined ? { n: r.n } : {}) });
/** A policy record's operation, as policy.ts takes it (readEntry: a form from before read as today's, 0915). */
export const policyEntry = (r: MemberRecord): PolicyEntry => readEntry(signedEntry(r));

export function signRecord(r: Omit<MemberRecord, 'v' | 'sig' | 'by' | 'at'> & { at?: number }, key: SigningKey): MemberRecord {
  const body = { v: 1 as const, ...r, by: key.publicKey.toString('hex'), at: r.at ?? Date.now() };
  return { ...body, sig: signHex('device', key, message(body)) };
}

/**
 * What a record says, as a key two devices compare (0071): what is kept once,
 * whoever passed it on (a person's event, a policy operation),
 * by that; anything else by its signature. Two devices holding the same event
 * passed on by different devices hold the same records, as far as asking for
 * what is missing goes (node.ts, digestOf), and do not ask each other for ever.
 */
export function recordKey(r: MemberRecord): string {
  if (r.kind === 'key-event' && r.event) return `e:${eventHash(r.event)}`;
  if (r.kind === 'policy') return `p:${r.subject}`;
  // A backup key's word (0806), the same whoever makes it (xeddsa.ts: deterministic), once.
  if (r.kind === 'backup-xwing') return `b:${r.subject}:${r.proof}`;
  return `s:${r.sig}`;
}

/** A record's key, short (node.ts, want): 64 bits of its hash. */
export const shortKey = (r: MemberRecord) => hashing('sha256').update(recordKey(r)).digest('hex').slice(0, 16);

/**
 * How far ahead of this device's clock a record whose date can decide something may say it was made (0071): further,
 * and it waits until it is no longer ahead, as one dated years ahead would count for good. Those are few (DATED,
 * below). Every other record is taken whatever its date (1013, the seventh audit: a device whose clock ran a day fast
 * had its removals, its key events and, where it was the writer, its checkpoints left out by every other for that
 * day, though nothing reads their date: their order is the chain's, and what each rests on).
 */
export const FUTURE_MS = 10 * 60_000;
/**
 * The kinds of which the latest counts, by date where neither of two is numbered (recordIndex.ts, saidLater): made so
 * before 0713 (signs, vouch) and before 0.37 (ack, continues, founded, joined).
 */
// TRANSITION(1013, until 0.39): unnumbered records of these kinds held back by their date; a link's stays (below).
const DATED = new Set<RecordKind>(['signs', 'vouch', 'ack', 'continues', 'founded', 'joined']);
/**
 * Whether a record's date can decide something between devices: an unnumbered one of a kind the latest of which
 * counts; and a link's, which is set against the date of a lost device's revocation (members.ts, closeLinks) and
 * against this device's clock for what a spent link's topic is kept (inviting.ts).
 */
export const dateDecides = (r: Pick<MemberRecord, 'kind' | 'n'>) => r.kind === 'link' || (r.n === undefined && DATED.has(r.kind));

const linkId = z.string().regex(/^[0-9a-f]{16}$/);
/** An X-Wing key (0755): its public half, 1216 bytes, hex. */
const xwingKey = z.string().regex(/^[0-9a-f]{2432}$/);
const policyHeads = z.array(hexKey).max(1000);
/**
 * What a checkpoint places, by its key: an operation by its hash (`p:`), and its note of a key that signs nothing
 * from there on (`o:` and the key, 1052).
 */
// TRANSITION(1052, until 0.41): and what a log of before placed of devices, read at its edge (log.ts): a sign-out by
// its signature (`s:`), an identity's change by its hash (`e:`), an identity's claim on a signing key (`c:`, 0939).
const placedKey = z.string().regex(/^(?:[pseo]:[0-9a-f]{64,128}|c:[0-9a-f]{128}(?:(?:0[23])?[0-9a-f]{64})?)$/);
/**
 * The fields of a record's signed text that are not a key, a number or a word of its own (0361): its name, and the
 * workspace (refused later unless it is this one). Never one holding the text's separator.
 */
const freeField = z.string().refine((s) => !s.includes('\0'));
/** What every record carries; and fields only some kinds do (below), refused on others. Attestations (`attest`) are no longer taken (0078). */
const anyRecord = z.object({
  v: z.literal(1), workspace: freeField, subject: hexKey, by: hexKey, at: z.number(), sig: signature,
  name: freeField.optional(), proof: signature.optional(), person: hexKey.optional(), keyProof: signature.optional(),
  personKey: absent, event: absent, op: absent, parents: absent, signer: absent, heads: absent, inSpaces: absent, policyHeads: absent, topic: absent, expires: absent, attestation: absent, held: absent, box: absent, writer: absent, previous: absent, placed: absent, keyName: absent, server: absent, keyNameProof: absent, n: absent, contests: absent, xwing: absent, secret: absent, under: absent, of: absent, sealed: absent, from: absent, made: absent,
});

/** A fork (1069): by its ID; one made before forks had an ID of their own, by its genesis. */
const forkNamed = hexKey.or(z.string().regex(WORKSPACE_ID));

/** A record as it travels (0163), checked for shape, each kind with what it carries; its signatures are checked after. */
const memberRecord = z.discriminatedUnion('kind', [
  anyRecord.extend({ kind: z.literal('revoke-link'), subject: linkId, under: hexKey.optional() }),
  anyRecord.extend({ kind: z.literal('link'), subject: linkId, topic: hexKey, expires: z.int().nonnegative().default(0), under: hexKey.optional() }),
  // Numbered since 0713 (`n`, its proof over the binding); none: one from before, its proof over the device alone.
  anyRecord.extend({ kind: z.literal('signs'), proof: signature, writer: hexKey.optional(), n: z.int().positive().optional(), device: hexKey.optional(), deviceProof: signature.optional() }).refine((r) => r.device === undefined || (r.n !== undefined && r.deviceProof !== undefined)),
  // A checkpoint of the policy's order (0903): the one it follows, and the records it places after it, by their keys
  // (as many as wait: one that appoints must place what lets it, wherever that falls; a record's size is the transport's to bound).
  // The signing key it is said with, and that key's signature of it (0940: checkpointMessage); one from before names none.
  // `state`: what it says the log makes up to its last place (1013; log.ts, logState); a check, and optional: one that says none is read all the same (checkpoints.ts).
  // `n`: it makes its signing key the writer, the chain's n-th (1013; checkpoints.ts).
  anyRecord.extend({ kind: z.literal('checkpoint'), previous: hexKey.optional(), placed: z.array(placedKey), signer: hexKey.optional(), state: hexKey.optional(), n: z.int().positive().optional(), writer: hexKey.optional() }).refine((r) => (r.signer === undefined) === (r.proof === undefined) && (r.writer === undefined || (r.n === undefined && r.signer !== undefined && r.writer !== r.signer))),
  // A person's records name the key that signed them (0066); those from before identities had logs do not, and count for nothing.
  // What the key is among its person's devices (a browser's), where said: its name and its proof together, a server device only with them.
  // Numbered (0713): a statement, naming its box key, its key name and server device in what the identity signed (no proof of their own).
  anyRecord.extend({ kind: z.literal('vouch'), person: hexKey, personKey: identityKey, proof: signature, name: freeField, keyProof: signature, held: z.literal(true).optional(), box: hexKey.optional(), keyName: freeField.optional(), server: hexKey.optional(), keyNameProof: signature.optional(), n: z.int().positive().optional() })
    .refine((r) => (r.server === undefined || r.keyName !== undefined) && !(r.held && r.box !== undefined)
      && (r.n !== undefined ? r.box !== undefined && r.keyNameProof === undefined : (r.keyName === undefined) === (r.keyNameProof === undefined))),
  // A device's X-Wing key named by its identity (0755), with the device's own word for it.
  anyRecord.extend({ kind: z.literal('xwing'), person: hexKey, personKey: identityKey, proof: signature, keyProof: signature, xwing: xwingKey, n: z.int().positive() }),
  // A person's backup key's X-Wing half (0806), named by the backup key itself: whose (`subject`), the backup key (`box`).
  anyRecord.extend({ kind: z.literal('backup-xwing'), box: hexKey, xwing: xwingKey, proof: z.string().regex(/^[0-9a-f]{128}$/) }),
  anyRecord.extend({ kind: z.literal('revoke-key'), person: hexKey, personKey: identityKey, proof: signature, heads: z.array(commit).max(1000).optional(), inSpaces: z.array(commit).max(1000).optional(), policyHeads: policyHeads.optional(), lost: z.literal(true).optional(), secret: sealedSecret.optional() })
    .refine((r) => r.inSpaces === undefined || r.heads !== undefined),
  anyRecord.extend({ kind: z.literal('key-event'), event: keyEvent }).refine((r) => eventIdentity(r.event) === r.subject),
  // Someone's place taken by a new identity of theirs (0686): the removal that took them out, the new identity, and the
  // signing key of whoever recognised it. An older device reads it as no known kind, and only shows no mark.
  anyRecord.extend({ kind: z.literal('continues'), person: hexKey, signer: hexKey, proof: signature, n: z.int().positive().optional() }),
  // The workspace forked (0689, 1069): the fork, by its ID, the owner whose place was taken, the places to give back.
  anyRecord.extend({ kind: z.literal('founded'), subject: forkNamed, person: hexKey, signer: hexKey, proof: signature, places: z.array(z.tuple([z.string().max(40), z.string().max(70), z.enum(['admin', 'member'])])).max(5000), contests: z.literal(true).optional(), n: z.int().positive().optional() }),
  // Someone gone on in a claim of ownership (0753): the fork, by its ID, the person, their signing key.
  anyRecord.extend({ kind: z.literal('joined'), subject: forkNamed, person: hexKey, signer: hexKey, proof: signature, n: z.int().positive().optional() }),
  // A fork someone in both told this workspace of (1070): its ID, the workspace it is of, who made it, and when.
  anyRecord.extend({ kind: z.literal('fork'), subject: z.string().regex(WORKSPACE_ID), from: z.string().regex(WORKSPACE_ID), person: hexKey, made: z.int().nonnegative() }),
  // A claim handed back to the owner it was made in the place of (1152): the fork's ID, and the owner's new identity.
  anyRecord.extend({ kind: z.literal('handed'), subject: z.string().regex(WORKSPACE_ID), person: hexKey }),
  // Its maker (0918): the person, and in one made before 1067 a statement's number (entrySigned checks them against the operation's signature).
  anyRecord.extend({ kind: z.literal('policy'), op: signedOp, parents: z.array(z.string()), signer: z.string(), proof: signature, n: z.int().positive().optional() }).refine((r) => r.n === undefined || r.person !== undefined),
  anyRecord.extend({ kind: z.literal('ack'), policyHeads, n: z.int().positive().optional(), under: hexKey.optional() }),
  // A device under another key from now on (1040): said by the key of before (`by`), the key it is under now its subject.
  anyRecord.extend({ kind: z.literal('moved') }),
  // A person's own sealing key named by their identity (1041), the identity its subject.
  anyRecord.extend({ kind: z.literal('person-key'), person: hexKey, personKey: identityKey, proof: signature, xwing: xwingKey, n: z.int().positive(), without: z.array(hexKey).min(1).max(256).optional() }).refine((r) => r.person === r.subject),
  // That key sealed to a device of theirs, or to their backup key's half (1041): what it seals to whom (`of`), and the sealed key.
  anyRecord.extend({ kind: z.enum(['person-key-for', 'secret-for']), person: hexKey, of: hexKey, sealed: z.string().regex(/^[A-Za-z0-9_-]{1,4096}$/), n: z.int().positive() }),
]);

/** A record from another device, checked for shape and signature; null if it is not one. */
export function readRecord(v: unknown): MemberRecord | null {
  // A vouch from before 0713 names the server device as `seat`: read as `server`, which its signatures never named.
  if (v && typeof v === 'object' && 'seat' in v && !('server' in v)) {
    const { seat, ...rest } = v as { seat: unknown };
    v = { ...rest, server: seat };
  }
  const rec: MemberRecord | null = parsed(memberRecord, v);
  if (!rec) return null;
  const { sig, ...body } = rec;
  if (!crypto.verify(message(body), Buffer.from(sig, 'hex'), Buffer.from(rec.by, 'hex'))) return null;
  // Each says what only the key it is about could say (an identity's key, Ed25519 or P-256: 0454).
  const proven = (message: Buffer, key: string, proof = rec.proof!) => verifyHex(key, message, proof);
  const kind = rec.kind;
  if (kind === 'signs' && !proven(signsProofMessage(rec), rec.subject)) return null;
  // A binding that names its device carries that device's own word (the audit of 1041: by the signing key's alone,
  // anyone bound another's device to a key of their own making, and it was no one's device from then on).
  if (kind === 'signs' && rec.device !== undefined && !proven(bindingDeviceMessage(rec.device, rec.subject, rec.n!), rec.device, rec.deviceProof)) return null;
  // Whether the key that signed is the identity's (and counts) is for whoever reads the records with the identity's log (identity.ts).
  if (kind === 'vouch') {
    // The key's own word: the vouch (0702's statement, where it names a box). The identity's: its numbered statement
    // where it is one (0713), which holds the key name and server device; else the same, and the key name by a proof of its own.
    const m = vouchMessage(rec.subject, rec.person!, rec.name!, rec.held === true, rec.box);
    if (!proven(vouchProofMessage(rec.subject, { ...rec, person: rec.person!, name: rec.name! }), rec.personKey!) || !proven(m, rec.subject, rec.keyProof)) return null;
    if (rec.n === undefined && rec.keyName !== undefined && !proven(keyNameMessage(rec.subject, rec.person!, rec.keyName, rec.server), rec.personKey!, rec.keyNameProof)) return null;
  }
  // Named by the identity, said by the key itself (0755).
  if (kind === 'xwing' && (!proven(xwingStatementMessage(rec.subject, rec.person!, rec.xwing!, rec.n!, rec.keyProof!), rec.personKey!) || !proven(xwingKeyMessage(rec.subject, rec.xwing!), rec.subject, rec.keyProof))) return null;
  if (kind === 'person-key' && !proven(Buffer.from(personKeyText(rec.subject, rec.xwing!, rec.n!, rec.without)), rec.personKey!)) return null;
  // Its backup key's word alone (whether the identity's log names that backup key is for whoever reads it with the log).
  if (kind === 'backup-xwing' && !backupXwingHolds({ person: rec.subject, backup: rec.box!, xwing: rec.xwing!, proof: rec.proof! })) return null;
  if (kind === 'continues' && !proven(continuesMessage(rec.workspace, rec.subject, rec.person!, rec.n), rec.signer!)) return null;
  if (kind === 'founded' && !proven(foundedMessage(rec.workspace, rec.subject, rec.person!, rec.places!, rec.contests === true, rec.n), rec.signer!)) return null;
  if (kind === 'joined' && !proven(joinedMessage(rec.workspace, rec.subject, rec.person!, rec.n), rec.signer!)) return null;
  if (kind === 'revoke-key' && !proven(revokeKeyMessage(rec.subject), rec.personKey!)) return null;
  if (kind === 'policy' && !entrySigned(rec.workspace, signedEntry(rec))) return null;
  if (kind === 'checkpoint' && rec.signer !== undefined && !proven(checkpointMessage(rec.workspace, rec.subject), rec.signer)) return null;
  // And its ID what it says: its signature is over the ID alone, so a copy that places, follows or says the log makes
  // something else, its ID and signature as they were, read as signed, and was kept in the true one's place (the true
  // one, coming after, was one held already), its chain ending there on this device.
  if (kind === 'checkpoint' && rec.signer !== undefined && rec.subject !== checkpointId(rec.previous ?? null, rec.placed ?? [], rec.state, rec.n !== undefined ? { n: rec.n, key: rec.signer } : undefined, rec.writer)) return null;
  return rec;
}

/** What a device knows when it judges a record. */
export interface Standing {
  workspace: string;
  /** This device's key. */
  self: string;
  /** Devices in the workspace (0072: as people, their keys and the policy say). */
  members: Set<string>;
  /** Devices out: dropped, their key revoked, their person taken out; or removed before (0072). */
  removed: Set<string>;
  /**
   * Of those, the devices out only because their own person revoked their key (0433): what they say of who they are
   * (a new key they sign with, its vouch, their person's log) is taken, and proves itself; nothing else of theirs.
   */
  back?: Set<string>;
  /** Of those, the devices of people who left by themselves (0702, M15): where the workspace went on (`founded`), and that they joined it (`joined`), is theirs to say. */
  left?: Set<string>;
  /** Devices whose person is an admin of the workspace (policy.ts); null: no policy yet, every member's word counts (0038). */
  managers: Set<string> | null;
  /** The person each device is (as its signing key's vouch says), where known: a person revokes their own keys (0071). */
  persons?: Map<string, string>;
  /**
   * The person each device's key is or was (who.ts, personOfKey: a key revoked or left behind is still whose it was), for
   * a revocation it passes on: a device of the person's whose own key was revoked (by a thief holding the identity's key,
   * say) still passes the person's word on, as who.ts counts it (ownWrapped); else that word reached only the devices
   * that took it before (0792, A2).
   */
  once?: Map<string, string>;
  /**
   * The people who could own the workspace at all, as the records say (policyOrder.ts, possibleOwners): a checkpoint is
   * taken only from a device of theirs (P-3 of the audit of 20 December, 0974). None given: from anyone's, as before.
   */
  owners?: Set<string>;
  /**
   * The devices whose person may make an invite link (an admin of the workspace or of a group): a link is taken only
   * from one of them (P-4, 0974). None given: from an admin's (`managers`).
   */
  linkMakers?: Set<string>;
  /**
   * What the checkpoints held place, by key (recordKey): a key's revocation among them is taken whoever passes it on,
   * as every device that reads the chain must hold what it places. None given: nothing is known placed.
   */
  placed?: ReadonlySet<string>;
  /** The checkpoints held of the form since the log began again (1013), by ID. */
  formNow?: ReadonlySet<string>;
  /** What a person's key, or the workspace's secret, may be sealed as here (sealedSlot): none given, anything. */
  sealedFor?: ReadonlySet<string>;
  /** The devices that run on a server, as their person's identity says (who.ts, keyNames). */
  servers?: ReadonlySet<string>;
  /** Now, as this device's clock says (ms). */
  now?: number;
  /**
   * The log begun again here (1020: the pinned genesis goes on from another): that genesis; the operations and
   * checkpoints held that follow from it, by ID (policyOrder.ts, followsFrom); `from`, what the pinned genesis goes on
   * from; `before`, what each genesis held up to the pinned one goes on from. Nothing of before is taken again from
   * a device still behind (judge, underBegun).
   */
  begun?: Begun;
  /** The signing keys that are, or were, of someone who could own the workspace (`owners`): whose beginning of the log beside the pinned one is held (genesisHeld). */
  ownerKeys?: ReadonlySet<string>;
  /** The keys the identities of those who could own the workspace have or had: what a handover's word is signed with (handedHolds). */
  ownerIdKeys?: ReadonlySet<string>;
}

export interface Begun { pin: string; from?: string; ops: Set<string>; checkpoints: Set<string>; before: Set<string>; beside: Map<string, Set<string>> }

/**
 * Whether a genesis is one a device pinned to a log begun again holds (1020): the pinned one, one of those before it,
 * one that goes on from it, or one beside it (it goes on from what the pinned one goes on from) signed by a key that
 * is or was a possible owner's (`owned`): of two beginnings the one by a key the owner's now is followed, then the
 * lesser (Identity.goOnIfBegun), so the greater is held too (the third full audit: a writer that began the log again
 * and was then signed out left the devices under its beginning there for good, where the next writer's had the
 * greater ID). So too one that leaves this device's line further back, or carries a handover's word (1050): another
 * line of the workspace, said to its people (Identity.linesBeside), one record each. Anyone else's beside it is not
 * held: a member's, made by the thousand, stayed on every device.
 */
export const genesisHeld = (subject: string, after: string | undefined, b: Pick<Begun, 'pin' | 'before' | 'beside'>, owned: boolean): boolean =>
  subject === b.pin || b.before.has(subject) || after === b.pin || (!!after && (b.before.has(after) || b.beside.has(after)) && owned);

/**
 * Whether a beginning carries a handover's word that holds as far as its own signature goes (1050): signed by a key
 * that an identity of someone who could own the workspace has or had (`idKeys`; none given: not asked), over the
 * genesis it goes on from. Whether it is followed is Identity's to say (handedBy); this is whether it is held and said
 * as another line at all (the reviews of 27 December: any member's genesis with a word of the right shape was, by
 * the thousand).
 */
export function handedHolds(r: MemberRecord, idKeys: ReadonlySet<string> | undefined): boolean {
  const op = r.kind === 'policy' ? policyEntry(r).op : undefined;
  if (op?.t !== 'genesis' || !('state' in op) || !op.handed) return false;
  if (!idKeys) return true;
  const h = op.handed;
  return !!op.state.after && idKeys.has(h.personKey) && verifyHex(h.personKey, handoverMessage(r.workspace, op.state.after, { who: h.who, link: h.link }, h.n, h.signer), h.given);
}

/**
 * Whether a record is of the log as it stands where the log has begun again (1020), this device's own too: a genesis
 * only where it is one a device holds under this one (genesisHeld); an operation only once its parents are held and
 * follow from the pinned genesis (one of before names some that never do); a checkpoint only after one held, the first
 * placing the pinned genesis; an acknowledgement, a link or its revocation only where made under the pinned genesis.
 * Else it waits: what it waits for may yet come.
 */
function underBegun(r: MemberRecord, b: Begun, ownerKeys?: ReadonlySet<string>, ownerIdKeys?: ReadonlySet<string>): boolean {
  if (r.kind === 'policy') {
    const e = policyEntry(r);
    return e.op.t === 'genesis' ? genesisHeld(r.subject, e.op.state.after, b, !ownerKeys || ownerKeys.has(r.signer ?? '') || handedHolds(r, ownerIdKeys)) : e.parents.length > 0 && e.parents.every((p) => b.ops.has(p));
  }
  // One of another beginning held too: who confirms changes there says whether to go to it (beginnings.ts, elsewhere).
  if (r.kind === 'checkpoint') return [[b.pin, b.checkpoints] as const, ...b.beside].some(([id, under]) => (r.previous ? under.has(r.previous) : !!r.placed?.includes(`p:${id}`)));
  if (r.kind === 'ack' || r.kind === 'link' || r.kind === 'revoke-link') return r.under === b.pin;
  return true;
}

/** What a device that may come back (0433) says of who it is now: the key it signs with, its vouch, its person's log. */
const COMING_BACK = new Set<RecordKind>(['signs', 'vouch', 'key-event']);

/** Records whose word is wholly their makers' signatures, whoever passes them on: taken from a device out too (judge). */
const OWN_WORD = new Set<RecordKind>(['key-event', 'vouch', 'xwing', 'backup-xwing', 'person-key', 'policy', 'checkpoint']);

/** Records whose word is in their own signatures, by people and keys, not in the device that made them (0072): taken from whoever passes them on. */
export const selfProven = (k: RecordKind) => k === 'key-event' || k === 'vouch' || k === 'revoke-key' || k === 'signs' || k === 'policy' || k === 'continues' || k === 'founded' || k === 'joined' || k === 'xwing' || k === 'backup-xwing' || k === 'person-key';

/** What a `person-key-for` or `secret-for` says it seals, to whom: what Standing.sealedFor lists. */
export const sealedSlot = (r: Pick<MemberRecord, 'kind' | 'person' | 'subject' | 'of'>) => `${r.kind === 'person-key-for' ? r.person : ''}\0${r.subject}\0${r.of}`;

/**
 * Whether to take a record now: 'take', 'wait' (its maker is not known to be in
 * yet, or what lets it make it has not come; it comes again with the next
 * hello), or 'refuse' (another workspace's, or an out device's).
 */
export function judge(r: MemberRecord, s: Standing): 'take' | 'wait' | 'refuse' {
  if (r.workspace !== s.workspace) return 'refuse';
  // A checkpoint of before the log began again, this device's own too (below; before its own word is taken: it took
  // its own old ones back from a device that still had them, and Health said the update could not finish).
  if (r.kind === 'checkpoint' && (!r.signer || (!r.state && r.n === undefined && !(r.previous && s.formNow?.has(r.previous))))) return 'refuse';
  // Where the log has begun again (1020), nothing of before, this device's own neither (a device still behind
  // gave back all this one had made under the log of before, and with it the whole of that log: the second full audit).
  if (s.begun && !underBegun(r, s.begun, s.ownerKeys, s.ownerIdKeys)) return 'wait';
  if (r.by === s.self) return 'take';
  // Where the workspace went on (0689), and who joined a claim (0753), is said by someone leaving it: taken however late
  // it comes; from someone taken out by another, not (0702, M15).
  // A person's key events and statements, and policy operations, are their makers' word in their own signatures, taken
  // from anyone (selfProven): from a device out too (0792, A2), as from one never seen, which it can make itself be with a
  // key of its own. Refused, they reached the devices that took them before it was out, and no others: an identity in
  // dispute on some and not on others, an operation its revoker had seen counting on some alone.
  // A key's revocation a checkpoint places is taken whoever passes it on, its maker out since or its passer-on signed
  // out: a device that joins later held the chain's checkpoint and not what it placed, and its chain ended there for
  // good (the audit of 24 December). Not placed, one from a device out waits (a later checkpoint may place it).
  // So too one whose key the chain notes (1052): a device that joins later reads the note, and holds the sign-out it is for.
  if (r.kind === 'revoke-key' && (s.placed?.has(recordKey(r)) || s.placed?.has(`o:${r.subject}`))) return 'take';
  if (r.kind === 'revoke-key' && s.placed && s.removed.has(r.by) && !s.back?.has(r.by)) return 'wait';
  if (s.removed.has(r.by) && !OWN_WORD.has(r.kind) && !(s.back?.has(r.by) && (COMING_BACK.has(r.kind) || r.kind === 'revoke-key')) && !((r.kind === 'founded' || r.kind === 'joined') && s.left?.has(r.by))) return 'refuse';
  if (dateDecides(r) && r.at > (s.now ?? Date.now()) + FUTURE_MS) return 'wait';
  // A revocation's cutoff (the commits that still count) is said by a device of the person revoking (0071): no
  // one else may wrap their signature with commits of their own choosing. An admin's device too (0708), which may drop
  // any device with its commits as the cutoff already: so a revocation reaches a workspace where the person has no
  // other device in, and by the order alone for the policy (who.ts, ownWrapped).
  if (r.kind === 'revoke-key') return s.persons?.get(r.by) === r.person || s.once?.get(r.by) === r.person || !!s.managers?.has(r.by) ? 'take' : 'wait';
  // A checkpoint (0903) is a device's word of the owner's: taken from a device that is, or was, of someone who could
  // own the workspace (which chain it counts in, and whether it counts, is the order's to say: checkpoints.ts), from a
  // member's, a server's or a stranger's not (0974: a member wrote thousands, each judged on every device).
  // One naming no key is read by no device: not taken. One saying no state is taken (the state is a check, and
  // optional since 24 December, so that a later version may say none) where it appoints a writer or follows one
  // held of the form since the log began again (1013). Those of before said none either, and a device that has let
  // go of them (carries/log-begun-again.ts) took them back from any that had not yet, and Health said for good
  // that the update could not finish (the audit of 24 December). Refused above.
  if (r.kind === 'checkpoint') return [s.persons?.get(r.by), s.once?.get(r.by)].some((p) => !!p && (!s.owners || s.owners.has(p))) ? 'take' : 'wait';
  if (selfProven(r.kind)) return 'take';
  // A person's key sealed to a device of theirs (1041): by a device of theirs alone, which alone could have it. And the
  // workspace's secret sealed to a person's key (secret-for): one from each person's devices, so none writes over another's.
  // The person's key sealed to their backup key's half is taken from a device once theirs too: after a recovery with no
  // device left, every device that could have sealed it is one of those.
  // Only what could be opened (the reviews of 1041: with any `of` taken, a member's device filled every device's
  // records): the person's key as a statement of theirs names it, to a key their identity named for a device of theirs
  // or their backup key's half; the secret a removal carries, to a key someone is sealed to. And never from a server's
  // device of the person's (decision 3: it has no such key, and its word for one would stand in the true one's place).
  if ((r.kind === 'person-key-for' || r.kind === 'secret-for') && ((s.sealedFor && !s.sealedFor.has(sealedSlot(r))) || s.servers?.has(r.by))) return 'wait';
  if (r.kind === 'person-key-for' || r.kind === 'secret-for') return s.persons?.get(r.by) === r.person || (r.kind === 'person-key-for' && r.subject === r.person && s.once?.get(r.by) === r.person) ? 'take' : 'wait';
  if (!s.members.has(r.by)) return 'wait';
  // The workspace's secret, invite links and their revocation (0099): a person's device's to say, not a server's (a
  // server lets no one in, and must not hand out, or change, where the others are found).
  if ((r.kind === 'link' || r.kind === 'revoke-link') && s.managers && !s.persons?.has(r.by)) return 'refuse';
  // An invite link, from a device of someone who may make one (0974): a member's links let no one in (inviting.ts,
  // refuseGrant), and announced they pushed the others' out of what every device announces. One that may later waits.
  if (r.kind === 'link' && s.managers && !(s.linkMakers ?? s.managers).has(r.by)) return 'wait';
  return 'take';
}
