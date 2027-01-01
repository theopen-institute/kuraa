// What the features' runtime is given of the app (featureHost.ts `FeatureHostOptions`, 0082, 0417), made out of App.vue
// (0831 R9): from the window's shared state (0635: the hub and the host, whether the workspace is open, saying a
// note, the open document, the files by path, the file list asked again) and the parts of the composables the features
// reach through it. The features' runtime is made early, as most of the window's composables need it: what is made after
// it is given as a function, read as each member is called.
import type { Ref } from 'vue';
import type { DocumentType, TypeRegistry } from '@kuraa-writer/kernel';
import type { NameInFiles, OpenDocument, OpenIn } from '@kuraa-writer/page-kit';
import type { EditorCommandRun } from './folderViews.js';
import type { FeatureSettings, Json } from '@kuraa-writer/feature-kit';
import type { HostApi } from './api.js';
import type { DeviceBudget } from './budget.js';
import type { FeatureHostOptions } from './featureHost.js';
import type { NavigationApp } from './navigation.js';
import type { ShellState } from './shellState.js';

/** What the features' runtime is given as App.vue had it: passed through. */
type Given = Omit<FeatureHostOptions, 'hub' | 'api' | 'ready' | 'notify' | 'budget' | 'onBudget' | 'you' | 'author' | 'nameInFiles' | 'openFile' | 'onCommandListChange' | 'moveFile' | 'deleteFile' | 'filesChanged' | 'showPage' | 'shownPage' | 'order' | 'folderIcon' | 'setFolderIcon' | 'place' | 'newFile' | 'addFiles' | 'documentShown' | 'documentPath' | 'versionShown' | 'fileShown' | 'committed' | 'marksChanged' | 'panelAsked' | 'documentView' | 'editorShown' | 'runEditorCommand' | 'showNavigation' | 'hideNavigation' | 'navigationShown' | 'typeOf' | 'runInfo'>;

/** What the shared state does not give. */
export interface FeatureAppParts extends Given {
  /** What the device may spend now (0389), and being told when it changes (budget.ts). */
  budget: DeviceBudget;
  /** Your settings (you.ts): each feature's kept with them (0205, part 4). */
  you: () => {
    featureSettings(feature: string): FeatureSettings;
    setFeatureSettings(feature: string, settings: FeatureSettings | null): void;
    onFeatureSettings(fn: (feature: string) => void): () => void;
  };
  /** Your name as the author of the files you export (0458), and whether it is put in (0484): the renders' (nameInFiles.ts). */
  nameInFiles: { author(): string | null; service: NameInFiles };
  /** A file opened at a range of its text; told when what can be done may have changed (0369, step 4). */
  openAtText: (p: string, at?: { from: number; to: number }, how?: OpenIn) => Promise<void>;
  commandListeners: Set<() => void>;
  /** Where files are renamed and deleted (renames.ts: the host, a rename on its way followed). */
  filesApi: () => HostApi;
  /** A component's page shown in the main area (folderViews.ts), the one shown; Settings open, and closed. */
  showPage: (feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }) => boolean;
  mainPage: () => { key: string; arg: Json } | null;
  settingsOpen: () => boolean;
  closeSettings: () => void;
  /** Navigation as the app gives it (navApp.ts): its order and place, ＋'s new document, files added. */
  nav: () => NavigationApp;
  /** The open document: its type, the version shown in its place, as its surface gives it; a file shown as it is (0198). */
  type: () => DocumentType | undefined;
  viewing: () => unknown;
  document: () => OpenDocument | null;
  /** What the folder view shown does an editor's commands with, where it has editors in it (1116). */
  folderEditor: () => EditorCommandRun | null;
  /** The document that view says is worked in (1155). */
  folderDocument: () => OpenDocument | null;
  shownAt: (p: string) => unknown;
  /** Goes up as the history moves, and as features' marks on files change (0093). */
  historyKey: Ref<number>;
  marksAsked: Ref<number>;
  /** Folders' own icons (1131), by folder. */
  folderIcons: () => Record<string, string>;
  /** The ⋯ menu, closed as a panel is asked for. */
  docMenu: Ref<unknown>;
  /** Navigation's column put away or shown (0168). */
  navHidden: () => boolean;
  setNavHidden: (hidden: boolean) => void;
  /** The document types: those of the files listed, and those the host has on, by a file's name. */
  registry: () => TypeRegistry;
  hostRegistry: () => TypeRegistry;
}

