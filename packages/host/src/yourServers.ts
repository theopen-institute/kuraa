// Your servers (decision 0442): each server paired with you, kept in your settings' store (0205) so every computer of
// yours knows it, sealed with a key made from your identity's secret key (as 0376's workspaces are with theirs: each
// computer of yours holds it, and no seat, server or backup does). Each holds the server's line (its name, where to
// reach it, the pairing) and whether new workspaces go to it.
//
// - Paired by the words `kuraa-host server pair` shows, typed here: the line they carry kept in the store.
// - A workspace added to one: an invite link for a server made there (the owner's, for one), handed to the server over
//   the DHT with the pairing (serverAdd.ts); the server joins by it, as `server join` would.
// - Removed: the pairing ended on the server where it is reached, and the entry removed from the store.
// - Its owner and admins (0451): words with a claim (`server pair --owner|--admin`, or the owner's Add an admin…) make
//   you one, as your identity; every request then says who you are (signed over its connection), so a role needs no
//   pairing. The role is the server's to say: kept here as last heard, to show.
import { hkdf } from './crypto.js';
import { HttpError } from './errors.js';
import type { Person } from './peers/person.js';
import type { AddAnswer, AddRequest, ServerPerson, ServerPeopleRole } from './peers/serverAdd.js';
import { checkLine, readServerLine, type ServerLine } from './peers/serverLine.js';
import { seal, unseal } from './sealing.js';
import { SERVER_KEY, serverSetting } from './you.js';

/** Talking to a server (the DHT, and Protomux with it): loaded only when first asked, as the peer layer is. */
const talk = () => import('./peers/serverAdd.js');

/** The key the entries are sealed with: made from your identity's secret key, the same on each computer of yours. */
export function serversKey(person: Pick<Person, 'secretKey'>): Buffer {
  return hkdf('sha256', person.secretKey, 'kuraa-your-servers', 'seal/1', 32);
}

/** A server's entry, as sealed. */
export interface YourServer extends ServerLine {
  /** Whether a new workspace made on a computer of yours is offered to it, ticked (on when paired). */
  newWorkspaces: boolean;
  /** When it was paired, in ms since 1970. */
  paired: number;
  /** Your role there (0451), as it last said. */
  role?: ServerPeopleRole;
}

/** A server as a page is shown it: never its pairing. */
export interface ServerShown {
  key: string;
  name: string;
  newWorkspaces: boolean;
  /** Your role there (0451), as it last said; null where you only paired it. */
  role: ServerPeopleRole | null;
}

/** A server's owner and admins, as its owner or an admin is shown them (0451). */
export interface ServerPeopleShown {
  owner: ServerPerson | null;
  admins: ServerPerson[];
  you: ServerPeopleRole | null;
  /** Your identity's id: which of them is you. */
  me: string;
}

/** Your settings' store, as far as servers go: null where it is not open here. */
export interface ServerStore {
  servers(): Promise<Record<string, string> | null>;
  changeServers(change: Record<string, string | null>): Promise<void>;
}

/** An entry opened, or null where it does not open with this key (another identity's key, or changed). */
export function openServer(key: Buffer, serverKey: string, sealed: string): YourServer | null {
  const v = unseal(key, sealed, serverSetting(serverKey)) as Partial<YourServer> | null;
  if (!v || typeof v !== 'object' || v.key !== serverKey) return null;
  const line = checkLine(v);
  if (!line) return null;
  // A claim is used once, as it is paired: never kept.
  const { claim, ...kept } = line;
  void claim;
  return { ...kept, newWorkspaces: v.newWorkspaces !== false, paired: typeof v.paired === 'number' ? v.paired : 0, ...(v.role === 'owner' || v.role === 'admin' ? { role: v.role } : {}) };
}

export const sealServer = (key: Buffer, s: YourServer) => seal(key, s, serverSetting(s.key));

const shown = (s: YourServer): ServerShown => ({ key: s.key, name: s.name, newWorkspaces: s.newWorkspaces, role: s.role ?? null });

