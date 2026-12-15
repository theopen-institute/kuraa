// A hub's API (api.ts's): the host holding many workspaces (see the host's hub.ts), its list, adding and opening
// them, its settings and yours, and each workspace's own API.
import type { RecoveryChoiceShown } from './RecoveryPanel.vue';
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { FeatureCategory, FeatureStatus, SaveChoices } from '@kuraa-writer/feature-kit';
import type { ImportStanding, YouSettings } from './apiTypes.js';
export type { PairingState, PairingOffer, PairingSource } from './apiTypes.js';
import type { Theme, ThemeBase, ThemeDraft } from '@kuraa-writer/theme-kit';
import type { OwnTheme } from './theme.js';
import { ApiError, HostApi, type HubAsk } from './hostApi.js';
import { HubServers, type ComponentSet } from './hubServers.js';
export type { YourServer, ServerWorkspace, DeviceServers, ServerPerson, YourServerPeople, YourServerStatus, ServerSettingKey, YourServerSettings, YourServerSettingsChange, YourServerInvitation, YourServerAccounts, ComponentSet, YourServerForPeople, YourServerGiven, YourServerAbout } from './hubServers.js';

/** A workspace of a hub (a host holding many; see the host's hub.ts). */
export interface HubWorkspace {
  id: string;
  name: string;
  /** Its folder, on the hub's computer: told only where this is the hub's owner (0047). */
  path?: string;
  /** It syncs with other devices. */
  peers: boolean;
  /** Why it is not open, if it is not. */
  error?: string;
  /** It is not open as a newer Kuraa wrote what it needs (0644): this one is to be updated. */
  newer?: true;
  /** It is not open as its folder is gone (0700 step 3): asked where it went. */
  gone?: true;
  /** It is still opening (0103): what is asked of it waits until it has. */
  opening?: boolean;
  /** The cloud storage service keeping its folder ("iCloud Drive"), if one does (0103). */
  cloud?: string;
  /** The workspace's own id, the same on every device that holds it, where it syncs (0394). */
  workspace?: string;
  /** Being copied here from another device of yours (0376, 0467): how it is going, while it is. */
  copy?: JoinStatus;
}

/** What a folder takes on the disk (0742): bytes, and how many files. */
export interface DiskTaken {
  bytes: number;
  files: number;
}

/** What one workspace here takes on the disk (0742); a part null where it is not to be found. */
export interface WorkspaceDiskUse {
  id: string;
  name: string;
  /** Its folder: your files. */
  folder: DiskTaken | null;
  /** Its history (its git folder, without Kuraa's records); `versions`: those its history holds. */
  history: (DiskTaken & { versions: number | null }) | null;
  /** Kuraa's records for it; `records`: how many this device holds. */
  records: (DiskTaken & { records: number | null }) | null;
}

/** What the workspaces here take on the disk, and what is free on the disk new ones go to (0742). */
export interface DiskUse {
  workspaces: WorkspaceDiskUse[];
  disk: { free: number; size: number } | null;
}

/** Past versions of large files on this device (0756): kept here, or fetched when opened; each workspace open, as it stands. */
export interface PastVersions {
  fetched: boolean;
  /** `versions`, `bytes`: what this device let go of; `opened`: what it fetched when opened and keeps, as in a cache (0769). */
  workspaces: { id: string; name: string; versions: number; bytes: number; opened: { versions: number; bytes: number } }[];
}

/** A repository that could be made for a new workspace's backup (0466): a box in Add a workspace. */
export interface BackupOffer {
  /** What it is asked for by (`sync-git.git@github.com`). */
  key: string;
  site: string;
  /** What the box says (`Back up to GitHub`). */
  label: string;
}

/** How a repository asked for went (0466): its address where it was made, why not where it was not. */
export interface BackupMade {
  key: string;
  label: string;
  url?: string;
  error?: string;
}

/** What the server keeping your identity sets for you (0699), by its name; laid over your settings as they are drawn. */
export interface SetBy {
  server: string;
  sets: { components: Record<string, ComponentSet> };
}

/** A server of yours handed a new workspace as it was made (0442), and why not where it was not. */
export interface ServerGiven {
  key: string;
  name: string;
  error?: string;
}

