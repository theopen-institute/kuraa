// A server of yours run from the app (1000 M5), by its owner and admins: its owner and admins changed (0451), its settings
// and how it stands (0638), updated and restarted (0951), its accounts and invitations (0642), the workspaces it gives
// (0698) and what it sets for its people (0699). Each a request of serverAdmin.ts's, asked as you.
//
// Whether you may is the server's to say (server/src/paired.ts), as is what a change may be: what it refuses is thrown,
// with its words. Which servers are yours, how one is asked and your role there as last said are yourServers.ts's, which
// gives this what it needs of them (AdminPort). What only your identity may ask is asked in an act of yours (0578).
import type { ActSaid } from './signerActs.js';
import { HttpError } from './base/errors.js';
import { isHexKey, loadPerson, type Person, type ServerLine, type ServerPeopleRole } from './peers/index.js';
import type { AddAnswer, AddRequest, ComponentSet, ServerAbout, ServerAccountsShown, ServerForPeopleShown, ServerGivenShown, ServerInvitationShown, ServerSettingsChange, ServerSettingsShown } from './serverAdmin.js';
import type { ServerStore, YourServer } from './yourServers.js';

/** An act you started, in which your identity's key may be read, asking for your presence (0578: person.ts, identityAct). */
export const asYou = async <T>(reason: string, act: () => Promise<T>, said?: ActSaid): Promise<T> => (await loadPerson()).identityAct(reason, act, said);
/** A request to one of your servers, as you (0743, step 5): the dialog names the server. */
const toServer = (server: string, what: string): ActSaid => ({ t: 'server', server, what });

/**
 * How long a server is given to download and put a release in place (0951), answering an update: as long as it holds the
 * connection for it (serverAdmin.ts's UPDATE_HELD_MS), and a moment to answer.
 */
const UPDATE_MS = 5 * 60_000 + 20_000;

/** A server of yours, as it is asked: its entry, you, and your settings' store to keep what it says. */
export interface OneServer {
  store: ServerStore;
  key: Buffer | null;
  person: Person;
  s: YourServer;
}

/** What running a server needs of your servers (yourServers.ts). */
export interface AdminPort {
  /** A server of yours, by key; refused (404) where it is not one. */
  one(serverKey: string): Promise<OneServer>;
  /** One request to it, as you: its answer; refused (400) where it refuses, 502 where it is not reached. */
  ask(s: ServerLine, person: Person, request: AddRequest, ms?: number): Promise<AddAnswer>;
  /** Where it refused because you have no role there: kept so. */
  noRole(o: OneServer, e: unknown): Promise<void>;
  /** Your role there as it is now. */
  keepRole(o: OneServer, s: YourServer, role: ServerPeopleRole | null): Promise<void>;
  /** No longer said to have been reached a moment ago, by where it is reached: it restarts. */
  askAfresh(at: string): void;
  /** No newer release said of it any more: it has taken it. */
  updated(at: string): void;
}

export class ServerAdmin {
  constructor(private readonly p: AdminPort) {}

  /** Words making whoever types them an admin of a server of yours (0451): its owner's, to pass on. */
  async adminWords(serverKey: string): Promise<{ code: string; expires: number }> {
    const { s, person } = await this.p.one(serverKey);
    const a = await asYou(`make words for a new admin of ${s.name}`, () => this.p.ask(s, person, { t: 'admin-words' }), toServer(s.name, 'make words for a new admin'));
    if (a.t !== 'words') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return { code: a.code, expires: a.expires };
  }