export interface YourServersOptions {
  /** Your settings' store, while it is open here. */
  store: () => ServerStore | null;
  /** Your identity, as this computer keeps it. */
  person: () => Promise<Person | null>;
  /** The line a server's pairing words carry, fetched (http.ts's redeemed, for kind server). */
  redeem: (typed: string) => Promise<string>;
  /** DHT bootstrap servers, as this computer's devices use (none: the public network). */
  bootstrap: () => unknown[] | undefined;
  log: (m: string) => void;
}

const NOT_KEPT = 'Your settings are not kept by this host, so it keeps no servers of yours';
const ID = /^[0-9a-f]{64}$/;

/** The hub's side: your servers listed, paired, changed, removed, and handed links; their owner and admins (0451). */
export class YourServers {
  constructor(private readonly o: YourServersOptions) {}

  private async open(): Promise<{ store: ServerStore; key: Buffer; person: Person; servers: YourServer[] } | null> {
    const store = this.o.store();
    const person = await this.o.person();
    const stored = await store?.servers();
    if (!store || !person || !stored) return null;
    const key = serversKey(person);
    const servers = Object.entries(stored).map(([k, v]) => openServer(key, k, v)).filter((s): s is YourServer => !!s);
    return { store, key, person, servers: servers.sort((a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : 1)) };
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
    const { askServer, ServerAskError } = await talk();
    try {
      return await askServer(s.at, request, { bootstrap: this.o.bootstrap(), name: s.name, as: person, ...(ms ? { ms } : {}) });
    } catch (e) {
      if (e instanceof ServerAskError) throw new HttpError(e.reason === 'refused' ? 400 : 502, e.message);
      throw e;
    }
  }

  /** Your role as the server last said it, kept to show. */
  private async keepRole(o: { store: ServerStore; key: Buffer }, s: YourServer, role: ServerPeopleRole | null): Promise<YourServer> {
    if ((s.role ?? null) === role) return s;
    const { role: before, ...rest } = s;
    void before;
    const now: YourServer = { ...rest, ...(role ? { role } : {}) };
    await o.store.changeServers({ [s.key]: sealServer(o.key, now) });
    return now;
  }

  /** Your servers, as a page is shown them; null where your settings are not kept here. */
  async list(): Promise<ServerShown[] | null> {
    return (await this.open())?.servers.map(shown) ?? null;
  }

  /**
   * Paired by the words the server shows: kept in your store, new workspaces going to it. Words with a claim (0451):
   * the server asked to honour it, as your identity, and the role it gives kept; a pairing you had with it kept too.
   */
  async pair(typed: string): Promise<ServerShown> {
    const o = await this.opened();
    const line = readServerLine(await this.o.redeem(typed));
    if (!line) throw new HttpError(400, 'Those words did not carry a server this app reads: update the server, or the app');
    const { claim, ...rest } = line;
    const before = o.servers.find((x) => x.key === line.key);
    let role: ServerPeopleRole | undefined = before?.role;
    if (claim) {
      const a = await this.ask(line, o.person, { t: 'claim', claim });
      if (a.t === 'claimed') role = a.role;
    }
    const s: YourServer = {
      ...(before ?? {}),
      ...rest,
      ...(rest.pair || !before?.pair ? {} : { pair: before.pair, secret: before.secret }),
      newWorkspaces: before?.newWorkspaces ?? true,
      paired: before?.paired ?? Date.now(),
      ...(role ? { role } : {}),
    };
    await o.store.changeServers({ [s.key]: sealServer(o.key, s) });
    return shown(s);
  }

  /** Whether new workspaces go to it. */
  async set(serverKey: string, change: { newWorkspaces?: boolean }): Promise<ServerShown> {
    const { store, key, s } = await this.one(serverKey);
    const now: YourServer = { ...s, ...(typeof change.newWorkspaces === 'boolean' ? { newWorkspaces: change.newWorkspaces } : {}) };
    await store.changeServers({ [s.key]: sealServer(key, now) });
    return shown(now);
  }

