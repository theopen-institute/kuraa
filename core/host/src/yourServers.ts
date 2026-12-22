// Your servers (decisions 0442, 0451, 0456): each server paired with you, kept in your settings' store (0205) so every
// computer of yours knows it, sealed with your settings key (0454, sealing.ts: each computer of yours holds it, and no
// server device, server or backup does; a recovery leaves it as it was, so your servers stay: 0453, M3). Each holds the server's line (its name,
// where to reach it), your role there, and whether new workspaces go to it.
//
// - Paired by the words `kuraa server pair` (or its owner's Add an admin…) shows, typed here: the claim they carry
//   honoured, as your identity, making you its owner where it has none, else an admin (0456); the line kept.
// - Every request says who you are (signed over its connection): a workspace added to one is an invite link for a
//   server made there (the owner's, for one), handed to the server over the DHT (serverAdd.ts); the server joins by
//   it, as `server join` would.
// - Removed: you leave its people where it is reached (its owner too, leaving it with none), and the entry is removed.
// - The role is the server's to say: kept here as last heard, to show.
// - So is its name (0645): each answer says it as it is now (a server's new --name, domain or address, once it starts
//   with it), and the entry takes it where it differs, on every computer of yours; one from a server that says none
//   stays as its pairing words gave it.
// - Each carries your settings' store, sealed (0830), and is taken out of it as it is removed (0963); one removed before,
//   still carrying it, is listed apart, to take out.
// - The server keeping your identity (0611), where it keeps its accounts' workspaces too (0697): kept here as yours with
//   no role, marked `account`, without words; your workspaces handed to it (hub-accountServer.ts), each once (`handed`),
//   so one whose owner took it out is not handed again.
import type { ActSaid } from './signerActs.js';
import { HttpError } from './base/errors.js';
import type { Person, PersonKeys, Vouched } from './peers/person.js';
import type { AddAnswer, AddRequest, ComponentSet, IdentitySigner, RefusalCode, ServerAbout, ServerForPeopleShown, ServerAccountsShown, ServerGivenShown, ServerInvitationShown, ServerPerson, ServerPeopleRole, ServerSettingsChange, ServerSettingsShown } from './peers/serverAdd.js';
import { checkLine, checkName, readServerLine, type ServerLine } from './peers/serverLine.js';
import { readSealKey, seal, sealKeys, unsealAny } from './sealing.js';
import { SERVER_KEY, serverSetting } from './you.js';
import { isHexKey } from './peers/shapes.js';
import { setsOf, setsOnServerDevice, type SetForYou } from './serverSets.js';
import { reportsOrigin } from './reports.js';
import type { SigningKey } from './signer.js';

/** Talking to a server (the DHT, and Protomux with it): loaded only when first asked, as the peer layer is. */
const talk = () => import('./peers/serverAdd.js');

/** An act you started, in which your identity's key may be read, asking for your presence (0578: person.ts, identityAct). */
const asYou = async <T>(reason: string, act: () => Promise<T>, said?: ActSaid): Promise<T> => (await import('./peers/person.js')).identityAct(reason, act, said);
/** A request to one of your servers, as you (0743, step 5): the dialog names the server. */
const toServer = (server: string, what: string): ActSaid => ({ t: 'server', server, what });

/** A server kept only as one of your devices (0073, step 4b): no role there, keeping nothing of yours. Not shown among your servers. */
const deviceOnly = (s: YourServer): boolean => !!s.device && !s.role && !s.account;

/** A server's entry, as sealed. */
export interface YourServer extends ServerLine {
  /** Whether a new workspace made on a computer of yours is offered to it, ticked (on when paired). */
  newWorkspaces: boolean;
  /** When it was paired, in ms since 1970. */
  paired: number;
  /** Your role there (0451), as it last said: none where it said you have none (or it was paired before 0456). */
  role?: ServerPeopleRole;
  /**
   * When your identity was recovered, until you next look at its owner and admins (0473 M9): whoever had your key
   * before may have changed them, which the recovery does not undo.
   */
  recovered?: number;
  /** It keeps your identity and the workspaces you own (0697): handed them without a role there. */
  account?: true;
  /** The workspaces (their own ids) handed to it as it keeps your identity (0697): each once. */
  handed?: string[];
  /** It keeps the workspaces you own too (0697); marked `account` without it, it keeps only your identity. */
  keeps?: true;
  /** The workspaces (their own ids) it gives you (0698) that you were in or joined: each joined once. */
  joined?: string[];
  /** The workspaces it gives you to keep (0698), as it last said: not left from your app. */
  kept?: string[];
  /**
   * It is one of your devices (0702): kept so that each computer of yours can ask it to open while you are away (0073,
   * step 4b). One you have no role on and that keeps nothing of yours is not shown among your servers.
   */
  device?: true;
  /** What it sets for you (0699), as it last said: laid over your settings while it keeps your identity. */
  sets?: SetForYou;
}

/** The most workspaces an entry says it was handed (0697), or joined (0698): past it, the earliest let go of. */
const HANDED_MOST = 2000;
const ids = (v: unknown[]): string[] => v.filter((x): x is string => typeof x === 'string').slice(-HANDED_MOST);

/** A server as a page is shown it. */
export interface ServerShown {
  key: string;
  name: string;
  newWorkspaces: boolean;
  /** Your role there (0451), as it last said; null where it said you have none: pair it again. */
  role: ServerPeopleRole | null;
  /** Your identity was recovered since you last looked at its owner and admins (0473 M9): look again. */
  recovered: boolean;
  /** It keeps your identity (0611); `keeps`, the workspaces you own too (0697). */
  account: boolean;
  keeps: boolean;
}

/** A server's owner and admins, as its owner or an admin is shown them (0451). */
export interface ServerPeopleShown {
  owner: ServerPerson | null;
  admins: ServerPerson[];
  you: ServerPeopleRole | null;
  /** Your identity's id: which of them is you. */
  me: string;
  /**
   * Said from the server's answer of the last minute (0528), not asked just now: the page shows it at once and asks
   * again (`fresh`) to bring it up to date.
   */
  earlier?: true;
}

/**
 * Whether a server of yours answered just now (0520), as Settings › You shows it beside its name; with your role there as
 * it said, and why it was not reached, or what it refused.
 */
export interface ServerStatusShown {
  /** Its name as now kept (0645): as it said just now, where it says one. */
  name: string;
  reached: boolean;
  role: ServerPeopleRole | null;
  /** Why it was not reached; or, reached, what it refused (anything but your having no role there). */
  why?: string;
  /** The release it runs, as it last said (none: one that does not say, or never said it to you). */
  release?: string;
  /** A newer release it could take, as it last said (0951). */
  newer?: string;
  /** Where it takes reports (0936), as it last said: its web side; none where it takes none. */
  reports?: string;
}

/**
 * How long a server is given to download and put a release in place (0951), answering an update: as long as it holds the
 * connection for it (serverAdd.ts's UPDATE_HELD_MS), and a moment to answer.
 */
