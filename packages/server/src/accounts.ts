// Accounts a server keeps (docs/decisions/0611-server-held-identities.md, 0643): identities in server control, beside
// those in their people's control. The server holds the identity's key (0454: the one place that holds it), and its
// person signs in with a passkey made on this server's page (0643: no passwords), or a passcode mailed to the address:
//
// - Made on the server's page (apps/web auth.ts): the address proved by a passcode mailed to it (six digits, ten
//   minutes, five tries, ten wrong a day for an address: 0694) or by an invitation (0642), then a name and a passkey; the identity is made here, its key
//   kept here; its recovery key made in its person's browser and shown to save, never here (0702: always the person's).
//   An account made before 0702 keeps the one made here until Move… back gives its person one of their own.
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
import { accountAskMessage, accountGivenMessage, accountGoneMessage, accountYouMessage, incept, moveBody, moveText, rotate, readEvent, resolveIdentity, revokeKeyMessage, verifyHex, vouchMessage, writePrivate, type KeyEvent, type UnsignedMove, type Vouched } from '@kuraa-writer/host';
import { isSealed, openSecret, sealSecret } from './accountsKey.js';
import type { Mailer } from './mail.js';
import type { Passkey } from './seats.js';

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
/** The most passcodes, proofs, asks, moves and addresses counted at once: past it, the oldest let go of. */
const MOST = 10_000;
/** The most passkeys an account keeps: past it, the one used longest ago let go of. */
const PASSKEYS_MOST = 20;
const LOG_MOST = 200;
const YOU_MOST = 64 * 1024;
export const HEX64 = /^[0-9a-f]{64}$/;
/** How near now a device's signed ask must be (0698). */
const ASKED_WITHIN_MS = 5 * 60_000;

/** An account's identity's key, its public half (hex): what its secret half, kept here, signs with. */
const identityKeyOf = (a: Account): string => Buffer.from(a.key, 'hex').subarray(32).toString('hex');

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
}

/** An account, as kept: readable only by whoever runs the server, as its own keys are. */
export interface Account {
  email: string;
  /** The identity: its ID, its name, its log, and its key's secret half (hex). */
  person: string;
  name: string;
  events: KeyEvent[];
  key: string;
  /**
   * Its recovery key's secret half, where an account made before 0702 had it made here; none since (made in its person's
   * browser), nor where the identity came from its person's device. Move… back rotates it to a key of their own.
   */
  recovery: string | null;
  /** The passkeys its person signs in with (0643), made on this server's page; none until they make one. */
  passkeys?: AccountPasskey[];
  /**
   * Whether a passcode mailed to its address may add a passkey (0702: their choice, off unless they or the server's
   * admins chose it): whoever reads that mail can act as them then.
   */
  emailPasskeys?: boolean;
  devices: AccountDevice[];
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
  /** Its box key (0454): named in the identity's statement for it as a device (0702). */
  box?: string;
}

/** What a device signing in is given: the identity's vouch for its key, and the settings' workspace, where there is one. */
export interface SignedIn {
  vouched: Vouched;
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
 * An act the server signs with the identity it keeps, for the app (0702: the server as holder, wholly): named by the app
 * as it asks, shown on the page as the passkey approves it, and nothing else signed for that grant. The key itself is
 * never lent. Removing a device (its key, its name as the app knows it, whether it may be in someone else's hands);
 * adding one (its key and name); a new name (said with the device asking's vouch, signed anew under it).
 */
/** A passkey of an account's, and whether a passcode mailed to its address added it (never sealed for, 0702). */
export type AccountPasskey = Passkey & { byEmail?: true };

export type AccountAct =
  | { kind: 'revoke'; key: string; name: string | null; lost: boolean }
  | { kind: 'vouch'; key: string; name: string; box?: string }
  | { kind: 'name'; name: string; key: string; box?: string }
  | { kind: 'passkey-remove'; id: string; label: string }
  | { kind: 'email-passkeys'; on: boolean };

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
  return null;
}

const sameAct = (a: AccountAct, b: AccountAct) => JSON.stringify(a) === JSON.stringify(b);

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
  tries: number;
  /** Approved on the page: for which account (by its address and identity), the code's hash, and (moving in) the passkey made there. */
  approved?: { email: string; person: string | null; code: Buffer; passkey?: Passkey; act?: AccountAct };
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
   * Whether a passcode mailed to an account's address adds a passkey for every account here (0702: `--accounts-email-passkeys`,
   * the admins' choice, for the convenience or their control); else only where its person chose it.
   */
  emailPasskeys?: boolean;
  /**
   * The key the accounts' identity and recovery keys are sealed with in `file` (0702, M2: accountsKey.ts), kept apart
   * from the data folder; and where it is, to say so where it is missing. None: kept as they are (tests).
   */
  sealKey?: Buffer | null;
  sealKeyFile?: string;
  log?: (m: string) => void;
  now?: () => number;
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
  if (!map.has(key) && map.size >= most) {
    for (const [k, v] of map) if (stale(v)) map.delete(k);
    if (map.size >= most) return false;
  }
  map.set(key, value);
  return true;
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
  return { signing: d.signing, name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 200) : 'A device', ...(typeof d.box === 'string' && HEX64.test(d.box) ? { box: d.box } : {}) };
}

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
  if (!name) throw new AccountRefused(400, 'Your name, as others in your workspaces will see it');
  return name;
}

