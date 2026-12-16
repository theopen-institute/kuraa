// Your servers as a hub hands them its workspaces, and what they give (hub.ts; 0792 R5): a server of yours added to one
// of the hub's workspaces, or to several (0442, 0718), a workspace given by a server to its accounts' people and taken
// back (0698), the server keeping your identity handed the workspaces you own and asked what it gives you (0697), and,
// on a server device, the server it is on as its person's page is told it (0539).
import { HttpError } from './base/errors.js';
import { decodeLink } from './peers/invite.js';
import { givenFrom } from './serverAccount.js';
import { AccountServer, type GivenToYou } from './hub-accountServer.js';
import { GIVEN_LINK_HOURS, GivenLinks } from './hub-givenLinks.js';
import type { SetForYou } from './serverSets.js';
import type { ServerGivenShown } from './peers/serverAdd.js';
import type { DeviceBudget } from './budget.js';
import type { KeptHost } from './host-start.js';
import type { PersonKeys } from './peers/person.js';
import type { YouKeeper } from './youStore.js';
import type { YourServers, ServerShown } from './yourServers.js';
import type { HubNodes } from './hub-nodes.js';
import type { DeviceServers, Entry, HubOptions, ServerWorkspace } from './hub-types.js';

/** What your servers here are given of the hub. */
export interface HubServersPort {
  readonly o: Pick<HubOptions, 'deviceServer'>;
  /** Whose hub this is (HubOptions.personFile), and their keys (person.ts). */
  readonly personFile: string;
  readonly keys: PersonKeys;
  /** The workspaces' hosts, while open. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** What the device saves (0389): no questions kept open to servers while it saves its battery or data. */
  readonly budget: DeviceBudget;
  /** What the workspaces here say of themselves (hub-nodes.ts). */
  readonly nodes: Pick<HubNodes, 'heldWorkspace' | 'workspacesHeld'>;
  entries(): Entry[];
  /** Your servers (0442), where your settings are kept. */
  servers(): YourServers | null;
  /** Your settings' keeper (0205), where it keeps them. */
  you(): YouKeeper | null;
  /** The hub closing: your servers no longer asked. */
  closing(): boolean;
  opened(): Promise<void>;
  /** A workspace joined by a link (Hub.join). */
  join(link: string): Promise<unknown>;
  /** What this hub's device is called in a workspace it joins (Hub.joinName), and its name (0332). */
  joinName(): string | undefined;
  deviceName(): Promise<{ name: string; chosen: boolean }>;
  log(m: string): void;
}

export class HubServers {
  /** The server keeping your identity kept among your servers and handed your workspaces (0697). */
  readonly accountServer: AccountServer;
  /** The workspaces a server of yours gives its accounts' people (0698). */
  readonly givenLinks: GivenLinks;

  constructor(private readonly p: HubServersPort) {
    this.accountServer = new AccountServer({
      personFile: this.p.personFile,
      servers: () => (this.p.closing() ? null : this.p.servers()),
      personId: async () => (await this.p.keys.readPerson())?.id ?? null,
      workspaces: (me) => this.p.nodes.workspacesHeld(me),
      give: (serverKey, entry) => this.giveToServer(serverKey, entry),
      // The workspaces the server keeping your identity gives you (0698): asked as this device, joined as by a link.
      given: async (account, serverKey, o) => (await givenFrom(account.server, serverKey, account.email, await this.p.keys.signingKey(), o)) as { given: GivenToYou[]; sets: SetForYou | null; digest: string } | null,
      setsChanged: () => this.setsChanged(),
      saving: () => this.savingNow(),
      held: async (workspace) => !!(await this.p.nodes.heldWorkspace(workspace)),
      join: async (link) => void (await this.p.join(link)),
      log: (m) => this.p.log(m),
    });
    // The workspaces a server of yours gives its accounts' people (0698): links made here, as an admin of each.
    this.givenLinks = new GivenLinks({
      servers: () => (this.p.closing() ? null : this.p.servers()),
      makeLinks: (workspace, n) => this.givenLinksFor(workspace, n),
      held: async (workspace) => !!(await this.p.nodes.heldWorkspace(workspace)),
      saving: () => this.savingNow(),
      revoke: async (workspace, ids) => {
        const e = await this.p.nodes.heldWorkspace(workspace);
        const peers = e && this.p.hosts.get(e.id)?.host.peers;
        for (const id of peers ? ids : []) await peers!.revokeLink(id).catch(() => undefined);
      },
      log: (m) => this.p.log(m),
    });
  }

  /**
   * On a server device (0539): the server it is on, as it says, whether its key is among your servers in your settings, and how
   * many others are; the rest sealed. Before your settings are here, none paired, none others.
   */
  async deviceServers(): Promise<DeviceServers> {
    const keys = (await this.p.you()?.seen().catch(() => null))?.servers ?? [];
    const here = (await this.p.o.deviceServer?.()) ?? null;
    return { here: here && { ...here, paired: keys.includes(here.key) }, others: keys.filter((k) => k !== here?.key).length };
  }