const UPDATE_MS = 5 * 60_000 + 20_000;

/** Why nothing of your servers is changed here now (0660): this computer waits for the key your other computers seal with. */
export const KEY_WAITING = 'Your settings key has not reached this computer yet. Try again in a moment.';

/** A server's refusal (400), with its code where it says one (1000 R5): the code read here, the words for people. */
export class ServerRefused extends HttpError {
  constructor(
    message: string,
    readonly refusal?: RefusalCode,
  ) {
    super(400, message);
    this.name = 'ServerRefused';
  }
}

/**
 * Whether a server's refusal says you have no role there (1000 R5): by its code, `no-role`, never by its words, which
 * may be put otherwise. One that says no code is from before the code.
 */
export function saysNoRole(e: unknown): boolean {
  if (!(e instanceof HttpError) || e.status !== 400) return false;
  if (e instanceof ServerRefused && e.refusal) return e.refusal === 'no-role';
  // TRANSITION(1000, until 0.39): a server from before 1000 R5 says you have no role there in its words alone.
  return /not this server’s owner/.test(e.message);
}

/** The key a change to your servers is sealed with: thrown (409) while this computer waits for it (0660). */
const sealingKey = (o: { key: Buffer | null }): Buffer => {
  if (!o.key) throw new HttpError(409, KEY_WAITING);
  return o.key;
};

/** Your settings' store, as far as servers go: null where it is not open here. */
export interface ServerStore {
  servers(): Promise<Record<string, string> | null>;
  changeServers(change: Record<string, string | null>): Promise<void>;
  /**
   * Changed as `fn` says of the servers as they are now, read and written in one turn of the store's (1000 R5): what a
   * change of one field of an entry is made by, so that another's change made meanwhile is not written over.
   */
  changeServersBy(fn: (servers: Record<string, string>) => Record<string, string | null>): Promise<void>;
}

/**
 * An entry opened, or null where it opens with none of the keys (another identity's, or changed); `stale` where it opened
 * only with a key before the first, to be sealed again.
 */
export function openServer(keys: Buffer | readonly Buffer[], serverKey: string, sealed: string): (YourServer & { stale?: true }) | null {
  const o = unsealAny(Buffer.isBuffer(keys) ? [keys] : keys, sealed, serverSetting(serverKey));
  const v = (o?.value ?? null) as Partial<YourServer> | null;
  if (!v || typeof v !== 'object' || v.key !== serverKey) return null;
  const line = checkLine(v);
  if (!line) return null;
  // A claim is used once, as it is paired: never kept. (A pairing, 0442's, checkLine leaves out.)
  const { claim, ...kept } = line;
  void claim;
  return { ...kept, newWorkspaces: v.newWorkspaces !== false, paired: typeof v.paired === 'number' ? v.paired : 0, ...(v.role === 'owner' || v.role === 'admin' ? { role: v.role } : {}), ...(typeof v.recovered === 'number' && v.recovered > 0 ? { recovered: v.recovered } : {}), ...(v.account === true ? { account: true as const } : {}), ...(v.keeps === true ? { keeps: true as const } : {}), ...(v.device === true ? { device: true as const } : {}), ...(Array.isArray(v.handed) ? { handed: ids(v.handed) } : {}), ...(Array.isArray(v.joined) ? { joined: ids(v.joined) } : {}), ...(Array.isArray(v.kept) ? { kept: ids(v.kept) } : {}), ...(setsOf(v.sets) ? { sets: setsOf(v.sets)! } : {}), ...(o!.by > 0 ? { stale: true as const } : {}) };
}

export const sealServer = (key: Buffer, s: YourServer) => seal(key, s, serverSetting(s.key));

const shown = (s: YourServer): ServerShown => ({ key: s.key, name: s.name, newWorkspaces: s.newWorkspaces, role: s.role ?? null, recovered: !!s.recovered, account: !!s.account, keeps: !!s.keeps });

export interface YourServersOptions {
  /** Your settings' store, while it is open here. */
  store: () => ServerStore | null;
  /** The key to seal with now (0660: SettingsKeys.sealKeyNow), null while this computer waits for it. Not given: the key this computer has, none made. */
  sealKey?: () => Promise<Buffer | null>;
  /** Your identity, as this computer keeps it. */
  person: () => Promise<Person | null>;
  /** Whose these are: their keys (PersonKeys, 0719; 0479: each hub's own), their settings keys beside them. */
  keys: PersonKeys;
  /**
   * This device's signing key and your identity's vouch for it, where it is vouched for (0473 W1): what asks your servers
   * where the identity's secret is not here.
   */
  device?: () => Promise<{ key: SigningKey; vouched: Vouched } | null>;
  /** The line a server's pairing words carry, fetched (http.ts's redeemed, for kind server). */
  redeem: (typed: string) => Promise<string>;
  /** Your settings' store as a server made your device takes it (0384, youStore.ts's forServerDevice); null where none is kept. */
  youSource?: () => Promise<unknown>;
  /**
   * Your settings' store as your servers are handed it to carry, sealed (0830): whether a server (its key) is among its
   * servers, a link for a server to it, that link taken back; null where it is not open here.
   */
  settingsFor?: () => SettingsForServers | null;
  /** What this computer is called, for a server's log of what it was handed. */
  by?: () => Promise<string>;
  /** DHT bootstrap servers, as this computer's devices use (none: the public network). */
  bootstrap: () => unknown[] | undefined;
  /**
   * On a server device (0950): the server it is on, with what its owner sets for the people using it, laid over theirs
   * there before what the server keeping their identity sets.
   */
  deviceServer?: () => Promise<{ name: string; sets?: SetForYou } | null>;
  log: (m: string) => void;
}

/** Your settings' store as it is handed to your servers (0830; YourServersOptions.settingsFor). */
export interface SettingsForServers {
  holds(serverKey: string): Promise<boolean>;
  /** The servers carrying it now, by key, as its devices name them. */
  carriers(): Promise<{ key: string; name: string }[]>;
  link(): Promise<string>;
  revoke(link: string): Promise<void>;
  /** A server taken out of it (0963), as a workspace's owner takes a server out: it lets go of its copy. */
  takeOut(serverKey: string): Promise<void>;
}

const NOT_KEPT = 'This host does not have your settings, so it has no servers of yours';
/**
 * How long the server is given to answer a claim, just paired: as long as its words were given to be found (a minute),
 * not a routine request's 20 seconds, as the server was reached a moment before and a slow start here should not
 * spend the words for nothing.
 */
const CLAIM_ASK_MS = 60_000;
/** How long a server is given to answer whether it is reached (0520): sooner than a routine request, as a page waits on it. */
const STATUS_ASK_MS = 15_000;
/**
 * How long a server reached is said to be without asking it again (0520): a server takes thirty requests a minute from
 * one address (serverAdd.ts), which You opened a few times should not spend before its owner and admins are asked (its view) or a hand-off.
 */
