// Navigation as the core gives it (docs/decisions/0087-navigation-is-made-of-components.md; 0417 §2): what a surface in
// the navigation region, the views and the tabs are given, made from what the app knows and does. The core draws none
// of it: navigation places the workspace, its connection, the core's menus and the views; a view shows the files; what
// is done to files is the core's (FileActions.vue). With no surface that gives navigation, the core's own menu at the
// upper left (FallbackMenu.vue).
import type { ConnectionInfo, FeatureMenuItem, FileMark, FolderTabFrame, NavigationFile, NavigationRegion, OpenIn, PageTabFrame, TabNavigation, ViewNavigation, WindowMenuItem, WorkspaceMenuItem } from '@kuraa-writer/page-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { FileIcon } from '@kuraa-writer/kernel';
import { ApiError, type BackupsInfo, type HostApi, type PeersInfo } from './api.js';
import type { HistoryWait } from '@kuraa-writer/core-routes';
import { copiesNews } from './claims.js';
import type { RoomStatus, WorkspaceLink } from './types.js';
import { connectionLabel, S } from './strings.js';
import { healthOf, syncStateOf, troubleOf } from './syncTrouble.js';

/** What the app gives navigation: its state, as it is now, and what it does. */
export interface NavigationApp {
  workspace(): ReturnType<NavigationRegion['workspace']>;
  connection(): ConnectionInfo;
  workspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[], o?: { chosen?(id: string): void; workspacesOnly?: boolean; settings?: boolean }): void;
  settings(): void;
  syncTrouble(): void;
  newMenu(at: HTMLElement, first?: WindowMenuItem[]): void;
  newMenuOpen(): boolean;
  newDocument(): void;
  newDocumentKeys(): string;
  newDocumentIn(): string;
  /** Whether you may make a file where `newDocument` makes one (0508). */
  mayMakeHere(): boolean;
  /** A document made by its title there and opened (1108). */
  newNamed(title: string): Promise<boolean>;
  hideNavigation(): void;
  showNavigation(): void;
  navigationHidden(): boolean;
  navigationKeys(): string;
  /** Whether the window's row has navigation's button (0514). */
  navigationButton(): boolean;
  /** Room at navigation's top line for the window's own buttons, in px (0565). */
  windowButtons(): number;
  search: NavigationRegion['search'];
  mountSearch: NavigationRegion['mountSearch'];
  onSearchAsked: NavigationRegion['onSearchAsked'];
  onViewAsked: NavigationRegion['onViewAsked'];
  blank(): void;
  panelButtons(): ReturnType<NavigationRegion['panelButtons']>;
  askPanel(feature: string, id: string): void;
  views(): ReturnType<NavigationRegion['views']>;
  workspaceName(): string;
  files(): NavigationFile[];
  /** The workspace's files asked for and not come yet (0911). */
  filesComing(): boolean;
  folders(): ReturnType<TabNavigation['folders']>;
  selected(): string | null;
  open(path: string, o?: { in?: OpenIn }): void;
  openConflicts(path: string): void;
  prefetch(path: string | null, now?: boolean): void;
  newFile(folder?: string): Promise<string | null>;
  newFolder(parent?: string): void;
  addFiles(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
  copyInto(paths: string[], folder: string): Promise<string[]>;
  rename(path: string): void;
  renameInPlace(path: string, name: string): Promise<string | null>;
  remove(path: string): void;
  move(path: string, folder: string, together?: readonly string[]): void;
  order(folder: string): string[] | null;
  place(path: string, folder: string, names: string[], together?: readonly string[]): Promise<boolean>;
  sortByName(folder: string): void;
  marks(path: string): FileMark[];
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  shownFolder(): string | null;
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  shownFiles(): string[] | null;
  fileMenu(path: string, at: { x: number; y: number }, together?: readonly string[]): void;
  icon(file: NavigationFile): FileIcon | undefined;
}

/** Listeners, told in turn; one that throws is said in the console and the rest still told. */
export class Listeners<A extends unknown[] = []> {
  private readonly set = new Set<(...args: A) => void>();
  add(fn: (...args: A) => void): () => void {
    this.set.add(fn);
    return () => this.set.delete(fn);
  }
  tell(...args: A): void {
    for (const fn of [...this.set]) {
      try {
        fn(...args);
      } catch (e) {
        console.error('[kuraa] navigation failed on a change', e);
      }
    }
  }
}

/**
 * What navigation is told: the workspace and what navigation places changing (`layout`); views of the files changing
 * (one file edited alone, with it: 0835), and places to show; navigation shown again after being put away (a surface's
 * `onShown`, 0417 §2).
 */
