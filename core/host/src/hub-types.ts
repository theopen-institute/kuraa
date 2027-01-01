// What a hub is given and what its modules share of it, as types alone (hub.ts; 0792 R5): its options (HubOptions,
// those every hub takes and one kind's alone, 0831 R6: a computer's, a server's, a server device's; each module taking
// those it reads), a workspace as the hub keeps it, lists it and copies or joins it here, a server's
// part and what it is given of the hub, and what the hub is told of the people on its device (deviceHub.ts). A leaf, so
// the hub's modules (hub-*.ts) and those it uses name them without importing hub.ts, which imports them.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Platform } from '@kuraa-writer/platform-kit';
import type { HistoryWait } from '@kuraa-writer/core-routes';
import type { HostOptions } from './host.js';
import type { DeviceBudget } from './budget.js';
import type { DeviceMemory } from './memory.js';
import type { Device } from './device.js';
import type { OptionValue } from './manifest-schema.js';
import type { SettingsStore } from './settings.js';
import type { RunOptions } from './run-environment.js';
import type { JoinProgress, PeerNode, PeerOptions, Peers, PortableWorkspace, Revoked } from './peers/index.js';
import type { SetForYou } from './serverSets.js';
import type { SecretPair } from './base/keys.js';
import type { YouKeeperOptions } from './youStore.js';
import type { Away, PersonHere } from './devicePeople.js';

/** What every hub takes, whatever its kind (HubOptions): where its workspaces are, where it listens, their hosts. */
export interface HubCommonOptions {
  /**
   * Where new workspaces are made, one folder each (--workspaces). Not with
   * `folder`. Without either, the settings' folder for new workspaces, else `defaultRoot`.
   */
  root?: string;
  /** Where the hub keeps its list of workspaces. Default: `<root>/.kuraa-workspaces.json`. */
  registry?: string;
  /** The access code: whoever gives it may use every workspace. None for one made at random; an empty one is refused. */
  token?: string;
  host?: string;
  port?: number;
  /** For every workspace's host: formats, running code, timings, identity, logging. */
  hosts?: Omit<HostOptions, 'dir' | 'token' | 'keys' | 'host' | 'port' | 'staticDir' | 'label' | 'peers' | 'init' | 'invites' | 'managePerson' | 'manageOnline' | 'person' | 'run' | 'requests'> & {
    /** Running code. With settings, only what flags set: engines here (--engine) win over the setting. */
    run?: Partial<RunOptions>;
  };
  /**
   * The device's components' options given where it starts (1000 M1): `--option <component>.<option>=<value>`, each as
   * typed (`env-podman.podman=/opt/podman/bin/podman`; a list's given once for each word), checked by its manifest as the
   * hub starts (one that is not refuses the start, saying which). They win over those its owner set in Settings.
   */
  componentOptions?: string[];
  /**
   * The device's components' options kept elsewhere than in `settings` (1000 M1: a server's, in its own settings), read as
   * each workspace opens; those given (`componentOptions`) win.
   */
  keptComponentOptions?: () => Record<string, Record<string, OptionValue>>;
  /** Syncing with other devices, for the workspaces that are shared: joined from an invite link, or that invited someone. */
  peers?: PeerOptions;
  log?: (m: string) => void;
  /**
   * How long a join by a link looks for a device to let it in (join.ts: two minutes), and how long after one cut short
   * failed it is first tried again (hub-joins.ts, goOnWith: half a minute, longer each time). Shortened by tests.
   */
  joinPace?: { lookMs?: number; againMs?: number };
}

/**
 * A computer's hub (0047): the device's app's (deviceEntry.ts: the desktop app, the iPhone's), the command line's (`kuraa`,
 * `pnpm host`), `pnpm dev`'s. Its person's own, whose owner is whoever uses it while it listens on this computer alone.
 */
