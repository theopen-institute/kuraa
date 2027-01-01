// Your servers, as a hub asks them for you (0831 R10e, L8; 0442, 0451, 0520, 0638, 0642, 0697–0699, 0702, 0718):
// paired by the words a server shows, changed, removed, handed a workspace; their owner and admins, settings, accounts
// and invitations, what they give and set for their people, and how they stand. The host's hub-routes.ts answers them
// (the owner's; a server device's page is told what it may know of them), the page's hubServers.ts asks them.
import { coreRoute, wire } from './route.js';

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

/** A server that carries your settings, sealed (0830), and is not on your list (0963): removed before, or never paired here. */
export interface CarryingServer {
  key: string;
  name: string;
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
  /** A newer release it could take (0951), as it last said; none from one that does not say. */
  newer?: string;
  /** Where it takes reports (0936), as it last said; none where it takes none. */
  reports?: string;
}

/** What a server's owner may set from the app (0638). */
export type ServerSettingKey = 'name' | 'accounts' | 'accountDomains' | 'accountsByInvitation' | 'accountsKeepWorkspaces' | 'mailFrom' | 'smtp' | 'devicesFor' | 'deviceMemory' | 'keepRemovedDays' | 'lookForUpdates' | 'autoUpdate' | 'reports';

/** A server's settings as its owner and admins are shown them (0638): its SMTP password never, only whether it has one. */
export interface YourServerSettings {
  name: string | null;
  accounts: boolean;
  accountDomains: string[];
  accountsByInvitation: boolean;
  /** The workspaces of the people with accounts here kept here too (0697). */
  accountsKeepWorkspaces: boolean;
  /** Its accounts have a recovery key, outside its data folder (0709): a passcode mailed restores an account. */
  accountsRecovery: boolean;
  mailFrom: string | null;
  smtp: { host: string; port: number; user: string; secure: boolean; password: boolean } | null;
  /**
   * Who may use it as one of their devices, from a browser (0950), besides people with accounts: anyone using Kuraa, anyone
   * in a workspace it holds, its owner and admins alone, or no one. None from a server before 0950.
   */
  devicesFor?: 'anyone' | 'members' | 'admins' | 'none';
  /** Anyone using Kuraa understood (0.37): a server before refuses it, so it is offered only where this says so. */
  devicesForAnyone?: boolean;
  /** The memory each server device's process may take for its JavaScript, in MiB (0795). */
  deviceMemory: number;
  keepRemovedDays: number;
  /** It looks for newer releases on its own (1147). None from a server before, which always does. */
  lookForUpdates?: boolean;
  autoUpdate: boolean;
  /** It takes reports of what went wrong from people's devices (0936), at its web side: in effect at once. */
  reports: boolean;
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

/** A change to a server's settings (0638): null puts one back; an SMTP password left out is kept. A type, sent as a record of settings. */
export type YourServerSettingsChange = {
  name?: string | null;
  accounts?: boolean;
  accountDomains?: string[];
  accountsByInvitation?: boolean;
  accountsKeepWorkspaces?: boolean;
  mailFrom?: string | null;
  smtp?: { host: string; port: number; user: string; password?: string; secure?: boolean } | null;
  devicesFor?: 'anyone' | 'members' | 'admins' | 'none';
  deviceMemory?: number | null;
  keepRemovedDays?: number;
  lookForUpdates?: boolean;
  autoUpdate?: boolean;
  reports?: boolean;
};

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
  /** One that is not part of Kuraa (1152): what it is called, and the git repository it was added from. */
  label?: string;
  git?: { url: string; branch?: string; folder?: string };
}

/** What a server sets for its people (0699), as its owner and admins see it. */
export interface YourServerForPeople {
  components: Record<string, ComponentSet>;
  /** The most workspaces it keeps for each person, and the most room they take, in bytes; null for none. */
  limits: { workspaces: number | null; bytes: number | null };
  /** Its people's reports sent to it (0936); none from a server before. */
  reports?: boolean;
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
  workspaces: { id: string; name: string; workspace?: string; in: boolean; out?: string; opening?: boolean; error?: string; online: number; devices: number; lastBrought: number | null; bytes: number | null; whose?: string; settingsOf?: string }[];
  /** The latest release, where newer than the one it runs and one it could take (0951); none from a server before. */
  newer?: string | null;
  /** That release's notes, on the web; none from a server before. */
  notes?: string | null;
  /** A release put in place and not yet run (0951): it runs once the server restarts. */
  placed?: string | null;
  /** Its owner may update it from the app (0951). */
  canUpdate?: boolean;
}


/** A server of yours, by its key; someone on it, by their identity's id. */
const KEY = '[0-9a-f]{64}';
const SERVER = { key: KEY } as const;
const OK = wire<{ ok: true }>();
const SETTINGS = wire<{ settings: YourServerSettings }>();
const FOR_PEOPLE = wire<{ forPeople: YourServerForPeople }>();
const GIVEN = wire<{ given: YourServerGiven[] }>();