export interface NavigationEvents {
  layout: Listeners;
  files: Listeners<[file?: NavigationFile]>;
  reveal: Listeners<[path: string, from?: string]>;
  shown: Listeners;
}

export const navigationEvents = (): NavigationEvents => ({ layout: new Listeners(), files: new Listeners(), reveal: new Listeners(), shown: new Listeners() });

/** The core's navigation, as a surface in the navigation region's frame has it (0417 §2). */
export function navigationRegion(app: NavigationApp, events: NavigationEvents): NavigationRegion {
  return {
    workspace: () => app.workspace(),
    connection: () => app.connection(),
    onChange: (fn) => events.layout.add(fn),
    workspaceMenu: (at, more, o) => app.workspaceMenu(at, more, o),
    settings: () => app.settings(),
    syncTrouble: () => app.syncTrouble(),
    newMenu: (at, first) => app.newMenu(at, first),
    newMenuOpen: () => app.newMenuOpen(),
    newDocument: () => app.newDocument(),
    newDocumentKeys: () => app.newDocumentKeys(),
    newDocumentIn: () => app.newDocumentIn(),
    mayMakeHere: () => app.mayMakeHere(),
    newNamed: (title) => app.newNamed(title),
    search: () => app.search(),
    mountSearch: (element, field) => app.mountSearch(element, field),
    onSearchAsked: (fn) => app.onSearchAsked(fn),
    onViewAsked: (fn) => app.onViewAsked(fn),
    panelButtons: () => app.panelButtons(),
    askPanel: (feature, id) => app.askPanel(feature, id),
    views: () => app.views(),
    move: (path, folder, together) => app.move(path, folder, together),
    hideNavigation: () => app.hideNavigation(),
    showNavigation: () => app.showNavigation(),
    navigationHidden: () => app.navigationHidden(),
    navigationKeys: () => app.navigationKeys(),
    navigationButton: () => app.navigationButton(),
    windowButtons: () => app.windowButtons(),
  };
}

/** What navigation gives a view (`shell.views`, 0424), beside its own component's context: navigation's own. */
export const viewNavigation = (app: NavigationApp, events: NavigationEvents): ViewNavigation => tabNavigation(app, events);

/** Navigation's own: what a view is given, and a tab (0417 §1: `shell.tabs`). */
export function tabNavigation(app: NavigationApp, events: NavigationEvents): TabNavigation {
  return {
    workspaceName: () => app.workspaceName(),
    workspaceId: () => app.workspace().id,
    files: () => app.files(),
    filesComing: () => app.filesComing(),
    folders: () => app.folders(),
    selected: () => app.selected(),
    onChange: (fn) => events.files.add(fn),
    onReveal: (fn) => events.reveal.add(fn),
    open: (path, o) => app.open(path, o),
    openConflicts: (path) => app.openConflicts(path),
    prefetch: (path, now) => app.prefetch(path, now),
    blank: () => app.blank(),
    newFile: (folder) => app.newFile(folder),
    newFolder: (parent) => app.newFolder(parent),
    addFiles: (folder, files, paths, emptyFolders) => app.addFiles(folder, files, paths, emptyFolders),
    copyInto: (paths, folder) => app.copyInto(paths, folder),
    rename: (path) => app.rename(path),
    renameInPlace: (path, name) => app.renameInPlace(path, name),
    remove: (path) => app.remove(path),
    move: (path, folder, together) => app.move(path, folder, together),
    order: (folder) => app.order(folder),
    place: (path, folder, names, together) => app.place(path, folder, names, together),
    sortByName: (folder) => app.sortByName(folder),
    marks: (path) => app.marks(path),
    showFolder: (folder, view, o) => app.showFolder(folder, view, o),
    shownFolder: () => app.shownFolder(),
    showFiles: (paths, view, o) => app.showFiles(paths, view, o),
    shownFiles: () => app.shownFiles(),
    fileMenu: (path, at, together) => app.fileMenu(path, at, together),
    icon: (file) => app.icon(file),
  };
}

/** What a folder's tab is given (0096; 0417 §1: `shell.tabs`): the folder it shows, the views it may switch to, and navigation's. */
export function folderTab(app: NavigationApp, events: NavigationEvents, shown: { folder: string; key: string; views: () => { key: string; label: string }[]; selection?: string[] | null; editorCommands: FolderTabFrame['editorCommands'] }): FolderTabFrame {
  return {
    folder: () => shown.folder,
    selection: () => shown.selection ?? null,
    viewKey: () => shown.key,
    folderViews: () => shown.views(),
    editorCommands: (run) => shown.editorCommands(run),
    navigation: tabNavigation(app, events),
  };
}