export interface AppHubOptions extends HubCommonOptions {
  /** Where new workspaces go when neither `root` nor the settings say (defaultWorkspacesFolder). */
  defaultRoot?: string | (() => string);
  /**
   * A folder the device's files app shows by a name of its own, as its path means nothing to its person (a phone's:
   * Documents, "On My iPhone › Kuraa"): a workspace's folder in it said by that name (HubWorkspace's `shownAt`).
   */
  filesShows?: { dir: string; as: string };
  /**
   * What the device saves (0389): the app that runs the hub tells it what the device says (`setFacts`); the hub puts
   * its person's choices in, and gives it to every workspace's host. Default: one of its own, told nothing.
   */
  budget?: DeviceBudget;
  /**
   * What the device says of its memory (0401): the app that runs the hub tells it when memory is short (`short`), or,
   * where no app says (Windows, Linux, a server), the hub looks itself (watchAvailable). Given to every workspace's
   * host. Default: one of its own.
   */
  memory?: DeviceMemory;
  /**
   * The device's own state (device.ts, 0831 R7): the device's app makes one for all its hubs (deviceEntry.ts), and the
   * hub gives it to every workspace's host. Default: the process's (thisDevice).
   */
  device?: Device;
  /**
   * What the device's own app offers its host of the platform (0391: the platform for the host, `appPlatform`): the
   * system's notifications, shown while no page is in front. Default: nothing (a server, a run without an app).
   */
  platform?: Platform;
  /**
   * A hub of this one folder (--dir): the only workspace, nothing added or
   * removed from the app, and no list kept. `init` makes it a git repository if it is not.
   */
  folder?: { dir: string; init?: boolean };
  /**
   * Whether the workspaces this hub makes keep their git folders beside their folders, not in them (0700): on the
   * folder's disk, in this account's `.kuraa` folder, the folder holding a pointer. Default: yes.
   */
  historyApart?: boolean;
  /** Where the git folders of its person's workspaces on the computer's own disk are kept (0700, 0705). Default: defaultRepositories, `repositories` in their folder. */
  repositories?: string;
  /**
   * The owner's settings (settings.ts), with the flags given at start winning.
   * With them, what runs, the formats, timings, syncing and where new workspaces
   * go come from the settings, and `hosts` gives only what flags alone set
   * (components, --allow-unsandboxed, engines named with --engine; timings in
   * `hosts` still win, for tests); the components' options given are `componentOptions`. Without them, `hosts` and
   * `peers` are all, and there is nothing to change from the app.
   */
  settings?: SettingsStore;
  /** The built web client, served at `/`. */
  staticDir?: string;
  /**
   * Its page served (1094), before the hub is ready: its app may load it now, and what the page asks is answered once
   * the hub is. Said once, as it starts; a start that fails then is said as any is (startHub throws).
   */
  pageServed?(at: { url: string; token: string }): void;
  /**
   * The device's log files (0936: deviceEntry.ts's keepConsole), the log now first and then the one put aside: what a
   * report holds. None: a report holds what the page said alone.
   */
  logs?: string[];
  /**
   * Whether a stop it did not make itself is looked for as it starts, for a report of it (0936): the desktop app's; not a
   * phone's, whose system ends its app as it pleases.
   */
  reportStops?: boolean;
  /**
   * The Components folder (0196, step 8): each package in it loaded as the hub starts, for every workspace, one
   * that fails listed with why rather than stopping it; Add from a folder… copies a component into it.
   */
  componentsDir?: string;
  /** Started without components from elsewhere (0196, §7: --without-components): neither the folder's nor those named. */
  withoutComponents?: boolean;
  /**
   * Components an author is making (0196, step 11: --component-dev): each loaded as one named is, but one that fails
   * listed rather than stopping the hub; and loaded again, every workspace opened again with it, when its built files
   * change. The page loads its part again when it is loaded again itself.
   */
  componentsDev?: string[];
  /**
   * Kuraa's own components run in a version fetched from the catalogue (0944 §4), each with the version carried; set
   * by startHub as it chooses them, not by a program starting the hub.
   */
  fromCatalogue?: ReadonlyMap<string, { version: string; carried: string }>;
  /** Pages at other origins that may use the hub (--allow-origin; origins.ts). */
  allowOrigins?: string[];
  /**
   * Renders' programs run in the app's render page (0300), for a host that runs no WebAssembly (an iPhone's): the page
   * connects at RENDER_PAGE_PATH, and is served the programs at RENDER_TOOLS_PATH.
   */
  renderPage?: boolean;
  /** How long a copy of one of your workspaces waits for your computers that hold it before it comes from its backup (0445). */
  yoursReachMs?: number;
  /** How long it waits for one of its servers, where none of your computers answered (0789). */
  serversReachMs?: number;
  /**
   * On a device that several people use (0402): whose hub this is (their folder, the first person's too: 0705), the
   * people kept there, and the switch to another, which the app's host makes by starting their hub in place of this
   * one. Their credentials are named by their folder in the system's key store, the page keeps its storage by it, and
   * their devices are let go of as the hub stops.
   */
  people?: PeopleOnHub;
  /**
   * Whose hub this is, by their identity's file (person.ts): on a device several people use, the person `people` says
   * (0479), so that nothing of theirs is read from a default that is the first person's. Default: personFile(), the one
   * person this computer keeps (the command line, `pnpm dev`).
   */
  personFile?: string;
  /**
   * Where this device's one key is kept (1040): every workspace made, joined or copied here is this device under it
   * (storedKeys.ts, takeDeviceKey), so two devices have one connection for all they share. Beside what is the device's
   * and this hub's alone (two hubs on one computer never share it). None: each workspace a key of its own, as a
   * server's and a server device's are (deviceKeyFor).
   */
  deviceKeyFile?: string;
  /**
   * Whose documents the system's search holds (0402; 0479: each person's own, their documents given as theirs).
   * Default: the hub's person's (`people`).
   */
  systemSearch?: { owner: string };
  /** What this hub's devices are called in workspaces they join or copy. Default: the settings' name, else the computer's. */
  deviceName?: string;
  /**
   * Your settings' workspace (0205): its folder, beside your identity (youDir). Kept by the hub of the computer you
   * run Kuraa on (the desktop app, `pnpm host`), only while it is its owner's (0047); off without. `readOnly`: read,
   * never written (`pnpm dev`, by default: 0582).
   */
  you?: { dir: string; readOnly?: boolean; serverDevice?: never };
}

