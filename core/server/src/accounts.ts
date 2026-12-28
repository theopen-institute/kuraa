// Accounts a server keeps (docs/decisions/0611-server-held-identities.md, 0643): identities in server control, beside
// those in their people's control. The server holds the identity's key (0454: the one place that holds it), and its
// person signs in with a passkey made on this server's page (0643: no passwords), or a passcode mailed to the address:
//
// - Made on the server's page (apps/web auth.ts): the address proved by a passcode mailed to it (six digits, ten
//   minutes, five tries, ten wrong a day for an address: 0694) or by an invitation (0642), then a name and a passkey; the identity is made here, its key
//   kept here; its recovery key made in its person's browser and shown to save, never here (0702: always the person's).
// - A device of theirs signing in (the app): it asks the server (an *ask*), opens the server's page in a browser, where
//   its person uses their passkey (or proves the address and makes one), and the page hands back a one-time code
//   (`kuraa://account?…`, or typed); the app gives that code with the secret only it holds (a *grant*), and the server
//   vouches for the device's own signing key, as the device holding an identity does when its words are typed (0454),
//   and hands it the person's settings' workspace. The same for an act needing the identity's key (lent for it), for a
//   new address, and for moving the identity here, or back to a device.
// - A passkey lost, or a browser without one: the address proved by a passcode mailed, and a new passkey made. Whoever
//   runs the server, or reads the address's mail, can act as its person: the trust this way of keeping an identity asks
//   for, said where it is chosen.
// - Moved here from a person's own device (Move…): the device holding it moves it to a key made here (0454's move);
//   its recovery key stays the person's, so they can always take it back.
// - Moved back to a device of theirs: the server gives the key it holds (and the recovery key, where it made the
//   identity), and the device moves the identity to a key of its own (after a rotation to a recovery key of its own,
//   where the server had theirs), so nothing the server keeps is worth anything after; then the account is deleted.
// - Invited by the server's owner (0642): an address and a name, mailed a link to the server's page, where its person
//   makes their passkey. Where the server makes accounts by invitation alone, a passcode to make one is mailed only to an
//   address invited.
//
// The answers say nothing of whether an address has an account: a passcode is asked for the same way for either, and
// what it proves (an account there to sign in to, or none, to make one) is said only once it is typed.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import crypto from 'hypercore-crypto';
import { accountAskMessage, accountGivenMessage, nameXwing, personKeyAnewForAccount, personKeyForAccount, type PersonKeyStatement, xwingWordHolds, keyToVouch, type KeptSaid, type XwingStatement, accountGoneMessage, accountYouMessage, handoverText, incept, moveBody, moveText, readEvent, resolveIdentity, revokeKeyMessage, sealToKey, signHex, statementMessage, statementNumber, verifyHex, writePrivate, type AccountAct, type KeyEvent, type UnsignedMove, type Vouched } from '@kuraa-writer/host';
import { isSealed, openSecret, sealSecret } from './accountsKey.js';
import { isVaulted, newVaultKey, NO_PRF, openFromVault, sealInVault, unwrapVault, wrapVault } from './vault.js';
import type { Mailer } from './mail.js';
import { HeldByNetwork } from './networks.js';
import type { Passkey, PasskeyStore } from './serverDevices.js';


/** How long a passcode works, and how many tries it takes; how long the proof it gives may be used. */
export const PASSCODE_MS = 10 * 60_000;
export const PASSCODE_TRIES = 5;
/**
 * Wrong passcodes for one address, whichever passcodes they were for, before its passcodes stop working until the
 * first of them is a day old (0694): six digits guessed at ten a day, not five for each of the passcodes mailed.
 */
export const PASSCODE_WRONG_A_DAY = 10;
const DAY_MS = 24 * 60 * 60_000;
export const PROOF_MS = 30 * 60_000;
/** How long between a move's two steps (in, or out). */
export const MOVE_MS = 5 * 60_000;
/** How long an app's ask waits to be approved on the page and its code given back (0643), and the tries at its code. */
export const ASK_MS = 10 * 60_000;
const ASK_TRIES = 5;
/** Mail to one address: one a minute, ten an hour. */
const MAIL_GAP_MS = 60_000;
const MAIL_AN_HOUR = 10;
/**
 * Passcodes mailed by this server in an hour, from all who ask (0702, low; counted by the web side as they are asked):
 * so that no one sends its mail to address after address. What bounds the addresses with wrong passcodes too (WRONG_MOST).
 */
export const MAIL_ALL_AN_HOUR = 1000;
/**
 * The most addresses whose wrong passcodes are counted at once (0969, S-1): more than a day's passcodes can name (a wrong
 * try needs a passcode, all of them mailed within MAIL_ALL_AN_HOUR, and each address is counted for a day after its last),
 * so that the count is never full of others' while one is guessed at.
 */
const WRONG_MOST = 25 * MAIL_ALL_AN_HOUR;
/** The most passcodes, proofs, asks, moves and addresses counted at once: past it, the oldest let go of. */
const MOST = 10_000;
/**
 * Asks waiting at once from one network (an IPv4 address, an IPv6 /48: networks.ts), past which its own oldest is let go
 * of (0969, S-3): more than a crowd behind one address asks in the ten minutes an ask waits.
 */
const ASKS_FROM_ONE = 100;
/** The most passkeys an account keeps: past it, one waiting let go of first (0805), else the one used longest ago. */
const PASSKEYS_MOST = 20;
/**
 * How long a passkey added by a passcode mailed to the account's address waits before it opens anything (0805), where the
 * account has another passkey to be told of it: whoever has the mailbox alone gains nothing before its person can stop it.
 */
export const PASSKEY_WAIT_MS = 3 * DAY_MS;
const LOG_MOST = 200;
const YOU_MOST = 64 * 1024;
export const HEX64 = /^[0-9a-f]{64}$/;
/** How near now a device's signed ask must be (0698). */
const ASKED_WITHIN_MS = 5 * 60_000;

/** An account's identity's key, its public half (hex), as its log has it: what its secret half, kept here sealed, signs with. */
const identityKeyOf = (a: Account): string => resolveIdentity(a.events)?.current ?? '';

/** What a vault key is wrapped for, for an account's passkey (0709): bound to the identity and the passkey. */
const passkeyAbout = (person: string, passkey: string) => `account\0${person}\0passkey\0${passkey}`;
/** What an account's identity key is sealed as, in its vault (0709). */
const keyAbout = (person: string) => `${person}\0key`;
/** What an account's vault key is wrapped as by the server's recovery key (0709: its server copy). */
const serverAbout = (person: string) => `account\0${person}\0server-recovery`;

/** An account's identity key, opened by a passkey of its person's used now (0709), and the vault key it opened it with. */
export interface Unlocked {
  secret: Buffer;
  /** Null where the account's key is not sealed by its passkeys yet (moved here with no passkey that gave a PRF, or kept before 0709, and none with a PRF used since). */
  vault: Buffer | null;
}

/**
 * Said where a passkey of an account's cannot open its identity here (0709): one added by mail, which nothing sealed for,
 * on a server with no recovery key of its own (else the server's copy opens it).
 */
export const PASSKEY_LOCKED = 'This passkey can’t open your identity key here. Use an older passkey, or add this one again from a device of yours. Lost them all? Use your recovery key';

/** Why a request was refused: an HTTP status, and what to say. */
export class AccountRefused extends Error {
  constructor(readonly status: number, message: string, readonly more: Record<string, unknown> = {}) {
    super(message);
  }
}

/** A device of the account's person, as the server vouched for it (or as a move here said it). */
export interface AccountDevice {
  key: string;
  name: string;
  added: number;
  /** Its box key (0454), as it said it: named in the identity's statement for it as a device (0702). */
  box?: string;
  /** Its X-Wing key (0755), as it said it with its key's word for it, named by the identity here as it signed in (0870). */
  xwing?: string;
  /**
   * The account's vault key sealed to its X-Wing key (0870: to its box key before, 0709), for it to give back when it
   * asks to add a passkey (a link, 0702): so a passkey added from a device of theirs unlocks the identity too.
   */
  vault?: string;
}

/** An account, as kept: readable only by whoever runs the server, as its own keys are. */
export interface Account {
  email: string;
  /**
   * The identity: its ID, its name, its log, and its key's secret half: sealed in its vault (0709, `vault1:`), or, kept
   * before that and not yet opened by a passkey with a PRF, hex (sealed at rest by the server's accounts key, 0702 M2).
   */
  person: string;
  name: string;
  events: KeyEvent[];
  key: string;
  /**
   * The passkeys its person signs in with (0643), made on this server's page; none until they make one. Their server
   * device's too (0713: one store): each signs a browser in, and its `vault` is its wrap of that server device's vault key.
   */
  passkeys?: AccountPasskey[];
  /** Its vault key wrapped for each passkey that opens it (0709), by the passkey's id: none for a passkey added by mail. */
  vault?: Record<string, string>;
  /**
   * Its vault key wrapped by the server's recovery key (0709), kept outside the data folder (`AccountsOptions.recoveryKey`):
   * what opens the identity for a passcode mailed to its address, or a passkey that gives no PRF. None on a server with no
   * recovery key, where such a passkey only signs in.
   */
  serverCopy?: string;
  devices: AccountDevice[];
  /**
   * The person's own sealing key as this identity named it (1041): the statement alone. The key itself is never here:
   * a device of theirs made it, and their devices seal it to each other.
   */
  personKey?: PersonKeyStatement;
  /** The person's settings' workspace, as a device of theirs handed it here, for those that sign in after. */
  you?: unknown;
  made: number;
  changed: number;
}

/** What an account says of itself to whoever runs the server (`server accounts`): never its keys. */
export interface AccountShown {
  email: string;
  person: string;
  name: string;
  devices: number;
  passkeys: number;
  made: number;
}

/** An invitation to make an account (0642), as kept: its token's hash alone, so whoever reads the file cannot use it. */
export interface Invitation {
  email: string;
  name: string;
  by: { id: string; name: string };
  made: number;
  expires: number;
  /** The token's SHA-256, hex. */
  hash: string;
}

/** An invitation as the server's owner and admins are shown it: never its token. */
export type InvitationShown = Omit<Invitation, 'hash'>;

/** How long an invitation works. */
export const INVITATION_MS = 14 * 24 * 60 * 60_000;

/** A device's word for itself, as it signs in: its signing key and what it is called. */
export interface DeviceSaid {
  signing: string;
  name: string;
  /** Its box key (0454): named in the identity's statement for it as a device (0702), which alone makes it one. */
  box: string;
  /** Its X-Wing key (0755), with its signing key's word for it: named as it signs in, and the vault sealed to it (0870). */
  xwing?: { xwing: string; proof: string };
  /** The key it has already (1040), and the identity that vouched for it: vouched for here where it is this account's still. */
  kept?: KeptSaid;
  /** What it has of its person's own sealing key (1041: PersonKeyOffered), as it said it: checked where it is used. */
  personKey?: unknown;
}

/** What a device signing in is given: the identity's vouch for its key, and the settings' workspace, where there is one. */
export interface SignedIn {
  vouched: Vouched;
  /** Its X-Wing key as the identity named it in the same act, where it said one (0870). */
  xwing?: XwingStatement;
  /** The person's own sealing key as the identity names it (1041), where it names one. */
  personKey?: PersonKeyStatement;
  you?: unknown;
}

/**
 * What an app asks the page to approve (0643): signing a device in, an act needing the identity's key (lent for it),
 * moving an identity here (its address proved there, and a passkey made), or back to a device, or a new address.
 */
export type AskFor = 'sign-in' | 'act' | 'move-in' | 'move-out' | 'email';
const ASK_FOR: readonly AskFor[] = ['sign-in', 'act', 'move-in', 'move-out', 'email'];
/** What asks for an identity the app names: approved only by that identity's account. */
const FOR_SOMEONE: readonly AskFor[] = ['act', 'move-out', 'email'];

/**
 * A passkey of an account's, and whether a passcode mailed to its address added it (never sealed for, 0702); `waits`,
 * when one so added opens the identity (0805), until then nothing: kept until it is first used after.
 */
export type AccountPasskey = Passkey & { byEmail?: true; waits?: number };

/** A passkey waiting to open the identity (0805), as its person is told of it. */
export interface PasskeyWaiting { id: string; label: string; created: number; waits: number }

/** Said where a passkey added by mail is used before it opens anything (0805). */
export const passkeyWaits = (waits: number) => `Added by mail, this passkey can’t open your identity key until ${new Date(waits).toUTCString()}. Use an older passkey now`;

