<script setup lang="ts">
// The client: a file tree, the main area's panes (0178: groups of tabs, split as people like, each a document, drawn by
// the surface that opens it, or a folder's view), and a history sidebar that starts closed. Everything else is in the
// menu, so the page is mostly the document. The open document is the active pane's, as its surface gives it (0423 §3:
// `OpenDocument`, documentTabs.ts): menus, panels and keys are about it.
import { computed, onBeforeUnmount, onMounted, provide, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { droppedTree, type ConnectionInfo, type DocumentVersion, type OpenIn, type RoomsService } from '@kuraa-writer/page-kit';
import { NO_PLATFORM } from '@kuraa-writer/platform-kit';
import { MENU_DRAWER, PLATFORM_KEY } from './webPlatform.js';
import { LONG_PRESS_MENU } from './longPress.js';
import { takePastedFiles } from './pastedFiles.js';
import { BUDGET, useDeviceBudget } from './budget.js';
import { workspacePath } from '@kuraa-writer/kernel';
import type { TreeFile, WorkspaceInfo } from './api.js';
import { askConfirm, askText } from './ask.js';
import { useExternalOpen } from './externalOpen.js';
import { defaultSettings, isComplete, loadSettings, nameOnlyKept, saveSettings, type Settings } from './settings.js';
import { loadFormatBar, saveEditorsOff, saveFormatBar } from './editor-choices.js';
import { useNameInFiles } from './nameInFiles.js';
import { useFormats } from './formats.js';
import { useDocumentNotices, useNotices } from './notices.js';
import { useConnectionLost } from './connectionLost.js';
import { NAV_MIN, ONE_PANE_QUERY, useNavColumn } from './navColumn.js';
import { drawerSwipe } from './drawerSwipe.js';
import { usePageAlone } from './pageAlone.js';
import { useShownFiles } from './shownFiles.js';
import { useVersions } from './versions.js';
import { usePaneAccess } from './paneAccess.js';
import { useAppKeys, type UpdateWaiting } from './appKeys.js';
import { useAppCommands } from './appCommands.js';
import { undoWhereFocused } from './menuUndo.js';
import { useWorkspaceSync } from './workspaceSync.js';
import { useWorkspaceActions } from './workspaceActions.js';
import { useWorkspaceTree } from './workspaceTree.js';
import { fedBy } from './feedSays.js';
import { useRenames } from './renames.js';
import { useRooms } from './rooms.js';
import { useNewFiles } from './newFiles.js';
import { useMayMake } from './mayMake.js';
import { usePanes } from './panes.js';
import { useDocumentTabs } from './documentTabs.js';
import { usePaneCommands } from './paneCommands.js';
import { useTabPlaces } from './tabPlaces.js';
import { makeShellState, provideShellState } from './shellState.js';
import { useBrowserTrail } from './browserTrail.js';
import { useFolderViews } from './folderViews.js';
import { useNavigationLayout } from './navigationLayout.js';
import { useSettingsWindow } from './settingsWindow.js';
import { byPath, useListedFiles } from './listedFiles.js';
import { webShell, type ReleaseNotes } from './shell.js';
import { useWorkspaces } from './workspaces.js';
import { useElsewhere, whoFromHub as askHubWho } from './elsewhere.js';
import { useYou, type YouKey } from './you.js';
import { useWorkspaceKeys, WORKSPACE_KEYS } from './workspaceKeys.js';
import { ensureIdentity, nameUnconfirmed, personShellFor } from './hostPerson.js';
import { APP_KEY_DEFAULTS, APP_KEYS, keyLabel, keyMatches, specOnlyTypes, type AppKeyName } from './keys.js';
import { APP_SLOTS, CORE_BY_LIST, useShortcuts } from './shortcuts.js';
import { dialogOpen } from './focus.js';
import { S } from './strings.js';
import type { AppProps } from './types.js';
import { addBlockRenderer, blocksService, useBlockDownloads } from './blockDrawings.js';
import ErrorBanner from './ErrorBanner.vue';
import { explain, newerData } from './errors.js';
import FileActions from './FileActions.vue';
import FallbackMenu from './FallbackMenu.vue';
import FilesList from './FilesList.vue';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import ContextMenu from './ContextMenu.vue';
import HelpSheet from './HelpSheet.vue';
import ReleaseNotesDialog from './ReleaseNotesDialog.vue';
import DocumentMenu from './DocumentMenu.vue';
import OpenInDialog from './OpenInDialog.vue';
import { offerToDevice, openInWay } from './openIn.js';
import NoticeToast from './NoticeToast.vue';
import PermissionsDialog from './PermissionsDialog.vue';
import SettingsDialog from './SettingsDialog.vue';
import ModalDialog from './ModalDialog.vue';
import AwaySignIn from './AwaySignIn.vue';
import { usePeopleSignedIn } from './peopleSignedIn.js';
import IdentityLineAsk from './IdentityLineAsk.vue';
import AddWorkspaceDialog from './AddWorkspaceDialog.vue';
import YoursSection from './YoursSection.vue';
import FolderPicker from './FolderPicker.vue';
import SettingsWindow from './SettingsWindow.vue';
import InviteDialog from './InviteDialog.vue';
import ClaimOwnershipDialog from './ClaimOwnershipDialog.vue';
import { connectionInfo, navigationEvents, Prefetcher, viewNavigation, type NavigationApp } from './navigation.js';
import { healthOf, troubleOf } from './syncTrouble.js';
import type { MatchTarget } from './docActions.js';
import { useFeatureHost } from './featureHost.js';
import { exceptionKey, exceptionsOf, withException, withoutExceptions } from './features.js';
import { providersFor } from './pointsInUse.js';
import type { SurfacePanel } from './surfaces.js';
import { useDeviceFeatures } from './featureScopes.js';
import { featureWindow } from './featureWindow.js';
import { chooseImages } from './chooseImages.js';
import { normalKeys, takenKeys } from './commands.js';
import { codeSessionOf } from './code.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import FeaturePanel from './FeaturePanel.vue';
import PaneDivider from './PaneDivider.vue';
import NavDivider from './NavDivider.vue';
import PaneGroup, { type PaneGroupApp } from './PaneGroup.vue';
import { usePaneViews } from './paneViews.js';
import WindowRow from './WindowRow.vue';
import { useWindowRow } from './windowRow.js';
import { initialOf, inkOn } from './monogram.js';
import * as L from './layout.js';
import { useHostLooks } from './hostLooks.js';
import { chosenTheme, onThemeChosen, refreshOwnThemes, takeChosenTheme, useThemeKeeper } from './theme.js';

const props = withDefaults(defineProps<AppProps>(), { shell: () => webShell, formats: () => [], features: () => ({}) });
// What the device offers, for what the app draws (0369: `usePlatform()`).
provide(PLATFORM_KEY, () => props.shell.platform ?? NO_PLATFORM);
// The shell's block renderers (0242), taken as a component's are, before any component's.
for (const b of props.blocks ?? []) {
  if ('renderer' in b) addBlockRenderer(b.renderer, b.component);
  else addBlockRenderer(b, null);
}


// Class instances (the registry, the API, the runner, document types) are held
// as they are: never proxied by Vue.
// The formats: the app's own and components' (0196, step 7), those the host has on, the editor modules this person
// turned off, and a file's type by them (formats.ts).
const { service: formatsService, formatContext, componentFormats, allEditors, allViews, registry, shownTypes, hostRegistry, editorsOff, editingIn, editingHere, setEditingIn, setEditingHere, editorsOn, typeAt, mismatchAt } = useFormats({
  types: () => props.types,
  formats: () => props.formats,
  workspace: () => workspace.value,
  fileAt: (p) => fileAt(p),
  isDraft: (p) => drafts.value.has(p),
  // The open workspace, as your exceptions to formatting as you type name it (0662).
  workspaceKey: () => openWorkspaceKey(),
});

const settings = shallowRef<Settings>(loadSettings(props.overrides, props.defaults));
const editingSettings = ref(!isComplete(settings.value));
/** Your name as the author of the files you export (0458): the renders' setting, carried among your settings (`you`). */
const nameInFiles = useNameInFiles({ name: () => settings.value.name, changed: (on) => you.change({ nameInFiles: on }) });
/** A server a sign-in link names while the welcome is shown (0642, 0643): its sign-in opened there. */
const welcomeServer = shallowRef<string | null>(null);
// What went wrong last, and a note (notices.ts).
const { error, notice, fail, notify } = useNotices();

// The host's workspaces, and the one open (see workspaces.ts).
const { hubApi, workspaces: hub, canAdd, canOpenFolder, canChangeSettings, ownerOff, folder: workspacesFolder, newer: hubNewer, known: hubKnown, chosen, ready, api, load: loadHub, whileUnderWay } = useWorkspaces({
  settings,
  active: () => !editingSettings.value,
  preferred: () => props.shell.workspace,
  onError: (message) => (error.value = message),
});
/** Every workspace here cannot be opened (0644): each said with why, in place of a list that would seem empty. */
const noneOpens = computed(() => !!hub.value?.length && hub.value.every((w) => !!w.error));
// Someone kept on this device whose page kept no name in this browser (0402): chosen in Use an identity already on this computer, or the
// app's hub at a new address (a browser keeps a page's storage by its address, and the desktop app's hub takes a new
// port each run). The hub knows them: their name, email and colour from their settings it keeps (0205), else their
// identity's name, so the welcome is not asked again, nor shown while the hub is asked.
const askingWho = ref(editingSettings.value && !settings.value.name && !!settings.value.hostUrl && !!settings.value.token);
if (askingWho.value) void whoFromHub().finally(() => (askingWho.value = false));

/** A name kept here that the host has no identity for (0637): let go of, with what was kept with it, and the welcome shown. */
function askWhoAgain() {
  const s = { ...settings.value, name: '', email: '', color: defaultSettings().color };
  saveSettings(s);
  settings.value = s;
  editingSettings.value = true;
}

async function whoFromHub() {
  const who = await askHubWho(hubApi.value);
  if (!who || !editingSettings.value || settings.value.name) return;
  useSettings({ ...settings.value, ...who });
  editingSettings.value = false;
}
// The other workspaces open, as Move to… offers them (0393) and a link may import from them (0415), and how an import
// stands against its source: asked of the hub (elsewhere.ts, 0629).
const { moveElsewhere, importElsewhere, imports: importsElsewhere } = useElsewhere({
  hubApi: () => hubApi.value,
  workspaces: () => hub.value,
  arranged: () => arranged.value,
  chosen: () => chosen.value,
  person: () => person(),
});
// What the device may spend now (0389): from what its system says and this device's choices, kept by its hub. The
// page's own pacing reads it, features through ctx.budget(), Settings › This computer changes the choices.
/**
 * Signed in as someone whose keys were deleted from this device as they signed out (0402, step 3): their name, while
 * they sign in again, before anything else; null otherwise (or where the hub keeps no people).
 */
const awayName = ref<string | null>(null);
watch(hubApi, (h) => {
  void h.peopleHere.people().then((p) => {
    // An answer from the hub asked before another was: not this one's.
    if (h !== hubApi.value) return;
    // The window's person, not another signed in beside them (0479).
    const me = p?.people.find((x) => x.folder === p.signedIn);
    awayName.value = me?.name && !me.keys ? me.name : null;
  }, () => undefined);
}, { immediate: true });
const deviceBudget = useDeviceBudget({ platform: () => props.shell.platform ?? NO_PLATFORM, hub: () => hubApi.value, owner: () => canChangeSettings.value });
onBeforeUnmount(deviceBudget.stop);
provide(BUDGET, deviceBudget);
const savingBattery = () => deviceBudget.budget().battery === 'save';

// You on this computer: an identity made for you from your name, the first time there is one (0038). Once the hub is
// known, a workspace open or not (0637): someone new has none, and their welcome made no identity until Settings › You
// was opened, or a workspace joined made one named as git names whoever runs the computer (0066).
// Made from the name as it is once the host answers, not as it was when asked: a kept name let go of meanwhile (below,
// askWhoAgain, which then lets go of its hold too) made an identity of it all the same, someone else's name, unasked.
watch(() => [settings.value.name, hubKnown.value] as const, ([name, isKnown]) => {
  if (!isKnown || !name.trim()) return;
  void personShellFor(api.value).then((p) => (p && settings.value.name === name ? ensureIdentity(p, name) : undefined)).catch(() => undefined);
}, { immediate: true });
// Never from a name this browser kept alone, where the host has no identity (0637): it may be someone else's, kept by a
// folder or an address that is now another person's (someone new who left before saying who they are). Held back from
// the start (no identity made from it here or in Settings › You), the host asked, with a workspace open or not; and
// where it has none, asked again: the welcome, with nothing of theirs in it.
if (nameOnlyKept(settings.value, props.overrides, props.defaults)) {
  nameUnconfirmed(settings.value.name);
  void personShellFor(api.value).then(async (p) => {
    if (p && !(await p.get()).identity) askWhoAgain();
    nameUnconfirmed(null);
  }).catch(() => undefined);
}

// The open workspace: what the host says of it, its files, and the file open.
const workspace = shallowRef<WorkspaceInfo | null>(null);
const files = shallowRef<TreeFile[]>([]);
/** The same, by path: every lookup of a file by its path (0613 2H: components ask per row). */
const fileByPath = computed(() => byPath(files.value));
/** Folders with permissions of their own, for the file list to mark (0069). */
const folderMarks = shallowRef<{ path: string; readers?: string; writers?: string }[]>([]);
/** Folders' orders, as people arranged them (0093), by folder ('' the top). */
const orders = shallowRef<Record<string, string[]>>({});
/** Features said their marks on files changed (0093): asked again. */
const marksAsked = ref(0);
const historyKey = ref(0);

// The main area's panes (0178): groups of tabs in a tree of splits, each group's own beside its tabs; the active
// group's tab shown is what is open (panes.ts).
// The rooms are made further down (they need the panes' paths); until then a pane has no standing, and the panes'
// status is read again once they are there.
const roomsLate = shallowRef<ReturnType<typeof useRooms>>();
const { layout, NO_PANE, paneOf, tabOf, placeKey, placeKeyOf, pathOf, path, status, viewing, showSource } = usePanes({
  standing: (group) => roomsLate.value?.standing(group) ?? null,
});
// Each pane's document, drawn by the surface that opens it (0423 §3, 0434 §5: `shell.document-surface`; Kuraa's own
// editor a component's contribution, 0423 step 4), given its tab's frame and giving the shell back the document once it
// is open; what the core asks of a document before it is open, held for it (documentTabs.ts).
const docs = useDocumentTabs({
  layout,
  paneOf,
  formatBar: () => formatBar.value,
  known: () => fh.known.value,
  isDraft: (p) => drafts.value.has(p),
  placeOf: (tab, p, active) => placeOf(tab, p, active),
  keepPlace: (tab, p, place) => keepDocumentPlace(tab, p, place),
  setLiveTitle: (p, t) => setLiveTitle(p, t),
  setLiveIcon: (p, i) => setLiveIcon(p, i),
  setLiveConflicts: (p, n) => setLiveConflicts(p, n),
  surfaces: () => fh.documentTabs.value,
});
/** The open document (the active pane's), as its surface gave it, once it is open. */
const activeDoc = computed(() => docs.of(layout.value.active));
/** Its view, while it is open and ready: followed as it is opened again. */
const activeView = computed(() => docs.view(layout.value.active));
// What panels and Settings are given of the open document, made once: read where they are used, so the window is not
// drawn again at each keystroke (0831 R5), nor the panels given a new function each time it is.
const activeTick = () => docs.tick(layout.value.active);
const openActive = () => activeDoc.value;
const activeDocView = () => activeDoc.value?.view() ?? null;
const activeDocHeader = () => activeDoc.value?.header() ?? null;
/** Goes up with every change to the open document's text: Document settings tells by it that its header changed meanwhile. */
const docVersion = ref(0);
let versionOf: unknown = null;
watch(() => docs.tick(layout.value.active), () => {
  const now = docs.view(layout.value.active)?.state.doc ?? null;
  if (now === versionOf) return;
  versionOf = now;
  docVersion.value++;
});
/** A file's permissions, open (0066, 0067): its path, and what it is called. */
const permissionsFor = shallowRef<{ path: string; name: string } | null>(null);
function openPermissions(p: string) {
  const f = fileByPath.value.get(p);
  const name = p === '' ? S.permissions.everything : p.endsWith('/') ? p.slice(0, -1).split('/').pop()! : (f && 'title' in f && f.title) || p.slice(p.lastIndexOf('/') + 1);
  permissionsFor.value = { path: p, name };
}

/** The document's ⋯ menu, if open: where it opens (under its button). */
/** The ⋯ menu, open under its button. */
const docMenu = shallowRef<{ anchor: HTMLElement } | null>(null);
/** Open in… (0527): the file whose apps the dialog lists, on a computer whose host opens files. */
const openInFor = ref<string | null>(null);
/** How this device hands a file to another app, if it can (openIn.ts). */
const openInWayOf = (p: string) => openInWay(p, !!workspace.value?.opensFiles, props.shell.platform ?? NO_PLATFORM);
/** For the open file's ⋯ menu; a draft, not yet a file, is not offered (below). */
const openInHow = computed(() => (path.value ? openInWayOf(path.value) : null));
/** Open in…: Kuraa's list of this computer's apps, else the device's own sheet. */
async function openInApp(p: string) {
  const way = openInWayOf(p);
  if (way === 'apps') openInFor.value = p;
  else if (way) await offerToDevice(api.value, p, props.shell.platform ?? NO_PLATFORM, way).catch((e: unknown) => notify(S.openIn.failed(e instanceof Error ? e.message : String(e)), 'warn'));
}
const helpOpen = ref(false);
/** The shortcuts sheet opened to change them (0526: Go to file's Change shortcuts…). */
const helpChanging = ref(false);
// Your shortcuts (0526): the one keyboard map's keys as you changed them, a setting of yours that follows you; the
// app's written into APP_KEYS, the components' commands claiming theirs (featureHost.ts), the editors' changed at the
// page's edge (shortcuts.ts).
const shortcuts = useShortcuts({ inBrowser: !!props.shell.unsent, changed: (c) => you.change({ shortcuts: c }) });
/**
 * The desktop app's Accounts menu signing this window's person out (0554): said over the page while every workspace is
 * saved and synced, until the page is loaded again for whoever is next or the window closes; taken away where it failed.
 */
const signingOut = ref(false);
props.shell.onSigningOut?.((on) => (signingOut.value = on));
/** One of the app's commands without keys at first, as you gave it keys ('' for none). */
const coreKeys = (id: string) => shortcuts.keysOf(id);
/** Keys a component names, as they are now (0526): one of the app's, or an editor module's (its own commands' are the feature host's). */
function shownKeys(keys: string): string {
  const n = normalKeys(keys);
  const name = (Object.keys(APP_SLOTS) as AppKeyName[]).find((x) => normalKeys(APP_KEY_DEFAULTS[x]) === n);
  return name ? APP_KEYS[name] : shortcuts.editorKeys(keys);
}
/** An update's release notes, shown from the notice that says it is ready (0262). */
const releaseNotes = ref<ReleaseNotes[] | null>(null);
/** An update waiting (0514): ready, or held (0293), its notice kept to say again from the window's row. */
const updateWaiting = ref<UpdateWaiting | null>(null);
/** Goes up when the host says a tool changed (downloaded, removed): Settings › Components and the preview ask again. */
const toolsKey = ref(0);
/** Add a workspace… open; or opened to join one again (0730: from its People, where this device was removed). */
const addingWorkspace = ref<boolean | { id: string; name: string }>(false);
/** Inviting people: whether the workspace already syncs with devices. */
const inviting = shallowRef<{ syncing: boolean } | null>(null);
/** Claim ownership… open on a workspace of the hub's (0753): a copy Open a folder… opened to claim. */
const claiming = shallowRef<{ id: string; name: string } | null>(null);

// Features (0082, 0091): how each the host has stands for the open workspace,
// which this person hid, the client halves in use with what each is given, their
// panels, menu items, help, layouts and views: the features' runtime (featureHost.ts).
// Here they are only placed.
const person = () => ({ name: settings.value.name, email: settings.value.email, color: settings.value.color });
// The window's shared state (0635: shellState.ts), provided here at the root: what composables took one option line
// each, and what later ones give (the file list asked again, a file opened, drafts, renames, the tabs following one).
// New composables take it; older ones switch over one at a time, as a chat edits them.
const shellState = provideShellState(makeShellState({
  hubApi,
  hub,
  api,
  ready,
  chosen,
  editingSettings,
  workspace,
  files,
  fileByPath,
  layout,
  path,
  settings,
  error,
  notice,
  fail,
  notify,
  person,
  savingBattery,
}));
/** Whoever is told when what can be done may have changed (0369, step 4: the System menu bar). */
const commandListeners = new Set<() => void>();
/**
 * The core's own menus, opened for navigation, and for features (`ctx.window.menu`, 0417: told once it has closed,
 * `closed`, with the press elsewhere that closed it, if one did).
 */
const coreMenu = shallowRef<{ x: number; y: number; items: MenuItem[]; closed?: (outside?: Event) => void } | null>(null);
/** The press that closed the core's menu, while it is being closed. */
let menuClosedBy: Event | undefined;
// Closed, or another opened in its place (not the same with its items said again): the one before told.
watch(coreMenu, (now, was) => {
  if (was?.closed && now?.closed !== was.closed) was.closed(menuClosedBy);
}, { flush: 'sync' });
function closeCoreMenu(outside?: Event) {
  menuClosedBy = outside;
  coreMenu.value = null;
  menuClosedBy = undefined;
}
// The window's primitives (0417): the core's menu, its questions, popovers and dialogs (featureWindow.ts).
const windowPrimitives = featureWindow({
  menu: (at, items, closed) => (coreMenu.value = { ...at, items, closed }),
  closeMenu: () => closeCoreMenu(),
  ask: askText,
  confirm: askConfirm,
  chooseImages: (images) => chooseImages(images, shownTypes.value, () => api.value.storage().then((r) => r.history, () => null)),
  closeLabel: S.common.close,
});
// This device's features (0417 §10): kept by its hub where the page is its owner's, else in this browser.
const deviceFeatures = useDeviceFeatures({ hub: () => hubApi.value, owner: () => canChangeSettings.value });
onBeforeUnmount(deviceFeatures.stop);
const queries = useQueryClient();
/** What the server keeping your identity sets for you (0699), as your settings come with it: taken from `you`, below. */
const serverSets = shallowRef<{ name: string; components: Record<string, { on: boolean; fixed: boolean }> } | undefined>(undefined);
const fh = useFeatureHost({
  queries,
  serverSets: () => serverSets.value,
  clients: () => props.features,
  manifests: () => props.manifests ?? [],
  // The features for you and for this device, with no workspace open too (0417 §10).
  hub: () => hubApi.value,
  device: deviceFeatures,
  // The open workspace, as your exceptions to a feature's default name it (0657).
  workspaceKey: () => openWorkspaceKey(),
  budget: () => deviceBudget.budget(),
  onBudget: (fn) => deviceBudget.onBudget(fn),
  // Each feature's settings for you (0205, part 4), kept with your settings (asked once the page has started).
  you: {
    get: (feature) => you.featureSettings(feature),
    set: (feature, settings) => you.setFeatureSettings(feature, settings),
    on: (fn) => you.onFeatureSettings(fn),
  },
  api,
  ready,
  person,
  // Your name as the author of the files you export (0458), unless you turned it off; whether it is put in, shown and
  // changed where you export (0484): the renders' (nameInFiles.ts).
  author: () => nameInFiles.author(),
  nameInFiles: nameInFiles.service,
  notify,
  window: windowPrimitives,
  openFile: (p, at, how) => void openAtText(p, at, how?.in),
  commandList: () => commandList(),
  onCommandListChange: (fn) => {
    commandListeners.add(fn);
    return () => commandListeners.delete(fn);
  },
  openMatch: (p, target) => void openMatch(p, target),
  // The files as the file tree has them, for every component (0157).
  files: () => shownFiles.value,
  onFilesChange: (fn) => navEvents.files.add(fn),
  // The device's other workspaces, open, as a link may import a document of theirs (0415).
  elsewhere: () => importElsewhere.value,
  moveFile: async (from, to) => {
    await filesApi.value.renameFile(from, to);
    await refreshTree();
  },
  showFolder: (folder, view, how) => showFolder(folder, view, how?.in),
  // A page a component shows from Settings (0586: Shapes' "Show the shapes…") is shown, Settings giving way to it.
  showPage: (feature, page, arg, o) => {
    const shown = showPage(feature, page, arg, o);
    if (shown && settingsOpen.value) closeSettings();
    return shown;
  },
  openSettings: (place) => openSettingsAt(place),
  shownPage: (feature) => (mainPage.value?.key.startsWith(`${feature}:`) ? { page: mainPage.value.key.slice(feature.length + 1), arg: mainPage.value.arg } : null),
  filesChanged: () => void refreshTree(),
  // Navigation's order and place, and ＋'s new document (0147): every feature's, as navigation's.
  order: (folder) => navApp.order(folder),
  place: (p, folder, names) => navApp.place(p, folder, names),
  newFile: (folder) => navApp.newFile(folder),
  addFiles: (folder, files, paths, emptyFolders) => navApp.addFiles(folder, files, paths, emptyFolders),
  deleteFile: async (p) => {
    await filesApi.value.deleteFile(p);
    await refreshTree();
  },
  // A file shown by its format inside a component's element (0417 §3: `shown.view`).
  shownView: () => shownView,
  // The system's voices, for reading aloud (0254): the desktop app's.
  platform: () => props.shell.platform ?? NO_PLATFORM,
  // How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state`).
  syncState: () => syncState,
  // Documents' rooms (0423 §4: `kuraa.rooms`): held by the pane whose document tab one is opened for (0423 step 4:
  // `tab`), else by no pane.
  rooms: () => roomsService,
  // What formats do in an editor, the blocks drawn in it, and a room's runner (0423 step 2: `kuraa.formats`,
  // `kuraa.blocks`, `kuraa.code` 1.1), the core's.
  formatsService: () => formatsService,
  blocksService: () => blocks,
  runnerOf: (room) => rooms.runnerOf(room),
  // A link followed as ⌘-click does: a component's kind, a web address, a file (openLink, below).
  followLink: (href, from) => openLink(href, from),
  documentShown: () => !!(path.value && type.value && !viewing.value),
  documentPath: () => (path.value && type.value && !viewing.value ? path.value : null),
  // A version of the open document shown in its place, where History's panel stays (0317).
  versionShown: () => !!(path.value && type.value && viewing.value),
  committed: () => void historyKey.value++,
  // A file shown as it is (0198: a PDF), where panels that say so are shown too (0214).
  fileShown: () => !!(path.value && !type.value && shownAt(path.value)),
  panelAsked: () => (docMenu.value = null),
  // A surface opened over an editor with none named or focused goes over the open document's (0417 §2); one in the
  // navigation region opened, closed, is navigation shown, put away.
  documentView: () => activeDoc.value?.view() ?? null,
  showNavigation: () => setNavHidden(false),
  hideNavigation: () => setNavHidden(true),
  navigationShown: () => !navHidden.value,
  // The app's keys, and those the editor modules list, are never a feature's (0091).
  takenKeys: () => takenKeys(allEditors.value, shortcuts.editorKeys, shortcuts.browserKeys),
  shortcutOf: (slot, initial) => shortcuts.keysOf(slot, initial),
  shownKeys,
  formats: componentFormats,
  runEditorCommand: (feature, id) => activeDoc.value?.run(feature, id),
  // The open document's code session (0092): what @kuraa-writer/code offers, through the contract.
  codeSession: () => (status.value?.runner ? codeSessionOf(status.value.runner) : null),
  // Shared through a server, where pages can be published (0268: the Publish dialog @kuraa-writer/publish's, 0328).
  shared: () => sharedWithDevices.value,
  // A feature's marks on files changed (0093): navigation asks for them again.
  marksChanged: () => void marksAsked.value++,
  // A file's type (0123): as the file list says it, else as its name says it, among the types the host has on.
  typeOf: (p) => {
    const id = fileByPath.value.get(p)?.type;
    return id !== undefined ? (id ? registry.value.get(id) : undefined) : hostRegistry.value.resolve(p);
  },
});
// The page's menus drawn another way, where a feature in use draws them (0369, step 4: the System pop-up menus).
provide(MENU_DRAWER, (menu) => fh.drawMenu(menu));
// Moments a person may feel (0369, step 4: haptics), the core's own: a menu a long press opened (a right-click is felt
// already); a warning or an error just after the person did something (the page's transient activation), so that one
// said on its own (the connection lost) is not felt.
const actedJustNow = () => (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive === true;
watch(error, (e) => void (e && actedJustNow() && fh.moment('refused')));
watch(notice, (n) => void (n?.kind === 'warn' && actedJustNow() && fh.moment('refused')));
const longPressMenu = () => fh.moment('menu');
document.addEventListener(LONG_PRESS_MENU, longPressMenu);
onBeforeUnmount(() => document.removeEventListener(LONG_PRESS_MENU, longPressMenu));
watch(() => status.value?.runner, () => fh.codeChanged());
// Theme editors (0212): a part of You, a provider's (0417 §7; 0434 §5: `shell.theme-editor`), from the features in use. The theme
// editor is a person's feature (0417 §10), so in use wherever it is on for you, with a workspace open or none.
const themeEditors = computed(() => providersFor(fh.features.value, 'themeEditor').map(({ active, given }) => ({ id: active.feature.id, panel: given })));
const features = fh.features;
const sidePanel = fh.sidePanel;
const inspectorPanel = fh.inspectorPanel;
const overPanels = fh.overPanels;
const footPanels = fh.footPanels;

// The page alone (0120): asked by a component (composition mode); left by Escape, by leaving full screen, or when no
// document is open (pageAlone.ts).
const { pageAlone } = usePageAlone({
  pageAlone: fh.pageAlone,
  setPageAlone: (on) => fh.setPageAlone(on),
  view: () => activeDoc.value?.view(),
  shown: () => !!path.value && !!type.value,
});

// Navigation's column, put away (0168) and as wide as dragged (0186) (navColumn.ts).
const { navHidden, setNavHidden, compact, navWidth, navMax, navDrawn, navStyle, navWidthDone, navWidthReset } = useNavColumn({
  drawn: () => !!layoutMount.value,
  focusPage: () => activeDoc.value?.focus(),
});
// The search asked for (⇧⌘F) is in the sidebar, as is a view asked for by its keys (0176): shown for it.
onBeforeUnmount(fh.onSearchAsked(() => setNavHidden(false)));
onBeforeUnmount(fh.onViewAsked(() => setNavHidden(false)));
watch(toolsKey, () => fh.toolsChanged());

// Navigation (0087): a layout places it, views show the files; the core draws
// none, only its own menu at the upper left while no layout gives navigation.
// Which layout and views are in use is the features' runtime's (featureHost.ts).
const fallback = fh.fallback;
const views = fh.views;
const navEvents = navigationEvents();
const prefetcher = new Prefetcher();
onBeforeUnmount(() => prefetcher.stop());
/** Files…: the plain list of the workspace's files (the menu at the upper left). */
const listingFiles = ref(false);
/** The same list, what is chosen opened in a new tab of this pane (0343: the tabs' ＋, where one pane is seen). */
const newTabIn = ref<string | null>(null);
/** The pane whose ＋ asked for the new document being made (0352): it opens in a new tab there, not in place. */
let draftIn: string | null = null;
function openDraftIn(p: string) {
  openDraft(p, draftIn ? { in: 'tab', group: draftIn } : undefined);
}
/**
 * One pane seen at a time (0343; style.css's, at this width: too narrow for two side by side): the panes joined into one
 * (0443), its tabs with ＋ at their right; no pane offered beside.
 */
const oneAtATime = ref(false);
{
  const q = typeof matchMedia === 'function' ? matchMedia(ONE_PANE_QUERY) : null;
  const changed = () => (oneAtATime.value = !!q?.matches);
  changed();
  q?.addEventListener('change', changed);
  onBeforeUnmount(() => q?.removeEventListener('change', changed));
}
const workspaceTitle = computed(() => (ready.value ? workspace.value?.name || hub.value?.find((w) => w.id === chosen.value)?.name || (hub.value ? S.app.workspace : S.app.files) : S.app.workspaces));
// The light beside the workspace's name: how it syncs (0662), and its warning, read from how it syncs as a fact (0417 §6: `kuraa.sync-state`).
// The same as before kept, where the standing changed but not what is said of it (edits on their way, at each
// keystroke): navigation is told only of a change (0831 R5).
const connection = computed<ConnectionInfo>((was) => {
  const now = connectionInfo(status.value, !!path.value && !!type.value, link.value && { ...link.value, trouble: troubleOf(syncState.now()), health: healthOf(syncState.now()) });
  return was && JSON.stringify(was) === JSON.stringify(now) ? was : now;
});
const navApp: NavigationApp = {
  workspace: () => ({ name: workspaceTitle.value, open: ready.value, menu: !!hub.value, id: ready.value ? (chosen.value ?? undefined) : undefined }),
  connection: () => connection.value,
  workspaceMenu: (at, more, o) => openWorkspaceMenu(at, more, o),
  // The sidebar's ⚙ (0304): at You, as everywhere a section isn't asked for (0483).
  settings: () => openSettings(),
  syncTrouble: () => showTrouble(),
  newMenu: (at, first) => fileActions.value?.newMenu(at, first),
  newMenuOpen: () => !!fileActions.value?.newMenuOpen,
  newDocument: () => newDocument(),
  newDocumentKeys: () => APP_KEYS.newDocument,
  newDocumentIn: () => newDocumentFolder.value,
  mayMakeHere: () => mayMake.here.value,
  hideNavigation: () => setNavHidden(true),
  showNavigation: () => setNavHidden(false),
  navigationHidden: () => navHidden.value,
  navigationKeys: () => APP_KEYS.navigation,
  navigationButton: () => false,
  windowButtons: () => navWindowButtons.value,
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
    // Whose it is (0429): the person's places (the Library, Devices) beside the workspaces; else the workspace's.
    scope: view.scope === 'person' ? 'person' as const : 'workspace' as const,
    mount: (el: HTMLElement) => view.mount(el, viewNavigation(navApp, navEvents)),
  })),
  workspaceName: () => workspace.value?.name ?? S.app.files,
  // With a new document's row before it has a file (0378).
  files: () => treeFiles.value,
  folders: () => folderMarks.value,
  selected: () => path.value,
  // A click in the file tree (0192): in place of what the active pane shows; with ⌘ a tab of its own, with ⌥ beside. A
  // file the list does not have yet (just made by a view: a notebook brought in or linked, 0191): the list as the host
  // has it first, so its type is known.
  open: (p, how) => {
    // At a phone's width (0294) the drawer goes, the file already shown or not.
    if (navDrawer.value) setNavHidden(true);
    if (fileByPath.value.has(p)) select(p, { in: how?.in });
    else void refreshTree().then(() => select(p, { in: how?.in }));
  },
  openConflicts: (p) => showConflicts(p),
  // A file shown as it is (0198) has no room to get ready.
  // Nor a new document's row before it has a file (0378): it is open already.
  // Not while the device saves its battery or its data (0389): a room opened on a hover is a guess.
  prefetch: (p, now) => (p && (shownAt(p) || drafts.value.has(p)) ? undefined : savingBattery() || deviceBudget.budget().data === 'save' ? undefined : prefetcher.prefetch(api.value, p, path.value, now)),
  newFile: async (folder) => (await fileActions.value?.create(folder)) ?? null,
  newFolder: (parent) => void fileActions.value?.newFolder(parent),
  addFiles: (folder, dropped, paths, emptyFolders) => addFiles(folder, dropped, paths, emptyFolders),
  // A new document's row before it has a file (0378) is only to show where it will be: nothing is done to it there.
  rename: (p) => (drafts.value.has(p) ? undefined : fileActions.value?.rename(p)),
  renameInPlace: async (p, name) => (drafts.value.has(p) ? null : ((await fileActions.value?.renameInPlace(p, name)) ?? null)),
  remove: (p) => void (drafts.value.has(p) ? undefined : fileActions.value?.remove(p)),
  move: (p, folder) => void (drafts.value.has(p) ? undefined : movedAtOnce(p, folder, null, () => fileActions.value?.move(p, folder))),
  order: (folder) => orders.value[folder.replace(/\/+$/, '')] ?? null,
  place: (p, folder, names) => (drafts.value.has(p) ? Promise.resolve(false) : movedAtOnce(p, folder, names, () => fileActions.value?.place(p, folder, names))),
  sortByName: (folder) => void fileActions.value?.sortByName(folder),
  marks: (p) => fh.fileMarks(p),
  fileMenu: (p, at) => (drafts.value.has(p) ? undefined : fileActions.value?.fileMenu(p, at)),
  icon: (f) => (f.type ? (hostRegistry.value.get(f.type) ?? shownTypes.value.find((t) => t.id === f.type))?.icon?.(f.path) : undefined),
  // At a phone's width (0294) the drawer goes once a folder's view is shown, as for a file: the one already shown too,
  // where nothing else would close it (it closes as what is shown changes). Not where none is (the tree opens the
  // folder instead).
  showFolder: (folder, key, how) => {
    const shown = showFolder(folder, key, how?.in);
    if (shown && navDrawer.value) setNavHidden(true);
    return shown;
  },
  shownFolder: () => (shownFolderView.value && !shownFolderView.value.paths ? shownFolderView.value.folder : null),
  showFiles: (paths, key, how) => {
    const shown = showFiles(paths, key, how?.in);
    if (shown && navDrawer.value) setNavHidden(true);
    return shown;
  },
  shownFiles: () => shownFolderView.value?.paths ?? null,
};
// Navigation's layout drawn in its column, its narrow form, and what the views add to ＋ (navigationLayout.ts).
const { viewItems, navForm, navLayoutKey, layoutMount } = useNavigationLayout({ fh, navApp, navEvents });
// A phone's width (0294): navigation's narrow form (0417 §2), a drawer (or one the window's whole width), or none at all,
// the core's menu at the upper left standing in. The drawer goes once what the active pane shows is something else (a
// file opened from it, a folder's view, a new document); a folder opened or closed in its tree is not that, nor another
// workspace chosen in it.
const navAway = computed(() => compact.value && !!layoutMount.value && navForm.value === 'hidden');
const navDrawer = computed(() => compact.value && !!layoutMount.value && !navAway.value);
// Shown again after being put away: a surface in the navigation region told (its frame's `onShown`).
watch(navHidden, (hidden, was) => {
  if (!hidden && was) navEvents.shown.tell();
});
// The drawer swiped open from the window's left edge and closed by a swipe back (0342).
const stopDrawerSwipe = drawerSwipe({
  enabled: () => navDrawer.value,
  open: () => !navHidden.value,
  setOpen: (open) => setNavHidden(!open),
  settled: (open) => void (open && drawerOpened()),
  drawer: () => document.querySelector<HTMLElement>('.panes.nav-drawer > .layout-area > *'),
  scrim: () => document.querySelector<HTMLElement>('.nav-scrim'),
});
onBeforeUnmount(stopDrawerSwipe);
/**
 * The drawer opened by the person, by its button or a swipe settling open: felt as a menu opening is (0369's haptics),
 * as a phone's own apps do (asked by the tester). Not as it opens on its own (a search asked for, nothing open).
 */