/**
 * A server's hub (0099; @kuraa-writer/server runs one, and gives its part: 0311): every workspace's host has no person, its
 * devices in as the server's; workspaces come by links for a server, and none is made here. Headless: no app, no
 * workspace's API, no rooms; only its own routes (`server list`, `status`, its metrics …) and joining.
 */
export interface ServerHubOptions extends HubCommonOptions {
  /** Its part (0311): its routes, how its workspaces open, what it does each minute. */
  server: ServerRole;
  /**
   * The device key it is in a workspace as, by the workspace's id, kept apart from the workspace's folder, so a join
   * tried again (or the workspace joined again) is the same device, not one more the others look for.
   */
  deviceKeyFor?: (workspace: string) => Promise<SecretPair>;
  /**
   * The device key kept for a workspace (deviceKeyFor), let go of once that device is out of it (0933: the server taken
   * out by its owner, or blocked): every member's firewall refuses it before its hello, so invited back, it joins as a
   * new device, not as the one refused.
   */
  forgetDeviceKey?: (workspace: string) => Promise<void>;
  /** What its device is called in a workspace it joins: the server's name (0856), not the computer's. */
  deviceName?: string;
}

/**
 * A server device's hub (0170, 0384; @kuraa-writer/server's serverDeviceProcess.ts): a server made someone's device, used
 * from their browser through its server, listening on the server's loopback alone. No owner's features: its settings,
 * folders and identity are not its person's to change from the app.
 */