export class Accounts {
  private kept: Promise<{ accounts: Record<string, Account>; invitations: Record<string, Invitation> }> | null = null;
  private readonly passcodes = new Map<string, Passcode>();
  /** Proofs and moves by their token's hash (hex): what the server keeps of them is no use to whoever reads it. */
  private readonly proofs = new Map<string, { email: string; made: number; purpose: Purpose }>();
  private readonly asks = new Map<string, AppAsk>();
  private readonly movesIn = new Map<string, { email: string; passkey: Passkey | null; key: { publicKey: Buffer; secretKey: Buffer }; made: number }>();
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
  private both(): Promise<{ accounts: Record<string, Account>; invitations: Record<string, Invitation> }> {
    this.kept ??= (async () => {
      try {
        const v = JSON.parse(await readFile(this.o.file, 'utf8')) as { accounts?: Record<string, Account>; invitations?: Record<string, Invitation> };
        const accounts = v.accounts ?? {};
        for (const a of Object.values(accounts)) {
          a.key = this.opened(a.key, `${a.person}\0key`);
          if (a.recovery) a.recovery = this.opened(a.recovery, `${a.person}\0recovery`);
        }
        return { accounts, invitations: v.invitations ?? {} };
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { accounts: {}, invitations: {} };
        throw new Error(`The accounts kept in ${this.o.file} could not be read: ${(e as Error).message}`, { cause: e });
      }
    })();
    return this.kept;
  }

  private async load(): Promise<Record<string, Account>> {
    return (await this.both()).accounts;
  }

