// The servers paired with you, as a hub's API asks of them (0442, 0451, 0638, 0642, 0697–0699): pairing, their owner and
// admins, their settings, accounts and what they give their people, the workspaces handed them. One area of HubApi
// (hubApi.ts), as `hub.servers` (0792 R8). Each route asked as its definition says (core-routes' HUB_SERVERS: 0831 L8).
import { HUB_SERVERS, type CarryingServer, type DeviceServers, type ServerWorkspace, type YourServer, type YourServerAbout, type YourServerAccounts, type YourServerForPeople, type YourServerGiven, type YourServerInvitation, type YourServerPeople, type YourServerSettings, type YourServerSettingsChange, type YourServerStatus } from '@kuraa-writer/core-routes';
import { ApiError, type HubAsk } from './hostApi.js';
export type { CarryingServer, ComponentSet, DeviceServers, ServerPerson, ServerSettingKey, ServerWorkspace, YourServer, YourServerAbout, YourServerAccounts, YourServerForPeople, YourServerGiven, YourServerInvitation, YourServerPeople, YourServerSettings, YourServerSettingsChange, YourServerStatus } from '@kuraa-writer/core-routes';

/** A hub's servers of yours (`hub.servers`). */
export class HubServers {
  constructor(private readonly hub: HubAsk) {}

  /** The servers paired with you (0442); null where this host keeps no settings of yours. */
  /** In a browser signed in to a server (0539): what it may know of your servers; null anywhere else. */
  async deviceServers(): Promise<DeviceServers | null> {
    try {
      return (await this.hub.call(HUB_SERVERS.list)).serverDevice ?? null;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  async yourServers(): Promise<YourServer[] | null> {
    try {
      return (await this.hub.call(HUB_SERVERS.list)).servers;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * The servers paired with you, and those off your list that still carry your settings, sealed (0963); null where this
   * host keeps no settings of yours.
   */
  async yourServersCarrying(): Promise<{ servers: YourServer[]; carrying: CarryingServer[] } | null> {
    try {
      const r = await this.hub.call(HUB_SERVERS.list);
      return r.servers ? { servers: r.servers, carrying: r.carrying ?? [] } : null;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** A server off your list taken out of your settings, which it carried (0963): it lets go of its copy. */
  async stopCarrying(key: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.stopCarrying, { params: { key } });
  }

  /** A server paired by the words it shows (kuraa server pair). */
  async pairYourServer(code: string): Promise<YourServer> {
    return (await this.hub.call(HUB_SERVERS.pair, { body: { code } })).server;
  }

  /** Whether new workspaces are handed to it. */
  async setYourServer(key: string, change: { newWorkspaces: boolean }): Promise<YourServer> {
    return (await this.hub.call(HUB_SERVERS.set, { params: { key }, body: change })).server;
  }

  /** Removed from your servers, and you taken off it there where it was reached (`left`; 0456: its owner too). */
  removeYourServer(key: string): Promise<{ left: boolean }> {
    return this.hub.call(HUB_SERVERS.remove, { params: { key } });
  }

  /** A server's owner and admins (0451), asked of it (or as it said them within the minute, 0528, unless `fresh`): for its owner and admins. */
  yourServerPeople(key: string, fresh = false): Promise<YourServerPeople> {
    return this.hub.call(HUB_SERVERS.people, { params: { key }, query: fresh ? { fresh: '1' } : {} });
  }

  /** Whether the server is reached (0520), asked of it: up to 15 seconds. */
  yourServerStatus(key: string): Promise<YourServerStatus> {
    return this.hub.call(HUB_SERVERS.status, { params: { key } });
  }

  /** The server made one of your devices (0702): a one-time link for a passkey there, for your browsers. */
  yourServerDevice(key: string): Promise<{ link: string; expires: number }> {
    return this.hub.call(HUB_SERVERS.device, { params: { key } });
  }

  /** Words making whoever types them an admin of the server (0451): its owner's. */
  yourServerAdminWords(key: string): Promise<{ code: string; expires: number }> {
    return this.hub.call(HUB_SERVERS.adminWords, { params: { key } });
  }

  /** An admin made the server's owner (0451): its owner's, who stays an admin. */
  async yourServerOwner(key: string, id: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.makeOwner, { params: { key, id } });
  }

  /** An admin taken off the server (0451): its owner's; or yourself, leaving (0456: the owner too). */
  async yourServerRemoveAdmin(key: string, id: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.removeAdmin, { params: { key, id } });
  }

  /** A server's settings (0638): for its owner and admins. */
  async yourServerSettings(key: string): Promise<YourServerSettings> {
    return (await this.hub.call(HUB_SERVERS.settings, { params: { key } })).settings;
  }

  /** A server's settings changed (0638): its owner's, as their identity; in effect once it starts again. */
  async setYourServerSettings(key: string, change: YourServerSettingsChange): Promise<YourServerSettings> {
    return (await this.hub.call(HUB_SERVERS.setSettings, { params: { key }, body: { change } })).settings;
  }

  /** A mail sent by the server's mail server, to see that it works (0638): refused, with why, where it did not. */
  async yourServerTestMail(key: string, to: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.testMail, { params: { key }, body: { to } });
  }

  /** The server restarted, where its service starts it again (0638): its owner's. */
  async restartYourServer(key: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.restart, { params: { key } });
  }

  /**
   * The server updated to the latest release (0951), and restarted to it where its service starts it again: its owner's.
   * Answered once it is downloaded and in place: the release (null: it runs the latest), and whether it restarts now.
   */
  updateYourServer(key: string): Promise<{ version: string | null; restarting: boolean }> {
    return this.hub.call(HUB_SERVERS.update, { params: { key } });
  }

  /** How the server stands (0638): for its owner and admins. */
  async yourServerAbout(key: string): Promise<YourServerAbout> {
    return (await this.hub.call(HUB_SERVERS.about, { params: { key } })).about;
  }

  /** A workspace's copy let go of by the server (0638): its owner's. */
  async yourServerLeave(key: string, workspace: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.leave, { params: { key, workspace } });
  }

