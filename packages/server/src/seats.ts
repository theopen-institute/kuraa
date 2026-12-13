// Seats (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md): each person signed in to a
// server has a seat there, a computer of theirs on the server. Its signing key is theirs, as their
// identity says: vouched for by the device holding it (Vouched: this server made one of their
// devices, 0702), or by the identity an account here keeps (0611). Its workspaces are
// copies of its own, synced from the server's over the peer protocol, so it holds what any computer
// of theirs would: the workspace's own files and the spaces they read (Policy.mayRead), never more.
//
// A seat is a hub of its own, in the server's process, run while its person uses it: started when
// they sign in, stopped a while after the last request; its own folder, person and key, never the
// server's or this computer's (KURAA_PERSON is never read for it). What the browser sees is that
// hub, through the web side (web.ts), which keeps its access code.
//
//   seats/index.json              each seat: its id, its person, their name, how it is theirs
//   seats/<id>/signing.json       its signing key
//   seats/<id>/vouch.json         their identity's word for the key; revoked.json beside it
//   seats/<id>/passkeys.json      the passkeys that sign in to it
//   seats/<id>/sessions.json      its sessions, by the hash of each one's token
//   seats/<id>/workspaces/        its hub's folder; devices/ its device keys, by workspace
//   seats/<id>/you/               its person's settings' store (0384), taken from their devices
//   seats/<id>/you-source.json    where to take it from: their identity's word, with the vouch (nothing sealed)
//   seats/<id>/vault.json         what tells its vault key, and an account's wrap of it (0709, seatVault.ts)
//   seats/<id>/keys.json          its secret keys and credentials, each sealed by that key: the files above keep only
//                                 their public halves, and the hub runs only once its person opens the vault key
import { createHash, randomBytes } from 'node:crypto';
import crypto from 'hypercore-crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { standardFeatures, standardManifests } from '@kuraa-writer/features';
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatManifests, standardFormatServices } from '@kuraa-writer/formats/host';
import { standardLanguages } from '@kuraa-writer/language-en';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '@kuraa-writer/run-components';
import { boxKeys, checkVouched, forgetHeld, forSeat, keepBoxKeys, logGoesOn, moveCredentialsToStore, newBoxKeys, readVouched, SIGNING, startHub, storedPair, useFolderKeyStore, writePrivate, type BoxKeys, type Hub, type KeyPair, type PeerOptions, type RunningHub, type SeatServer, type Vouched, type YouSource } from '@kuraa-writer/host';
import { ACCOUNT_WRAP, isSeatVault, newSeatVault, passkeyWrap, readSeatVault, SeatKeyStore, SeatLocked, sessionWrap, unwrapSeat, wrapSeat, writeSeatVault } from './seatVault.js';
import { NO_PRF } from './vault.js';

export interface SeatEntry {
  id: string;
  /** Their identity's id. */
  person: string;
  name: string;
  /** How it is theirs: their identity's word for its key (0702: the browser and held kinds of 0174 are gone). */
  kind: 'vouched';
  created: number;
}

/** A passkey that signs in to a seat (WebAuthn): its credential id and public key (base64url), as SimpleWebAuthn keeps them. */
export interface Passkey {
  id: string;
  publicKey: string;
  counter: number;
  transports?: string[];
  created: number;
  lastUsed: number | null;
  /** What made it, as its browser said (the user agent, short). */
  label: string;
  /** The seat's vault key wrapped by this passkey's PRF (0709): signing in with it opens the seat's keys. */
  vault?: string;
}

/** A session: the hash of its token (the cookie holds the token), when it began, was last used, and from what browser. */
export interface Session {
  hash: string;
  created: number;
  seen: number;
  label: string;
  /** Signed in as on a shared or public computer (0173): nothing kept in the browser, and a shorter life. */
  shared?: true;
  /**
   * When its person last showed it was them: signing in, or their passkey used again (web.ts, `/confirm`). What
   * changes how the seat is signed in to (a passkey added or removed, a browser approved) asks for it lately.
   */
  verified?: number;
  /** The passkey it was signed in with, if one: removing that passkey ends it. */
  credential?: string;
  /** That passkey made as it signed in (by a device's link, or an account's page). */
  made?: true;
  /** The seat's vault key wrapped by the session's token (0709): the cookie starts the seat's hub, with no passkey each time. */
  vault?: string;
}

/** How long a session lasts unused, and at most (0170). */
export const SESSION_IDLE_MS = 14 * 24 * 3600_000;
export const SESSION_MOST_MS = 60 * 24 * 3600_000;
/** The same on a shared computer (0173): its page open counts as used, so these end a page left closed, or open all day. */
export const SHARED_SESSION_IDLE_MS = 30 * 60_000;
export const SHARED_SESSION_MOST_MS = 12 * 3600_000;
/** How long a seat's hub runs after its last request, with no room open. */
const IDLE_MS = 15 * 60_000;
/** How long, at most, a seat runs on after its last request for work its person started there (0710): a run, a render. */
export const WORK_MOST_MS = 24 * 3600_000;
/** How often the server's workspaces its person is in are looked for in a running seat. */
const LOOK_MS = 5 * 60_000;

