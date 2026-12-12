// Seats (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md): each person signed in to a
// server has a seat there, a computer of theirs on the server. Its signing key is theirs, as their
// identity says: vouched for from their own computer (Vouched), or, for someone who only uses a
// browser, by their identity, which the seat keeps (its recovery key never here). Its workspaces are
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
//   seats/<id>/vouch.json         their identity's word for the key (a seat approved from their computer)
//   seats/<id>/person.json        or their identity (someone who only uses a browser, from before 0174), revoked.json beside it
//   seats/<id>/present.json       their present keys' vouches (0174: one made in each browser they sign in from), never a secret half
//   seats/<id>/vault.json         their keys, sealed in their browser by each passkey (PRF), which nothing here opens
//   seats/<id>/passkeys.json      the passkeys that sign in to it
//   seats/<id>/sessions.json      its sessions, by the hash of each one's token
//   seats/<id>/workspaces/        its hub's folder; devices/ its device keys, by workspace
//   seats/<id>/you/               its person's settings' store (0384): taken from their computer, or founded by their browser
//   seats/<id>/you-source.json    where to take it from: their computer's word, with their approval (nothing sealed)
import { createHash, randomBytes } from 'node:crypto';
import crypto from 'hypercore-crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { standardFeatures, standardManifests } from '@kuraa-writer/features';
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatManifests, standardFormatServices } from '@kuraa-writer/formats/host';
import { standardLanguages } from '@kuraa-writer/language-en';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '@kuraa-writer/run-components';
import { checkVouched, forSeat, keepRevoked, keptKey, logGoesOn, personKeys, readPresentVouch, readVouched, resolveLog, revokedByItself, startHub, WaitingSigner, writePrivate, type Hub, type KeyPair, type PeerOptions, type Person, type PresentVouch, type RunningHub, type SeatServer, type Vouched, type YouSource } from '@kuraa-writer/host';

/**
 * How a seat is its person's: their identity elsewhere vouched for its key (their computer: `vouched`; their browser,
 * with a present key there too, 0174 step 2: `browser`), or it keeps their identity (`held`, from before 0174).
 */
export type SeatKind = 'vouched' | 'browser' | 'held';

/** Keys sealed by a passkey in the browser (0174), as the server keeps them: unread. */
export interface Sealed {
  v: 1;
  iv: string;
  ct: string;
}

const isSealed = (s: unknown): s is Sealed => {
  const x = s as Partial<Sealed> | null;
  return !!x && x.v === 1 && typeof x.iv === 'string' && /^[A-Za-z0-9_-]{16}$/.test(x.iv) && typeof x.ct === 'string' && /^[A-Za-z0-9_-]{20,4000}$/.test(x.ct);
};

export interface SeatEntry {
  id: string;
  /** Their identity's id. */
  person: string;
  name: string;
  kind: SeatKind;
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
  /**
   * The present key (0174) of the browser it was made in, as the app's approval named it (0473, H3): that browser,
   * among your devices; removing it there removes this passkey, and ends the sessions it signed in.
   */
  present?: string;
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
  /** That passkey made as it signed in (approved, joining, recovering): its keys sealed for it then, on a shared computer too. */
  made?: true;
  /**
   * The key the app's approval named for that browser (0174, step 3): on a shared computer, the one it may keep; on any,
   * that browser among your devices, whose removal ends this session (0473, H3).
   */
  present?: string;
}

/** How long a session lasts unused, and at most (0170). */
export const SESSION_IDLE_MS = 14 * 24 * 3600_000;
export const SESSION_MOST_MS = 60 * 24 * 3600_000;
/** The same on a shared computer (0173): its page open counts as used, so these end a page left closed, or open all day. */
export const SHARED_SESSION_IDLE_MS = 30 * 60_000;
export const SHARED_SESSION_MOST_MS = 12 * 3600_000;
/** How long a seat's hub runs after its last request, with no room open. */
const IDLE_MS = 15 * 60_000;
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

/** How long a key for a seat not yet made is kept for its person's word (0702). */
const DEVICE_KEY_MS = 10 * 60_000;

