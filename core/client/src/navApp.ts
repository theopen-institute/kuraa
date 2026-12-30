// What the app gives navigation (navigation.ts `NavigationApp`, 0087; 0417 §2), made out of App.vue (0831 R9): from the
// window's shared state (0635: the workspace open and the hub's, the files by path, the open document, the host, the new
// documents with no file yet, a file opened, the file list asked again, the battery) and the parts of the composables
// that draw navigation, make files and show folders. Each member reads the app as it is when called.
import type { ConnectionInfo, OpenIn } from '@kuraa-writer/page-kit';
import type { FeatureHost } from './featureHost.js';
import { outermost } from './fileOps.js';
import { APP_KEYS } from './keys.js';
import { viewNavigation, type NavigationApp, type NavigationEvents, type Prefetcher } from './navigation.js';
import type { ShellState } from './shellState.js';
import { S } from './strings.js';

/** What the shared state does not give. */
export interface NavAppParts {
  fh: FeatureHost;
  events: NavigationEvents;
  /** The open workspace's name as the window says it, and the light beside it (0662). */
  title: () => string;
  connection: () => ConnectionInfo;
  workspaceMenu: NavigationApp['workspaceMenu'];
  /** Settings opened at You (0304, 0483); the sync light's warning pressed (0377). */
  settings: () => void;
  syncTrouble: () => void;
  /** ＋'s new document, the folder it is made in, and whether you may make one there (0508). */
  newDocument: () => void;
  newDocumentIn: () => string;
  mayMakeHere: () => boolean;
  blank: () => void;
  /** Navigation's column put away or shown (0168), a drawer at a phone's width (0294), the room for the window's buttons (0565). */
  navHidden: () => boolean;
  setNavHidden: (hidden: boolean) => void;
  drawer: () => boolean;
  windowButtons: () => number;
  /** The files as the tree lists them, a new document's row before it has a file among them (0378); folders with rules (0069); folders' orders (0093). */
  treeFiles: NavigationApp['files'];
  folders: NavigationApp['folders'];
  orders: () => Record<string, string[]>;
  openConflicts: (p: string) => void;
  /** A file shown as it is (0198): no room to get ready. */
  shownAt: (p: string) => unknown;
  /** Asking for a file's room ahead; not while the device saves its data (0389). */
  prefetcher: Prefetcher;
  savingData: () => boolean;
  addFiles: NavigationApp['addFiles'];
  icon: NavigationApp['icon'];
  /** A folder's view, or files chosen together, shown in the main area (folderViews.ts), and which is. */
  showFolder: (folder: string, view?: string, how?: OpenIn) => boolean;
  showFiles: (paths: string[], view?: string, how?: OpenIn) => boolean;
  shownFolderView: () => { folder: string; paths?: string[] | undefined } | null | undefined;
}