export interface ServerDeviceHubOptions extends HubCommonOptions {
  /** No owner here, though it listens on this computer alone (0170): what says the hub is a server device's. */
  owner: false;
  /** false: no new workspace is made here (0170: a server device holds what its person is in, or joins by a link). */
  create?: boolean;
  /** Its person's page, as their browser reaches it through the server (the built web client, served at `/`). */
  staticDir?: string;
  /**
   * Its person's identity's file (0781): the keys its statement names, beside its signing key in its own folder, never
   * the server process's own person's. Default: personFile().
   */
  personFile?: string;
  /** What its devices are called in workspaces they join or copy, not the computer's own name, which its server has. */
  deviceName?: string;
  /**
   * The device key it is in a workspace as, by the workspace's id, kept apart from the workspace's folder, so a join
   * tried again (or the workspace joined again) is the same device, not one more the others look for.
   */
  deviceKeyFor?: (workspace: string) => Promise<SecretPair>;
  /** That key let go of once the device is out of the workspace, so invited back it joins as a new one (1104), as a server does (0933). */
  forgetDeviceKey?: (workspace: string) => Promise<void>;
  /**
   * Its person keeps personal backups from it (0382), as from a computer of theirs, with tokens they give it, kept in
   * `credentials` (HostOptions.deviceBackups).
   */
  deviceBackups?: { credentials: string };
  /**
   * The credentials its person keeps in it (0385, 0427 §5: their devices' pairings, a feature's that says
   * `serverDevice: true`), as on a computer of theirs, kept in `folder` (HostOptions.deviceCredentials); the devices let
   * go of as the hub stops.
   */
  deviceCredentials?: { folder: string };
  /**
   * Your settings' workspace (0384), kept for its person: joined from their computer or founded by their browser's key;
   * its page asks for them though it is not the hub's owner; nothing sealed is opened, and no workspaces are listed
   * (0376). Without it, none kept here.
   */
  you?: { dir: string; serverDevice: NonNullable<YouKeeperOptions['serverDevice']>; readOnly?: never };
  /**
   * The server it is on (0539), as its pairing words name it (its name, its key) and as it counts the server device's
   * person (its owner, an admin, or neither), for Settings › You › Your servers in their browser. Asked of the server
   * process by a server device's own (0795), so it may take a moment.
   */
  deviceServer?: () => DeviceServer | null | Promise<DeviceServer | null>;
  /**
   * The file where the list of your workspaces your computers or your browser last gave it is kept (0649), so it is
   * still had after the server device stops and starts again: by their names and where each is, as its server saw them
   * when given (0467), beside the server device's own keys, never in your settings. Without it, kept in memory alone.
   */
  serverDeviceListed?: string;
}

/** Each of a kind's own options absent from the others', so that a hub's are one kind's alone. */
type Alone<T, Others> = T & { [K in Exclude<Others extends unknown ? keyof Others : never, keyof T>]?: never };

/**
 * What a hub is given (hub.ts): what every hub takes (HubCommonOptions), and what its kind takes, one kind's alone: a
 * computer's (AppHubOptions), a server's (`server`: ServerHubOptions) or a server device's (`owner: false`:
 * ServerDeviceHubOptions). What it does by its kind is said once, in its profile (hub-profile.ts).
 */
export type HubOptions =
  | Alone<AppHubOptions, ServerHubOptions | ServerDeviceHubOptions>
  | Alone<ServerHubOptions, AppHubOptions | ServerDeviceHubOptions>
  | Alone<ServerDeviceHubOptions, AppHubOptions | ServerHubOptions>;

/** The server a server device is on (0539), as its person's page is told it. */
export interface DeviceServer {
  name: string;
  /** Its key (0099), as hex: as your servers are kept by it in your settings. */
  key: string;
  /** What it counts the server device's person as (0451): none where it counts them neither its owner nor an admin. */
  role: 'owner' | 'admin' | null;
  /**
   * What it sets for the people using it (0699, 0950): laid over its person's settings on their server device there, as
   * the server keeping an account's identity sets them on their own computers.
   */
  sets?: SetForYou;
}

/**
 * Your servers as a server device's page is told them (0539): the server it is on, whether you paired it (its key in your
 * settings), and how many others you did; none of what is sealed (their names, how they are reached, the pairings),
 * which your computers alone open.
 */
export interface DeviceServers {
  here: (DeviceServer & { paired: boolean }) | null;
  others: number;
}

/**
 * A workspace as a device of it on this computer knows it (0170), for a server device to
 * copy (copyFrom): what copyFromDevice is given.
 */
export interface DeviceSource {
  workspace: PortableWorkspace;
  from: { key: string; name: string; tcp?: string };
  name: string;
}

/**
 * What a server's part (@kuraa-writer/server's hub-server.ts, 0311) is given of the hub it runs in: the workspaces it holds,
 * each one's peers, opening one and letting one go.
 */