/** A recovery that cannot be taken here: said alike whether or not the server has a place for that identity (0473 L6). */
const NOT_THIS_RECOVERY = 'This recovery cannot be taken here: use your latest recovery key, or recover in the Kuraa app and sign in from there';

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
  /** Keys for seats not yet made, by person (0702: asked for before their identity's word for it comes). */
  private readonly pendingDevices = new Map<string, { key: KeyPair; at: number }>();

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
      this.entries = Array.isArray(list) ? list.filter((e) => e && SEAT_ID.test(e.id) && typeof e.person === 'string') : [];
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

  /** A seat's signing key (made the first time, in its folder). */
  key(id: string): Promise<KeyPair> {
    return keptKey(join(this.dir(id), 'signing.json'));
  }

  /** The key a person's seat signs with, or a new one for a seat not yet made (kept in `pending` until it is). */
  async keyFor(person: string, pending: KeyPair): Promise<string> {
    const e = this.byPerson(person);
    return (e ? await this.key(e.id) : pending).publicKey.toString('hex');
  }

  /**
   * A person's seat approved from their own computer (0170): their identity's word
   * for its key. Made, with `pending` as its key, if they have none; else its vouch
   * is replaced (their name, or their identity's key, changed). Running, it is
   * started again, to say so in each workspace. `you`: their settings' store, as their computer gave it (0384), for the
   * seat to take from it; kept until approved again with another.
   */
  async approve(v: Vouched, pending: KeyPair, you: YouSource | null = null): Promise<SeatEntry> {
    const e = await this.inTurn(LIST, async () => {
      let e = this.byPerson(v.id);
      const key = e ? await this.key(e.id) : pending;
      const checked = checkVouched(v, key.publicKey.toString('hex'));
      if ('why' in checked) throw new Error(checked.why);
      if (e?.kind === 'held') throw new Error('This server keeps your identity: sign in with your passkey, or your recovery key');
      if (e?.kind === 'browser') throw new Error('Your identity here is in your browser: sign in with your passkey, or your recovery key');
      // Never an older word than the seat has (0453, C1): its log goes on from the one kept.
      const kept = e ? await readFile(join(this.dir(e.id), 'vouch.json'), 'utf8').then((t) => (JSON.parse(t) as Vouched).events, () => null) : null;
      if (kept && !logGoesOn(checked.vouched.events, kept)) throw new Error('Your identity has changed since this approval was made (recovered, or moved): approve again from a device that has it as it is now');
      if (!e) {
        e = { id: randomBytes(8).toString('hex'), person: v.id, name: v.name, kind: 'vouched', created: Date.now() };
        await mkdir(this.dir(e.id), { recursive: true, mode: 0o700 });
        await writePrivate(join(this.dir(e.id), 'signing.json'), JSON.stringify({ publicKey: key.publicKey.toString('hex'), secretKey: key.secretKey.toString('hex') }));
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
    return (await this.deviceKeyPair(person)).publicKey.toString('hex');
  }

  /** The key pair `deviceKey` names: the seat's own, else the one kept for its person a while. */
  async deviceKeyPair(person: string): Promise<KeyPair> {
    const e = this.byPerson(person);
    if (e) return this.key(e.id);
    const now = Date.now();
    for (const [k, p] of this.pendingDevices) if (now - p.at > DEVICE_KEY_MS) this.pendingDevices.delete(k);
    let p = this.pendingDevices.get(person);
    if (!p) {
      if (this.pendingDevices.size >= 1000) this.pendingDevices.delete(this.pendingDevices.keys().next().value!);
      p = { key: crypto.keyPair(), at: now };
      this.pendingDevices.set(person, p);
    }
    return p.key;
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
    const key = e ? await this.key(e.id) : pending!.key;
    const checked = checkVouched(given, key.publicKey.toString('hex'));
    if ('why' in checked) throw new Error(checked.why);
    if (checked.vouched.held || checked.vouched.id !== person) throw new Error('Your identity’s word for this server cannot be read: start again');
    const seat = await this.approve(checked.vouched, key, forSeat(you));
    this.pendingDevices.delete(person);
    return seat;
  }

  /**
   * A seat for someone who only uses a browser, their identity made and kept there (0174, step 2): its log, its
   * word for the seat's key (`pending`, marked held) and for a present key made there too; never a secret half.
   */
  async createFromBrowser(o: { events: unknown; seatVouch: unknown; present: unknown; pending: KeyPair }): Promise<{ seat: SeatEntry; undo(): Promise<void> }> {
    const seatKey = o.pending.publicKey.toString('hex');
    const v = readVouched({ ...(o.seatVouch as object), events: o.events }, seatKey);
    if (!v || !v.held || v.events.length !== 1) throw new Error('Your identity’s word for your place here cannot be read: start again');
    const present = readPresentVouch(o.present, v);
    if (!present) throw new Error('Your present key’s vouch cannot be read: start again');
    return this.inTurn(LIST, async () => {
      if (this.byPerson(v.id)) throw new Error('This identity has a place here already: sign in with your passkey');
      const id = randomBytes(8).toString('hex');
      const dir = this.dir(id);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      try {
        await writePrivate(join(dir, 'signing.json'), JSON.stringify({ publicKey: seatKey, secretKey: o.pending.secretKey.toString('hex') }));
        await writePrivate(join(dir, 'vouch.json'), JSON.stringify(v));
        await writePrivate(join(dir, 'present.json'), JSON.stringify([present]));
        const seat: SeatEntry = { id, person: v.id, name: v.name, kind: 'browser', created: Date.now() };
        this.entries.push(seat);
        await this.save();
        return { seat, undo: () => this.remove(id) };
      } catch (e) {
        await rm(dir, { recursive: true, force: true });
        throw e;
      }
    });
  }

  /** The seat an identity has here, whose identity is in their browser or kept here (recovering it, 0174), and its key. */
  async seatOfIdentity(person: string): Promise<{ seat: SeatEntry; key: string } | null> {
    const seat = this.byPerson(person);
    if (!seat || seat.kind === 'vouched') return null;
    return { seat, key: (await this.key(seat.id)).publicKey.toString('hex') };
  }

  /**
   * Recover an identity in the browser (0174, step 2): its log, rotated there by its recovery key (which never comes
   * here), the seat's key kept; its word, by its new key, for the seat's key and for a new present key. An identity
   * this server kept (0170) leaves it so: its copy here is deleted, and counts for nothing new. Every passkey,
   * session and sealing of the seat dropped (whoever had the lost passkey is signed out).
   */
  async recoverInBrowser(o: { events: unknown; seatVouch: unknown; present: unknown }, { check = false }: { check?: boolean } = {}): Promise<SeatEntry> {
    const keys = await personKeys();
    const events = Array.isArray(o.events) ? o.events : [];
    const state = resolveLog(events);
    if (!state || state.disputed || state.events.length < 2) throw new Error('This recovery cannot be read: start again');
    const found = await this.seatOfIdentity(state.id);
    // Whether it has a place for that identity is not said before the recovery is shown to be of it as it is here (0473
    // L6): a log with a recovery in it may be in any workspace's records.
    if (!found) throw new Error(NOT_THIS_RECOVERY);
    const { seat, key } = found;
    const dir = this.dir(seat.id);
    // The log as this seat has it, which the recovery must go on from.
    const before = seat.kind === 'held' ? (await keys.readPerson(join(dir, 'person.json')))?.events : (JSON.parse(await readFile(join(dir, 'vouch.json'), 'utf8')) as Vouched).events;
    if (!before || JSON.stringify(state.events.slice(0, before.length)) !== JSON.stringify(before) || state.events.length <= before.length) throw new Error(NOT_THIS_RECOVERY);
    const last = state.events[state.events.length - 1]!;
    if (last.t !== 'rot' || !last.keep.includes(key)) throw new Error('This recovery does not keep your place here: start again');
    const v = readVouched({ ...(o.seatVouch as object), events: state.events }, key);
    if (!v || !v.held || v.id !== seat.person) throw new Error('Your identity’s word for your place here cannot be read: start again');
    const present = readPresentVouch(o.present, v);
    if (!present) throw new Error('Your present key’s vouch cannot be read: start again');
    // Only asked whether it would be taken (0453, H3): nothing is written until its new passkey is made.
    if (check) return seat;
    await this.stop(seat.id);
    await this.inTurn(seat.id, async () => {
      await writePrivate(join(dir, 'vouch.json'), JSON.stringify(v));
      // Its present keys made anew: those before, vouched for by its old key, the rotation does not keep.
      await writePrivate(join(dir, 'present.json'), JSON.stringify([present]));
      for (const f of LIST_FILES) await this.writeList(seat.id, f, []);
      await writePrivate(join(dir, 'vault.json'), '{}');
      await rm(join(dir, 'person.json'), { force: true });
    });
    await this.inTurn(LIST, async () => {
      seat.kind = 'browser';
      seat.name = v.name;
      await this.save();
    });
    await this.sessionsEnded(seat.id);
    this.log(`${seat.name}'s identity recovered in their browser`);
    return seat;
  }

  /** A seat's person's present keys (0174): one for each browser given one, each vouched for by their identity. */
  async present(id: string): Promise<PresentVouch[]> {
    try {
      const v = JSON.parse(await readFile(join(this.dir(id), 'present.json'), 'utf8')) as PresentVouch | PresentVouch[];
      return Array.isArray(v) ? v : [v];
    } catch {
      return [];
    }
  }

  /** Their identity's word for the seat's key (a seat whose identity is elsewhere: their computer, or browser). */
  async vouched(id: string): Promise<Vouched | null> {
    const e = this.get(id);
    if (!e || e.kind === 'held') return null;
    try {
      return readVouched(JSON.parse(await readFile(join(this.dir(id), 'vouch.json'), 'utf8')), (await this.key(id)).publicKey.toString('hex'));
    } catch {
      return null;
    }
  }

  /**
   * A browser's present key (0174, step 3), vouched for by their identity (from their computer, or another browser
   * holding it) and by the key itself: kept, and the seat started again to sign with it too.
   */
  async addPresent(id: string, given: unknown): Promise<void> {
    const v = await this.vouched(id);
    const present = v && readPresentVouch(given, v);
    if (!present) throw new Error('This key’s vouch cannot be read: sign in again');
    await this.inTurn(id, async () => {
      const list = (await this.present(id)).filter((p) => p.key !== present.key);
      await writePrivate(join(this.dir(id), 'present.json'), JSON.stringify([...list, present], null, 1));
    });
    // Started again with it, next used: not waited for here, as the browser that gave it waits for the answer (`stop`).
    void this.stop(id);
  }

  /**
   * A browser signed out (0454): its present key revoked by its own word (`proof`, revokeKeyMessage signed by the key),
   * taken off the seat's list, and kept to be said in each workspace; the seat started again without it. False where
   * the key is not one of the seat's, or the word is not its own.
   */
  async retirePresent(id: string, key: string, proof: string): Promise<boolean> {
    if (!revokedByItself(key, proof)) return false;
    if (!(await this.present(id)).some((p) => p.key === key)) return false;
    await this.inTurn(id, async () => {
      const list = (await this.present(id)).filter((p) => p.key !== key);
      await writePrivate(join(this.dir(id), 'present.json'), JSON.stringify(list, null, 1));
      await keepRevoked({ key, proof, by: key }, join(this.dir(id), 'revoked.json'));
    });
    void this.stop(id);
    return true;
  }

  /** Their keys, sealed in their browser by each passkey (0174): by the passkey's credential ID. */
  async vault(id: string): Promise<Record<string, Sealed>> {
    try {
      const v = JSON.parse(await readFile(join(this.dir(id), 'vault.json'), 'utf8')) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(v).filter((e): e is [string, Sealed] => isSealed(e[1])));
    } catch {
      return {};
    }
  }

  /** Keep their keys as one of the seat's passkeys sealed them. */
  async seal(id: string, credential: string, sealed: unknown): Promise<void> {
    if (!isSealed(sealed)) throw new Error('Not sealed keys');
    await this.inTurn(id, async () => {
      if (!(await this.passkeys(id)).some((p) => p.id === credential)) throw new Error('That passkey does not sign in here');
      const v = await this.vault(id);
      v[credential] = sealed;
      await writePrivate(join(this.dir(id), 'vault.json'), JSON.stringify(v, null, 1));
    });
  }

  /** A seat's identity, where it keeps one (someone who only uses a browser). */
  async person(id: string): Promise<Person | null> {
    return (await personKeys()).readPerson(join(this.dir(id), 'person.json'));
  }

  /** A seat, its folder and all it holds, gone (blocked; or made for a sign-up that did not finish). */
  async remove(id: string): Promise<void> {
    await this.stop(id);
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

  addPasskey(id: string, p: Passkey): Promise<void> {
    return this.inTurn(id, async () => {
      const list = (await this.passkeys(id)).filter((x) => x.id !== p.id);
      list.push(p);
      await this.writeList(id, 'passkeys.json', list);
    });
  }

  /** A passkey removed (never the last), with its sealing and the sessions it signed in, but `keep`'s (the asking one). */
  async removePasskey(id: string, credential: string, o: { keep?: string } = {}): Promise<void> {
    const ended = await this.inTurn(id, async () => {
      const list = await this.passkeys(id);
      if (list.length <= 1 && list.some((p) => p.id === credential)) throw new Error('This is your only passkey here: add another first');
      await this.writeList(id, 'passkeys.json', list.filter((p) => p.id !== credential));
      // Its sealing of their keys goes with it.
      const v = await this.vault(id);
      if (credential in v) {
        delete v[credential];
        await writePrivate(join(this.dir(id), 'vault.json'), JSON.stringify(v, null, 1));
      }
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
   * `credential`, the passkey they did it with (`made` there and then); `present`, a shared computer's own key, as its
   * approval named it.
   */
  async newSession(id: string, label: string, o: { shared?: boolean; credential?: string; made?: boolean; present?: string; unverified?: boolean } = {}): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.inTurn(id, async () => {
      const now = Date.now();
      const list = (await this.readList<Session>(id, 'sessions.json')).filter((s) => live(s, now));
      list.push({
        hash: hashOf(token), created: now, seen: now, label: label.slice(0, 120), ...(o.unverified ? {} : { verified: now }),
        ...(o.shared ? { shared: true as const } : {}), ...(o.credential ? { credential: o.credential, ...(o.made ? { made: true as const } : {}) } : {}), ...(o.present ? { present: o.present } : {}),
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

  /** A seat's hub, started if it is not running: its person signed in, using it. Once a stop under way is done. */
  async open(id: string): Promise<RunningHub> {
    const stopping = this.stopping.get(id);
    if (stopping) {
      await stopping;
      return this.open(id);
    }
    const r = this.running.get(id);
    if (r) {
      r.seen = Date.now();
      if (Date.now() - r.looked > LOOK_MS) void this.copyIn(id);
      return r.hub;
    }
    const starting = this.starting.get(id);
    if (starting) return starting;
    const p = this.startHub(id).finally(() => this.starting.delete(id));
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

  private async startHub(id: string): Promise<RunningHub> {
    const e = this.get(id);
    if (!e) throw new Error('No such seat');
    const dir = this.dir(id);
    const signing = await this.key(id);
    const keys = await personKeys();
    let who: Pick<PeerOptions, 'person' | 'vouched' | 'revokedFile' | 'present'>;
    // Its key held by the server (0174), as its person's word says; a server made one of their devices (0702) is not.
    let held = true;
    if (e.kind === 'held') {
      const person = await keys.readPerson(join(dir, 'person.json'));
      if (!person) throw new Error('This seat’s identity cannot be read');
      who = { person, revokedFile: join(dir, 'revoked.json') };
    } else {
      const vouched = readVouched(JSON.parse(await readFile(join(dir, 'vouch.json'), 'utf8')), signing.publicKey.toString('hex'));
      if (!vouched) throw new Error('This seat’s approval cannot be read: sign in again from your computer');
      held = vouched.held === true;
      // Their present keys (0174), one in each browser given one: changes to the workspace signed there, as they confirm.
      const present = await this.present(id);
      // Present keys revoked by their own word (a browser signed out, 0454), said in each workspace.
      who = { vouched, person: null, revokedFile: join(dir, 'revoked.json'), ...(present.length ? { present: { signer: new WaitingSigner(present.map((p) => p.key)), vouches: present } } : {}) };
    }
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
        return keptKey(join(dir, 'devices', `${workspace}.json`));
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
      peers: { ...this.o.peers, ...who, signing, heldByServer: held, lan: false, computer: `seat:${id}` } as PeerOptions,
      // Its person's settings (0384): taken from their computer where they approved the seat from one; founded by their
      // browser's key, once they confirm, where they only use a browser. A seat from before 0174 (`held`) keeps none.
      ...(e.kind === 'held' ? {} : { you: { dir: join(dir, 'you'), seat: { found: e.kind === 'browser', source: () => this.youSource(id) } } }),
      ...(this.o.here ? { seatServer: () => this.o.here!(e.person) } : {}),
      // Your workspaces as last listed for it (0649), kept beside its keys, so its page offers them after it starts again.
      ...(e.kind === 'held' ? {} : { seatListed: join(dir, 'yours-listed.json') }),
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
        await this.stop(id);
        this.log(`${this.get(id)?.name ?? id}'s seat stopped, unused`);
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
      } else {
        const ended = await this.browsersRemoved(e);
        if (ended) this.log(`${e.name}: ${ended} ${ended === 1 ? 'browser' : 'browsers'} removed by their person, signed out`);
      }
    }
  }

  /**
   * Browsers its person removed from their devices (0473, H3): each a present key (0174) revoked, by their identity
   * (Remove…) or by its own word (signing out). Its passkeys go, even the last (the person signs in again, approved by
   * the app), with their sealing of the keys; and the sessions it signed in, by those passkeys or as a shared computer.
   * How many browsers.
   */
  async browsersRemoved(e: SeatEntry): Promise<number> {
    const keys = new Set<string>();
    for (const p of await this.kept<Passkey>(e.id, 'passkeys.json')) if (p.present) keys.add(p.present);
    for (const s of await this.kept<Session>(e.id, 'sessions.json')) if (s.present) keys.add(s.present);
    for (const p of await this.present(e.id)) keys.add(p.key);
    const gone = new Set<string>();
    for (const k of keys) if (await this.o.server.keyRevoked(k)) gone.add(k);
    if (!gone.size) return 0;
    const ended = await this.inTurn(e.id, async () => {
      const dir = this.dir(e.id);
      const passkeys = await this.passkeys(e.id);
      const dropped = new Set(passkeys.filter((p) => p.present && gone.has(p.present)).map((p) => p.id));
      if (dropped.size) await this.writeList(e.id, 'passkeys.json', passkeys.filter((p) => !dropped.has(p.id)));
      const v = await this.vault(e.id);
      if ([...dropped].some((c) => c in v)) {
        for (const c of dropped) delete v[c];
        await writePrivate(join(dir, 'vault.json'), JSON.stringify(v, null, 1));
      }
      const sessions = await this.readList<Session>(e.id, 'sessions.json');
      const left = sessions.filter((s) => !(s.present && gone.has(s.present)) && !(s.credential && dropped.has(s.credential)));
      if (left.length !== sessions.length) await this.writeList(e.id, 'sessions.json', left);
      const present = await this.present(e.id);
      if (present.some((p) => gone.has(p.key))) await writePrivate(join(dir, 'present.json'), JSON.stringify(present.filter((p) => !gone.has(p.key)), null, 1));
      return left.length !== sessions.length;
    });
    if (ended) await this.sessionsEnded(e.id);
    return gone.size;
  }

  /**
   * Why this seat's key no longer signs for its person, if it does not: blocked in a workspace (a drop, 0072), or
   * removed by its person (Remove…, 0433) or left out of their identity's recovery (0453, M1). Either way its sessions
   * and passkeys must not outlast it.
   */
  async endedWhy(e: SeatEntry): Promise<string | null> {
    if (!existsSync(join(this.dir(e.id), 'signing.json'))) return null;
    const key = (await this.key(e.id)).publicKey.toString('hex');
    if (await this.o.server.keyDropped(key)) return 'blocked in a workspace';
    if (await this.o.server.keyRevoked(key)) return 'removed by its person';
    return null;
  }
}

const live = (s: Session, now: number) =>
  s.shared
    ? now - s.seen < SHARED_SESSION_IDLE_MS && now - s.created < SHARED_SESSION_MOST_MS
    : now - s.seen < SESSION_IDLE_MS && now - s.created < SESSION_MOST_MS;