function drawerOpened() {
  if (navDrawer.value) fh.moment('menu');
}


/** Open a file at a range of its text (a feature asked). */
async function openAtText(p: string, at?: { from: number; to: number }, how?: OpenIn) {
  // A file the list does not have yet (just made by a feature: an import, 0116): the list as the host has it, first.
  if (!fileByPath.value.has(p)) await refreshTree();
  if (p !== path.value || (how && how !== 'here')) select(p, { in: how });
  else view(null);
  // Shown once it is open (held by the shell until then); in a file shown as it is (0511: a PDF), once its view offers
  // its places.
  if (at && shownAt(p)) revealMatch(p, at);
  else if (at) docs.reveal(p, { kind: 'range', from: at.from, to: at.to });
}
/** Items features add to the open document's ⋯ menu, each given the document as its surface gave it (0094, 0423 §3). */
const featureMenu = () => (path.value && type.value ? fh.documentMenu(path.value, type.value, showSource.value, activeDoc.value) : { panels: [], groups: [] });
/** Lines features add to the ⋯ menu's foot (0094: the word count). */
const featureFooter = () => (path.value && type.value ? fh.documentFooter(path.value, type.value, showSource.value, activeDoc.value) : []);
/** The ⋯ button opens its menu, and closes it when open. */
function openDocMenu(e: MouseEvent) {
  docMenu.value = docMenu.value ? null : { anchor: e.currentTarget as HTMLElement };
}

