// The servers paired with you, as a hub's API asks of them (0442, 0451, 0638, 0642, 0697–0699): pairing, their owner and
// admins, their settings, accounts and what they give their people, the workspaces handed them. One area of HubApi
// (hubApi.ts), as `hub.servers` (0792 R8).
import { ApiError, type HubAsk } from './hostApi.js';

/** A server you are paired with (0442, 0456), as the hub shows it. */
export interface YourServer {
  /** Its key (0099), as hex: how its workspaces' devices know it. */
  key: string;
  name: string;
  /** A new workspace is handed to it as it is made (ticked in Add workspace). */
  newWorkspaces: boolean;
  /** Your role there (0451), as it last said: its owner, an admin; null where it said you have none (pair it again). */
  role: 'owner' | 'admin' | null;
  /** Your identity was recovered since you last looked at its owner and admins (0473 M9): look again. */
  recovered?: boolean;
  /** It keeps your identity, and the workspaces you own (0697): handed them with no role there. */
  account?: boolean;
}

/** One of the hub's workspaces as a server of yours sees it (0718): it holds it, or you may add it, or why not. */
export interface ServerWorkspace {
  id: string;
  name: string;
  holds: boolean;
  may: boolean;
  /** Not open here; not its owner (named where known); or what failed. */
  why?: 'closed' | 'owner' | 'error';
  owner?: string;
  error?: string;
}

/**
 * Your servers as a browser signed in to a server is told them (0539): the server it is on (as it names itself, and
 * what it counts you as) and whether you paired it, and how many others you did; the rest is sealed for your computers.
 */
export interface DeviceServers {
  here: { key: string; name: string; role: 'owner' | 'admin' | null; paired: boolean } | null;
  others: number;
}

/** Someone with a role on a server (0451). */
export interface ServerPerson {
  id: string;
  name: string;
}

/** A server's owner and admins (0451), as its owner or an admin is shown them; `me`, your identity's id. */
export interface YourServerPeople {
  owner: ServerPerson | null;
  admins: ServerPerson[];
  you: 'owner' | 'admin' | null;
  me: string;
  /** As the server said them within the last minute (0528), not asked just now: ask again with `fresh` to be sure. */
  earlier?: true;
}

/** Whether a server of yours answered just now (0520), with your role there as it said. */
export interface YourServerStatus {
  /** Its name as now kept (0645): as it said just now, where it says one. */
  name?: string;
  reached: boolean;
  role: 'owner' | 'admin' | null;
  /** Why it was not reached; or, reached, what it refused. */
  why?: string;
  /** The release it runs, as it last said (none: one that does not say). */
  release?: string;
}

/** What a server's owner may set from the app (0638). */
export type ServerSettingKey = 'name' | 'accounts' | 'accountDomains' | 'accountsByInvitation' | 'accountsKeepWorkspaces' | 'accountsEmailPasskeys' | 'mailFrom' | 'smtp' | 'deviceBackups' | 'deviceCredentials' | 'deviceMemory' | 'keepRemovedDays' | 'autoUpdate';

/** A server's settings as its owner and admins are shown them (0638): its SMTP password never, only whether it has one. */
export interface YourServerSettings {
  name: string | null;
  accounts: boolean;
  accountDomains: string[];
  accountsByInvitation: boolean;
  /** The workspaces of the people with accounts here kept here too (0697). */
  accountsKeepWorkspaces: boolean;
  /** Passkeys added by a link mailed (0702). */
  accountsEmailPasskeys: boolean;
  /** Its accounts have a recovery key, outside its data folder (0709): a passcode mailed restores an account. */
  accountsRecovery: boolean;
  mailFrom: string | null;
  smtp: { host: string; port: number; user: string; secure: boolean; password: boolean } | null;
  deviceBackups: boolean;
  deviceCredentials: boolean;
  /** The memory each server device's process may take for its JavaScript, in MiB (0795). */
  deviceMemory: number;
  keepRemovedDays: number;
  autoUpdate: boolean;
  /** Given on its command line, which wins: not changed from the app. */
  fixed: ServerSettingKey[];
  /** It has a web side, where accounts and server devices are of use. */
  web: boolean;
  /** It runs a release, which may update itself. */
  released: boolean;
  /** Saved since it started: in effect once it starts again. */
  pending: ServerSettingKey[];
  /** A service starts it again: it may be restarted from the app. */
  canRestart: boolean;
  /** The changes made, latest first: when, by whom, which settings. */
  changes: { at: number; by: ServerPerson; what: ServerSettingKey[] }[];
}

/** A change to a server's settings (0638): null puts one back; an SMTP password left out is kept. */
export interface YourServerSettingsChange {
  name?: string | null;
  accounts?: boolean;
  accountDomains?: string[];
  accountsByInvitation?: boolean;
  accountsKeepWorkspaces?: boolean;
  accountsEmailPasskeys?: boolean;
  mailFrom?: string | null;
  smtp?: { host: string; port: number; user: string; password?: string; secure?: boolean } | null;
  deviceBackups?: boolean;
  deviceCredentials?: boolean;
  deviceMemory?: number | null;
  keepRemovedDays?: number;
  autoUpdate?: boolean;
}

