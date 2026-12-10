// Vaults a server keeps and cannot open (docs/decisions/0620-a-vault-the-server-cannot-open.md, after 0455): the third
// way to keep an identity, beside a person's own device (0454) and a server's account (0611). The server keeps, for an
// address proved by a passcode as an account's is:
//
// - an OPAQUE record (@serenity-kit/opaque), so it never sees the password, not even inside HTTPS;
// - the identity's key, sealed on the person's device with a key from OPAQUE's export key, which the server never has;
// - the identity's log, its name, and the public half of the key sealed, so it can say whose it is and check a move.
//
// A device opens the vault with the password (OPAQUE's login) when it needs the identity's key, uses it for that act,
// and lets it go. The server counts each login begun as a wrong password until it is finished, against the address, as
// an account's are counted; an address with no vault is answered as one with one (OPAQUE's login with no record). A
// forgotten password cannot be reset here, as nothing here can open the vault: the person's recovery key, which stays
// theirs, takes the identity back, and the vault, worthless then, is deleted on the log that shows it.
import { readFile } from 'node:fs/promises';
import { createHmac, randomBytes } from 'node:crypto';
import * as opaque from '@serenity-kit/opaque';
import { resolveIdentity, verifyHex, vouchCounts, accountYouMessage, vaultOpeningsMessage, vouchMessage, writePrivate, type KeyEvent } from '@kuraa-writer/host';
import { AccountRefused, HEX64, MOVE_MS, keepAtMost, logOf, sha256, token, youOf, type Accounts } from './accounts.js';

/** OPAQUE's key stretching for vaults: Argon2id, 64 MiB and three passes (about a second a guess on a laptop). */
export const VAULT_STRETCH = 'memory-constrained' as const;
/** The openings each vault remembers, to show its person. */
const OPENINGS_KEPT = 20;
/** The most a sealed key, a record or a request may be (base64url). */
const SEALED_MOST = 4096;

/** What a vault was opened for, as the device says it. */
export type OpenedFor = 'sign-in' | 'act' | 'move' | 'password' | 'check';
const FOR: readonly OpenedFor[] = ['sign-in', 'act', 'move', 'password', 'check'];
/** What each opening was for, as its mail says it. */
const OPENED_FOR: Record<OpenedFor, string> = {
  'sign-in': 'to sign in, and is one of your devices now',
  act: 'for something that needs your identity’s key (adding or removing a device, approving a sign-in, a new name)',
  move: 'to move your identity out of the vault',
  password: 'to change its password',
  check: 'to see that it opens',
};
/** How far from now a device's word for when it asks may be. */
const ASKED_MS = 5 * 60_000;

/** A vault, as kept: nothing in it opens the identity without the password. */
export interface Vault {
  email: string;
  /** OPAQUE's name for the vault's person: random, so the record says nothing of the address. */
  user: string;
  record: string;
  /** The identity's key, sealed on the device (base64url), and which sealing it is (one more at each new password). */
  sealed: string;
  version: number;
  stretch: typeof VAULT_STRETCH;
  /** The identity, as its log says it: its ID, its name, and the public half of the key sealed (hex). */
  person: string;
  name: string;
  events: KeyEvent[];
  key: string;
  /** Your settings' workspace, as a device of yours handed it here (0611's), for devices that sign in after. */
  you?: unknown;
  /** When it was opened, and for what (the device's word), the latest last. */
  openings: { at: number; for: OpenedFor; device?: string }[];
  /** Until the device registering it shows it opens and moves the identity to its key: then it is kept for good. */
  pending?: true;
  made: number;
  changed: number;
}

/** What a vault opened gives the device: the key sealed, and what it needs to open it and check it. */
export interface Opened {
  email: string;
  person: string;
  name: string;
  events: KeyEvent[];
  key: string;
  sealed: string;
  version: number;
  /** For a password changed, or the address, for a few minutes after (its hash kept here). */
  opened: string;
  openings: Vault['openings'];
  you?: unknown;
  /** Not yet kept: opened by the device making it, to show it opens. */
  pending?: true;
}

export interface VaultsOptions {
  file: string;
  name: string;
  serverKey: string;
  log?: (m: string) => void;
  now?: () => number;
}

const str = (v: unknown, most = SEALED_MOST): string | null => (typeof v === 'string' && v.length > 0 && v.length <= most ? v : null);

