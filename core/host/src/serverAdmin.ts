// What a server is asked besides taking a workspace, over the connection that is asked on (peers/serverAdd.ts; 1000 M5):
// its administration by its owner and admins from the app (0451's `people`, `admin-words`, `remove-admin` and `owner`;
// 0638's `settings`, `set-settings`, `test-mail`, `restart`, `about` and `leave`; 0642's `accounts`, `invite`,
// `resend-invite` and `cancel-invite`; 0698's `given`, `give`, `give-links` and `ungive`; 0699's `for-people` and
// `set-for-people`; 0951's `update`), made one of your devices (0702, 0073) and what its own components answer (1001).
//
// Here are the words of it: each request and its answer, how one is read as it comes, which need your identity itself.
// The connection, whose a request is and a refusal are serverAdd.ts's. Who asks: yourServers.ts and yourServersAdmin.ts;
// who answers, and says who may: the server (server/src/paired.ts).
import * as z from 'zod';
import { hexKey, loadServerAdd, type AskOptions, type AsIdentity, type JoinAnswer, type JoinRequest, type ListenOptions, type Named, type Refused, type ServerPeopleRole } from './peers/index.js';

/** How long an update is given to download and be put in place before its answer (0951): the connection held so long. */
export const UPDATE_HELD_MS = 5 * 60_000;
/** The longest a server holds an answer to `given` for a change (0698): its connection kept that much longer. */
export const GIVEN_HELD_MOST_MS = 20 * 60_000;

/** A person with a role, as a server lists them. */
export interface ServerPerson {
  id: string;
  name: string;
}

/** A server's setting its owner may change from the app (0638). */
export type ServerSettingKey = 'name' | 'accounts' | 'accountDomains' | 'accountsByInvitation' | 'accountsKeepWorkspaces' | 'mailFrom' | 'smtp' | 'devicesFor' | 'deviceMemory' | 'keepRemovedDays' | 'lookForUpdates' | 'autoUpdate' | 'reports';

/** A server's SMTP server as the app is shown it (0638): where it goes and as whom, its password only said as set. */
export interface ServerSmtpShown {
  host: string;
  port: number;
  user: string;
  secure: boolean;
  password: boolean;
}

/** A change to a server's settings, as it keeps it (0638): when, by whom, which. */
export interface ServerSettingsChanged {
  at: number;
  by: ServerPerson;
  what: ServerSettingKey[];
}

/** A server's settings as its owner and admins are shown them (0638). */
export interface ServerSettingsShown {
  name: string | null;
  accounts: boolean;
  accountDomains: string[];
  accountsByInvitation: boolean;
  /** The workspaces of the people with accounts here kept here too (0697). */
  accountsKeepWorkspaces: boolean;
  /** Its accounts have a recovery key, outside its data folder (0709): a passcode mailed restores an account. */
  accountsRecovery: boolean;
  mailFrom: string | null;
  smtp: ServerSmtpShown | null;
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
  /** It takes reports of what went wrong (0936): in effect at once. */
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
  changes: ServerSettingsChanged[];
}

/** A change to a server's settings, as its owner sends it (0638): null puts one back; an SMTP password left out is kept. */
export interface ServerSettingsChange {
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
}

/** A workspace a server holds, as its owner and admins are shown it (0638, as `server status` says it: 0112). */
export interface ServerWorkspaceShown {
  id: string;
  name: string;
  /** The workspace's own id (0394), from a server since 0.37: the app names it as it does where it holds it too. */
  workspace?: string;
  /** Someone's settings (0830), carried sealed: whose, by name (1150). */
  settingsOf?: string;
  in: boolean;
  out?: string;
  online: number;
  devices: number;
  lastBrought: number | null;
  bytes: number | null;
  /** Whose it is, of the server's accounts' people, where one of them handed it over (0697): their name. */
  whose?: string;
}

/** A component as a server sets it for the people whose identities it keeps (0699): on or off, at first or always. */
export interface ComponentSet {
  on: boolean;
  /** Always so: their app offers no switch for it while the server keeps their identity. */
  fixed: boolean;
  /** One that is not part of Kuraa (1152): what it is called, and the git repository it was added from, for an app that does not have it. */
  label?: string;
  git?: ComponentGit;
}

/** Where a component is added from (0925): a repository's address, a branch of it, and the folder in it. */
export interface ComponentGit {
  url: string;
  branch?: string;
  folder?: string;
}

