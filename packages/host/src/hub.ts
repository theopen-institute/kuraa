// A hub: one server, one address and token, for workspaces (see
// docs/decisions/0029-hub.md and 0030-one-kind-of-server.md). Every server is
// one: `kuraa-host --workspaces <folder>` holds many and lets people add more;
// `kuraa-host --dir <folder>` holds that one folder, and nothing is added.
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
import hcrypto from 'hypercore-crypto';
import { existsSync, readFileSync, realpathSync, watch, type FSWatcher } from 'node:fs';
import { cp, lstat, mkdir, readdir, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { deviceLabel, unnamedDevice } from './peers/config.js';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatServices } from '@kuraa-writer/formats/host';
import { HostFeatures, knownFeatures } from './features.js';
import { acknowledgmentsOf, type Acknowledgment } from '@kuraa-writer/kernel';
import { CODE_POINTS, DEFAULT_POLICY, type RendererPage } from '@kuraa-writer/run-kit';
import { DEFAULT_TIMINGS, type CloseOptions, type CloseStep, type Host, type HostOptions } from './host.js';
import { HttpError } from './errors.js';
import { accountLentFor } from './serverAccount.js';
import { gitInUse, libgitHere, repositoryAt } from './repositoryAt.js';
import { KEPT_DAYS, keptFolderOf, putAway, sweepKept, type PutAway } from './putAway.js';
import { keepToOwner, renameOver, reservedName, writeAtomic } from './files.js';
import { serialQueue } from './serial.js';
import { localUrl, MAX_BODY, personRequest, readBody, readChecked, redeemed, requestUrl, sameToken, send, serveStaticFrom, tokenOf, WORDS_SHOWN_HERE } from './http.js';
import { isPairCode } from './words.js';
import { moveAcross, moveAllAcross, type MovedAcross, type MovedAllAcross } from './move-across.js';
import type { OtherWorkspaces } from '@kuraa-writer/host-kit';
import { keepYourStyle, removeYourStyle, stylesOf, styleFilesOf } from './other-styles.js';
import { importDocument, importsIn, importStanding, isSourceOf, readImport, sendComments, updateImport, workspaceKeys, type ImportedHere, type ImportStanding } from './imports.js';
import { body, checked, opaque, personOf } from './input.js';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { z } from 'zod';
import { DEFAULT_SAVE_CHOICES, SAVE_CHOICES, type SaveChoices } from '@kuraa-writer/feature-kit';
import { NO_PLATFORM, type Platform } from '@kuraa-writer/platform-kit';
import { FEATURE_ID, NOTIFICATIONS_FEATURE, isDeviceSlot, type FeatureStatus, type Notice } from '@kuraa-writer/feature-kit';
import { Notices } from './notices.js';
import { corsHeaders, gateFor, hostAllowed, isLoopback, refuseHost, upgradeAllowed, type RequestGate } from './origins.js';
import { cleanName, initWorkspace, inspectFolder, readWorkspaceName } from './workspace.js';
import type { PeerOptions, Peers } from './peers/peers.js';
import type { KeyPair } from './keys.js';
import type { JoinProgress } from './peers/join.js';
import type { PeerNode } from './peers/node.js';
import { decodeLink } from './peers/invite.js';
import { startHost, joinWorkspace, copyFromDevice, type KeptHost } from './index.js';
import { copyFromBackup, Unreached } from './peers/join.js';
import { NON_INTERACTIVE } from './git.js';
import { runProviders, type RunProviders } from './run-providers.js';
import { RenderPage, renderPagePrograms, serveRenderTool } from './render-page.js';
import type { OpaqueRunner } from './peers/pairing.js';
import { RENDER_PAGE_PATH, RENDER_TOOLS_PATH } from '@kuraa-writer/kernel/render-wire';
import { loadComponents, loadedIds, manifestProblem, serveComponentFile, withComponents, withLoaded, type LoadedComponents } from './component-packages.js';
import type { RunOptions } from './runner.js';
import { fromSettings, type SettingsStore, type SettingsView } from './settings.js';
import { DeviceBudget, paced, type Paced } from './budget.js';
import { DeviceMemory, looksItself, watchAvailable } from './memory.js';
import { personTag, SystemSearch } from './systemSearch.js';
import { SyncWatch, troubleOf } from './syncNotices.js';
import { cloudService } from './cloud.js';
import { programsHere } from './programs.js';
import { YouKeeper, type YouKeeperOptions } from './youStore.js';
import { YourWorkspaces, readSeatEntry, readSeatOffered, shownBackup, type ComputersKnown, type HeldHere, type Offered, type SeatEntry, type SeatOffered, type YoursNow } from './yourWorkspaces.js';
import { NOT_A_COMPUTER, yoursAskMessage, yoursNonce, type YoursAsk } from './peers/yoursAsk.js';
import { YourServers, type ServerShown } from './yourServers.js';
import { homePersonFile, identityAct, identityUnderApp, pastedFor, keysTogether, personAt, personFile, personHere, readIdentityLine, readRecoveryLine, revokedFile, revokedKeys, youOfLine, type KeysKnown, type PersonAt } from './peers/person.js';
import { keepSealKey } from './sealing.js';
import { backupSignIn, takeShared } from './shared-credentials.js';
import { backupMakers, backupOffers, makeBackup, type BackupMade, type BackupOffer } from './backupMaking.js';
import { SettingsKeys } from './settingsKeys.js';
import { readEveryKept } from './credentialed.js';
import { credentialsIn, forgetCredentials, keyStorePrefix, useKeyStore } from './credentials.js';
import { FIRST } from './devicePeople.js';
import type { Left, PeopleOnHub, SwitchOptions } from './deviceHub.js';
import { errorBody } from './error-kinds.js';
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
  hosts?: Omit<HostOptions, 'dir' | 'token' | 'personFile' | 'host' | 'port' | 'staticDir' | 'label' | 'peers' | 'init' | 'invites' | 'managePerson' | 'manageOnline' | 'personChanged' | 'knownKeys' | 'keysSeen' | 'secretsAnew' | 'nameKey' | 'lostKey' | 'recovered' | 'settingsKeyAnew' | 'comeBack' | 'youSource' | 'youJoin' | 'run' | 'requests'> & {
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
  deviceKeyFor?: (workspace: string) => Promise<KeyPair>;
  /** How long a copy of one of your workspaces waits for your computers that hold it before it comes from its backup (0445). */
  yoursReachMs?: number;
  /**
   * false: no owner's features, though it listens on this computer alone (0170:
   * a seat, used from a browser through its server, whose settings, folders and
   * identity are not its person's to change from the app).
   */
  owner?: boolean;
  /**
   * A seat's (0382): its person keeps personal backups from it, as from a computer of theirs, with tokens they give it,
   * kept in `credentials` (HostOptions.seatBackups).
   */
  seatBackups?: { credentials: string };
  /**
   * A seat's (0385, 0427 §5): the credentials its person keeps in it (their devices' pairings, a feature's that says
   * `seat: true`), as on a computer of theirs, kept in `folder` (HostOptions.seatCredentials); the devices let go of as
   * the hub stops.
   */
  seatCredentials?: { folder: string };
  /**
   * On a device that several people use (0402): whose hub this is (their folder; `FIRST` for the first person), the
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
   * Where the system's search keeps its record, and whose documents it holds (0402; 0479: each person's own, in their
   * data, their documents given as theirs). Default: beside the list; whose, the hub's person's (`people`).
   */
  systemSearch?: { file: string; owner: string };
  /** false: no new workspace is made here (0170: a seat holds what its person is in, or joins by a link). */
  create?: boolean;
  /** What this hub's devices are called in workspaces they join or copy (0170: a seat, not the computer's own name, which its server has). */
  deviceName?: string;
  /**
   * Your settings' workspace (0205): its folder, beside your identity (youDir). Kept by the hub of the computer you
   * run Kuraa on (the desktop app, `pnpm host`), only while it is its owner's (0047) and not a server's; off without.
   * On a seat (0384), `seat`: kept for its person, joined from their computer or founded by their browser's key; its
   * page asks for them though it is not the hub's owner; nothing sealed is opened, and no workspaces are listed (0376).
   */
  you?: { dir: string; seat?: NonNullable<YouKeeperOptions['seat']>; readOnly?: boolean };
  /**
   * A seat's (0539): the server it is on, as its pairing words name it (its name, its key) and as it counts the seat's
   * person (its owner, an admin, or neither), for Settings › You › Your servers in their browser.
   */
  seatServer?: () => SeatServer | null;
  log?: (m: string) => void;
}

/** The server a seat is on (0539), as its person's page is told it. */
export interface SeatServer {
  name: string;
  /** Its key (0099), as hex: as your servers are kept by it in your settings. */
  key: string;
  /** What it counts the seat's person as (0451): none where it counts them neither its owner nor an admin. */
  role: 'owner' | 'admin' | null;
}

/**
 * Your servers as a seat's page is told them (0539): the server it is on, whether you paired it (its key in your
 * settings), and how many others you did; none of what is sealed (their names, how they are reached, the pairings),
 * which your computers alone open.
 */
export interface SeatServers {
  here: (SeatServer & { paired: boolean }) | null;
  others: number;
}

/**
 * A workspace as a device of it on this computer knows it (0170), for a seat to
 * copy (copyFrom): what copyFromDevice is given.
 */
export interface DeviceSource {
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
  from: { key: string; name: string; tcp?: string };
  name: string;
}

/**
 * What a server's part (@kuraa-writer/server's hub-server.ts, 0311) is given of the hub it runs in: the workspaces it holds,
 * each one's peers, and letting one go.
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
  /** Off the list, its host stopped; its folder left (the server's to take away). */
  remove(id: string): Promise<void>;
  save(): Promise<void>;
  log(m: string): void;
}

/** A server's part (0311: @kuraa-writer/server's): its own routes, and what it does each minute. */
export interface ServerRole {
  /** Given what it needs of the hub, as the hub starts, before anything else. */
  attach(hub: ServerHub): void;
  /** A request to its API (under /hub/api/, the access code checked): true where it answered; joining is the hub's. */
  api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean>;
  /** Once a minute while it runs. */
  sweep(): Promise<void>;
}

/** A workspace as the hub keeps it. */
export interface Entry {
  id: string;
  name: string;
  dir: string;
  added: string;
  /** A server's (0121): when it found its owner had taken it out; its copy kept a while (keepRemovedMs), then deleted. */
  removedAt?: string;
}

/** What a server answers to anything but its own few routes (0099). */
const HEADLESS = 'This is a Kuraa server: it serves no app, and shows nothing of the workspaces it holds (its `server list` command says which)';

/** The id the app gives a join, to ask how it is going by. */
const JOIN_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Comments sent back from imports (0415, step 3): so long after a commit (a burst of them once), after a workspace
 * opens, and after the document they go to was open. */
/** How long a copy of one of your workspaces waits for a computer of yours to answer, where a backup is there to fall back on (0445). */
const YOURS_REACH_MS = 15_000;
/** How old a seat's ask for your workspaces may be when a computer of yours answers it (0467): its passkey waited for too. */
const SEAT_ASK_MS = 5 * 60_000;
/** A seat with no present key of its person's (0174): it cannot ask your computers in your name (0467). */
const SEAT_NO_PRESENT_KEY = 'This browser has no key of yours to confirm with, so your other devices cannot be asked from here. Sign in here again from the Kuraa app.';
/** A seat no computer of its person's is connected to now (0467). */
const SEAT_NONE_CONNECTED = 'None of your computers is connected now. Open Kuraa on one, then ask again.';
const SEND_BACK_MS = 2_000;
const SEND_BACK_FIRST_MS = 10_000;
/** Why nothing is added or opened while a hub closes (0613 M7). */
const CLOSING = 'Kuraa is closing: try again once it has started again';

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
const SEND_BACK_LATER_MS = 30_000;

/** Joining by a link (input.ts): the link, said in `missing` if it is not there, and the id the page follows the join by, if it made a good one. */
const joinIn = (missing: string) => body({
  invitation: z.string({ error: missing }).refine((v) => v.trim() !== '', { error: missing }),
  progress: z.string().regex(JOIN_ID).optional().catch(undefined),
});