const REACHED_MS = 60_000;
/**
 * How long the DHT node is kept after a server of yours was asked (0528): the next request within it neither starts a
 * node afresh nor looks the server up again (the node remembers where it found it), so its view opened again, or a
 * change made there, is answered in a moment rather than in seconds.
 */
const WARM_MS = 2 * 60_000;

/** The hub's side: your servers listed, paired, changed, removed, and handed links; their owner and admins (0451). */
export class YourServers {
  constructor(private readonly o: YourServersOptions) {}

  /** When each server (by its DHT key) last answered any request, and what it refused then (0520): whether for want of a role. */
  private readonly heard = new Map<string, { at: number; why?: string; noRole?: true }>();
  /** What each server (by its DHT key) last said of its owner and admins, and when (0528): shown again within the minute. */
  /** Servers that refused to carry your settings (0830), not asked again while this computer runs. */
  private readonly settingsRefused = new Set<string>();
  private readonly saidPeople = new Map<string, { at: number; owner: ServerPerson | null; admins: ServerPerson[]; you: ServerPeopleRole | null }>();
  /** The release each server (by its DHT key) last said it runs, with its people: shown beside its name. */
  private readonly releases = new Map<string, string>();
  /** A newer release each could take (0951), as it last said with its people: none where it said none. */
  private readonly newer = new Map<string, string>();
  /** Where each server takes reports (0936), as it last said, by where it is reached. */
  private readonly reportsAt = new Map<string, string>();
  /** The DHT node held between requests (0528), let go of WARM_MS after the last; none once closed. */
  private warm: { held: Promise<(() => Promise<void>) | null>; timer?: NodeJS.Timeout } | null = null;
  private closed = false;

  /** The DHT node held, made where it is not, until WARM_MS from now. */
  private async keepWarm(): Promise<void> {
    if (this.closed) return;
    if (!this.warm) {
      const held = talk().then((t) => t.holdDht(this.o.bootstrap())).catch(() => null);
      this.warm = { held };
    }
    const w = this.warm;
    clearTimeout(w.timer);
    w.timer = setTimeout(() => void this.letGo(w), WARM_MS);
    w.timer.unref?.();
    await w.held;
  }

  private async letGo(w = this.warm): Promise<void> {
    if (!w) return;
    if (this.warm === w) this.warm = null;
    clearTimeout(w.timer);
    await (await w.held)?.().catch(() => undefined);
  }

  /** The DHT node held between requests let go of, and none held again: as the hub closes. */
  async close(): Promise<void> {
    this.closed = true;
    await this.letGo();
  }

  private async open(): Promise<{ store: ServerStore; key: Buffer | null; person: Person; servers: YourServer[] } | null> {
    const store = this.o.store();
    const person = await this.o.person();
    const stored = await store?.servers();
    if (!store || !person || !stored) return null;
    // The key to seal with now (0660: the one your store says, null while this computer waits for it), and the others
    // this computer has: what opens only with one but the first is sealed again with it, where there is one to seal with.
    const key = this.o.sealKey ? await this.o.sealKey() : await readSealKey(this.o.keys.file);
    const keys = await this.openingKeys(key);
    const opened = Object.entries(stored).map(([k, v]) => openServer(keys, k, v)).filter((s): s is YourServer & { stale?: true } => !!s);
    const stale = opened.filter((s) => s.stale);
    const servers: YourServer[] = opened.map(({ stale: _, ...s }) => s);
    if (stale.length && key) {
      // Each sealed again as it is when the store's turn comes (1000 R5), where it is still sealed with an older key.
      const again = (now: Record<string, string>) => Object.fromEntries(stale.flatMap(({ key: k }) => {
        const e = now[k] === undefined ? null : openServer(keys, k, now[k]!);
        if (!e?.stale) return [];
        const { stale: _, ...s } = e;
        void _;
        return [[k, sealServer(key, s)]];
      }));
      await store.changeServersBy(again).catch((e: Error) => this.o.log(`your servers: could not seal them again with your settings key: ${e.message}`));
    }
    return { store, key, person, servers: servers.sort((a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : 1)) };
  }

  /** The keys an entry is opened with: the one sealed with now first, then the others this computer has. */
  private async openingKeys(key: Buffer | null): Promise<Buffer[]> {
    return [...(key ? [key] : []), ...(await sealKeys(this.o.keys.file)).filter((k) => !key || !k.equals(key))];
  }

  /**
   * A server's entry changed as `f` says of it as it is now (1000 R5): opened, changed and sealed again in one turn of
   * your store's, so a change of one field (a role, a workspace handed, a name) made while another is made keeps the
   * other's. `f` is given the entry (null where there is none) and gives it changed, or null to leave it as it is.
   * Whether it changed it.
   */
  private async changeOne(o: { store: ServerStore; key: Buffer | null }, serverKey: string, f: (s: YourServer | null) => YourServer | null): Promise<boolean> {
    const key = sealingKey(o);
    const keys = await this.openingKeys(key);
    let changed = false;
    await o.store.changeServersBy((stored) => {
      const sealed = stored[serverKey];
      const opened = sealed === undefined ? null : openServer(keys, serverKey, sealed);
      const { stale: _, ...was } = opened ?? { stale: undefined };
      void _;
      const now = f(opened ? (was as YourServer) : null);
      changed = !!now;
      return now ? { [serverKey]: sealServer(key, now) } : {};
    });
    return changed;
  }

  /** What opens only with a settings key before the one now sealed again with it (0454). */
  async reseal(): Promise<void> {
    await this.open();
  }

  private async opened() {
    const o = await this.open();
    if (!o) throw new HttpError(404, NOT_KEPT);
    return o;
  }

  private async one(serverKey: string) {
    const o = await this.opened();
    const s = SERVER_KEY.test(serverKey) ? o.servers.find((x) => x.key === serverKey) : undefined;
    if (!s) throw new HttpError(404, 'No server of yours by that key');
    return { ...o, s };
  }