/** A component as set, in a request: what it may say is checked where it is kept (serverSets.ts, componentSetOf). */
export const COMPONENT_SET = z.object({
  on: z.boolean(),
  fixed: z.boolean(),
  label: z.string().optional(),
  git: z.object({ url: z.string(), branch: z.string().optional(), folder: z.string().optional() }).optional(),
});

/** What a server sets for its people (0699), as its owner and admins are shown it. */
export interface ServerForPeopleShown {
  /** Components for you (a person's), by id; one not named as each person chooses. */
  components: Record<string, ComponentSet>;
  /** The most workspaces it keeps for each person (0697), and the most room they take, in bytes; null for none. */
  limits: { workspaces: number | null; bytes: number | null };
  /** Its people's reports sent to it (0936): set as where theirs go, unless they say otherwise. None from a server before. */
  reports?: boolean;
  by: ServerPerson | null;
  changed: number | null;
}

/** How a server stands, as its owner and admins are shown it (0638). */
export interface ServerAbout {
  release: string | null;
  /** Since when it runs (ms since 1970). */
  started: number;
  /** Run by a service (it is started again when it stops), not by hand. */
  service: boolean;
  /** Its disk: free and in all, in bytes; null where the system does not say. */
  disk: { free: number; total: number } | null;
  workspaces: ServerWorkspaceShown[];
  /** The latest release, where it is newer than the one it runs and could be taken (0951); none from a server before. */
  newer?: string | null;
  /** That release's notes, on the web; none from a server before. */
  notes?: string | null;
  /** A release put in place and not yet run (0951): it runs once the server restarts. */
  placed?: string | null;
  /** Its owner may update it from the app (0951): installed as a release, with the release key to check one by. */
  canUpdate?: boolean;
}

/** Someone invited to make an account on a server (0642), as its owner and admins are shown it: never its link. */
export interface ServerInvitationShown {
  email: string;
  name: string;
  by: { id: string; name: string };
  made: number;
  expires: number;
}

/** A server's accounts (0611) and invitations (0642), as its owner and admins are shown them: never a key or a passkey. */
export interface ServerAccountsShown {
  /** Accounts are on as it runs (saved on and not yet restarted: not). */
  on: boolean;
  byInvitation: boolean;
  accounts: { email: string; person: string; name: string; devices: number; passkeys: number; made: number }[];
  invitations: ServerInvitationShown[];
}

/** A workspace a server gives the people whose identities it keeps (0698), as its owner and admins are shown it: never a link. */
export interface ServerGivenShown {
  workspace: string;
  name: string;
  domains: string[];
  emails: string[];
  /** Its people may not leave it from their app while their identity is kept there. */
  kept: boolean;
  by: ServerPerson;
  made: number;
  /** Links for one person each still waiting to be given. */
  left: number;
  /** People given a link who are not in yet. */
  people: number;
}