/** Someone invited to make an account on a server (0642). */
export interface YourServerInvitation {
  email: string;
  name: string;
  by: ServerPerson;
  made: number;
  expires: number;
}

/** A server's accounts and invitations (0642), for its owner and admins: `on`, accounts on as it runs. */
export interface YourServerAccounts {
  on: boolean;
  byInvitation: boolean;
  accounts: { email: string; person: string; name: string; devices: number; passkeys: number; made: number }[];
  invitations: YourServerInvitation[];
}

/** A component as a server sets it for its people (0699): on or off, at first or always. */
export interface ComponentSet {
  on: boolean;
  fixed: boolean;
}

/** What a server sets for its people (0699), as its owner and admins see it. */
export interface YourServerForPeople {
  components: Record<string, ComponentSet>;
  /** The most workspaces it keeps for each person, and the most room they take, in bytes; null for none. */
  limits: { workspaces: number | null; bytes: number | null };
  by: ServerPerson | null;
  changed: number | null;
}

/** A workspace a server gives its accounts' people (0698): to addresses at `domains`, or those in `emails`. */
export interface YourServerGiven {
  /** The workspace's own id (not its id on a hub's list). */
  workspace: string;
  name: string;
  domains: string[];
  emails: string[];
  /** Its people may not leave it from their app while the server keeps their identity. */
  kept: boolean;
  by: ServerPerson;
  made: number;
  /** Links for one person each still waiting to be given. */
  left: number;
  /** People given a link who are not in yet. */
  people: number;
}

/** How a server stands (0638): its release, since when it runs, its disk, each workspace it holds. */
export interface YourServerAbout {
  release: string | null;
  started: number;
  service: boolean;
  disk: { free: number; total: number } | null;
  workspaces: { id: string; name: string; in: boolean; out?: string; opening?: boolean; error?: string; online: number; devices: number; lastBrought: number | null; bytes: number | null }[];
}

/** A hub's servers of yours (`hub.servers`). */
export class HubServers {
  constructor(private readonly hub: HubAsk) {}

