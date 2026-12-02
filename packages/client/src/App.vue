<script setup lang="ts">
// The client: a file tree, the main area's panes (0178: groups of tabs, split as people like, each a live editor
// or a folder's view), and a history sidebar that starts closed. Everything else is in the menu, so the page is
// mostly the document. The open document is the active pane's: menus, panels and keys are about it.
import { computed, getCurrentInstance, h, markRaw, nextTick, onBeforeUnmount, onMounted, reactive, ref, render, shallowReactive, shallowRef, useTemplateRef, watch, watchEffect } from 'vue';
import { Selection } from 'prosemirror-state';
import type { EditorView as PMView } from 'prosemirror-view';
import { browserStorage, otherVersion, type EmbeddedEditor as EmbeddedEditorHandle, type EmbedOptions, type OpenIn, type PaletteCommand, type WorkspaceMenuItem } from '@kuraa/feature-kit/client';
import { isShownType, TypeRegistry, workspacePath, type FormatType, type ShownType } from '@kuraa/kernel';
import type { Format, FormatEditor, FormatView } from '@kuraa/editor-kit';
import { ApiError, type CommitInfo, type FileAccess, type HubWorkspace, type NotRepository, type OutsideLinkView, type TreeFile, type WorkspaceInfo } from './api.js';
import { askConfirm, askText } from './ask.js';
import { chooseImages } from './chooseImages.js';
import { documentHeader } from './header.js';
import { isComplete, loadSettings, saveSettings, type Settings } from './settings.js';
import { loadEditorsOff, saveEditorsOff } from './editor-choices.js';
import { webShell } from './shell.js';
import { useWorkspaces } from './workspaces.js';
import { useYou, type YouKey } from './you.js';
import { ensureIdentity, personShellFor } from './hostPerson.js';
import { dialogOpen } from './focus.js';
import { APP_KEYS, DESKTOP_NEW_DOCUMENT, backspaceGoesBack, keyLabel, keyMatches } from './keys.js';
import { S } from './strings.js';
import type { AppProps, EditorStatus, Notice, WorkspaceLink } from './types.js';
import Editor, { type CarriedEdits, type Place } from './Editor.vue';
import EmbeddedEditor from './EmbeddedEditor.vue';
import ErrorBanner from './ErrorBanner.vue';
import FileActions from './FileActions.vue';
import FallbackMenu from './FallbackMenu.vue';
import FilesList from './FilesList.vue';
import FeatureMount from './FeatureMount.vue';
import ContextMenu from './ContextMenu.vue';
import HelpSheet from './HelpSheet.vue';
import HistoryPanel from './HistoryPanel.vue';
import DocumentMenu from './DocumentMenu.vue';
import NoticeToast from './NoticeToast.vue';
import PastVersion from './PastVersion.vue';
import AccessBar from './AccessBar.vue';
import LinkBar from './LinkBar.vue';
import PermissionsDialog from './PermissionsDialog.vue';
import SettingsDialog from './SettingsDialog.vue';
import PresentSign from './PresentSign.vue';
import AddWorkspaceDialog from './AddWorkspaceDialog.vue';
import FolderPicker from './FolderPicker.vue';
import SettingsWindow from './SettingsWindow.vue';
import type { ComponentsPlace, SettingsPlace, SettingsSection } from './settingsSections.js';
import InviteDialog from './InviteDialog.vue';
import { connectionInfo, loadWorkspaceLink, syncLines, folderViewContext, layoutContext, navigationContext, navigationEvents, pageContext, Prefetcher, viewNewItems, type NavigationApp } from './navigation.js';
import type { Json } from '@kuraa/feature-kit';
import { workspaceMenuItems, type WorkspaceSync } from './workspaceMenu.js';
import { keepingFields, matchInShown, type MatchTarget } from './docActions.js';
import type { FilePlaces } from '@kuraa/editor-kit';
import { useFeatureHost } from './featureHost.js';
import { takenKeys } from './commands.js';
import { codeSessionOf } from './code.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import FeaturePanel from './FeaturePanel.vue';
import PaneDivider from './PaneDivider.vue';
import NavDivider from './NavDivider.vue';
import TabStrip, { type ShownTab } from './TabStrip.vue';
import { mountTextEditor as mountText } from './textEditor.js';
import * as L from './layout.js';
import { usePaneDrops, type DropZone } from './paneDrops.js';
import { startStyle } from './style.js';
import { startTheme } from './theme.js';
import { followChanges } from './changes.js';

const props = withDefaults(defineProps<AppProps>(), { shell: () => webShell, editors: () => ({}), views: () => ({}), features: () => ({}) });

/** The file this tab had open, per workspace, before the main area had panes: opened as the first tab, once. */
const OPEN_KEY = 'kuraa:open-file';
/** The main area's panes, per workspace, kept for you in this browser (0178). */
const LAYOUT_KEY = 'kuraa:layout';

// Class instances (the registry, the API, the runner, document types) are held
// as they are: never proxied by Vue.
/**
 * Formats from components' client halves (0196, step 7), as the page loads them (the feature host): after the app's
 * own, whose types, editors and views come first where both have an id.
 */
const componentFormats = shallowRef<Format[]>([]);
const allTypes = computed<FormatType[]>(() => {
  const own = new Set(props.types.map((t) => t.id));
  return [...props.types, ...componentFormats.value.map((f) => f.type).filter((t) => !own.has(t.id))];
});
const allEditors = computed<Record<string, FormatEditor>>(() => ({ ...Object.fromEntries(componentFormats.value.flatMap((f) => (f.editor ? [[f.type.id, f.editor]] : []))), ...props.editors }));
const allViews = computed<Record<string, FormatView>>(() => ({ ...Object.fromEntries(componentFormats.value.flatMap((f) => (f.view ? [[f.type.id, f.view]] : []))), ...props.views }));
const registry = computed(() => {
  const r = new TypeRegistry();
  for (const t of allTypes.value) if (!isShownType(t)) r.register(t);
  return markRaw(r);
});
/** The shown types (0198: a PDF) that are on at the host and that this client has a view for. */
const shownTypes = computed(() => {
  const on = workspace.value?.types.map((t) => t.id);
  return allTypes.value.filter((t): t is ShownType => isShownType(t) && !!allViews.value[t.id] && (!on || on.includes(t.id)));
});

const settings = shallowRef<Settings>(loadSettings(props.overrides, props.defaults));
const editingSettings = ref(!isComplete(settings.value));
/** What went wrong last (an Error from the host, or a message), shown in plain words (ErrorBanner). */
const error = shallowRef<unknown>(null);
const notice = shallowRef<Notice | null>(null);
const fail = (e: unknown) => {
  error.value = e;
};

// The host's workspaces, and the one open (see workspaces.ts).
const { hubApi, workspaces: hub, canAdd, canOpenFolder, canChangeSettings, ownerOff, folder: workspacesFolder, known: hubKnown, chosen, ready, api, load: loadHub } = useWorkspaces({
  settings,
  active: () => !editingSettings.value,
  preferred: () => props.shell.workspace,
  onError: (message) => (error.value = message),
});

// You on this computer: an identity made for you from your name, the first time there is one (0038).
watch(() => [settings.value.name, ready.value] as const, ([name, isReady]) => {
  if (!isReady || !name.trim()) return;
  void personShellFor(api.value).then((p) => p && ensureIdentity(p, name)).catch(() => undefined);
}, { immediate: true });

// The open workspace: what the host says of it, its files, and the file open.
const workspace = shallowRef<WorkspaceInfo | null>(null);
const files = shallowRef<TreeFile[]>([]);
/** Folders with permissions of their own, for the file list to mark (0069). */
const folderMarks = shallowRef<{ path: string; readers?: string; writers?: string }[]>([]);
/** Folders' orders, as people arranged them (0093), by folder ('' the top). */
const orders = shallowRef<Record<string, string[]>>({});
/** Features said their marks on files changed (0093): asked again. */
const marksAsked = ref(0);
const historyKey = ref(0);

/**
 * The main area's panes (0178): groups of tabs in a tree of splits (layout.ts). The active group's tab shown is
 * what is open: a document (`path`), or a folder in one of the folder views (`mainView`).
 */
const layout = shallowRef<L.Layout>(L.single());
/** What is shown in place of a live document: a past version from the history, or the copy of an outside edit the host kept beside the file (`outside`, its path), each comparable with now and restorable. */
type Viewing = { commit: CommitInfo | null; outside?: string; text: string; compare?: boolean };
/** Each group's own, beside its tabs: what its editor says of itself, who may change its file, a past version shown in its place, its Source view. */
interface Pane {
  status: EditorStatus | null;
  viewing: Viewing | null;
  showSource: boolean;
  /** Who may change the file shown (0066), and which file that was said of; null until known. */
  access: FileAccess | null;
  accessKnown: boolean;
  accessOf: string | null;
  accessAsked: number;
  viewAsked: number;
}
const panes = shallowReactive(new Map<string, Pane>());
const newPane = (): Pane => reactive({ status: null, viewing: null, showSource: false, access: null, accessKnown: false, accessOf: null, accessAsked: 0, viewAsked: 0 }) as Pane;
/** A group's own: made with it, gone with it. */
watch(() => Object.keys(layout.value.groups).join('\n'), () => {
  const ids = new Set(Object.keys(layout.value.groups));
  for (const id of ids) if (!panes.has(id)) panes.set(id, newPane());
  for (const id of [...panes.keys()]) if (!ids.has(id)) panes.delete(id);
}, { immediate: true });
const NO_PANE = newPane();
const paneOf = (group: string): Pane => panes.get(group) ?? NO_PANE;
const activePane = computed(() => paneOf(layout.value.active));
/** A group's tab shown, and the file it shows (null for a folder's view, or none). */
const tabOf = (group: string): L.Tab | null => L.shownTab(layout.value.groups[group]);
/** What a tab's place (0178) is kept by: the tab, and what it shows (0192). */
const placeKey = (tab: string, t: L.TabTarget): string => `${tab}|${JSON.stringify(L.targetOf(t))}`;
const placeKeyOf = (t: L.Tab | null): string | null => (t ? placeKey(t.id, t) : null);
const pathOf = (group: string): string | null => {
  const t = tabOf(group);
  return t?.kind === 'file' ? t.path : null;
};
/** The open document: the active group's file. */
const path = computed(() => pathOf(layout.value.active));
/** The active pane's, as one value to read and set. */
const status = computed({ get: () => activePane.value.status, set: (s) => (activePane.value.status = s) });
const viewing = computed({ get: () => activePane.value.viewing, set: (v) => (activePane.value.viewing = v) });
const showSource = computed({ get: () => activePane.value.showSource, set: (v) => (activePane.value.showSource = v) });
/** A file's permissions, open (0066, 0067): its path, and what it is called. */
const permissionsFor = shallowRef<{ path: string; name: string } | null>(null);
function openPermissions(p: string) {
  const f = files.value.find((x) => x.path === p);
  const name = p === '' ? S.permissions.everything : p.endsWith('/') ? p.slice(0, -1).split('/').pop()! : (f && 'title' in f && f.title) || p.slice(p.lastIndexOf('/') + 1);
  permissionsFor.value = { path: p, name };
}

const historyOpen = ref(false);
/** The document's ⋯ menu, if open: where it opens (under its button). */
/** The ⋯ menu, open under its button. */
const docMenu = shallowRef<{ anchor: HTMLElement } | null>(null);
const helpOpen = ref(false);
/** Goes up when the host says a tool changed (downloaded, removed): Settings › Components and the preview ask again. */
const toolsKey = ref(0);
const addingWorkspace = ref(false);
/** Inviting people: whether the workspace already syncs with devices. */
const inviting = shallowRef<{ syncing: boolean } | null>(null);
/** The open documents' titles as they are being edited, ahead of the host's list, by path (0178: every pane's). */
const liveTitles = shallowRef(new Map<string, string | null>());
/** Their conflicts as they are being edited, likewise. */
const liveConflicts = shallowRef(new Map<string, number>());
const setLiveTitle = (p: string, t: string | null) => {
  if (liveTitles.value.get(p) !== t || !liveTitles.value.has(p)) liveTitles.value = new Map(liveTitles.value).set(p, t);
};
const setLiveConflicts = (p: string, n: number) => {
  if (liveConflicts.value.get(p) !== n) liveConflicts.value = new Map(liveConflicts.value).set(p, n);
};
/** The files, with the open documents' live titles and conflicts; what features keep beside a document (0082), and its own files (0109), are shown with it, not apart. */
const shownFiles = computed(() => {
  const live = liveTitles.value;
  const c = liveConflicts.value;
  // The app's own files in folders (`.kuraa-order`, a manuscript's: 0093) are not shown: they are about the folder.
  const listed = files.value.filter((f) => !f.of && !f.path.slice(f.path.lastIndexOf('/') + 1).startsWith('.kuraa-'));
  if (!live.size && !c.size) return listed;
  return listed.map((f) => {
    let out = f;
    if (live.has(f.path) && 'title' in f && f.title !== live.get(f.path)) out = { ...out, title: live.get(f.path)! };
    if (c.has(f.path) && (f.conflicts ?? 0) !== c.get(f.path)) out = { ...out, conflicts: c.get(f.path) || undefined };
    return out;
  });
});

// Features (0082, 0091): how each the host has stands for the open workspace,
// which this person hid, the client halves in use with what each is given, their
// panels, menu items, help, layouts and views: the features' runtime (featureHost.ts).
// Here they are only placed.
const person = () => ({ name: settings.value.name, email: settings.value.email, color: settings.value.color });
const fh = useFeatureHost({
  clients: () => props.features,
  // Each feature's settings for you (0205, part 4), kept with your settings (asked once the page has started).
  you: {
    get: (feature) => you.featureSettings(feature),
    set: (feature, settings) => you.setFeatureSettings(feature, settings),
    on: (fn) => you.onFeatureSettings(fn),
  },
  api,
  ready,
  person,
  notify: (text, kind = 'info') => (notice.value = { kind, text }),
  ui: { askText, askConfirm, notify: (text, kind = 'info') => (notice.value = { kind, text }) },
  openFile: (p, at, how) => void openAtText(p, at, how?.in),
  commandList: () => commandList(),
  openMatch: (p, target) => void openMatch(p, target),
  // The files as the file tree has them, for every component (0157).
  files: () => shownFiles.value,
  onFilesChange: (fn) => navEvents.files.add(fn),
  moveFile: async (from, to) => {
    await filesApi.value.renameFile(from, to);
    await refreshTree();
  },
  showFolder: (folder, view, how) => showFolder(folder, view, how?.in),
  showPage: (feature, page, arg, o) => showPage(feature, page, arg, o),
  openSettings: (place) => openSettingsAt(place),
  shownPage: (feature) => (mainPage.value?.key.startsWith(`${feature}:`) ? { page: mainPage.value.key.slice(feature.length + 1), arg: mainPage.value.arg } : null),
  filesChanged: () => void refreshTree(),
  // Navigation's order and place, and ＋'s new document (0147): every feature's, as navigation's.
  order: (folder) => navApp.order(folder),
  place: (p, folder, names) => navApp.place(p, folder, names),
  newFile: (folder) => navApp.newFile(folder),
  deleteFile: async (p) => {
    await filesApi.value.deleteFile(p);
    await refreshTree();
  },
  // A document's editor drawn by a component (0148): the app's own, embedded.
  mountEditor: (element, p, o) => mountEmbedded(element, p, o),
  // Text that is not a file (0177: a note in place): the type's own editor module, its own undo, no room.
  mountTextEditor: (element, o) => {
    const t = registry.value.get(o.type);
    if (!t) throw new Error(S.editor.cannotEmbed(o.type));
    return mountText(element, t, editorFor(t.id), o, { notify: (text, kind = 'info') => (notice.value = { kind, text }), spelling: props.shell.spelling });
  },
  documentShown: () => !!(path.value && type.value && !viewing.value),
  // A file shown as it is (0198: a PDF), where panels that say so are shown too (0214).
  fileShown: () => !!(path.value && !type.value && shownAt(path.value)),
  panelAsked: () => (docMenu.value = null),
  // The app's keys, and those the editor modules list, are never a feature's (0091).
  takenKeys: () => takenKeys(allEditors.value),
  formats: componentFormats,
  runEditorCommand: (feature, id) => editor.value?.runFeatureCommand(feature, id),
  // The open document's code session (0092): what @kuraa/code offers, through the contract.
  codeSession: () => (status.value?.runner ? codeSessionOf(status.value.runner) : null),
  // A feature's marks on files changed (0093): navigation asks for them again.
  marksChanged: () => void marksAsked.value++,
  // A file's type (0123): as the file list says it, else as its name says it, among the types the host has on.
  typeOf: (p) => {
    const id = files.value.find((f) => f.path === p)?.type;
    return id !== undefined ? (id ? registry.value.get(id) : undefined) : hostRegistry.value.resolve(p);
  },
});
watch(() => status.value?.runner, () => fh.codeChanged());
// Theme editors (0212): a part of You, so offered wherever their client half is loaded and the person has not hidden
// it, with a workspace open or none; one written for a newer feature contract is not offered.
const themeEditors = computed(() => Object.values(props.features)
  .filter((f) => f.themeEditor && otherVersion(f) === null && !fh.hidden.value.includes(f.id))
  .map((f) => ({ id: f.id, panel: f.themeEditor! })));