export interface SeatsOptions {
  /** The server's folder: seats go in `seats/` there. */
  data: string;
  /** The server's hub: the workspaces seats copy from. */
  server: Hub;
  /** The web client, served by each seat's hub. */
  staticDir?: string;
  /** This server as a seat's person's Your servers shows it (0539): its name and key, and what it counts them as. */
  here?: (person: string) => SeatServer | null;
  /** What the server is called, in seats' device names (`On <name>`). */
  name: string;
  /** How seats reach the network: as the server does (its DHT nodes, relays), on no local network. */
  peers: Pick<PeerOptions, 'bootstrap' | 'relays'>;
  /**
   * Whether each seat keeps its person's backups (0382; the server's `--no-seat-backups` turns it off): as a computer of
   * theirs does, with tokens they give it, kept in the seat's folder, to https addresses on the internet alone.
   */
  backups?: boolean;
  /**
   * Whether each seat keeps its person's credentials (0385, 0427 §5; the server's `--no-seat-credentials` turns it
   * off): a reMarkable paired in the seat as on a computer of theirs, and each feature's credential that says `seat:
   * true`, kept in the seat's folder, which the server can read. Off, a seat has no devices at all.
   */
  credentials?: boolean;
  /** Tests: how soon a seat's hub stops, and its hosts' timings. */
  idleMs?: number;
  timings?: Record<string, number>;
  log?: (m: string) => void;
}

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');
/** The turn of the list of seats (`inTurn`), which no seat's id (hex) is. */
const LIST = 'list';
/** A seat's files kept in memory too (`Seats.lists`). */
const LIST_FILES = ['passkeys.json', 'sessions.json'] as const;
type ListFile = (typeof LIST_FILES)[number];
const SEAT_ID = /^[0-9a-f]{16}$/;
/** A session's cookie: its seat's id, and its token. */
const COOKIE = /^([0-9a-f]{16})\.([A-Za-z0-9_-]{43})$/;
/** A seat's signing keys (its own, each workspace's device key): never made anew where its sealed store has lost one. */
const SEAT_SIGNING = { ...SIGNING, lost: 'refuse' as const };
const seatKey = (file: string): Promise<KeyPair> => storedPair(file, SEAT_SIGNING, () => crypto.keyPair());

/** How long a key for a seat not yet made is kept for its person's word (0702). */
const DEVICE_KEY_MS = 10 * 60_000;

export class Seats {
  private entries: SeatEntry[] = [];
  private readonly running = new Map<string, { hub: RunningHub; seen: number; sockets: number; looked: number }>();
  private readonly starting = new Map<string, Promise<RunningHub>>();
  /** Seats' hubs stopping: one is started again only once its last has stopped (never two on one folder). */
  private readonly stopping = new Map<string, Promise<void>>();
  /** Told when a seat's sessions end (signing out, everywhere else too; a passkey removed; a recovery; the seat removed). */
  private readonly ended: ((id: string) => Promise<void>)[] = [];
  private sweep: NodeJS.Timeout | null = null;
  private readonly root: string;
  /**
   * Each seat's files (and, under `LIST`, the list of seats) changed one at a time: read, changed and written back in
   * one turn, so that none writes back what it read before another's change (a session ended, brought back).
   */
  private readonly turns = new Map<string, Promise<unknown>>();
  /**
   * Each seat's passkeys and sessions as on the disk (`<id>/<file>`), read from it once (0613 2H: not at every request
   * and sign-in): written through in the seat's turn (`writeList`), on the disk first, so this is never ahead of it.
   */
  private readonly lists = new Map<string, Promise<readonly unknown[]>>();
  /** Keys for seats not yet made, by person (0702: asked for before their identity's word for it comes), with their box keys. */
  private readonly pendingDevices = new Map<string, { key: KeyPair; box: BoxKeys; at: number }>();
  /** New seats' vault keys (0709), kept a while for the first passkey their person makes, which wraps it. */
  private readonly fresh = new Map<string, { vault: Buffer; at: number }>();

  constructor(private readonly o: SeatsOptions) {
    this.root = join(o.data, 'seats');
  }

  private log(m: string): void {
    this.o.log?.(`seats: ${m}`);
  }