/** What a page's tab is given (0179; 0417 §1: `shell.tabs`): what it shows, and navigation's. */
export function pageTab(app: NavigationApp, events: NavigationEvents, arg: Json): PageTabFrame {
  return { arg: () => arg, navigation: tabNavigation(app, events) };
}

/** The views' items for ＋, each view's in turn. */
export function viewNewItems(items: (() => FeatureMenuItem[])[]): FeatureMenuItem[] {
  return items.flatMap((fn) => {
    try {
      return fn();
    } catch (e) {
      console.error('[kuraa] a navigation view could not add to ＋', e);
      return [];
    }
  });
}

/** A host's devices and people as a workspace's link reads them; not answered, whether it was refused (it is reachable) or not reached. */
export type LinkPeers = { info: PeersInfo } | { reachable: boolean };

/** What a workspace's link is read from: what its host answered of each (null where it did not answer). */
export interface LinkAnswers {
  peers: LinkPeers;
  backups: BackupsInfo | null;
  held: Awaited<ReturnType<HostApi['heldDeletions']>> | null;
  elsewhere: Awaited<ReturnType<HostApi['deletedElsewhere']>> | null;
  notKept: Awaited<ReturnType<HostApi['notKept']>> | null;
  history: Awaited<ReturnType<HostApi['historyChecked']>> | null;
}

/** Its devices and people, asked of a host for its link: never refused, saying instead whether it was reached. */
export function peersForLink(api: HostApi): Promise<LinkPeers> {
  // Answered, but refused (not allowed here, say): reachable all the same.
  return api.peers().then((info) => ({ info }), (e: unknown) => ({ reachable: e instanceof ApiError && e.status > 0 }));
}

/**
 * How a workspace syncs, asked of its host: its other devices (how many are
 * connected), its online copies (the saves they lack, whether one is syncing),
 * and what keeps it from syncing as it should (0377). The others', as the
 * workspaces' menu opens (0101); the open workspace's is read from the page's
 * queries (hostQueries.ts).
 */
export async function loadWorkspaceLink(api: HostApi): Promise<WorkspaceLink> {
  const [peers, backups, held, elsewhere, notKept, history] = await Promise.all([peersForLink(api), api.backups().catch(() => null), api.heldDeletions().catch(() => null), api.deletedElsewhere().catch(() => null), api.notKept().catch(() => null), api.historyChecked().catch(() => null)]);
  return linkFrom({ peers, backups, held, elsewhere, notKept, history });
}

/** How a workspace syncs, from what its host answered (loadWorkspaceLink, hostQueries.ts). */
export function linkFrom(answers: LinkAnswers): WorkspaceLink {
  const { backups, held, elsewhere, notKept, history } = answers;
  if (!('info' in answers.peers)) return { reachable: answers.peers.reachable, devices: null, online: null, state: null, trouble: [], health: null };
  const peers = answers.peers.info;
  try {
    const devices = peers.enabled ? peers.devices : [];
    const targets = backups?.backups ?? [];
    // How it syncs, as facts (0417 §6: `kuraa.sync-state`): what the warning reads.
    const state = syncStateOf(peers, targets);
    return {
      reachable: true,
      devices: devices.length ? { online: devices.filter((d) => d.online).length, total: devices.length, servers: devices.filter((d) => d.server).length } : null,
      online: targets.length ? { pending: targets.reduce((n, t) => n + (t.pending ?? 0), 0), busy: targets.some((t) => t.busy), failed: targets.find((t) => t.error)?.kind ?? null } : null,
      state,
      trouble: troubleOf(state),
      health: healthOf(state),
      heldDeletions: held?.held ?? [],
      deletedElsewhere: elsewhere?.notices ?? [],
      notKept: notKept?.files ?? [],
      historyProblem: history?.checked?.problem ?? null,
      copies: copiesNews(peers),
      backupWanted: (backups?.canManage && backups.wanted) || null,
    };
  } catch {
    return { reachable: false, devices: null, online: null, state: null, trouble: [], health: null };
  }
}

/**
 * How a workspace syncs, in words: a line for its devices, one for its online copy if it has one, then what keeps it
 * from syncing as it should (a backup's failed sync is said there, with why).
 */