const features = fh.features;
const sidePanel = fh.sidePanel;
const inspectorPanel = fh.inspectorPanel;
const overPanels = fh.overPanels;
const footPanels = fh.footPanels;

// The page alone (0120): asked by a component (composition mode). All else hidden (style.css), full screen where the
// platform allows; left by Escape (where nothing else takes it), by leaving full screen, or when no document is open.
const pageAlone = fh.pageAlone;
let wentFull = false;
watch(pageAlone, (on) => {
  if (on) {
    wentFull = false;
    void document.documentElement.requestFullscreen?.().then(() => (wentFull = true), () => undefined);
    // Writing is what it is for: the page has the focus (the menu it was asked from may have had it). Not given
    // again where it has it: that would put back a selection the editor has not yet read from a click.
    void nextTick(() => {
      const v = editor.value?.view;
      if (v && !v.hasFocus()) v.focus();
    });
  } else if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
});
function onFullscreen() {
  if (!document.fullscreenElement && wentFull && pageAlone.value) fh.setPageAlone(false);
  if (!document.fullscreenElement) wentFull = false;
}
function onPageAloneKey(e: KeyboardEvent) {
  if (!pageAlone.value || e.key !== 'Escape') return;
  // A menu or a dialog over the page takes Escape first; otherwise it is the page alone's, before the editor's own.
  if (document.querySelector('dialog[open], [role="menu"], [role="dialog"]')) return;
  e.preventDefault();
  e.stopPropagation();
  fh.setPageAlone(false);
}
// Backspace where no text is typed never takes the window back a page (the desktop app's WebKit would,
// to its starting page): once everything on the page has had the key.
function onBackspace(e: KeyboardEvent) {
  if (backspaceGoesBack(e)) e.preventDefault();
}
onMounted(() => {
  document.addEventListener('fullscreenchange', onFullscreen);
  window.addEventListener('keydown', onPageAloneKey, true);
  window.addEventListener('keydown', onBackspace);
});
onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFullscreen);
  window.removeEventListener('keydown', onPageAloneKey, true);
  window.removeEventListener('keydown', onBackspace);
});
watch(() => !!path.value && !!type.value, (shown) => {
  if (!shown) fh.setPageAlone(false);
});

// Navigation hidden (0168): the layout put away (still mounted, so its place and search are as they were), for a
// quieter page; ⌘\ (Ctrl+\) shows it again, as does the layout drawn narrow meanwhile where it has a narrow form
// (0180), else the quiet button at its lower left (0190). Kept for you in this browser.
const NAV_HIDDEN_KEY = 'kuraa:navigation-hidden';
const navHidden = ref(browserStorage().local.get(NAV_HIDDEN_KEY) === '1');
function setNavHidden(hidden: boolean) {
  if (hidden === navHidden.value) return;
  // Put away with the focus in it: the focus to the page, where the writing is.
  const inside = hidden && !!document.activeElement?.closest('.layout-area');
  navHidden.value = hidden;
  if (hidden) browserStorage().local.set(NAV_HIDDEN_KEY, '1');
  else browserStorage().local.remove(NAV_HIDDEN_KEY);
  if (inside) {
    (document.activeElement as HTMLElement | null)?.blur();
    editor.value?.view?.focus();
  }
}
// Navigation's width (0186): its column's edge dragged (NavDivider), between NAV_MIN and NAV_MAX (and never more
// than leaves the page NAV_PAGE_MIN), kept for you in this browser; none chosen, the column's first width (--nav).
const NAV_WIDTH_KEY = 'kuraa:navigation-width';
const NAV_MIN = 180;
const NAV_MAX = 640;
const NAV_PAGE_MIN = 360;
const readNavWidth = () => {
  const n = Number(browserStorage().local.get(NAV_WIDTH_KEY) ?? NaN);
  return Number.isFinite(n) && n >= NAV_MIN && n <= NAV_MAX ? n : null;
};
const navWidth = ref<number | null>(readNavWidth());
const windowWidth = ref(window.innerWidth);
const onWindowResize = () => (windowWidth.value = window.innerWidth);
window.addEventListener('resize', onWindowResize);
onBeforeUnmount(() => window.removeEventListener('resize', onWindowResize));
const navMax = computed(() => Math.max(NAV_MIN, Math.min(NAV_MAX, windowWidth.value - NAV_PAGE_MIN)));
/** The column as drawn: the width chosen, else the first (280px; 236px in a narrow window, as the stylesheet has it). */
const navDrawn = computed(() => Math.min(navWidth.value ?? (windowWidth.value <= 900 ? 236 : 280), navMax.value));
/** The column's style: put away, its narrow form's width (0180), where it has one; else the width chosen, if any. */
const navStyle = computed(() => {
  if (!layoutMount.value) return undefined;
  if (navHidden.value) return navNarrow.value !== null ? { '--nav': `${navNarrow.value}px` } : undefined;
  return navWidth.value !== null ? { '--nav': `${navDrawn.value}px` } : undefined;
});
function navWidthDone() {
  if (navWidth.value === null) browserStorage().local.remove(NAV_WIDTH_KEY);
  else browserStorage().local.set(NAV_WIDTH_KEY, String(navWidth.value));
}
function navWidthReset() {
  navWidth.value = null;
  navWidthDone();
}
// The search asked for (⇧⌘F) is in the sidebar, as is a view asked for by its keys (0176): shown for it.
onBeforeUnmount(fh.onSearchAsked(() => setNavHidden(false)));
onBeforeUnmount(fh.onViewAsked(() => setNavHidden(false)));
watch(toolsKey, () => fh.toolsChanged());

// Navigation (0087): a layout places it, views show the files; the core draws
// none, only its own menu at the upper left while no layout gives navigation.
// Which layout and views are in use is the features' runtime's (featureHost.ts).
const navLayout = fh.layout;
const fallback = fh.fallback;
const views = fh.views;
const navEvents = navigationEvents();
const prefetcher = new Prefetcher();
onBeforeUnmount(() => prefetcher.stop());
/** The core's own menus, opened for navigation: the workspaces', a layout's own (0232). */
const coreMenu = shallowRef<{ x: number; y: number; items: MenuItem[] } | null>(null);
/** Files…: the plain list of the workspace's files (the menu at the upper left). */
const listingFiles = ref(false);
const workspaceTitle = computed(() => (ready.value ? workspace.value?.name || hub.value?.find((w) => w.id === chosen.value)?.name || (hub.value ? S.app.workspace : S.app.files) : S.app.workspaces));
/** How a workspace syncs, for its row in the menu: null where it syncs with nothing (or that is not known yet). */
const syncOf = (l: WorkspaceLink | null | undefined, busy: boolean): WorkspaceSync | null =>
  l && (l.devices || l.online) ? { pending: l.online?.pending ?? 0, busy: busy || !!l.online?.busy, failed: !!l.online?.failed, lines: syncLines(l) } : null;
/** The layout's own items in the workspaces' menu as last opened (0190: the sidebar's other views), below the workspaces. */
let layoutMenuItems: WorkspaceMenuItem[] = [];
const workspaceItems = (): MenuItem[] => {
  const hubs = hubItems();
  const more = layoutMenuItems.map((m, i): MenuItem => ({ label: m.label, run: () => m.run(), ...(m.checked !== undefined ? { checked: m.checked } : {}), ...(m.testid ? { testid: m.testid } : {}), divided: i === 0 && hubs.length > 0 }));
  return [...hubs, ...more];
};
const hubItems = (): MenuItem[] => {
  if (!hub.value) return [];
  const current = ready.value ? chosen.value : null;
  const syncs: Record<string, WorkspaceSync> = {};
  for (const w of hub.value) {
    const sync = w.id === current ? syncOf(link.value, syncing.value) : syncOf(otherLinks.value.get(w.id), othersSyncing.value.has(w.id));
    if (sync) syncs[w.id] = sync;
  }
  return workspaceMenuItems(
    { workspaces: hub.value, current, name: workspaceTitle.value, canAdd: canAdd.value, syncs },
    {
      switch: (id) => void switchWorkspace(id),
      add: () => (addingWorkspace.value = true),
      settings: () => openSettings(ready.value ? 'workspace' : 'you'),
      sync: (id) => void (id === current ? syncNow() : syncOther(id)),
    },
  );
};
/** The workspaces' menu drawn again, if it is open, with how each syncs now. */
const redrawWorkspaceMenu = () => {
  if (coreMenu.value) coreMenu.value = { ...coreMenu.value, items: workspaceItems() };
};

// The other workspaces' syncing (0101): asked of each as the menu opens, so it
// says how each stands, and syncs any of them, without switching to it.
const otherLinks = shallowRef(new Map<string, WorkspaceLink>());
const othersSyncing = shallowRef(new Set<string>());
function loadOtherLinks() {
  const current = ready.value ? chosen.value : null;
  for (const w of hub.value ?? []) {
    if (w.id === current || w.error) continue;
    void loadWorkspaceLink(hubApi.value.workspaceApi(w.id)).then((l) => {
      otherLinks.value = new Map(otherLinks.value).set(w.id, l);
      redrawWorkspaceMenu();
    });
  }
}
async function syncOther(id: string) {
  if (othersSyncing.value.has(id)) return;
  const name = hub.value?.find((w) => w.id === id)?.name ?? id;
  othersSyncing.value = new Set(othersSyncing.value).add(id);
  const other = hubApi.value.workspaceApi(id);
  try {
    const r = await other.sync();
    notice.value = { kind: r.ok ? 'info' : 'warn', text: S.workspaceSwitcher.syncedOther(name, r.message) };
  } catch (e) {
    const said = e instanceof ApiError && (e.body as { message?: string } | undefined)?.message;
    notice.value = { kind: 'warn', text: S.workspaceSwitcher.syncedOther(name, said || (e as Error).message) };
  } finally {
    const next = new Set(othersSyncing.value);
    next.delete(id);
    othersSyncing.value = next;
    otherLinks.value = new Map(otherLinks.value).set(id, await loadWorkspaceLink(other));
    redrawWorkspaceMenu();
  }
}
const connection = computed(() => connectionInfo(status.value, !!path.value && !!type.value, link.value));
const navApp: NavigationApp = {
  workspace: () => ({ name: workspaceTitle.value, open: ready.value, menu: !!hub.value, id: ready.value ? (chosen.value ?? undefined) : undefined }),
  connection: () => connection.value,
  workspaceMenu: (at, more) => {
    layoutMenuItems = more ?? [];
    const box = at.getBoundingClientRect();
    coreMenu.value = { x: box.left, y: box.bottom + 4, items: workspaceItems() };
    loadOtherLinks();
  },
  // A menu of the layout's own (0232: the sidebar's views, under the name of the one shown).
  menu: (at, items) => {
    const box = at.getBoundingClientRect();
    coreMenu.value = { x: box.left, y: box.bottom + 4, items: items.map((m): MenuItem => ({ label: m.label, run: () => m.run(), ...(m.checked !== undefined ? { checked: m.checked } : {}), ...(m.testid ? { testid: m.testid } : {}) })) };
  },
  settings: () => openSettings(ready.value ? 'workspace' : 'you'),
  newMenu: (at) => fileActions.value?.newMenu(at),
  newMenuOpen: () => !!fileActions.value?.newMenuOpen,
  newDocument: () => newDocument(),
  newDocumentKeys: () => newDocumentKeys[0]!,
  hideNavigation: () => setNavHidden(true),
  showNavigation: () => setNavHidden(false),
  navigationHidden: () => navHidden.value,
  navigationKeys: () => APP_KEYS.navigation,
  search: () => {
    const s = fh.search.value?.spec;
    return s ? { placeholder: s.placeholder, hint: s.hint, keys: fh.commands.value.find((c) => c.search)?.keys, empty: s.empty } : null;
  },
  mountSearch: (element, field) => fh.mountSearch(element, field),
  onSearchAsked: (fn) => fh.onSearchAsked(fn),
  onViewAsked: (fn) => fh.onViewAsked(fn),
  blank: () => blankPage(),
  panelButtons: () => fh.panelButtons.value,
  askPanel: (feature, id) => fh.askPanel(feature, id),
  views: () => views.value.map(({ active, view }) => ({
    key: `${active.feature.id}:${view.id}`,
    label: view.label,
    icon: view.icon,
    keys: fh.commands.value.find((c) => c.feature === active.feature.id && c.view === view.id)?.keys,
    mount: (el: HTMLElement) => view.mount(el, navigationContext(active.ctx, navApp, navEvents)),
  })),
  workspaceName: () => workspace.value?.name ?? S.app.files,
  files: () => shownFiles.value,
  folders: () => folderMarks.value,
  selected: () => path.value,
  // A click in the file tree (0192): in place of what the active pane shows; with ⌘ a tab of its own, with ⌥ beside. A
  // file the list does not have yet (just made by a view: a notebook brought in or linked, 0191): the list as the host
  // has it first, so its type is known.
  open: (p, how) => {
    if (files.value.some((f) => f.path === p)) select(p, { in: how?.in });
    else void refreshTree().then(() => select(p, { in: how?.in }));
  },
  openConflicts: (p) => showConflicts(p),
  // A file shown as it is (0198) has no room to get ready.
  prefetch: (p, now) => (p && shownAt(p) ? undefined : prefetcher.prefetch(api.value, p, path.value, now)),
  newFile: async (folder) => (await fileActions.value?.create(folder)) ?? null,
  newFolder: (parent) => void fileActions.value?.newFolder(parent),
  addFiles: (folder, dropped) => addFiles(folder, dropped),
  rename: (p) => fileActions.value?.rename(p),
  remove: (p) => void fileActions.value?.remove(p),
  move: (p, folder) => void movedAtOnce(p, folder, null, () => fileActions.value?.move(p, folder)),
  order: (folder) => orders.value[folder.replace(/\/+$/, '')] ?? null,
  place: (p, folder, names) => movedAtOnce(p, folder, names, () => fileActions.value?.place(p, folder, names)),
  sortByName: (folder) => void fileActions.value?.sortByName(folder),
  marks: (p) => fh.fileMarks(p),
  fileMenu: (p, at) => fileActions.value?.fileMenu(p, at),
  icon: (f) => (f.type ? (hostRegistry.value.get(f.type) ?? shownTypes.value.find((t) => t.id === f.type))?.icon?.(f.path) : undefined),
  showFolder: (folder, key, how) => showFolder(folder, key, how?.in),
  shownFolder: () => (shownFolderView.value && !shownFolderView.value.paths ? shownFolderView.value.folder : null),
  showFiles: (paths, key, how) => showFiles(paths, key, how?.in),
  shownFiles: () => shownFolderView.value?.paths ?? null,
};
/** What the views add to ＋. */
const viewItems = () => viewNewItems(views.value.filter(({ view }) => view.newItems).map(({ active, view }) => () => fh.menuItems(active.feature.id, view.newItems!(navigationContext(active.ctx, navApp, navEvents)))));
/** The layout's column's width while navigation is put away (0180), where it has a narrow form; else none, the column gone. */
const navNarrow = computed(() => navLayout.value?.feature.layout?.narrow ?? null);
const navLayoutKey = computed(() => (navLayout.value ? `${navLayout.value.feature.id}:${navLayout.value.feature.layout!.id}` : ''));
/** The layout drawn: anew only for another layout, never because how features stand changed. */
let drawnLayout: { key: string; mount: (el: HTMLElement) => () => void } | null = null;
const layoutMount = computed(() => {
  const key = navLayoutKey.value;
  const l = navLayout.value;
  // One that could not draw itself is none (0189): the core's own menu, not an empty column.
  if (!key || !l || fh.layoutFailed.value === key) return null;
  if (drawnLayout?.key !== key) {
    const feature = l.feature;
    drawnLayout = {
      key,
      mount: (el: HTMLElement) => {
        try {
          return feature.layout!.mount(el, layoutContext(l.ctx, navApp, navEvents));
        } catch (e) {
          fh.layoutCouldNotDraw(key);
          throw e;
        }
      },
    };
  }
  return drawnLayout.mount;
});

/** Open a file at a range of its text (a feature asked). */
async function openAtText(p: string, at?: { from: number; to: number }, how?: OpenIn) {
  // A file the list does not have yet (just made by a feature: an import, 0116): the list as the host has it, first.
  if (!files.value.some((f) => f.path === p)) await refreshTree();
  if (p !== path.value || (how && how !== 'here')) select(p, { in: how });
  else view(null);
  if (!at) return;
  await nextTick();
  editor.value?.revealText(at);
}
/** Items features add to the open document's ⋯ menu. */
/** The open document as the ⋯ menu's entries are given it, as it opens (0094): its live view, and its header. */
const openDoc = () => ({
  view: () => editor.value?.view ?? null,
  header: () => {
    const v = editor.value?.view ?? null;
    const spec = type.value ? editorFor(type.value.id)?.header : undefined;
    return v && spec ? documentHeader(v, spec) : null;
  },
});
const featureMenu = () => (path.value && type.value ? fh.documentMenu(path.value, type.value, showSource.value, openDoc()) : { panels: [], groups: [] });
/** Lines features add to the ⋯ menu's foot (0094: the word count). */
const featureFooter = () => (path.value && type.value ? fh.documentFooter(path.value, type.value, showSource.value, openDoc()) : []);
/** What features show on a past version, with what was kept beside the document then. */
const pastFeatures = computed(() => (viewing.value?.commit && path.value && type.value ? fh.pastEditors(path.value, type.value, viewing.value.commit) : undefined));
/** The ⋯ button opens its menu, and closes it when open. */
function openDocMenu(e: MouseEvent) {
  docMenu.value = docMenu.value ? null : { anchor: e.currentTarget as HTMLElement };
}