/**
 * An act the server signs with the identity it keeps, for the app (0702: the server as holder, wholly; the key never
 * lent): the app's, the server's and its page's one type (kernel's account.ts, through the host: 0713).
 */
export type { AccountAct };

/** An act as an app names it, checked; null where it is not one. */
export function actOf(v: unknown): AccountAct | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const key = typeof o.key === 'string' && HEX64.test(o.key) ? o.key : null;
  const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 200) : null;
  if (o.kind === 'revoke' && key) return { kind: 'revoke', key, name, lost: o.lost === true };
  // A device's box key, where it names one (0702): its statement as a device.
  const box = typeof o.box === 'string' && HEX64.test(o.box) ? { box: o.box } : {};
  if (o.kind === 'vouch' && key && name) return { kind: 'vouch', key, name, ...box };
  if (o.kind === 'name' && key && name) return { kind: 'name', name, key, ...box };
  if (o.kind === 'passkey-remove' && typeof o.id === 'string' && /^[A-Za-z0-9_-]{1,512}$/.test(o.id)) return { kind: 'passkey-remove', id: o.id, label: typeof o.label === 'string' ? o.label.slice(0, 200) : 'A passkey' };
  if (o.kind === 'email-passkeys' && typeof o.on === 'boolean') return { kind: 'email-passkeys', on: o.on };
  // A workspace handed on (0979): the fields the identity signs, each of its form, and whom to by name.
  const hex = (v: unknown): v is string => typeof v === 'string' && HEX64.test(v);
  if (o.kind === 'owner' && name && hex(o.workspace) && hex(o.genesis) && hex(o.signer) && typeof o.to === 'string' && /^(?:[0-9a-f]{64}|l:[0-9a-f]{16})$/.test(o.to) && Number.isInteger(o.n) && (o.n as number) > 0) {
    return { kind: 'owner', workspace: o.workspace, genesis: o.genesis, to: o.to, n: o.n as number, signer: o.signer, name };
  }
  return null;
}

const sameAct = (a: AccountAct, b: AccountAct) => JSON.stringify(a) === JSON.stringify(b);

/** What an ask held of the identity, opened as it was approved (0709), wiped as it is let go of. */
const wipe = (a: AppAsk) => {
  a.approved?.unlocked?.secret.fill(0);
  a.approved?.unlocked?.vault?.fill(0);
};

interface AppAsk {
  for: AskFor;
  /** For 'act': the act the grant signs, and nothing else (0702). */
  act?: AccountAct;
  /** The device asking, as it names itself: said on the page, so its person approves only their own. */
  device: string;
  /** The identity it is for, where the app knows (an act, a move back, a new address). */
  person: string | null;
  /** The SHA-256 of the secret the app keeps (hex): the code alone, seen by someone else, is no use. */
  hash: string;
  made: number;
  /** The address it was asked from (0709): said on the page, so that an ask someone else sent its person is told apart. */
  from: string;
  tries: number;
  /**
   * Approved on the page: for which account (by its address and identity), the code's hash, and (moving in) the passkey
   * made there and its PRF. `unlocked`: the identity's key, opened by the passkey that approved it (0709), held in memory
   * only until the grant is used or runs out.
   */
  approved?: { email: string; person: string | null; code: Buffer; passkey?: Passkey; prf?: Buffer; act?: AccountAct; unlocked?: Unlocked };
}

/** What the page shows of an ask: what it is for, the device asking, and whose account it must be. */
/**
 * An ask approved on the page: the code to give back to the app, and the identity asking where it names one (the
 * link back opens that person's window: 0643).
 */
export interface Approved { code: string; person?: string }

export interface AskShown {
  for: AskFor;
  /** For 'act': what it signs, said on the page as the passkey approves it (0702, M1). */
  act?: AccountAct;
  device: string;
  expires: number;
  /** When it was asked, and from what address (0709). */
  made: number;
  from: string;
}

/** A grant as the app gives it (0643): the ask, the code the page showed, and the secret only the app has. */
interface Grant {
  ask?: unknown;
  code?: unknown;
  secret?: unknown;
}

export interface AccountsOptions {
  /** Where accounts are kept (readable only by whoever runs the server). */
  file: string;
  mail: Mailer;
  /** The server's signing key (hex): named in what a device signs to it. */
  serverKey: string;
  /** What the server is called to people, and where its pages are: said in its mail. */
  name: string;
  origin: string;
  /** Addresses only at these domains (`--account-domains`); none: any. */
  domains?: string[];
  /** Accounts made only by those its owner invited (0642: `--accounts-by-invitation`, or set from the app). */
  byInvitation?: boolean;
  /**
   * The workspaces of the people with accounts kept here too (0697: `--accounts-keep-workspaces`, or set from the app):
   * the DHT key the server listens on for them, said to the app (`offered`) so it hands them there.
   */
  keepsAt?: string;
  /** The DHT key the server listens on for what its people's apps ask of it as theirs (0698), said to the app (`offered.at`). */
  at?: string;
  /**
   * The key the accounts' identity and recovery keys are sealed with in `file` (0702, M2: accountsKey.ts), kept apart
   * from the data folder; and where it is, to say so where it is missing. None: kept as they are (tests).
   */
  sealKey?: Buffer | null;
  sealKeyFile?: string;
  /**
   * The server's recovery key (0709: `--accounts-recovery-key-file`, KURAA_ACCOUNTS_RECOVERY_KEY), kept outside the data
   * folder and what backs it up: each account's vault key is wrapped by it too, so that a passcode mailed to its address
   * restores everything, and a passkey with no PRF opens it. Not the identity's recovery key, which never comes here. None:
   * a passkey added by mail signs in only, and every passkey needs a PRF.
   */
  recoveryKey?: Buffer | null;
  /** Told when a passkey is removed from an account by an act (0709, 0713): the sessions it signed in to its person's server device ended. */
  passkeyRemoved?: (person: string, id: string) => Promise<void>;
  /**
   * Told as an account is deleted (0709: moved off, or recovered from), before it is: its server device here opened by its
   * account no more, and given its passkeys, which were the account's (0713), to keep in its own folder.
   */
  accountGone?: (person: string, passkeys: readonly AccountPasskey[]) => Promise<void>;
  /** Told when an account is made for an identity that may have a server device here already (moved here): its passkeys joined to the account's (0713). */
  accountMade?: (person: string) => Promise<void>;
  /** The signing key of this server's own device for a person (0702), had or to be: what their own key is made without (1041, decision 3). */
  serverDeviceKey?: (person: string) => Promise<string | null | undefined>;
  log?: (m: string) => void;
  now?: () => number;
  /** The most addresses whose wrong passcodes are counted at once (WRONG_MOST); fewer in tests. */
  wrongMost?: number;
}

/**
 * What a passcode proves: an address with no account (to make one, or move an identity to), one with an account (to
 * sign in to it, a passkey made), or a new address for an account (whatever the server's invitations). And `passkey`: no
 * passcode's, but a link a device of the account's person asked for, to add a passkey with (0702).
 */
export type Purpose = 'make' | 'sign-in' | 'address' | 'passkey';

interface Passcode {
  email: string;
  purpose: Purpose;
  /** The passcode's hash; none where it is no use (an address taken for a new one, or by invitation alone). */
  hash: Buffer | null;
  made: number;
  tries: number;
}

/** Set a value in a map kept to MOST: those set longest ago let go of first. */
export function keepAtMost<K, V>(map: Map<K, V>, key: K, value: V): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > MOST) map.delete(map.keys().next().value as K);
}

/**
 * Set a count a limit rests on (wrong passcodes, mail sent, tries), in a map kept to `most` (0702, low): never one let
 * go of for another, which would let anyone flush a limit by filling the map. Full, those `stale` are let go of; full
 * still, nothing new is kept (false), and the caller refuses what it counts.
 */
export function keepCounting<K, V>(map: Map<K, V>, key: K, value: V, stale: (v: V) => boolean, most = MOST): boolean {
  if (!roomToCount(map, key, stale, most)) return false;
  map.set(key, value);
  return true;
}

/** Whether `key`'s count can be kept in a map kept to `most` (keepCounting): counted already, or room made by those `stale`. */
export function roomToCount<K, V>(map: Map<K, V>, key: K, stale: (v: V) => boolean, most = MOST): boolean {
  if (map.has(key) || map.size < most) return true;
  for (const [k, v] of map) if (stale(v)) map.delete(k);
  return map.size < most;
}

/** Refused where a count a limit rests on could not be kept (keepCounting): asked too much at once, by too many. */
const BUSY = 'This server is asked too much just now: try again later';

export const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest();
export const token = () => randomBytes(24).toString('base64url');
const sameHash = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
/** A passcode, or an ask's code: six digits (0694). */
const CODE_DIGITS = 6;
const sixDigits = () => String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0');
/** Six digits as shown to be read and typed: two groups of three. */
export const shownCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** An email address as an account is named by: trimmed, lower-cased; null for anything that is not one. */
export function emailOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().normalize('NFC').toLowerCase();
  if (e.length > 254) return null;
  // ASCII domains (an international one as its xn-- form), a local part without spaces, controls or what mail quotes.
  return /^[^\s@\x00-\x1f\x7f<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(e) ? e : null;
}

const domainOf = (email: string) => email.slice(email.lastIndexOf('@') + 1);

export function deviceSaid(v: unknown): DeviceSaid {
  const d = v as Partial<DeviceSaid> | null;
  if (!d || typeof d.signing !== 'string' || !HEX64.test(d.signing)) throw new AccountRefused(400, 'Not a device’s key');
  // A device names its box key (0702): nothing makes one without it since 0712.
  if (typeof d.box !== 'string' || !HEX64.test(d.box)) throw new AccountRefused(400, 'Not a device’s key');
  // Its X-Wing key where its own key's word for it holds (0870); a word that does not hold is left out, not refused.
  const x = d.xwing as { xwing?: unknown; proof?: unknown } | undefined;
  const xwing = x && typeof x.xwing === 'string' && XWING_HEX.test(x.xwing) && typeof x.proof === 'string' && xwingWordHolds(d.signing, x.xwing, x.proof) ? { xwing: { xwing: x.xwing, proof: x.proof } } : {};
  // The key it has already (1040), with that key's word for this request: whether it is vouched for is signIn's (keyToVouch).
  const k = d.kept as { signing?: unknown; id?: unknown; proof?: unknown; xwing?: { xwing?: unknown; proof?: unknown } } | undefined;
  const kx = k?.xwing;
  const kept = k && typeof k.signing === 'string' && HEX64.test(k.signing) && typeof k.id === 'string' && typeof k.proof === 'string'
    ? { kept: { signing: k.signing, id: k.id, proof: k.proof, ...(kx && typeof kx.xwing === 'string' && XWING_HEX.test(kx.xwing) && typeof kx.proof === 'string' && xwingWordHolds(k.signing, kx.xwing, kx.proof) ? { xwing: { xwing: kx.xwing, proof: kx.proof } } : {}) } }
    : {};
  return { signing: d.signing, name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 200) : 'A device', box: d.box, ...xwing, ...kept, ...(d.personKey && typeof d.personKey === 'object' ? { personKey: d.personKey } : {}) };
}

/** An X-Wing key as written (0755): 1216 bytes, hex. */
const XWING_HEX = /^[0-9a-f]{2432}$/;

/** An identity's log as given, read: null where it is not one. */
export function logOf(v: unknown): KeyEvent[] | null {
  if (!Array.isArray(v) || !v.length || v.length > LOG_MOST) return null;
  const events = v.map(readEvent);
  return events.some((e) => !e) ? null : (events as KeyEvent[]);
}

/** The settings' workspace as a device hands it over, kept as given (its shape the devices' to check), less any key. */
export function youOf(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const { seal: _seal, ...rest } = v as Record<string, unknown>;
  void _seal;
  return JSON.stringify(rest).length <= YOU_MOST && typeof rest.workspace === 'object' ? rest : null;
}

/** A name as a person gives it: trimmed, at most 200 characters; refused where there is none. */
export function nameOf(v: unknown): string {
  const name = typeof v === 'string' ? v.trim().slice(0, 200) : '';
  if (!name) throw new AccountRefused(400, 'Enter your name');
  return name;
}

/** What the accounts' file (accounts.json) holds, as written. */
interface AccountsKept {
  accounts: Record<string, Account>;
  invitations: Record<string, Invitation>;
}

/**
 * The accounts' file as written: its accounts, each key as kept (sealed by the server's accounts key, in its vault, or
 * hex), and its invitations (0642); none where there is no file. The one reader of its form (1000 S7): Accounts, and
 * what the server asks of it where it opens no accounts (accountKeysSealed, passkeysKept). Thrown where it cannot be read.
 */
