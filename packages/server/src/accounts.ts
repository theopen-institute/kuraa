// Accounts a server keeps (docs/decisions/0610-a-server-keeps-accounts-by-email-and-password.md): each a person's
// identity, sealed so the server cannot open it, found by their email address and opened with their password.
//
// - The address is proved first: a passcode mailed to it (eight digits, ten minutes, five tries) gives a proof, which
//   is what makes an account. An address that has one is mailed so instead, and the answers are alike, so the server
//   says to no one but the address's owner whether it has an account.
// - The password, by OPAQUE (@serenity-kit/opaque, as pairing runs it): the server keeps the record made from it, never
//   the password. A login's last step proves it, and only then are the sealed boxes given: the vault key sealed with a
//   key from OPAQUE's export key (`wrap`), and the identity sealed with the vault key (`vault`). Neither opens here.
//   An address with no account is answered as one with one (OPAQUE's login with no record).
// - Bound to the identity: what is kept is signed by the identity's key (`accountMessage`), checked against its log,
//   which the server keeps and only ever adds to, so a key the identity moved away from signs nothing new here.
// - Guessing: OPAQUE checks the password on the device, so a guess is a login begun. Each address may begin five
//   without signing in, then waits that double, up to a day; every address alike, whether it has an account or not.
// - A login gives a session for ten minutes, to seal the boxes again (a new password, a new vault) or delete the
//   account. Its token is made from OPAQUE's session key on both sides and never sent by the server.
// - A reset, for a forgotten password: a passcode mailed, then a wait (48 hours unless whoever runs the server says),
//   mailed of with a link that stops it, and stopped by signing in with the password. At its end a *recoverable*
//   account (where the server offers them, and its person chose it) is opened: the server keeps its vault key sealed
//   with a key of its own (`accounts-escrow.key`), so whoever runs it could open it too, which its person was told. A
//   *sealed* account (the default) is deleted, so the address can make a new one: the server has nothing that opens it.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type * as Opaque from '@serenity-kit/opaque';
import { accountMessage, readEvent, resolveIdentity, verifyHex, writePrivate, type KeyEvent } from '@kuraa-writer/host';
import type { Mailer } from './mail.js';

/** How long a passcode works, and how many tries it takes. */
export const PASSCODE_MS = 10 * 60_000;
export const PASSCODE_TRIES = 5;
/** How long an address's proof (a passcode typed) may be used to make an account. */
export const PROOF_MS = 30 * 60_000;
/** How long between a login's first step and its last. */
const LOGIN_MS = 2 * 60_000;
/** How long a login's session lasts. */
export const SESSION_MS = 10 * 60_000;
/** Logins an address may begin without signing in before it waits; the first wait, doubled at each more; the longest. */
export const FREE_LOGINS = 5;
const FIRST_WAIT_MS = 60_000;
const MOST_WAIT_MS = 24 * 60 * 60_000;
/** How long a reset waits, unless whoever runs the server says (`--account-reset-wait`). */
export const RESET_WAIT_MS = 48 * 60 * 60_000;
/** How long after its wait a reset may still be finished (by the device that began it). */
export const RESET_KEPT_MS = 24 * 60 * 60_000;
/** Mail to one address: one a minute, ten an hour. */
const MAIL_GAP_MS = 60_000;
const MAIL_AN_HOUR = 10;
/** The most passcodes, proofs, logins, sessions and addresses counted at once: past it, the oldest let go of. */
const MOST = 10_000;
/** What an account keeps, at most: the sealed identity, the sealed vault key, an OPAQUE message, the identity's log. */
const VAULT_MOST = 96 * 1024;
const WRAP_MOST = 1024;
const MESSAGE_MOST = 2048;
const LOG_MOST = 200;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

/** Why a request was refused: an HTTP status, and what to say. */
export class AccountRefused extends Error {
  constructor(readonly status: number, message: string, readonly more: Record<string, unknown> = {}) {
    super(message);
  }
}

/** An account, as kept. */
export interface Account {
  email: string;
  /** The identity's ID. */
  person: string;
  /** OPAQUE's registration record. */
  record: string;
  /** The vault key, sealed with a key from OPAQUE's export key; and the identity, sealed with the vault key (base64url). */
  wrap: string;
  vault: string;
  /** Each sealing one more than the last, so an older one is never put back over a newer. */
  version: number;
  /** The identity's log as far as the server has seen it. */
  log: KeyEvent[];
  made: number;
  changed: number;
  /** A recoverable account's vault key, sealed with the server's own escrow key (base64url); none: sealed. */
  escrow?: string;
  /** A reset under way. */
  reset?: Reset;
}

