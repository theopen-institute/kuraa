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
import type { PublishedPage } from './publications.js';
import { randomBytes } from './crypto.js';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname, join, resolve } from 'node:path';
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { CloseOptions, CloseStep, Host, HostOptions } from './host.js';
import { HttpError } from './errors.js';
import { repositoryAt } from './repositoryAt.js';
import { forgetDeviceKey } from './storedKeys.js';
import { KEPT_DAYS, keptFolderOf, putAway, sweepKept, type PutAway } from './putAway.js';
import { keepToOwner, renameOver, reservedName, writeAtomic } from './files.js';
import { serialQueue } from './serial.js';
import { StopParts, stepTimer } from './slowSteps.js';
import { redeemed } from './pairing-routes.js';
import { localUrl, sameToken, send } from './http-core.js';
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
import { withServerSets } from './serverSets.js';
import type { YouSettings } from './you.js';
import type { ServerGivenShown } from './peers/serverAdd.js';
import { HubPass } from './hub-pass.js';
import { HubYours } from './hub-yours.js';
import { HubNodes } from './hub-nodes.js';
import { HubMeeting } from './hub-meeting.js';
import { HubServers } from './hub-servers.js';
import { HubJoins } from './hub-joins.js';
import { HubFolders } from './hub-folders.js';
import { HubSettings } from './hub-settings.js';

export { FoundedAgainHere } from './hub-joins.js';
import { gateFor, isLoopback, type RequestGate } from './origins.js';
import { cleanName, initWorkspace } from './workspace.js';
import { bringRepositoryIn, defaultRepositories } from './repositoryHome.js';
import type { PeerOptions } from './peers/peers.js';
import type { PeerNode } from './peers/node.js';
import { startHost, type KeptHost } from './host-start.js';
import { RenderPage, renderPagePrograms } from './render-page.js';
import type { OpaqueRunner } from './peers/pairing.js';
import { loadComponents, loadedIds, withComponents, withLoaded, type LoadedComponents } from './component-packages.js';
import { fromSettings, type SettingsView } from './settings.js';
import { DeviceBudget } from './budget.js';
import { DeviceMemory, looksItself, watchAvailable } from './memory.js';
import { thisDevice, type Device } from './device.js';
import { cloudService } from './cloud.js';
import { programsHere } from './programs.js';
import { forServerDevice, YouKeeper } from './youStore.js';
import { YourWorkspaces, type Offered, type YoursNow } from './yourWorkspaces.js';
import { YourServers, type ServerShown } from './yourServers.js';
import { identityUnderApp, kuraaHome, personFile, personHere, whileIdentityHeld } from './peers/person.js';
import { decodeLink } from './peers/invite.js';
import { PersonKeys, personOf } from './peers/personKeys.js';
import { carryDevice, carryHolder, carryWorkspace } from './carries/index.js';
import { backupSignIn, takeShared } from './shared-credentials.js';
import { backupMakers, backupOffers, makeBackup, type BackupMade, type BackupOffer } from './backupMaking.js';
import { SettingsKeys } from './settingsKeys.js';
import { backupXwingHere } from './peers/backupXwing.js';
import { backupNamed } from './peers/backupKey.js';
import { readEveryKept } from './credentialed.js';
import { keyStorePrefix, useKeyStore } from './credentials.js';
import { errorBody, errorStatus } from './error-kinds.js';
import { isNewerData, markDataFormat, NewerData, unknownDataFormat } from './newerData.js';
import { heardNewerData } from './peers/versions.js';
import { hubRequest, type HubOwn, type HubServed } from './hub-routes.js';
import { StaticFiles } from './static-files.js';
import { startLibgitThread } from './repositoryThreaded.js';
import type { CopiedHere, DeviceSource, Entry, FolderListing, HubList, HubOptions, HubWorkspace, JoinStatus, Left, ServerGiven, ServerHub, ServerWorkspace, ShownWorkspace, SwitchOptions } from './hub-types.js';