export async function accountsKept(file: string): Promise<AccountsKept> {
  try {
    const v = JSON.parse(await readFile(file, 'utf8')) as { accounts?: Record<string, Account>; invitations?: Record<string, Invitation> };
    return { accounts: v.accounts ?? {}, invitations: v.invitations ?? {} };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { accounts: {}, invitations: {} };
    throw new Error(`The accounts kept in ${file} could not be read: ${(e as Error).message}`, { cause: e });
  }
}

/**
 * Whether accounts kept in `file` have their keys sealed by the server's accounts key (0702, M2): where they do, that
 * key is never made anew where it is missing (accountsKey), as what it sealed would open no more. A file that cannot be
 * read is taken as sealed: no key is made over what it may hold.
 */
export async function accountKeysSealed(file: string): Promise<boolean> {
  const kept = await accountsKept(file).catch(() => null);
  return !kept || Object.values(kept.accounts).some((a) => typeof a?.key === 'string' && isSealed(a.key));
}

/** Each account's person and the passkeys it keeps (0713), as written: given back to their server devices where accounts are off. */
export async function passkeysKept(file: string): Promise<{ person: string; passkeys: AccountPasskey[] }[]> {
  return Object.values((await accountsKept(file)).accounts).flatMap((a) =>
    typeof a?.person === 'string' ? [{ person: a.person, passkeys: (Array.isArray(a.passkeys) ? a.passkeys : []).filter((p): p is AccountPasskey => !!p && typeof p.id === 'string' && typeof p.publicKey === 'string') }] : [],
  );
}

export class Accounts {
  private kept: Promise<{ accounts: Record<string, Account>; invitations: Record<string, Invitation> }> | null = null;
  private readonly passcodes = new Map<string, Passcode>();
  /** Proofs and moves by their token's hash (hex): what the server keeps of them is no use to whoever reads it. */
  /** Proofs, by their hash: for a passkey link a device asked for (0709), the vault key it gave, to wrap for the passkey. */
  private readonly proofs = new Map<string, { email: string; made: number; purpose: Purpose; vault?: Buffer }>();
  /**
   * Apps' asks, each kept by the network it was asked from (0969, S-3: a flood of asks from a few networks pushes out its
   * own, not one someone is approving); one let go of to make room has what it held wiped.
   */
  private readonly asks = new HeldByNetwork<AppAsk>({ most: MOST, eachMost: ASKS_FROM_ONE, letGo: (a) => wipe(a) });
  private readonly movesIn = new Map<string, { email: string; passkey: Passkey | null; prf: Buffer | null; key: { publicKey: Buffer; secretKey: Buffer }; made: number }>();
  private readonly movesOut = new Map<string, { email: string; made: number }>();
  /** When each address was last mailed, this hour. */
  private readonly mailed = new Map<string, number[]>();
  /** When a passcode for each address was typed wrong, this last day (0694). */
  private readonly wrong = new Map<string, number[]>();
  private readonly domains: string[] | null;

  constructor(private readonly o: AccountsOptions) {
    this.domains = o.domains?.length ? o.domains.map((d) => d.trim().toLowerCase().replace(/^@/, '')) : null;
  }

  now(): number {
    return this.o.now?.() ?? Date.now();
  }

  /** The accounts and the invitations (0642), as kept in one file. */
  private both(): Promise<AccountsKept> {
    this.kept ??= (async () => {
      const kept = await accountsKept(this.o.file);
      try {
        for (const a of Object.values(kept.accounts)) a.key = this.opened(a.key, `${a.person}\0key`);
      } catch (e) {
        throw new Error(`The accounts kept in ${this.o.file} could not be read: ${(e as Error).message}`, { cause: e });
      }
      return kept;
    })();
    return this.kept;
  }

  private async load(): Promise<Record<string, Account>> {
    return (await this.both()).accounts;
  }

  private async save(): Promise<void> {
    const { accounts: open, invitations } = await this.both();
    // Sealed as written (0702, M2), where the server has its key: a copy of the data folder alone acts as no one. One sealed
    // in its vault (0709) is written as it is: only its person's passkeys open it.
    const k = this.o.sealKey;
    const accounts = k
      ? Object.fromEntries(Object.entries(open).map(([e, a]) => [e, isVaulted(a.key) ? a : { ...a, key: sealSecret(k, a.key, keyAbout(a.person)) }]))
      : open;
    await writePrivate(this.o.file, JSON.stringify(Object.keys(invitations).length ? { accounts, invitations } : { accounts }));
  }

  /** A key kept, opened where it was sealed: refused where the key it was sealed with is not this server's now. */
  private opened(v: string, about: string): string {
    if (!isSealed(v)) return v;
    const where = this.o.sealKeyFile ? ` (${this.o.sealKeyFile})` : '';
    if (!this.o.sealKey) throw new Error(`The accounts' keys are sealed, and the key they are sealed with is missing${where}: put it back, or give --accounts-key-file`);
    try {
      return openSecret(this.o.sealKey, v, about);
    } catch {
      throw new Error(`The accounts' keys are sealed with another key than this server's${where}`);
    }
  }

  /** What the server tells the app and its page of its accounts (in `/auth/api/info`). */
  get offered(): { domains: string[] | null; byInvitation: boolean; passkeys: true; recovers: boolean; at?: string; keeps?: { at: string } } {
    const at = this.o.at ?? this.o.keepsAt;
    return { domains: this.domains, byInvitation: !!this.o.byInvitation, passkeys: true, recovers: this.recovers, ...(at ? { at } : {}), ...(this.o.keepsAt ? { keeps: { at: this.o.keepsAt } } : {}) };
  }

  /** Whether this server keeps a copy of each account's vault key by its recovery key (0709): mail restores, a passkey needs no PRF. */
  get recovers(): boolean {
    return !!this.o.recoveryKey;
  }

  /**
   * A device of an account's person asking which workspaces it is given (0698): the account, where its signing key is
   * one the server vouched for, and it signed the ask within five minutes of now.
   */
  async deviceAsking(body: { email?: unknown; key?: unknown; at?: unknown; sig?: unknown }, what?: 'passkeys' | 'passkey-link'): Promise<Account> {
    const email = emailOf(body.email);
    const account = email ? (await this.load())[email] : undefined;
    if (!account || typeof body.key !== 'string' || !account.devices.some((d) => d.key === body.key)) throw new AccountRefused(403, 'Not a device of this account');
    const at = typeof body.at === 'number' ? body.at : Number.NaN;
    if (!(Math.abs(this.now() - at) < ASKED_WITHIN_MS)) throw new AccountRefused(403, 'Asked too long ago: see that this computer’s clock is right');
    const message = what ? accountAskMessage(this.o.serverKey, account.email, what, at) : accountGivenMessage(this.o.serverKey, account.email, at);
    if (typeof body.sig !== 'string' || !verifyHex(body.key, message, body.sig)) throw new AccountRefused(403, 'Not signed by that device');
    this.once(body.sig);
    return account;
  }

  /** A device's signed ask taken once (0709): one seen on its way (a proxy's log, a copy of the request) is not taken again. */
  private once(sig: string): void {
    const now = this.now();
    for (const [seen, when] of this.seenAsks) {
      if (now - when <= 2 * ASKED_WITHIN_MS) break;
      this.seenAsks.delete(seen);
    }
    if (this.seenAsks.has(sig)) throw new AccountRefused(403, 'This ask was made already: ask again');
    if (this.seenAsks.size >= 100_000) this.seenAsks.delete(this.seenAsks.keys().next().value!);
    this.seenAsks.set(sig, now);
  }

  /** Devices' signed asks taken lately, by signature, oldest first: none taken twice while it would still be good. */
  private readonly seenAsks = new Map<string, number>();

  /** Whether the server keeps an account for an identity. */
  async holds(person: string): Promise<boolean> {
    return !!(await this.ofPerson(person));
  }

  /** Whether its account's people have their workspaces kept here too (0697). */
  get keepsWorkspaces(): boolean {
    return !!this.o.keepsAt;
  }

  /**
   * Whether a signing key is an account's person's here (0697): their identity's present key, or a device of theirs this
   * server vouched for (or a move here named). False where the server keeps no account for the identity.
   */
  async keyOf(person: string, key: string): Promise<boolean> {
    const a = await this.ofPerson(person);
    if (!a || !HEX64.test(key)) return false;
    if (a.devices.some((d) => d.key === key)) return true;
    return identityKeyOf(a) === key;
  }

  /** Whether an address has an account. */
  async taken(email: string): Promise<boolean> {
    return !!(await this.load())[email];
  }

  /**
   * The passkeys of `person`'s account as their server device's (0713: one store, the account being their server device that
   * also holds their identity), for the web side's sign-in and its page: null where this server keeps no account for them.
   * Each change is the account's: a passkey added there approves for the identity too (by the server's copy where it has
   * one, 0709; by its own wrap once a device of theirs adds it), and one removed there approves nothing more.
   */
  async passkeyStore(person: string): Promise<PasskeyStore | null> {
    if (!(await this.ofPerson(person))) return null;
    const account = async (): Promise<Account> => {
      const a = await this.ofPerson(person);
      if (!a) throw new AccountRefused(404, 'There is no account here for this now');
      return a;
    };
    return {
      list: async () => structuredClone((await this.ofPerson(person))?.passkeys ?? []),
      add: async (p) => {
        const a = await account();
        this.keepPasskey(a, p);
        a.changed = this.now();
        await this.save();
        this.o.log?.('accounts: a passkey made for an account, from its person’s browser signed in here');
        await this.tell(a.email, `A passkey was made for your account on ${this.o.name}`,
          `A passkey (${p.label}) was made for your account on ${this.o.name}, in a browser signed in there.\n\nIf it wasn’t you, remove it in Kuraa under Settings › You, and tell whoever runs ${this.o.name}.`);
      },
      remove: async (id) => {
        const a = await account();
        // One waiting (0805), stopped by a session of theirs: mailed as stopped.
        if (a.passkeys?.some((p) => p.id === id && this.stillWaits(p))) return void (await this.stopWaiting(a, null, id));
        const left = (a.passkeys ?? []).filter((p) => p.id !== id);
        if (left.length === a.passkeys?.length) return;
        if (!left.length) throw new AccountRefused(409, 'This is your account’s only passkey: add another before you remove this one');
        a.passkeys = left;
        this.vaultOnlyFor(a);
        a.changed = this.now();
        await this.save();
        this.o.log?.('accounts: a passkey removed from an account, on its server device’s page');
      },
      used: async (id, counter) => {
        const a = await this.ofPerson(person);
        if (a) await this.usedPasskey(a, id, counter);
      },
      wrap: async (id, vault) => {
        const a = await this.ofPerson(person);
        if (!a?.passkeys) return;
        let changed = false;
        for (const p of a.passkeys) {
          if (id !== null && p.id !== id) continue;
          if (vault && id !== null) p.vault = vault;
          else if (p.vault !== undefined) delete p.vault;
          else continue;
          changed = true;
        }
        if (changed) await this.save();
      },
      join: async (given) => {
        const a = await account();
        const kept = a.passkeys ?? [];
        let added = 0;
        for (const g of given) {
          if (!g || typeof g.id !== 'string' || typeof g.publicKey !== 'string') continue;
          const k = kept.find((p) => p.id === g.id);
          if (!k) {
            kept.push(structuredClone(g));
            added++;
            continue;
          }
          // The same passkey, kept twice before 0713: one record, with the server device's wrap and the later use.
          if (g.vault) k.vault = g.vault;
          k.counter = Math.max(k.counter ?? 0, g.counter ?? 0);
          if ((g.lastUsed ?? 0) > (k.lastUsed ?? 0)) k.lastUsed = g.lastUsed;
          if (!k.transports && g.transports) k.transports = g.transports;
        }
        kept.sort((x, y) => (y.lastUsed ?? y.created) - (x.lastUsed ?? x.created));
        a.passkeys = kept;
        await this.save();
        return added;
      },
    };
  }

  private async ofPerson(person: unknown): Promise<Account | undefined> {
    return typeof person === 'string' && HEX64.test(person) ? Object.values(await this.load()).find((a) => a.person === person) : undefined;
  }

  /** Whether the server offers accounts to this address: refused, with why, if not. */
  allowed(raw: unknown): string {
    const email = emailOf(raw);
    if (!email) throw new AccountRefused(400, 'That is not an email address');
    if (this.domains && !this.domains.includes(domainOf(email))) throw new AccountRefused(403, `This server keeps accounts only for addresses at ${this.domains.join(', ')}`);
    return email;
  }