/**
 * The workspace syncs with other devices (so it has people, and who reads what:
 * 0066). Asked when a workspace opens, and after inviting people or closing Settings.
 */
const sharedWithDevices = ref(false);
/** Whether that has been answered for the open workspace (until then it may be shared, and have rules). */
const sharedKnown = ref(false);
async function checkShared() {
  const asked = api.value;
  try {
    const peers = await asked.peers();
    if (asked !== api.value) return;
    sharedWithDevices.value = peers.enabled;
    sharedKnown.value = true;
  } catch {
    if (asked !== api.value) return;
    sharedWithDevices.value = false;
    sharedKnown.value = true;
  }
}

/** Open a file at a search match: a file shown as it is (0213: a PDF), once its view offers its places. */
async function openMatch(p: string, target: MatchTarget) {
  if (p !== path.value) select(p);
  else view(null);
  if (shownAt(p)) {
    const key = shownKey(p);
    const places = shownPlaces.get(key);
    if (places) revealInShown(places, target);
    else {
      shownMatches.clear();
      shownMatches.set(key, target);
    }
    return;
  }
  await nextTick();
  editor.value?.reveal(target);
}

/** Each shown file's places, once its view offers them (0202), by host and path: where a match is brought into view (0213). */
const shownPlaces = new Map<string, FilePlaces>();
/** A match to bring into view in a shown file once its view offers its places (it is still loading). */
const shownMatches = new Map<string, MatchTarget>();
const shownKey = (p: string) => `${api.value.baseUrl}|${p}`;
/** How long a match brought into view in a shown file stays marked. */
const MATCH_MARKED_MS = 2500;
let matchMarked: { places: FilePlaces; timer: ReturnType<typeof setTimeout> } | null = null;
/**
 * A search match brought into view in a shown file, by its place in the file's text (the text search found it in),
 * and marked a moment (under search's layer).
 */
function revealInShown(places: FilePlaces, target: MatchTarget) {
  const at = matchInShown(places.text, target);
  if (!at) return;
  places.reveal(at.from);
  if (matchMarked) {
    clearTimeout(matchMarked.timer);
    matchMarked.places.mark('search', []);
  }
  places.mark('search', [{ id: 'match', from: at.from, to: at.to, color: '#f2b705', title: target.query }]);
  matchMarked = { places, timer: setTimeout(() => {
    places.mark('search', []);
    matchMarked = null;
  }, MATCH_MARKED_MS) };
}

/**
 * Ask again who may change a pane's file. The last asked wins, for the file still shown there. What was
 * known of another file is let go of at once (0136): the next document opened read-only, with
 * the bar saying why, where the one before it was, and one that may not be changed could be
 * typed in until the answer came where the one before could.
 */
async function loadAccess(group: string) {
  const pane = paneOf(group);
  if (pane === NO_PANE) return;
  const n = ++pane.accessAsked;
  const p = pathOf(group);
  const asked = api.value;
  const of = p ? `${asked.baseUrl}|${p}` : null;
  if (pane.accessOf !== of) {
    pane.accessOf = of;
    pane.access = null;
    pane.accessKnown = false;
  }
  if (!p) return;
  const still = () => n === pane.accessAsked && pathOf(group) === p && asked === api.value;
  try {
    const a = await asked.access(p);
    if (!still()) return;
    pane.access = a;
    pane.accessKnown = true;
  } catch {
    // Not answered (offline, say): what was known of this file stands, and one nothing is known of
    // may be typed in. The host keeps only what this person may change, whatever is offered here.
    if (still()) pane.accessKnown = true;
  }
}
const loadAllAccess = () => Object.keys(layout.value.groups).forEach((g) => void loadAccess(g));
/** Each open document's link to something outside the workspace (0191), by host and path: null where it has none; replaced whole as one changes. */
const outsideLinks = shallowRef(new Map<string, OutsideLinkView | null>());
const linkKey = (p: string) => `${api.value.baseUrl}|${p}`;
async function loadOutsideLink(p: string) {
  const asked = api.value;
  try {
    const l = await asked.outsideLink(p);
    if (asked !== api.value) return;
    const was = outsideLinks.value.get(linkKey(p));
    if (JSON.stringify(was ?? null) !== JSON.stringify(l)) outsideLinks.value = new Map(outsideLinks.value).set(linkKey(p), l);
  } catch {
    // Not answered (offline, or a host from before 0191): what was known stands.
  }
}
const loadAllLinks = () => {
  for (const g of Object.keys(layout.value.groups)) {
    const p = pathOf(g);
    if (p) void loadOutsideLink(p);
  }
};
const linkOf = (p: string | null | undefined) => (p ? outsideLinks.value.get(linkKey(p)) ?? null : null);
/** What the banner above a linked document asks: kept in step here instead, or unlinked; the link asked again after. */
async function linkAct(p: string, what: 'take-over' | 'unlink') {
  try {
    if (what === 'take-over') await api.value.takeOverReferenceLink(p, person());
    else await api.value.unlinkOutside(p, person());
  } finally {
    await loadOutsideLink(p);
  }
}
/**
 * Whether a pane's document is shown, not edited (0066). Until the host has said who may change
 * it, it is not to be typed in (0136: edits that would not be kept), unless nothing could say
 * otherwise: a document just made here, or a workspace not shared, which has no rules.
 */
function readOnlyIn(group: string): boolean {
  const pane = paneOf(group);
  const p = pathOf(group);
  // Linked to what is kept in step from there only (0191: a notebook): the source's, not typed in here.
  if (p && linkOf(p)?.both === false) return true;
  if (pane.access && p && pane.accessOf === `${api.value.baseUrl}|${p}`) return pane.access.canWrite === false;
  if (!p || pane.accessKnown || drafts.value.has(p) || madeHere.value.has(p)) return false;
  return !(sharedKnown.value && !sharedWithDevices.value);
}
/** Whether the open document is shown, not edited. */
const readOnly = computed(() => readOnlyIn(layout.value.active));
// Asked as each pane's file changes, and as the history moves.
watch(() => L.groupOrder(layout.value).map((g) => `${g}:${pathOf(g) ?? ''}`).join('\n'), (now, was) => {
  const before = new Set((was ?? '').split('\n'));
  for (const line of now.split('\n')) {
    if (before.has(line)) continue;
    void loadAccess(line.slice(0, line.indexOf(':')));
    const p = line.slice(line.indexOf(':') + 1);
    if (p) void loadOutsideLink(p);
  }
}, { immediate: true });
watch([historyKey, api], () => {
  loadAllAccess();
  loadAllLinks();
});
// Rules come from other devices too: asked again now and then.
const accessTimer = setInterval(() => {
  loadAllAccess();
  loadAllLinks();
}, 10_000);
onBeforeUnmount(() => clearInterval(accessTimer));

/** Make the document read as the version shown (a past one, or an outside edit's copy), as this person's edit. */
async function restoreVersion() {
  const v = viewing.value;
  if (!v) return;
  const date = v.commit ? S.versions.date(v.commit.date) : null;
  const paused = editor.value?.savePaused();
  if (paused) {
    notice.value = { kind: 'warn', text: S.versions.restorePaused(paused), document: true };
    return;
  }
  const ok = date
    ? await askConfirm(S.versions.restoreAsk(date), S.versions.restore)
    : await askConfirm(S.versions.useOutsideAsk(v.outside ?? ''), S.versions.useOutside);
  if (!ok || viewing.value !== v) return;
  // What components keep through a restore as it is now (0182: the document's id, which links name it by).
  const now = editor.value?.text();
  const text = type.value && now != null ? keepingFields(type.value, v.text, now, fh.restoreKeeps()) : v.text;
  if (!editor.value?.replaceText(text)) {
    notice.value = { kind: 'warn', text: S.versions.cannotRestore, document: true };
    return;
  }
  void view(null);
  notice.value = { kind: 'info', text: date ? S.versions.restored(date) : S.versions.usedOutside, document: true };
}

/** Each pane's live editor, by group (0178). */
type EditorInstance = InstanceType<typeof Editor>;
const paneEditors = shallowReactive(new Map<string, EditorInstance>());
/** Each group's ref, made once, so a render does not take it down and set it again. */
const editorRefs = new Map<string, (c: unknown) => void>();
function editorRef(group: string) {
  let r = editorRefs.get(group);
  if (!r) {
    r = (c) => {
      const e = (c as EditorInstance | null) ?? null;
      if (e) {
        if (paneEditors.get(group) !== e) paneEditors.set(group, e);
      } else if (paneEditors.has(group)) paneEditors.delete(group);
    };
    editorRefs.set(group, r);
  }
  return r;
}
/** The open document's live editor (the active pane's): its find bar, outline and format commands, for the menu. */
const editor = computed(() => paneEditors.get(layout.value.active) ?? null);
/** What can be done to files (0087): the core's, whatever shows them. */
const fileActions = useTemplateRef<InstanceType<typeof FileActions>>('fileActions');
/** A file to show at its first conflict once open (its count in the file list was clicked). */
const conflictJump = ref<string | null>(null);
/** A new document, to open with the cursor in its title. */
const titleFocus = ref<string | null>(null);
/** Documents made in this page (＋, New file…): this person's to write in before the host has said who may. */
const madeHere = ref(new Set<string>());
function created(p: string) {
  madeHere.value = new Set([...madeHere.value, p]);
  titleFocus.value = p;
}
function showConflicts(next: string) {
  select(next);
  view(null);
  conflictJump.value = next;
}

async function invite() {
  let syncing = false;
  try {
    syncing = (await api.value.peers()).enabled;
  } catch { /* shown in the dialog, if it matters */ }
  inviting.value = { syncing };
}

/** Close the open workspace's file and forget its files, before another is opened. */
function leaveWorkspace() {
  // The panes as they were stay kept for this workspace; nothing is open until the next one's are read.
  layoutOf = null;
  layout.value = L.single();
  workspace.value = null;
  files.value = [];
}

async function switchWorkspace(id: string) {
  if (id === chosen.value) return;
  const w = hub.value?.find((x) => x.id === id);
  if (w?.error) {
    // It cannot be chosen, so this is the place to take it off the list (where the host allows it).
    if (!canAdd.value) {
      error.value = S.app.cannotOpenWorkspace(w.name, w.error);
      return;
    }
    if (!(await askConfirm(S.app.removeBroken(w.name, w.error), S.common.remove, true))) return;
    try {
      await hubApi.value.remove(id);
      await loadHub();
    } catch (e) {
      fail(e);
    }
    return;
  }
  leaveWorkspace();
  chosen.value = id;
}

/**
 * The Settings window (decisions 0060, 0064): you, the open document, the open
 * workspace, and the host, opened at one of them: the one asked for, else
 * the one last shown.
 */
const settingsOpen = ref(false);
const settingsSection = ref<SettingsSection>('you');
/** Where in Components it opens (0183: a component's link to where something is set), if anywhere. */
const settingsAt = shallowRef<ComponentsPlace | null>(null);
function openSettings(section?: SettingsSection) {
  docMenu.value = null;
  if (section) settingsSection.value = section;
  settingsAt.value = null;
  settingsOpen.value = true;
}
/** Settings at a place (0183): a section, or in Components a kind's tab and one component's own settings. */
function openSettingsAt(place: SettingsPlace) {
  const { section, ...at } = place;
  openSettings(section);
  if (section === 'components') settingsAt.value = at;
}
/** ⌘,: Settings, at what is in front of you: the open document, else the workspace. */
function openSettingsHere() {
  openSettings(path.value && type.value && !viewing.value ? 'document' : workspace.value ? 'workspace' : 'you');
}
/** The host's settings saved: it has reopened every workspace with them; the page starts again with them too. */
function hostSettingsSaved() {
  location.reload();
}

/** Choosing a folder to open, in the page (where the shell has no folder dialog of its own). */
const pickingFolder = shallowRef<((path: string | null) => void) | null>(null);
function pickFolder(): Promise<string | null> {
  if (props.shell.chooseFolder) return props.shell.chooseFolder('open');
  return new Promise((resolve) => {
    pickingFolder.value = (path) => {
      pickingFolder.value = null;
      resolve(path);
    };
  });
}

/**
 * Open a folder…: any folder on the host's computer, as a workspace. One that
 * is not yet a repository is made one once the person agrees, in the words the
 * desktop app always used.
 */
async function openFolder() {
  if (!canOpenFolder.value) {
    notice.value = { kind: 'warn', text: ownerOff.value ?? S.app.cannotOpenFolder };
    return;
  }
  const path = await pickFolder();
  if (!path) return;
  try {
    let answer = await hubApi.value.openFolder(path);
    if ('notRepository' in answer) {
      const n: NotRepository = answer.notRepository;
      if (!(await askConfirm(`${S.openFolder.useAsk(n.name)} ${S.openFolder.useDetail(n.entries)}`, S.openFolder.use))) return;
      answer = await hubApi.value.openFolder(n.path, true);
      if ('notRepository' in answer) return;
    }
    const w = answer.workspace;
    leaveWorkspace();
    await loadHub(w.id);
    notice.value = { kind: 'info', text: S.openFolder.opened(w.name) };
  } catch (e) {
    fail(e);
  }
}

async function workspaceAdded(w: HubWorkspace) {
  addingWorkspace.value = false;
  leaveWorkspace();
  await loadHub(w.id);
  notice.value = { kind: 'info', text: w.peers ? S.app.joined(w.name) : S.app.made(w.name) };
}

async function removeWorkspace(id: string) {
  const w = hub.value?.find((x) => x.id === id);
  if (!w || !(await askConfirm(S.app.removeWorkspace(w.name, w.path), S.app.stopUsing, true))) return;
  try {
    await hubApi.value.remove(id);
    if (chosen.value === id) {
      leaveWorkspace();
      chosen.value = null;
    }
    await loadHub();
  } catch (e) {
    fail(e);
  }
}

// A workspace whose folder a cloud storage service keeps (0103): said each time
// it is opened, with Move… where the host lets this person move it.
let cloudSaidFor: string | null = null;
watch([ready, chosen, hub], () => {
  const id = ready.value ? chosen.value : null;
  const w = id ? hub.value?.find((x) => x.id === id) : undefined;
  if (!w?.cloud) {
    if (id !== cloudSaidFor) cloudSaidFor = null;
    return;
  }
  if (cloudSaidFor === w.id) return;
  cloudSaidFor = w.id;
  const actions = workspacesFolder.value ? [{ label: S.app.moveOutOfCloud, run: () => void moveOutOfCloud(w.id), testid: 'move-out-of-cloud' }] : undefined;
  notice.value = { kind: 'warn', text: S.app.inCloud(w.name, w.cloud), ...(actions ? { actions } : {}) };
});

/** Move a workspace's folder out of the cloud service's, into the host's folder for workspaces (0103). */
async function moveOutOfCloud(id: string) {
  const w = hub.value?.find((x) => x.id === id);
  const into = workspacesFolder.value;
  if (!w?.cloud || !into) return;
  if (!(await askConfirm(S.app.moveAsk(w.name, w.cloud, w.path, into), S.app.move))) return;
  notice.value = { kind: 'info', text: S.app.moving(w.name, w.cloud) };
  // Its host closes while it moves: the open workspace is left, and opened again where it now is.
  const wasOpen = chosen.value === id;
  if (wasOpen) {
    leaveWorkspace();
    chosen.value = null;
  }
  try {
    const moved = await hubApi.value.move(id);
    await loadHub(wasOpen ? id : undefined);
    notice.value = { kind: 'info', text: S.app.moved(moved.name, moved.path) };
  } catch (e) {
    notice.value = null;
    await loadHub(wasOpen ? id : undefined);
    fail(e);
  }
}

// Each format's editor module, unless this person turned it off (Components).
const editorsOff = ref(loadEditorsOff());
const editorFor = (typeId: string) => (editorsOff.value.includes(typeId) ? undefined : allEditors.value[typeId]);
/** The open document's header, for Document settings to edit: its format's editor module (if on) says how, through the live editor. */
const header = computed(() => {
  const spec = type.value ? editorFor(type.value.id)?.header : undefined;
  const e = editor.value;
  return spec && e?.view ? { view: e.view, spec, version: e.docVersion, hidden: fh.ownHeaderFields() } : null;
});
/** The editor modules that are on: their cues and keys are on the Markdown and shortcuts sheet. */
const editorsOn = computed(() => Object.fromEntries(Object.entries(allEditors.value).filter(([id]) => !editorsOff.value.includes(id))));
/** The sheet's lines: the editor modules', and those of the features in use (0082). */
const helpEditors = computed(() => ({ ...editorsOn.value, ...fh.help.value }));
function setEditorsOff(ids: string[]) {
  editorsOff.value = ids;
  saveEditorsOff(ids);
  you.change({ editorsOff: ids });
}