/** A workspace you are in, held by another computer of yours and not by this one (0376): offered in the workspaces' menu. */
export interface YourWorkspace {
  /** The workspace's own id (not a hub's id for it: it has none here). */
  id: string;
  name: string;
  /** The computers of yours that hold it, by name, the latest to say so first. */
  on: string[];
  /** Where your personal backups of it are (0445): what it is copied from where none of those answers, or none holds it. */
  backups?: string[];
}

/** Your workspaces offered here, with how far this device has heard from your others (0461). */
export interface YoursNow {
  workspaces: YourWorkspace[];
  /** Your settings are still being brought from another device of yours: none of your workspaces are known yet. */
  arriving: boolean;
  /** Your other devices, as your settings' syncing knows them: connected now, else when last (ms; null: never here). */
  computers: { name: string; online: boolean; lastSeen: number | null }[];
  /**
   * In a browser signed in to a server (0467), which cannot read your list: `ask`, your computers are to be asked (none
   * listed yet); `asked`, listed as they answered.
   */
  ask?: 'ask' | 'asked';
}

/** Your workspaces as the hub answered, what an older one leaves out filled in. */
const yoursNowOf = (r: Partial<YoursNow> & { workspaces: YourWorkspace[] }): YoursNow => ({
  workspaces: r.workspaces, arriving: r.arriving ?? false, computers: r.computers ?? [], ...(r.ask ? { ask: r.ask } : {}),
});

/**
 * How a join is going (the host's hub.ts, JoinStatus): waiting for the hub to
 * finish adding another workspace; looking for a computer the workspace is on;
 * connected to one and being let in; copying the workspace from it (`copied`: how
 * far, as git says it); opening it. A new one: making it; starting to sync; handed
 * to a server of yours (`from`: its name); a repository made for its backup (`from`:
 * the site). `slowNetwork`: this computer's network makes direct connections take a few tries.
 */
export interface JoinStatus {
  step: 'pairing' | 'waiting' | 'looking' | 'letting-in' | 'copying' | 'opening' | 'making' | 'syncing' | 'server' | 'backup';
  slowNetwork: boolean;
  from?: string;
  /** Looked for among its servers (0789): their names. */
  servers?: string;
  copied?: string;
}

/** A hub's workspaces, and what people may do with them. */
export interface HubList {
  workspaces: HubWorkspace[];
  /** People may add workspaces, and take them off the list. */
  canAdd: boolean;
  /** People may invite others to its workspaces. */
  canInvite: boolean;
  /** Any folder on the host's computer may be opened as a workspace. */
  canOpenFolder?: boolean;
  /** The Preferences may be changed here. */
  canChangeSettings?: boolean;
  /** Why Preferences, opening folders and your identity are not available here, if they are not. */
  ownerOff?: string;
  /** Where new workspaces go (and one moved out of a cloud service's folder), where people may add them. */
  folder?: string;
  /** A newer Kuraa wrote this device's data (0644): nothing of it opens until this one is updated. */
  newer?: true;
}

/** The owner's settings (the host's settings.ts), as the Preferences dialog edits them. */
export interface HubSettings {
  bootstrap: string[];
  /** Relays to go through to computers that cannot be reached directly, by key. */
  relays: string[];
  runCode: boolean;
  environment: string | null;
  rImages: string[];
  memory: string | null;
  cpus: number | null;
  disk: string | null;
  allowWrite: boolean;
  allowNetwork: boolean;
  allowInstalls: boolean;
  renderWhereCodeRuns: boolean;
  /** Whom this computer runs code for besides you (0368). */
  runFor?: 'nobody' | 'own' | 'members';
  renderFor?: 'nobody' | 'own' | 'members';
  dataDir: string | null;
  saveSeconds: number | null;
  versionSeconds: number | null;
  workspaces: string | null;
  /** The git program beside libgit2, for what it does better (0283); off, libgit2 alone. */
  gitProgram: boolean;
}