/** A reset under way: when it began and may be finished, and its two tokens' hashes (hex): to finish it, and to stop it. */
export interface Reset {
  started: number;
  until: number;
  token: string;
  stop: string;
}

/** What an account says of itself to whoever runs the server (`server accounts`): never its boxes. */
export interface AccountShown {
  email: string;
  person: string;
  made: number;
  changed: number;
  recoverable: boolean;
  /** When a reset under way may be finished. */
  resetUntil?: number;
}

export interface AccountsOptions {
  /** Where accounts are kept (readable only by whoever runs the server), with the server's OPAQUE setup. */
  file: string;
  mail: Mailer;
  /** The server's signing key (hex), named in what an identity signs, so an account signed for one server is not taken by another. */
  serverKey: string;
  /** What the server is called to people, and where its pages are: said in its mail. */
  name: string;
  origin: string;
  /** Addresses only at these domains (`--account-domains`); none: any. */
  domains?: string[];
  /** Recoverable accounts offered (`--account-recovery`): their vault key kept by the server, opened at a reset's end. */
  recovery?: boolean;
  /** How long a reset waits (`--account-reset-wait`, in hours; RESET_WAIT_MS unless said). */
  resetWaitMs?: number;
  /** Where the server's escrow key is kept (default: accounts-escrow.key beside `file`). */
  escrowFile?: string;
  log?: (m: string) => void;
  now?: () => number;
}

/** What a passcode, and the proof it gives, are for: making an account, or resetting one. */
type Purpose = 'make' | 'reset';

interface Passcode {
  email: string;
  purpose: Purpose;
  /** The passcode's hash; none where the address has an account already (mailed so: no passcode works). */
  hash: Buffer | null;
  made: number;
  tries: number;
}

interface Kept {
  setup: string;
  accounts: Record<string, Account>;
}

/** Set a value in a map kept to MOST: those set longest ago let go of first. */
function keepAtMost<K, V>(map: Map<K, V>, key: K, value: V): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > MOST) map.delete(map.keys().next().value as K);
}

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest();
const token = () => randomBytes(24).toString('base64url');

/**
 * The session a login gives, made from OPAQUE's session key: the device makes it from its own, so the server never
 * sends it. `sessionKey` as OPAQUE gives it (base64url).
 */
export const accountSession = (sessionKey: string) => createHmac('sha256', Buffer.from(sessionKey, 'base64url')).update('kuraa-account-session').digest('base64url');

/** AES-256-GCM: the nonce (12 bytes), the text and its tag (16), as base64url. */
function sealWith(key: Buffer, plain: Buffer, aad: string): string {
  const nonce = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, nonce);
  c.setAAD(Buffer.from(aad));
  const text = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([nonce, text, c.getAuthTag()]).toString('base64url');
}

function openWith(key: Buffer, sealed: string, aad: string): Buffer | null {
  try {
    const b = Buffer.from(sealed, 'base64url');
    if (b.length < 28) return null;
    const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(b.subarray(b.length - 16));
    return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]);
  } catch {
    return null;
  }
}

const vaultAad = (person: string) => `kuraa-account-vault\0${person}`;
const escrowAad = (email: string, person: string) => `kuraa-account-escrow\0${email}\0${person}`;

/**
 * An account's vault as a device seals it (0610): AES-256-GCM with the vault key (32 bytes), bound to the identity. The
 * server opens one only to check that a recoverable account's vault key opens its vault.
 */
export const sealVault = (key: Buffer, plain: Buffer, person: string): string => sealWith(key, plain, vaultAad(person));
export const openVault = (key: Buffer, sealed: string, person: string): Buffer | null => openWith(key, sealed, vaultAad(person));

/** An email address as an account is named by: trimmed, lower-cased; null for anything that is not one. */
export function emailOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().normalize('NFC').toLowerCase();
  if (e.length > 254) return null;
  // ASCII domains (an international one as its xn-- form), a local part without spaces, controls or what mail quotes.
  return /^[^\s@\x00-\x1f\x7f<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(e) ? e : null;
}

const domainOf = (email: string) => email.slice(email.lastIndexOf('@') + 1);

