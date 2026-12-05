// Navigation as the core gives it (docs/decisions/0087-navigation-is-made-of-components.md):
// what layouts and navigation views are given, made from what the app knows and
// does. The core draws none of it: a layout places the workspace, its
// connection, the core's menus and the views; a view shows the files; what is
// done to files is the core's (FileActions.vue). With no layout that gives
// navigation, the core's own menu at the upper left (FallbackMenu.vue).
import type { ConnectionInfo, FeatureClientContext, FeatureMenuItem, FileMark, FolderTabFrame, LayoutContext, NavigationContext, NavigationFile, NavigationRegion, OpenIn, PageTabFrame, TabNavigation, WorkspaceMenuItem } from '@kuraa/feature-kit/client';
import type { Json } from '@kuraa/feature-kit';
import type { FileIcon } from '@kuraa/kernel';
import { ApiError, type HostApi } from './api.js';
import type { EditorStatus, WorkspaceLink } from './types.js';
import { connectionLabel, S } from './strings.js';
import { syncTrouble } from './syncTrouble.js';
import type { ViewNavigation } from '@kuraa/sidebar/contract';

/** What the app gives navigation: its state, as it is now, and what it does. */
export interface NavigationApp {
  workspace(): ReturnType<LayoutContext['workspace']>;
  connection(): ConnectionInfo;
  workspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[]): void;
  menu(at: HTMLElement, items: WorkspaceMenuItem[]): void;
  settings(): void;
  syncTrouble(): void;
  newMenu(at: HTMLElement): void;
  newMenuOpen(): boolean;
  newDocument(): void;
  newDocumentKeys(): string;
  newDocumentIn(): string;
  hideNavigation(): void;
  showNavigation(): void;
  navigationHidden(): boolean;
  navigationKeys(): string;
  search: LayoutContext['search'];
  mountSearch: LayoutContext['mountSearch'];
  onSearchAsked: LayoutContext['onSearchAsked'];
  onViewAsked: LayoutContext['onViewAsked'];
  blank(): void;
  panelButtons(): ReturnType<LayoutContext['panelButtons']>;
  askPanel(feature: string, id: string): void;
  views(): ReturnType<LayoutContext['views']>;
  workspaceName(): string;
  files(): NavigationFile[];
  folders(): ReturnType<NavigationContext['folders']>;
  selected(): string | null;
  open(path: string, o?: { in?: OpenIn }): void;
  openConflicts(path: string): void;
  prefetch(path: string | null, now?: boolean): void;
  newFile(folder?: string): Promise<string | null>;
  newFolder(parent?: string): void;
  addFiles(folder: string, files: File[], paths?: string[]): Promise<string[]>;
  rename(path: string): void;
  renameInPlace(path: string, name: string): Promise<string | null>;
  remove(path: string): void;
  move(path: string, folder: string): void;
  order(folder: string): string[] | null;
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  sortByName(folder: string): void;
  marks(path: string): FileMark[];
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  shownFolder(): string | null;
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  shownFiles(): string[] | null;
  fileMenu(path: string, at: { x: number; y: number }): void;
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
 * What navigation is told: layouts of the workspace and what they place changing; views of the files changing, and
 * places to show; navigation shown again after being put away (a surface's `onShown`, 0417 §2).
 */
export interface NavigationEvents {
  layout: Listeners;
  files: Listeners;
  reveal: Listeners<[path: string, from?: string]>;
  shown: Listeners;
}

export const navigationEvents = (): NavigationEvents => ({ layout: new Listeners(), files: new Listeners(), reveal: new Listeners(), shown: new Listeners() });

/** What a layout is given: its feature's context, and the core's navigation. */
export function layoutContext(base: FeatureClientContext, app: NavigationApp, events: NavigationEvents): LayoutContext {
  return { ...base, ...navigationRegion(app, events) };
}

/** The core's navigation, as a surface in the navigation region's frame has it (0417 §2), and a layout beside its context. */
export function navigationRegion(app: NavigationApp, events: NavigationEvents): NavigationRegion {
  return {
    workspace: () => app.workspace(),
    connection: () => app.connection(),
    onChange: (fn) => events.layout.add(fn),
    workspaceMenu: (at, more) => app.workspaceMenu(at, more),
    menu: (at, items) => app.menu(at, items),
    settings: () => app.settings(),
    syncTrouble: () => app.syncTrouble(),
    newMenu: (at) => app.newMenu(at),
    newMenuOpen: () => app.newMenuOpen(),
    newDocument: () => app.newDocument(),
    newDocumentKeys: () => app.newDocumentKeys(),
    newDocumentIn: () => app.newDocumentIn(),
    search: () => app.search(),
    mountSearch: (element, field) => app.mountSearch(element, field),
    onSearchAsked: (fn) => app.onSearchAsked(fn),
    onViewAsked: (fn) => app.onViewAsked(fn),
    panelButtons: () => app.panelButtons(),
    askPanel: (feature, id) => app.askPanel(feature, id),
    views: () => app.views(),
    move: (path, folder) => app.move(path, folder),
    hideNavigation: () => app.hideNavigation(),
    showNavigation: () => app.showNavigation(),
    navigationHidden: () => app.navigationHidden(),
    navigationKeys: () => app.navigationKeys(),
  };
}

/** What a navigation view is given: its feature's context, and navigation's. */
export function navigationContext(base: FeatureClientContext, app: NavigationApp, events: NavigationEvents): NavigationContext {
  return { ...base, ...tabNavigation(app, events) };
}

/** What navigation gives a view (`sidebar.views`, 0417 §1), beside its own component's context: navigation's own. */
export const viewNavigation = (app: NavigationApp, events: NavigationEvents): ViewNavigation => tabNavigation(app, events);

/** Navigation's own, without a feature's context: what a view is given beside it, and a tab (0417 §1: `shell.tabs`). */
export function tabNavigation(app: NavigationApp, events: NavigationEvents): TabNavigation {
  return {
    workspaceName: () => app.workspaceName(),
    workspaceId: () => app.workspace().id,
    files: () => app.files(),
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
    addFiles: (folder, files, paths) => app.addFiles(folder, files, paths),
    rename: (path) => app.rename(path),
    renameInPlace: (path, name) => app.renameInPlace(path, name),
    remove: (path) => app.remove(path),
    move: (path, folder) => app.move(path, folder),
    order: (folder) => app.order(folder),
    place: (path, folder, names) => app.place(path, folder, names),
    sortByName: (folder) => app.sortByName(folder),
    marks: (path) => app.marks(path),
    showFolder: (folder, view, o) => app.showFolder(folder, view, o),
    shownFolder: () => app.shownFolder(),
    showFiles: (paths, view, o) => app.showFiles(paths, view, o),
    shownFiles: () => app.shownFiles(),
    fileMenu: (path, at) => app.fileMenu(path, at),
    icon: (file) => app.icon(file),
  };
}

/** What a folder's tab is given (0096; 0417 §1: `shell.tabs`): the folder it shows, the views it may switch to, and navigation's. */
export function folderTab(app: NavigationApp, events: NavigationEvents, shown: { folder: string; key: string; views: () => { key: string; label: string }[]; selection?: string[] | null }): FolderTabFrame {
  return {
    folder: () => shown.folder,
    selection: () => shown.selection ?? null,
    viewKey: () => shown.key,
    folderViews: () => shown.views(),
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

/**
 * How a workspace syncs, asked of its host: its other devices (how many are
 * connected), its online copies (the saves they lack, whether one is syncing),
 * and what keeps it from syncing as it should (0377). The open workspace's,
 * every few seconds; the others', as the workspaces' menu opens (0101).
 */
export async function loadWorkspaceLink(api: HostApi): Promise<WorkspaceLink> {
  try {
    const [peers, syncs] = await Promise.all([api.peers(), api.syncs().catch(() => null)]);
    const devices = peers.enabled ? peers.devices.filter((d) => !d.related) : [];
    const targets = syncs?.syncs.flatMap((s) => s.targets) ?? [];
    return {
      reachable: true,
      devices: devices.length ? { online: devices.filter((d) => d.online).length, total: devices.length, servers: devices.filter((d) => d.server).length } : null,
      online: targets.length ? { pending: targets.reduce((n, t) => n + (t.pending ?? 0), 0), busy: targets.some((t) => t.busy), failed: syncs?.syncs.find((s) => s.targets.some((t) => t.error))?.id ?? null } : null,
      trouble: syncTrouble(peers, targets),
    };
  } catch (e) {
    // Answered, but refused (not allowed here, say): reachable all the same.
    return { reachable: e instanceof ApiError && e.status > 0, devices: null, online: null, trouble: [] };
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

/**
 * How the open document is connected, or with none open the host (green while
 * it answers: it goes on syncing then too), in words, with who else is here and
 * how the workspace syncs.
 */
export function connectionInfo(status: EditorStatus | null, hasDocument: boolean, link: WorkspaceLink | null): ConnectionInfo {
  const state: ConnectionInfo['state'] = hasDocument ? status?.connection ?? 'connecting' : !link ? 'connecting' : link.reachable ? 'connected' : 'disconnected';
  // You once, though the document is open in more than one pane (0178: each in its room).
  const all = hasDocument ? status?.peers ?? [] : [];
  const peers = all.filter((p, i) => !p.self || all.findIndex((q) => q.self) === i);
  const others = peers.filter((p) => !p.self);
  const label = hasDocument ? connectionLabel(state) : !link ? connectionLabel('connecting') : link.reachable ? S.connection.host : S.connection.noHost;
  const syncing = link ? syncLines(link) : [];
  const first = others.length ? `${label} · ${S.connection.here(others.length)}: ${others.map((p) => p.name || S.common.anonymous).join(', ')}` : label;
  return {
    state,
    label,
    title: [first, ...syncing, ...(link?.trouble.length ? [S.syncTrouble.more] : [])].join('\n'),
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