/** What the Preferences dialog shows. */
export interface SettingsView {
  settings: HubSettings;
  /** Those set by flags, which win over the settings. */
  fromFlags: (keyof HubSettings)[];
  defaults: { memory: string; cpus: number; disk: string; saveSeconds: number; versionSeconds: number };
  defaultWorkspaces: string;
  defaultDataDir: string;
  environments: { id: string; label: string; available: boolean; message: string }[];
  formats: { id: string; label: string }[];
  /** The features the host has loaded (0082). */
  features: { id: string; label: string; description: string; scope?: 'person' | 'device'; category?: FeatureCategory; listedWith?: string }[];
  /** New workspaces can be added (where they go is a setting). */
  canAdd: boolean;
  /** Components from packages (0196, step 8), loaded or not, as each says it is. */
  components: ComponentInfo[];
  /** The Components folder, which Add from a folder… adds to; null where the host has none. */
  componentsFolder: string | null;
  /** Started without components from elsewhere (0196, §7). */
  withoutComponents: boolean;
  /** The host's git: whether libgit2 loads (where not, the git program is its git), and the git in use, in words. */
  git: { libgit2: boolean; inUse: string };
}

/** A component from a package, as Settings shows it (the host's component-packages.ts). */
export interface ComponentInfo {
  id: string | null;
  label: string;
  version: string | null;
  description: string | null;
  author: string | null;
  homepage: string | null;
  funding: string | null;
  from: 'flag' | 'folder';
  path: string;
  brings: ('feature' | 'format' | 'theme' | 'style' | 'language' | 'device' | 'block' | 'client')[];
  /** Its manifest's points (0403), each `major.minor`. */
  requires: { [point: string]: string };
  uses: { [point: string]: string };
  provides: { [point: string]: string };
  /** What it may do, apart from points. */
  may: string[];
  /** Where its host half runs; null where it has none. */
  runtimes: ('node' | 'bare')[] | null;
  problem: string | null;
  removed?: boolean;
}

/** The folders in one of the host's computer's folders, to choose one. */
export interface FolderListing {
  path: string;
  parent: string | null;
  home: string;
  folders: { name: string; path: string }[];
}

/** Opening a folder that is not yet a git repository: what to ask before making it one. */
export interface NotRepository {
  name: string;
  path: string;
  entries: number;
}

/**
 * Opening a folder that is a copy of another device's workspace (0696): which kind, for the app to ask how to open it.
 * `yours`: from another computer of yours, opened as this computer's (`device`); `theirs`, a workspace you are not in,
 * and `listed`, one already on your list, opened as a workspace of your own (`own`).
 */
export type CopiedFolder = { path: string; name: string } & (
  | { kind: 'listed'; listedAs: string; listedId: string }
  | { kind: 'yours'; device: string | null }
  | { kind: 'theirs'; whose: string | null }
  /** A duplicate of a folder on this computer, on the same history kept beside it (0700): opened as one's own, with a history of its own. */
  | { kind: 'duplicate'; of: string }
);

/** A hub's own API: its workspaces, and adding them. Each workspace is a host at `<hub>/w/<id>`. */
/** Someone kept on this device (0402): their folder there, their name and identity's id (none while signed out). */
export interface PersonHere {
  folder: string;
  name: string | null;
  id: string | null;
  signedIn: boolean;
  /** Whether their keys are on this device; false where they deleted them signing out: they sign in again (0386). */
  keys: boolean;
}

/** What deleting your keys from this device would cost (0402, step 3), for its warning to say. */
export interface KeysHere {
  /** Whether an identity is kept here at all. */
  identity: boolean;
  /** Your recovery key: still here only ('here', deleted with the rest), saved elsewhere, or none here to tell. */
  recovery: 'here' | 'saved' | 'missing' | null;
  /** Other devices or server devices known to hold your keys. */
  others: number;
  /** Credentials kept on this device alone (not from your other devices), lost with your keys. */
  credentials: { name: string; account: string | null }[];
}

/** The people kept on this device (0402), and whose folder is signed in. */
export interface PeopleHere {
  signedIn: string;
  people: PersonHere[];
  /** Whether a signed-out person's workspaces are kept out of sight (a phone's Files app); else anyone using the device may open them. */
  outOfSight: boolean;
  /** This page's person is signed in beside the window's (0479): signing out closes their hub alone. */
  alongside?: boolean;
  /** The app has a window for each person signed in (0479, step 5: a computer's), each brought forward from the People menu. */
  windows?: boolean;
  /** The app shows everyone's page in its one window (0479, step 6: a phone's), each at their hub's (`personPage`). */
  switches?: boolean;
}