export interface ServerHub {
  /** The folder its workspaces are in. */
  root(): string;
  /** The workspaces it holds, as the hub keeps them. */
  entries(): Entry[];
  list(): HubWorkspace[];
  /** A workspace's connection to the others, while it is open. */
  peersOf(id: string): Peers | null;
  /** The own ID of a workspace on its list (HubNodes.ownId); null where it does not sync. */
  ownId(e: Entry): Promise<string | null>;
  /** Still opening (a server's start opens them a few at a time). */
  opening(id: string): boolean;
  /** Listed as opening from now until `until` settles: waiting its turn to open (open() then takes its place). */
  waiting(id: string, until: Promise<void>): void;
  /** One of its list opened, as the hub opens any: settled once it is open, or could not (error() says why). */
  open(e: Entry): Promise<void>;
  /** Why a workspace of its list could not open, where it could not. */
  error(id: string): string | undefined;
  /** Put on its list, and the list saved (a join cut short, its copy taken up). */
  add(e: Entry): Promise<void>;
  /** Off the list, its host stopped; its folder left (the server's to take away), or `putAway`: kept thirty days (putAway.ts). */
  remove(id: string, o?: { putAway?: boolean }): Promise<void>;
  /** Its device key for a workspace (by the workspace's own id), let go of: that device out of it (0933). */
  forgetDeviceKey(workspace: string): Promise<void>;
  /** The hub closing: nothing more opened. */
  closing(): boolean;
  log(m: string): void;
}

/**
 * A server's part (0311: @kuraa-writer/server's): its own routes, how its workspaces open, what it does each minute. The
 * hub gives it its list to open and asks it before each workspace's host starts; it has no server's code of its own.
 */
export interface ServerRole {
  /** Given what it needs of the hub, as the hub starts, before anything else. */
  attach(hub: ServerHub): void;
  /**
   * The hub's list read (0099): what a stop left put right, its workspaces opened as it opens them (the hub opens none
   * of them itself), and what it does while it runs begun. The hub answers once this has settled, its workspaces opening.
   */
  start(): Promise<void>;
  /** A workspace's folder, before its host starts there: settings of the server's own (its git's). */
  prepare(dir: string): Promise<void>;
  /** A request to its API (under /hub/api/, the access code checked): true where it answered; joining is the hub's. */
  api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean>;
  /** The people of a workspace of its may have changed (1126), or one began to sync: whom it waits for at their meeting places. */
  peopleChanged?(): void;
  /** The hub closing: what it does while it runs stopped. */
  stop(): void;
  /**
   * Whether its owner took this server out of a workspace on its list (0121), its copy kept a while, then deleted: passed
   * over where the hub's workspaces are asked across (hub-nodes.ts), listed for a person's parts, or measured on disk.
   */
  removed(id: string): boolean;
}

/** A workspace as the hub keeps it. */
export interface Entry {
  id: string;
  name: string;
  dir: string;
  added: string;
  /** Its git folder, kept beside its folder (0700), as it last opened: a folder chosen by Find it… is told by it, and a folder gone puts it away. */
  repository?: string;
  /** A bookmark of its folder (0700 step 3: the platform's `bookmarks`, on a Mac), by which a folder moved or renamed on its disk is found again. */
  bookmark?: string;
  /**
   * Whether its folder follows its name (0847): called by it, and moved as the workspace is renamed. Not said: one Kuraa
   * named (in the folder new workspaces go in, called by its id), as every one made, joined or copied is at first. False
   * once the person has moved or renamed the folder themselves, found again where they put it.
   */
  follows?: boolean;
  /**
   * Made sealed (0914: experimental, the person's choice where it was made or copied), its sealed work carried on refs
   * of its own (0868), the one way a workspace is made sealed now: read as it is founded (its first sharing), its
   * start saying so from then on. Without it, a workspace founded here is founded unsealed (`sealed: false`).
   */
  sealedRefs?: true;
}

/**
 * How a join from the app is going (GET /hub/api/joins/<id>): waiting for the
 * hub to finish adding another workspace, the join's own steps (join.ts), then
 * opening the workspace it made.
 */
export interface JoinStatus {
  /**
   * Joining: pairing, waiting, then a copy's steps (JoinProgress), then opening. Making a new one: making, then each
   * server of yours it is handed to (`server`, `from` its name), then each repository made for its backup (`backup`,
   * `from` its label), then syncing (as it starts syncing with your other computers).
   */
  step: 'pairing' | 'waiting' | JoinProgress['step'] | 'opening' | 'making' | 'syncing' | 'server' | 'backup';
  slowNetwork: boolean;
  /** Joining by a link that names no server (0876). */
  noServer?: true;
  from?: string;
  /** Looked for among its servers (0789): their names. */
  servers?: string;
  /** Copying: how far, as git says it. */
  copied?: string;
}

/** A copy made for copyHere: the node it kept, the backup it came from, whether its history is still to come (0789). */
export interface Copied {
  node?: PeerNode | undefined;
  backup?: string;
  waiting?: boolean;
}

