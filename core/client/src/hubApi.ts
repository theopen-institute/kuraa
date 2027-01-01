// A hub's API (api.ts's): the host holding many workspaces (see the host's hub.ts), its list, adding and opening
// them, and each workspace's own API; its other areas each a part of their own (0792 R8): its owner's settings
// (hubHostSettings.ts), yours (hubYourSettings.ts), this device (hubDevice.ts), the people signed in here
// (hubPeople.ts), your servers (hubServers.ts). Each route asked as its definition says (core-routes' HUB_*: 0831 L8).
import { HUB_WORKSPACES, HUB_YOURS, type CopiedFolder, type HubList, type HubWorkspace, type ImportStanding, type JoinStatus, type MovedAcross, type NotRepository, type PutAway, type ServerGiven, type BackupMade, type BackupOffer } from '@kuraa-writer/core-routes';
export type { PairingSource } from './apiTypes.js';
export type { PairingState, PairingOffer } from '@kuraa-writer/core-routes';
export type { BackupMade, BackupOffer, CopiedFolder, FolderListing, HubList, HubWorkspace, JoinStatus, NotRepository, PutAway, ServerGiven } from '@kuraa-writer/core-routes';
import { ApiError, HostApi, type HubAsk } from './hostApi.js';
import { HubHostSettings } from './hubHostSettings.js';
export type { HubSettings, SettingsView, ComponentInfo } from './hubHostSettings.js';
import { HubYourSettings } from './hubYourSettings.js';
export type { SetBy, YourWorkspace, YoursNow } from './hubYourSettings.js';
import { HubDevice } from './hubDevice.js';
export type { DiskTaken, WorkspaceDiskUse, DiskUse, KeptWorkspace, LeftHistory, PastVersions, UpdateLooks } from './hubDevice.js';
import { HubNotifications } from './hubNotifications.js';
import { HubPeople } from './hubPeople.js';
export type { PersonHere, KeysHere, PeopleHere, PersonPage, OnlyHere } from './hubPeople.js';
export { personPageAddress } from './hubPeople.js';
import { HubServers } from './hubServers.js';
export type { YourServer, ServerWorkspace, CarryingServer, DeviceServers, ServerPerson, YourServerPeople, YourServerStatus, ServerSettingKey, YourServerSettings, YourServerSettingsChange, YourServerInvitation, YourServerAccounts, ComponentSet, YourServerForPeople, YourServerGiven, YourServerAbout } from './hubServers.js';

/** The files a copy would lack past versions of, where that is why it was refused (1071, 1074): what to ask of, then to ask it `without`; null for anything else. */
export function lackingOf(e: unknown): string[] | null {
  return e instanceof ApiError && e.status === 409 ? ((e.body as { lacking?: string[] } | undefined)?.lacking ?? null) : null;
}

/** A hub's own API: its workspaces, and adding them. Each workspace is a host at `<hub>/w/<id>`. */
export class HubApi extends HostApi {
  /** What the areas below ask the hub by: this API's own requests. */
  private readonly ask: HubAsk = { call: (def, ...input) => this.call(def, ...input) };
  /** Your servers (0442). */
  readonly servers = new HubServers(this.ask);
  /** The people signed in on this device (0402, 0479). */
  readonly peopleHere = new HubPeople(this.ask);
  /** This device's notifications (1113, 1114): the list, and what its person makes of each. */
  readonly notifications = new HubNotifications(this.ask);
  /** This device: its name, what it saves, its features (0332, 0389, 0417). */
  readonly thisDevice = new HubDevice(this.ask);
  /** Your settings, where the hub keeps them (0205). */
  readonly yourSettings = new HubYourSettings(this.ask);
  /** The hub's own settings, its owner's: Preferences, components (the host's settings.ts). */
  readonly hostSettings = new HubHostSettings(this.ask);