/** Whether a repository is a workspace shared between devices: it has a workspace id and secret (peers/identity.ts). */
async function shared(dir: string): Promise<boolean> {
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
  /** Copying: how far, as git says it. */
  copied?: string;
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
export const SEAT_OWNER_OFF = 'You are signed in to a server: its settings and folders are for whoever runs it, and your identity is managed on your own computer.';

/** An id and folder name from a name: lowercase letters, digits and hyphens. */
export function slugOf(name: string): string {
  const slug = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  // A folder Windows could not make (con, nul, …) gets a word more.
  return !slug ? 'workspace' : reservedName(slug) ? `${slug}-workspace` : slug;
}

export class Hub {
  private entries: Entry[] = [];
  private readonly hosts = new Map<string, KeptHost>();
  /** Your settings' workspace (0205), where this hub keeps it; on no list, at no address. */
  private you: YouKeeper | null = null;
  /** The workspaces you are in, listed in your settings for your other computers (0376), where this hub keeps them. */
  private yours: YourWorkspaces | null = null;
  /** The servers paired with you (0442), listed in your settings, where this hub keeps them. */
  private servers: YourServers | null = null;
  /** Your settings key, from one computer of yours to another (0454). */
  private settingsKeys: SettingsKeys | null = null;
  private yoursTimer: ReturnType<typeof setInterval> | undefined;
  /** Your identity being named as your settings say (nameIdentity): one after another. */
  private naming: Promise<void> = Promise.resolve();
  private readonly errors = new Map<string, string>();
  /** Workspaces opening, by id: what is asked of one waits for it (0103). */
  private readonly opening = new Map<string, Promise<void>>();
  /** The cloud storage service keeping each workspace's folder, by id, where one does (0103). */
  private readonly clouds = new Map<string, string>();
  private server: Server | null = null;
  readonly token: string;
  private rootDir: string;
  private readonly registry: string;
  /** WebSockets handed to workspaces, and those waiting for theirs to open: closed with the hub (the server does not track them). */
  private readonly sockets = new Set<import('node:net').Socket>();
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
  private readonly keys: PersonAt;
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
    this.keys = personAt(this.personFile);
    // One of the device's own people (0402, 0479): their identity's key and credentials named by their folder in the key store.
    if (o.people) personHere(this.personFile, keyStorePrefix(o.people.folder), (m) => this.log(m));
    this.personDir = o.people ? dirname(this.personFile) : null;
    // An empty access code is what git sends with no password (kuraa:), and what a room could send: anyone would be let in.
    if (o.token !== undefined && !o.token.trim()) throw new Error(EMPTY_TOKEN);
    this.token = o.token ?? randomBytes(18).toString('base64url');
    this.gate = gateFor(o.host ?? '127.0.0.1', o.allowOrigins);
    this.renderPage = o.renderPage ? new RenderPage({ allowed: (t) => sameToken(t, this.token), log: (m) => this.log(m), served: () => renderPagePrograms(this.renderPages) }) : null;
    this.budget = o.budget ?? new DeviceBudget();
    this.memory = o.memory ?? new DeviceMemory();
    // Memory looked at by the host itself where no app says it is short (0401).
    if (looksItself()) this.stopMemoryWatch = watchAvailable(this.memory);
    this.platform = o.platform ?? NO_PLATFORM;
    // The person's credentials in the system's key store (0391, step 4), where the app offers one: never a server's.
    const keyStore = o.server ? null : this.platform.get('keyStore');
    if (keyStore) useKeyStore(keyStore, (m) => this.log(m));
    // Under a device's app, the identity's key is kept in its key store, or nowhere (0454); a host with no app, in its file.
    if (!o.server) identityUnderApp(!!o.platform);
    this.notices = new Notices({
      platform: this.platform,
      // Whose they are (0479): a click opens them as their person's, and signing out clears theirs alone.
      person: () => this.personWord,
      you: async () => (this.you ? this.you.read() : null),
      // A device's feature (0417 §10): on where this device has it on, whichever workspace it is of. Not a server's: whose
      // they are is its people's, each told on their own devices.
      on: () => !this.o.server && this.deviceFeatureOn(NOTIFICATIONS_FEATURE),
      tellPages: (ws, n) => {
        const changes = this.hosts.get(ws)?.host.changes;
        if (!changes?.size) return false;
        changes.feature(NOTIFICATIONS_FEATURE, { notification: n } as never);
        return true;
      },
      log: (m) => this.log(m),
    });
    // Sync trouble that lasts (0391), looked for on the hub's own clock (a page may be open or not): every ten minutes,
    // half-hourly while saving battery, not while offline. Not a server's (its notices are its people's).
    if (!o.server) {
      this.syncClock = paced(() => this.lookForSyncTrouble(), () => {
        const b = this.budget.budget();
        return !b.online ? null : b.battery === 'save' ? 30 * 60_000 : 10 * 60_000;
      }, 10 * 60_000);
      this.budget.onBudget(() => this.syncClock?.again());
    }
    this.budget.setChoices(this.saveChoices());
    // Said in the log as it changes: what the host does on its own is paced by it.
    this.budget.onBudget((b) => {
      const saving = [b.battery === 'save' ? 'battery' : null, b.data === 'save' ? 'data' : null].filter(Boolean).join(' and ');
      this.log(`this device saves ${saving || 'nothing'} now${b.online ? '' : ', and is offline'}`);
    });
  }

  /** What the device saves (0389): the app's facts and this device's choices, given to every workspace's host. */
  readonly budget: DeviceBudget;
  /** What the device says of its memory (0401), given to every workspace's host; and the hub's own look, stopped. */
  readonly memory: DeviceMemory;
  private stopMemoryWatch: (() => void) | null = null;

  /** What the device's app offers the host of the platform (0391): nothing where there is no app. */
  readonly platform: Platform;

  /** What the person hears of while Kuraa is not in front (0391): the system's notifications, where they want them. */
  readonly notices: Notices;

  /** Each workspace's sync trouble as seen (0391), told once it has lasted. */
  private readonly syncWatch = new SyncWatch();
  private syncClock: Paced | null = null;

  /** Every open workspace's sync trouble, told where it has lasted an hour (0391). */
  private async lookForSyncTrouble(): Promise<void> {
    const names = new Map(this.list().map((w) => [w.id, w.name]));
    for (const [id, running] of this.hosts) {
      const h = running.host;
      const status = h.peers ? await h.peers.status().catch(() => null) : null;
      const errors: string[] = [];
      for (const t of (await h.backups?.list().catch(() => [])) ?? []) if (t.error) errors.push(t.error);
      const told = this.syncWatch.look(id, troubleOf(status, errors));
      if (told) await this.notices.say(id, { kind: 'sync', title: `${names.get(id) ?? 'A workspace'} is not syncing`, body: told.line, tag: `sync:${id}` });
    }
    for (const id of [...names.keys()]) if (!this.hosts.has(id)) this.syncWatch.forget(id);
  }

  /** The system's search (0391, step 3), where the device's app offers it: never a server's. */
  private search: SystemSearch | null = null;

  /** Where the system's search keeps its record (0402: the device's one, where several people use it). */
  private get searchFile(): string {
    return this.o.systemSearch?.file ?? join(dirname(this.registry), '.kuraa-system-search.json');
  }
  private searchClock: Paced | null = null;

  /**
   * The system's search kept in step with the workspaces (0391, step 3), once the list is read (what it does not name
   * is taken out): first a minute after starting, then every five minutes, hourly while saving battery.
   */
  /** Whose the documents given to the system's search are: this hub's person's folder (0402, 0479). */
  private get searchOwner(): string {
    return this.o.people?.folder ?? this.o.systemSearch?.owner ?? FIRST;
  }

  /** Whose what this hub gives the device's own services is, as they are told (0479): its person's word. */
  private get personWord(): string {
    return personTag(this.searchOwner);
  }

  private startSearch(): void {
    const index = this.platform.get('searchIndex');
    if (!index || this.o.server || this.search) return;
    this.search = new SystemSearch({ index, file: this.searchFile, owner: this.searchOwner, log: (m) => this.log(m) });
    let first = true;
    this.searchClock = paced(() => this.keepSearch(), () => {
      if (first) {
        first = false;
        return 60_000;
      }
      return this.budget.budget().battery === 'save' ? 60 * 60_000 : 5 * 60_000;
    }, 5 * 60_000);
  }

  /** Where this device can be woken (0400), once registered with the app's wake relay: told in every workspace's hellos. */
  private wakeAt: { relay: string; token: string } | null = null;
  private wakeTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Registered with the app's wake relay (0400), where the app offers waking by push (a phone): the wake token told to
   * the devices of every workspace, in their hellos. Tried again in half an hour where it could not be (offline, the
   * relay down). Never a server's.
   */
  private startWake(): void {
    const wake = this.platform.get('wake');
    if (!wake || this.o.server) return;
    const attempt = async () => {
      const reg = await wake.registration();
      if (!reg) return;
      const relay = reg.relay.replace(/\/+$/, '');
      const res = await fetch(`${relay}/push/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device: reg.device, sandbox: reg.sandbox }), signal: AbortSignal.timeout(20_000) });
      const said = (await res.json().catch(() => ({}))) as { token?: unknown };
      if (!res.ok || typeof said.token !== 'string') throw new Error(`the wake relay said ${res.status}`);
      this.wakeAt = { relay, token: said.token };
      for (const h of this.hosts.values()) h.host.peers?.node.sayWake(this.wakeAt);
      this.log('woken by push from now on (0400)');
    };
    const tryIt = (): void => {
      void attempt().catch((e: Error) => {
        this.log(`not woken by push for now: ${e.message}`);
        if (this.closing) return;
        this.wakeTimer = setTimeout(tryIt, 30 * 60_000);
        this.wakeTimer.unref?.();
      });
    };
    tryIt();
  }

  /** One round of the system's search: every workspace open brought in step, those off the list taken out. */
  private async keepSearch(): Promise<void> {
    if (!this.search || this.closing) return;
    const names = new Map(this.entries.map((e) => [e.id, e.name]));
    const open = [...this.hosts.entries()].map(([id, h]) => ({ id, name: names.get(id) ?? id, host: h.host }));
    await this.search.keep(open, this.list().map((w) => w.id)).catch((e: Error) => this.log(`the system's search: ${e.message}`));
  }

  /** A notice of no workspace's (0391: an update ready, said by the app): where the person wants it; checked here. */
  notice(n: unknown): void {
    void this.notices.say(null, n as Notice).catch((e: Error) => this.log(`a notice could not be said: ${e.message}`));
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
    return this.o.owner === false ? SEAT_OWNER_OFF : OWNER_OFF;
  }

  private mayOwn(): void {
    if (!this.owner) throw new HttpError(403, this.ownerOff);
  }

  /** Your workspaces' list (0376): the owner's; on a seat, its person's page's (0467), which asks your computers for it. */
  private mayYours(): void {
    if (!this.o.you?.seat) this.mayOwn();
  }

  /** What only a seat answers, to its person's pages (0583): nowhere else. */
  private maySeat(): void {
    if (!this.o.you?.seat) throw new HttpError(404, 'Only a browser signed in to a server opens your settings itself: here they are open already');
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

  /** A join or copy, kept among those under way until it is over (0613 M7). */
  private keptUnderWay<T>(p: Promise<T>): Promise<T> {
    this.underWay.add(p);
    void p.then(() => this.underWay.delete(p), () => this.underWay.delete(p));
    return p;
  }

  private log(m: string): void {
    this.o.log?.(m);
  }

  async start(): Promise<AddressInfo> {
    // Headless (0099): a server serves no app, until people sign in to one somehow.
    if (this.o.server && this.o.staticDir) throw new Error('A server serves no app: it is headless for now');
    this.o.server?.attach(this.forServer);
    // The person's folder (`~/.kuraa`: their keys, settings and servers' data) opened by them alone (0579), however it was
    // made: a copy of it holds what opens their settings. Not a folder development names (`KURAA_PERSON`, the tests').
    if (!process.env.KURAA_PERSON) await keepToOwner(dirname(homePersonFile())).catch((e: Error) => this.log(`~/.kuraa: not made private: ${e.message}`));
    // The environments loaded, so that a setting naming one no longer there is passed over.
    if (this.o.settings || this.renderPage) await this.loadComponents();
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
      // A server (0099): a join cut short (stopped, or the computer off) left a folder the list does not name; and
      // git, stopped mid-write, its locks. Taken up or taken away; let go of (no other process holds this folder:
      // @kuraa-writer/server holds a lock on it).
      if (this.o.server) await this.recoverServer();
      // Each workspace opens on its own (a host, git, perhaps the peer network): all at once, and the hub
      // answers meanwhile (0103), so one slow to open keeps no one from the others. A server, which no one
      // waits on, has them all open first: what it lists is then how each stands.
      // A server too (0099): it answers at once (`server list` says which are opening), so `server join` does not
      // wait on every workspace to open first. A server opens them a few at a time: every one at once (each its git,
      // its policy, its connections) is a storm each time it restarts to update.
      if (this.o.server) void this.openInTurn(this.entries, 3);
      else this.entries.map((e) => this.open(e));
      // A server taken out of a workspace, or blocked, lets its copy go (0112), as it holds every space; invited back, it
      // copies the workspace afresh in any case (join). Looked at once a minute.
      if (this.o.server) {
        const role = this.o.server;
        this.sweepTimer = setInterval(() => void role.sweep().catch((e: Error) => this.log(`could not let go of a workspace taken out: ${e.message}`)), 60_000);
        this.sweepTimer.unref();
      }
    }
    this.startSearch();
    this.startWake();
    // Your settings' workspace (0205): opened beside the others, on its own, where this hub keeps it.
    const seatYou = this.o.you?.seat;
    if (this.o.you && seatYou && !this.o.server) {
      // A seat's (0384): your settings alone. Nothing sealed for your computers is opened here, your identity is not
      // here to name, and the workspaces you are in are listed by your computers (0376), not by a seat: it asks them,
      // as you confirm in your browser (0467).
      this.you = new YouKeeper({
        dir: this.o.you.dir, peers: () => this.peerOptions(), types: this.o.hosts?.types ?? standardTypes, seat: seatYou,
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
      void this.you.start().catch((e: Error) => this.log(`your settings: ${e.message}`));
    } else if (this.o.you && this.owner && !this.o.server) {
      this.you = new YouKeeper({
        // A seat of yours asking for your workspaces (0467): answered by this computer, which can open their list.
        dir: this.o.you.dir, peers: () => ({ ...this.peerOptions(), yoursAnswer: (asker, ask) => this.answerSeat(asker, ask) }), types: this.o.hosts?.types ?? standardTypes,
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        // pnpm dev's (0582): only read, as the desktop app keeps it.
        ...(this.o.you.readOnly ? { readOnly: true } : {}),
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
          // The credentials you share among your computers (0206), taken in as they change: here, or from another.
          for (const h of this.hosts.values()) void takeShared(h.host).catch((e: Error) => this.log(`your shared credentials: ${e.message}`));
          // Your name, changed here or on another computer of yours: your identity's too (0292).
          this.nameIdentity();
          // Opened, or changed: it says again what this computer holds, where it does not (0376); a workspace made before
          // then, open before your settings were, syncing first (0588).
          void this.syncAllMadeBefore().then(() => this.yours?.note());
          // Your settings key (0454): taken where another computer of yours made it anew, sealed to any of yours lacking it.
          void this.settingsKeys?.sync();
        },
      });
      const you = this.you;
      this.settingsKeys = new SettingsKeys({
        store: () => (you.host ? you : null),
        signing: () => this.keys.signingKey(),
        mine: () => this.yourKeysNow(),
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
        person: async () => {
          const p = this.peerOptions().person;
          return p === null ? null : (p ?? (await this.keys.readPerson()));
        },
        personFile: this.personFile,
        held: () => this.heldHere(),
        // A kind of backup of a feature you turned off (Settings › Components) is not copied from.
        backupOn: async () => {
          const chosen = (await you.read().catch(() => null))?.personFeatures ?? {};
          return (kind: string) => chosen[kind.split('.')[0]!] !== false;
        },
        heldIds: () => this.heldWorkspaceIds(),
        computers: () => this.yourComputers(),
        deleted: (id) => this.deletedElsewhere(id),
        log: (m) => this.log(m),
      });
      this.servers = new YourServers({
        store: () => (you.host ? you : null),
        person: async () => {
          const p = this.peerOptions().person;
          return p === null ? null : (p ?? (await this.keys.readPerson()));
        },
        personFile: this.personFile,
        // Where your identity is kept on another device, this one asks as itself, vouched for (0473 W1).
        device: async () => {
          const vouched = await this.keys.vouchedHere();
          return vouched && { secretKey: (await this.keys.signingKey()).secretKey, vouched };
        },
        redeem: (typed) => redeemed({ bootstrap: this.peerOptions().bootstrap, opaque: this.opaque }, typed, 'server'),
        bootstrap: () => this.peerOptions().bootstrap,
        log: (m) => this.log(m),
      });
      // A new secret, a new name, you taken out: said within minutes, without waiting for anything else to change.
      this.yoursTimer = setInterval(() => void this.yours?.note(), 5 * 60_000);
      this.yoursTimer.unref?.();
      void this.you.start().then(() => this.nameIdentity()).catch((e: Error) => this.log(`your settings: ${e.message}`));
    }
    // An identity line pasted for a request (0454), held for it alone, as it is passed on to a workspace's host too.
    // Or your identity's key lent by the server keeping it, for your account's password (0611).
    this.server = createServer((req, res) => void accountLentFor(req.headers, this.personFile, () => pastedFor(req.headers, () => this.handle(req, res)), this.opaque).catch((err: Error) => {
      if (!res.headersSent) send(res, err instanceof HttpError ? err.status : 500, errorBody(err));
    }));
    this.server.on('upgrade', (req, socket, head) => this.upgrade(req, socket as import('node:net').Socket, head));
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
      return list.map(({ id, name, dir, added, removedAt }) => ({ id, name, dir, added, ...(typeof removedAt === 'string' ? { removedAt } : {}) }));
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
    const fromHub = { personFile: this.personFile, wake: () => this.wakeAt, personMade: () => void this.personChanged().catch((e: Error) => this.log(`your identity: ${e.message}`)) };
    if (!this.o.settings) return { ...this.o.peers, ...server, ...fromHub };
    const s = fromSettings(this.o.settings.current).peers;
    // This device's name, as its person gave it (0332): every workspace takes it as it opens.
    const named = this.o.settings.current.deviceName;
    return { ...this.o.peers, ...(s.bootstrap ? { bootstrap: s.bootstrap } : {}), ...(s.relays ? { relays: s.relays } : {}), ...(named ? { deviceName: named } : {}), ...server, ...fromHub };
  }

  /** What this hub's device is called in a workspace it joins or copies: as its person named it, else as a seat is (0170). */
  private joinName(): string | undefined {
    return this.o.settings?.current.deviceName ?? this.o.deviceName;
  }

  /**
   * This device's name (0332): as its person gave it, and whether they have (else what its workspaces call it, from the
   * computer's name, and suggestions are the page's to make).
   */
  async deviceName(): Promise<{ name: string; chosen: boolean }> {
    const chosen = this.o.settings?.current.deviceName ?? null;
    if (chosen) return { name: chosen, chosen: true };
    const node = [...this.hosts.values()].map((h) => h.host.peers?.node).find(Boolean);
    return { name: node?.name ?? unnamedDevice(), chosen: false };
  }

  /**
   * Name this device (0332): kept in the settings, and taken at once by every workspace open (and your settings'),
   * each telling its devices; those closed take it as they open.
   */
  async setDeviceName(given: string): Promise<{ name: string; chosen: boolean }> {
    if (!this.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const name = deviceLabel(given);
    if (!name) throw new HttpError(400, 'A device needs a name');
    const store = this.o.settings;
    await this.serial(() => store.save({ ...store.saved, deviceName: name }));
    const nodes = [...this.hosts.entries()].map(([id, h]) => [id, h.host.peers] as const);
    await Promise.all([...nodes, ['your settings', this.you?.peers() ?? null] as const].map(async ([id, peers]) => {
      if (!peers || peers.node.name === name) return;
      await peers.rename(name).catch((e: Error) => this.log(`[${id}] could not take this device's new name: ${e.message}`));
    }));
    return { name, chosen: true };
  }

  /** What this device saves (0389): its person's choices, each when the system asks (the default), always, or never. */
  saveChoices(): SaveChoices {
    const s = this.o.settings?.current;
    return { saveBattery: s?.saveBattery ?? DEFAULT_SAVE_CHOICES.saveBattery, saveData: s?.saveData ?? DEFAULT_SAVE_CHOICES.saveData };
  }

  /** Change what this device saves (0389): kept at once, nothing opened again. */
  async setSaveChoices(given: unknown): Promise<SaveChoices> {
    if (!this.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const parsed = z.object({ saveBattery: z.enum(SAVE_CHOICES).optional(), saveData: z.enum(SAVE_CHOICES).optional() }, { error: 'What this device saves (saveBattery, saveData)' }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Save battery and Save data are each system, always or never.');
    const store = this.o.settings;
    await this.serial(() => store.save({ ...store.saved, ...parsed.data }));
    this.budget.setChoices(this.saveChoices());
    return this.saveChoices();
  }

  /**
   * How each person's and device's feature stands with no workspace open (0417 §10): what the page runs, with none
   * open, of those on for you or for this device. Made once for the components the hub has, again as they change.
   */
  scopedFeatures(): FeatureStatus[] {
    const key = [this.o.hosts?.features, this.o.hosts?.manifests] as const;
    const was = this.scoped;
    if (was && was.key[0] === key[0] && was.key[1] === key[1]) return was.list;
    let list: FeatureStatus[] = [];
    try {
      list = HostFeatures.scoped(this.o.hosts?.features ?? [], this.o.hosts?.manifests ?? [], (m) => this.log(m));
    } catch (e) {
      this.log(`could not say how the features for you and this device stand: ${(e as Error).message}`);
    }
    this.scoped = { key, list };
    return list;
  }
  private scoped: { key: readonly [unknown, unknown]; list: FeatureStatus[] } | undefined;

  /**
   * The device's features as switched on or off here (0417 §10: Settings › Host), by id; null where the hub
   * keeps no settings of its own (the page then keeps them).
   */
  deviceFeatures(): Record<string, boolean> | null {
    return this.o.settings ? { ...this.o.settings.current.deviceFeatures } : null;
  }

  /** What the device chose for its slots here (0417 §7: Settings › Host); null where the hub keeps no settings of its own. */
  deviceSlots(): Record<string, string> | null {
    return this.o.settings ? { ...this.o.settings.current.deviceSlots } : null;
  }

  /** Choose what one of the device's slots takes here (0417 §7), or (null) Kuraa's own again: kept at once. */
  async setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    const store = this.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    if (!isDeviceSlot(slot)) throw new HttpError(400, `"${slot}" is not one of a device's slots`);
    const next = { ...store.saved.deviceSlots };
    if (chosen === null) delete next[slot];
    else next[slot] = chosen;
    await this.serial(() => store.save({ ...store.saved, deviceSlots: next }));
    return this.deviceSlots() ?? {};
  }

  /** Whether one of the device's features is on here: as switched, else as its manifest's `onByDefault` says; never one not here. */
  deviceFeatureOn(id: string): boolean {
    const f = knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests).find((x) => x.id === id && x.scope === 'device');
    if (!f) return false;
    return this.o.settings?.current.deviceFeatures[id] ?? f.onByDefault === true;
  }

  /**
   * Whether a feature's contributions to what runs code are read here (0427 §6): a device's as switched here, any
   * other's where it is loaded.
   */
  private runsHere(id: string): boolean {
    const f = knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests).find((x) => x.id === id);
    return !!f && (f.scope !== 'device' || this.deviceFeatureOn(id));
  }

  /**
   * Switch one of the device's features on or off here (0417 §10): kept at once. Nothing is opened again, but for one
   * whose host half gives what runs code (0427 §6: an engine, an environment, a tool, a renderer): every workspace, as
   * the runner takes them as it starts.
   */
  async setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    const store = this.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    const f = knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests).find((x) => x.id === id);
    if (!f) throw new HttpError(404, `No feature "${id}" here`);
    if (f.scope !== 'device') throw new HttpError(409, `${f.label} is not switched on for a device`);
    // Said only where it differs from the feature's default, as a workspace's file says it (0087).
    const next = { ...store.saved.deviceFeatures };
    if (on === (f.onByDefault === true)) delete next[id];
    else next[id] = on;
    const runs = (this.o.hosts?.features ?? []).some((x) => x.id === id && (x.contributes ?? []).some((c) => CODE_POINTS.some((p) => p.point.id === c.point.id)));
    await this.serial(async () => {
      if ((await store.save({ ...store.saved, deviceFeatures: next })) && runs) await this.reconfigure();
    });
    return this.deviceFeatures() ?? {};
  }

  /** Every workspace's host options: `hosts`, with the settings applied where there are any. */
  private hostOptions(): Omit<HostOptions, 'dir' | 'token'> {
    // The git program beside libgit2 or not, as this hub's person set it (0283), for each repository it opens (0479).
    const program = this.o.settings ? { gitProgram: this.o.settings.current.gitProgram } : {};
    const base = { ...this.o.hosts, personFile: this.personFile, ...program, budget: this.budget, memory: this.memory, deviceFeatureOn: (id: string) => this.deviceFeatureOn(id), ...(this.renderPage ? { webAssembly: this.renderPage } : {}), ...(this.opaque ? { opaque: this.opaque } : {}) };
    if (!this.o.settings) return { ...base, run: base.run ? { engines: [], ...base.run } : undefined };
    const s = fromSettings(this.o.settings.current, { run: base.run, timings: base.timings, engines: this.loaded?.engines, environments: this.loaded?.environments });
    return { ...base, run: s.run, timings: s.timings };
  }

  /** The engines and environments loaded: a setting naming another is passed over. */
  private loaded: { engines: string[]; environments: string[] } | undefined;
  /** What the renderers loaded give the render page (0426 H7), in the order they were loaded. */
  private renderPages: RendererPage[] = [];

  /**
   * What runs code here (0427 §6: what the features on for the device contribute); null, saying why in the log, where
   * it cannot be read.
   */
  private async loadComponents(): Promise<RunProviders | null> {
    try {
      const c = runProviders(this.o.hosts?.features, this.o.hosts?.manifests, { on: (id) => this.runsHere(id) });
      this.loaded = { engines: [...c.engines.keys()], environments: [...c.environments.keys()] };
      this.renderPages = [...c.renderers.values()].flatMap((r) => (r.page ? [r.page] : []));
      return c;
    } catch (e) {
      this.log(`could not read what runs code here: ${(e as Error).message}`);
      return null;
    }
  }

  /** Your identity changed (made, imported, a key revoked): every workspace that syncs says so to its other devices now. */
  private async personChanged(): Promise<void> {
    await Promise.all([...this.hosts.values(), ...(this.you?.host ? [this.you.host] : [])].map((h) => h.host.peers?.node.signingKey().catch(() => undefined)));
    await this.you?.personChanged().catch((e: Error) => this.log(`your settings: ${e.message}`));
    // A person added to a device (0402): their new workspaces go in a folder by their name, now that it is known.
    if (!this.o.folder && typeof this.o.defaultRoot === 'function') {
      const root = this.rootFor();
      if (root !== this.rootDir) {
        this.rootDir = root;
        this.log(`new workspaces now go in ${root}`);
      }
    }
    // Whose this hub is, named or made (0479, step 5): the app's windows and menus say the name.
    this.o.people?.named?.();
  }

  /**
   * Your identity named as your settings name you (0292): where they differ, the identity kept here takes the
   * settings' name, and every workspace says it again, so People, comments and history show the name you chose.
   * One at a time; nothing where no name is set or no identity is kept here.
   */
  private nameIdentity(): void {
    this.naming = this.naming.then(async () => {
      // Only read here (0582): the process keeping your settings names your identity.
      if (!this.you?.host) return;
      const name = (await this.you?.read())?.name?.trim();
      if (!name) return;
      const before = await this.keys.readPerson();
      if (!before || before.name === name) return;
      await this.keys.renamePerson(name);
      this.log(`your identity is now named ${name}`);
      await this.personChanged();
    }).catch((e: Error) => this.log(`could not name your identity as your settings do: ${e.message}`));
  }

  /**
   * What answers your identity's routes on the hub itself (personRequest): no workspace's host, only the options and the
   * log those routes use, the same as each workspace's host is given.
   */
  private personHost(): Host {
    const options: Partial<HostOptions> = {
      managePerson: true,
      personFile: this.personFile,
      personChanged: () => this.personChanged(),
      knownKeys: (id) => this.knownKeys(id),
      keysSeen: (id) => this.keysSeen(id),
      secretsAnew: (key, except) => this.secretsAnew(key, except),
      nameKey: (...a) => this.nameKey(...a),
      recovered: () => this.recoveredHere(),
      settingsKeyAnew: async (except) => void (await this.settingsKeys?.anew(except)),
      comeBack: () => this.comeBack(),
      youSource: async () => (await this.you?.source()) ?? null,
      youJoin: async (src) => this.you?.join(src),
      deviceName: async () => (await this.deviceName()).name,
      peers: this.peerOptions(),
      // Pairing words' OPAQUE steps in the render page where this host has no WebAssembly (an iPhone's, 0430), as each
      // workspace's host is given them: otherwise the words a phone with no workspace yet shows were never offered.
      ...(this.opaque ? { opaque: this.opaque } : {}),
    };
    return { options, log: (m: string) => this.log(m) } as unknown as Host;
  }

  /** The signing keys any of this hub's workspaces knows to be this identity's. */
  private async knownKeys(id: string): Promise<string[]> {
    const all = await Promise.all([...this.hosts.values(), ...(this.you?.host ? [this.you.host] : [])].map(async (h) =>
      (await h.host.peers?.node.identity.people().catch(() => []) ?? []).find((p) => p.key === id)?.keys ?? []));
    return [...new Set(all.flat())];
  }

  /** The running hosts that may sync: every workspace's, and your settings' store's. */
  private allHosts(): Host[] {
    return [...this.hosts.values(), ...(this.you?.host ? [this.you.host] : [])].map((h) => h.host);
  }

  /**
   * Your computers as this one knows them (0464), for which of them a workspace of yours is offered from: this one's
   * signing key, those your identity removed (here, or as any workspace here says), and when your workspaces here last
   * saw each. Null without your identity here.
   */
  private async yourComputers(): Promise<ComputersKnown | null> {
    const o = this.peerOptions();
    const person = o.person === null ? null : (o.person ?? (await this.keys.readPerson()));
    if (!person) return null;
    const node = this.you?.host?.host.peers?.node;
    const self = node ? (await node.signingKeyNow()).publicKey.toString('hex') : undefined;
    const about = await this.keysSeen(person.id);
    const revoked = await revokedKeys(o.revokedFile ?? revokedFile(this.personFile)).catch(() => []);
    return {
      now: Date.now(),
      self,
      cut: new Set([...about.cut, ...revoked.map((r) => r.key)]),
      seen: new Map(about.keys.map((k) => [k.key, k.seen])),
    };
  }

  /**
   * Your signing keys now (0454: whom your settings key is sealed to): this computer's, and those your workspaces know
   * your identity vouched for, but those revoked or cut, and those a server holds (a seat's). Null without your identity.
   */
  private async yourKeysNow(): Promise<Set<string> | null> {
    const given = this.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.keys.readPerson()));
    if (!p) return null;
    const seen = await this.keysSeen(p.id);
    const out = new Set([...(await this.knownKeys(p.id)), (await this.keys.signingKey()).publicKey.toString('hex')]);
    for (const k of seen.keys) if (k.held) out.delete(k.key);
    for (const k of seen.cut) out.delete(k);
    for (const r of await this.keys.revokedKeys()) out.delete(r.key);
    return out;
  }

  /** What any of this hub's workspaces knows of this identity's keys (0433: your devices in Account), together. */
  private async keysSeen(id: string): Promise<KeysKnown> {
    return keysTogether(await Promise.all(this.allHosts().map(async (h) => (await h.peers?.keysOf(id).catch(() => null)) ?? { keys: [], cut: [] })));
  }

  /**
   * The secret made anew in each workspace where a device that signs with `key` is (0433: one removed that may be in
   * someone else's hands), and in your settings' store; `except`, one that made it already.
   */
  private async secretsAnew(key: string, except?: Host): Promise<void> {
    await Promise.all(this.allHosts().filter((h) => h !== except).map((h) => h.peers?.secretAnewFor(key).catch((e: Error) => this.log(`a new secret: ${e.message}`))));
  }

  /** What one of a person's keys is (0550), said in each workspace and your settings' store that has its vouch: how many. */
  private async nameKey(person: string, personKey: string, key: string, name: string, seat: string | null, proof: string): Promise<number> {
    const said = await Promise.all(this.allHosts().map((h) => h.peers?.node.identity.nameKey(person, personKey, key, name, seat, proof).catch((e: Error) => (this.log(`a key's name: ${e.message}`), false)) ?? false));
    return said.filter(Boolean).length;
  }

  /**
   * Your identity recovered here (0454: a recovery's clean-up): each server of yours told its log now, as it checks who
   * asks, so the key the recovery replaced is refused there from then on, not only once you next use it.
   */
  private async recoveredHere(): Promise<void> {
    const r = await this.servers?.tellAll();
    if (r?.missed.length) this.log(`your servers not reached to tell them of your recovery: ${r.missed.join(', ')} (told the next time you use each)`);
  }

  /**
   * A key revoked as lost or stolen, said in one of the workspaces here (0454): said in each of them, where this device
   * is that person's, and each one's secret made anew where a device signs with the key. Your settings' key is made
   * anew by the device that removed it (settingsKeyAnew), not by each that hears of it.
   */
  private lostSaid = new Set<string>();
  private async lostKey(r: import('./peers/records.js').MemberRecord): Promise<void> {
    if (this.lostSaid.has(r.subject)) return;
    this.lostSaid.add(r.subject);
    await Promise.all(this.allHosts().map((h) => h.peers?.lostHere(r).catch((e: Error) => this.log(`a device lost: ${e.message}`))));
  }

  /** Every workspace's syncing started again, and your settings' store's, as this device now signs (0433: signed in again). */
  private async comeBack(): Promise<void> {
    await Promise.all(this.allHosts().map((h) => h.comeBack().catch((e: Error) => this.log(`syncing again: ${e.message}`))));
  }

  /**
   * Start a workspace's host. A workspace that cannot open is listed with why.
   * `joined`: the node that just joined it, still connected, for its host to go on with.
   */
  private open(e: Entry, init = false, joined?: PeerNode): Promise<void> {
    const opening: Promise<void> = Promise.all([
      this.openNow(e, init, joined),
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

  private async openNow(e: Entry, init: boolean, joined?: PeerNode): Promise<void> {
    try {
      // No host started once the hub closes (0613 M7): close() closes those it has, and none after; a joined node let go of.
      if (this.closing) throw new Error(CLOSING);
      if (!init && !existsSync(e.dir)) throw new Error(`Its folder is gone: ${e.dir}`);
      await this.claimFolder(e.dir);
      // A server's git housekeeping (0099): in the fetch that calls for it, not in the background beside every other
      // workspace's at once; one thread, and a bounded window, so a few at once do not run a small computer out of memory.
      if (this.o.server) for (const [k, v] of [['gc.autoDetach', 'false'], ['pack.threads', '1'], ['pack.windowMemory', '100m']]) await repositoryAt(e.dir).setSetting(k!, v!).catch(() => undefined);
      const peerOptions = this.peerOptions();
      const peers = joined ? { ...peerOptions, node: joined } : (await shared(e.dir)) ? peerOptions : undefined;
      const h = await startHost({
        ...this.hostOptions(), dir: e.dir, init, label: e.name,
        // What the person hears of while Kuraa is not in front (0391), of this workspace.
        notice: (n) => void this.notices.say(e.id, n).catch((err: Error) => this.log(`[${e.id}] a notice could not be said: ${err.message}`)),
        // A server's (0099): nothing edits its folders.
        ...(this.o.server ? { watchFiles: false } : {}),
        // A server's (0099): an access code of its own, told to no one (nothing is passed to it: headless).
        token: this.o.server ? undefined : this.token, requests: this.gate,
        // Handed what is asked of it by the hub, in this process: on no port of its own (0497).
        listens: false, peers, log: (m) => this.log(`[${e.id}] ${m}`),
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
        // Backups: the owner's, with their git sign-in; a seat's person's, with tokens they give it (0382). Kept in your
        // settings (0422), so none where this hub keeps none of yours (a server's own).
        manageOnline: (this.owner && !this.o.server) || !!this.o.seatBackups,
        ...(this.o.seatBackups ? { seatBackups: this.o.seatBackups } : {}),
        // Only while the store is open: before (no identity yet, or opening), none may be added (canManage says so).
        yourBackups: () => (this.you?.host ? this.you : null),
        // The export styles of the person's other workspaces here (0471, step 4): never a server's, whose are other people's.
        ...(this.owner && !this.o.server ? { otherStyles: this.otherStylesFor(e.id) } : {}),
        // A seat's person's devices, paired in it (0385).
        ...(this.o.seatCredentials ? { seatCredentials: this.o.seatCredentials } : {}),
        // A seat's person's credentials on their computers, by name (0539): said not here, none opened.
        ...(this.o.you?.seat ? { seatSees: async () => (await this.you?.seen()) ?? null } : {}),
        personChanged: () => this.personChanged(),
        knownKeys: (id) => this.knownKeys(id),
        keysSeen: (id) => this.keysSeen(id),
        secretsAnew: (key, except) => this.secretsAnew(key, except),
        nameKey: (...a) => this.nameKey(...a),
        lostKey: (r) => this.lostKey(r),
        recovered: () => this.recoveredHere(),
        settingsKeyAnew: async (except) => void (await this.settingsKeys?.anew(except)),
        comeBack: () => this.comeBack(),
        youSource: async () => (await this.you?.source()) ?? null,
        youJoin: async (src) => this.you?.join(src),
        deviceName: async () => (await this.deviceName()).name,
        // Never a seat's (0384): it has no key for what is sealed, and the server's own must never open it.
        // Shared only where your settings are kept, not read (0582): sealing one in changes them.
        youCredentials: () => (this.o.you?.seat || !this.you?.host ? null : this.you),
        // Your settings, for the features' parts for you (0417 §4).
        yourSettings: async () => (this.you ? ((await this.you.read()) ?? null) : null),
        // Renamed from a workspace's Devices: the device, in all of them (0332), where the hub keeps settings.
        ...(this.o.settings && this.owner && !this.o.server ? { renameDevice: (name: string) => this.setDeviceName(name) } : {}),
      });
      // What your other computers share (0206), taken in as the workspace opens.
      void takeShared(h.host).catch((err: Error) => this.log(`your shared credentials: ${err.message}`));
      // Those still in their files moved into the system's key store (0391, step 4), as the workspace opens.
      if (this.owner && !this.o.server && this.platform.has('keyStore')) void readEveryKept(h.host).catch((err: Error) => this.log(`[${e.id}] credentials: ${err.message}`));
      this.hosts.set(e.id, h);
      // Your comments on its imports sent back to where they are from (0415, step 3): after each commit, and as it opens.
      h.host.onRefsChanged(() => this.sendBackSoon(e.id));
      this.sendBackSoon(e.id, SEND_BACK_FIRST_MS);
      // Where this device can be woken (0400), told in its hellos (peers made by joining took no peer options).
      if (this.wakeAt) h.host.peers?.node.sayWake(this.wakeAt);
      this.errors.delete(e.id);
      // Said, for whoever watches its output: which workspace is open, and whether it syncs with other devices.
      this.log(`[${e.id}] open: ${e.name}${h.host.peers ? ', syncing with its devices' : ''}`);
      // Listed for your other computers (0376), as it opens here; one made before then syncing first (0588).
      void this.syncMadeBefore(e, h.host).then(() => this.yours?.note());
    } catch (err) {
      // Its host never took the joined node: let it go (the next start connects anew).
      await joined?.close();
      this.errors.set(e.id, (err as Error).message);
      this.log(`[${e.id}] could not open: ${(err as Error).message}`);
    }
  }

  /**
   * A workspace as told to whoever asks: its folder only to the owner. On a hub open to the network, or a seat's, the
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
    };
  }

  list(): HubWorkspace[] {
    // Copies under way (0170: a seat's, from its server): listed as opening, so the app asks again until they are here.
    const copying = [...this.copying.values()].filter((c) => !this.entries.some((e) => e.id === c.id)).map((c) => ({ id: c.id, name: c.name, path: c.dir, peers: true, opening: true, workspace: c.workspace, ...(c.status ? { copy: c.status } : {}) }));
    return [...this.entries.map((e) => ({
      id: e.id, name: e.name, path: e.dir, peers: !!this.hosts.get(e.id)?.host.peers,
      ...(this.errors.has(e.id) ? { error: this.errors.get(e.id) } : {}),
      ...(this.opening.has(e.id) ? { opening: true } : {}),
      ...(this.clouds.has(e.id) ? { cloud: this.clouds.get(e.id) } : {}),
      ...(this.ownIds.has(e.id) ? { workspace: this.ownIds.get(e.id) } : {}),
    })), ...copying];
  }

  /** Each workspace's own id, where it syncs (0394), by its id on the list: read again each time the list is asked for. */
  private readonly ownIds = new Map<string, string>();
  private async readOwnIds(): Promise<void> {
    await Promise.all(this.entries.map(async (e) => {
      const id = existsSync(e.dir) ? await repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null) : null;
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
    if (this.entries.includes(e)) void this.save().catch((err: Error) => this.log(`could not save the list of workspaces: ${err.message}`));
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
   * seat, which keep none of their own), syncing is turned on as it opens, as it is for a workspace made now, and for
   * good, as a first invitation would. A folder opened from elsewhere (Open a folder…) is left as it is.
   */
  private async syncAllMadeBefore(): Promise<void> {
    await Promise.all(this.entries.map((e) => {
      const h = this.hosts.get(e.id)?.host;
      return h ? this.syncMadeBefore(e, h) : undefined;
    }));
  }

  private async syncMadeBefore(e: Entry, host: Host): Promise<void> {
    if (host.peers || !this.yours || !this.you?.host || this.o.server || this.o.you?.seat) return;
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
    const chosen = (await this.you?.read().catch(() => null))?.personFeatures ?? {};
    return backupMakers(this.o.hosts?.features, this.o.hosts?.manifests, chosen);
  }

  /** The token kept for a site (`github.com`), here or among those your computers share (0440). */
  private backupToken(site: string): Promise<{ username: string; password: string } | null> {
    return backupSignIn(this.personFile, this.you ?? null, `https://${site.replace(/_(\d+)$/, ':$1')}/`);
  }

  /**
   * On a seat (0539): the server it is on, as it says, whether its key is among your servers in your settings, and how
   * many others are; the rest sealed. Before your settings are here, none paired, none others.
   */
  private async seatServers(): Promise<SeatServers> {
    const keys = (await this.you?.seen().catch(() => null))?.servers ?? [];
    const here = this.o.seatServer?.() ?? null;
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

  private createNow(name: string): Promise<HubWorkspace> {
    // A server holds what people share with it, and founds nothing (0099: no person to be its owner).
    if (this.o.server) return Promise.reject(new HttpError(403, 'A server holds workspaces shared with it: it makes none of its own'));
    // A seat (0170): a workspace made here would be on the server alone, held by no device of its own.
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
      return this.add({ id, name: label, dir, added: new Date().toISOString() });
    });
  }

  /**
   * A workspace joined from an invite link, into a new folder in the hub's
   * folder. Its host goes on with the connections the join made. `progress`: an
   * id the app asks how it is going by (joinStatus) until it is done. It is
   * called what it calls itself (0061), known once it is copied; a workspace
   * that names itself nowhere (shared before 0061) is "Shared workspace" until
   * someone renames it.
   */
  join(invitation: string, progress?: string): Promise<HubWorkspace> {
    return this.keptUnderWay(this.joinNow(invitation, progress));
  }

  private async joinNow(invitation: string, progress?: string): Promise<HubWorkspace> {
    const tell = (s: JoinStatus) => {
      if (progress) this.joins.set(progress, s);
    };
    // A pairing code's words (0171): the link fetched first from the computer showing them, then joined by.
    if (isPairCode(invitation)) {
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
      const prep = await this.serial(async (): Promise<{ held: HubWorkspace } | { id: string; dir: string; workspace: string }> => {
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
        return { id, dir: join(this.root, id), workspace };
      });
      if ('held' in prep) return prep.held;
      const { id, dir, workspace } = prep;
      try {
        let joined;
        try {
          // With the server's ways in (0053): the node joining goes on as the workspace's, and opens the process's TCP listener and DHT node.
          const { peerPort, publicAddress, dhtPort, serveDht, webOrigin, person, vouched, heldByServer, present, computer, revokedFile, personFile, lan, personMade } = this.peerOptions();
          const deviceKey = this.o.deviceKeyFor ? await this.o.deviceKeyFor(workspace) : undefined;
          // A seat's (0170): its own person, or their word for its key, never this computer's; and which computer it is.
          const seat = { ...(person !== undefined ? { person } : {}), ...(vouched ? { vouched } : {}), ...(heldByServer ? { heldByServer } : {}), ...(present ? { present } : {}), ...(computer ? { computer } : {}), ...(revokedFile ? { revokedFile } : {}), ...(personFile ? { personFile } : {}), ...(lan !== undefined ? { lan } : {}), ...(personMade ? { personMade } : {}) };
          joined = await joinWorkspace({ signal: this.stopping.signal, dir, invitation, ...(this.joinName() ? { name: this.joinName() } : {}), bootstrap: this.peerOptions().bootstrap, relays: this.peerOptions().relays, peerPort, publicAddress, dhtPort, serveDht, webOrigin, keep: true, progress: tell, log: (m) => this.log(`[${id}] ${m}`), ...seat, ...(this.o.server ? { person: null } : {}), ...(this.o.peers?.signing ? { signing: this.o.peers.signing } : {}), ...(deviceKey ? { deviceKey } : {}), ...(this.o.peers?.maxFetchBytes ? { maxFetchBytes: this.o.peers.maxFetchBytes } : {}) });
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
            return await this.add({ id, name, dir, added: new Date().toISOString() }, joined.node);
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
      const id = ((await repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null)) ?? '');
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
   * A page published from a workspace this hub holds (0268), by its publication's ID: as its policy has it now, made
   * from this device's own copy; null where no workspace here has it published, or it is not to be served.
   */
  async publishedPage(id: string): Promise<PublishedPage | null> {
    if (!/^[0-9a-f]{32}$/.test(id)) return null;
    await this.opened();
    for (const e of this.entries) {
      const host = this.hosts.get(e.id)?.host;
      const node = host?.peers?.node;
      if (!host || !node || e.removedAt) continue;
      const { policy } = await node.policy();
      const pub = policy.publications.get(id);
      if (pub) return publishedPage(host, policy.workspace, pub);
    }
    return null;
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

  /** Whether any workspace this hub holds has blocked a signing key (a drop, 0072): a seat's, cut off (0170). */
  async keyDropped(key: string): Promise<boolean> {
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.policy()).policy.dropped.has(key)) return true;
    }
    return false;
  }

  /**
   * Whether a signing key is no longer its person's in a workspace here: revoked by them (Remove…, 0433), or left out
   * when their identity was recovered (0453, M1: a seat so removed is signed out, as one blocked is).
   */
  async keyRevoked(key: string): Promise<boolean> {
    for (const e of this.entries) {
      const node = this.hosts.get(e.id)?.host.peers?.node;
      if (node && (await node.identity.cutKeys().catch(() => new Map())).has(key)) return true;
    }
    return false;
  }

  /**
   * A workspace this hub holds, by its own id, as its device here knows it (0170):
   * for a seat on this computer to copy (copyFrom). Null if not held, or not open.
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

  /**
   * The workspaces this computer holds that sync, as your other computers are told of them (0376): each as its
   * device here knows it, and whether its policy has you in it (out only where it has a policy that does not).
   */
  private async heldHere(): Promise<HeldHere[]> {
    const out: HeldHere[] = [];
    for (const e of [...this.entries]) {
      try {
        const src = await this.sourceOf(e);
        const node = this.hosts.get(e.id)?.host.peers?.node;
        if (!src || !node) continue;
        const { policy, me } = await node.policy();
        const signer = (await node.signingKeyNow()).publicKey.toString('hex');
        out.push({ workspace: src.workspace, name: e.name, key: src.from.key, device: src.from.name, signer, inside: !policy.founded || (!!me && !!policy.role(me)) });
      } catch (err) {
        this.log(`[${e.id}] not listed for your other computers: ${(err as Error).message}`);
      }
    }
    return out;
  }

  /** The workspaces you are in that a computer of yours holds and this one does not (0376); null where your settings are not kept here. */
  async offered(): Promise<Offered[] | null> {
    await this.opened();
    // One being copied or joined here already is not offered again: it is listed as opening.
    return (await this.yours?.offered())?.filter((w) => !this.joiningWorkspaces.has(w.id)) ?? null;
  }

  /**
   * What is offered here (offered), with how far this computer has heard from your others (0461): whether your
   * settings are still being brought from one of them, and each of them by name, connected now or when last. So a
   * list that lacks a workspace can say why it may: not heard from where it is. Null where your settings are not kept
   * here and none are on their way.
   */
  async yoursNow(): Promise<YoursNow | null> {
    const arriving = !!this.you?.arriving;
    const workspaces = this.o.you?.seat ? await this.seatOffers() : await this.offered();
    if (!workspaces) return arriving ? { workspaces: [], arriving, computers: [] } : null;
    const status = await this.you?.peers()?.status().catch(() => null);
    const computers = (status?.devices ?? [])
      .filter((d) => !d.thisComputer && !d.server)
      .map((d) => ({ name: d.name, online: d.online, lastSeen: d.lastSeen }));
    if (!this.o.you?.seat) return { workspaces, arriving, computers };
    // A seat (0467): the list comes only by asking your computers, as you confirm with your passkey.
    return { workspaces, arriving, computers, ask: !this.o.peers?.present ? 'no-key' : this.seatAnswered ? 'asked' : 'ask' };
  }

  /** The workspaces this hub holds, by their own ids (shared or not). */
  private async heldWorkspaceIds(): Promise<Set<string>> {
    const ids = await Promise.all(this.entries.map((e) => (existsSync(e.dir) ? repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null) : null)));
    return new Set(ids.filter((id): id is string => !!id));
  }

  /** On a seat (0467): your workspaces as your computers last answered it, asked from your browser; null: not asked since it started. */
  private seatAnswered: SeatOffered[] | null = null;

  /** On a seat (0467): those your computers answered with that it does not hold now, nor is copying; none before it asks. */
  private async seatOffers(): Promise<Offered[]> {
    await this.opened();
    const held = await this.heldWorkspaceIds();
    return (this.seatAnswered ?? []).filter((w) => !held.has(w.id) && !this.joiningWorkspaces.has(w.id));
  }

  /**
   * On a seat (0467): your computers connected to it through your settings asked for your workspaces, each that answers
   * adding those it knows of; confirmed in your browser first, with your passkey (what is asked, said in `what`).
   */
  async seatAskYours(): Promise<YoursNow | null> {
    if (!this.o.you?.seat) throw new HttpError(404, 'Only a browser signed in to a server asks your other devices for your workspaces: here they are listed already');
    await this.opened();
    const answers = await this.askYourComputers('list', null, 'Ask your other devices which workspaces they have');
    const all = new Map<string, SeatOffered>();
    for (const a of answers) {
      for (const w of readSeatOffered(a) ?? []) {
        const had = all.get(w.id);
        all.set(w.id, had ? { ...had, on: [...new Set([...had.on, ...w.on])] } : w);
      }
    }
    this.seatAnswered = [...all.values()].sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    return this.yoursNow();
  }

  /**
   * Ask your computers connected to this seat through your settings (0467), signed by your present key in your browser
   * once you confirm there: what each that answered said. None answering: why, as an HttpError.
   */
  private async askYourComputers(op: YoursAsk['op'], workspace: string | null, what: string): Promise<unknown[]> {
    const signer = this.o.peers?.present?.signer;
    if (!signer) throw new HttpError(409, SEAT_NO_PRESENT_KEY);
    const peers = this.you?.peers();
    if (!peers) throw new HttpError(409, 'Your settings have not reached this server yet, so your other devices cannot be asked. Open Kuraa on one of them, then try again.');
    const links = [...peers.node.links.values()].filter((l) => l.accepted);
    if (!links.length) throw new HttpError(409, SEAT_NONE_CONNECTED);
    const held = [...(await this.heldWorkspaceIds())];
    const at = Date.now();
    const nonce = yoursNonce();
    const message = yoursAskMessage(peers.node.myKey, { op, workspace, at, nonce });
    let signed: { key: string; signature: string };
    try {
      signed = await signer.sign(() => message, what);
    } catch (e) {
      throw new HttpError(409, (e as Error).message);
    }
    const ask: YoursAsk = { op, workspace, held, at, nonce, ...signed };
    const settled = await Promise.allSettled(links.map((l) => peers.yours.ask(l, ask)));
    const answered = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (answered.length) return answered;
    const why = [...new Set(settled.map((s) => (s.status === 'rejected' ? (s.reason as Error).message : '')).filter((w) => w && w !== NOT_A_COMPUTER))];
    throw new HttpError(409, why.length ? `None of your other devices could answer: ${why.join('; ')}` : SEAT_NONE_CONNECTED);
  }

  /**
   * On a seat (0467): one of the workspaces your computers answered with, copied here from those that hold it, as any
   * device of yours copies one (0376); what it is copied by asked of them, confirmed in your browser first.
   */
  private async seatOpenYours(workspace: string, given?: unknown): Promise<{ added: HubWorkspace; backup: string | null }> {
    this.mayAdd();
    await this.opened();
    const offer = (await this.seatOffers()).find((w) => w.id === workspace);
    if (!offer) throw new HttpError(404, 'That workspace is not among those your other devices answered with, or is here already: ask them again');
    // Opened in your browser (0583), its entry given with the ask: else your computers asked for it, as you confirm.
    const opened = given === undefined ? null : readSeatEntry(given, workspace);
    if (given !== undefined && !opened) throw new HttpError(400, 'That is not what the workspace is copied by');
    const answers = opened ? [] : await this.askYourComputers('entry', workspace, `Copy “${offer.name}” here from your other devices`);
    const entry = opened ?? answers.map((a) => readSeatEntry(a, workspace)).find((e): e is SeatEntry => !!e);
    if (!entry) throw new HttpError(409, 'None of your other devices said how to copy that workspace: ask them again');
    return this.copyHere(entry.src.workspace, entry.src.name, async (dir, id, tell) => ({ node: await this.copyFromDevices(dir, id, entry.src, entry.also, undefined, tell) }));
  }

  /** Asks of seats answered here lately (0467), by nonce, with when: each answered once. */
  private readonly seatAsks = new Map<string, number>();
  /** When this hub started: an ask dated before may have been answered before it started again (0473, L7). */
  private readonly askedAfter = Date.now();

  /**
   * A seat of yours asking this computer for your workspaces (0467). Answered only where the asking device is yours, the
   * ask is signed for that device, lately, by a key your identity vouched for and no server holds (a present key, which
   * only your browser has: 0174), and not answered before: so a server cannot ask in your name. Its answer: the names
   * (list), or one workspace's entry; why not, thrown.
   */
  private async answerSeat(asker: string, ask: YoursAsk): Promise<unknown> {
    const identity = this.you?.peers()?.node.identity;
    const p = this.peerOptions().person;
    const me = p === null ? null : (p ?? (await this.keys.readPerson()));
    if (!identity || !me || !this.yours) throw new Error('this computer does not keep your list of workspaces');
    if ((await identity.personOf(asker))?.key !== me.id) throw new Error('the asking device is not one of yours');
    if ((await identity.personOf(ask.key))?.key !== me.id || (await identity.isHeld(ask.key))) throw new Error('it was not confirmed with a key only you hold');
    const now = Date.now();
    if (Math.abs(now - ask.at) > SEAT_ASK_MS) throw new Error('it was asked too long ago: ask again');
    if (!hcrypto.verify(yoursAskMessage(asker, ask), Buffer.from(ask.signature, 'hex'), Buffer.from(ask.key, 'hex'))) throw new Error('its signature is not that key’s');
    for (const [n, at] of this.seatAsks) if (at < now - 2 * SEAT_ASK_MS) this.seatAsks.delete(n);
    if (this.seatAsks.has(ask.nonce)) throw new Error('it was answered already');
    // Those answered are kept in memory alone: one dated before this start may be one answered then, replayed.
    if (ask.at < this.askedAfter) throw new Error('it was asked before this computer started again: ask again');
    this.seatAsks.set(ask.nonce, now);
    this.log(`your workspaces: ${ask.op === 'list' ? 'listed' : 'an entry given'} to a browser of yours on a server`);
    return ask.op === 'list' ? this.yours.forSeat(ask.held) : this.yours.entryForSeat(ask.workspace!, ask.held);
  }

  /**
   * One of them copied here (0376), from the computers of yours that hold it, the latest to say so first; where none of
   * them answers within a while (or none holds it), from its personal backup (0445). Where it came from: a backup's
   * address, or null (a computer of yours).
   */
  async openYours(workspace: string, given?: unknown): Promise<{ added: HubWorkspace; backup: string | null }> {
    if (this.o.you?.seat) return this.seatOpenYours(workspace, given);
    this.mayAdd();
    await this.opened();
    const found = await this.yours?.source(workspace);
    if (!found) throw new HttpError(404, 'That workspace is not on another computer of yours or in a backup of yours, or is here already');
    const { entry, devices, backups } = found;
    return this.copyHere(entry.workspace, entry.name, async (dir, id, tell) => {
      if (devices) {
        try {
          // With a backup to fall back on, your computers are waited for a while only.
          return { node: await this.copyFromDevices(dir, id, devices.src, devices.also, backups.length ? (this.o.yoursReachMs ?? YOURS_REACH_MS) : undefined, tell) };
        } catch (e) {
          if (!(e instanceof Unreached) || !backups.length) throw e;
          this.log(`[${id}] ${e.message}: copied from its backup instead`);
          await rm(dir, { recursive: true, force: true, maxRetries: 5 });
        }
      }
      const deviceKey = this.o.deviceKeyFor ? await this.o.deviceKeyFor(entry.workspace.id) : undefined;
      const store = this.you ?? null;
      tell({ step: 'copying', slowNetwork: false, ...(backups[0] ? { from: shownBackup(backups[0].url) } : {}) });
      const copied = await copyFromBackup({
        signal: this.stopping.signal, dir, workspace: entry.workspace, backups, env: NON_INTERACTIVE, log: (m) => this.log(`[${id}] ${m}`),
        login: (url) => backupSignIn(this.personFile, store, url), ...(this.joinName() ? { name: this.joinName() } : {}), ...(deviceKey ? { deviceKey } : {}),
      });
      return { backup: shownBackup(copied.from) };
    });
  }

  /**
   * A workspace copied from a device of it (0170: a seat, from its server's copy on
   * this computer; 0376: from another computer of yours, or any of `also`), into a
   * new folder here, as this hub's person's device; its host goes on with the
   * connection the copy made. Held already: that one.
   */
  async copyFrom(src: DeviceSource, also: { key: string; name: string }[] = []): Promise<HubWorkspace> {
    return (await this.copyHere(src.workspace, src.name, async (dir, id, tell) => ({ node: await this.copyFromDevices(dir, id, src, also, undefined, tell) }))).added;
  }

  /** A copy from a device of it (copyFromDevice), its node kept for the host; `reachMs`: how long to wait for one to answer. */
  private async copyFromDevices(dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void): Promise<PeerNode | undefined> {
    const { bootstrap, relays, person, vouched, heldByServer, present, computer, revokedFile, personFile, signing, lan } = this.peerOptions();
    const deviceKey = this.o.deviceKeyFor ? await this.o.deviceKeyFor(src.workspace.id) : undefined;
    const copied = await copyFromDevice({
      signal: this.stopping.signal, dir, workspace: src.workspace, from: src.from, ...(also.length ? { also } : {}), bootstrap, relays, lan, keep: true, log: (m) => this.log(`[${id}] ${m}`), ...(this.joinName() ? { name: this.joinName() } : {}), ...(tell ? { progress: tell } : {}),
      ...(person !== undefined ? { person } : {}), ...(vouched ? { vouched } : {}), ...(heldByServer ? { heldByServer } : {}), ...(present ? { present } : {}), ...(signing ? { signing } : {}),
      ...(computer ? { computer } : {}), ...(revokedFile ? { revokedFile } : {}), ...(personFile ? { personFile } : {}), ...(deviceKey ? { deviceKey } : {}), ...(reachMs ? { timeoutMs: reachMs } : {}),
    });
    return copied.node;
  }

  /**
   * A workspace copied into a new folder here by `copy`, and opened, its host going on with the node the copy kept, if
   * any. Held already: that one. Not copied: the folder taken away, and why said.
   */
  private copyHere(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<{ node?: PeerNode | undefined; backup?: string }>,
  ): Promise<{ added: HubWorkspace; backup: string | null }> {
    return this.keptUnderWay(this.copyHereNow(workspace, name, copy));
  }

  private async copyHereNow(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<{ node?: PeerNode | undefined; backup?: string }>,
  ): Promise<{ added: HubWorkspace; backup: string | null }> {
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
      let copied: { node?: PeerNode | undefined; backup?: string };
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
      return { added, backup: copied.backup ?? null };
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
        await initWorkspace(dir, name?.trim() || basename(dir));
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
  async openFolder(path: unknown, init: boolean): Promise<HubWorkspace> {
    this.mayOwn();
    this.mayAdd();
    if (typeof path !== 'string' || !isAbsolute(path)) throw new HttpError(400, 'Choose a folder on this computer');
    let isDir = false;
    try {
      isDir = (await lstat(path)).isDirectory();
    } catch { /* not there */ }
    if (!isDir) throw new HttpError(400, `There is no folder at ${path}.`);
    const info = await inspectFolder(path);
    if (!info.repoRoot && !init) {
      throw Object.assign(new HttpError(409, `${info.dir} does not keep versions yet`), { notRepository: { name: basename(info.dir), path: info.dir, entries: info.entries } });
    }
    return this.addFolder(info.repoRoot ?? info.dir, !info.repoRoot);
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
    const loaded = await this.loadComponents();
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
      formats: (this.o.hosts?.types ?? standardTypes).map((t) => ({ id: t.id, label: t.label })),
      features: knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests).map((f) => ({ id: f.id, label: f.label, description: f.description ?? '', ...(f.scope !== 'workspace' ? { scope: f.scope } : {}), ...(f.category ? { category: f.category } : {}) })),
      canAdd: this.canAdd,
      components: this.o.hosts?.components ?? [],
      componentsFolder: this.o.componentsDir ?? null,
      withoutComponents: !!this.o.withoutComponents,
      git: { libgit2: libgitHere(), inUse: gitInUse(store.current.gitProgram) },
    };
  }

  /**
   * The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments, beside the core's:
   * its features' (a tablet's among them), its formats' services' and what each manifest says (0474: a page part's own,
   * the editor's emoji picker). Anyone's to see, as the app's own list is.
   */
  async acknowledgments(): Promise<Acknowledgment[]> {
    const out: Acknowledgment[] = [];
    // And its shown types' services' (0428 §6: LibreOffice's).
    for (const [, s] of this.o.hosts?.formatServices ?? standardFormatServices) {
      for (const a of acknowledgmentsOf(s.acknowledges, (why) => this.log(`the service ${s.label}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    for (const f of this.o.hosts?.features ?? []) {
      for (const a of acknowledgmentsOf(f.acknowledges, (why) => this.log(`the feature ${f.id}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    for (const m of this.o.hosts?.manifests ?? []) {
      const { id, acknowledges } = m as { id?: unknown; acknowledges?: unknown };
      for (const a of acknowledgmentsOf(acknowledges, (why) => this.log(`the component ${String(id)}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    return out;
  }

  /**
   * Add a component from a folder (0196, step 8: Add from a folder…), its owner's alone: checked by its manifest, copied
   * into the Components folder (not its node_modules or .git: a component brings what it needs built into it), loaded,
   * and every workspace opened again with it. One that cannot be loaded is not added, saying why.
   */
  addComponent(from: unknown): Promise<SettingsView> {
    return this.serial(async () => {
      this.mayOwn();
      const dir = this.o.componentsDir;
      if (!dir) throw new HttpError(404, 'This host has no Components folder: its components are named when it starts');
      if (this.o.withoutComponents) throw new HttpError(409, 'Started without components from elsewhere: start it as usual to add one');
      if (typeof from !== 'string' || !isAbsolute(from)) throw new HttpError(400, 'Which folder? Its full path');
      let pkg: Record<string, unknown>;
      try {
        pkg = JSON.parse(await readFile(join(from, 'package.json'), 'utf8')) as Record<string, unknown>;
      } catch {
        throw new HttpError(400, `${from} is not a component: it has no package.json`);
      }
      const problem = pkg.kuraa === undefined ? 'its package.json has no "kuraa" manifest' : manifestProblem(pkg.kuraa, typeof pkg.name === 'string' ? pkg.name : null);
      if (problem) throw new HttpError(400, `${from} is not a component this host can add: ${problem}`);
      const id = (pkg.kuraa as { id: string }).id;
      const listed = (this.o.hosts?.components ?? []).find((c) => c.id === id && !c.removed);
      if (listed) throw new HttpError(409, `${listed.label} (${id}) is added already: remove it, and start the app again, to add another version`);
      // Removed, but in use until the app starts again (a module once loaded stays): another version of it would be
      // two of its ids at once, which no workspace opens with.
      const removed = (this.o.hosts?.components ?? []).find((c) => c.id === id && c.removed);
      if (removed) throw new HttpError(409, `${removed.label} (${id}) was removed, and is in use until the app starts again: start the app again, then add this version`);
      const to = join(dir, id);
      if (existsSync(to)) throw new HttpError(409, `${to} is there already: remove it, and start the app again, to add another version`);
      await mkdir(dir, { recursive: true });
      await cp(from, to, { recursive: true, filter: (src) => !/[\\/](node_modules|\.git)$/.test(src) });
      // Checked against every id loaded (0196): one already in use is refused, not added to take every workspace down.
      const loaded = await loadComponents([to], { tolerant: true, from: 'folder', loaded: loadedIds(this.o.hosts ?? {}) });
      const info = loaded.components[0];
      if (!info || info.problem) {
        await rm(to, { recursive: true, force: true });
        throw new HttpError(400, info?.problem ?? `${from} could not be loaded`);
      }
      const hosts = this.o.hosts ?? {};
      this.o.hosts = withLoaded(hosts, loaded);
      this.log(`added the component ${info.label} (${id}) from ${from}`);
      await this.reconfigure();
      return this.settingsView();
    });
  }

  /**
   * Take a component out of the Components folder (0196, step 8): its folder removed now; it is in use until the app
   * starts again (a module once loaded cannot be unloaded), and Settings says so.
   */
  removeComponent(id: string): Promise<SettingsView> {
    return this.serial(async () => {
      this.mayOwn();
      const c = (this.o.hosts?.components ?? []).find((x) => x.id === id && x.from === 'folder' && !x.removed);
      if (!c || !this.o.componentsDir) throw new HttpError(404, `No component ${id} in the Components folder`);
      const at = resolve(c.path);
      if (dirname(at) !== resolve(this.o.componentsDir)) throw new HttpError(409, `${at} is not in the Components folder`);
      await rm(at, { recursive: true, force: true });
      c.removed = true;
      this.log(`removed the component ${c.label} (${id}): gone when the app starts again`);
      return this.settingsView();
    });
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
      const { deviceName, saveBattery, saveData, deviceFeatures, deviceSlots } = store.saved;
      if (await store.save({ ...(v && typeof v === 'object' ? v : {}), deviceName, saveBattery, saveData, deviceFeatures, deviceSlots })) {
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
      // What was sent back from its imports (0415) goes with it (0613 L22).
      this.sentBack.delete(id);
      if (was) void this.yours?.removed(was.workspace, was.key);
      this.entries = this.entries.filter((x) => x !== e);
      await this.save();
      // Its documents no longer found by the system's search.
      void this.search?.forget(id).catch((err: Error) => this.log(`[${id}] the system's search: ${err.message}`));
      if (!o.putAway) {
        this.log(`removed workspace ${e.name} from the list (its folder stays: ${e.dir})`);
        return null;
      }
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

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = requestUrl(req);
    if (!url) return send(res, 400, { error: 'Bad request' });
    const w = /^\/w\/([a-z0-9-]+)(\/.*)?$/.exec(url.pathname);
    if (!hostAllowed(req, this.gate)) return refuseHost(res);
    try {
      // A server is headless (0099): its own few routes, with the access code, and nothing else.
      if (this.o.server) {
        if (!url.pathname.startsWith('/hub/api/')) return send(res, 404, { error: HEADLESS });
        if (!sameToken(tokenOf(req), this.token)) return send(res, 401, { error: 'Unauthorized' });
        return await this.serverApi(req, res, url);
      }
      if (w) return this.pass(req, res, w[1]!, `${w[2] ?? '/'}${url.search}`);
      if (url.pathname.startsWith('/hub/api/')) {
        corsHeaders(req, res, this.gate);
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          return void res.end();
        }
        if (!sameToken(tokenOf(req), this.token)) return send(res, 401, { error: 'Unauthorized' });
        return await this.api(req, res, url);
      }
      // Your identity, with no workspace asked for (0386: the welcome signs you in from another device; Settings › You):
      // the hub's own, where it keeps its owner's, as each of its workspaces' hosts answers them.
      if (this.owner && (url.pathname.startsWith('/api/person') || url.pathname.startsWith('/api/pair'))) {
        corsHeaders(req, res, this.gate);
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          return void res.end();
        }
        if (!sameToken(tokenOf(req), this.token)) return send(res, 401, { error: 'Unauthorized' });
        if (await personRequest(this.personHost(), req, res, url)) return;
      }
      // A client that asks a hub for one workspace's API is told this is a hub.
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/git')) return send(res, 404, { error: 'This is a hub: workspaces are under /w/<id>', hub: true });
      // The programs the render page runs (0300), as published: no access code, as the page's own files need none.
      if (this.renderPage && url.pathname.startsWith(RENDER_TOOLS_PATH) && req.method === 'GET') return await serveRenderTool(decodeURIComponent(url.pathname.slice(RENDER_TOOLS_PATH.length)), res, this.renderPages);
      // Components' client halves (0196, step 6), the same for every workspace.
      if (await serveComponentFile(this.o.hosts?.clients, req, res)) return;
      // Whose page it is, on a device several people use (0402): it keeps its storage by their folder, as a seat's
      // page does by the seat (0173). The first person's says nothing, and keeps it as before.
      const folder = this.o.people?.folder;
      serveStaticFrom(this.o.staticDir, req, res, folder ? `<meta name="kuraa-person" content="${folder}" />` : undefined);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (!res.headersSent) send(res, status, errorBody(err));
      else res.end();
    }
  }

  /** What a server's part is given of this hub (ServerHub). */
  private readonly forServer: ServerHub = {
    root: () => this.root,
    entries: () => this.entries,
    list: () => this.list(),
    peersOf: (id) => this.hosts.get(id)?.host.peers ?? null,
    opening: (id) => this.opening.has(id),
    remove: async (id) => void (await this.remove(id)),
    save: () => this.save(),
    log: (m) => this.log(m),
  };

  private sweepTimer: NodeJS.Timeout | undefined;

  /**
   * A server's API (0099), all it answers: its part's own routes (the workspaces it holds and how each stands, its
   * status and metrics, its key given up: @kuraa-writer/server's), joining one by a link for a server (POST
   * /hub/api/workspaces, kind join), how a join is going, and letting one go. No workspace's files, history or
   * people: whoever has the access code runs the server, and sees what it holds only by `kuraa-server list`.
   */
  private async serverApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (await this.o.server!.api(req, res, url)) return;
    const route = `${req.method} ${url.pathname}`;
    if (route === 'POST /hub/api/workspaces') {
      const b = await readChecked(req, body({ kind: opaque }).loose());
      if (b.kind !== 'join') throw new HttpError(403, 'A server holds workspaces shared with it: it makes none of its own');
      const { invitation, progress } = checked(joinIn('Give an invite link for a server'), b);
      return send(res, 201, { workspace: await this.join(invitation, progress) });
    }
    const joining = /^\/hub\/api\/joins\/([^/]+)$/.exec(url.pathname);
    if (joining && req.method === 'GET') {
      const status = JOIN_ID.test(joining[1]!) ? this.joinStatus(joining[1]!) : null;
      return status ? send(res, 200, status) : send(res, 404, { error: 'No join under way by that id' });
    }
    // A workspace let go of (kuraa-host server remove <id>): off the list, and its copy here taken away; the server
    // stays in the workspace until its owner takes it out.
    const one = /^\/hub\/api\/workspaces\/([a-z0-9-]+)$/.exec(url.pathname);
    if (one && req.method === 'DELETE') {
      const e = this.entries.find((x) => x.id === one[1]);
      await this.remove(one[1]!);
      if (e) await rm(e.dir, { recursive: true, force: true, maxRetries: 5 });
      return send(res, 200, { ok: true });
    }
    throw new HttpError(404, HEADLESS);
  }

  /** Open workspaces, `at` at a time (a server's start: 0099); each listed as opening until it has. */
  private async openInTurn(list: Entry[], at: number): Promise<void> {
    // Said as it starts and once all are open (or could not be): one workspace slow to open is then not a server that
    // seems stuck, and one that could not is plain without a `server list`.
    if (list.length) this.log(`opening ${list.length} workspace${list.length === 1 ? '' : 's'}, ${Math.min(at, list.length)} at a time…`);
    const began = Date.now();
    // Each listed as opening from now: waiting its turn, until its own opening is done (which takes its place).
    const done = new Map<string, () => void>();
    for (const e of list) this.opening.set(e.id, new Promise<void>((r) => done.set(e.id, r)));
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const e = list[next++]!;
        await this.open(e).catch(() => undefined);
        done.get(e.id)?.();
      }
    };
    await Promise.all(Array.from({ length: Math.min(at, list.length) }, worker));
    if (!list.length || this.closing) return;
    const failed = list.filter((e) => this.errors.has(e.id)).length;
    const took = `${Math.round((Date.now() - began) / 100) / 10} s`;
    this.log(failed ? `${list.length - failed} of ${list.length} workspaces open (${took}); ${failed} could not open, as said above` : list.length === 1 ? `1 workspace open (${took})` : `all ${list.length} workspaces open (${took})`);
  }

  /** How many joins are under way (a server's update waits for them: 0099). */
  get joinsUnderWay(): number {
    return this.joiningNow;
  }

  private joiningNow = 0;

  /**
   * A server's folder after a stop at any moment (0099): folders the list does
   * not name (a join cut short) taken up where the join got as far as a copy
   * checked out and its link noted, else taken away; and in every workspace,
   * git's locks a stop mid-write left (no other process holds them: the server
   * holds its folder alone), which would otherwise stop it opening, or merging.
   */
  private async recoverServer(): Promise<void> {
    const listed = new Set(this.entries.map((e) => resolve(e.dir)));
    let changed = false;
    for (const name of await readdir(this.root).catch(() => [] as string[])) {
      const dir = join(this.root, name);
      if (name.startsWith('.') || listed.has(resolve(dir)) || !(await lstat(dir).catch(() => null))?.isDirectory()) continue;
      await this.clearLocks(dir);
      const head = ((await repositoryAt(dir).commitAt('HEAD')) ?? '');
      if (head && existsSync(join(dir, '.git', 'kuraa', 'joined-link')) && /^[a-z0-9-]+$/.test(name) && (await shared(dir))) {
        this.entries.push({ id: name, name: (await readWorkspaceName(dir)) ?? 'Shared workspace', dir, added: new Date().toISOString() });
        this.log(`[${name}] a join cut short after its copy: taken up`);
        changed = true;
      } else {
        await rm(dir, { recursive: true, force: true }).catch((e: Error) => this.log(`[${name}] could not remove what a join cut short left: ${e.message}`));
        this.log(`[${name}] a join cut short before its copy: taken away`);
      }
    }
    for (const e of this.entries) await this.clearLocks(e.dir);
    if (changed) await this.save();
  }

  /** Git's locks in a repository, a stop mid-write left (index, config, HEAD, packed-refs, any ref's): taken away. */
  private async clearLocks(dir: string): Promise<void> {
    const gitDir = join(dir, '.git');
    const gone: string[] = [];
    for (const f of ['index.lock', 'config.lock', 'HEAD.lock', 'ORIG_HEAD.lock', 'packed-refs.lock', 'shallow.lock']) {
      if (existsSync(join(gitDir, f))) gone.push(join(gitDir, f));
    }
    const walk = async (d: string): Promise<void> => {
      for (const x of await readdir(d, { withFileTypes: true }).catch(() => [])) {
        const p = join(d, x.name);
        if (x.isDirectory()) await walk(p);
        else if (x.name.endsWith('.lock')) gone.push(p);
      }
    };
    await walk(join(gitDir, 'refs'));
    for (const f of gone) await rm(f, { force: true }).catch(() => undefined);
    if (gone.length) this.log(`[${basename(dir)}] took away ${gone.length} lock${gone.length === 1 ? '' : 's'} git left when stopped`);
  }

  private async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const route = `${req.method} ${url.pathname}`;
    if (route === 'GET /hub/api/workspaces') {
      await this.readOwnIds();
      return send(res, 200, this.listing());
    }
    // A seat's person's present key (0174, step 2): the changes waiting for it, and the page's answer to each.
    if (route === 'GET /hub/api/signing') return send(res, 200, { asked: this.o.peers?.present?.signer.asked() ?? [] });
    const signing = /^POST \/hub\/api\/signing\/([A-Za-z0-9_-]{1,40})$/.exec(route);
    if (signing) {
      const signer = this.o.peers?.present?.signer;
      const b = await readBody(req);
      if (!signer) return send(res, 404, { error: 'Nothing here is signed in your browser' });
      if (b.refuse === true) return send(res, signer.refuse(signing[1]!) ? 200 : 404, { ok: true });
      if (typeof b.key !== 'string' || typeof b.signature !== 'string' || !signer.answer(signing[1]!, b.key, b.signature)) return send(res, 400, { error: 'That is not your key’s signature for this change' });
      return send(res, 200, { ok: true });
    }
    // The owner's routes (0047): someone else refused before what they send is read (up to its limit, 64 MB).
    if (route === 'POST /hub/api/workspaces/open' || route === 'PUT /hub/api/settings' || route === 'POST /hub/api/components' || route === 'PUT /hub/api/device' || route === 'PUT /hub/api/saving' || route === 'PUT /hub/api/device-features' || route === 'PUT /hub/api/device-slots') this.mayOwn();
    // This device's name (0332): what it is called in every workspace, the owner's to give.
    if (route === 'GET /hub/api/device') return send(res, 200, await this.deviceName());
    // The people on this device (0402): who is kept here, and switching to another, or signing out (folder null).
    // The list asked where there is none to give (a page not the owner's, a server's; a host of one person's): no one
    // (null), not a refusal, as every page asks it as it opens and a refusal is an error in its console each time.
    if (route === 'GET /hub/api/people' && (!this.owner || !this.o.people)) return send(res, 200, null);
    if (route.startsWith('GET /hub/api/people') || route.startsWith('POST /hub/api/people/')) {
      this.mayOwn();
      const people = this.o.people;
      if (!people) return send(res, 404, { error: 'This host is one person’s' });
      if (route === 'GET /hub/api/people') return send(res, 200, { signedIn: people.folder, people: await people.list(), outOfSight: people.outOfSight === true, ...(people.alongside ? { alongside: true } : {}), ...(people.show ? { windows: true } : {}), ...(people.pageOf ? { switches: true } : {}) });
      // The page of someone signed in (0479, step 6), for a phone's one window to show: the window's person's, no folder given.
      if (route === 'GET /hub/api/people/page') {
        const folder = url.searchParams.get('folder') ?? undefined;
        const page = people.pageOf ? await people.pageOf(folder) : null;
        return page ? send(res, 200, page) : send(res, 404, { error: 'No one by that folder is signed in on this device' });
      }
      // Someone new signed in beside the others (0479, step 5): their hub's welcome makes them, in a window of theirs.
      if (route === 'POST /hub/api/people/new') {
        if (!people.signInNew) return send(res, 404, { error: 'Not found' });
        const started = await people.signInNew().catch((e: Error) => {
          throw new HttpError(400, e.message);
        });
        return send(res, 201, started);
      }
      // The window of someone signed in here brought forward (0479, step 5), where the app has a window for each.
      if (route === 'POST /hub/api/people/show') {
        const { folder } = await readChecked(req, z.object({ folder: z.string() }, { error: 'Whose window to show (folder)' }));
        if (!people.show) return send(res, 404, { error: 'This app has one window' });
        if (!(await people.list()).some((p) => p.folder === folder && p.signedIn)) return send(res, 404, { error: 'No one by that folder is signed in on this device' });
        people.show(folder);
        return send(res, 200, { ok: true });
      }
      // Someone kept here signed in beside the others (0479): their hub's address and access code, for a window of theirs.
      if (route === 'POST /hub/api/people/also') {
        const { folder } = await readChecked(req, z.object({ folder: z.string() }, { error: 'Whose folder to sign in beside the others (folder)' }));
        if (!people.signInAlso) return send(res, 404, { error: 'Not found' });
        const started = await people.signInAlso(folder).catch((e: Error) => {
          throw new HttpError(400, e.message);
        });
        return send(res, 201, started);
      }
      // Whose a link, a search result or a notification is (0479): this window's person's, or someone else's signed in.
      if (route === 'GET /hub/api/people/whose') {
        const workspace = url.searchParams.get('workspace') || undefined;
        const person = url.searchParams.get('person') || undefined;
        const whose = people.whose ? await people.whose({ ...(workspace ? { workspace } : {}), ...(person ? { person } : {}) }) : 'mine';
        return whose === null ? send(res, 404, { error: 'No one signed in on this device has it' }) : send(res, 200, whose === 'mine' ? { mine: true } : whose);
      }
      // What deleting your keys as you sign out would cost (step 3): for the warning to say it.
      if (route === 'GET /hub/api/people/keys') return send(res, 200, await this.keysHere());
      // Your recovery key, to save before your keys go with it (0066's, here with no workspace open).
      if (route === 'GET /hub/api/people/recovery') {
        const line = await this.keys.recoveryLine();
        return line ? send(res, 200, { line }) : send(res, 404, { error: 'Your recovery key is not on this device' });
      }
      if (route === 'POST /hub/api/people/recovery/saved') {
        await this.keys.recoverySaved().catch((e: Error) => {
          throw new HttpError(400, e.message);
        });
        return send(res, 200, await this.keysHere());
      }
      if (route === 'POST /hub/api/people/sign-in') {
        const { line } = await readChecked(req, z.object({ line: z.string().trim().min(1) }, { error: 'The words your other device shows, your identity’s line, or your recovery key (line)' }));
        return send(res, 200, await this.signInAgain(line));
      }
      if (route === 'POST /hub/api/people/forget') {
        const f = await readChecked(req, z.object({ folder: z.string(), force: z.boolean().optional() }, { error: 'Whose folder to forget (folder)' }));
        const only = await people.forget(f.folder, { force: f.force === true }).catch((e: Error) => {
          throw new HttpError(400, e.message);
        });
        if (only) return send(res, 409, { error: 'Some of their workspaces have work no other device has yet', ...only });
        return send(res, 200, { people: await people.list() });
      }
      if (route !== 'POST /hub/api/people/switch') return send(res, 404, { error: 'Not found' });
      const b = await readChecked(req, z.object({ folder: z.string().nullable(), remove: z.boolean().optional(), force: z.boolean().optional(), deleteKeys: z.boolean().optional() }, { error: 'Whose folder to switch to (folder), or null to sign out; whether to remove your workspaces (remove) and your keys (deleteKeys) from this device' }));
      const folder = b.folder;
      if (folder !== null && !(await people.list()).some((p) => p.folder === folder)) return send(res, 404, { error: 'No one by that folder is kept on this device' });
      // Your workspaces removed as you go only once their work is held elsewhere, unless you say so again (force).
      if (b.remove && !b.force) {
        const only = await this.onlyHere();
        if (only.length) return send(res, 409, { error: 'Some of your workspaces have work no other device has yet', onlyHere: only });
      }
      // Your keys deleted: this device's key revoked by your identity first, as you ask, your presence asked where the key
      // store keeps it (0578); declined, nothing is done.
      const holder = b.deleteKeys ? await this.keys.readPerson() : null;
      const revocation = holder?.inStore ? await identityAct('sign out and delete your keys from this device', () => this.keys.ownRevocation()) : null;
      // Answered first: the switch closes this hub, and the page waits for the next and loads again.
      res.once('finish', () => void people.switchTo(folder, { remove: b.remove === true, deleteKeys: b.deleteKeys === true, ...(revocation ? { revocation } : {}) }).catch((e: Error) => this.log(`could not switch: ${e.message}`)));
      return send(res, 202, { ok: true });
    }
    if (route === 'GET /hub/api/saving') return send(res, 200, this.saveChoices());
    // The features for you and for this device, with no workspace open (0417 §10); this device's choices of its own.
    if (route === 'GET /hub/api/features') return send(res, 200, { features: this.scopedFeatures() });
    if (route === 'GET /hub/api/device-features') {
      const chosen = this.deviceFeatures();
      return chosen ? send(res, 200, { features: chosen }) : send(res, 404, { error: 'This host keeps no settings of its own' });
    }
    if (route === 'PUT /hub/api/device-features') {
      const b = await readChecked(req, z.object({ id: z.string().regex(FEATURE_ID), on: z.boolean() }, { error: 'A device’s feature (id) and whether it is on (on)' }));
      return send(res, 200, { features: await this.setDeviceFeature(b.id, b.on) });
    }
    // What this device chose for its slots (0417 §7: which navigation, which pop-up menus).
    if (route === 'GET /hub/api/device-slots') {
      const chosen = this.deviceSlots();
      return chosen ? send(res, 200, { slots: chosen }) : send(res, 404, { error: 'This host keeps no settings of its own' });
    }
    if (route === 'PUT /hub/api/device-slots') {
      const b = await readChecked(req, z.object({ slot: z.string().max(40), chosen: z.string().min(1).max(200).nullable() }, { error: 'A device’s slot (slot) and what is chosen for it (chosen), or null for Kuraa’s own' }));
      return send(res, 200, { slots: await this.setDeviceSlot(b.slot, b.chosen) });
    }
    if (route === 'PUT /hub/api/saving') return send(res, 200, await this.setSaveChoices(await readChecked(req, z.unknown())));
    if (route === 'PUT /hub/api/device') return send(res, 200, await this.setDeviceName((await readChecked(req, z.object({ name: z.string() }, { error: 'The device’s name (name)' }))).name));
    if (route === 'POST /hub/api/workspaces/open') {
      const b = await readBody(req);
      try {
        return send(res, 201, { workspace: await this.openFolder(b.path, b.init === true) });
      } catch (e) {
        const notRepository = (e as { notRepository?: unknown }).notRepository;
        if (notRepository) return send(res, 409, { ...errorBody(e), notRepository });
        throw e;
      }
    }
    if (route === 'GET /hub/api/folders') return send(res, 200, await this.folders(url.searchParams.get('path'), url.searchParams.get('hidden') === '1'));
    if (route === 'GET /hub/api/you' || route === 'PATCH /hub/api/you') {
      // Your settings (0205): the owner's, where this hub keeps them; elsewhere the page keeps them, as before. On a
      // seat (0384), its person's, whose pages alone reach it (through the server's sign-in).
      if (!this.o.you?.seat) this.mayOwn();
      if (route === 'GET /hub/api/you') {
        const settings = await this.you?.read();
        // Only read here (0582): the page keeps its changes on this device.
        return settings ? send(res, 200, { settings, ...(this.you?.readOnly ? { readOnly: true } : {}) }) : send(res, 404, { error: 'Your settings are not kept by this host' });
      }
      const b = await readChecked(req, z.object({ change: z.record(z.string(), z.unknown()), fill: z.boolean().optional() }, { error: 'The settings to change (change), and whether only to fill in those not set (fill)' }));
      // A seat of someone who only uses a browser: founded as their page first asks, once they confirm (0384).
      if (this.you && this.o.you?.seat && !(await this.you.read())) await this.you.found();
      if (!this.you || !(await this.you.read())) return send(res, 404, { error: 'Your settings are not kept by this host' });
      // Only read here (0582): nothing filled in (the keeper's store has what it has); a change refused (409).
      if (this.you.readOnly && b.fill === true) return send(res, 200, { settings: await this.you.read(), readOnly: true });
      return send(res, 200, { settings: await this.you.change(b.change, { fill: b.fill === true }) });
    }
    // Your own themes (0471, step 5), kept with your settings where this hub keeps them: listed, a font of one, one
    // kept (its fonts as base64, in its fontFiles' order; none given: those it has), one taken away.
    if (url.pathname === '/hub/api/you/themes' || url.pathname.startsWith('/hub/api/you/themes/')) {
      if (!this.o.you?.seat) this.mayOwn();
      if (!this.you || !(await this.you.read())) return send(res, 404, { error: 'Your settings are not kept by this host' });
      if (route === 'GET /hub/api/you/themes') return send(res, 200, { themes: await this.you.themes() });
      const m = /^\/hub\/api\/you\/themes\/([a-z0-9][a-z0-9-]{0,63})(\/font)?$/.exec(url.pathname);
      if (!m) return send(res, 404, { error: 'No such theme of yours' });
      if (req.method === 'GET' && m[2]) {
        const bytes = await this.you.themeFont(m[1]!, url.searchParams.get('file') ?? '');
        if (!bytes) return send(res, 404, { error: 'No such font of a theme of yours' });
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-length': bytes.length });
        res.end(bytes);
        return;
      }
      if (req.method === 'PUT' && !m[2]) {
        const b = await readChecked(req, z.object({ theme: z.unknown(), fonts: z.array(z.string().max(3_000_000)).max(12).optional(), draft: z.unknown().optional(), base: z.unknown().optional() }, { error: 'The theme (theme), the fonts it brings as base64 in its fontFiles’ order (fonts; none: those it has), the colours it waits on (draft, 0559; none: none), and the theme it was based on (base, 0566; none: Kuraa’s own)' }));
        await this.you.saveTheme(m[1]!, b.theme, b.fonts ? b.fonts.map((f) => new Uint8Array(Buffer.from(f, 'base64'))) : null, b.draft ?? null, b.base ?? null);
        return send(res, 200, { themes: await this.you.themes() });
      }
      if (req.method === 'DELETE' && !m[2]) {
        await this.you.removeTheme(m[1]!);
        return send(res, 200, { themes: await this.you.themes() });
      }
      return send(res, 405, { error: 'Not a way to change your themes' });
    }
    if (route === 'GET /hub/api/settings') return send(res, 200, await this.settingsView());
    if (route === 'GET /hub/api/acknowledgments') return send(res, 200, { acknowledgments: await this.acknowledgments() });
    if (route === 'PUT /hub/api/settings') return send(res, 200, await this.saveSettings(await readBody(req)));
    // Your workspaces on your other computers (0376): those not here, and one copied here; the owner's, or a seat's
    // person's (0467), whose page it is.
    if (route === 'GET /hub/api/yours') {
      this.mayYours();
      const now = await this.yoursNow();
      return now ? send(res, 200, now) : send(res, 404, { error: 'Your settings are not kept by this host' });
    }
    // A seat asking your computers for them (0467), as you confirm with your passkey.
    if (route === 'POST /hub/api/yours/ask') {
      this.mayYours();
      const now = await this.seatAskYours();
      return now ? send(res, 200, now) : send(res, 404, { error: 'Your settings are not kept by this host' });
    }
    // A seat's browser opening your settings' sealed part itself (0583): what is sealed to it, read; its box key said;
    // the names of your workspaces it opened, listed here as your computers' answer is.
    if (route === 'GET /hub/api/you/sealed') {
      this.maySeat();
      // A credential your computers share, by its name, for your browser to open and give this seat to keep (0587).
      const sealed = await this.you?.forBrowsers(this.o.peers?.present?.signer.keys ?? [], url.searchParams.get('credential') ?? undefined);
      if (!sealed) return send(res, 404, { error: 'Your settings are not kept by this host' });
      // What it holds that you are in, for your browser to seal into your settings as a computer of yours does its own.
      const holding = (await this.heldHere()).filter((h) => h.inside).map(({ inside: _inside, ...h }) => h);
      return send(res, 200, { ...sealed, held: [...(await this.heldWorkspaceIds())], holding });
    }
    // What your browser sealed of the workspaces held here (0583): written into your settings, unopened, only for a
    // workspace held here and this seat as its holder, so a page says nothing of any other.
    if (route === 'POST /hub/api/yours/noted') {
      this.maySeat();
      const b = await readBody(req);
      const holding = new Map((await this.heldHere()).filter((h) => h.inside).map((h) => [h.workspace.id, h.key]));
      const sealedText = (v: unknown, most: number): v is string => typeof v === 'string' && v.length <= most && /^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(v);
      const workspaces = b.workspaces && typeof b.workspaces === 'object' && !Array.isArray(b.workspaces) ? Object.entries(b.workspaces as Record<string, unknown>) : null;
      const holders = Array.isArray(b.holders) ? (b.holders as { id?: unknown; key?: unknown; sealed?: unknown }[]) : null;
      if (!workspaces || !holders || workspaces.length > 2000 || holders.length > 2000) throw new HttpError(400, 'What to say of the workspaces held here: workspaces (sealed, by id) and holders (id, key, sealed)');
      for (const [id, v] of workspaces) if (!holding.has(id) || !sealedText(v, 1024 * 1024)) throw new HttpError(400, 'That is not a workspace held here, sealed');
      for (const h of holders) if (typeof h?.id !== 'string' || holding.get(h.id) !== h.key || !sealedText(h.sealed, 4096)) throw new HttpError(400, 'That is not this seat in a workspace held here, sealed');
      if (!this.you) return send(res, 404, { error: 'Your settings are not kept by this host' });
      await this.you.changeWorkspaces({ workspaces: Object.fromEntries(workspaces) as Record<string, string>, holders: holders.map((h) => ({ id: h.id as string, key: h.key as string, sealed: h.sealed as string })) });
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /hub/api/you/box') {
      this.maySeat();
      const b = await readBody(req);
      const key = String(b.key ?? '');
      if (!this.o.peers?.present?.signer.keys.includes(key)) throw new HttpError(403, 'That is not a key of yours in this browser');
      if (!this.you) return send(res, 404, { error: 'Your settings are not kept by this host' });
      await this.you.sayBrowserBox(key, String(b.box ?? ''), String(b.proof ?? ''));
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /hub/api/yours/opened') {
      this.maySeat();
      const b = await readBody(req);
      const list = readSeatOffered(b.workspaces);
      if (!list) throw new HttpError(400, 'Your workspaces, each its id, its name and where it is (workspaces)');
      this.seatAnswered = [...list].sort((x, y) => x.name.localeCompare(y.name) || (x.id < y.id ? -1 : 1));
      return send(res, 200, await this.yoursNow());
    }
    const yours = /^\/hub\/api\/yours\/([0-9a-f]{16,128})$/.exec(url.pathname);
    if (yours && req.method === 'POST') {
      this.mayYours();
      // On a seat, what it is copied by, where your browser opened it (0583): no computer of yours asked for it.
      const given = this.o.you?.seat ? (await readBody(req)).entry : undefined;
      const { added, backup } = await this.openYours(yours[1]!, given);
      return send(res, 201, { workspace: this.shown(added), ...(backup ? { backup } : {}) });
    }
    // The repositories that could be made for a new workspace's backups (0466), as Add a workspace offers them; the owner's.
    if (route === 'GET /hub/api/backup-offers') {
      this.mayOwn();
      return send(res, 200, { offers: await this.backupOffers() });
    }
    // Your servers (0442): listed, paired by the words a server shows, changed, removed, and handed a workspace; the owner's.
    // A seat's page (0539) is told what it may know of them, and does nothing with them.
    if (route === 'GET /hub/api/servers' && this.o.you?.seat) return send(res, 200, { servers: null, seat: await this.seatServers() });
    if (url.pathname === '/hub/api/servers' || url.pathname.startsWith('/hub/api/servers/')) {
      this.mayOwn();
      if (route === 'GET /hub/api/servers') {
        const servers = await this.yourServers();
        return servers ? send(res, 200, { servers }) : send(res, 404, { error: 'Your settings are not kept by this host' });
      }
      if (!this.servers) return send(res, 404, { error: 'Your settings are not kept by this host' });
      if (route === 'POST /hub/api/servers/pair') {
        const b = await readChecked(req, body({ code: z.string({ error: 'The words the server shows' }).max(200, { error: 'The words the server shows' }) }));
        return send(res, 201, { server: await this.servers.pair(b.code) });
      }
      const add = /^\/hub\/api\/servers\/([0-9a-f]{64})\/add\/([a-z0-9-]+)$/.exec(url.pathname);
      if (add && req.method === 'POST') {
        await this.giveToServer(add[1]!, add[2]!);
        return send(res, 200, { ok: true });
      }
      const one = /^\/hub\/api\/servers\/([0-9a-f]{64})$/.exec(url.pathname);
      if (one && req.method === 'PATCH') {
        const b = await readChecked(req, body({ newWorkspaces: z.boolean().optional() }));
        return send(res, 200, { server: await this.servers.set(one[1]!, b) });
      }
      if (one && req.method === 'DELETE') return send(res, 200, await this.servers.remove(one[1]!));
      // Its owner and admins (0451): listed; words for an admin; an admin taken off, or made the owner.
      const people = /^\/hub\/api\/servers\/([0-9a-f]{64})\/people$/.exec(url.pathname);
      if (people && req.method === 'GET') return send(res, 200, await this.servers.people(people[1]!, { fresh: url.searchParams.get('fresh') === '1' }));
      // Whether it is reached (0520), as Settings › You shows it.
      const status = /^\/hub\/api\/servers\/([0-9a-f]{64})\/status$/.exec(url.pathname);
      if (status && req.method === 'GET') return send(res, 200, await this.servers.status(status[1]!));
      const words = /^\/hub\/api\/servers\/([0-9a-f]{64})\/admin-words$/.exec(url.pathname);
      if (words && req.method === 'POST') return send(res, 201, await this.servers.adminWords(words[1]!));
      const person = /^\/hub\/api\/servers\/([0-9a-f]{64})\/people\/([0-9a-f]{64})(\/owner)?$/.exec(url.pathname);
      if (person && req.method === 'DELETE' && !person[3]) {
        await this.servers.removeAdmin(person[1]!, person[2]!);
        return send(res, 200, { ok: true });
      }
      if (person && req.method === 'POST' && person[3]) {
        await this.servers.makeOwner(person[1]!, person[2]!);
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'No such route' });
    }
    // Components from elsewhere (0196, step 8): added from a folder, removed from the Components folder.
    if (route === 'POST /hub/api/components') return send(res, 200, await this.addComponent(((await readBody(req)) as { path?: unknown } | null)?.path));
    if (req.method === 'DELETE' && url.pathname.startsWith('/hub/api/components/')) {
      let id: string;
      try {
        id = decodeURIComponent(url.pathname.slice('/hub/api/components/'.length));
      } catch {
        // Escapes that are not UTF-8 (%E0): no component's id, and the asker's mistake, not the hub's.
        throw new HttpError(400, 'That is not a component’s id');
      }
      return send(res, 200, await this.removeComponent(id));
    }
    if (route === 'POST /hub/api/workspaces') {
      const b = await readChecked(req, z.discriminatedUnion('kind', [
        // With the servers of yours to hand it to as it is made (0442), by key; and the repositories to make for its
        // backups (0466), by their offers' keys.
        body({ kind: z.literal('new'), name: opaque, servers: z.array(z.string().max(64)).max(20).optional(), backups: z.array(z.string().max(200)).max(10).optional(), progress: z.string().regex(JOIN_ID).optional().catch(undefined) }),
        joinIn('Paste an invitation or subscription link').extend({ kind: z.literal('join') }),
      ], { error: 'Add a new workspace (kind: new) or join one (kind: join)' }));
      if (b.kind === 'new') {
        const { servers, backups, ...made } = await this.create(String(b.name ?? ''), this.owner ? (b.servers ?? []) : [], this.owner ? (b.backups ?? []) : [], b.progress);
        return send(res, 201, { workspace: this.shown(made), ...(servers ? { servers } : {}), ...(backups ? { backups } : {}) });
      }
      return send(res, 201, { workspace: this.shown(await this.join(b.invitation, b.progress)) });
    }
    const joining = /^\/hub\/api\/joins\/([^/]+)$/.exec(url.pathname);
    if (joining && req.method === 'GET') {
      const status = JOIN_ID.test(joining[1]!) ? this.joinStatus(joining[1]!) : null;
      return status ? send(res, 200, status) : send(res, 404, { error: 'No join under way by that id' });
    }
    // A file or folder moved to another of the hub's workspaces (0393); several chosen together (`paths`), each checked
    // before any goes.
    if (route === 'POST /hub/api/move') {
      const b = await readChecked(req, body({ from: opaque, path: opaque, paths: opaque, to: opaque, folder: opaque }));
      if (Array.isArray(b.paths)) return send(res, 200, await this.moveAllAcross(String(b.from ?? ''), b.paths.map(String), String(b.to ?? ''), String(b.folder ?? '')));
      return send(res, 200, await this.moveAcross(String(b.from ?? ''), String(b.path ?? ''), String(b.to ?? ''), String(b.folder ?? '')));
    }
    // A document of another of the hub's workspaces imported into one, for a link to it (0415).
    if (route === 'POST /hub/api/import') {
      const b = await readChecked(req, body({ from: opaque, path: opaque, to: opaque, by: opaque }));
      return send(res, 200, await this.importAcross(String(b.from ?? ''), String(b.path ?? ''), String(b.to ?? ''), personOf(b.by)));
    }
    // How an import stands against its source, where this device holds it (0415, step 2): null where it does not.
    if (route === 'GET /hub/api/import') {
      return send(res, 200, { standing: await this.importStandingOf(url.searchParams.get('workspace') ?? '', url.searchParams.get('path') ?? '') });
    }
    // An import taken again from its source, by hand (0415, step 2).
    if (route === 'POST /hub/api/import/update') {
      const b = await readChecked(req, body({ workspace: opaque, path: opaque, by: opaque }));
      return send(res, 200, await this.updateImportOf(String(b.workspace ?? ''), String(b.path ?? ''), personOf(b.by)));
    }
    const moving = /^\/hub\/api\/workspaces\/([a-z0-9-]+)\/move$/.exec(url.pathname);
    if (moving && req.method === 'POST') return send(res, 200, { workspace: await this.move(moving[1]!) });
    // Deleted (0545): on all your computers, its folders put away; refused, in words for people, where it may not be.
    const deleting = /^\/hub\/api\/workspaces\/([a-z0-9-]+)\/delete$/.exec(url.pathname);
    if (deleting && req.method === 'GET') return send(res, 200, { why: await this.mayDelete(deleting[1]!) });
    if (deleting && req.method === 'POST') return send(res, 200, { ok: true, went: await this.deleteWorkspace(deleting[1]!) });
    // Whether this device holds work no other does (0545: said before its folder is put away).
    const only = /^\/hub\/api\/workspaces\/([a-z0-9-]+)\/only-here$/.exec(url.pathname);
    if (only && req.method === 'GET') return send(res, 200, { onlyHere: await this.onlyHereOf(only[1]!) });
    const one = /^\/hub\/api\/workspaces\/([a-z0-9-]+)$/.exec(url.pathname);
    if (one && req.method === 'DELETE') {
      // `?folder=away` (0545): its folder put away too, to the Trash, else kept thirty days: the owner's alone, as deleting is.
      const putAway = url.searchParams.get('folder') === 'away';
      if (putAway) this.mayOwn();
      const went = await this.remove(one[1]!, { putAway });
      return send(res, 200, { ok: true, ...(went ? { went } : {}) });
    }
    throw new HttpError(404, `No route: ${route}`);
  }

  /** A file or folder of one workspace moved into a folder ('' the top) of another of the hub's (0393). */
  async moveAcross(fromId: string, path: string, toId: string, folder: string): Promise<MovedAcross> {
    const { a, b } = this.movingBetween(fromId, toId);
    return moveAcross(a.host, path, b.host, folder, { from: a.name, to: b.name });
  }

  /** Several files and folders chosen together (0150) moved into a folder ('' the top) of another of the hub's (0393). */
  async moveAllAcross(fromId: string, paths: string[], toId: string, folder: string): Promise<MovedAllAcross> {
    const { a, b } = this.movingBetween(fromId, toId);
    return moveAllAcross(a.host, paths, b.host, folder, { from: a.name, to: b.name });
  }

  /** The two workspaces a move goes between, open, and not one. */
  private movingBetween(fromId: string, toId: string) {
    if (fromId === toId) throw new HttpError(400, 'That is the workspace it is in: move it within it');
    const open = (id: string) => {
      const h = this.hosts.get(id);
      const e = this.entries.find((x) => x.id === id);
      if (!h || !e) throw new HttpError(this.openingWait(id) ? 503 : 404, this.openingWait(id) ? 'That workspace is still opening' : `No workspace ${id}`);
      return { host: h.host, name: e.name };
    };
    return { a: open(fromId), b: open(toId) };
  }

  /** A document of one workspace imported into another of the hub's (0415): the import's path there, and the id a link names it by. */
  async importAcross(fromId: string, path: string, toId: string, by: PresenceUser | null): Promise<ImportedHere> {
    if (fromId === toId) throw new HttpError(400, 'That is a document of this workspace: link to it as it is');
    const a = this.openHost(fromId);
    const b = this.openHost(toId);
    return importDocument(a.host, path, b.host, { names: { from: a.name, to: b.name }, by, me: b.host.features.person() });
  }

  /** The hub's open workspace an import in `toId` is from, if this device holds it. */
  private async sourceOfImport(toId: string, path: string): Promise<{ id: string; host: Host; name: string } | null> {
    const to = this.openHost(toId);
    const here = await readImport(to.host, path);
    if (!here) throw new HttpError(404, `${path} is not a document imported from another workspace`);
    for (const e of this.entries) {
      const h = this.hosts.get(e.id);
      if (!h || e.id === toId || e.removedAt) continue;
      if (await isSourceOf(h.host, here.imported)) return { id: e.id, host: h.host, name: e.name };
    }
    return null;
  }

  /** How an import in `toId` stands against its source (0415, step 2): null where this device does not hold it, or it is not there now. */
  async importStandingOf(toId: string, path: string): Promise<(ImportStanding & { workspace: { id: string; name: string } }) | null> {
    const source = await this.sourceOfImport(toId, path);
    if (!source) return null;
    const standing = await importStanding(source.host, this.openHost(toId).host, path);
    return standing ? { ...standing, workspace: { id: source.id, name: source.name } } : null;
  }

  /** What was last sent back of your own files beside each workspace's imports (0415, step 3), by workspace. */
  private readonly sentBack = new Map<string, Map<string, string | null>>();
  private readonly sendTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Sending back from a workspace: one run at a time, and one more after it where it was asked for meanwhile. */
  private readonly sending = new Map<string, { again: boolean }>();

  /** Your comments on a workspace's imports sent back in a moment (0415, step 3): once for a burst of commits. */
  private sendBackSoon(id: string, ms = SEND_BACK_MS): void {
    if (this.closing) return;
    clearTimeout(this.sendTimers.get(id));
    const t = setTimeout(() => {
      this.sendTimers.delete(id);
      void this.sendBackFrom(id);
    }, ms);
    t.unref?.();
    this.sendTimers.set(id, t);
  }

  /**
   * This device's person's comments on the imports in workspace `toId`, sent back to the documents they are from, in
   * the workspaces this device holds (0415, step 3). Where one of those is open there now, asked again in a while.
   */
  async sendBackFrom(toId: string): Promise<void> {
    const running = this.sending.get(toId);
    if (running) {
      running.again = true;
      return;
    }
    const run = { again: false };
    this.sending.set(toId, run);
    let later = false;
    try {
      const h = this.hosts.get(toId);
      const e = this.entries.find((x) => x.id === toId);
      if (!h || !e || e.removedAt) return;
      const sent = this.sentBack.get(toId) ?? new Map<string, string | null>();
      this.sentBack.set(toId, sent);
      for (const path of await importsIn(h.host)) {
        try {
          const source = await this.sourceOfImport(toId, path);
          if (source && !(await sendComments(source.host, h.host, path, { names: { to: e.name }, sent }))) later = true;
        } catch (err) {
          this.log(`[${toId}] your comments on ${path} could not be sent back: ${(err as Error).message}`);
        }
      }
    } finally {
      this.sending.delete(toId);
      if (run.again) this.sendBackSoon(toId);
      else if (later) this.sendBackSoon(toId, SEND_BACK_LATER_MS);
    }
  }

  /** An import in `toId` taken again from its source, as it is committed there now (0415, step 2). */
  async updateImportOf(toId: string, path: string, by: PresenceUser | null): Promise<{ commit: string; changed: boolean }> {
    const source = await this.sourceOfImport(toId, path);
    if (!source) throw new HttpError(404, 'The workspace it was imported from is not on this device: update it from a device that holds both');
    const to = this.openHost(toId);
    return updateImport(source.host, to.host, path, { names: { from: source.name, to: to.name }, by, me: to.host.features.person() });
  }

  /** What a workspace may read of the hub's others (0471, step 4): their export styles, as each last committed them. */
  private otherStylesFor(id: string): OtherWorkspaces {
    const others = () => this.entries.filter((x) => x.id !== id && !x.removedAt).flatMap((x) => {
      const h = this.hosts.get(x.id);
      return h ? [{ host: h.host, name: x.name }] : [];
    });
    // Your own styles (0471, step 5): in your settings' store, where this hub keeps it.
    const yours = () => this.you?.host?.host ?? null;
    const keeping = () => {
      const h = yours();
      if (!h) throw new HttpError(404, 'Your settings are not kept by this host: your own styles are kept with them');
      return h;
    };
    return {
      styles: async () => {
        const h = yours();
        const theirs = (await Promise.all(others().map((o) => stylesOf(o.host, o.name).catch(() => [])))).flat();
        return [...(h ? await stylesOf(h, 'your styles', { yours: true }).catch(() => []) : []), ...theirs];
      },
      styleFiles: async (workspace, styleId) => {
        const h = yours();
        if (h && (await workspaceKeys(h)).includes(workspace)) return styleFilesOf(h, styleId, { yours: true });
        for (const o of others()) if ((await workspaceKeys(o.host)).includes(workspace)) return styleFilesOf(o.host, styleId);
        return null;
      },
      keepsYours: async () => !!yours(),
      keepYours: async (style) => {
        const kept = await keepYourStyle(keeping(), style);
        this.you?.told();
        return kept;
      },
      removeYours: async (styleId) => {
        if (await removeYourStyle(keeping(), styleId)) this.you?.told();
      },
    };
  }

  /** A workspace of the hub's, open, and its name; refused where it is still opening, or not the hub's. */
  private openHost(id: string): { host: Host; name: string } {
    const h = this.hosts.get(id);
    const e = this.entries.find((x) => x.id === id);
    if (!h || !e) throw new HttpError(this.openingWait(id) ? 503 : 404, this.openingWait(id) ? 'That workspace is still opening' : `No workspace ${id}`);
    return { host: h.host, name: e.name };
  }

  /** Hand a request to a workspace's host, in this process (0497): at its own path, as if it had come to its port. */
  private pass(req: IncomingMessage, res: ServerResponse, id: string, path: string): void {
    const h = this.hosts.get(id);
    // Still opening (0103): handed on once the workspace has opened, or told why it could not. Its body read meanwhile
    // and handed on whole, in a request of its own (heldRequest): under Bare (a phone's host, 0275) a request no one
    // reads as it ends is let go of, and whoever reads it after never hears it end.
    const opening = this.openingWait(id);
    if (!h && opening) {
      // Held only for whoever may ask (0613 L3): the token checked first, as the workspace's host checks it (its token
      // is the hub's), where it asks one, its API and git; and no more held than a request may send (MAX_BODY).
      const at = new URL(path, 'http://hub').pathname;
      const git = at === '/git' || at.startsWith('/git/');
      if (req.method !== 'OPTIONS' && (git || at.startsWith('/api/')) && !sameToken(tokenOf(req, { git }), this.token)) {
        corsHeaders(req, res, this.gate);
        if (git) res.setHeader('www-authenticate', 'Basic realm="kuraa"');
        return send(res, 401, { error: 'Unauthorized' });
      }
      const tooLarge = () => {
        res.setHeader('connection', 'close');
        send(res, 413, { error: 'Request too large' });
        res.once('finish', () => req.destroy());
      };
      if (Number(req.headers['content-length'] ?? 0) > MAX_BODY) return tooLarge();
      const parts: Buffer[] = [];
      let size = 0;
      let over = false;
      req.on('data', (b: Buffer) => {
        if (over) return;
        size += b.length;
        if (size <= MAX_BODY) return void parts.push(b);
        over = true;
        parts.length = 0;
        tooLarge();
      });
      const body = new Promise<Buffer>((done) => {
        req.once('end', () => done(Buffer.concat(parts)));
        req.once('close', () => done(Buffer.concat(parts)));
      });
      return void Promise.all([opening, body]).then(([, b]) => {
        if (!over && !res.destroyed) this.pass(heldRequest(req, b), res, id, path);
      });
    }
    // Not the hub's (any longer: taken off, or left, since the page read the list): said so (noWorkspace), for the page
    // to read the list again, not to keep asking a workspace that is gone.
    if (!h) {
      const listed = this.entries.some((e) => e.id === id);
      return send(res, listed ? 503 : 404, { error: this.errors.get(id) ?? `No workspace ${id}`, ...(listed ? {} : { noWorkspace: true }) });
    }
    // The same request and answer: a client gone (a clone cancelled, a page left with a long poll open) is the
    // workspace's to hear, and its work for it (git's http-backend, a format service's poll) stops then.
    req.url = path;
    h.host.answer(req, res);
  }

  /** WebSockets (a workspace's rooms, its change feed): handed to its host, in this process (0497), at its own path. */
  private upgrade(req: IncomingMessage, socket: import('node:net').Socket, head: Buffer): void {
    const url = requestUrl(req);
    if (!url) return void socket.destroy();
    // The app's render page (0300), let in by the access code it gives.
    if (url.pathname === RENDER_PAGE_PATH) {
      if (!this.renderPage || this.closing || !upgradeAllowed(req, this.gate)) return void socket.destroy();
      return this.renderPage.take(req, socket, head);
    }
    const w = /^\/w\/([a-z0-9-]+)(\/.*)$/.exec(url.pathname);
    const h = w && this.hosts.get(w[1]!);
    // Still opening (0103): let in once it has opened. Kept with the others meanwhile, so that closing ends it: one
    // handed on after close() began would hold its host's closing, and with it the hub's, until the page let go (a seat
    // started again as a browser signed in, its request waiting with it: 0174).
    const opening = w && !h && !this.o.server ? this.openingWait(w[1]!) : undefined;
    if (opening && !this.closing) {
      this.sockets.add(socket);
      // A client gone while it waits: no one else listens for its error yet.
      socket.on('error', () => socket.destroy());
      return void opening.then(() => {
        this.sockets.delete(socket);
        if (!socket.destroyed) this.upgrade(req, socket, head);
      });
    }
    // A server is headless (0099): no rooms for anyone. Nor a hub closing.
    if (this.o.server || this.closing || !h || !upgradeAllowed(req, this.gate)) return void socket.destroy();
    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));
    req.url = `${w[2]}${url.search}`;
    h.host.take(req, socket, head);
  }

  /** Stop every workspace; `saved` once all of them have written and committed their open edits (0131). */
  /** Components an author is making (0196, step 11), by folder: what each brought when it was last loaded. */
  private dev = new Map<string, LoadedComponents>();
  private devWatchers: FSWatcher[] = [];
  private devLoads = 0;

  /** Watch each component an author is making, and load it again (every workspace opened again) when its built files change. */
  watchComponents(dev: Map<string, LoadedComponents>): void {
    for (const [dir, loaded] of dev) {
      this.dev.set(dir, loaded);
      // The folders its modules are in (its dist/), as its manifest names them; its own folder, where it names none.
      let watched = [dir];
      try {
        const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa?: { host?: string; client?: string; theme?: string; languages?: string[]; exportStyles?: string[] } }).kuraa ?? {};
        // An export style's folder watched itself (0471), as a file's folder is.
        const styles = Array.isArray(m.exportStyles) ? m.exportStyles.filter((f): f is string => typeof f === 'string' && !!f).map((f) => resolve(dir, f)) : [];
        watched = [...new Set([...[m.host, m.client, m.theme, ...(Array.isArray(m.languages) ? m.languages : [])].filter((f): f is string => typeof f === 'string' && !!f).map((f) => dirname(resolve(dir, f))), ...styles])];
      } catch { /* listed already, with why */ }
      let timer: ReturnType<typeof setTimeout> | undefined;
      for (const at of watched) {
        try {
          const w = watch(at, () => {
            clearTimeout(timer);
            timer = setTimeout(() => void this.reloadComponent(dir).catch((e: Error) => this.log(`reloading ${dir} failed: ${e.message}`)), 300);
          });
          this.devWatchers.push(w);
        } catch (e) {
          this.log(`cannot watch ${at} for changes: ${(e as Error).message}`);
        }
      }
      this.log(`watching the component in ${dir}: it is loaded again as its build changes`);
    }
  }

  /** A component an author is making, loaded again: what it brought before taken out, what it brings now put in, every workspace opened again. */
  reloadComponent(dir: string): Promise<void> {
    return this.serial(async () => {
      const before = this.dev.get(dir);
      const hosts = this.o.hosts ?? {};
      const less = <T>(list: readonly T[] | undefined, old: readonly unknown[] | undefined): T[] => (list ?? []).filter((x) => !old?.includes(x));
      const without = {
        ...hosts, features: less(hosts.features, before?.features), themes: less(hosts.themes, before?.themes), styles: less(hosts.styles, before?.styles), languages: less(hosts.languages, before?.languages), exportStyles: less(hosts.exportStyles, before?.exportStyles), clients: less(hosts.clients, before?.clients),
        components: less(hosts.components, before?.components), ...(hosts.types ? { types: less(hosts.types, before?.formats) } : {}),
      };
      // Checked against every id loaded but its own before (0196): its next build taking another's id is listed, with why, and brings nothing.
      const loaded = await loadComponents([dir], { tolerant: true, from: 'flag', fresh: ++this.devLoads, loaded: loadedIds(without) });
      this.o.hosts = withLoaded(without, loaded);
      this.dev.set(dir, loaded);
      const problem = loaded.components[0]?.problem;
      this.log(`loaded the component in ${dir} again${problem ? `, which cannot be used: ${problem}` : ''}; the page loads its part again when the page is loaded again`);
      await this.reconfigure();
    });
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
   * in every workspace, and their credentials forgotten (the system's key store's too, by their name); their key files
   * are the device's to delete once the hub has closed. What was left: the folders taken off, and who they were.
   */
  async leave(o: SwitchOptions = {}): Promise<Left> {
    clearTimeout(this.wakeTimer);
    this.wakeAt = null;
    const said = Promise.all([...this.hosts.values()].map((h) => h.host.peers?.node.sayWake(null)));
    await Promise.race([said, new Promise((r) => setTimeout(r, 3000))]);
    const away = o.deleteKeys ? await this.letKeysGo(o.revocation).catch((e: Error) => (this.log(`your keys: ${e.message}`), undefined)) : undefined;
    // Theirs alone (0479): the others signed in on this device keep their own.
    await this.platform.get('notify')?.clear?.(this.personWord).catch(() => undefined);
    this.searchClock?.stop();
    const dirs: string[] = [];
    for (const e of o.remove ? [...this.entries] : []) {
      await this.remove(e.id).then(() => dirs.push(e.dir), (err: Error) => this.log(`[${e.id}] could not be taken off the list: ${err.message}`));
    }
    // Last, so that nothing given since is left: the next person's hub gives its own anew.
    const index = this.platform.get('searchIndex');
    if (index && !this.o.server) {
      const search = this.search ?? new SystemSearch({ index, file: this.searchFile, owner: this.searchOwner, log: (m) => this.log(m) });
      await search.clearAll().catch((e: Error) => this.log(`the system's search could not be cleared: ${e.message}`));
    }
    return { dirs, ...(away ? { away } : {}) };
  }

  /**
   * This device's signing key revoked by its person's identity, said now in every workspace (each keeps the word, and
   * gives it to the devices it reaches as it next syncs; kept with their name too, said everywhere once they are back),
   * and their credentials forgotten. Who they were; none where no identity is kept here.
   */
  private async letKeysGo(given?: import('./peers/person.js').Revoked): Promise<NonNullable<Left['away']> | undefined> {
    const p = await this.keys.readPerson();
    const revoked = given ?? (await this.keys.ownRevocation());
    if (!p || !revoked) return undefined;
    await this.keys.keepRevoked(revoked);
    await this.personChanged();
    const dir = dirname(this.personFile);
    const credentials = await credentialsIn(dir);
    await forgetCredentials(credentials);
    this.log(`your keys: this device's revoked in every workspace; ${credentials.length} credential${credentials.length === 1 ? '' : 's'} forgotten`);
    return { name: p.name, id: p.id, revoked: [revoked] };
  }

  /**
   * What deleting the keys here would cost (0402, step 3): whether the recovery key is still here only (it goes with
   * them), how many other devices or seats are known to hold the identity's keys, and the credentials kept here that do
   * not come back from the person's other devices (not taken from their settings' store).
   */
  private async keysHere(): Promise<{ identity: boolean; recovery: 'here' | 'saved' | 'missing' | null; others: number; credentials: { name: string; account: string | null }[] }> {
    const p = await this.keys.readPerson();
    if (!p) return { identity: false, recovery: null, others: 0, credentials: [] };
    const mine = (await this.keys.signingKey()).publicKey.toString('hex');
    const revoked = new Set((await this.keys.revokedKeys()).map((r) => r.key));
    const others = (await this.knownKeys(p.id)).filter((k) => k !== mine && !revoked.has(k)).length;
    const credentials = (await credentialsIn(dirname(this.personFile))).filter((c) => !c.fromStore).map((c) => ({ name: c.name, account: c.account }));
    return { identity: true, recovery: await this.keys.recoveryState(), others, credentials };
  }

  /**
   * Signing in again where someone deleted their keys (0402, step 3): the words their other device shows, the identity's
   * line, or its recovery key, each only theirs. Their identity kept here again, a new signing key for this device, and
   * the workspaces kept for them used again; the revocation they left said everywhere.
   */
  private async signInAgain(typed: string): Promise<{ name: string }> {
    const people = this.o.people;
    const away = people?.away;
    if (!people || !away) throw new HttpError(409, 'No one whose keys were deleted is signing in here');
    const theirs = (who: { id: string; name: string }) => {
      if (who.id !== away.id) throw new HttpError(400, `These are ${who.name || 'someone else'}’s keys, not ${away.name}’s: sign in with ${away.name}’s, or go back to Who is using Kuraa?`);
    };
    try {
      if (typed.startsWith('kuraa-recovery:')) {
        theirs(readRecoveryLine(typed));
        const gone = new Set(away.revoked.map((r) => r.key));
        await this.keys.recoverPerson(typed, (await this.knownKeys(away.id)).filter((k) => !gone.has(k)));
        // A recovery: your settings key made anew (0454), as your store opens here; your servers told.
        void this.settingsKeys?.anew([...gone]);
        void this.recoveredHere().catch((e: Error) => this.log(`your servers: ${e.message}`));
      } else {
        // Words are shown on a device now, not typed for an identity (0454): only its line here.
        if (isPairCode(typed)) throw new HttpError(400, WORDS_SHOWN_HERE);
        const line = typed;
        theirs(readIdentityLine(line));
        await this.keys.importPerson(line);
        const you = youOfLine(line);
        if (you?.seal) await keepSealKey(you.seal, this.personFile);
        if (you) void this.you?.join(you).catch((e: Error) => this.log(`your settings: ${e.message}`));
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, (e as Error).message);
    }
    await people.arrived?.();
    await this.personChanged();
    const p = await this.keys.readPerson();
    this.log(`${p?.name ?? away.name} signed in again on this device`);
    return { name: p?.name ?? away.name };
  }

  async close(o: CloseOptions = {}): Promise<void> {
    this.closing = true;
    // Joins and copies under way told to stop (0613 M7): each ends soon, its folder taken away, and opens nothing.
    this.stopping.abort();
    this.syncClock?.stop();
    this.searchClock?.stop();
    clearTimeout(this.wakeTimer);
    this.stopMemoryWatch?.();
    this.renderPage?.close();
    for (const w of this.devWatchers.splice(0)) w.close();
    clearInterval(this.sweepTimer);
    clearInterval(this.yoursTimer);
    for (const t of this.sendTimers.values()) clearTimeout(t);
    this.sendTimers.clear();
    const closed =new Promise<void>((r) => (this.server ? this.server.close(() => r()) : r()));
    this.server?.closeAllConnections();
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
    await closed;
    // Joins and copies under way waited for (0613 M7), then what was asked of the list before it closed: none opens a
    // host from now on (openNow), so none is left open once the others are closed.
    await Promise.allSettled([...this.underWay]);
    await this.serial(async () => undefined);
    // A workspace still opening is let finish, and closed with the others; your identity being named, too.
    await this.opened();
    await this.naming;
    const saves: Promise<void>[] = [];
    const stops = [...this.hosts.entries()].map(([id, h]) => {
      let saved!: () => void;
      saves.push(new Promise<void>((r) => (saved = r)));
      const step = o.step && ((s: CloseStep) => o.step!({ ...s, workspace: id, name: h.host.name }));
      return h
        .close({ saved, step })
        .catch((e: Error) => {
          this.log(`[${id}] stopping failed: ${e.message}`);
          step?.({ phase: 'done' });
        })
        .finally(saved);
    });
    void Promise.all(saves).then(() => o.saved?.());
    await Promise.all([...stops, this.you?.close().catch((e: Error) => this.log(`your settings: stopping failed: ${e.message}`)), this.servers?.close()]);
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

/**
 * A request whose body was read while its workspace opened (0103), made again for the workspace's host to read: its
 * method, headers and socket, its body whole. What a host reads of a request (`for await`, a pipe, `data`) it reads of
 * this; its client gone, it hears from the answer, as ever.
 */
function heldRequest(req: IncomingMessage, body: Buffer): IncomingMessage {
  return Object.assign(Readable.from(body.length ? [body] : []), {
    method: req.method,
    url: req.url,
    headers: req.headers,
    rawHeaders: req.rawHeaders,
    httpVersion: req.httpVersion,
    socket: req.socket,
    complete: true,
    aborted: false,
  }) as unknown as IncomingMessage;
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