  /**
   * One request to a server of yours, as your identity (0451): its answer. Refused (400) where it refuses; 502 where it
   * is not reached.
   */
  private async ask(s: ServerLine, person: Person, request: AddRequest, ms?: number): Promise<AddAnswer> {
    const { askServer, ServerAskError, identityOnly } = await talk();
    // Its owner and admins as last said are not shown again once a request may change them (a claim, an admin taken
    // off, the owner handed on).
    if (request.t === 'claim' || request.t === 'remove-admin' || request.t === 'owner') this.saidPeople.delete(s.at);
    await this.keepWarm();
    try {
      // What the server takes from your identity alone (0451: an admin's words, the owner handed on, another admin taken
      // off; 0638: its settings changed, a workspace let go of): as it, its key read for the act (0578); anything else as
      // this device, where its key is not in hand.
      const identity = identityOnly(request, person.id);
      const device = request.t === 'device-vault' || request.t === 'device-open';
      const a = await askServer(s.at, request, { bootstrap: this.o.bootstrap(), name: s.name, as: await this.signer(person, identity, device), ...(ms ? { ms } : {}) });
      const at = Date.now();
      this.heard.set(s.at, { at });
      // Its name as it says it now (0645), where it says one this app takes as a name.
      const name = a.t === 'refused' ? null : checkName(a.name);
      if (name) await this.follow(s, name);
      if (a.t === 'people') {
        this.saidPeople.set(s.at, { at, owner: a.owner, admins: a.admins, you: a.you });
        if (typeof a.release === 'string' && a.release) this.releases.set(s.at, a.release.slice(0, 40));
        if (typeof a.newer === 'string' && a.newer) this.newer.set(s.at, a.newer.slice(0, 40));
        else this.newer.delete(s.at);
        // Where it takes reports (0936), as it said just now: none where it takes none.
        const reports = typeof a.reports === 'string' ? reportsOrigin(a.reports) : null;
        if (reports) this.reportsAt.set(s.at, reports);
        else this.reportsAt.delete(s.at);
      }
      return a;
    } catch (e) {
      this.saidPeople.delete(s.at);
      if (e instanceof ServerAskError) {
        // Reached all the same (a refusal is its word, 0520); but what it refused is the status's to say only where it was
        // the status's own question, who its people are: not another ask's (0890: the given workspaces' top-up, refused
        // where accounts are off, said as the server's state for a minute).
        if (e.reason !== 'refused') {
          this.heard.delete(s.at);
          throw new HttpError(502, e.message, e);
        }
        const refused = new ServerRefused(e.message, e.code);
        this.heard.set(s.at, { at: Date.now(), ...(request.t === 'people' ? { why: e.message, ...(saysNoRole(refused) ? { noRole: true as const } : {}) } : {}) });
        throw refused;
      }
      throw e;
    } finally {
      // Kept WARM_MS from the answer, not from the question.
      void this.keepWarm();
    }
  }

  /**
   * The name a server said as it answered (0645), where it is not the one kept: kept in its place, sealed, so every
   * computer of yours shows it. `s` itself takes it too, so what its caller keeps after (its role) keeps the name.
   * Not kept (your settings not open here, the entry gone): said in the log, the answer stands.
   */
  private async follow(s: ServerLine, name: string): Promise<void> {
    if (name === s.name) return;
    const was = s.name;
    s.name = name;
    try {
      const o = await this.open();
      if (!o?.servers.some((x) => x.key === s.key && x.name !== name)) return;
      if (await this.changeOne(o, s.key, (kept) => (kept && kept.name !== name ? { ...kept, name } : null))) this.o.log(`your servers: ${was} is now called ${name}, as it says`);
    } catch (e) {
      this.o.log(`your servers: ${was}’s new name, ${name}, not kept: ${(e as Error).message}`);
    }
  }

  /**
   * Who asks: your identity where its secret is in hand, else this device as vouched for (0473 W1). `identity`: as your
   * identity, its key read from the key store for the act in hand, asking for your presence (0578), where it is kept there.
   */
  private async signer(person: Person, identity = false, device = false): Promise<IdentitySigner> {
    // As this device itself, where the request is a device's (0073, step 4b: its box key named), its identity here or not.
    if (device) {
      let d = await this.o.device?.().catch(() => null);
      // On the computer holding your identity, which keeps no vouch for itself: its word for this device's key and box
      // key, said here (the server counts it while that key is your identity's).
      if ((!d || !d.vouched.box) && person.secretKey) {
        const { vouchFor } = await import('./peers/person.js');
        const { boxKeys } = await import('./boxKey.js');
        const signing = await this.o.keys.signingKey();
        const box = (await boxKeys(this.o.keys.file)).publicKey.toString('hex');
        d = { key: signing, vouched: vouchFor(person, signing.publicKey.toString('hex'), person.name, { box }) };
      }
      if (!d || d.vouched.id !== person.id || d.vouched.held || !d.vouched.box) throw new HttpError(409, 'This device has no box key your identity names: it cannot open your server device');
      return { ...person, secretKey: null, device: d };
    }
    if (person.secretKey) return person;
    if (identity && person.inStore) return (await import('./peers/person.js')).unlocked(person);
    const d = await this.o.device?.().catch(() => null);
    return { ...person, device: d && d.vouched.id === person.id ? d : null };
  }

  /**
   * Your role as the server last said it, kept to show; and whether its people are to be looked at since a recovery
   * (`recovered`: a time, marked; null, looked at; left out, as it was).
   */
  private async keepRole(o: { store: ServerStore; key: Buffer | null }, s: YourServer, role: ServerPeopleRole | null, recovered?: number | null): Promise<void> {
    const changed = (k: YourServer) => {
      const mark = recovered === undefined ? k.recovered : recovered ?? undefined;
      if ((k.role ?? null) === role && mark === k.recovered) return null;
      const { role: before, recovered: was, ...rest } = k;
      void before;
      void was;
      return { ...rest, ...(role ? { role } : {}), ...(mark ? { recovered: mark } : {}) };
    };
    // As it was read, nothing to change: not asked of the store.
    if (!changed(s)) return;
    await this.changeOne(o, s.key, (k) => k && changed(k));
  }

  /** Your servers, as a page is shown them; null where your settings are not kept here. */
  async list(): Promise<ServerShown[] | null> {
    return (await this.open())?.servers.filter((s) => !deviceOnly(s)).map(shown) ?? null;
  }

  /**
   * Paired by the words the server shows: the claim they carry honoured, as your identity (0456: its owner where it has
   * none, else an admin), and kept in your store with the role it gives, new workspaces going to it.
   */
  async pair(typed: string): Promise<ServerShown> {
    const o = await this.opened();
    // Kept once claimed, or not claimed: the key to keep it with first (0660).
    sealingKey(o);
    // One DHT node from the words to the claim: the claim does not start one afresh.
    const release = await (await talk()).holdDht(this.o.bootstrap());
    let a: AddAnswer;
    let line: ServerLine | null;
    try {
      line = readServerLine(await this.o.redeem(typed));
      if (!line?.claim) throw new HttpError(400, 'Those words are from a server this app can’t read. Update the server or the app.');
      a = await this.ask(line, o.person, { t: 'claim', claim: line.claim }, CLAIM_ASK_MS);
    } finally {
      await release();
    }
    const { claim, ...rest } = line;
    void claim;
    if (a.t !== 'claimed') throw new HttpError(502, `“${line.name}” gave an answer this app does not read: update it`);
    const role = a.role;
    const r: { now: YourServer } = { now: { ...rest, newWorkspaces: true, paired: Date.now(), role } };
    await this.changeOne(o, line.key, (before) => (r.now = { ...rest, newWorkspaces: before?.newWorkspaces ?? true, paired: before?.paired ?? r.now.paired, role }));
    const s = r.now;
    // Your settings carried by it too, sealed (0830): asked again, as it may have refused before you had a role there.
    this.settingsRefused.delete(s.key);
    void this.keepSettings().catch((e: Error) => this.o.log(`your settings: ${e.message}`));
    return shown(s);
  }

