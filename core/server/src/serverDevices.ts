// Server devices (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md): each person signed in to a
// server has a server device there, a computer of theirs on the server. Its signing key is theirs, as their
// identity says: vouched for by the device holding it (Vouched: this server made one of their
// devices, 0702), or by the identity an account here keeps (0611). Its workspaces are
// copies of its own, synced from the server's over the peer protocol, so it holds what any computer
// of theirs would: the workspace's own files and the spaces they read (Policy.mayRead), never more.
//
// A server device is a hub of its own, in a process of its own (0795: serverDeviceProcess.ts), run while its person uses
// it: started when they sign in, stopped a while after the last request; its own folder, person and key, never the
// server's or this computer's (KURAA_PERSON is its own person's file there). What the browser sees is that hub, through
// the web side (web.ts), which keeps its access code. Its vault key, which opens its keys, is handed to that process
// alone; the server keeps it only while it wraps and unwraps it (a passkey's, a session's), or while a new server device
// waits for its first passkey.
//
// Four run at once at most (serverDevicePlaces.ts; 1000 B5), the rest in line: one its person is not using gives up its
// place to whoever waits (makeRoom), so nobody waits behind pages left open. Stopped as any is, everything saved; its
// page, still open, asks again and is in line itself.
//
//   server-devices/index.json              each server device: its id, its person, their name, how it is theirs
//   server-devices/<id>/signing.json       its signing key
//   server-devices/<id>/vouch.json         their identity's word for the key; revoked.json beside it
//   server-devices/<id>/passkeys.json      the passkeys that sign in to it, where its person has no account here: an
//                                         account's person's are their account's (0713: one store, `PasskeyStore`)
//   server-devices/<id>/sessions.json      its sessions, by the hash of each one's token
//   server-devices/<id>/workspaces/        its hub's folder; devices/ its device keys, by workspace
//   server-devices/<id>/you/               its person's settings' store (0384), taken from their devices
//   server-devices/<id>/you-source.json    where to take it from: their identity's word, with the vouch (nothing sealed)
//   server-devices/<id>/vault.json         what tells its vault key, and an account's wrap of it (0709, serverDeviceVault.ts)
//   server-devices/<id>/keys.json          its secret keys and credentials, each sealed by that key: the files above keep only
//                                         their public halves, and the hub runs only once its person opens the vault key
//   server-devices/<id>/process.lock       held by its process while it runs (0795)
import { createHash, randomBytes } from 'node:crypto';
import crypto from 'hypercore-crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import pLimit from 'p-limit';
import { boxKeys, checkVouched, forgetHeld, readIfThere, forServerDevice, keepBoxKeys, keepXwingKeys, keepXwingNamed, logGoesOn, moveCredentialsToStore, newBoxKeys, newXwingKeys, readVouched, readXwingStatement, xwingKeys, xwingWord, useFolderKeyStore, writePrivate, type BoxKeys, type HubQueries, type SecretPair, type PeerOptions, type DeviceServer, type Vouched, type YouSource, type PublishedPage } from '@kuraa-writer/host';
import { ACCOUNT_WRAP, isServerDeviceVault, newServerDeviceVault, passkeyWrap, readServerDeviceVault, ServerDeviceKeyStore, ServerDeviceLocked, ServerDeviceNotOffered, ServerDeviceWaits, sessionWrap, unwrapServerDevice, wrapServerDevice, writeServerDeviceVault } from './serverDeviceVault.js';
import { NO_PRF } from './vault.js';
import { passkeysKept } from './accounts.js';
import { codeOptionsKept } from './codeComponents.js';
import { serverDeviceKey, ServerDeviceProcess, stopStale, storePrefix } from './serverDeviceProcess.js';
import { Places, type InLine } from './serverDevicePlaces.js';
import { defaultDeviceMemory } from './settings.js';
import type { RunCode } from './index.js';

export interface ServerDeviceEntry {
  id: string;
  /** Their identity's id. */
  person: string;
  name: string;
  /** How it is theirs: their identity's word for its key (0702: the browser and held kinds of 0174 are gone). */
  kind: 'vouched';
  created: number;
}

/** A passkey that signs in to a server device (WebAuthn): its credential id and public key (base64url), as SimpleWebAuthn keeps them. */
export interface Passkey {
  id: string;
  publicKey: string;
  counter: number;
  transports?: string[];
  created: number;
  lastUsed: number | null;
  /** What made it, as its browser said (the user agent, short). */
  label: string;
  /** The server device's vault key wrapped by this passkey's PRF (0709): signing in with it opens the server device's keys. */
  vault?: string;
}

/**
 * A person's passkeys where they are kept elsewhere than their server device's folder (0713): their account's, the account
 * being their server device that also holds their identity. One list for them here, each passkey one record, whatever it
 * signs in to or approves; never a second copy to keep in step.
 */
export interface PasskeyStore {
  list(): Promise<Passkey[]>;
  /** A passkey kept, in place of one of its id. */
  add(p: Passkey): Promise<void>;
  /** A passkey removed; refused (thrown) where it is the last. */
  remove(id: string): Promise<void>;
  /** A passkey used: its counter, and when. */
  used(id: string, counter: number): Promise<void>;
  /** A passkey's wrap of the server device's vault key (0709) set; `id` null: every one's taken away (that vault gone). */
  wrap(id: string | null, vault?: string): Promise<void>;
  /** Passkeys kept in the server device's own folder joined in (0713), merged by id: how many were new to it. */
  join(passkeys: Passkey[]): Promise<number>;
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
   * changes how the server device is signed in to (a passkey added or removed, a browser approved) asks for it lately.
   */
  verified?: number;
  /** The passkey it was signed in with, if one: removing that passkey ends it. */
  credential?: string;
  /** That passkey made as it signed in (by a device's link, or an account's page). */
  made?: true;
  /** The server device's vault key wrapped by the session's token (0709): the cookie starts the server device's hub, with no passkey each time. */
  vault?: string;
}

/** How long a session lasts unused, and at most (0170). */
export const SESSION_IDLE_MS = 14 * 24 * 3600_000;
export const SESSION_MOST_MS = 60 * 24 * 3600_000;
/** The same on a shared computer (0173): its page open counts as used, so these end a page left closed, or open all day. */
export const SHARED_SESSION_IDLE_MS = 30 * 60_000;
export const SHARED_SESSION_MOST_MS = 12 * 3600_000;
/** How long a server device's hub runs after its last request, with no room open. */
const IDLE_MS = 15 * 60_000;
/** How long, at most, a server device runs on after its last request for work its person started there (0710): a run, a render. */
export const WORK_MOST_MS = 24 * 3600_000;
/** How often the server's workspaces its person is in are looked for in a running server device. */
const LOOK_MS = 5 * 60_000;
/**
 * How many running server devices the sweep looks over at once (1000 B5): one that does not answer, or takes a while to
 * stop (its copy sealed), holds up only its own turn, and no more seals run together than this.
 */
const SWEEP_AT_ONCE = 4;

/** How often, while someone waits in line, the running ones are looked over for one not in use. */
const ROOM_MS = 5000;
/** How long after its person last did something there a server device gives up its place to one waiting: with no page open. */
const QUIET_MS = 60_000;
/** The same with a page open: long enough to read or think, as what an R session holds goes with it. */
const PAGE_QUIET_MS = 10 * 60_000;
/** How long one asked for waits for its turn before whoever asked is told that it is in line. */
const ANSWER_MS = 10_000;
/** How long one stays in line with no one asking for it again (its page asks each few seconds): its person has gone. */
const ASKED_MS = 2 * 60_000;

/** One server device's hub running: when anything was last asked of it, and when its person last did something there. */
interface Running {
  proc: ServerDeviceProcess;
  seen: number;
  /**
   * When its person was last seen to do something: a page loaded, something changed, a document typed in. Not a page's
   * readings, which one left open goes on asking for (a component's each minute).
   */
  used: number;
  /** Kept until then, whoever waits: a device of theirs that opened it was told so (openFor). */
  until: number;
  sockets: number;
  looked: number;
}

/** One in line: the key it starts with as the last to ask for it gives it, never held meanwhile; and its start, in its turn. */
interface Waiting extends InLine {
  vault: () => Promise<Buffer | null>;
  started: Promise<ServerDeviceProcess>;
}