export const HUB_SERVERS = {
  /**
   * The servers paired with you (0442); in a browser signed in to a server (0539), none, and what it may know of them
   * (`serverDevice`). `carrying`: servers not on the list that still carry your settings, sealed (0963), where any do.
   */
  list: coreRoute({ method: 'GET', path: '/hub/api/servers', reply: wire<{ servers: YourServer[] | null; serverDevice?: DeviceServers; carrying?: CarryingServer[] }>() }),
  /** A server paired by the words it shows (kuraa server pair, 201). */
  pair: coreRoute({ method: 'POST', path: '/hub/api/servers/pair', body: wire<{ code: string }>(), reply: wire<{ server: YourServer }>() }),
  /** Each of the hub's workspaces as a server of yours sees it (0718): which it holds, and which you may add it to. */
  workspaces: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/workspaces', params: SERVER, reply: wire<{ workspaces: ServerWorkspace[] }>() }),
  /** One of the hub's workspaces (its id here) handed to a server of yours, which joins it. */
  give: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/add/:workspace', params: { key: KEY, workspace: '[a-z0-9-]+' }, reply: OK }),
  /** Whether new workspaces are handed to it. */
  set: coreRoute({ method: 'PATCH', path: '/hub/api/servers/:key', params: SERVER, body: wire<{ newWorkspaces?: boolean }>(), reply: wire<{ server: YourServer }>() }),
  /**
   * Removed from your servers, and you taken off it there where it was reached (`left`; 0456: its owner too); taken out
   * of your settings, which it carried (0963).
   */
  remove: coreRoute({ method: 'DELETE', path: '/hub/api/servers/:key', params: SERVER, reply: wire<{ left: boolean }>() }),
  /** A server not on your list taken out of your settings (0963), which it carried, sealed: it lets go of its copy. */
  stopCarrying: coreRoute({ method: 'DELETE', path: '/hub/api/servers/:key/carries', params: SERVER, reply: OK }),
  /** Its owner and admins (0451), asked of it, or as it said them within the minute (0528) unless `fresh`. */
  people: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/people', params: SERVER, query: wire<{ fresh?: '1' }>(), reply: wire<YourServerPeople>() }),
  /** Whether it is reached (0520), asked of it: up to 15 seconds. */
  status: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/status', params: SERVER, reply: wire<YourServerStatus>() }),
  /** Made one of your devices (0702, 201): a one-time link for a passkey there, for your browsers. */
  device: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/device', params: SERVER, reply: wire<{ link: string; expires: number }>() }),
  /** Words making whoever types them an admin of it (0451, 201): its owner's. */
  adminWords: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/admin-words', params: SERVER, reply: wire<{ code: string; expires: number }>() }),
  /** An admin taken off it (0451): its owner's; or yourself, leaving (0456). */
  removeAdmin: coreRoute({ method: 'DELETE', path: '/hub/api/servers/:key/people/:id', params: { key: KEY, id: KEY }, reply: OK }),
  /** An admin made its owner (0451): its owner's, who stays an admin. */
  makeOwner: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/people/:id/owner', params: { key: KEY, id: KEY }, reply: OK }),
  /** Its settings (0638): for its owner and admins. */
  settings: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/settings', params: SERVER, reply: SETTINGS }),
  /** Its settings changed (0638): its owner's, as their identity; in effect once it starts again; refused (400) with why. */
  setSettings: coreRoute({ method: 'PATCH', path: '/hub/api/servers/:key/settings', params: SERVER, body: wire<{ change: YourServerSettingsChange }>(), reply: SETTINGS }),
  /** A mail sent by its mail server, to see that it works (0638): refused, with why, where it did not. */
  testMail: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/test-mail', params: SERVER, body: wire<{ to: string }>(), reply: OK }),
  /** It restarted, where its service starts it again (0638): its owner's. */
  restart: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/restart', params: SERVER, reply: OK }),
  /** Updated to the latest release (0951), and restarted to it where its service starts it again: its owner's. */
  update: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/update', params: SERVER, reply: wire<{ version: string | null; restarting: boolean }>() }),
  /** How it stands (0638): for its owner and admins. */
  about: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/about', params: SERVER, reply: wire<{ about: YourServerAbout }>() }),
  /** A workspace's copy let go of by it (0638): its owner's. */
  leave: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/leave/:workspace', params: { key: KEY, workspace: '[a-z0-9][a-z0-9-]{0,99}' }, reply: OK }),
  /** Its accounts and invitations (0642): for its owner and admins. */
  accounts: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/accounts', params: SERVER, reply: wire<{ accounts: YourServerAccounts }>() }),
  /** Someone invited to make an account on it (0642, 201): its owner's; the invitation mailed. */
  invite: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/invitations', params: SERVER, body: wire<{ email: string; name?: string; workspaces?: string[] }>(), reply: wire<{ invitation: YourServerInvitation }>() }),
  /** The workspaces it gives its accounts' people (0698): for its owner and admins. */
  given: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/given', params: SERVER, reply: GIVEN }),
  /** What it sets for its people (0699): for its owner and admins. */
  forPeople: coreRoute({ method: 'GET', path: '/hub/api/servers/:key/for-people', params: SERVER, reply: FOR_PEOPLE }),
  /** What it sets for its people changed (0699): its owner's. Components and limits, whole. */
  setForPeople: coreRoute({ method: 'PUT', path: '/hub/api/servers/:key/for-people', params: SERVER, body: wire<Pick<YourServerForPeople, 'components' | 'limits' | 'reports'>>(), reply: FOR_PEOPLE }),
  /** One of the hub's workspaces (its id here) given by it to people at its domains or addresses (0698, 201); as its admin. */
  giveWorkspace: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/given', params: SERVER, body: wire<{ workspace: string; domains: string[]; emails: string[]; kept: boolean }>(), reply: GIVEN }),
  /** A workspace (its own id) no longer given by it (0698). */
  ungive: coreRoute({ method: 'DELETE', path: '/hub/api/servers/:key/given/:workspace', params: { key: KEY, workspace: '[A-Za-z0-9_-]{1,100}' }, reply: GIVEN }),
  /** An invitation sent again with a new link (`resend`: the invitation), or called off (`cancel`) (0642): its owner's. */
  invitation: coreRoute({ method: 'POST', path: '/hub/api/servers/:key/invitations/:act', params: { key: KEY, act: 'resend|cancel' }, body: wire<{ email: string }>(), reply: wire<{ invitation: YourServerInvitation } | { ok: true }>() }),
} as const;