/**
 * Whether a device's key was vouched for by the identity (its `vouch`, as it was named then): by the key sealed in the
 * vault, or by an earlier key of the identity's, where every change since kept the device (kel.ts: vouchCounts, as a
 * workspace counts it). So a device vouched for before the identity last moved into the vault is still its person's.
 */
export function vouchedBy(v: Pick<Vault, 'key' | 'person' | 'events'>, key: string, name: string, vouch: string): boolean {
  const message = vouchMessage(key, v.person, name);
  if (verifyHex(v.key, message, vouch)) return true;
  const state = resolveIdentity(v.events, v.person);
  return !!state && state.events.some((e) => e.key !== v.key && verifyHex(e.key, message, vouch) && vouchCounts(state, e.key, key));
}

export class Vaults {
  private kept: Promise<{ setup: string; vaults: Record<string, Vault> }> | null = null;
  /** Registrations under way: a new vault (by an address proved) or a new password (by a vault opened). */
  private readonly registering = new Map<string, { email: string; user: string; made: number; change: boolean }>();
  /** Logins under way: OPAQUE's server state, by the id the device finishes it with. */
  private readonly logins = new Map<string, { email: string | null; asked: string; state: string; for: OpenedFor; device?: string; made: number }>();
  /** Vaults opened a moment ago, by the hash of the token the device was given. */
  private readonly opened = new Map<string, { email: string; made: number }>();
  private readonly fakeKey = randomBytes(32);