  private async send(to: string, subject: string, body: string): Promise<void> {
    try {
      await this.o.mail({ to, subject, text: `${body}\n\n${this.o.name}\n${this.o.origin}\n` });
    } catch (e) {
      this.o.log?.(`accounts: mail to an address could not be sent: ${(e as Error).message}`);
      throw new AccountRefused(502, 'The server could not send mail just now: try again later');
    }
  }

  /**
   * The people with an account here whose address a workspace newly given takes (0698), told by mail: their Kuraa joins
   * it the next time it is open and signed in to this server. Not those `inAlready` (by their identity); each at most once
   * a minute, as any mail.
   */
  async tellGiven(g: { name: string; by: string; kept: boolean; takes: (email: string) => boolean }, inAlready: (person: string) => Promise<boolean>): Promise<number> {
    let told = 0;
    for (const a of Object.values(await this.load())) {
      if (!g.takes(a.email) || (await inAlready(a.person).catch(() => false)) || !this.mayMail(a.email)) continue;
      await this.tell(a.email, `${g.name}, on ${this.o.name}`,
        `${g.by} gave you ${g.name}, a workspace on ${this.o.name}.${g.kept ? ` You stay in it while ${this.o.name} keeps your identity key.` : ''}\n\nOpen Kuraa and it joins ${g.name} for you. Not signed in to ${this.o.name} yet? In Kuraa: Settings › You › Sign in with a server account…, with ${this.o.origin}.`);
      told++;
    }
    if (told) this.o.log?.(`accounts: ${told} told of a workspace given them`);
    return told;
  }

  /** Mail that tells of something done: not sent is said in the log, and refuses nothing. */
  tell(to: string, subject: string, body: string): Promise<void> {
    return this.send(to, subject, body).catch(() => undefined);
  }

  /** The wrong passcodes for an address this last day. */
  private wrongToday(email: string): number[] {
    const now = this.now();
    return (this.wrong.get(email) ?? []).filter((t) => now - t < DAY_MS);
  }

  /** Refused where an address has had its wrong passcodes for the day: the same for any address, account or none. */
  private notLockedOut(email: string): void {
    if (this.wrongToday(email).length >= PASSCODE_WRONG_A_DAY) {
      throw new AccountRefused(429, 'Too many wrong passcodes today. Try again tomorrow, or use your passkey');
    }
  }

  /** Whether an address may be mailed now (a minute since the last, ten an hour); counted if so. */
  private mayMail(email: string): boolean {
    const now = this.now();
    const sent = (this.mailed.get(email) ?? []).filter((t) => now - t < 60 * 60_000);
    if (sent.length >= MAIL_AN_HOUR || (sent.length && now - sent[sent.length - 1]! < MAIL_GAP_MS)) return false;
    return keepCounting(this.mailed, email, [...sent, now], (ts) => ts.every((t) => now - t >= 60 * 60_000));
  }