  /**
   * The hub's workspaces; null if the address is a host started on its own,
   * not a hub.
   */
  async workspaces(): Promise<HubList | null> {
    try {
      return await this.first(HUB_WORKSPACES.list);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * A new workspace: a folder made a git repository; handed to `servers` of yours (0442), each said given or why not;
   * backed up to a repository made by each of `backups` (0466), each said made or why not.
   */
  /** `progress`: an id to ask how it is going by (joinStatus), step by step, until it is made. */
  /** `sealed` (0914): made sealed (experimental), on sealed refs (0868); unsealed otherwise. */
  async create(name: string, servers: string[] = [], backups: string[] = [], progress?: string, o: { sealed?: boolean } = {}): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    const r = await this.call(HUB_WORKSPACES.add, { body: { kind: 'new', name, ...(servers.length ? { servers } : {}), ...(backups.length ? { backups } : {}), ...(progress ? { progress } : {}), ...(o.sealed ? { sealed: true } : {}) } });
    return { ...r.workspace, ...(r.servers ? { servers: r.servers } : {}), ...(r.backups ? { backups: r.backups } : {}) };
  }

  /** The repositories that could be made for a new workspace's backups (0466); none where this hub makes none. */
  async backupOffers(): Promise<BackupOffer[]> {
    return (await this.call(HUB_WORKSPACES.backupOffers)).offers;
  }

  /** A workspace joined from an invite link, called what it calls itself (0061); `progress`: an id to ask how it is going by (joinStatus) meanwhile. */
  /** `goOn` (0688): a link for a workspace held here, founded again, the copy here going on there (asked first: foundedAgainOf). */
  /** `replaces` (0730): a listed workspace joined again from its People; the link must be for it, its removed copy replaced. */
  /** `beside` (1075): a fork of a workspace held here joined beside it, both kept (where the refusal said it may be, `keepBoth`). */
  async join(invitation: string, progress?: string, how?: 'goOn' | 'beside', replaces?: string): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.add, { body: { kind: 'join', invitation, progress, ...(how ? { [how]: true } : {}), ...(replaces ? { replaces } : {}) } })).workspace;
  }

  /** How a join is going, by the id given to join; null if it is not under way (yet, or any more). */
  async joinStatus(progress: string): Promise<JoinStatus | null> {
    try {
      return await this.call(HUB_WORKSPACES.join, { params: { id: progress } });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Open a folder of the host's computer as a workspace. One that is not yet a
   * repository is made one only with `init`; without, the answer is what to ask first. A copy of another device's
   * workspace (0696) is opened only `as` the person chose; without, the answer says what it is. `sealed` (0914): a
   * copy of your own made sealed; unsealed otherwise. `without`: as `duplicate`'s.
   */
  async openFolder(path: string, init = false, as?: 'device' | 'own' | 'claim', sealed = false, without: string[] = []): Promise<{ workspace: HubWorkspace } | { notRepository: NotRepository } | { copied: CopiedFolder }> {
    try {
      return await this.call(HUB_WORKSPACES.openFolder, { body: { path, init, ...(as ? { as } : {}), ...(sealed ? { sealed } : {}), ...(without.length ? { without } : {}) } });
    } catch (e) {
      const body = e instanceof ApiError && e.status === 409 ? (e.body as { notRepository?: NotRepository; copied?: CopiedFolder } | undefined) : undefined;
      if (body?.notRepository) return { notRepository: body.notRepository };
      if (body?.copied) return { copied: body.copied };
      throw e;
    }
  }

  /** Duplicate… (0914): a workspace's folder copied beside it, the copy a workspace of your own; `sealed`: made sealed. `without`: the files whose past versions a refusal said it would lack (lackingOf), copied all the same (1074). */
  async duplicate(id: string, sealed = false, without: string[] = []): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.duplicate, { params: { id }, body: { ...(sealed ? { sealed } : {}), ...(without.length ? { without } : {}) } })).workspace;
  }

  /** A workspace forked beside itself (1070): the copy a workspace of its own, a fork of it, this person its owner; nobody leaves the one forked. `without`: as `duplicate`'s. */
  async forkBeside(id: string, without: string[] = []): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.fork, { params: { id }, body: without.length ? { without } : {} })).workspace;
  }

  /** The forks a workspace knows of (1070), and which of them are on this device. */
  forksOf(id: string) {
    return this.call(HUB_WORKSPACES.forks, { params: { id } });
  }

  /** The folders in a folder of the host's computer (from home, if none is given). */
  folders(path: string | null, hidden = false) {
    return this.call(HUB_WORKSPACES.folders, { query: { ...(path ? { path } : {}), ...(hidden ? { hidden: '1' as const } : {}) } });
  }

  /**
   * One of your workspaces copied here (0376); `backup`: the backup it was copied from, where it was (0445); `waiting`:
   * copied sealed from a server, its files still to come (0789).
   */
  async openYours(id: string): Promise<HubWorkspace & { backup?: string; waiting?: true }> {
    const r = await this.call(HUB_YOURS.open, { params: { id } });
    return { ...r.workspace, ...(r.backup ? { backup: r.backup } : {}), ...(r.waiting ? { waiting: true as const } : {}) };
  }

  /**
   * A workspace from a git repository by its address (0788): one of your workspaces where it is one of its backups
   * (`yours`), else a copy of it. `progress`: an id joinStatus is asked by while it copies;
   * `backup`: backed up there from then on (1153), or why not.
   */
  async fromRepository(url: string, progress?: string, backup = false): Promise<HubWorkspace & { yours?: boolean; unbacked?: string }> {
    const r = await this.call(HUB_WORKSPACES.fromRepository, { body: { url, ...(progress ? { progress } : {}), ...(backup ? { backup } : {}) } });
    return { ...r.workspace, ...(r.yours ? { yours: true } : {}), ...(r.unbacked ? { unbacked: r.unbacked } : {}) };
  }

  /** Take a workspace off the list: its folder stays, or (`putAway`, 0545) goes to the Trash, else is kept thirty days. Where it went. */
  async remove(id: string, o: { putAway?: boolean } = {}): Promise<PutAway | null> {
    return (await this.call(HUB_WORKSPACES.remove, { params: { id }, query: o.putAway ? { folder: 'away' } : {} })).went ?? null;
  }

  /** Delete a workspace you are alone in (0545): on all your computers, each folder put away. Refused (409) in words for people. */
  async deleteWorkspace(id: string): Promise<PutAway | null> {
    return (await this.call(HUB_WORKSPACES.delete, { params: { id } })).went ?? null;
  }

  /** Why a workspace may not be deleted (0545), in words for people; null where it may. */
  async whyNotDelete(id: string): Promise<string | null> {
    return (await this.call(HUB_WORKSPACES.whyNotDelete, { params: { id } })).why;
  }

  /** Whether this device holds work of a workspace no other device is known to hold (0545). */
  async onlyHere(id: string): Promise<boolean> {
    return (await this.call(HUB_WORKSPACES.onlyHere, { params: { id } })).onlyHere;
  }

  /** A workspace whose folder is gone, found where the person says it went (0700 step 3): refused (409) where that folder is not its own. */
  async found(id: string, path: string): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.found, { params: { id }, body: { path } })).workspace;
  }

  /** A workspace's folder another computer took, pointed to this computer's history of it again (1000 B8): refused (409) where that is not here, whole. */
  async takeBack(id: string): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.takeBack, { params: { id } })).workspace;
  }

  /** Move a workspace's folder out of one a cloud storage service keeps, into the hub's folder for new workspaces (0103). */
  async move(id: string): Promise<HubWorkspace> {
    return (await this.call(HUB_WORKSPACES.move, { params: { id } })).workspace;
  }

  /**
   * Move a file or folder of one workspace into a folder ('' the top) of another (0393): where it went, the documents
   * left linking to it, others' own files beside it that stayed, and what the components there did as it arrived (0798).
   */
  async moveAcross(from: string, path: string, to: string, folder: string): Promise<MovedAcross & { path: string }> {
    // One path sent, where it went answered (MovedAcross's `path`).
    return (await this.call(HUB_WORKSPACES.moveAcross, { body: { from, path, to, folder } })) as MovedAcross & { path: string };
  }

  /** Several files and folders chosen together (0150) moved so, at once: each checked before any goes. */
  async moveAllAcross(from: string, paths: string[], to: string, folder: string): Promise<MovedAcross & { paths: string[] }> {
    // Several sent, where each went answered (MovedAcross's `paths`).
    return (await this.call(HUB_WORKSPACES.moveAcross, { body: { from, paths, to, folder } })) as MovedAcross & { paths: string[] };
  }

  /**
   * A document of one workspace imported into another (0415), for a link to it: the import's path there, the id a
   * link names it by, and whether it was imported before.
   */
  importAcross(from: string, path: string, to: string, by: { name: string; email?: string; color?: string }) {
    return this.call(HUB_WORKSPACES.importAcross, { body: { from, path, to, by } });
  }

  /** How an import in a workspace stands against the workspace it is from (0415, step 2); null where this device does not hold that. */
  async importStanding(workspace: string, path: string): Promise<ImportStanding | null> {
    return (await this.call(HUB_WORKSPACES.importStanding, { query: { workspace, path } })).standing;
  }

  /** An import taken again from the workspace it is from, as the document is committed there now (0415, step 2). */
  updateImport(workspace: string, path: string, by: { name: string; email?: string; color?: string }) {
    return this.call(HUB_WORKSPACES.updateImport, { body: { workspace, path, by } });
  }

  /** The API of one of the hub's workspaces. */
  workspaceApi(id: string): HostApi {
    return new HostApi(`${this.baseUrl.replace(/\/$/, '')}/w/${encodeURIComponent(id)}`, this.token, () => this.goneListener?.(id));
  }

  private goneListener?: (id: string) => void;
  /** Told of a workspace the hub answers is not one of its (any longer: taken off, or left, since its list was read). */
  whenGone(listener: (id: string) => void): void {
    this.goneListener = listener;
  }
}