/** A request, as a computer of yours sends it (`as` added as it is sent, signed over the connection). */
export type AddRequest =
  | JoinRequest
  | { t: 'people'; as?: AsIdentity }
  | { t: 'admin-words'; as?: AsIdentity }
  | { t: 'remove-admin'; id: string; as?: AsIdentity }
  | { t: 'owner'; id: string; as?: AsIdentity }
  // Its settings and how it stands (0638): asked by its owner and admins; changed, tried, restarted and left by its owner.
  | { t: 'settings'; as?: AsIdentity }
  | { t: 'set-settings'; change: ServerSettingsChange; as?: AsIdentity }
  | { t: 'test-mail'; to: string; as?: AsIdentity }
  | { t: 'restart'; as?: AsIdentity }
  // The latest release put in place, and restarted to where a service starts it again (0951): its owner's.
  | { t: 'update'; as?: AsIdentity }
  | { t: 'about'; as?: AsIdentity }
  | { t: 'leave'; workspace: string; as?: AsIdentity }
  // Its accounts (0642): listed for its owner and admins; someone invited, an invitation sent again or called off by its owner.
  | { t: 'accounts'; as?: AsIdentity }
  | { t: 'invite'; email: string; name: string; /** Workspaces given here, given this address too (0698). */ workspaces?: string[]; as?: AsIdentity }
  | { t: 'resend-invite'; email: string; as?: AsIdentity }
  | { t: 'cancel-invite'; email: string; as?: AsIdentity }
  // Workspaces given to its accounts' people (0698): by its owner and admins, with links for one person each an admin of
  // the workspace made; more links as they are used; no longer given (the links left said back, to be taken back).
  // `wait` (ms) with `since` (the digest of the last answer): held until it changes, as its links are used.
  | { t: 'given'; wait?: number; since?: string; as?: AsIdentity }
  | { t: 'give'; name: string; domains: string[]; emails: string[]; kept: boolean; links: string[]; as?: AsIdentity }
  | { t: 'give-links'; workspace: string; links: string[]; as?: AsIdentity }
  | { t: 'ungive'; workspace: string; as?: AsIdentity }
  // What it sets for its people (0699): shown its owner and admins; changed by its owner.
  | { t: 'for-people'; as?: AsIdentity }
  | { t: 'set-for-people'; components: Record<string, ComponentSet>; limits: { workspaces: number | null; bytes: number | null }; reports?: boolean; as?: AsIdentity }
  // Made one of your devices (0702): the key it would sign with as you asked, then your identity's word for it given,
  // with your settings' store to take (0384); its answer a one-time link to make a passkey there, for your browsers. Its
  // X-Wing key too, with its word for it (0779), named by your identity in the same act (`xwing`, the statement).
  | { t: 'device-key'; as?: AsIdentity }
  | { t: 'device'; vouched: unknown; you?: unknown; xwing?: unknown; as?: AsIdentity }
  // Your server device opened by a device of yours, not a browser (0073, step 4b): its key as sealed to the asking
  // device's box key; then given back opened, for the server device to start with, for a while.
  | { t: 'device-vault'; as?: AsIdentity }
  | { t: 'device-open'; vault: string; as?: AsIdentity }
  // A request one of the server's own components answers (1001 §3: `server.requests`), by its feature's id and the
  // request's kind: who may ask checked by the server before the component hears of it. One kind for every component's,
  // so a component adds none here. A server before it refuses it as a request it does not take.
  | { t: 'component'; feature: string; kind: string; body?: unknown; as?: AsIdentity };

/** What a server takes from your identity alone, not a device of yours (0451, 0638): who runs it, and how. */
export const identityOnly = (r: AddRequest, me: string): boolean =>
  r.t === 'device-key' || r.t === 'device' || r.t === 'admin-words' || r.t === 'owner' || (r.t === 'remove-admin' && r.id !== me) || r.t === 'set-settings' || r.t === 'set-for-people' || r.t === 'leave' || r.t === 'invite' || r.t === 'resend-invite';

/** The server's answer but a refusal. */
type Answered =
  | JoinAnswer
  | { t: 'people'; owner: ServerPerson | null; admins: ServerPerson[]; you: ServerPeopleRole | null; /** The release it runs; none from one before it said so, or run from the repository. */ release?: string; /** A newer release it could take (0951). */ newer?: string; /** Where it takes reports (0936): its web side, while it does. */ reports?: string }
  | { t: 'words'; code: string; expires: number }
  | { t: 'settings'; settings: ServerSettingsShown }
  | { t: 'about'; about: ServerAbout }
  /** Updated (0951): the release put in place (null: it runs the latest), and whether it restarts to it now. */
  | { t: 'updated'; version: string | null; restarting: boolean }
  | { t: 'accounts'; accounts: ServerAccountsShown }
  | { t: 'invited'; invitation: ServerInvitationShown }
  | { t: 'given'; given: ServerGivenShown[]; digest?: string }
  | { t: 'ungiven'; links: string[] }
  | { t: 'for-people'; forPeople: ServerForPeopleShown }
  | { t: 'device-key'; key: string; box: string; xwing?: string; xwingProof?: string }
  | { t: 'device'; link: string; expires: number }
  | { t: 'device-vault'; vault: string | null }
  | { t: 'device-open'; until: number }
  /** A component's answer (1001 §3), as it gave it. */
  | { t: 'component'; body: unknown }
  | { t: 'done' };

/** The server's answer: its name beside it (0645), or a refusal, by its code where it gives one. */
export type AddAnswer = (Answered & Named) | Refused;

/** The answers to these, by name (JOIN_ANSWERS besides). */
const ANSWERS = ['people', 'words', 'settings', 'about', 'updated', 'accounts', 'invited', 'given', 'ungiven', 'for-people', 'device-key', 'device', 'device-vault', 'device-open', 'component', 'done'] as const satisfies readonly Exclude<Answered, JoinAnswer>['t'][];