function text(v: unknown, what: string, most: number): string {
  if (typeof v !== 'string' || !v || v.length > most || !BASE64URL.test(v)) throw new AccountRefused(400, `Not ${what}`);
  return v;
}

export class Accounts {
  private kept: Promise<Kept> | null = null;
  private lib: Promise<typeof Opaque> | null = null;
  private readonly passcodes = new Map<string, Passcode>();
  /** Proofs and sessions by their token's hash (hex): what the server keeps of them is no use to whoever reads it. */
  private readonly proofs = new Map<string, { email: string; made: number; purpose: Purpose }>();
  private escrowKey: Promise<Buffer> | null = null;
  private readonly sessions = new Map<string, { email: string; made: number }>();
  private readonly logins = new Map<string, { email: string; state: string; made: number }>();
  /** Logins begun at each address since it last signed in, and until when it waits. */
  private readonly begun = new Map<string, { n: number; until: number; last: number }>();
  /** When each address was last mailed, this hour. */
  private readonly mailed = new Map<string, number[]>();
  private readonly domains: string[] | null;

  constructor(private readonly o: AccountsOptions) {
    this.domains = o.domains?.length ? o.domains.map((d) => d.trim().toLowerCase().replace(/^@/, '')) : null;
  }

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  private opaque(): Promise<typeof Opaque> {
    this.lib ??= import('@serenity-kit/opaque').then(async (lib) => {
      await lib.ready;
      return lib;
    });
    return this.lib;
  }