/** A workspace copied here (copyHere): where it came from, where a backup; its history still to come (0789). */
export interface CopiedHere {
  added: HubWorkspace;
  backup: string | null;
  waiting?: true;
}

/** A workspace as the API shows it. */
export interface HubWorkspace {
  id: string;
  name: string;
  /** Its folder. */
  path: string;
  /** Its folder as the device's files app shows it, where that is not its path (a phone's: On My iPhone › Kuraa › Notes). */
  shownAt?: string;
  /** It syncs with other devices. */
  peers: boolean;
  /** Why it is not open, if it is not. */
  error?: string;
  /** It is not open as a newer Kuraa wrote this device's data, or its own (0644): this one is to be updated. */
  newer?: true;
  /** It is not open as its folder is gone (0700 step 3): the app asks where it went (Find it…). */
  gone?: true;
  /** It is not open as another computer took its folder, and its own history is here, whole (1000 B8): the owner may take it back. */
  takeBack?: true;
  /** It is still opening (the hub answers meanwhile, 0103): what is asked of it waits. */
  opening?: boolean;
  /** The cloud storage service keeping its folder ("iCloud Drive"), if one does (0103). */
  cloud?: string;
  /** A copy that holds none of the workspace's history yet, and waits for it: nothing is written in it meanwhile (0846). */
  awaiting?: true;
  /** While `awaiting`: why, as far as this device can tell (the trial of 0868, 2026-12-18). */
  waits?: HistoryWait;
  /** The workspace's own id, the same on every device that holds it, where it syncs (0394: what a key of yours opens). */
  workspace?: string;
  /** Being copied here from another device (0376, 0467): how it is going, while it is (and `opening`). */
  copy?: JoinStatus;
}

/** A server of yours handed a new workspace as it was made (0442): by key and name, and why not where it was not. */
export interface ServerGiven {
  key: string;
  name: string;
  error?: string;
}

/**
 * One of the hub's workspaces as a server of yours sees it (0718): whether the server holds it, and, where it does not,
 * whether you may add it there, and why not where you may not.
 */
export interface ServerWorkspace {
  id: string;
  name: string;
  /** The server is in it. */
  holds: boolean;
  /** You may add the server to it: its owner, or it syncs with no one yet. */
  may: boolean;
  /** Why not, where you may not: it is not open here, or you are not its owner (named where known); or what failed. */
  why?: 'closed' | 'owner' | 'error';
  owner?: string;
  error?: string;
}

/** A workspace as told to whoever asks (Hub.shown): its folder only to the owner (0047, 0243), as the rest of this computer's folders are. */
export type ShownWorkspace = Omit<HubWorkspace, 'path'> & { path?: string };

/** What GET /hub/api/workspaces answers. */
export interface HubList {
  workspaces: ShownWorkspace[];
  /** People may add workspaces (and take them off the list). */
  canAdd: boolean;
  /** People may invite others to its workspaces (always: every member has the same say, 0038). */
  canInvite: boolean;
  /** Any folder on the server's computer may be opened as a workspace (the owner, on a hub of many). */
  canOpenFolder: boolean;
  /** The settings may be changed from the app (Preferences). */
  canChangeSettings: boolean;
  /** Why the owner's features (Preferences, opening folders, your identity) are off here, if they are. */
  ownerOff?: string;
  /** Where new workspaces go, and one moved out of a cloud service's folder (0103): for the owner, where workspaces may be added. */
  folder?: string;
  /** A newer Kuraa wrote this device's data (0644): nothing of it is opened until this one is updated. */
  newer?: true;
  /** The device has a Trash where a workspace's folder, or its history, goes as it is put away (0545); else (a phone) Kuraa keeps it 30 days, then deletes it. */
  trash: boolean;
  /**
   * Joins by a link that were cut short and are being gone on with (1040): whose device made each link, where it says,
   * and what the join waits for. Not workspaces yet: said where a join under way shows, until each is joined or given up.
   */
  joining?: { from?: string; waits: string }[];
  /**
   * Joins gone on with that were given up, for a reason that will not change, and workspaces that could not be added
   * after the connection of whoever asked was cut (`added`, 1154): said once, with why.
   */
  gaveUp?: { id: string; from?: string; why: string; added?: true }[];
}