/** Someone's hub's page (0479): its address and access code. */
export interface PersonPage {
  url: string;
  token: string;
}

/** Where a person's page is loaded, at their hub's address with its code (as the app loads the first). */
export function personPageAddress(p: PersonPage): string {
  return `${p.url.replace(/\/$/, '')}/?token=${encodeURIComponent(p.token)}`;
}

/** Where a workspace's folder went (0545): the system's Trash, kept by Kuraa thirty days (its path), or gone already. */
export type PutAway = { trash: true } | { kept: string } | { gone: true };

/** A workspace with work no other device is known to hold (0402: asked before it is removed from the device). */
export interface OnlyHere {
  id: string;
  name: string;
}

export class HubApi extends HostApi {
  /** What the areas below ask the hub by: this API's own requests. */
  private readonly ask: HubAsk = { json: <T>(path: string, init?: RequestInit) => this.json<T>(path, init), req: (path, init) => this.req(path, init) };
  /** Your servers (0442). */
  readonly servers = new HubServers(this.ask);

  /**
   * The hub's workspaces; null if the address is a host started on its own,
   * not a hub.
   */
  async workspaces(): Promise<HubList | null> {
    try {
      return await this.json<HubList>('/hub/api/workspaces');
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
  async create(name: string, servers: string[] = [], backups: string[] = [], progress?: string): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }> {
    const r = await this.json<{ workspace: HubWorkspace; servers?: ServerGiven[]; backups?: BackupMade[] }>('/hub/api/workspaces', {
      method: 'POST',
      body: JSON.stringify({ kind: 'new', name, ...(servers.length ? { servers } : {}), ...(backups.length ? { backups } : {}), ...(progress ? { progress } : {}) }),
    });
    return { ...r.workspace, ...(r.servers ? { servers: r.servers } : {}), ...(r.backups ? { backups: r.backups } : {}) };
  }

  /** The repositories that could be made for a new workspace's backups (0466); none where this hub makes none. */
  async backupOffers(): Promise<BackupOffer[]> {
    return (await this.json<{ offers: BackupOffer[] }>('/hub/api/backup-offers')).offers;
  }

  /** What an invite link says before joining by it (0073, step 5): who made it, and how its workspace is read; null where it is no link. */
  async inviteAbout(invitation: string): Promise<{ by: string; reading: 'open' | 'readers' | 'owner' } | null> {
    return this.json<{ by: string; reading: 'open' | 'readers' | 'owner' } | null>('/hub/api/invite-about', { method: 'POST', body: JSON.stringify({ invitation }) });
  }

  /** A workspace joined from an invite link, called what it calls itself (0061); `progress`: an id to ask how it is going by (joinStatus) meanwhile. */
  /** `goOn` (0688): a link for a workspace held here, founded again, the copy here going on there (asked first: foundedAgainOf). */
  /** `replaces` (0730): a listed workspace joined again from its People; the link must be for it, its removed copy replaced. */
  async join(invitation: string, progress?: string, goOn = false, replaces?: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, progress, ...(goOn ? { goOn } : {}), ...(replaces ? { replaces } : {}) }) })).workspace;
  }

  /** How a join is going, by the id given to join; null if it is not under way (yet, or any more). */
  async joinStatus(progress: string): Promise<JoinStatus | null> {
    try {
      return await this.json<JoinStatus>(`/hub/api/joins/${encodeURIComponent(progress)}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Open a folder of the host's computer as a workspace. One that is not yet a
   * repository is made one only with `init`; without, the answer is what to ask first. A copy of another device's
   * workspace (0696) is opened only `as` the person chose; without, the answer says what it is.
   */
  async openFolder(path: string, init = false, as?: 'device' | 'own' | 'claim'): Promise<{ workspace: HubWorkspace } | { notRepository: NotRepository } | { copied: CopiedFolder }> {
    try {
      return await this.json<{ workspace: HubWorkspace }>('/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path, init, ...(as ? { as } : {}) }) });
    } catch (e) {
      const body = e instanceof ApiError && e.status === 409 ? (e.body as { notRepository?: NotRepository; copied?: CopiedFolder } | undefined) : undefined;
      if (body?.notRepository) return { notRepository: body.notRepository };
      if (body?.copied) return { copied: body.copied };
      throw e;
    }
  }

  /** The folders in a folder of the host's computer (from home, if none is given). */
  folders(path: string | null, hidden = false) {
    return this.json<FolderListing>(`/hub/api/folders?${new URLSearchParams({ ...(path ? { path } : {}), ...(hidden ? { hidden: '1' } : {}) })}`);
  }

  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments. */
  acknowledgments() { return this.json<{ acknowledgments: Acknowledgment[] }>('/hub/api/acknowledgments'); }
  /** The owner's settings, for Preferences. */
  settings() { return this.json<SettingsView>('/hub/api/settings'); }
  /** Save the settings; answers once every workspace has reopened with them. */
  saveSettings(s: HubSettings) { return this.json<SettingsView>('/hub/api/settings', { method: 'PUT', body: JSON.stringify(s) }); }
  /** Add a component from a folder of the host's computer (0196, step 8): answers once every workspace has reopened with it. */
  addComponent(path: string) { return this.json<SettingsView>('/hub/api/components', { method: 'POST', body: JSON.stringify({ path }) }); }
  /** Take a component out of the Components folder: in use until the app starts again. */
  removeComponent(id: string) { return this.json<SettingsView>(`/hub/api/components/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  /** Your settings, where the hub keeps them (0205); null where it does not (the page keeps them, as before). */
  async you(): Promise<YouSettings | null> {
    try {
      return (await this.json<{ settings: YouSettings }>('/hub/api/you')).settings;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /**
   * The workspaces you are in that another computer of yours holds and this one does not (0376), each with the computers
   * that hold it, by name; null where the hub keeps no settings of yours.
   */
  async yours(): Promise<YourWorkspace[] | null> {
    return (await this.yoursNow())?.workspaces ?? null;
  }
  /** The same, with whether your settings are still arriving and when this device last heard from your others (0461). */
  async yoursNow(): Promise<YoursNow | null> {
    try {
      return yoursNowOf(await this.json<Partial<YoursNow> & { workspaces: YourWorkspace[] }>('/hub/api/yours'));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /**
   * In a browser signed in to a server (0467): your computers connected to it asked for your workspaces, as you confirm
   * with your passkey; the list as they answered. Why not (thrown): none connected, not confirmed, none answered.
   */
  async askYours(): Promise<YoursNow> {
    return yoursNowOf(await this.json<Partial<YoursNow> & { workspaces: YourWorkspace[] }>('/hub/api/yours/ask', { method: 'POST' }));
  }
  /**
   * One of your workspaces copied here (0376); `backup`: the backup it was copied from, where it was (0445); `waiting`:
   * copied sealed from a server, its files still to come (0789).
   */
  async openYours(id: string): Promise<HubWorkspace & { backup?: string; waiting?: true }> {
    const r = await this.json<{ workspace: HubWorkspace; backup?: string; waiting?: true }>(`/hub/api/yours/${encodeURIComponent(id)}`, { method: 'POST' });
    return { ...r.workspace, ...(r.backup ? { backup: r.backup } : {}), ...(r.waiting ? { waiting: true as const } : {}) };
  }

  /**
   * A workspace from a git repository by its address (0788): one of your workspaces where it is one of its backups
   * (`yours`), else a copy of it. `progress`: an id joinStatus is asked by while it copies.
   */
  async fromRepository(url: string, progress?: string): Promise<HubWorkspace & { yours?: boolean }> {
    const r = await this.json<{ workspace: HubWorkspace; yours?: boolean }>('/hub/api/workspaces/repository', { method: 'POST', body: JSON.stringify({ url, ...(progress ? { progress } : {}) }) });
    return r.yours ? { ...r.workspace, yours: true } : r.workspace;
  }

  /** Your own themes, kept with your settings (0471, step 5). */
  yourThemes(): Promise<OwnTheme[]> {
    return this.json<{ themes: OwnTheme[] }>('/hub/api/you/themes').then((r) => r.themes);
  }

  /** One of your themes kept, with its fonts in its `fontFiles`' order (null: those it has), the colours it waits on (0559) and the theme it was based on (0566); your themes now. */
  saveYourTheme(id: string, theme: Theme, fonts: ArrayBuffer[] | null, draft: ThemeDraft | null = null, base: ThemeBase | null = null): Promise<OwnTheme[]> {
    const base64 = (b: ArrayBuffer) => {
      const bytes = new Uint8Array(b);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return this.json<{ themes: OwnTheme[] }>(`/hub/api/you/themes/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ theme, ...(fonts ? { fonts: fonts.map(base64) } : {}), ...(draft ? { draft } : {}), ...(base ? { base } : {}) }) }).then((r) => r.themes);
  }

  /** One of your themes taken away, with its fonts; your themes now. */
  removeYourTheme(id: string): Promise<OwnTheme[]> {
    return this.json<{ themes: OwnTheme[] }>(`/hub/api/you/themes/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) => r.themes);
  }

  /** A font one of your themes brings, by its file. */
  async yourThemeFont(id: string, file: string): Promise<ArrayBuffer> {
    return (await this.req(`/hub/api/you/themes/${encodeURIComponent(id)}/font?file=${encodeURIComponent(file)}`)).arrayBuffer();
  }

  /**
   * Your settings and whether the hub only reads them (0582: another process on that computer keeps them, or `pnpm dev`);
   * with `fill`, first filling in what is not set yet where it keeps them. Null where it keeps none.
   */
  async youAsKept(fill?: YouSettings): Promise<{ settings: YouSettings; readOnly: boolean; setBy: SetBy | null } | null> {
    try {
      const r = await this.json<{ settings: YouSettings; readOnly?: boolean; setBy?: SetBy }>('/hub/api/you', fill ? { method: 'PATCH', body: JSON.stringify({ change: fill, fill: true }) } : undefined);
      return { settings: r.settings, readOnly: r.readOnly === true, setBy: r.setBy ?? null };
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Change some of your settings (with `fill`, only those not set yet); what they are now. */
  changeYou(change: YouSettings, fill = false) {
    return this.json<{ settings: YouSettings }>('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change, ...(fill ? { fill } : {}) }) }).then((r) => r.settings);
  }

  /**
   * This device's name (0332): as its person gave it (chosen), else what its workspaces call it; null where the hub
   * keeps no settings or the page is not its owner's.
   */
  async device(): Promise<{ name: string; chosen: boolean } | null> {
    try {
      return await this.json<{ name: string; chosen: boolean }>('/hub/api/device');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Name this device (0332): in every workspace, at once for those open. */
  setDeviceName(name: string) {
    return this.json<{ name: string; chosen: boolean }>('/hub/api/device', { method: 'PUT', body: JSON.stringify({ name }) });
  }

  /** What this device saves (0389): its person's choices; null where the hub keeps no settings or the page is not its owner's. */
  async saveChoices(): Promise<SaveChoices | null> {
    try {
      return await this.json<SaveChoices>('/hub/api/saving');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** What the workspaces here take on the disk (0742); null where the hub does not say (an older one) or the page is not its owner's. */
  async diskUse(): Promise<DiskUse | null> {
    try {
      return await this.json<DiskUse>('/hub/api/disk');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Change what this device saves (0389): kept at once. */
  setSaveChoices(choices: Partial<SaveChoices>) {
    return this.json<SaveChoices>('/hub/api/saving', { method: 'PUT', body: JSON.stringify(choices) });
  }

  /** Past versions of large files here (0756); null where the hub does not say (an older one) or the page is not its owner's. */
  async pastVersions(): Promise<PastVersions | null> {
    try {
      return await this.json<PastVersions>('/hub/api/past-versions');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Fetched when opened, or kept on this device (0756): kept at once. */
  setPastVersions(fetched: boolean) {
    return this.json<PastVersions>('/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched }) });
  }

  /** A workspace's versions fetched when opened let go of now (0769), as Settings › Host's *Let them go now*. */
  letGoOpened(workspace: string) {
    return this.json<PastVersions>('/hub/api/past-versions/let-go-opened', { method: 'POST', body: JSON.stringify({ workspace }) });
  }

  /**
   * How the features for you and for this device stand with no workspace open (0417 §10); null where the hub does not
   * say (an older one).
   */
  async scopedFeatures(): Promise<FeatureStatus[] | null> {
    try {
      return (await this.json<{ features: FeatureStatus[] }>('/hub/api/features')).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** This device's features as switched here (0417 §10), by id; null where the hub keeps no settings or the page is not its owner's. */
  async deviceFeatures(): Promise<Record<string, boolean> | null> {
    try {
      return (await this.json<{ features: Record<string, boolean> }>('/hub/api/device-features')).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Switch one of this device's features on or off (0417 §10): kept at once; the choices as they are then. */
  async setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    return (await this.json<{ features: Record<string, boolean> }>('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id, on }) })).features;
  }
  /** What this device chose for its slots (0417 §7), by slot; null where the hub keeps no settings or the page is not its owner's. */
  async deviceSlots(): Promise<Record<string, string> | null> {
    try {
      return (await this.json<{ slots: Record<string, string> }>('/hub/api/device-slots')).slots;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Choose what one of this device's slots takes (0417 §7), or (null) Kuraa's own: kept at once; the choices as they are then. */
  async setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    return (await this.json<{ slots: Record<string, string> }>('/hub/api/device-slots', { method: 'PUT', body: JSON.stringify({ slot, chosen }) })).slots;
  }

  /** The people kept on this device (0402); null where it keeps one person alone, or the page is not its owner's. */
  async people(): Promise<PeopleHere | null> {
    try {
      return await this.json<PeopleHere | null>('/hub/api/people');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /**
   * Switch to someone kept on this device, or sign out (null) (0402): answered before the hub closes, which then starts
   * theirs on this address. `remove`: your workspaces taken off this device as you go; refused while some have work no
   * other device holds (those returned), unless `force`.
   */
  /**
   * Whose a link, a search result or a notification is (0479), by whose it says it is (`person`), else by the workspace
   * it names: `mine` (this window's person's, or the device keeps one person), someone else's signed in here (their
   * name), or null: no one's signed in here.
   */
  async whose(o: { workspace?: string; person?: string }): Promise<'mine' | { name: string | null } | null> {
    const q = new URLSearchParams({ ...(o.workspace ? { workspace: o.workspace } : {}), ...(o.person ? { person: o.person } : {}) });
    try {
      const r = await this.json<{ mine?: boolean; name?: string | null }>(`/hub/api/people/whose?${q}`);
      return r.mine ? 'mine' : { name: r.name ?? null };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return (e.body as { error?: string } | undefined)?.error?.startsWith('No one signed in') ? null : 'mine';
      if (e instanceof ApiError && e.status === 403) return 'mine';
      throw e;
    }
  }

  /** The page of someone signed in here (0479, step 6), for a phone's one window: the window's person's, none given. */
  personPage(folder?: string): Promise<PersonPage> {
    return this.json<PersonPage>(`/hub/api/people/page${folder === undefined ? '' : `?${new URLSearchParams({ folder })}`}`);
  }

  /** What deleting your keys here would cost (0402, step 3). */
  keysHere(): Promise<KeysHere> {
    return this.json<KeysHere>('/hub/api/people/keys');
  }

  /** Your recovery key, while it is on this device only. */
  recoveryHere(): Promise<string> {
    return this.json<{ line: string }>('/hub/api/people/recovery').then((r) => r.line);
  }

  /** You saved your recovery key elsewhere: removed from this device. */
  recoverySavedHere(): Promise<KeysHere> {
    return this.json<KeysHere>('/hub/api/people/recovery/saved', { method: 'POST' });
  }

  /** Signing in again where you deleted your keys (0753): what your recovery key would keep as yours, shown first. */
  signInPreview(line: string): Promise<RecoveryChoiceShown> {
    return this.json<RecoveryChoiceShown>('/hub/api/people/sign-in/preview', { method: 'POST', body: JSON.stringify({ line }) });
  }

  /** Signing in again where you deleted your keys: your recovery key, yours alone, keeping the keys chosen. */
  signInAgain(line: string, keep?: string[], undo?: string[]): Promise<{ name: string }> {
    return this.json<{ name: string }>('/hub/api/people/sign-in', { method: 'POST', body: JSON.stringify({ line, ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) }) });
  }

  /** Forget someone whose keys were deleted, with the workspaces kept for them; refused where one has work only here. */
  async forgetPerson(folder: string, force = false): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.json('/hub/api/people/forget', { method: 'POST', body: JSON.stringify({ folder, force }) });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }

  async switchPerson(folder: string | null, o: { remove?: boolean; force?: boolean; deleteKeys?: boolean; succeed?: boolean } = {}): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.json('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder, ...o }) });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }

  /** Take a workspace off the list: its folder stays, or (`putAway`, 0545) goes to the Trash, else is kept thirty days. Where it went. */
  async remove(id: string, o: { putAway?: boolean } = {}): Promise<PutAway | null> {
    return (await this.json<{ went?: PutAway }>(`/hub/api/workspaces/${encodeURIComponent(id)}${o.putAway ? '?folder=away' : ''}`, { method: 'DELETE' })).went ?? null;
  }

  /** Delete a workspace you are alone in (0545): on all your computers, each folder put away. Refused (409) in words for people. */
  async deleteWorkspace(id: string): Promise<PutAway | null> {
    return (await this.json<{ went?: PutAway | null }>(`/hub/api/workspaces/${encodeURIComponent(id)}/delete`, { method: 'POST' })).went ?? null;
  }

  /** Why a workspace may not be deleted (0545), in words for people; null where it may. */
  async whyNotDelete(id: string): Promise<string | null> {
    return (await this.json<{ why: string | null }>(`/hub/api/workspaces/${encodeURIComponent(id)}/delete`)).why;
  }

  /** Whether this device holds work of a workspace no other device is known to hold (0545). */
  async onlyHere(id: string): Promise<boolean> {
    return (await this.json<{ onlyHere: boolean }>(`/hub/api/workspaces/${encodeURIComponent(id)}/only-here`)).onlyHere;
  }

  /** Move a workspace's folder out of one a cloud storage service keeps, into the hub's folder for new workspaces (0103). */
  /** A workspace whose folder is gone, found where the person says it went (0700 step 3): refused (409) where that folder is not its own. */
  async found(id: string, path: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>(`/hub/api/workspaces/${encodeURIComponent(id)}/found`, { method: 'POST', body: JSON.stringify({ path }) })).workspace;
  }

  async move(id: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>(`/hub/api/workspaces/${encodeURIComponent(id)}/move`, { method: 'POST' })).workspace;
  }

  /**
   * Move a file or folder of one workspace into a folder ('' the top) of another (0393): where it went, the documents
   * left linking to it, others' own files beside it that stayed, and what the components there did as it arrived (0798).
   */
  moveAcross(from: string, path: string, to: string, folder: string) {
    return this.json<{ path: string; left: string[]; stayed: string[]; notes?: string[] }>('/hub/api/move', { method: 'POST', body: JSON.stringify({ from, path, to, folder }) });
  }

  /** Several files and folders chosen together (0150) moved so, at once: each checked before any goes. */
  moveAllAcross(from: string, paths: string[], to: string, folder: string) {
    return this.json<{ paths: string[]; left: string[]; stayed: string[]; notes?: string[] }>('/hub/api/move', { method: 'POST', body: JSON.stringify({ from, paths, to, folder }) });
  }

  /**
   * A document of one workspace imported into another (0415), for a link to it: the import's path there, the id a
   * link names it by, and whether it was imported before.
   */
  importAcross(from: string, path: string, to: string, by: { name: string; email?: string; color?: string }) {
    return this.json<{ path: string; id: string; already: boolean }>('/hub/api/import', { method: 'POST', body: JSON.stringify({ from, path, to, by }) });
  }

  /** How an import in a workspace stands against the workspace it is from (0415, step 2); null where this device does not hold that. */
  async importStanding(workspace: string, path: string): Promise<ImportStanding | null> {
    const q = new URLSearchParams({ workspace, path });
    return (await this.json<{ standing: ImportStanding | null }>(`/hub/api/import?${q}`)).standing;
  }

  /** An import taken again from the workspace it is from, as the document is committed there now (0415, step 2). */
  updateImport(workspace: string, path: string, by: { name: string; email?: string; color?: string }) {
    return this.json<{ commit: string; changed: boolean }>('/hub/api/import/update', { method: 'POST', body: JSON.stringify({ workspace, path, by }) });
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