  /**
   * A passcode mailed to an address: the id it is confirmed by. On the page (`any`), it proves whichever the address is,
   * one with an account (to sign in to, a passkey made) or one without (to make an account at); where accounts are by
   * invitation alone, an address without one and not invited is mailed so, and no passcode works. For a new address
   * (`address`), one with an account already is mailed so. The answer is the same each way.
   */
  async passcode(raw: unknown, mode: 'any' | 'address' = 'any'): Promise<{ id: string; expires: number }> {
    const email = this.allowed(raw);
    this.notLockedOut(email);
    const account = await this.taken(email);
    const purpose: Purpose = mode === 'address' ? 'address' : account ? 'sign-in' : 'make';
    // By invitation alone (0642): an address not invited is mailed so, and answered as any other.
    const uninvited = purpose === 'make' && !!this.o.byInvitation && !(await this.invitationFor(email));
    if (!this.mayMail(email)) throw new AccountRefused(429, 'A passcode was just sent. Check your mail, or wait a minute');
    const id = token();
    const made = this.now();
    if (uninvited) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `Accounts on ${this.o.name} are by invitation`,
        `Accounts on ${this.o.name} are by invitation. Ask whoever runs ${this.o.name} to invite you.\n\nIf you didn’t ask for an account, ignore this.`);
    } else if (purpose === 'address' && account) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `You have an account on ${this.o.name}`,
        `Someone asked to give an account on ${this.o.name} this address, but it already has an account there.\n\nIf it wasn’t you, ignore this.`);
    } else {
      const code = sixDigits();
      keepAtMost(this.passcodes, id, { email, purpose, hash: sha256(code), made, tries: 0 });
      await this.send(email, `${shownCode(code)} is your passcode for ${this.o.name}`,
        `Your passcode for ${this.o.name} is:\n\n    ${shownCode(code)}\n\nIt works for ten minutes. Never give it to anyone. If you didn’t ask for it, ignore this.`);
    }
    return { id, expires: made + PASSCODE_MS };
  }

  /**
   * A passcode typed: a proof that the address is theirs, and whether it has an account (to sign in to, a passkey made)
   * or none (to make one): said only now, to whoever has shown they read its mail.
   */
  async confirm(id: unknown, code: unknown): Promise<{ proof: string; expires: number; account: boolean }> {
    const p = typeof id === 'string' ? this.passcodes.get(id) : undefined;
    if (!p || this.now() - p.made > PASSCODE_MS) throw new AccountRefused(404, 'This passcode has expired. Ask for a new one');
    this.notLockedOut(p.email);
    // Its tries spent, or a wrong one that could not be counted for its address (the count full of others'): dropped before
    // anything is compared (0969, S-1), so that no guess is ever checked that the limits would not count.
    const now = this.now();
    const stale = (ts: number[]) => ts.every((t) => now - t >= DAY_MS);
    if (p.tries >= PASSCODE_TRIES) {
      this.passcodes.delete(id as string);
      throw new AccountRefused(400, 'Too many wrong passcodes: ask for a new one');
    }
    if (!roomToCount(this.wrong, p.email, stale, this.o.wrongMost ?? WRONG_MOST)) {
      this.passcodes.delete(id as string);
      throw new AccountRefused(429, BUSY);
    }
    p.tries++;
    const typed = typeof code === 'string' ? code.replace(/\D/g, '') : '';
    if (p.hash && typed.length === CODE_DIGITS && sameHash(sha256(typed), p.hash)) {
      this.passcodes.delete(id as string);
      this.wrong.delete(p.email);
      const proof = token();
      const made = this.now();
      keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: p.email, made, purpose: p.purpose });
      return { proof, expires: made + PROOF_MS, account: p.purpose === 'sign-in' };
    }
    // Room made for it above, nothing awaited since: counted.
    this.wrong.set(p.email, [...this.wrongToday(p.email), now]);
    this.notLockedOut(p.email);
    if (p.tries >= PASSCODE_TRIES) {
      this.passcodes.delete(id as string);
      throw new AccountRefused(400, 'Too many wrong passcodes: ask for a new one');
    }
    throw new AccountRefused(400, 'That passcode is not right');
  }

  /** The address a proof is for: refused where it is not one for `purpose`, or has run out. Used up, unless only looked at. */
  private proofFor(raw: unknown, purpose: Purpose, use: boolean): string {
    const key = typeof raw === 'string' ? sha256(raw).toString('hex') : '';
    const p = this.proofs.get(key);
    if (!p || p.purpose !== purpose || this.now() - p.made > PROOF_MS) throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
    if (use) this.proofs.delete(key);
    return p.email;
  }

  useProof(raw: unknown, purpose: Purpose): string {
    return this.proofFor(raw, purpose, true);
  }

  /** What a proof is for, not used up: to ask for a passkey with, before the passkey made uses it. */
  proofSays(raw: unknown): { email: string; purpose: Purpose } | null {
    const p = typeof raw === 'string' ? this.proofs.get(sha256(raw).toString('hex')) : undefined;
    return p && this.now() - p.made <= PROOF_MS ? { email: p.email, purpose: p.purpose } : null;
  }

  // --- Passkeys (0643) -------------------------------------------------------

  /** The account a passkey signs in to, with the passkey as kept. */
  async byCredential(id: unknown): Promise<{ account: Account; passkey: Passkey } | null> {
    if (typeof id !== 'string') return null;
    for (const account of Object.values(await this.load())) {
      const passkey = account.passkeys?.find((p) => p.id === id);
      if (passkey) return { account, passkey };
    }
    return null;
  }

  /** The passkeys of an identity's account (to be asked for by them), or none. */
  async passkeysOf(person: unknown): Promise<Passkey[]> {
    return (await this.ofPerson(person))?.passkeys ?? [];
  }

  /** A passkey used: its counter, and when. */
  async usedPasskey(account: Account, id: string, counter: number): Promise<void> {
    const p = account.passkeys?.find((k) => k.id === id);
    if (!p) return;
    p.counter = counter;
    p.lastUsed = this.now();
    await this.save();
  }

  /**
   * A passkey kept for an account, past the most kept one let go of (and its wrap of the vault): one waiting first, the
   * oldest (0805), so that passkeys added by mail never push out those that open, which would leave the account none to
   * be told by, and the next one by mail open at once; else the one used longest ago. Refused where it would be the one let
   * go of (waiting, the account full of passkeys that open).
   */
  private keepPasskey(account: Account, passkey: AccountPasskey): void {
    const kept = (account.passkeys ?? []).filter((p) => p.id !== passkey.id);
    kept.push(passkey);
    kept.sort((a, b) => (b.lastUsed ?? b.created) - (a.lastUsed ?? a.created));
    while (kept.length > PASSKEYS_MOST) {
      const waiting = kept.filter((p) => this.stillWaits(p)).sort((a, b) => a.created - b.created);
      kept.splice(kept.indexOf(waiting[0] ?? kept.at(-1)!), 1);
    }
    if (!kept.includes(passkey)) throw new AccountRefused(409, `Your account can have ${PASSKEYS_MOST} passkeys. Remove one first`);
    account.passkeys = kept;
    this.vaultOnlyFor(account);
  }

  /** Whether a passkey of an account's waits still before it opens anything (0805). */
  private stillWaits(p: AccountPasskey): p is AccountPasskey & { waits: number } {
    return typeof p.waits === 'number' && p.waits > this.now();
  }

  /** The passkeys of an account's that wait to open its identity (0805): what its person is told of, to stop them. */
  waitingOf(account: Account): PasskeyWaiting[] {
    return (account.passkeys ?? []).filter((p) => this.stillWaits(p)).map((p) => ({ id: p.id, label: p.label, created: p.created, waits: p.waits! }));
  }

  /** The passkeys of `person`'s account that wait (0805), for their server device's sign-in to tell; none where no account. */
  async waitingFor(person: string): Promise<PasskeyWaiting[]> {
    const a = await this.ofPerson(person);
    return a ? this.waitingOf(a) : [];
  }

  /**
   * Passkeys added by mail stopped before they open anything (0805): `which` of those waiting, or all, by a passkey of the
   * account's used now (`by`: never one that waits itself) or a session of its person's server device (`by` null). How many.
   */
  async stopWaiting(account: Account, by: string | null, which: string): Promise<number> {
    if (by !== null) {
      const p = account.passkeys?.find((k) => k.id === by);
      if (!p || this.stillWaits(p)) throw new AccountRefused(403, 'Use an older passkey to stop it');
    }
    const stopped = this.waitingOf(account).filter((p) => which === 'all' || p.id === which);
    if (!stopped.length) return 0;
    const gone = new Set(stopped.map((p) => p.id));
    account.passkeys = (account.passkeys ?? []).filter((p) => !gone.has(p.id));
    this.vaultOnlyFor(account);
    account.changed = this.now();
    await this.save();
    this.o.log?.(`accounts: ${stopped.length} passkey${stopped.length === 1 ? '' : 's'} added by mail stopped before opening anything`);
    for (const p of stopped) await this.o.passkeyRemoved?.(account.person, p.id).catch(() => undefined);
    const one = stopped.length === 1;
    await this.tell(account.email, `A passkey for your account on ${this.o.name} was stopped`,
      `${one ? `The passkey ${stopped[0]!.label}, added` : `${stopped.length} passkeys, added`} by a passcode mailed to this address, ${one ? 'was' : 'were'} stopped and removed from your account on ${this.o.name}.\n\nIf you didn’t add ${one ? 'it' : 'them'}, someone can read your mail. Change your email password.`);
    return stopped.length;
  }

  /** The vault's wraps for the account's passkeys alone: one removed, or let go of, opens nothing here. */
  private vaultOnlyFor(account: Account): void {
    if (!account.vault) return;
    const ids = new Set((account.passkeys ?? []).map((p) => p.id));
    account.vault = Object.fromEntries(Object.entries(account.vault).filter(([id]) => ids.has(id)));
  }

  // --- The identity's key, opened by a passkey (0709) ------------------------

  /**
   * An account's identity key, opened by one of its passkeys used now (`prf`: what that passkey's PRF gave), by the
   * vault key wrapped for it. One in no vault yet (an identity moved here with no passkey that gave a PRF, on a server
   * with no recovery key; or kept before 0709) is put in one now by the first passkey with a PRF
   * used, sealed for that passkey; without a PRF, opened as before (by the server's own key), and said so (`vault:
   * null`). Where the account has a vault: refused for a passkey that gave no PRF, or has no wrap (added by mail).
   */
  async unlock(account: Account, passkey: string, prf: Buffer | null): Promise<Unlocked> {
    // Added by mail, and its time not come (0805): it opens nothing, refused before anything is opened or wrapped for it.
    const p = account.passkeys?.find((k) => k.id === passkey);
    if (p && this.stillWaits(p)) throw new AccountRefused(403, passkeyWaits(p.waits), { waits: p.waits });
    if (p?.waits !== undefined) {
      delete p.waits;
      await this.save();
    }
    if (!isVaulted(account.key)) {
      const secret = Buffer.from(account.key, 'hex');
      if (!prf && !this.o.recoveryKey) return { secret, vault: null };
      const vault = this.vaultNew(account, passkey, prf);
      await this.save();
      this.o.log?.('accounts: an account’s identity key sealed by its passkeys (0709)');
      return { secret, vault };
    }
    // By the passkey's PRF; else by the server's copy, where it keeps one (a passkey with no PRF, or added by mail), the
    // passkey then given its own wrap where it has a PRF.
    let vault = prf ? unwrapVault(account.vault?.[passkey], prf, passkeyAbout(account.person, passkey)) : null;
    let changed = false;
    if (!vault) {
      vault = this.byServer(account);
      if (!vault) throw new AccountRefused(403, prf ? PASSKEY_LOCKED : NO_PRF);
      if (prf) {
        this.wrapFor(account, vault, passkey, prf);
        changed = true;
      }
    }
    const opened = openFromVault(vault, account.key, keyAbout(account.person));
    if (!opened) throw new AccountRefused(500, 'Your passkey could not open your identity key here. Tell whoever runs this server');
    if (this.withServerCopy(account, vault)) changed = true;
    if (this.sealForDevices(account, vault)) changed = true;
    if (changed) await this.save();
    return { secret: Buffer.from(opened, 'hex'), vault };
  }

  /** The account's vault key, by the server's copy (0709), where the server has a recovery key and it opens that copy. */
  private byServer(account: Account): Buffer | null {
    const k = this.o.recoveryKey;
    if (!k || !account.serverCopy) return null;
    const vault = unwrapVault(account.serverCopy, k, serverAbout(account.person));
    return vault && openFromVault(vault, account.key, keyAbout(account.person)) !== null ? vault : null;
  }

  /** The server's copy of the vault key made, where it has a recovery key and the account no copy it opens (0709). Whether it was. */
  private withServerCopy(account: Account, vault: Buffer): boolean {
    const k = this.o.recoveryKey;
    if (!k || (account.serverCopy && unwrapVault(account.serverCopy, k, serverAbout(account.person)))) return false;
    account.serverCopy = wrapVault(vault, k, serverAbout(account.person));
    return true;
  }

  /** A passkey given the vault (0709): the vault key wrapped by the passkey's PRF. */
  private wrapFor(account: Account, vault: Buffer, passkey: string, prf: Buffer): void {
    account.vault = { ...(account.vault ?? {}), [passkey]: wrapVault(vault, prf, passkeyAbout(account.person, passkey)) };
  }

  /**
   * The vault key sealed to each device of the account's that has it not yet (0709): to its X-Wing key, bound to what it
   * is (0870); a device that named none is sealed nothing (0871), and signing in again names it. Whether any was.
   */
  private sealForDevices(account: Account, vault: Buffer): boolean {
    let any = false;
    for (const d of account.devices) {
      if (d.vault || !d.xwing) continue;
      d.vault = sealToKey(d.xwing, vault, 'kuraa-account-vault');
      any = true;
    }
    return any;
  }

  /**
   * An identity's key put in a new vault (0709: made here, moved here, or kept from before), wrapped for its passkey where
   * it gave a PRF, and by the server's recovery key where it has one. Never without either: nothing would open it.
   */
  private vaultNew(account: Account, passkey: string, prf: Buffer | null): Buffer {
    if (!prf && !this.o.recoveryKey) throw new AccountRefused(400, NO_PRF, { prf: false });
    const vault = newVaultKey();
    account.key = sealInVault(vault, account.key, keyAbout(account.person));
    account.vault = {};
    delete account.serverCopy;
    if (prf) this.wrapFor(account, vault, passkey, prf);
    this.withServerCopy(account, vault);
    this.sealForDevices(account, vault);
    return vault;
  }

  /**
   * A passkey made for an account by its address proved (a passkey lost, a browser new to it, or an account kept before
   * passkeys): kept, and the address mailed so.
   */
  async addPasskey(proof: unknown, passkey: Passkey, prf: Buffer | null): Promise<Account & { locked?: true; waits?: number }> {
    const byDevice = this.proofSays(proof)?.purpose === 'passkey';
    const given = this.proofs.get(typeof proof === 'string' ? sha256(proof).toString('hex') : '')?.vault;
    const email = this.useProof(proof, byDevice ? 'passkey' : 'sign-in');
    const account = (await this.load())[email];
    if (!account) throw new AccountRefused(404, 'There is no account at this address: make one');
    // By mail always (0952): an account kept here is its address's; what keeps it safe is the wait below, and the mail.
    // By the address alone, where it would open the identity (by the server's copy, or an identity in no vault yet) and the
    // account has another passkey to be told of it by (0805): it waits, opening nothing until then. With none, at once: the
    // mail is all there is.
    const others = (account.passkeys ?? []).some((p) => p.id !== passkey.id && !this.stillWaits(p));
    const waits = !byDevice && others && (this.recovers || !isVaulted(account.key)) ? this.now() + PASSKEY_WAIT_MS : undefined;
    this.keepPasskey(account, byDevice ? passkey : { ...passkey, byEmail: true, ...(waits ? { waits } : {}) });
    // Given the vault (0709): by the vault key the device that asked for the link gave, or by mail, the server's copy (where
    // it has a recovery key); an identity in no vault yet put in one for it. One added by mail on a server with no recovery
    // key opens nothing: it signs in, and unlocks nothing. One with no PRF has no wrap of its own: the server's copy opens it.
    // One that waits is given nothing yet: the server's copy wraps for it as it is first used after (`unlock`).
    let locked = false;
    if (!waits && !isVaulted(account.key)) this.vaultNew(account, passkey.id, prf);
    else if (!waits) {
      const vault = given ?? this.byServer(account);
      if (!vault) locked = true;
      else if (prf) this.wrapFor(account, vault, passkey.id, prf);
    }
    account.changed = this.now();
    await this.save();
    this.o.log?.(`accounts: a passkey made for an account, ${byDevice ? 'from a device of its person’s' : 'by a passcode'}${locked ? ', unlocking nothing' : waits ? ', waiting before it opens anything' : ''}`);
    await this.tell(email, `A passkey was made for your account on ${this.o.name}`, byDevice
      ? `A passkey (${passkey.label}) was made for your account on ${this.o.name}, from a device of yours.\n\nIf it wasn’t you, remove it in Kuraa under Settings › You, and the device that asked for it.`
      : waits
        ? `A passkey (${passkey.label}) was made for your account on ${this.o.name}, by a passcode sent to this address. It opens your identity key from ${new Date(waits).toUTCString()}, and nothing before.\n\nIf it wasn’t you, someone can read your mail. Stop it before then: sign in with an older passkey at ${this.o.origin}/auth/, or remove it in Kuraa under Settings › You › Passkeys. Then change your email password.`
        : `A passkey (${passkey.label}) was made for your account on ${this.o.name}, by a passcode sent to this address.\n\nIf it wasn’t you, someone can read your mail. Change your email password, and tell whoever runs ${this.o.name}.`);
    return locked ? { ...account, locked: true } : waits ? { ...account, waits } : account;
  }

  /** An account's passkeys, and how passkeys may be added, for a device of its person's (0702), signed for that. */
  async passkeysFor(body: Record<string, unknown>): Promise<{ passkeys: { id: string; label: string; created: number; lastUsed: number | null; byEmail: boolean; unlocks: boolean; waits?: number }[]; emailPasskeys: { mine: boolean; server: boolean }; vault?: string }> {
    const account = await this.deviceAsking(body, 'passkeys');
    // The vault key sealed to the asking device's box key (0709), for it to give back with a link it asks for.
    const sealed = account.devices.find((d) => d.key === body.key)?.vault;
    const vaulted = isVaulted(account.key);
    return {
      // One waiting (0805) said with when it opens, for its person to remove it before then if it was not them.
      passkeys: (account.passkeys ?? []).map((p) => ({
        id: p.id, label: p.label, created: p.created, lastUsed: p.lastUsed, byEmail: p.byEmail === true,
        ...(this.stillWaits(p) ? { unlocks: false, waits: p.waits } : { unlocks: !vaulted || !!account.vault?.[p.id] || !!this.byServer(account) }),
      })),
      // TRANSITION(0952, until 0.38): said to apps before 0952, which read it: a code mailed always adds one now
      emailPasskeys: { mine: true, server: true },
      ...(sealed ? { vault: sealed } : {}),
    };
  }

  /**
   * A link to add a passkey to an account with, for a device of its person's that asked (0702: a passkey added only from
   * a session a passkey or a device of theirs began, or by mail where they chose it): good once, for as long as a proof.
   */
  async passkeyLink(body: Record<string, unknown>): Promise<{ url: string; expires: number }> {
    const account = await this.deviceAsking(body, 'passkey-link');
    // The vault key, as the device opened it from what was sealed to it (`passkeysFor`, 0709): kept with the link, for the
    // passkey it makes to unlock the identity too; refused where it does not open it.
    const given = typeof body.vault === 'string' && HEX64.test(body.vault) ? Buffer.from(body.vault, 'hex') : null;
    if (given && isVaulted(account.key) && !openFromVault(given, account.key, keyAbout(account.person))) throw new AccountRefused(403, 'That does not unlock your identity key here');
    const proof = token();
    const made = this.now();
    keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: account.email, made, purpose: 'passkey', ...(given && isVaulted(account.key) ? { vault: given } : {}) });
    return { url: `${this.o.origin}/auth/app#passkey=${proof}`, expires: made + PROOF_MS };
  }

  /** An account made on the server's page, by an address proved, a name and a passkey: a new identity, made and kept here. */
  async create(body: { proof?: unknown; name?: unknown; recovery?: unknown; backup?: unknown }, passkey: Passkey, prf: Buffer | null): Promise<Account> {
    const name = nameOf(body.name);
    // The recovery key made in its person's browser (0702, principle 1): only its public half comes here, committed to
    // in the inception, so the server never had it. Never made here: always its person's, kept outside Kuraa (the owner).
    const given = typeof body.recovery === 'string' && HEX64.test(body.recovery) ? body.recovery : null;
    if (body.recovery === undefined) throw new AccountRefused(400, 'This page made no recovery key. Reload it and start again');
    if (!given) throw new AccountRefused(400, 'Not a recovery key');
    // Its backup key (0702, 0073), derived in the browser from the recovery key, its public half named in the inception.
    const givenBackup = typeof body.backup === 'string' && HEX64.test(body.backup) ? body.backup : undefined;
    if (body.backup !== undefined && !givenBackup) throw new AccountRefused(400, 'Not a backup key');
    const email = this.useProof(body.proof, 'make');
    const accounts = await this.load();
    if (accounts[email]) throw new AccountRefused(409, 'This address has an account here already: sign in');
    const key = crypto.keyPair();
    const events: KeyEvent[] = [incept(key, { publicKey: Buffer.from(given, 'hex') }, Date.now(), givenBackup)];
    const now = this.now();
    const account: Account = {
      email, person: resolveIdentity(events)!.id, name, events, key: key.secretKey.toString('hex'),
      passkeys: [passkey], devices: [], made: now, changed: now,
    };
    // Sealed by its first passkey (0709), and by the server's recovery key where it has one.
    this.vaultNew(account, passkey.id, prf);
    accounts[email] = account;
    await this.save();
    this.o.log?.('accounts: an account made, with an identity made here');
    await this.tell(email, `Your account on ${this.o.name}`,
      `An account on ${this.o.name} was made with this address. ${this.o.name} keeps your Kuraa identity key, and you sign in with your passkey on any device.\n\nIf it wasn’t you, tell whoever runs ${this.o.name}.`);
    return account;
  }

  // --- Asks: an app's request, approved on the page (0643) -------------------

  /**
   * An app asks for something its person approves on this server's page: what for, the device (as it names itself),
   * the identity (where it knows it), and the hash of a secret it keeps. The page's address to open, with the ask's id.
   */
  ask(body: { for?: unknown; device?: unknown; person?: unknown; hash?: unknown; act?: unknown }, from = ''): { id: string; url: string; expires: number } {
    const kind = ASK_FOR.find((f) => f === body.for);
    if (!kind) throw new AccountRefused(400, 'Not something to ask for');
    const act = kind === 'act' ? actOf(body.act) : null;
    if (kind === 'act' && !act) throw new AccountRefused(400, 'This server does not do that with your identity key');
    if (typeof body.hash !== 'string' || !HEX64.test(body.hash)) throw new AccountRefused(400, 'No secret to keep the approval to this device');
    const person = typeof body.person === 'string' && HEX64.test(body.person) ? body.person : null;
    if (FOR_SOMEONE.includes(kind) && !person) throw new AccountRefused(400, 'Whose identity this is for');
    const device = typeof body.device === 'string' && body.device.trim() ? body.device.trim().slice(0, 200) : 'A device';
    const id = token();
    const made = this.now();
    this.asks.set(id, { for: kind, device, person, hash: body.hash, made, from, tries: 0, ...(act ? { act } : {}) }, from);
    return { id, url: `${this.o.origin.replace(/\/$/, '')}/auth/app#ask=${id}`, expires: made + ASK_MS };
  }

  private waiting(id: unknown): AppAsk {
    const a = typeof id === 'string' ? this.asks.get(id) : undefined;
    if (!a || this.now() - a.made > ASK_MS) throw new AccountRefused(404, 'This has expired. Start again in Kuraa');
    return a;
  }

  /**
   * What the page shows of an ask: what for, and the device asking. Never whether an account is kept for the identity
   * it names, nor its name or passkeys, before its passkey is used (0702, low): anyone can ask for any identity, so that
   * would say which identities this server keeps. A passkey of another's is refused as it approves (`approve`).
   */
  askShown(id: unknown): AskShown {
    const a = this.waiting(id);
    if (a.approved) throw new AccountRefused(409, 'Approved already: go back to Kuraa');
    return { for: a.for, device: a.device, expires: a.made + ASK_MS, made: a.made, from: a.from, ...(a.act ? { act: a.act } : {}) };
  }

  /**
   * An ask approved by an account's passkey, used on the page: the code to give back to the app (six digits). The
   * identity's key opened by that passkey (`unlock`, 0709), held with the approval until its grant is used.
   */
  async approve(id: unknown, account: Account, passkey: string, prf: Buffer | null): Promise<Approved> {
    const a = this.waiting(id);
    if (a.approved) throw new AccountRefused(409, 'Approved already: go back to Kuraa');
    if (a.for === 'move-in') throw new AccountRefused(400, 'Moving an identity here is approved by its new address');
    if (a.person && a.person !== account.person) throw new AccountRefused(403, 'This passkey is for another account');
    const unlocked = await this.unlock(account, passkey, prf);
    return this.approved(a, { email: account.email, person: account.person, unlocked });
  }

  /**
   * An identity's move here approved on the page (0643): its new address proved, as to make an account, and the passkey
   * made there for it, kept with the account once the move is made.
   */
  async approveMoveIn(id: unknown, proof: unknown, passkey: Passkey, prf: Buffer | null): Promise<Approved> {
    const a = this.waiting(id);
    if (a.approved) throw new AccountRefused(409, 'Approved already: go back to Kuraa');
    if (a.for !== 'move-in') throw new AccountRefused(400, 'Not a move here');
    const email = this.useProof(proof, 'make');
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
    return this.approved(a, { email, person: null, passkey, ...(prf ? { prf } : {}) });
  }

  private approved(a: AppAsk, by: { email: string; person: string | null; passkey?: Passkey; prf?: Buffer; unlocked?: Unlocked }): Approved {
    const code = sixDigits();
    a.approved = { ...by, code: sha256(code), ...(a.act ? { act: a.act } : {}) };
    this.o.log?.(`accounts: ${a.for} approved on the page for a device`);
    return { code, ...(a.person ? { person: a.person } : {}) };
  }

  /**
   * A grant, as the app gives it: its ask approved, for this, the code the page showed and the secret only that app
   * has; used up. Five wrong codes and the ask is let go of.
   */
  private grant(raw: unknown, want: AskFor): { email: string; person: string | null; passkey?: Passkey; prf?: Buffer; act?: AccountAct; unlocked?: Unlocked } {
    const g = (raw && typeof raw === 'object' ? raw : {}) as Grant;
    const id = typeof g.ask === 'string' ? g.ask : '';
    const a = this.asks.get(id);
    if (!a || !a.approved || a.for !== want || this.now() - a.made > ASK_MS) throw new AccountRefused(401, 'This approval has expired. Start again');
    if (typeof g.secret !== 'string' || g.secret.length > 200 || !sameHash(sha256(g.secret), Buffer.from(a.hash, 'hex'))) throw new AccountRefused(403, 'Not the device that asked');
    const typed = typeof g.code === 'string' ? g.code.replace(/\D/g, '') : '';
    if (typed.length !== CODE_DIGITS || !sameHash(sha256(typed), a.approved.code)) {
      if (++a.tries >= ASK_TRIES) this.letGo(id, a);
      throw new AccountRefused(400, 'That is not the code the page shows');
    }
    this.asks.delete(id);
    return a.approved;
  }

  /**
   * The account a grant was approved by, found by its identity where an address changed since; and its identity's key,
   * as the passkey that approved it opened it (0709).
   */
  private async granted(raw: unknown, want: AskFor): Promise<{ account: Account; unlocked: Unlocked }> {
    const g = this.grant(raw, want);
    const accounts = await this.load();
    const account = (g.person ? await this.ofPerson(g.person) : undefined) ?? accounts[g.email];
    if (!account || !g.unlocked) throw new AccountRefused(404, 'There is no account here for this now');
    return { account, unlocked: g.unlocked };
  }

  // --- What a grant lets a device do -----------------------------------------

  /** The identity's vouch for a device's key, as the holder gives it (0454), and the device kept among the account's. */
  private vouch(account: Account, unlocked: Unlocked, device: { signing: string; name: string; box?: string; xwing?: DeviceSaid['xwing'] }): { vouched: Vouched; xwing?: XwingStatement } {
    const secret = unlocked.secret;
    // As a device, naming its box key (0702), as it says it or said it before, numbered (0713): its statement, which alone
    // makes it a device since 0712. A device that never said one is none.
    const kept = account.devices.find((d) => d.key === device.signing);
    const box = device.box ?? kept?.box;
    if (!box) throw new AccountRefused(400, 'Not a device’s key');
    const n = statementNumber();
    const proof = signHex('identity', { publicKey: secret.subarray(32), secretKey: secret }, statementMessage(device.signing, account.person, account.name, box, undefined, undefined, n));
    const xwing = device.xwing?.xwing;
    if (!kept) account.devices.push({ key: device.signing, name: device.name, added: this.now(), box, ...(xwing ? { xwing } : {}) });
    else if (kept.box !== box || (xwing && kept.xwing !== xwing)) {
      kept.box = box;
      if (xwing) kept.xwing = xwing;
      delete kept.vault;
    }
    // The vault key sealed to it (0709), for it to give back when it asks to add a passkey.
    if (unlocked.vault) this.sealForDevices(account, unlocked.vault);
    const vouched: Vouched = { id: account.person, name: account.name, personKey: secret.subarray(32).toString('hex'), events: account.events, proof, box, n };
    // Its X-Wing key named in the same act (0870), as a holder names it for a device paired by words (0755): so what is
    // sealed to it, now that nothing is sealed to box keys, reaches it.
    if (!device.xwing) return { vouched };
    return { vouched, xwing: nameXwing({ id: account.person, name: account.name, events: account.events, publicKey: secret.subarray(32), secretKey: secret }, device.signing, device.xwing.xwing, device.xwing.proof) };
  }

  /** This server's own device for a person, by its signing key: never sealed their own key (personKeyForAccount, `apart`). */
  private async apart(person: string): Promise<string[]> {
    const key = await this.o.serverDeviceKey?.(person);
    return key ? [key] : [];
  }

  /** A device signed in, by a grant: its key vouched for by the identity held here, and the person's settings' workspace given. */
  async signIn(body: { grant?: unknown; device?: unknown }): Promise<SignedIn & { email: string }> {
    const said = deviceSaid(body.device);
    const { account, unlocked } = await this.granted(body.grant, 'sign-in');
    // A device of this account's signing in again is vouched for by the key it has (1040): one removed is not among them.
    const { kept: _kept, ...device } = keyToVouch(said, account.person, (key) => account.devices.some((d) => d.key === key));
    const added = !account.devices.some((d) => d.key === device.signing);
    const { vouched, xwing } = this.vouch(account, unlocked, device);
    // The person's own sealing key (1041), named while their identity's key is in hand: the one they have, else the
    // one this device offers. Named here, never held here.
    const secret = unlocked.secret;
    const personKey = personKeyForAccount({ id: account.person, name: account.name, events: account.events, publicKey: secret.subarray(32), secretKey: secret }, account.personKey, said.personKey, await this.apart(account.person));
    if (personKey) account.personKey = personKey;
    account.changed = this.now();
    await this.save();
    if (added) {
      await this.tell(account.email, `${device.name} signed in to your account on ${this.o.name}`,
        `${device.name} signed in to your account on ${this.o.name} with your passkey, and is one of your devices now.\n\nIf it wasn’t you, remove it in Kuraa under Settings › You, and tell whoever runs ${this.o.name}.`);
    }
    return { email: account.email, vouched, ...(xwing ? { xwing } : {}), ...(personKey ? { personKey } : {}), ...(account.you ? { you: account.you } : {}) };
  }

  /**
   * A browser signing in to this server with the account (0611; 0170's server device), its passkey checked by the web side: the
   * identity held here vouches for the server device's key, as the holder does for any device of its person's (0702).
   * `serverDeviceFor` says the server device's key for the person.
   */
  async vouchServerDevice(account: Account, unlocked: Unlocked, serverDeviceFor: (person: string) => Promise<{ key: string; box: string; xwing?: string; xwingProof?: string }>, kept?: Vouched | null): Promise<{ vouched: Vouched; you?: unknown; xwing?: XwingStatement }> {
    const { key: serverDevice, box, xwing: x, xwingProof } = await serverDeviceFor(account.person);
    const secret = unlocked.secret;
    const personKey = secret.subarray(32).toString('hex');
    // As a device, naming the server device's box key (0702), numbered (0713): the one it has kept where nothing in it changed, so
    // signing in again says nothing new in its workspaces.
    // What it is among their devices said in it (1041, decision 3: the server's device, by the server's name), so that
    // it is sealed to by its own keys and never their own; one kept from before that said none is stated anew.
    const keyName = this.o.name;
    const same = kept?.n !== undefined && kept.id === account.person && kept.name === account.name && kept.personKey === personKey && kept.box === box && kept.keyName === keyName;
    const n = same ? kept.n! : statementNumber(kept?.n);
    const vouched: Vouched = same ? { ...kept, events: account.events } : { id: account.person, name: account.name, personKey, events: account.events, proof: signHex('identity', { publicKey: secret.subarray(32), secretKey: secret }, statementMessage(serverDevice, account.person, account.name, box, keyName, undefined, n)), box, n, keyName };
    await this.tell(account.email, `A browser signed in to your account on ${this.o.name}`,
      `A browser signed in to ${this.o.name} with your account.\n\nIf it wasn’t you, remove the browser in Kuraa under Settings › You, and tell whoever runs ${this.o.name}.`);
    // Its X-Wing key named in the same act, where one not yet made gave one with its key's word for it (0779).
    const xwing = x && xwingProof && xwingWordHolds(serverDevice, x, xwingProof)
      ? nameXwing({ id: account.person, name: account.name, events: account.events, publicKey: secret.subarray(32), secretKey: secret }, serverDevice, x, xwingProof)
      : undefined;
    return { vouched, ...(account.you ? { you: account.you } : {}), ...(xwing ? { xwing } : {}) };
  }

  /**
   * An account's address changed, by a grant and a proof of the new address (a passcode for it): at once, both
   * addresses mailed. Its person's devices that knew it by the old one find it by their identity's id, and learn the
   * new address from the server's answer.
   */
  async changeEmail(body: { grant?: unknown; proof?: unknown }): Promise<{ email: string }> {
    const { account } = await this.granted(body.grant, 'email');
    const email = this.useProof(body.proof, 'address');
    const accounts = await this.load();
    if (await this.taken(email)) throw new AccountRefused(409, 'That address has an account here already');
    const old = account.email;
    delete accounts[old];
    account.email = email;
    account.changed = this.now();
    accounts[email] = account;
    await this.save();
    this.o.log?.('accounts: an account’s address changed');
    await this.tell(old, `Your account on ${this.o.name} has a new address`,
      `Your account on ${this.o.name} now uses ${email}.\n\nIf it wasn’t you, someone has your passkey or a device of yours. Tell whoever runs ${this.o.name}.`);
    await this.tell(email, `Your account on ${this.o.name}`, `This is the address of your account on ${this.o.name} now.`);
    return { email };
  }

  /**
   * The person's settings' workspace, handed here by a device of theirs (signed with its key, which the identity here
   * vouched for), for devices that sign in after. Kept as last handed (0702, M11): its secret is made anew when a device
   * is removed as lost, and one kept once would give the devices after an old secret, which finds no one; a device
   * removed is no longer one of the account's, so it hands nothing.
   */
  async keepYou(body: { email?: unknown; you?: unknown; key?: unknown; at?: unknown; sig?: unknown }): Promise<{ kept: boolean }> {
    const email = emailOf(body.email);
    const account = email ? (await this.load())[email] : undefined;
    const you = youOf(body.you);
    if (!account || !you || typeof body.key !== 'string' || !account.devices.some((d) => d.key === body.key)) throw new AccountRefused(403, 'Not a device of this account');
    // Signed with when, within five minutes of now, and taken once (0709): a copy sent again puts back nothing handed before.
    const at = typeof body.at === 'number' ? body.at : Number.NaN;
    if (!(Math.abs(this.now() - at) < ASKED_WITHIN_MS)) throw new AccountRefused(403, 'Asked too long ago: see that this computer’s clock is right');
    if (typeof body.sig !== 'string' || !verifyHex(body.key, accountYouMessage(this.o.serverKey, account.email, JSON.stringify(body.you), at), body.sig)) throw new AccountRefused(403, 'Not signed by that device');
    this.once(body.sig);
    if (account.you && JSON.stringify(account.you) === JSON.stringify(you)) return { kept: false };
    account.you = you;
    await this.save();
    return { kept: true };
  }

  /**
   * A move here begun (0454's Move…, the server the new holder), by a grant its new address and passkey were approved
   * by on the page: a key made here, for the device holding the identity to move it to.
   */
  async moveInStart(body: { grant?: unknown }): Promise<{ id: string; key: string; email: string }> {
    const g = this.grant(body.grant, 'move-in');
    if (await this.taken(g.email)) throw new AccountRefused(409, 'This address has an account here already');
    const id = token();
    const key = crypto.keyPair();
    keepAtMost(this.movesIn, id, { email: g.email, passkey: g.passkey ?? null, prf: g.prf ?? null, key, made: this.now() });
    return { id, key: key.publicKey.toString('hex'), email: g.email };
  }

  /**
   * A move here finished: the holder's move to the key made here (0454: moveOffer), signed here too, and the identity
   * kept, its devices those the move keeps; the move given back, for the device to let its key go.
   */
  async moveInFinish(body: { id?: unknown; offer?: unknown; name?: unknown; device?: unknown; you?: unknown }): Promise<{ event: KeyEvent }> {
    const offer = body.offer as { move?: Partial<UnsignedMove> & { sig?: unknown }; events?: unknown } | null;
    const events = logOf(offer?.events);
    const state = events && resolveIdentity(events);
    if (!events || !state || state.disputed) throw new AccountRefused(400, 'Not your identity’s log');
    const mv = offer?.move;
    // Finished already, its answer lost (0702, M9): the same move answered as before, so the device lets its key go and
    // the two never both hold; judged by the account kept, which outlasts the move's id and a restart.
    const kept = Object.values(await this.load()).find((a) => a.person === state.id);
    const before = kept && typeof mv?.sig === 'string' && kept.events.find((e) => e.t === 'mov' && e.sig === mv.sig);
    // Written before it is answered (the audit of 27 December): the account is in memory before it is saved, and where
    // that save failed, the move asked again was answered from memory alone; the device let its key go, and a restart
    // left the identity with its recovery key only.
    if (before) {
      await this.save();
      return { event: before };
    }
    // One account for an identity, wherever its address.
    if (kept) throw new AccountRefused(409, 'Your identity key is kept here already');
    const m = typeof body.id === 'string' ? this.movesIn.get(body.id) : undefined;
    if (!m || this.now() - m.made > MOVE_MS) throw new AccountRefused(404, 'This move took too long: start again');
    const device = deviceSaid(body.device);
    const pub = m.key.publicKey.toString('hex');
    if (!mv || mv.t !== 'mov' || mv.key !== pub || typeof mv.sig !== 'string') throw new AccountRefused(400, 'Not a move to the key made here');
    const { sig, ...unsigned } = mv;
    void sig;
    const event = readEvent({ ...mv, keySig: signHex('identity', m.key, moveText(unsigned as UnsignedMove)) });
    const after = event && resolveIdentity([...state.events, event]);
    if (!event || !after || after.disputed || after.current !== pub) throw new AccountRefused(400, 'That move does not follow your identity’s log');
    const accounts = await this.load();
    if (await this.taken(m.email)) throw new AccountRefused(409, 'This address has an account here already');
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 200) : 'You';
    const now = this.now();
    const keep = event.t === 'mov' ? event.keep : [];
    const you = youOf(body.you);
    accounts[m.email] = {
      email: m.email, person: state.id, name, events: after.events, key: m.key.secretKey.toString('hex'),
      ...(m.passkey ? { passkeys: [m.passkey] } : {}),
      devices: [...new Set([...keep, device.signing])].map((key) => ({ key, name: key === device.signing ? device.name : 'A device', added: now, ...(key === device.signing ? { box: device.box, ...(device.xwing ? { xwing: device.xwing.xwing } : {}) } : {}) })),
      ...(you ? { you } : {}), made: now, changed: now,
    };
    // Sealed by the passkey made for it (0709), and by the server's recovery key where it has one.
    if (m.passkey && (m.prf || this.o.recoveryKey)) this.vaultNew(accounts[m.email]!, m.passkey.id, m.prf);
    await this.save();
    this.movesIn.delete(body.id as string);
    this.o.log?.('accounts: an account made, with an identity moved here');
    // Its person's server device here, made before as one of their devices: its passkeys the account's from now on (0713).
    await this.o.accountMade?.(state.id).catch((e: Error) => this.o.log?.(`accounts: its server device’s passkeys not joined to the account: ${e.message}`));
    await this.tell(m.email, `Your identity key is kept on ${this.o.name}`,
      `Your Kuraa identity key was moved to ${this.o.name} from ${device.name}. Sign in with your passkey on any device.\n\nYour recovery key still gets it back.`);
    return { event };
  }

  /**
   * A device of the person's removed (a revocation their identity signed, 0433), told here by the identity: no longer
   * among the devices the account vouched for, so Move… back does not keep it and its signing in again is mailed as new.
   */
  async forgetDevice(body: { email?: unknown; person?: unknown; key?: unknown; sig?: unknown }): Promise<{ forgotten: boolean }> {
    const email = emailOf(body.email);
    const accounts = await this.load();
    // By its address, or by its identity's id where the address changed since (the signature is the identity's either way).
    const account = (email ? accounts[email] : undefined) ?? Object.values(accounts).find((a) => a.person === body.person);
    if (!account || typeof body.key !== 'string' || !HEX64.test(body.key) || typeof body.sig !== 'string') throw new AccountRefused(403, 'Not signed by this account’s identity');
    const personKey = identityKeyOf(account);
    if (!verifyHex(personKey, accountGoneMessage(this.o.serverKey, account.person, body.key), body.sig)) throw new AccountRefused(403, 'Not signed by this account’s identity');
    const before = account.devices.length;
    account.devices = account.devices.filter((d) => d.key !== body.key);
    if (account.devices.length === before) return { forgotten: false };
    account.changed = this.now();
    await this.save();
    return { forgotten: true };
  }

  /**
   * An act signed by the identity kept here, by a grant whose ask named it (0702: the server as holder, wholly; the key
   * never lent): only the act approved on the page, the app naming it again. Removing a device: its revocation, and it
   * forgotten here. Adding one: its vouch, kept among the account's. A new name: kept, and the device asking's vouch
   * under it.
   */
  async act(body: { grant?: unknown; act?: unknown; personKey?: unknown }): Promise<{ revoked?: { key: string; proof: string; by: string; lost?: true }; personKey?: PersonKeyStatement; vouched?: Vouched; handed?: { personKey: string; given: string } }> {
    const g = this.grant(body.grant, 'act');
    const asked = actOf(body.act);
    if (!g.act || !asked || !sameAct(g.act, asked)) throw new AccountRefused(403, 'Not the act approved on the page');
    const accounts = await this.load();
    const account = (g.person ? await this.ofPerson(g.person) : undefined) ?? accounts[g.email];
    if (!account || !g.unlocked) throw new AccountRefused(404, 'There is no account here for this now');
    const unlocked = g.unlocked;
    const secret = unlocked.secret;
    const by = secret.subarray(32).toString('hex');
    const act = g.act;
    let out: Awaited<ReturnType<Accounts['act']>>;
    if (act.kind === 'revoke') {
      account.devices = account.devices.filter((d) => d.key !== act.key);
      // Their own key named anew (1041, decision 6), the one the device asking offers: the device removed had the one before.
      const personKey = personKeyAnewForAccount({ id: account.person, name: account.name, events: account.events, publicKey: secret.subarray(32), secretKey: secret }, account.personKey, body.personKey, act.key, await this.apart(account.person));
      if (personKey) account.personKey = personKey;
      out = { revoked: { key: act.key, proof: signHex('identity', { publicKey: secret.subarray(32), secretKey: secret }, revokeKeyMessage(act.key)), by, ...(act.lost ? { lost: true as const } : {}) }, ...(personKey ? { personKey } : {}) };
    } else if (act.kind === 'vouch') {
      out = { vouched: this.vouch(account, unlocked, { signing: act.key, name: act.name, ...(act.box ? { box: act.box } : {}) }).vouched };
    } else if (act.kind === 'name') {
      account.name = act.name;
      const device = account.devices.find((d) => d.key === act.key);
      out = { vouched: this.vouch(account, unlocked, { signing: act.key, name: device?.name ?? 'A device', ...(act.box ? { box: act.box } : {}) }).vouched };
    } else if (act.kind === 'owner') {
      // A workspace handed on (0979), by the identity's own word, as the page showed it.
      out = { handed: { personKey: by, given: signHex('identity', { publicKey: secret.subarray(32), secretKey: secret }, Buffer.from(handoverText(act.workspace, act.genesis, act.to, act.n, act.signer))) } };
    } else if (act.kind === 'passkey-remove') {
      const left = (account.passkeys ?? []).filter((p) => p.id !== act.id);
      if (left.length === account.passkeys?.length) throw new AccountRefused(404, 'That passkey is not one of your account’s');
      if (!left.length) throw new AccountRefused(409, 'Your only passkey: add another before you remove this one');
      account.passkeys = left;
      this.vaultOnlyFor(account);
      // Its server device's too (0713: one store): whoever it signed in there signed out.
      await this.o.passkeyRemoved?.(account.person, act.id).catch((e: Error) => this.o.log?.(`accounts: a passkey removed, but the sessions it signed in not ended: ${e.message}`));
      out = {};
    } else {
      // TRANSITION(0952, until 0.38): an app before 0952 turning passkeys by mail on or off: taken, changing nothing
      out = {};
    }
    account.changed = this.now();
    await this.save();
    this.o.log?.(`accounts: an act signed for a device of its person's (${act.kind})`);
    return out;
  }

  /**
   * A move back to a device of its person's begun, by a grant (0702: no key leaves the server): the device names the key
   * it made to keep the identity (`to`), the next recovery key it made (`next`, its public half; asked still, as an app
   * sends it, but unused: no server keeps a recovery key to rotate with since 0702), and the keys to keep as theirs (M8: those the device knows to be theirs, not a list the server gives). The
   * server's half of the move to `to`, signed here, and the log it goes on from: the device signs it too.
   */
  async moveOutStart(body: { grant?: unknown; to?: unknown; next?: unknown; backup?: unknown; keep?: unknown }): Promise<{ id: string; events: KeyEvent[]; move: UnsignedMove & { sig: string }; email: string }> {
    const to = typeof body.to === 'string' && HEX64.test(body.to) ? body.to : null;
    const next = typeof body.next === 'string' && HEX64.test(body.next) ? body.next : null;
    // The next recovery key's backup key (0702, 0073), derived on the device, named in the rotation.
    const backup = typeof body.backup === 'string' && HEX64.test(body.backup) ? body.backup : undefined;
    const keep = Array.isArray(body.keep) ? [...new Set(body.keep.filter((k): k is string => typeof k === 'string' && HEX64.test(k)))].slice(0, 1000) : null;
    if (!to || !next || !keep) throw new AccountRefused(400, 'The keys the device made, and those to keep');
    const { account, unlocked } = await this.granted(body.grant, 'move-out');
    // No rotation: the recovery key is its person's, never kept here (0702), so a move from the identity's key is all.
    void backup;
    const events = account.events;
    const from = { secretKey: unlocked.secret, publicKey: unlocked.secret.subarray(32) };
    const unsigned = moveBody(events, from.publicKey.toString('hex'), to, keep);
    const id = token();
    keepAtMost(this.movesOut, sha256(id).toString('hex'), { email: account.email, made: this.now() });
    return { id, events, move: { ...unsigned, sig: signHex('identity', from, moveText(unsigned)) }, email: account.email };
  }

  /**
   * A move back finished: the device's events, which take the identity from every key held here; checked to, then the
   * account deleted, with all it kept.
   */
  async moveOutFinish(body: { id?: unknown; events?: unknown }): Promise<void> {
    const key = typeof body.id === 'string' ? sha256(body.id).toString('hex') : '';
    const m = this.movesOut.get(key);
    const accounts = await this.load();
    const account = m && accounts[m.email];
    if (!m || !account || this.now() - m.made > MOVE_MS) throw new AccountRefused(404, 'This move took too long: start again');
    const given = logOf(body.events);
    const after = given && resolveIdentity([...account.events, ...given], account.person);
    const held = [identityKeyOf(account)];
    // Judged as one log with the account's, never by its length (0702, M4): it goes on from it, to a key not kept here.
    const kept = new Set(account.events.map((e) => e.sig));
    const goesOn = !!after && account.events.every((e) => after.events.some((f) => f.sig === e.sig)) && after.events.some((e) => !kept.has(e.sig));
    if (!after || after.disputed || !goesOn || held.includes(after.current)) throw new AccountRefused(400, 'That does not move your identity key from the keys kept here');
    this.movesOut.delete(key);
    await this.forgetAccount(account);
    this.o.log?.('accounts: an identity moved to its person’s device, its account deleted');
    await this.tell(account.email, `Your identity key left ${this.o.name}`,
      `Your Kuraa identity key was moved from ${this.o.name} to a device of yours, and your account there was deleted. Nothing kept there can act as you.`);
  }

  /**
   * An account deleted on the identity's log that recovers it from every key kept here (0611): its person rotated it with
   * their recovery key, on a device of theirs. No passkey: an account whose keys act as no one is no one's secret, and
   * its log is signed through by the identity's own keys.
   *
   * Only a rotation, judged with the log kept here (0702, H4): a move needs only the identity's key, which whoever was
   * once lent it (before 0702) may have, and could otherwise delete the account with. A rotation needs the recovery key,
   * which is the person's alone.
   */
  async remove(body: { email?: unknown; person?: unknown; events?: unknown }): Promise<{ removed: boolean }> {
    const accounts = await this.load();
    const email = emailOf(body.email);
    const account = (email ? accounts[email] : undefined) ?? Object.values(accounts).find((a) => a.person === body.person);
    if (!account) return { removed: false };
    const given = logOf(body.events);
    const after = given && resolveIdentity([...account.events, ...given], account.person);
    const kept = new Set(account.events.map((e) => e.sig));
    const rotated = after?.events.some((e) => e.t === 'rot' && !kept.has(e.sig));
    const held = [identityKeyOf(account)];
    // Not recovered from it: answered as where no account is kept, so this says nothing of which are (0702, low).
    if (!after || after.disputed || !rotated || held.includes(after.current)) return { removed: false };
    await this.forgetAccount(account);
    this.o.log?.('accounts: an account deleted, its identity key recovered from it');
    await this.tell(account.email, `Your account on ${this.o.name} was deleted`,
      `Your Kuraa identity key was recovered with your recovery key, and your account on ${this.o.name} was deleted.\n\nIf it wasn’t you, someone has your recovery key. Recover your identity key again, and keep the new recovery key safer.`);
    return { removed: true };
  }

  /**
   * An account deleted whole (0709: its identity moved off, or recovered from): its record gone from accounts.json with
   * all it kept (the identity's key in its vault, the passkeys' wraps, its devices' copies, the server's copy), and what
   * this process holds of it let go of: its asks and their approvals (an identity's key opened, waiting on a grant, wiped),
   * its proofs and moves. The server device it vouched for here is told first, so that only its person's passkeys open that from
   * now on, kept in its own folder (0713): told after, a stop between the two would leave it none.
   */
  private async forgetAccount(account: Account): Promise<void> {
    // Not those added by mail that wait still (0805): they never opened anything, and the server device keeps no wait.
    await this.o.accountGone?.(account.person, (account.passkeys ?? []).filter((p) => !this.stillWaits(p))).catch((e: Error) => this.o.log?.(`accounts: an account deleted, but its server device not told: ${e.message}`));
    const accounts = await this.load();
    delete accounts[account.email];
    await this.save();
    for (const [id, a] of this.asks) {
      const theirs = a.person === account.person || a.approved?.person === account.person || a.approved?.email === account.email;
      if (theirs) this.letGo(id, a);
    }
    for (const [k, p] of this.proofs) {
      if (p.email !== account.email) continue;
      p.vault?.fill(0);
      this.proofs.delete(k);
    }
    for (const [k, m] of this.movesOut) if (m.email === account.email) this.movesOut.delete(k);
  }

  // --- Invitations (0642) ----------------------------------------------------

  /** A link to this server's page for an invitation (0642): what it carries is after `#`, never sent to the server, nor in its logs. */
  pageLink(said: Record<string, string>): string {
    return `${this.o.origin.replace(/\/$/, '')}/auth/invitation#${new URLSearchParams(said).toString()}`;
  }

  /** The invitation waiting for an address, where one is and still works. */
  private async invitationFor(email: string): Promise<Invitation | null> {
    const i = (await this.both()).invitations[email];
    return i && i.expires > this.now() ? i : null;
  }

  /**
   * Someone invited by the server's owner (0642): an address and their name, mailed a link to the server's page, where
   * they make their passkey. Refused for an address with an account already; one invited before is invited afresh.
   */
  async invite(given: { email?: unknown; name?: unknown }, by: { id: string; name: string }, brings: string[] = []): Promise<InvitationShown> {
    const email = this.allowed(given.email);
    const name = typeof given.name === 'string' ? given.name.trim().slice(0, 200) : '';
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
    if (!this.mayMail(email)) throw new AccountRefused(429, 'This address was mailed a moment ago: wait a minute');
    const secret = token();
    const now = this.now();
    const invitation: Invitation = { email, name, by: { id: by.id, name: by.name.slice(0, 200) }, made: now, expires: now + INVITATION_MS, hash: sha256(secret).toString('hex') };
    const link = this.pageLink({ email, ...(name ? { name } : {}), invite: secret });
    const until = new Date(invitation.expires).toUTCString().replace(/ \d\d:\d\d:\d\d GMT$/, '');
    // As steps (0698): the account and the identity made on the page, Kuraa got, then signed in to by the same link.
    const waiting = brings.length ? `\n\nWaiting for you there: ${brings.slice(0, 10).join(', ')}${brings.length > 10 ? `, and ${brings.length - 10} more` : ''}.` : '';
    await this.send(email, `${invitation.by.name} invited you to ${this.o.name}`,
      `${invitation.by.name} invited you to ${this.o.name}, a Kuraa server. You sign in with a passkey.${waiting}\n\n1. Open this link and make your account:\n\n    ${link}\n\n2. Get Kuraa, if you don’t have it: https://github.com/theopen-institute/kuraa/releases/latest\n\n3. Open the link again and choose Open Kuraa.\n\nThe invitation works until ${until}. If you didn’t expect it, ignore it.`);
    (await this.both()).invitations[email] = invitation;
    await this.save();
    this.o.log?.(`accounts: an address invited by ${invitation.by.name}`);
    const { hash: _hash, ...shown } = invitation;
    return shown;
  }

  /** An invitation mailed again, with a new link (the one before no longer works), and two weeks again. */
  async resendInvitation(raw: unknown, by: { id: string; name: string }): Promise<InvitationShown> {
    const email = emailOf(raw);
    const i = email ? (await this.both()).invitations[email] : undefined;
    if (!i) throw new AccountRefused(404, 'No invitation to that address');
    return this.invite({ email: i.email, name: i.name }, by);
  }

  /** An invitation called off: its link no longer works. */
  async cancelInvitation(raw: unknown): Promise<{ cancelled: boolean }> {
    const email = emailOf(raw);
    const invitations = (await this.both()).invitations;
    if (!email || !invitations[email]) return { cancelled: false };
    delete invitations[email];
    await this.save();
    this.o.log?.('accounts: an invitation called off');
    return { cancelled: true };
  }

  /**
   * The invitations waiting, for the server's owner and admins: not those whose address has an account since, which are
   * kept until they end (0698), so their link opened again says the account is made; those ended, let go of.
   */
  async invitations(): Promise<InvitationShown[]> {
    const invitations = (await this.both()).invitations;
    let dropped = false;
    const shown: InvitationShown[] = [];
    for (const [email, i] of Object.entries(invitations)) {
      const taken = await this.taken(email);
      if (taken && i.expires <= this.now()) {
        delete invitations[email];
        dropped = true;
      } else if (!taken) {
        const { hash: _hash, ...rest } = i;
        shown.push(rest);
      }
    }
    if (dropped) await this.save();
    return shown.sort((a, b) => a.email.localeCompare(b.email));
  }

  /**
   * An invitation's link opened on the page (0642): a proof that the address is its person's, as a passcode gives, to
   * make an account with, and the name it was invited by. The invitation stays until an account is made at the address,
   * so a step that fails can be tried again.
   */
  async acceptInvitation(body: { email?: unknown; invite?: unknown }): Promise<{ proof: string; expires: number; name: string }> {
    const email = emailOf(body.email);
    const i = email ? await this.invitationFor(email) : null;
    const given = typeof body.invite === 'string' && body.invite.length <= 64 ? sha256(body.invite) : null;
    const want = i ? Buffer.from(i.hash, 'hex') : null;
    if (!i || !given || !want || !sameHash(given, want)) {
      throw new AccountRefused(404, 'This invitation no longer works. Ask for a new one');
    }
    // Its account made by it already (0698): the link opened again, once Kuraa is there, says so, and how to sign in.
    const made = (await this.load())[i.email];
    if (made) throw new AccountRefused(409, 'Your account here is made: sign in to it in Kuraa', { made: true, name: made.name });
    const proof = token();
    const at = this.now();
    keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: i.email, made: at, purpose: 'make' });
    return { proof, expires: at + PROOF_MS, name: i.name };
  }

  /** The accounts, for whoever runs the server: address, identity, name, how many devices and passkeys, when made. */
  async list(): Promise<AccountShown[]> {
    return Object.values(await this.load())
      .map((a) => ({ email: a.email, person: a.person, name: a.name, devices: a.devices.length, passkeys: a.passkeys?.length ?? 0, made: a.made }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  /**
   * An ask let go of unused (run out, its code guessed at too often, its account gone): the identity's key its approval
   * opened wiped, not left in the heap until it is collected. One used goes to what its grant does, which ends with it.
   */
  private letGo(id: string, a: AppAsk): void {
    wipe(a);
    this.asks.delete(id);
  }

  /** Passcodes, proofs, asks, moves and counts gone stale. */
  forget(): void {
    const now = this.now();
    for (const [k, p] of this.passcodes) if (now - p.made > PASSCODE_MS) this.passcodes.delete(k);
    for (const [k, p] of this.proofs) if (now - p.made > PROOF_MS) this.proofs.delete(k);
    for (const [k, a] of this.asks) if (now - a.made > ASK_MS) this.letGo(k, a);
    for (const [k, m] of this.movesIn) if (now - m.made > MOVE_MS) this.movesIn.delete(k);
    for (const [k, m] of this.movesOut) if (now - m.made > MOVE_MS) this.movesOut.delete(k);
    for (const [k, m] of this.mailed) if (!m.length || now - m[m.length - 1]! > 60 * 60_000) this.mailed.delete(k);
  }
}