  /**
   * The server keeping your identity, where it keeps the workspaces you own too (0697): kept among yours, marked so, with
   * no words (it vouches for this device already); new workspaces going to it where it was not kept before. Not where
   * your settings are not open here, or this computer waits for their key: null.
   */
  async keepAccount(line: ServerLine, keeps = true): Promise<YourServer | null> {
    const o = await this.open();
    if (!o?.key) return null;
    const kept = o.servers.find((x) => x.key === line.key);
    if (kept?.account && kept.at === line.at && !!kept.keeps === keeps) return kept;
    const r: { before: YourServer | null; now: YourServer | null } = { before: null, now: null };
    await this.changeOne(o, line.key, (before) => {
      r.before = before;
      if (before?.account && before.at === line.at && !!before.keeps === keeps) return null;
      const { keeps: _, ...rest } = before ?? ({} as Partial<YourServer>);
      void _;
      // New workspaces go to it where it keeps them, as you made them; where it keeps only your identity, none do.
      return (r.now = before
        ? { ...(rest as YourServer), at: line.at, account: true, ...(keeps ? { keeps: true as const } : {}) }
        : { name: line.name, key: line.key, at: line.at, newWorkspaces: keeps, paired: Date.now(), account: true, ...(keeps ? { keeps: true as const } : {}) });
    });
    if (!r.now) return r.before;
    if (!r.before?.account || !!r.before.keeps !== keeps) this.o.log(`your servers: ${r.now.name} keeps your identity${keeps ? ' and your workspaces (0697)' : ''}`);
    return r.now;
  }

  /**
   * A server made one of your devices (0702): kept among yours, marked so, for each computer of yours to ask it to open
   * while you are away (0073, step 4b). Not shown among your servers where you have no role there and it keeps nothing of
   * yours. Not where your settings are not open here, or this computer waits for their key: null.
   */
  async keepDevice(line: ServerLine): Promise<YourServer | null> {
    const o = await this.open();
    if (!o?.key) return null;
    const kept = o.servers.find((x) => x.key === line.key);
    if (kept?.device && kept.at === line.at) return kept;
    const r: { before: YourServer | null; now: YourServer | null } = { before: null, now: null };
    await this.changeOne(o, line.key, (before) => {
      r.before = before;
      if (before?.device && before.at === line.at) return null;
      return (r.now = before ? { ...before, at: line.at, device: true } : { name: line.name, key: line.key, at: line.at, newWorkspaces: false, paired: Date.now(), device: true });
    });
    if (!r.now) return r.before;
    this.o.log(`your servers: ${r.now.name} is one of your devices, asked to open while you are away (0073)`);
    return r.now;
  }

  /**
   * Your server device on a server of yours opened by this device (0073, step 4b; its Decided, 7): the server device's key
   * as sealed for this device's box key asked for (to its X-Wing key, where its identity named one: 0755), opened here, and
   * given back for it to start with, for a while; until when.
   */
  async openDevice(serverKey: string): Promise<{ until: number }> {
    const o = await this.opened();
    const s = o.servers.find((x) => x.key === serverKey && x.device);
    if (!s) throw new HttpError(404, 'No server of yours keeps a device of yours by that key');
    const sealed = await this.ask(s, o.person, { t: 'device-vault' });
    if (sealed.t !== 'device-vault') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    if (!sealed.vault) throw new HttpError(409, `${s.name} keeps no key for this device yet: it seals one for each device of yours as your server device there next stops`);
    const { openSealedTo, xwingKeys } = await import('./boxKey.js');
    const vault = openSealedTo(await xwingKeys(this.o.keys.file), sealed.vault, 'kuraa-server-device-vault');
    if (!vault) throw new HttpError(409, `${s.name} keeps a key for another box key of this device's: it seals one for this one as your server device there next stops`);
    const a = await this.ask(s, o.person, { t: 'device-open', vault: vault.toString('hex') });
    if (a.t !== 'device-open') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return { until: a.until };
  }

  /** A workspace it gives you (0698), its own id, joined or found in: not joined again. */
  async markJoined(serverKey: string, workspace: string): Promise<void> {
    const o = await this.open();
    const s = o?.servers.find((x) => x.key === serverKey);
    if (!o?.key || !s || s.joined?.includes(workspace)) return;
    await this.changeOne(o, s.key, (k) => (k && !k.joined?.includes(workspace) ? { ...k, joined: [...(k.joined ?? []), workspace].slice(-HANDED_MOST) } : null));
  }

  /** The workspaces it gives you to keep (0698), as it says now. */
  async setKept(serverKey: string, kept: string[]): Promise<void> {
    const o = await this.open();
    const s = o?.servers.find((x) => x.key === serverKey);
    if (!o?.key || !s || JSON.stringify(s.kept ?? []) === JSON.stringify(kept)) return;
    await this.changeOne(o, s.key, (k) => {
      if (!k || JSON.stringify(k.kept ?? []) === JSON.stringify(kept)) return null;
      const { kept: _, ...rest } = k;
      void _;
      return kept.length ? { ...rest, kept } : rest;
    });
  }

  /** What it sets for you (0699), as it says now; whether that changed. */
  async setSets(serverKey: string, sets: SetForYou | null): Promise<boolean> {
    const o = await this.open();
    const s = o?.servers.find((x) => x.key === serverKey);
    const now = sets && (Object.keys(sets.components).length || sets.reportsTo) ? sets : null;
    if (!o?.key || !s || JSON.stringify(s.sets ?? null) === JSON.stringify(now)) return false;
    return this.changeOne(o, s.key, (k) => {
      if (!k || JSON.stringify(k.sets ?? null) === JSON.stringify(now)) return null;
      const { sets: _, ...rest } = k;
      void _;
      return now ? { ...rest, sets: now } : rest;
    });
  }

  /** What the server keeping your identity sets for you (0699), with its name; null where none does, or it sets nothing. */
  async setForYou(): Promise<{ server: string; sets: SetForYou } | null> {
    const s = await this.accountServer().catch(() => null);
    const account = s?.sets ? { server: s.name, sets: s.sets } : null;
    // On a server device, the server it is on sets for every one using it (0950): its word for a component over the other's.
    return setsOnServerDevice(account, (await this.o.deviceServer?.().catch(() => null)) ?? null);
  }

  /** What a server sets for its people (0699), for its owner and admins. */
  async forPeople(serverKey: string): Promise<ServerForPeopleShown> {
    const o = await this.one(serverKey);
    return this.forPeopleOf(o.s, await this.ask(o.s, o.person, { t: 'for-people' }));
  }

  /** What a server sets for its people changed (0699), by its owner: components and limits, whole. */
  async setForPeople(serverKey: string, change: { components: Record<string, ComponentSet>; limits: { workspaces: number | null; bytes: number | null }; reports?: boolean }): Promise<ServerForPeopleShown> {
    const o = await this.one(serverKey);
    return this.forPeopleOf(o.s, await this.ask(o.s, o.person, { t: 'set-for-people', ...change }));
  }