export function syncLines(link: WorkspaceLink): string[] {
  if (!link.reachable) return [];
  const lines = [link.devices ? S.connection.devices(link.devices.online, link.devices.total, link.devices.servers) : S.connection.alone];
  const o = link.online;
  if (o && (o.busy || !o.failed)) lines.push(o.busy ? S.connection.onlineSyncing : o.pending ? S.connection.onlinePending(o.pending) : S.connection.onlineUpToDate);
  return [...lines, ...link.trouble];
}

/** How long nothing has come, connected, before a copy waiting for its history says so (0927). */
export const STALLED_MS = 30_000;

/**
 * A copy still waiting for its history (0846), in a heading and a line: what it waits for, as its host said; and how far
 * it has come, where its host counted it (0927), as a bar with its words. Connected, the line says that nothing has
 * come for a while where nothing has (STALLED_MS); all of it here, that it is being opened.
 */
export function waitingWords(waits: HistoryWait | undefined): NonNullable<ConnectionInfo['waiting']> {
  const why = waits?.why ?? 'devices';
  const c = waits?.came && waits.came.of > 0 ? waits.came : null;
  const all = !!c && c.came >= c.of;
  const W = S.workspaceSwitcher;
  const line = all && (why === 'arriving' || why === 'devices') ? W.allCame
    : c && !all && why === 'arriving' && c.quiet >= STALLED_MS ? W.stalled(c.quiet)
    : W.waitingFor(why, waits?.from);
  // Carried here sealed (0961): not waiting, nothing to come, said as what it is.
  if (why === 'sealed') return { heading: W.sealedHere, line };
  return { heading: W.waiting, line, ...(c ? { bar: { part: Math.min(1, Math.max(0, c.came / c.of)), words: W.cameOf(c.came, c.of) } } : {}) };
}

/**
 * How the open document is connected, or with none open the host (green while
 * it answers: it goes on syncing then too), in words, with who else is here and
 * how the workspace syncs.
 */
export function connectionInfo(status: RoomStatus | null, hasDocument: boolean, link: WorkspaceLink | null, waiting?: ConnectionInfo['waiting']): ConnectionInfo {
  const state: ConnectionInfo['state'] = hasDocument ? status?.connection ?? 'connecting' : !link ? 'connecting' : link.reachable ? 'connected' : 'disconnected';
  // You once, though the document is open in more than one pane (0178: each in its room).
  const all = hasDocument ? status?.peers ?? [] : [];
  const peers = all.filter((p, i) => !p.self || all.findIndex((q) => q.self) === i);
  const others = peers.filter((p) => !p.self);
  const label = hasDocument ? connectionLabel(state) : !link ? connectionLabel('connecting') : link.reachable ? S.connection.host : S.connection.noHost;
  const syncing = link ? syncLines(link) : [];
  const first = others.length ? `${label} · ${S.connection.here(others.length)}: ${others.map((p) => p.name || S.common.anonymous).join(', ')}` : label;
  // The light is how its syncing stands (0662): none while the host does not answer (the banner says that), nor where there is nothing to sync with.
  const sync = link?.reachable ? link.health ?? undefined : undefined;
  return {
    state,
    label,
    title: [...(sync ? [S.syncHealth[sync]] : []), first, ...syncing, ...(link?.trouble.length ? [S.syncTrouble.more] : [])].join('\n'),
    ...(sync ? { sync } : {}),
    ...(waiting ? { waiting } : {}),
    syncing,
    trouble: link?.reachable ? link.trouble : [],
    peers: peers.map((p) => `${p.name || S.common.anonymous}${p.self ? S.common.you : ''}`),
  };
}

const PREFETCH_HOVER_MS = 150;
const PREFETCH_AGAIN_MS = 60_000;

/**
 * Asking for a file's room ahead (the pointer rests on it, or is pressed on
 * it): the host gets it ready, and keeps it a while, so opening it needs no
 * waiting for that. Once a minute at most per file.
 */
export class Prefetcher {
  private readonly done = new Map<string, number>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private api: HostApi | null = null;

  prefetch(api: HostApi, path: string | null, selected: string | null, now = false): void {
    clearTimeout(this.timer);
    // Another workspace: its files are other files.
    if (api !== this.api) {
      this.done.clear();
      this.api = api;
    }
    if (!path || path === selected) return;
    const go = () => {
      const at = this.done.get(path);
      if (at !== undefined && Date.now() - at < PREFETCH_AGAIN_MS) return;
      this.done.set(path, Date.now());
      api.room(path).catch(() => this.done.delete(path));
    };
    if (now) go();
    else this.timer = setTimeout(go, PREFETCH_HOVER_MS);
  }

  stop(): void {
    clearTimeout(this.timer);
  }
}