export function makeNavApp(state: ShellState, parts: NavAppParts): NavigationApp {
  const { fh, events } = parts;
  /** What is done to files (fileOps.ts): those of the workspace open. */
  const files = () => state.fileOps();
  const draft = (p: string) => state.drafts().has(p);
  /** What a move takes: the one moved, or all those with it (1118), none in a folder among them; not a draft (0378), which has no file yet. */
  const moving = (p: string, together?: readonly string[]) => outermost(together?.length ? together : [p]).filter((x) => !draft(x));
  const app: NavigationApp = {
    workspace: () => ({ name: parts.title(), open: state.ready.value, menu: !!state.hub.value, id: state.ready.value ? (state.chosen.value ?? undefined) : undefined, search: state.workspace.value?.parameters?.search ?? 'view' }),
    connection: () => parts.connection(),
    workspaceMenu: (at, more, o) => parts.workspaceMenu(at, more, o),
    // The sidebar's ⚙ (0304): at You, as everywhere a section isn't asked for (0483).
    settings: () => parts.settings(),
    syncTrouble: () => parts.syncTrouble(),
    newMenu: (at, first) => files().newMenu(at, first),
    newMenuOpen: () => files().newMenuOpen.value,
    newDocument: () => parts.newDocument(),
    newDocumentKeys: () => APP_KEYS.newDocument,
    newDocumentIn: () => parts.newDocumentIn(),
    mayMakeHere: () => parts.mayMakeHere(),
    newNamed: (title) => files().createNamed(title, parts.newDocumentIn()),
    hideNavigation: () => parts.setNavHidden(true),
    showNavigation: () => parts.setNavHidden(false),
    navigationHidden: () => parts.navHidden(),
    navigationKeys: () => APP_KEYS.navigation,
    navigationButton: () => false,
    windowButtons: () => parts.windowButtons(),
    search: () => {
      const s = fh.search.value?.spec;
      return s ? { placeholder: s.placeholder, hint: s.hint, keys: fh.commands.value.find((c) => c.search)?.keys, empty: s.empty } : null;
    },
    mountSearch: (element, field) => fh.mountSearch(element, field),
    onSearchAsked: (fn) => fh.onSearchAsked(fn),
    onViewAsked: (fn) => fh.onViewAsked(fn),
    blank: () => parts.blank(),
    panelButtons: () => fh.panelButtons.value,
    askPanel: (feature, id) => fh.askPanel(feature, id),
    views: () => fh.views.value.map(({ active, view }) => ({
      key: `${active.feature.id}:${view.id}`,
      label: view.label,
      icon: view.icon,
      keys: fh.commands.value.find((c) => c.feature === active.feature.id && c.view === view.id)?.keys,
      // Whose it is (0429): the person's places (the Library, Devices) beside the workspaces; else the workspace's.
      scope: view.scope === 'person' ? 'person' as const : 'workspace' as const,
      mount: (el: HTMLElement) => view.mount(el, viewNavigation(app, events)),
    })),
    workspaceName: () => state.workspace.value?.name ?? S.app.files,
    // With a new document's row before it has a file (0378).
    files: () => parts.treeFiles(),
    // Open, and its first file list not come (0911): workspaceTree.ts sets the workspace with the list.
    filesComing: () => state.ready.value && !state.editingSettings.value && state.workspace.value === null,
    folders: () => parts.folders(),
    selected: () => state.path.value,
    // A click in the file tree (0192): in place of what the active pane shows; with ⌘ a tab of its own, with ⌥ beside. A
    // file the list does not have yet (just made by a view: a notebook brought in or linked, 0191): the list as the host
    // has it first, so its type is known.
    open: (p, how) => {
      // At a phone's width (0294) the drawer goes, the file already shown or not.
      if (parts.drawer()) parts.setNavHidden(true);
      if (state.fileByPath.value.has(p)) state.select(p, { in: how?.in });
      else void state.refreshTree().then(() => state.select(p, { in: how?.in }));
    },
    openConflicts: (p) => parts.openConflicts(p),
    // A file shown as it is (0198) has no room to get ready.
    // Nor a new document's row before it has a file (0378): it is open already.
    // Not while the device saves its battery or its data (0389): a room opened on a hover is a guess.
    prefetch: (p, now) => (p && (parts.shownAt(p) || draft(p)) ? undefined : state.savingBattery() || parts.savingData() ? undefined : parts.prefetcher.prefetch(state.api.value, p, state.path.value, now)),
    newFile: (folder) => files().create(folder),
    newFolder: (parent) => void files().newFolder(parent),
    addFiles: (folder, dropped, paths, emptyFolders) => parts.addFiles(folder, dropped, paths, emptyFolders),
    copyInto: (paths, folder) => files().copyInto(paths.filter((p) => !draft(p)), folder),
    // A new document's row before it has a file (0378) is only to show where it will be: nothing is done to it there.
    rename: (p) => (draft(p) ? undefined : files().rename(p)),
    renameInPlace: async (p, name) => (draft(p) ? null : files().renameInPlace(p, name)),
    remove: (p) => void (draft(p) ? undefined : files().removeChosen(p)),
    move: (p, folder, together) => {
      const going = moving(p, together);
      if (going.length) void state.movedAtOnce(going, folder, null, () => files().moveAll(going, folder));
    },
    order: (folder) => parts.orders()[folder.replace(/\/+$/, '')] ?? null,
    place: (p, folder, names, together) => {
      const going = moving(p, together);
      return going.length ? state.movedAtOnce(going, folder, names, () => files().moveAll(going, folder, names)) : Promise.resolve(false);
    },
    sortByName: (folder) => void files().sortByName(folder),
    marks: (p) => fh.fileMarks(p),
    fileMenu: (p, at, together) => (draft(p) ? undefined : files().fileMenu(p, at, together?.filter((x) => !draft(x)))),
    icon: (f) => parts.icon(f),
    // At a phone's width (0294) the drawer goes once a folder's view is shown, as for a file: the one already shown too,
    // where nothing else would close it (it closes as what is shown changes). Not where none is (the tree opens the
    // folder instead).
    showFolder: (folder, key, how) => {
      const shown = parts.showFolder(folder, key, how?.in);
      if (shown && parts.drawer()) parts.setNavHidden(true);
      return shown;
    },
    shownFolder: () => {
      const v = parts.shownFolderView();
      return v && !v.paths ? v.folder : null;
    },
    showFiles: (paths, key, how) => {
      const shown = parts.showFiles(paths, key, how?.in);
      if (shown && parts.drawer()) parts.setNavHidden(true);
      return shown;
    },
    shownFiles: () => parts.shownFolderView()?.paths ?? null,
  };
  return app;
}