/** These requests as received, by kind, each saying whose it is (`as`: serverAdd.ts). */
const requests = (as: z.ZodType<AsIdentity>) =>
  [
    z.object({ t: z.enum(['people', 'admin-words']), as }),
    z.object({ t: z.enum(['remove-admin', 'owner']), id: hexKey, as }),
    // 0638: the change itself is the server's to check (settings.ts there), each setting by its own rule.
    z.object({ t: z.enum(['settings', 'restart', 'about', 'update']), as }),
    z.object({ t: z.literal('set-settings'), change: z.record(z.string(), z.unknown()), as }),
    z.object({ t: z.literal('test-mail'), to: z.string().max(254), as }),
    z.object({ t: z.literal('leave'), workspace: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/), as }),
    z.object({ t: z.literal('accounts'), as }),
    z.object({ t: z.literal('invite'), email: z.string().max(254), name: z.string().max(200), workspaces: z.array(z.string().max(100)).max(100).optional(), as }),
    z.object({ t: z.literal('resend-invite'), email: z.string().max(254), as }),
    z.object({ t: z.literal('cancel-invite'), email: z.string().max(254), as }),
    // 0698: whom a workspace is given to, and its links, are the server's to check (given.ts there).
    z.object({ t: z.literal('given'), wait: z.number().int().min(0).max(GIVEN_HELD_MOST_MS).optional(), since: z.string().max(64).optional(), as }),
    z.object({ t: z.literal('give'), name: z.string().max(200), domains: z.array(z.string().max(253)).max(2000), emails: z.array(z.string().max(254)).max(2000), kept: z.boolean(), links: z.array(z.string().max(8 * 1024)).max(50), as }),
    z.object({ t: z.literal('give-links'), workspace: z.string().max(100), links: z.array(z.string().max(8 * 1024)).max(50), as }),
    z.object({ t: z.literal('ungive'), workspace: z.string().max(100), as }),
    // 0699: which components, and the limits, are the server's to check (forPeople.ts there).
    z.object({ t: z.literal('for-people'), as }),
    z.object({
      t: z.literal('set-for-people'),
      components: z.record(z.string().max(100), COMPONENT_SET),
      limits: z.object({ workspaces: z.number().int().min(0).nullable(), bytes: z.number().int().min(0).nullable() }),
      reports: z.boolean().optional(),
      as,
    }),
    // 0702: the vouch and the settings' store are the server's to check (serverDevices.ts there), as an approval's were.
    z.object({ t: z.literal('device-key'), as }),
    z.object({ t: z.literal('device'), vouched: z.unknown(), you: z.unknown().optional(), xwing: z.unknown().optional(), as }),
    z.object({ t: z.literal('device-vault'), as }),
    z.object({ t: z.literal('device-open'), vault: z.string().regex(/^[0-9a-f]{64}$/), as }),
    // 1001 §3: the body is the component's to check, by the schema its request declares (the server's serverParts.ts).
    z.object({ t: z.literal('component'), feature: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,99}$/), kind: z.string().regex(/^[a-z][a-z0-9-]{0,62}$/), body: z.unknown().optional(), as }),
  ] as const;

/** How long the answer to a request may be held: one waiting for a change (0698), and an update, as long as its download may take (0951). */
const heldFor = (r: AddRequest): number | undefined => (r.t === 'given' ? r.wait || undefined : r.t === 'update' ? UPDATE_HELD_MS : undefined);

/**
 * The talk with a server (serverAdd.ts, loaded as it is first asked for), with all a server is asked: its listener
 * reading every request here and there, and a computer's side taking every answer.
 */
export async function loadServerTalk() {
  const add = await loadServerAdd();
  const answers: ReadonlySet<string> = new Set([...add.JOIN_ANSWERS, ...ANSWERS]);
  return {
    ...add,
    identityOnly,
    listenForAdds: (o: Omit<ListenOptions<AddRequest, AddAnswer>, 'requests' | 'held'>) =>
      add.listenForAdds<AddRequest, AddAnswer>({ ...o, requests: z.discriminatedUnion('t', [...add.JOIN_REQUESTS, ...requests(add.as)]), held: heldFor }),
    askServer: (at: string, request: AddRequest, o: Omit<AskOptions, 'answers'>) => add.askServer<AddAnswer>(at, request, { ...o, answers }),
  };
}