  /** An admin of a server of yours taken off (0451): the owner's; or yourself leaving (0456: the owner too). */
  async removeAdmin(serverKey: string, id: string): Promise<void> {
    if (!isHexKey(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.p.one(serverKey);
    await asYou(`take an admin off ${o.s.name}`, () => this.p.ask(o.s, o.person, { t: 'remove-admin', id }), toServer(o.s.name, 'take an admin off'));
    if (id === o.person.id) await this.p.keepRole(o, o.s, null);
  }

  /** An admin of a server of yours made its owner (0451): the owner's, who stays an admin. */
  async makeOwner(serverKey: string, id: string): Promise<void> {
    if (!isHexKey(id)) throw new HttpError(400, 'Not an identity’s id');
    const o = await this.p.one(serverKey);
    await asYou(`hand ${o.s.name} on to a new owner`, () => this.p.ask(o.s, o.person, { t: 'owner', id }), toServer(o.s.name, 'hand it on to a new owner'));
    if (id !== o.person.id) await this.p.keepRole(o, o.s, 'admin');
  }

  /** A server's settings (0638), as its owner and admins may see them. */
  async settings(serverKey: string): Promise<ServerSettingsShown> {
    const o = await this.p.one(serverKey);
    let a: AddAnswer;
    try {
      a = await this.p.ask(o.s, o.person, { t: 'settings' });
    } catch (e) {
      await this.p.noRole(o, e);
      throw e;
    }
    if (a.t !== 'settings') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.settings;
  }

  /** A server's settings changed (0638): its owner's, as their identity; in effect once it starts again. */
  async setSettings(serverKey: string, change: ServerSettingsChange): Promise<ServerSettingsShown> {
    const o = await this.p.one(serverKey);
    const a = await asYou(`change the settings of ${o.s.name}`, () => this.p.ask(o.s, o.person, { t: 'set-settings', change }), toServer(o.s.name, 'change its settings'));
    if (a.t !== 'settings') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.settings;
  }

  /** A mail sent by a server's mail server (0638), to see that it works: why not, refused (400), where it did not. */
  async testMail(serverKey: string, to: string): Promise<void> {
    const o = await this.p.one(serverKey);
    await this.p.ask(o.s, o.person, { t: 'test-mail', to });
  }

  /** A server restarted (0638), where its service starts it again: its owner's. */
  async restart(serverKey: string): Promise<void> {
    const o = await this.p.one(serverKey);
    await this.p.ask(o.s, o.person, { t: 'restart' });
    // Not reached for a moment: asked afresh, not said as reached a moment ago.
    this.p.askAfresh(o.s.at);
  }

  /**
   * A server updated (0951): the latest release put in place, and restarted to where its service starts it again. Its
   * owner's. Given as long as a download takes; the release put in place (null: it runs the latest), and whether it
   * restarts to it now.
   */
  async update(serverKey: string): Promise<{ version: string | null; restarting: boolean }> {
    const o = await this.p.one(serverKey);
    const a = await this.p.ask(o.s, o.person, { t: 'update' }, UPDATE_MS);
    if (a.t !== 'updated') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    const version = typeof a.version === 'string' ? a.version.slice(0, 40) : null;
    if (version) this.p.updated(o.s.at);
    if (a.restarting) this.p.askAfresh(o.s.at);
    return { version, restarting: !!a.restarting };
  }

  /** How a server stands (0638): its release, since when it runs, its disk, each workspace it holds. */
  async about(serverKey: string): Promise<ServerAbout> {
    const o = await this.p.one(serverKey);
    const a = await this.p.ask(o.s, o.person, { t: 'about' });
    if (a.t !== 'about') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.about;
  }

  /** A workspace's copy let go of by a server (0638), as `server remove` there: its owner's, as their identity. */
  async leave(serverKey: string, workspace: string): Promise<void> {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(workspace)) throw new HttpError(400, 'Not a workspace’s id on a server');
    const o = await this.p.one(serverKey);
    await asYou(`have ${o.s.name} let go of a workspace`, () => this.p.ask(o.s, o.person, { t: 'leave', workspace }), toServer(o.s.name, 'let go of a workspace'));
  }

  /** A server's accounts and invitations (0642), as its owner and admins may see them. */
  async accounts(serverKey: string): Promise<ServerAccountsShown> {
    const o = await this.p.one(serverKey);
    const a = await this.p.ask(o.s, o.person, { t: 'accounts' });
    if (a.t !== 'accounts') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.accounts;
  }

  /** Someone invited to make an account on a server (0642): its owner's, as their identity; the invitation mailed. */
  async invite(serverKey: string, email: string, name: string, workspaces: string[] = []): Promise<ServerInvitationShown> {
    const o = await this.p.one(serverKey);
    const a = await asYou(`invite ${email} to ${o.s.name}`, () => this.p.ask(o.s, o.person, { t: 'invite', email, name, ...(workspaces.length ? { workspaces } : {}) }), toServer(o.s.name, `invite ${email}`));
    if (a.t !== 'invited') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.invitation;
  }

  /** An invitation sent again, with a new link (0642): its owner's, as their identity. */
  async resendInvitation(serverKey: string, email: string): Promise<ServerInvitationShown> {
    const o = await this.p.one(serverKey);
    const a = await asYou(`invite ${email} to ${o.s.name} again`, () => this.p.ask(o.s, o.person, { t: 'resend-invite', email }), toServer(o.s.name, `invite ${email} again`));
    if (a.t !== 'invited') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.invitation;
  }

  /** An invitation called off (0642): its owner's. */
  async cancelInvitation(serverKey: string, email: string): Promise<void> {
    const o = await this.p.one(serverKey);
    await this.p.ask(o.s, o.person, { t: 'cancel-invite', email });
  }

  /** The workspaces a server gives its accounts' people (0698), for its owner and admins. */
  async given(serverKey: string): Promise<ServerGivenShown[]> {
    const o = await this.p.one(serverKey);
    return this.givenOf(o.s, await this.p.ask(o.s, o.person, { t: 'given' }));
  }

  /**
   * The same, with the answer's digest (0698); with `wait` and `since` (the digest last had), held by the server until
   * it changes (as links are used), or the wait ends: for an admin's app to hand more links at once.
   */
  async givenHeld(serverKey: string, o: { wait?: number; since?: string } = {}): Promise<{ given: ServerGivenShown[]; digest: string }> {
    const o_ = await this.p.one(serverKey);
    const held = o.wait ? { wait: o.wait, ...(o.since ? { since: o.since } : {}) } : {};
    const a = await this.p.ask(o_.s, o_.person, { t: 'given', ...held }, o.wait ? o.wait + 30_000 : undefined);
    return { given: this.givenOf(o_.s, a), digest: a.t === 'given' ? (a.digest ?? '') : '' };
  }

  /** A workspace given (0698), or given anew: whom to, and links for one person each its admin made here. */
  async giveToPeople(serverKey: string, r: { name: string; domains: string[]; emails: string[]; kept: boolean; links: string[] }): Promise<ServerGivenShown[]> {
    const o = await this.p.one(serverKey);
    return this.givenOf(o.s, await this.p.ask(o.s, o.person, { t: 'give', ...r }));
  }

  /** More links for a workspace given (0698), as they are used. */
  async giveLinks(serverKey: string, workspace: string, links: string[]): Promise<ServerGivenShown[]> {
    const o = await this.p.one(serverKey);
    return this.givenOf(o.s, await this.p.ask(o.s, o.person, { t: 'give-links', workspace, links }));
  }

  /** A workspace no longer given (0698): the ids of the links it had not given anyone, to be taken back. */
  async ungive(serverKey: string, workspace: string): Promise<string[]> {
    const o = await this.p.one(serverKey);
    const a = await this.p.ask(o.s, o.person, { t: 'ungive', workspace });
    if (a.t !== 'ungiven') throw new HttpError(502, `“${o.s.name}” gave an answer this app does not read: update it`);
    return a.links;
  }

  private givenOf(s: ServerLine, a: AddAnswer): ServerGivenShown[] {
    if (a.t !== 'given') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return a.given;
  }

  /** What a server sets for its people (0699), for its owner and admins. */
  async forPeople(serverKey: string): Promise<ServerForPeopleShown> {
    const o = await this.p.one(serverKey);
    return this.forPeopleOf(o.s, await this.p.ask(o.s, o.person, { t: 'for-people' }));
  }

  /** What a server sets for its people changed (0699), by its owner: components and limits, whole. */
  async setForPeople(serverKey: string, change: { components: Record<string, ComponentSet>; limits: { workspaces: number | null; bytes: number | null }; reports?: boolean }): Promise<ServerForPeopleShown> {
    const o = await this.p.one(serverKey);
    return this.forPeopleOf(o.s, await this.p.ask(o.s, o.person, { t: 'set-for-people', ...change }));
  }

  private forPeopleOf(s: ServerLine, a: AddAnswer): ServerForPeopleShown {
    if (a.t !== 'for-people') throw new HttpError(502, `“${s.name}” gave an answer this app does not read: update it`);
    return a.forPeople;
  }
}