/** Open a file at a search match: a file shown as it is (0213: a PDF), once its view offers its places. */
async function openMatch(p: string, target: MatchTarget) {
  if (p !== path.value) select(p);
  else view(null);
  if (shownAt(p)) {
    revealMatch(p, target);
    return;
  }
  docs.reveal(p, { kind: 'match', match: target });
}


// Who may change each pane's file, its link outside the workspace, whether the workspace syncs with other devices:
// whether a pane's document is shown or edited (paneAccess.ts).
const { sharedWithDevices, sharedKnown, youOwn, sealed, checkShared, loadAllAccess, linkOf, linkAct, readOnlyIn, readOnly } = usePaneAccess({
  api,
  savingBattery,
  ready,
  layout,
  paneOf,
  noPane: NO_PANE,
  pathOf,
  historyKey,
  person,
  isDraft: (p) => drafts.value.has(p),
  madeHere: (p) => madeHere.value.has(p),
  // Imports from other workspaces (0415, step 2): asked of the hub, which may hold the workspace one is from.
  imports: importsElsewhere,
});

/** What can be done to files (0087): the core's, whatever shows them. */
const fileActions = useTemplateRef<InstanceType<typeof FileActions>>('fileActions');
/** A file shown at its first conflict once open (its count in the file list was clicked). */
function showConflicts(next: string) {
  select(next);
  view(null);
  docs.reveal(next, { kind: 'conflict' });
}