export function makeFeatureApp(state: ShellState, parts: FeatureAppParts): FeatureHostOptions {
  const { budget, you, nameInFiles, openAtText, commandListeners, filesApi, showPage, mainPage, settingsOpen, closeSettings, nav, type, viewing, document, folderEditor, folderDocument, shownAt, historyKey, marksAsked, folderIcons, docMenu, navHidden, setNavHidden, registry, hostRegistry, ...given } = parts;
  const path = () => state.path.value;
  return {
    ...given,
    // The features for you and for this device, with no workspace open too (0417 §10).
    hub: () => state.hubApi.value,
    budget: () => budget.budget(),
    onBudget: (fn) => budget.onBudget(fn),
    // Each feature's settings for you (0205, part 4), kept with your settings (asked once the page has started).
    you: {
      get: (feature) => you().featureSettings(feature),
      set: (feature, settings) => you().setFeatureSettings(feature, settings),
      on: (fn) => you().onFeatureSettings(fn),
    },
    api: state.api,
    ready: state.ready,
    // What the open workspace's host runs, and where (0368): `kuraa.running`'s (1000 M2).
    runInfo: () => state.workspace.value?.run,
    // Your name as the author of the files you export (0458), unless you turned it off; whether it is put in, shown and
    // changed where you export (0484): the renders' (nameInFiles.ts).
    author: () => nameInFiles.author(),
    nameInFiles: nameInFiles.service,
    notify: state.notify,
    openFile: (p, at, how) => void openAtText(p, at, how?.in),
    onCommandListChange: (fn) => {
      commandListeners.add(fn);
      return () => commandListeners.delete(fn);
    },
    moveFile: async (from, to) => {
      await filesApi().renameFile(from, to);
      await state.refreshTree();
    },
    // A page a component shows from Settings (0586: Shapes' "Show the shapes…") is shown, Settings giving way to it.
    showPage: (feature, page, arg, o) => {
      const shown = showPage(feature, page, arg, o);
      if (shown && settingsOpen()) closeSettings();
      return shown;
    },
    shownPage: (feature) => {
      const m = mainPage();
      return m?.key.startsWith(`${feature}:`) ? { page: m.key.slice(feature.length + 1), arg: m.arg } : null;
    },
    filesChanged: () => void state.refreshTree(),
    // Navigation's order and place, and ＋'s new document (0147): every feature's, as navigation's.
    order: (folder) => nav().order(folder),
    folderIcon: (folder) => folderIcons()[folder.replace(/\/+$/, '')] ?? null,
    setFolderIcon: async (folder, icon) => {
      await filesApi().setFolderIcon(folder, icon);
      await state.refreshTree();
    },
    place: (p, folder, names) => nav().place(p, folder, names),
    newFile: (folder) => nav().newFile(folder),
    addFiles: (folder, files, paths, emptyFolders) => nav().addFiles(folder, files, paths, emptyFolders),
    deleteFile: async (p) => {
      const api = filesApi();
      const { undo } = await api.deleteFile(p);
      await state.refreshTree();
      if (!undo) return null;
      return async () => {
        await api.restoreDeleted(undo);
        await state.refreshTree();
      };
    },
    documentShown: () => !!(path() ? type() && !viewing() : folderDocument()),
    documentPath: () => (path() ? (type() && !viewing() ? path() : null) : folderDocument()?.path ?? null),
    // A version of the open document shown in its place, where History's panel stays (0317).
    versionShown: () => !!(path() && type() && viewing()),
    committed: () => void historyKey.value++,
    // A file shown as it is (0198: a PDF), where panels that say so are shown too (0214).
    fileShown: () => {
      const p = path();
      return !!(p && !type() && shownAt(p));
    },
    panelAsked: () => (docMenu.value = null),
    // A surface opened over an editor with none named or focused goes over the open document's (0417 §2); one in the
    // navigation region opened, closed, is navigation shown, put away.
    documentView: () => document()?.view() ?? null,
    showNavigation: () => setNavHidden(false),
    hideNavigation: () => setNavHidden(true),
    navigationShown: () => !navHidden(),
    // In the open document's editor, or in one of the folder view's shown (1116).
    editorShown: () => !!(path() && type() && !viewing()) || !!folderEditor(),
    runEditorCommand: (feature, id) => (path() ? !viewing() && document()?.run(feature, id) : folderEditor()?.(feature, id)),
    // A feature's marks on files changed (0093): navigation asks for them again.
    marksChanged: () => void marksAsked.value++,
    // A file's type (0123): as the file list says it, else as its name says it, among the types the host has on.
    typeOf: (p) => {
      const id = state.fileByPath.value.get(p)?.type;
      return id !== undefined ? (id ? registry().get(id) : undefined) : hostRegistry().resolve(p);
    },
  };
}
