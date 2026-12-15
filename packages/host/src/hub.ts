// A hub: one server, one address and token, for workspaces (see
// docs/decisions/0029-hub.md and 0030-one-kind-of-server.md). Every server is
// one: `kuraa --workspaces <folder>` holds many and lets people add more;
// `kuraa --dir <folder>` holds that one folder, and nothing is added.
//
// The hub runs a host for each of its workspaces, inside this process, each on
// a loopback port of its own, and passes `/w/<id>/…` to it (HTTP and the
// WebSocket alike), so a workspace's client talks to `<hub>/w/<id>` exactly as it
// would to a host of its own. The hub's own API, under `/hub/api`, lists the
// workspaces and adds them: a new folder (made a git repository), or a
// workspace joined from an invitation or subscription link.
//
// New workspaces go in one folder: --workspaces, else the owner's setting (by
// default Kuraa Workspaces, in the home folder: never one a cloud storage
// service keeps, 0103). People may invite others to its workspaces from the
// app (invitations and subscription links), which turns syncing on for that
// workspace. A workspace syncs once it is shared (joined, invited from, forked:
// its repository has a workspace id and secret, peers/identity.ts), and always
// from then on; one on this computer alone has nothing to sync with (0048).
//
// Whoever has the access code of a hub listening only on this computer is its
// owner (decision 0047): they change its settings (settings.ts), which the hub
// applies by reopening every workspace, open any folder on the computer as a
// workspace, browse its folders to choose one, manage their identity and the
// online copy. On a hub open to the network those are off, and the app says why.
//
// The hub answers as soon as it listens, and its workspaces open meanwhile, each
// on its own (0103): one slow to open (its folder kept by a cloud service, say)
// holds up only itself. The list says which are still opening, and a request to
// one waits for it.
import { publishedPage, type PublishedPage } from './publications.js';
import { randomBytes } from './crypto.js';
import { existsSync, realpathSync } from 'node:fs';
import { cp, lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { knownFeatures } from './feature-shape.js';
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import { DEFAULT_POLICY } from '@kuraa-writer/run-kit';
import { DEFAULT_TIMINGS, type CloseOptions, type CloseStep, type Host, type HostOptions } from './host.js';
import { HttpError } from './errors.js';
import { givenFrom } from './serverAccount.js';
import { gitInUse, libgitHere, repositoryAt } from './repositoryAt.js';
import { forgetDeviceKey } from './storedKeys.js';
import { KEPT_DAYS, keptFolderOf, putAway, sweepKept, type PutAway } from './putAway.js';
import { keepToOwner, renameOver, reservedName, writeAtomic } from './files.js';
import { serialQueue } from './serial.js';
import { StopParts, stepTimer } from './slowSteps.js';
import { localUrl, redeemed, sameToken, send } from './http.js';
import { isPairCode } from './peers/words.js';
import { otherStylesOver } from './other-styles.js';
import { Across } from './across.js';
import { OpenHosts, WorkspacesHere } from './workspaces-here.js';
import type { SaveChoices } from '@kuraa-writer/feature-kit';
import { NO_PLATFORM, type Platform } from '@kuraa-writer/platform-kit';
import type { FeatureStatus } from '@kuraa-writer/feature-kit';
import type { Notices } from './notices.js';
import { DeviceServices } from './hub-device-services.js';
import { DeviceSettings, type PastVersions } from './hub-device-settings.js';
import { DiskUseReader, type DiskUse } from './diskUse.js';
import { HubComponents } from './hub-components.js';
import { HubPerson } from './hub-person.js';
import { AccountServer, type GivenToYou, type WorkspaceHeld } from './hub-accountServer.js';
import { GIVEN_LINK_HOURS, GivenLinks } from './hub-givenLinks.js';
import { withServerSets, type SetForYou } from './serverSets.js';
import type { YouSettings } from './you.js';
import type { ServerGivenShown } from './peers/serverAdd.js';
import { HubPass } from './hub-pass.js';
import { HubYours } from './hub-yours.js';
import { gateFor, isLoopback, type RequestGate } from './origins.js';
import { cleanName, initWorkspace, inspectFolder, readWorkspaceName } from './workspace.js';
import { copyRepository, repositoryAddress, repositoryName } from './fromRepository.js';
import { copiedFolder, makeCopyOurs, type CopiedAs } from './copiedFolder.js';
import { bringRepositoryIn, defaultRepositories, dropPointer, followMove, moveHistoryHome, moveRepositoryOut, repositoryState, separateRepository } from './repositoryHome.js';
import type { PeerOptions, Peers } from './peers/peers.js';
import type { ClaimShown } from './peers/members.js';
import type { SecretPair } from './keys.js';
import type { JoinProgress, ServersToCopyFrom } from './peers/join.js';
import type { PeerNode } from './peers/node.js';
import { decodeLink } from './peers/invite.js';
import { startHost, joinWorkspace, copyFromDevice, type KeptHost } from './index.js';
import { RenderPage, renderPagePrograms } from './render-page.js';
import type { OpaqueRunner } from './peers/pairing.js';
import { loadComponents, loadedIds, withComponents, withLoaded, type LoadedComponents } from './component-packages.js';
import type { RunOptions } from './runner.js';
import { fromSettings, type SettingsStore, type SettingsView } from './settings.js';
import { DeviceBudget } from './budget.js';
import { DeviceMemory, looksItself, watchAvailable } from './memory.js';
import { cloudService } from './cloud.js';
import { programsHere } from './programs.js';
import { forServerDevice, YouKeeper, type YouKeeperOptions } from './youStore.js';
import { shownBackup, YourWorkspaces, type Offered, type YoursNow } from './yourWorkspaces.js';
import { NON_INTERACTIVE } from './git.js';
import { YourServers, type ServerShown } from './yourServers.js';
import { deviceFor, identityUnderApp, kuraaHome, PersonKeys, personFile, personHere, personOf, whileIdentityHeld } from './peers/person.js';
import { carryDevice, carryHolder, carryWorkspace } from './carries/index.js';
import { backupSignIn, takeShared } from './shared-credentials.js';
import { backupMakers, backupOffers, makeBackup, type BackupMade, type BackupOffer } from './backupMaking.js';
import { SettingsKeys } from './settingsKeys.js';
import { backupXwingHere } from './peers/backupXwing.js';
import { backupNamed } from './peers/backupKey.js';
import { readEveryKept } from './credentialed.js';
import { keyStorePrefix, useKeyStore } from './credentials.js';
import type { Left, PeopleOnHub, SwitchOptions } from './deviceHub.js';
import { errorBody } from './error-kinds.js';
import { isNewerData, markDataFormat, NewerData, unknownDataFormat } from './newerData.js';
import { heardNewerData } from './peers/versions.js';
import { hubRequest, type HubOwn } from './hub-routes.js';
import { startLibgitThread } from './repositoryThreaded.js';

/** Where new workspaces go unless the settings or --workspaces say: in the home folder, which no cloud service keeps (0103). */
export const defaultWorkspacesFolder = (): string => join(homedir(), 'Kuraa Workspaces');

export interface HubOptions {
  /**
   * Where new workspaces are made, one folder each (--workspaces). Not with
   * `folder`. Without either, the settings' folder for new workspaces, else `defaultRoot`.
   */
  root?: string;
  /** Where new workspaces go when neither `root` nor the settings say (defaultWorkspacesFolder). */
  defaultRoot?: string | (() => string);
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
   * What the device's own app offers its host of the platform (0391: the platform for the host, `appPlatform`): the
   * system's notifications, shown while no page is in front. Default: nothing (a server, a run without an app).
   */
  platform?: Platform;
  /**
   * A hub of this one folder (--dir): the only workspace, nothing added or
   * removed from the app, and no list kept. `init` makes it a git repository if it is not.
   */
  folder?: { dir: string; init?: boolean };
  /** Where the hub keeps its list of workspaces. Default: `<root>/.kuraa-workspaces.json`. */
  registry?: string;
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
   * (components, --allow-unsandboxed, the Podman program, engines named with
   * --engine; timings in `hosts` still win, for tests). Without them, `hosts` and
   * `peers` are all, and there is nothing to change from the app.
   */
  settings?: SettingsStore;
  /** The access code: whoever gives it may use every workspace. None for one made at random; an empty one is refused. */
  token?: string;
  host?: string;
  port?: number;
  /** The built web client, served at `/`. */
  staticDir?: string;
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
  /** Pages at other origins that may use the hub (--allow-origin; origins.ts). */
  allowOrigins?: string[];
  /**
   * Renders' programs run in the app's render page (0300), for a host that runs no WebAssembly (an iPhone's): the page
   * connects at RENDER_PAGE_PATH, and is served the programs at RENDER_TOOLS_PATH.
   */
  renderPage?: boolean;
  /** For every workspace's host: formats, running code, timings, identity, logging. */
  hosts?: Omit<HostOptions, 'dir' | 'token' | 'keys' | 'host' | 'port' | 'staticDir' | 'label' | 'peers' | 'init' | 'invites' | 'managePerson' | 'manageOnline' | 'person' | 'run' | 'requests'> & {
    /** Running code. With settings, only what flags set: engines here (--engine) win over the setting. */
    run?: Partial<RunOptions>;
  };
  /** Syncing with other devices, for the workspaces that are shared: joined from an invite link, or that invited someone. */
  peers?: PeerOptions;
  /**
   * A server (0099; @kuraa-writer/server runs one, and gives its part: 0311): every workspace's host has no person, its
   * devices in as the server's; workspaces come by links for a server, and none is made here. Headless: no app, no
   * workspace's API, no rooms; only its own routes (`server list`, `status`, its metrics …) and joining.
   */
  server?: ServerRole;
  /**
   * A server's (0099): the device key it is in a workspace as, by the workspace's
   * id, kept apart from the workspace's folder, so a join tried again (or the
   * workspace joined again) is the same device, not one more the others look for.
   */
  deviceKeyFor?: (workspace: string) => Promise<SecretPair>;
  /** How long a copy of one of your workspaces waits for your computers that hold it before it comes from its backup (0445). */
  yoursReachMs?: number;
  /** How long it waits for one of its servers, where none of your computers answered (0789). */
  serversReachMs?: number;
  /**
   * false: no owner's features, though it listens on this computer alone (0170:
   * a server device, used from a browser through its server, whose settings, folders and
   * identity are not its person's to change from the app).
   */
  owner?: boolean;
  /**
   * A server device's (0382): its person keeps personal backups from it, as from a computer of theirs, with tokens they give it,
   * kept in `credentials` (HostOptions.deviceBackups).
   */
  deviceBackups?: { credentials: string };
  /**
   * A server device's (0385, 0427 §5): the credentials its person keeps in it (their devices' pairings, a feature's that says
   * `serverDevice: true`), as on a computer of theirs, kept in `folder` (HostOptions.deviceCredentials); the devices let go of as
   * the hub stops.
   */
  deviceCredentials?: { folder: string };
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
   * person this computer keeps (the command line, `pnpm dev`, a server's own).
   */
  personFile?: string;
  /**
   * Whose documents the system's search holds (0402; 0479: each person's own, their documents given as theirs).
   * Default: the hub's person's (`people`).
   */
  systemSearch?: { owner: string };
  /** false: no new workspace is made here (0170: a server device holds what its person is in, or joins by a link). */
  create?: boolean;
  /** What this hub's devices are called in workspaces they join or copy (0170: a server device, not the computer's own name, which its server has). */
  deviceName?: string;
  /**
   * Your settings' workspace (0205): its folder, beside your identity (youDir). Kept by the hub of the computer you
   * run Kuraa on (the desktop app, `pnpm host`), only while it is its owner's (0047) and not a server's; off without.
   * On a server device (0384), `serverDevice`: kept for its person, joined from their computer or founded by their browser's key; its
   * page asks for them though it is not the hub's owner; nothing sealed is opened, and no workspaces are listed (0376).
   */
  you?: { dir: string; serverDevice?: NonNullable<YouKeeperOptions['serverDevice']>; readOnly?: boolean };
  /**
   * A server device's (0539): the server it is on, as its pairing words name it (its name, its key) and as it counts the server device's
   * person (its owner, an admin, or neither), for Settings › You › Your servers in their browser. Asked of the server
   * process by a server device's own (0795), so it may take a moment.
   */
  deviceServer?: () => DeviceServer | null | Promise<DeviceServer | null>;
  /**
   * A server device's (0649): the file where the list of your workspaces your computers or your browser last gave it is kept, so
   * it is still had after the server device stops and starts again: by their names and where each is, as its server saw them
   * when given (0467), beside the server device's own keys, never in your settings. Without it, kept in memory alone.
   */
  serverDeviceListed?: string;
  log?: (m: string) => void;
}

/** The server a server device is on (0539), as its person's page is told it. */
export interface DeviceServer {
  name: string;
  /** Its key (0099), as hex: as your servers are kept by it in your settings. */
  key: string;
  /** What it counts the server device's person as (0451): none where it counts them neither its owner nor an admin. */
  role: 'owner' | 'admin' | null;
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
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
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
  /** The workspaces it holds, as the hub keeps them: a server's own mark (removedAt) kept with each, saved by save(). */
  entries(): Entry[];
  list(): HubWorkspace[];
  /** A workspace's connection to the others, while it is open. */
  peersOf(id: string): Peers | null;
  /** Still opening (a server's start opens them a few at a time). */
  opening(id: string): boolean;
  /** Listed as opening from now until `until` settles: waiting its turn to open (open() then takes its place). */
  waiting(id: string, until: Promise<void>): void;
  /** One of its list opened, as the hub opens any: settled once it is open, or could not (error() says why). */
  open(e: Entry): Promise<void>;
  /** Why a workspace of its list could not open, where it could not. */
  error(id: string): string | undefined;
  /** Put on its list (a join cut short, its copy taken up): saved by save(). */
  add(e: Entry): void;
  /** Off the list, its host stopped; its folder left (the server's to take away). */
  remove(id: string): Promise<void>;
  save(): Promise<void>;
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
  /** The hub closing: what it does while it runs stopped. */
  stop(): void;
}

/** A workspace as the hub keeps it. */
/**
 * A link for a workspace this hub holds a copy of, a claim of ownership of it (0688, 0753): the page asks whether that
 * copy joins it (the join asked again, `goOn`), by the copy's name and, where its notice is here, the claim.
 */
export class FoundedAgainHere extends HttpError {
  /** `link`: the invite link, where it was fetched by a code's words (spent once fetched): asked again with it, not them. */
  constructor(readonly foundedAgain: string, readonly link?: string, readonly claim?: ClaimShown | null) {
    super(409, `This link is for a claim of ownership of ${foundedAgain}: your copy here can join it`);
  }
}

export interface Entry {
  id: string;
  name: string;
  dir: string;
  added: string;
  /** A server's (0121): when it found its owner had taken it out; its copy kept a while (keepRemovedMs), then deleted. */
  removedAt?: string;
  /** Its git folder, kept beside its folder (0700), as it last opened: a folder chosen by Find it… is told by it, and a folder gone puts it away. */
  repository?: string;
  /** A bookmark of its folder (0700 step 3: the platform's `bookmarks`, on a Mac), by which a folder moved or renamed on its disk is found again. */
  bookmark?: string;
}

/** Comments sent back from imports (0415, step 3): so long after a commit (a burst of them once), after a workspace
 * opens, and after the document they go to was open. */
/** Why nothing is added or opened while a hub closes (0613 M7). */
const CLOSING = 'Kuraa is closing: try again once it has started again';
/** Why a listed workspace is not open, where its folder is not where the list has it (0151; 0700 step 3: asked after). */
const GONE = 'Its folder is gone';
/** A page published from a sealed workspace, asked of its server (0757): made by a reader's server device, while one runs. */
const SEALED_PAGE = 'This page is shown while someone who reads it is signed in to this server. Try again later.';
/** How long the other workspaces wait, at most, for the one shown last to open first (openShownFirst). */
const SHOWN_FIRST_MS = 3000;

/** The folders the hubs of this process have open, each by the hub that last opened it (0479: one hub to a folder). */
const heldFolders = new Map<string, Hub>();
/** A folder as one, however it was named. */
function folderKey(dir: string): string {
  try {
    return realpathSync(dir);
  } catch {
    return resolve(dir);
  }
}

/** Whether a repository is a workspace shared between devices: it has a workspace id and secret (peers/identity.ts). */
export async function shared(dir: string): Promise<boolean> {
  const git = repositoryAt(dir);
  const has = async (key: string) => (await git.setting(key)) !== null;
  return (await has('kuraa.workspace')) && (await has('kuraa.secret'));
}

/** A workspace as the API shows it. */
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

export interface HubWorkspace {
  id: string;
  name: string;
  /** Its folder. */
  path: string;
  /** It syncs with other devices. */
  peers: boolean;
  /** Why it is not open, if it is not. */
  error?: string;
  /** It is not open as a newer Kuraa wrote this device's data, or its own (0644): this one is to be updated. */
  newer?: true;
  /** It is not open as its folder is gone (0700 step 3): the app asks where it went (Find it…). */
  gone?: true;
  /** It is still opening (the hub answers meanwhile, 0103): what is asked of it waits. */
  opening?: boolean;
  /** The cloud storage service keeping its folder ("iCloud Drive"), if one does (0103). */
  cloud?: string;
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

/** What GET /hub/api/workspaces answers. */
/** A workspace as told to whoever asks (Hub.shown): its folder only to the owner (0047, 0243), as the rest of this computer's folders are. */
export type ShownWorkspace = Omit<HubWorkspace, 'path'> & { path?: string };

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

/** Why the owner's features are off on a hub listening on the network, in plain words. */
export const OWNER_OFF = 'This host is open to other computers on the network, so Preferences, opening folders and your identity are not available from the app. Start it without --host (listening only on this computer) to use them.';

/** Why they are off for someone signed in to a server (0170): the server, its settings and its folders are its owner's. */
/** Said where an empty access code is given (--token '', or KURAA_TOKEN= left empty in a service's file). */
export const EMPTY_TOKEN = 'The access code (--token, or KURAA_TOKEN) is empty, which would let anyone in: give one, or none for one made at random.';
export const SERVER_DEVICE_OWNER_OFF = 'You are signed in to a server: its settings and folders are for whoever runs it, and your identity is managed on your own computer.';

/** An id and folder name from a name: lowercase letters, digits and hyphens. */
export function slugOf(name: string): string {
  const slug = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  // A folder Windows could not make (con, nul, …) gets a word more.
  return !slug ? 'workspace' : reservedName(slug) ? `${slug}-workspace` : slug;
}

export class Hub {
  private entries: Entry[] = [];
  private readonly hosts = new OpenHosts<KeptHost>().telling((change) => void this.here.tell(change));
  /**
   * The person's workspaces on this device (0629): the list and the hosts open, for what works across them, in the core
   * (moves, imports, the others' export styles) and in person parts (`kuraa.workspaces`).
   */
  readonly here = new WorkspacesHere({
    entries: () => this.entries,
    host: (id) => this.hosts.get(id)?.host,
    opening: (id) => !!this.openingWait(id),
    log: (m) => this.log(m),
  });
  /** Moves and imports between the workspaces here (0393, 0415). */
  readonly across = new Across(this.here, (m) => this.log(m));
  /** Your settings' workspace (0205), where this hub keeps it; on no list, at no address. */
  private you: YouKeeper | null = null;
  /** The workspaces you are in, listed in your settings for your other computers (0376), where this hub keeps them. */
  private yours: YourWorkspaces | null = null;
  /** The servers paired with you (0442), listed in your settings, where this hub keeps them. */
  private servers: YourServers | null = null;
  /** Your settings key, from one computer of yours to another (0454). */
  private settingsKeys: SettingsKeys | null = null;
  private yoursTimer: ReturnType<typeof setInterval> | undefined;
  /** The server keeping your identity kept among your servers and handed your workspaces (0697), hourly. */
  private accountTimer: ReturnType<typeof setInterval> | undefined;
  private readonly accountServer: AccountServer;
  private readonly givenLinks: GivenLinks;
  private readonly errors = new Map<string, string>();
  /** Those not open as a newer Kuraa wrote what they need (0644), by id. */
  private readonly newer = new Set<string>();
  /**
   * What a newer Kuraa wrote in `~/.kuraa` that this one does not know (0644: its format.json): where it is, nothing
   * of it is opened, nor your identity's routes answered, until this Kuraa is updated. Your settings found newer too.
   */
  private newerData: NewerData | null = null;
  private youNewer = false;
  /** Workspaces opening, by id: what is asked of one waits for it (0103). */
  private readonly opening = new Map<string, Promise<void>>();
  /** The cloud storage service keeping each workspace's folder, by id, where one does (0103). */
  private readonly clouds = new Map<string, string>();
  private server: Server | null = null;
  readonly token: string;
  private rootDir: string;
  private readonly registry: string;
  /** Where the git folders of the workspaces this hub makes are kept, on the computer's own disk (0700). */
  private readonly repositories: string;
  /** Closing: no WebSocket handed on from now on, nor a workspace added or opened (0613 M7). */
  private closing = false;
  /** Says stop to the joins and copies under way as the hub closes (0613 M7). */
  private readonly stopping = new AbortController();
  /** Joins and copies under way (join, copyHere): stopped and waited for as the hub closes, so none opens a host after (0613 M7). */
  private readonly underWay = new Set<Promise<unknown>>();
  /** Its person's folder, on a device several people use (0402): their devices let go of as it stops. */
  private readonly personDir: string | null;
  /** Whose hub this is (HubOptions.personFile), and their keys (person.ts), never a default's (0479). */
  readonly personFile: string;
  /** Stops the holder's carries (0754) running in acts on this hub's person, as it closes. */
  private holderCarries: (() => void) | null = null;
  private readonly keys: PersonKeys;
  /** Adding and removing, one at a time. */
  private readonly serial = serialQueue();
  /** Joins under way, by the id the app gave to ask how each is going. */
  private readonly joins = new Map<string, JoinStatus>();
  address: AddressInfo | null = null;
  /** Who may talk to it from a web page (origins.ts): its workspaces' hosts let in the same. */
  private readonly gate: RequestGate;
  /** Where its renders' programs run, where they run in the app's render page (0300). */
  readonly renderPage: RenderPage | null;
  /**
   * Where pairing words' OPAQUE steps run (0171): in the render page for a host with no WebAssembly (an iPhone's, where
   * @serenity-kit/opaque cannot run); here otherwise.
   */
  private get opaque(): OpaqueRunner | undefined {
    const page = this.renderPage;
    return page && typeof WebAssembly === 'undefined' ? (step, input) => page.opaque(step, input) : undefined;
  }

  constructor(readonly o: HubOptions) {
    if (o.root && o.folder) throw new Error('A hub needs a folder of workspaces (root) or one folder (folder), not both');
    if (!o.root && !o.folder && !o.settings && !o.defaultRoot) throw new Error('A hub needs a folder of workspaces (root) or one folder (folder)');
    this.rootDir = this.rootFor();
    this.registry = o.registry ?? join(this.rootDir, '.kuraa-workspaces.json');
    this.personFile = o.personFile ?? personFile();
    this.repositories = o.repositories ?? defaultRepositories(this.personFile);
    this.keys = new PersonKeys(this.personFile);
    // One of the device's own people (0402, 0479): their identity's key and credentials named by their folder in the key store.
    if (o.people) personHere(this.personFile, keyStorePrefix(o.people.folder), (m) => this.log(m));
    this.personDir = o.people ? dirname(this.personFile) : null;
    // An empty access code is what git sends with no password (kuraa:), and what a room could send: anyone would be let in.
    if (o.token !== undefined && !o.token.trim()) throw new Error(EMPTY_TOKEN);
    this.token = o.token ?? randomBytes(18).toString('base64url');
    this.gate = gateFor(o.host ?? '127.0.0.1', o.allowOrigins);
    this.renderPage = o.renderPage ? new RenderPage({ allowed: (t) => sameToken(t, this.token), log: (m) => this.log(m), served: () => renderPagePrograms(this.components.renderPages) }) : null;
    this.budget = o.budget ?? new DeviceBudget();
    this.memory = o.memory ?? new DeviceMemory();
    // Memory looked at by the host itself where no app says it is short (0401).
    if (looksItself()) this.stopMemoryWatch = watchAvailable(this.memory);
    this.platform = o.platform ?? NO_PLATFORM;
    this.yourWorkspaces = new HubYours({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, joiningWorkspaces: this.joiningWorkspaces, signal: this.stopping.signal,
      entries: () => this.entries, you: () => this.you, yours: () => this.yours, peerOptions: () => this.peerOptions(), joinName: () => this.joinName(), apart: () => this.apartFor(),
      opened: () => this.opened(), mayAdd: () => this.mayAdd(), sourceOf: (e) => this.sourceOf(e), copyHere: (w, name, copy) => this.copyHere(w, name, copy),
      copyFromDevices: (...a) => this.copyFromDevices(...a), log: (m) => this.log(m),
    });
    // Your devices' X-Wing keys named in any act, while your identity's key is held for it (0755).
    this.stopNamingXwings = whileIdentityHeld(async (p) => void (await this.person.nameXwings(p)));
    this.passing = new HubPass({
      o, token: this.token, gate: this.gate, renderPage: this.renderPage, hosts: this.hosts, errors: this.errors,
      entries: () => this.entries, openingWait: (id) => this.openingWait(id), closing: () => this.closing,
      early: (id) => this.early.get(id), shown: (id) => this.noteShown(id),
    });
    this.person = new HubPerson({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, you: () => this.you, settingsKeys: () => this.settingsKeys, servers: () => this.servers,
      peerOptions: () => this.peerOptions(), opaque: () => this.opaque, deviceName: () => this.deviceName(), rootFollowsPerson: () => this.rootFollowsPerson(), log: (m) => this.log(m),
      accountServer: () => void this.accountServer.run(),
      keptBy: async (workspace) => {
        const s = await this.servers?.accountServer().catch(() => null);
        return s?.kept?.includes(workspace) ? s.name : null;
      },
    });
    this.accountServer = new AccountServer({
      personFile: this.personFile,
      servers: () => (this.closing ? null : this.servers),
      personId: async () => (await this.keys.readPerson())?.id ?? null,
      workspaces: (me) => this.workspacesHeld(me),
      give: (serverKey, entry) => this.giveToServer(serverKey, entry),
      // The workspaces the server keeping your identity gives you (0698): asked as this device, joined as by a link.
      given: async (account, serverKey, o) => (await givenFrom(account.server, serverKey, account.email, await this.keys.signingKey(), o)) as { given: GivenToYou[]; sets: SetForYou | null; digest: string } | null,
      setsChanged: () => this.setsChanged(),
      saving: () => this.savingNow(),
      held: async (workspace) => !!(await this.heldWorkspace(workspace)),
      join: async (link) => void (await this.join(link)),
      log: (m) => this.log(m),
    });
    // The workspaces a server of yours gives its accounts' people (0698): links made here, as an admin of each.
    this.givenLinks = new GivenLinks({
      servers: () => (this.closing ? null : this.servers),
      makeLinks: (workspace, n) => this.givenLinksFor(workspace, n),
      held: async (workspace) => !!(await this.heldWorkspace(workspace)),
      saving: () => this.savingNow(),
      revoke: async (workspace, ids) => {
        const e = await this.heldWorkspace(workspace);
        const peers = e && this.hosts.get(e.id)?.host.peers;
        for (const id of peers ? ids : []) await peers!.revokeLink(id).catch(() => undefined);
      },
      log: (m) => this.log(m),
    });
    this.components = new HubComponents({
      o, serial: this.serial, mayOwn: () => this.mayOwn(), runsHere: (id) => this.device.runsHere(id), reconfigure: () => this.reconfigure(), settingsView: () => this.settingsView(), log: (m) => this.log(m),
    });
    this.device = new DeviceSettings({
      o, serial: this.serial, hosts: this.hosts, you: () => this.you, budget: this.budget, reconfigure: () => this.reconfigure(), log: (m) => this.log(m),
    });
    // The person's credentials in the system's key store (0391, step 4), where the app offers one: never a server's.
    const keyStore = o.server ? null : this.platform.get('keyStore');
    if (keyStore) useKeyStore(keyStore, (m) => this.log(m), this.platform.serves('keyStore', '1.3'));
    // Under a device's app, the identity's key is kept in its key store, or nowhere (0454); a host with no app, in its file.
    if (!o.server) identityUnderApp(!!o.platform);
    this.services = new DeviceServices({
      o, platform: this.platform, budget: this.budget, registry: this.registry, hosts: this.hosts,
      list: () => this.list(), runsHere: (id) => this.device.runsHere(id), you: () => this.you, closing: () => this.closing, log: (m) => this.log(m),
    });
    this.notices = this.services.notices;
    this.budget.setChoices(this.saveChoices());
    // Said in the log as it changes: what the host does on its own is paced by it.
    this.budget.onBudget((b) => {
      const saving = [b.battery === 'save' ? 'battery' : null, b.data === 'save' ? 'data' : null].filter(Boolean).join(' and ');
      this.log(`this device saves ${saving || 'nothing'} now${b.online ? '' : ', and is offline'}`);
      // The questions kept open to your servers (0698): let go of while saving; asked again once it no longer does.
      if (this.o.server || this.closing) return;
      if (saving) {
        this.accountServer.stop(true);
        this.givenLinks.stop(true);
      } else if (b.online) {
        void this.accountServer.run();
        void this.givenLinks.topUp();
      }
    });
  }

  /** What the device saves (0389): the app's facts and this device's choices, given to every workspace's host. */
  readonly budget: DeviceBudget;
  /** What the device says of its memory (0401), given to every workspace's host; and the hub's own look, stopped. */
  readonly memory: DeviceMemory;
  private stopMemoryWatch: (() => void) | null = null;

  /** What the device's app offers the host of the platform (0391): nothing where there is no app. */
  readonly platform: Platform;

  /** Your workspaces as it holds and offers them (hub-yours.ts), and a server device's asks for them. */
  private readonly yourWorkspaces: HubYours;

  /** What it hands its workspaces' hosts (hub-pass.ts): requests and WebSockets, in this process. */
  private readonly passing: HubPass;

  /** Its person across their workspaces (hub-person.ts): PersonScope, their identity named, their keys. */
  private readonly person: HubPerson;

  /** The components it has (hub-components.ts): what runs code here, adding and taking them out, those an author is making. */
  private readonly components: HubComponents;

  /** The device's own settings (hub-device-settings.ts): its name, what it saves, its features and slots. */
  private readonly device: DeviceSettings;

  /** The device's own services (hub-device-services.ts): notices, sync trouble, the system's search, waking by push. */
  private readonly services: DeviceServices;

  /**
   * What the person may want to hear of while Kuraa is not in front (0391), told to the features listening (0628: the
   * System notifications component), which decide what becomes a notification.
   */
  readonly notices: Notices;

  /** A notice of no workspace's (0391: an update ready, said by the app): told to the notices' listeners, which check it. */
  notice(n: unknown): void {
    this.services.notice(n);
  }

  /** The hub's folder: the one folder, or where new workspaces go (--workspaces, else the setting, else the default). */
  get root(): string {
    return this.rootDir;
  }

  /** Where new workspaces go by default: as given, or as it is now where it follows its person's name (0402). */
  private defaultRoot(): string {
    const d = this.o.defaultRoot;
    return (typeof d === 'function' ? d() : d) ?? defaultWorkspacesFolder();
  }

  private rootFor(): string {
    const o = this.o;
    return resolve(o.folder?.dir ?? o.root ?? o.settings?.current.workspaces ?? this.defaultRoot());
  }

  /**
   * Whoever has the access code is the owner, with Preferences, opening any
   * folder, your identity and the online copy, while the hub listens only on this
   * computer (decision 0047). On the network, not.
   */
  get owner(): boolean {
    if (this.o.owner === false) return false;
    return isLoopback(this.o.host ?? '127.0.0.1');
  }

  /** Why the owner's features are off, where they are. */
  private get ownerOff(): string {
    return this.o.owner === false ? SERVER_DEVICE_OWNER_OFF : OWNER_OFF;
  }

  private mayOwn(): void {
    if (!this.owner) throw new HttpError(403, this.ownerOff);
  }

  /** Your workspaces' list (0376): the owner's; on a server device, its person's page's (0467), which asks your computers for it. */
  private mayYours(): void {
    if (!this.o.you?.serverDevice) this.mayOwn();
  }

  /** What only a server device answers, to its person's pages (0583): nowhere else. */
  private mayServerDevice(): void {
    if (!this.o.you?.serverDevice) throw new HttpError(404, 'Only a browser signed in to a server opens your settings itself: here they are open already');
  }

  /** People may add workspaces: not to a hub of one folder. */
  get canAdd(): boolean {
    return !this.o.folder;
  }

  private mayAdd(): void {
    if (!this.canAdd) throw new HttpError(403, 'This host holds one workspace: others cannot be added to it');
    this.notClosing();
  }

  /** Nothing added, joined or copied while the hub closes (0613 M7): its host would be opened after the others closed. */
  private notClosing(): void {
    if (this.closing) throw new HttpError(503, CLOSING);
  }

  /**
   * Whether work someone started is under way in this hub (0710): a run or a render in any workspace's host, or a join or
   * copy. A server device (a server made someone's device) runs on while there is, after its last page closed: at most a day.
   */
  workUnderWay(): boolean {
    return this.underWay.size > 0 || [...this.hosts.values()].some((h) => h.host.workUnderWay());
  }

  /** A join or copy, kept among those under way until it is over (0613 M7). */
  private keptUnderWay<T>(p: Promise<T>): Promise<T> {
    this.underWay.add(p);
    void p.then(() => this.underWay.delete(p), () => this.underWay.delete(p));
    return p;
  }

  private log(m: string): void {
    this.o.log?.(m);
  }

  /** Your settings not opened: said; written by a newer Kuraa (0644), said in the list too, and its update looked for. */
  private youFailed(e: Error): void {
    this.log(`your settings: ${e.message}`);
    if (!isNewerData(e)) return;
    this.youNewer = true;
    heardNewerData();
  }

  /**
   * `~/.kuraa` checked before anything in it is read (0644): where a newer Kuraa wrote what this one does not know, it
   * is said once and nothing of it is opened; otherwise what this Kuraa may write there is said there first. Not where
   * this hub only reads your settings (pnpm dev beside the app, 0582): it writes nothing of yours.
   */
  private async checkDataFormat(): Promise<void> {
    const dir = kuraaHome();
    const unknown = await unknownDataFormat(dir);
    if (unknown.length) {
      this.newerData = new NewerData();
      this.log(`~/.kuraa was last used by a newer Kuraa (it needs ${unknown.join(', ')}): nothing of it is opened until this one is updated`);
      heardNewerData();
      return;
    }
    if (this.o.you?.readOnly) return;
    await markDataFormat(dir).catch((e: Error) => this.log(`~/.kuraa: what this Kuraa writes there not said: ${e.message}`));
  }

  /** A newer Kuraa's data here (0644), where it is: your identity's routes refuse with it. */
  newerDataHere(): NewerData | null {
    return this.newerData;
  }

  async start(): Promise<AddressInfo> {
    // Headless (0099): a server serves no app, until people sign in to one somehow.
    if (this.o.server && this.o.staticDir) throw new Error('A server serves no app: it is headless for now');
    this.o.server?.attach(this.forServer);
    // The person's folder (`~/.kuraa`: their keys, settings and servers' data) opened by them alone (0579), however it was
    // made: a copy of it holds what opens their settings. Not a folder development names (`KURAA_PERSON`, the tests').
    if (!process.env.KURAA_PERSON) await keepToOwner(kuraaHome()).catch((e: Error) => this.log(`~/.kuraa: not made private: ${e.message}`));
    await this.checkDataFormat();
    // What carries this person's Kuraa on the device to how this version has it (0754), before any workspace opens.
    if (!this.newerData) await carryDevice({ person: dirname(this.personFile), root: this.root, log: (m) => this.log(m), server: !!this.o.server });
    // And what is carried in the next act on your identity, where this device holds it, while its key is held for it.
    this.holderCarries ??= whileIdentityHeld(async (p) => {
      if (p.id === (await this.keys.readPerson().catch(() => null))?.id) await carryHolder({ person: p, log: (m) => this.log(m), server: !!this.o.server });
    });
    // The environments loaded, so that a setting naming one no longer there is passed over.
    if (this.o.settings || this.renderPage) await this.components.loadComponents();
    if (this.o.folder) {
      const name = basename(this.root);
      this.entries = [{ id: slugOf(name), name, dir: this.root, added: new Date().toISOString() }];
      await this.open(this.entries[0]!, this.o.folder.init);
      // The one folder it was started for: if it cannot open, there is nothing to serve.
      const why = this.errors.get(this.entries[0]!.id);
      if (why) throw new Error(why);
    } else {
      await mkdir(this.root, { recursive: true });
      this.entries = await this.readRegistry();
      // Each workspace opens on its own (a host, git, perhaps the peer network): all at once, and the hub
      // answers meanwhile (0103), so one slow to open keeps no one from the others. A server's part opens its own
      // (0099: a few at a time, after putting right what a stop left), and the hub answers meanwhile too.
      if (this.o.server) await this.o.server.start();
      else this.openShownFirst(await this.readShown());
    }
    this.services.startWake();
    // Your settings' workspace (0205): opened beside the others, on its own, where this hub keeps it.
    const serverDeviceYou = this.o.you?.serverDevice;
    if (this.o.you && serverDeviceYou && !this.o.server) {
      // A server device's (0384): your settings alone. Nothing sealed for your computers is opened here, your identity is not
      // here to name, and the workspaces you are in are listed by your computers (0376), not by a server device: it asks them,
      // as you confirm in your browser (0467).
      this.you = new YouKeeper({
        // What a page changes in them signed by this server device's own key, a device of yours (0702).
        dir: this.o.you.dir, keys: this.keys, peers: () => this.peerOptions(), types: this.o.hosts?.types ?? [], serverDevice: { ...serverDeviceYou, signing: async () => this.peerOptions().signing ?? (await this.keys.signingKey()) },
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        changed: () => {
          for (const h of this.hosts.values()) {
            h.host.changes?.youChanged();
            // Your backups are kept there (0422): each workspace reads its own again.
            h.host.backups?.youChanged();
          }
          // The features' parts for you, each told of its own settings (0417 §4): the first host's, as they share them.
          [...this.hosts.values()][0]?.host.yourSettingsChanged?.();
        },
      });
      // Not where a newer Kuraa wrote this device's data (0644): nothing of it opened.
      if (!this.newerData) void this.you.start().catch((e: Error) => this.youFailed(e));
    } else if (this.o.you && this.owner && !this.o.server) {
      this.you = new YouKeeper({
        // A server device of yours asking for your workspaces (0467): answered by this computer, which can open their list.
        dir: this.o.you.dir, keys: this.keys, peers: () => ({ ...this.peerOptions(), yoursAnswer: (asker, ask) => this.yourWorkspaces.answerServerDevice(asker, ask) }), types: this.o.hosts?.types ?? [],
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        // pnpm dev's (0582): only read, as the desktop app keeps it.
        ...(this.o.you.readOnly ? { readOnly: true } : {}),
        // What it writes signed by this computer, and taken only where a key of yours said it (0661, 0673).
        said: { signing: () => this.keys.signingKey(), mine: () => this.person.yourKeysNow(), cut: () => this.person.yourKeysCut(), person: this.personFile },
        // Every page of every workspace told at once, for it to ask again (0204's feed).
        changed: () => {
          for (const h of this.hosts.values()) {
            h.host.changes?.youChanged();
            // Your backups are kept there (0422): each workspace reads its own again.
            h.host.backups?.youChanged();
          }
          // The features' parts for you, each told of its own settings (0417 §4): the first host's, as they share them.
          [...this.hosts.values()][0]?.host.yourSettingsChanged?.();
          // Only read here (0582): what follows changes things, which the process keeping your settings does.
          if (!this.you?.host) return;
          // A lost identity's place taken on this device (0752): what is yours carried over from it, once.
          void this.person.carryOver();
          // The credentials you share among your computers (0206), taken in as they change: here, or from another.
          for (const h of this.hosts.values()) void takeShared(h.host).catch((e: Error) => this.log(`your shared credentials: ${e.message}`));
          // Your name, changed here or on another computer of yours: your identity's too (0292).
          this.person.nameIdentity();
          // Opened, or changed: it says again what this computer holds, where it does not (0376); a workspace made before
          // then, open before your settings were, syncing first (0588).
          void this.syncAllMadeBefore().then(() => this.yours?.note());
          // Your settings key (0454): taken where another computer of yours made it anew, sealed to any of yours lacking it.
          void this.settingsKeys?.sync();
          // What is in it from before 0661 and 0673 signed again by this computer, as it is; what it took kept (0673).
          void this.you.signAgain().catch((e: Error) => this.log(`your settings: what is sealed in them not signed again: ${e.message}`));
        },
      });
      const you = this.you;
      this.settingsKeys = new SettingsKeys({
        store: () => (you.host ? you : null),
        signing: () => this.keys.signingKey(),
        mine: () => this.person.yourKeysNow(),
        stated: () => this.person.yourBoxesNow(),
        xwings: () => this.person.yourXwingsNow(),
        cut: () => this.person.yourKeysCut(),
        // Your backup key's X-Wing half (0806), as kept beside your identity for the backup key its log names now.
        backup: async () => {
          const p = await this.keys.readPerson();
          return (p && (await backupXwingHere(p.id, backupNamed(p.events), this.personFile))?.xwing) ?? null;
        },
        person: this.personFile,
        // The key changed here: what this computer opens, sealed again with it.
        changed: async () => {
          await Promise.all([...this.hosts.values()].map((h) => takeShared(h.host).catch((e: Error) => this.log(`your shared credentials: ${e.message}`))));
          await this.yours?.note();
          await this.servers?.reseal().catch((e: Error) => this.log(`your servers: ${e.message}`));
        },
        log: (m) => this.log(m),
      });
      this.yours = new YourWorkspaces({
        // Read where another process keeps your settings (0582): offered here, but noted by that one alone.
        store: () => (you.readable ? you : null),
        person: () => personOf(this.peerOptions(), this.keys),
        keys: this.keys,
        // Sealed with the key your store says, never one of this computer's own while it waits for it (0660).
        sealKey: async () => (await this.settingsKeys?.sealKeyNow()) ?? null,
        held: () => this.yourWorkspaces.heldHere(),
        // A kind of backup of a feature you turned off (Settings › Components) is not copied from.
        backupOn: async () => {
          const chosen = (await this.yoursSet().catch(() => null))?.personFeatures ?? {};
          return (kind: string) => chosen[kind.split('.')[0]!] !== false;
        },
        heldIds: () => this.yourWorkspaces.heldWorkspaceIds(),
        computers: () => this.person.yourComputers(),
        deleted: (id) => this.deletedElsewhere(id),
        log: (m) => this.log(m),
      });
      this.servers = new YourServers({
        store: () => (you.host ? you : null),
        person: () => personOf(this.peerOptions(), this.keys),
        keys: this.keys,
        sealKey: async () => (await this.settingsKeys?.sealKeyNow()) ?? null,
        // Where your identity is kept on another device, this one asks as itself, vouched for (0473 W1).
        device: async () => {
          const vouched = await this.keys.vouchedHere();
          return vouched && { key: await this.keys.signingKey(), vouched };
        },
        redeem: (typed) => redeemed({ bootstrap: this.peerOptions().bootstrap, opaque: this.opaque }, typed, 'server'),
        // Your settings' store, for a server made your device to take (0702, 0384): never what is sealed.
        youSource: async () => forServerDevice(await this.you?.source().catch(() => null)),
        bootstrap: () => this.peerOptions().bootstrap,
        log: (m) => this.log(m),
      });
      // A new secret, a new name, you taken out: said within minutes, without waiting for anything else to change.
      this.yoursTimer = setInterval(() => void this.yours?.note(), 5 * 60_000);
      this.yoursTimer.unref?.();
      // The server keeping your identity (0697): a minute after your settings open, its workspaces open by then; hourly after.
      if (!this.o.server) {
        this.accountTimer = setInterval(() => {
          void this.accountServer.run();
          void this.givenLinks.topUp();
        }, 60 * 60_000);
        this.accountTimer.unref?.();
      }
      if (!this.newerData) {
        void this.you.start().then(() => {
          this.person.nameIdentity();
          // The server keeping your identity (0697), once your workspaces have had a minute to open and sync.
          if (!this.o.server) {
            setTimeout(() => {
              void this.accountServer.run();
              void this.givenLinks.topUp();
            }, 60_000).unref?.();
          }
        }).catch((e: Error) => this.youFailed(e));
      }
    }
    this.server = createServer((req, res) => void this.handle(req, res).catch((err: Error) => {
      if (!res.headersSent) send(res, err instanceof HttpError ? err.status : 500, errorBody(err));
    }));
    this.server.on('upgrade', (req, socket, head) => this.passing.upgrade(req, socket as import('node:net').Socket, head));
    await new Promise<void>((resolveListen, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(this.o.port ?? 0, this.o.host ?? '127.0.0.1', () => resolveListen());
    });
    this.address = this.server.address() as AddressInfo;
    this.log(`hub serving ${this.entries.length} workspace${this.entries.length === 1 ? '' : 's'} from ${this.root} on http://${this.address.address}:${this.address.port}`);
    // What it put away itself (0545), deleted once kept thirty days.
    void sweepKept(keptFolderOf(this.registry), { log: (m) => this.log(m) });
    return this.address;
  }

  /**
   * The list of workspaces. None yet only if there is no list: a list that cannot
   * be read is never taken for an empty one (and then written over). One that is
   * not valid is set aside, beside it, and the hub starts with none.
   */
  private async readRegistry(): Promise<Entry[]> {
    let text: string;
    try {
      text = await readFile(this.registry, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw new Error(`Could not read the list of workspaces (${this.registry}): ${(e as Error).message}`, { cause: e });
    }
    try {
      const list = JSON.parse(text) as Entry[];
      if (!Array.isArray(list)) throw new Error('not a list');
      return list.map(({ id, name, dir, added, removedAt, repository, bookmark }) => ({
        id, name, dir, added,
        ...(typeof removedAt === 'string' ? { removedAt } : {}),
        ...(typeof repository === 'string' ? { repository } : {}),
        ...(typeof bookmark === 'string' ? { bookmark } : {}),
      }));
    } catch (e) {
      const aside = `${this.registry}.unreadable-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      await renameOver(this.registry, aside);
      this.log(`the list of workspaces could not be read (${(e as Error).message}): kept as ${aside}, starting with none`);
      return [];
    }
  }

  /** Once every workspace that was opening has opened (or could not). */
  async opened(): Promise<void> {
    while (this.opening.size) await Promise.all(this.opening.values());
  }

  /** Write and commit every workspace's open edits now (each on its own: one failing stops none of the others). */
  async saveAll(): Promise<void> {
    await Promise.all([...this.hosts.entries()].map(async ([id, h]) => {
      try {
        await h.host.serial(() => h.host.commitAll());
      } catch (e) {
        this.log(`[${id}] could not save everything: ${(e as Error).message}`);
      }
    }));
  }

  /**
   * The app going to the background (a phone's, 0221's step 8): every workspace's open edits written and committed,
   * then each workspace's devices let go of and its DHT node suspended (PeerNode.suspend), as the system is about to
   * stop the process. Each on its own, as saveAll.
   */
  async suspend(): Promise<void> {
    this.away = true;
    const suspending = (async () => {
      await this.saveAll();
      // Back meanwhile (saving takes a second or two on a phone): its devices kept.
      if (!this.away) return;
      await Promise.all([...this.hosts.entries()].map(async ([id, h]) => {
        try {
          await h.host.peers?.node.suspend();
        } catch (e) {
          this.log(`[${id}] could not let its devices go: ${(e as Error).message}`);
        }
      }));
    })();
    this.suspending = suspending;
    await suspending;
  }

  /** Whether the app is away (suspend, and not since back: resume). */
  private away = false;
  /** The last suspend, which coming back waits for: else one that ends after it would leave the devices let go of. */
  private suspending: Promise<void> = Promise.resolve();

  /** Back from the background: each workspace's devices reached again (PeerNode.resume), once a suspend under way is done. */
  async resume(): Promise<void> {
    this.away = false;
    await this.suspending.catch(() => undefined);
    // Away again meanwhile: left to that suspend.
    if (this.away) return;
    await Promise.all([...this.hosts.entries()].map(async ([id, h]) => {
      try {
        await h.host.peers?.node.resume();
      } catch (e) {
        this.log(`[${id}] could not reach its devices again: ${(e as Error).message}`);
      }
    }));
  }

  /**
   * A round in the background (a phone woken by the system to sync, 0327): every workspace's devices reached again, as
   * coming back does, and waited on until each workspace has taken its devices' work and they its (PeerNode.settle),
   * or `within` ms have gone. Going away again is the caller's (suspend), unless the app has come back meanwhile.
   */
  async round(within: number): Promise<{ workspaces: number; met: number; settled: number; ms: number; metMs: number | null; busyMs: number }> {
    const started = Date.now();
    const deadline = started + within;
    // Those still opening (an app started by the system for the round) too.
    await this.opened();
    await this.resume();
    const nodes = [...this.hosts.values()].flatMap((h) => (h.host.peers ? [h.host.peers.node] : []));
    const each = await Promise.all(nodes.map((n) => n.settle(deadline).catch(() => ({ met: 0, settled: false, metMs: null, busyMs: 0 }))));
    const firsts = each.flatMap((e) => (e.metMs === null ? [] : [e.metMs]));
    return {
      workspaces: nodes.length,
      met: each.reduce((n, e) => n + e.met, 0),
      settled: each.filter((e) => e.settled).length,
      ms: Date.now() - started,
      // The first device let in, in any workspace; the longest any was busy.
      metMs: firsts.length ? Math.min(...firsts) : null,
      busyMs: Math.max(0, ...each.map((e) => e.busyMs)),
    };
  }

  /** The list's saves, one after another (see save). */
  private saving: Promise<void> = Promise.resolve();

  /**
   * Write the list. Saves come one after another, each writing the list as it is when its turn comes: one asked for
   * outside the list's turn (a workspace renamed, a server's sweep) never lands after a later one with what was then
   * older, leaving a workspace just added off the list once the hub starts again.
   */
  private save(): Promise<void> {
    if (this.o.folder) return Promise.resolve(); // one folder, no list
    const next = this.saving.then(() => this.saveNow());
    this.saving = next.catch(() => undefined);
    return next;
  }

  private async saveNow(): Promise<void> {
    await mkdir(dirname(this.registry), { recursive: true });
    // Its own temporary file, on the disk for sure before it takes the list's place, so the computer going off then
    // leaves the old list or the new (0099).
    await writeAtomic(this.registry, JSON.stringify(this.entries, null, 2));
  }

  /** Syncing: the settings (servers to find computers through), else `peers`. */
  private peerOptions(): PeerOptions {
    // A server has no person (0099), whatever this computer keeps.
    const server = this.o.server ? { person: null } : {};
    // Where this device can be woken (0400): read by each workspace's peers as they start, whenever that is. And an
    // identity one of them made, there being none (0066): told here as one made from a page is, for your settings (0205).
    const fromHub = { wake: () => this.services.wakeAt, personMade: () => void this.person.personChanged().catch((e: Error) => this.log(`your identity: ${e.message}`)) };
    if (!this.o.settings) return { ...this.o.peers, ...server, ...fromHub };
    const s = fromSettings(this.o.settings.current).peers;
    // This device's name, as its person gave it (0332): every workspace takes it as it opens.
    const named = this.o.settings.current.deviceName;
    return { ...this.o.peers, ...(s.bootstrap ? { bootstrap: s.bootstrap } : {}), ...(s.relays ? { relays: s.relays } : {}), ...(named ? { deviceName: named } : {}), ...server, ...fromHub };
  }

  /** What this hub's device is called in a workspace it joins or copies: as its person named it, else as a server device is (0170). */
  private joinName(): string | undefined {
    return this.o.settings?.current.deviceName ?? this.o.deviceName;
  }

  /** This device's name (0332), and whether its person gave it (hub-device-settings.ts). */
  deviceName(): Promise<{ name: string; chosen: boolean }> {
    return this.device.deviceName();
  }

  /** Name this device (0332), in every workspace open. */
  setDeviceName(given: string): Promise<{ name: string; chosen: boolean }> {
    return this.device.setDeviceName(given);
  }

  /** What this device saves (0389). */
  saveChoices(): SaveChoices {
    return this.device.saveChoices();
  }

  /** Change what this device saves (0389). */
  setSaveChoices(given: unknown): Promise<SaveChoices> {
    return this.device.setSaveChoices(given);
  }

  /** Past versions of large files on this device (0756), and how each workspace open stands. */
  pastVersions(): Promise<PastVersions> {
    return this.device.pastVersions();
  }

  setPastVersions(given: unknown): Promise<PastVersions> {
    return this.device.setPastVersions(given);
  }

  /** A workspace's versions fetched when opened let go of now (0769). */
  letGoOpened(given: unknown): Promise<PastVersions> {
    return this.device.letGoOpened(given);
  }

  /** What the workspaces here take on the disk (0742), for Settings › Host. */
  private readonly diskReader = new DiskUseReader({ root: () => this.root, entries: () => this.entries });
  diskUse(): Promise<DiskUse> {
    return this.diskReader.read();
  }

  /** How each person's and device's feature stands with no workspace open (0417 §10). */
  scopedFeatures(): FeatureStatus[] {
    return this.device.scopedFeatures();
  }

  /** The device's features as switched on or off here (0417 §10); null where the hub keeps no settings of its own. */
  deviceFeatures(): Record<string, boolean> | null {
    return this.device.deviceFeatures();
  }

  /** What the device chose for its slots here (0417 §7); null where the hub keeps no settings of its own. */
  deviceSlots(): Record<string, string> | null {
    return this.device.deviceSlots();
  }

  /** Choose what one of the device's slots takes here (0417 §7). */
  setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    return this.device.setDeviceSlot(slot, chosen);
  }

  /** Whether one of the device's features is on here. */
  deviceFeatureOn(id: string): boolean {
    return this.device.deviceFeatureOn(id);
  }

  /** Switch one of the device's features on or off here (0417 §10). */
  setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    return this.device.setDeviceFeature(id, on);
  }

  /** Every workspace's host options: `hosts`, with the settings applied where there are any. */
  private hostOptions(): Omit<HostOptions, 'dir' | 'token'> {
    // The git program beside libgit2 or not, as this hub's person set it (0283), for each repository it opens (0479).
    const program = this.o.settings ? { gitProgram: this.o.settings.current.gitProgram } : {};
    const base = { ...this.o.hosts, keys: this.keys, ...program, budget: this.budget, memory: this.memory, deviceFeatureOn: (id: string) => this.deviceFeatureOn(id), ...(this.renderPage ? { webAssembly: this.renderPage } : {}), ...(this.opaque ? { opaque: this.opaque } : {}) };
    if (!this.o.settings) return { ...base, run: base.run ? { engines: [], ...base.run } : undefined };
    const s = fromSettings(this.o.settings.current, { run: base.run, timings: base.timings, engines: this.components.loaded?.engines, environments: this.components.loaded?.environments });
    return { ...base, run: s.run, timings: s.timings };
  }

  /** A person added to a device (0402): their new workspaces go in a folder by their name, now that it is known. */
  private rootFollowsPerson(): void {
    if (!this.o.folder && typeof this.o.defaultRoot === 'function') {
      const root = this.rootFor();
      if (root !== this.rootDir) {
        this.rootDir = root;
        this.log(`new workspaces now go in ${root}`);
      }
    }
  }

  /** Workspaces answering what is read from disk while they open (hub-pass's EARLY), by id: until they have opened. */
  private readonly early = new Map<string, Host>();
  /** Where the hub keeps which workspace a page showed last, beside its list. */
  private get shownFile(): string {
    return join(dirname(this.registry), '.kuraa-shown-workspace');
  }
  /** The workspace a page showed last (its file list asked for), as written in shownFile. */
  private shownLast: string | null = null;

  private async readShown(): Promise<string | null> {
    this.shownLast = await readFile(this.shownFile, 'utf8').then((t) => t.trim() || null, () => null);
    return this.shownLast;
  }

  /** A page's own workspace, its file list asked for: kept, to be opened first the next time (openShownFirst). */
  private noteShown(id: string): void {
    if (id === this.shownLast || this.o.server) return;
    this.shownLast = id;
    void writeFile(this.shownFile, `${id}\n`).catch((e: Error) => this.log(`which workspace was shown could not be kept: ${e.message}`));
  }

  /**
   * Every workspace on the list opened as the hub starts: the one a page showed last first, the others once it has
   * opened (or SHOWN_FIRST_MS have gone, a slow one keeping none long). All at once they share the process's one thread
   * (a phone's, slow), each slower than alone, and the page waits for its own. Each is opening from now (openingWait).
   */
  private openShownFirst(shown: string | null): void {
    const first = shown ? this.entries.find((e) => e.id === shown) : undefined;
    if (!first || this.entries.length < 2) return void this.entries.map((e) => this.open(e));
    const firstOpen = this.open(first);
    const after = Promise.race([firstOpen, new Promise<void>((done) => setTimeout(done, SHOWN_FIRST_MS).unref?.())]);
    for (const e of this.entries) if (e !== first) void this.open(e, false, undefined, after);
  }

  /**
   * Start a workspace's host. A workspace that cannot open is listed with why.
   * `joined`: the node that just joined it, still connected, for its host to go on with. `after`: what it waits for
   * first (the workspace shown, opening before it).
   */
  private open(e: Entry, init = false, joined?: PeerNode, after?: Promise<void>): Promise<void> {
    const opening: Promise<void> = Promise.all([
      this.openNow(e, init, joined, after),
      // Whether a cloud service keeps its folder: known by the time it has opened.
      cloudService(e.dir).then((s) => void (s ? this.clouds.set(e.id, s) : this.clouds.delete(e.id))),
    ]).then(() => undefined).finally(() => {
      if (this.opening.get(e.id) === opening) this.opening.delete(e.id);
    });
    this.opening.set(e.id, opening);
    return opening;
  }

  /** Whether it has a workspace open, or opening, in this folder (0479: one hub to a folder). */
  private holdsFolder(dir: string): boolean {
    if (this.closing) return false;
    const key = folderKey(dir);
    return this.entries.some((e) => folderKey(e.dir) === key && (this.hosts.has(e.id) || this.opening.has(e.id)));
  }

  /**
   * This folder's workspace opened by this hub alone (0479): refused where another hub in this process (another person
   * signed in on this device) has it open, saying whose, as two hubs in one folder was what 0136 ended.
   */
  private async claimFolder(dir: string): Promise<void> {
    const key = folderKey(dir);
    const other = heldFolders.get(key);
    if (other && other !== this && other.holdsFolder(dir)) {
      const name = (await other.keys.readPerson().catch(() => null))?.name;
      throw new Error(`This folder is open in ${name ? `${name}’s` : 'someone else’s'} Kuraa on this device: one person’s at a time works in a folder`);
    }
    heldFolders.set(key, this);
  }

  /**
   * A listed workspace's history, kept beside its folder (0700), checked as it opens: a record left behind by a move
   * followed; a folder on another's history, or whose history is not here, not opened, saying why.
   */
  private async repositoryChecked(e: Entry): Promise<void> {
    const state = await repositoryState(e.dir, this.repositories);
    if (state.kind === 'moved') {
      await followMove(e.dir);
      this.log(`[${e.id}] its folder was moved, from ${state.from}: its history follows`);
    } else if (state.kind === 'duplicate') {
      throw new Error(`Its folder is a copy of ${state.of}, on the same history: open it with Open a folder… to make it a workspace of its own`);
    } else if (state.kind === 'nowhere') {
      throw new Error(`Its history is not on this computer${state.pointer ? ` (it was kept in ${state.pointer})` : ''}`);
    }
  }

  // TRANSITION(0705, until 0.31): a history kept where everyone's were before 0705, moved into its person's folder
  /**
   * A git folder kept where everyone's were before 0705, moved into its person's folder as its workspace opens, where this
   * hub keeps them beside and nothing else on the computer shares its folders (KURAA_SHARE_FOLDERS, `pnpm try`). Said in
   * the log only: nothing changes for the person. Left where it is, saying why, where the move fails. (A workspace made
   * before 0700, its git folder still in it, is no longer moved out since 0.31: it stays as it is, and works so.)
   */
  private async historyMovedHome(e: Entry): Promise<void> {
    if (!this.apartFor() || process.env.KURAA_SHARE_FOLDERS === '1') return;
    try {
      const to = await moveHistoryHome(e.dir, this.repositories);
      if (to) this.log(`[${e.id}] its git folder moved into its person's folder, to ${to}`);
    } catch (err) {
      this.log(`[${e.id}] its git folder stays where everyone's were: ${(err as Error).message}`);
    }
  }

  /**
   * Where an open workspace's git folder is (0700), and a bookmark of its folder (step 3, where the device makes them:
   * a Mac's), kept in its entry: the bookmark made once, and again after its folder moved. Saved where either changed.
   */
  private async notePlace(e: Entry): Promise<void> {
    try {
      const state = await repositoryState(e.dir, this.repositories);
      const repository = state.kind === 'here' ? state.gitDir : undefined;
      const bookmarks = this.o.server ? null : this.platform.get('bookmarks');
      const bookmark = e.bookmark ?? (bookmarks ? await bookmarks.make(e.dir).catch(() => undefined) : undefined);
      if (e.repository === repository && e.bookmark === bookmark) return;
      if (repository) e.repository = repository;
      else delete e.repository;
      if (bookmark) e.bookmark = bookmark;
      await this.save();
    } catch (err) {
      this.log(`[${e.id}] where its folder is could not be noted: ${(err as Error).message}`);
    }
  }

  /**
   * Whether a folder is a listed workspace's, moved (0700 step 3): its history beside it records the workspace's old
   * folder, or is the one its entry noted.
   */
  private async isItsFolder(e: Entry, dir: string): Promise<boolean> {
    const state = await repositoryState(dir, this.repositories);
    const noted = async (gitDir: string) => !!e.repository && (await realpath(gitDir).catch(() => gitDir)) === (await realpath(e.repository).catch(() => e.repository));
    if (state.kind === 'moved') return resolve(state.from) === resolve(e.dir) || (await noted(state.gitDir));
    if (state.kind === 'here') return noted(state.gitDir);
    return false;
  }

  /**
   * A listed workspace whose folder is gone, found where the system's bookmark of it says it is now (0700 step 3: a
   * folder moved or renamed on its disk, on a Mac), and its entry made to follow. Whether it was.
   */
  private async foundByBookmark(e: Entry): Promise<boolean> {
    const bookmarks = e.bookmark ? this.platform.get('bookmarks') : null;
    if (!bookmarks || !e.bookmark) return false;
    const found = await bookmarks.resolve(e.bookmark).catch(() => null);
    if (!found || !existsSync(found.path) || this.entries.some((x) => x !== e && sameFolder(x.dir, found.path))) return false;
    if (!(await this.isItsFolder(e, found.path))) return false;
    const from = e.dir;
    e.dir = found.path;
    // Made again once it is open (notePlace), for where it is now.
    delete e.bookmark;
    await this.save();
    this.log(`[${e.id}] its folder was moved, from ${from} to ${found.path}: found by its bookmark, and followed`);
    return true;
  }

  /**
   * A listed workspace whose folder is gone, found again where the person says it went (0700 step 3: Find it…): the
   * folder chosen is its own (isItsFolder), and its entry follows; else refused, saying why.
   */
  found(id: string, path: string): Promise<HubWorkspace> {
    return this.serial(async () => {
      this.mayOwn();
      this.mayAdd();
      const e = this.entries.find((x) => x.id === id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      await this.opening.get(id);
      const dir = resolve(String(path ?? ''));
      if (!isAbsolute(String(path ?? '')) || !existsSync(dir)) throw new HttpError(400, `There is no folder at ${path}`);
      if (sameFolder(dir, e.dir)) return this.list().find((w) => w.id === id)!;
      if (existsSync(e.dir)) throw new HttpError(409, `${e.name}’s folder is where it was: ${e.dir}`);
      const other = this.entries.find((x) => x !== e && sameFolder(x.dir, dir));
      if (other) throw new HttpError(409, `That folder is ${other.name}, on the list already`);
      if (!(await this.isItsFolder(e, dir))) throw new HttpError(409, `That folder is not ${e.name}: its history is not ${e.name}’s`);
      const h = this.hosts.get(id);
      this.hosts.delete(id);
      await h?.close().catch(() => undefined);
      const from = e.dir;
      e.dir = dir;
      delete e.bookmark;
      await this.save();
      this.errors.delete(id);
      this.log(`[${e.id}] its folder was moved, from ${from} to ${dir}: found, and followed`);
      await this.open(e);
      return this.list().find((w) => w.id === id)!;
    });
  }

  private async openNow(e: Entry, init: boolean, joined?: PeerNode, after?: Promise<void>): Promise<void> {
    // Its steps timed, in the hub (slowSteps.ts); its host times its own.
    const steps = stepTimer('the hub opening it', (m) => this.log(`[${e.id}] ${m}`));
    try {
      steps.begin('waiting for the workspace shown to open');
      await after;
      steps.begin('claiming its folder');
      // No host started once the hub closes (0613 M7): close() closes those it has, and none after; a joined node let go of.
      if (this.closing) throw new Error(CLOSING);
      if (this.newerData) throw this.newerData;
      if (!init && !existsSync(e.dir) && !(await this.foundByBookmark(e))) throw new Error(`${GONE}: ${e.dir}`);
      steps.begin('finding its history');
      if (!init) await this.repositoryChecked(e);
      await this.claimFolder(e.dir);
      // TRANSITION(0705, until 0.31): goes with historyMovedHome
      steps.begin('keeping its history beside it');
      if (!init) await this.historyMovedHome(e);
      // A server's settings for the folder (0099: its git's), before its host starts.
      steps.begin('readying its folder for a server');
      await this.o.server?.prepare(e.dir);
      steps.begin('reading whether it syncs');
      const peerOptions = this.peerOptions();
      const peers = joined ? { ...peerOptions, node: joined } : (await shared(e.dir)) ? peerOptions : undefined;
      steps.begin('starting its host');
      const h = await startHost({
        ...this.hostOptions(), dir: e.dir, init, label: e.name,
        // What the person may want to hear of while Kuraa is not in front (0391, 0628), of this workspace.
        notice: (event) => void this.notices.tell({ ...event, workspace: e.id }).catch((err: Error) => this.log(`[${e.id}] a notice could not be said: ${err.message}`)),
        // A server's (0099): nothing edits its folders.
        ...(this.o.server ? { watchFiles: false } : {}),
        // A server's (0099): an access code of its own, told to no one (nothing is passed to it: headless).
        token: this.o.server ? undefined : this.token, requests: this.gate,
        // Handed what is asked of it by the hub, in this process: on no port of its own (0497).
        listens: false, peers, log: (m) => this.log(`[${e.id}] ${m}`),
        // What is read from disk answered as it starts to sync (hub-pass's EARLY): a page draws it before then. Not a
        // server's, whose answers wait for the workspace's policy (who may read what).
        ...(this.o.server ? {} : { answersEarly: (host: Host) => void (this.closing ? undefined : this.early.set(e.id, host)) }),
        // The list says what the workspace calls itself (0061), and keeps it for when it is not open.
        onName: (name) => this.named(e, name),
        // People may invite others to a hub's workspaces from the app (every member has the same say, 0038);
        // the first invitation turns syncing on, for good (the workspace is shared from then on).
        invites: { peers: peerOptions },
        // The owner's own features: only while the hub listens on this computer alone (0047).
        // A server has no identity to manage (0099).
        managePerson: this.owner && !this.o.server,
        // Opened in their apps only where a program starts (0321: not a phone's, whose page downloads them).
        opensFiles: this.owner && !this.o.server && programsHere(),
        // Backups: the owner's, with their git sign-in; a server device's person's, with tokens they give it (0382). Kept in your
        // settings (0422), so none where this hub keeps none of yours (a server's own).
        manageOnline: (this.owner && !this.o.server) || !!this.o.deviceBackups,
        ...(this.o.deviceBackups ? { deviceBackups: this.o.deviceBackups } : {}),
        // Only while the store is open: before (no identity yet, or opening), none may be added (canManage says so).
        yourBackups: () => (this.you?.host ? this.you : null),
        // The export styles of the person's other workspaces here (0471, step 4): never a server's, whose are other people's.
        // The person's workspaces here, for the parts for them (0629: `kuraa.workspaces`), and the device's own services
        // for the host's side (the system's search): the same.
        ...(this.owner && !this.o.server ? {
          otherStyles: otherStylesOver(this.here, e.id, { host: () => this.you?.host?.host ?? null, kept: () => this.you?.told() }),
          workspacesHere: this.here,
          devicePlatform: (name: string, feature: string) => this.services.devicePlatform(name, feature),
        } : {}),
        // A server device's person's devices, paired in it (0385).
        ...(this.o.deviceCredentials ? { deviceCredentials: this.o.deviceCredentials } : {}),
        // A server device's person's credentials on their computers, by name (0539): said not here, none opened.
        ...(this.o.you?.serverDevice ? { serverDeviceSees: async () => (await this.you?.seen()) ?? null } : {}),
        // Your identity's acts in every workspace here and your settings' store (0613 2G).
        person: this.person.personScope,
        // Never a server device's (0384): it has no key for what is sealed, and the server's own must never open it.
        // Shared only where your settings are kept, not read (0582): sealing one in changes them.
        youCredentials: () => (this.o.you?.serverDevice || !this.you?.host ? null : this.you),
        // The key to seal them with (0660): the one your store says, never one of this computer's own while it waits.
        youSealKey: async () => (await this.settingsKeys?.sealKeyNow()) ?? null,
        // Your settings, for the features' parts for you (0417 §4).
        // With what the server keeping your identity sets for you laid over them (0699).
        yourSettings: () => this.yoursSet(),
        settingsHeld: () => this.you?.held.list() ?? [],
        // Renamed from a workspace's Devices: the device, in all of them (0332), where the hub keeps settings.
        ...(this.o.settings && this.owner && !this.o.server ? { renameDevice: (name: string) => this.setDeviceName(name) } : {}),
      });
      steps.done();
      this.early.delete(e.id);
      // What your other computers share (0206), taken in as the workspace opens.
      void takeShared(h.host).catch((err: Error) => this.log(`your shared credentials: ${err.message}`));
      // Those still in their files moved into the system's key store (0391, step 4), as the workspace opens.
      if (this.owner && !this.o.server && this.platform.has('keyStore')) void readEveryKept(h.host).catch((err: Error) => this.log(`[${e.id}] credentials: ${err.message}`));
      // Told as open (0629): the comments on its imports sent back from now on (across.ts), parts for you told.
      this.hosts.set(e.id, h);
      // What carries it to how this version has it (0754), in each workspace as it opens; said in its Health.
      void carryWorkspace({ id: e.id, dir: e.dir, host: h.host, log: (m) => this.log(`[${e.id}] ${m}`), server: !!this.o.server });
      // Where this device can be woken (0400), told in its hellos (peers made by joining took no peer options).
      if (this.services.wakeAt) h.host.peers?.node.sayWake(this.services.wakeAt);
      this.errors.delete(e.id);
      this.newer.delete(e.id);
      void this.notePlace(e);
      // Said, for whoever watches its output: which workspace is open, and whether it syncs with other devices.
      this.log(`[${e.id}] open: ${e.name}${h.host.peers ? ', syncing with its devices' : ''}`);
      // Listed for your other computers (0376), as it opens here; one made before then syncing first (0588).
      void this.syncMadeBefore(e, h.host).then(() => this.yours?.note());
    } catch (err) {
      steps.done();
      this.early.delete(e.id);
      // Its host never took the joined node: let it go (the next start connects anew).
      await joined?.close();
      this.errors.set(e.id, (err as Error).message);
      // Written by a newer Kuraa (0644): said so in the list, and the app looks for its update at once.
      if (isNewerData(err)) {
        this.newer.add(e.id);
        heardNewerData();
      } else this.newer.delete(e.id);
      this.log(`[${e.id}] could not open: ${(err as Error).message}`);
    }
  }

  /**
   * A workspace as told to whoever asks: its folder only to the owner. On a hub open to the network, or a server device's, the
   * others who reach it are told nothing of this computer's folders (its user's name, where they keep things).
   */
  private shown(w: HubWorkspace): ShownWorkspace {
    if (this.owner) return w;
    const { path, ...rest } = w;
    void path;
    return rest;
  }

  /** The workspaces, and what people may do with them. */
  listing(): HubList {
    return {
      workspaces: this.list().map((w) => this.shown(w)),
      canAdd: this.canAdd,
      canInvite: true,
      canOpenFolder: this.owner && this.canAdd,
      canChangeSettings: this.owner && !!this.o.settings,
      ...(this.owner ? {} : { ownerOff: this.ownerOff }),
      ...(this.owner && this.canAdd ? { folder: this.root } : {}),
      ...(this.newerData || this.youNewer ? { newer: true as const } : {}),
    };
  }

  list(): HubWorkspace[] {
    // Copies under way (0170: a server device's, from its server): listed as opening, so the app asks again until they are here.
    const copying = [...this.copying.values()].filter((c) => !this.entries.some((e) => e.id === c.id)).map((c) => ({ id: c.id, name: c.name, path: c.dir, peers: true, opening: true, workspace: c.workspace, ...(c.status ? { copy: c.status } : {}) }));
    return [...this.entries.map((e) => ({
      id: e.id, name: e.name, path: e.dir, peers: !!this.hosts.get(e.id)?.host.peers,
      ...(this.errors.has(e.id) ? { error: this.errors.get(e.id) } : {}),
      ...(this.newer.has(e.id) ? { newer: true as const } : {}),
      ...(this.errors.get(e.id)?.startsWith(GONE) ? { gone: true as const } : {}),
      ...(this.opening.has(e.id) ? { opening: true } : {}),
      ...(this.clouds.has(e.id) ? { cloud: this.clouds.get(e.id) } : {}),
      ...(this.ownIds.has(e.id) ? { workspace: this.ownIds.get(e.id) } : {}),
    })), ...copying];
  }

  /**
   * Each workspace's own id, where it syncs (0394), by its id on the list: made again each time the list is asked for,
   * an open one's as its devices have it, the repository's settings read only for one not open, or not syncing (0613 2H).
   */
  private readonly ownIds = new Map<string, string>();
  private async readOwnIds(): Promise<void> {
    await Promise.all(this.entries.map(async (e) => {
      const open = this.hosts.get(e.id)?.host.peers?.node.ws.id;
      const id = open ?? (existsSync(e.dir) ? await repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null) : null);
      if (id) this.ownIds.set(e.id, id);
      else this.ownIds.delete(e.id);
    }));
  }

  /**
   * Copies under way (copyFrom), by id: listed as opening, and what is asked of one meanwhile (it chosen in the menu, or
   * the app's list read again as another copy ends) waits until it is here (`done`), as a workspace opening at start does.
   */
  private readonly copying = new Map<string, { id: string; name: string; dir: string; workspace: string; done: Promise<void>; status?: JoinStatus }>();

  /** Opening, at start or as it is copied here: a request for it waits for it (pass, upgrade). */
  private openingWait(id: string): Promise<void> | undefined {
    return this.opening.get(id) ?? this.copying.get(id)?.done;
  }

  private freeId(name: string): string {
    const base = slugOf(name);
    let id = base;
    for (let i = 2; this.entries.some((e) => e.id === id) || this.reserved.has(id) || existsSync(join(this.root, id)); i++) id = `${base}-${i}`;
    return id;
  }

  private async add(e: Entry, joined?: PeerNode): Promise<HubWorkspace> {
    this.notClosing();
    this.entries.push(e);
    await this.save();
    await this.open(e, false, joined);
    this.log(`added workspace ${e.name} (${e.dir})`);
    return this.list().find((w) => w.id === e.id)!;
  }

  /** The workspace says it is called `name` now (0061): the list follows, and keeps it. */
  private named(e: Entry, name: string): void {
    if (e.name === name) return;
    e.name = name;
    if (!this.entries.includes(e)) return;
    void this.save().catch((err: Error) => this.log(`could not save the list of workspaces: ${err.message}`));
    void this.here.tell({ kind: 'renamed', workspace: e.id, name });
  }

  /**
   * A new workspace: a new folder in the hub's folder, made a git repository, named by whoever makes it (0061). Handed
   * to `servers` of yours (0442), and backed up to a repository made for it by each of `backups` (0466, `backupOffers`).
   */
  async create(name: string, servers: readonly string[] = [], backups: readonly string[] = [], progress?: string): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    // Each step said as it begins (joinStatus), so the app can say what it is waiting on: a server, or a site.
    const tell = (step: JoinStatus['step'], from?: string) => {
      if (progress) this.joins.set(progress, { step, slowNetwork: false, ...(from ? { from } : {}) });
    };
    try {
      tell('making');
      return await this.createSaying(name, servers, backups, tell);
    } finally {
      if (progress) this.joins.delete(progress);
    }
  }

  /**
   * A workspace Kuraa made in its folder before 0376 and never shared (0588): no secret, so it did not sync, and your
   * other computers were never told of it. Where your settings are kept here (not only read, 0582: nor on a server or a
   * server device, which keep none of their own), syncing is turned on as it opens, as it is for a workspace made now, and for
   * good, as a first invitation would. A folder opened from elsewhere (Open a folder…) is left as it is.
   */
  private async syncAllMadeBefore(): Promise<void> {
    await Promise.all(this.entries.map((e) => {
      const h = this.hosts.get(e.id)?.host;
      return h ? this.syncMadeBefore(e, h) : undefined;
    }));
  }

  private async syncMadeBefore(e: Entry, host: Host): Promise<void> {
    if (host.peers || !this.yours || !this.you?.host || this.o.server || this.o.you?.serverDevice) return;
    if (dirname(resolve(e.dir)) !== resolve(this.root)) return;
    try {
      await host.peersForInvites();
      this.log(`[${e.id}] made before your workspaces were listed for your other computers: syncing now, so they can copy it`);
    } catch (err) {
      this.log(`[${e.id}] could not turn syncing on for your other computers: ${(err as Error).message}`);
    }
  }

  private async createSaying(name: string, servers: readonly string[], backups: readonly string[], tell: (step: JoinStatus['step'], from?: string) => void): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    const made = await this.createNow(name);
    // Where your settings are kept (0376): it syncs from the start, so that your other computers can copy it.
    const h = this.yours && this.hosts.get(made.id)?.host;
    if (!h) return made;
    try {
      tell('syncing');
      await h.peersForInvites();
      void this.yours?.note();
    } catch (e) {
      this.log(`[${made.id}] could not turn syncing on for your other computers: ${(e as Error).message}`);
    }
    // Your servers ticked (0442): each handed a link, one after another; one not reached or refusing stops none.
    const given: ServerGiven[] = [];
    for (const key of new Set(servers)) {
      const s = await this.servers?.shown(key);
      if (!s) continue;
      tell('server', s.name);
      try {
        await this.giveToServer(key, made.id);
        given.push({ key, name: s.name });
      } catch (e) {
        given.push({ key, name: s.name, error: (e as Error).message });
      }
    }
    // Repositories made for it (0466), each kept as its backup and pushed to; one not made stops none, nor the workspace.
    const backed: BackupMade[] = [];
    if (backups.length && h.backups) {
      const makers = await this.backupMakersHere();
      for (const key of new Set(backups)) {
        const maker = makers.find((m) => m.key === key);
        const label = maker?.label ?? key;
        tell('backup', maker?.site ?? label);
        try {
          const r = await makeBackup({ makers, key, name: made.name, signIn: (site) => this.backupToken(site), log: (m) => this.log(`[${made.id}] ${m}`) });
          await h.backups.add(r.kind, r.url, r.made);
          backed.push({ key, label, url: r.url });
        } catch (e) {
          this.log(`[${made.id}] no backup made by ${key}: ${(e as Error).message}`);
          backed.push({ key, label, error: (e as Error).message });
        }
      }
    }
    const now = this.list().find((w) => w.id === made.id) ?? made;
    return { ...now, ...(given.length ? { servers: given } : {}), ...(backed.length ? { backups: backed } : {}) };
  }

  /**
   * The repositories a backup's kind could make for a new workspace here (0466): for the owner, where new workspaces are
   * made and your settings kept, of the features on for you, on each site whose token is kept (here or shared, 0440).
   */
  async backupOffers(): Promise<BackupOffer[]> {
    if (!this.owner || this.o.server || this.o.create === false || !this.yours) return [];
    return backupOffers(await this.backupMakersHere(), (site) => this.backupToken(site));
  }

  private async backupMakersHere() {
    const chosen = (await this.yoursSet().catch(() => null))?.personFeatures ?? {};
    return backupMakers(this.o.hosts?.features, this.o.hosts?.manifests, chosen);
  }

  /** The token kept for a site (`github.com`), here or among those your computers share (0440). */
  private backupToken(site: string): Promise<{ username: string; password: string } | null> {
    return backupSignIn(this.personFile, this.you ?? null, `https://${site.replace(/_(\d+)$/, ':$1')}/`);
  }

  /**
   * On a server device (0539): the server it is on, as it says, whether its key is among your servers in your settings, and how
   * many others are; the rest sealed. Before your settings are here, none paired, none others.
   */
  private async deviceServers(): Promise<DeviceServers> {
    const keys = (await this.you?.seen().catch(() => null))?.servers ?? [];
    const here = (await this.o.deviceServer?.()) ?? null;
    return { here: here && { ...here, paired: keys.includes(here.key) }, others: keys.filter((k) => k !== here?.key).length };
  }

  /** Your servers (0442), as a page is shown them; null where your settings are not kept here. */
  async yourServers(): Promise<ServerShown[] | null> {
    return (await this.servers?.list()) ?? null;
  }

  /**
   * A server of yours added to one of the hub's workspaces (0442): an invite link for a server made there (the owner's,
   * for one, for a week), handed to the server, which joins by it. The link taken back where the server never got it.
   */
  async giveToServer(serverKey: string, workspace: string): Promise<void> {
    if (!this.servers) throw new HttpError(404, 'Your settings are not kept by this host, so it keeps no servers of yours');
    await this.opened();
    const h = this.hosts.get(workspace)?.host;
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
      await this.servers.give(serverKey, link, this.joinName() ?? (await this.deviceName()).name);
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
    if (!this.servers) throw new HttpError(404, 'Your settings are not kept by this host, so it keeps no servers of yours');
    await this.opened();
    return Promise.all(this.entries.map(async (e): Promise<ServerWorkspace> => {
      const at = { id: e.id, name: e.name };
      const h = this.hosts.get(e.id)?.host;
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
    await this.opened();
    const e = this.entries.find((x) => x.id === workspace);
    const h = e && this.hosts.get(e.id)?.host;
    if (!e || !h) throw new HttpError(404, 'No such workspace here');
    const peers = await h.peersForInvites();
    await h.ensureName();
    return this.givenLinks.give(serverKey, { id: peers.node.ws.id, name: e.name }, whom);
  }

  /** A workspace no longer given by a server of yours (0698), by its own id: the links it had left taken back here. */
  ungiveWorkspace(serverKey: string, workspace: string): Promise<ServerGivenShown[]> {
    return this.givenLinks.ungive(serverKey, workspace);
  }

  /** Your settings, with what the server keeping your identity sets for you laid over them (0699); null where not kept here. */
  private async yoursSet(): Promise<YouSettings | null> {
    const yours = this.you ? ((await this.you.read()) ?? null) : null;
    return yours && withServerSets(yours, (await this.servers?.setForYou().catch(() => null))?.sets);
  }

  /** What the server keeping your identity sets for you changed (0699): every page told, as when your settings change. */
  private setsChanged(): void {
    for (const h of this.hosts.values()) h.host.changes?.youChanged();
    [...this.hosts.values()][0]?.host.yourSettingsChanged?.();
  }

  /** This device saves its battery or data now (0389): no questions kept open to servers (0698). */
  private savingNow(): boolean {
    const b = this.budget.budget();
    return b.battery === 'save' || b.data === 'save';
  }

  /** Links for one person each, as a member (0698), for a workspace held here by its own id; null where it is not, or you may not invite. */
  private async givenLinksFor(workspace: string, n: number): Promise<string[] | null> {
    const e = await this.heldWorkspace(workspace);
    const h = e && this.hosts.get(e.id)?.host;
    if (!h) return null;
    try {
      const peers = await h.peersForInvites();
      const links: string[] = [];
      for (let i = 0; i < n; i++) links.push(await peers.inviteLink({ hours: GIVEN_LINK_HOURS, once: true }));
      return links;
    } catch (err) {
      this.log(`[${e.id}] no links made to give it: ${(err as Error).message}`);
      return null;
    }
  }

  private createNow(name: string): Promise<HubWorkspace> {
    // A server holds what people share with it, and founds nothing (0099: no person to be its owner).
    if (this.o.server) return Promise.reject(new HttpError(403, 'A server holds workspaces shared with it: it makes none of its own'));
    // A server device (0170): a workspace made here would be on the server alone, held by no device of its own.
    if (this.o.create === false) return Promise.reject(new HttpError(403, 'New workspaces are made in the Kuraa app on your own computer: a server holds the workspaces shared with it'));
    return this.serial(async () => {
      this.mayAdd();
      let label: string;
      try {
        label = cleanName(name);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const id = this.freeId(label);
      const dir = join(this.root, id);
      await mkdir(dir, { recursive: true });
      await initWorkspace(dir, label);
      await this.repositoryBeside(dir);
      return this.add({ id, name: label, dir, added: new Date().toISOString() });
    });
  }

  /**
   * A workspace joined from an invite link, into a new folder in the hub's
   * folder. Its host goes on with the connections the join made. `progress`: an
   * id the app asks how it is going by (joinStatus) until it is done. It is
   * called what it calls itself (0061), known once it is copied; a workspace
   * that names itself nowhere (shared before 0061) is "Shared workspace" until
   * someone renames it. `replaces` (0730): the listed workspace this join is to stand for, joined again from its own
   * People: the link must be for it, and a copy of it out of the workspace (removed) is taken off the list once the new
   * one is in, its folder left as it is.
   */
  join(invitation: string, progress?: string, goOn = false, replaces?: string): Promise<HubWorkspace> {
    return this.keptUnderWay(this.joinNow(invitation, progress, goOn, replaces));
  }

  private async joinNow(invitation: string, progress?: string, goOn = false, replaces?: string): Promise<HubWorkspace> {
    const tell = (s: JoinStatus) => {
      if (progress) this.joins.set(progress, s);
    };
    // A pairing code's words (0171): the link fetched first from the computer showing them, then joined by.
    const words = isPairCode(invitation);
    if (words) {
      tell({ step: 'pairing', slowNetwork: false });
      try {
        invitation = await redeemed({ bootstrap: this.peerOptions().bootstrap, opaque: this.opaque }, invitation, 'invite');
      } catch (e) {
        if (progress) this.joins.delete(progress);
        throw e;
      }
    }
    tell({ step: 'waiting', slowNetwork: false });
    this.joiningNow++;
    try {
      // The list's turn only for what is quick (0099): which folder, whether held already; the copy, which may be
      // long, is made outside it, so it holds up no other join, nor taking a workspace off the list.
      const prep = await this.serial(async (): Promise<{ held: HubWorkspace } | { goOn: Entry; workspace: string } | { id: string; dir: string; workspace: string; old: Entry | null }> => {
        this.mayAdd();
        let link: ReturnType<typeof decodeLink>;
        try {
          link = decodeLink(invitation);
        } catch (e) {
          throw new HttpError(400, (e as Error).message);
        }
        // A server joins by a link for a server, as no person (0099).
        if (this.o.server && link.grant?.role !== 'server') throw new HttpError(400, 'A server joins by an invite link for a server: ask the workspace’s owner for one (Workspace settings › People › Add a server…)');
        const workspace = link.workspace.id;
        if (this.joiningWorkspaces.has(workspace)) throw new HttpError(409, 'This workspace is being joined already: wait for that join to finish');
        // Joined again from its own People (0730): by a link for it, and nothing else.
        let old: Entry | null = null;
        if (replaces !== undefined && !this.o.server) {
          const e = this.entries.find((x) => x.id === replaces);
          if (!e) throw new HttpError(404, `No workspace ${replaces}`);
          await this.opened();
          if ((await this.heldWorkspace(workspace))?.id !== e.id) throw new HttpError(400, `That invite link is for another workspace, not ${e.name}: ask for a link to ${e.name}`);
          // Out of it, this copy (removed): the new one takes its place on the list. In still, or waiting (0712), it stays.
          const node = this.hosts.get(e.id)?.host.peers?.node;
          if (node && (await node.identity.removed()).includes(node.myKey)) old = e;
        }
        // A copy of it here, and the link is for it founded again (0688): that copy goes on there, once asked. Not one
        // removed (0730): its device key is refused there as here, so it joins into a new folder, as any removed copy.
        if (!this.o.server) {
          await this.opened();
          const here = await this.heldWorkspace(workspace);
          const peers = here ? this.hosts.get(here.id)?.host.peers : undefined;
          const out = !!peers && (await peers.node.identity.removed()).includes(peers.node.myKey);
          if (here && peers && !out && (await peers.mayGoOnIn({ workspace, genesis: link.grant?.genesis ?? null })) === null) {
            if (!goOn) throw new FoundedAgainHere(here.name, words ? invitation : undefined, link.grant ? await peers.claimOf(link.grant).catch(() => null) : null);
            this.joiningWorkspaces.add(workspace);
            return { goOn: here, workspace };
          }
        }
        // A server holding the workspace already (0099): in it, that one; taken out since, the old copy let go of, and
        // joined again (as the same device: deviceKeyFor).
        if (this.o.server) {
          await this.opened();
          const held = await this.heldWorkspace(workspace);
          if (held) {
            const peers = this.hosts.get(held.id)?.host.peers;
            const { policy, me } = peers ? await peers.node.policy() : { policy: null, me: null };
            if (policy?.isServer(me)) return { held: this.list().find((w) => w.id === held.id)! };
            this.log(`[${held.id}] held, but no longer in: joined again`);
            await this.hosts.get(held.id)?.close().catch(() => undefined);
            this.hosts.delete(held.id);
            this.entries = this.entries.filter((e) => e !== held);
            await this.save();
            await rm(held.dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
          }
        }
        const id = this.freeId('Shared workspace');
        this.reserved.add(id);
        this.joiningWorkspaces.add(workspace);
        return { id, dir: join(this.root, id), workspace, old };
      });
      if ('held' in prep) return prep.held;
      if ('goOn' in prep) {
        try {
          tell({ step: 'letting-in', slowNetwork: false });
          await this.hosts.get(prep.goOn.id)!.host.goOnIn(invitation);
          return this.list().find((w) => w.id === prep.goOn.id)!;
        } finally {
          this.joiningWorkspaces.delete(prep.workspace);
        }
      }
      const { id, dir, workspace, old } = prep;
      try {
        let joined;
        try {
          // With the server's ways in (0053): the node joining goes on as the workspace's, and opens the process's TCP listener and DHT node.
          const given = this.peerOptions();
          const { peerPort, publicAddress, dhtPort, serveDht, webOrigin, lan } = given;
          const deviceKey = this.o.deviceKeyFor ? await this.o.deviceKeyFor(workspace) : undefined;
          // Whom it is for (a server device's, 0170: its own person, or their word for its key, never this computer's; and which computer it is).
          joined = await joinWorkspace({ signal: this.stopping.signal, dir, invitation, ...(this.joinName() ? { name: this.joinName() } : {}), bootstrap: given.bootstrap, relays: given.relays, peerPort, publicAddress, dhtPort, serveDht, webOrigin, keep: true, progress: tell, log: (m) => this.log(`[${id}] ${m}`), ...deviceFor(given, this.keys), ...(lan !== undefined ? { lan } : {}), ...(deviceKey ? { deviceKey } : {}), ...(this.o.peers?.maxFetchBytes ? { maxFetchBytes: this.o.peers.maxFetchBytes } : {}), apart: this.apartFor() });
        } catch (err) {
          // Leave nothing half-made behind.
          // (On Windows a process that has just ended may hold a file in it for a moment.)
          await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch((e: Error) => this.log(`[${id}] could not remove ${dir}: ${e.message}`));
          throw err instanceof HttpError ? err : new HttpError(400, (err as Error).message);
        }
        tell({ step: 'opening', slowNetwork: false, from: joined.inviter });
        const name = (await readWorkspaceName(dir)) ?? 'Shared workspace';
        return await this.serial(async () => {
          try {
            const added = await this.add({ id, name, dir, added: new Date().toISOString() }, joined.node);
            // The copy it was joined again for, out of the workspace (0730): off the list, its folder as it is.
            if (old && this.entries.includes(old)) {
              await this.removeNow(old.id).catch((e: Error) => this.log(`[${old.id}] joined again as ${id}, but stays on the list: ${e.message}`));
            }
            return added;
          } catch (err) {
            // Joined, but not kept on the list (a full disk, say): let go of, whole, rather than left syncing unlisted.
            await joined.node?.close().catch(() => undefined);
            await this.hosts.get(id)?.close().catch(() => undefined);
            this.hosts.delete(id);
            this.entries = this.entries.filter((e) => e.id !== id);
            await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
            throw err;
          }
        });
      } finally {
        this.reserved.delete(id);
        this.joiningWorkspaces.delete(workspace);
      }
    } finally {
      this.joiningNow--;
      if (progress) this.joins.delete(progress);
    }
  }

  /** Folders chosen for joins under way (freeId passes them over), and the workspaces being joined (one join each). */
  private readonly reserved = new Set<string>();
  private readonly joiningWorkspaces = new Set<string>();

  /** The entry whose folder is of a workspace (by its id), if this hub holds it. */
  private async heldWorkspace(workspace: string): Promise<Entry | null> {
    for (const e of this.entries) {
      // One whose folder is gone holds nothing (0151): listed, with why, but git cannot run there, and no join waits on it.
      if (!existsSync(e.dir)) continue;
      // An open one by its devices' id (0783): a copy whose settings cannot be read just now is still the one held.
      const id = this.hosts.get(e.id)?.host.peers?.node.ws.id ?? ((await repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null)) ?? '');
      if (id === workspace) return e;
    }
    return null;
  }

  /**
   * The workspaces this hub holds whose policy has this person in (0170: what a
   * server offers someone signed in to it), each by the hub's id, the
   * workspace's own id and its name.
   */
  async workspacesOf(person: string): Promise<{ id: string; workspace: string; name: string }[]> {
    await this.opened();
    const out: { id: string; workspace: string; name: string }[] = [];
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      const { policy } = await node.policy();
      if (!policy.role(person)) continue;
      out.push({ id: e.id, workspace: node.ws.id, name: e.name });
    }
    return out;
  }

  /**
   * The box keys of a person's devices, as their identity named them in its statements (0702), in the workspaces here,
   * each with the key to seal to for it: the X-Wing key their identity named for that device (0755), else the box key.
   * Those a server device seals its vault key for, for an ask from a device of theirs (0073, step 4b).
   */
  async sealsOf(person: string): Promise<Map<string, string>> {
    await this.opened();
    const out = new Map<string, string>();
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      const s = await node.identity.sealing().catch(() => null);
      if (!s) continue;
      for (const [key, p] of s.personOfKey) {
        const box = s.boxOfKey.get(key);
        if (p !== person || !box) continue;
        const seal = s.sealOfKey.get(key) ?? box;
        // An X-Wing key named in any workspace here is taken over a box key alone (one that knows the naming, one not yet).
        if (!out.has(box) || seal.length > out.get(box)!.length) out.set(box, seal);
      }
    }
    return out;
  }

  /**
   * An identity's log as the workspaces here know it, the longest of them (0453, C1: what an approval's log may not
   * fall short of); null where none knows it.
   */
  async identityLog(person: string): Promise<import('./peers/kel.js').KeyEvent[] | null> {
    await this.opened();
    let longest: import('./peers/kel.js').KeyEvent[] | null = null;
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      const state = await node.identity.identityState(person).catch(() => null);
      if (state && !state.disputed && state.events.length > (longest?.length ?? 0)) longest = state.events;
    }
    return longest;
  }

  /**
   * The X-Wing half of a person's backup key `backup` (0806), as a workspace here has it named by the backup key; null
   * where none does.
   */
  async backupXwingOf(person: string, backup: string): Promise<string | null> {
    await this.opened();
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      const s = await node.identity.backupXwingSaid(person, backup).catch(() => null);
      if (s) return s.xwing;
    }
    return null;
  }

  /**
   * A page published from a workspace this hub holds (0268), by its publication's ID: as its policy has it now, made
   * from this device's own copy; null where no workspace here has it published, or it is not to be served.
   */
  async publishedPage(id: string): Promise<PublishedPage | null> {
    if (!/^[0-9a-f]{32}$/.test(id)) return null;
    await this.opened();
    let sealed = false;
    for (const e of this.entries) {
      const host = this.hosts.get(e.id)?.host;
      const node = host?.peers?.node;
      if (!host || !node || e.removedAt) continue;
      const { policy } = await node.policy();
      const pub = policy.publications.get(id);
      if (!pub) continue;
      // A server of a sealed workspace holds nothing of it to make a page from (0757): a server device of someone who
      // reads it makes it, while it runs (the server's web side asks them: ServerDevices.publishedPage).
      if (node.withholdsBranches(node.myKey)) {
        sealed = true;
        continue;
      }
      return publishedPage(host, policy.workspace, pub);
    }
    return sealed ? { waiting: SEALED_PAGE } : null;
  }

  /**
   * The servers of this hub's workspaces that a release speaking `release` would no longer sync with, and that will not
   * follow it on their own (0293: the desktop app asks before it updates itself): by the workspace's name, the
   * server's, and the release it last said it runs.
   */
  async serversLeftBehind(release: { protocol: number; min: number }): Promise<{ workspace: string; server: string; release: string | null }[]> {
    await this.opened();
    const out: { workspace: string; server: string; release: string | null }[] = [];
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      for (const s of await node.serversLeftBehind(release).catch(() => [])) out.push({ workspace: e.name, server: s.name, release: s.release });
    }
    return out;
  }

  /**
   * The workspaces here that sync, as `me` is in them (0697: handed to the server keeping your identity): whether you own
   * each (its policy founded, you its owner), and the servers in it.
   */
  private async workspacesHeld(me: string): Promise<WorkspaceHeld[]> {
    await this.opened();
    const out: WorkspaceHeld[] = [];
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (!node || e.removedAt) continue;
      try {
        const [{ policy }, ws] = await Promise.all([node.policy(), node.identity.workspace()]);
        if (!ws) continue;
        out.push({ entry: e.id, id: ws.id, name: e.name, owned: policy.founded && policy.isOwner(me), servers: policy.servers });
      } catch (err) {
        this.log(`[${e.id}] not read for the server keeping your identity: ${(err as Error).message}`);
      }
    }
    return out;
  }

  /** Whether any workspace this hub holds has blocked a signing key (a drop, 0072): a server device's, cut off (0170). */
  async keyDropped(key: string): Promise<boolean> {
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.policy()).policy.out.keys.has(key)) return true;
    }
    return false;
  }

  /**
   * Whether a signing key is no longer its person's in a workspace here: revoked by them (Remove…, 0433), or left out
   * when their identity was recovered (0453, M1: a server device so removed is signed out, as one blocked is).
   */
  async keyRevoked(key: string): Promise<boolean> {
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.identity.cutKeys().catch(() => new Map())).has(key)) return true;
    }
    return false;
  }

  /**
   * Whether a person's identity no longer keeps a signing key it vouched for, in a workspace here: left out when they
   * moved their identity off a server or recovered it (a rotation or move that does not list it, kel.ts: vouchCounts),
   * before any device of theirs has revoked it. Never while their identity is in dispute (droppedKeys). A server device so left
   * out is ended (0709).
   */
  async keyLeftOut(person: string, key: string): Promise<boolean> {
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.identity.droppedKeys(person).catch(() => [] as string[])).includes(key)) return true;
    }
    return false;
  }

  /**
   * A workspace this hub holds, by its own id, as its device here knows it (0170):
   * for a server device on this computer to copy (copyFrom). Null if not held, or not open.
   */
  async source(workspace: string): Promise<DeviceSource | null> {
    await this.opened();
    const e = await this.heldWorkspace(workspace);
    return e ? this.sourceOf(e) : null;
  }

  /** A workspace on the list as its device here knows it: null where it is not open, or does not sync. */
  private async sourceOf(e: Entry): Promise<DeviceSource | null> {
    const h = this.hosts.get(e.id);
    const node = h?.host.peers?.node;
    const ws = node && (await node.identity.workspace());
    if (!h || !node || !ws?.secret) return null;
    return {
      workspace: { id: ws.id, secret: ws.secret, forkedFrom: ws.forkedFrom, genesis: await node.identity.pin(), branch: (await h.host.branchName()) ?? 'HEAD', records: await node.identity.records() },
      // Dialled over TCP on this computer where it takes connections so, else found as any device is (the DHT).
      from: { key: node.myKey, name: node.name, ...(node.tcpPort ? { tcp: `127.0.0.1:${node.tcpPort}` } : {}) },
      name: e.name,
    };
  }

  /** The workspaces you are in that a computer of yours holds and this one does not (0376; hub-yours.ts). */
  offered(): Promise<Offered[] | null> {
    return this.yourWorkspaces.offered();
  }

  /** What is offered here, with how far this computer has heard from your others (0461). */
  yoursNow(): Promise<YoursNow | null> {
    return this.yourWorkspaces.yoursNow();
  }

  /** On a server device (0467): your computers connected to it asked for your workspaces, confirmed in your browser first. */
  serverDeviceAskYours(): Promise<YoursNow | null> {
    return this.yourWorkspaces.serverDeviceAskYours();
  }

  /** One of your workspaces copied here (0376), from your computers that hold it, else from its personal backup (0445). */
  openYours(workspace: string): Promise<CopiedHere> {
    return this.yourWorkspaces.openYours(workspace);
  }

  /**
   * A workspace from a git repository, by its address (0788). One of your workspaces' personal backups: that workspace
   * copied here (0445: from your computers that hold it, else the backup), the same workspace, `yours`. Any other: its
   * files and history copied into a new folder in the hub's folder, with the token kept for its site (a private one),
   * added as a folder that keeps versions is, and syncing from the start, as a workspace made here does.
   */
  async fromRepository(raw: unknown, progress?: string): Promise<{ added: HubWorkspace; yours: boolean }> {
    if (this.o.server || this.o.create === false) throw new HttpError(403, 'A server holds the workspaces shared with it: add one from a repository in the Kuraa app on your own computer');
    this.mayAdd();
    let url: string;
    try {
      url = repositoryAddress(raw);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    await this.opened();
    const theirs = await this.yours?.byBackup(url);
    if (theirs?.here) {
      const held = this.list().find((w) => w.workspace === theirs.id);
      throw new HttpError(409, `That repository is a backup of ${held?.name ?? 'a workspace'}, which is here already`);
    }
    if (theirs) return { added: (await this.openYours(theirs.id)).added, yours: true };
    let label: string;
    try {
      label = cleanName(repositoryName(url));
    } catch {
      label = 'Repository';
    }
    const id = this.freeId(label);
    const dir = join(this.root, id);
    this.reserved.add(id);
    try {
      if (progress) this.joins.set(progress, { step: 'copying', slowNetwork: false, from: shownBackup(url) });
      try {
        await copyRepository({
          dir, url, env: NON_INTERACTIVE, signal: this.stopping.signal, log: (m) => this.log(`[${id}] ${m}`),
          login: (u) => backupSignIn(this.personFile, this.you ?? null, u), apart: this.apartFor(),
        });
      } catch (e) {
        // Its history beside it (0700) taken back in first, so that nothing of the copy is left anywhere.
        await bringRepositoryIn(dir).catch(() => undefined);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
        throw new HttpError(this.stopping.signal.aborted ? 503 : 400, (e as Error).message);
      }
      const added = await this.serial(async () => {
        this.mayAdd();
        return this.add({ id, name: label, dir, added: new Date().toISOString() });
      });
      // Where your settings are kept (0376): syncing from the start, so that your other computers can copy it.
      const h = this.yours && this.hosts.get(added.id)?.host;
      if (h) {
        if (progress) this.joins.set(progress, { step: 'syncing', slowNetwork: false });
        await h.peersForInvites().then(() => void this.yours?.note(), (e: Error) => this.log(`[${id}] could not turn syncing on for your other computers: ${e.message}`));
      }
      return { added: this.list().find((w) => w.id === added.id) ?? added, yours: false };
    } finally {
      this.reserved.delete(id);
      if (progress) this.joins.delete(progress);
    }
  }

  /**
   * A workspace copied from a device of it (0170: a server device, from its server's copy on
   * this computer; 0376: from another computer of yours, or any of `also`), into a
   * new folder here, as this hub's person's device; its host goes on with the
   * connection the copy made. Held already: that one.
   */
  async copyFrom(src: DeviceSource, also: { key: string; name: string }[] = []): Promise<HubWorkspace> {
    return (await this.copyHere(src.workspace, src.name, async (dir, id, tell) => ({ node: (await this.copyFromDevices(dir, id, src, also, undefined, tell)).node }))).added;
  }

  /**
   * A copy from a device of it (copyFromDevice), its node kept for the host; `reachMs`: how long to wait for one to answer.
   * `servers`: from the workspace's servers instead (0789), and whether it waits for its sealed history (`sealedWait`).
   */
  private async copyFromDevices(
    dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void, servers?: ServersToCopyFrom,
  ): Promise<{ node: PeerNode | undefined; sealedWait: boolean }> {
    const given = this.peerOptions();
    const { bootstrap, relays, lan } = given;
    const deviceKey = this.o.deviceKeyFor ? await this.o.deviceKeyFor(src.workspace.id) : undefined;
    const copied = await copyFromDevice({
      signal: this.stopping.signal, dir, workspace: src.workspace, from: src.from, ...(also.length ? { also } : {}), bootstrap, relays, lan, keep: true, log: (m) => this.log(`[${id}] ${m}`), ...(this.joinName() ? { name: this.joinName() } : {}), ...(tell ? { progress: tell } : {}),
      ...deviceFor(given, this.keys), ...(deviceKey ? { deviceKey } : {}), ...(reachMs ? { timeoutMs: reachMs } : {}),
      ...(given.branchesSealedOnly ? { branchesSealedOnly: true } : {}), ...(servers ? { servers } : {}),
      apart: this.apartFor(),
    });
    return { node: copied.node, sealedWait: !!copied.sealedWait };
  }

  /**
   * A workspace copied into a new folder here by `copy`, and opened, its host going on with the node the copy kept, if
   * any. Held already: that one. Not copied: the folder taken away, and why said. Asked again while it is being copied
   * (Copy here… pressed twice, or from two windows): the copy under way, not an error (0780).
   */
  private copyHere(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>,
  ): Promise<CopiedHere> {
    const under = this.copiesUnderWay.get(workspace.id);
    if (under) return under;
    const copied = this.keptUnderWay(this.copyHereNow(workspace, name, copy)).finally(() => this.copiesUnderWay.delete(workspace.id));
    this.copiesUnderWay.set(workspace.id, copied);
    return copied;
  }
  /** The copies here under way (copyHere), by workspace. */
  private readonly copiesUnderWay = new Map<string, Promise<CopiedHere>>();

  private async copyHereNow(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>,
  ): Promise<CopiedHere> {
    let arrived!: () => void;
    const done = new Promise<void>((r) => (arrived = r));
    const prep = await this.serial(async (): Promise<{ held: HubWorkspace } | { id: string; dir: string }> => {
      this.notClosing();
      const held = await this.heldWorkspace(workspace.id);
      if (held) return { held: this.list().find((w) => w.id === held.id)! };
      if (this.joiningWorkspaces.has(workspace.id)) throw new HttpError(409, 'This workspace is being opened here already');
      const id = this.freeId(name);
      this.reserved.add(id);
      this.joiningWorkspaces.add(workspace.id);
      this.copying.set(id, { id, name, dir: join(this.root, id), workspace: workspace.id, done });
      return { id, dir: join(this.root, id) };
    });
    if ('held' in prep) return { added: prep.held, backup: null };
    const { id, dir } = prep;
    const tell = (p: JoinStatus) => {
      const c = this.copying.get(id);
      if (c) c.status = p;
    };
    try {
      let copied: Copied;
      try {
        copied = await copy(dir, id, tell);
      } catch (err) {
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
        throw new HttpError(400, (err as Error).message);
      }
      const shownName = (await readWorkspaceName(dir)) ?? name;
      tell({ step: 'opening', slowNetwork: false });
      const added = await this.serial(async () => {
        try {
          return await this.add({ id, name: shownName, dir, added: new Date().toISOString() }, copied.node);
        } catch (err) {
          await copied.node?.close().catch(() => undefined);
          await this.hosts.get(id)?.close().catch(() => undefined);
          this.hosts.delete(id);
          this.entries = this.entries.filter((e) => e.id !== id);
          await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
          throw err;
        }
      });
      return { added, backup: copied.backup ?? null, ...(copied.waiting ? { waiting: true as const } : {}) };
    } finally {
      this.reserved.delete(id);
      this.copying.delete(id);
      this.joiningWorkspaces.delete(workspace.id);
      // Here, or not copied: what waited for it is answered (by its host, or as a workspace not here).
      arrived();
    }
  }

  /** How a join from the app is going, by the id it gave; null once it is over, or if there is none. */
  joinStatus(progress: string): JoinStatus | null {
    return this.joins.get(progress) ?? null;
  }

  /**
   * A folder that is already there (Open a folder…, or `pnpm dev`'s Scratch): added as it is, made a git repository first if `init`, called
   * `name` (default: the folder's name).
   */
  addFolder(folder: string, init = false, name?: string): Promise<HubWorkspace> {
    return this.serial(async () => {
      this.mayAdd();
      const info = await inspectFolder(folder);
      // Asked to make it a repository (`init`), a folder inside another repository is made one of its own:
      // pnpm dev's Scratch, in a checkout of Kuraa, is never the checkout (a git worktree's, above all).
      const own = !!info.repoRoot && sameFolder(info.repoRoot, info.dir);
      if (init && info.repoRoot && !own) info.repoRoot = null;
      const dir = info.repoRoot ?? info.dir;
      // Windows' folder names ignore case: C:\Users\Ann\notes is c:\users\ann\Notes.
      const same = (a: string) => (process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(dir).toLowerCase() : resolve(a) === resolve(dir));
      const known = this.entries.find((e) => same(e.dir));
      if (known) return this.list().find((w) => w.id === known.id)!;
      // Open in another person's hub on this device (0479): refused, saying whose, before it is listed here.
      await this.claimFolder(dir).catch((e: Error) => {
        throw new HttpError(409, e.message);
      });
      if (!info.repoRoot) {
        if (!init) throw new HttpError(400, `${dir} is not a git repository`);
        // A pointer to a history that is not here (0700: a copy from elsewhere): its files made a workspace as any.
        await dropPointer(dir, this.repositories);
        await initWorkspace(dir, name?.trim() || basename(dir));
        await this.repositoryBeside(dir);
      }
      const label = name?.trim() || basename(dir);
      return this.add({ id: this.freeId(label), name: label, dir, added: new Date().toISOString() });
    });
  }

  /**
   * Open any folder on this computer as a workspace (the owner's Open a folder…).
   * A folder that is not yet a git repository is made one only if `init`; else the
   * answer says so (409), with what the app asks before making it one.
   */
  async openFolder(path: unknown, init: boolean, as?: unknown): Promise<HubWorkspace> {
    this.mayOwn();
    this.mayAdd();
    if (typeof path !== 'string' || !isAbsolute(path)) throw new HttpError(400, 'Choose a folder on this computer');
    if (as !== undefined && as !== 'device' && as !== 'own' && as !== 'claim') throw new HttpError(400, 'Open a copy as a device of yours (device), as a copy of your own (own), or to claim ownership of (claim)');
    let isDir = false;
    try {
      isDir = (await lstat(path)).isDirectory();
    } catch { /* not there */ }
    if (!isDir) throw new HttpError(400, `There is no folder at ${path}.`);
    const info = await inspectFolder(path);
    if (!info.repoRoot && !init) {
      throw Object.assign(new HttpError(409, `${info.dir} does not keep versions yet`), { notRepository: { name: basename(info.dir), path: info.dir, entries: info.entries } });
    }
    if (info.repoRoot) {
      // Its history beside it (0700): a folder moved by hand found again on the list, a duplicate asked about.
      const followed = await this.repositoryFollowed(info.repoRoot, as);
      if (followed) return followed;
      await this.copyMadeOurs(info.repoRoot, as);
    }
    const added = await this.addFolder(info.repoRoot ?? info.dir, !info.repoRoot);
    // To claim ownership of (0738, 0753): opened as this device's copy; the claim is the app's dialog's, on it.
    return added;
  }

  /**
   * A workspace this hub makes keeps its git folder beside its folder (0700), where the hub is so set: not a server's,
   * nor a server device's (0170), whose workspaces are the server's to keep, and never copied by hand.
   */
  private apartFor(): ((dir: string) => Promise<void>) | undefined {
    if (this.o.historyApart === false || this.o.server || this.o.create === false) return undefined;
    return async (dir) => {
      const to = await moveRepositoryOut(dir, this.repositories);
      this.log(`${dir}: its git folder kept beside it, in ${to}`);
    };
  }

  /** A workspace this hub made keeps its git folder beside its folder, where the hub keeps them so (apartFor). */
  private async repositoryBeside(dir: string): Promise<void> {
    await this.apartFor()?.(dir);
  }

  /**
   * What Open a folder… finds of a folder's history kept beside it (0700): moved by hand, the history's record follows,
   * and the list's entry for where it was, returned; a duplicate refused (409, `copied`) until asked to open it as a
   * workspace of one's own, then given a history of its own and nothing of the workspace's sync (0696's `own`).
   */
  private async repositoryFollowed(dir: string, as: CopiedAs | undefined): Promise<HubWorkspace | null> {
    const state = await repositoryState(dir, this.repositories);
    if (state.kind === 'moved') {
      await followMove(dir);
      const was = this.entries.find((e) => sameFolder(e.dir, state.from) || resolve(e.dir) === resolve(state.from));
      if (!was) return null;
      return this.serial(async () => {
        // A host still at the old place (moved while open) closed first: it is opened where the folder is now.
        const h = this.hosts.get(was.id);
        this.hosts.delete(was.id);
        await h?.close().catch(() => undefined);
        was.dir = dir;
        await this.save();
        this.log(`[${was.id}] its folder was moved, from ${state.from} to ${dir}: followed`);
        this.errors.delete(was.id);
        await this.open(was);
        return this.list().find((w) => w.id === was.id)!;
      });
    }
    if (state.kind !== 'duplicate') return null;
    const name = (await readWorkspaceName(dir)) ?? basename(dir);
    if (!as) throw Object.assign(new HttpError(409, `${dir} is a copy of ${state.of}, on the same history`), { copied: { kind: 'duplicate', name, of: state.of, path: dir } });
    if (as !== 'own') throw new HttpError(409, 'A duplicate of a folder on this computer opens as a workspace of your own');
    const to = await separateRepository(dir, this.repositories);
    await makeCopyOurs(dir, 'own');
    this.log(`${dir}: a duplicate of ${state.of}, given a history of its own (${to}) and opened as a workspace of your own`);
    return null;
  }

  /**
   * A folder that is a copy of another device's workspace (0696), before it is added: refused (409) with what it is,
   * for the app to ask how to open it; made this computer's as `as` says. One already on the list is opened as it is.
   */
  private async copyMadeOurs(dir: string, as: CopiedAs | undefined): Promise<void> {
    if (this.entries.some((e) => sameFolder(e.dir, dir))) return;
    const given = this.peerOptions();
    const person = given.person === null ? null : (given.person ?? (await this.keys.readPerson().catch(() => null)) ?? (await this.keys.vouchedHere().catch(() => null)));
    const signing = (given.signing ?? (await this.keys.signingKey())).publicKey.toString('hex');
    const copied = await copiedFolder(dir, { person: person?.id ?? null, signing }, async (workspace) => {
      const e = await this.heldWorkspace(workspace);
      return e && !sameFolder(e.dir, dir) ? { id: e.id, name: e.name } : null;
    });
    if (!copied) return;
    if (!as) throw Object.assign(new HttpError(409, `${dir} is a copy of another device’s workspace`), { copied: { ...copied, path: dir } });
    if (as === 'device' && copied.kind !== 'yours') throw new HttpError(409, 'Only a copy of a workspace you are in, and not on your list already, opens as a device of yours');
    if (as === 'claim' && copied.kind !== 'theirs') throw new HttpError(409, 'Only a copy of a workspace you are not in, and not on your list already, is opened to claim ownership of');
    // To claim ownership of (0738, 0753): this device's copy of it first, as a device anew; its workspace kept, to claim.
    await makeCopyOurs(dir, as === 'claim' ? 'device' : as);
    this.log(`${dir}: a copy of another device's workspace, opened as ${as === 'device' ? 'a device of yours anew' : as === 'claim' ? 'this device’s copy, to claim ownership of' : 'a workspace of your own'}`);
  }

  /**
   * The folders in a folder of this computer (the owner's folder browser): never
   * links (nothing is followed out of a listing), files, or hidden ones unless
   * asked for. Starts at the home folder.
   */
  async folders(path: string | null, hidden = false): Promise<FolderListing> {
    this.mayOwn();
    const home = homedir();
    const dir = resolve(path || home);
    if (path && !isAbsolute(path)) throw new HttpError(400, 'Choose a folder on this computer');
    let entries;
    try {
      if ((await lstat(dir)).isSymbolicLink()) throw new HttpError(400, `${dir} is a link to somewhere else: the app does not follow links`);
      entries = await readdir(dir, { withFileTypes: true });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, `Cannot look in ${dir}: ${(e as NodeJS.ErrnoException).code === 'ENOENT' ? 'there is no folder there' : (e as Error).message}`);
    }
    const folders = entries
      // Dirents describe the entry itself: a link to a folder is a link, not a folder, and is left out.
      .filter((d) => d.isDirectory() && (hidden || !d.name.startsWith('.')))
      .map((d) => ({ name: d.name, path: join(dir, d.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    const up = dirname(dir);
    return { path: dir, parent: up === dir ? null : up, home, folders };
  }

  /** What the Preferences dialog shows: the settings, which flags set, the defaults, and whether code can run. */
  async settingsView(): Promise<SettingsView> {
    this.mayOwn();
    const store = this.o.settings;
    if (!store) throw new HttpError(404, 'This host is set up with flags when it starts');
    const run = this.hostOptions().run;
    const loaded = await this.components.loadComponents();
    const environments: SettingsView['environments'] = await Promise.all([...(loaded?.environments.values() ?? [])].map(async (e) => {
      try {
        return { id: e.id, label: e.label, ...(await e.check(run?.options?.[e.id])) };
      } catch (err) {
        return { id: e.id, label: e.label, available: false, message: (err as Error).message };
      }
    }));
    return {
      settings: store.current,
      fromFlags: store.fromFlags,
      defaults: {
        memory: DEFAULT_POLICY.memory, cpus: DEFAULT_POLICY.cpus, disk: DEFAULT_POLICY.disk,
        saveSeconds: DEFAULT_TIMINGS.flushMs / 1000, versionSeconds: DEFAULT_TIMINGS.idleCommitMs / 1000,
      },
      defaultWorkspaces: resolve(this.defaultRoot()),
      defaultDataDir: store.defaultDataDir,
      environments,
      formats: (this.o.hosts?.types ?? []).map((t) => ({ id: t.id, label: t.label })),
      features: knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests).map((f) => ({ id: f.id, label: f.label, description: f.description ?? '', ...(f.scope !== 'workspace' ? { scope: f.scope } : {}), ...(f.category ? { category: f.category } : {}), ...(f.listedWith ? { listedWith: f.listedWith } : {}) })),
      canAdd: this.canAdd,
      components: this.o.hosts?.components ?? [],
      componentsFolder: this.o.componentsDir ?? null,
      withoutComponents: !!this.o.withoutComponents,
      git: { libgit2: libgitHere(), inUse: gitInUse(store.current.gitProgram) },
    };
  }

  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments (hub-components.ts). */
  acknowledgments(): Promise<Acknowledgment[]> {
    return this.components.acknowledgments();
  }

  /** Add a component from a folder (0196, step 8: Add from a folder…), its owner's alone. */
  addComponent(from: unknown): Promise<SettingsView> {
    return this.components.addComponent(from);
  }

  /** Take a component out of the Components folder (0196, step 8): in use until the app starts again. */
  removeComponent(id: string): Promise<SettingsView> {
    return this.components.removeComponent(id);
  }

  /**
   * Keep new settings (refused, with what is wrong, if a value is), and apply
   * them: every workspace's host is closed, writing and committing its edits,
   * and opened again with them. The address and access code stay the same.
   */
  saveSettings(v: unknown): Promise<SettingsView> {
    return this.serial(async () => {
      this.mayOwn();
      const store = this.o.settings;
      if (!store) throw new HttpError(404, 'This host is set up with flags when it starts');
      // This device's name is PUT /hub/api/device's alone (0332), what it saves PUT /hub/api/saving's (0389), and its
      // features and slots PUT /hub/api/device-features' and device-slots' (0417 §10, §7): a page's settings, loaded before
      // a change of one, never undo it.
      const { deviceName, saveBattery, saveData, deviceFeatures, deviceSlots, pastVersions } = store.saved;
      if (await store.save({ ...(v && typeof v === 'object' ? v : {}), deviceName, saveBattery, saveData, deviceFeatures, deviceSlots, pastVersions })) {
        // The workspaces opened again: each one's repository made anew, with the program or without (hostOptions).
        await this.reconfigure();
      }
      return this.settingsView();
    });
  }

  /** Close every workspace (each writes and commits first) and open them again with the options as they now are. */
  private async reconfigure(): Promise<void> {
    await this.opened();
    const running = [...this.hosts.entries()];
    const reopened = this.reopening(this.entries.map((e) => e.id));
    try {
      this.hosts.clear();
      await Promise.all(running.map(([id, h]) => h.close().catch((e: Error) => this.log(`[${id}] stopping failed: ${e.message}`))));
      if (!this.o.folder) {
        const root = this.rootFor();
        if (root !== this.rootDir) {
          await mkdir(root, { recursive: true });
          this.rootDir = root;
          this.log(`new workspaces now go in ${root}`);
        }
      }
      await Promise.all(this.entries.map((e) => this.open(e).finally(() => reopened.one(e.id))));
    } finally {
      reopened.all();
    }
    this.log('settings applied: every workspace opened again');
  }

  /**
   * Workspaces about to be closed and opened again (settings applied, a component added or built again, a workspace
   * moved): each listed as opening from now until it has been, so that what is asked of one meanwhile waits for its
   * new host, as at start (0103), rather than being told there is no such workspace, and a room's socket is let in
   * once it is open. `one` once a workspace has been opened again (or could not be); `all` once that is over.
   */
  private reopening(ids: string[]): { one(id: string): void; all(): void } {
    const waits = new Map<string, { wait: Promise<void>; done: () => void }>();
    for (const id of ids) {
      let done!: () => void;
      const wait = new Promise<void>((r) => (done = r));
      waits.set(id, { wait, done });
      this.opening.set(id, wait);
    }
    const one = (id: string) => {
      const w = waits.get(id);
      if (!w) return;
      waits.delete(id);
      // Its new opening (open) has taken its place, and is over by now; or, never opened, it is not opening.
      if (this.opening.get(id) === w.wait) this.opening.delete(id);
      w.done();
    };
    return { one, all: () => [...waits.keys()].forEach(one) };
  }

  /** Take a workspace off the list and close it. Its folder stays as it is. */
  remove(id: string, o: { putAway?: boolean } = {}): Promise<PutAway | null> {
    return this.serial(() => this.removeNow(id, o));
  }

  /**
   * remove, in the hub's turn. `putAway` (0545): its folder too, once its host has closed (its edits written and
   * committed): to the system's Trash, else kept by the hub for thirty days; where it went said back.
   */
  private async removeNow(id: string, o: { putAway?: boolean } = {}): Promise<PutAway | null> {
    {
      this.mayAdd();
      const e = this.entries.find((x) => x.id === id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      await this.opening.get(id);
      // Your other computers told it is no longer here (0376): the workspace's id and this device's key in it.
      const node = this.hosts.get(id)?.host.peers?.node;
      const was = node ? { workspace: node.ws.id, key: node.myKey } : null;
      await this.hosts.get(id)?.close();
      this.hosts.delete(id);
      this.errors.delete(id);
      if (was) void this.yours?.removed(was.workspace, was.key);
      this.entries = this.entries.filter((x) => x !== e);
      await this.save();
      // Told (0629): what was sent back from its imports goes with it (0613 L22), its documents no longer found by the
      // system's search.
      void this.here.tell({ kind: 'removed', workspace: id });
      // Its folder gone (deleted, or moved where it was not found): its history beside it, the last of it here, put
      // away as a folder is (the Trash, else kept thirty days), never left in .kuraa/repositories for no one (0700).
      if (!existsSync(e.dir) && e.repository && existsSync(e.repository)) {
        const went = await putAway(e.repository, { trash: this.platform.get('trash'), kept: keptFolderOf(this.registry), log: (m) => this.log(m) }).catch((err: Error) => {
          this.log(`[${e.id}] its history stays in ${e.repository}: ${err.message}`);
          return null;
        });
        if (went) this.log(`[${e.id}] its folder gone, its history ${'trash' in went ? 'put in the Trash' : 'kept' in went ? `kept ${KEPT_DAYS} days as ${went.kept}` : 'gone already'}`);
      }
      if (!o.putAway) {
        this.log(`removed workspace ${e.name} from the list (its folder stays: ${e.dir})`);
        return null;
      }
      // Its history kept beside it (0700) goes with it, back in it: the Trash, or the kept folder, holds it whole.
      await bringRepositoryIn(e.dir).catch((err: Error) => this.log(`[${e.id}] its history stays beside its folder: ${err.message}`));
      const went = await putAway(e.dir, { trash: this.platform.get('trash'), kept: keptFolderOf(this.registry), log: (m) => this.log(m) });
      this.log(`removed workspace ${e.name} from the list, its folder ${'trash' in went ? 'in the Trash' : 'kept' in went ? `kept ${KEPT_DAYS} days as ${went.kept}` : 'gone already'}`);
      return went;
    }
  }

  /** Whether this device holds work of a workspace no other device is known to hold (0402, 0545: said before its folder is put away). */
  async onlyHereOf(id: string): Promise<boolean> {
    await this.opened();
    const peers = this.openHost(id).host.peers;
    return ((peers ? await peers.onlyHere().catch(() => ['?']) : ['?']).length > 0);
  }

  /**
   * Why a workspace may not be deleted (0545), in words for people; null where it may: you are its owner and alone in
   * it, and no server holds it (a server taken out deletes its copy once it hears so from a device of the workspace, which
   * none would be any more: it is taken out first, by hand, and deleting waits till then). One that does not sync is yours alone.
   */
  private async whyNotDelete(id: string): Promise<string | null> {
    const peers = this.openHost(id).host.peers;
    if (!peers) return null;
    const info = await peers.people();
    const others = info.people.filter((p) => !p.you);
    if (others.length) return `Others are in it: ${others.map((p) => p.name ?? 'someone').join(', ')}. Delete only a workspace you are alone in; to stop using this one, leave it.`;
    if (info.founded && info.owner && !info.people.some((p) => p.you && p.id === info.owner)) return 'Only its owner deletes a workspace.';
    const servers = info.servers ?? [];
    if (servers.length) return `${servers.map((s) => s.name).join(', ')} ${servers.length === 1 ? 'holds' : 'hold'} a copy. Take ${servers.length === 1 ? 'it' : 'them'} out of the workspace first (People, then the server, then Remove from workspace…), so ${servers.length === 1 ? 'it deletes its' : 'they delete their'} copy, then delete the workspace.`;
    return null;
  }

  /** Why a workspace may not be deleted here (0545), asked before the page leaves it; null where it may. */
  async mayDelete(id: string): Promise<string | null> {
    await this.opened();
    this.mayOwn();
    this.mayAdd();
    await this.opening.get(id);
    const why = await this.whyNotDelete(id);
    if (why) return why;
    return this.hosts.get(id)?.host.peers && !this.yours ? 'Your other computers could not be told, as your settings are not kept here. Take it off each computer instead (Remove this device from this workspace…).' : null;
  }

  /**
   * Delete a workspace (0545): you its owner, alone in it, no server holding it (whyNotDelete). Your other computers
   * told (your store's entry says so), who put their copies away as they hear; this one's put away now. Where it went said back.
   */
  async deleteWorkspace(id: string): Promise<PutAway | null> {
    await this.opened();
    return this.serial(async () => {
      this.mayOwn();
      this.mayAdd();
      await this.opening.get(id);
      const why = await this.whyNotDelete(id);
      if (why) throw new HttpError(409, why);
      const node = this.hosts.get(id)?.host.peers?.node;
      // Said first: a computer of yours that hears of it later puts its copy away then.
      if (node) {
        // Only read here (0582: pnpm dev) is as not kept: the list is the keeper's to change.
        if (!this.yours || this.you?.readOnly) throw new HttpError(409, 'Your other computers could not be told, as your settings are not kept here. Take it off each computer instead (Remove this device from this workspace…).');
        await this.yours.deleted(node.ws.id);
      }
      const went = await this.removeNow(id, { putAway: true });
      this.log(`deleted workspace ${id}`);
      return went;
    });
  }

  /** A workspace deleted on another computer of yours (0545), by its workspace id: put away here, where you are alone in it here too. */
  private async deletedElsewhere(workspace: string): Promise<void> {
    await this.opened();
    for (const e of [...this.entries]) {
      if (!existsSync(e.dir) || (await repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null)) !== workspace) continue;
      if (this.hosts.has(e.id)) {
        const why = await this.whyNotDelete(e.id).catch((err: Error) => err.message);
        if (why) return void this.log(`[${e.id}] deleted on another computer of yours, but kept here: ${why}`);
      }
      await this.remove(e.id, { putAway: true });
      this.log(`[${e.id}] deleted on another computer of yours: put away here too`);
    }
  }

  /**
   * Move a workspace's folder out of one a cloud storage service keeps (0103),
   * into the folder new workspaces go in (refused if a service keeps that one
   * too). Its host is closed first, writing and committing its edits, and opened
   * again where it now is. Its devices find it as before: what it is, and who,
   * is in its repository, which moves with it.
   */
  move(id: string): Promise<HubWorkspace> {
    return this.serial(async () => {
      this.mayOwn();
      this.mayAdd();
      const e = this.entries.find((x) => x.id === id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      await this.opening.get(id);
      const from = e.dir;
      const service = await cloudService(from);
      if (!service) throw new HttpError(400, `${e.name} is not in a folder a cloud storage service keeps: it stays where it is`);
      const into = this.root;
      const intoService = await cloudService(into);
      if (intoService) throw new HttpError(409, `New workspaces go in ${into}, which ${intoService} keeps too. Choose another folder for them in Settings, then move ${e.name}.`);
      await mkdir(into, { recursive: true });
      const to = freeFolder(into, basename(from));
      const h = this.hosts.get(id);
      const reopened = this.reopening([id]);
      try {
        this.hosts.delete(id);
        await h?.close();
        try {
          await moveFolder(from, to);
        } catch (err) {
          await this.open(e); // where it was, as it was
          throw new HttpError(500, `Could not move ${e.name} to ${to}: ${(err as Error).message}`);
        }
        e.dir = to;
        await this.save();
        this.log(`moved workspace ${e.name} out of ${service}: from ${from} to ${to}`);
        await this.open(e);
      } finally {
        reopened.all();
      }
      return this.list().find((w) => w.id === id)!;
    });
  }

  /** The host of a workspace, by id. */
  hostOf(id: string): KeptHost | undefined {
    return this.hosts.get(id);
  }

  // HTTP ----------------------------------------------------------------------

  private handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    return hubRequest(this, this.forRoutes, req, res);
  }

  /** What the hub's routes (hub-routes.ts) are given of its own. */
  private readonly forRoutes: HubOwn = {
    mayOwn: () => this.mayOwn(),
    mayYours: () => this.mayYours(),
    mayServerDevice: () => this.mayServerDevice(),
    mayAdd: () => this.mayAdd(),
    entries: () => this.entries,
    you: () => this.you,
    servers: () => this.servers,
    keys: () => this.keys,
    readOwnIds: () => this.readOwnIds(),
    shown: (w) => this.shown(w),
    deviceServers: () => this.deviceServers(),
    keysHere: () => this.person.keysHere(),
    signInAgain: (line, o) => this.person.signInAgain(line, o),
    signInPreview: (line) => this.person.signInPreview(line),
    log: (m) => this.log(m),
    gate: () => this.gate,
    pass: (req, res, id, path) => this.passing.pass(req, res, id, path),
    personHere: () => this.person.personHere(),
    renderPages: () => this.components.renderPages,
  };

  /** What a server's part is given of this hub (ServerHub). */
  private readonly forServer: ServerHub = {
    root: () => this.root,
    entries: () => this.entries,
    list: () => this.list(),
    peersOf: (id) => this.hosts.get(id)?.host.peers ?? null,
    opening: (id) => this.opening.has(id),
    waiting: (id, until) => void this.opening.set(id, until),
    open: (e) => this.open(e),
    error: (id) => this.errors.get(id),
    add: (e) => void this.entries.push(e),
    remove: async (id) => void (await this.remove(id)),
    save: () => this.save(),
    closing: () => this.closing,
    log: (m) => this.log(m),
  };

  /** How many joins are under way (a server's update waits for them: 0099). */
  get joinsUnderWay(): number {
    return this.joiningNow;
  }

  private joiningNow = 0;

  /** A workspace of the hub's, open, and its name; refused where it is still opening, or not the hub's. */
  private openHost(id: string): { host: Host; name: string } {
    const h = this.hosts.get(id);
    const e = this.entries.find((x) => x.id === id);
    if (!h || !e) throw new HttpError(this.openingWait(id) ? 503 : 404, this.openingWait(id) ? 'That workspace is still opening' : `No workspace ${id}`);
    return { host: h.host, name: e.name };
  }

  /** Stop every workspace; `saved` once all of them have written and committed their open edits (0131). */
  /** Watch each component an author is making (0196, step 11), and load it again when its built files change. */
  watchComponents(dev: Map<string, LoadedComponents>): void {
    this.components.watchComponents(dev);
  }

  /** A component an author is making, loaded again, every workspace opened again. */
  reloadComponent(dir: string): Promise<void> {
    return this.components.reloadComponent(dir);
  }

  /**
   * The workspaces with work no other device is known to hold (0402: before their copies are removed from the device):
   * each by id and name. One that does not sync has nothing elsewhere.
   */
  async onlyHere(): Promise<{ id: string; name: string }[]> {
    await this.opened();
    const out: { id: string; name: string }[] = [];
    for (const e of this.entries) {
      const peers = this.hosts.get(e.id)?.host.peers;
      const only = peers ? await peers.onlyHere().catch(() => ['?']) : ['?'];
      if (only.length) out.push({ id: e.id, name: e.name });
    }
    return out;
  }

  /**
   * Its person leaving the device (0402: signing out, or another signing in), before the hub closes: their devices told
   * not to wake it any more, the system's notifications and search cleared of theirs, and with `remove`, their
   * workspaces taken off the list. With `deleteKeys` (step 3), this device's signing key revoked by their identity, said
   * in every workspace, and their credentials forgotten (the system's key store's too, by their name), and each
   * workspace's device key taken out of the store (0696 step 2), its folder opened again being no longer this computer's
   * device; their key files are the device's to delete once the hub has closed. What was left: the folders taken off,
   * and who they were.
   */
  async leave(o: SwitchOptions = {}): Promise<Left> {
    await this.services.stopWake();
    const away = o.deleteKeys ? await this.person.letKeysGo(o.revocation).catch((e: Error) => (this.log(`your keys: ${e.message}`), undefined)) : undefined;
    const deviceKeys = o.deleteKeys ? await Promise.all(this.entries.map((e) => repositoryAt(e.dir).gitDir().then((g) => join(g, 'kuraa'), () => null))) : [];
    // Theirs alone (0479): the others signed in on this device keep their own.
    await this.services.clearNotifications();
    // The parts for them told (0629: the system's search stops giving, and forgets what it gave), a while at most.
    await this.here.tell({ kind: 'left' }, { waitMs: 5000 });
    const dirs: string[] = [];
    for (const e of o.remove ? [...this.entries] : []) {
      await this.remove(e.id).then(() => dirs.push(e.dir), (err: Error) => this.log(`[${e.id}] could not be taken off the list: ${err.message}`));
    }
    for (const stateDir of deviceKeys) if (stateDir) await forgetDeviceKey(stateDir).catch((e: Error) => this.log(`a device key stays in the key store: ${e.message}`));
    // Last, so that nothing given since is left: the next person's hub gives its own anew.
    await this.services.clearSearch();
    return { dirs, ...(away ? { away } : {}) };
  }

  /** No longer naming your devices' X-Wing keys in acts (constructor). */
  private readonly stopNamingXwings: () => void;

  async close(o: CloseOptions = {}): Promise<void> {
    this.closing = true;
    const began = Date.now();
    // What it waited for before its workspaces began stopping, and on them, said once it has stopped (0774).
    const parts = new StopParts();
    this.holderCarries?.();
    this.holderCarries = null;
    // Each open workspace's row on the closing page at once (0412): its host says `saving` only once what is under way
    // below has been waited for, and until then the page showed nothing being saved.
    for (const [id, h] of this.hosts) o.step?.({ phase: 'saving', workspace: id, name: h.host.name });
    // Joins and copies under way told to stop (0613 M7): each ends soon, its folder taken away, and opens nothing.
    this.stopping.abort();
    this.services.close();
    this.across.close();
    this.stopMemoryWatch?.();
    this.stopNamingXwings();
    this.renderPage?.close();
    this.components.close();
    this.o.server?.stop();
    clearInterval(this.yoursTimer);
    clearInterval(this.accountTimer);
    this.accountServer.stop();
    this.givenLinks.stop();
    this.settingsKeys?.close();
    const closed =new Promise<void>((r) => (this.server ? this.server.close(() => r()) : r()));
    this.server?.closeAllConnections();
    this.passing.closeSockets();
    await parts.time('its server', closed);
    // Joins and copies under way waited for (0613 M7), then what was asked of the list before it closed: none opens a
    // host from now on (openNow), so none is left open once the others are closed.
    await parts.time('joins and copies under way', Promise.allSettled([...this.underWay]));
    await parts.time('what was asked of its list', this.serial(async () => undefined));
    // A workspace still opening is let finish, and closed with the others; your identity being named, too.
    await parts.time('workspaces still opening', this.opened());
    await parts.time('your identity being named', this.person.naming);
    const saves: Promise<void>[] = [];
    const stops = [...this.hosts.entries()].map(([id, h]) => {
      let saved!: () => void;
      saves.push(new Promise<void>((r) => (saved = r)));
      const step = o.step && ((s: CloseStep) => o.step!({ ...s, workspace: id, name: h.host.name }));
      return h
        .close({ saved, step, quitting: o.quitting })
        .catch((e: Error) => {
          this.log(`[${id}] stopping failed: ${e.message}`);
          step?.({ phase: 'done' });
        })
        .finally(saved);
    });
    void Promise.all(saves).then(() => o.saved?.());
    await parts.time(
      'its workspaces',
      Promise.all([...stops, this.you?.close({ quitting: o.quitting }).catch((e: Error) => this.log(`your settings: stopping failed: ${e.message}`)), this.servers?.close()]),
    );
    this.log(`stopped in ${Date.now() - began} ms${o.quitting ? ', quitting' : ''}${parts.said()}`);
    this.hosts.clear();
    // Its folders no longer held by it (0613 L22): the module's list keeps no closed hub reachable.
    for (const [k, h] of heldFolders) if (h === this) heldFolders.delete(k);
  }
}

export interface RunningHub {
  hub: Hub;
  url: string;
  token: string;
  close(o?: CloseOptions): Promise<void>;
}

export { isLoopback };

/** Start a hub on a folder of workspaces. */
export async function startHub(options: HubOptions): Promise<RunningHub> {
  startLibgitThread();
  // The components named and those in the Components folder (0196, steps 3 and 8), loaded once for every workspace's host, so that the hub lists their features.
  const from = { folder: options.componentsDir, without: options.withoutComponents };
  let hosts = options.hosts || options.componentsDir ? await withComponents(options.hosts ?? {}, from) : options.hosts;
  // Those an author is making (step 11), each kept apart, so that it can be loaded again.
  const dev = new Map<string, LoadedComponents>();
  for (const dir of options.withoutComponents ? [] : options.componentsDev ?? []) {
    const loaded = await loadComponents([resolve(dir)], { tolerant: true, from: 'flag', loaded: loadedIds(hosts ?? {}) });
    dev.set(resolve(dir), loaded);
    hosts = withLoaded(hosts ?? {}, loaded);
  }
  const hub = new Hub(hosts ? { ...options, hosts } : options);
  hub.watchComponents(dev);
  return { hub, url: localUrl(await hub.start()), token: hub.token, close: (o) => hub.close(o) };
}

/** A folder in `parent` called `name`, or `name 2`, `name 3`… if there is one already. */
function freeFolder(parent: string, name: string): string {
  let to = join(parent, name);
  for (let i = 2; existsSync(to); i++) to = join(parent, `${name} ${i}`);
  return to;
}

/**
 * Move a folder: renamed, if it stays on the same disk; else copied, and the
 * original removed only once the copy is whole (a copy that fails is removed instead).
 */
async function moveFolder(from: string, to: string): Promise<void> {
  try {
    return await rename(from, to);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
  }
  try {
    await cp(from, to, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true, verbatimSymlinks: true });
  } catch (e) {
    await rm(to, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  await rm(from, { recursive: true, force: true, maxRetries: 5 });
}

/** Whether two paths are the same folder (links followed; on Windows, case aside). */
function sameFolder(a: string, b: string): boolean {
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  const [x, y] = [real(a), real(b)];
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}