  private forPeopleOf(s: ServerLine, a: AddAnswer): ServerForPeopleShown {
    if (a.t !== 'for-people') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return a.forPeople;
  }

  /** It no longer keeps your workspaces as your identity's (0697): the mark taken off, what it was handed remembered. */
  async notAccount(serverKey: string): Promise<void> {
    const o = await this.open();
    const s = o?.servers.find((x) => x.key === serverKey);
    if (!o?.key || !s?.account) return;
    await this.changeOne(o, s.key, (k) => {
      if (!k?.account) return null;
      // What it gave you to keep (0698) is yours to leave once it no longer keeps your identity.
      // And what it set for you (0699).
      const { account: _, keeps: _k, kept: _kept, sets: _sets, ...rest } = k;
      void _;
      void _k;
      void _kept;
      void _sets;
      return rest;
    });
  }

  /** A workspace (its own id) handed to the server keeping your identity (0697), not to be handed again. */
  async markHanded(serverKey: string, workspace: string): Promise<void> {
    const o = await this.open();
    const s = o?.servers.find((x) => x.key === serverKey);
    if (!o?.key || !s || s.handed?.includes(workspace)) return;
    await this.changeOne(o, s.key, (k) => (k && !k.handed?.includes(workspace) ? { ...k, handed: [...(k.handed ?? []), workspace].slice(-HANDED_MOST) } : null));
  }

  /** The server keeping your identity, as kept (0697): null where none is kept so. */
  async accountServer(): Promise<YourServer | null> {
    return (await this.open())?.servers.find((x) => x.account) ?? null;
  }

  /** Whether new workspaces go to it. */
  async set(serverKey: string, change: { newWorkspaces?: boolean }): Promise<ServerShown> {
    const o = await this.one(serverKey);
    const r = { now: o.s };
    await this.changeOne(o, o.s.key, (k) => (k ? (r.now = { ...k, ...(typeof change.newWorkspaces === 'boolean' ? { newWorkspaces: change.newWorkspaces } : {}) }) : null));
    return shown(r.now);
  }

  /**
   * Removed: you leave its people where it is reached (0456: its owner too, leaving it with none, run from its shell and
   * its admins), said whether; off every computer of yours; and taken out of your settings' store, which it carried (0963).
   */
  async remove(serverKey: string): Promise<{ left: boolean }> {
    const { store, s, person } = await this.one(serverKey);
    // The server keeping your identity (0697): kept while it does, as it would be kept again.
    if (s.account && !s.role) throw new HttpError(409, 'It has your identity key, so it stays on your list. Untick New workspaces to give it no more.');
    const { askServer } = await talk();
    let left = !s.role;
    this.saidPeople.delete(s.at);
    if (s.role) {
      try {
        await askServer(s.at, { t: 'remove-admin', id: person.id }, { bootstrap: this.o.bootstrap(), ms: 10_000, name: s.name, as: await this.signer(person) });
        left = true;
      } catch (e) {
        this.o.log(`your servers: ${s.name} not told you leave it: ${(e as Error).message}`);
      }
    }
    await store.changeServers({ [s.key]: null });
    // Your settings no longer carried by it (0963): off your list, it would carry them, sealed, for good.
    await this.stopCarrying(s.key).catch((e: Error) => this.o.log(`your settings: ${s.name} still carries them: ${e.message}`));
    return { left };
  }

  /**
   * The servers carrying your settings, sealed (0830), that are not on your list (0963): removed before 0963 took them
   * out of your settings with it, or on a computer where your settings were not open. Empty where none, or where your
   * settings are not open here.
   */
  async carrying(): Promise<{ key: string; name: string }[]> {
    const at = this.o.settingsFor?.();
    const o = at ? await this.open() : null;
    if (!at || !o) return [];
    const listed = new Set(o.servers.filter((s) => !deviceOnly(s)).map((s) => s.key));
    return (await at.carriers()).filter((c) => !listed.has(c.key));
  }

  /**
   * A server taken out of your settings' store (0963), so it lets go of its copy: as it is removed from your list, or,
   * not on it, as you ask. One still on your list would be handed them again within the hour: refused (409).
   */
  async stopCarrying(serverKey: string, { asked = false }: { asked?: boolean } = {}): Promise<void> {
    const at = this.o.settingsFor?.();
    if (!at) {
      if (asked) throw new HttpError(404, NOT_KEPT);
      return;
    }
    if (asked && (await this.open())?.servers.some((s) => s.key === serverKey && !deviceOnly(s))) throw new HttpError(409, 'It is one of your servers: remove it from your servers instead.');
    if (!(await at.holds(serverKey))) {
      if (asked) throw new HttpError(404, 'It does not keep your settings.');
      return;
    }
    await at.takeOut(serverKey);
    this.o.log('your settings: a server taken out of them, to let go of its copy');
  }

  /** A server of yours, by key, as a page is shown it (null where it is not one). */
  async shown(serverKey: string): Promise<ServerShown | null> {
    const s = (await this.open())?.servers.find((x) => x.key === serverKey);
    return s ? shown(s) : null;
  }

  /**
   * An invite link for a server handed to one of yours, which joins by it (`by`: this computer's name, for its log), as
   * your identity, which a role there lets in. Refused (400) where it refuses; 502 where it is not reached.
   */
  async give(serverKey: string, link: string, by: string): Promise<void> {
    const o = await this.one(serverKey);
    try {
      await this.ask(o.s, o.person, { t: 'add', link, by });
    } catch (e) {
      await this.noRole(o, e);
      throw e;
    }
  }

  /**
   * Your settings' store handed to each server of yours that does not carry it yet (0830): one where you have a role,
   * or that keeps the workspaces you own (0697). It carries it sealed, as any sealed workspace, reading none of it, and
   * gives it back to your recovery key. One that refuses (an older server, or you have no role there now) is not asked
   * again until this computer starts again; one not reached is, next time.
   */
  async keepSettings(): Promise<void> {
    const at = this.o.settingsFor?.();
    const o = at ? await this.open() : null;
    if (!at || !o) return;
    for (const s of o.servers) {
      if (deviceOnly(s) || !(s.role || s.keeps) || this.settingsRefused.has(s.key)) continue;
      if (await at.holds(s.key).catch(() => true)) continue;
      let link: string;
      try {
        link = await at.link();
      } catch (e) {
        this.o.log(`your settings: no link for your servers to carry them: ${(e as Error).message}`);
        return;
      }
      try {
        await this.ask(s, o.person, { t: 'keep-settings', link, by: (await this.o.by?.().catch(() => '')) ?? '' });
        this.o.log(`your settings: handed to ${s.name} to carry, sealed`);
      } catch (e) {
        await at.revoke(link).catch(() => undefined);
        if (e instanceof HttpError && e.status === 400) this.settingsRefused.add(s.key);
        this.o.log(`your settings: not handed to ${s.name} to carry: ${(e as Error).message}`);
      }
    }
  }