/** What GET /hub/api/folders answers: the folders in one, to choose one from. */
export interface FolderListing {
  path: string;
  /** The folder above, or null at the top. */
  parent: string | null;
  /** The home folder, where choosing starts. */
  home: string;
  /** Its folders (never links, files or, unless asked, hidden ones), by name. */
  folders: { name: string; path: string }[];
}

/** What a hub is told of the people on its device (HubOptions.people). */
export interface PeopleOnHub {
  /** Whose hub it is: their folder. */
  folder: string;
  /**
   * The device's first person (0705): known as FIRST where their folder's name is not (their page's storage, 0173; what
   * the system's search is given, 0629), as before they had a folder of their own.
   */
  first?: boolean;
  /** Everyone kept on the device. */
  list(): Promise<PersonHere[]>;
  /**
   * The workspaces the device's other people list, each by id and where it is (0998: kept out of this person's
   * reports); null where the device keeps no one else. A list that cannot be read is left out.
   */
  othersWorkspaces?(): { id: string; dir: string }[] | null;
  /** Whether a signed-out person's workspaces are kept out of sight (a phone's, out of the Files app's); else anyone using the device may open them. */
  outOfSight?: boolean;
  /** Someone whose keys were deleted, where this hub is theirs: only their identity signs in here (step 3). */
  away?: Away | null;
  /** Their identity is here again: what they left is said, and they are no longer away (DevicePeople.arrived). */
  arrived?(): Promise<boolean>;
  /**
   * Switch to someone kept here, or sign out (null): this hub is closed, and theirs started in its place. `remove`: the
   * person leaving takes their workspaces off the device as they go (their folders deleted once the hub has closed).
   * `deleteKeys`: their keys too (Hub.leave), their name kept for them to sign in again.
   */
  switchTo(folder: string | null, o?: SwitchOptions): Promise<void>;
  /**
   * Show the window of someone signed in here (0479, step 5), the app's to do; absent where the app has no such windows
   * (the page told so: `windows`). Signing someone in beside the others is the app's (its channel to the host:
   * DeviceHub.signInAlso, signInNew), never the page's.
   */
  show?(folder: string): void;
  /** This hub's person was made or named: who is signed in is told again, by name (step 5). */
  named?(): void;
  /**
   * The page of someone signed in here (0479, step 6), for an app showing everyone's in its one window (a phone's): their
   * hub's address and access code; the window's person's where no folder is given. Null where theirs is not running.
   */
  pageOf?(folder?: string): Promise<{ url: string; token: string } | null>;
  /** This hub is one beside the window's person's (0479): signing out closes it alone, and nothing takes its place. */
  alongside?: boolean;
  /**
   * Whether this hub's person is the one whose window is in front: the number on the app's icon, which is one for
   * the device, is theirs (1114 §7). Absent: they are (one person's device).
   */
  inFront?(): boolean;
  /**
   * Whose a link, a search result or a notification is (0479), by whose it says it is (`person`, as the system was told:
   * `personTag`), else by a workspace (its id or name) the hub of someone else signed in here lists: `mine` where it is
   * this hub's person's; someone else signed in, by folder and name; null where no one signed in here is.
   */
  whose?(o: { workspace?: string; person?: string }): Promise<'mine' | { folder: string; name: string | null } | null>;
  /**
   * Forget someone whose keys were deleted, with the workspaces kept for them: refused, naming them, where one has work
   * no other device is known to hold, unless `force`.
   */
  forget(folder: string, o?: { force?: boolean }): Promise<{ onlyHere: { id: string; name: string }[] } | null>;
}

/** How someone leaves: their workspaces removed, their keys deleted. */
export interface SwitchOptions {
  remove?: boolean;
  deleteKeys?: boolean;
  /**
   * With `deleteKeys`: this device's key revoked by the identity as the person asked (0578: their presence asked then,
   * where the key store keeps the identity), for Hub.leave to say, not signed in the background.
   */
  revocation?: Revoked;
  /**
   * Signed out to make a new identity in this one's place (0752: succession.ts), its folder kept: the new folder told
   * whose place it takes, for what is theirs to be carried over once it is made. Not with `remove` or `deleteKeys`.
   */
  succeed?: boolean;
}

/** What the person leaving left (Hub.leave): folders to delete once the hub has closed, and, keys deleted, who they were. */
export interface Left {
  dirs: string[];
  away?: Away;
}