export interface ServerDevicesOptions {
  /** The server's folder: server devices go in `server-devices/` there. */
  data: string;
  /** What the server's hub's workspaces say (HubQueries): those server devices copy from. */
  server: HubQueries;
  /** The web client, served by each server device's hub. */
  staticDir?: string;
  /** This server as a server device's person's Your servers shows it (0539): its name and key, and what it counts them as. */
  here?: (person: string) => DeviceServer | null | Promise<DeviceServer | null>;
  /**
   * Whether this person may use their server device (0950): its owner's word on who may use it as a device, and anyone
   * with an account here. None: anyone may.
   */
  mayUse?: (person: string) => Promise<boolean>;
  /** What the server is called, in server devices' device names (`On <name>`). */
  name: string;
  /** How server devices reach the network: as the server does (its DHT nodes, relays), on no local network. */
  peers: Pick<PeerOptions, 'bootstrap' | 'relays' | 'dialThisComputer'>;
  /** Where a person's passkeys are kept, where not in their server device's folder (0713: an account's), or null. */
  passkeysOf?: (person: string) => Promise<PasskeyStore | null>;
  /**
   * Code the server runs (0368), where its operator turned it on: each server device runs its own person's with the same
   * engines, sandbox and limits (0073, step 4b), for their devices alone. None: server devices run no code.
   */
  runCode?: RunCode;
  /**
   * How much memory each server device's process may take for its JavaScript, in MiB (0795: `--device-memory`; default
   * defaultDeviceMemory): one person's work never takes all the server's.
   */
  deviceMemory?: number;
  /** Tests: how soon a server device's hub stops, and its hosts' timings; how long a call to its process may go unanswered. */
  idleMs?: number;
  timings?: Record<string, number>;
  callMs?: number;
  /** Tests: how many run at once, when one not in use gives up its place, and how long an ask waits for one. */
  places?: { most?: number; roomMs?: number; quietMs?: number; pageQuietMs?: number; answerMs?: number; askedMs?: number };
  log?: (m: string) => void;
}

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');
/** The turn of the list of server devices (`inTurn`), which no server device's id (hex) is. */
const LIST = 'list';
/** A server device's files kept in memory too (`Server devices.lists`). */
const LIST_FILES = ['passkeys.json', 'sessions.json'] as const;
type ListFile = (typeof LIST_FILES)[number];
const SERVER_DEVICE_ID = /^[0-9a-f]{16}$/;
/** A session's cookie: its server device's id, and its token. */
const COOKIE = /^([0-9a-f]{16})\.([A-Za-z0-9_-]{43})$/;

/** How long a key for a server device not yet made is kept for its person's word (0702). */
const DEVICE_KEY_MS = 10 * 60_000;

export class ServerDevices {
  private entries: ServerDeviceEntry[] = [];
  private readonly running = new Map<string, Running>();
  /** Who may run now, and who waits (1000 B5). */
  private readonly places: Places<Waiting>;
  /** Looking for one to give up its place, while anyone waits. */
  private room: NodeJS.Timeout | null = null;
  private makingRoom = false;
  private closed = false;
  private readonly starting = new Map<string, Promise<ServerDeviceProcess>>();
  /** Server devices' hubs stopping: one is started again only once its last has stopped (never two on one folder). */
  private readonly stopping = new Map<string, Promise<void>>();
  /** Those being removed: started by no request meanwhile, in a folder being deleted (1000 B10). */
  private readonly removing = new Set<string>();
  /** Told when a server device's sessions end (signing out, everywhere else too; a passkey removed; a recovery; the server device removed). */
  private readonly ended: ((id: string) => Promise<void>)[] = [];
  /** Told when a server device's process ended unasked (0795: it ran out of memory, say): the web side closes its WebSockets. */
  private readonly died: ((id: string) => void)[] = [];
  private sweep: NodeJS.Timeout | null = null;
  /** The sweep under way: the next minute's begins only once it is done, never one on top of another. */
  private sweeping: Promise<void> | null = null;
  private readonly root: string;
  /**
   * Each server device's files (and, under `LIST`, the list of server devices) changed one at a time: read, changed and written back in
   * one turn, so that none writes back what it read before another's change (a session ended, brought back).
   */
  private readonly turns = new Map<string, Promise<unknown>>();
  /**
   * Each server device's passkeys and sessions as on the disk (`<id>/<file>`), read from it once (0613 2H: not at every request
   * and sign-in): written through in the server device's turn (`writeList`), on the disk first, so this is never ahead of it.
   */
  private readonly lists = new Map<string, Promise<readonly unknown[]>>();
  /** Keys for server devices not yet made, by person (0702: asked for before their identity's word for it comes), with their box keys. */
  private readonly pendingDevices = new Map<string, { key: SecretPair; box: BoxKeys; xwing: BoxKeys; at: number }>();
  /** New server devices' vault keys (0709), kept a while for the first passkey their person makes, which wraps it. */
  private readonly fresh = new Map<string, { vault: Buffer; at: number }>();

  constructor(private readonly o: ServerDevicesOptions) {
    this.root = join(o.data, 'server-devices');
    this.places = new Places(o.places?.most);
  }

  private log(m: string): void {
    this.o.log?.(`server devices: ${m}`);
  }