/**
 * A tab one of yours opened (0429: a notebook from Devices, an item or its PDF from the Library): a page of a component
 * that gives a view of the person's, which is the same whichever workspace is open.
 */
function fromYours(t: L.Tab): boolean {
  if (t.kind !== 'page') return false;
  const feature = t.page.slice(0, t.page.lastIndexOf(':'));
  return views.value.some((v) => v.view.scope === 'person' && v.active.feature.id === feature);
}

/** Close the open workspace's file and forget its files, before another is opened; `carry`, as switchWorkspace's (0605). */
function leaveWorkspace(o: { carry?: boolean } = {}) {
  // The panes as they were stay kept for this workspace; nothing is open until the next one's are read, but what you
  // were reading from one of yours, taken along where asked.
  leaveLayout(o.carry ? fromYours : undefined);
  workspace.value = null;
  files.value = [];
}

// What is done to the host's workspaces: switched to, a folder opened as one, added, taken off the list, moved out of
// a cloud service's folder (0103), renamed (0061), people invited (workspaceActions.ts).
const { invite, switchWorkspace, pickingFolder, openFolder, workspaceAdded, openYours, copyYours, removeWorkspace, deleteWorkspace, renameWorkspace, sendCopy } = useWorkspaceActions({
  hubApi,
  api,
  hub,
  chosen,
  ready,
  canAdd,
  canOpenFolder,
  ownerOff,
  workspacesFolder,
  loadHub,
  whileUnderWay,
  workspace: () => workspace.value,
  settings: () => settings.value,
  shell: () => props.shell,
  error,
  notice,
  fail,
  leaveWorkspace,
  addingWorkspace,
  inviting,
  claiming,
  refreshTree: () => refreshTree(),
  historyKey,
});

// A workspace and a document opened from outside the page (0391: a notification clicked, a link from another app), a
// file's row dragged out of it (0469), and a link to the open document copied (0502) (externalOpen.ts).
const { copyLink } = useExternalOpen({
  platform: () => props.shell.platform,
  hubApi: () => hubApi.value,
  workspaces: () => hub.value,
  chosen: () => chosen.value,
  workspace: () => workspace.value,
  api: () => api.value,
  switchWorkspace: (id) => switchWorkspace(id),
  openAtText: (p) => openAtText(p),
  files: () => files.value,
  fileByPath: () => fileByPath.value,
  registry: () => registry.value,
  person,
  fh,
  // A server's sign-in link (0642, 0643), while the welcome is shown: its sign-in opened there.
  openSettingsAt: (place) => {
    if (editingSettings.value && place.section === 'you' && place.open === 'sign-in' && place.server) welcomeServer.value = place.server;
    else openSettingsAt(place);
  },
  refreshTree: () => refreshTree(),
  path: () => path.value,
  document: () => activeDoc.value,
  fileName: () => fileName.value,
  notify,
});

// The Settings window (0060, 0064): opened at what is asked for, else at You (0483; settingsWindow.ts).
const { settingsOpen, settingsSection, settingsAt, settingsYouAt, settingsAsked, openSettings, openSettingsAt, hostSettingsSaved } = useSettingsWindow({ docMenu });


/**
 * The open document's header, for Document settings to edit: its format's page half draws the form (0428 §1, whether or
 * not its editing is on), the editor gives it the header, through its view (docHeader.ts), where its header is a block.
 */
const header = computed(() => {
  const t = type.value;
  const form = t ? formatsService.format(t.id)?.headerForm : undefined;
  return t && form && t.header?.block && activeView.value ? { type: t, form, service: formatContext.service, version: docVersion.value, hidden: fh.ownHeaderFields() } : null;
});
/** The sheet's lines: the editor modules', and those of the features in use (0082). */
const helpEditors = computed(() => ({ ...editorsOn.value, ...fh.help.value }));
/** The formatting bar over the text, on a computer (0396): shown or hidden by this person, on all their devices. */
const formatBar = ref(loadFormatBar());
function setFormatBar(shown: boolean) {
  formatBar.value = shown;
  saveFormatBar(shown);
  you.change({ formatBar: shown });
}
/**
 * Formatting as you type, your default for each format, switched in Settings › Components (kept with your settings).
 * A format switched there is that everywhere (0662): its exceptions, for a workspace or this device, given up.
 */
function setEditorsOff(ids: string[]) {
  const changed = [...new Set([...ids, ...editorsOff.value])].filter((id) => ids.includes(id) !== editorsOff.value.includes(id));
  editorsOff.value = ids;
  saveEditorsOff(ids);
  const was = editingIn.value;
  let exceptions = was;
  for (const id of changed) exceptions = withoutExceptions(exceptions, id);
  if (exceptions !== was) setEditingIn(exceptions);
  if (changed.some((id) => id in editingHere.value)) {
    const here = { ...editingHere.value };
    for (const id of changed) delete here[id];
    setEditingHere(here);
  }
  you.change({ editorsOff: ids, ...(exceptions !== was ? { editingIn: exceptions } : {}) });
}
/** Formatting as you type for a format set otherwise for one workspace (0662), or (null) as your default there. */
function setEditingInWorkspace(workspace: string, id: string, on: boolean | null) {
  const next = withException(editingIn.value, workspace, id, on);
  setEditingIn(next);
  you.change({ editingIn: next });
}
/** Formatting as you type for a format set otherwise on this device (0662), or (null) as elsewhere: this device's alone. */
function setEditingOnDevice(id: string, on: boolean | null) {
  const next = { ...editingHere.value };
  if (on === null) delete next[id];
  else next[id] = on;
  setEditingHere(next);
}
/** The workspaces your exceptions may be set for here (0657, 0662): this hub's, as you arranged them, each by its key among them. */
const exceptionWorkspaces = computed(() => (arranged.value ?? []).filter((w) => !w.error).map((w) => ({ key: exceptionKey(w), name: w.name })));
/** The open workspace as your exceptions name it (0657, 0662): its own id where it syncs, else its id on the hub's list. */
function openWorkspaceKey(): string | null {
  const w = chosen.value ? hub.value?.find((x) => x.id === chosen.value) : undefined;
  return w ? exceptionKey(w) : null;
}

// Workspaces' order (0463), arranged in Settings › You, a setting of yours kept in step as the rest are; and their keys,
// which follow it: the first ⌘1, the second ⌘2, to the ninth (0532).
const workspaceKeys = useWorkspaceKeys({
  // A browser's tabs have ⌘1–⌘9: a page that guards its tab is in one (the desktop apps take no guard).
  inBrowser: !!props.shell.unsent,
  workspaces: () => hub.value,
  current: () => (ready.value ? chosen.value : null),
  open: (id) => void openWorkspace(id),
  orderChanged: (order) => you.change({ workspaceOrder: order }),
});
/**
 * A workspace opened by its key (0532), Settings open or not: open, Settings stays open on it (0552), the open document's
 * header written first, as closing would.
 */
const settingsWindow = useTemplateRef<InstanceType<typeof SettingsWindow>>('settingsWindow');
/** Settings closed: what it changed of sharing and of the components in use asked for again. */
function closeSettings() {
  settingsOpen.value = false;
  void checkShared();
  void fh.load();
}
async function openWorkspace(id: string) {
  if (settingsOpen.value && settingsWindow.value && !(await settingsWindow.value.beforeSwitch())) return;
  await switchWorkspace(id);
}
/** The hub's workspaces as you arranged them (0463): as the menu, Move to… and imports list them. */
const arranged = computed(() => (hub.value ? workspaceKeys.state.ordered(hub.value) : null));
provide(WORKSPACE_KEYS, workspaceKeys.state);

// Your settings, kept by the hub in a workspace of your own where it keeps them (0205): what is set elsewhere applied
// here, and kept in this browser too (for a page of a host that does not keep them); each change here sent there.
const you = useYou({
  hub: () => hubApi.value,
  // The hub's owner; or, signed in to a server, the person whose server device it is (0384), whose settings it keeps.
  owner: () => canChangeSettings.value || !!props.shell.signedIn,
  local: () => ({ name: settings.value.name, email: settings.value.email, color: settings.value.color, editorsOff: editorsOff.value, editingIn: editingIn.value, personFeatures: fh.personChosen.value, personFeaturesIn: fh.personIn.value, formatBar: formatBar.value, nameInFiles: nameInFiles.on(), workspaceOrder: workspaceKeys.order.value, shortcuts: shortcuts.changes.value, ...(chosenTheme() ? { theme: chosenTheme()! } : {}) }),
  // The open workspace, as a component's settings set otherwise there name it (0669).
  workspaceKey: () => openWorkspaceKey(),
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
    if (s.editingIn && JSON.stringify(s.editingIn) !== JSON.stringify(editingIn.value)) setEditingIn(exceptionsOf(s.editingIn));
    if (s.personFeatures && JSON.stringify(s.personFeatures) !== JSON.stringify(fh.personChosen.value)) fh.setPersonChoices(s.personFeatures);
    if (s.personFeaturesIn && JSON.stringify(s.personFeaturesIn) !== JSON.stringify(fh.personIn.value)) fh.setPersonExceptions(exceptionsOf(s.personFeaturesIn));
    if (s.workspaceOrder) workspaceKeys.applyOrder(s.workspaceOrder);
    if (s.formatBar !== undefined && s.formatBar !== formatBar.value) {
      formatBar.value = s.formatBar;
      saveFormatBar(s.formatBar);
    }
    if (s.nameInFiles !== undefined) nameInFiles.apply(s.nameInFiles);
    if (s.theme) takeChosenTheme(s.theme);
    if (s.shortcuts) shortcuts.apply(s.shortcuts);
  },
});
watch(() => you.setBy.value, (by) => (serverSets.value = by ? { name: by.server, components: by.sets.components } : undefined), { immediate: true });
// Your theme, and your own themes with their fonts, follow you where your settings do (0471, step 5): the theme chosen
// here sent as a setting of yours; your themes kept in your settings' store, this browser keeping a copy.
onThemeChosen((choice) => you.change({ theme: choice ?? { from: 'app' } }));
// Only read there (0582): your themes stay this browser's, as where your settings are not kept.
watch([() => you.kept.value && !you.readOnly.value, hubApi], ([kept, api]) => {
  void useThemeKeeper(kept && api ? { list: () => api.yourSettings.yourThemes(), save: (id, theme, fonts, draft, base) => api.yourSettings.saveYourTheme(id, theme, fonts, draft, base), remove: (id) => api.yourSettings.removeYourTheme(id), font: (id, file) => api.yourSettings.yourThemeFont(id, file) } : null);
}, { immediate: true });
/**
 * A feature for you switched on or off (0417 §10): kept with your settings, so it follows you where they do. Your default
 * switched, it is that everywhere (0657): its exceptions, for a workspace or this device, given up.
 */
