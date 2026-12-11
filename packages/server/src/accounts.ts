// Accounts a server keeps (docs/decisions/0611-server-held-identities.md): identities in server control, beside those
// in their people's control. The server holds the identity's key (0454: the one place that holds it), and an email
// address and a password let a device in:
//
// - Made here: the address proved by a passcode mailed to it (eight digits, ten minutes, five tries), then a name and a
//   password; the identity is made here, its key and its recovery key kept here, and the device making it vouched for.
// - Signing in on another device: the address and the password; the server vouches for the device's own signing key,
//   as the device holding an identity does when its words are typed (0454: Add a device…), and hands it the person's
//   settings' workspace, as the first device of theirs handed it here.
// - A password forgotten: a passcode to the address, and a new password, at once. Whoever runs the server, or reads the
//   address's mail, can act as its person: the trust this way of keeping an identity asks for, said where it is chosen.
// - Moved here from a person's own device (Move…): the device holding it moves it to a key made here (0454's move);
//   its recovery key stays the person's, so they can always take it back.
// - Moved back to a device of theirs: the server gives the key it holds (and the recovery key, where it made the
//   identity), and the device moves the identity to a key of its own (after a rotation to a recovery key of its own,
//   where the server had theirs), so nothing the server keeps is worth anything after; then the account is deleted.
//
// - Invited by the server's owner (0639): an address and a name, mailed a link that opens the app with them filled in;
//   the invitation proves the address, as a passcode does, so its person chooses only a password (or a vault). Where
//   the server makes accounts by invitation alone, a passcode to make one is mailed only to an address invited.
//
// The answers say nothing of whether an address has an account: making one where one is, or resetting where none is,
// is mailed to the address instead; a wrong password and an address with none are answered alike, and as slowly.
// Passwords are kept by scrypt (as 0432 chose for published pages), and tries at an address limited.
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { accountGoneMessage, accountYouMessage, incept, moveText, readEvent, resolveIdentity, verifyHex, vouchMessage, writePrivate, type KeyEvent, type UnsignedMove, type Vouched } from '@kuraa-writer/host';
import type { Mailer } from './mail.js';
import { Vaults } from './vaults.js';

/** How long a passcode works, and how many tries it takes; how long the proof it gives may be used. */
export const PASSCODE_MS = 10 * 60_000;
export const PASSCODE_TRIES = 5;
export const PROOF_MS = 30 * 60_000;
/** How long between a move's two steps (in, or out). */
export const MOVE_MS = 5 * 60_000;
/** Wrong passwords at an address before it waits; the first wait, doubled at each more; the longest. */
export const FREE_TRIES = 5;
const FIRST_WAIT_MS = 60_000;
const MOST_WAIT_MS = 24 * 60 * 60_000;
/** Mail to one address: one a minute, ten an hour. */
const MAIL_GAP_MS = 60_000;
const MAIL_AN_HOUR = 10;
/** The most passcodes, proofs, moves and addresses counted at once: past it, the oldest let go of. */
const MOST = 10_000;
/** The shortest password taken, and the longest. */
export const PASSWORD_LEAST = 10;
export const PASSWORD_MOST = 1024;
/** scrypt as kept: 2^15 rounds of 8 (32 MiB, about a tenth of a second), as OWASP gives for it. */
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } satisfies ScryptOptions;
const LOG_MOST = 200;
const YOU_MOST = 64 * 1024;
export const HEX64 = /^[0-9a-f]{64}$/;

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
}

/** An account, as kept: readable only by whoever runs the server, as its own keys are. */
export interface Account {
  email: string;
  /** The identity: its ID, its name, its log, and its key's secret half (hex). */
  person: string;
  name: string;
  events: KeyEvent[];
  key: string;
  /** Its recovery key's secret half, where the identity was made here; none where it came from its person's device. */
  recovery: string | null;
  /** The password, as scrypt keeps it: `scrypt$N$r$p$salt$hash`. */
  password: string;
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
  made: number;
}

/** An invitation to make an account (0639), as kept: its token's hash alone, so whoever reads the file cannot use it. */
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
}

/** What a device signing in is given: the identity's vouch for its key, and the settings' workspace, where there is one. */
export interface SignedIn {
  vouched: Vouched;
  you?: unknown;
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
  /** Accounts made only by those its owner invited (0639: `--accounts-by-invitation`, or set from the app). */
  byInvitation?: boolean;
  /** Where vaults are kept (0620; default `vaults.json` beside `file`). */
  vaultFile?: string;
  log?: (m: string) => void;
  now?: () => number;
}