  async start(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    try {
      const list = JSON.parse(await readFile(join(this.root, 'index.json'), 'utf8')) as ServerDeviceEntry[];
      // Server devices of the kinds before 0702 (`browser`, `held`) are not taken: their person makes the server a device again.
      this.entries = Array.isArray(list) ? list.filter((e) => e && SERVER_DEVICE_ID.test(e.id) && typeof e.person === 'string' && e.kind === 'vouched') : [];
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Not taken for none (0099): set aside, said, and the server devices' folders still there.
        await rename(join(this.root, 'index.json'), join(this.root, `index.json.damaged-${Date.now()}`)).catch(() => undefined);
        this.log(`the list of server devices could not be read (${(e as Error).message}): set aside, as index.json.damaged-…`);
      }
      this.entries = [];
    }
    // Processes of server devices a server before this one left running (a crash): stopped, before any is started again (0795).
    await Promise.all(this.entries.map((e) => stopStale(this.dir(e.id), e.id, (m) => this.log(m)).catch(() => false)));
    this.sweep = setInterval(() => {
      if (this.sweeping) return;
      this.sweeping = this.sweepNow()
        .catch((e: Error) => this.log(`could not look over the server devices: ${e.message}`))
        .finally(() => {
          this.sweeping = null;
        });
    }, 60_000);
    this.sweep.unref();
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.sweep) clearInterval(this.sweep);
    if (this.room) clearInterval(this.room);
    // None in line started as the others stop.
    this.places.refuse(() => true, () => new Error('This server is stopping'));
    await Promise.all([...this.starting.values()].map((p) => p.catch(() => undefined)));
    await Promise.all([...this.stopping.values()]);
    // Each stopped as one unused is: its copy sealed (0073, step 4b), its keys closed.
    await Promise.all([...this.running.keys()].map((id) => this.stop(id)));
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

  list(): ServerDeviceEntry[] {
    return [...this.entries];
  }

  get(id: string): ServerDeviceEntry | null {
    return this.entries.find((e) => e.id === id) ?? null;
  }

  byPerson(person: string): ServerDeviceEntry | null {
    return this.entries.find((e) => e.person === person) ?? null;
  }

  /**
   * Where a person's server device takes their settings' store from (0384), as their computer gave it (no key to open it):
   * for the meeting point (0806). Null where they have none here, or it was given none.
   */
  async youSourceOf(person: string): Promise<YouSource | null> {
    const e = this.byPerson(person);
    if (!e) return null;
    // eslint-disable-next-line kuraa/read-not-absent -- no meeting point offered
    return readFile(join(this.dir(e.id), 'you-source.json'), 'utf8').then((t) => JSON.parse(t) as YouSource, () => null);
  }

  private dir(id: string): string {
    if (!SERVER_DEVICE_ID.test(id)) throw new Error('Not a server device');
    return join(this.root, id);
  }

  /** The public half a key file names (hex), read without its secret, which is sealed (0709). */
  private async publicIn(file: string): Promise<string> {
    const v = JSON.parse(await readFile(file, 'utf8')) as { publicKey?: unknown };
    if (typeof v?.publicKey !== 'string' || !/^[0-9a-f]{64}$/.test(v.publicKey)) throw new Error(`${file} names no key`);
    return v.publicKey;
  }

  /** A server device's signing key, its public half (hex). */
  signingKey(id: string): Promise<string> {
    return this.publicIn(join(this.dir(id), 'signing.json'));
  }

  /** A server device's box key (0454), beside its signing key, its public half (hex): named in its person's statement for it as a device (0702). */
  boxKey(id: string): Promise<string> {
    return this.publicIn(join(this.dir(id), 'box.json'));
  }

  // Its vault (0709) -----------------------------------------------------------

  /** Its keys' names in its sealed store, which keep the word of before 0713 (a seat): each is in what seals its key. */
  private prefix(id: string): string {
    return storePrefix(id);
  }

  /** The server device's folder given its sealed store, opened by `vault`. */
  private useStore(id: string, vault: Buffer): void {
    useFolderKeyStore(this.dir(id), new ServerDeviceKeyStore(this.dir(id), id, vault), { prefix: this.prefix(id), log: (m) => this.log(m) });
  }

  /** Its store taken back, with every secret of it this process held. */
  private dropStore(id: string): void {
    useFolderKeyStore(this.dir(id), null, { prefix: this.prefix(id) });
    forgetHeld(this.prefix(id));
  }

  /** A new server device's vault key, while its first passkey may still wrap it. */
  private freshVault(id: string): Buffer | null {
    const f = this.fresh.get(id);
    if (f && Date.now() - f.at <= DEVICE_KEY_MS) return f.vault;
    this.fresh.delete(id);
    return null;
  }

  /**
   * The server device's secrets moved into its sealed store as it is made. Its keys made here, or read, let go of again at
   * once: this process never runs its hub (0795).
   */
  private async sealKeys(id: string, vault: Buffer): Promise<void> {
    const dir = this.dir(id);
    this.useStore(id, vault);
    try {
      await serverDeviceKey(join(dir, 'signing.json'));
      await boxKeys(join(dir, 'person.json'));
      await xwingKeys(join(dir, 'person.json'));
      // eslint-disable-next-line kuraa/read-not-absent -- keys stay in their files, sealed later
      for (const n of (await readdir(join(dir, 'devices')).catch(() => [] as string[])).filter((x) => x.endsWith('.json'))) await serverDeviceKey(join(dir, 'devices', n));
      await moveCredentialsToStore(join(dir, 'credentials'));
    } finally {
      this.dropStore(id);
    }
  }

  /**
   * The server device's vault key, as its person opens it: by a new server device's own (`fresh`: its first passkey not yet made), by the
   * PRF of `passkey` where that passkey wraps it, or by the vouching account's vault key. null: a server device from before
   * 0709, its keys as they are (no longer sealed as it is signed in to: the owner, 2026-12-20). Thrown (ServerDeviceLocked)
   * where nothing given opens it.
   */
  async unlock(id: string, o: { passkey?: string; prf?: Buffer | null; account?: Buffer | null; fresh?: boolean } = {}): Promise<Buffer | null> {
    const file = await readServerDeviceVault(this.dir(id));
    if (!file) return null;
    // A new server device's own (0969, S-4): only for the way it was made for, its device's link or its person's account
    // (`fresh`), never for whichever passkey signs in meanwhile.
    const fresh = o.fresh ? this.freshVault(id) : null;
    if (isServerDeviceVault(id, file, fresh)) return fresh;
    if (o.passkey) {
      const p = (await this.passkeys(id)).find((x) => x.id === o.passkey);
      const v = unwrapServerDevice(id, file, p?.vault, o.prf ?? null, passkeyWrap(o.passkey));
      if (v) return v;
    }
    const v = unwrapServerDevice(id, file, file.account, o.account ?? null, ACCOUNT_WRAP);
    if (v) return v;
    throw new ServerDeviceLocked(o.passkey && !o.prf && !o.account ? NO_PRF : undefined);
  }

  /** Ways to open the server device's vault key again kept: `passkey`'s, by its PRF; the vouching account's, by its vault key. */
  async keepWays(id: string, vault: Buffer, o: { passkey?: string; prf?: Buffer | null; account?: Buffer | null }): Promise<void> {
    await this.inTurn(id, async () => {
      const dir = this.dir(id);
      const file = await readServerDeviceVault(dir);
      if (!file || !isServerDeviceVault(id, file, vault)) return;
      if (o.passkey && o.prf) {
        const store = await this.storeOf(id);
        const list = store ? await store.list() : await this.readList<Passkey>(id, 'passkeys.json');
        const p = list.find((x) => x.id === o.passkey);
        if (p) {
          p.vault = wrapServerDevice(id, vault, o.prf, passkeyWrap(p.id));
          if (store) await store.wrap(p.id, p.vault);
          else await this.writeList(id, 'passkeys.json', list);
          this.fresh.delete(id);
        }
      }
      if (o.account) {
        await writeServerDeviceVault(dir, { ...file, account: wrapServerDevice(id, vault, o.account, ACCOUNT_WRAP) });
        this.fresh.delete(id);
      }
    });
  }

  /**
   * The account that vouched for `person`'s server device going (0709: their identity moved off, or recovered from): its
   * passkeys, which were the server device's too (0713), kept in the server device's own folder from now on, each with its
   * wrap of the server device's vault key and nothing of the account's (`passkeys`: as the account had them, before it is
   * deleted); and the account's wrap of that vault key taken out, so that only their passkeys and sessions open it.
   */
  async accountGone(person: string, passkeys: readonly Passkey[] = []): Promise<void> {
    const e = this.byPerson(person);
    if (!e) return;
    await this.inTurn(e.id, async () => {
      await this.toFolder(e.id, passkeys, true);
      const file = await readServerDeviceVault(this.dir(e.id)).catch(() => null);
      if (!file?.account) return;
      const { account: _, ...rest } = file;
      await writeServerDeviceVault(this.dir(e.id), rest);
    });
  }

  /**
   * Passkeys written to a server device's own folder, nothing of an account's with them (`byEmail`): in place of those of
   * their ids (`replace`), or only those it has not (kept as it changed them). How many were new to it. In its turn.
   */
  private async toFolder(id: string, passkeys: readonly Passkey[], replace: boolean): Promise<number> {
    const theirs = passkeys.map(({ byEmail: _, waits: __, ...p }: Passkey & { byEmail?: unknown; waits?: unknown }) => p);
    const own = await this.readList<Passkey>(id, 'passkeys.json');
    const added = theirs.filter((t) => !own.some((p) => p.id === t.id));
    if (!(replace ? theirs.length : added.length)) return 0;
    await this.writeList(id, 'passkeys.json', replace ? [...own.filter((p) => !theirs.some((t) => t.id === p.id)), ...theirs] : [...own, ...added]);
    return added.length;
  }

  /**
   * The server started with its accounts off (0713): each account's person's passkeys that open their server device (those
   * with its wrap) given back to its folder, read from the accounts kept (`file`), whose passkeys are written as they are
   * (only an identity's key is sealed there), so its person still signs in; once each, those already there kept as they
   * are. Joined to the account's again when accounts are on again (`joinPasskeys`). How many server devices were given any.
   */
  async giveBackPasskeys(file: string): Promise<number> {
    let given = 0;
    // The accounts' file read as Accounts reads it (passkeysKept, 1000 S7), not by a form of its own.
    for (const a of await passkeysKept(file)) {
      const e = this.byPerson(a.person);
      const passkeys = a.passkeys.filter((p): p is Passkey => typeof p.vault === 'string');
      if (!e || !passkeys.length) continue;
      const added = await this.inTurn(e.id, async () => {
        // Which were given back (`passkeys-given.json`): one removed on its page by the time accounts are on again is
        // removed from the account then (`joinPasskeys`). One noted is never given anew: removed since, it stays removed.
        const noted = await this.given(e.id);
        const ids = passkeys.map((p) => p.id).filter((id) => !noted.includes(id));
        const n = await this.toFolder(e.id, passkeys.filter((p) => !noted.includes(p.id)), false);
        if (ids.length) await writePrivate(this.givenFile(e.id), JSON.stringify([...noted, ...ids]));
        return n;
      });
      if (!added) continue;
      given++;
      this.log(`${e.name}'s server device: ${added} passkey${added === 1 ? '' : 's'} of their account given back to it, as accounts are off here (0713)`);
    }
    return given;
  }

  /**
   * Passkeys kept in a server device's own folder joined to its person's account's, where they have one (0713: one store): as
   * the server starts with accounts on, for those given back while they were off; and as an identity moves here, for its person's server device. The
   * file is read, joined, then removed, so this is done once whatever stops it half way. How many server devices' were.
   */
  async joinPasskeys(person?: string): Promise<number> {
    let joined = 0;
    for (const e of person ? [this.byPerson(person)].filter((x): x is ServerDeviceEntry => !!x) : [...this.entries]) {
      const store = await this.storeOf(e.id);
      // eslint-disable-next-line kuraa/read-not-absent -- passed over: nothing ended for it
      if (!store || !(existsSync(join(this.dir(e.id), 'passkeys.json')) || existsSync(this.givenFile(e.id)))) continue;
      const ended = await this.inTurn(e.id, async () => {
        const own = await this.readList<Passkey>(e.id, 'passkeys.json');
        // Given back while accounts were off, and removed on its page since (a lost device's, most often): removed from the
        // account too, never brought back by joining, the sessions it signed in ended as a removal ends them.
        const dropped = (await this.given(e.id)).filter((id) => !own.some((p) => p.id === id));
        const added = await store.join(own);
        let ended = false;
        for (const id of dropped) {
          try {
            await store.remove(id);
            this.log(`${e.name}'s server device: a passkey removed on its page while accounts were off removed from their account too`);
          } catch (err) {
            this.log(`${e.name}'s server device: a passkey removed on its page while accounts were off is their account's last, kept there: ${(err as Error).message}`);
          }
          if (await this.endSignedInBy(e.id, id)) ended = true;
        }
        await rm(join(this.dir(e.id), 'passkeys.json'), { force: true });
        await rm(this.givenFile(e.id), { force: true });
        this.lists.delete(`${e.id}/passkeys.json`);
        this.log(`${e.name}'s server device: its ${own.length} passkey${own.length === 1 ? '' : 's'} joined to their account's (${added} new to it), one store for them (0713)`);
        return ended;
      });
      if (ended) await this.sessionsEnded(e.id);
      joined++;
    }
    return joined;
  }

  /** Where the ids of the account's passkeys given back to a server device are noted (`giveBackPasskeys`). */
  private givenFile(id: string): string {
    return join(this.dir(id), 'passkeys-given.json');
  }

  /**
   * The ids of the account's passkeys given back to a server device while accounts were off; none where none were. A
   * list that cannot be read is thrown, never taken for none (0832): a passkey removed since would be given back, or
   * left in the account.
   */
  private async given(id: string): Promise<string[]> {
    const file = this.givenFile(id);
    const text = await readIfThere(file);
    if (text === null) return [];
    let v: unknown;
    try {
      v = JSON.parse(text);
    } catch (e) {
      throw new Error(`A server device's ${file} could not be read (${(e as Error).message}): nothing was changed`, { cause: e });
    }
    if (!Array.isArray(v)) throw new Error(`A server device's ${file} is not a list: nothing was changed`);
    return v.filter((x): x is string => typeof x === 'string');
  }

  /** Where the server device's passkeys are kept, where not in its folder: its person's account's (0713). */
  private async storeOf(id: string): Promise<PasskeyStore | null> {
    const e = this.get(id);
    return e && this.o.passkeysOf ? this.o.passkeysOf(e.person) : null;
  }

  /** Whether the server device's keys are sealed (0709), and which of its passkeys open them. */
  async sealedBy(id: string): Promise<{ sealed: boolean; passkeys: Set<string> }> {
    const sealed = !!(await readServerDeviceVault(this.dir(id)).catch(() => null));
    return { sealed, passkeys: new Set((await this.passkeys(id)).filter((p) => typeof p.vault === 'string').map((p) => p.id)) };
  }

  /** The vault key a session's token opens: what starts its server device's hub. null where none (a server device, or a session, from before 0709). */
  async sessionVault(cookie: string | undefined): Promise<Buffer | null> {
    const m = cookie ? COOKIE.exec(cookie) : null;
    if (!m || !this.get(m[1]!)) return null;
    const file = await readServerDeviceVault(this.dir(m[1]!)).catch(() => null);
    if (!file) return null;
    const hash = hashOf(m[2]!);
    const s = (await this.kept<Session>(m[1]!, 'sessions.json')).find((x) => x.hash === hash);
    return unwrapServerDevice(m[1]!, file, s?.vault, Buffer.from(m[2]!, 'base64url'), sessionWrap(hash));
  }

  /**
   * A person's server device, while it can still be opened: one whose keys nothing opens any more (sealed, and no passkey, account
   * nor new server device's key wraps its vault key: its first passkey never made) removed first, for a new one in its place.
   */
  private async serverDeviceOf(person: string): Promise<ServerDeviceEntry | null> {
    const e = this.byPerson(person);
    if (!e) return null;
    const file = await readServerDeviceVault(this.dir(e.id)).catch(() => null);
    if (!file || file.account || this.freshVault(e.id) || (await this.passkeys(e.id)).some((p) => typeof p.vault === 'string')) return e;
    this.log(`${e.name}'s server device could not be opened any more (no passkey of theirs seals its keys): removed, for a new one`);
    await this.remove(e.id);
    return null;
  }

  /**
   * A person's server device approved from their own computer (0170): their identity's word
   * for its key. Made, with `pending` as its key, if they have none; else its vouch
   * is replaced (their name, or their identity's key, changed). Running, it is
   * started again, to say so in each workspace. `you`: their settings' store, as their computer gave it (0384), for the
   * server device to take from it; kept until approved again with another. `xwing`: its X-Wing key as their identity named
   * it in the same act (0779), kept for it to say in each workspace, where it names the key kept for it (deviceXwing).
   */
  async approve(v: Vouched, you: YouSource | null = null, xwing?: unknown): Promise<ServerDeviceEntry> {
    const e = await this.inTurn(LIST, async () => {
      let e = this.byPerson(v.id);
      // Its keys: the server device's, or those kept for it a while (deviceKey, deviceBox), which its person's word names.
      const asked = e ? null : this.pendingDevices.get(v.id);
      if (!e && (!asked || Date.now() - asked.at > DEVICE_KEY_MS)) throw new Error('This was asked too long ago: start again');
      const key = e ? await this.signingKey(e.id) : asked!.key.publicKey.toString('hex');
      const box = e ? await this.boxKey(e.id) : asked!.box.publicKey.toString('hex');
      const checked = checkVouched(v, key, box);
      if ('why' in checked) throw new Error(checked.why);
      // Never an older word than the server device has (0453, C1): its log goes on from the one kept.
      // Only where none is kept is there nothing to go on from (0832): one that cannot be read refuses the approval.
      const text = e ? await readIfThere(join(this.dir(e.id), 'vouch.json')) : null;
      const kept = text === null ? null : (JSON.parse(text) as Vouched).events;
      if (kept && !logGoesOn(checked.vouched.events, kept)) throw new Error('Your identity key has changed since this was approved. Approve again from a device that has it');
      if (!e) {
        e = { id: randomBytes(8).toString('hex'), person: v.id, name: v.name, kind: 'vouched', created: Date.now() };
        await mkdir(this.dir(e.id), { recursive: true, mode: 0o700 });
        // Sealed as it is made (0709), by a vault key of its own, kept a while for the first passkey its person makes.
        const made = newServerDeviceVault(e.id);
        await writeServerDeviceVault(this.dir(e.id), made.file);
        await writePrivate(join(this.dir(e.id), 'signing.json'), JSON.stringify({ publicKey: key, secretKey: asked!.key.secretKey.toString('hex') }));
        await keepBoxKeys(join(this.dir(e.id), 'person.json'), asked!.box);
        // Its X-Wing key too (0779), and its person's statement naming it where they gave one for it: said from the first.
        await keepXwingKeys(join(this.dir(e.id), 'person.json'), asked!.xwing);
        const named = xwing === undefined ? null : readXwingStatement(xwing);
        if (named && named.key === key && named.person === v.id && named.personKey === checked.vouched.personKey && named.xwing === asked!.xwing.publicKey.toString('hex')) {
          await keepXwingNamed(named, join(this.dir(e.id), 'person.json'));
        }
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
    this.log(`${e.name}'s server device approved from their computer`);
    return e;
  }

  /**
   * The key this server signs with as one of `person`'s devices (0702): their server device's, else one kept for them a while
   * (10 minutes), for their identity's word to name.
   */
  async deviceKey(person: string): Promise<string> {
    const e = await this.serverDeviceOf(person);
    return e ? this.signingKey(e.id) : this.pendingFor(person).key.publicKey.toString('hex');
  }

  /** The box key (its public half, hex) of the server device `deviceKey` names (0702: named in their statement for it as a device). */
  async deviceBox(person: string): Promise<string> {
    const e = await this.serverDeviceOf(person);
    return e ? this.boxKey(e.id) : this.pendingFor(person).box.publicKey.toString('hex');
  }

  /**
   * The X-Wing key of the server device `deviceKey` names, with that key's word for it (0779), for their identity to name
   * in the act that vouches for it: only for one not yet made, whose keys are here in the clear for a while. One made
   * already says its own in its person's settings, named in a later act (0755).
   */
  deviceXwing(person: string): { xwing: string; xwingProof: string } | Record<string, never> {
    if (this.byPerson(person)) return {};
    const p = this.pendingFor(person);
    const xwing = p.xwing.publicKey.toString('hex');
    return { xwing, xwingProof: xwingWord(p.key, xwing) };
  }

  /** The keys kept a while for a person's server device not yet made. */
  private pendingFor(person: string): { key: SecretPair; box: BoxKeys; xwing: BoxKeys; at: number } {
    const now = Date.now();
    for (const [k, p] of this.pendingDevices) if (now - p.at > DEVICE_KEY_MS) this.pendingDevices.delete(k);
    let p = this.pendingDevices.get(person);
    if (!p) {
      if (this.pendingDevices.size >= 1000) this.pendingDevices.delete(this.pendingDevices.keys().next().value!);
      p = { key: crypto.keyPair(), box: newBoxKeys(), xwing: newXwingKeys(), at: now };
      this.pendingDevices.set(person, p);
    }
    return p;
  }

  /**
   * This server made one of `person`'s devices (0702), by their identity's word for the key `deviceKey` gave: a word
   * unmarked (a device of theirs, as their phone is, never held), for their identity alone. Their server device made with it, or
   * its word replaced; `you`: their settings' store to take (0384); `xwing`: its X-Wing key as their identity named it (0779).
   */
  async makeDevice(person: string, given: unknown, you: unknown, xwing?: unknown): Promise<ServerDeviceEntry> {
    const e = this.byPerson(person);
    const pending = e ? null : this.pendingDevices.get(person);
    if (!e && (!pending || Date.now() - pending.at > DEVICE_KEY_MS)) throw new Error('This was asked too long ago: start again');
    const key = e ? await this.signingKey(e.id) : pending!.key.publicKey.toString('hex');
    const box = e ? await this.boxKey(e.id) : pending!.box.publicKey.toString('hex');
    const checked = checkVouched(given, key, box);
    if ('why' in checked) throw new Error(checked.why);
    // As a device, naming its box key (0702), never held.
    if (checked.vouched.held || checked.vouched.box !== box || checked.vouched.id !== person) throw new Error('Update Kuraa on the device with your identity key, and start again');
    return this.approve(checked.vouched, forServerDevice(you), xwing);
  }

  /** Their identity's word for the server device's key. */
  async vouched(id: string): Promise<Vouched | null> {
    if (!this.get(id)) return null;
    try {
      return readVouched(JSON.parse(await readFile(join(this.dir(id), 'vouch.json'), 'utf8')), await this.signingKey(id));
      // eslint-disable-next-line kuraa/read-not-absent -- re-signed
    } catch {
      return null;
    }
  }

  /** A server device, its folder and all it holds, gone (blocked; or made for a sign-up that did not finish). */
  async remove(id: string): Promise<void> {
    this.removing.add(id);
    try {
      await this.removeNow(id);
    } finally {
      this.removing.delete(id);
    }
  }

  private async removeNow(id: string): Promise<void> {
    // Its copy deleted with its folder, not sealed first.
    await this.stop(id, { seal: false });
    this.fresh.delete(id);
    // Its passkeys' wraps of its vault key, where they are its person's account's (0713): that vault goes with it.
    await (await this.storeOf(id).catch(() => null))?.wrap(null).catch((e: Error) => this.log(`a server device's passkeys' wraps not taken away: ${e.message}`));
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
   * Call `fn` whenever sessions of a server device end, once what is left is on the disk: the web side closes the WebSockets
   * those sessions opened, which a session's ending does not reach of itself (they are let in once, as they open).
   */
  onSessionsEnded(fn: (id: string) => Promise<void>): void {
    this.ended.push(fn);
  }

  /** Call `fn` whenever a server device's process ends unasked (0795): what it had open closed, to be opened again. */
  onDied(fn: (id: string) => void): void {
    this.died.push(fn);
  }

  private async sessionsEnded(id: string): Promise<void> {
    await Promise.all(this.ended.map((fn) => fn(id).catch((e: Error) => this.log(`could not close what ended sessions had open: ${e.message}`))));
  }

  /** A server device's list as kept (`lists`), read from the disk the first time: not to be changed (`readList` gives a copy). */
  private kept<T>(id: string, file: ListFile): Promise<readonly T[]> {
    const key = `${id}/${file}`;
    let list = this.lists.get(key);
    if (!list) {
      // None yet only where there is no file. One that cannot be read (or not as a list) is thrown, and read again next
      // time, never taken for none (0832): a list read as none and written back with one more lost every other passkey,
      // and a server device read as having none was removed.
      const read: Promise<readonly unknown[]> = readFile(join(this.dir(id), file), 'utf8').then((text) => {
        const v = JSON.parse(text) as unknown;
        if (!Array.isArray(v)) throw new Error(`${file} is not a list`);
        return v;
      }, (e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') return [];
        throw e;
      }).catch((e: Error) => {
        if (this.lists.get(key) === read) this.lists.delete(key);
        throw new Error(`A server device's ${file} could not be read (${e.message}): nothing was changed`, { cause: e });
      });
      this.lists.set(key, (list = read));
    }
    return list as Promise<readonly T[]>;
  }

  /** A server device's list, a copy of its own to change and write back (`writeList`). */
  private async readList<T>(id: string, file: ListFile): Promise<T[]> {
    return structuredClone(await this.kept<T>(id, file)) as T[];
  }

  /** A server device's list written, on the disk first, then kept: in the server device's turn. */
  private async writeList(id: string, file: ListFile, list: readonly unknown[]): Promise<void> {
    await writePrivate(join(this.dir(id), file), JSON.stringify(list, null, 1));
    this.lists.set(`${id}/${file}`, Promise.resolve(structuredClone(list)));
  }

  /** A server device's lists no longer kept (its folder rewritten or removed): read from the disk again when next asked for. */
  private forgetLists(id: string): void {
    for (const f of LIST_FILES) this.lists.delete(`${id}/${f}`);
  }

  /** The passkeys that sign in to a server device: its own, or its person's account's (0713), a copy to read. */
  async passkeys(id: string): Promise<Passkey[]> {
    const store = await this.storeOf(id);
    return store ? store.list() : this.readList<Passkey>(id, 'passkeys.json');
  }

  /** A passkey added; `vault`, `prf`: the server device's vault key wrapped by its PRF (0709), so that it opens the server device's keys. */
  addPasskey(id: string, p: Passkey, o: { vault?: Buffer | null; prf?: Buffer | null } = {}): Promise<void> {
    return this.inTurn(id, async () => {
      const { vault: _, ...rest } = p;
      const kept: Passkey = o.vault && o.prf ? { ...rest, vault: wrapServerDevice(id, o.vault, o.prf, passkeyWrap(p.id)) } : rest;
      const store = await this.storeOf(id);
      if (store) await store.add(kept);
      else await this.writeList(id, 'passkeys.json', [...(await this.passkeys(id)).filter((x) => x.id !== p.id), kept]);
      if (o.vault && o.prf) this.fresh.delete(id);
    });
  }

  /**
   * A passkey removed (never the last), from wherever its person's passkeys are kept (0713: their account's, where they
   * have one, which it approved for too), with the sessions it signed in, but `keep`'s (the asking one).
   */
  async removePasskey(id: string, credential: string, o: { keep?: string } = {}): Promise<void> {
    const ended = await this.inTurn(id, async () => {
      const store = await this.storeOf(id);
      const list = await this.passkeys(id);
      if (list.length <= 1 && list.some((p) => p.id === credential)) throw new Error('This is your only passkey here. Add another first');
      // Nor the last that opens the server device's keys (0709), where no account's key does: nothing would start it again.
      const file = await readServerDeviceVault(this.dir(id)).catch(() => null);
      if (file && !file.account && list.some((p) => p.id === credential && p.vault) && !list.some((p) => p.id !== credential && p.vault)) {
        throw new Error('This is your only passkey that opens your keys here. Add another first');
      }
      if (store) await store.remove(credential);
      else await this.writeList(id, 'passkeys.json', list.filter((p) => p.id !== credential));
      // And wherever it signed in, but where it is being removed from: whoever had it is signed out.
      return this.endSignedInBy(id, credential, o.keep);
    });
    if (ended) await this.sessionsEnded(id);
  }

  /**
   * A passkey removed from `person`'s account by an act of their identity (0713: the account's passkeys are their server
   * device's): the sessions it signed in to their server device ended, as where it is removed there.
   */
  async passkeyGone(person: string, credential: string): Promise<void> {
    const e = this.byPerson(person);
    if (!e) return;
    if (await this.inTurn(e.id, () => this.endSignedInBy(e.id, credential))) await this.sessionsEnded(e.id);
  }

  /** The sessions a passkey signed in ended, but `keepCookie`'s (the asking one): whether any were. In the server device's turn. */
  private async endSignedInBy(id: string, credential: string, keepCookie?: string): Promise<boolean> {
    const keep = keepCookie ? hashOf(keepCookie.replace(/^[0-9a-f]{16}\./, '')) : null;
    const sessions = await this.readList<Session>(id, 'sessions.json');
    const left = sessions.filter((s) => s.credential !== credential || s.hash === keep);
    if (left.length === sessions.length) return false;
    await this.writeList(id, 'sessions.json', left);
    return true;
  }

  /** The server device and passkey a credential id is for, if any. */
  async findPasskey(credential: string): Promise<{ serverDevice: ServerDeviceEntry; passkey: Passkey } | null> {
    for (const serverDevice of this.entries) {
      const store = await this.storeOf(serverDevice.id);
      const passkey = (store ? await store.list() : await this.kept<Passkey>(serverDevice.id, 'passkeys.json')).find((p) => p.id === credential);
      if (passkey) return { serverDevice, passkey: structuredClone(passkey) };
    }
    return null;
  }

  /** Note a passkey used (its counter, when). */
  usedPasskey(id: string, credential: string, counter: number): Promise<void> {
    return this.inTurn(id, async () => {
      const store = await this.storeOf(id);
      if (store) return store.used(credential, counter);
      const list = await this.passkeys(id);
      const p = list.find((x) => x.id === credential);
      if (!p) return;
      p.counter = counter;
      p.lastUsed = Date.now();
      await this.writeList(id, 'passkeys.json', list);
    });
  }

  /**
   * A new session for a server device: its token, for the cookie (only its hash kept). Its person has just shown it is them;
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
        // Its cookie opens the server device's keys (0709) while it lasts.
        ...(o.vault ? { vault: wrapServerDevice(id, o.vault, Buffer.from(token, 'base64url'), sessionWrap(hashOf(token))) } : {}),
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

  /** The server device a session's token is for, while it lasts (as `sessionOf`). */
  async session(cookie: string | undefined): Promise<ServerDeviceEntry | null> {
    return (await this.sessionOf(cookie))?.serverDevice ?? null;
  }

  /**
   * The server device a session's token is for, and the session, while it lasts: noted as seen (on the
   * disk at most once an hour, so a busy page does not write at every request; each minute, for
   * a shared computer's, whose life unused is shorter).
   */
  async sessionOf(cookie: string | undefined): Promise<{ serverDevice: ServerDeviceEntry; session: Session } | null> {
    const m = cookie ? /^([0-9a-f]{16})\.([A-Za-z0-9_-]{43})$/.exec(cookie) : null;
    const serverDevice = m ? this.get(m[1]!) : null;
    if (!m || !serverDevice) return null;
    const hash = hashOf(m[2]!);
    const s = (await this.kept<Session>(serverDevice.id, 'sessions.json')).find((x) => x.hash === hash);
    if (!s || !live(s, Date.now())) return null;
    if (Date.now() - s.seen <= (s.shared ? 60_000 : 3600_000)) return { serverDevice, session: { ...s } };
    // Noted as seen in its turn, in the list as it is then: a session ended meanwhile stays ended.
    return this.inTurn(serverDevice.id, async () => {
      const now = Date.now();
      const list = await this.readList<Session>(serverDevice.id, 'sessions.json');
      const s = list.find((x) => x.hash === hash);
      if (!s || !live(s, now)) return null;
      s.seen = now;
      await this.writeList(serverDevice.id, 'sessions.json', list.filter((x) => live(x, now))).catch(() => undefined);
      return { serverDevice, session: s };
    });
  }

  async sessions(id: string): Promise<Session[]> {
    const now = Date.now();
    return (await this.readList<Session>(id, 'sessions.json')).filter((s) => live(s, now));
  }

  /** End a session (signing out), or all of a server device's but `keep` (signing out everywhere else), or all. */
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

  // The server device's hub -----------------------------------------------------------

  /** Whether this person may use their server device here (0950); said wrong, not. */
  async mayUse(person: string): Promise<boolean> {
    return this.o.mayUse ? this.o.mayUse(person).catch(() => false) : true;
  }

  /**
   * A server device's hub, started if it is not running: its person signed in, using it. Once a stop under way is done. `vault`:
   * what opens its keys (0709: a session's cookie, `sessionVault`), asked for only where it is to start.
   */
  async open(id: string, vault: () => Promise<Buffer | null> = async () => null): Promise<ServerDeviceProcess> {
    const stopping = this.stopping.get(id);
    if (stopping) {
      await stopping;
      return this.open(id, vault);
    }
    const r = this.running.get(id);
    // One taken as unwell (a call it did not answer in time): stopped, and started again, as one that died is.
    if (r?.proc.unwell) {
      this.log(`${this.get(id)?.name ?? id}'s server device ${r.proc.unwell}: stopped, and started again`);
      void this.stop(id);
      return this.open(id, vault);
    }
    if (r) {
      r.seen = Date.now();
      if (Date.now() - r.looked > LOOK_MS) void this.copyIn(id);
      return r.proc;
    }
    const starting = this.starting.get(id);
    if (starting) return starting;
    if (this.closed) throw new Error('This server is stopping');
    if (this.places.take(id)) return this.begin(id, vault);
    return this.inTurnToRun(id, vault);
  }

  /** A server device's hub started, its place taken: given up again where it does not start. */
  private begin(id: string, vault: () => Promise<Buffer | null>): Promise<ServerDeviceProcess> {
    const p = vault().then((v) => this.startProcess(id, v)).catch((e: unknown) => {
      if (!this.running.has(id)) this.places.leave(id);
      throw e;
    }).finally(() => this.starting.delete(id));
    this.starting.set(id, p);
    return p;
  }

  /**
   * A server device's hub with no place for it to run (1000 B5): in line, started in its turn, and room looked for at
   * once. Whoever asks is answered within ANSWER_MS, by its hub or that it waits (ServerDeviceWaits), its place in line
   * kept while it is asked for again.
   */
  private async inTurnToRun(id: string, vault: () => Promise<Buffer | null>): Promise<ServerDeviceProcess> {
    // One that could not start is told so now, not after its wait.
    await this.mayStart(id, await vault());
    if (this.running.has(id) || this.starting.has(id) || this.stopping.has(id)) return this.open(id, vault);
    let w = this.places.inLine(id);
    if (w) {
      w.asked = Date.now();
      w.vault = vault;
    } else {
      if (this.places.take(id)) return this.begin(id, vault);
      const { promise: started, resolve, reject } = Promise.withResolvers<ServerDeviceProcess>();
      started.catch(() => undefined);
      const mine: Waiting = { asked: Date.now(), vault, started, begin: () => void this.begin(id, mine.vault).then(resolve, reject), refuse: reject };
      this.places.join(id, (w = mine));
      this.log(`${this.get(id)?.name ?? id}'s server device waits for its turn: as many run as may at once`);
      if (!this.room) {
        this.room = setInterval(() => void this.makeRoom(), this.o.places?.roomMs ?? ROOM_MS);
        this.room.unref();
      }
      void this.makeRoom();
    }
    const waiting = w;
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        waiting.started,
        new Promise<never>((_, no) => { timer = setTimeout(() => no(new ServerDeviceWaits()), this.o.places?.answerMs ?? ANSWER_MS); }),
      ]);
    } catch (e) {
      // Started with another's session, which ended meanwhile: this one's own asked with.
      if (e instanceof ServerDeviceLocked && waiting.vault !== vault) return this.open(id, vault);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Room made for those in line: as many running ones as wait, but for those stopping already, stopped where their person
   * is not using them, the longest unused first. Not in use: nothing done there for a while (QUIET_MS; PAGE_QUIET_MS with
   * a page open), and no work its person started under way, for a day at most (0710). Those no one asks for any more taken
   * out of the line first.
   */
  private async makeRoom(): Promise<void> {
    if (this.makingRoom || this.closed) return;
    this.makingRoom = true;
    try {
      const p = this.o.places;
      const gone = Date.now() - (p?.askedMs ?? ASKED_MS);
      this.places.refuse((_, w) => w.asked < gone, () => new ServerDeviceWaits());
      if (!this.places.waiting && this.room) {
        clearInterval(this.room);
        this.room = null;
      }
      const quiet = (r: Running) => Date.now() > r.until && Date.now() - r.used > (r.sockets ? p?.pageQuietMs ?? PAGE_QUIET_MS : p?.quietMs ?? QUIET_MS);
      if (this.places.waiting <= this.stopping.size) return;
      const idle = await Promise.all([...this.running].filter(([, r]) => quiet(r)).map(async ([id, r]) => {
        // One that does not answer is not in use either (unwell: started again at its next request).
        const [work, edited] = await Promise.all([r.proc.workUnderWay(), r.proc.lastEdited()]).catch(() => [false, 0] as const);
        r.used = Math.max(r.used, edited);
        return { id, r, busy: work && Date.now() - r.used <= WORK_MOST_MS };
      }));
      for (const { id, r, busy } of idle.sort((a, b) => a.r.used - b.r.used)) {
        if (this.places.waiting <= this.stopping.size) return;
        if (busy || !quiet(r) || this.running.get(id) !== r) continue;
        this.log(`${this.get(id)?.name ?? id}'s server device, not in use, stopped: its place given to one waiting`);
        void this.stop(id);
      }
    } finally {
      this.makingRoom = false;
    }
  }

  /**
   * Its vault key as its process sealed it, as it stopped (0795), for each box key its person's identity names for a device
   * of theirs in its workspaces (0073, step 4b), in place of those it was sealed to before: a device removed since is left
   * out. Sealed to the X-Wing key their identity named for that device where it named one (0755), safe from a quantum
   * computer; else to the box key. Kept by the box key either way, which the device asks by. What does not look like
   * one is left out.
   */
  private async keepSeals(id: string, given: unknown): Promise<void> {
    if (!given || typeof given !== 'object') return;
    const devices: Record<string, string> = {};
    for (const [b, sealed] of Object.entries(given as Record<string, unknown>)) {
      if (/^[0-9a-f]{64}$/.test(b) && typeof sealed === 'string' && sealed.length < 16_384) devices[b] = sealed;
    }
    await this.inTurn(id, async () => {
      const file = await readServerDeviceVault(this.dir(id)).catch(() => null);
      if (!file) return;
      await writeServerDeviceVault(this.dir(id), { ...file, devices });
    });
  }

  /** Its vault key as sealed to a device of its person's, by that device's box key (0073, step 4b); null where none is. */
  async vaultFor(person: string, box: string): Promise<string | null> {
    const e = this.byPerson(person);
    if (!e) return null;
    return (await readServerDeviceVault(this.dir(e.id)))?.devices?.[box] ?? null;
  }

  /**
   * Opened for an ask from a device of its person's (0073, step 4b; its Decided, 7), by the vault key that device opened
   * from what was sealed to it: started where it is shut, kept as one used is (IDLE_MS from now), and any work it starts
   * run to its end (0710). Refused where the key is not its own.
   */
  async openFor(person: string, vault: Buffer): Promise<{ until: number }> {
    const e = this.byPerson(person);
    if (!e) throw new Error('Make this server one of your devices first');
    const sealed = await readServerDeviceVault(this.dir(e.id));
    if (!sealed || !isServerDeviceVault(e.id, sealed, vault)) throw new ServerDeviceLocked('That key doesn’t open your keys here. Sign in once in a browser, then try again');
    await this.open(e.id, async () => vault);
    this.touch(e.id, { person: true });
    this.log(`${e.name}'s server device opened for an ask from a device of theirs`);
    const until = Date.now() + (this.o.idleMs ?? IDLE_MS);
    const r = this.running.get(e.id);
    if (r) r.until = until;
    return { until };
  }

  /**
   * A request, or a room, using a running server device: it stays up while there are any. `person`: its person did
   * something, which keeps its place from whoever waits (Running.used).
   */
  touch(id: string, o: { socket?: 1 | -1; person?: boolean } = {}): void {
    const r = this.running.get(id);
    if (!r) return;
    r.seen = Date.now();
    if (o.person) r.used = r.seen;
    if (o.socket) r.sockets = Math.max(0, r.sockets + o.socket);
  }

  /** Who a server device is of, where it may start: its person allowed one here, and `vault` its own key. Thrown where not. */
  private async mayStart(id: string, vault: Buffer | null): Promise<{ e: ServerDeviceEntry; sealed: boolean }> {
    const e = this.removing.has(id) ? null : this.get(id);
    if (!e) throw new Error('No such server device');
    if (!(await this.mayUse(e.person))) throw new ServerDeviceNotOffered();
    const sealed = await readServerDeviceVault(this.dir(id));
    if (sealed && !isServerDeviceVault(id, sealed, vault)) throw new ServerDeviceLocked('Sign in again with a passkey to open your keys here');
    return { e, sealed: !!sealed };
  }

  /**
   * A server device's process started (0795), its hub in it: given its vault key, where its keys are sealed (0709), once
   * that key is shown to be its own; this process keeps nothing of it once handed over.
   */
  private async startProcess(id: string, vault: Buffer | null): Promise<ServerDeviceProcess> {
    const { e, sealed } = await this.mayStart(id, vault);
    const dir = this.dir(id);
    const proc = await ServerDeviceProcess.start({
      id, dir, person: e.person, name: e.name, server: this.o.name,
      ...(this.o.staticDir ? { staticDir: this.o.staticDir } : {}),
      peers: this.o.peers,
      ...(this.o.runCode ? { runCode: this.o.runCode, codeOptions: codeOptionsKept(this.o.data) } : {}),
      ...(this.o.timings ? { timings: this.o.timings } : {}),
      vault: sealed ? vault : null,
    }, {
      memoryMb: this.o.deviceMemory ?? defaultDeviceMemory(),
      here: () => this.o.here?.(e.person) ?? null,
      log: (m) => this.o.log?.(`[server device ${e.name}] ${m}`),
      said: (m) => this.log(m),
      ...(this.o.callMs !== undefined ? { callMs: this.o.callMs } : {}),
    });
    this.running.set(id, { proc, seen: Date.now(), used: Date.now(), until: 0, sockets: 0, looked: 0 });
    proc.exit((why) => void this.exited(id, proc, why));
    // Its person's workspaces copied in: a moment waited for, so the first list the app asks for has them, here or
    // under way (listed as opening, the app asking again until they are here).
    const copying = this.copyIn(id);
    await Promise.race([copying, new Promise((r) => setTimeout(r, 3000))]);
    return proc;
  }

  /**
   * A server device's process ended. Unasked (it ran out of memory, or was killed): taken off those running, said, and
   * what it had open closed (`onDied`), to be started again at its next request; its copy, left plain, is opened as it
   * is then (sealedCopy.ts). Either way, what it said of its seals as it stopped, kept (`keepSeals`).
   */
  private async exited(id: string, proc: ServerDeviceProcess, why: string): Promise<void> {
    if (this.running.get(id)?.proc === proc) {
      this.running.delete(id);
      this.places.leave(id);
      this.log(`${this.get(id)?.name ?? id}'s server device's process ${why}, unasked: started again at its next request`);
      for (const fn of this.died) {
        try {
          fn(id);
        } catch (e) {
          this.log(`could not close what a server device had open: ${(e as Error).message}`);
        }
      }
      if (proc.said?.devices) await this.keepSeals(id, proc.said.devices).catch((e: Error) => this.log(`could not keep a server device's seals for its person's devices: ${e.message}`));
    }
  }

  /**
   * A page published from a sealed workspace (0757), which the server holds nothing of: made by a server device running
   * now whose person reads it, as the server made it from its own copy before (0268). The first made; else the first
   * waiting; null where no running server device has it published.
   */
  async publishedPage(id: string): Promise<PublishedPage | null> {
    let waiting: PublishedPage | null = null;
    for (const r of [...this.running.values()]) {
      const page = await r.proc.publishedPage(id).catch(() => null);
      if (page && !('waiting' in page)) return page;
      waiting ??= page;
    }
    return waiting;
  }

  /**
   * The server's workspaces its person is in, copied into a running server device where it
   * has none (0170): from the server's own copy, on this computer; in a sealed workspace, from the sealed packs the
   * server carries (0757: copyFromDevice).
   */
  async copyIn(id: string): Promise<void> {
    const r = this.running.get(id);
    const e = this.get(id);
    if (!r || !e) return;
    r.looked = Date.now();
    // All at once: each listed as opening while it is copied, so none waits behind another unseen.
    await Promise.all((await this.o.server.workspacesOf(e.person)).map(async (w) => {
      const src = await this.o.server.source(w.workspace);
      if (!src || this.running.get(id) !== r) return;
      try {
        // One the server device holds already is the one held (copyFrom), copied no more.
        const got = await r.proc.copyFrom(src);
        if (got.added) this.log(`${e.name}'s server device has ${w.name} now`);
      } catch (err) {
        this.log(`could not copy ${w.name} to ${e.name}'s server device: ${(err as Error).message}`);
      }
    }));
  }

  /**
   * Stop a server device's hub, if it runs (or is starting). Known as stopping at once: what asks for the server device meanwhile
   * (`open`) waits for it, then starts it again, so that a caller may answer before it is done, and the next request
   * finds the server device as it is now (a key it was given, taken), never the hub closing nor a second on its folder.
   * Its process seals its vault key for its person's devices and its copy as it stops (0073, step 4b), but where `seal`
   * is false (a server device being removed, whose folder goes), then ends (0795).
   */
  stop(id: string, o: { seal?: boolean } = {}): Promise<void> {
    // One being removed waits in no line; any other keeps its turn, and starts as it is by then.
    if (o.seal === false) this.places.refuse((x) => x === id, () => new Error('No such server device'));
    const before = this.stopping.get(id);
    const stopping: Promise<void> = (async () => {
      await before;
      await this.starting.get(id)?.catch(() => undefined);
      const r = this.running.get(id);
      if (!r) return;
      this.running.delete(id);
      const said = await r.proc.stop(o.seal !== false).catch((e: Error) => {
        this.log(`could not stop a server device: ${e.message}`);
        return null;
      }).finally(() => this.places.leave(id));
      // Its vault key sealed to each device of its person's as their workspaces name them now, as its process sealed it,
      // for an ask from one while it is shut (0073, step 4b).
      if (said?.devices && o.seal !== false) await this.keepSeals(id, said.devices).catch((e: Error) => this.log(`could not seal a server device's key for its person's devices: ${e.message}`));
    })().finally(() => {
      if (this.stopping.get(id) === stopping) this.stopping.delete(id);
    });
    this.stopping.set(id, stopping);
    return stopping;
  }

  /**
   * Once a minute: server devices unused for a while stopped; server devices whose key a workspace
   * blocked (Block…, under their person's computers) removed whole, their
   * sessions with them, as a lost computer is cut off.
   */
  async sweepNow(): Promise<void> {
    // Those running and those ended looked over side by side: a removal never waits behind a seal.
    await Promise.all([this.sweepRunning(), this.sweepEnded()]);
  }

  /**
   * The running server devices, SWEEP_AT_ONCE at a time (1000 B5): each call to a process bounded (serverDeviceProcess.ts's
   * CALL_MS), so one that does not answer holds up its own turn alone.
   */
  private async sweepRunning(): Promise<void> {
    const now = Date.now();
    const at = pLimit(SWEEP_AT_ONCE);
    await Promise.all([...this.running].map(([id, r]) => at(async () => {
      if (!r.sockets && now - r.seen > (this.o.idleMs ?? IDLE_MS)) {
        // Work its person started there runs to its end (0710): a run, a render, a copy, with its keys open as they are
        // while it runs, for a day at most after the last request. Stopped once it is done, as one unused.
        const working = await r.proc.workUnderWay().catch(() => false);
        if (working && now - r.seen <= WORK_MOST_MS) return;
        await this.stop(id);
        this.log(`${this.get(id)?.name ?? id}'s server device stopped, ${working ? 'its work not done after a day' : r.proc.unwell ? 'not answering' : 'unused'}`);
      } else if (r.sockets) {
        // Sessions run out by time too (unused, or at their most), with nothing ending them (0613 M8, 0249): the rooms
        // they opened closed then, as on signing out, or a cookie taken would go on editing as long as its page is open.
        await this.sessionsEnded(id);
      }
    })));
  }

  /** Server devices whose key no longer signs for their person: removed whole, their sessions with them. */
  private async sweepEnded(): Promise<void> {
    // Asked of the workspaces once for every server device (0831 R3), not once for each.
    const entries = [...this.entries];
    const ended = await this.endedWhy(entries);
    for (const [i, e] of entries.entries()) {
      const why = ended[i];
      if (why) {
        this.log(`${e.name}'s server device was ${why}: removed, and its sessions ended`);
        await this.remove(e.id);
      }
    }
  }

  /**
   * Why this server device's key no longer signs for its person, if it does not: blocked in a workspace (a drop, 0072), or
   * removed by its person (Remove…, 0433) or left out of their identity's recovery (0453, M1), or left out when they
   * moved their identity off this server or recovered it, before a device of theirs revoked it (0709: once its person
   * holds their identity, a server device their move did not keep ends). Either way its sessions and passkeys must not outlast it.
   * For each of these, asked of the workspaces together (Hub.keysEnded); one whose key cannot be read is said in the log
   * and passed over, the rest asked all the same.
   */
  async endedWhy(entries: readonly ServerDeviceEntry[]): Promise<(string | null)[]> {
    const signing: { i: number; person: string; key: string }[] = [];
    for (const [i, e] of entries.entries()) {
      // eslint-disable-next-line kuraa/read-not-absent -- passed over: fewer listed
      if (!existsSync(join(this.dir(e.id), 'signing.json'))) continue;
      try {
        signing.push({ i, person: e.person, key: await this.signingKey(e.id) });
      } catch (err) {
        this.log(`${e.name}'s server device's key could not be read to see whether it still signs for its person: ${(err as Error).message}`);
      }
    }
    const out: (string | null)[] = entries.map(() => null);
    if (!signing.length) return out;
    const ended = await this.o.server.keysEnded(signing.map(({ person, key }) => ({ person, key })));
    for (const [j, s] of signing.entries()) out[s.i] = ENDED_WHY[ended[j] ?? 'none'] ?? null;
    return out;
  }
}

/** Why a server device ended (endedWhy), as said in the log. */
const ENDED_WHY: Record<string, string> = { dropped: 'blocked in a workspace', revoked: 'removed by its person', 'left out': 'left out when its person moved their identity' };

const live = (s: Session, now: number) =>
  s.shared
    ? now - s.seen < SHARED_SESSION_IDLE_MS && now - s.created < SHARED_SESSION_MOST_MS
    : now - s.seen < SESSION_IDLE_MS && now - s.created < SESSION_MOST_MS;