  /** A server's accounts and invitations (0642): for its owner and admins. */
  async yourServerAccounts(key: string): Promise<YourServerAccounts> {
    return (await this.hub.call(HUB_SERVERS.accounts, { params: { key } })).accounts;
  }

  /** Someone invited to make an account on the server (0642): its owner's; the invitation mailed. */
  async inviteToYourServer(key: string, email: string, name: string, workspaces: string[] = []): Promise<YourServerInvitation> {
    return (await this.hub.call(HUB_SERVERS.invite, { params: { key }, body: { email, name, workspaces } })).invitation;
  }

  /** What a server sets for its people (0699): for its owner and admins. */
  async yourServerForPeople(key: string): Promise<YourServerForPeople> {
    return (await this.hub.call(HUB_SERVERS.forPeople, { params: { key } })).forPeople;
  }

  /** What a server sets for its people changed (0699): its owner's. Components and limits, whole. */
  async setYourServerForPeople(key: string, change: Pick<YourServerForPeople, 'components' | 'limits' | 'reports'>): Promise<YourServerForPeople> {
    return (await this.hub.call(HUB_SERVERS.setForPeople, { params: { key }, body: change })).forPeople;
  }

  /** The workspaces a server gives its accounts' people (0698): for its owner and admins. */
  async yourServerGiven(key: string): Promise<YourServerGiven[]> {
    return (await this.hub.call(HUB_SERVERS.given, { params: { key } })).given;
  }

  /** One of the hub's workspaces (its id here) given by a server to people at its domains or addresses (0698); as its admin. */
  async giveFromYourServer(key: string, workspace: string, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<YourServerGiven[]> {
    return (await this.hub.call(HUB_SERVERS.giveWorkspace, { params: { key }, body: { workspace, ...whom } })).given;
  }

  /** A workspace (its own id) no longer given by a server (0698). */
  async ungiveFromYourServer(key: string, workspace: string): Promise<YourServerGiven[]> {
    return (await this.hub.call(HUB_SERVERS.ungive, { params: { key, workspace } })).given;
  }

  /** An invitation sent again with a new link, or called off (0642): its owner's. */
  async yourServerInvitation(key: string, email: string, act: 'resend' | 'cancel'): Promise<void> {
    await this.hub.call(HUB_SERVERS.invitation, { params: { key, act }, body: { email } });
  }

  /** Each of the hub's workspaces as a server of yours sees it (0718): which it holds, and which you may add it to. */
  workspacesForServer(key: string): Promise<ServerWorkspace[]> {
    return this.hub.call(HUB_SERVERS.workspaces, { params: { key } }).then((r) => r.workspaces);
  }

  /** One of the hub's workspaces (its id here) handed to a server of yours, which joins it. */
  async giveToYourServer(key: string, workspace: string): Promise<void> {
    await this.hub.call(HUB_SERVERS.give, { params: { key, workspace } });
  }
}