function setPersonFeature(id: string, on: boolean) {
  const next = { ...fh.personChosen.value, [id]: on };
  fh.setPersonChoices(next);
  const was = fh.personIn.value;
  const exceptions = withoutExceptions(was, id);
  if (exceptions !== was) fh.setPersonExceptions(exceptions);
  if (id in fh.personHere.value) {
    const here = { ...fh.personHere.value };
    delete here[id];
    fh.setPersonHere(here);
  }
  you.change({ personFeatures: next, ...(exceptions !== was ? { personFeaturesIn: exceptions } : {}) });
}
/** A feature for you set otherwise for one workspace (0657), or (null) as your default there: kept with your settings. */
function setPersonFeatureIn(workspace: string, id: string, on: boolean | null) {
  const next = withException(fh.personIn.value, workspace, id, on);
  fh.setPersonExceptions(next);
  you.change({ personFeaturesIn: next });
}
/** A feature for you set otherwise on this device (0657), or (null) as elsewhere: this device's alone. */
function setPersonFeatureHere(id: string, on: boolean | null) {
  const next = { ...fh.personHere.value };
  if (on === null) delete next[id];
  else next[id] = on;
  fh.setPersonHere(next);
}

function toggleHelp() {
  helpOpen.value = !helpOpen.value;
  helpChanging.value = false;
  if (helpOpen.value) docMenu.value = null;
}
/** The shortcuts sheet, opened to change them (0526). */
function changeShortcuts() {
  helpChanging.value = true;
  helpOpen.value = true;
  docMenu.value = null;
}

// The app's keys, a mouse's back and forward buttons, and the desktop app's menu; waiting while a dialog is open
// (appKeys.ts).
const appKeys = useAppKeys({
  shell: () => props.shell,
  ready,
  layout,
  helpOpen,
  settingsOpen,
  pageAlone,
  navigationDrawn: () => !!layoutMount.value,
  navHidden,
  setNavHidden,
  notice,
  updateWaiting,
  showReleaseNotes: (releases) => (releaseNotes.value = releases),
  openSettings: () => openSettings(),
  toggleHelp,
  newDocument: () => newDocument(),
  splitPane: (side) => splitPane(side),
  goTab: (dir, group) => goTab(dir, group),
  workspaceKey: (e) => workspaceKeys.onKey(e),
  fileUndo: (redo) => fileActions.value?.undo(redo) ?? false,
  // One of the app's commands without keys at first, by the keys you gave it (0526), where it can be done now.
  coreKey: (e) => {
    const c = coreKeyed.value.find((x) => keyMatches(e, x.keys!));
    c?.run();
    return !!c;
  },
  commandKey: (e) => fh.commandKey(e),
  typedKeys: () => typedKeys.value,
});
// The editors' keys as you changed them (0526), at the page's edge: a key one gave away passed to the page's keys.
let offShortcuts = () => undefined as void;
onMounted(() => (offShortcuts = shortcuts.install((e) => appKeys.onKey(e))));
onBeforeUnmount(() => offShortcuts());


// What the main area shows in a document's place: a folder in a component's view (0096), files chosen together
// (0150), a component's page (0179); the way back from a document in a set (0167) or in a document (0574) (folderViews.ts).
const { mainView, mainPage, showPage, pageMountOf, showFolder, showFiles, crumbsOf, followCrumb, shownFolderView, folderMountOf } = useFolderViews({
  layout,
  tabOf,
  fh,
  openTarget: (target, o) => openTarget(target, o),
  openFolderTab: (target, how) => openFolderTab(target, how),
  navApp,
  navEvents,
  files: () => shownFiles.value,
  nameOf: (p) => nameOf(p),
  folderText: (folder, names) => fh.folderText(folder, names),
  openFile: (p) => void openAtText(p),
});

// New files: a document at once with no file until something is written in it (0097), a blank one where nothing is
// open; files dropped or chosen, added as files of their own (0209, 0297) (newFiles.ts).
const { textFocus, madeHere, created, drafts, askedDrafts, openDraft, newDocumentFolder, newDocument, blankPage, addFiles, pickFiles } = useNewFiles({
  shell: props.shell,
  mainView,
  mainPage,
  fileActions: () => fileActions.value,
  shownFolder: () => shownFolderView.value?.folder,
  readOnly: () => readOnly.value,
  shownTypes: () => shownTypes.value,
  mayMakeIn: (folder) => mayMake.mayMakeIn(folder),
  reveal: (p) => navEvents.reveal.tell(p),
});
/** Whether you may make a file where ＋ makes one, and in any folder (0508: someone who only reads may not). */
const mayMake = useMayMake({ api, folder: newDocumentFolder, shared: computed(() => !sharedKnown.value || sharedWithDevices.value), historyKey, savingBattery });
// Files and folders copied in the Finder and pasted outside text, a field or the file list (0481: pastedFiles.ts): added
// where ＋ makes a new document (0378), as dropped files are.
onBeforeUnmount(
  takePastedFiles(window, (items) => {
    if (!ready.value || editingSettings.value || !fileActions.value) return false;
    const folder = newDocumentFolder.value;
    void droppedTree(items).then(({ files: found, emptyFolders }) => {
      if (found.length || emptyFolders.length) void addFiles(folder, found.map((f) => f.file), found.map((f) => f.path), emptyFolders);
    });
    return true;
  }),
);
// A new document opened with the cursor at the start of its text (0303), once it is open: asked of the shell, which holds it.
watch(textFocus, (p) => {
  if (!p) return;
  docs.reveal(p, { kind: 'start' });
  textFocus.value = null;
});

/** Open a file (if it is not open), and Settings at its section. */
function openDocumentSettings(next: string) {
  select(next);
  view(null);
  openSettings('document');
}


// The workspace's file list as the page has it: asked as it opens and as the host says its files changed (0204), the
// answers that overlap told apart (0134), the tabs of files gone closed; a move shown at once (workspaceTree.ts).
const { refreshTree, treeSoon, shownDrawn, movedAtOnce, removedAtOnce } = useWorkspaceTree({
  folderMarks,
  orders,
  openPaths: () => openPaths(),
  shownAt: (p) => shownAt(p),
  loadFeatures: () => fh.load(),
  loadYou: () => {
    void refreshOwnThemes();
    return you.load();
  },
  featureMessage: (feature, message) => fh.messages.emit(feature, message, null),
  toolsChanged: () => void toolsKey.value++,
});

// How the workspaces sync: the open one's link and Sync now, the others' (0101), and the workspaces' menu
// (workspaceSync.ts).
// Several people signed in at once (0479, step 5): the window's colour band. Who is signed in, and signing in someone
// else, are in Settings › You and the app's People menu, not the header's.
const { several: severalSignedIn } = usePeopleSignedIn(hubApi);
const { link, loadLink, syncState, hubItems, openWorkspaceMenu, showTrouble } = useWorkspaceSync({
  hubApi,
  savingBattery,
  api,
  // As you arranged them (0463).
  hub: arranged,
  chosen,
  ready,
  canAdd,
  workspaceTitle: () => workspaceTitle.value,
  keyOf: (w) => workspaceKeys.state.keyOf(w),
  coreMenu,
  notice,
  refreshTree: () => refreshTree(),
  switchWorkspace: (id, o) => switchWorkspace(id, o),
  addWorkspace: () => (addingWorkspace.value = true),
  openYours: (w) => openYours(w),
  openSettings: (place) => openSettingsAt(place),
});

// Files renamed or moved here or elsewhere, followed by their tabs; edits carried to a renamed file's editor (0136,
// 0178) (renames.ts).
const { followGone, filesApi } = useRenames();

// Documents' rooms, the core's (0423 §4: `kuraa.rooms`): connected here, each one's standing kept for the shell, what
// the host says in them handled here, what was typed carried across a replaced room or a rename (rooms.ts). Each
// editor opens its room through the service, a pane's held by its group.
const rooms = useRooms({
  api: () => api.value,
  settings: () => settings.value,
  // A file's type as the whole list says it, not only the files it shows: a document's own files (0109) and the app's
  // (`.kuraa-notes.md`) open in an editor inside a component's view (the inspector's notes, 0210), held by no pane.
  typeOf: (p) => typeAt(p) ?? registry.value.get(fileByPath.value.get(p)?.type ?? ''),
  run: () => workspace.value?.run ?? null,
  me: (feature) => features.value.find((f) => f.feature.id === feature)?.status.me ?? null,
  committed: () => void historyKey.value++,
  filesChanged: () => treeSoon(),
  // Where the change feed says it to every page (0622), not again from the room.
  toolsChanged: () => void (fedBy(api.value, 'downloads') || toolsKey.value++),
  featureMessage: (feature, message, p) => fh.messages.emit(feature, message, p),
  outsideConflict: (savedAs, group) => outsideConflict(savedAs, group),
  gone: (from, to) => void followGone(from, to),
  // Who may change a pane's document, as the pane has it (0066: paneAccess.ts), while it shows that document.
  paneMayChange: (group, p) => (pathOf(group) === p ? !readOnlyIn(group) : undefined),
  // A room held by none (an editor inside a component's view) asks the host; until then, typed in where the workspace is
  // known not to be shared, which has no rules.
  writableUntilKnown: () => sharedKnown.value && !sharedWithDevices.value,
  savingBattery,
});
roomsLate.value = rooms;
/** The files shown in the panes now: each group's tab shown, where it is a file. */
const openPaths = () => Object.keys(layout.value.groups).map(pathOf).filter((p): p is string => !!p);
/** The same, followed: a new document is left once none shows it (FileActions). */
const shownPaths = computed(openPaths);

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
  if (target && fileByPath.value.has(target)) select(target);
  else notice.value = { kind: 'warn', text: S.editor.noLinkTarget(href), document: true };
}

// The blocks drawn in documents (0423 step 2: `kuraa.blocks`): the renderers the client holds, a render's drawing kept at
// the open workspace's host.
const blocks = blocksService((d) => api.value.keepDrawing(d));
// What renderers need downloaded first (0475), from the open workspace's host, and where it serves their files.
onBeforeUnmount(useBlockDownloads({
  host: () => api.value,
  list: () => api.value.tools(),
  download: (id) => api.value.downloadTool(id),
  onChanged: (fn) => watch(toolsKey, fn),
  base: () => api.value.baseUrl,
}, queries));

// Documents' rooms as a page part is given them (`kuraa.rooms`): one opened for a document tab held by the pane it is
// drawn in (its standing, its access, its edits on their way, as the pane shows them), any other by none.
const roomsService: RoomsService = {
  open: (p, o) => rooms.serviceFor(o?.tab ? docs.groupOf(o.tab) : null).open(p, { draft: !!o?.draft }),
  opens: (p) => rooms.serviceFor(null).opens(p),
};

// The panes and where you were in each tab, kept for you in this browser per workspace (0178): read as a workspace is
// shown, followed through a rename or move, put back as a tab is shown (tabPlaces.ts).
const { tabPlace, keepPlace, keepDocumentPlace, placeOf, folderScrolled, leaveLayout, holdLayout, panesOf } = useTabPlaces({
  tabOf,
  placeKey,
  placeKeyOf,
  keepPlaces: () => docs.keepPlaces(),
});
// At a phone's width (0294): the drawer goes once the active pane shows something else, but not for another workspace
// chosen in it, which stays open to go on in. What its panes show as it opens (as kept for it, tabs of files gone
// closed, a blank page where nothing is open) is not something opened from the drawer: until you next touch or type.
let workspaceOpening = false;
const touched = () => (workspaceOpening = false);
for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, touched, true);
onBeforeUnmount(() => {
  for (const kind of ['pointerdown', 'keydown'] as const) window.removeEventListener(kind, touched, true);
});
watch(() => {
  const t = tabOf(layout.value.active);
  return { of: panesOf.value, shown: `${layout.value.active}|${t ? JSON.stringify(L.targetOf(t)) : ''}` };
}, (now, was) => {
  if (now.of !== was.of) workspaceOpening = true;
  if (workspaceOpening || now.shown === was.shown) return;
  if (navDrawer.value && !navHidden.value) setNavHidden(true);
});
// So too for a panel beside the document (Export, History, Words…) opened or asked again from the drawer (＋'s menu, a
// folder's): it is drawn over the pane, under the drawer, so with the drawer left open it was not seen to open.
watch(() => [sidePanel.value, inspectorPanel.value].map((p) => (p ? `${p.active.feature.id}:${p.panel.id}:${p.asks}` : '')), (now, was) => {
  if (!now.some((k, i) => k && k !== was[i])) return;
  if (navDrawer.value && !navHidden.value) setNavHidden(true);
});

// The host's theme, language packs and style, brought up to date as each host is shown (hostLooks.ts).
useHostLooks();
// Another workspace (however it came to be shown): a dialog about the one before, its permissions or an invitation
// to it, goes, rather than act on this one.
watch(() => api.value.baseUrl, () => {
  permissionsFor.value = null;
  inviting.value = null;
});