  /**
   * Removed: its pairing ended on the server where it is reached (said whether), an admin's role left there (0451; the
   * owner stays the owner), and off every computer of yours.
   */
  async remove(serverKey: string): Promise<{ unpaired: boolean; left?: boolean; owner?: boolean }> {
    const { store, s, person } = await this.one(serverKey);
    const { askServer } = await talk();
    let unpaired = !s.pair;
    if (s.pair && s.secret) {
      try {
        await askServer(s.at, { t: 'unpair', pair: s.pair, secret: s.secret }, { bootstrap: this.o.bootstrap(), ms: 10_000, name: s.name });
        unpaired = true;
      } catch (e) {
        this.o.log(`your servers: ${s.name} not told its pairing ended: ${(e as Error).message}`);
      }
    }
    let left: boolean | undefined;
    if (s.role === 'admin') {
      left = false;
      try {
        await askServer(s.at, { t: 'remove-admin', id: person.id }, { bootstrap: this.o.bootstrap(), ms: 10_000, name: s.name, as: person });
        left = true;
      } catch (e) {
        this.o.log(`your servers: ${s.name} not told you leave its admins: ${(e as Error).message}`);
      }
    }
    await store.changeServers({ [s.key]: null });
    return { unpaired, ...(left !== undefined ? { left } : {}), ...(s.role === 'owner' ? { owner: true } : {}) };
  }

  /** A server of yours, by key, as a page is shown it (null where it is not one). */
  async shown(serverKey: string): Promise<ServerShown | null> {
    const s = (await this.open())?.servers.find((x) => x.key === serverKey);
    return s ? shown(s) : null;
  }

  /**
   * An invite link for a server handed to one of yours, which joins by it (`by`: this computer's name, for its log):
   * with the pairing where you have one, and as your identity (0451), which a role there lets in.
   * Refused (400) where it refuses; 502 where it is not reached.
   */
  async give(serverKey: string, link: string, by: string): Promise<void> {
    const { s, person } = await this.one(serverKey);
    await this.ask(s, person, { t: 'add', ...(s.pair && s.secret ? { pair: s.pair, secret: s.secret } : {}), link, by });
  }

  /** A server's owner and admins (0451), as its owner or an admin may ask; your role there kept as it says. */
  async people(serverKey: string): Promise<ServerPeopleShown> {
    const o = await this.one(serverKey);
    let a: AddAnswer;
    try {
      a = await this.ask(o.s, o.person, { t: 'people' });
    } catch (e) {
      // No role there (or no longer): not shown as one.
      if (e instanceof HttpError && e.status === 400 && /not this server’s owner/.test(e.message)) await this.keepRole(o, o.s, null);
      throw e;
    }
    if (a.t !== 'people') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    await this.keepRole(o, o.s, a.you);
    return { owner: a.owner, admins: a.admins, you: a.you, me: o.person.id };
  }

  /** Words making whoever types them an admin of a server of yours (0451): its owner's, to pass on. */
  async adminWords(serverKey: string): Promise<{ code: string; expires: number }> {
    const { s, person } = await this.one(serverKey);
    const a = await this.ask(s, person, { t: 'admin-words' });
    if (a.t !== 'words') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return { code: a.code, expires: a.expires };
  }

  /** An admin of a server of yours taken off (0451): the owner's; or yourself, an admin, leaving. */
  async removeAdmin(serverKey: string, id: string): Promise<void> {
    if (!ID.test(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.one(serverKey);
    await this.ask(o.s, o.person, { t: 'remove-admin', id });
    if (id === o.person.id) await this.keepRole(o, o.s, null);
  }

  /** An admin of a server of yours made its owner (0451): the owner's, who stays an admin. */
  async makeOwner(serverKey: string, id: string): Promise<void> {
    if (!ID.test(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.one(serverKey);
    await this.ask(o.s, o.person, { t: 'owner', id });
    if (id !== o.person.id) await this.keepRole(o, o.s, 'admin');
  }
}