// Your settings, kept by the hub in a workspace of your own where it keeps them (0205): what is set elsewhere applied
// here, and kept in this browser too (for a page of a host that does not keep them); each change here sent there.
const you = useYou({
  hub: () => hubApi.value,
  owner: () => canChangeSettings.value,
  local: () => ({ name: settings.value.name, email: settings.value.email, color: settings.value.color, editorsOff: editorsOff.value, featuresHidden: fh.hidden.value }),
  apply: (s) => {
    const next = { ...settings.value, ...(s.name !== undefined ? { name: s.name } : {}), ...(s.email !== undefined ? { email: s.email } : {}), ...(s.color !== undefined ? { color: s.color } : {}) };
    if (next.name !== settings.value.name || next.email !== settings.value.email || next.color !== settings.value.color) {
      saveSettings(next);
      settings.value = next;
    }
    if (s.editorsOff && JSON.stringify(s.editorsOff) !== JSON.stringify(editorsOff.value)) {
      editorsOff.value = s.editorsOff;
      saveEditorsOff(s.editorsOff);
    }
    if (s.featuresHidden && JSON.stringify(s.featuresHidden) !== JSON.stringify(fh.hidden.value)) fh.setHidden(s.featuresHidden);
  },
});
function setHiddenFeatures(ids: string[]) {
  fh.setHidden(ids);
  you.change({ featuresHidden: ids });
}

function toggleHelp() {
  helpOpen.value = !helpOpen.value;
  if (helpOpen.value) docMenu.value = null;
}

// ⌘, (Ctrl+,) opens Settings at what is in front of you; ⌘/ the Markdown and shortcuts sheet; ⇧⌘F
// searches every file; ⇧⌘R renders the document to preview it; ⌥⌘N is a new document (0156). While another dialog is open they wait.
const onKey = (e: KeyboardEvent) => {
  if (e.defaultPrevented) return;
  const k = (spec: string) => keyMatches(e, spec);
  if (k(APP_KEYS.menu) && !dialogOpen()) {
    e.preventDefault();
    openSettingsHere();
  } else if (k(APP_KEYS.help) && (helpOpen.value || !dialogOpen())) {
    e.preventDefault();
    toggleHelp();
  } else if (dialogOpen()) {
    // Keys for the page wait while a dialog is open.
  } else if (k(APP_KEYS.preferences)) {
    e.preventDefault();
    openSettings();
  } else if (k(APP_KEYS.newDocument)) {
    e.preventDefault();
    newDocument();
  } else if (k(APP_KEYS.navigation) && layoutMount.value && !pageAlone.value) {
    e.preventDefault();
    setNavHidden(!navHidden.value);
  } else if (k(APP_KEYS.beside) && ready.value && !pageAlone.value) {
    // The pane beside, opened or closed (0192).
    e.preventDefault();
    toggleBeside();
  } else if ((k(APP_KEYS.back) || k(APP_KEYS.forward)) && ready.value) {
    // Back and forward in the active pane's tab (0192).
    e.preventDefault();
    goTab(k(APP_KEYS.back) ? -1 : 1);
  } else {
    // A feature's command or panel, by its keys (0082, 0089, 0091).
    fh.commandKey(e);
  }
};
onMounted(() => {
  window.addEventListener('keydown', onKey);
  window.addEventListener('mouseup', onMouseBack);
  props.shell.onHelp?.(() => {
    if (!helpOpen.value) toggleHelp();
  });
  // The desktop app's own menu: Settings (⌥⌘,) and Open Folder (⌘O) are the page's, as in a browser.
  props.shell.onPreferences?.(() => {
    if (!settingsOpen.value) openSettings();
  });
  // Not under a dialog: another workspace opened beneath it would be what it then acts on (Permissions, Invite, Settings).
  props.shell.onOpenFolder?.(() => {
    if (!dialogOpen()) void openFolder();
  });
  // Its File menu's New Document (⌘N, 0156): as ＋, unless a dialog is open.
  props.shell.onNewDocument?.(() => {
    if (!dialogOpen()) newDocument();
  });
  // The desktop app downloaded an update (decision 0051): it installs when the app quits, or now; what is new in it
  // is in its release notes, which open in the browser (0143).
  props.shell.onUpdateReady?.((version, notes) => {
    // Restart now last, at the right of the notice's buttons; Release notes, if any, at the left.
    const actions: NonNullable<Notice['actions']> = [{ label: S.app.restartToUpdate, run: () => props.shell.restartToUpdate?.(), testid: 'update-restart' }];
    if (notes && /^https:\/\//i.test(notes)) actions.unshift({ label: S.app.releaseNotes, run: () => void window.open(notes, '_blank', 'noopener'), testid: 'update-notes' });
    notice.value = { kind: 'info', text: S.app.updateReady(version), actions };
  });
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('mouseup', onMouseBack);
});
/** A mouse's own back and forward buttons (0192): in the tab of the pane under it, as a browser's tab goes. */
function onMouseBack(e: MouseEvent) {
  if ((e.button !== 3 && e.button !== 4) || !ready.value || dialogOpen()) return;
  const group = (e.target as Element | null)?.closest?.<HTMLElement>('[data-testid="pane"]')?.dataset.group;
  e.preventDefault();
  goTab(e.button === 3 ? -1 : 1, group && layout.value.groups[group] ? group : layout.value.active);
}

/**
 * Open something in the panes (0192): its tab shown where the pane has one; else in place of what the active pane's
 * tab shows (`here`, the way back kept), a tab of its own (`tab`), or beside (`beside`); in a group said, if one is.
 */
function openTarget(target: L.TabTarget, o: { in?: OpenIn; group?: string } = {}) {
  if (o.in === 'beside' && !o.group) layout.value = L.beside(layout.value, target);
  else layout.value = L.open(layout.value, target, { group: o.group, tab: o.in === 'tab' });
}
/** Open a file (0178, 0192), as `openTarget`. */
function select(next: string | null, o: { in?: OpenIn; group?: string } = {}) {
  if (next === null) return;
  // What a renamed file's editor left for the editor at its new name (0136) is for that file alone.
  if (carriedEdits.value && carriedEdits.value.path !== next) carriedEdits.value = null;
  openTarget({ kind: 'file', path: next }, o);
}
/**
 * A folder in one of its views, opened (0096, 0178, 0192): in place of the same folder's tab in another view, where
 * that is shown, and of files chosen together where others were (0150: choosing one more is no step to go back to).
 */
function openFolderTab(target: Extract<L.TabTarget, { kind: 'folder' }>, how: OpenIn = 'here') {
  const g = layout.value.active;
  const t = tabOf(g);
  const same = t?.kind === 'folder' && t.folder === target.folder && (t.paths ?? []).join('\n') === (target.paths ?? []).join('\n');
  const chosenAgain = t?.kind === 'folder' && !!t.paths && !!target.paths;
  if (how === 'here' && ((same && t.view !== target.view) || chosenAgain)) layout.value = L.retarget(layout.value, g, t!.id, target);
  else openTarget(target, { in: how });
}
// A pane shows another tab: what it had of the one before (its editor's word, a past version, the Source view) goes.
watch(() => L.groupOrder(layout.value).map((g) => `${g}:${placeKeyOf(tabOf(g)) ?? ''}`).join('\n'), (now, was) => {
  const before = new Set((was ?? '').split('\n'));
  for (const line of now.split('\n')) {
    if (before.has(line)) continue;
    const p = panes.get(line.slice(0, line.indexOf(':')));
    if (!p) continue;
    p.status = null;
    p.viewing = null;
    p.showSource = false;
  }
});
// A note about the document being left goes with it; one about anything else (an update ready
// to install, a folder kept in a cloud service's, how a sync went) stays until dismissed (0136).
watch(path, () => {
  if (notice.value?.document) notice.value = null;
});

/**
 * What the main area shows instead of a document (0096): a folder, in one of
 * the folder views components give (a corkboard, an outline): the active pane's tab, where it is one.
 */
const mainView = computed(() => {
  const t = tabOf(layout.value.active);
  return t?.kind === 'folder' ? { key: t.view, folder: t.folder, ...(t.paths ? { paths: t.paths } : {}) } : null;
});
/**
 * Or a page of a component's own (0179: an item of a reference library, whole), by its feature's id and its own
 * (`feature:page`), with what it shows: the active pane's tab, where it is one (0178).
 */
const mainPage = computed(() => {
  const t = tabOf(layout.value.active);
  return t?.kind === 'page' ? { key: t.page, arg: t.arg } : null;
});
/**
 * A feature's page shown in the main area, in a document's place (0179): as a file is opened (0192), in place of
 * what the active pane shows unless said otherwise (`keep`, 0185's, a tab of its own), named by its `arg`'s `title`
 * where it has one. Whether it was (the feature has none such, else).
 */
function showPage(feature: string, page: string, arg: Json, o: { keep?: boolean; in?: OpenIn } = {}): boolean {
  const key = `${feature}:${page}`;
  if (!fh.pages.value.some((p) => p.key === key)) return false;
  openTarget({ kind: 'page', page: key, arg }, { in: o.in ?? (o.keep ? 'tab' : 'here') });
  return true;
}
/** A pane's page (0179), drawn anew only for another page, what it shows, or component: made once for each and kept. */
const pageMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
function pageMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
  if (t?.kind !== 'page') return null;
  const entry = fh.pages.value.find((p) => p.key === t.page);
  if (!entry) return null;
  const id = `${t.page}|${JSON.stringify(t.arg)}`;
  const had = pageMounts.get(id);
  if (had && had.entry === entry) return had.mount;
  const arg = t.arg;
  const mount = (el: HTMLElement) => entry.page.mount(el, pageContext(entry.active.ctx, navApp, navEvents, arg));
  pageMounts.set(id, { entry, mount });
  return mount;
}
/** The folder view last shown, in this browser: a folder clicked in the tree is shown in it again. */
const LAST_FOLDER_VIEW = 'kuraa:folder-view';
function showFolder(folder: string, key?: string, how?: OpenIn): boolean {
  folder = folder.replace(/\/+$/, '');
  // Those offered for this folder (0142: a set's list only for a set), the one asked for, else one that is first for
  // it (a set in its list), else the one last shown, else the first.
  const views = offeredViews(folder);
  const last = browserStorage().local.get(LAST_FOLDER_VIEW);
  const asked = views.find((v) => v.key === key);
  const first = asked ? undefined : views.find((v) => {
    try {
      return v.view.first?.(folder) === true;
    } catch {
      return false;
    }
  });
  const found = asked ?? first ?? views.find((v) => v.key === last) ?? views[0];
  if (!found) return false;
  // What was chosen is remembered, not what the folder chose for itself: a set's list is no folder's view but a set's.
  if (!first) browserStorage().local.set(LAST_FOLDER_VIEW, found.key);
  openFolderTab({ kind: 'folder', view: found.key, folder }, how);
  return true;
}
/** The folder view last shown for files chosen together, in this browser (0150). */
const LAST_SELECTION_VIEW = 'kuraa:selection-view';
/**
 * Several files and folders chosen in navigation shown together in the main area (0150), in a folder view that offers
 * selections: the one asked for, else the one last shown for a selection, else the first.
 */
function showFiles(paths: string[], key?: string, how?: OpenIn): boolean {
  const views = selectionViews();
  const last = browserStorage().local.get(LAST_SELECTION_VIEW);
  const found = views.find((v) => v.key === key) ?? views.find((v) => v.key === last) ?? views[0];
  if (!found || !paths.length) return false;
  browserStorage().local.set(LAST_SELECTION_VIEW, found.key);
  openFolderTab({ kind: 'folder', view: found.key, folder: '', paths: [...paths] }, how);
  return true;
}
/** The folder views offered for files chosen together (0150). */
const selectionViews = () => fh.folderViews.value.filter((v) => v.view.selection === true);
/** The folder views offered for a folder (0142); where some say they are its only ones, those alone (0164: a set's list). */
function offeredViews(folder: string) {
  const asks = (v: (typeof fh.folderViews.value)[number], q: 'offers' | 'only', absent: boolean) => {
    try {
      return v.view[q]?.(folder) ?? absent;
    } catch {
      return false;
    }
  };
  const offered = fh.folderViews.value.filter((v) => asks(v, 'offers', true));
  const only = offered.filter((v) => asks(v, 'only', false));
  return only.length ? only : offered;
}
/**
 * The way back from a document in a folder that is shown in a view of its own (0167: a document in a set, its list):
 * the folders above the document, from the workspace down, the workspace itself left out (it is navigation's), each
 * shown when clicked. None for a document in any other folder.
 */
function crumbsOf(p: string | null): { path: string; name: string }[] {
  const at = p?.lastIndexOf('/') ?? -1;
  if (at < 0) return [];
  const folder = p!.slice(0, at);
  const own = offeredViews(folder).some((v) => {
    try {
      return v.view.first?.(folder) === true;
    } catch {
      return false;
    }
  });
  if (!own) return [];
  const parts = folder.split('/');
  return parts.map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }));
}
/** The folder view shown in the active pane, while it is one of a feature in use. */
const shownFolderView = computed(() => {
  const m = mainView.value;
  const entry = m ? fh.folderViews.value.find((v) => v.key === m.key) : undefined;
  return m && entry ? { ...m, entry } : null;
});
/** A pane's folder view (0178), drawn anew only for another folder, view or component: made once for each and kept. */
const folderMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
function folderMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
  if (t?.kind !== 'folder') return null;
  const entry = fh.folderViews.value.find((v) => v.key === t.view);
  if (!entry) return null;
  const { folder, view: key, paths } = t;
  const id = `${key}|${folder}|${paths?.join('\n') ?? ''}`;
  const had = folderMounts.get(id);
  if (had && had.entry === entry) return had.mount;
  const mount = (el: HTMLElement) => entry.view.mount(el, folderViewContext(entry.active.ctx, navApp, navEvents, {
    folder,
    key,
    // Files chosen together (0150): the views that offer selections; else the folder's.
    views: () => (paths ? selectionViews() : offeredViews(folder)).map((v) => ({ key: v.key, label: v.view.label })),
    selection: paths ?? null,
  }));
  folderMounts.set(id, { entry, mount });
  return mount;
}

/**
 * A file or folder moved, or a folder arranged, shown at once (0093): the file
 * list and the folders' orders as they will be, while the host moves it,
 * commits it and keeps the order; then the host's own list, as after any
 * change (refreshTree). Where it fails, the list as the host has it again, and
 * why (FileActions says). Not where the open document moves with it: the
 * editor follows it once the host has moved it, as before.
 */
async function movedAtOnce(from: string, folder: string, names: string[] | null, done: () => Promise<boolean | undefined> | undefined): Promise<boolean> {
  from = from.replace(/\/+$/, '');
  folder = folder.replace(/\/+$/, '');
  if (!openPaths().some((open) => open === from || open.startsWith(`${from}/`))) showMoved(from, folder, names);
  const ok = (await done()) ?? false;
  if (!ok) await refreshTree();
  return ok;
}
function showMoved(from: string, folder: string, names: string[] | null) {
  const name = from.slice(from.lastIndexOf('/') + 1);
  const fromDir = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '';
  const to = folder ? `${folder}/${name}` : name;
  const moved = (p: string) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
  if (to !== from) {
    files.value = files.value.map((f) => {
      const p = moved(f.path);
      if (p === f.path && !f.of) return f;
      return { ...f, path: p, ...(f.of ? { of: moved(f.of) } : {}) };
    });
  }
  const next: Record<string, string[]> = {};
  // A folder's own order, and those of the folders in it, go with it.
  for (const [k, v] of Object.entries(orders.value)) next[to !== from ? moved(k) : k] = v;
  if (fromDir !== folder && next[fromDir]) next[fromDir] = next[fromDir].filter((n) => n !== name);
  if (names) next[folder] = names;
  else if (next[folder] && !next[folder].includes(name)) next[folder] = [...next[folder], name];
  orders.value = next;
  // Shown as the newest: refreshes asked before it are passed over when they answer (above refreshTree).
  treeShown = ++treeAsked;
}

/**
 * New documents with no file yet (0097), by path: open in the editor, their
 * room empty, their file made by the host when there is first something in
 * them. One left untouched is never written. Gone from here once the file list
 * has the file.
 */
const drafts = ref(new Set<string>());
/** A new document opened (0097), in place of what the active pane shows (0192), the way back kept. */
function openDraft(p: string) {
  drafts.value = new Set([...drafts.value, p]);
  select(p);
}
watch(files, (list) => {
  if (!drafts.value.size) return;
  const made = new Set(list.map((f) => f.path));
  const left = [...drafts.value].filter((p) => !made.has(p));
  if (left.length !== drafts.value.size) drafts.value = new Set(left);
});
/** The keys for a new document (0156), the first the one to show: the desktop app's ⌘N (its File menu's), and ⌥⌘N, a browser's. */
const newDocumentKeys = props.shell.onNewDocument ? [DESKTOP_NEW_DOCUMENT, APP_KEYS.newDocument] : [APP_KEYS.newDocument];
/** ＋ (0097): a new document at once, in the folder shown, else at the top; the cursor in its title. */
function newDocument() {
  void fileActions.value?.create(shownFolderView.value?.folder ?? '');
}
/** Nothing open: a blank page, a new document with no file until something is written in it (0097). */
function blankPage() {
  if (path.value && drafts.value.has(path.value)) return;
  void fileActions.value?.create('');
}
watch([ready, path, mainView, mainPage, () => fileActions.value], () => {
  if (ready.value && !path.value && !mainView.value && !mainPage.value && fileActions.value && !editingSettings.value) {
    void fileActions.value.create('');
  }
});

