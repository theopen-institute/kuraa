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
import { applyUpdates } from './component-sources.js';
import { TRIAL_MS, trialPassed, withCatalogueComponents } from './catalogue-start.js';
import { randomBytes } from './base/crypto.js';
import { mkdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { CloseOptions, CloseStep, Host, HostOptions } from './host.js';
import { HttpError } from './base/errors.js';
import { repositoryAt } from './repositoryAt.js';
import { forgetDeviceKey } from './storedKeys.js';
import { answerLeft } from './vouchAnswer.js';
import { KEPT_DAYS, keptFolderOf, putAway, sweepKept, type PutAway } from './putAway.js';
import { keepToOwner, readIfThere, writeAtomic, isThereFollowing } from './base/files.js';
import { LET_GO_MS } from './base/paces.js';
import { serialQueue } from './base/serial.js';
import { StopParts, stepTimer } from './slowSteps.js';
import { startLine } from './startTimeline.js';
import { openingTurns, type OpeningTurns } from './openingTurns.js';
import { firstScreen } from './firstScreen.js';
import { redeemed } from './pairing-routes.js';
import { localUrl, sameToken, send } from './http-core.js';
import { otherStylesOver } from './other-styles.js';
import { Across } from './across.js';
import { WorkspacesHere } from './workspaces-here.js';
import { errorKindOf, GONE, TakenElsewhere, WorkspaceTable } from './hub-workspaces.js';
import { hubProfile, type HubProfile } from './hub-profile.js';
import { NO_PLATFORM, type Platform } from '@kuraa-writer/platform-kit';
import type { Notices } from './notices.js';
import type { NotificationList } from './notificationList.js';
import { COMPONENT_NEWER, RECOVERY_KEY, SERVER_NEWER, componentNewerCondition, recoveryCondition, serverNewerCondition } from './host-conditions.js';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import { DeviceServices } from './hub-device-services.js';
import { DeviceSettings } from './hub-device-settings.js';
import { HubReports } from './hub-reports.js';
import { healthLine, healthOf } from './health.js';
import { DiskUseReader } from './diskUse.js';
import { KeptWorkspaces } from './keptWorkspaces.js';
import { LeftHistories } from './leftHistories.js';
import { Listening } from './listening.js';
import { HubComponents } from './hub-components.js';
import { HubPerson } from './hub-person.js';
import { withServerSets } from './serverSets.js';
import { backupKindOn, type YouSettings } from './you.js';
import { askForBackup, backUpCopy } from './copyBackups.js';
import { knownFeatures } from './feature-shape.js';
import type { FeatureSettings, PersonChoices } from '@kuraa-writer/feature-kit';
import { HubPass } from './hub-pass.js';
import { HubYours } from './hub-yours.js';
import { HubNodes } from './hub-nodes.js';
import { HubForks } from './hub-forks.js';
import { HubMeeting } from './hub-meeting.js';
import { HubServers } from './hub-servers.js';
import { HubJoins } from './hub-joins.js';
import { HubFolders, slugOf } from './hub-folders.js';
import { HubSettings } from './hub-settings.js';

export { FoundedAgainHere } from './hub-joins.js';
import { gateFor, isLoopback, type RequestGate } from './origins.js';
import { cleanName, initWorkspace } from './workspace.js';
import { bringRepositoryIn, defaultRepositories } from './repositoryHome.js';
import { backupNamed, backupXwingHere, decodeLink, heardNewerData, identityUnderApp, kuraaHome, kuraaVersion, type OpaqueRunner, type PeerNode, type PeerOptions, personFile, personHere, PersonKeys, personOf, whileIdentityHeld } from './peers/index.js';
import { startHost, type KeptHost } from './host-start.js';
import { RenderPage, renderPagePrograms } from './render-page.js';
import { loadComponents, loadedIds, withComponents, withLoaded, type LoadedComponents } from './component-packages.js';
import { fromSettings } from './settings.js';
import { givenOptions, runOptionsOf } from './component-options.js';
import { toolFolders, type RunOptions } from './run-environment.js';
import { computerCacheDir } from './computer-cache.js';
import { DeviceBudget } from './budget.js';
import { DeviceMemory, looksItself, watchAvailable } from './memory.js';
import { thisDevice, type Device } from './device.js';
import { cloudService } from './cloud.js';
import { programsHere } from './programs.js';
import { dropHandedYou, forServerDevice, keepHandedYou, settingsLogTag, YouKeeper, youDir } from './youStore.js';
import { NotedSoon } from './notedSoon.js';
import { YourWorkspaces } from './yourWorkspaces.js';
import { YourServers } from './yourServers.js';
import { carriedFromSaid, carryDevice, carryHolder } from './carries/index.js';
import { backupSignIn, takeShared } from './shared-credentials.js';
import { backupMakers, backupOffers, makeBackup, tokensAtOf, type BackupMade, type BackupOffer } from './backupMaking.js';
import { SettingsKeys } from './settingsKeys.js';
import { sealKeys } from './settingsRing.js';
import type { FeatureNotifications } from '@kuraa-writer/host-kit';
import { readEveryKept } from './credentialed.js';
import { keyStorePrefix, useKeyStore } from './credentials.js';
import { errorBody, errorStatus } from './error-kinds.js';
import { isNewerData, markDataFormat, NewerData, unknownDataFormat } from './base/newerData.js';
import { asksPageFile, hubRequest, type HubOwn, type HubParts, type HubServed } from './hub-routes.js';
import { StaticFiles } from './static-files.js';
import { OnceCodes } from './once-codes.js';
import { startLibgitThread } from './repositoryThreaded.js';
import type { Entry, HubList, HubOptions, HubWorkspace, JoinStatus, Left, ServerGiven, ServerHub, ShownWorkspace, SwitchOptions } from './hub-types.js';
import { stateDirOf } from './stateDir.js';
import { workspaceAt } from './base/workspaceFile.js';

export type { AppHubOptions, Copied, CopiedHere, DeviceServer, DeviceServers, DeviceSource, Entry, FolderListing, HubCommonOptions, HubList, HubOptions, HubWorkspace, JoinStatus, ServerDeviceHubOptions, ServerGiven, ServerHub, ServerHubOptions, ServerRole, ServerWorkspace, ShownWorkspace } from './hub-types.js';

/** Where new workspaces go unless the settings or --workspaces say: in the home folder, which no cloud service keeps (0103). */
export const defaultWorkspacesFolder = (): string => join(homedir(), 'Kuraa Workspaces');

/** Comments sent back from imports (0415, step 3): so long after a commit (a burst of them once), after a workspace
 * opens, and after the document they go to was open. */
/** Why nothing is added or opened while a hub closes (0613 M7). */
const CLOSING = 'Kuraa is closing: try again once it has started again';
/** How long the other workspaces wait, at most, for the one shown last to open first (openShownFirst). */
const SHOWN_FIRST_MS = 3000;
/**
 * How long the start's other work waits for a page's first screen to be answered (0986), once the workspace shown has
 * opened: where a page has asked for it, and where none has yet (none may come: an app woken by the system).
 */
const FIRST_SCREEN_MS = 6000;
const NO_PAGE_MS = 1500;
/**
 * A round in the background's last part, kept for a workspace's personal backup where its devices are not yet in step
 * (0861): a fetch and a push to a git host over https, each a second or two, with room for one refused and tried again.
 */
const BACKUP_SHARE_MS = 8000;
/** How long a site is waited for to make a repository for a copy's backup (1077), before its person is asked for one. */
const MAKE_MS = 15_000;
/** How long before your settings' list is looked at again where a workspace here could not be told of (1088), nothing else having changed. */
const LOOK_AGAIN_MS = 5 * 60_000;

/** Whether a repository is a workspace shared between devices: it has a workspace id and secret (peers/identity.ts). */
export async function shared(dir: string): Promise<boolean> {
  const { id, secret } = await workspaceAt(repositoryAt(dir));
  return id !== null && secret !== null;
}

/** Why the owner's features are off on a hub listening on the network, in plain words. */
export const OWNER_OFF = 'Settings, folders and your identity key are not available while this host is open to the network. Start it without --host to use them.';

/** Said where an empty access code is given (--token '', or KURAA_TOKEN= left empty in a service's file). */
export const EMPTY_TOKEN = 'The access code (--token, or KURAA_TOKEN) is empty, which would let anyone in: give one, or none for one made at random.';
/** Why they are off for someone signed in to a server (0170): the server, its settings and its folders are its owner's. */
export const SERVER_DEVICE_OWNER_OFF = 'You are signed in to a server. Its settings and folders are for whoever runs it.';

export { slugOf } from './hub-folders.js';

/** Said where the device that confirms a workspace's changes is asked to stop using it with no other device connected. */
const NOT_WHILE_ALONE = 'No other device with this workspace is connected now to hear that this one stops confirming changes to who is in it. Try again when one is; if your other device is lost, sign it out in Settings › You first.';

export class Hub implements HubServed, HubParts {
  /** Its workspaces (hub-workspaces.ts): the list and its file, and what it knows of each, by id. */
  private readonly table = new WorkspaceTable({
    registry: () => (this.profile.oneFolder ? null : this.registry),
    told: (change) => {
      // Closed: what was true there is no longer known to be (1113 §2). Opened: what was made of its notifications on
      // your other devices can be told apart now (§3).
      if (change.kind === 'closed') this.services.workspaceClosed(change.workspace);
      else this.services.carryRead();
      void this.here.tell(change);
    },
    dropped: (id) => this.services.workspaceClosed(id, { gone: true }),
    log: (m) => this.log(m),
  });
  /** The workspaces' hosts open now, by id (the table's). */
  private get hosts(): ReadonlyMap<string, KeptHost> {
    return this.table.hosts;
  }
  /**
   * The person's workspaces on this device (0629): the list and the hosts open, for what works across them, in the core
   * (moves, imports, the others' export styles) and in person parts (`kuraa.workspaces`).
   */
  readonly here = new WorkspacesHere({
    entries: () => this.table.entries(),
    removed: (id) => this.removed(id),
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
  private readonly yoursSoon = new NotedSoon(() => this.yours?.note());
  /** The meeting places (0828) as a workspace's people change (1126): someone let in is waited for from then on. */
  private readonly placesSoon = new NotedSoon(() => {
    if (this.meeting) void this.meeting.refresh().catch((e: Error) => this.log(`meeting places: ${e.message}`));
    else this.o.server?.peopleChanged?.();
  });
  /** The server keeping your identity kept among your servers and handed your workspaces (0697), hourly. */
  private accountTimer: ReturnType<typeof setInterval> | undefined;
  /**
   * What a newer Kuraa wrote in `~/.kuraa` that this one does not know (0644: its format.json): where it is, nothing
   * of it is opened, nor your identity's routes answered, until this Kuraa is updated. Your settings found newer too.
   */
  private newerData: NewerData | null = null;
  private youNewer = false;
  /** Where it listens (listening.ts). */
  private readonly listening = new Listening(() => this.makeServer(), (m) => this.log(m));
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
   * Codes good once that a page trades for the access code (0976, once-codes.ts): Open in Browser's, made at the device's
   * app's ask. Only its owner's hub, on this computer alone, has them; never a server's or a server device's.
   */
  readonly once: OnceCodes | null;
  /**
   * Where pairing words' OPAQUE steps run (0171): in the render page for a host with no WebAssembly (an iPhone's, where
   * @serenity-kit/opaque cannot run); here otherwise.
   */
  private get opaque(): OpaqueRunner | undefined {
    const page = this.renderPage;
    return page && typeof WebAssembly === 'undefined' ? (step, input) => page.opaque(step, input) : undefined;
  }

  /** What kind of hub it is (hub-profile.ts), said once from its options. */
  readonly profile: HubProfile;

  constructor(readonly o: HubOptions) {
    this.profile = hubProfile(o);
    if (o.root && o.folder) throw new Error('A hub needs a folder of workspaces (root) or one folder (folder), not both');
    if (!o.root && !o.folder && !o.settings && !o.defaultRoot) throw new Error('A hub needs a folder of workspaces (root) or one folder (folder)');
    this.rootDir = this.rootFor();
    this.registry = o.registry ?? join(this.rootDir, '.kuraa-workspaces.json');
    this.personFile = o.personFile ?? personFile();
    this.repositories = o.repositories ?? defaultRepositories(this.personFile);
    this.keys = new PersonKeys(this.personFile);
    this.meeting = !this.profile.waitsAtMeetingPlaces ? null : new HubMeeting({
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
    this.once = this.profile.owner && !this.profile.headless ? new OnceCodes() : null;
    this.renderPage = o.renderPage ? new RenderPage({ allowed: (t) => sameToken(t, this.token), log: (m) => this.log(m), served: () => renderPagePrograms(this.components.renderPages) }) : null;
    this.budget = o.budget ?? new DeviceBudget();
    this.memory = o.memory ?? new DeviceMemory();
    this.deviceState = o.device ?? thisDevice();
    // Memory looked at by the host itself where no app says it is short (0401).
    if (looksItself()) this.stopMemoryWatch = watchAvailable(this.memory);
    this.platform = o.platform ?? NO_PLATFORM;
    this.places = new HubFolders({
      profile: this.profile, repositories: this.repositories, keys: this.keys, platform: this.platform, table: this.table, nodes: this.nodes, serial: this.serial, closing: () => this.closing,
      root: () => this.root, list: () => this.list(), open: (e) => this.open(e), add: (e) => this.add(e), whenOpen: (id) => this.whenOpen(id), freeId: (name) => this.freeId(name),
      folderBeingMade: (dir) => this.folderBeingMade(dir), mayOwn: () => this.mayOwn(), mayAdd: () => this.mayAdd(), peerOptions: () => this.peerOptions(), deviceKeyFrom: (workspace) => this.deviceKeyFrom(workspace), yours: () => this.yours, reopening: (ids) => this.reopening(ids), copyBackedUp: (from, id) => this.copyBackedUp(from, id), log: (m) => this.log(m),
    });
    this.joining = new HubJoins({
      o, profile: this.profile, personFile: this.personFile, keys: this.keys, tokensAt: () => this.tokensAt(), table: this.table, nodes: this.nodes, signal: this.stopping.signal, serial: this.serial,
      root: () => this.root, you: () => this.you, yours: () => this.yours, pastVersions: () => this.device.pastVersionsSetting,
      mayAdd: () => this.mayAdd(), notClosing: () => this.notClosing(), opened: () => this.opened(), list: () => this.list(), freeId: (name) => this.freeId(name),
      add: (e, joined) => this.add(e, joined), whenOpen: (id) => this.whenOpen(id), remove: (id, r) => this.remove(id, r), peerOptions: () => this.peerOptions(),
      deviceKeyFrom: (workspace) => this.deviceKeyFrom(workspace), deviceKeyOut: (workspace) => this.deviceKeyOut(workspace),
      joinName: () => this.joinName(), apartFor: () => this.places.apartFor(), opaque: () => this.opaque, relays: async () => (await this.person.personScope.keptRelays?.().catch(() => [])) ?? [], openYours: (workspace) => this.yourWorkspaces.openYours(workspace), copyBackedUp: (from, id) => this.copyBackedUp(from, id), log: (m) => this.log(m),
    });
    this.yourWorkspaces = new HubYours({
      o, profile: this.profile, personFile: this.personFile, keys: this.keys, tokensAt: () => this.tokensAt(), hosts: this.hosts, joiningWorkspaces: this.joining.joiningWorkspaces, signal: this.stopping.signal,
      entries: () => this.table.entries(), you: () => this.you, yours: () => this.yours, nodes: this.nodes, peerOptions: () => this.peerOptions(), joinName: () => this.joinName(), apart: () => this.places.apartFor(),
      deviceKeyFrom: (workspace) => this.deviceKeyFrom(workspace),
      opened: () => this.opened(), mayAdd: () => this.mayAdd(), sourceOf: (e) => this.nodes.sourceOf(e), copyHere: (w, name, copy) => this.joining.copyHere(w, name, copy),
      copyFromDevices: (...a) => this.joining.copyFromDevices(...a), metIn: () => this.person.metIn(), log: (m) => this.log(m),
      lookAgain: () => this.yoursSoon.within(LOOK_AGAIN_MS),
    });
    // Your devices' X-Wing keys named in any act, while your identity's key is held for it (0755).
    this.stopNamingXwings = whileIdentityHeld(async (p) => void (await this.person.nameXwings(p)));
    this.passing = new HubPass({
      o, profile: this.profile, token: this.token, gate: this.gate, renderPage: this.renderPage, hosts: this.hosts, error: (id) => (this.owner ? this.table.errorOf(id) : this.table.errorKind(id)), errorKind: (id) => this.table.errorKind(id),
      entries: () => this.table.entries(), openingWait: (id) => this.openingWait(id), closing: () => this.closing,
      early: (id) => this.table.earlyOf(id), whenEarly: (id) => this.table.whenEarly(id), shown: (id) => this.noteShown(id),
    });
    this.person = new HubPerson({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, recoverySeen: (state) => this.recoverySeen(state), you: () => this.you, settingsKeys: () => this.settingsKeys, servers: () => this.servers,
      peerOptions: () => this.peerOptions(), opaque: () => this.opaque, deviceName: () => this.device.deviceName(), rootFollowsPerson: () => this.rootFollowsPerson(), log: (m) => this.log(m),
      accountServer: () => void this.giving.accountServer.run(),
      keptBy: async (workspace) => {
        const s = await this.servers?.accountServer().catch(() => null);
        return s?.kept?.includes(workspace) ? s.name : null;
      },
      movedTo: (from, to, device) => this.movedTo(from, to, device),
      foundYours: (list) => this.yourWorkspaces.foundAt(list),
    });
    // Your servers and what is given to them (0442, 0697, 0698), once the budget is known.
    this.giving = new HubServers({
      o, personFile: this.personFile, keys: this.keys, hosts: this.hosts, budget: this.budget, nodes: this.nodes,
      entries: () => this.table.entries(), servers: () => this.servers, you: () => this.you, closing: () => this.closing, opened: () => this.opened(),
      join: (link) => this.joining.join(link), joinName: () => this.joinName(), deviceName: () => this.device.deviceName(), log: (m) => this.log(m),
    });
    this.components = new HubComponents({
      o, serial: this.serial, mayOwn: () => this.mayOwn(), runsHere: (id) => this.device.runsHere(id), looks: () => this.device.looksForUpdates(), budget: this.budget, reconfigure: () => this.reconfigure(), settingsView: () => this.preferences.settingsView(), log: (m) => this.log(m),
      // A private repository's sign-in (0925 §4): the one Kuraa keeps for its site, as a personal backup's.
      signIn: (url) => backupSignIn(this.personFile, this.you ?? null, url),
      tokensAt: () => this.tokensAt(),
      newerSaid: (c, newer) => {
        if (!this.notifications) return;
        const core = this.services.core(null);
        if (newer !== null) core.raise(componentNewerCondition(c, newer));
        else core.withdraw(`${COMPONENT_NEWER}${c.id}`);
      },
    });
    this.preferences = new HubSettings({
      o, serial: this.serial, mayOwn: () => this.mayOwn(), run: () => this.hostOptions().run, loadComponents: () => this.components.loadComponents(), shownComponents: (list) => this.components.shown(list), catalogue: () => this.components.catalogueStanding(),
      defaultRoot: () => this.defaultRoot(), canAdd: () => this.canAdd, reconfigure: () => this.reconfigure(),
    });
    this.device = new DeviceSettings({
      o, serial: this.serial, hosts: this.hosts, you: () => this.you, budget: this.budget, reconfigure: () => this.reconfigure(), interruptsChanged: () => this.services.countNew(), optionsGiven: () => this.optionsGiven, log: (m) => this.log(m),
    });
    this.reports = new HubReports({
      logs: o.logs ?? [], stops: o.reportStops === true, personFile: this.personFile, you: () => this.yoursSet(),
      // Your servers that take reports (0936): each asked how it stands (its owner's and admins'), a few seconds at most.
      places: async () => {
        const servers = (await this.servers?.list().catch(() => null)) ?? [];
        return Promise.all(servers.map((s) => this.servers!.status(s.key).then((st) => ({ name: st.name, to: st.reports ?? null, reached: st.reached }), () => ({ name: s.name, to: null, reached: false }))));
      },
      deviceName: async () => (await this.device.deviceName()).name, list: () => this.list(), version: kuraaVersion, log: (m) => this.log(m),
      health: () => Promise.all([...this.hosts].map(([id, h]) => healthOf(h.host).then((x) => `${id}: ${healthLine(x)}`, (e: Error) => `${id}: not read (${e.message})`))),
      // On a device others use too (0998): their lines kept out of this person's reports, told apart by whose tags they carry.
      apart: async () => {
        const theirs = o.people?.othersWorkspaces?.();
        if (!theirs) return null;
        const settings = settingsLogTag(o.you?.dir ?? youDir(this.personFile));
        return { mine: { workspaces: this.list().map((w) => w.id), settings: o.people?.first ? [settings, 'your settings'] : [settings] }, theirs };
      },
    });
    // The person's credentials in the system's key store (0391, step 4), where the app offers one: never a server's.
    const keyStore = this.profile.usesDeviceServices ? this.platform.get('keyStore') : null;
    if (keyStore) useKeyStore(keyStore, (m) => this.log(m), this.platform.serves('keyStore', '1.3'));
    // Under a device's app, the identity's key is kept in its key store, or nowhere (0454); a host with no app, in its file.
    if (this.profile.hasPerson) identityUnderApp(!!o.platform);
    this.services = new DeviceServices({
      o, profile: this.profile, platform: this.platform, budget: this.budget, registry: this.registry, hosts: this.hosts,
      list: () => this.list(), runsHere: (id) => this.device.runsHere(id), interrupts: () => this.device.interrupts(), onForYou: (id) => this.device.onForYou(id, this.o.you ? this.choices : null), you: () => this.you, closing: () => this.closing, log: (m) => this.log(m),
      yourServers: () => this.giving.yourServers(),
      ownIds: async () => new Map((await this.nodes.held()).map((h) => [h.entry.id, h.workspace])),
      settingsKeys: async () => {
        const seal = (await this.settingsKeys?.sealKeyNow()) ?? null;
        return seal && { seal, open: [seal, ...(await sealKeys(this.personFile)).filter((k) => !k.equals(seal))] };
      },
    });
    this.notices = this.services.notices;
    // This person's choices, kept apart from other people's hubs' on the device's one budget (0831).
    this.budget.setChoices(this.device.saveChoices(), this.device);
    // Said in the log as it changes: what the host does on its own is paced by it. Let go of as the hub closes: under a
    // device's app the budget is every person's hub's (deviceEntry.ts), and outlives this one (0831 B1).
    this.stopBudgetWatch = this.budget.onBudget((b) => {
      const saving = [b.battery === 'save' ? 'battery' : null, b.data === 'save' ? 'data' : null].filter(Boolean).join(' and ');
      this.log(`this device saves ${saving || 'nothing'} now${b.online ? '' : ', and is offline'}`);
      // The questions kept open to your servers (0698): let go of while saving; asked again once it no longer does.
      if (!this.profile.asksYourServers || this.closing) return;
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

  /** Your workspaces as it holds and offers them (hub-yours.ts), and a server device's asks for them: the routes'. */
  readonly yourWorkspaces: HubYours;

  /** What it hands its workspaces' hosts (hub-pass.ts): requests and WebSockets, in this process. */
  private readonly passing: HubPass;

  /** Its person across their workspaces (hub-person.ts): PersonScope, their identity named, their keys; your identity's routes'. */
  readonly person: HubPerson;

  /** The components it has (hub-components.ts): what runs code here, adding and taking them out, those an author is making; the routes'. */
  readonly components: HubComponents;

  /** The device's own settings (hub-device-settings.ts): its name, what it saves, its features and slots; the routes' and the app's. */
  readonly device: DeviceSettings;
  /** Reports of what went wrong (0936, hub-reports.ts): sent when asked, and each day where its person said. */
  readonly reports: HubReports;

  /** The device's own services (hub-device-services.ts): notices, sync trouble, the system's search, waking by push. */
  private readonly services: DeviceServices;

  /**
   * What the person may want to hear of while Kuraa is not in front (0391), told to the features listening (0628: the
   * System notifications component), which decide what becomes a notification.
   */
  readonly notices: Notices;

  /** Your recovery key on this device only (0949): a condition of the core's, of no workspace, while it is so. */
  private recoverySeen(state: 'here' | 'saved' | 'missing' | null): void {
    if (!this.notifications) return;
    const core = this.services.core(null);
    if (state === 'here') core.raise(recoveryCondition());
    else core.withdraw(RECOVERY_KEY);
  }

  /** The device's list of notifications (1113 §1), raised into by the core and the components; none on a server. */
  get notifications(): NotificationList | null {
    return this.services.notifications;
  }

  /** The list as its person's pages are given it: none of a kind they turned off (1114 §7). */
  listedNotifications(): Promise<NotificationListed[]> {
    return this.services.listedNotifications();
  }

  /** The core's own notifications (1113 §5), of a workspace (by its id here) or of none (null). */
  coreNotifications(workspace: string | null): FeatureNotifications {
    return this.services.core(workspace);
  }

  /** A button of a notification's pressed: those who raised it told. */
  answerNotification(key: string, action: string): Promise<'answered' | 'gone' | 'unanswered'> {
    return this.services.answerNotification(key, action);
  }

  /** Whose window is in front changed, on a device several people use (0479): the number on the app's icon counted again. */
  frontChanged(): void {
    this.services.countNew();
  }

  /** A notice of no workspace's (0391: an update ready, said by the app): told to the notices' listeners, which check it. */
  notice(n: unknown): void {
    this.services.notice(n);
  }

  /**
   * A code good once and for a minute, that a page at this hub's address trades for its access code (0976): the device's
   * app's Open in Browser hands the browser that, never the access code. None where the app cannot ask (a server's hub).
   */
  onceCode(): string {
    if (!this.once) throw new Error('This hub makes no codes to open it in a browser.');
    return this.once.mint();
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
    // On a phone the app's one folder, whatever was once chosen: the app's container moves with each update.
    return resolve(o.folder?.dir ?? o.root ?? (o.filesShows ? undefined : o.settings?.current.workspaces) ?? this.defaultRoot());
  }

  /**
   * Whoever has the access code is the owner, with Preferences, opening any
   * folder, your identity and the online copy, while the hub listens only on this
   * computer (decision 0047). On the network, not.
   */
  get owner(): boolean {
    return this.profile.owner;
  }

  /** Why the owner's features are off, where they are. */
  private get ownerOff(): string {
    return this.profile.kind === 'serverDevice' ? SERVER_DEVICE_OWNER_OFF : OWNER_OFF;
  }

  private mayOwn(): void {
    if (!this.owner) throw new HttpError(403, this.ownerOff);
  }

  /** Your workspaces' list (0376): the owner's; on a server device, its person's page's (0467), which asks your computers for it. */
  private mayYours(): void {
    if (!this.profile.isServerDevice) this.mayOwn();
  }

  /** What only a server device answers, to its person's pages (0583): nowhere else. */
  private mayServerDevice(): void {
    if (!this.profile.isServerDevice) throw new HttpError(404, 'Only a browser signed in to a server opens your settings itself: here they are open already');
  }

  /** People may add workspaces: not to a hub of one folder. */
  get canAdd(): boolean {
    return !this.profile.oneFolder;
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

  /** A server's workspace its owner took it out of (0121), as its part keeps them. */
  private removed(id: string): boolean {
    return this.o.server?.removed(id) ?? false;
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
    // The components' options given where it started (1000 M1), each as its manifest says: one that is not refuses the
    // start, before anything is begun.
    this.optionsGiven = givenOptions(this.o.componentOptions ?? [], (id) => this.device.optionsSchemaOf(id));
    // Headless (0099): a server serves no app, until people sign in to one somehow.
    if (this.profile.headless && this.o.staticDir) throw new Error('A server serves no app: it is headless for now');
    // Its page served from the first (1094), the rest once it is ready: a page takes a while to load, and asks nothing
    // of the hub until it has.
    const readied = this.o.staticDir ? this.holdRequests() : null;
    if (readied) {
      try {
        this.address = await this.listening.begin(this.o.port ?? 0, this.o.host ?? '127.0.0.1');
        const line = startLine('the page served');
        if (line) this.log(line);
        this.o.pageServed?.({ url: localUrl(this.address), token: this.token });
        await this.makeReady();
      } catch (e) {
        readied(false);
        await this.listening.close();
        throw e;
      }
    } else {
      await this.makeReady();
      this.address = await this.listening.begin(this.o.port ?? 0, this.o.host ?? '127.0.0.1');
    }
    const listed = this.table.entries().length;
    this.log(`hub serving ${listed} workspace${listed === 1 ? '' : 's'} from ${this.root} on http://${this.address.address}:${this.address.port}`);
    const serving = startLine('the hub serving');
    if (serving) this.log(serving);
    readied?.(true);
    // Joins cut short as it last stopped (1040), gone on with once what it holds has opened.
    if (!this.newerData) void this.opened().then(() => this.joining.resumeLeft()).catch((e: Error) => this.log(`joins cut short: ${e.message}`));
    // What it put away itself (0545), deleted once kept thirty days.
    void sweepKept(keptFolderOf(this.registry), { log: (m) => this.log(m) });
    return this.address;
  }

  /** Whether it is ready, for what is asked of it while it is not (1094); null once it is. */
  private readying: Promise<boolean> | null = null;

  /** What is asked from now on held, but for the page's own files, until told whether the hub is ready, or could not start. */
  private holdRequests(): (ready: boolean) => void {
    let tell!: (ready: boolean) => void;
    this.readying = new Promise<boolean>((r) => (tell = r));
    return (ready) => {
      if (ready) this.readying = null;
      tell(ready);
    };
  }

  /** Everything a start does before the hub answers: what this device keeps carried and read, its workspaces opening. */
  private async makeReady(): Promise<void> {
    this.o.server?.attach(this.forServer);
    // The person's folder (`~/.kuraa`: their keys, settings and servers' data) opened by them alone (0579), however it was
    // made: a copy of it holds what opens their settings. Not a folder development names (`KURAA_PERSON`, the tests').
    if (!process.env.KURAA_PERSON) await keepToOwner(kuraaHome()).catch((e: Error) => this.log(`~/.kuraa: not made private: ${e.message}`));
    await this.checkDataFormat();
    // What carries this person's Kuraa on the device to how this version has it (0754), before any workspace opens; and
    // from which version on it does (1000 R8).
    this.log(carriedFromSaid());
    if (!this.newerData) {
      // The folders of before brought under the device's one key (1040): those on the list, and your settings' store.
      const keyFile = this.o.deviceKeyFile && !this.profile.isServer ? this.o.deviceKeyFile : null;
      const listed = keyFile ? await this.listedFolders() : [];
      await this.places.followMoved(listed);
      const oneKey = keyFile ? { oneKey: { file: keyFile, out: await this.deviceKeyOutOf(), folders: [...listed, ...(this.o.you?.dir ? [this.o.you.dir] : [])] } } : {};
      await carryDevice({ person: dirname(this.personFile), personFile: this.personFile, root: this.root, ...(this.o.settings ? { settings: this.o.settings.file } : {}), ...oneKey, log: (m) => this.log(m), server: this.profile.isServer });
      // Its settings as a carry left them (1000 M1: R's images among R's options).
      this.o.settings?.reread();
    }
    // An answer to this device's request to be yours, left from before it stopped (1040), kept before anything opens.
    const yours = this.o.you?.dir;
    if (!this.newerData && this.profile.managesPerson && yours) {
      await answerLeft(this.personFile, { handed: (you, person) => keepHandedYou(yours, you, person), unhanded: () => dropHandedYou(yours), log: (m) => this.log(m) });
    }
    // And what is carried in the next act on your identity, where this device holds it, while its key is held for it.
    this.holderCarries ??= whileIdentityHeld(async (p) => {
      if (p.id === (await this.keys.readPerson().catch(() => null))?.id) await carryHolder({ person: p, log: (m) => this.log(m), server: this.profile.isServer });
    });
    // The environments loaded, so that a setting naming one no longer there is passed over; and what each engine and
    // environment is from, for its component's options.
    if (this.o.settings || this.renderPage || Object.keys(this.optionsGiven).length) await this.components.loadComponents();
    // The notifications kept from before (1113 §3), before any workspace opens and raises its own.
    await this.services.loadNotifications();
    // Your recovery key, where it is on this device only: said from the start, and as it is read again.
    if (this.profile.hasPerson && this.notifications) {
      void this.keys.readPerson().then(async (p) => this.recoverySeen(p ? await this.keys.recoveryState() : null)).catch(() => undefined);
    }
    if (this.o.folder) {
      const name = basename(this.root);
      // One folder: no list to save.
      const one = { id: slugOf(name), name, dir: this.root, added: new Date().toISOString() };
      await this.table.setEntries([one]);
      await this.open(one, this.o.folder.init);
      // The one folder it was started for: if it cannot open, there is nothing to serve.
      const why = this.table.errorOf(one.id);
      if (why) throw new Error(why);
    } else {
      await mkdir(this.root, { recursive: true });
      await this.table.load();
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
    if (this.o.you && serverDeviceYou && !this.profile.isServer) {
      // A server device's (0384): your settings alone. Nothing sealed for your computers is opened here, your identity is not
      // here to name, and the workspaces you are in are listed by your computers (0376), not by a server device: it asks them,
      // as you confirm in your browser (0467).
      this.you = new YouKeeper({
        // What a page changes in them signed by this server device's own key, a device of yours (0702).
        dir: this.o.you.dir, keys: this.keys, peers: () => this.peerOptions(), types: this.o.hosts?.types ?? [], device: this.deviceState, pastVersions: this.device.pastVersionsSetting, serverDevice: { ...serverDeviceYou, signing: async () => this.peerOptions().signing ?? (await this.keys.signingKey()) },
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        changed: () => {
          for (const h of this.hosts.values()) {
            h.host.changes?.youChanged();
            this.yoursChanged(h.host);
          }
          // The features' parts for you, each told of its own settings (0417 §4): the first host's, as they share them.
          [...this.hosts.values()][0]?.host.yourSettingsChanged?.();
        },
      });
      // Not where a newer Kuraa wrote this device's data (0644): nothing of it opened.
      if (!this.newerData) void this.you.start().catch((e: Error) => this.youFailed(e));
    } else if (this.o.you && this.profile.managesPerson) {
      this.you = new YouKeeper({
        // A server device of yours asking for your workspaces (0467): answered by this computer, which can open their list.
        dir: this.o.you.dir, keys: this.keys, peers: () => ({ ...this.peerOptions(), yoursAnswer: (asker, ask) => this.yourWorkspaces.answerServerDevice(asker, ask) }), types: this.o.hosts?.types ?? [], device: this.deviceState, pastVersions: this.device.pastVersionsSetting,
        ...(this.o.hosts?.timings ? { timings: this.o.hosts.timings } : {}), log: (m) => this.log(m),
        // pnpm dev's (0582): only read, as the desktop app keeps it.
        ...(this.o.you.readOnly ? { readOnly: true } : {}),
        // What it writes signed by this computer, and taken only where a key of yours said it (0661, 0673).
        said: { signing: () => this.keys.signingKey(), mine: () => this.person.yourKeysNow(), cut: () => this.person.yourKeysCut(), leftBehind: () => this.person.leftBehindHere(), startingAgain: () => this.person.startingAgain, person: this.personFile },
        // What you made of your notifications on your other devices (1113 §3), taken in as their files come.
        moved: () => this.services.carryRead(),
        // Every page of every workspace told at once, for it to ask again (0204's feed).
        changed: () => {
          for (const h of this.hosts.values()) {
            h.host.changes?.youChanged();
            this.yoursChanged(h.host);
          }
          // The features' parts for you, each told of its own settings (0417 §4): the first host's, as they share them.
          [...this.hosts.values()][0]?.host.yourSettingsChanged?.();
          // What you made of your notifications on your other devices (1113 §3), taken in; this device's written.
          this.services.carryRead();
          // Which kinds of notification you want (1114 §7): the list and the icon's number as they are now.
          void this.services.kindsChanged().catch(() => undefined);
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
          // Your settings key (0454): taken where the store says one this computer has not, sealed to any of yours lacking it.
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
          you.carry();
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
        take: (w) => this.yourWorkspaces.take(w),
        // A kind of backup of a feature off for you (Settings › Components) is not copied from: as the page reads it
        // (1000 R7), with no workspace's exceptions, as none is open for it.
        backupOn: async () => backupKindOn(await this.yourChoices(null), knownFeatures(this.o.hosts?.features, this.o.hosts?.manifests)),
        heldIds: () => this.yourWorkspaces.heldWorkspaceIds(),
        computers: () => this.person.yourComputers(),
        deleted: (id) => this.deletedElsewhere(id),
        tryAgain: (ms) => this.yoursSoon.failed(ms),
        log: (m) => this.log(m),
      });
      this.servers = new YourServers({
        // A server you run that could be updated: a condition of the core's while it says so (1113 §5).
        newerSaid: (server, newer) => {
          if (!this.notifications) return;
          const core = this.services.core(null);
          if (newer) core.raise(serverNewerCondition(server, newer));
          else core.withdraw(`${SERVER_NEWER}${server.key}`);
        },
        store: () => (you.host ? you : null),
        person: () => personOf(this.peerOptions(), this.keys),
        keys: this.keys,
        sealKey: async () => (await this.settingsKeys?.sealKeyNow()) ?? null,
        // Where your identity is kept on another device, this one asks as itself, vouched for (0473 W1).
        device: async () => {
          const vouched = await this.keys.vouchedHere();
          return vouched && { key: await this.keys.signingKey(), vouched };
        },
        // Through your workspaces' servers' relays too (0867), where the server cannot be reached directly.
        redeem: async (typed) => redeemed({ bootstrap: this.peerOptions().bootstrap, opaque: this.opaque, relays: (await this.person.personScope.keptRelays?.().catch(() => [])) ?? [] }, typed, 'server'),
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
            carriers: async () => (await peers.people()).servers.map((s) => ({ key: s.key, name: s.name })),
            link: async () => {
              await h.ensureName();
              return peers.inviteLink({ hours: 24 * 7, once: true, role: 'server' });
            },
            revoke: async (link) => void (await peers.revokeLink(decodeLink(link).id)),
            takeOut: (key) => peers.removeServer(key),
          };
        },
        by: async () => this.joinName() ?? (await this.device.deviceName()).name,
        bootstrap: () => this.peerOptions().bootstrap,
        // On a server device (0950): the server it is on, and what it sets for the people using it.
        ...(this.o.deviceServer ? { deviceServer: async () => (await this.o.deviceServer?.()) ?? null } : {}),
        log: (m) => this.log(m),
      });
      // The server keeping your identity (0697): a minute after your settings open, its workspaces open by then; hourly after.
      if (this.profile.asksYourServers) {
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
          // Reports (0936): an unexpected stop before this start noted, and the day's report looked for.
          if (this.profile.owner) void this.reports.start();
          // The server keeping your identity (0697), once your workspaces have had a minute to open and sync.
          if (this.profile.asksYourServers) {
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
  }

  /** A server that answers as this hub does, not listening yet (listening.ts). */
  private makeServer(): Server {
    const server = createServer((req, res) => void this.handle(req, res).catch((err: Error) => {
      const status = errorStatus(err);
      if (status === 500) this.log(`error: ${err.stack ?? err}`);
      if (!res.headersSent) send(res, status, errorBody(err, status));
    }));
    server.on('upgrade', (req, socket, head) => {
      const take = () => this.passing.upgrade(req, socket as import('node:net').Socket, head);
      if (!this.readying) return take();
      // Asked for before the hub is ready: a client gone while it waits, no one else listens for its error yet.
      socket.on('error', () => socket.destroy());
      void this.readying.then((ready) => (ready && !socket.destroyed ? take() : socket.destroy()));
    });
    return server;
  }

  /** Once every workspace that was opening has opened (or could not). */
  async opened(): Promise<void> {
    await this.table.allOpened();
  }

  /** Write and commit every workspace's open edits now (each on its own: one failing stops none of the others). */
  async saveAll(): Promise<void> {
    await Promise.all([...this.hosts.entries()].map(async ([id, h]) => {
      const began = Date.now();
      try {
        await h.host.serial((turn) => h.host.commitAll(turn));
      } catch (e) {
        this.log(`[${id}] could not save everything: ${(e as Error).message}`);
      }
      this.tookLong(id, 'saving everything', began);
    }));
  }

  /** A step of going away that took long, said with its workspace: which of them keeps the app from being let go. */
  private tookLong(id: string, what: string, began: number): void {
    const ms = Date.now() - began;
    if (ms >= 300) this.log(`[${id}] going away: ${what} took ${ms} ms`);
  }

  /**
   * The app going to the background (a phone's, 0221's step 8): every workspace's open edits written and committed,
   * then each workspace's devices let go of and its DHT node suspended (PeerNode.suspend), as the system is about to
   * stop the process. Each on its own, as saveAll. Where it listens is let go of too (1083), once all is saved.
   */
  async suspend(): Promise<void> {
    this.away = true;
    // No sync with a backup begun from now (0984): the save below would start a push a few seconds on, as the app is frozen.
    for (const h of this.hosts.values()) h.host.backups?.away();
    const began = Date.now();
    let saved = 0;
    let done = false;
    const suspending = (async () => {
      await this.saveAll();
      saved = Date.now();
      // Back meanwhile (saving takes a second or two on a phone): its devices kept.
      if (!this.away) return;
      void this.listening.letGo();
      await Promise.all(this.nodesToTell().map(async ([id, node]) => {
        try {
          await node.suspend();
        } catch (e) {
          this.log(`[${id}] could not let its devices go: ${(e as Error).message}`);
        }
      }));
      done = true;
      this.log(`going away: everything saved in ${saved - began} ms, the devices let go of in ${Date.now() - saved} ms`);
    })();
    this.suspending = suspending;
    // Everything saved is waited for, however long. The devices let go of, only so long (0984): the DHT is told this
    // device is leaving, which waits on answers that may not come (10 s and more, read on an iPhone), and a phone's
    // system stops an app that has not said it is done, in the middle of it. Coming back still waits for all of it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([suspending, new Promise<void>((r) => { timer = setTimeout(r, LET_GO_MS); })]);
    clearTimeout(timer);
    if (!saved) await suspending;
    else if (!done && this.away) this.log(`going away: the devices not let go of after ${Date.now() - saved} ms: said to be done all the same`);
  }

  /**
   * The network changed under the device, as its app says (0985): each workspace's devices looked up in a moment
   * (PeerNode.networkChanged), not at the schedule's first wait.
   */
  networkChanged(): void {
    if (this.away) return;
    for (const [, node] of this.nodesToTell()) node.networkChanged();
  }

  /**
   * Every node told as the app goes and comes back: each workspace's, and your settings' store's, which is on the
   * device's one swarm with them (1040) and kept its links, and the swarm awake, where only the workspaces were told.
   */
  private nodesToTell(): [string, PeerNode][] {
    const all: [string, PeerNode | undefined][] = [...[...this.hosts.entries()].map(([id, h]) => [id, h.host.peers?.node] as [string, PeerNode | undefined]), ['your settings', this.you?.host?.host.peers?.node]];
    return all.filter((x): x is [string, PeerNode] => !!x[1]);
  }

  /** Whether the app is away (suspend, and not since back: resume). */
  private away = false;
  /** The last suspend, which coming back waits for: else one that ends after it would leave the devices let go of. */
  private suspending: Promise<void> = Promise.resolve();

  /**
   * Back from the background: listened at its address again first (1083), as its page waits on it (`listens` told
   * whether it is), then each workspace's devices reached again (PeerNode.resume), once a suspend under way is done. A
   * round in the background has no page to answer, and listens for none.
   */
  async resume(o: { round?: boolean; listens?: (ok: boolean) => void } = {}): Promise<void> {
    this.away = false;
    if (!o.round) void this.listening.again().then((ok) => o.listens?.(ok));
    // What was put off for the backups (0984); a round in the background syncs with them itself, and goes away again.
    if (!o.round) for (const h of this.hosts.values()) h.host.backups?.back();
    await this.suspending.catch(() => undefined);
    // Away again meanwhile: left to that suspend.
    if (this.away) return;
    await Promise.all(this.nodesToTell().map(async ([id, node]) => {
      try {
        await node.resume();
      } catch (e) {
        this.log(`[${id}] could not reach its devices again: ${(e as Error).message}`);
      }
    }));
  }

  /**
   * A round in the background (a phone woken by the system to sync, 0327): every workspace's devices reached again, as
   * coming back does, and waited on until each workspace has taken its devices' work and they its (PeerNode.settle),
   * or `within` ms have gone. Going away again is the caller's (suspend), unless the app has come back meanwhile.
   *
   * A workspace that keeps a personal backup syncs with it too (0861), once its devices are in step, or for the round's
   * last `BACKUP_SHARE_MS` where they are not: the backup is where its work is found when the computers are off.
   */
  async round(within: number): Promise<{ workspaces: number; met: number; settled: number; ms: number; metMs: number | null; busyMs: number; backups: number; backedUp: number }> {
    const started = Date.now();
    const deadline = started + within;
    // Those still opening (an app started by the system for the round) too.
    await this.opened();
    await this.resume({ round: true });
    const hosts = [...this.hosts.values()].map((h) => h.host);
    const each = await Promise.all(
      hosts.map(async (host) => {
        const backups = await host.keepsBackups().catch(() => false);
        // The devices first; the backup its share of the round at the end, where there is time to share.
        const cut = backups && within >= 2 * BACKUP_SHARE_MS ? deadline - BACKUP_SHARE_MS : deadline;
        const node = host.peers?.node;
        const s = node ? await node.settle(cut).catch(() => ({ met: 0, settled: false, metMs: null, busyMs: 0 })) : null;
        const b = backups ? await host.backupRound(deadline - Date.now()).catch(() => null) : null;
        return { s, b };
      }),
    );
    const settles = each.flatMap((e) => (e.s ? [e.s] : []));
    const firsts = settles.flatMap((e) => (e.metMs === null ? [] : [e.metMs]));
    return {
      workspaces: settles.length,
      met: settles.reduce((n, e) => n + e.met, 0),
      settled: settles.filter((e) => e.settled).length,
      ms: Date.now() - started,
      // The first device let in, in any workspace; the longest any was busy.
      metMs: firsts.length ? Math.min(...firsts) : null,
      busyMs: Math.max(0, ...settles.map((e) => e.busyMs)),
      // Workspaces that keep a backup here, and those that synced with every one of theirs in the time.
      backups: each.filter((e) => e.b).length,
      backedUp: each.filter((e) => e.b && e.b.synced === e.b.backups).length,
    };
  }

  /** Syncing: the settings (servers to find computers through), else `peers`. */
  private peerOptions(): PeerOptions {
    // A server has no person (0099), whatever this computer keeps.
    const server = this.profile.hasPerson ? {} : { person: null };
    // Where this device can be woken (0400): read by each workspace's peers as they start, whenever that is. And an
    // identity one of them made, there being none (0066): told here as one made from a page is, for your settings (0205).
    // The device's one key (1040), for a workspace new here.
    const oneKey = this.o.deviceKeyFile && !this.profile.isServer ? { deviceKeyFrom: this.o.deviceKeyFile, deviceKeyOut: (workspace: string) => void this.deviceKeyOut(workspace).catch((e: Error) => this.log(`this device's key not noted as out of ${workspace.slice(0, 8)}…: ${e.message}`)) } : {};
    const fromHub = { ...oneKey, wake: () => this.services.wakeAt, personMade: () => void this.person.personChanged().catch((e: Error) => this.log(`your identity: ${e.message}`)), whoseChanged: () => {
      void this.person.carryDevices();
      // Your settings' key too (settingsKeys.ts): a device recovered with nothing takes it with your backup key only once
      // a workspace here, or your store, says whose the computer that sealed it was, and that may come after the store's
      // last change; waited for a minute then, where it was never asked again (CI of 28 December).
      void this.settingsKeys?.sync();
    }, listedChanged: () => {
      this.yoursSoon.changed();
      this.placesSoon.changed();
    } };
    if (!this.o.settings) return { ...this.o.peers, ...server, ...fromHub };
    const s = fromSettings(this.o.settings.current).peers;
    // This device's name, as its person gave it (0332): every workspace takes it as it opens.
    const named = this.o.settings.current.deviceName;
    return { ...this.o.peers, ...(s.bootstrap ? { bootstrap: s.bootstrap } : {}), ...(s.relays ? { relays: s.relays } : {}), ...(named ? { deviceName: named } : {}), ...server, ...fromHub };
  }

  /** Where the workspaces this device's one key is out of are noted (deviceKeyFrom). */
  private get deviceKeyOutFile(): string | null {
    return this.o.deviceKeyFile && !this.profile.isServer ? this.o.deviceKeyFile.replace(/\.json$/, '') + '-out.json' : null;
  }

  /** The folders on this hub's list, read from its file before the list itself is (start): none where it is not there or not read. */
  private async listedFolders(): Promise<string[]> {
    try {
      const v = JSON.parse((await readIfThere(this.registry)) ?? '[]') as unknown;
      return Array.isArray(v) ? v.flatMap((e) => (typeof (e as { dir?: unknown })?.dir === 'string' ? [(e as { dir: string }).dir] : [])) : [];
    } catch {
      return [];
    }
  }

  private async deviceKeyOutOf(): Promise<string[]> {
    const file = this.deviceKeyOutFile;
    if (!file) return [];
    const text = await readIfThere(file);
    if (text === null) return [];
    try {
      const v = JSON.parse(text) as unknown;
      return Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : [];
    } catch {
      // Damaged: read as naming none, so nothing joined or copied here fails for it; a workspace this device's key was
      // removed from is found again as its join is turned away (hub-joins.ts), and noted anew.
      return [];
    }
  }

  /**
   * Where the device's one key is taken from for a workspace joined or copied here (1040, HubOptions.deviceKeyFile);
   * none for a workspace that key was removed from, which the device joins again under a key of the workspace's own,
   * as a removed copy joined again ever did (0730): the others turn the key removed away.
   */
  private async deviceKeyFrom(workspace: string): Promise<string | undefined> {
    const file = this.o.deviceKeyFile;
    if (!file || this.profile.isServer || (await this.deviceKeyOutOf()).includes(workspace)) return undefined;
    return file;
  }

  /** The device's one key was turned away from a workspace as removed: noted, so it joins under a key of the workspace's own. */
  private async deviceKeyOut(workspace: string): Promise<void> {
    const file = this.deviceKeyOutFile;
    if (!file) return;
    const out = await this.deviceKeyOutOf();
    if (!out.includes(workspace)) await writeAtomic(file, JSON.stringify([...out, workspace]), { mode: 0o600 });
  }

  /** What this hub's device is called in a workspace it joins or copies: as its person named it, else as a server device is (0170). */
  private joinName(): string | undefined {
    return this.o.settings?.current.deviceName ?? this.o.deviceName;
  }

  /** What the workspaces here take on the disk (0742), for Settings › Host. */
  /** Histories here whose folder is gone, for Settings › Host (1066): listed, and each put back as a folder (1068) or put away as its owner asks. */
  readonly leftHistories = new LeftHistories({
    repositories: () => this.repositories,
    entries: () => this.table.entries(),
    putAway: (dir) => this.serial(() => putAway(dir, { trash: this.platform.get('trash'), kept: keptFolderOf(this.registry), log: (m) => this.log(m) })),
    root: () => this.root,
    open: (dir) => this.places.openPutBack(dir),
    log: (m) => this.log(m),
  });
  /** Workspaces deleted here and kept a while (0545), each put back as its owner asks (1131). */
  readonly keptWorkspaces = new KeptWorkspaces({
    kept: () => keptFolderOf(this.registry),
    entries: () => this.table.entries(),
    root: () => this.root,
    open: (dir) => this.places.openPutBack(dir),
    log: (m) => this.log(m),
  });
  readonly diskReader = new DiskUseReader({ deleted: () => this.keptWorkspaces.list(), left: () => (this.profile.keepsHistoryApart ? this.leftHistories.list() : Promise.resolve([])), root: () => this.root, entries: () => this.table.entries(), removed: (id) => this.removed(id), kept: () => keptFolderOf(this.registry), tools: () => [...toolFolders(this.o.settings?.current.dataDir ?? this.o.settings?.defaultDataDir), computerCacheDir()] });

  /** Every workspace's host options: `hosts`, with the settings applied where there are any. */
  private hostOptions(): Omit<HostOptions, 'dir' | 'token'> {
    // The git program beside libgit2 or not, as this hub's person set it (0283), for each repository it opens (0479).
    const program = this.o.settings ? { gitProgram: this.o.settings.current.gitProgram } : {};
    const base = { ...this.o.hosts, keys: this.keys, ...program, budget: this.budget, memory: this.memory, away: () => this.away, device: this.deviceState, pastVersions: this.device.pastVersionsSetting, deviceFeatureOn: (id: string) => this.device.deviceFeatureOn(id), formatOptions: (type: string) => this.device.optionsOf(type), ...(this.renderPage ? { webAssembly: this.renderPage } : {}), ...(this.opaque ? { opaque: this.opaque } : {}) };
    if (!this.o.settings) return { ...base, run: base.run ? this.withOptions({ engines: [], ...base.run }) : undefined };
    const s = fromSettings(this.o.settings.current, { run: base.run, timings: base.timings, engines: this.components.loaded?.engines, environments: this.components.loaded?.environments });
    return { ...base, run: this.withOptions(s.run), timings: s.timings };
  }

  /** The device's components' options given where it started (1000 M1), typed by their manifests as the hub starts. */
  private optionsGiven: Record<string, FeatureSettings> = {};

  /**
   * What runs code given its components' options (1000 M1): each engine and environment, by its id, those of the
   * component it is from, as its owner set them (the settings, where the hub keeps them) and as given where it started.
   */
  private withOptions(run: RunOptions): RunOptions {
    const owners = this.components.loaded?.owners;
    if (!owners) return run;
    const options = runOptionsOf({ owners, schemaOf: (id) => this.device.optionsSchemaOf(id), kept: this.o.settings?.current.componentOptions ?? this.o.keptComponentOptions?.(), given: this.optionsGiven, base: run.options });
    return Object.keys(options).length ? { ...run, options } : run;
  }

  /** A person added to a device (0402): their new workspaces go in a folder by their name, now that it is known. */
  private rootFollowsPerson(): void {
    if (!this.profile.oneFolder && typeof this.o.defaultRoot === 'function') {
      const root = this.rootFor();
      if (root !== this.rootDir) {
        this.rootDir = root;
        this.log(`new workspaces now go in ${root}`);
      }
    }
  }

  /** Where the hub keeps which workspace a page showed last, beside its list. */
  private get shownFile(): string {
    return join(dirname(this.registry), '.kuraa-shown-workspace');
  }
  /** Whether the first workspace's opening has been said in the start's timeline (0981). */
  private firstOpenSaid = false;
  /** The workspace a page showed last (its file list asked for), as written in shownFile. */
  private shownLast: string | null = null;

  private async readShown(): Promise<string | null> {
    // eslint-disable-next-line kuraa/read-not-absent -- only the order of opening
    this.shownLast = await readFile(this.shownFile, 'utf8').then((t) => t.trim() || null, () => null);
    return this.shownLast;
  }

  /**
   * A page's own workspace, its file list asked for: given its turn to open now if it is still waiting for it (0917),
   * and kept, to be opened first the next time (openShownFirst).
   */
  private noteShown(id: string): void {
    this.screen.pageSeen();
    this.turns?.now(id);
    if (id === this.shownLast || this.profile.headless) return;
    this.shownLast = id;
    void writeAtomic(this.shownFile, `${id}\n`).catch((e: Error) => this.log(`which workspace was shown could not be kept: ${e.message}`));
  }

  /** The turns of the workspaces opening as the hub started (openShownFirst), till each has had its own. */
  private turns: OpeningTurns | null = null;
  /** A page's first screen, answered before the start's other work (0986). */
  private readonly screen = firstScreen({ graceMs: NO_PAGE_MS, capMs: FIRST_SCREEN_MS });

  /**
   * Every workspace on the list opened as the hub starts: the one a page showed last first, the others once it has
   * opened (or SHOWN_FIRST_MS have gone, a slow one keeping none long) and a page's first screen is answered (0986,
   * FIRST_SCREEN_MS at most), and one a page asks to show meanwhile at once (noteShown, 0917). All at once they share the process's one thread (a phone's, slow), each slower than alone, and
   * the page waits for its own. Each is opening from now (openingWait).
   */
  private openShownFirst(shown: string | null): void {
    const entries = this.table.entries();
    const first = shown ? this.table.get(shown) : undefined;
    const order = first ? [first, ...entries.filter((e) => e !== first)] : [];
    const turns = (this.turns = openingTurns(order.map((e) => e.id), (id) => this.table.waitFor(id) ?? Promise.resolve(), SHOWN_FIRST_MS, () => this.screen.waited()));
    for (const e of first ? order : entries) void this.open(e, false, undefined, turns.turn(e.id));
  }

  /**
   * Start a workspace's host. A workspace that cannot open is listed with why.
   * `joined`: the node that just joined it, still connected, for its host to go on with. `after`: what it waits for
   * first (its turn, as the hub starts: openShownFirst).
   */
  private open(e: Entry, init = false, joined?: PeerNode, after?: Promise<void>): Promise<void> {
    return this.table.openingUntil(e.id, Promise.all([
      this.openNow(e, init, joined, after),
      // Whether a cloud service keeps its folder: known by the time it has opened.
      cloudService(e.dir).then((s) => this.table.noteCloud(e.id, s)),
    ]).then(() => undefined));
  }

  private async openNow(e: Entry, init: boolean, joinedNode?: PeerNode, after?: Promise<void>): Promise<void> {
    let joined = joinedNode;
    // Its steps timed, in the hub (slowSteps.ts); its host times its own.
    const steps = stepTimer('the hub opening it', (m) => this.log(`[${e.id}] ${m}`));
    try {
      steps.begin('waiting for the workspace shown to open');
      await after;
      steps.begin('claiming its folder');
      // No host started once the hub closes (0613 M7): close() closes those it has, and none after; a joined node let go of.
      if (this.closing) throw new Error(CLOSING);
      if (this.newerData) throw this.newerData;
      if (!init && !isThereFollowing(e.dir) && !(await this.places.foundByBookmark(e)) && !(await this.places.foundByName(e))) throw new Error(`${GONE}: ${e.dir}`);
      steps.begin('finding its history');
      if (!init) await this.places.repositoryChecked(e);
      // Its folder called by its name (0847), before anything opens in it: a node that has just joined it, open in it,
      // let go of first (its host connects anew).
      steps.begin('calling its folder by its name');
      if (!init && (await this.places.followName(e, joined ? () => joined!.close() : undefined))) joined = undefined;
      await this.places.claimFolder(e.dir);
      // A server's settings for the folder (0099: its git's), before its host starts.
      steps.begin('readying its folder for a server');
      await this.o.server?.prepare(e.dir);
      steps.begin('reading whether it syncs');
      // Made with its sealed work on refs of its own (0868): its peers found it so, whenever syncing starts.
      // Unsealed unless made sealed (0914: sealing is a choice, experimental): its start says so. Read only as it is
      // founded; and no workspace here is sealed by the carry (0778) any more, its owner's Seal… alone.
      const chosen = e.sealedRefs ? { sealedRefs: true } : { unsealed: true };
      const peerOptions = { ...this.peerOptions(), ...chosen };
      const peers = joined ? { ...peerOptions, node: joined } : (await shared(e.dir)) ? peerOptions : undefined;
      steps.begin('starting its host');
      const hostOptions = this.hostOptions();
      const h = await startHost({
        ...hostOptions, dir: e.dir, init, label: e.name,
        ...(hostOptions.invites ? { invites: { ...hostOptions.invites, peers: { ...hostOptions.invites.peers, ...chosen } } } : {}),
        // What the person may want to hear of while Kuraa is not in front (0391, 0628), of this workspace.
        // What its parts raise, kept in the device's list as this workspace's (1113).
        notifications: this.services.notificationsOf(e.id),
        // A server's (0099): nothing edits its folders.
        ...(this.profile.watchesFiles ? {} : { watchFiles: false }),
        // A server's (0099): an access code of its own, told to no one (nothing is passed to it: headless).
        token: this.profile.headless ? undefined : this.token, requests: this.gate,
        // Handed what is asked of it by the hub, in this process: on no port of its own (0497).
        listens: false, peers, log: (m) => this.log(`[${e.id}] ${m}`),
        // What is read from disk answered as it starts to sync (hub-pass's EARLY): a page draws it before then. Not a
        // server's, whose answers wait for the workspace's policy (who may read what).
        ...(!this.profile.answersEarly ? {} : { answersEarly: (host: Host) => void (this.closing ? undefined : this.table.answersEarly(e.id, host)) }),
        // The start's look for what changed outside the app, once a page's first screen is answered, one workspace's at
        // a time (0986). Not a server's: no page is its.
        ...(this.profile.headless ? {} : { afterFirstScreen: (work: () => Promise<void>) => this.screen.after(work), pageStarted: () => this.screen.answered() }),
        // The list says what the workspace calls itself (0061), and keeps it for when it is not open.
        onName: (name) => this.named(e, name),
        // Files read by another type than they were (0888, 1154): taken as it opens, so opened again.
        onReads: () => void this.places.reopen(e.id).catch((err: Error) => this.log(`[${e.id}] it could not be opened again, for its files to be read as it now says: ${err.message}`)),
        // People may invite others to a hub's workspaces from the app (every member has the same say, 0038);
        // the first invitation turns syncing on, for good (the workspace is shared from then on).
        invites: { peers: peerOptions },
        // The owner's own features: only while the hub listens on this computer alone (0047).
        // A server has no identity to manage (0099).
        managePerson: this.profile.managesPerson,
        // Opened in their apps only where a program starts (0321: not a phone's, whose page downloads them).
        opensFiles: this.profile.managesPerson && programsHere(),
        // Backups: the owner's, with their git sign-in; a server device's person's, with tokens they give it (0382). Kept in your
        // settings (0422), so none where this hub keeps none of yours (a server's own).
        manageOnline: this.profile.managesPerson || !!this.o.deviceBackups,
        ...(this.o.deviceBackups ? { deviceBackups: this.o.deviceBackups } : {}),
        // Only while the store is open: before (no identity yet, or opening), none may be added (canManage says so).
        yourBackups: () => (this.you?.host ? this.you : null),
        yourDismissed: () => (this.you?.host ? this.you : null),
        // The export styles of the person's other workspaces here (0471, step 4): never a server's, whose are other people's.
        // The person's workspaces here, for the parts for them (0629: `kuraa.workspaces`), and the device's own services
        // for the host's side (the system's search): the same.
        ...(this.profile.managesPerson ? {
          otherStyles: otherStylesOver(this.here, e.id, { host: () => this.you?.host?.host ?? null, kept: () => this.you?.told() }),
          workspacesHere: this.here,
          devicePlatform: (name: string, feature: string, o?: { takeOut?: boolean }) => this.services.devicePlatform(name, feature, o),
        } : {}),
        // The system's Trash, for what deletes held once let go of (0809).
        trash: () => this.platform.get('trash') ?? null,
        // A server device's person's devices, paired in it (0385).
        ...(this.o.deviceCredentials ? { deviceCredentials: this.o.deviceCredentials } : {}),
        // A server device's person's credentials on their computers, by name (0539): said not here, none opened.
        ...(this.profile.isServerDevice ? { serverDeviceSees: async () => (await this.you?.seen()) ?? null } : {}),
        // Your identity's acts in every workspace here and your settings' store (0613 2G).
        person: this.person.personScope,
        // Never a server device's (0384): it has no key for what is sealed, and the server's own must never open it.
        // Shared only where your settings are kept, not read (0582): sealing one in changes them.
        youCredentials: () => (this.profile.isServerDevice || !this.you?.host ? null : this.you),
        // The key to seal them with (0660): the one your store says, never one of this computer's own while it waits.
        youSealKey: async () => (await this.settingsKeys?.sealKeyNow()) ?? null,
        // Your settings, for the features' parts for you (0417 §4).
        // With what the server keeping your identity sets for you laid over them (0699).
        yourSettings: () => this.yoursSet(),
        // What you switched for yourself, with this workspace's exceptions (1000 R7): where this hub keeps your settings,
        // it serving you alone (a computer's, a phone's, a server device's); not a server's own, which serves many.
        ...(this.o.you ? { personChoices: () => this.yourChoices(e.id) } : {}),
        settingsHeld: () => this.you?.held.list() ?? [],
        // Renamed from a workspace's Devices: the device, in all of them (0332), where the hub keeps settings.
        ...(this.o.settings && this.profile.managesPerson ? { renameDevice: (name: string) => this.device.setDeviceName(name) } : {}),
      });
      steps.done();
      // What your other computers share (0206), taken in as the workspace opens.
      void takeShared(h.host).catch((err: Error) => this.log(`your shared credentials: ${err.message}`));
      // Those still in their files moved into the system's key store (0391, step 4), as the workspace opens.
      if (this.profile.managesPerson && this.platform.has('keyStore')) void readEveryKept(h.host).catch((err: Error) => this.log(`[${e.id}] credentials: ${err.message}`));
      // Told as open (0629): the comments on its imports sent back from now on (across.ts), parts for you told. What was
      // said of it not opening forgotten.
      this.table.opened(e.id, h);
      // What changed of yours as it opened, which only the workspaces open then were told: read again.
      this.yoursChanged(h.host);
      // Where this device can be woken (0400), told in its hellos (peers made by joining took no peer options).
      if (this.services.wakeAt) h.host.peers?.node.sayWake(this.services.wakeAt);
      void this.places.notePlace(e);
      // Said, for whoever watches its output: which workspace is open, and whether it syncs with other devices.
      this.log(`[${e.id}] open: ${e.name}${h.host.peers ? ', syncing with its devices' : ''}`);
      // The first to open as the app starts (0741: the one shown), in its start's timeline (0981).
      if (!this.firstOpenSaid) {
        this.firstOpenSaid = true;
        const first = startLine('the first workspace open');
        if (first) this.log(`[${e.id}] ${first}`);
      }
      // Its meeting place (0828), where it syncs: waited at from now.
      if (h.host.peers) void this.meeting?.refresh().catch((err: Error) => this.log(`meeting places: ${err.message}`));
      // Listed for your other computers (0376), as it opens here; one made before then syncing first (0588). And its
      // forks here, or what it is a fork of, told of each other (1070).
      void this.syncMadeBefore(e, h.host).then(() => {
        void this.yours?.note();
        if (this.profile.hasPerson) {
          this.forks.begin();
          void this.forks.tell();
        }
      });
    } catch (err) {
      steps.done();
      // Written by a newer Kuraa (0644): said so in the list, and the app looks for its update at once.
      this.table.failed(e.id, (err as Error).message, isNewerData(err), err instanceof TakenElsewhere && err.takeBack);
      if (isNewerData(err)) heardNewerData();
      // Its host never took the joined node: let it go (the next start connects anew).
      await joined?.close();
      this.log(`[${e.id}] could not open: ${(err as Error).message}`);
    }
  }

  /**
   * A workspace as told to whoever asks: its folder only to the owner. On a hub open to the network, or a server device's, the
   * others who reach it are told nothing of this computer's folders (its user's name, where they keep things).
   */
  private shown(w: HubWorkspace): ShownWorkspace {
    if (this.owner) return this.inFilesApp(w);
    const { path, takeBack, ...rest } = w;
    void path;
    void takeBack; // the owner's to do
    // Nor in why one could not open: its kind alone (errorKindOf), the text naming the folder kept for the owner.
    return rest.error === undefined ? rest : { ...rest, error: errorKindOf(rest.error, !!rest.newer) };
  }

  /** A workspace's folder said as the device's files app shows it, where it is in the folder that app names (filesShows). */
  private inFilesApp(w: HubWorkspace): HubWorkspace {
    const f = this.o.filesShows;
    const rel = f ? relative(f.dir, w.path) : '..';
    if (!f || rel.startsWith('..') || isAbsolute(rel)) return w;
    return { ...w, shownAt: [f.as, ...rel.split(sep).filter(Boolean)].join(' › ') };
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
      trash: this.hasTrash,
      // Joins cut short and gone on with (1040), and those given up: the owner's, as the links are.
      ...(this.owner && this.joining.again.size ? { joining: [...this.joining.again.values()] } : {}),
      ...(this.owner && this.joining.gaveUp.length ? { gaveUp: this.joining.gaveUp.map(({ at: _, ...g }) => g) } : {}),
    };
  }

  list(): HubWorkspace[] {
    // Copies under way (0170: a server device's, from its server): listed as opening, so the app asks again until they are here.
    const copying = [...this.joining.copying.values()].filter((c) => !this.table.get(c.id)).map((c) => ({ id: c.id, name: c.name, path: c.dir, peers: true, opening: true, workspace: c.workspace, ...(c.status ? { copy: c.status } : {}) }));
    return [...this.table.rows(), ...copying];
  }

  /**
   * Each workspace's own id, where it syncs (0394), by its id on the list: made again each time the list is asked for,
   * an open one's as its devices have it, the repository's settings read only for one not open, or not syncing (0613 2H).
   */
  private async readOwnIds(): Promise<void> {
    await Promise.all(this.table.entries().map(async (e) => {
      this.table.noteOwnId(e.id, await this.nodes.ownId(e));
    }));
  }


  /** Opening, at start or as it is copied here: a request for it waits for it (pass, upgrade). */
  private openingWait(id: string): Promise<void> | undefined {
    return this.table.waitFor(id) ?? this.joining.copying.get(id)?.done;
  }

  private freeId(name: string): string {
    const base = slugOf(name);
    let id = base;
    for (let i = 2; this.table.get(id) || this.joining.reserved.has(id) || isThereFollowing(join(this.root, id)); i++) id = `${base}-${i}`;
    return id;
  }

  /**
   * A workspace put on the list, the list saved, and its host's opening begun, in the list's turn (0831 R10d): the
   * opening runs on after the turn, what is asked of the workspace meanwhile waiting for it (openingWait, whenOpen), so
   * that a slow one (a folder a cloud storage service keeps) holds no other change of the list, nor the settings.
   */
  private async add(e: Entry, joined?: PeerNode): Promise<void> {
    this.notClosing();
    await this.table.add(e);
    this.log(`added workspace ${e.name} (${e.dir})`);
    void this.open(e, false, joined);
  }

  /** What an open workspace keeps to of your settings, read again: as they change, and once it has opened. */
  private yoursChanged(host: KeptHost['host']): void {
    // Your backups are kept there (0422): each workspace reads its own.
    host.backups?.youChanged();
    // What you switched for yourself (1000 R7): each workspace's features opened or closed to match, and your parts.
    void host.personChoicesChanged().catch((e: Error) => host.log(`what you switched for yourself: ${e.message}`));
  }

  /**
   * A workspace's row once it has opened (or could not), waited for outside the list's turn (0831 R10d); refused where it
   * was taken off the list meanwhile.
   */
  private async whenOpen(id: string): Promise<HubWorkspace> {
    const row = (await this.table.settled(id)) ? this.list().find((w) => w.id === id) : undefined;
    if (!row) throw new HttpError(409, 'That workspace was taken off the list as it opened');
    return row;
  }

  /** The workspace says it is called `name` now (0061): the list follows, and keeps it. */
  private named(e: Entry, name: string): void {
    if (e.name === name) return;
    e.name = name;
    if (!this.table.holds(e)) return;
    void this.table.save().catch((err: Error) => this.log(`could not save the list of workspaces: ${err.message}`));
    void this.here.tell({ kind: 'renamed', workspace: e.id, name });
    this.yoursSoon.changed();
    // Its folder called by its new name (0847): closed and opened again for it, where it follows its name.
    if (this.places.folderForName(e, name)) void this.places.reopenForName(e.id).catch((err: Error) => this.log(`[${e.id}] its folder could not follow its name: ${err.message}`));
  }

  /** Whether a folder is one a workspace being joined or copied here is made in, not on the list yet (0847). */
  private folderBeingMade(dir: string): boolean {
    const at = resolve(dir);
    return [...this.joining.reserved].some((id) => resolve(join(this.root, id)) === at) || [...this.joining.copying.values()].some((c) => resolve(c.dir) === at);
  }

  /**
   * A new workspace: a new folder in the hub's folder, made a git repository, named by whoever makes it (0061). Handed
   * to `servers` of yours (0442), and backed up to a repository made for it by each of `backups` (0466, `backupOffers`).
   */
  async create(name: string, servers: readonly string[] = [], backups: readonly string[] = [], progress?: string, o: { sealed?: boolean } = {}): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    // Each step said as it begins (joinStatus), so the app can say what it is waiting on: a server, or a site.
    const tell = (step: JoinStatus['step'], from?: string) => {
      if (progress) this.joining.joins.set(progress, { step, slowNetwork: false, ...(from ? { from } : {}) });
    };
    try {
      tell('making');
      return await this.createSaying(name, servers, backups, tell, o);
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
    await Promise.all(this.table.entries().map((e) => {
      const h = this.hosts.get(e.id)?.host;
      return h ? this.syncMadeBefore(e, h) : undefined;
    }));
  }

  private async syncMadeBefore(e: Entry, host: Host): Promise<void> {
    if (host.peers || !this.yours || !this.you?.host || this.profile.isServer || this.profile.isServerDevice) return;
    if (dirname(resolve(e.dir)) !== resolve(this.root)) return;
    try {
      await host.peersForInvites();
      this.log(`[${e.id}] made before your workspaces were listed for your other computers: syncing now, so they can copy it`);
    } catch (err) {
      this.log(`[${e.id}] could not turn syncing on for your other computers: ${(err as Error).message}`);
    }
  }

  private async createSaying(name: string, servers: readonly string[], backups: readonly string[], tell: (step: JoinStatus['step'], from?: string) => void, o: { sealed?: boolean } = {}): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    const made = await this.createNow(name, o);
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
        await this.giving.giveToServer(key, made.id);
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
    if (!this.owner || !this.profile.mayCreate || !this.yours) return [];
    return backupOffers(await this.backupMakersHere(), (site) => this.backupToken(site));
  }

  private async backupMakersHere() {
    return backupMakers(this.o.hosts?.features, this.o.hosts?.manifests, await this.yourChoices(null));
  }

  /** Where a site's token is added (1000 K9): the label of the git site here that keeps tokens by site. */
  private tokensAt(): string | null {
    return tokensAtOf(this.o.hosts?.features, this.o.hosts?.manifests);
  }

  /** The token kept for a site (`github.com`), here or among those your computers share (0440). */
  private backupToken(site: string): Promise<{ username: string; password: string } | null> {
    return backupSignIn(this.personFile, this.you ?? null, `https://${site.replace(/_(\d+)$/, ':$1')}/`);
  }

  /** Your servers and what is given to them (hub-servers.ts): the routes'. */
  readonly giving: HubServers;

  /** What you switched for yourself, no workspace's exceptions, as last read (yourChoices): what a part for you runs by. */
  private choices: PersonChoices | null = null;

  /**
   * What you switched for yourself (0657: your default, a workspace's exceptions and this device's) and what the server
   * keeping your identity sets for you (0699), as feature-kit's
   * `onForYou` reads them (1000 R7): with a workspace's exceptions, by the key your settings name it by (its own id where
   * it syncs, else its id on this hub's list); none for `null`. The defaults alone where your settings are not open.
   */
  async yourChoices(workspace: string | null): Promise<PersonChoices> {
    const yours = this.you ? ((await this.you.read().catch(() => null)) ?? null) : null;
    const server = (await this.servers?.setForYou().catch(() => null))?.sets.components;
    const key = workspace === null ? null : (this.table.ownIdOf(workspace) ?? workspace);
    const exceptions = key === null ? undefined : yours?.personFeaturesIn?.[key];
    // This device's own (0657), kept with its settings.
    const here = this.device.personHere();
    this.choices = { person: yours?.personFeatures ?? {}, ...(here && Object.keys(here).length ? { here } : {}), ...(server ? { server } : {}) };
    return { ...this.choices, ...(exceptions ? { workspace: exceptions } : {}) };
  }

  /** Your settings, with what the server keeping your identity sets for you laid over them (0699); null where not kept here. */
  private async yoursSet(): Promise<YouSettings | null> {
    const yours = this.you ? ((await this.you.read()) ?? null) : null;
    return yours && withServerSets(yours, (await this.servers?.setForYou().catch(() => null))?.sets);
  }

  private createNow(name: string, o: { sealed?: boolean } = {}): Promise<HubWorkspace> {
    // A server holds what people share with it, and founds nothing (0099: no person to be its owner).
    if (this.profile.isServer) return Promise.reject(new HttpError(403, 'A server can’t make workspaces. It keeps those shared with it.'));
    // A server device (0170): a workspace made here would be on the server alone, held by no device of its own.
    if (!this.profile.mayCreate) return Promise.reject(new HttpError(403, 'Make new workspaces in Kuraa on your own computer.'));
    return this.serial(async () => {
      this.mayAdd();
      let label: string;
      try {
        label = cleanName(name);
      } catch (e) {
        throw new HttpError(400, (e as Error).message, e);
      }
      const id = this.freeId(label);
      const dir = join(this.root, id);
      await mkdir(dir, { recursive: true });
      await initWorkspace(dir, label);
      await this.places.repositoryBeside(dir);
      // Unsealed unless asked for sealed (0914); a sealed one on sealed refs (0868), never pack logs.
      await this.add({ id, name: label, dir, added: new Date().toISOString(), ...(o.sealed ? { sealedRefs: true as const } : {}) });
      return id;
    }).then((id) => this.whenOpen(id));
  }

  /** Its workspaces' folders and their histories (hub-folders.ts): the routes' and the app's (a folder added as it is). */
  readonly places: HubFolders;

  /** Joining and copying (hub-joins.ts): the routes', a server's and a server device's (a workspace copied from a device of it). */
  readonly joining: HubJoins;

  /** What the workspaces here say of themselves, asked across them (hub-nodes.ts): the routes', the app's and a server's (HubQueries). */
  readonly nodes = new HubNodes({ entries: () => this.table.entries(), removed: (id) => this.removed(id), hosts: this.hosts, opened: () => this.opened(), log: (m) => this.log(m) });

  /** The forks of the workspaces here (hub-forks.ts): each told of those the others know, and what one knows. */
  readonly forks = new HubForks({ entry: (id) => this.table.get(id), hosts: this.hosts, nodes: this.nodes, deleted: async () => (await this.yours?.deletedIds()) ?? new Set(), log: (m) => this.log(m) });

  /**
   * Its devices at their workspaces' meeting places (0828: hub-meeting.ts), for someone in one with only their recovery
   * key and a link. Not a server's: it answers at its own meeting point (its meeting.ts), with meetingPlaces and meetingFor.
   */
  private readonly meeting: HubMeeting | null;

  /** The hub's settings as Preferences shows and keeps them (hub-settings.ts): the routes'. */
  readonly preferences: HubSettings;

  /** Close every workspace (each writes and commits first) and open them again with the options as they now are. */
  private async reconfigure(): Promise<void> {
    await this.opened();
    const reopened = this.reopening(this.table.entries().map((e) => e.id));
    try {
      const running = this.table.takeHosts();
      await Promise.all(running.map(([id, h]) => h.close().catch((e: Error) => this.log(`[${id}] stopping failed: ${e.message}`))));
      if (!this.profile.oneFolder) {
        const root = this.rootFor();
        if (root !== this.rootDir) {
          await mkdir(root, { recursive: true });
          this.rootDir = root;
          this.log(`new workspaces now go in ${root}`);
        }
      }
      await Promise.all(this.table.entries().map((e) => this.open(e).finally(() => reopened.one(e.id))));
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
    const waits = new Map<string, () => void>();
    for (const id of ids) {
      let done!: () => void;
      void this.table.openingUntil(id, new Promise<void>((r) => (done = r)));
      waits.set(id, done);
    }
    const one = (id: string) => {
      const done = waits.get(id);
      if (!done) return;
      waits.delete(id);
      // Its new opening (open) has taken its place, and is over by now; or, never opened, it is no longer opening.
      done();
    };
    return { one, all: () => [...waits.keys()].forEach(one) };
  }

  /**
   * Take a workspace off the list and close it. Its folder stays as it is. Opening, its opening waited for outside the
   * list's turn (0831 R10d).
   */
  remove(id: string, o: { putAway?: boolean; asked?: boolean } = {}): Promise<PutAway | null> {
    return this.table.inTurnOnceOpen(this.serial, id, () => this.removeNow(id, o));
  }

  /**
   * remove, in the hub's turn, the workspace not opening (inTurnOnceOpen). `putAway` (0545): its folder too, once its
   * host has closed (its edits written and committed): to the system's Trash, else kept by the hub for thirty days;
   * where it went said back.
   */
  private async removeNow(id: string, o: { putAway?: boolean; asked?: boolean } = {}): Promise<PutAway | null> {
    {
      this.mayAdd();
      const e = this.table.get(id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      // Your other computers told it is no longer here (0376): the workspace's id and this device's key in it.
      const node = this.hosts.get(id)?.host.peers?.node;
      const was = { workspace: await this.nodes.ownId(e).catch(() => null), key: node?.myKey ?? null };
      // Where this device confirms the changes to who is in (1013) and another of its owner's could, not while no
      // device is connected to hear that it stops (the audit of 24 December): the word would go with the workspace,
      // and the others wait for good. Only where a person asked: what the app removes by itself goes on.
      if (o.asked && node && !node.anyConnected) {
        // Nor where it gave the confirming up and no other device has gone on since: that word too may have been heard by none.
        const s = await node.checkpointing.settling().catch(() => null);
        if (s?.canMove || s?.stoodDown) throw new HttpError(409, NOT_WHILE_ALONE);
      }
      // Where this device is the writer of the policy's order (1013), it passes the writing on to its owner's one
      // other device, or with several says its term is over, and the owner chooses one: they would else wait for a
      // device that no longer has the workspace.
      await node?.checkpointing.moveOff().catch((err: Error) => this.log(`removing ${id}: the writer's term not ended: ${err.message}`));
      await this.table.closeHost(id);
      // Everything known of it forgotten, and the list saved.
      await this.table.drop(id);
      if (was.workspace) void this.yours?.removed(was.workspace, was.key);
      // Told (0629): what was sent back from its imports goes with it (0613 L22), its documents no longer found by the
      // system's search.
      void this.here.tell({ kind: 'removed', workspace: id });
      // Its folder gone (deleted, or moved where it was not found): its history beside it, the last of it here, put
      // away as a folder is (the Trash, else kept thirty days), never left in .kuraa/repositories for no one (0700).
      if (!isThereFollowing(e.dir) && e.repository && isThereFollowing(e.repository)) {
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

  /** Whether the device's app gives the hub the system's Trash (0545): else a folder put away is kept thirty days. */
  get hasTrash(): boolean {
    return !!this.platform.get('trash');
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
    await this.table.waitFor(id);
    const why = await this.whyNotDelete(id);
    if (why) return why;
    return this.hosts.get(id)?.host.peers && !this.yours ? 'Your other computers could not be told. Remove it on each of them instead.' : null;
  }

  /**
   * Delete a workspace (0545): you its owner, alone in it, no server holding it (whyNotDelete). Your other computers
   * told (your store's entry says so), who put their copies away as they hear; this one's put away now. Where it went said back.
   */
  async deleteWorkspace(id: string): Promise<PutAway | null> {
    await this.opened();
    return this.table.inTurnOnceOpen(this.serial, id, async () => {
      this.mayOwn();
      this.mayAdd();
      const why = await this.whyNotDelete(id);
      if (why) throw new HttpError(409, why);
      const node = this.hosts.get(id)?.host.peers?.node;
      // Said first: a computer of yours that hears of it later puts its copy away then.
      if (node) {
        // Only read here (0582: pnpm dev) is as not kept: the list is the keeper's to change.
        if (!this.yours || this.you?.readOnly) throw new HttpError(409, 'Your other computers could not be told. Remove it on each of them instead.');
        await this.yours.deleted(node.ws.id);
      }
      const went = await this.removeNow(id, { putAway: true });
      this.log(`deleted workspace ${id}`);
      return went;
    });
  }

  /**
   * A copy here gone on in the fork `to` of the workspace `from` (1069): the fork backed up as the one left was (1077),
   * or its person asked where; and this device (`device`) taken off the one on your list, where your other computers
   * would look for it. The backups of `from` stay as they are: a computer of yours may hold it still.
   */
  private async movedTo(from: string, to: string, device: string): Promise<void> {
    // Finished as Kuraa starts, your settings may be opening still: without them, whether it was backed up is not known.
    for (const end = Date.now() + 10_000; this.you && !this.you.readable && Date.now() < end;) await new Promise((r) => setTimeout(r, 200));
    await this.backedUpToo(from, to, await this.nodes.heldWorkspace(to));
    await this.yours?.removed(from, device);
  }

  /** A copy on the list (`id`), made or joined beside the workspace of `from`: backed up as that one is (1077), or its person asked where. */
  private async copyBackedUp(from: Entry, id: string): Promise<void> {
    try {
      const [was, host, e] = [await this.nodes.ownId(from), this.hosts.get(id)?.host, this.table.get(id)];
      if (!was || !host || !e || !(await this.you?.backups())?.some((b) => b.workspace === was)) return;
      // Its backups are kept by its own ID, which a duplicate has once it syncs.
      await host.peersForInvites();
      const own = await this.nodes.ownId(e);
      if (own && own !== was) await this.backedUpToo(was, own, e);
    } catch (e) {
      this.log(`[${id}] not backed up as ${from.name} is: ${(e as Error).message}. Add a backup in Settings`);
    }
  }

  /** The workspace `to`, held at `at`, backed up as `from` is, which it came of (copyBackups.ts). Never a reason for either to fail. */
  private async backedUpToo(from: string, to: string, at: Entry | null): Promise<void> {
    const { you } = this;
    if (!you?.host || !at) return;
    try {
      const makers = this.profile.managesPerson && this.budget.budget().online ? await this.backupMakersHere() : null;
      const wanted = await backUpCopy({
        store: you, from, to, log: (m) => this.log(`[${at.id}] ${m}`),
        make: makers && ((b) => makeBackup({ makers, key: `${b.kind}@${b.made.site}`, name: at.name, signIn: (site) => this.backupToken(site), log: (m) => this.log(`[${at.id}] ${m}`), signal: AbortSignal.timeout(MAKE_MS) })),
      });
      if (!wanted) return;
      await askForBackup(repositoryAt(at.dir), wanted);
      this.hosts.get(at.id)?.host.linkChanged('backups');
    } catch (e) {
      this.log(`[${at.id}] not backed up as the workspace it came of is: ${(e as Error).message}. Add a backup in Settings`);
    }
  }

  /** A workspace deleted on another computer of yours (0545), by its workspace id: put away here, where you are alone in it here too. */
  private async deletedElsewhere(workspace: string): Promise<void> {
    await this.opened();
    for (const { entry: e, workspace: id } of await this.nodes.held()) {
      if (id !== workspace) continue;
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

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (this.readying && !asksPageFile(req, this.o.staticDir) && !(await this.readying)) return void res.destroy();
    return hubRequest(this, this, this.forRoutes, req, res);
  }

  /** The app's page's files, as the hub serves them: made as first asked for. */
  private pageFiles: StaticFiles | null = null;

  /** What the hub's routes (hub-routes.ts) are given of its own. */
  private readonly forRoutes: HubOwn = {
    mayOwn: () => this.mayOwn(),
    mayYours: () => this.mayYours(),
    mayServerDevice: () => this.mayServerDevice(),
    mayAdd: () => this.mayAdd(),
    entries: () => this.table.entries(),
    you: () => this.you,
    servers: () => this.servers,
    keys: () => this.keys,
    readOwnIds: () => this.readOwnIds(),
    shown: (w) => this.shown(w),
    log: (m) => this.log(m),
    gate: () => this.gate,
    pass: (req, res, id, path) => this.passing.pass(req, res, id, path),
    renderPages: () => this.components.renderPages,
    pageFiles: () => (this.pageFiles ??= new StaticFiles(this.o.staticDir)),
  };

  /** What a server's part is given of this hub (ServerHub). */
  private readonly forServer: ServerHub = {
    root: () => this.root,
    entries: () => this.table.entries(),
    list: () => this.list(),
    peersOf: (id) => this.hosts.get(id)?.host.peers ?? null,
    ownId: (e) => this.nodes.ownId(e),
    opening: (id) => this.table.opening(id),
    waiting: (id, until) => void this.table.openingUntil(id, until),
    open: (e) => this.open(e),
    error: (id) => this.table.errorOf(id),
    add: (e) => this.table.add(e),
    remove: async (id, o) => void (await this.remove(id, o)),
    forgetDeviceKey: async (workspace) => void (await this.o.forgetDeviceKey?.(workspace)),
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
    const e = this.table.get(id);
    if (!h || !e) throw new HttpError(this.openingWait(id) ? 503 : 404, this.openingWait(id) ? 'That workspace is still opening' : `No workspace ${id}`);
    return { host: h.host, name: e.name };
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
    const deviceKeys = o.deleteKeys ? await Promise.all(this.table.entries().map((e) => stateDirOf(repositoryAt(e.dir)).catch(() => null))) : [];
    // Theirs alone (0479): the others signed in on this device keep their own.
    await this.services.clearNotifications();
    // The parts for them told (0629: the system's search stops giving, and forgets what it gave), a while at most.
    await this.here.tell({ kind: 'left' }, { waitMs: 5000 });
    const dirs: string[] = [];
    for (const e of o.remove ? [...this.table.entries()] : []) {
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
    this.budget.dropChoices(this.device);
    this.stopNamingXwings();
    this.renderPage?.close();
    this.components.close();
    this.o.server?.stop();
    this.forks.close();
    this.yoursSoon.close();
    this.placesSoon.close();
    clearInterval(this.accountTimer);
    await this.reports.stop();
    this.giving.accountServer.stop();
    this.giving.givenLinks.stop();
    this.settingsKeys?.close();
    this.person.close();
    await this.meeting?.close();
    const closed = this.listening.close();
    this.passing.closeSockets();
    await parts.time('its server', closed);
    // Joins and copies under way waited for (0613 M7), then what was asked of the list before it closed: none opens a
    // host from now on (openNow), so none is left open once the others are closed.
    await parts.time('joins and copies under way', Promise.allSettled([...this.joining.underWay]));
    await parts.time('what was asked of its list', this.serial(async () => undefined));
    // A workspace still opening is let finish, and closed with the others (one waiting for its turn given it, to stop
    // where it begins); your identity being named, too.
    this.turns?.all();
    this.screen.release();
    await parts.time('workspaces still opening', this.opened());
    await parts.time('your identity being named', this.person.naming);
    // While your settings' store is still open.
    await parts.time('what you saw of your notifications', this.services.flushRead());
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
    await parts.time('its notifications', this.services.flushNotifications());
    // A save of the list no one waited for (a workspace renamed): written now, not over the list of a hub started after.
    await parts.time('its list being saved', this.table.saved());
    this.log(`stopped in ${Date.now() - began} ms${o.quitting ? ', quitting' : ''}${parts.said()}`);
    // Forgotten once closed, not before: its server stopped first, no request reaches them, and each says its own steps.
    this.table.clearHosts();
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
  // The updates waiting (0925 §6) put in their components' places first, before the folder is loaded.
  if (options.componentsDir && !options.withoutComponents) await applyUpdates(options.componentsDir, (m) => options.log?.(m));
  // Kuraa's own components in the versions fetched from its catalogue (0944 §4), where newer than those carried, before
  // the folder's are loaded against them; those newly run on trial for a minute, or until the hub is closed as it should be.
  const catalogue = options.componentsDir && !options.withoutComponents && options.hosts ? await withCatalogueComponents(options.hosts, options.componentsDir, (m) => options.log?.(m)) : null;
  const given = catalogue?.hosts ?? options.hosts;
  let hosts = given || options.componentsDir ? await withComponents(given ?? {}, from) : given;
  // Those an author is making (step 11), each kept apart, so that it can be loaded again.
  const dev = new Map<string, LoadedComponents>();
  for (const dir of options.withoutComponents ? [] : options.componentsDev ?? []) {
    const loaded = await loadComponents([resolve(dir)], { tolerant: true, from: 'flag', loaded: loadedIds(hosts ?? {}), manifests: hosts?.manifests });
    dev.set(resolve(dir), loaded);
    hosts = withLoaded(hosts ?? {}, loaded);
  }
  // Only an app's hub has a Components folder, so only its options are given what the catalogue replaced.
  const hub = new Hub({ ...options, ...(hosts ? { hosts } : {}), ...(catalogue?.replaced.size ? { fromCatalogue: catalogue.replaced } : {}) } as HubOptions);
  hub.components.watchComponents(dev);
  const url = localUrl(await hub.start());
  let pass: (() => Promise<void>) | null = null;
  if (catalogue && options.componentsDir && Object.keys(catalogue.trial).length) {
    const dir = options.componentsDir;
    const trial = catalogue.trial;
    let passing: Promise<void> | null = null;
    pass = () => (passing ??= trialPassed(dir, trial).catch((e) => options.log?.(`could not end the components' trial: ${(e as Error).message}`)));
    setTimeout(() => void pass?.(), TRIAL_MS).unref();
  }
  return { hub, url, token: hub.token, close: async (o) => {
    await pass?.();
    await hub.close(o);
  } };
}