export type { Copied, CopiedHere, DeviceServer, DeviceServers, DeviceSource, Entry, FolderListing, HubList, HubOptions, HubWorkspace, JoinStatus, ServerGiven, ServerHub, ServerRole, ServerWorkspace, ShownWorkspace } from './hub-types.js';

/** Where new workspaces go unless the settings or --workspaces say: in the home folder, which no cloud service keeps (0103). */
export const defaultWorkspacesFolder = (): string => join(homedir(), 'Kuraa Workspaces');

/** Comments sent back from imports (0415, step 3): so long after a commit (a burst of them once), after a workspace
 * opens, and after the document they go to was open. */
/** Why nothing is added or opened while a hub closes (0613 M7). */
const CLOSING = 'Kuraa is closing: try again once it has started again';
/** Why a listed workspace is not open, where its folder is not where the list has it (0151; 0700 step 3: asked after). */
const GONE = 'Its folder is gone';
/** How long the other workspaces wait, at most, for the one shown last to open first (openShownFirst). */
const SHOWN_FIRST_MS = 3000;

/** Whether a repository is a workspace shared between devices: it has a workspace id and secret (peers/identity.ts). */
export async function shared(dir: string): Promise<boolean> {
  const git = repositoryAt(dir);
  const has = async (key: string) => (await git.setting(key)) !== null;
  return (await has('kuraa.workspace')) && (await has('kuraa.secret'));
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

export class Hub implements HubServed {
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
  /** Its person's folder, on a device several people use (0402): their devices let go of as it stops. */
  private readonly personDir: string | null;
  /** Whose hub this is (HubOptions.personFile), and their keys (person.ts), never a default's (0479). */
  readonly personFile: string;
  /** Stops the holder's carries (0754) running in acts on this hub's person, as it closes. */
  private holderCarries: (() => void) | null = null;
  private readonly keys: PersonKeys;
  /** Adding and removing, one at a time. */
  private readonly serial = serialQueue();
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
    this.meeting = o.server ? null : new HubMeeting({
      places: () => this.nodes.meetingPlaces(),
      meetingFor: (backup) => this.nodes.meetingFor(backup),
      backupXwingOf: (person, backup) => this.nodes.backupXwingOf(person, backup),
      bootstrap: () => this.peerOptions().bootstrap as unknown[] | undefined,
      log: (m) => this.log(m),
    });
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
    this.deviceState = o.device ?? thisDevice();
    // Memory looked at by the host itself where no app says it is short (0401).
    if (looksItself()) this.stopMemoryWatch = watchAvailable(this.memory);
    this.platform = o.platform ?? NO_PLATFORM;
    this.places = new HubFolders({
      o, repositories: this.repositories, keys: this.keys, platform: this.platform, hosts: this.hosts, errors: this.errors, nodes: this.nodes, serial: this.serial,
      entries: () => this.entries, isOpening: (id) => this.opening.has(id), openingOf: (id) => this.opening.get(id), closing: () => this.closing,
      root: () => this.root, list: () => this.list(), save: () => this.save(), open: (e) => this.open(e), add: (e) => this.add(e), freeId: (name) => this.freeId(name),
      mayOwn: () => this.mayOwn(), mayAdd: () => this.mayAdd(), peerOptions: () => this.peerOptions(), reopening: (ids) => this.reopening(ids), log: (m) => this.log(m),
    });
    this.joining = new HubJoins({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, nodes: this.nodes, signal: this.stopping.signal, serial: this.serial,
      root: () => this.root, entries: () => this.entries, setEntries: (entries) => void (this.entries = entries), you: () => this.you, yours: () => this.yours,
      mayAdd: () => this.mayAdd(), notClosing: () => this.notClosing(), opened: () => this.opened(), list: () => this.list(), freeId: (name) => this.freeId(name),
      add: (e, joined) => this.add(e, joined), removeNow: (id) => this.removeNow(id), save: () => this.save(), peerOptions: () => this.peerOptions(),
      joinName: () => this.joinName(), apartFor: () => this.places.apartFor(), opaque: () => this.opaque, openYours: (workspace) => this.openYours(workspace), log: (m) => this.log(m),
    });
    this.yourWorkspaces = new HubYours({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, joiningWorkspaces: this.joining.joiningWorkspaces, signal: this.stopping.signal,
      entries: () => this.entries, you: () => this.you, yours: () => this.yours, peerOptions: () => this.peerOptions(), joinName: () => this.joinName(), apart: () => this.places.apartFor(),
      opened: () => this.opened(), mayAdd: () => this.mayAdd(), sourceOf: (e) => this.nodes.sourceOf(e), copyHere: (w, name, copy) => this.joining.copyHere(w, name, copy),
      copyFromDevices: (...a) => this.joining.copyFromDevices(...a), log: (m) => this.log(m),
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
      accountServer: () => void this.giving.accountServer.run(),
      keptBy: async (workspace) => {
        const s = await this.servers?.accountServer().catch(() => null);
        return s?.kept?.includes(workspace) ? s.name : null;
      },
      foundYours: (list) => this.yourWorkspaces.foundAt(list),
    });
    // Your servers and what is given to them (0442, 0697, 0698), once the budget is known.
    this.giving = new HubServers({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, budget: this.budget, nodes: this.nodes,
      entries: () => this.entries, servers: () => this.servers, you: () => this.you, closing: () => this.closing, opened: () => this.opened(),
      join: (link) => this.join(link), joinName: () => this.joinName(), deviceName: () => this.deviceName(), log: (m) => this.log(m),
    });
    this.components = new HubComponents({
      o, serial: this.serial, mayOwn: () => this.mayOwn(), runsHere: (id) => this.device.runsHere(id), reconfigure: () => this.reconfigure(), settingsView: () => this.settingsView(), log: (m) => this.log(m),
    });
    this.preferences = new HubSettings({
      o, serial: this.serial, mayOwn: () => this.mayOwn(), run: () => this.hostOptions().run, loadComponents: () => this.components.loadComponents(),
      defaultRoot: () => this.defaultRoot(), canAdd: () => this.canAdd, reconfigure: () => this.reconfigure(),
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
    // Said in the log as it changes: what the host does on its own is paced by it. Let go of as the hub closes: under a
    // device's app the budget is every person's hub's (deviceEntry.ts), and outlives this one (0831 B1).
    this.stopBudgetWatch = this.budget.onBudget((b) => {
      const saving = [b.battery === 'save' ? 'battery' : null, b.data === 'save' ? 'data' : null].filter(Boolean).join(' and ');
      this.log(`this device saves ${saving || 'nothing'} now${b.online ? '' : ', and is offline'}`);
      // The questions kept open to your servers (0698): let go of while saving; asked again once it no longer does.
      if (this.o.server || this.closing) return;
      if (saving) {
        this.giving.accountServer.stop(true);
        this.giving.givenLinks.stop(true);
      } else if (b.online) {
        void this.giving.accountServer.run();
        void this.giving.givenLinks.topUp();
      }
    });
  }

  /** What the device saves (0389): the app's facts and this device's choices, given to every workspace's host. */
  readonly budget: DeviceBudget;
  /** What the device says of its memory (0401), given to every workspace's host; and the hub's own look, stopped. */
  readonly memory: DeviceMemory;
  /** The device's own state (device.ts, 0831 R7), given to every workspace's host: the app's, outliving this hub. */
  readonly deviceState: Device;
  private stopMemoryWatch: (() => void) | null = null;
  /** The hub's own listener to the budget (the constructor's), let go of as it closes. */
  private readonly stopBudgetWatch: () => void;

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
    return this.joining.underWay.size > 0 || [...this.hosts.values()].some((h) => h.host.workUnderWay());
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
    this.meeting?.begin();
    this.services.startWake();
    // Your settings' workspace (0205): opened beside the others, on its own, where this hub keeps it.
    const serverDeviceYou = this.o.you?.serverDevice;
    if (this.o.you && serverDeviceYou && !this.o.server) {
      // A server device's (0384): your settings alone. Nothing sealed for your computers is opened here, your identity is not
      // here to name, and the workspaces you are in are listed by your computers (0376), not by a server device: it asks them,
      // as you confirm in your browser (0467).
      this.you = new YouKeeper({
        // What a page changes in them signed by this server device's own key, a device of yours (0702).
        dir: this.o.you.dir, keys: this.keys, peers: () => this.peerOptions(), types: this.o.hosts?.types ?? [], device: this.deviceState, serverDevice: { ...serverDeviceYou, signing: async () => this.peerOptions().signing ?? (await this.keys.signingKey()) },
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
        dir: this.o.you.dir, keys: this.keys, peers: () => ({ ...this.peerOptions(), yoursAnswer: (asker, ask) => this.yourWorkspaces.answerServerDevice(asker, ask) }), types: this.o.hosts?.types ?? [], device: this.deviceState,
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        // pnpm dev's (0582): only read, as the desktop app keeps it.
        ...(this.o.you.readOnly ? { readOnly: true } : {}),
        // What it writes signed by this computer, and taken only where a key of yours said it (0661, 0673).
        said: { signing: () => this.keys.signingKey(), mine: () => this.person.yourKeysNow(), cut: () => this.person.yourKeysCut(), leftBehind: () => this.person.leftBehindHere(), person: this.personFile },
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
        // Your settings' store, for your servers to carry sealed (0830): handed by a link for a server, as a workspace is.
        // From its devices syncing already: no page reaches the store, so it needs no host's leave to make invitations.
        settingsFor: () => {
          const h = you.host?.host;
          const peers = h?.peers;
          if (!h || !peers) return null;
          return {
            holds: async (key) => (await peers.people()).servers.some((s) => s.key === key),
            link: async () => {
              await h.ensureName();
              return peers.inviteLink({ hours: 24 * 7, once: true, role: 'server' });
            },
            revoke: async (link) => void (await peers.revokeLink(decodeLink(link).id)),
          };
        },
        by: async () => this.joinName() ?? (await this.deviceName()).name,
        bootstrap: () => this.peerOptions().bootstrap,
        log: (m) => this.log(m),
      });
      // A new secret, a new name, you taken out: said within minutes, without waiting for anything else to change.
      this.yoursTimer = setInterval(() => void this.yours?.note(), 5 * 60_000);
      this.yoursTimer.unref?.();
      // The server keeping your identity (0697): a minute after your settings open, its workspaces open by then; hourly after.
      if (!this.o.server) {
        this.accountTimer = setInterval(() => {
          void this.giving.accountServer.run();
          void this.giving.givenLinks.topUp();
          void this.servers?.keepSettings().catch((e: Error) => this.log(`your settings: ${e.message}`));
        }, 60 * 60_000);
        this.accountTimer.unref?.();
      }
      if (!this.newerData) {
        void this.you.start().then(() => {
          this.person.nameIdentity();
          // The server keeping your identity (0697), once your workspaces have had a minute to open and sync.
          if (!this.o.server) {
            setTimeout(() => {
              void this.giving.accountServer.run();
              void this.giving.givenLinks.topUp();
              // Your settings carried, sealed, by each server of yours (0830).
              void this.servers?.keepSettings().catch((e: Error) => this.log(`your settings: ${e.message}`));
            }, 60_000).unref?.();
          }
        }).catch((e: Error) => this.youFailed(e));
      }
    }
    this.server = createServer((req, res) => void this.handle(req, res).catch((err: Error) => {
      const status = errorStatus(err);
      if (status === 500) this.log(`error: ${err.stack ?? err}`);
      if (!res.headersSent) send(res, status, errorBody(err));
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
    const base = { ...this.o.hosts, keys: this.keys, ...program, budget: this.budget, memory: this.memory, device: this.deviceState, deviceFeatureOn: (id: string) => this.deviceFeatureOn(id), ...(this.renderPage ? { webAssembly: this.renderPage } : {}), ...(this.opaque ? { opaque: this.opaque } : {}) };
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
    void writeAtomic(this.shownFile, `${id}\n`).catch((e: Error) => this.log(`which workspace was shown could not be kept: ${e.message}`));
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
      if (!init && !existsSync(e.dir) && !(await this.places.foundByBookmark(e))) throw new Error(`${GONE}: ${e.dir}`);
      steps.begin('finding its history');
      if (!init) await this.places.repositoryChecked(e);
      await this.places.claimFolder(e.dir);
      // TRANSITION(0705, until 0.31): goes with historyMovedHome
      steps.begin('keeping its history beside it');
      if (!init) await this.places.historyMovedHome(e);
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
        // The system's Trash, for what deletes held once let go of (0809).
        trash: () => this.platform.get('trash') ?? null,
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
      void this.places.notePlace(e);
      // Said, for whoever watches its output: which workspace is open, and whether it syncs with other devices.
      this.log(`[${e.id}] open: ${e.name}${h.host.peers ? ', syncing with its devices' : ''}`);
      // Its meeting place (0828), where it syncs: waited at from now.
      if (h.host.peers) void this.meeting?.refresh().catch((err: Error) => this.log(`meeting places: ${err.message}`));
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
    const copying = [...this.joining.copying.values()].filter((c) => !this.entries.some((e) => e.id === c.id)).map((c) => ({ id: c.id, name: c.name, path: c.dir, peers: true, opening: true, workspace: c.workspace, ...(c.status ? { copy: c.status } : {}) }));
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


  /** Opening, at start or as it is copied here: a request for it waits for it (pass, upgrade). */
  private openingWait(id: string): Promise<void> | undefined {
    return this.opening.get(id) ?? this.joining.copying.get(id)?.done;
  }

  private freeId(name: string): string {
    const base = slugOf(name);
    let id = base;
    for (let i = 2; this.entries.some((e) => e.id === id) || this.joining.reserved.has(id) || existsSync(join(this.root, id)); i++) id = `${base}-${i}`;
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
      if (progress) this.joining.joins.set(progress, { step, slowNetwork: false, ...(from ? { from } : {}) });
    };
    try {
      tell('making');
      return await this.createSaying(name, servers, backups, tell);
    } finally {
      if (progress) this.joining.joins.delete(progress);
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

  /** Your servers and what is given to them (hub-servers.ts). */
  private readonly giving: HubServers;

  /** Your servers (0442), as a page is shown them; null where your settings are not kept here. */
  yourServers(): Promise<ServerShown[] | null> {
    return this.giving.yourServers();
  }

  /** A server of yours added to one of the hub's workspaces (0442), by a link for a server made there. */
  giveToServer(serverKey: string, workspace: string): Promise<void> {
    return this.giving.giveToServer(serverKey, workspace);
  }

  /** Each of the hub's workspaces as a server of yours sees it (0718): whether it holds each, and whether you may add it. */
  workspacesForServer(serverKey: string): Promise<ServerWorkspace[]> {
    return this.giving.workspacesForServer(serverKey);
  }

  /** A workspace of the hub's given by a server of yours to its accounts' people (0698). */
  giveWorkspace(serverKey: string, workspace: string, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<ServerGivenShown[]> {
    return this.giving.giveWorkspace(serverKey, workspace, whom);
  }

  /** A workspace no longer given by a server of yours (0698), by its own id: the links it had left taken back here. */
  ungiveWorkspace(serverKey: string, workspace: string): Promise<ServerGivenShown[]> {
    return this.giving.ungiveWorkspace(serverKey, workspace);
  }

  /** Your settings, with what the server keeping your identity sets for you laid over them (0699); null where not kept here. */
  private async yoursSet(): Promise<YouSettings | null> {
    const yours = this.you ? ((await this.you.read()) ?? null) : null;
    return yours && withServerSets(yours, (await this.servers?.setForYou().catch(() => null))?.sets);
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
      await this.places.repositoryBeside(dir);
      return this.add({ id, name: label, dir, added: new Date().toISOString() });
    });
  }

  /** Its workspaces' folders and their histories (hub-folders.ts). */
  private readonly places: HubFolders;

  /** A listed workspace whose folder is gone, found again where the person says it went (0700 step 3: Find it…). */
  found(id: string, path: string): Promise<HubWorkspace> {
    return this.places.found(id, path);
  }

  /** A folder that is already there (Open a folder…, or `pnpm dev`'s Scratch): added as it is, made a git repository first if `init`. */
  addFolder(folder: string, init = false, name?: string): Promise<HubWorkspace> {
    return this.places.addFolder(folder, init, name);
  }

  /** Open any folder on this computer as a workspace (the owner's Open a folder…). */
  openFolder(path: unknown, init: boolean, as?: unknown): Promise<HubWorkspace> {
    return this.places.openFolder(path, init, as);
  }

  /** The folders in a folder of this computer (the owner's folder browser). */
  folders(path: string | null, hidden = false): Promise<FolderListing> {
    return this.places.folders(path, hidden);
  }

  /** Move a workspace's folder out of one a cloud storage service keeps (0103), into the folder new workspaces go in. */
  move(id: string): Promise<HubWorkspace> {
    return this.places.move(id);
  }

  /** Joining and copying (hub-joins.ts). */
  private readonly joining: HubJoins;

  /** A workspace joined from an invite link, or a pairing code's words, into a new folder in the hub's folder (hub-joins.ts). */
  join(invitation: string, progress?: string, goOn = false, replaces?: string): Promise<HubWorkspace> {
    return this.joining.join(invitation, progress, goOn, replaces);
  }

  /** A workspace from a git repository, by its address (0788): one of your workspaces' backups, or any other, copied here. */
  fromRepository(raw: unknown, progress?: string): Promise<{ added: HubWorkspace; yours: boolean }> {
    return this.joining.fromRepository(raw, progress);
  }

  /** A workspace copied from a device of it (0170, 0376), into a new folder here. Held already: that one. */
  copyFrom(src: DeviceSource, also: { key: string; name: string }[] = []): Promise<HubWorkspace> {
    return this.joining.copyFrom(src, also);
  }

  /** How a join from the app is going, by the id it gave; null once it is over, or if there is none. */
  joinStatus(progress: string): JoinStatus | null {
    return this.joining.joinStatus(progress);
  }

  /** What the workspaces here say of themselves, asked across them (hub-nodes.ts). */
  private readonly nodes = new HubNodes({ entries: () => this.entries, hosts: this.hosts, opened: () => this.opened(), log: (m) => this.log(m) });

  /**
   * Its devices at their workspaces' meeting places (0828: hub-meeting.ts), for someone in one with only their recovery
   * key and a link. Not a server's: it answers at its own meeting point (its meeting.ts), with meetingPlaces and meetingFor.
   */
  private readonly meeting: HubMeeting | null;

  /** The workspaces this hub holds whose policy has this person in (0170), each by the hub's id, its own id and its name. */
  workspacesOf(person: string): Promise<{ id: string; workspace: string; name: string }[]> {
    return this.nodes.workspacesOf(person);
  }

  /** The box keys of a person's devices in the workspaces here, each with the key to seal to for it (0702, 0755). */
  sealsOf(person: string): Promise<Map<string, string>> {
    return this.nodes.sealsOf(person);
  }

  /** The X-Wing half of a person's backup key named in a workspace here (0806); null where none names it. */
  backupXwingOf(person: string, backup: string): Promise<string | null> {
    return this.nodes.backupXwingOf(person, backup);
  }

  /** The meeting places of the workspaces it syncs, one for each person in each: a server waits at them too (0828; hub-nodes.ts). */
  meetingPlaces(): Promise<{ workspace: string; backup: string }[]> {
    return this.nodes.meetingPlaces();
  }

  /** What to say at a workspace's meeting place to the holder of a backup key (0828; hub-nodes.ts); null: no one here has it. */
  meetingFor(backup: string): ReturnType<HubNodes['meetingFor']> {
    return this.nodes.meetingFor(backup);
  }

  /** An identity's log as the workspaces here know it, the longest of them (0453); null where none knows it. */
  identityLog(person: string): Promise<import('./peers/kel.js').KeyEvent[] | null> {
    return this.nodes.identityLog(person);
  }

  /** A page published from a workspace this hub holds (0268), by its publication's ID. */
  publishedPage(id: string): Promise<PublishedPage | null> {
    return this.nodes.publishedPage(id);
  }

  /** The servers of this hub's workspaces a release speaking `release` would no longer sync with (0293). */
  serversLeftBehind(release: { protocol: number; min: number }): Promise<{ workspace: string; server: string; release: string | null }[]> {
    return this.nodes.serversLeftBehind(release);
  }

  /** Why each of these signing keys no longer signs for its person, if it does not: dropped, revoked or left out (0072, 0433, 0709; hub-nodes.ts). */
  keysEnded(asked: readonly { person: string; key: string }[]): Promise<('dropped' | 'revoked' | 'left out' | null)[]> {
    return this.nodes.keysEnded(asked);
  }

  /** Whether a signing key is no longer its person's in a workspace here: revoked (0433), or left out (0453). */
  keyRevoked(key: string): Promise<boolean> {
    return this.nodes.keyRevoked(key);
  }

  /** A workspace this hub holds, by its own id, as its device here knows it (0170), for a server device to copy. */
  source(workspace: string): Promise<DeviceSource | null> {
    return this.nodes.source(workspace);
  }

  /** The workspaces with work no other device is known to hold (0402). */
  onlyHere(): Promise<{ id: string; name: string }[]> {
    return this.nodes.onlyHere();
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

  /** The hub's settings as Preferences shows and keeps them (hub-settings.ts). */
  private readonly preferences: HubSettings;

  /** What the Preferences dialog shows: the settings, which flags set, the defaults, and whether code can run. */
  settingsView(): Promise<SettingsView> {
    return this.preferences.settingsView();
  }

  /** Keep new settings (refused, with what is wrong, if a value is), and apply them: every workspace opened again with them. */
  saveSettings(v: unknown): Promise<SettingsView> {
    return this.preferences.saveSettings(v);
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

  /** The host of a workspace, by id. */
  hostOf(id: string): KeptHost | undefined {
    return this.hosts.get(id);
  }

  // HTTP ----------------------------------------------------------------------

  private handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    return hubRequest(this, this.forRoutes, req, res);
  }

  /** The app's page's files, as the hub serves them: made as first asked for. */
  private pageFiles: StaticFiles | null = null;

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
    deviceServers: () => this.giving.deviceServers(),
    keysHere: () => this.person.keysHere(),
    signInAgain: (line, o) => this.person.signInAgain(line, o),
    signInPreview: (line) => this.person.signInPreview(line),
    findByRecoveryKey: (line, address) => this.person.findByRecoveryKey(line, address),
    recoverFound: (line, o) => this.person.recoverFound(line, o),
    log: (m) => this.log(m),
    gate: () => this.gate,
    pass: (req, res, id, path) => this.passing.pass(req, res, id, path),
    personHere: () => this.person.personHere(),
    renderPages: () => this.components.renderPages,
    pageFiles: () => (this.pageFiles ??= new StaticFiles(this.o.staticDir)),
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
    return this.joining.joiningNow;
  }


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
    this.stopBudgetWatch();
    this.stopNamingXwings();
    this.renderPage?.close();
    this.components.close();
    this.o.server?.stop();
    clearInterval(this.yoursTimer);
    clearInterval(this.accountTimer);
    this.giving.accountServer.stop();
    this.giving.givenLinks.stop();
    this.settingsKeys?.close();
    this.person.close();
    await this.meeting?.close();
    const closed =new Promise<void>((r) => (this.server ? this.server.close(() => r()) : r()));
    this.server?.closeAllConnections();
    this.passing.closeSockets();
    await parts.time('its server', closed);
    // Joins and copies under way waited for (0613 M7), then what was asked of the list before it closed: none opens a
    // host from now on (openNow), so none is left open once the others are closed.
    await parts.time('joins and copies under way', Promise.allSettled([...this.joining.underWay]));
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
    this.places.release();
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