  /** Where the server said you have no role there (or no longer): kept so, to show (Pair again). */
  private async noRole(o: { store: ServerStore; key: Buffer | null; s: YourServer }, e: unknown): Promise<void> {
    if (saysNoRole(e)) await this.keepRole(o, o.s, null);
  }

  /**
   * A server's owner and admins (0451), as its owner or an admin may ask; your role there kept as it says. As it said
   * them within the last minute (0528: You's dot asks the same, as it opens), marked `earlier`, unless `fresh`.
   */
  async people(serverKey: string, { fresh = false }: { fresh?: boolean } = {}): Promise<ServerPeopleShown> {
    const o = await this.one(serverKey);
    const kept = fresh ? undefined : this.saidPeople.get(o.s.at);
    if (kept && Date.now() - kept.at < REACHED_MS) {
      await this.keepRole(o, o.s, kept.you, null);
      return { owner: kept.owner, admins: kept.admins, you: kept.you, me: o.person.id, earlier: true };
    }
    let a: AddAnswer;
    try {
      a = await this.ask(o.s, o.person, { t: 'people' });
    } catch (e) {
      await this.noRole(o, e);
      throw e;
    }
    if (a.t !== 'people') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    // Looked at: no longer marked as to be looked at since a recovery.
    await this.keepRole(o, o.s, a.you, null);
    return { owner: a.owner, admins: a.admins, you: a.you, me: o.person.id };
  }

  /**
   * Each server of yours told your identity's log as it is now (0454: a recovery's clean-up): it takes the log as it
   * checks who asks (any request), and refuses the key the recovery replaced from then on. Each marked to have its
   * owner and admins looked at (0473 M9: whoever had the key may have changed them), with your role as it now says.
   * By name, those told and those not reached (told the next time).
   */
  async tellAll(): Promise<{ told: string[]; missed: string[] }> {
    const o = await this.open();
    const out = { told: [] as string[], missed: [] as string[] };
    if (!o) return out;
    const at = Date.now();
    // One at a time: each keeps its mark in your settings' store.
    for (const s of o.servers) {
      let role: ServerPeopleRole | null | undefined;
      try {
        const a = await this.ask(s, o.person, { t: 'people' });
        if (a.t === 'people') role = a.you;
        out.told.push(s.name);
      } catch (e) {
        // Refused for want of a role there: the log was taken all the same, as it checked who asked.
        if (e instanceof HttpError && e.status < 500) {
          out.told.push(s.name);
          if (saysNoRole(e)) role = null;
        } else out.missed.push(s.name);
      }
      await this.keepRole(o, s, role === undefined ? s.role ?? null : role, at).catch((e: Error) => this.o.log(`your servers: ${s.name} not marked to look at: ${e.message}`));
    }
    return out;
  }

  /**
   * Whether a server of yours is reached (0520): asked who its people are, as its owner and admins may, which every
   * server since 0451 answers. Reached where it answers or refuses (a refusal is its word); your role kept as it says.
   * One that answered anything within the last minute is not asked again.
   */
  async status(serverKey: string): Promise<ServerStatusShown> {
    const o = await this.one(serverKey);
    const withRelease = (st: ServerStatusShown): ServerStatusShown => {
      const release = this.releases.get(o.s.at);
      const newer = this.newer.get(o.s.at);
      const reports = this.reportsAt.get(o.s.at);
      return { ...st, ...(release ? { release } : {}), ...(newer ? { newer } : {}), ...(reports ? { reports } : {}) };
    };
    const h = this.heard.get(o.s.at);
    if (h && Date.now() - h.at < REACHED_MS && !h.noRole) {
      return withRelease({ name: o.s.name, reached: true, role: o.s.role ?? null, ...(h.why ? { why: h.why } : {}) });
    }
    let role: ServerPeopleRole | null = o.s.role ?? null;
    let out: ServerStatusShown;
    try {
      const a = await this.ask(o.s, o.person, { t: 'people' }, STATUS_ASK_MS);
      if (a.t === 'people') role = a.you;
      out = { name: o.s.name, reached: true, role };
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      if (e.status >= 500) return withRelease({ name: o.s.name, reached: false, role, why: e.message });
      if (saysNoRole(e)) {
        role = null;
        out = { name: o.s.name, reached: true, role };
      } else out = { name: o.s.name, reached: true, role, why: e.message };
    }
    await this.keepRole(o, o.s, role).catch((e: Error) => this.o.log(`your servers: ${o.s.name}’s role not kept: ${e.message}`));
    return withRelease(out);
  }

  /**
   * A server of yours made one of your devices (0702): the key it would sign with as you asked of it, your identity's
   * word for it (unmarked: a device of yours, as your phone is), and your settings' store for it to take; its answer
   * a one-time link to make a passkey there, for your browsers to sign in to it. Done as you (0578: confirm it is you),
   * so only where your identity is kept here.
   */
  async makeDevice(serverKey: string): Promise<{ link: string; expires: number }> {
    const { s, person } = await this.one(serverKey);
    const { holdsIdentity } = await import('./peers/person.js');
    if (!holdsIdentity(person)) throw new HttpError(409, 'Your identity key is on another device of yours. Add the server there.');
    const you = (await this.o.youSource?.()) ?? null;
    // The same two asks as a server made one by its address (serverDevice.ts), over its pairing.
    const { deviceAsked } = await import('./serverDevice.js');
    return asYou(`make ${s.name} one of your devices`, async () => {
      const made = await deviceAsked((request) => this.ask(s, person, request), s.name, person, you);
      this.o.log(`your servers: ${s.name} made one of your devices`);
      await this.keepDevice(s).catch((e: Error) => this.o.log(`your servers: ${s.name} not kept as one of your devices: ${e.message}`));
      return made;
    }, { t: 'server-device', server: s.name });
  }

  /** Words making whoever types them an admin of a server of yours (0451): its owner's, to pass on. */
  async adminWords(serverKey: string): Promise<{ code: string; expires: number }> {
    const { s, person } = await this.one(serverKey);
    const a = await asYou(`make words for a new admin of ${s.name}`, () => this.ask(s, person, { t: 'admin-words' }), toServer(s.name, 'make words for a new admin'));
    if (a.t !== 'words') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return { code: a.code, expires: a.expires };
  }