/** Open a file (if it is not open), and Settings at its section. */
function openDocumentSettings(next: string) {
  select(next);
  view(null);
  openSettings('document');
}

// Refreshes overlap (a file made here, work arriving from another device): an
// answer is shown only if no later one has been, and only for the workspace
// still open. A move shown at once (showMoved) counts as a later one: an answer
// asked before it would put back the order it changed (the next key on the
// moved row then working from that), and the move's own refresh follows it.
let treeAsked = 0;
let treeShown = 0;

/** An image, by its type or its name: one to ask about in the dialog (which says if it cannot be added). */
const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|heic|heif|tiff?|bmp)$/i.test(f.name);
/**
 * Files dropped on the file list from the computer, or chosen by a folder's Add images… (0209): the images asked about as images pasted into a document
 * are (0108: their size, what is removed from them, what they add to the workspace; no description, which only a
 * document keeps), then added to the folder as files of their own, one after another, and the first opened. What is
 * not an image is said, and left: Import brings in documents.
 */
async function addFiles(folder: string, dropped: File[]): Promise<string[]> {
  const images = dropped.filter(isImageFile);
  const others = dropped.filter((f) => !isImageFile(f)).map((f) => f.name);
  if (others.length) notice.value = { kind: 'warn', text: S.addFiles.notImages(others) };
  if (!images.length) return [];
  const asked = api.value;
  const chosen = await chooseImages(images.map((f) => ({ file: f, name: f.name, alt: '' })), () => asked.storage().then((r) => r.history, () => null), { described: false });
  if (!chosen?.length || asked !== api.value) return [];
  const added: string[] = [];
  const failed: string[] = [];
  for (const im of chosen) {
    try {
      added.push((await asked.addFolderImage(folder, im.name, im.file, person())).path);
    } catch (e) {
      failed.push(S.addFiles.failed(im.name, e instanceof Error ? e.message : String(e)));
    }
  }
  if (asked !== api.value) return added;
  if (added.length) await refreshTree();
  if (added[0]) select(added[0]);
  if (failed.length) notice.value = { kind: 'warn', text: failed.join(' ') };
  return added;
}

/** Images chosen in the system's dialog, from a folder's menu (Add images…): added to it as dropped ones are. */
const imagesPicker = useTemplateRef<HTMLInputElement>('imagesPicker');
let imagesFolder = '';
function pickImages(folder: string) {
  const input = imagesPicker.value;
  if (!input) return;
  imagesFolder = folder;
  input.value = '';
  input.click();
}
function imagesPicked() {
  const files = [...(imagesPicker.value?.files ?? [])];
  if (files.length) void addFiles(imagesFolder, files);
}

/** The panes as kept from before (0178), until the file list has said whether their files are still there. */
let restored = false;
async function refreshTree(selectPath?: string | null) {
  const asked = api.value;
  const from = path.value;
  const n = ++treeAsked;
  try {
    const [ws, tree] = await Promise.all([asked.workspace(), asked.tree()]);
    if (asked !== api.value) return;
    if (n > treeShown) {
      treeShown = n;
      const before = new Set(files.value.map((f) => f.path));
      workspace.value = ws;
      files.value = tree.files;
      folderMarks.value = tree.folders ?? [];
      orders.value = tree.orders ?? {};
      error.value = null;
      // Tabs of files gone close (0178): those kept from before, whose files may have gone since (deleted, renamed,
      // on another device or while the page was away); and those not shown, whose files went since the list before.
      // A file shown is told of by its editor, which follows it where it went (followGone). Nothing left open is a
      // blank page (0097), not a main pane with nothing in it (0136).
      const now = new Set(tree.files.map((f) => f.path));
      const shown = new Set(openPaths());
      const kept = restored;
      restored = false;
      settleCutOff(now, shown);
      // Not a file being renamed or moved here, the host not having answered yet: it has often done so already, so
      // the list no longer has it (since 0204's feed, the list is asked again as the host commits); its tabs follow it
      // once it answers, or, cut off, from the next list (settleCutOff). Closed now, they were lost.
      const moving = (p: string) => [...renaming].some((m) => p === m.from || p.startsWith(`${m.from}/`));
      layout.value = L.closeWhere(layout.value, (t) => t.kind === 'file' && !drafts.value.has(t.path) && !moving(t.path) && !now.has(t.path) && (kept || (before.has(t.path) && !shown.has(t.path))));
      // Which features are on may have come with the files (a merge): asked again.
      void fh.load();
    }
    // Only if nothing else was opened meanwhile: a late answer does not take the person back to what they left (0134).
    if (selectPath && path.value === from) select(selectPath);
  } catch (e) {
    if (asked === api.value) fail(e);
  }
}

watch([api, editingSettings, ready], () => {
  if (!editingSettings.value && ready.value) void refreshTree();
}, { immediate: true });

// The workspace's change feed (0204): the host says when its files change, to this page whatever it shows (a
// document, a PDF, a component's page, a folder's view, nothing), and which. The list is asked for again a moment
// after (a burst of changes, and the room's word for the same, once); a file shown as it is (a PDF) that changed is
// drawn again. Followed as long as the workspace is open, and come again after the host or the network was away.
/** Each shown file's drawing, by path: one more each time the file changes, which draws it afresh (its FeatureMount's key). */
const shownDrawn = shallowRef(new Map<string, number>());
/** Paths said to have changed since the list was last asked for; null: any may have. */
let changedSince: Set<string> | null = new Set();
let treeTimer: ReturnType<typeof setTimeout> | undefined;
function treeSoon(paths: string[] | null = []) {
  if (!paths) changedSince = null;
  else if (changedSince) for (const p of paths) changedSince.add(p);
  clearTimeout(treeTimer);
  treeTimer = setTimeout(() => {
    const changed = changedSince;
    changedSince = new Set();
    const shown = openPaths().filter((p) => shownAt(p) && (!changed || changed.has(p)));
    if (shown.length) {
      const next = new Map(shownDrawn.value);
      for (const p of shown) next.set(p, (next.get(p) ?? 0) + 1);
      shownDrawn.value = next;
    }
    if (!editingSettings.value && ready.value) void refreshTree();
  }, 150);
}
onBeforeUnmount(() => clearTimeout(treeTimer));
watch([api, ready], ([a, isReady], _was, onCleanup) => {
  if (!isReady) return;
  const host = a;
  onCleanup(followChanges(() => host.changesSocket(), {
    files: (paths) => treeSoon(paths),
    // Again after being away: anything may have changed meanwhile. The first time, only the list (drawn just now).
    ready: (first) => {
      treeSoon(first ? [] : null);
      if (!first) void you.load();
    },
    // Your settings, changed here or on another computer of yours (0205).
    you: () => void you.load(),
  }));
}, { immediate: true });

/**
 * How the open workspace syncs, apart from any document: its devices and its
 * online copies, for the light beside its name and Sync now in its menu. Asked
 * every few seconds (less often while the window is hidden).
 */
const link = shallowRef<WorkspaceLink | null>(null);
let linkTimer: ReturnType<typeof setTimeout> | undefined;
async function loadLink() {
  clearTimeout(linkTimer);
  const asked = api.value;
  const next = await loadWorkspaceLink(asked);
  if (asked !== api.value) return;
  link.value = next;
  linkTimer = setTimeout(() => void loadLink(), document.hidden ? 30_000 : 5_000);
}
watch([api, ready], () => {
  link.value = null;
  clearTimeout(linkTimer);
  if (ready.value) void loadLink();
}, { immediate: true });
onBeforeUnmount(() => clearTimeout(linkTimer));

/**
 * A file shown in a pane was renamed (to `to`) or deleted (null), here or on another device, and its room closed:
 * its tabs, in every pane, show it where it went, once the file list has it there (a rename made on this host is
 * said as it starts); else they close.
 */