  /** Your servers (0442), as a page is shown them; null where your settings are not kept here. */
  async yourServers(): Promise<ServerShown[] | null> {
    return (await this.p.servers()?.list()) ?? null;
  }

  /**
   * A server of yours added to one of the hub's workspaces (0442): an invite link for a server made there (the owner's,
   * for one, for a week), handed to the server, which joins by it. The link taken back where the server never got it.
   */
  async giveToServer(serverKey: string, workspace: string): Promise<void> {
    const servers = this.p.servers();
    if (!servers) throw new HttpError(404, 'Your settings are not kept by this host, so it keeps no servers of yours');
    await this.p.opened();
    const h = this.p.hosts.get(workspace)?.host;
    if (!h) throw new HttpError(404, 'No such workspace here');
    const peers = await h.peersForInvites();
    await h.ensureName();
    let link: string;
    try {
      link = await peers.inviteLink({ hours: 24 * 7, once: true, role: 'server' });
    } catch (e) {
      throw new HttpError(403, (e as Error).message);
    }
    try {
      await servers.give(serverKey, link, this.p.joinName() ?? (await this.p.deviceName()).name);
    } catch (e) {
      // Only its own: another made meanwhile (an admin's, in People) lets in whom it was made for.
      await peers.revokeLink(decodeLink(link).id).catch(() => undefined);
      throw e;
    }
  }

  /**
   * Each of the hub's workspaces as a server of yours sees it (0718), for adding it to several at once: whether it holds
   * each, and whether you may add it (only a workspace's owner adds a server, 0099; one that syncs with no one yet is
   * yours to). One not open here, said so.
   */
  async workspacesForServer(serverKey: string): Promise<ServerWorkspace[]> {
    if (!this.p.servers()) throw new HttpError(404, 'Your settings are not kept by this host, so it keeps no servers of yours');
    await this.p.opened();
    return Promise.all(this.p.entries().map(async (e): Promise<ServerWorkspace> => {
      const at = { id: e.id, name: e.name };
      const h = this.p.hosts.get(e.id)?.host;
      if (!h) return { ...at, holds: false, may: false, why: 'closed' };
      if (!h.peers) return { ...at, holds: false, may: true };
      try {
        const info = await h.peers.people();
        const holds = info.servers.some((s) => s.key === serverKey);
        if (holds || !info.founded || info.managesServers) return { ...at, holds, may: !holds };
        const owner = info.people.find((p) => p.id === info.owner)?.name;
        return { ...at, holds, may: false, why: 'owner', ...(owner ? { owner } : {}) };
      } catch (err) {
        return { ...at, holds: false, may: false, why: 'error', error: (err as Error).message };
      }
    }));
  }

  /**
   * A workspace of the hub's given by a server of yours to its accounts' people (0698): to addresses at its domains, or
   * those listed; kept (they may not leave it) or not. Links for one person each made here, as you are its admin.
   */
  async giveWorkspace(serverKey: string, workspace: string, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<ServerGivenShown[]> {
    await this.p.opened();
    const e = this.p.entries().find((x) => x.id === workspace);
    const h = e && this.p.hosts.get(e.id)?.host;
    if (!e || !h) throw new HttpError(404, 'No such workspace here');
    const peers = await h.peersForInvites();
    await h.ensureName();
    return this.givenLinks.give(serverKey, { id: peers.node.ws.id, name: e.name }, whom);
  }

  /** A workspace no longer given by a server of yours (0698), by its own id: the links it had left taken back here. */
  ungiveWorkspace(serverKey: string, workspace: string): Promise<ServerGivenShown[]> {
    return this.givenLinks.ungive(serverKey, workspace);
  }

  /** What the server keeping your identity sets for you changed (0699): every page told, as when your settings change. */
  private setsChanged(): void {
    for (const h of this.p.hosts.values()) h.host.changes?.youChanged();
    [...this.p.hosts.values()][0]?.host.yourSettingsChanged?.();
  }

  /** This device saves its battery or data now (0389): no questions kept open to servers (0698). */
  private savingNow(): boolean {
    const b = this.p.budget.budget();
    return b.battery === 'save' || b.data === 'save';
  }

  /** Links for one person each, as a member (0698), for a workspace held here by its own id; null where it is not, or you may not invite. */
  private async givenLinksFor(workspace: string, n: number): Promise<string[] | null> {
    const e = await this.p.nodes.heldWorkspace(workspace);
    const h = e && this.p.hosts.get(e.id)?.host;
    if (!h) return null;
    try {
      const peers = await h.peersForInvites();
      const links: string[] = [];
      for (let i = 0; i < n; i++) links.push(await peers.inviteLink({ hours: GIVEN_LINK_HOURS, once: true }));
      return links;
    } catch (err) {
      this.p.log(`[${e.id}] no links made to give it: ${(err as Error).message}`);
      return null;
    }
  }
}