  constructor(private readonly accounts: Accounts, private readonly o: VaultsOptions) {}

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  private load() {
    this.kept ??= (async () => {
      try {
        const v = JSON.parse(await readFile(this.o.file, 'utf8')) as { setup?: string; vaults?: Record<string, Vault> };
        if (typeof v.setup !== 'string') throw new Error('it has no OPAQUE setup');
        return { setup: v.setup, vaults: v.vaults ?? {} };
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`The vaults kept in ${this.o.file} could not be read: ${(e as Error).message}`, { cause: e });
        await opaque.ready;
        const made = { setup: opaque.server.createSetup(), vaults: {} };
        await writePrivate(this.o.file, JSON.stringify(made));
        return made;
      }
    })();
    return this.kept;
  }

  private async save(): Promise<void> {
    await writePrivate(this.o.file, JSON.stringify(await this.load()));
  }

  /** Whether an address has a vault here (one being made counts, until it is given up). */
  async at(email: string): Promise<boolean> {
    const v = (await this.load()).vaults[email];
    return !!v && !(v.pending && this.now() - v.made > MOVE_MS);
  }

  /** The vault at an address, or of an identity (a device that knew it by an address since changed). */
  private async find(email: unknown, person?: unknown): Promise<Vault | undefined> {
    const { vaults } = await this.load();
    const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
    return vaults[e] ?? (typeof person === 'string' && HEX64.test(person) ? Object.values(vaults).find((v) => v.person === person) : undefined);
  }

  private async vaultOpened(raw: unknown): Promise<Vault> {
    const key = typeof raw === 'string' ? sha256(raw).toString('hex') : '';
    const o = this.opened.get(key);
    const v = o && (await this.load()).vaults[o.email];
    if (!o || !v || this.now() - o.made > MOVE_MS) throw new AccountRefused(401, 'Open your vault again');
    return v;
  }

  /**
   * A registration begun: a new vault, by an address proved for it (as to make an account), or a new password, by the
   * vault opened a moment ago. OPAQUE's answer to the device's request, and the id to finish with.
   */
  async registerStart(body: { proof?: unknown; opened?: unknown; request?: unknown }): Promise<{ id: string; response: string }> {
    const request = str(body.request);
    if (!request) throw new AccountRefused(400, 'Not a registration');
    const { setup, vaults } = await this.load();
    let email: string;
    let user: string;
    let change = false;
    if (body.opened !== undefined) {
      const v = await this.vaultOpened(body.opened);
      email = v.email;
      user = v.user;
      change = true;
    } else {
      email = this.accounts.useProof(body.proof, 'make');
      const was = vaults[email];
      if (await this.accounts.taken(email)) throw new AccountRefused(409, 'This address has an account here already');
      if (was) delete vaults[email];
      user = token();
    }
    await opaque.ready;
    const { registrationResponse } = opaque.server.createRegistrationResponse({ serverSetup: setup, userIdentifier: user, registrationRequest: request });
    const id = token();
    keepAtMost(this.registering, sha256(id).toString('hex'), { email, user, made: this.now(), change });
    return { id, response: registrationResponse };
  }

  /**
   * A registration finished: the record, and the identity's key sealed with it on the device. A new vault waits
   * (`pending`) until the device has opened it and moved the identity to its key (kept); a new password is kept at once.
   */
  async registerFinish(body: { id?: unknown; record?: unknown; sealed?: unknown; key?: unknown; events?: unknown; name?: unknown }): Promise<{ version: number }> {
    const k = typeof body.id === 'string' ? sha256(body.id).toString('hex') : '';
    const r = this.registering.get(k);
    this.registering.delete(k);
    if (!r || this.now() - r.made > MOVE_MS) throw new AccountRefused(404, 'This took too long: start again');
    const record = str(body.record);
    const sealed = str(body.sealed);
    if (!record || !sealed) throw new AccountRefused(400, 'Not a vault');
    const { vaults } = await this.load();
    const now = this.now();
    if (r.change) {
      const v = vaults[r.email];
      if (!v) throw new AccountRefused(404, 'There is no vault at this address');
      Object.assign(v, { record, sealed, version: v.version + 1, changed: now });
      await this.save();
      this.o.log?.('vaults: a vault’s password changed');
      await this.accounts.tell(v.email, `Your vault’s password on ${this.o.name} was changed`,
        `The password of the vault keeping your Kuraa identity on ${this.o.name} was changed.\n\nIf it was not you, someone has your password: take your identity back with your recovery key (Settings › You).`);
      return { version: v.version };
    }
    const events = logOf(body.events);
    const state = events && resolveIdentity(events);
    const key = typeof body.key === 'string' && HEX64.test(body.key) ? body.key : null;
    if (!events || !state || state.disputed || !key) throw new AccountRefused(400, 'Not your identity’s log');
    if (await this.accounts.taken(r.email)) throw new AccountRefused(409, 'This address has an account here already');
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 200) : 'You';
    vaults[r.email] = { email: r.email, user: r.user, record, sealed, version: 1, stretch: VAULT_STRETCH, person: state.id, name, events: state.events, key, openings: [], pending: true, made: now, changed: now };
    await this.save();
    return { version: 1 };
  }

  /**
   * A login begun (opening a vault), by its address, or its identity where the address changed since: OPAQUE's answer.
   * Counted as a wrong password until it is finished. An address with no vault is answered as one with one.
   */
  async openStart(body: { email?: unknown; person?: unknown; request?: unknown; for?: unknown; device?: unknown }): Promise<{ id: string; response: string }> {
    const request = str(body.request);
    const given = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
    if (!request || (!given && typeof body.person !== 'string')) throw new AccountRefused(400, 'Not a login');
    const v = await this.find(given, body.person);
    const email = v?.email ?? given;
    this.accounts.mayTry(email);
    this.accounts.wrongAt(email);
    const { setup } = await this.load();
    await opaque.ready;
    // With no vault, OPAQUE answers as if with one, for a name of its own that is the same at each try.
    const user = v?.user ?? createHmac('sha256', this.fakeKey).update(email).digest('base64url');
    const { serverLoginState, loginResponse } = opaque.server.startLogin({ serverSetup: setup, userIdentifier: user, registrationRecord: v?.record ?? null, startLoginRequest: request });
    const id = token();
    const why = FOR.includes(body.for as OpenedFor) ? (body.for as OpenedFor) : 'act';
    const device = typeof body.device === 'string' && body.device.trim() ? body.device.trim().slice(0, 200) : undefined;
    keepAtMost(this.logins, sha256(id).toString('hex'), { email: v ? v.email : null, asked: email, state: serverLoginState, for: why, ...(device ? { device } : {}), made: this.now() });
    return { id, response: loginResponse };
  }

  /**
   * Whether a login begun a moment ago at this address (`id`), which counted a wrong password, was not finished: an
   * account then signed in to at the same address (a device tries a vault first, then an account) is not counted again.
   * Used up.
   */
  counted(id: unknown, email: string): boolean {
    const k = typeof id === 'string' ? sha256(id).toString('hex') : '';
    const l = this.logins.get(k);
    if (!l || l.asked !== email || this.now() - l.made > MOVE_MS) return false;
    this.logins.delete(k);
    return true;
  }

  /** A login finished: the password was right. The vault, sealed, for the device to open; the opening remembered. */
  async openFinish(body: { id?: unknown; request?: unknown }): Promise<Opened> {
    const k = typeof body.id === 'string' ? sha256(body.id).toString('hex') : '';
    const l = this.logins.get(k);
    this.logins.delete(k);
    const request = str(body.request);
    if (!l || !request || this.now() - l.made > MOVE_MS) throw new AccountRefused(404, 'This took too long: start again');
    await opaque.ready;
    try {
      opaque.server.finishLogin({ serverLoginState: l.state, finishLoginRequest: request });
    } catch {
      throw new AccountRefused(400, 'That address and password do not match');
    }
    const v = l.email ? (await this.load()).vaults[l.email] : undefined;
    if (!v) throw new AccountRefused(400, 'That address and password do not match');
    this.accounts.rightAt(v.email);
    v.openings = [...v.openings, { at: this.now(), for: l.for, ...(l.device ? { device: l.device } : {}) }].slice(-OPENINGS_KEPT);
    await this.save();
    // Each opening mailed, whatever it says it is for (a device's word, which anyone with the password could choose),
    // but the one that shows a vault being made opens.
    if (!v.pending) {
      const who = l.device ?? 'A device';
      await this.accounts.tell(v.email, `${who} opened your vault on ${this.o.name}`,
        `${who} opened the vault keeping your Kuraa identity on ${this.o.name}, with your password, ${OPENED_FOR[l.for]}.\n\nIf it was not you, someone has your password: take your identity back with your recovery key, or move it to a device of yours (Settings › You).`);
    }
    const opened = token();
    keepAtMost(this.opened, sha256(opened).toString('hex'), { email: v.email, made: this.now() });
    return { email: v.email, person: v.person, name: v.name, events: v.events, key: v.key, sealed: v.sealed, version: v.version, opened, openings: v.openings, ...(v.you ? { you: v.you } : {}), ...(v.pending ? { pending: true as const } : {}) };
  }

  /** A new vault kept for good: the device opened it, and the identity's log says its key is the one sealed now. */
  async keep(body: { opened?: unknown; events?: unknown; you?: unknown }): Promise<void> {
    const v = await this.vaultOpened(body.opened);
    const events = logOf(body.events);
    const state = events && resolveIdentity(events, v.person);
    if (!state || state.disputed || state.current !== v.key || !v.pending) throw new AccountRefused(400, 'Your identity is not moved to the key sealed in your vault');
    delete v.pending;
    v.events = state.events;
    const you = youOf(body.you);
    if (you) v.you = you;
    v.changed = this.now();
    await this.save();
    this.o.log?.('vaults: a vault kept, with an identity moved to it');
    await this.accounts.tell(v.email, `Your identity is in a vault on ${this.o.name}`,
      `Your Kuraa identity was moved to a vault on ${this.o.name}, sealed with your password, which ${this.o.name} never sees. Open it with this address and your password on any device.\n\nA forgotten password cannot be reset: your recovery key, which stays yours, takes your identity back.`);
  }

  /**
   * A vault deleted, on the identity's log that shows the key sealed in it is no longer the identity's: taken back to a
   * device (Move…), or recovered with the recovery key. No password: a vault no longer worth anything is no one's secret.
   */
  async remove(body: { email?: unknown; person?: unknown; events?: unknown }): Promise<{ removed: boolean }> {
    const v = await this.find(body.email, body.person);
    if (!v) return { removed: false };
    // The whole log, from its inception: signed through, so only the identity's keys could have made it; longer than
    // the one the vault was kept with (which ends on the move to its key), and on another key now.
    const events = logOf(body.events);
    const s = events && resolveIdentity(events, v.person);
    if (!s || s.disputed || s.current === v.key || s.events.length <= v.events.length) {
      throw new AccountRefused(400, 'Your identity’s log does not move it from the key in this vault');
    }
    const { vaults } = await this.load();
    delete vaults[v.email];
    await this.save();
    this.o.log?.('vaults: a vault deleted, its identity moved from it');
    await this.accounts.tell(v.email, `Your vault on ${this.o.name} was deleted`,
      `Your Kuraa identity is no longer in a vault on ${this.o.name}: it was moved to a device of yours, or recovered. The vault there was deleted.`);
    return { removed: true };
  }

  /** The vault's address changed, by the vault opened a moment ago and the new address proved (as to make an account). */
  async changeEmail(body: { opened?: unknown; proof?: unknown }): Promise<{ email: string }> {
    const v = await this.vaultOpened(body.opened);
    const email = this.accounts.useProof(body.proof, 'make');
    if (await this.accounts.taken(email)) throw new AccountRefused(409, 'That address has an account here already');
    const { vaults } = await this.load();
    const old = v.email;
    delete vaults[old];
    v.email = email;
    v.changed = this.now();
    vaults[email] = v;
    await this.save();
    await this.accounts.tell(old, `Your vault on ${this.o.name} has a new address`,
      `The address of the vault keeping your Kuraa identity on ${this.o.name} was changed to ${email}. Open it with that address from now on.\n\nIf it was not you, someone has your password: take your identity back with your recovery key.`);
    await this.accounts.tell(email, `Your vault on ${this.o.name}`, `This is the address of the vault keeping your Kuraa identity on ${this.o.name} now.`);
    return { email };
  }

  /**
   * Your settings' workspace, handed here by a device of yours (signed with its key, vouched for by the identity's key
   * sealed in the vault), for your devices that open the vault after; kept once.
   */
  async keepYou(body: { email?: unknown; person?: unknown; you?: unknown; key?: unknown; sig?: unknown; vouch?: unknown; name?: unknown }): Promise<{ kept: boolean }> {
    const v = await this.find(body.email, body.person);
    const you = youOf(body.you);
    if (!v || v.pending || !you || typeof body.key !== 'string' || !HEX64.test(body.key) || typeof body.vouch !== 'string' || typeof body.name !== 'string') throw new AccountRefused(403, 'Not a device of this vault’s person');
    if (!vouchedBy(v, body.key, body.name, body.vouch)) throw new AccountRefused(403, 'Not a device of this vault’s person');
    if (typeof body.sig !== 'string' || !verifyHex(body.key, accountYouMessage(this.o.serverKey, v.email, JSON.stringify(body.you)), body.sig)) throw new AccountRefused(403, 'Not signed by that device');
    if (v.you) return { kept: false };
    v.you = you;
    await this.save();
    return { kept: true };
  }

  /**
   * When the vault was opened, and for what, for a device of its person's (0620): signed by that device's key, vouched
   * for by the key sealed in the vault, a moment ago. So an opening the person did not make is seen.
   */
  async openings(body: { email?: unknown; person?: unknown; key?: unknown; vouch?: unknown; name?: unknown; at?: unknown; sig?: unknown }): Promise<{ email: string; openings: Vault['openings'] }> {
    const v = await this.find(body.email, body.person);
    const refused = new AccountRefused(403, 'Not a device of this vault’s person');
    if (!v || v.pending || typeof body.key !== 'string' || !HEX64.test(body.key) || typeof body.vouch !== 'string' || typeof body.name !== 'string' || typeof body.sig !== 'string') throw refused;
    if (typeof body.at !== 'number' || Math.abs(this.now() - body.at) > ASKED_MS) throw new AccountRefused(400, 'This device’s clock is too far from the server’s');
    if (!vouchedBy(v, body.key, body.name, body.vouch)) throw refused;
    if (!verifyHex(body.key, vaultOpeningsMessage(this.o.serverKey, v.person, body.key, body.at), body.sig)) throw refused;
    return { email: v.email, openings: v.openings };
  }

  /** The vaults, for whoever runs the server: address, identity, name, when made. */
  async list(): Promise<{ email: string; person: string; name: string; made: number; pending: boolean }[]> {
    // Read as it is, without making the server's OPAQUE setup where there is none yet.
    const kept: { vaults?: Record<string, Vault> } = this.kept ? await this.kept : await readFile(this.o.file, 'utf8').then((t) => JSON.parse(t) as { vaults?: Record<string, Vault> }, () => ({}));
    return Object.values(kept.vaults ?? {}).map((v: Vault) => ({ email: v.email, person: v.person, name: v.name, made: v.made, pending: !!v.pending }));
  }

  /** Registrations, logins and openings gone stale; vaults never kept, given up. */
  forget(): void {
    const now = this.now();
    for (const m of [this.registering, this.logins, this.opened] as Map<string, { made: number }>[]) for (const [k, x] of m) if (now - x.made > MOVE_MS) m.delete(k);
    void this.kept?.then(async (k) => {
      const stale = Object.values(k.vaults).filter((v) => v.pending && now - v.made > MOVE_MS);
      for (const v of stale) delete k.vaults[v.email];
      if (stale.length) await this.save();
    }).catch(() => undefined);
  }
}