async function followGone(from: string, to: string | null) {
  const asked = api.value;
  for (let i = 0; i < 20; i++) {
    await refreshTree();
    if (asked !== api.value) return;
    if (!to || files.value.some((f) => f.path === to)) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  if (to && files.value.some((f) => f.path === to)) followRename(from, to);
  else layout.value = L.closeWhere(layout.value, (t) => t.kind === 'file' && t.path === from);
}
/** The files shown in the panes now: each group's tab shown, where it is a file. */
const openPaths = () => Object.keys(layout.value.groups).map(pathOf).filter((p): p is string => !!p);
/** The same, followed: a new document is left once none shows it (FileActions). */
const shownPaths = computed(openPaths);
/**
 * The host's API as what changes files uses it (navigation, components): a file or folder renamed or moved, its
 * tabs not shown follow it at once (0178); one shown follows its editor, which is told (followGone), so what was
 * typed in it on its way to the host goes with it (0136).
 */
const filesApi = computed(() => {
  const a = api.value;
  return new Proxy(a, {
    get(target, key) {
      if (key === 'renameFile') {
        return async (from: string, to: string, ...rest: unknown[]) => {
          const move: Renaming = { from: from.replace(/\/+$/, ''), to: to.replace(/\/+$/, '') };
          renaming.add(move);
          keepLayout();
          try {
            const r = await (target.renameFile as (...args: unknown[]) => Promise<unknown>).call(target, from, to, ...rest);
            const shown = new Set(Object.keys(layout.value.groups).map((g) => layout.value.groups[g]!.shown));
            renaming.delete(move);
            followRename(move.from, move.to, (t) => t.kind === 'file' && shown.has(t.id));
            return r;
          } catch (e) {
            // Refused by the host: kept as they are. Not answered (the page going away cuts the request off, as it
            // reloads): whether it was made is not known here, so kept as made, for a page that comes next, until
            // the next file list says (settleCutOff).
            if (e instanceof ApiError && e.status) {
              renaming.delete(move);
              keepLayout();
            } else move.cut = true;
            throw e;
          }
        };
      }
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === 'function' ? (v as (...args: unknown[]) => unknown).bind(target) : v;
    },
  }) as typeof a;
});
/** Edits typed in a file's room before it was renamed or moved, which the host never had: for the editor of the file at its new path. */
const carriedEdits = shallowRef<{ path: string; edits: CarriedEdits } | null>(null);

/**
 * A link ⌘-clicked in the document: a web address (or an email's) where the
 * system opens it (the desktop app hands those to the browser); a file of the
 * workspace, written relative to this document, opened here.
 */
function openLink(href: string, from: string | null = path.value) {
  // A component's own kind of link first (0182: a document by its id).
  if (fh.openLink(href, from ?? null)) return;
  if (/^(https?|mailto):/i.test(href)) {
    window.open(href, '_blank', 'noopener');
    return;
  }
  // A place in this document (#a-heading): it is open already.
  if (href.startsWith('#')) return;
  const target = from ? workspacePath(from, href) : null;
  if (target && files.value.some((f) => f.path === target)) select(target);
  else notice.value = { kind: 'warn', text: S.editor.noLinkTarget(href), document: true };
}

/**
 * A document's live editor drawn in a component's element (0148: `mountEditor`): the app's own editor, embedded
 * (EmbeddedEditor), with what the open document's has: its type and its format's editor, what the host runs, the
 * features in use as they are now. Rendered in the app's context, so it is part of the page as the open one is.
 */
const appContext = getCurrentInstance()!.appContext;
function mountEmbedded(element: HTMLElement, p: string, o?: EmbedOptions): EmbeddedEditorHandle {
  const id = files.value.find((f) => f.path === p)?.type;
  const t = id ? registry.value.get(id) : undefined;
  if (!t) throw new Error(S.editor.cannotEmbed(p));
  const vnode = h(EmbeddedEditor, {
    api: api.value,
    settings: settings.value,
    path: p,
    type: t,
    run: workspace.value?.run ?? null,
    formatEditor: editorFor(t.id),
    features: features.value,
    featureCommands: fh.editorCommands.value,
    featureItems: fh.menuItems,
    spelling: props.shell.spelling,
    // As the open document (readOnly): typed in at once where the workspace is known not to be shared, which has no rules.
    writableUntilKnown: sharedKnown.value && !sharedWithDevices.value,
    onGone: (to: string | null) => o?.onGone?.(to),
    compact: !!o?.compact,
    onOpenLink: openLink,
  });
  vnode.appContext = appContext;
  render(vnode, element);
  let gone = false;
  const view = (): PMView | null => (gone ? null : ((vnode.component?.exposed as { view?: () => PMView | null } | null)?.view?.() ?? null));
  return {
    view,
    focus(at = 'start') {
      const go = (tries: number) => {
        if (gone) return;
        const v = view();
        if (!v) {
          if (tries < 400) setTimeout(() => go(tries + 1), 25);
          return;
        }
        // Its start is its title, where the page shows one (0055).
        const title = at === 'start' ? v.dom.querySelector<HTMLElement>('.doc-title[contenteditable="true"]') : null;
        if (title) {
          title.focus();
          const r = document.createRange();
          r.setStart(title, 0);
          r.collapse(true);
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(r);
          title.scrollIntoView({ block: 'nearest' });
          return;
        }
        v.dispatch(v.state.tr.setSelection(at === 'start' ? Selection.atStart(v.state.doc) : Selection.atEnd(v.state.doc)).scrollIntoView());
        v.focus();
      };
      go(0);
    },
    destroy() {
      if (gone) return;
      gone = true;
      render(null, element);
    },
  };
}

/** Sync now (the workspace's menu): with the other devices and the online copies, saying how it went. */
const syncing = ref(false);
async function syncNow() {
  if (syncing.value) return;
  syncing.value = true;
  const asked = api.value;
  try {
    const r = await asked.sync();
    if (asked === api.value) notice.value = { kind: r.ok ? 'info' : 'warn', text: r.message };
    await refreshTree();
  } catch (e) {
    // Refused (409): it says why, as a sync that did not go through.
    const said = e instanceof ApiError && (e.body as { message?: string } | undefined)?.message;
    if (asked === api.value) notice.value = { kind: 'warn', text: said || (e as Error).message };
  } finally {
    syncing.value = false;
    if (asked === api.value) void loadLink();
  }
}
// The workspaces' menu, if open, follows how the open one syncs.
watch([link, syncing], () => redrawWorkspaceMenu());

// Whether it syncs with other devices: asked of each workspace as it opens.
watch([api, ready], () => {
  sharedWithDevices.value = false;
  sharedKnown.value = false;
  if (ready.value) void checkShared();
}, { immediate: true });

// The workspace renamed (here, or on another device: 0061): the list of workspaces says so too.
watch(() => workspace.value?.name, (now, was) => {
  if (now && was && now !== was) void loadHub();
});

/**
 * Where you were in each tab (0178), by tab and what it showed (0192: a tab goes back to where it was): a document's
 * place (its selection, and how far it was scrolled), or how far a folder's view was scrolled. Put back as the tab
 * shows it again, in its pane, by Back, or after a reload; kept for you in this browser, per workspace, beside the
 * panes.
 */
type TabPlace = { editor?: Place; scroll?: number; shown?: unknown };
const PLACES_KEY = 'kuraa:tab-places';
let tabPlaces = new Map<string, TabPlace>();
function readPlaces(key: string): Map<string, TabPlace> {
  try {
    const kept = JSON.parse(browserStorage().local.get(key) ?? '{}') as Record<string, TabPlace>;
    return new Map(Object.entries(kept));
  } catch {
    return new Map();
  }
}
let placesTimer: ReturnType<typeof setTimeout> | undefined;
/** A tab's place, as told; kept a moment later (only the tabs there still are). */
function keepPlace(key: string, place: TabPlace) {
  tabPlaces.set(key, { ...tabPlaces.get(key), ...place });
  clearTimeout(placesTimer);
  placesUnsaved = true;
  placesTimer = setTimeout(savePlaces, 400);
}
let placesUnsaved = false;
/** The tabs' places written for this browser: a moment after the last change, or at once as the page is left (0214). */
function savePlaces() {
  clearTimeout(placesTimer);
  if (!placesUnsaved || layoutOf !== layoutKey()) return;
  placesUnsaved = false;
  // Only for what the tabs there are show, or may go back or forward to.
  const keys = new Set(Object.values(layout.value.groups).flatMap((g) => g.tabs.flatMap((t) => [t, ...(t.back ?? []), ...(t.forward ?? [])].map((x) => placeKey(t.id, x)))));
  for (const k of [...tabPlaces.keys()]) if (!keys.has(k)) tabPlaces.delete(k);
  browserStorage().local.set(`${PLACES_KEY}:${layoutOf.slice(LAYOUT_KEY.length + 1)}`, JSON.stringify(Object.fromEntries(tabPlaces)));
}
// Left (reloaded, closed, hidden): what was kept a moment ago is not lost to the wait.
const placesOnHide = () => savePlaces();
window.addEventListener('pagehide', placesOnHide);
const placesOnHidden = () => {
  if (document.visibilityState === 'hidden') savePlaces();
};
document.addEventListener('visibilitychange', placesOnHidden);
onBeforeUnmount(() => {
  clearTimeout(placesTimer);
  window.removeEventListener('pagehide', placesOnHide);
  document.removeEventListener('visibilitychange', placesOnHidden);
});
/**
 * The tabs follow a file or folder renamed or moved (L.renamed), and where the person was in each with them (kept by
 * what the tab shows): the documents shown tell where they are first, as a renamed one's editor is a new one, opened
 * where its tab says.
 */
function followRename(from: string, to: string, skip?: (t: L.Tab) => boolean) {
  const was = layout.value;
  for (const e of paneEditors.values()) e.tellPlace();
  layout.value = L.renamed(was, from, to, skip);
  for (const m of L.movedTargets(was, layout.value)) {
    const key = placeKey(m.tab, m.from);
    const place = tabPlaces.get(key);
    if (!place) continue;
    tabPlaces.delete(key);
    keepPlace(placeKey(m.tab, m.to), place);
  }
}
/** A document's place to put back as its tab is shown: the focus with it only in the active pane, which is the one worked in. */
function placeOf(tab: L.Tab | null, active: boolean): Place | null {
  const p = tab ? tabPlaces.get(placeKey(tab.id, tab))?.editor : undefined;
  return p ? (active ? p : { ...p, focus: null }) : null;
}
/** A folder view's scroll put back as its tab is shown (0178): once what it shows is tall enough, or after a second and a half. */
function restoreFolderScroll(group: string, key: string) {
  const want = tabPlaces.get(key)?.scroll;
  if (!want) return;
  const started = Date.now();
  const tryIt = () => {
    if (placeKeyOf(tabOf(group)) !== key) return;
    const el = document.querySelector<HTMLElement>(`[data-group="${group}"] .folder-view`);
    if (el && el.scrollHeight - el.clientHeight >= want) el.scrollTop = want;
    else if (Date.now() - started < 1500) requestAnimationFrame(tryIt);
    else if (el) el.scrollTop = want;
  };
  requestAnimationFrame(tryIt);
}
// A pane shows a folder's view: its scroll as it was.
watch(() => Object.values(layout.value.groups).map((g) => `${g.id}:${placeKeyOf(L.shownTab(g)) ?? ''}`).join('\n'), (now, was) => {
  const before = new Set((was ?? '').split('\n'));
  for (const line of now.split('\n')) {
    if (before.has(line)) continue;
    const at = line.indexOf(':');
    const g = line.slice(0, at);
    const key = line.slice(at + 1);
    if (g && key && (tabOf(g)?.kind === 'folder' || tabOf(g)?.kind === 'page')) void nextTick(() => restoreFolderScroll(g, key));
  }
}, { immediate: true });
/** A folder view scrolled: kept for its tab. */
function folderScrolled(group: string, e: Event) {
  const el = e.target as HTMLElement | null;
  const t = tabOf(group);
  if (!el?.classList?.contains('folder-view') || (t?.kind !== 'folder' && t?.kind !== 'page')) return;
  keepPlace(placeKey(t.id, t), { scroll: el.scrollTop });
}

// The panes, per workspace, kept for you in this browser (0178): a reload, or the app opened again, shows them as
// they were left. Before there were panes, a tab kept its open file: that is the first tab, once.
const layoutKey = () => `${LAYOUT_KEY}:${chosen.value ?? api.value.baseUrl}`;
/** Which workspace's panes are shown: kept only under its own key, and only once they were read for it. */
let layoutOf: string | null = null;
// The theme chosen in this browser (0196, step 4): shown at once, then one of the host's brought up to date.
// A host's theme's fonts (0212, step 3) from the host; one's own's are kept in this browser.
watch(api, (a) => void startTheme(() => a.themes(), (id, n) => a.themeFont(id, n)), { immediate: true });
// A host's style (0212, step 4), where this person chose one.
watch(api, (a) => void startStyle(() => a.styles(), (id) => a.styleCss(id)), { immediate: true });
// Another workspace (however it came to be shown): a dialog about the one before, its permissions or an invitation
// to it, goes, rather than act on this one.
watch(() => api.value.baseUrl, () => {
  permissionsFor.value = null;
  inviting.value = null;
});
watch(api, () => {
  const key = layoutKey();
  let kept = L.parse(browserStorage().local.get(key));
  if (!kept) {
    const open = browserStorage().tab.get(`${OPEN_KEY}:${api.value.baseUrl}`);
    kept = open ? L.single({ kind: 'file', path: open }) : L.single();
  }
  layout.value = kept;
  layoutOf = key;
  restored = true;
  tabPlaces = readPlaces(`${PLACES_KEY}:${key.slice(LAYOUT_KEY.length + 1)}`);
}, { immediate: true });
/**
 * Renames and moves made here that the host has not answered yet: their tabs follow them once it has (filesApi),
 * and are kept where they are going meanwhile, so a page reloaded (or closed) before the answer finds them there.
 * Kept only once answered, a new document's tab (left, its file named after its title) was closed by a reload just
 * after, as a file gone, the person back at a blank page; or not, by whether the answer came first.
 */
/** A rename or move asked of the host: `cut` once its request is cut off unanswered. */
interface Renaming { from: string; to: string; cut?: boolean }
const renaming = new Set<Renaming>();
/** Renames whose answer never came, settled by a file list: the tabs follow where it was made; kept as they are where not. */
function settleCutOff(now: Set<string>, shown: Set<string>) {
  for (const m of [...renaming]) {
    if (!m.cut) continue;
    renaming.delete(m);
    const made = ![...now].some((p) => p === m.from || p.startsWith(`${m.from}/`));
    if (made) followRename(m.from, m.to, (t) => t.kind === 'file' && shown.has(t.path));
    keepLayout();
  }
}
// A draft is not kept (0097): reloaded, a blank one again; once it has its file, it is.
function keepLayout() {
  if (layoutOf !== layoutKey()) return;
  let kept = L.closeWhere(layout.value, (t) => t.kind === 'file' && drafts.value.has(t.path));
  for (const m of renaming) kept = L.renamed(kept, m.from, m.to);
  browserStorage().local.set(layoutOf, JSON.stringify(kept));
}
watch([layout, drafts], keepLayout);

/** A file of the list, as shown (with its live title), by path. */
const fileAt = (p: string | null) => (p ? shownFiles.value.find((f) => f.path === p) ?? null : null);
/** What a file is called: its title, or its filename. */
const nameOf = (p: string) => fileAt(p)?.title || p.slice(p.lastIndexOf('/') + 1);
/** A file shown as it is (0198: a PDF), as the file list says it (a draft is a document's). */
const shownAt = (p: string | null): ShownType | undefined => {
  // A document's own image too (0109, 0209), opened from the document: not in the list, but the host's.
  const id = (fileAt(p) ?? (p ? files.value.find((f) => f.path === p && f.of) : undefined))?.type;
  return id ? shownTypes.value.find((t) => t.id === id) : undefined;
};
/** How a shown file is drawn: its type's view, given the file's bytes from the host. Made once per file and type. */
const shownMounts = new Map<string, (element: HTMLElement) => () => void>();
function shownMountOf(p: string, t: ShownType, tab: string | null) {
  const key = `${api.value.baseUrl}|${t.id}|${p}|${tab ?? ''}`;
  let m = shownMounts.get(key);
  if (!m) {
    const view = allViews.value[t.id]!;
    const host = api.value;
    m = (element) => {
      // The view's own element, and over it a layer for features to draw in (0202: a bar by the selection).
      const own = document.createElement('div');
      own.className = 'shown-file-view';
      const layer = document.createElement('div');
      layer.className = 'shown-file-layer';
      layer.dataset.testid = 'shown-file-layer';
      element.append(own, layer);
      let stopFeatures: (() => void) | null = null;
      let closed = false;
      let offered: FilePlaces | null = null;
      const placesKey = `${host.baseUrl}|${p}`;
      const unmount = view.mount(own, {
        path: p,
        name: nameOf(p),
        file: (o) => host.rawFile(p, o?.signal),
        // Its type's service in the host, if it has one (0219), asked as the person looking.
        request: (method, route, o) => host.formatRequest(t.id, method, route, { ...o, by: person() }),
        // Where its tab left it (0214: a PDF's page and zoom), and where it is now, kept with the tab.
        ...(tab ? { place: tabPlaces.get(tab)?.shown, keep: (place: unknown) => keepPlace(tab, { shown: place }) } : {}),
        // Its places, once it names them: each feature in use that acts on such a file started on it.
        offer: (places) => {
          if (closed) return;
          offered = places;
          shownPlaces.set(placesKey, places);
          // A search match it was opened at (0213), now that it can be found.
          const match = shownMatches.get(placesKey);
          shownMatches.delete(placesKey);
          if (match) revealInShown(places, match);
          if (!stopFeatures) stopFeatures = fh.shownFile(p, t.id, places, layer);
        },
      });
      return () => {
        closed = true;
        stopFeatures?.();
        unmount();
        if (offered && shownPlaces.get(placesKey) === offered) shownPlaces.delete(placesKey);
      };
    };
    shownMounts.set(key, m);
  }
  return m;
}
/** A file's type: as the file list says it, or for a draft (no file yet, 0097), as its name says it. */
const typeAt = (p: string | null) => {
  const id = fileAt(p)?.type ?? (p && drafts.value.has(p) ? hostRegistry.value.resolve(p)?.id ?? null : null);
  return id ? registry.value.get(id) : undefined;
};
/** Whether a file's type here is not the host's (another version): it is not opened. */
const mismatchAt = (p: string | null) => {
  const t = typeAt(p);
  const h = t ? workspace.value?.types.find((x) => x.id === t.id) : undefined;
  return !!t && !!h && h.version !== t.version;
};

/** What the open file is called: its title, or its filename. */
const fileName = computed(() => (path.value ? nameOf(path.value) : null));

watchEffect(() => {
  // A draft (0097) has no name of its own yet: the workspace's alone.
  const own = path.value && drafts.value.has(path.value) ? null : fileName.value;
  document.title = [own, workspace.value?.name, S.app.title].filter(Boolean).join(' · ');
});
/** The open document's type: as the file list says it, or for a draft (no file yet, 0097), as its name says it. */
const type = computed(() => typeAt(path.value));
// The types the host has on: offered for new files. (Files report their own type.)
const hostRegistry = computed(() => {
  const on = workspace.value?.types.map((t) => t.id);
  if (!on) return registry.value;
  const r = new TypeRegistry();
  for (const t of registry.value.all()) if (on.includes(t.id)) r.register(t);
  return markRaw(r);
});
// One note is shown at a time: the app's or the open document's own (an outside edit merged, saving
// going again), whichever was said last. A note kept from before this document was opened (0136)
// is thus not in the way of what the document says, and is shown again once that fades.
const documentNoticeGone = shallowRef<Notice | null>(null);
const documentNotice = computed(() => {
  const n = status.value?.notice ?? null;
  return n && n !== documentNoticeGone.value ? n : null;
});
const documentSaidLast = ref(false);
watch(notice, (n) => {
  if (n) documentSaidLast.value = false;
});
watch(() => status.value?.notice, (n) => {
  if (n) documentSaidLast.value = true;
});
const shownNotice = computed(() => (documentSaidLast.value ? documentNotice.value ?? notice.value : notice.value ?? documentNotice.value));
/** A note dismissed, or faded: the app's is let go of; the document's is not shown again. */
function dismissNotice(n: Notice) {
  if (n === notice.value) notice.value = null;
  else documentNoticeGone.value = n;
}
/** The open document as panels follow it (0089): when it was last written to its file, and edits not yet at the host. */
const openDocument = computed(() => (path.value && type.value && !viewing.value ? { path: path.value, writtenAt: status.value?.lastFlushAt ?? null, unsynced: status.value?.unsynced ?? 0 } : null));

// The connection, said plainly while it is lost (after a moment, so a blink does not flash a banner).
const offline = ref(false);
let offlineTimer: ReturnType<typeof setTimeout> | undefined;
watch(() => status.value?.connection, (c) => {
  clearTimeout(offlineTimer);
  if (c === 'disconnected') offlineTimer = setTimeout(() => (offline.value = true), 1200);
  else if (c === 'connected' || !c) offline.value = false;
});
onBeforeUnmount(() => clearTimeout(offlineTimer));
const rejected = computed(() => status.value?.connection === 'unauthorized');
// How many edits are not yet sent, told to a shell that asks (a browser's tab, before it is closed with any: 0136).
// Every pane's (0178): a document not shown in the active pane has edits on their way too.
watch(() => [...panes.values()].reduce((n, p) => n + (p.status?.unsynced ?? 0), 0), (n) => props.shell.unsent?.(n));
function reconnect() {
  if (props.shell.reconnect) props.shell.reconnect();
  else location.reload();
}

/** Show a past version of a pane's file (null: back to the live one; the active pane's, unless said). The last asked wins, and only for the file still shown there. */
async function view(commit: CommitInfo | null, group = layout.value.active) {
  const pane = paneOf(group);
  const n = ++pane.viewAsked;
  const p = pathOf(group);
  if (!commit || !p) {
    pane.viewing = null;
    return;
  }
  try {
    const text = await api.value.textAt(commit.hash, commit.path || p);
    if (n === pane.viewAsked && p === pathOf(group)) pane.viewing = { commit, text };
  } catch (e) {
    if (n === pane.viewAsked) fail(e);
  }
}

/** Show changes of this person's that were not kept (0072), as the history has them: to read, and compare with now. */
async function showNotKept(commit: string) {
  const p = path.value;
  if (!p) return;
  try {
    const entry = (await api.value.history(p)).find((c) => c.hash === commit);
    if (entry && p === path.value) await view(entry);
  } catch (e) {
    fail(e);
  }
}

/** Show the copy of an outside edit the host kept beside a pane's file (decision 0037), to read or compare with now. */
async function viewOutside(savedAs: string, compare: boolean, group = layout.value.active) {
  const pane = paneOf(group);
  const n = ++pane.viewAsked;
  const p = pathOf(group);
  try {
    const text = await api.value.fileText(savedAs);
    if (n === pane.viewAsked && p === pathOf(group)) pane.viewing = { commit: null, outside: savedAs, text, compare };
  } catch (e) {
    if (n === pane.viewAsked) fail(e);
  }
}
function outsideConflict(savedAs: string, group = layout.value.active) {
  const name = savedAs.slice(savedAs.lastIndexOf('/') + 1);
  notice.value = {
    kind: 'warn',
    text: S.editor.outsideConflict(name),
    document: true,
    actions: [
      { label: S.common.open, run: () => void viewOutside(savedAs, false, group), testid: 'outside-open' },
      { label: S.common.compare, run: () => void viewOutside(savedAs, true, group), testid: 'outside-compare' },
    ],
  };
}

async function saveVersion() {
  const p = path.value;
  if (!p) return;
  const message = (await askText(S.versions.namePrompt, S.versions.defaultName(fileName.value ?? p), S.versions.saveVersion))?.trim();
  if (!message) return;
  try {
    await api.value.version(p, message);
    notice.value = { kind: 'info', text: S.versions.saved(message), document: true };
    historyKey.value++;
  } catch (e) {
    fail(e);
  }
}

/** Rename the workspace, for everyone in it (0061): the host commits its new name, which syncs to every device. */
async function renameWorkspace() {
  const was = workspace.value?.name ?? '';
  const name = (await askText(S.workspaceName.prompt, was, S.workspaceName.rename))?.replace(/\s+/g, ' ').trim();
  if (!name || name === was) return;
  try {
    const now = await api.value.renameWorkspace(name, { name: settings.value.name, email: settings.value.email });
    notice.value = { kind: 'info', text: S.workspaceName.renamed(now) };
    await refreshTree();
    historyKey.value++;
  } catch (e) {
    fail(e);
  }
}

function useSettings(s: Settings) {
  saveSettings(s);
  settings.value = s;
  you.change({ name: s.name, email: s.email, color: s.color });
}

// The features' runtime stops what it started as the page goes.
onBeforeUnmount(() => fh.dispose());

// The panes (0178): what is done to them and their tabs.
/** Where each pane and divider is drawn. */
const placed = computed(() => L.place(layout.value));
/** The panes in the order they are drawn: as they were made, so one's moving in the tree never draws it again. */
const groupIds = computed(() => Object.keys(layout.value.groups));
/** A pane made the active one (a click or the focus in it): what is open is its tab's. */
function activateGroup(group: string) {
  if (layout.value.active !== group && layout.value.groups[group]) layout.value = L.activate(layout.value, group);
}
function showTab(group: string, tab: string) {
  layout.value = L.activate(layout.value, group, tab);
}
function closeTab(group: string, tab: string) {
  layout.value = L.close(layout.value, group, tab);
}
/** Whether what a tab showed before is still there to go back to: its file, its folder view, its page (0192). */
function stillThere(t: L.TabTarget): boolean {
  if (t.kind === 'file') return files.value.some((f) => f.path === t.path);
  if (t.kind === 'page') return fh.pages.value.some((p) => p.key === t.page);
  return fh.folderViews.value.some((v) => v.key === t.view) && (!t.folder || files.value.some((f) => f.path.startsWith(`${t.folder}/`)));
}
/** Back (-1) or forward (1) in the active pane's tab (0192), as a browser's tab goes. */
function goTab(dir: -1 | 1, group = layout.value.active) {
  layout.value = L.go(layout.value, group, dir, stillThere);
}
/** The pane beside closed by ⌘' (0192), to be opened again as it was by the next. */
let closedBeside: L.Group | null = null;
/**
 * ⌘' (0192): the pane beside, opened or closed, the pane worked in staying the one worked in. Opened: as it was when
 * last closed, else what the active pane shows, again; closed: the one not worked in.
 */
function toggleBeside() {
  const order = L.groupOrder(layout.value);
  const here = layout.value.active;
  if (order.length > 1) {
    const other = order.find((g) => g !== here)!;
    closedBeside = layout.value.groups[other] ?? null;
    layout.value = L.removeGroup(layout.value, other);
    return;
  }
  const again = closedBeside?.tabs.filter((t) => stillThere(t)) ?? [];
  closedBeside = null;
  let next = again.length ? L.split(layout.value, here, 'right', again[0]!) : L.beside(layout.value, null);
  for (const t of again.slice(1)) next = L.open(next, t, { tab: true });
  layout.value = L.activate(next, here);
}
/**
 * What can be done now, by name (0192: Go to file's, after `>`): the core's own (a new document, Back and Forward, a
 * pane beside, the sidebar, Settings, the shortcuts; with a document, how it is seen and what is done with it), then
 * every component's.
 */
function commandList(): PaletteCommand[] {
  const c = S.commands;
  const group = S.help.findYourWay;
  const t = tabOf(layout.value.active);
  const two = L.groupOrder(layout.value).length > 1;
  const out: PaletteCommand[] = [{ id: 'core:new-document', label: c.newDocument, keys: newDocumentKeys[0], group, run: () => newDocument() }];
  if (L.canGo(t, -1, stillThere)) out.push({ id: 'core:back', label: S.panes.back, keys: APP_KEYS.back, group, run: () => goTab(-1) });
  if (L.canGo(t, 1, stillThere)) out.push({ id: 'core:forward', label: S.panes.forward, keys: APP_KEYS.forward, group, run: () => goTab(1) });
  out.push({ id: 'core:beside', label: two ? c.closeBeside : c.openBeside, keys: APP_KEYS.beside, group, run: () => toggleBeside() });
  if (t) out.push({ id: 'core:close-tab', label: c.closeTab, group, run: () => closeTab(layout.value.active, t.id) });
  if (layoutMount.value) out.push({ id: 'core:sidebar', label: navHidden.value ? c.showSidebar : c.hideSidebar, keys: APP_KEYS.navigation, group, run: () => setNavHidden(!navHidden.value) });
  const doc = !!path.value && !!type.value && !viewing.value;
  if (doc) {
    const layoutType = !!type.value?.editor?.layout;
    const d = S.commands.documentGroup;
    if (!layoutType) out.push({ id: 'core:source', label: showSource.value ? c.text : c.source, group: d, run: () => (showSource.value = !showSource.value) });
    out.push({ id: 'core:history', label: historyOpen.value ? c.historyClose : c.history, group: d, run: () => (historyOpen.value = !historyOpen.value) });
    if (!layoutType && !showSource.value) {
      out.push({ id: 'core:find', label: c.find, keys: APP_KEYS.find, group: d, run: () => editor.value?.openFind() });
      if (!readOnly.value) out.push({ id: 'core:insert-table', label: c.insertTable, keys: 'Mod-Alt-t', group: d, run: () => editor.value?.command('insertTable') });
      if ((fileAt(path.value)?.conflicts ?? 0) > 0) out.push({ id: 'core:next-conflict', label: c.nextConflict, keys: 'F8', group: d, run: () => editor.value?.command('nextConflict') });
    }
    out.push({ id: 'core:save-version', label: S.menu.saveVersion, group: d, run: () => void saveVersion() });
    out.push({ id: 'core:document-settings', label: S.menu.documentSettings, group: d, run: () => openSettings('document') });
  }
  out.push(
    { id: 'core:settings', label: c.settings, keys: APP_KEYS.menu, group: S.help.app, run: () => openSettings() },
    { id: 'core:help', label: S.menu.help, keys: APP_KEYS.help, group: S.help.app, run: () => toggleHelp() },
  );
  return [...out, ...fh.featureCommandList()];
}
/** Open beside (a file's menu, ⌥-click): in the other pane, else in a new one at the right (0192). */
function openToSide(p: string) {
  select(p, { in: 'beside' });
}
/** A pane closed, with all its tabs (0192: its × while there are two); the one beside then all of the area. */
function closePane(group: string) {
  closedBeside = layout.value.groups[group] ?? null;
  layout.value = L.removeGroup(layout.value, group);
}
/** A tab's right-click menu. */
function tabMenu(group: string, tab: string, at: { x: number; y: number }) {
  const t = layout.value.groups[group]?.tabs.find((x) => x.id === tab);
  if (!t) return;
  const two = L.groupOrder(layout.value).length > 1;
  const other = L.groupOrder(layout.value).find((g) => g !== group);
  const items: MenuItem[] = [
    { label: S.panes.closeTab, run: () => closeTab(group, tab), testid: 'tab-menu:close' },
    { label: S.panes.closeOthers, run: () => (layout.value = L.closeOthers(layout.value, group, tab)), testid: 'tab-menu:close-others' },
    two
      ? { label: S.panes.moveBeside, run: () => (layout.value = L.move(layout.value, group, tab, other!)), testid: 'tab-menu:move-beside', divided: true }
      : { label: S.panes.openBeside, run: () => (layout.value = L.split(layout.value, group, 'right', t)), testid: 'tab-menu:open-beside', divided: true },
  ];
  coreMenu.value = { x: at.x, y: at.y, items };
}
/**
 * Drops on the panes (0178): a tab or a file from the file tree, into a pane, or a new one at its side. The layout
 * takes any; what the app offers (0192) is a pane beside, to the left or right, while there is one.
 */
const drops = usePaneDrops({
  sides: () => (L.groupOrder(layout.value).length < L.MAX_GROUPS ? ['left', 'right'] : []),
  onlyTab: (group, tab) => {
    const g = layout.value.groups[group];
    return !!g && g.tabs.length === 1 && g.tabs[0]!.id === tab;
  },
  onPane: (d, z: DropZone) => {
    if (d.kind === 'tab') {
      layout.value = z.side === 'middle' ? L.move(layout.value, d.group, d.tab, z.group) : L.moveToSide(layout.value, d.group, d.tab, z.group, z.side);
    } else if (z.side === 'middle') select(d.path, { group: z.group, in: 'tab' });
    else layout.value = L.split(layout.value, z.group, z.side, { kind: 'file', path: d.path });
  },
  onStrip: (d, group, index) => {
    if (d.kind === 'tab') {
      // Within its own strip, an index past itself counts without it.
      const from = layout.value.groups[d.group]?.tabs.findIndex((t) => t.id === d.tab) ?? -1;
      layout.value = L.move(layout.value, d.group, d.tab, group, d.group === group && from >= 0 && from < index ? index - 1 : index);
    } else {
      select(d.path, { group, in: 'tab' });
      // Where it was dropped among the tabs.
      const g = layout.value.groups[group]!;
      layout.value = L.move(layout.value, group, g.shown!, group, index);
    }
  },
});
/** Each pane's tabs as its strip draws them: by title (a document's, as it is being written), its type's icon. */
function shownTabs(group: string): ShownTab[] {
  return (layout.value.groups[group]?.tabs ?? []).map((t) => {
    if (t.kind === 'file') {
      const draft = drafts.value.has(t.path);
      return { id: t.id, title: draft ? liveTitles.value.get(t.path) || S.panes.untitled : nameOf(t.path), where: t.path, icon: typeAt(t.path)?.icon?.(t.path) };
    }
    if (t.kind === 'page') {
      // A component's page (0179): named by what it shows, where its `arg` says (a `title`), else by what it is.
      const label = fh.pages.value.find((p) => p.key === t.page)?.page.label ?? t.page;
      const own = t.arg && typeof t.arg === 'object' && !Array.isArray(t.arg) && typeof t.arg.title === 'string' ? t.arg.title : null;
      return { id: t.id, title: own || label, where: own ? `${own} · ${label}` : label };
    }
    const label = fh.folderViews.value.find((v) => v.key === t.view)?.view.label;
    const name = t.paths ? S.panes.chosen(t.paths.length) : t.folder ? t.folder.slice(t.folder.lastIndexOf('/') + 1) : workspace.value?.name ?? S.app.files;
    return { id: t.id, title: label ? `${name} · ${label}` : name, where: t.paths ? t.paths.join(', ') : t.folder || '/' };
  });
}
/** Each pane as the template draws it: its tab shown, and what of it is known. */
const paneViews = computed(() => groupIds.value.map((id) => {
  const tab = tabOf(id);
  const p = tab?.kind === 'file' ? tab.path : null;
  const type = typeAt(p);
  const shown = type ? undefined : shownAt(p);
  const pane = paneOf(id);
  return {
    id,
    tab,
    path: p,
    type,
    shown,
    shownMount: shown && p ? shownMountOf(p, shown, placeKeyOf(tab)) : null,
    pane,
    active: id === layout.value.active,
    known: !!fileAt(p),
    mismatch: mismatchAt(p),
    hostVersion: type ? workspace.value?.types.find((x) => x.id === type.id)?.version : undefined,
    crumbs: crumbsOf(p),
    // Somewhere to go back or forward to in its tab (0192).
    back: L.canGo(tab, -1, stillThere),
    forward: L.canGo(tab, 1, stillThere),
    folderMount: folderMountOf(tab),
    pageMount: pageMountOf(tab),
    access: pane.access && p && pane.accessOf === `${api.value.baseUrl}|${p}` ? pane.access : null,
    // Its tabs drawn only while it has more than one (0192: a pane beside with one tab has none either).
    tabsShown: (layout.value.groups[id]?.tabs.length ?? 0) > 1,
  };
}));
/** Each pane's body a place to drop a tab or a file (paneDrops.ts), once. */
const bodyRefs = new Map<string, (el: unknown) => void>();
function bodyRef(group: string) {
  let r = bodyRefs.get(group);
  if (!r) {
    let down: (() => void) | null = null;
    let at: HTMLElement | null = null;
    r = (el) => {
      const e = el instanceof HTMLElement ? el : null;
      if (e === at) return;
      down?.();
      down = null;
      at = e;
      if (e) down = drops.body(e, () => group);
    };
    bodyRefs.set(group, r);
  }
  return r;
}
watch(groupIds, (ids) => {
  for (const id of [...bodyRefs.keys()]) if (!ids.includes(id)) bodyRefs.delete(id);
  for (const id of [...editorRefs.keys()]) if (!ids.includes(id)) editorRefs.delete(id);
});
/** A split's shares, as its divider was dragged. */
function resizeSplit(at: number[], sizes: number[]) {
  layout.value = L.resize(layout.value, at, sizes);
}
/** The style that puts a pane where the layout places it. */
function paneStyle(group: string) {
  const r = placed.value.groups[group];
  return r ? { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` } : { display: 'none' };
}

// What navigation is told (0087): the layout, of the workspace and what it places; the views, of the files and the open one.
watch([workspaceTitle, connection, views, fh.panelButtons, fh.search, () => fileActions.value?.newMenuOpen, ready, hub, chosen, navHidden], () => navEvents.layout.tell());
watch([shownFiles, folderMarks, orders, marksAsked, features, path, mainView], () => navEvents.files.tell());
</script>

<template>
  <div :class="['app', { 'page-alone': pageAlone }]">
    <div v-if="rejected" class="banner warn" role="alert" data-testid="rejected-banner">
      <template v-if="shell.managesHost">{{ S.offline.rejectedManaged }} <button type="button" data-testid="reconnect" @click="reconnect">{{ S.offline.reconnect }}</button></template>
      <template v-else>{{ S.offline.rejected }} <button type="button" data-testid="change-code" @click="openSettings('you')">{{ S.offline.changeCode }}</button></template>
    </div>
    <div v-else-if="offline" class="banner warn" role="status" data-testid="offline-banner">
      <strong>{{ S.offline.title }}</strong> {{ S.offline.kept }} <span data-testid="offline-unsent">{{ S.offline.unsent(status?.unsynced ?? 0) }}</span>
      <button type="button" data-testid="offline-retry" @click="editor?.reconnect()">{{ S.offline.retry }}</button>
    </div>
    <div v-if="status?.saving" class="banner warn" role="status" data-testid="saving-banner">
      <strong>{{ status.saving.state === 'paused' ? S.saving.paused : S.saving.failing }}.</strong> {{ status.saving.message }}
      <template v-if="status.saving.state === 'failing'"> {{ S.saving.retrying }}</template>
    </div>
    <ErrorBanner v-if="error" :error="error"><button type="button" @click="error = null">{{ S.common.dismiss }}</button></ErrorBanner>

    <div
      :class="['panes', { 'history-open': historyOpen, 'side-open': !!sidePanel, 'inspector-open': !!inspectorPanel, 'no-layout': !layoutMount, 'nav-hidden': navHidden && !!layoutMount && navNarrow === null, 'nav-narrow': navHidden && !!layoutMount && navNarrow !== null }]"
      :style="navStyle"
    >
      <!-- Navigation (0087): the layout in use draws it here; with none that gives it, the core's menu at the upper left. -->
      <FeatureMount v-if="layoutMount" :key="navLayoutKey" class="layout-area" :mount="layoutMount" />
      <div v-else class="layout-none" data-testid="layout-none" />
      <!-- Its edge (0186): dragged, or moved by the arrow keys, to make it wider or narrower; not while it is put away. -->
      <NavDivider
        v-if="layoutMount && !navHidden"
        :width="navDrawn"
        :min="NAV_MIN"
        :max="navMax"
        @width="(w) => (navWidth = w)"
        @reset="navWidthReset"
        @done="navWidthDone"
      />
      <!-- Navigation hidden (0168), by a layout with no narrow form (0180): at its lower left (0190), a quiet button that shows it again. -->
      <button
        v-if="layoutMount && navHidden && navNarrow === null"
        type="button"
        class="nav-show"
        :title="`${S.app.showNavigation} (${keyLabel(APP_KEYS.navigation)})`"
        :aria-label="S.app.showNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        data-testid="show-navigation"
        @click="setNavHidden(false)"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
      <FallbackMenu
        v-if="fallback && (ready || hub)"
        :workspaces="hubItems"
        :open="ready"
        @new-file="fileActions?.create()"
        @files="listingFiles = true"
        @settings="openSettings(ready ? 'workspace' : 'you')"
      />

      <main class="pane pane-centre">
        <div v-if="hub && chosen === null && hubKnown" class="empty">
          <div class="no-workspace" data-testid="no-workspace">
            <h2>{{ hub.length ? S.app.chooseWorkspace : S.app.noWorkspaces }}</h2>
            <p v-if="canAdd">{{ S.app.workspaceIs }}</p>
            <p v-else>{{ S.app.noneOpen }}</p>
            <div v-if="canAdd" class="actions">
              <button type="button" class="primary" data-testid="add-workspace-button" @click="addingWorkspace = true">{{ S.app.addWorkspace }}</button>
              <button v-if="canOpenFolder" type="button" data-testid="open-folder-button" @click="openFolder">{{ S.app.openFolder }}</button>
            </div>
          </div>
        </div>
        <!-- The panes (0178): each where the layout places it, its tabs along its top; drawn in the order they were made, so one's moving in the tree never draws it again. -->
        <div v-else class="panes-area" data-testid="panes">
          <section
            v-for="v in paneViews"
            :key="v.id"
            :class="['pane-group', { active: v.active, alone: paneViews.length === 1 }]"
            :style="paneStyle(v.id)"
            data-testid="pane"
            :data-group="v.id"
            :data-active="v.active || undefined"
            :data-shown="v.path ?? (v.tab?.kind === 'folder' ? v.tab.folder : '')"
            @pointerdown.capture="activateGroup(v.id)"
            @focusin="activateGroup(v.id)"
          >
            <TabStrip
              v-show="v.tabsShown"
              :group="v.id"
              :tabs="shownTabs(v.id)"
              :shown="v.tab?.id ?? null"
              :active="v.active"
              :drops="drops"
              :beside="paneViews.length < 2"
              @show="(t) => showTab(v.id, t)"
              @close="(t) => closeTab(v.id, t)"
              @menu="(t, at) => tabMenu(v.id, t, at)"
              @beside="toggleBeside"
            />
            <div :ref="bodyRef(v.id)" class="pane-body">
              <!-- With two panes (0192): this one closed, at its top right, as it is pointed at (⌘' closes the one not worked in). -->
              <button
                v-if="paneViews.length > 1"
                type="button"
                class="pane-close"
                :title="S.panes.closePane"
                :aria-label="S.panes.closePane"
                data-testid="pane-close"
                @click="closePane(v.id)"
              >×</button>
              <!-- Back and forward in its tab (0192), at its top left, while there is somewhere to go. -->
              <nav v-if="(v.back || v.forward) && !v.pane.viewing" class="pane-history" :aria-label="S.panes.history" data-testid="pane-history">
                <button type="button" :disabled="!v.back" :title="`${S.panes.back} (${keyLabel(APP_KEYS.back)})`" :aria-label="S.panes.back" data-testid="pane-back" @click="goTab(-1, v.id)">‹</button>
                <button type="button" :disabled="!v.forward" :title="`${S.panes.forward} (${keyLabel(APP_KEYS.forward)})`" :aria-label="S.panes.forward" data-testid="pane-forward" @click="goTab(1, v.id)">›</button>
              </nav>
              <!-- Where a drop would land: this pane, or a new one at its side. -->
              <div v-if="drops.zone.value?.group === v.id" :class="['drop-zone', drops.zone.value.side]" data-testid="drop-zone" />
              <!-- A folder, in a view of a component's (0096: a corkboard, an outline). -->
              <div v-if="v.tab?.kind === 'folder' && ready && v.folderMount" class="folder-view-pane" @scroll.capture="(e) => folderScrolled(v.id, e)">
                <FeatureMount :key="v.tab.id + '|' + v.tab.view + '|' + v.tab.folder + '|' + (v.tab.paths?.join('\n') ?? '')" class="folder-view" testid="folder-view" :mount="v.folderMount" />
              </div>
              <!-- A page of a component's own (0179: an item of a reference library, whole). -->
              <div v-else-if="v.tab?.kind === 'page' && ready && v.pageMount" class="folder-view-pane" @scroll.capture="(e) => folderScrolled(v.id, e)">
                <FeatureMount :key="v.tab.id + '|' + v.tab.page + '|' + JSON.stringify(v.tab.arg)" class="folder-view" testid="feature-page" :mount="v.pageMount" />
              </div>
              <div v-else-if="!v.tab && ready && paneViews.length > 1" class="empty pane-empty">{{ S.panes.empty }}</div>
              <!-- A file shown as it is (0198: a PDF), by its format's view. -->
              <div v-if="v.path && v.shownMount && !editingSettings" class="shown-file-pane">
                <FeatureMount :key="`${api.baseUrl}|${v.path}|${v.shown?.id}|${shownDrawn.get(v.path) ?? 0}`" class="shown-file" testid="shown-file" :mount="v.shownMount" />
              </div>
              <div v-else-if="v.path && !v.type && v.known" class="empty">{{ S.app.noType(v.path) }}</div>
              <template v-if="v.mismatch && v.type">
                <ErrorBanner :error="S.app.versionMismatch(v.type.label)" />
                <details class="banner-details">
                  <summary>{{ S.common.details }}</summary>
                  {{ S.app.versionMismatchDetails(v.type.label, v.type.version, v.hostVersion ?? 0) }}
                </details>
              </template>
              <div v-if="v.path && v.type && !v.mismatch && !editingSettings" class="centre-stack">
                <!-- The way back to the set it is in (0167), at its top left. -->
                <nav v-if="!v.pane.viewing && v.crumbs.length" class="document-crumbs" :aria-label="S.app.documentCrumbs" data-testid="document-crumbs">
                  <template v-for="(c, i) in v.crumbs" :key="c.path">
                    <span v-if="i" class="document-crumb-sep" aria-hidden="true">›</span>
                    <button type="button" class="document-crumb" :data-testid="`document-crumb:${c.path}`" @click="showFolder(c.path)">{{ c.name }}</button>
                  </template>
                </nav>
                <!-- The document's ⋯ menu: what to do with it (DocumentMenu). -->
                <button
                  v-if="!v.pane.viewing"
                  type="button"
                  class="document-menu-button"
                  :title="S.docMenu.title"
                  :aria-label="S.docMenu.label"
                  aria-haspopup="menu"
                  :aria-expanded="v.active && !!docMenu"
                  data-testid="document-menu-button"
                  @click="openDocMenu"
                >⋯</button>
                <div :style="{ display: v.pane.viewing ? 'none' : 'contents' }">
                  <AccessBar v-if="v.access" :access="v.access" @show="showNotKept" />
                  <LinkBar v-if="linkOf(v.path)" :link="linkOf(v.path)!" :act="(what) => linkAct(v.path!, what)" :show="(at, how) => showPage(at.feature, at.page, at.arg, { in: how })" />
                  <!-- Conflicts kept in the text (0192): said over it while there are some, with the way to the next. -->
                  <div v-if="v.active && !v.pane.showSource && (fileAt(v.path)?.conflicts ?? 0) > 0" class="conflicts-bar" role="status" data-testid="conflicts-bar">
                    <span>{{ S.menu.conflicts(fileAt(v.path)!.conflicts!) }}</span>
                    <button type="button" :title="`${S.menu.nextConflictTitle} (F8)`" data-testid="conflict-next" @click="editor?.command('nextConflict')">{{ S.menu.nextConflict }}</button>
                  </div>
                  <Editor
                    :ref="editorRef(v.id)"
                    :key="`${api.baseUrl}|${v.path}|${v.type.id}`"
                    :api="api"
                    :settings="settings"
                    :path="v.path"
                    :type="v.type"
                    :show-source="v.pane.showSource"
                    :run="workspace?.run ?? null"
                    :format-editor="editorFor(v.type.id)"
                    :read-only="readOnlyIn(v.id)"
                    :features="features"
                    :feature-commands="fh.editorCommands.value"
                    :feature-items="fh.menuItems"
                    :spelling="shell.spelling"
                    :active="v.active"
                    :place="placeOf(v.tab, v.active)"
                    @place="(p, at) => v.tab && keepPlace(placeKey(v.tab.id, { kind: 'file', path: at }), { editor: p })"
                    :jump-to-conflict="v.active && conflictJump === v.path"
                    @jumped="conflictJump = null"
                    :focus-title="v.active && titleFocus === v.path"
                    :draft="drafts.has(v.path)"
                    :carried="carriedEdits?.path === v.path ? carriedEdits.edits : null"
                    @title-focused="titleFocus = null"
                    @status="(s) => (v.pane.status = s)"
                    @title="(t) => setLiveTitle(v.path!, t)"
                    @conflicts="(n) => setLiveConflicts(v.path!, n)"
                    @files-changed="treeSoon()"
                    @gone="(to) => followGone(v.path!, to)"
                    @carry="(to, edits) => (carriedEdits = markRaw({ path: to, edits }))"
                    @carry-taken="carriedEdits = null"
                    @open-link="(href) => openLink(href, v.path)"
                    @open-file="(p) => navApp.open(p)"
                    @tools-changed="toolsKey++"
                    @committed="historyKey++"
                    @outside-conflict="(s) => outsideConflict(s, v.id)"
                    @feature-message="(f, m, p) => fh.messages.emit(f, m, p)"
                  >
                    <!-- Features' panels over the open document (the Outline: 0089): the active pane's. -->
                    <template #over>
                      <template v-if="v.active">
                        <FeaturePanel
                          v-for="o in overPanels"
                          :key="`${o.active.feature.id}:${o.panel.id}`"
                          :active="o.active"
                          :panel="o.panel"
                          :path="path"
                          :document-tick="(editor?.tick ?? 0) + (editor?.featureTick ?? 0)"
                          :view="() => editor?.view ?? null"
                          :state="() => editor?.featureState(o.active.feature.id) ?? null"
                          :document="openDocument"
                          :asks="o.asks"
                          :header-spec="editorFor(v.type.id)?.header ?? null"
                          @close="fh.closePanel(o.active.feature.id, o.panel.id)"
                        />
                      </template>
                    </template>
                  </Editor>
                  <!-- At the page's foot (0120): a count, a status: the active pane's. -->
                  <div v-if="v.active && footPanels.length" class="foot-panels">
                    <FeaturePanel
                      v-for="o in footPanels"
                      :key="`${o.active.feature.id}:${o.panel.id}`"
                      :active="o.active"
                      :panel="o.panel"
                      :path="path"
                      :document-tick="(editor?.tick ?? 0) + (editor?.featureTick ?? 0)"
                      :view="() => editor?.view ?? null"
                      :state="() => editor?.featureState(o.active.feature.id) ?? null"
                      :document="openDocument"
                      :asks="o.asks"
                      :header-spec="editorFor(v.type.id)?.header ?? null"
                      @close="fh.closePanel(o.active.feature.id, o.panel.id)"
                    />
                  </div>
                </div>
                <PastVersion
                  v-if="v.pane.viewing"
                  :key="v.pane.viewing.outside ?? v.pane.viewing.commit?.hash"
                  :commit="v.pane.viewing.commit"
                  :outside="v.pane.viewing.outside"
                  :start-comparing="v.pane.viewing.compare"
                  :text="v.pane.viewing.text"
                  :type="v.type"
                  :path="v.pane.viewing.commit?.path || v.path"
                  :format-editor="editorFor(v.type.id)"
                  :now="() => paneEditors.get(v.id)?.text() ?? null"
                  :can-restore="!readOnlyIn(v.id)"
                  :extend="v.active ? pastFeatures : undefined"
                  @back="view(null, v.id)"
                  @restore="restoreVersion"
                />
              </div>
            </div>
          </section>
          <PaneDivider
            v-for="d in placed.dividers"
            :key="`${d.at.join('.')}:${d.index}`"
            :dir="d.dir"
            :rect="d.rect"
            :sizes="d.sizes"
            :index="d.index"
            :span="d.span"
            @sizes="(s) => resizeSplit(d.at, s)"
          />
        </div>
      </main>

      <HistoryPanel
        v-if="historyOpen"
        :api="api"
        :path="type ? path : null"
        :refresh-key="historyKey"
        :viewing="viewing?.commit?.hash ?? null"
        @view="view"
      />
      <FeaturePanel
        v-if="sidePanel"
        :key="`${sidePanel.active.feature.id}:${sidePanel.panel.id}`"
        :active="sidePanel.active"
        :panel="sidePanel.panel"
        :path="path && type && !viewing ? path : path && sidePanel.panel.shown && shownAt(path) ? path : null"
        :document-tick="(editor?.tick ?? 0) + (editor?.featureTick ?? 0)"
        :view="() => editor?.view ?? null"
        :state="() => editor?.featureState(sidePanel!.active.feature.id) ?? null"
        :document="openDocument"
        :asks="sidePanel.asks"
        :header-spec="type && !viewing ? editorFor(type.id)?.header ?? null : null"
        @close="fh.closePanel(sidePanel.active.feature.id, sidePanel.panel.id)"
      />
      <!-- The inspector (0210): a column of its own at the right edge, beside any side panel, open until closed. -->
      <FeaturePanel
        v-if="inspectorPanel"
        :key="`inspector:${inspectorPanel.active.feature.id}:${inspectorPanel.panel.id}`"
        :active="inspectorPanel.active"
        :panel="inspectorPanel.panel"
        :path="path && type && !viewing ? path : null"
        :document-tick="(editor?.tick ?? 0) + (editor?.featureTick ?? 0)"
        :view="() => editor?.view ?? null"
        :state="() => editor?.featureState(inspectorPanel!.active.feature.id) ?? null"
        :document="openDocument"
        :asks="inspectorPanel.asks"
        :header-spec="type && !viewing ? editorFor(type.id)?.header ?? null : null"
        @close="fh.closePanel(inspectorPanel.active.feature.id, inspectorPanel.panel.id)"
      />
    </div>

    <NoticeToast :notice="shownNotice" @dismiss="dismissNotice" />

    <FileActions
      v-if="ready"
      ref="fileActions"
      :api="filesApi"
      :files="shownFiles"
      :selected="path"
      :shown="shownPaths"
      :registry="hostRegistry"
      :shared="sharedWithDevices"
      :feature-items="fh.fileMenu"
      :new-items="viewItems"
      :orders="orders"
      @document-settings="openDocumentSettings"
      @side="openToSide"
      @created="created"
      @draft="openDraft"
      @permissions="openPermissions"
      @add-images="pickImages"
      @changed="refreshTree"
      @notice="(text) => (notice = { kind: 'warn', text })"
      @error="fail"
      @reveal="(p, from) => navEvents.reveal.tell(p, from)"
    />
    <input ref="imagesPicker" type="file" accept="image/*" multiple hidden data-testid="add-images-file" @change="imagesPicked" />
    <ContextMenu v-if="coreMenu" :x="coreMenu.x" :y="coreMenu.y" :items="coreMenu.items" @close="coreMenu = null" />
    <FilesList v-if="listingFiles && ready" :files="shownFiles" @open="select" @close="listingFiles = false" />

    <DocumentMenu
      v-if="docMenu && path && type && !viewing"
      :anchor="docMenu.anchor"
      :shared="sharedWithDevices"
      :read-only="readOnly"
      :name="fileName"
      :type="type"
      :status="status"
      :show-source="showSource"
      :history-open="historyOpen"
      :feature-menu="featureMenu()"
      :feature-footer="featureFooter()"
      @toggle-source="showSource = !showSource"
      @toggle-history="historyOpen = !historyOpen"
      @save-version="saveVersion"
      @help="toggleHelp"
      @settings="openSettings('document')"
      @permissions="openPermissions(path!)"
      @close="docMenu = null"
    />
    <HelpSheet v-if="helpOpen" :editors="helpEditors" :new-document-keys="newDocumentKeys" @close="helpOpen = false" />
    <PermissionsDialog v-if="permissionsFor" :api="api" :path="permissionsFor.path" :name="permissionsFor.name" @close="permissionsFor = null" @saved="(what) => { permissionsFor = null; notice = { kind: 'info', text: what }; void refreshTree(); loadAllAccess(); }" />
    <InviteDialog v-if="inviting" :api="api" :workspace="workspace?.name ?? S.app.thisWorkspace" :syncing="inviting.syncing" @close="inviting = null; void loadHub(); void checkShared()" />
    <AddWorkspaceDialog
      v-if="addingWorkspace"
      :hub="hubApi"
      :can-open-folder="canOpenFolder"
      @added="workspaceAdded"
      @cancel="addingWorkspace = false"
      @open-folder="addingWorkspace = false; openFolder()"
    />
    <SettingsWindow
      v-if="settingsOpen"
      :hub="hubApi"
      :api="api"
      :shell="shell"
      :settings="settings"
      :section="settingsSection"
      :at="settingsAt"
      :can-change-settings="canChangeSettings"
      :owner-off="ownerOff"
      :path="path && type && !viewing && !drafts.has(path) ? path : null"
      :doc-name="path && type && !viewing && !drafts.has(path) ? fileName : null"
      :header="header"
      :opening="!!path && !drafts.has(path) && !editor?.view"
      :document-view="() => editor?.view ?? null"
      :workspace="workspace"
      :can-remove-workspace="canAdd && !!chosen"
      :editors="editors"
      :editors-off="editorsOff"
      :tools-key="toolsKey"
      :features="fh.status.value"
      :feature-parts="fh.forSettings.value"
      :feature-relations="fh.relations.value"
      :hidden-features="fh.hidden.value"
      :theme-editors="themeEditors"
      :you-here="you.kept.value ? { on: Object.keys(you.here.value), toggle: (k: YouKey, on: boolean) => you.setHere(k, on) } : null"
      :turn-feature="fh.turn"
      @save-settings="(s: Partial<Settings>) => useSettings({ ...settings, ...s })"
      @saved="hostSettingsSaved"
      @editors-off="setEditorsOff"
      @rename-workspace="renameWorkspace"
      @remove-workspace="chosen && removeWorkspace(chosen)"
      @invite="invite"
      @permissions="openPermissions"
      @hidden-features="setHiddenFeatures"
      @close="settingsOpen = false; void checkShared(); void fh.load()"
    />
    <FolderPicker v-if="pickingFolder" :hub="hubApi" :title="S.openFolder.choose" @chosen="(p) => pickingFolder?.(p)" @cancel="pickingFolder?.(null)" />
    <!-- Features' dialogs (0092): over the whole page, Settings among it. -->
    <FeaturePanel
      v-for="d in fh.dialogPanels.value"
      :key="`${d.active.feature.id}:${d.panel.id}`"
      :active="d.active"
      :panel="d.panel"
      :path="path && type && !viewing ? path : null"
      :document-tick="(editor?.tick ?? 0) + (editor?.featureTick ?? 0)"
      :view="() => editor?.view ?? null"
      :state="() => editor?.featureState(d.active.feature.id) ?? null"
      :document="openDocument"
      :asks="d.asks"
      :header-spec="type && !viewing ? editorFor(type.id)?.header ?? null : null"
      @close="fh.closePanel(d.active.feature.id, d.panel.id)"
    />

    <SettingsDialog
      v-if="editingSettings"
      :initial="settings"
      :shell="shell"
      :cancellable="isComplete(settings)"
      @cancel="editingSettings = false"
      @save="(s) => { useSettings(s); editingSettings = false; }"
    />
    <!-- Signed in on a server with a present key here (0174, step 2): a change waiting for it, confirmed with the passkey. -->
    <PresentSign v-if="shell.signedIn?.signPresent" :hub="hubApi" :sign="shell.signedIn.signPresent" />
  </div>
</template>