export type Purpose = 'make' | 'reset';

interface Passcode {
  email: string;
  purpose: Purpose;
  /** The passcode's hash; none where it is no use (an account to make where one is, to reset where none is). */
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

export const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest();
export const token = () => randomBytes(24).toString('base64url');
const scrypt = (password: string, salt: Buffer, o: ScryptOptions = SCRYPT) =>
  new Promise<Buffer>((done, fail) => scryptCb(password.normalize('NFC'), salt, 32, o, (e, key) => (e ? fail(e) : done(key))));

/** A password as kept (`scrypt$N$r$p$salt$hash`). */
async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64url')}$${(await scrypt(password, salt)).toString('base64url')}`;
}

/** Whether `password` is the one kept as `kept`. */
async function passwordIs(kept: string, password: string): Promise<boolean> {
  const [kind, n, r, p, salt, hash] = kept.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const o = { N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem };
  const want = Buffer.from(hash, 'base64url');
  const got = await scrypt(password, Buffer.from(salt, 'base64url'), o);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** What a wrong password is checked against where an address has no account: as slow as a real one. */
const NO_ACCOUNT = `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${randomBytes(16).toString('base64url')}$${randomBytes(32).toString('base64url')}`;

/** An email address as an account is named by: trimmed, lower-cased; null for anything that is not one. */
export function emailOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().normalize('NFC').toLowerCase();
  if (e.length > 254) return null;
  // ASCII domains (an international one as its xn-- form), a local part without spaces, controls or what mail quotes.
  return /^[^\s@\x00-\x1f\x7f<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(e) ? e : null;
}

const domainOf = (email: string) => email.slice(email.lastIndexOf('@') + 1);

/** A new password, checked: long enough, and a string. */
export function newPassword(v: unknown): string {
  if (typeof v !== 'string' || v.length > PASSWORD_MOST) throw new AccountRefused(400, 'Not a password');
  if ([...v].length < PASSWORD_LEAST) throw new AccountRefused(400, `A password of at least ${PASSWORD_LEAST} characters: a few words is easiest`);
  return v;
}

export function deviceSaid(v: unknown): DeviceSaid {
  const d = v as Partial<DeviceSaid> | null;
  if (!d || typeof d.signing !== 'string' || !HEX64.test(d.signing)) throw new AccountRefused(400, 'Not a device’s key');
  return { signing: d.signing, name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 200) : 'A device' };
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

export class Accounts {
  private kept: Promise<{ accounts: Record<string, Account>; invitations: Record<string, Invitation> }> | null = null;
  private readonly passcodes = new Map<string, Passcode>();
  /** Proofs and moves by their token's hash (hex): what the server keeps of them is no use to whoever reads it. */
  private readonly proofs = new Map<string, { email: string; made: number; purpose: Purpose }>();
  private readonly movesIn = new Map<string, { email: string; password: string; key: { publicKey: Buffer; secretKey: Buffer }; made: number }>();
  private readonly movesOut = new Map<string, { email: string; made: number }>();
  /** Wrong passwords at each address since it was last right, and until when it waits. */
  private readonly wrong = new Map<string, { n: number; until: number; last: number }>();
  /** When each address was last mailed, this hour. */
  private readonly mailed = new Map<string, number[]>();
  private readonly domains: string[] | null;
  /** Vaults the server keeps and cannot open (0620): the third way to keep an identity, beside accounts. */
  readonly vaults: Vaults;

  constructor(private readonly o: AccountsOptions) {
    this.domains = o.domains?.length ? o.domains.map((d) => d.trim().toLowerCase().replace(/^@/, '')) : null;
    this.vaults = new Vaults(this, { file: o.vaultFile ?? join(dirname(o.file), 'vaults.json'), name: o.name, serverKey: o.serverKey, ...(o.log ? { log: o.log } : {}), ...(o.now ? { now: o.now } : {}) });
  }

  now(): number {
    return this.o.now?.() ?? Date.now();
  }

  /** The accounts and the invitations (0639), as kept in one file. */
  private both(): Promise<{ accounts: Record<string, Account>; invitations: Record<string, Invitation> }> {
    this.kept ??= (async () => {
      try {
        const v = JSON.parse(await readFile(this.o.file, 'utf8')) as { accounts?: Record<string, Account>; invitations?: Record<string, Invitation> };
        return { accounts: v.accounts ?? {}, invitations: v.invitations ?? {} };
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
    const { accounts, invitations } = await this.both();
    await writePrivate(this.o.file, JSON.stringify(Object.keys(invitations).length ? { accounts, invitations } : { accounts }));
  }

  /** What the server tells the app of its accounts (in `/auth/api/info`). */
  get offered(): { domains: string[] | null; passwordLeast: number; vaults: true; byInvitation: boolean } {
    return { domains: this.domains, passwordLeast: PASSWORD_LEAST, vaults: true, byInvitation: !!this.o.byInvitation };
  }

  /** Whether an address is taken: by an account, or by a vault (0620). One address, one way of keeping an identity. */
  async taken(email: string): Promise<boolean> {
    return !!(await this.load())[email] || (await this.vaults.at(email));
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

  /** Mail that tells of something done: not sent is said in the log, and refuses nothing. */
  tell(to: string, subject: string, body: string): Promise<void> {
    return this.send(to, subject, body).catch(() => undefined);
  }

  /** Whether an address may be mailed now (a minute since the last, ten an hour); counted if so. */
  private mayMail(email: string): boolean {
    const now = this.now();
    const sent = (this.mailed.get(email) ?? []).filter((t) => now - t < 60 * 60_000);
    if (sent.length >= MAIL_AN_HOUR || (sent.length && now - sent[sent.length - 1]! < MAIL_GAP_MS)) return false;
    keepAtMost(this.mailed, email, [...sent, now]);
    return true;
  }

  /**
   * A passcode mailed to an address, to make an account with (or move an identity into one), or to reset its password:
   * the id it is confirmed by. Where there is one already (to make), or none (to reset), the address is mailed so, and
   * no passcode works: the answer is the same.
   */
  async passcode(raw: unknown, purpose: Purpose = 'make'): Promise<{ id: string; expires: number }> {
    const email = this.allowed(raw);
    // To make one, any account or vault takes the address (0620); to reset, only an account can be.
    const account = purpose === 'make' ? await this.taken(email) : !!(await this.load())[email];
    const vault = purpose === 'reset' && !account && (await this.vaults.at(email));
    // By invitation alone (0639): an address not invited is mailed so, and answered as any other.
    const uninvited = purpose === 'make' && !account && !!this.o.byInvitation && !(await this.invitationFor(email));
    if (!this.mayMail(email)) throw new AccountRefused(429, 'A passcode was sent to this address a moment ago: look for it, or wait a minute');
    const id = token();
    const made = this.now();
    if (uninvited) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await this.send(email, `Accounts on ${this.o.name} are by invitation`,
        `Someone, perhaps you, asked to make an account on ${this.o.name} with this address. Its accounts are made only by people its owner invites: ask whoever runs ${this.o.name} to invite you, and use the link in the invitation.\n\nIf it was not you, you need do nothing.`);
    } else if (purpose === 'make' ? account : !account) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await (vault
        ? this.send(email, `Your vault on ${this.o.name} cannot be reset`,
          `Someone, perhaps you, asked to reset the password of your account on ${this.o.name}. Your Kuraa identity is in a vault there that ${this.o.name} cannot open, so its password cannot be reset: nothing here can open it without it.\n\nIf you have forgotten it, take your identity back with your recovery key (Settings › You on a device of yours); the vault is deleted then.\n\nIf it was not you, you need do nothing: nothing has changed.`)
        : purpose === 'make'
        ? this.send(email, `You have an account on ${this.o.name}`,
          `Someone, perhaps you, asked to make an account on ${this.o.name} with this address. There is one already: sign in with your password, or reset it if you have forgotten it.\n\nIf it was not you, you need do nothing: nothing has changed.`)
        : this.send(email, `No account on ${this.o.name}`,
          `Someone, perhaps you, asked to reset the password of an account on ${this.o.name} with this address. There is none: you can make one.\n\nIf it was not you, you need do nothing.`));
    } else {
      const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
      keepAtMost(this.passcodes, id, { email, purpose, hash: sha256(code), made, tries: 0 });
      // A link that opens Kuraa with the passcode filled in (0639), beside the passcode to type.
      const link = this.pageLink('passcode', { email, id, code, for: purpose });
      await this.send(email, `${code} is your passcode for ${this.o.name}`,
        `Your passcode ${purpose === 'make' ? 'to make an account' : 'to choose a new password'} on ${this.o.name} is:\n\n    ${code}\n\nType it in Kuraa, or open this link on the computer you asked from, to have it filled in:\n\n    ${link}\n\nIt works for ten minutes. If you did not ask for it, you need do nothing: nothing happens without it. No one from Kuraa will ever ask you for it.`);
    }
    return { id, expires: made + PASSCODE_MS };
  }

  /** A passcode typed: a proof that the address is theirs, for what the passcode was asked for. */
  async confirm(id: unknown, code: unknown): Promise<{ proof: string; expires: number }> {
    const p = typeof id === 'string' ? this.passcodes.get(id) : undefined;
    if (!p || this.now() - p.made > PASSCODE_MS) throw new AccountRefused(404, 'This passcode is no longer waiting: ask for a new one');
    p.tries++;
    const typed = typeof code === 'string' ? code.replace(/\D/g, '') : '';
    if (p.hash && typed.length === 8 && timingSafeEqual(sha256(typed), p.hash)) {
      this.passcodes.delete(id as string);
      const proof = token();
      const made = this.now();
      keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: p.email, made, purpose: p.purpose });
      return { proof, expires: made + PROOF_MS };
    }
    if (p.tries >= PASSCODE_TRIES) {
      this.passcodes.delete(id as string);
      throw new AccountRefused(400, 'Too many wrong passcodes: ask for a new one');
    }
    throw new AccountRefused(400, 'That passcode is not right');
  }

  /** The address a proof is for, used up; refused where it is not one for `purpose`, or has run out. */
  useProof(raw: unknown, purpose: Purpose): string {
    const key = typeof raw === 'string' ? sha256(raw).toString('hex') : '';
    const p = this.proofs.get(key);
    if (!p || p.purpose !== purpose || this.now() - p.made > PROOF_MS) throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
    this.proofs.delete(key);
    return p.email;
  }

  /** The account at an address whose password is `password`; refused alike for a wrong one and for no account. */
  private async signedIn(raw: unknown, password: unknown, person?: unknown, login?: unknown): Promise<Account> {
    const given = emailOf(raw);
    if (!given || typeof password !== 'string' || password.length > PASSWORD_MOST) throw new AccountRefused(400, 'That address and password do not match');
    // A device of the person's that knew the account by an address since changed: found by its identity's id, which it
    // knows, the password asked all the same; the wrong tries counted against the account's address, whichever was given.
    const accounts = await this.load();
    const account = accounts[given] ?? (typeof person === 'string' && HEX64.test(person) ? Object.values(accounts).find((a) => a.person === person) : undefined);
    const email = account?.email ?? given;
    // Where the device tried a vault at this address first (0620), as it does in signing in, the wrong password that
    // login counted is taken back: this try is counted once, here.
    if (this.vaults.counted(login, email)) this.uncount(email);
    this.mayTry(email);
    if (account && (await passwordIs(account.password, password))) {
      this.rightAt(email);
      return account;
    }
    if (!account) await passwordIs(NO_ACCOUNT, password);
    this.wrongAt(email);
    throw new AccountRefused(400, 'That address and password do not match');
  }

  /** Refused while an address waits, after too many wrong passwords (its accounts' and vaults' alike). */
  mayTry(email: string): void {
    const wait = Math.max(0, (this.wrong.get(email)?.until ?? 0) - this.now());
    if (wait) throw new AccountRefused(429, 'Too many wrong passwords at this address: wait, then try again', { retryAfter: Math.ceil(wait / 1000) });
  }

  /** A wrong password at an address counted: past FREE_TRIES, waits that double. */
  wrongAt(email: string): void {
    const n = (this.wrong.get(email)?.n ?? 0) + 1;
    keepAtMost(this.wrong, email, { n, last: this.now(), until: n >= FREE_TRIES ? this.now() + Math.min(MOST_WAIT_MS, FIRST_WAIT_MS * 2 ** (n - FREE_TRIES)) : 0 });
  }

  /** A wrong password counted at an address taken back (one counted for a login that turned out to be another try's). */
  private uncount(email: string): void {
    const n = (this.wrong.get(email)?.n ?? 0) - 1;
    if (n <= 0) return void this.wrong.delete(email);
    keepAtMost(this.wrong, email, { n, last: this.now(), until: n >= FREE_TRIES ? this.now() + Math.min(MOST_WAIT_MS, FIRST_WAIT_MS * 2 ** (n - FREE_TRIES)) : 0 });
  }

  /** A right password at an address: its wrong ones forgotten. */
  rightAt(email: string): void {
    this.wrong.delete(email);
  }

  /**
   * A browser signing in to this server with the account (0611; 0170's seat): the identity held here vouches for the
   * seat's key, as the app does when it approves a browser's code, and for the browser's own key for changes (`present`,
   * 0174) where it made one. `seatFor` says the seat's key for the person (refusing where no workspace here has them).
   */
  async vouchSeat(body: { email?: unknown; password?: unknown }, seatFor: (person: string) => Promise<string>, present?: string): Promise<{ vouched: Vouched; you?: unknown; presentProof?: string }> {
    const account = await this.signedIn(body.email, body.password);
    const seat = await seatFor(account.person);
    const secret = Buffer.from(account.key, 'hex');
    const vouched: Vouched = { id: account.person, name: account.name, personKey: secret.subarray(32).toString('hex'), events: account.events, proof: crypto.sign(vouchMessage(seat, account.person, account.name), secret).toString('hex') };
    const presentProof = present && HEX64.test(present) ? crypto.sign(vouchMessage(present, account.person, account.name), secret).toString('hex') : undefined;
    await this.tell(account.email, `A browser signed in to your account on ${this.o.name}`,
      `A browser signed in to ${this.o.name} with your address and password, to your workspaces there.\n\nIf it was not you, reset your password, and remove the browser from your devices (Settings › You).`);
    return { vouched, ...(account.you ? { you: account.you } : {}), ...(presentProof ? { presentProof } : {}) };
  }

  /**
   * An account's address changed, by its password and a proof of the new address (a passcode, as to make an account):
   * at once, both addresses mailed. Its person's devices that knew it by the old one find it by their identity's id, and
   * learn the new address from the server's answer.
   */
  async changeEmail(body: { email?: unknown; password?: unknown; person?: unknown; proof?: unknown }): Promise<{ email: string }> {
    const account = await this.signedIn(body.email, body.password, body.person);
    const email = this.useProof(body.proof, 'make');
    const accounts = await this.load();
    if (await this.taken(email)) throw new AccountRefused(409, 'That address has an account here already');
    const old = account.email;
    delete accounts[old];
    account.email = email;
    account.changed = this.now();
    accounts[email] = account;
    this.wrong.delete(old);
    await this.save();
    this.o.log?.('accounts: an account’s address changed');
    await this.tell(old, `Your account on ${this.o.name} has a new address`,
      `The address of your account on ${this.o.name} was changed to ${email}. Sign in with that address from now on.\n\nIf it was not you, someone has your password: tell whoever runs ${this.o.name}.`);
    await this.tell(email, `Your account on ${this.o.name}`, `This is the address of your account on ${this.o.name} now. Sign in with it and your password.`);
    return { email };
  }

  /** The identity's vouch for a device's key, as the holder gives it (0454), and the device kept among the account's. */
  private vouch(account: Account, device: DeviceSaid): Vouched {
    const secret = Buffer.from(account.key, 'hex');
    const proof = crypto.sign(vouchMessage(device.signing, account.person, account.name), secret).toString('hex');
    if (!account.devices.some((d) => d.key === device.signing)) account.devices.push({ key: device.signing, name: device.name, added: this.now() });
    return { id: account.person, name: account.name, personKey: secret.subarray(32).toString('hex'), events: account.events, proof };
  }

  /** An account made, by an address proved: a new identity, made and kept here, and the device making it vouched for. */
  async create(body: { proof?: unknown; password?: unknown; name?: unknown; device?: unknown }): Promise<SignedIn> {
    const password = newPassword(body.password);
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : '';
    if (!name) throw new AccountRefused(400, 'Your name, as others in your workspaces will see it');
    const device = deviceSaid(body.device);
    const email = this.useProof(body.proof, 'make');
    const accounts = await this.load();
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already: sign in');
    const key = crypto.keyPair();
    const recovery = crypto.keyPair();
    const events: KeyEvent[] = [incept(key, recovery)];
    const now = this.now();
    const account: Account = {
      email, person: resolveIdentity(events)!.id, name, events, key: key.secretKey.toString('hex'), recovery: recovery.secretKey.toString('hex'),
      password: await hashPassword(password), devices: [], made: now, changed: now,
    };
    const vouched = this.vouch(account, device);
    if (accounts[email]) throw new AccountRefused(409, 'This address has an account here already: sign in');
    accounts[email] = account;
    await this.save();
    this.o.log?.('accounts: an account made, with an identity made here');
    await this.tell(email, `Your account on ${this.o.name}`,
      `An account on ${this.o.name} was made with this address, and your Kuraa identity with it. ${this.o.name} keeps your identity: sign in with this address and your password on any device.\n\nWhoever runs ${this.o.name} could act as you. You can move your identity to a device of your own at any time (Settings › You).\n\nIf it was not you, tell whoever runs ${this.o.name}.`);
    return { vouched };
  }

  /** A device signed in: its key vouched for by the identity held here, and the person's settings' workspace given. */
  async signIn(body: { email?: unknown; password?: unknown; device?: unknown; login?: unknown }): Promise<SignedIn> {
    const device = deviceSaid(body.device);
    const account = await this.signedIn(body.email, body.password, undefined, body.login);
    const added = !account.devices.some((d) => d.key === device.signing);
    const vouched = this.vouch(account, device);
    account.changed = this.now();
    await this.save();
    if (added) {
      await this.tell(account.email, `${device.name} signed in to your account on ${this.o.name}`,
        `${device.name} signed in to your account on ${this.o.name} and is one of your devices now.\n\nIf it was not you, reset your password, and remove it from your devices (Settings › You).`);
    }
    return { vouched, ...(account.you ? { you: account.you } : {}) };
  }

  /** A password chosen anew, by an address proved for it: at once. */
  async reset(body: { proof?: unknown; password?: unknown }): Promise<void> {
    const password = newPassword(body.password);
    const email = this.useProof(body.proof, 'reset');
    const account = (await this.load())[email];
    if (!account) throw new AccountRefused(404, 'There is no account at this address: make one');
    account.password = await hashPassword(password);
    account.changed = this.now();
    this.wrong.delete(email);
    await this.save();
    this.o.log?.('accounts: a password reset');
    await this.tell(email, `Your password on ${this.o.name} was changed`,
      `The password of your account on ${this.o.name} was changed, by a passcode sent to this address.\n\nIf it was not you, someone can read your mail: change your email password, then reset this one again.`);
  }

  /**
   * The person's settings' workspace, handed here by a device of theirs (signed with its key, which the identity here
   * vouched for), for devices that sign in after; kept once, as the first device founds it.
   */
  async keepYou(body: { email?: unknown; you?: unknown; key?: unknown; sig?: unknown }): Promise<{ kept: boolean }> {
    const email = emailOf(body.email);
    const account = email ? (await this.load())[email] : undefined;
    const you = youOf(body.you);
    if (!account || !you || typeof body.key !== 'string' || !account.devices.some((d) => d.key === body.key)) throw new AccountRefused(403, 'Not a device of this account');
    if (typeof body.sig !== 'string' || !verifyHex(body.key, accountYouMessage(this.o.serverKey, account.email, JSON.stringify(body.you)), body.sig)) throw new AccountRefused(403, 'Not signed by that device');
    if (account.you) return { kept: false };
    account.you = you;
    await this.save();
    return { kept: true };
  }

  /**
   * A move here begun (0454's Move…, the server the new holder), by an address proved and the password to sign in with:
   * a key made here, for the device holding the identity to move it to.
   */
  async moveInStart(body: { proof?: unknown; password?: unknown }): Promise<{ id: string; key: string }> {
    const password = newPassword(body.password);
    const email = this.useProof(body.proof, 'make');
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
    const id = token();
    const key = crypto.keyPair();
    keepAtMost(this.movesIn, id, { email, password: await hashPassword(password), key, made: this.now() });
    return { id, key: key.publicKey.toString('hex') };
  }

  /**
   * A move here finished: the holder's move to the key made here (0454: moveOffer), signed here too, and the identity
   * kept, its devices those the move keeps; the move given back, for the device to let its key go.
   */
  async moveInFinish(body: { id?: unknown; offer?: unknown; name?: unknown; device?: unknown; you?: unknown }): Promise<{ event: KeyEvent }> {
    const m = typeof body.id === 'string' ? this.movesIn.get(body.id) : undefined;
    if (typeof body.id === 'string') this.movesIn.delete(body.id);
    if (!m || this.now() - m.made > MOVE_MS) throw new AccountRefused(404, 'This move took too long: start again');
    const device = deviceSaid(body.device);
    const offer = body.offer as { move?: Partial<UnsignedMove> & { sig?: unknown }; events?: unknown } | null;
    const events = logOf(offer?.events);
    const state = events && resolveIdentity(events);
    if (!events || !state || state.disputed) throw new AccountRefused(400, 'Not your identity’s log');
    const pub = m.key.publicKey.toString('hex');
    const mv = offer?.move;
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
      email: m.email, person: state.id, name, events: after.events, key: m.key.secretKey.toString('hex'), recovery: null, password: m.password,
      devices: [...new Set([...keep, device.signing])].map((key) => ({ key, name: key === device.signing ? device.name : 'A device', added: now })),
      ...(you ? { you } : {}), made: now, changed: now,
    };
    await this.save();
    this.o.log?.('accounts: an account made, with an identity moved here');
    await this.tell(m.email, `Your identity is kept on ${this.o.name}`,
      `Your Kuraa identity was moved to ${this.o.name}, from ${device.name}. Sign in with this address and your password on any device.\n\nWhoever runs ${this.o.name} could act as you; your recovery key, which stays yours, takes your identity back. You can move it back to a device of your own at any time (Settings › You).`);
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
   * The identity's key lent to a device of its person's, by the password, for one act that needs it (approving a
   * browser's sign-in, removing a device, saying a new name): held there for that request alone, as a line pasted is.
   */
  async lend(body: { email?: unknown; password?: unknown; person?: unknown }): Promise<{ key: string; email: string }> {
    const account = await this.signedIn(body.email, body.password, body.person);
    this.o.log?.('accounts: an identity’s key lent to a device of its person’s, for an act');
    return { key: account.key, email: account.email };
  }

  /**
   * A move back to a device of its person's begun, with the password: the key held here, and the recovery key where the
   * identity was made here, for the device to move the identity to keys of its own; and the devices to keep.
   */
  async moveOutStart(body: { email?: unknown; password?: unknown; person?: unknown }): Promise<{ id: string; events: KeyEvent[]; key: string; recovery: string | null; keep: string[] }> {
    const account = await this.signedIn(body.email, body.password, body.person);
    const id = token();
    keepAtMost(this.movesOut, sha256(id).toString('hex'), { email: account.email, made: this.now() });
    return { id, events: account.events, key: account.key, recovery: account.recovery, keep: account.devices.map((d) => d.key) };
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
    if (!after || after.disputed || after.events.length <= account.events.length || held.includes(after.current)) throw new AccountRefused(400, 'That does not move your identity from the keys kept here');
    this.movesOut.delete(key);
    delete accounts[account.email];
    await this.save();
    this.o.log?.('accounts: an identity moved to its person’s device, its account deleted');
    await this.tell(account.email, `Your identity left ${this.o.name}`,
      `Your Kuraa identity was moved from ${this.o.name} to a device of yours, and your account there deleted. Nothing ${this.o.name} kept can act as you now.`);
  }

  /**
   * An account deleted on the identity's log that moves it from every key kept here (0611): its person recovered it with
   * their recovery key, on a device of theirs. No password: an account whose keys act as no one is no one's secret, and
   * its log is signed through by the identity's own keys. Where the server made the identity it keeps the recovery key
   * too, so only a move its person made (Move… back) or the server itself could take it from here.
   */
  async remove(body: { email?: unknown; person?: unknown; events?: unknown }): Promise<{ removed: boolean }> {
    const accounts = await this.load();
    const email = emailOf(body.email);
    const account = (email ? accounts[email] : undefined) ?? Object.values(accounts).find((a) => a.person === body.person);
    if (!account) return { removed: false };
    const given = logOf(body.events);
    const after = given && resolveIdentity(given, account.person);
    const held = [account.key, ...(account.recovery ? [account.recovery] : [])].map((k) => Buffer.from(k, 'hex').subarray(32).toString('hex'));
    if (!after || after.disputed || after.events.length <= account.events.length || held.includes(after.current)) throw new AccountRefused(400, 'Your identity’s log does not move it from the keys kept here');
    delete accounts[account.email];
    await this.save();
    this.o.log?.('accounts: an account deleted, its identity recovered from it');
    await this.tell(account.email, `Your account on ${this.o.name} was deleted`,
      `Your Kuraa identity was recovered on a device of yours, with your recovery key, so nothing ${this.o.name} kept can act as you now. Your account there was deleted.\n\nIf it was not you, someone has your recovery key: recover your identity again with it, and keep it safer.`);
    return { removed: true };
  }

  /**
   * A link to this server's sign-in page that opens Kuraa with what it says filled in (0639): an invitation's or a
   * passcode's. What it carries is after `#`, never sent to the server as the page is asked for, nor in its logs.
   */
  pageLink(kind: 'invitation' | 'passcode', said: Record<string, string>): string {
    return `${this.o.origin.replace(/\/$/, '')}/auth/${kind}#${new URLSearchParams(said).toString()}`;
  }

  /** The invitation waiting for an address, where one is and still works. */
  private async invitationFor(email: string): Promise<Invitation | null> {
    const i = (await this.both()).invitations[email];
    return i && i.expires > this.now() ? i : null;
  }

  /**
   * Someone invited by the server's owner (0639): an address and their name, mailed a link that opens Kuraa with them
   * filled in. Refused for an address with an account (or a vault) already; one invited before is invited afresh.
   */
  async invite(given: { email?: unknown; name?: unknown }, by: { id: string; name: string }): Promise<InvitationShown> {
    const email = this.allowed(given.email);
    const name = typeof given.name === 'string' ? given.name.trim().slice(0, 200) : '';
    if (await this.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
    if (!this.mayMail(email)) throw new AccountRefused(429, 'This address was mailed a moment ago: wait a minute');
    const secret = token();
    const now = this.now();
    const invitation: Invitation = { email, name, by: { id: by.id, name: by.name.slice(0, 200) }, made: now, expires: now + INVITATION_MS, hash: sha256(secret).toString('hex') };
    const link = this.pageLink('invitation', { email, ...(name ? { name } : {}), invite: secret });
    const until = new Date(invitation.expires).toUTCString().replace(/ \d\d:\d\d:\d\d GMT$/, '');
    await this.send(email, `${invitation.by.name} invited you to ${this.o.name}`,
      `${invitation.by.name} invited you to make an account on ${this.o.name}, a Kuraa server: your Kuraa identity kept there, and you signed in with this address and a password on any device.\n\nOpen this link on a computer with Kuraa, and choose a password:\n\n    ${link}\n\nWithout Kuraa yet, get it first (https://github.com/theopen-institute/kuraa/releases/latest), then open the link. Or in Kuraa, under Settings › You › Sign in with an email address…, give ${this.o.origin.replace(/^https?:\/\//, '')} and make an account with this address.\n\nThe invitation works until ${until}. If you did not expect it, you need do nothing.`);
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

  /** The invitations waiting, for the server's owner and admins: those whose address has an account since let go of. */
  async invitations(): Promise<InvitationShown[]> {
    const invitations = (await this.both()).invitations;
    let dropped = false;
    for (const [email] of Object.entries(invitations)) {
      if (await this.taken(email)) {
        delete invitations[email];
        dropped = true;
      }
    }
    if (dropped) await this.save();
    return Object.values(invitations).map(({ hash: _hash, ...shown }) => shown).sort((a, b) => a.email.localeCompare(b.email));
  }

  /**
   * An invitation's link opened in Kuraa (0639): a proof that the address is its person's, as a passcode gives, to make
   * an account (or a vault, or move an identity here) with, and the name it was invited by. The invitation stays until
   * an account is made at the address, so a step that fails can be tried again.
   */
  async acceptInvitation(body: { email?: unknown; invite?: unknown }): Promise<{ proof: string; expires: number; name: string }> {
    const email = emailOf(body.email);
    const i = email ? await this.invitationFor(email) : null;
    const given = typeof body.invite === 'string' && body.invite.length <= 64 ? sha256(body.invite) : null;
    const want = i ? Buffer.from(i.hash, 'hex') : null;
    if (!i || !given || !want || given.length !== want.length || !timingSafeEqual(given, want)) {
      throw new AccountRefused(404, 'This invitation no longer works: ask whoever invited you to send it again');
    }
    if (await this.taken(i.email)) throw new AccountRefused(409, 'This address has an account here already: sign in');
    const proof = token();
    const made = this.now();
    keepAtMost(this.proofs, sha256(proof).toString('hex'), { email: i.email, made, purpose: 'make' });
    return { proof, expires: made + PROOF_MS, name: i.name };
  }

  /** The accounts, for whoever runs the server: address, identity, name, how many devices, when made. */
  async list(): Promise<AccountShown[]> {
    return Object.values(await this.load())
      .map((a) => ({ email: a.email, person: a.person, name: a.name, devices: a.devices.length, made: a.made }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  /** Passcodes, proofs, moves and counts gone stale. */
  forget(): void {
    const now = this.now();
    for (const [k, p] of this.passcodes) if (now - p.made > PASSCODE_MS) this.passcodes.delete(k);
    for (const [k, p] of this.proofs) if (now - p.made > PROOF_MS) this.proofs.delete(k);
    for (const [k, m] of this.movesIn) if (now - m.made > MOVE_MS) this.movesIn.delete(k);
    for (const [k, m] of this.movesOut) if (now - m.made > MOVE_MS) this.movesOut.delete(k);
    this.vaults.forget();
    // Kept a day past the last wrong password (and any wait), so the tries an address has are not given back each minute.
    for (const [k, w] of this.wrong) if (now > Math.max(w.until, w.last) + MOST_WAIT_MS) this.wrong.delete(k);
    for (const [k, m] of this.mailed) if (!m.length || now - m[m.length - 1]! > 60 * 60_000) this.mailed.delete(k);
  }
}