// The files as the page lists them, the open documents' live titles and conflicts ahead of the host's; a file's name,
// and the window's title (listedFiles.ts).
const { liveTitles, setLiveTitle, setLiveIcon, setLiveConflicts, shownFiles, treeFiles, fileAt, nameOf, fileName } = useListedFiles({
  files,
  fileByPath,
  path,
  drafts,
  workspace,
  shown: shownPaths,
  askedDrafts,
  draftType: (p) => hostRegistry.value.resolve(p)?.id ?? null,
});
// Files shown as they are (0198: a PDF): which, how each is drawn, a search match brought into view in one (shownFiles.ts).
const { shownAt, shownMountOf, revealMatch, shownView } = useShownFiles({
  api: () => api.value,
  shownTypes,
  views: () => allViews.value,
  fileAt,
  fileByPath: () => fileByPath.value,
  nameOf,
  person,
  placeOf: (tab) => tabPlace(tab)?.shown,
  keepPlace: (tab, place) => keepPlace(tab, { shown: place }),
  startFeatures: (p, type, places, layer) => fh.shownFile(p, type, places, layer),
});
/** The open document's type: as the file list says it, or for a draft (no file yet, 0097), as its name says it. */
const type = computed(() => typeAt(path.value));
/** The file Settings › Document is of: the open document, or a file shown as it is (0766: its fields, its permissions). */
const settingsPath = computed(() => (path.value && !viewing.value && !drafts.value.has(path.value) && (type.value || shownAt(path.value)) ? path.value : null));
// The open document's own note beside the app's, one shown at a time; the document's going with it (notices.ts).
const { shownNotice, dismissNotice } = useDocumentNotices({ notice, status: () => status.value, path: () => path.value });
/** The open document as panels follow it (0089): when it was last written to its file, and edits not yet at the host. */
const openSync = computed(() => (path.value && type.value && !viewing.value ? { path: path.value, writtenAt: status.value?.lastFlushAt ?? null, unsynced: status.value?.unsynced ?? 0 } : null));
/** The same, as panels are given it: read in them, as it changes at each keystroke (0831 R5). */
const openSyncNow = () => openSync.value;
/** The open document's saving held up, for its banner: the window drawn again as that changes, not at each standing. */
const saving = computed(() => status.value?.saving ?? null);

// The connection to the host, said plainly while it is lost (0662), after a few seconds; the page's code refused
// (connectionLost.ts).
/** Your answer to files deleted outside the app, many at once, held (0821): they go for everyone, or are put back. */
async function answerHeld(answer: 'delete' | 'restore') {
  try {
    await api.value.answerHeldDeletions(answer);
    await loadLink();
    await refreshTree();
  } catch (e) {
    fail(e);
  }
}
/** Files deleted on another device put back for everyone (0824): those you may change. */
async function putBackDeletedElsewhere(id: string) {
  try {
    await api.value.putBackDeletedElsewhere(id);
    await loadLink();
    await refreshTree();
  } catch (e) {
    fail(e);
  }
}
/** A notice of files deleted on another device, put away here (0822), seen. */
async function seenDeletedElsewhere(id: string) {
  try {
    await api.value.seenDeletedElsewhere(id);
    await loadLink();
  } catch (e) {
    fail(e);
  }
}
const { offline, rejected } = useConnectionLost({ status: () => status.value, typed: () => !!type.value, link: () => link.value });
// How many edits are not yet sent, told to a shell that asks (a browser's tab, before it is closed with any: 0136).
// Every pane's (0178): a document not shown in the active pane has edits on their way too.
watch(() => rooms.unsent(), (n) => props.shell.unsent?.(n));
// How many workspaces are still opening, or being copied here (listed as opening), told likewise (0531): the tab asks
// before it is closed while any are. The list is read again every second meanwhile (workspaces.ts), so this follows.
watch(() => hub.value?.filter((w) => w.opening).length ?? 0, (n) => props.shell.opening?.(n), { immediate: true });
function reconnect() {
  if (props.shell.reconnect) props.shell.reconnect();
  else location.reload();
}

// Versions of a pane's file: a past one, or an outside edit's copy, shown in its place and restored; one saved by name
// (versions.ts).
const { view, showNotKept, outsideConflict, restoreVersion } = useVersions({
  api: () => api.value,
  activeGroup: () => layout.value.active,
  paneOf,
  noPane: NO_PANE,
  pathOf,
  path: () => path.value,
  type: () => type.value,
  document: () => activeDoc.value,
  savePaused: () => rooms.savePaused(layout.value.active),
  viewing: () => viewing.value,
  notice,
  fail,
  restoreKeeps: () => fh.restoreKeeps(),
});

/**
 * The file a panel is about: the open document; a file shown as it is, for a panel that says `shown` (0214); the
 * document while a version of it is shown in its place, for one that says `versions` (0317: History).
 */
function panelPath(panel: SurfacePanel): string | null {
  if (!path.value) return null;
  if (type.value) return !viewing.value || panel.versions ? path.value : null;
  return panel.shown && shownAt(path.value) ? path.value : null;
}
/** A version of the open document shown in its place, as a panel asks (0317: History's), or the document again. */
function showVersion(v: DocumentVersion | null) {
  void view(v ? { hash: v.id, author: v.author.name, email: v.author.email, date: v.date, subject: v.subject, coAuthors: v.coAuthors, path: v.path, kind: v.kind } : null);
}
// The history has a version more (a save, a version saved, a merge): components listening are told (0317).
watch(historyKey, () => fh.historyChanged());

function useSettings(s: Settings) {
  saveSettings(s);
  settings.value = s;
  you.change({ name: s.name, email: s.email, color: s.color });
}

/**
 * This device named as Kuraa first starts on it (0332): given to the hub, which names it so in every workspace. Not
 * named (the hub not yet up, or not this page's to name), its workspaces call it by the computer's name, and Settings ›
 * You names it later.
 */
function nameDevice(name: string) {
  void hubApi.value.thisDevice.setDeviceName(name).catch((e: Error) => console.warn(S.device.failed(e.message)));
}

// The features' runtime stops what it started as the page goes.
onBeforeUnmount(() => fh.dispose());

// The panes (0178): what is done to them and their tabs.
/** Where each pane and divider is drawn. */
const placed = computed(() => L.place(layout.value));
/** The panes in the order they are drawn: as they were made, so one's moving in the tree never draws it again. */
const groupIds = computed(() => Object.keys(layout.value.groups));
/**
 * Where one pane is seen at a time, there is one (0443, changes 0343): another, there when the window narrowed or made
 * while it is narrow, has its tabs joined into the one seen; with room for two again, they are in a pane beside again.
 */
let joined: L.Joined[] = [];
watch([oneAtATime, () => L.groupOrder(layout.value).length], ([narrow, panes]) => {
  if (narrow && panes > 1) {
    const r = L.join(layout.value);
    joined = [...joined, r.joined];
    layout.value = r.layout;
  } else if (!narrow && joined.length) {
    const was = joined;
    joined = [];
    layout.value = L.unjoin(layout.value, was);
  }
}, { immediate: true });
// What is done to the panes and their tabs: opened, shown, closed, back and forward, the pane beside, a tab's menu,
// drops, a split resized (paneCommands.ts).
/** The main area, where the panes are: its size says what room each would have (0489). */
const panesArea = useTemplateRef<HTMLElement>('panesArea');
const { openTarget, select, openFolderTab, activateGroup, showTab, closeTab, stillThere, goTab, splitPane, splitWindow, openToSide, closePane, closeActivePane, tabMenu, paneMenu, drops, resizeSplit, closePeek, unpeek, turnPeek } = usePaneCommands({
  layout,
  tabOf,
  files,
  fileByPath,
  pages: () => fh.pages.value,
  folderViews: () => fh.folderViews.value,
  letGoOfCarried: (p) => rooms.letGoOfCarried(p),
  coreMenu,
  narrow: () => oneAtATime.value,
  area: () => (panesArea.value ? { w: panesArea.value.clientWidth, h: panesArea.value.clientHeight } : null),
  noRoom: () => notify(S.panes.noRoom),
});
// A file opened, for the composables made before this that open one (the file list, new files: shellState.ts).
shellState.give({ select });
// The browser's own Back and Forward (0395): through the places seen in this window, not out of Kuraa (browserTrail.ts).
// Made after the panes are read (useTabPlaces), so that it sees another workspace's only once they are.
useBrowserTrail({
  layout,
  workspace: () => (ready.value ? panesOf.value : null),
  canSwitch: (id) => !!hub.value?.some((w) => w.id === id && !w.error),
  switchTo: (id) => void switchWorkspace(id),
  stillThere,
});
// What can be done now, by name (0192: Go to file's, after `>`): the core's own, then every component's (appCommands.ts).
const { coreCommands, commandList } = useAppCommands({
  layout,
  activeTab: () => tabOf(layout.value.active),
  stillThere,
  newDocumentKeys: () => APP_KEYS.newDocument || undefined,
  newDocument: () => newDocument(),
  canAddWorkspace: () => canAdd.value,
  // Not under a dialog: a workspace opened beneath it would be what it then acts on (Permissions, Invite, Settings).
  addWorkspace: () => {
    if (!dialogOpen()) addingWorkspace.value = true;
  },
  goTab: (dir) => goTab(dir),
  splitPane: (side) => splitPane(side),
  splitWindow: (side) => splitWindow(side),
  closePane: () => closeActivePane(),
  closeTab: (group, tab) => closeTab(group, tab),
  navigationDrawn: () => !!layoutMount.value,
  navHidden,
  setNavHidden,
  path: () => path.value,
  type: () => type.value,
  viewing: () => viewing.value,
  fileShown: () => !!(path.value && !type.value && shownAt(path.value)),
  document: () => activeDoc.value,
  showSource,
  formatBar,
  setFormatBar,
  readOnly: () => readOnly.value,
  conflicts: () => fileAt(path.value)?.conflicts ?? 0,
  openSettings: (section) => openSettings(section),
  // Where this app opens `kuraa:` links (0502): the open document's, by its id where it has one (0182).
  ...(props.shell.platform?.get('links') ? { copyLink: () => void copyLink() } : {}),
  toggleHelp,
  changeShortcuts,
  coreKeys,
  editorKeys: (keys) => shortcuts.editorKeys(keys),
  undo: (redo) => undoWhereFocused(redo, (r) => fileActions.value?.undo(r) ?? false),
  featureCommands: () => fh.featureCommandList(),
});
/** The core's own commands that can be done now, made as what they follow changes. */
const core = computed(() => coreCommands());
/**
 * The app's commands done by their keys where Go to file's list has them (0526), that apply now and have keys: made as
 * the commands change, not at each key pressed (0831 R5).
 */
const coreKeyed = computed(() => core.value.filter((x) => CORE_BY_LIST.includes(x.id) && x.keys));
/** Whether any keys the page answers to only type (keys.ts `specOnlyTypes`): the page's keys look at such a key then. */
const typedKeys = computed(() => fh.typedKeys.value || Object.values(APP_KEYS).some(specOnlyTypes) || coreKeyed.value.some((c) => specOnlyTypes(c.keys!)));
/** Commands as their listeners are told of a change: by their ids, words and keys. */
const commandsSaid = (list: { id: string; label: string; keys?: string | undefined }[]) => list.map((c) => `${c.id}\u0000${c.label}\u0000${c.keys ?? ''}`).join('\n');
// Told by the commands' ids, words and keys: the core's and the components' each said apart, so that what changes the
// one (a title typed changes the core's, by the open document's conflicts) does not make the other again (0831 R5).
watch([computed(() => commandsSaid(core.value)), computed(() => commandsSaid(fh.featureCommandList()))], () => {
  for (const fn of commandListeners) fn();
});

// Each pane as the template draws it, its tabs as its strip draws them, and a peek over them (0490) (paneViews.ts).
const { shownTabs, treeViews, peekView } = usePaneViews({
  layout,
  groupIds,
  tabOf,
  paneOf,
  placeKeyOf,
  typeAt,
  mismatchAt,
  shownAt,
  shownMountOf,
  docs,
  api,
  readOnlyIn,
  view,
  restoreVersion,
  fh,
  workspace,
  fileAt,
  nameOf,
  liveTitles,
  drafts,
  crumbsOf,
  stillThere,
  folderMountOf,
  pageMountOf,
});

// The window's row (0514, WindowRow.vue): where it is drawn and what it shows, and the window's lower right (windowRow.ts).
const { rowShown, rowTop, rowPane, rowBeside, rowShort, navWindowButtons, rowOthers, rowPerson, rowProps, cornerWaiting, cornerShown, rowOver, shortRowEl, cornerPane, topPanes, personPane, sayWaiting } = useWindowRow({
  shell: () => props.shell,
  pageAlone,
  compact,
  oneAtATime,
  layoutMount,
  navAway,
  navHidden,
  navDrawn,
  treeViews,
  placed,
  layout,
  panesArea,
  status,
  editingSettings,
  docMenu,
  updateWaiting,
  notice,
  severalSignedIn,
  settings,
  paneApp: () => paneApp,
});
/** The peek's own (0490), for what is within it. */
const peekEl = ref<HTMLElement | null>(null);
/**
 * Escape closes the peek (0490), wherever the focus is (in it, in the file tree it was opened from, nowhere), but where
 * something took the key first (a menu, a search, the editor's own) or is a place of its own to type or choose in: a
 * dialog, a menu, a field outside the peek.
 */
function peekKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || !layout.value.peek) return;
  const at = e.target instanceof Element ? e.target : null;
  if (at && !peekEl.value?.contains(at) && at.closest('dialog, [role="menu"], [role="dialog"], input, textarea, select, [contenteditable="true"]')) return;
  e.preventDefault();
  closePeek();
}
onMounted(() => window.addEventListener('keydown', peekKey));
onBeforeUnmount(() => window.removeEventListener('keydown', peekKey));
// A peek opened is where the keys go (0490): the focus moved into it, once what opened it (a menu) has given it back.
watch(() => layout.value.peek?.group, (g) => {
  if (g) requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = peekEl.value;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }));
});
/** Each pane's body a place to drop a tab or a file (paneDrops.ts), once; not a peek's (0490: it shows one thing). */
const bodyRefs = new Map<string, (el: unknown) => void>();
function bodyRef(group: string) {
  if (group === layout.value.peek?.group) return () => {};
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
});
/** The style that puts a pane where the layout places it; a peek's (0490), all of the peek. */
function paneStyle(group: string) {
  if (group === layout.value.peek?.group) return { left: '0', top: '0', width: '100%', height: '100%' };
  const r = placed.value.groups[group];
  return r ? { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` } : { display: 'none' };
}
/** What a pane reads of the app, and does to it (PaneGroup.vue): read as it is drawn, so it follows the app as before. */
const paneApp: PaneGroupApp = {
  get ready() { return ready.value; },
  get editingSettings() { return editingSettings.value; },
  get api() { return api.value; },
  get settings() { return settings.value; },
  get workspace() { return workspace.value; },
  get shell() { return props.shell; },
  get shownDrawn() { return shownDrawn.value; },
  get docMenu() { return docMenu.value; },
  get features() { return features.value; },
  get overPanels() { return overPanels.value; },
  get footPanels() { return footPanels.value; },
  get path() { return path.value; },
  get openSync() { return openSync.value; },
  drops,
  fh,
  paneStyle,
  activateGroup,
  shownTabs,
  showTab,
  closeTab,
  tabMenu,
  paneMenu,
  splitPane,
  get narrow() { return oneAtATime.value; },
  // ＋ in a pane's tabs (0352): a new document in a new tab there, as the sidebar's ＋ makes one; held, one chosen.
  newTab: (group) => {
    draftIn = group;
    void fileActions.value?.create(newDocumentFolder.value).finally(() => (draftIn = null));
  },
  pickTab: (group) => (newTabIn.value = group),
  bodyRef,
  closePane,
  goTab,
  folderScrolled,
  showFolder: (folder) => showFolder(folder),
  followCrumb,
  openDocMenu,
  showYou: () => openSettings('you'),
  showNotKept: (commit) => void showNotKept(commit),
  linkOf,
  linkAct,
  showPage,
  fileAt,
  documentOf: (group) => docs.of(group),
  documentTick: (group) => docs.tick(group),
  documentView: (group) => docs.view(group),
  // Where no surface in use opens a document: at the component that would (its manifest names the point; 0613 §4.8).
  editorSettings: () => {
    const id = fh.documentSurfaceOffered.value;
    openSettingsAt({ section: 'components', kind: 'features', ...(id ? { id } : {}) });
  },
};

// What navigation is told (0087): the layout, of the workspace and what it places; the views, of the files and the open
// one, and of the workspace (its name, its id: 0379).
watch([workspaceTitle, connection, views, fh.panelButtons, fh.search, () => fileActions.value?.newMenuOpen, ready, hub, chosen, navHidden, newDocumentFolder, mayMake.here, navWindowButtons], () => navEvents.layout.tell());
watch([treeFiles, folderMarks, orders, marksAsked, features, path, mainView, () => workspace.value?.name, () => navApp.workspace().id], () => navEvents.files.tell());
</script>

<template>
  <div :class="['app', { 'page-alone': pageAlone }]">
    <WindowRow
      v-if="rowTop"
      v-bind="rowProps"
      @waiting="sayWaiting"
      @menu="openDocMenu"
      @person="openSettings('you')"
    />
    <!-- Whose window this is, where several people are signed in, each in a window of their own (0479): their colour (in the window's row instead where it is drawn, 0514). -->
    <div v-if="severalSignedIn && !rowShown" class="person-band" :style="{ backgroundColor: settings.color }" :title="settings.name" data-testid="person-band" />
    <!-- The page alone (0120) left on a touch screen (0349): its keyboard has no Escape, and an iPhone no full screen to leave. -->
    <button v-if="pageAlone" type="button" class="page-alone-leave" :aria-label="S.app.leavePageAloneLabel" data-testid="page-alone-leave" @click="fh.setPageAlone(false)">{{ S.app.leavePageAlone }}</button>
    <div v-if="rejected" class="banner warn" role="alert" data-testid="rejected-banner">
      <template v-if="shell.managesHost">{{ S.offline.rejectedManaged }} <button type="button" data-testid="reconnect" @click="reconnect">{{ S.offline.reconnect }}</button></template>
      <template v-else>{{ S.offline.rejected }} <button type="button" data-testid="change-code" @click="openSettings('you')">{{ S.offline.changeCode }}</button></template>
    </div>
    <div v-else-if="offline" class="banner warn" role="status" data-testid="offline-banner">
      <strong>{{ S.offline.title }}</strong> {{ S.offline.kept }} <span data-testid="offline-unsent">{{ S.offline.unsent(status?.unsynced ?? 0) }}</span>
      <button type="button" data-testid="offline-retry" @click="path && type ? rooms.reconnect(layout.active) : loadLink()">{{ S.offline.retry }}</button>
    </div>
    <div v-if="saving" class="banner warn" role="status" data-testid="saving-banner">
      <strong>{{ saving.state === 'paused' ? S.saving.paused : S.saving.failing }}.</strong> {{ saving.message }}
      <template v-if="saving.state === 'failing'"> {{ S.saving.retrying }}</template>
    </div>
    <!-- Files deleted outside the app, many at once, held until you say whether they go for everyone (0821). -->
    <div v-if="link?.heldDeletions?.length" class="banner warn" role="alert" data-testid="held-deletions-banner">
      <strong :title="S.heldDeletions.which(link.heldDeletions)">{{ S.heldDeletions.title(link.heldDeletions.length) }}</strong> {{ S.heldDeletions.body }}
      <button type="button" data-testid="held-deletions-delete" @click="answerHeld('delete')">{{ S.heldDeletions.delete }}</button>
      <button type="button" data-testid="held-deletions-restore" @click="answerHeld('restore')">{{ S.heldDeletions.restore }}</button>
    </div>
    <!-- This device's history damaged, and not mended (0826). -->
    <div v-if="link?.historyProblem" class="banner warn" role="alert" data-testid="history-damaged-banner">
      <strong :title="link.historyProblem">{{ S.historyDamaged.title }}</strong> {{ S.historyDamaged.body }}
    </div>
    <!-- Many files deleted on another device, put away on this one (0822): told once. -->
    <div v-for="d in link?.deletedElsewhere ?? []" :key="d.id" class="banner info" role="status" data-testid="deleted-elsewhere-banner">
      <strong :title="'kept' in d.where ? d.where.kept : undefined">{{ S.deletedElsewhere.title(d.count, d.by) }}</strong> {{ 'trash' in d.where ? S.deletedElsewhere.trash : S.deletedElsewhere.kept(30) }}
      <button type="button" data-testid="deleted-elsewhere-put-back" :title="S.deletedElsewhere.putBackTitle" @click="putBackDeletedElsewhere(d.id)">{{ S.deletedElsewhere.putBack }}</button>
      <button type="button" data-testid="deleted-elsewhere-ok" @click="seenDeletedElsewhere(d.id)">{{ S.deletedElsewhere.ok }}</button>
    </div>
    <ErrorBanner v-if="error && !(hubNewer && newerData(error))" :error="error"><button type="button" @click="error = null">{{ S.common.dismiss }}</button></ErrorBanner>

    <div
      :class="['panes', { 'side-open': !!sidePanel, 'edge-open': !!inspectorPanel, 'no-layout': !layoutMount || navAway, 'nav-hidden': navHidden && !!layoutMount, 'nav-drawer': navDrawer, 'nav-full': navDrawer && navForm === 'full' }]"
      :style="[navStyle, { '--row-over': `${rowOver}px` }]"
    >
      <!-- Navigation (0087): the layout in use draws it here; with none that gives it, the core's menu at the upper left. -->
      <!-- A click in it closes a peek over the page first (0490), so that what it opens is the page's; a drag from it does not. -->
      <FeatureMount v-if="layoutMount && !navAway" :key="navLayoutKey" class="layout-area" :mount="layoutMount" @click.capture="closePeek" />
      <div v-else class="layout-none" data-testid="layout-none" />
      <!-- A phone's width (0294): behind the drawer, the page dimmed; pressed, the drawer goes. -->
      <div v-if="navDrawer && !navHidden" class="nav-scrim" aria-hidden="true" data-testid="nav-scrim" @click="setNavHidden(true)" />
      <!-- Its edge (0186): dragged, or moved by the arrow keys, to make it wider or narrower; not while it is put away (nor a drawer, 0294). -->
      <NavDivider
        v-if="layoutMount && !navHidden && !navDrawer && !navAway"
        :width="navDrawn"
        :min="NAV_MIN"
        :max="navMax"
        @width="(w) => (navWidth = w)"
        @reset="navWidthReset"
        @done="navWidthDone"
      />
      <!-- Navigation hidden (0168), by a layout with no narrow form (0180): at its lower left (0190), a quiet button that shows it again. -->
      <!-- The window's row, short (0565): on a Mac's window, navigation put away, the room for the window's buttons alone,
           over the panes' top left; the page beside it running to the window's top. -->
      <WindowRow
        v-if="rowShort"
        ref="shortRowEl"
        v-bind="rowProps"
        short
      />
      <button
        v-if="layoutMount && !navAway && navHidden"
        type="button"
        class="nav-show"
        :title="`${S.app.showNavigation} (${keyLabel(APP_KEYS.navigation)})`"
        :aria-label="S.app.showNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        data-testid="show-navigation"
        @click="setNavHidden(false); drawerOpened()"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
      <FallbackMenu
        v-if="(fallback || navAway) && (ready || hub)"
        :workspaces="hubItems"
        :open="ready"
        @new-file="fileActions?.create()"
        @files="listingFiles = true"
        @settings="openSettings('you')"
      />

      <main class="pane pane-centre">
        <WindowRow
          v-if="rowBeside"
          v-bind="rowProps"
          beside
          @waiting="sayWaiting"
          @menu="openDocMenu"
          @person="openSettings('you')"
        />
        <div v-if="hub && chosen === null && hubKnown" class="empty">
          <!-- Last opened by a newer Kuraa (0644): said once, in place of a list that would seem empty; the app looks for its update. -->
          <div v-if="hubNewer" class="no-workspace" data-testid="no-workspace">
            <h2>{{ S.app.newerTitle }}</h2>
            <p data-testid="newer-data">{{ S.app.newerSaid }}</p>
          </div>
          <div v-else class="no-workspace" data-testid="no-workspace">
            <h2>{{ !hub.length ? S.app.noWorkspaces : noneOpens ? S.app.cannotOpenTitle : S.app.chooseWorkspace }}</h2>
            <!-- None can be opened: each with why, in plain words (0644), rather than a list that seems empty. -->
            <ul v-if="noneOpens" class="cannot-open" data-testid="cannot-open">
              <li v-for="w in hub" :key="w.id">{{ S.app.cannotOpenOne(w.name, explain(w.error).text) }}</li>
            </ul>
            <p v-if="canAdd">{{ S.app.workspaceIs }}</p>
            <p v-else>{{ S.app.noneOpen }}</p>
            <div v-if="canAdd" class="actions">
              <button type="button" class="primary" data-testid="add-workspace-button" @click="addingWorkspace = true">{{ S.app.addWorkspace }}</button>
              <button v-if="canOpenFolder" type="button" data-testid="open-folder-button" @click="openFolder">{{ S.app.openFolder }}</button>
            </div>
            <!-- Yours on your other devices (0376), offered here too (0461), with how far this device has heard from them. -->
            <YoursSection v-if="canAdd" :hub="hubApi" testid="empty-yours" @copy="(w) => void openYours(w)" />
          </div>
        </div>
        <!-- The panes (0178): each where the layout places it, its tabs along its top; drawn in the order they were made, so one's moving in the tree never draws it again. -->
        <div v-else ref="panesArea" class="panes-area" data-testid="panes">
          <PaneGroup
            v-for="v in treeViews"
            :key="v.id"
            :v="v"
            :count="treeViews.length"
            :app="paneApp"
            :in-row="v.id === rowPane?.id"
            :steady="rowShown && !compact && treeViews.length === 1"
            :corner="v.id === cornerPane"
            :window-top="topPanes.has(v.id)"
            :person="v.id === personPane ? rowPerson : null"
          />
          <PaneDivider
            v-for="d in placed.dividers"
            :key="`${d.at.join('.')}:${d.index}`"
            :dir="d.dir"
            :rect="d.rect"
            :sizes="d.sizes"
            :index="d.index"
            :span="d.span"
            @sizes="(s) => { holdLayout(true); resizeSplit(d.at, s); }"
            @done="holdLayout(false)"
          />
          <!-- Where a drop would land (0489): the room what is dragged would take there, one at a time. -->
          <div
            v-if="drops.zone.value"
            class="drop-zone"
            :style="{ left: `${drops.zone.value.rect.x * 100}%`, top: `${drops.zone.value.rect.y * 100}%`, width: `${drops.zone.value.rect.w * 100}%`, height: `${drops.zone.value.rect.h * 100}%` }"
            data-testid="drop-zone"
          />
          <!--
            A peek over the page (0490): a sheet at its right, or a card in its middle over the page dimmed; what it shows
            a pane's (its document, ⋯, Back), worked in while it is open. Closed by its ×, Esc, a click outside it.
          -->
          <div v-if="peekView && layout.peek?.how === 'center'" class="peek-scrim" aria-hidden="true" data-testid="peek-scrim" @pointerdown="closePeek" />
          <div
            v-if="peekView"
            ref="peekEl"
            :class="['peek', layout.peek?.how]"
            tabindex="-1"
            role="dialog"
            :aria-label="S.peek.label"
            data-testid="peek"
            :data-how="layout.peek?.how"
          >
            <div class="peek-bar">
              <button type="button" :title="`${S.peek.close} (Esc)`" :aria-label="S.peek.close" data-testid="peek-close" @click="closePeek">×</button>
              <button type="button" :title="S.peek.openAsPage" :aria-label="S.peek.openAsPage" data-testid="peek-open" @click="unpeek('here')">
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
              <button v-if="!oneAtATime" type="button" :title="S.peek.openBeside" :aria-label="S.peek.openBeside" data-testid="peek-beside" @click="unpeek('beside')">
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 3v10" stroke="currentColor" stroke-width="1.3" /></svg>
              </button>
              <button
                type="button"
                :title="layout.peek?.how === 'side' ? S.peek.toCenter : S.peek.toSide"
                :aria-label="layout.peek?.how === 'side' ? S.peek.toCenter : S.peek.toSide"
                data-testid="peek-how"
                @click="turnPeek"
              >
                <svg v-if="layout.peek?.how === 'side'" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="4.5" y="5" width="7" height="6" rx="1" fill="currentColor" /></svg>
                <svg v-else viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="8.5" y="4.5" width="4" height="7" rx="1" fill="currentColor" /></svg>
              </button>
            </div>
            <div class="peek-pane">
              <PaneGroup :v="peekView" :count="1" :app="paneApp" />
            </div>
          </div>
        </div>
        <!-- At the window's lower right (0564; in the window's row before, 0514): who else has the open document open, by
             their monograms in their colours, overlapping a little; and, where the row is not over navigation, what waits
             for you (an update), pressed, said again. -->
        <div v-if="cornerShown" class="window-corner">
          <button
            v-if="cornerWaiting"
            type="button"
            class="window-row-sign"
            :title="cornerWaiting.title"
            data-testid="window-waiting"
            @click="sayWaiting"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 4.75v5M5.75 7.75 8 10l2.25-2.25" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
            {{ cornerWaiting.label }}
          </button>
          <span
            v-if="rowOthers.length"
            class="window-others"
            role="img"
            :aria-label="S.app.hereNow(rowOthers.map((o) => o.name))"
            :title="S.app.hereNow(rowOthers.map((o) => o.name))"
            data-testid="window-others"
          >
            <span v-for="(o, i) in rowOthers.slice(0, 4)" :key="i" class="window-monogram" :style="{ backgroundColor: o.color, color: inkOn(o.color) }">{{ initialOf(o.name) }}</span>
          </span>
        </div>
      </main>

      <FeaturePanel
        v-if="sidePanel"
        :key="`${sidePanel.active.feature.id}:${sidePanel.panel.id}`"
        :active="sidePanel.active"
        :panel="sidePanel.panel"
        :path="panelPath(sidePanel.panel)"
        :document-tick="activeTick"
        :open="openActive"
        :version-shown="!!viewing"
        :shown-version="viewing?.commit?.hash ?? null"
        :show-version="showVersion"
        :document="openSyncNow"
        :asks="sidePanel.asks"
        :narrow="fh.panelNarrow(sidePanel.panel)"
        @close="(how) => fh.closePanel(sidePanel!.active.feature.id, sidePanel!.panel.id, how)"
      />
      <!-- The inspector (0210): a column of its own at the right edge, beside any side panel, open until closed. -->
      <FeaturePanel
        v-if="inspectorPanel"
        :key="`inspector:${inspectorPanel.active.feature.id}:${inspectorPanel.panel.id}`"
        :active="inspectorPanel.active"
        :panel="inspectorPanel.panel"
        :path="panelPath(inspectorPanel.panel)"
        :document-tick="activeTick"
        :open="openActive"
        :version-shown="!!viewing"
        :shown-version="viewing?.commit?.hash ?? null"
        :show-version="showVersion"
        :document="openSyncNow"
        :asks="inspectorPanel.asks"
        :narrow="fh.panelNarrow(inspectorPanel.panel)"
        @close="(how) => fh.closePanel(inspectorPanel!.active.feature.id, inspectorPanel!.panel.id, how)"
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
      :you-own="youOwn"
      :sealed="sealed"
      :feature-items="fh.fileMenu"
      :new-items="viewItems"
      :orders="orders"
      :narrow="oneAtATime"
      :reveals="!!workspace?.opensFiles"
      :elsewhere="moveElsewhere"
      :chosen="shownFolderView?.paths ?? null"
      :workspace-name="workspace?.name ?? S.app.files"
      :may-make-in="mayMake.mayMakeIn"
      @document-settings="openDocumentSettings"
      @side="openToSide"
      @tab="(p) => select(p, { in: 'tab' })"
      @peek="(p, how) => select(p, { in: how })"
      @created="created"
      @removing="removedAtOnce"
      @draft="(p: string) => openDraftIn(p)"
      @permissions="openPermissions"
      @add-files="pickFiles"
      @changed="refreshTree"
      @notice="(text) => (notice = { kind: 'warn', text })"
      @say="(n) => (notice = n)"
      @error="fail"
      @reveal="(p, from) => navEvents.reveal.tell(p, from)"
    />
    <ContextMenu v-if="coreMenu" :x="coreMenu.x" :y="coreMenu.y" :items="coreMenu.items" @close="closeCoreMenu" />
    <FilesList v-if="listingFiles && ready" :files="shownFiles" @open="select" @close="listingFiles = false" />
    <FilesList
      v-if="newTabIn && ready"
      :files="shownFiles"
      :label="S.panes.newTab"
      @open="(p) => select(p, { in: 'tab', group: newTabIn ?? undefined })"
      @close="newTabIn = null"
    />

    <DocumentMenu
      v-if="docMenu && path && (type || shownAt(path)) && !viewing"
      :anchor="docMenu.anchor"
      :read-only="readOnly"
      :name="fileName"
      :type="type ?? null"
      :status="status"
      :show-source="showSource"
      :format-bar="formatBar"
      :feature-menu="featureMenu()"
      :feature-footer="featureFooter()"
      :open-in="!!openInHow && !drafts.has(path!)"
      @open-in="void openInApp(path!)"
      @toggle-source="showSource = !showSource"
      @toggle-format-bar="setFormatBar(!formatBar)"
      @help="toggleHelp"
      @settings="openSettings('document')"
      @remove="void fileActions?.remove(path!)"
      @close="docMenu = null"
    />
    <HelpSheet
      v-if="helpOpen"
      :editors="helpEditors"
      :workspace-keys="workspaceKeys.help.value"
      :shortcuts="shortcuts"
      :core-keys="coreKeys"
      :changing="helpChanging"
      @close="helpOpen = false; helpChanging = false"
    />
    <ReleaseNotesDialog v-if="releaseNotes" :releases="releaseNotes" :restart="props.shell.restartToUpdate ? () => props.shell.restartToUpdate?.() : undefined" @close="releaseNotes = null" />
    <OpenInDialog v-if="openInFor" :api="api" :path="openInFor" :name="openInFor === path ? fileName : null" @close="openInFor = null" />
    <PermissionsDialog v-if="permissionsFor" :api="api" :path="permissionsFor.path" :name="permissionsFor.name" @close="permissionsFor = null" @saved="(what) => { permissionsFor = null; notice = { kind: 'info', text: what }; void refreshTree(); loadAllAccess(); }" />
    <ClaimOwnershipDialog v-if="claiming" :api="hubApi.workspaceApi(claiming.id)" :workspace="claiming.name" @cancel="claiming = null" @claimed="claiming = null; void loadHub()" />
    <InviteDialog v-if="inviting" :api="api" :workspace="workspace?.name ?? S.app.thisWorkspace" :syncing="inviting.syncing" :share="shell.platform?.get('share')" @close="inviting = null; void loadHub(); void checkShared()" />
    <AddWorkspaceDialog
      v-if="addingWorkspace"
      :hub="hubApi"
      :can-open-folder="canOpenFolder"
      :rejoin="typeof addingWorkspace === 'object' ? addingWorkspace : null"
      @added="workspaceAdded"
      @cancel="addingWorkspace = false"
      @open-folder="addingWorkspace = false; openFolder()"
      @open-yours="(w) => { addingWorkspace = false; void openYours(w); }"
    />
    <SettingsWindow
      v-if="settingsOpen"
      ref="settingsWindow"
      :hub="hubApi"
      :api="api"
      :shell="shell"
      :settings="settings"
      :section="settingsSection"
      :at="settingsAt"
      :you-at="settingsYouAt"
      :asked="settingsAsked"
      :can-change-settings="canChangeSettings"
      :owner-off="ownerOff"
      :path="settingsPath"
      :doc-name="settingsPath ? fileName : null"
      :shared="sharedWithDevices"
      :header="header"
      :opening="!!path && !!type && !drafts.has(path) && !activeView"
      :document-view="activeDocView"
      :document-header="activeDocHeader"
      :workspace="workspace"
      :can-remove-workspace="canAdd && !!chosen"
      :can-add-workspace="canAdd"
      :hub-workspace="chosen"
      :editors="allEditors"
      :editors-off="editorsOff"
      :tools-key="toolsKey"
      :features="fh.status.value"
      :feature-parts="fh.forSettings.value"
      :feature-relations="fh.relations.value"
      :kept-features="fh.documentSurfaceOwners.value.length === 1 ? fh.documentSurfaceOwners.value : []"
      :scoped-features="fh.scoped.value"
      :feature-choices="fh.choices.value"
      :device-kept-by-hub="deviceFeatures.keptByHub()"
      :set-person-feature="setPersonFeature"
      :person-exceptions="hub ? { workspaces: exceptionWorkspaces, in: fh.personIn.value, here: fh.personHere.value, setIn: setPersonFeatureIn, setHere: setPersonFeatureHere } : null"
      :format-exceptions="hub ? { workspaces: exceptionWorkspaces, in: editingIn, here: editingHere, setIn: setEditingInWorkspace, setHere: setEditingOnDevice } : null"
      :you-places="hub && you.kept.value && !you.readOnly.value ? { workspaces: exceptionWorkspaces, set: you.featureSet, at: you.placeYou, reset: you.resetFeatureAt } : null"
      :set-device-feature="deviceFeatures.set"
      :theme-editors="themeEditors"
      :slot-offers="fh.slotOffers.value"
      :set-slot="fh.setSlot"
      :you-here="you.kept.value && !you.readOnly.value ? { on: Object.keys(you.here.value) as YouKey[], yours: you.everywhere.value, toggle: (k: YouKey, on: boolean) => you.setHere(k, on) } : null"
      :turn-feature="fh.turn"
      @save-settings="(s: Partial<Settings>) => useSettings({ ...settings, ...s })"
      @saved="hostSettingsSaved"
      @editors-off="setEditorsOff"
      @rename-workspace="renameWorkspace"
      @remove-workspace="chosen && removeWorkspace(chosen)"
      @delete-workspace="chosen && deleteWorkspace(chosen)"
      @send-copy="sendCopy"
      @switch-workspace="(id: string) => void switchWorkspace(id)"
      @invite="invite"
      @rejoin="chosen && (addingWorkspace = { id: chosen, name: workspace?.name ?? S.app.thisWorkspace })"
      @open-yours="(w) => void openYours(w)"
      @permissions="openPermissions"
      @open-file="(p: string) => (fileByPath.has(p) ? select(p) : void refreshTree().then(() => select(p)))"
      @close="closeSettings"
    />
    <FolderPicker v-if="pickingFolder" :hub="hubApi" :title="S.openFolder.choose" @chosen="(p) => pickingFolder?.(p)" @cancel="pickingFolder?.(null)" />
    <!-- Features' dialogs (0092): over the whole page, Settings among it. -->
    <FeaturePanel
      v-for="d in fh.dialogPanels.value"
      :key="`${d.active.feature.id}:${d.panel.id}`"
      :active="d.active"
      :panel="d.panel"
      :path="path && type && !viewing ? path : null"
      :document-tick="activeTick"
      :open="openActive"
      :version-shown="!!viewing"
      :document="openSyncNow"
      :asks="d.asks"
      :narrow="fh.panelNarrow(d.panel)"
      @close="(how) => fh.closePanel(d.active.feature.id, d.panel.id, how)"
    />

    <AwaySignIn v-if="awayName" :hub="hubApi" :name="awayName" />
    <SettingsDialog
      v-if="editingSettings && !awayName && !askingWho"
      :initial="settings"
      :shell="shell"
      :cancellable="isComplete(settings)"
      :api="api"
      :hub="hubApi"
      :account-server="welcomeServer"
      @cancel="editingSettings = false"
      @save="(s, device, workspaces) => { useSettings(s); editingSettings = false; if (device) nameDevice(device); void you.load(); if (workspaces?.length) void copyYours(workspaces); }"
    />
    <!-- Your identity's line, asked for an act that needs its key where this device keeps it nowhere (0454). -->
    <IdentityLineAsk />
    <!-- Signing out from the app's Accounts menu (0554): the page covered, saying so, while it takes. -->
    <ModalDialog v-if="signingOut" labelledby="signing-out-title">
      <div class="modal signing-out" role="status" data-testid="signing-out">
        <h2 id="signing-out-title">{{ S.onDevice.signingOut }}</h2>
        <p class="menu-facts">{{ S.onDevice.signingOutAbout }}</p>
        <div class="signing-out-bar" aria-hidden="true" />
      </div>
    </ModalDialog>
  </div>
</template>