  async start(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    try {
      const list = JSON.parse(await readFile(join(this.root, 'index.json'), 'utf8')) as SeatEntry[];
      // Seats of the kinds before 0702 (`browser`, `held`) are not taken: their person makes the server a device again.
      this.entries = Array.isArray(list) ? list.filter((e) => e && SEAT_ID.test(e.id) && typeof e.person === 'string' && e.kind === 'vouched') : [];
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Not taken for none (0099): set aside, said, and the seats' folders still there.
        await rename(join(this.root, 'index.json'), join(this.root, `index.json.damaged-${Date.now()}`)).catch(() => undefined);
        this.log(`the list of seats could not be read (${(e as Error).message}): set aside, as index.json.damaged-…`);
      }
      this.entries = [];
    }
    this.sweep = setInterval(() => void this.sweepNow().catch((e: Error) => this.log(`could not look over the seats: ${e.message}`)), 60_000);
    this.sweep.unref();
  }

  async close(): Promise<void> {
    if (this.sweep) clearInterval(this.sweep);
    await Promise.all([...this.starting.values()].map((p) => p.catch(() => undefined)));
    await Promise.all([...this.stopping.values()]);
    await Promise.all([...this.running.values()].map((r) => r.hub.close().catch(() => undefined)));
    this.running.clear();
  }

  /** `fn`, once every change to `key` asked for before it is done: what it reads, it reads after them. */
  private inTurn<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const p = (this.turns.get(key) ?? Promise.resolve()).then(fn);
    const after = p.then(() => undefined, () => undefined);
    this.turns.set(key, after);
    void after.then(() => {
      if (this.turns.get(key) === after) this.turns.delete(key);
    });
    return p;
  }

  private async save(): Promise<void> {
    await writePrivate(join(this.root, 'index.json'), JSON.stringify(this.entries, null, 1));
  }

  list(): SeatEntry[] {
    return [...this.entries];
  }

  get(id: string): SeatEntry | null {
    return this.entries.find((e) => e.id === id) ?? null;
  }

  byPerson(person: string): SeatEntry | null {
    return this.entries.find((e) => e.person === person) ?? null;
  }

  private dir(id: string): string {
    if (!SEAT_ID.test(id)) throw new Error('Not a seat');
    return join(this.root, id);
  }

  /** The public half a key file names (hex), read without its secret, which is sealed (0709). */
  private async publicIn(file: string): Promise<string> {
    const v = JSON.parse(await readFile(file, 'utf8')) as { publicKey?: unknown };
    if (typeof v?.publicKey !== 'string' || !/^[0-9a-f]{64}$/.test(v.publicKey)) throw new Error(`${file} names no key`);
    return v.publicKey;
  }

  /** A seat's signing key, its public half (hex). */
  signingKey(id: string): Promise<string> {
    return this.publicIn(join(this.dir(id), 'signing.json'));
  }

  /** A seat's box key (0454), beside its signing key, its public half (hex): named in its person's statement for it as a device (0702). */
  boxKey(id: string): Promise<string> {
    return this.publicIn(join(this.dir(id), 'box.json'));
  }

  // Its vault (0709) -----------------------------------------------------------

  private prefix(id: string): string {
    return `seat/${id}/`;
  }

  /** The seat's folder given its sealed store, opened by `vault`. */
  private useStore(id: string, vault: Buffer): void {
    useFolderKeyStore(this.dir(id), new SeatKeyStore(this.dir(id), id, vault), { prefix: this.prefix(id), log: (m) => this.log(m) });
  }

  /** Its store taken back, with every secret of it this process held. */
  private dropStore(id: string): void {
    useFolderKeyStore(this.dir(id), null, { prefix: this.prefix(id) });
    forgetHeld(this.prefix(id));
  }

  /** A new seat's vault key, while its first passkey may still wrap it. */
  private freshVault(id: string): Buffer | null {
    const f = this.fresh.get(id);
    if (f && Date.now() - f.at <= DEVICE_KEY_MS) return f.vault;
    this.fresh.delete(id);
    return null;
  }

  /** The seat's secrets still in their files moved into its sealed store: as it is made, or as a seat from before 0709 is sealed. */
  private async sealKeys(id: string, vault: Buffer): Promise<void> {
    const dir = this.dir(id);
    const running = this.running.has(id) || this.starting.has(id);
    this.useStore(id, vault);
    try {
      await seatKey(join(dir, 'signing.json'));
      await boxKeys(join(dir, 'person.json'));
      for (const n of (await readdir(join(dir, 'devices')).catch(() => [] as string[])).filter((x) => x.endsWith('.json'))) await seatKey(join(dir, 'devices', n));
      await moveCredentialsToStore(join(dir, 'credentials'));
    } finally {
      if (!running) this.dropStore(id);
    }
  }

  /**
   * The seat's vault key, as its person opens it: by a new seat's own (`fresh`: its first passkey not yet made), by the
   * PRF of `passkey` where that passkey wraps it, or by the vouching account's vault key. A seat from before 0709 is
   * sealed now, where they bring a way to open it again (a PRF, an account's key), its sessions that could not open it
   * ended but `keep`'s (the asking one's cookie), wrapped by it. null: a seat from before, with no such way brought (left
   * as it is, its person asked to add a passkey that can). Thrown (SeatLocked) where nothing given opens it.
   */
  async unlock(id: string, o: { passkey?: string; prf?: Buffer | null; account?: Buffer | null; keep?: string } = {}): Promise<Buffer | null> {
    const file = await readSeatVault(this.dir(id));
    if (!file) return o.prf || o.account ? this.sealNow(id, o.keep) : null;
    const fresh = this.freshVault(id);
    if (isSeatVault(id, file, fresh)) return fresh;
    if (o.passkey) {
      const p = (await this.kept<Passkey>(id, 'passkeys.json')).find((x) => x.id === o.passkey);
      const v = unwrapSeat(id, file, p?.vault, o.prf ?? null, passkeyWrap(o.passkey));
      if (v) return v;
    }
    const v = unwrapSeat(id, file, file.account, o.account ?? null, ACCOUNT_WRAP);
    if (v) return v;
    throw new SeatLocked(o.passkey && !o.prf && !o.account ? NO_PRF : undefined);
  }

  /** A seat from before 0709 sealed now (`unlock`), by a vault key of its own. */
  private async sealNow(id: string, keep?: string): Promise<Buffer> {
    const token = keep ? COOKIE.exec(keep)?.[2] : undefined;
    const { vault, ended } = await this.inTurn(id, async () => {
      const dir = this.dir(id);
      if (await readSeatVault(dir)) throw new SeatLocked('Your keys on this server were sealed just now, by another sign-in: sign in again');
      const made = newSeatVault(id);
      // Its file first: a key moved into the store is never in a store nothing tells the key of.
      await writeSeatVault(dir, made.file);
      await this.sealKeys(id, made.vault);
      const list = await this.readList<Session>(id, 'sessions.json');
      const left = token ? list.filter((s) => s.hash === hashOf(token)).map((s) => ({ ...s, vault: wrapSeat(id, made.vault, Buffer.from(token, 'base64url'), sessionWrap(s.hash)) })) : [];
      await this.writeList(id, 'sessions.json', left);
      return { vault: made.vault, ended: left.length < list.length };
    });
    this.log(`${this.get(id)?.name ?? id}'s seat: its keys sealed by their passkeys`);
    if (ended) await this.sessionsEnded(id);
    return vault;
  }

  /** Ways to open the seat's vault key again kept: `passkey`'s, by its PRF; the vouching account's, by its vault key. */
  async keepWays(id: string, vault: Buffer, o: { passkey?: string; prf?: Buffer | null; account?: Buffer | null }): Promise<void> {
    await this.inTurn(id, async () => {
      const dir = this.dir(id);
      const file = await readSeatVault(dir);
      if (!file || !isSeatVault(id, file, vault)) return;
      if (o.passkey && o.prf) {
        const list = await this.readList<Passkey>(id, 'passkeys.json');
        const p = list.find((x) => x.id === o.passkey);
        if (p) {
          p.vault = wrapSeat(id, vault, o.prf, passkeyWrap(p.id));
          await this.writeList(id, 'passkeys.json', list);
          this.fresh.delete(id);
        }
      }
      if (o.account) {
        await writeSeatVault(dir, { ...file, account: wrapSeat(id, vault, o.account, ACCOUNT_WRAP) });
        this.fresh.delete(id);
      }
    });
  }

  /**
   * The account that vouched for `person`'s seat deleted (0709: their identity moved off, or recovered from): its wrap of
   * the seat's vault key taken out, so that only their passkeys and sessions open the seat from now on.
   */
  async accountGone(person: string): Promise<void> {
    const e = this.byPerson(person);
    if (!e) return;
    await this.inTurn(e.id, async () => {
      const file = await readSeatVault(this.dir(e.id)).catch(() => null);
      if (!file?.account) return;
      const { account: _, ...rest } = file;
      await writeSeatVault(this.dir(e.id), rest);
    });
  }

  /** Whether the seat's keys are sealed (0709), and which of its passkeys open them. */
  async sealedBy(id: string): Promise<{ sealed: boolean; passkeys: Set<string> }> {
    const sealed = !!(await readSeatVault(this.dir(id)).catch(() => null));
    return { sealed, passkeys: new Set((await this.kept<Passkey>(id, 'passkeys.json')).filter((p) => typeof p.vault === 'string').map((p) => p.id)) };
  }

  /** The vault key a session's token opens: what starts its seat's hub. null where none (a seat, or a session, from before 0709). */
  async sessionVault(cookie: string | undefined): Promise<Buffer | null> {
    const m = cookie ? COOKIE.exec(cookie) : null;
    if (!m || !this.get(m[1]!)) return null;
    const file = await readSeatVault(this.dir(m[1]!)).catch(() => null);
    if (!file) return null;
    const hash = hashOf(m[2]!);
    const s = (await this.kept<Session>(m[1]!, 'sessions.json')).find((x) => x.hash === hash);
    return unwrapSeat(m[1]!, file, s?.vault, Buffer.from(m[2]!, 'base64url'), sessionWrap(hash));
  }

  /**
   * A person's seat, while it can still be opened: one whose keys nothing opens any more (sealed, and no passkey, account
   * nor new seat's key wraps its vault key: its first passkey never made) removed first, for a new one in its place.
   */
  private async seatOf(person: string): Promise<SeatEntry | null> {
    const e = this.byPerson(person);
    if (!e) return null;
    const file = await readSeatVault(this.dir(e.id)).catch(() => null);
    if (!file || file.account || this.freshVault(e.id) || (await this.kept<Passkey>(e.id, 'passkeys.json')).some((p) => typeof p.vault === 'string')) return e;
    this.log(`${e.name}'s seat could not be opened any more (no passkey of theirs seals its keys): removed, for a new one`);
    await this.remove(e.id);
    return null;
  }

  /**
   * A person's seat approved from their own computer (0170): their identity's word
   * for its key. Made, with `pending` as its key, if they have none; else its vouch
   * is replaced (their name, or their identity's key, changed). Running, it is
   * started again, to say so in each workspace. `you`: their settings' store, as their computer gave it (0384), for the
   * seat to take from it; kept until approved again with another.
   */
  async approve(v: Vouched, you: YouSource | null = null): Promise<SeatEntry> {
    const e = await this.inTurn(LIST, async () => {
      let e = this.byPerson(v.id);
      // Its keys: the seat's, or those kept for it a while (deviceKey, deviceBox), which its person's word names.
      const asked = e ? null : this.pendingDevices.get(v.id);
      if (!e && (!asked || Date.now() - asked.at > DEVICE_KEY_MS)) throw new Error('This was asked too long ago: start again');
      const key = e ? await this.signingKey(e.id) : asked!.key.publicKey.toString('hex');
      const box = e ? await this.boxKey(e.id) : asked!.box.publicKey.toString('hex');
      const checked = checkVouched(v, key, box);
      if ('why' in checked) throw new Error(checked.why);
      // Never an older word than the seat has (0453, C1): its log goes on from the one kept.
      const kept = e ? await readFile(join(this.dir(e.id), 'vouch.json'), 'utf8').then((t) => (JSON.parse(t) as Vouched).events, () => null) : null;
      if (kept && !logGoesOn(checked.vouched.events, kept)) throw new Error('Your identity has changed since this approval was made (recovered, or moved): approve again from a device that has it as it is now');
      if (!e) {
        e = { id: randomBytes(8).toString('hex'), person: v.id, name: v.name, kind: 'vouched', created: Date.now() };
        await mkdir(this.dir(e.id), { recursive: true, mode: 0o700 });
        // Sealed as it is made (0709), by a vault key of its own, kept a while for the first passkey its person makes.
        const made = newSeatVault(e.id);
        await writeSeatVault(this.dir(e.id), made.file);
        await writePrivate(join(this.dir(e.id), 'signing.json'), JSON.stringify({ publicKey: key, secretKey: asked!.key.secretKey.toString('hex') }));
        await keepBoxKeys(join(this.dir(e.id), 'person.json'), asked!.box);
        await this.sealKeys(e.id, made.vault);
        this.fresh.set(e.id, { vault: made.vault, at: Date.now() });
        this.pendingDevices.delete(v.id);
        this.entries.push(e);
      }
      e.name = v.name;
      await writePrivate(join(this.dir(e.id), 'vouch.json'), JSON.stringify(v));
      if (you) await writePrivate(join(this.dir(e.id), 'you-source.json'), JSON.stringify(you));
      await this.save();
      return e;
    });
    // Started again with it, next used: not waited for here (`stop`).
    void this.stop(e.id);
    this.log(`${e.name}'s seat approved from their computer`);
    return e;
  }

  /**
   * The key this server signs with as one of `person`'s devices (0702): their seat's, else one kept for them a while
   * (10 minutes), for their identity's word to name.
   */
  async deviceKey(person: string): Promise<string> {
    const e = await this.seatOf(person);
    return e ? this.signingKey(e.id) : this.pendingFor(person).key.publicKey.toString('hex');
  }

  /** The box key (its public half, hex) of the seat `deviceKey` names (0702: named in their statement for it as a device). */
  async deviceBox(person: string): Promise<string> {
    const e = await this.seatOf(person);
    return e ? this.boxKey(e.id) : this.pendingFor(person).box.publicKey.toString('hex');
  }

  /** The keys kept a while for a person's seat not yet made. */
  private pendingFor(person: string): { key: KeyPair; box: BoxKeys; at: number } {
    const now = Date.now();
    for (const [k, p] of this.pendingDevices) if (now - p.at > DEVICE_KEY_MS) this.pendingDevices.delete(k);
    let p = this.pendingDevices.get(person);
    if (!p) {
      if (this.pendingDevices.size >= 1000) this.pendingDevices.delete(this.pendingDevices.keys().next().value!);
      p = { key: crypto.keyPair(), box: newBoxKeys(), at: now };
      this.pendingDevices.set(person, p);
    }
    return p;
  }

  /**
   * This server made one of `person`'s devices (0702), by their identity's word for the key `deviceKey` gave: a word
   * unmarked (a device of theirs, as their phone is, never held), for their identity alone. Their seat made with it, or
   * its word replaced; `you`: their settings' store to take (0384).
   */
  async makeDevice(person: string, given: unknown, you: unknown): Promise<SeatEntry> {
    const e = this.byPerson(person);
    const pending = e ? null : this.pendingDevices.get(person);
    if (!e && (!pending || Date.now() - pending.at > DEVICE_KEY_MS)) throw new Error('This was asked too long ago: start again');
    const key = e ? await this.signingKey(e.id) : pending!.key.publicKey.toString('hex');
    const box = e ? await this.boxKey(e.id) : pending!.box.publicKey.toString('hex');
    const checked = checkVouched(given, key, box);
    if ('why' in checked) throw new Error(checked.why);
    // As a device, naming its box key (0702), never held.
    if (checked.vouched.held || checked.vouched.box !== box || checked.vouched.id !== person) throw new Error('Your identity’s word for this server cannot be read: update Kuraa on the device that holds your identity, and start again');
    return this.approve(checked.vouched, forSeat(you));
  }

  /** Their identity's word for the seat's key. */
  async vouched(id: string): Promise<Vouched | null> {
    if (!this.get(id)) return null;
    try {
      return readVouched(JSON.parse(await readFile(join(this.dir(id), 'vouch.json'), 'utf8')), await this.signingKey(id));
    } catch {
      return null;
    }
  }

  /** A seat, its folder and all it holds, gone (blocked; or made for a sign-up that did not finish). */
  async remove(id: string): Promise<void> {
    await this.stop(id);
    this.fresh.delete(id);
    await this.inTurn(LIST, async () => {
      this.entries = this.entries.filter((e) => e.id !== id);
      await this.save();
    });
    await this.inTurn(id, async () => {
      await rm(this.dir(id), { recursive: true, force: true, maxRetries: 5 });
      this.forgetLists(id);
    });
    await this.sessionsEnded(id);
  }

  // Passkeys and sessions ----------------------------------------------------

  /**
   * Call `fn` whenever sessions of a seat end, once what is left is on the disk: the web side closes the WebSockets
   * those sessions opened, which a session's ending does not reach of itself (they are let in once, as they open).
   */
  onSessionsEnded(fn: (id: string) => Promise<void>): void {
    this.ended.push(fn);
  }

  private async sessionsEnded(id: string): Promise<void> {
    await Promise.all(this.ended.map((fn) => fn(id).catch((e: Error) => this.log(`could not close what ended sessions had open: ${e.message}`))));
  }

  /** A seat's list as kept (`lists`), read from the disk the first time: not to be changed (`readList` gives a copy). */
  private kept<T>(id: string, file: ListFile): Promise<readonly T[]> {
    const key = `${id}/${file}`;
    let list = this.lists.get(key);
    if (!list) {
      const read: Promise<readonly unknown[]> = readFile(join(this.dir(id), file), 'utf8').then((text) => {
        const v = JSON.parse(text) as unknown;
        return Array.isArray(v) ? v : [];
      }).catch((e: NodeJS.ErrnoException) => {
        // None yet, where there is no file. Where it could not be read (or not as JSON): none now, read again next time.
        if (e.code !== 'ENOENT' && this.lists.get(key) === read) this.lists.delete(key);
        return [];
      });
      this.lists.set(key, (list = read));
    }
    return list as Promise<readonly T[]>;
  }

  /** A seat's list, a copy of its own to change and write back (`writeList`). */
  private async readList<T>(id: string, file: ListFile): Promise<T[]> {
    return structuredClone(await this.kept<T>(id, file)) as T[];
  }

  /** A seat's list written, on the disk first, then kept: in the seat's turn. */
  private async writeList(id: string, file: ListFile, list: readonly unknown[]): Promise<void> {
    await writePrivate(join(this.dir(id), file), JSON.stringify(list, null, 1));
    this.lists.set(`${id}/${file}`, Promise.resolve(structuredClone(list)));
  }

  /** A seat's lists no longer kept (its folder rewritten or removed): read from the disk again when next asked for. */
  private forgetLists(id: string): void {
    for (const f of LIST_FILES) this.lists.delete(`${id}/${f}`);
  }

  passkeys(id: string): Promise<Passkey[]> {
    return this.readList<Passkey>(id, 'passkeys.json');
  }

  /** A passkey added; `vault`, `prf`: the seat's vault key wrapped by its PRF (0709), so that it opens the seat's keys. */
  addPasskey(id: string, p: Passkey, o: { vault?: Buffer | null; prf?: Buffer | null } = {}): Promise<void> {
    return this.inTurn(id, async () => {
      const list = (await this.passkeys(id)).filter((x) => x.id !== p.id);
      const { vault: _, ...rest } = p;
      list.push(o.vault && o.prf ? { ...rest, vault: wrapSeat(id, o.vault, o.prf, passkeyWrap(p.id)) } : rest);
      await this.writeList(id, 'passkeys.json', list);
      if (o.vault && o.prf) this.fresh.delete(id);
    });
  }

  /**
   * A passkey removed (never the last), with the sessions it signed in, but `keep`'s (the asking one). `taken`: removed
   * from the account it is also of (0709), so from here whatever is left.
   */
  async removePasskey(id: string, credential: string, o: { keep?: string; taken?: boolean } = {}): Promise<void> {
    const ended = await this.inTurn(id, async () => {
      const list = await this.passkeys(id);
      if (!o.taken && list.length <= 1 && list.some((p) => p.id === credential)) throw new Error('This is your only passkey here: add another first');
      // Nor the last that opens the seat's keys (0709), where no account's key does: nothing would start it again.
      const file = await readSeatVault(this.dir(id)).catch(() => null);
      if (!o.taken && file && !file.account && list.some((p) => p.id === credential && p.vault) && !list.some((p) => p.id !== credential && p.vault)) {
        throw new Error('This is your only passkey that opens your keys here: add another first');
      }
      await this.writeList(id, 'passkeys.json', list.filter((p) => p.id !== credential));
      // And wherever it signed in, but where it is being removed from: whoever had it is signed out.
      const keep = o.keep ? hashOf(o.keep.replace(/^[0-9a-f]{16}\./, '')) : null;
      const sessions = await this.readList<Session>(id, 'sessions.json');
      const left = sessions.filter((s) => s.credential !== credential || s.hash === keep);
      if (left.length === sessions.length) return false;
      await this.writeList(id, 'sessions.json', left);
      return true;
    });
    if (ended) await this.sessionsEnded(id);
  }

  /** The seat and passkey a credential id is for, if any. */
  async findPasskey(credential: string): Promise<{ seat: SeatEntry; passkey: Passkey } | null> {
    for (const seat of this.entries) {
      const passkey = (await this.kept<Passkey>(seat.id, 'passkeys.json')).find((p) => p.id === credential);
      if (passkey) return { seat, passkey: structuredClone(passkey) };
    }
    return null;
  }

  /** Note a passkey used (its counter, when). */
  usedPasskey(id: string, credential: string, counter: number): Promise<void> {
    return this.inTurn(id, async () => {
      const list = await this.passkeys(id);
      const p = list.find((x) => x.id === credential);
      if (!p) return;
      p.counter = counter;
      p.lastUsed = Date.now();
      await this.writeList(id, 'passkeys.json', list);
    });
  }

  /**
   * A new session for a seat: its token, for the cookie (only its hash kept). Its person has just shown it is them;
   * `credential`, the passkey they did it with (`made` there and then).
   */
  async newSession(id: string, label: string, o: { shared?: boolean; credential?: string; made?: boolean; unverified?: boolean; vault?: Buffer | null } = {}): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.inTurn(id, async () => {
      const now = Date.now();
      const list = (await this.readList<Session>(id, 'sessions.json')).filter((s) => live(s, now));
      list.push({
        hash: hashOf(token), created: now, seen: now, label: label.slice(0, 120), ...(o.unverified ? {} : { verified: now }),
        ...(o.shared ? { shared: true as const } : {}), ...(o.credential ? { credential: o.credential, ...(o.made ? { made: true as const } : {}) } : {}),
        // Its cookie opens the seat's keys (0709) while it lasts.
        ...(o.vault ? { vault: wrapSeat(id, o.vault, Buffer.from(token, 'base64url'), sessionWrap(hashOf(token))) } : {}),
      });
      await this.writeList(id, 'sessions.json', list);
    });
    return `${id}.${token}`;
  }

  /** A session's person has shown again that it is them (their passkey, with user verification). */
  async verified(cookie: string): Promise<void> {
    const m = /^([0-9a-f]{16})\.([A-Za-z0-9_-]{43})$/.exec(cookie);
    if (!m || !this.get(m[1]!)) return;
    await this.inTurn(m[1]!, async () => {
      const list = await this.readList<Session>(m[1]!, 'sessions.json');
      const s = list.find((x) => x.hash === hashOf(m[2]!));
      if (!s) return;
      s.verified = Date.now();
      await this.writeList(m[1]!, 'sessions.json', list);
    });
  }

  /** The seat a session's token is for, while it lasts (as `sessionOf`). */
  async session(cookie: string | undefined): Promise<SeatEntry | null> {
    return (await this.sessionOf(cookie))?.seat ?? null;
  }

  /**
   * The seat a session's token is for, and the session, while it lasts: noted as seen (on the
   * disk at most once an hour, so a busy page does not write at every request; each minute, for
   * a shared computer's, whose life unused is shorter).
   */
  async sessionOf(cookie: string | undefined): Promise<{ seat: SeatEntry; session: Session } | null> {
    const m = cookie ? /^([0-9a-f]{16})\.([A-Za-z0-9_-]{43})$/.exec(cookie) : null;
    const seat = m ? this.get(m[1]!) : null;
    if (!m || !seat) return null;
    const hash = hashOf(m[2]!);
    const s = (await this.kept<Session>(seat.id, 'sessions.json')).find((x) => x.hash === hash);
    if (!s || !live(s, Date.now())) return null;
    if (Date.now() - s.seen <= (s.shared ? 60_000 : 3600_000)) return { seat, session: { ...s } };
    // Noted as seen in its turn, in the list as it is then: a session ended meanwhile stays ended.
    return this.inTurn(seat.id, async () => {
      const now = Date.now();
      const list = await this.readList<Session>(seat.id, 'sessions.json');
      const s = list.find((x) => x.hash === hash);
      if (!s || !live(s, now)) return null;
      s.seen = now;
      await this.writeList(seat.id, 'sessions.json', list.filter((x) => live(x, now))).catch(() => undefined);
      return { seat, session: s };
    });
  }

  async sessions(id: string): Promise<Session[]> {
    const now = Date.now();
    return (await this.readList<Session>(id, 'sessions.json')).filter((s) => live(s, now));
  }

  /** End a session (signing out), or all of a seat's but `keep` (signing out everywhere else), or all. */
  async endSessions(id: string, o: { only?: string; keep?: string } = {}): Promise<void> {
    const token = (c?: string) => (c ? /^[0-9a-f]{16}\.(.+)$/.exec(c)?.[1] : undefined);
    const only = token(o.only);
    const keep = token(o.keep);
    await this.inTurn(id, async () => {
      const list = await this.readList<Session>(id, 'sessions.json');
      const left = list.filter((s) => (only ? s.hash !== hashOf(only) : keep ? s.hash === hashOf(keep) : false));
      await this.writeList(id, 'sessions.json', left);
    });
    await this.sessionsEnded(id);
  }

  // The seat's hub -----------------------------------------------------------

  /**
   * A seat's hub, started if it is not running: its person signed in, using it. Once a stop under way is done. `vault`:
   * what opens its keys (0709: a session's cookie, `sessionVault`), asked for only where it is to start.
   */
  async open(id: string, vault: () => Promise<Buffer | null> = async () => null): Promise<RunningHub> {
    const stopping = this.stopping.get(id);
    if (stopping) {
      await stopping;
      return this.open(id, vault);
    }
    const r = this.running.get(id);
    if (r) {
      r.seen = Date.now();
      if (Date.now() - r.looked > LOOK_MS) void this.copyIn(id);
      return r.hub;
    }
    const starting = this.starting.get(id);
    if (starting) return starting;
    const p = vault().then((v) => this.startHub(id, v)).finally(() => this.starting.delete(id));
    this.starting.set(id, p);
    return p;
  }

  /** A request, or a room, using a running seat: it stays up while there are any. */
  touch(id: string, socket?: 1 | -1): void {
    const r = this.running.get(id);
    if (!r) return;
    r.seen = Date.now();
    if (socket) r.sockets = Math.max(0, r.sockets + socket);
  }

  /** Where a seat takes its person's settings' store from (0384): what their computer gave with its approval, checked again. */
  private async youSource(id: string): Promise<YouSource | null> {
    try {
      return forSeat(JSON.parse(await readFile(join(this.dir(id), 'you-source.json'), 'utf8')));
    } catch {
      return null;
    }
  }

  private async startHub(id: string, vault: Buffer | null): Promise<RunningHub> {
    const e = this.get(id);
    if (!e) throw new Error('No such seat');
    const dir = this.dir(id);
    // Its keys sealed (0709): opened by what its person brought, for as long as it runs.
    const sealed = await readSeatVault(dir);
    if (sealed) {
      if (!isSeatVault(id, sealed, vault)) throw new SeatLocked('Your keys on this server are sealed by your passkeys: sign in again with one');
      this.useStore(id, vault);
    }
    try {
      return await this.startHubOpen(id, e, dir);
    } catch (err) {
      if (sealed) this.dropStore(id);
      throw err;
    }
  }

  private async startHubOpen(id: string, e: SeatEntry, dir: string): Promise<RunningHub> {
    const signing = await seatKey(join(dir, 'signing.json'));
    const vouched = readVouched(JSON.parse(await readFile(join(dir, 'vouch.json'), 'utf8')), signing.publicKey.toString('hex'));
    if (!vouched) throw new Error('This seat’s word from its person cannot be read: make this server one of your devices again');
    // Its key held by the server (0174), where its person's word says so (before 0702); a server made one of their
    // devices is not.
    const who: Pick<PeerOptions, 'person' | 'vouched' | 'revokedFile'> = { vouched, person: null, revokedFile: join(dir, 'revoked.json') };
    const hub = await startHub({
      root: join(dir, 'workspaces'),
      host: '127.0.0.1',
      port: 0,
      owner: false,
      create: false,
      // Its person's backups (0382): their tokens in the seat's own folder, beside its keys.
      ...(this.o.backups ? { seatBackups: { credentials: join(dir, 'credentials') } } : {}),
      // Its person's devices (0385): their pairings, and what the Devices feature keeps for them, in the same folder.
      ...(this.o.credentials ? { seatCredentials: { folder: join(dir, 'credentials') } } : {}),
      deviceName: `On ${this.o.name}`,
      ...(this.o.staticDir ? { staticDir: this.o.staticDir } : {}),
      deviceKeyFor: (workspace) => {
        if (!/^[0-9a-f]{16,64}$/.test(workspace)) throw new Error('Not a workspace id');
        return seatKey(join(dir, 'devices', `${workspace}.json`));
      },
      // Formats and features to read with, and what renders (0427 §6: the features that run code, with no engine on: no
      // code run on a server, 0099, so none for its seats either). The kinds of device where seats keep their people's
      // credentials (0385: a tablet's pairing, 0427 §4). The personal backup where seats keep one (0382) is the core's
      // since 0422, on with seatBackups above. Zotero and the voices are a computer's (0427): not a seat's.
      hosts: {
        // Kuraa's formats (0634: the host has none of its own), their services and manifests.
        types: standardTypes,
        formatServices: standardFormatServices,
        features: [...standardFeatures, ...codeFeatures, ...(this.o.credentials ? deviceKinds : [])],
        manifests: [...standardManifests, ...codeManifests, ...(this.o.credentials ? deviceKindManifests : []), ...standardFormatManifests],
        languages: standardLanguages,
        ...(this.o.timings ? { timings: this.o.timings } : {}),
        run: { engines: [] },
      },
      peers: { ...this.o.peers, ...who, signing, lan: false, computer: `seat:${id}` } as PeerOptions,
      // Its person's settings (0384): taken from the store their identity's word names.
      you: { dir: join(dir, 'you'), seat: { found: false, source: () => this.youSource(id) } },
      ...(this.o.here ? { seatServer: () => this.o.here!(e.person) } : {}),
      // Your workspaces as last listed for it (0649), kept beside its keys, so its page offers them after it starts again.
      seatListed: join(dir, 'yours-listed.json'),
      log: (m) => this.o.log?.(`[seat ${e.name}] ${m}`),
    });
    this.running.set(id, { hub, seen: Date.now(), sockets: 0, looked: 0 });
    this.log(`${e.name}'s seat started`);
    // Its person's workspaces copied in: a moment waited for, so the first list the app asks for has them, here or
    // under way (listed as opening, the app asking again until they are here).
    const copying = this.copyIn(id);
    await Promise.race([copying, new Promise((r) => setTimeout(r, 3000))]);
    return hub;
  }

  /**
   * The server's workspaces its person is in, copied into a running seat where it
   * has none (0170): from the server's own copy, on this computer.
   */
  async copyIn(id: string): Promise<void> {
    const r = this.running.get(id);
    const e = this.get(id);
    if (!r || !e) return;
    r.looked = Date.now();
    const before = new Set(r.hub.hub.list().map((x) => x.id));
    // All at once: each listed as opening while it is copied, so none waits behind another unseen.
    await Promise.all((await this.o.server.workspacesOf(e.person)).map(async (w) => {
      const src = await this.o.server.source(w.workspace);
      if (!src || !this.running.has(id)) return;
      try {
        // One the seat holds already is the one held (copyFrom), copied no more.
        const got = await r.hub.hub.copyFrom(src);
        if (!before.has(got.id)) this.log(`${e.name}'s seat has ${w.name} now`);
      } catch (err) {
        this.log(`could not copy ${w.name} to ${e.name}'s seat: ${(err as Error).message}`);
      }
    }));
  }

  /**
   * Stop a seat's hub, if it runs (or is starting). Known as stopping at once: what asks for the seat meanwhile
   * (`open`) waits for it, then starts it again, so that a caller may answer before it is done, and the next request
   * finds the seat as it is now (a key it was given, taken), never the hub closing nor a second on its folder.
   */
  stop(id: string): Promise<void> {
    const before = this.stopping.get(id);
    const stopping: Promise<void> = (async () => {
      await before;
      await this.starting.get(id)?.catch(() => undefined);
      const r = this.running.get(id);
      if (!r) return;
      this.running.delete(id);
      await r.hub.close().catch((e: Error) => this.log(`could not stop a seat: ${e.message}`));
      // Its keys closed again (0709): nothing of them open in this process once it stops.
      this.dropStore(id);
    })().finally(() => {
      if (this.stopping.get(id) === stopping) this.stopping.delete(id);
    });
    this.stopping.set(id, stopping);
    return stopping;
  }

  /**
   * Once a minute: seats unused for a while stopped; seats whose key a workspace
   * blocked (Block…, under their person's computers) removed whole, their
   * sessions with them, as a lost computer is cut off.
   */
  async sweepNow(): Promise<void> {
    const now = Date.now();
    for (const [id, r] of [...this.running]) {
      if (!r.sockets && now - r.seen > (this.o.idleMs ?? IDLE_MS)) {
        // Work its person started there runs to its end (0710): a run, a render, a copy, with its keys open as they are
        // while it runs, for a day at most after the last request. Stopped once it is done, as one unused.
        const working = r.hub.hub.workUnderWay();
        if (working && now - r.seen <= WORK_MOST_MS) continue;
        await this.stop(id);
        this.log(`${this.get(id)?.name ?? id}'s seat stopped, ${working ? 'its work not done after a day' : 'unused'}`);
      } else if (r.sockets) {
        // Sessions run out by time too (unused, or at their most), with nothing ending them (0613 M8, 0249): the rooms
        // they opened closed then, as on signing out, or a cookie taken would go on editing as long as its page is open.
        await this.sessionsEnded(id);
      }
    }
    for (const e of [...this.entries]) {
      const why = await this.endedWhy(e);
      if (why) {
        this.log(`${e.name}'s seat was ${why}: removed, and its sessions ended`);
        await this.remove(e.id);
      }
    }
  }

  /**
   * Why this seat's key no longer signs for its person, if it does not: blocked in a workspace (a drop, 0072), or
   * removed by its person (Remove…, 0433) or left out of their identity's recovery (0453, M1), or left out when they
   * moved their identity off this server or recovered it, before a device of theirs revoked it (0709: once its person
   * holds their identity, a seat their move did not keep ends). Either way its sessions and passkeys must not outlast it.
   */
  async endedWhy(e: SeatEntry): Promise<string | null> {
    if (!existsSync(join(this.dir(e.id), 'signing.json'))) return null;
    const key = await this.signingKey(e.id);
    if (await this.o.server.keyDropped(key)) return 'blocked in a workspace';
    if (await this.o.server.keyRevoked(key)) return 'removed by its person';
    if (await this.o.server.keyLeftOut(e.person, key)) return 'left out when its person moved their identity';
    return null;
  }
}

const live = (s: Session, now: number) =>
  s.shared
    ? now - s.seen < SHARED_SESSION_IDLE_MS && now - s.created < SHARED_SESSION_MOST_MS
    : now - s.seen < SESSION_IDLE_MS && now - s.created < SESSION_MOST_MS;