  /** An admin of a server of yours taken off (0451): the owner's; or yourself leaving (0456: the owner too). */
  async removeAdmin(serverKey: string, id: string): Promise<void> {
    if (!isHexKey(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.one(serverKey);
    await asYou(`take an admin off ${o.s.name}`, () => this.ask(o.s, o.person, { t: 'remove-admin', id }), toServer(o.s.name, 'take an admin off'));
    if (id === o.person.id) await this.keepRole(o, o.s, null);
  }

  /** An admin of a server of yours made its owner (0451): the owner's, who stays an admin. */
  async makeOwner(serverKey: string, id: string): Promise<void> {
    if (!isHexKey(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.one(serverKey);
    await asYou(`hand ${o.s.name} on to a new owner`, () => this.ask(o.s, o.person, { t: 'owner', id }), toServer(o.s.name, 'hand it on to a new owner'));
    if (id !== o.person.id) await this.keepRole(o, o.s, 'admin');
  }

  /** A server's settings (0638), as its owner and admins may see them. */
  async settings(serverKey: string): Promise<ServerSettingsShown> {
    const o = await this.one(serverKey);
    let a: AddAnswer;
    try {
      a = await this.ask(o.s, o.person, { t: 'settings' });
    } catch (e) {
      await this.noRole(o, e);
      throw e;
    }
    if (a.t !== 'settings') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.settings;
  }

  /** A server's settings changed (0638): its owner's, as their identity; in effect once it starts again. */
  async setSettings(serverKey: string, change: ServerSettingsChange): Promise<ServerSettingsShown> {
    const o = await this.one(serverKey);
    const a = await asYou(`change the settings of ${o.s.name}`, () => this.ask(o.s, o.person, { t: 'set-settings', change }), toServer(o.s.name, 'change its settings'));
    if (a.t !== 'settings') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.settings;
  }

  /** A mail sent by a server's mail server (0638), to see that it works: why not, refused (400), where it did not. */
  async testMail(serverKey: string, to: string): Promise<void> {
    const o = await this.one(serverKey);
    await this.ask(o.s, o.person, { t: 'test-mail', to });
  }

  /** A server restarted (0638), where its service starts it again: its owner's. */
  async restart(serverKey: string): Promise<void> {
    const o = await this.one(serverKey);
    await this.ask(o.s, o.person, { t: 'restart' });
    // Not reached for a moment: asked afresh, not said as reached a moment ago.
    this.heard.delete(o.s.at);
  }

  /**
   * A server updated (0951): the latest release put in place, and restarted to where its service starts it again. Its
   * owner's. Given as long as a download takes; the release put in place (null: it runs the latest), and whether it
   * restarts to it now.
   */
  async update(serverKey: string): Promise<{ version: string | null; restarting: boolean }> {
    const o = await this.one(serverKey);
    const a = await this.ask(o.s, o.person, { t: 'update' }, UPDATE_MS);
    if (a.t !== 'updated') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    const version = typeof a.version === 'string' ? a.version.slice(0, 40) : null;
    if (version) this.newer.delete(o.s.at);
    if (a.restarting) this.heard.delete(o.s.at);
    return { version, restarting: !!a.restarting };
  }

  /** How a server stands (0638): its release, since when it runs, its disk, each workspace it holds. */
  async about(serverKey: string): Promise<ServerAbout> {
    const o = await this.one(serverKey);
    const a = await this.ask(o.s, o.person, { t: 'about' });
    if (a.t !== 'about') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.about;
  }

  /** A workspace's copy let go of by a server (0638), as `server remove` there: its owner's, as their identity. */
  async leave(serverKey: string, workspace: string): Promise<void> {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(workspace)) throw new HttpError(400, 'Not a workspace’s id on a server');
    const o = await this.one(serverKey);
    await asYou(`have ${o.s.name} let go of a workspace`, () => this.ask(o.s, o.person, { t: 'leave', workspace }), toServer(o.s.name, 'let go of a workspace'));
  }

  /** A server's accounts and invitations (0642), as its owner and admins may see them. */
  async accounts(serverKey: string): Promise<ServerAccountsShown> {
    const o = await this.one(serverKey);
    const a = await this.ask(o.s, o.person, { t: 'accounts' });
    if (a.t !== 'accounts') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.accounts;
  }

  /** Someone invited to make an account on a server (0642): its owner's, as their identity; the invitation mailed. */
  async invite(serverKey: string, email: string, name: string, workspaces: string[] = []): Promise<ServerInvitationShown> {
    const o = await this.one(serverKey);
    const a = await asYou(`invite ${email} to ${o.s.name}`, () => this.ask(o.s, o.person, { t: 'invite', email, name, ...(workspaces.length ? { workspaces } : {}) }), toServer(o.s.name, `invite ${email}`));
    if (a.t !== 'invited') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.invitation;
  }

  /** An invitation sent again, with a new link (0642): its owner's, as their identity. */
  async resendInvitation(serverKey: string, email: string): Promise<ServerInvitationShown> {
    const o = await this.one(serverKey);
    const a = await asYou(`invite ${email} to ${o.s.name} again`, () => this.ask(o.s, o.person, { t: 'resend-invite', email }), toServer(o.s.name, `invite ${email} again`));
    if (a.t !== 'invited') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.invitation;
  }

  /** An invitation called off (0642): its owner's. */
  async cancelInvitation(serverKey: string, email: string): Promise<void> {
    const o = await this.one(serverKey);
    await this.ask(o.s, o.person, { t: 'cancel-invite', email });
  }

  /** The workspaces a server gives its accounts' people (0698), for its owner and admins. */
  async given(serverKey: string): Promise<ServerGivenShown[]> {
    const o = await this.one(serverKey);
    return this.givenOf(o.s, await this.ask(o.s, o.person, { t: 'given' }));
  }

  /**
   * The same, with the answer's digest (0698); with `wait` and `since` (the digest last had), held by the server until
   * it changes (as links are used), or the wait ends: for an admin's app to hand more links at once.
   */
  async givenHeld(serverKey: string, o: { wait?: number; since?: string } = {}): Promise<{ given: ServerGivenShown[]; digest: string }> {
    const o_ = await this.one(serverKey);
    const held = o.wait ? { wait: o.wait, ...(o.since ? { since: o.since } : {}) } : {};
    const a = await this.ask(o_.s, o_.person, { t: 'given', ...held }, o.wait ? o.wait + 30_000 : undefined);
    return { given: this.givenOf(o_.s, a), digest: a.t === 'given' ? (a.digest ?? '') : '' };
  }

  /** A workspace given (0698), or given anew: whom to, and links for one person each its admin made here. */
  async giveToPeople(serverKey: string, r: { name: string; domains: string[]; emails: string[]; kept: boolean; links: string[] }): Promise<ServerGivenShown[]> {
    const o = await this.one(serverKey);
    return this.givenOf(o.s, await this.ask(o.s, o.person, { t: 'give', ...r }));
  }

  /** More links for a workspace given (0698), as they are used. */
  async giveLinks(serverKey: string, workspace: string, links: string[]): Promise<ServerGivenShown[]> {
    const o = await this.one(serverKey);
    return this.givenOf(o.s, await this.ask(o.s, o.person, { t: 'give-links', workspace, links }));
  }

  /** A workspace no longer given (0698): the ids of the links it had not given anyone, to be taken back. */
  async ungive(serverKey: string, workspace: string): Promise<string[]> {
    const o = await this.one(serverKey);
    const a = await this.ask(o.s, o.person, { t: 'ungive', workspace });
    if (a.t !== 'ungiven') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.links;
  }

  private givenOf(s: ServerLine, a: AddAnswer): ServerGivenShown[] {
    if (a.t !== 'given') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return a.given;
  }

}