  /** What is kept, read once; the server's OPAQUE setup made the first time, and kept: without it no record opens. */
  private load(): Promise<Kept> {
    this.kept ??= (async () => {
      let kept: Partial<Kept> = {};
      try {
        kept = JSON.parse(await readFile(this.o.file, 'utf8')) as Partial<Kept>;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`The accounts kept in ${this.o.file} could not be read: ${(e as Error).message}`, { cause: e });
      }
      if (typeof kept.setup === 'string' && kept.setup) return { setup: kept.setup, accounts: kept.accounts ?? {} };
      if (kept.accounts && Object.keys(kept.accounts).length) throw new Error(`${this.o.file} has accounts but no OPAQUE setup: none of them could be signed in to. Put back the file from a backup`);
      const made: Kept = { setup: (await this.opaque()).server.createSetup(), accounts: {} };
      await writePrivate(this.o.file, JSON.stringify(made));
      return made;
    })();
    return this.kept;
  }

  private async save(): Promise<void> {
    await writePrivate(this.o.file, JSON.stringify(await this.load()));
  }

  /** Whether the server offers accounts to this address: refused, with why, if not. */
  private allowed(raw: unknown): string {
    const email = emailOf(raw);
    if (!email) throw new AccountRefused(400, 'That is not an email address');
    if (this.domains && !this.domains.includes(domainOf(email))) throw new AccountRefused(403, `This server keeps accounts only for addresses at ${this.domains.join(', ')}`);
    return email;
  }

  /** What the server tells the app of its accounts (in `/auth/api/info`). */
  get offered(): { domains: string[] | null; recoverable: boolean; resetWaitHours: number } {
    return { domains: this.domains, recoverable: this.o.recovery === true, resetWaitHours: this.resetWait() / 3_600_000 };
  }

  private resetWait(): number {
    return this.o.resetWaitMs ?? RESET_WAIT_MS;
  }

  /** The server's own key for recoverable accounts' vault keys: made the first time one is kept, and kept apart. */
  private escrow(): Promise<Buffer> {
    const file = this.o.escrowFile ?? join(dirname(this.o.file), 'accounts-escrow.key');
    this.escrowKey ??= (async () => {
      try {
        const kept = Buffer.from((await readFile(file, 'utf8')).trim(), 'hex');
        if (kept.length === 32) return kept;
        throw new Error(`${file} is not a key`);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
      const made = randomBytes(32);
      await writePrivate(file, made.toString('hex'));
      return made;
    })();
    return this.escrowKey;
  }

  /** A recoverable account's vault key, opened with the server's escrow key: null where it does not open. */
  private async unescrow(a: Account): Promise<Buffer | null> {
    return a.escrow ? openWith(await this.escrow(), a.escrow, escrowAad(a.email, a.person)) : null;
  }

  /**
   * What an account keeps of its vault key, as its person chooses (`recover`): its key, given to be kept (checked to
   * open its vault); false, none (sealed); not said, as it was, if it still opens the vault.
   */
  private async escrowFor(email: string, person: string, vault: string, recover: unknown, had?: Account): Promise<string | undefined> {
    if (recover === false) return undefined;
    if (recover === undefined || recover === null) {
      if (!had?.escrow) return undefined;
      const key = await this.unescrow(had);
      if (key && openVault(key, vault, person)) return had.escrow;
      throw new AccountRefused(400, 'This account is recoverable, and the key the server keeps does not open the new vault: give its key (recover), or make it sealed (recover: false)');
    }
    if (!this.o.recovery) throw new AccountRefused(403, 'This server does not offer recoverable accounts');
    const key = typeof recover === 'string' && BASE64URL.test(recover) ? Buffer.from(recover, 'base64url') : null;
    if (key?.length !== 32) throw new AccountRefused(400, 'Not a vault key');
    if (!openVault(key, vault, person)) throw new AccountRefused(400, 'That key does not open the vault');
    return sealWith(await this.escrow(), key, escrowAad(email, person));
  }

  private async send(to: string, subject: string, body: string): Promise<void> {
    try {
      await this.o.mail({ to, subject, text: `${body}\n\n${this.o.name}\n${this.o.origin}\n` });
    } catch (e) {
      this.o.log?.(`accounts: mail to an address could not be sent: ${(e as Error).message}`);
      throw new AccountRefused(502, 'The server could not send mail just now: try again later');
    }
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
   * A passcode mailed to an address, to make an account with, or to reset its account: the id it is confirmed by. Where
   * the address has an account already (to make one), or none (to reset one), it is mailed so, and no passcode works:
   * the answer is the same.
   */
  async passcode(raw: unknown, purpose: Purpose = 'make'): Promise<{ id: string; expires: number }> {
    const email = this.allowed(raw);
    const kept = await this.load();
    if (!this.mayMail(email)) throw new AccountRefused(429, 'A passcode was sent to this address a moment ago: look for it, or wait a minute');
    const id = token();
    const made = this.now();
    const account = kept.accounts[email];
    const hours = Math.round(this.resetWait() / 3_600_000);
    if (purpose === 'make' ? account : !account) {
      keepAtMost(this.passcodes, id, { email, purpose, hash: null, made, tries: 0 });
      await (purpose === 'make'
        ? this.send(email, `You have an account on ${this.o.name}`,
          `Someone, perhaps you, asked to make an account on ${this.o.name} with this address. There is one already: sign in with your password.\n\nIf it was not you, you need do nothing: nothing has changed.`)
        : this.send(email, `No account on ${this.o.name}`,
          `Someone, perhaps you, asked to reset the password of an account on ${this.o.name} with this address. There is none: you can make one.\n\nIf it was not you, you need do nothing.`));
    } else {
      const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
      keepAtMost(this.passcodes, id, { email, purpose, hash: sha256(code), made, tries: 0 });
      const what = purpose === 'make'
        ? `to make an account on ${this.o.name}`
        : account!.escrow
          ? `to reset the password of your account on ${this.o.name}. Once it is typed, the reset waits ${hours} hours, and this address is told how to stop it, before the device that asked can open your account`
          : `to reset your account on ${this.o.name}. Its identity is sealed with your password, which no one can bring back: once this is typed, and after ${hours} hours' wait, the account is deleted so that you can make a new one. Your identity stays on your devices, and your recovery key still works`;
      await this.send(email, `${code} is your passcode for ${this.o.name}`,
        `Your passcode ${what}:\n\n    ${code}\n\nIt works for ten minutes. If you did not ask for it, you need do nothing: nothing happens without it. No one from Kuraa will ever ask you for it.`);
    }
    return { id, expires: made + PASSCODE_MS };
  }

  /** A passcode typed: a proof that the address is theirs, to make its account with. */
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

  /** Who a request is from: an address proved (to make its account), or a login's session (to change it). */
  private async who(body: { proof?: unknown; session?: unknown }): Promise<{ email: string; account?: Account; proof?: string }> {
    const kept = await this.load();
    const now = this.now();
    if (typeof body.session === 'string') {
      const s = this.sessions.get(sha256(body.session).toString('hex'));
      const account = s && now - s.made < SESSION_MS ? kept.accounts[s.email] : undefined;
      if (!account) throw new AccountRefused(401, 'Sign in again: that was more than ten minutes ago');
      return { email: account.email, account };
    }
    if (typeof body.proof === 'string') {
      const key = sha256(body.proof).toString('hex');
      const p = this.proofs.get(key);
      if (!p || p.purpose !== 'make' || now - p.made > PROOF_MS) throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
      if (kept.accounts[p.email]) throw new AccountRefused(409, 'This address has an account here already: sign in');
      return { email: p.email, proof: key };
    }
    throw new AccountRefused(401, 'Confirm your address first, or sign in');
  }

  /**
   * The identity whose account this is, from its log (added to what the server has seen of it) and its key's
   * signature over what is to be kept: refused unless the key the identity has now signed it.
   */
  private signedBy(email: string, version: number, record: string, wrap: string, vault: string, log: unknown, sig: unknown, had?: Account): { person: string; log: KeyEvent[] } {
    if (!Array.isArray(log) || !log.length || log.length > LOG_MOST) throw new AccountRefused(400, 'Not an identity’s log');
    const events = log.map(readEvent);
    if (events.some((e) => !e)) throw new AccountRefused(400, 'Not an identity’s log');
    const state = resolveIdentity([...(had?.log ?? []), ...(events as KeyEvent[])], had?.person);
    if (!state) throw new AccountRefused(400, 'Not an identity’s log');
    if (state.disputed) throw new AccountRefused(403, 'This identity is in dispute: recover it with its recovery key first');
    if (typeof sig !== 'string' || !verifyHex(state.current, accountMessage(this.o.serverKey, email, state.id, version, record, wrap, vault), sig)) {
      throw new AccountRefused(403, 'Not signed by the identity’s key as it is now');
    }
    return { person: state.id, log: state.events };
  }

  /** A registration begun: by an address proved (a new account), or a session (a new password). */
  async registerStart(body: { proof?: unknown; session?: unknown; request?: unknown }): Promise<{ response: string }> {
    const { email } = await this.who(body);
    const request = text(body.request, 'a registration request', MESSAGE_MOST);
    const { setup } = await this.load();
    const lib = await this.opaque();
    try {
      return { response: lib.server.createRegistrationResponse({ serverSetup: setup, userIdentifier: email, registrationRequest: request }).registrationResponse };
    } catch {
      throw new AccountRefused(400, 'Not a registration request');
    }
  }

  /**
   * A registration finished: a new account kept (by a proof, used up), or an account's new password (by a session, the
   * same identity's). The identity signs what is kept.
   */
  async registerFinish(body: { proof?: unknown; session?: unknown; record?: unknown; wrap?: unknown; vault?: unknown; log?: unknown; sig?: unknown; recover?: unknown }): Promise<{ version: number; recoverable: boolean }> {
    const who = await this.who(body);
    const record = text(body.record, 'a registration record', MESSAGE_MOST);
    const wrap = text(body.wrap, 'a sealed key', WRAP_MOST);
    const vault = text(body.vault, 'a sealed vault', VAULT_MOST);
    const version = (who.account?.version ?? 0) + 1;
    const { person, log } = this.signedBy(who.email, version, record, wrap, vault, body.log, body.sig, who.account);
    const escrow = await this.escrowFor(who.email, person, vault, body.recover, who.account);
    const kept = await this.load();
    // Checked again after the awaits: two finishes of one proof at once keep one account.
    if (who.proof && (!this.proofs.delete(who.proof) || kept.accounts[who.email])) throw new AccountRefused(409, 'This address has an account here already: sign in');
    if (who.account && kept.accounts[who.email] !== who.account) throw new AccountRefused(409, 'The account changed meanwhile: sign in again');
    const now = this.now();
    // A new password ends any reset: it was what a reset was for, or the person signed in with the old one.
    kept.accounts[who.email] = { email: who.email, person, record, wrap, vault, version, log, made: who.account?.made ?? now, changed: now, ...(escrow ? { escrow } : {}) };
    await this.save();
    this.o.log?.(who.account ? `accounts: a password changed` : `accounts: an account made${escrow ? ', recoverable' : ''}`);
    await this.send(who.email, who.account ? `Your password on ${this.o.name} was changed` : `Your account on ${this.o.name}`,
      who.account
        ? `The password of your account on ${this.o.name} was changed, from a device that signed in with the old one.\n\nIf it was not you, sign in on a device of yours and change it again, and see the devices in Settings › You.`
        : escrow
          ? `An account on ${this.o.name} was made with this address. Your Kuraa identity is kept there, sealed with your password, which the server never sees.\n\nYou made it recoverable: if you forget your password, this address can reset it, after a wait it is told of. So whoever runs ${this.o.name} could open it too.\n\nIf it was not you, tell whoever runs ${this.o.name}.`
          : `An account on ${this.o.name} was made with this address. Your Kuraa identity is kept there, sealed with your password, which the server never sees and cannot open.\n\nIf it was not you, tell whoever runs ${this.o.name}.`,
    ).catch(() => undefined);
    return { version, recoverable: !!escrow };
  }

  /** How long an address waits before it may begin another login (ms; 0: not at all). */
  private waitOf(email: string): number {
    return Math.max(0, (this.begun.get(email)?.until ?? 0) - this.now());
  }

  /** A login begun: OPAQUE's response, for an address with an account or not, alike. */
  async loginStart(raw: unknown, request: unknown): Promise<{ id: string; response: string }> {
    const email = emailOf(raw);
    if (!email) throw new AccountRefused(400, 'That is not an email address');
    const startLoginRequest = text(request, 'a login request', MESSAGE_MOST);
    const kept = await this.load();
    const wait = this.waitOf(email);
    if (wait) throw new AccountRefused(429, 'Too many tries at this address: wait, then try again', { retryAfter: Math.ceil(wait / 1000) });
    const b = this.begun.get(email) ?? { n: 0, until: 0, last: 0 };
    b.n++;
    b.last = this.now();
    if (b.n >= FREE_LOGINS) b.until = this.now() + Math.min(MOST_WAIT_MS, FIRST_WAIT_MS * 2 ** (b.n - FREE_LOGINS));
    keepAtMost(this.begun, email, b);
    const lib = await this.opaque();
    let started: { serverLoginState: string; loginResponse: string };
    try {
      started = lib.server.startLogin({ serverSetup: kept.setup, registrationRecord: kept.accounts[email]?.record ?? null, startLoginRequest, userIdentifier: email });
    } catch {
      throw new AccountRefused(400, 'Not a login request');
    }
    const id = token();
    keepAtMost(this.logins, id, { email, state: started.serverLoginState, made: this.now() });
    return { id, response: started.loginResponse };
  }

  /** A login finished: the password proved, the account's sealed boxes given, and a session begun. */
  async loginFinish(id: unknown, request: unknown): Promise<{ person: string; wrap: string; vault: string; version: number; log: KeyEvent[] }> {
    const l = typeof id === 'string' ? this.logins.get(id) : undefined;
    if (typeof id === 'string') this.logins.delete(id);
    if (!l || this.now() - l.made > LOGIN_MS) throw new AccountRefused(404, 'This sign-in took too long: start again');
    const finishLoginRequest = text(request, 'a login request', MESSAGE_MOST);
    const account = (await this.load()).accounts[l.email];
    const lib = await this.opaque();
    const wrong = new AccountRefused(400, 'That address and password do not match');
    // No account: the device could not have finished (OPAQUE's answer for none opens with no password), so anything sent is wrong.
    if (!account) throw wrong;
    let sessionKey: string;
    try {
      sessionKey = lib.server.finishLogin({ serverLoginState: l.state, finishLoginRequest }).sessionKey;
    } catch {
      throw wrong;
    }
    this.begun.delete(l.email);
    keepAtMost(this.sessions, sha256(accountSession(sessionKey)).toString('hex'), { email: l.email, made: this.now() });
    // Signing in with the password stops a reset: whoever began it, the password's holder is here.
    if (account.reset) await this.endReset(account, 'as you signed in with your password');
    return { person: account.person, wrap: account.wrap, vault: account.vault, version: account.version, log: account.log };
  }

  /**
   * The boxes sealed again, by a session (a new vault: a new settings key, the identity moved; or the vault key sealed
   * again): the next version only, so a device behind is refused rather than putting back what another replaced.
   */
  async seal(body: { session?: unknown; wrap?: unknown; vault?: unknown; version?: unknown; log?: unknown; sig?: unknown; recover?: unknown }): Promise<{ version: number; recoverable: boolean }> {
    const { account } = await this.who({ session: body.session ?? null });
    const had = account!;
    const wrap = text(body.wrap, 'a sealed key', WRAP_MOST);
    const vault = text(body.vault, 'a sealed vault', VAULT_MOST);
    if (body.version !== had.version + 1) throw new AccountRefused(409, 'The account was sealed again meanwhile: sign in again', { version: had.version });
    const { person, log } = this.signedBy(had.email, had.version + 1, had.record, wrap, vault, body.log, body.sig, had);
    if (person !== had.person) throw new AccountRefused(403, 'Not this account’s identity');
    const escrow = await this.escrowFor(had.email, person, vault, body.recover, had);
    const kept = await this.load();
    if (kept.accounts[had.email] !== had) throw new AccountRefused(409, 'The account changed meanwhile: sign in again');
    const { escrow: _was, ...rest } = had;
    kept.accounts[had.email] = { ...rest, wrap, vault, version: had.version + 1, log, changed: this.now(), ...(escrow ? { escrow } : {}) };
    await this.save();
    if (!!escrow !== !!had.escrow) {
      await this.send(had.email, escrow ? `Your account on ${this.o.name} is recoverable` : `Your account on ${this.o.name} is sealed`,
        escrow
          ? `Your account on ${this.o.name} was made recoverable: if you forget your password, this address can reset it, after a wait it is told of. So whoever runs ${this.o.name} could open it too.`
          : `Your account on ${this.o.name} was made sealed: only your password opens it now, and a forgotten password can no longer be reset by mail.`,
      ).catch(() => undefined);
    }
    return { version: had.version + 1, recoverable: !!escrow };
  }

  /** An account deleted by its holder, signed in. */
  async remove(session: unknown): Promise<void> {
    const { email } = await this.who({ session: session ?? null });
    await this.removeAddress(email);
    await this.send(email, `Your account on ${this.o.name} was deleted`,
      `Your account on ${this.o.name} was deleted, from a device that signed in to it. Your identity stays on your devices.`).catch(() => undefined);
  }

  /** An account deleted (`server accounts delete`, and by its holder): whether there was one. Its sessions end. */
  async removeAddress(raw: string): Promise<boolean> {
    const email = emailOf(raw);
    const kept = await this.load();
    if (!email || !kept.accounts[email]) return false;
    delete kept.accounts[email];
    for (const [k, s] of this.sessions) if (s.email === email) this.sessions.delete(k);
    await this.save();
    this.o.log?.('accounts: an account deleted');
    return true;
  }

  /** The accounts, for whoever runs the server: address, identity, when made and changed. */
  async list(): Promise<AccountShown[]> {
    const kept = await this.load();
    return Object.values(kept.accounts)
      .map(({ email, person, made, changed, escrow, reset }) => ({ email, person, made, changed, recoverable: !!escrow, ...(reset ? { resetUntil: reset.until } : {}) }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  /**
   * A reset begun, by an address proved for it: it may be finished, by the token given, once it has waited. The address
   * is mailed a link that stops it; signing in with the password stops it too. One at a time: another is refused while
   * one waits, so it cannot be put off by asking again.
   */
  async resetStart(proofRaw: unknown): Promise<{ token: string; until: number; recoverable: boolean }> {
    const kept = await this.load();
    const key = typeof proofRaw === 'string' ? sha256(proofRaw).toString('hex') : '';
    const p = this.proofs.get(key);
    if (!p || p.purpose !== 'reset' || this.now() - p.made > PROOF_MS) throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
    const account = kept.accounts[p.email];
    if (!account) {
      this.proofs.delete(key);
      throw new AccountRefused(404, 'There is no account at this address: make one');
    }
    const now = this.now();
    if (account.reset && now <= account.reset.until + RESET_KEPT_MS) throw new AccountRefused(409, 'A reset of this account is under way already', { until: account.reset.until });
    this.proofs.delete(key);
    const finish = token();
    const stop = token();
    const until = now + this.resetWait();
    account.reset = { started: now, until, token: sha256(finish).toString('hex'), stop: sha256(stop).toString('hex') };
    await this.save();
    this.o.log?.(`accounts: a reset begun${account.escrow ? '' : ' (a sealed account: deleted at its end)'}`);
    const at = new Date(until).toUTCString();
    await this.send(account.email, `A reset of your account on ${this.o.name} has begun`,
      `Someone, perhaps you, typed the passcode sent to this address to reset your account on ${this.o.name}. ${
        account.escrow
          ? `Unless it is stopped, the device that asked can open your account, and your Kuraa identity, from ${at}.`
          : `Unless it is stopped, your account is deleted at ${at}, so that a new one can be made with this address. Your identity stays on your devices.`
      }\n\nIf it was not you, stop it now: open ${this.o.origin}/auth/account/stop?t=${stop}\nor sign in with your password on any device. Then change your email password: someone else has read your mail.`,
    ).catch(() => undefined);
    return { token: finish, until, recoverable: !!account.escrow };
  }

  private async accountByReset(field: 'token' | 'stop', raw: unknown): Promise<Account | null> {
    if (typeof raw !== 'string' || !BASE64URL.test(raw)) return null;
    const hash = sha256(raw).toString('hex');
    return Object.values((await this.load()).accounts).find((a) => a.reset?.[field] === hash) ?? null;
  }

  /** A reset stopped (`why`, as its mail says), its address told. */
  private async endReset(account: Account, why: string): Promise<void> {
    delete account.reset;
    await this.save();
    this.o.log?.('accounts: a reset stopped');
    await this.send(account.email, `The reset of your account on ${this.o.name} was stopped`,
      `The reset of your account on ${this.o.name} was stopped, ${why}. Nothing has changed.`).catch(() => undefined);
  }

  /** A reset stopped, by the link mailed or by the device that began it: whether there was one. */
  async resetStop(raw: unknown): Promise<boolean> {
    const account = (await this.accountByReset('stop', raw)) ?? (await this.accountByReset('token', raw));
    if (!account) return false;
    await this.endReset(account, 'from the link sent to this address, or by the device that began it');
    return true;
  }

  /**
   * A reset finished, once it has waited, by the device that began it. A recoverable account: opened (the vault key
   * given, with what it keeps, and a session to set a new password by). A sealed one: deleted.
   */
  async resetFinish(raw: unknown): Promise<{ deleted: true } | { person: string; key: string; wrap: string; vault: string; version: number; log: KeyEvent[]; session: string }> {
    const account = await this.accountByReset('token', raw);
    if (!account?.reset) throw new AccountRefused(404, 'This reset was stopped, or never was: start again');
    const now = this.now();
    if (now < account.reset.until) throw new AccountRefused(425, 'This reset is still waiting', { until: account.reset.until });
    if (now > account.reset.until + RESET_KEPT_MS) {
      delete account.reset;
      await this.save();
      throw new AccountRefused(404, 'This reset was not finished in time: start again');
    }
    if (!account.escrow) {
      await this.removeAddress(account.email);
      await this.send(account.email, `Your account on ${this.o.name} was deleted`,
        `Your account on ${this.o.name} was deleted at the end of a reset, so that a new one can be made with this address. Your identity stays on your devices.`).catch(() => undefined);
      return { deleted: true };
    }
    const key = await this.unescrow(account);
    if (!key) throw new AccountRefused(500, 'The key this server kept for the account does not open it (accounts-escrow.key lost or changed): it can only be deleted');
    const session = token();
    keepAtMost(this.sessions, sha256(session).toString('hex'), { email: account.email, made: now });
    this.o.log?.('accounts: a recoverable account opened by a reset');
    await this.send(account.email, `Your account on ${this.o.name} was opened by a reset`,
      `Your account on ${this.o.name} was opened at the end of a reset, by the device that began it, to set a new password.\n\nIf it was not you, recover your identity with your recovery key on a device of yours, and tell whoever runs ${this.o.name}.`).catch(() => undefined);
    return { person: account.person, key: key.toString('base64url'), wrap: account.wrap, vault: account.vault, version: account.version, log: account.log, session };
  }

  /** Passcodes, proofs, logins, sessions and counts gone stale. */
  forget(): void {
    const now = this.now();
    for (const [k, p] of this.passcodes) if (now - p.made > PASSCODE_MS) this.passcodes.delete(k);
    for (const [k, p] of this.proofs) if (now - p.made > PROOF_MS) this.proofs.delete(k);
    for (const [k, l] of this.logins) if (now - l.made > LOGIN_MS) this.logins.delete(k);
    for (const [k, s] of this.sessions) if (now - s.made > SESSION_MS) this.sessions.delete(k);
    // Kept a day past the last login begun (and any wait), so the logins an address may begin are not given back each minute.
    for (const [k, b] of this.begun) if (now > Math.max(b.until, b.last) + MOST_WAIT_MS) this.begun.delete(k);
    for (const [k, m] of this.mailed) if (!m.length || now - m[m.length - 1]! > 60 * 60_000) this.mailed.delete(k);
  }
}