  private async save(): Promise<void> {
    const { accounts: open, invitations } = await this.both();
    // Sealed as written (0702, M2), where the server has its key: a copy of the data folder alone acts as no one.
    const k = this.o.sealKey;
    const accounts = k
      ? Object.fromEntries(Object.entries(open).map(([e, a]) => [e, { ...a, key: sealSecret(k, a.key, `${a.person}\0key`), ...(a.recovery ? { recovery: sealSecret(k, a.recovery, `${a.person}\0recovery`) } : {}) }]))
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
  get offered(): { domains: string[] | null; byInvitation: boolean; passkeys: true; at?: string; keeps?: { at: string } } {
    const at = this.o.at ?? this.o.keepsAt;
    return { domains: this.domains, byInvitation: !!this.o.byInvitation, passkeys: true, ...(at ? { at } : {}), ...(this.o.keepsAt ? { keeps: { at: this.o.keepsAt } } : {}) };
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
    return account;
  }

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

  /** The account of an identity, where this server keeps it. */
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
        `${g.by} gave you ${g.name}, a workspace on ${this.o.name}.${g.kept ? ` You stay in it while ${this.o.name} keeps your identity.` : ''}\n\nOpen Kuraa: it joins ${g.name} for you as soon as it is signed in to ${this.o.name}. Not signed in yet? In Kuraa: Settings › You › Sign in with a server account…, with ${this.o.origin}.`);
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
      throw new AccountRefused(429, 'Too many wrong passcodes for this address today: try again tomorrow, or use your passkey');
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
    // A passkey added by mail only where its person, or the server's admins, chose that (0702).
    const kept = purpose === 'sign-in' ? (await this.load())[email] : undefined;
    const notByMail = !!kept && !this.byMail(kept);
    // By invitation alone (0642): an address not invited is mailed so, and answered as any other.
    const uninvited = purpose === 'make' && !!this.o.byInvitation && !(await this.invitationFor(email));
    if (!this.mayMail(email)) throw new AccountRefused(429, 'A passcode was sent to this address a moment ago: look for it, or wait a minute');
    const id = token();
    const made = this.now();
    if (uninvited) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `Accounts on ${this.o.name} are by invitation`,
        `Someone, perhaps you, asked to make an account on ${this.o.name} with this address. Its accounts are made only by people its owner invites: ask whoever runs ${this.o.name} to invite you, and use the link in the invitation.\n\nIf it was not you, you need do nothing.`);
    } else if (notByMail) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `Your account on ${this.o.name}`,
        `Someone, perhaps you, asked for a passcode to add a passkey to your account on ${this.o.name}. Your account adds passkeys only from a device of yours: in Kuraa, Settings › You › Add a passkey…, on a device signed in to it. No passcode was sent.\n\nLost every device and passkey? Your recovery key takes your identity back.\n\nIf it was not you, you need do nothing: nothing has changed.`);
    } else if (purpose === 'address' && account) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `You have an account on ${this.o.name}`,
        `Someone, perhaps you, asked to give an account on ${this.o.name} this address. It has an account of its own there already, so it cannot be given to another.\n\nIf it was not you, you need do nothing: nothing has changed.`);
    } else {
      const code = sixDigits();
      keepAtMost(this.passcodes, id, { email, purpose, hash: sha256(code), made, tries: 0 });
      await this.send(email, `${shownCode(code)} is your passcode for ${this.o.name}`,
        `Your passcode for ${this.o.name} is:\n\n    ${shownCode(code)}\n\nType it where you asked for it. It works for ten minutes. If you did not ask for it, you need do nothing: nothing happens without it. No one from Kuraa will ever ask you for it.`);
    }
    return { id, expires: made + PASSCODE_MS };
  }

  /**
   * A passcode typed: a proof that the address is theirs, and whether it has an account (to sign in to, a passkey made)
   * or none (to make one): said only now, to whoever has shown they read its mail.
   */
  async confirm(id: unknown, code: unknown): Promise<{ proof: string; expires: number; account: boolean }> {
    const p = typeof id === 'string' ? this.passcodes.get(id) : undefined;
    if (!p || this.now() - p.made > PASSCODE_MS) throw new AccountRefused(404, 'This passcode is no longer waiting: ask for a new one');
    this.notLockedOut(p.email);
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
    const now = this.now();
    if (!keepCounting(this.wrong, p.email, [...this.wrongToday(p.email), now], (ts) => ts.every((t) => now - t >= DAY_MS))) throw new AccountRefused(429, BUSY);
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

  /** A passkey kept for an account, the one used longest ago let go of past the most kept. */
  private keepPasskey(account: Account, passkey: AccountPasskey): void {
    const kept = (account.passkeys ?? []).filter((p) => p.id !== passkey.id);
    kept.push(passkey);
    kept.sort((a, b) => (b.lastUsed ?? b.created) - (a.lastUsed ?? a.created));
    account.passkeys = kept.slice(0, PASSKEYS_MOST);
  }

  /**
   * A passkey made for an account by its address proved (a passkey lost, a browser new to it, or an account kept before
   * passkeys): kept, and the address mailed so.
   */
  async addPasskey(proof: unknown, passkey: Passkey): Promise<Account> {
    const byDevice = this.proofSays(proof)?.purpose === 'passkey';
    const email = this.useProof(proof, byDevice ? 'passkey' : 'sign-in');
    const account = (await this.load())[email];
    if (!account) throw new AccountRefused(404, 'There is no account at this address: make one');
    if (!byDevice && !this.byMail(account)) throw new AccountRefused(403, 'Your account adds passkeys only from a device of yours: in Kuraa, Settings › You › Add a passkey…');
    this.keepPasskey(account, byDevice ? passkey : { ...passkey, byEmail: true });
    account.changed = this.now();
    await this.save();
    this.o.log?.(`accounts: a passkey made for an account, ${byDevice ? 'from a device of its person’s' : 'by a passcode'}`);
    await this.tell(email, `A passkey was made for your account on ${this.o.name}`, byDevice
      ? `A passkey was made for your account on ${this.o.name} (${passkey.label}), from a device of yours. It signs in to your account from now on.\n\nIf it was not you, remove it (Settings › You), and the device that asked for it.`
      : `A passkey was made for your account on ${this.o.name} (${passkey.label}), by a passcode sent to this address. It signs in to your account from now on.\n\nIf it was not you, someone can read your mail: change your email password, and tell whoever runs ${this.o.name}.`);
    return account;
  }

  /**
   * Whether a passcode mailed to an account's address may add it a passkey (0702): where its person chose that, or the
   * server's admins did for every account; and for an account with no passkey at all, which nothing else reaches.
   */
  private byMail(account: Account): boolean {
    return !!this.o.emailPasskeys || account.emailPasskeys === true || !account.passkeys?.length;
  }

  /** An account's passkeys, and how passkeys may be added, for a device of its person's (0702), signed for that. */
  async passkeysFor(body: Record<string, unknown>): Promise<{ passkeys: { id: string; label: string; created: number; lastUsed: number | null; byEmail: boolean }[]; emailPasskeys: { mine: boolean; server: boolean } }> {
    const account = await this.deviceAsking(body, 'passkeys');
    return {
      passkeys: (account.passkeys ?? []).map((p) => ({ id: p.id, label: p.label, created: p.created, lastUsed: p.lastUsed, byEmail: p.byEmail === true })),
      emailPasskeys: { mine: account.emailPasskeys === true, server: !!this.o.emailPasskeys },
    };
  }

  /**
   * A link to add a passkey to an account with, for a device of its person's that asked (0702: a passkey added only from
   * a session a passkey or a device of theirs began, or by mail where they chose it): good once, for as long as a proof.
   */
  async passkeyLink(body: Record<string, unknown>): Promise<{ url: string; expires: number }> {
    const account = await this.deviceAsking(body, 'passkey-link');
    const proof = token();
    const made = this.now();
    keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: account.email, made, purpose: 'passkey' });
    return { url: `${this.o.origin}/auth/app#passkey=${proof}`, expires: made + PROOF_MS };
  }

  /** An account made on the server's page, by an address proved, a name and a passkey: a new identity, made and kept here. */
  async create(body: { proof?: unknown; name?: unknown; recovery?: unknown; backup?: unknown }, passkey: Passkey): Promise<Account> {
    const name = nameOf(body.name);
    // The recovery key made in its person's browser (0702, principle 1): only its public half comes here, committed to
    // in the inception, so the server never had it. Never made here: always its person's, kept outside Kuraa (the owner).
    const given = typeof body.recovery === 'string' && HEX64.test(body.recovery) ? body.recovery : null;
    if (body.recovery === undefined) throw new AccountRefused(400, 'Your recovery key is made on this page, in your browser, and this page made none: reload it (or update Kuraa) and start again');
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
      email, person: resolveIdentity(events)!.id, name, events, key: key.secretKey.toString('hex'), recovery: null,
      passkeys: [passkey], devices: [], made: now, changed: now,
    };
    accounts[email] = account;
    await this.save();
    this.o.log?.('accounts: an account made, with an identity made here');
    await this.tell(email, `Your account on ${this.o.name}`,
      `An account on ${this.o.name} was made with this address, and your Kuraa identity with it. ${this.o.name} keeps your identity: sign in with your passkey on any device (in Kuraa, Settings › You › Sign in with a server account…).\n\nWhoever runs ${this.o.name} could act as you. You can move your identity to a device of your own at any time (Settings › You).\n\nIf it was not you, tell whoever runs ${this.o.name}.`);
    return account;
  }

  // --- Asks: an app's request, approved on the page (0643) -------------------

  /**
   * An app asks for something its person approves on this server's page: what for, the device (as it names itself),
   * the identity (where it knows it), and the hash of a secret it keeps. The page's address to open, with the ask's id.
   */
  ask(body: { for?: unknown; device?: unknown; person?: unknown; hash?: unknown; act?: unknown }): { id: string; url: string; expires: number } {
    const kind = ASK_FOR.find((f) => f === body.for);
    if (!kind) throw new AccountRefused(400, 'Not something to ask for');
    const act = kind === 'act' ? actOf(body.act) : null;
    if (kind === 'act' && !act) throw new AccountRefused(400, 'Not an act this server signs for your identity: removing a device, adding one, or a new name');
    if (typeof body.hash !== 'string' || !HEX64.test(body.hash)) throw new AccountRefused(400, 'No secret to keep the approval to this device');
    const person = typeof body.person === 'string' && HEX64.test(body.person) ? body.person : null;
    if (FOR_SOMEONE.includes(kind) && !person) throw new AccountRefused(400, 'Whose identity this is for');
    const device = typeof body.device === 'string' && body.device.trim() ? body.device.trim().slice(0, 200) : 'A device';
    const id = token();
    const made = this.now();
    keepAtMost(this.asks, id, { for: kind, device, person, hash: body.hash, made, tries: 0, ...(act ? { act } : {}) });
    return { id, url: `${this.o.origin.replace(/\/$/, '')}/auth/app#ask=${id}`, expires: made + ASK_MS };
  }

  private waiting(id: unknown): AppAsk {
    const a = typeof id === 'string' ? this.asks.get(id) : undefined;
    if (!a || this.now() - a.made > ASK_MS) throw new AccountRefused(404, 'Kuraa is no longer waiting for this: start again there');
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
    return { for: a.for, device: a.device, expires: a.made + ASK_MS, ...(a.act ? { act: a.act } : {}) };
  }

  /** An ask approved by an account's passkey, used on the page: the code to give back to the app (six digits). */
  async approve(id: unknown, account: Account): Promise<Approved> {
    const a = this.waiting(id);
    if (a.approved) throw new AccountRefused(409, 'Approved already: go back to Kuraa');
    if (a.for === 'move-in') throw new AccountRefused(400, 'Moving an identity here is approved by its new address');
    if (a.person && a.person !== account.person) throw new AccountRefused(403, 'This passkey signs in to another account than the one Kuraa asks for');
    return this.approved(a, { email: account.email, person: account.person });
  }

  /**
   * An identity's move here approved on the page (0643): its new address proved, as to make an account, and the passkey
   * made there for it, kept with the account once the move is made.
   */
  async approveMoveIn(id: unknown, proof: unknown, passkey: Passkey): Promise<Approved> {
    const a = this.waiting(id);
    if (a.approved) throw new AccountRefused(409, 'Approved already: go back to Kuraa');
    if (a.for !== 'move-in') throw new AccountRefused(400, 'Not a move here');
    const email = this.useProof(proof, 'make');
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
    return this.approved(a, { email, person: null, passkey });
  }

  private approved(a: AppAsk, by: { email: string; person: string | null; passkey?: Passkey }): Approved {
    const code = sixDigits();
    a.approved = { ...by, code: sha256(code), ...(a.act ? { act: a.act } : {}) };
    this.o.log?.(`accounts: ${a.for} approved on the page for a device`);
    return { code, ...(a.person ? { person: a.person } : {}) };
  }

  /**
   * A grant, as the app gives it: its ask approved, for this, the code the page showed and the secret only that app
   * has; used up. Five wrong codes and the ask is let go of.
   */
  private grant(raw: unknown, want: AskFor): { email: string; person: string | null; passkey?: Passkey; act?: AccountAct } {
    const g = (raw && typeof raw === 'object' ? raw : {}) as Grant;
    const id = typeof g.ask === 'string' ? g.ask : '';
    const a = this.asks.get(id);
    if (!a || !a.approved || a.for !== want || this.now() - a.made > ASK_MS) throw new AccountRefused(401, 'This approval is no longer waiting: start again');
    if (typeof g.secret !== 'string' || g.secret.length > 200 || !sameHash(sha256(g.secret), Buffer.from(a.hash, 'hex'))) throw new AccountRefused(403, 'Not the device that asked');
    const typed = typeof g.code === 'string' ? g.code.replace(/\D/g, '') : '';
    if (typed.length !== CODE_DIGITS || !sameHash(sha256(typed), a.approved.code)) {
      if (++a.tries >= ASK_TRIES) this.asks.delete(id);
      throw new AccountRefused(400, 'That is not the code the page shows');
    }
    this.asks.delete(id);
    return a.approved;
  }

  /** The account a grant was approved by: found by its identity where an address changed since. */
  private async granted(raw: unknown, want: AskFor): Promise<Account> {
    const g = this.grant(raw, want);
    const accounts = await this.load();
    const account = (g.person ? await this.ofPerson(g.person) : undefined) ?? accounts[g.email];
    if (!account) throw new AccountRefused(404, 'There is no account here for this now');
    return account;
  }

  // --- What a grant lets a device do -----------------------------------------

  /** The identity's vouch for a device's key, as the holder gives it (0454), and the device kept among the account's. */
  private vouch(account: Account, device: DeviceSaid): Vouched {
    const secret = Buffer.from(account.key, 'hex');
    // As a device, naming its box key (0702), where it said one, or said it before.
    const kept = account.devices.find((d) => d.key === device.signing);
    const box = device.box ?? kept?.box;
    const proof = crypto.sign(vouchMessage(device.signing, account.person, account.name, false, box), secret).toString('hex');
    if (!kept) account.devices.push({ key: device.signing, name: device.name, added: this.now(), ...(box ? { box } : {}) });
    else if (box) kept.box = box;
    return { id: account.person, name: account.name, personKey: secret.subarray(32).toString('hex'), events: account.events, proof, ...(box ? { box } : {}) };
  }

  /** A device signed in, by a grant: its key vouched for by the identity held here, and the person's settings' workspace given. */
  async signIn(body: { grant?: unknown; device?: unknown }): Promise<SignedIn & { email: string }> {
    const device = deviceSaid(body.device);
    const account = await this.granted(body.grant, 'sign-in');
    const added = !account.devices.some((d) => d.key === device.signing);
    const vouched = this.vouch(account, device);
    account.changed = this.now();
    await this.save();
    if (added) {
      await this.tell(account.email, `${device.name} signed in to your account on ${this.o.name}`,
        `${device.name} signed in to your account on ${this.o.name}, with your passkey, and is one of your devices now.\n\nIf it was not you, remove it from your devices (Settings › You), and tell whoever runs ${this.o.name}.`);
    }
    return { email: account.email, vouched, ...(account.you ? { you: account.you } : {}) };
  }

  /**
   * A browser signing in to this server with the account (0611; 0170's seat), its passkey checked by the web side: the
   * identity held here vouches for the seat's key, as the app does when it approves a browser's code, and for the
   * browser's own key for changes (`present`, 0174) where it made one. `seatFor` says the seat's key for the person.
   */
  async vouchSeat(account: Account, seatFor: (person: string) => Promise<{ key: string; box: string }>, present?: string): Promise<{ vouched: Vouched; you?: unknown; presentProof?: string }> {
    const { key: seat, box } = await seatFor(account.person);
    const secret = Buffer.from(account.key, 'hex');
    // As a device, naming the seat's box key (0702).
    const vouched: Vouched = { id: account.person, name: account.name, personKey: secret.subarray(32).toString('hex'), events: account.events, proof: crypto.sign(vouchMessage(seat, account.person, account.name, false, box), secret).toString('hex'), box };
    const presentProof = present && HEX64.test(present) ? crypto.sign(vouchMessage(present, account.person, account.name), secret).toString('hex') : undefined;
    await this.tell(account.email, `A browser signed in to your account on ${this.o.name}`,
      `A browser signed in to ${this.o.name} with your account, to your workspaces there.\n\nIf it was not you, remove the browser from your devices (Settings › You), and tell whoever runs ${this.o.name}.`);
    return { vouched, ...(account.you ? { you: account.you } : {}), ...(presentProof ? { presentProof } : {}) };
  }

  /**
   * An account's address changed, by a grant and a proof of the new address (a passcode for it): at once, both
   * addresses mailed. Its person's devices that knew it by the old one find it by their identity's id, and learn the
   * new address from the server's answer.
   */
  async changeEmail(body: { grant?: unknown; proof?: unknown }): Promise<{ email: string }> {
    const account = await this.granted(body.grant, 'email');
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
      `The address of your account on ${this.o.name} was changed to ${email}.\n\nIf it was not you, someone has your passkey or a device of yours: tell whoever runs ${this.o.name}.`);
    await this.tell(email, `Your account on ${this.o.name}`, `This is the address of your account on ${this.o.name} now.`);
    return { email };
  }

  /**
   * The person's settings' workspace, handed here by a device of theirs (signed with its key, which the identity here
   * vouched for), for devices that sign in after. Kept as last handed (0702, M11): its secret is made anew when a device
   * is removed as lost, and one kept once would give the devices after an old secret, which finds no one; a device
   * removed is no longer one of the account's, so it hands nothing.
   */
  async keepYou(body: { email?: unknown; you?: unknown; key?: unknown; sig?: unknown }): Promise<{ kept: boolean }> {
    const email = emailOf(body.email);
    const account = email ? (await this.load())[email] : undefined;
    const you = youOf(body.you);
    if (!account || !you || typeof body.key !== 'string' || !account.devices.some((d) => d.key === body.key)) throw new AccountRefused(403, 'Not a device of this account');
    if (typeof body.sig !== 'string' || !verifyHex(body.key, accountYouMessage(this.o.serverKey, account.email, JSON.stringify(body.you)), body.sig)) throw new AccountRefused(403, 'Not signed by that device');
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
    keepAtMost(this.movesIn, id, { email: g.email, passkey: g.passkey ?? null, key, made: this.now() });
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
    if (before) return { event: before };
    // One account for an identity, wherever its address.
    if (kept) throw new AccountRefused(409, 'Your identity is kept here already');
    const m = typeof body.id === 'string' ? this.movesIn.get(body.id) : undefined;
    if (!m || this.now() - m.made > MOVE_MS) throw new AccountRefused(404, 'This move took too long: start again');
    const device = deviceSaid(body.device);
    const pub = m.key.publicKey.toString('hex');
    if (!mv || mv.t !== 'mov' || mv.key !== pub || typeof mv.sig !== 'string') throw new AccountRefused(400, 'Not a move to the key made here');
    const { sig, ...unsigned } = mv;
    void sig;
    const event = readEvent({ ...mv, keySig: crypto.sign(moveText(unsigned as UnsignedMove), m.key.secretKey).toString('hex') });
    const after = event && resolveIdentity([...state.events, event]);
    if (!event || !after || after.disputed || after.current !== pub) throw new AccountRefused(400, 'That move does not follow your identity’s log');
    const accounts = await this.load();
    if (await this.taken(m.email)) throw new AccountRefused(409, 'This address has an account here already');
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 200) : 'You';
    const now = this.now();
    const keep = event.t === 'mov' ? event.keep : [];
    const you = youOf(body.you);
    accounts[m.email] = {
      email: m.email, person: state.id, name, events: after.events, key: m.key.secretKey.toString('hex'), recovery: null,
      ...(m.passkey ? { passkeys: [m.passkey] } : {}),
      devices: [...new Set([...keep, device.signing])].map((key) => ({ key, name: key === device.signing ? device.name : 'A device', added: now, ...(key === device.signing && device.box ? { box: device.box } : {}) })),
      ...(you ? { you } : {}), made: now, changed: now,
    };
    await this.save();
    this.movesIn.delete(body.id as string);
    this.o.log?.('accounts: an account made, with an identity moved here');
    await this.tell(m.email, `Your identity is kept on ${this.o.name}`,
      `Your Kuraa identity was moved to ${this.o.name}, from ${device.name}. Sign in with your passkey on any device.\n\nWhoever runs ${this.o.name} could act as you; your recovery key, which stays yours, takes your identity back. You can move it back to a device of your own at any time (Settings › You).`);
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
    const personKey = Buffer.from(account.key, 'hex').subarray(32).toString('hex');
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
  async act(body: { grant?: unknown; act?: unknown }): Promise<{ revoked?: { key: string; proof: string; by: string; lost?: true }; vouched?: Vouched }> {
    const g = this.grant(body.grant, 'act');
    const asked = actOf(body.act);
    if (!g.act || !asked || !sameAct(g.act, asked)) throw new AccountRefused(403, 'Not the act approved on the page');
    const accounts = await this.load();
    const account = (g.person ? await this.ofPerson(g.person) : undefined) ?? accounts[g.email];
    if (!account) throw new AccountRefused(404, 'There is no account here for this now');
    const secret = Buffer.from(account.key, 'hex');
    const by = secret.subarray(32).toString('hex');
    const act = g.act;
    let out: Awaited<ReturnType<Accounts['act']>>;
    if (act.kind === 'revoke') {
      account.devices = account.devices.filter((d) => d.key !== act.key);
      out = { revoked: { key: act.key, proof: crypto.sign(revokeKeyMessage(act.key), secret).toString('hex'), by, ...(act.lost ? { lost: true as const } : {}) } };
    } else if (act.kind === 'vouch') {
      out = { vouched: this.vouch(account, { signing: act.key, name: act.name, ...(act.box ? { box: act.box } : {}) }) };
    } else if (act.kind === 'name') {
      account.name = act.name;
      const device = account.devices.find((d) => d.key === act.key);
      out = { vouched: this.vouch(account, { signing: act.key, name: device?.name ?? 'A device', ...(act.box ? { box: act.box } : {}) }) };
    } else if (act.kind === 'passkey-remove') {
      const left = (account.passkeys ?? []).filter((p) => p.id !== act.id);
      if (left.length === account.passkeys?.length) throw new AccountRefused(404, 'That passkey is not one of your account’s');
      if (!left.length) throw new AccountRefused(409, 'Your only passkey: add another before you remove this one');
      account.passkeys = left;
      out = {};
    } else {
      account.emailPasskeys = act.on;
      out = {};
    }
    account.changed = this.now();
    await this.save();
    this.o.log?.(`accounts: an act signed for a device of its person's (${act.kind})`);
    return out;
  }

  /**
   * A move back to a device of its person's begun, by a grant (0702: no key leaves the server): the device names the key
   * it made to keep the identity (`to`), the next recovery key it made (`next`, its public half: where the server made
   * the identity and keeps its recovery key, the server rotates to it, so the recovery key is the person's from then
   * on), and the keys to keep as theirs (M8: those the device knows to be theirs, not a list the server gives). The
   * server's half of the move to `to`, signed here, and the log it goes on from: the device signs it too.
   */
  async moveOutStart(body: { grant?: unknown; to?: unknown; next?: unknown; backup?: unknown; keep?: unknown }): Promise<{ id: string; events: KeyEvent[]; move: UnsignedMove & { sig: string }; email: string }> {
    const to = typeof body.to === 'string' && HEX64.test(body.to) ? body.to : null;
    const next = typeof body.next === 'string' && HEX64.test(body.next) ? body.next : null;
    // The next recovery key's backup key (0702, 0073), derived on the device, named in the rotation.
    const backup = typeof body.backup === 'string' && HEX64.test(body.backup) ? body.backup : undefined;
    const keep = Array.isArray(body.keep) ? [...new Set(body.keep.filter((k): k is string => typeof k === 'string' && HEX64.test(k)))].slice(0, 1000) : null;
    if (!to || !next || !keep) throw new AccountRefused(400, 'The keys the device made, and those to keep');
    const account = await this.granted(body.grant, 'move-out');
    const pair = (hex: string) => ({ secretKey: Buffer.from(hex, 'hex'), publicKey: Buffer.from(hex, 'hex').subarray(32) });
    let events = account.events;
    let from = pair(account.key);
    if (account.recovery) {
      const recovery = pair(account.recovery);
      events = [...events, rotate(events, recovery, { publicKey: Buffer.from(next, 'hex') }, keep, Date.now(), backup)];
      from = recovery;
    }
    const unsigned = moveBody(events, from.publicKey.toString('hex'), to, keep);
    const id = token();
    keepAtMost(this.movesOut, sha256(id).toString('hex'), { email: account.email, made: this.now() });
    return { id, events, move: { ...unsigned, sig: crypto.sign(moveText(unsigned), from.secretKey).toString('hex') }, email: account.email };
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
    const held = [account.key, ...(account.recovery ? [account.recovery] : [])].map((k) => Buffer.from(k, 'hex').subarray(32).toString('hex'));
    // Judged as one log with the account's, never by its length (0702, M4): it goes on from it, to a key not kept here.
    const kept = new Set(account.events.map((e) => e.sig));
    const goesOn = !!after && account.events.every((e) => after.events.some((f) => f.sig === e.sig)) && after.events.some((e) => !kept.has(e.sig));
    if (!after || after.disputed || !goesOn || held.includes(after.current)) throw new AccountRefused(400, 'That does not move your identity from the keys kept here');
    this.movesOut.delete(key);
    delete accounts[account.email];
    await this.save();
    this.o.log?.('accounts: an identity moved to its person’s device, its account deleted');
    await this.tell(account.email, `Your identity left ${this.o.name}`,
      `Your Kuraa identity was moved from ${this.o.name} to a device of yours, and your account there deleted. Nothing ${this.o.name} kept can act as you now.`);
  }

  /**
   * An account deleted on the identity's log that recovers it from every key kept here (0611): its person rotated it with
   * their recovery key, on a device of theirs. No passkey: an account whose keys act as no one is no one's secret, and
   * its log is signed through by the identity's own keys.
   *
   * Only a rotation, judged with the log kept here (0702, H4): a move needs only the identity's key now, which the
   * server lends (`lend`), so whoever was lent it could otherwise delete the account, and with it the recovery key kept
   * here, the identity's only way back. A rotation needs the recovery key, which is the person's, or this server's.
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
    const held = [account.key, ...(account.recovery ? [account.recovery] : [])].map((k) => Buffer.from(k, 'hex').subarray(32).toString('hex'));
    // Not recovered from it: answered as where no account is kept, so this says nothing of which are (0702, low).
    if (!after || after.disputed || !rotated || held.includes(after.current)) return { removed: false };
    delete accounts[account.email];
    await this.save();
    this.o.log?.('accounts: an account deleted, its identity recovered from it');
    await this.tell(account.email, `Your account on ${this.o.name} was deleted`,
      `Your Kuraa identity was recovered on a device of yours, with your recovery key, so nothing ${this.o.name} kept can act as you now. Your account there was deleted.\n\nIf it was not you, someone has your recovery key: recover your identity again with it, and keep it safer.`);
    return { removed: true };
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
      `${invitation.by.name} invited you to ${this.o.name}, a Kuraa server, which will keep your Kuraa identity: you sign in with a passkey on any device.${waiting}\n\n1. Open this link, and make your account with a passkey:\n\n    ${link}\n\n2. Get Kuraa, if it is not on your computer yet: https://github.com/theopen-institute/kuraa/releases/latest\n\n3. Open the link again, and choose Open Kuraa: you sign in there with your passkey. (Or, in Kuraa: Settings › You › Sign in with a server account…, with ${this.o.origin}.)\n\nThe invitation works until ${until}. If you did not expect it, you need do nothing.`);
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
      throw new AccountRefused(404, 'This invitation no longer works: ask whoever invited you to send it again');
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

  /** Passcodes, proofs, asks, moves and counts gone stale. */
  forget(): void {
    const now = this.now();
    for (const [k, p] of this.passcodes) if (now - p.made > PASSCODE_MS) this.passcodes.delete(k);
    for (const [k, p] of this.proofs) if (now - p.made > PROOF_MS) this.proofs.delete(k);
    for (const [k, a] of this.asks) if (now - a.made > ASK_MS) this.asks.delete(k);
    for (const [k, m] of this.movesIn) if (now - m.made > MOVE_MS) this.movesIn.delete(k);
    for (const [k, m] of this.movesOut) if (now - m.made > MOVE_MS) this.movesOut.delete(k);
    for (const [k, m] of this.mailed) if (!m.length || now - m[m.length - 1]! > 60 * 60_000) this.mailed.delete(k);
  }
}