  /** The servers paired with you (0442); null where this host keeps no settings of yours. */
  /** In a browser signed in to a server (0539): what it may know of your servers; null anywhere else. */
  async deviceServers(): Promise<DeviceServers | null> {
    try {
      return (await this.hub.json<{ serverDevice?: DeviceServers }>('/hub/api/servers')).serverDevice ?? null;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  async yourServers(): Promise<YourServer[] | null> {
    try {
      return (await this.hub.json<{ servers: YourServer[] }>('/hub/api/servers')).servers;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** A server paired by the words it shows (kuraa server pair). */
  async pairYourServer(code: string): Promise<YourServer> {
    return (await this.hub.json<{ server: YourServer }>('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code }) })).server;
  }

  /** Whether new workspaces are handed to it. */
  async setYourServer(key: string, change: { newWorkspaces: boolean }): Promise<YourServer> {
    return (await this.hub.json<{ server: YourServer }>(`/hub/api/servers/${key}`, { method: 'PATCH', body: JSON.stringify(change) })).server;
  }

  /** Removed from your servers, and you taken off it there where it was reached (`left`; 0456: its owner too). */
  removeYourServer(key: string): Promise<{ left: boolean }> {
    return this.hub.json<{ left: boolean }>(`/hub/api/servers/${key}`, { method: 'DELETE' });
  }

  /** A server's owner and admins (0451), asked of it (or as it said them within the minute, 0528, unless `fresh`): for its owner and admins. */
  yourServerPeople(key: string, fresh = false): Promise<YourServerPeople> {
    return this.hub.json<YourServerPeople>(`/hub/api/servers/${key}/people${fresh ? '?fresh=1' : ''}`);
  }

  /** Whether the server is reached (0520), asked of it: up to 15 seconds. */
  yourServerStatus(key: string): Promise<YourServerStatus> {
    return this.hub.json<YourServerStatus>(`/hub/api/servers/${key}/status`);
  }

  /** The server made one of your devices (0702): a one-time link for a passkey there, for your browsers. */
  yourServerDevice(key: string): Promise<{ link: string; expires: number }> {
    return this.hub.json<{ link: string; expires: number }>(`/hub/api/servers/${key}/device`, { method: 'POST' });
  }

  /** Words making whoever types them an admin of the server (0451): its owner's. */
  yourServerAdminWords(key: string): Promise<{ code: string; expires: number }> {
    return this.hub.json<{ code: string; expires: number }>(`/hub/api/servers/${key}/admin-words`, { method: 'POST' });
  }

  /** An admin made the server's owner (0451): its owner's, who stays an admin. */
  async yourServerOwner(key: string, id: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/people/${id}/owner`, { method: 'POST' });
  }

  /** An admin taken off the server (0451): its owner's; or yourself, leaving (0456: the owner too). */
  async yourServerRemoveAdmin(key: string, id: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/people/${id}`, { method: 'DELETE' });
  }

  /** A server's settings (0638): for its owner and admins. */
  async yourServerSettings(key: string): Promise<YourServerSettings> {
    return (await this.hub.json<{ settings: YourServerSettings }>(`/hub/api/servers/${key}/settings`)).settings;
  }

  /** A server's settings changed (0638): its owner's, as their identity; in effect once it starts again. */
  async setYourServerSettings(key: string, change: YourServerSettingsChange): Promise<YourServerSettings> {
    return (await this.hub.json<{ settings: YourServerSettings }>(`/hub/api/servers/${key}/settings`, { method: 'PATCH', body: JSON.stringify({ change }) })).settings;
  }

  /** A mail sent by the server's mail server, to see that it works (0638): refused, with why, where it did not. */
  async yourServerTestMail(key: string, to: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/test-mail`, { method: 'POST', body: JSON.stringify({ to }) });
  }

  /** The server restarted, where its service starts it again (0638): its owner's. */
  async restartYourServer(key: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/restart`, { method: 'POST' });
  }

  /** How the server stands (0638): for its owner and admins. */
  async yourServerAbout(key: string): Promise<YourServerAbout> {
    return (await this.hub.json<{ about: YourServerAbout }>(`/hub/api/servers/${key}/about`)).about;
  }

  /** A workspace's copy let go of by the server (0638): its owner's. */
  async yourServerLeave(key: string, workspace: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/leave/${workspace}`, { method: 'POST' });
  }

  /** A server's accounts and invitations (0642): for its owner and admins. */
  async yourServerAccounts(key: string): Promise<YourServerAccounts> {
    return (await this.hub.json<{ accounts: YourServerAccounts }>(`/hub/api/servers/${key}/accounts`)).accounts;
  }

  /** Someone invited to make an account on the server (0642): its owner's; the invitation mailed. */
  async inviteToYourServer(key: string, email: string, name: string, workspaces: string[] = []): Promise<YourServerInvitation> {
    return (await this.hub.json<{ invitation: YourServerInvitation }>(`/hub/api/servers/${key}/invitations`, { method: 'POST', body: JSON.stringify({ email, name, workspaces }) })).invitation;
  }

  /** What a server sets for its people (0699): for its owner and admins. */
  async yourServerForPeople(key: string): Promise<YourServerForPeople> {
    return (await this.hub.json<{ forPeople: YourServerForPeople }>(`/hub/api/servers/${key}/for-people`)).forPeople;
  }

  /** What a server sets for its people changed (0699): its owner's. Components and limits, whole. */
  async setYourServerForPeople(key: string, change: Pick<YourServerForPeople, 'components' | 'limits'>): Promise<YourServerForPeople> {
    return (await this.hub.json<{ forPeople: YourServerForPeople }>(`/hub/api/servers/${key}/for-people`, { method: 'PUT', body: JSON.stringify(change) })).forPeople;
  }

  /** The workspaces a server gives its accounts' people (0698): for its owner and admins. */
  async yourServerGiven(key: string): Promise<YourServerGiven[]> {
    return (await this.hub.json<{ given: YourServerGiven[] }>(`/hub/api/servers/${key}/given`)).given;
  }

  /** One of the hub's workspaces (its id here) given by a server to people at its domains or addresses (0698); as its admin. */
  async giveFromYourServer(key: string, workspace: string, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<YourServerGiven[]> {
    return (await this.hub.json<{ given: YourServerGiven[] }>(`/hub/api/servers/${key}/given`, { method: 'POST', body: JSON.stringify({ workspace, ...whom }) })).given;
  }

  /** A workspace (its own id) no longer given by a server (0698). */
  async ungiveFromYourServer(key: string, workspace: string): Promise<YourServerGiven[]> {
    return (await this.hub.json<{ given: YourServerGiven[] }>(`/hub/api/servers/${key}/given/${encodeURIComponent(workspace)}`, { method: 'DELETE' })).given;
  }

  /** An invitation sent again with a new link, or called off (0642): its owner's. */
  async yourServerInvitation(key: string, email: string, act: 'resend' | 'cancel'): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/invitations/${act}`, { method: 'POST', body: JSON.stringify({ email }) });
  }

  /** Each of the hub's workspaces as a server of yours sees it (0718): which it holds, and which you may add it to. */
  workspacesForServer(key: string): Promise<ServerWorkspace[]> {
    return this.hub.json<{ workspaces: ServerWorkspace[] }>(`/hub/api/servers/${key}/workspaces`).then((r) => r.workspaces);
  }

  /** One of the hub's workspaces (its id here) handed to a server of yours, which joins it. */
  async giveToYourServer(key: string, workspace: string): Promise<void> {
    await this.hub.json(`/hub/api/servers/${key}/add/${encodeURIComponent(workspace)}`, { method: 'POST' });
  }
}
