<script setup lang="ts">
// The client: a file tree, the main area's panes (0178: groups of tabs, split as people like, each a document, drawn by
// the surface that opens it, or a folder's view), and a history sidebar that starts closed. Everything else is in the
// menu, so the page is mostly the document. The open document is the active pane's, as its surface gives it (0423 §3:
// `OpenDocument`, documentTabs.ts): menus, panels and keys are about it.
import { computed, nextTick, onBeforeUnmount, provide, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { droppedTree, SHELL_NOTIFICATIONS, type ConnectionInfo, type DocumentVersion, type Json, type NotificationListed, type OpenIn, type PageNotificationsService, type RoomsService, type WindowTransient } from '@kuraa-writer/page-kit';
import { NO_PLATFORM } from '@kuraa-writer/platform-kit';
import { MENU_DRAWER, PLATFORM_KEY } from './webPlatform.js';
import { LONG_PRESS_MENU } from './longPress.js';
import { pastingInto, takePastedFiles } from './pastedFiles.js';
import { BUDGET, useDeviceBudget } from './budget.js';
import { workspacePath } from '@kuraa-writer/kernel';
import { creditChangesTo, type ComponentSet, type HubWorkspace, type NotKeptFile, type TreeFile, type WorkspaceInfo } from './api.js';
import { askConfirm, askText } from './ask.js';
import { useExternalOpen } from './externalOpen.js';
import { isComplete, loadSettings, type Settings } from './settings.js';
import { useNameInFiles } from './nameInFiles.js';
import { makeYourSettings, YOUR_SETTINGS } from './yourSettings.js';
import { useFormats } from './formats.js';
import { useDocumentNotices, useNotices } from './notices.js';
import { useConnectionLost } from './connectionLost.js';
import { newerPage } from './newerPage.js';
import { seen, unseenOf } from './notKept.js';
import { BACKUP_WANTED_KEY, claimKey, COPIES_KEY } from '@kuraa-writer/core-routes';
import { CLAIMS_SEEN, useDismissed } from './claims.js';
import { useBackupWanted } from './backupWanted.js';
import { useNavColumn } from './navColumn.js';
import { ONE_PANE_QUERY, useNarrow } from './widths.js';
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
import { useNotificationList, useWhileLooking, waitingOf } from './notificationList.js';
import { useOwnWindows } from './ownWindows.js';
import { useRenames } from './renames.js';
import { RecentFiles } from './recentFiles.js';
import { notYoursOf } from './notYours.js';
import { useRooms, type Rooms } from './rooms.js';
import { useNewFiles } from './newFiles.js';
import { useMayMake } from './mayMake.js';
import { usePanes } from './panes.js';
import { useDocumentTabs } from './documentTabs.js';
import { usePaneCommands } from './paneCommands.js';
import { useTabPlaces } from './tabPlaces.js';
import { useJoinedPanes } from './joinedPanes.js';
import { byPath, makeShellState, provideShellState } from './shellState.js';
import { useBrowserTrail } from './browserTrail.js';
import { useFolderViews } from './folderViews.js';
import { useNavigationLayout } from './navigationLayout.js';
import { useSettingsWindow } from './settingsWindow.js';
import { useListedFiles } from './listedFiles.js';
import { webShell, type ReleaseNotes } from './shell.js';
import { useWorkspaces } from './workspaces.js';
import { useElsewhere } from './elsewhere.js';
import { useYou, walked, type YouKey } from './you.js';
import { useFormatBar } from './formatBar.js';
import { useWorkspaceKeys, WORKSPACE_KEYS } from './workspaceKeys.js';
import { useWhoYouAre } from './whoYouAre.js';
import { APP_KEY_DEFAULTS, APP_KEYS, keyLabel, type AppKeyName } from './keys.js';
import { APP_SLOTS, useShortcuts } from './shortcuts.js';
import { dialogOpen, dialogsOpen } from './focus.js';
import { S } from './strings.js';
import type { AppProps } from './types.js';
import { addBlockRenderer, blocksService, installBlockDownloads } from './blockDrawings.js';
import ErrorBanner from './ErrorBanner.vue';
import { explain, newerData } from './errors.js';
import { loadServersYouRun } from './serversYouRun.js';
import { fileTypeChoices, ownFilesOf } from './tree.js';
import FileActions from './FileActions.vue';
import { useFileOps } from './fileOps.js';
import FallbackMenu from './FallbackMenu.vue';
import FilesList from './FilesList.vue';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import ContextMenu from './ContextMenu.vue';
import DocumentMenu from './DocumentMenu.vue';
import { offerToDevice, openInWay, withOpenIn } from './openIn.js';
import NoticeToast from './NoticeToast.vue';
import ModalDialog from './ModalDialog.vue';
import AwaySignIn from './AwaySignIn.vue';
import { usePeopleSignedIn } from './peopleSignedIn.js';
import IdentityLineAsk from './IdentityLineAsk.vue';
import type SettingsWindowView from './SettingsWindow.vue';
import { later } from './later.js';
import { useKeptPage } from './keptPage.js';
import { tellStart } from './startMarks.js';
// Settings on their own, the first time the welcome: with the page, the first thing it may show.
import SettingsDialog from './SettingsDialog.vue';
import { connectionInfo, navigationEvents, Prefetcher, waitingWords } from './navigation.js';
import { makeNavApp } from './navApp.js';
import { healthOf, troubleOf } from './syncTrouble.js';
import type { MatchTarget } from './docActions.js';
import { useFeatureHost } from './featureHost.js';
import { makeFeatureApp } from './featureApp.js';
import { exceptionKey, withException, withoutExceptions } from './features.js';
import { contributedTo, providersFor } from './pointsInUse.js';
import { CORE_COMPONENT_NEWER, CORE_RECOVERY, CORE_SERVER_NEWER, coreOwn, notKeptEntry, updateEntry, useOwnNotifications } from './ownNotifications.js';
import type { SurfacePanel } from './surfaces.js';
import { useDeviceFeatures } from './featureScopes.js';
import { featureWindow } from './featureWindow.js';
import { chooseImages } from './chooseImages.js';
import { normalKeys } from './commands.js';
import { usePageKeys } from './pageKeys.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import FeaturePanel from './FeaturePanel.vue';
import PaneDivider from './PaneDivider.vue';
import PaneGroup from './PaneGroup.vue';
import { makePaneApp } from './paneApp.js';
import { usePaneViews } from './paneViews.js';
import WidthDivider from './WidthDivider.vue';
import WaitingMark from './WaitingMark.vue';
import WindowRow from './WindowRow.vue';
import { useWindowRow } from './windowRow.js';
import { initialOf, inkOn } from './monogram.js';
import * as L from './layout.js';
import { waysToOpen } from './waysToOpen.js';
import { useWritingAhead } from './writingAhead.js';
import { sheetSwipe } from './sheetSwipe.js';
import { useHostLooks } from './hostLooks.js';
import { keepFirstWords } from './firstWords.js';
import { onThemeChosen, refreshOwnThemes, setThemeKeeper } from './theme.js';

// The windows and dialogs shown only when asked for (0910): each loaded when first shown, not with the page, so the
// files and the open document are drawn sooner.
const HelpSheet = later(() => import('./HelpSheet.vue'));
const ReleaseNotesDialog = later(() => import('./ReleaseNotesDialog.vue'));
const SendReportDialog = later(() => import('./SendReportDialog.vue'));
const NotKeptDialog = later(() => import('./NotKeptDialog.vue'));
const OpenInDialog = later(() => import('./OpenInDialog.vue'));
const PermissionsDialog = later(() => import('./PermissionsDialog.vue'));
const AddWorkspaceDialog = later(() => import('./AddWorkspaceDialog.vue'));
const FolderPicker = later(() => import('./FolderPicker.vue'));
const SettingsWindow = later(() => import('./SettingsWindow.vue'));
const InviteDialog = later(() => import('./InviteDialog.vue'));
const ClaimOwnershipDialog = later(() => import('./ClaimOwnershipDialog.vue'));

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
const settings = shallowRef<Settings>(loadSettings(props.overrides, props.defaults));
/** Your settings as this browser keeps them, each a row of one table (1000 S8, yourSettings.ts); changed, sent with `you`. */
const yours = makeYourSettings({ settings, changed: (some) => you.change(some) });
provide(YOUR_SETTINGS, yours);
const { editorsOff, editingIn, personFeatures, personFeaturesIn } = yours.value;
// The formats: the app's own and components' (0196, step 7), those the host has on, which open as source for
// this person, and a file's type by them (formats.ts).
const { service: formatsService, componentFormats, allEditors, allViews, registry, shownTypes, hostRegistry, editingHere, setEditingHere, opensAsSource, typeAt, mismatchAt } = useFormats({
  types: () => props.types,
  formats: () => props.formats,
  workspace: () => workspace.value,
  fileAt: (p) => fileAt(p),
  isDraft: (p) => drafts.value.has(p),
  // The open workspace, as your exceptions to how documents open name it (0662).
  workspaceKey: () => openWorkspaceKey(),
  yours,
  // The contributions to a format's own points (0906), as the feature host gathers them: asked once it is there.
  contributions: (point) => fh.formatContributions(point),
});

const editingSettings = ref(!isComplete(settings.value));
/** Your name as the author of the files you export (0458): the renders' setting, carried among your settings (`you`). */
const nameInFiles = useNameInFiles({ name: () => settings.value.name, yours });
/** A server a sign-in link names while the welcome is shown (0642, 0643): its sign-in opened there. */
const welcomeServer = shallowRef<string | null>(null);
// What went wrong last, and a note (notices.ts).
const { error, notice, fail, notify } = useNotices();

/** This window opened for one thing (1016), where what it was told is something a tab can show. */
const ownWindow = ((o) => (o && L.isTarget(o.shows) ? { ...o, shows: L.targetOf(o.shows) } : null))(props.shell.opens);
// The host's workspaces, and the one open (see workspaces.ts).
const { hubApi, workspaces: hub, canAdd, canOpenFolder, canChangeSettings, ownerOff, folder: workspacesFolder, newer: hubNewer, hasTrash, joining: joiningAgain, known: hubKnown, chosen, ready, api, scope, load: loadHub, whileUnderWay } = useWorkspaces({
  settings,
  active: () => !editingSettings.value,
  preferred: () => props.shell.opens?.workspace ?? props.shell.workspace,
  remember: !ownWindow,
  onError: (message) => (error.value = message),
  say: (text) => notify(text),
});
// The device's notifications (1113, 1114): the hub's list, asked again as a workspace's feed says it changed.
const notifications = useNotificationList({ hub: () => hubApi.value, host: () => (ready.value ? api.value : null) });
// How the page's start went, told to the workspace's host once (0981), once all its first screen asked is answered (0986).
const startQueries = useQueryClient();
const startAsking = () => startQueries.isFetching() + startQueries.isMutating();
tellStart(() => (ready.value ? api.value : null), startAsking);
/** Every workspace here cannot be opened (0644): each said with why, in place of a list that would seem empty. */
const noneOpens = computed(() => !!hub.value?.length && hub.value.every((w) => !!w.error));
// The other workspaces open, as Move to… offers them (0393) and a link may import from them (0415), and how an import
// stands against its source: asked of the hub (elsewhere.ts, 0629).
const { moveElsewhere, importElsewhere, imports: importsElsewhere } = useElsewhere({
  hubApi: () => hubApi.value,
  workspaces: () => hub.value,
  arranged: () => arranged.value,
  chosen: () => chosen.value,
  person: () => person(),
});
// The servers this person runs (0995): whether a server on an older Kuraa is theirs to update, as the light says it.
// Asked again as a workspace is chosen, so one paired or left meanwhile is counted.
watch([hubApi, chosen], () => void loadServersYouRun(hubApi.value), { immediate: true });
// What the device may spend now (0389): from what its system says and this device's choices, kept by its hub. The
// page's own pacing reads it, features through ctx.budget(), Settings › This computer changes the choices.
const deviceBudget = useDeviceBudget({ platform: () => props.shell.platform ?? NO_PLATFORM, hub: () => hubApi.value, owner: () => canChangeSettings.value });
onBeforeUnmount(deviceBudget.stop);
provide(BUDGET, deviceBudget);
const savingBattery = () => deviceBudget.budget().battery === 'save';

// The open workspace: what the host says of it, its files, and the file open.
const workspace = shallowRef<WorkspaceInfo | null>(null);
// How the open workspace names its documents (0878, a parameter of the workspace's): said on the page's root where
// not by title, for what is drawn otherwise there (a document named by its file has no title line, 0877).
watch(() => workspace.value?.parameters?.naming ?? 'title', (naming) => {
  if (typeof document === 'undefined') return;
  if (naming === 'title') document.documentElement.removeAttribute('data-workspace-naming');
  else document.documentElement.setAttribute('data-workspace-naming', naming);
}, { immediate: true });
const files = shallowRef<TreeFile[]>([]);
/** The same, by path: every lookup of a file by its path (0613 2H: components ask per row). */
const fileByPath = computed(() => byPath(files.value));
/** Folders with permissions of their own, for the file list to mark (0069). */
const folderMarks = shallowRef<{ path: string; readers?: string; writers?: string }[]>([]);
/** Folders' orders, as people arranged them (0093), by folder ('' the top). */
const orders = shallowRef<Record<string, string[]>>({});
/** Folders' own icons (1131), by folder. */
const folderIcons = shallowRef<Record<string, string>>({});
/** Features said their marks on files changed (0093): asked again. */
const marksAsked = ref(0);
const historyKey = ref(0);

// The main area's panes (0178): groups of tabs in a tree of splits, each group's own beside its tabs; the active
// group's tab shown is what is open (panes.ts).
// The rooms are made further down (they need the panes' paths), and given to the window's shared state as they are
// (`rooms`): until then a pane has no standing, and the panes' status is read again once they are there.
const roomsGiven = shallowRef<Rooms>();
const { layout, lookups: paneLookups, tabOf, pathOf, path, status, viewing, sourceIn, showSource } = usePanes({
  standing: (group) => roomsGiven.value?.standing(group) ?? null,
  opensAsSource: (p) => ((t) => !!t && opensAsSource(t.id))(typeAt(p)),
});
// Each pane's document, drawn by the surface that opens it (0423 §3, 0434 §5: `shell.document-surface`; Kuraa's own
// editor a component's contribution, 0423 step 4), given its tab's frame and giving the shell back the document once it
// is open; what the core asks of a document before it is open, held for it (documentTabs.ts).
const docs = useDocumentTabs({
  layout,
  sourceIn: (group) => sourceIn(group) && !pictureOf(pathOf(group)),
  formatBar: () => formatBar.shown.value,
  known: () => fh.known.value,
  isDraft: (p) => drafts.value.has(p),
  placeOf: (tab, p, active) => placeOf(tab, p, active),
  keepPlace: (tab, p, place) => keepDocumentPlace(tab, p, place),
  setLiveTitle: (p, t) => setLiveTitle(p, t),
  setLiveIcon: (p, i) => setLiveIcon(p, i),
  setLiveConflicts: (p, n) => setLiveConflicts(p, n),
  surfaces: () => fh.documentTabs.value,
  scope: () => scope.value,
});
/**
 * The document worked in, as its surface gave it, once it is open: the active pane's, or where that shows a folder as
 * one text, the one the cursor is in (1155).
 */
const activeDoc = computed(() => docs.of(layout.value.active) ?? folderDocument());
/** Its path and its type, as the menus and the panels about it have them. */
const workedPath = computed(() => path.value ?? folderDocument()?.path ?? null);
const workedType = computed(() => (path.value ? type.value : folderDocument()?.type));
/** Its view, while it is open and ready: followed as it is opened again. */
const activeView = computed(() => docs.view(layout.value.active));
// What panels and Settings are given of the open document, made once: read where they are used, so the window is not
// drawn again at each keystroke (0831 R5), nor the panels given a new function each time it is.
const activeTick = () => docs.tick(layout.value.active) + folderTick.value;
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
const openInFor = ref<{ path: string; copy?: string } | null>(null);
/** How this device hands a file to another app, if it can (openIn.ts). */
const openInWayOf = (p: string) => openInWay(p, !!workspace.value?.opensFiles, props.shell.platform ?? NO_PLATFORM);
/** For the open file's ⋯ menu; a draft, not yet a file, is not offered (below). */
const openInHow = computed(() => (workedPath.value ? openInWayOf(workedPath.value) : null));
/** Open in…: Kuraa's list of this computer's apps, else the device's own sheet. */
async function openInApp(p: string) {
  const way = openInWayOf(p);
  if (way === 'apps') openInFor.value = { path: p };
  else if (way) await offerToDevice(api.value, p, props.shell.platform ?? NO_PLATFORM, way).catch((e: unknown) => notify(S.openIn.failed(e instanceof Error ? e.message : String(e)), 'warn'));
}
/** The device's services, as components have them: a file of theirs offered to this computer's apps too (1152: a library's PDF). */
const platformForParts = withOpenIn(() => props.shell.platform ?? NO_PLATFORM, () => !!workspace.value?.opensFiles, async ({ name, data }) => {
  openInFor.value = { path: name, copy: await api.value.copyToOpen(name, data as Blob) };
});
const helpOpen = ref(false);
/** The shortcuts sheet opened to change them (0526: Go to file's Change shortcuts…). */
const helpChanging = ref(false);
// Your shortcuts (0526): the one keyboard map's keys as you changed them, a setting of yours that follows you; the
// app's written into APP_KEYS, the components' commands claiming theirs (featureHost.ts), the editors' changed at the
// page's edge (shortcuts.ts).
const shortcuts = useShortcuts({ inBrowser: !!props.shell.unsent, yours });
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
/** Send a report… open (0936), from the Help menu. */
const reporting = ref(false);
/** An update waiting (0514): ready, or held (0293), its notice kept to say again from the window's row. */
const updateWaiting = ref<UpdateWaiting | null>(null);
/** Goes up when the host says a tool changed (downloaded, removed): Settings › Components and the preview ask again. */
const toolsKey = ref(0);
/** Add a workspace… open; or opened to join one again (0730: from its People, where this device was removed). */
const addingWorkspace = ref<boolean | { id: string; name: string }>(false);
const namingWorkspace = shallowRef<{ name: string; done: (made: HubWorkspace | null) => void } | null>(null);
/** Inviting people: whether the workspace already syncs with devices. */
const inviting = shallowRef<{ syncing: boolean } | null>(null);
/** Claim ownership… open on a workspace of the hub's (0753): a copy Open a folder… opened to claim. */
const claiming = shallowRef<{ id: string; name: string } | null>(null);

// Features (0082, 0091): how each the host has stands for the open workspace,
// which this person hid, the client halves in use with what each is given, their
// panels, menu items, help, layouts and views: the features' runtime (featureHost.ts).
// Here they are only placed.
const person = () => ({ name: settings.value.name, email: settings.value.email, color: settings.value.color });
// Files made, moved and deleted credited to this person (0902), as every other change made here is: not to git's author.
creditChangesTo(person);
// The window's shared state (0635: shellState.ts), provided here at the root: what composables took one option line
// each, and what later ones give (the file list asked again, a file opened, drafts, renames, the tabs following one).
// New composables take it; older ones are switched over as a series (0635, 0831 R9).
// The keys the page hears, in one place (pageKeys.ts); the editors', as you changed them (0526), at the page's edge.
const pageKeys = usePageKeys();
shortcuts.register(pageKeys, () => allEditors.value);
const shellState = provideShellState(makeShellState({
  hubApi,
  hub,
  api,
  ready,
  chosen,
  editingSettings,
  scope,
  workspace,
  files,
  fileByPath,
  layout,
  path,
  panes: paneLookups,
  rooms: roomsGiven,
  settings,
  error,
  notice,
  fail,
  notify,
  person,
  savingBattery,
  keys: pageKeys,
}));
// Who you are as the page starts (whoYouAre.ts): known from the hub where this browser kept no name (0402), a name it
// kept alone held back (0637), your identity made (0038), signing in again (0402), your recovery key's sign (0949).
const { askingWho, awayName, useSettings } = useWhoYouAre({
  settings,
  given: { overrides: props.overrides, defaults: props.defaults },
  hubKnown,
  changed: (who) => you.change(who),
});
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
const deviceFeatures = useDeviceFeatures({ owner: () => canChangeSettings.value });
onBeforeUnmount(deviceFeatures.stop);
const queries = useQueryClient();
/** What the server keeping your identity sets for you (0699), as your settings come with it: taken from `you`, below. */
const serverSets = shallowRef<{ name: string; components: Record<string, ComponentSet> } | undefined>(undefined);
// What the features' runtime is given of the app (featureApp.ts): what is made further down, as functions.
const fh = useFeatureHost(makeFeatureApp(shellState, {
  queries,
  serverSets: () => serverSets.value,
  clients: () => props.features,
  manifests: () => props.manifests ?? [],
  device: deviceFeatures,
  // The open workspace, as your exceptions to a feature's default name it (0657).
  workspaceKey: () => openWorkspaceKey(),
  yours,
  budget: deviceBudget,
  you: () => you,
  nameInFiles,
  person,
  window: windowPrimitives,
  openAtText: (p, at, how) => openAtText(p, at, how),
  commandList: () => commandList(),
  commandListeners,
  openMatch: (p, target) => void openMatch(p, target),
  // The files as the file tree has them, for every component (0157).
  files: () => shownFiles.value,
  onFilesChange: (fn) => navEvents.files.add(fn),
  // The files opened lately here (0955), for Go to file to list first: the one shown now, and those gone, left out.
  recentFiles: () => recent.listed(recentKey(), path.value, (p) => fileByPath.value.has(p)),
  // A file a link names not yours to read (0960), for links to show so.
  notYours: (p) => notYours.known(p),
  mayMakeIn: (folder) => mayMake.mayMakeIn(folder),
  // The device's other workspaces, open, as a link may import a document of theirs (0415).
  elsewhere: () => importElsewhere.value,
  filesApi: () => filesApi.value,
  showFolder: (folder, view, how) => showFolder(folder, view, how?.in),
  showFiles: (paths, view, how) => showFiles(paths, view, how?.in),
  showPage: (feature, page, arg, o) => showPage(feature, page, arg, o),
  mainPage: () => mainPage.value,
  settingsOpen: () => settingsOpen.value,
  closeSettings: () => closeSettings(),
  openSettings: (place) => openSettingsAt(place),
  mayMakeWorkspace: () => canAdd.value,
  newWorkspace: (name) => newWorkspace(name),
  waysToOpen: () => waysToOpen(room()),
  openWhenMade: (title, made, o) => openWhenMade(title, made, o),
  nav: () => navApp,
  // A file shown by its format inside a component's element (0417 §3: `shown.view`).
  shownView: () => shownView,
  // The system's voices, for reading aloud (0254): the desktop app's.
  platform: platformForParts,
  // How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state`).
  syncState: () => syncState,
  // The device's notifications (1114 §2: `kuraa.page.notifications`).
  notifications: () => notificationsService,
  // Documents' rooms (0423 §4: `kuraa.rooms`): held by the pane whose document tab one is opened for (0423 step 4:
  // `tab`), else by no pane.
  rooms: () => roomsService,
  // What formats do in an editor and the blocks drawn in it (0423 step 2: `kuraa.formats`, `kuraa.blocks`), the core's.
  formatsService: () => formatsService,
  blocksService: () => blocks,
  // A link followed as ⌘-click does: a component's kind, a web address, a file (openLink, below).
  followLink: (href, from) => openLink(href, from),
  type: () => type.value,
  viewing: () => viewing.value,
  document: () => activeDoc.value,
  folderEditor: () => folderEditor(),
  folderDocument: () => folderDocument(),
  shownAt: (p) => shownAt(p),
  historyKey,
  marksAsked,
  folderIcons: () => folderIcons.value,
  docMenu,
  navHidden: () => navHidden.value,
  setNavHidden: (hidden) => setNavHidden(hidden),
  // The app's keys, and those the editor modules list, are never a feature's (0091): whoever has them (pageKeys.ts).
  takenKeys: () => pageKeys.taken.value,
  shortcutOf: (slot, initial) => shortcuts.keysOf(slot, initial),
  shownKeys,
  formats: componentFormats,
  // Shared through a server, where pages can be published (0268: the Publish dialog @kuraa-writer/publish's, 0328).
  shared: () => sharedWithDevices.value,
  registry: () => registry.value,
  hostRegistry: () => hostRegistry.value,
}));
// The page's menus drawn another way, where a feature in use draws them (0369, step 4: the System pop-up menus).
provide(MENU_DRAWER, (menu, settled) => fh.drawMenu(menu, settled));
// Moments a person may feel (0369, step 4: haptics), the core's own: a menu a long press opened (a right-click is felt
// already); a warning or an error just after the person did something (the page's transient activation), so that one
// said on its own (the connection lost) is not felt.
const actedJustNow = () => (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive === true;
watch(error, (e) => void (e && actedJustNow() && fh.moment('refused')));
watch(notice, (n) => void (n?.kind === 'warn' && actedJustNow() && fh.moment('refused')));
const longPressMenu = () => fh.moment('menu');
document.addEventListener(LONG_PRESS_MENU, longPressMenu);
onBeforeUnmount(() => document.removeEventListener(LONG_PRESS_MENU, longPressMenu));
// Theme editors (0212): a part of You, a provider's (0417 §7; 0434 §5: `shell.theme-editor`), from the features in use. The theme
// editor is a person's feature (0417 §10), so in use wherever it is on for you, with a workspace open or none.
const themeEditors = computed(() => providersFor(fh.features.value, 'themeEditor').map(({ active, given }) => ({ id: active.feature.id, panel: given })));
// The parts in use that draw the list of the device's notifications (1114 §2: `shell.notifications`); the first does.
// Here, before the commands, which say whether there is a list to open.
const notificationLists = computed(() => contributedTo(fh.features.value, SHELL_NOTIFICATIONS));
const features = fh.features;
const sidePanel = fh.sidePanel;
const inspectorPanel = fh.inspectorPanel;

// The page alone (0120): asked by a component (composition mode); left by Escape, by leaving full screen, or when there
// is nothing to write in (pageAlone.ts).
const { pageAlone } = usePageAlone({
  pageAlone: fh.pageAlone,
  setPageAlone: (on) => fh.setPageAlone(on),
  view: () => activeDoc.value?.view(),
  focus: () => activeDoc.value?.focus(),
  shown: () => (!!path.value && !!type.value) || !!folderEditor(),
});

// Navigation's column, put away (0168), and it, the inspector's and a side peek as wide as dragged (0186) (navColumn.ts).
const { navHidden, setNavHidden, compact, navWidth, inspectorWidth, peekWidth, widthStyle } = useNavColumn({
  own: !!ownWindow,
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
const oneAtATime = useNarrow(ONE_PANE_QUERY);
/** What decides the ways a document can be opened (1016, waysToOpen.ts): this window's width, and what the shell can do. */
const room = () => ({ phone: compact.value, onePane: oneAtATime.value, windows: !!props.shell.openWindow });
const workspaceTitle = computed(() => (ready.value ? workspace.value?.name || hub.value?.find((w) => w.id === chosen.value)?.name || (hub.value ? S.app.workspace : S.app.files) : S.app.workspaces));
// The light beside the workspace's name: how it syncs (0662), and its warning, read from how it syncs as a fact (0417 §6: `kuraa.sync-state`).
// The same as before kept, where the standing changed but not what is said of it (edits on their way, at each
// keystroke): navigation is told only of a change (0831 R5).
const connection = computed<ConnectionInfo>((was) => {
  // A copy still waiting for its history (0846): said under the workspace's name until it has come.
  const shown = ready.value ? hub.value?.find((w) => w.id === chosen.value) : undefined;
  const waiting = shown?.awaiting ? waitingWords(shown.waits) : undefined;
  const now = connectionInfo(status.value, !!path.value && !!type.value, link.value && { ...link.value, trouble: troubleOf(syncState.now()), health: healthOf(syncState.now()) }, waiting);
  return was && JSON.stringify(was) === JSON.stringify(now) ? was : now;
});
// What navigation is given of the app (navApp.ts).
const navApp = makeNavApp(shellState, {
  fh,
  events: navEvents,
  title: () => workspaceTitle.value,
  connection: () => connection.value,
  workspaceMenu: (at, more, o) => openWorkspaceMenu(at, more, o),
  settings: () => openSettings(),
  syncTrouble: () => showTrouble(),
  newDocument: () => newDocument(),
  newDocumentIn: () => newDocumentFolder.value,
  mayMakeHere: () => mayMake.here.value,
  blank: () => blankPage(),
  navHidden: () => navHidden.value,
  setNavHidden: (hidden) => setNavHidden(hidden),
  drawer: () => navDrawer.value,
  windowButtons: () => navWindowButtons.value,
  treeFiles: () => treeFiles.value,
  folders: () => folderMarks.value,
  orders: () => orders.value,
  openConflicts: (p) => showConflicts(p),
  shownAt: (p) => shownAt(p),
  prefetcher,
  savingData: () => deviceBudget.budget().data === 'save',
  addFiles: (folder, dropped, paths, emptyFolders) => addFiles(folder, dropped, paths, emptyFolders),
  icon: (f) => (f.type ? (hostRegistry.value.get(f.type) ?? shownTypes.value.find((t) => t.id === f.type))?.icon?.(f.path) : undefined),
  showFolder: (folder, key, how) => showFolder(folder, key, how),
  showFiles: (paths, key, how) => showFiles(paths, key, how),
  shownFolderView: () => shownFolderView.value,
});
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
  enabled: () => navDrawer.value && !pageAlone.value,
  open: () => !navHidden.value,
  setOpen: (open) => setNavHidden(!open),
  settled: (open) => void (open && drawerOpened()),
  drawer: () => document.querySelector<HTMLElement>('.panes.nav-drawer > .layout-area > *'),
  scrim: () => document.querySelector<HTMLElement>('.nav-scrim'),
  page: () => document.querySelectorAll<HTMLElement>('.panes.nav-drawer > :is(.pane-centre, .pane-right, .nav-show, .nav-scrim)'),
});
onBeforeUnmount(stopDrawerSwipe);
/**
 * The drawer opened by the person, by its button or a swipe settling open: felt as a menu opening is (0369's haptics),
 * as a phone's own apps do (asked by the tester). Not as it opens on its own (a search asked for, nothing open).
 */
function drawerOpened() {
  if (navDrawer.value) fh.moment('menu');
}
/**
 * At a phone's width (0994): the button that opens the drawer at the page's top left, mirroring ⋯ at its
 * top right, where the keyboard, the formatting bar, a sheet and a player read aloud never reach it; the active pane's
 * top band moved over clear of it; and a grip at the left edge, where the drawer is swiped out from. Not while the page
 * is alone (0120), where the button is not drawn. The button and the band stay as they are while the drawer is open (1037):
 * the page goes aside as it is, nothing in it moved.
 */
const navCorner = computed(() => navDrawer.value && !pageAlone.value);


/** Open a file at a range of its text (a feature asked). */
async function openAtText(p: string, at?: { from: number; to: number }, how?: OpenIn) {
  // A file the list does not have yet (just made by a feature: an import, 0116): the list as the host has it, first;
  // opened only in the workspace it was asked in, still open once the list is there (1000 C1).
  const here = scope.value;
  if (!fileByPath.value.has(p)) await refreshTree();
  if (!here.isOpen()) return;
  if (p !== path.value || (how && how !== 'here')) select(p, { in: how });
  else view(null);
  // Shown once it is open (held by the shell until then); in a file shown as it is (0511: a PDF), once its view offers
  // its places.
  if (at && !typeAt(p) && shownAt(p)) revealMatch(p, at);
  else if (at) revealText(p, { kind: 'range', from: at.from, to: at.to });
}
/**
 * Items features add to the open document's ⋯ menu, each given the document as its surface gave it (0094, 0423 §3); to a
 * file's shown as it is, by what each does in it (1147).
 */
const featureMenu = () => {
  if (workedPath.value && workedType.value) return fh.documentMenu(workedPath.value, workedType.value, showSource.value, activeDoc.value);
  if (!path.value) return { panels: [], groups: [] };
  const own = fh.shownFileMenu(path.value);
  return { panels: own.panels, groups: [...fh.shownMenu(path.value).map((m) => fh.menuLines(m.feature, m.entries)), ...own.groups] };
};
/** Lines features add to the ⋯ menu's foot (0094: the word count). */
const featureFooter = () => (workedPath.value && workedType.value ? fh.documentFooter(workedPath.value, workedType.value, showSource.value, activeDoc.value) : []);
/** The ⋯ button opens its menu, and closes it when open. */
function openDocMenu(e: MouseEvent) {
  docMenu.value = docMenu.value ? null : { anchor: e.currentTarget as HTMLElement };
}

/** Open a file at a search match: a file shown as it is (0213: a PDF), once its view offers its places. */
async function openMatch(p: string, target: MatchTarget) {
  if (p !== path.value) select(p);
  else view(null);
  if (!typeAt(p) && shownAt(p)) {
    revealMatch(p, target);
    return;
  }
  revealText(p, { kind: 'match', match: target });
}


// Who may change each pane's file, its link outside the workspace, whether the workspace syncs with other devices:
// whether a pane's document is shown or edited (paneAccess.ts).
const { sharedWithDevices, sharedKnown, youOwn, youAdmin, sealed, privateSealed, checkShared, loadAllAccess, linkOf, accessOf, linkAct, readOnlyIn, readOnly } = usePaneAccess({
  historyKey,
  madeHere: (p) => madeHere.value.has(p),
  // Imports from other workspaces (0415, step 2): asked of the hub, which may hold the workspace one is from.
  imports: importsElsewhere,
});

// What can be done to files (0087): the core's, whatever shows them; their dialogs drawn by FileActions.vue (fileOps.ts).
/** The folder a Paste in its menu is for (1154). */
const pasteInto = pastingInto(window);
const fileOps = useFileOps({
  api: () => filesApi.value,
  files: () => shownFiles.value,
  listed: () => listed.value,
  fileOf: (p) => shownFileAt(p),
  shown: () => shownPaths.value,
  registry: () => hostRegistry.value,
  shared: () => sharedWithDevices.value,
  youOwn: () => youOwn.value,
  youAdmin: () => youAdmin.value,
  sealed: () => sealed.value,
  privateSealed: () => privateSealed.value,
  featureItems: (p, together) => fh.fileMenu(p, together),
  ofKind: (folder) => fh.ofKind(folder),
  newItems: () => viewItems(),
  orders: () => orders.value,
  folderText: (folder, names) => fh.folderText(folder, names),
  newExtension: (folder) => fh.newExtension(folder),
  ways: () => waysToOpen(room()),
  reveals: () => !!workspace.value?.opensFiles,
  // The desktop app alone: the system draws the menu, and its Paste brings files (1154).
  pasting: () => (workspace.value?.opensFiles && fh.systemMenus() ? pasteInto.opened : null),
  isWhole: (folder) => fh.fileMarks(`${folder}/`).some((m) => m.whole),
  openIn: { offers: (p) => !!openInWayOf(p), open: (p) => void openInApp(p) },
  mayMakeIn: (folder) => mayMake.mayMakeIn(folder),
  waiting: () => historyAwaited.value,
  workspaceName: () => workspace.value?.name ?? S.app.files,
  naming: () => workspace.value?.parameters?.naming ?? 'title',
  elsewhere: () => moveElsewhere.value,
  chosen: () => shownFolderView.value?.paths ?? null,
  documentSettings: (p) => openDocumentSettings(p),
  created: (p) => created(p),
  draft: (p) => openDraftIn(p),
  permissions: (p) => openPermissions(p),
  addFiles: (folder) => pickFiles(folder),
  reveal: (p, from) => navEvents.reveal.tell(p, from),
});
/** A file shown at its first conflict once open (its count in the file list was clicked). */
function showConflicts(next: string) {
  select(next);
  view(null);
  revealText(next, { kind: 'conflict' });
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

// The open workspace left as another is chosen, by whatever chose it (its scope let go of, 1000 R6, A14): what its host
// said of it and its files forgotten until the next one's are read; its panes kept for it (tabPlaces.ts). Never before
// the next is chosen: one not chosen after all leaves the one open as it was.
watch(scope, () => {
  workspace.value = null;
  files.value = [];
});

// What is done to the host's workspaces: switched to, a folder opened as one, added, taken off the list, moved out of
// a cloud service's folder (0103), renamed (0061), people invited (workspaceActions.ts).
const { invite, switchWorkspace, takeBackWorkspace, pickingFolder, openFolder, workspaceAdded, newWorkspace, openYours, copyYours, copyAsked, removeWorkspace, deleteWorkspace, duplicateWorkspace, renameWorkspace } = useWorkspaceActions({
  hub,
  chosen,
  canAdd,
  canOpenFolder,
  ownerOff,
  workspacesFolder,
  hasTrash,
  loadHub,
  whileUnderWay,
  shell: () => props.shell,
  // What you were reading from one of yours, taken into the next workspace's panes where asked (0605).
  carryYours: () => carryInto(fromYours),
  addingWorkspace,
  namingWorkspace,
  closeSettings: async () => !settingsOpen.value || !settingsWindow.value || settingsWindow.value.close(),
  inviting,
  claiming,
  historyKey,
});
// Yours asked for here before the page was closed, and not here yet (1140): copied now.
watch(hubKnown, (known) => {
  if (known && canAdd.value) void copyAsked();
}, { immediate: true });

// A workspace and a document opened from outside the page (0391: a notification clicked, a link from another app), a
// file's row dragged out of it (0469), and a link to the open document copied (0502) (externalOpen.ts).
const { openIn: openInWorkspace, copyLink } = useExternalOpen({
  platform: () => props.shell.platform,
  switchWorkspace: (id) => switchWorkspace(id),
  openAtText: (p) => openAtText(p),
  registry: () => registry.value,
  fh,
  // A server's sign-in link (0642, 0643), while the welcome is shown: its sign-in opened there.
  openSettingsAt: (place) => {
    if (editingSettings.value && place.section === 'you' && place.open === 'sign-in' && place.server) welcomeServer.value = place.server;
    else openSettingsAt(place);
  },
  document: () => activeDoc.value,
  fileName: () => fileName.value,
});

// The Settings window (0060, 0064): opened at what is asked for, else at You (0483; settingsWindow.ts).
const { settingsOpen, settingsSection, settingsAt, settingsYouAt, settingsAsked, openSettings, openSettingsAt, openYourServer, openAddedComponent, hostSettingsSaved } = useSettingsWindow({ docMenu });


/**
 * The open document's header, for Document settings to edit, whether or not its format's editing is on: the form is the
 * core's, of the type's fields and in its words (1008); the editor gives it the header, through its view (docHeader.ts),
 * where its header is a block.
 */
const header = computed(() => {
  const t = type.value;
  return t?.header?.block && activeView.value ? { type: t, version: docVersion.value, hidden: fh.ownHeaderFields() } : null;
});
/** The sheet's lines: the editor modules', and those of the features in use (0082). */
const helpEditors = computed(() => ({ ...allEditors.value, ...fh.help.value }));
/**
 * How a format's documents open, as formatted text (`on`) or in the Source view (1019): your default, chosen in
 * Settings › Editor (1009; kept with your settings). One chosen there is that everywhere (0662): its exceptions, for a
 * workspace or this device, given up.
 */
function setEditing(id: string, on: boolean) {
  const was = editingIn.value;
  const exceptions = withoutExceptions(was, id);
  setEditingOnDevice(id, null);
  const others = editorsOff.value.filter((x) => x !== id);
  yours.set({ editorsOff: on ? others : [...others, id], ...(exceptions !== was ? { editingIn: exceptions } : {}) });
}
/** How a format's documents open, set otherwise for one workspace (0662), or (null) as your default there. */
function setEditingInWorkspace(workspace: string, id: string, on: boolean | null) {
  yours.set({ editingIn: withException(editingIn.value, workspace, id, on) });
}
/** How a format's documents open, set otherwise on this device (0662), or (null) as elsewhere: this device's alone. */
function setEditingOnDevice(id: string, on: boolean | null) {
  if (on === null && !(id in editingHere.value)) return;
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
// which follow it: the first ⌘1, the second ⌘2, to the ninth (0532); and those hidden from the menu (0880), a setting too.
const workspaceKeys = useWorkspaceKeys({
  // A browser's tabs have ⌘1–⌘9: a page that guards its tab is in one (the desktop apps take no guard).
  inBrowser: !!props.shell.unsent,
  settingsOpen: () => settingsOpen.value,
  open: (id) => void openWorkspace(id),
  yours,
});
/**
 * A workspace opened by its key (0532), Settings open or not: open, Settings stays open on it (0552), the open document's
 * header written first, as closing would.
 */
const settingsWindow = useTemplateRef<InstanceType<typeof SettingsWindowView>>('settingsWindow');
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
  // The hub's owner; or, signed in to a server, the person whose server device it is (0384), whose settings it keeps.
  owner: () => canChangeSettings.value || !!props.shell.signedIn || (hub.value ? false : null),
  refused: (why) => (notice.value = { kind: 'warn', text: S.settings.youNotKept(why) }),
  // As this page has each of them (yourSettings.ts).
  ...walked(yours.rows),
  // The open workspace, as a component's settings set otherwise there name it (0669).
  workspaceKey: () => openWorkspaceKey(),
});
/** The formatting bar over the text, on a computer (0396): the text editor's setting (formatBar.ts), for the menus. */
const formatBar = useFormatBar(you);
watch(() => you.setBy.value, (by) => (serverSets.value = by ? { name: by.server, components: by.sets.components } : undefined), { immediate: true });
// Your theme, and your own themes with their fonts, follow you where your settings do (0471, step 5): the theme chosen
// here sent as a setting of yours; your themes kept in your settings' store, this browser keeping a copy.
onThemeChosen((choice) => you.change({ theme: choice ?? { from: 'app' } }));
// Only read there (0582): your themes stay this browser's, as where your settings are not kept.
watch([() => you.kept.value && !you.readOnly.value, hubApi], ([kept, api]) => {
  void setThemeKeeper(kept && api ? { list: () => api.yourSettings.yourThemes(), save: (id, theme, fonts, draft, base) => api.yourSettings.saveYourTheme(id, theme, fonts, draft, base), remove: (id) => api.yourSettings.removeYourTheme(id), font: (id, file) => api.yourSettings.yourThemeFont(id, file) } : null);
}, { immediate: true });
/**
 * A feature for you switched on or off (0417 §10): kept with your settings, so it follows you where they do. Your default
 * switched, it is that everywhere (0657): its exceptions, for a workspace or this device, given up.
 */
function setPersonFeature(id: string, on: boolean) {
  const was = personFeaturesIn.value;
  const exceptions = withoutExceptions(was, id);
  if (id in fh.personHere.value) fh.setPersonHere(id, null);
  yours.set({ personFeatures: { ...personFeatures.value, [id]: on }, ...(exceptions !== was ? { personFeaturesIn: exceptions } : {}) });
}
/** A feature for you set otherwise for one workspace (0657), or (null) as your default there: kept with your settings. */
function setPersonFeatureIn(workspace: string, id: string, on: boolean | null) {
  yours.set({ personFeaturesIn: withException(personFeaturesIn.value, workspace, id, on) });
}
/** A feature for you set otherwise on this device (0657), or (null) as elsewhere: this device's alone. */
function setPersonFeatureHere(id: string, on: boolean | null) {
  fh.setPersonHere(id, on);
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
useAppKeys({
  shell: () => props.shell,
  helpOpen,
  settingsOpen,
  pageAlone,
  navigationDrawn: () => !!layoutMount.value,
  navHidden,
  setNavHidden,
  updateWaiting,
  showReleaseNotes: (releases) => (releaseNotes.value = releases),
  openSettings: () => openSettings(),
  // The servers you own among those an update is held for (0953): offered Update… in their view.
  ownedServers: async (keys) => ((await hubApi.value?.servers.yourServers().catch(() => null)) ?? []).filter((s) => keys.includes(s.key) && s.role === 'owner').map((s) => ({ key: s.key, name: s.name })),
  openYourServer,
  toggleHelp,
  newDocument: () => newDocument(),
  splitPane: (side) => splitPane(side),
  goTab: (dir, group) => goTab(dir, group),
  // Among the tabs and the panes by their keys (0993), in the app alone: a browser keeps them for its own tabs.
  tabKeys: !props.shell.unsent,
  stepTab: (step) => stepTab(step),
  showTabAt: (n) => showTabAt(n),
  stepPane: (step) => stepPane(step),
  goToPane: (side) => goToPane(side),
  movePane: (side) => movePane(side),
  moveTab: (step) => moveTab(step),
  commandKey: (e) => fh.commandKey(e),
  commandsTyped: () => fh.typedKeys.value,
});


// What the main area shows in a document's place: a folder in a component's view (0096), files chosen together
// (0150), a component's page (0179); the way back from a document in a set (0167) or in a document (0574) (folderViews.ts).
const { mainView, mainPage, showPage, pageMountOf, showFolder, folderTarget, showFiles, crumbsOf, followCrumb, shownFolderView, folderMountOf, folderEditor, folderDocument, folderTick } = useFolderViews({
  fh,
  openTarget: (target, o) => openTarget(target, o),
  openFolderTab: (target, how) => openFolderTab(target, how),
  navApp,
  navEvents,
  files: () => listed.value,
  nameOf: (p) => nameOf(p),
  fileAt: (p) => shownFileAt(p),
  folderText: (folder, names) => fh.folderText(folder, names),
  openFile: (p) => void openAtText(p),
});
// Another document open: its code session (`kuraa.code`, Running code's for it since 1000 M2) may be another. Here, as it asks at once
// for the document worked in, which may be one of a folder's shown as one text (1155).
watch(() => (workedPath.value && workedType.value && !viewing.value ? workedPath.value : null), () => fh.codeChanged());

// New files: a document at once with no file until something is written in it (0097), a blank one where nothing is
// open; files dropped or chosen, added as files of their own (0209, 0297) (newFiles.ts).
const { textFocus, madeHere, created, drafts, askedDrafts, openDraft, newDocumentFolder, newDocument, blankPage, addFiles, pickFiles } = useNewFiles({
  shell: props.shell,
  mainView,
  mainPage,
  shownFolder: () => shownFolderView.value?.folder,
  readOnly: () => readOnly.value,
  shownTypes: () => shownTypes.value,
  mayMakeIn: (folder) => mayMake.mayMakeIn(folder),
  reveal: (p) => navEvents.reveal.tell(p),
});
/** Whether you may make a file where ＋ makes one, and in any folder (0508: someone who only reads may not). */
// A copy still waiting for its history (0846): nothing made in it meanwhile (mayMake.ts).
const historyAwaited = computed(() => !!(ready.value && hub.value?.find((w) => w.id === chosen.value)?.awaiting));
const mayMake = useMayMake({ folder: newDocumentFolder, shared: computed(() => !sharedKnown.value || sharedWithDevices.value), historyKey, waiting: historyAwaited });
// Files and folders copied in the Finder and pasted outside text, a field or the file list (0481: pastedFiles.ts): added
// where ＋ makes a new document (0378), as dropped files are.
onBeforeUnmount(
  takePastedFiles(window, (items, into) => {
    if (!ready.value || editingSettings.value || !fileOps.live.value) return false;
    const folder = into ?? newDocumentFolder.value;
    void droppedTree(items).then(({ files: found, emptyFolders }) => {
      if (found.length || emptyFolders.length) void addFiles(folder, found.map((f) => f.file), found.map((f) => f.path), emptyFolders);
    });
    return true;
  }, pasteInto.take),
);
onBeforeUnmount(pasteInto.stop);
// A new document opened with the cursor at the start of its text (0303), once it is open: asked of the shell, which holds it.
watch(textFocus, (p) => {
  if (!p) return;
  revealText(p, { kind: 'start' });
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
const { refreshTree, shownDrawn } = useWorkspaceTree({
  folderMarks,
  orders,
  folderIcons,
  openPaths: () => openPaths(),
  shownAt: (p) => shownAt(p),
  shownMissing: (p) => void followMissing(p),
  // The drawer stays open as they go (0294): the host may say so only once it has been opened, over files listed as the
  // page last had them (1100).
  closingKept: () => {
    workspaceOpening = true;
  },
  loadFeatures: () => fh.load(),
  heardAgain: () => {
    if (!props.shell.managesHost) void newerPage(api.value.baseUrl).then((newer) => newer && (pageOld.value = true));
  },
  loadYou: () => {
    void refreshOwnThemes();
    return you.load();
  },
  featureMessage: (feature, message) => fh.messages.emit(feature, message, null),
  toolsChanged: () => void toolsKey.value++,
  notificationsChanged: () => void notifications.load(),
});

// How the workspaces sync: the open one's link and Sync now, the others' (0101), and the workspaces' menu
// (workspaceSync.ts).
// Several people signed in at once (0479, step 5): the window's colour band. Who is signed in, and signing in someone
// else, are in Settings › You and the app's People menu, not the header's.
const { several: severalSignedIn } = usePeopleSignedIn();
const { link, loadLink, syncState, hubItems, openWorkspaceMenu, showTrouble } = useWorkspaceSync({
  arranged,
  canAdd,
  joining: joiningAgain,
  workspaceTitle: () => workspaceTitle.value,
  keyOf: (w) => workspaceKeys.state.keyOf(w),
  shown: workspaceKeys.state.shown,
  coreMenu,
  switchWorkspace: (id, o) => switchWorkspace(id, o),
  addWorkspace: () => (addingWorkspace.value = true),
  openSettings: (place) => openSettingsAt(place),
});

// Files renamed or moved here or elsewhere, followed by their tabs; edits carried to a renamed file's editor (0136,
// 0178) (renames.ts).
const { followGone, followMissing, filesApi } = useRenames();

// Documents' rooms, the core's (0423 §4: `kuraa.rooms`): connected here, each one's standing kept for the shell, what
// the host says in them handled here, what was typed carried across a replaced room or a rename (rooms.ts). Each
// editor opens its room through the service, a pane's held by its group.
const rooms = useRooms({
  // A file's type as the whole list says it, not only the files it shows: a document's own files (0109) and the app's
  // (`.kuraa-notes.md`) open in an editor inside a component's view (the inspector's notes, 0210), held by no pane.
  typeOf: (p) => typeAt(p) ?? registry.value.get(fileByPath.value.get(p)?.type ?? ''),
  me: (feature) => features.value.find((f) => f.feature.id === feature)?.status.me ?? null,
  committed: () => void historyKey.value++,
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
});
/** The files shown in the panes now: each group's tab shown, where it is a file. */
const openPaths = () => Object.keys(layout.value.groups).map(pathOf).filter((p): p is string => !!p);
/** The same, followed: a new document is left once none shows it (fileOps.ts). */
const shownPaths = computed(openPaths);
const recent = new RecentFiles();
// Files links name that are not yours to read (0960: notYours.ts): the list's word, else the host's, asked once.
const notYours = notYoursOf({
  listed: (p) => fileByPath.value.get(p),
  ask: async (p) => !!(await api.value.access(p)).notYours,
  learned: () => navEvents.files.tell(),
});
watch(() => openWorkspaceKey(), () => notYours.reset());
/** Whose they are: the workspace open, by its own id; a page of one workspace (a host with no hub) has only its own. */
const recentKey = () => openWorkspaceKey() ?? 'this';
// Each file shown in the active pane, noted as opened lately in its workspace on this device (0955: recentFiles.ts).
watch(path, (p) => {
  if (p) recent.shown(recentKey(), p);
});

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
  if (target && fileByPath.value.has(target) && !notYours.known(target)) {
    select(target);
    // A place in a file shown as it is (1167: a PDF's page).
    const fragment = /#(.+)$/.exec(href)?.[1];
    if (fragment && shownAt(target)) revealMatch(target, { fragment });
  }
  // Shared with fewer people, not you (0960): said so, rather than not a file here; or on its way, while other devices'
  // work is still coming in (1156).
  else if (target) void Promise.all([notYours.check(target), api.value.arriving()]).then(([not, arriving]) => {
    if (arriving && !not) notice.value = { kind: 'info', text: S.editor.onItsWay(target.slice(target.lastIndexOf('/') + 1)), document: true };
    else notice.value = { kind: 'warn', text: not ? S.editor.notYours : S.editor.noLinkTarget(href), document: true };
  });
  else notice.value = { kind: 'warn', text: S.editor.noLinkTarget(href), document: true };
}

// The blocks drawn in documents (0423 step 2: `kuraa.blocks`): the renderers the client holds, a render's drawing kept at
// the open workspace's host.
const blocks = blocksService((d) => api.value.keepDrawing(d));
// What renderers need downloaded first (0475), from the open workspace's host, and where it serves their files.
onBeforeUnmount(installBlockDownloads({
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
const { tabPlace, keepPlace, keepDocumentPlace, placeOf, folderScrolled, carryInto, holdLayout, panesOf } = useTabPlaces({
  keepPlaces: () => docs.keepPlaces(),
  own: ownWindow,
  followed: () => (followedTo = shownNow()),
});
// At a phone's width (0294): the drawer goes once the active pane shows something else, but not for another workspace
// chosen in it, which stays open to go on in. What its panes show as it opens (as kept for it, tabs of files gone
// closed, a blank page where nothing is open) is not something opened from the drawer: until you next touch or type
// once its files are listed (the drawer opened sooner closed under the finger as a kept tab of a file gone went).
let workspaceOpening = false;
/** What the active pane shows since a rename its tabs followed, until it next shows something else. */
let followedTo: string | null = null;
function shownNow(): string {
  const t = tabOf(layout.value.active);
  return `${layout.value.active}|${t ? JSON.stringify(L.targetOf(t)) : ''}`;
}
const touched = () => {
  if (workspace.value) workspaceOpening = false;
};
for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, touched, true);
onBeforeUnmount(() => {
  for (const kind of ['pointerdown', 'keydown'] as const) window.removeEventListener(kind, touched, true);
});
watch(() => ({ of: panesOf.value, shown: shownNow() }), (now, was) => {
  // Nor the document shown under another name, renamed by anyone (1125): the drawer, opened to go elsewhere, stays.
  const followed = now.shown === followedTo;
  followedTo = null;
  if (now.of !== was.of) workspaceOpening = true;
  if (workspaceOpening || followed || now.shown === was.shown) return;
  // Nor is the blank page, whenever it comes: by itself, once the host has said you may make a file.
  const p = path.value;
  if (p && drafts.value.has(p) && !askedDrafts.value.has(p)) return;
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
keepFirstWords(props.shell);
// Another workspace (however it came to be shown): a dialog about the one before, its permissions or an invitation
// to it, goes, rather than act on this one.
watch(() => api.value.baseUrl, () => {
  permissionsFor.value = null;
  inviting.value = null;
});

// The files as the page lists them, the open documents' live titles and conflicts ahead of the host's; a file's name,
// and the window's title (listedFiles.ts).
const { liveTitles, setLiveTitle, setLiveIcon, setLiveConflicts, listed, shownFiles, shownFileAt, treeFiles, treeListed, fileAt, nameOf, fileName } = useListedFiles({
  shown: shownPaths,
  askedDrafts,
  draftType: (p) => hostRegistry.value.resolve(p)?.id ?? null,
  // A title typed (an icon, conflicts): navigation told of that file alone, not given the list again (0835).
  edited: (f) => navEvents.files.tell(f),
});
// The page kept for the next one to start from (1100, 1103): what its first screen asked, and the documents shown.
// After the files listed: what is shown is read at once.
useKeptPage({
  baseUrl: () => (ready.value && !editingSettings.value ? api.value.baseUrl : null),
  shown: () => Object.keys(layout.value.groups).flatMap((group) => {
    const p = pathOf(group);
    const t = typeAt(p);
    // Not a draft, which has no file yet (0097), nor a file no surface opens as a document (a PDF).
    if (!p || !t || drafts.value.has(p) || !docs.surfaceFor(t)) return [];
    const doc = docs.of(group);
    return [{ path: p, open: doc?.path === p, text: () => doc?.text() ?? null, may: !readOnlyIn(group), written: roomsGiven.value?.standing(group)?.lastFlushAt ?? null }];
  }),
});

// Files shown as they are (0198: a PDF): which, how each is drawn, a search match brought into view in one (shownFiles.ts).
const { shownAt, pictureOf, shownMountOf, revealMatch, shownView } = useShownFiles({
  shownTypes,
  views: () => allViews.value,
  typeAt,
  fileAt,
  nameOf,
  placeOf: (tab) => tabPlace(tab)?.shown,
  keepPlace: (tab, place) => keepPlace(tab, { shown: place }),
  startFeatures: (p, type, places, layer) => fh.shownFile(p, type, places, layer),
  offerActions: (name, places, layer, actionsFor) => fh.offerActions(name, places, layer, actionsFor),
});
/** Whether a pane shows a file of code as its picture (1116: an SVG): not once switched to its code, nor a past version. */
const pictured = (group: string) => !!pictureOf(pathOf(group)) && !sourceIn(group) && !paneLookups.paneOf(group).viewing;
/** The open document's type: as the file list says it, or for a draft (no file yet, 0097), as its name says it; none while it is shown as its picture. */
const type = computed(() => (pictured(layout.value.active) ? undefined : typeAt(path.value)));
/** Whether what is open can be switched to its source, and back: not a file of lines, but where it has a picture. */
const hasSource = computed(() => !!path.value && (!!pictureOf(path.value) || (!!type.value && !type.value.lines)));
/** A place in a file's text gone to (documentTabs.ts), its code shown for it where it opens as its picture. */
function revealText(p: string, at: Parameters<typeof docs.reveal>[1]) {
  // Once the pane shows it, which lets go of how the file before it was seen.
  if (pictureOf(p)) void nextTick(() => path.value === p && (showSource.value = true));
  docs.reveal(p, at);
}
/** The file Settings › Document is of: the open document, or a file shown as it is (0766: its fields, its permissions). */
const settingsPath = computed(() => (workedPath.value && !viewing.value && !drafts.value.has(workedPath.value) && (workedType.value || shownAt(workedPath.value)) ? workedPath.value : null));
// The open document's own note beside the app's, one shown at a time; the document's going with it (notices.ts).
const { shownNotice, dismissNotice } = useDocumentNotices({ status: () => status.value });
/** The open document as panels follow it (0089): when it was last written to its file, and edits not yet at the host. */
const openSync = computed(() => (workedPath.value && workedType.value && !viewing.value ? { path: workedPath.value, writtenAt: status.value?.lastFlushAt ?? null, unsynced: status.value?.unsynced ?? 0 } : null));
/** The same, as panels are given it: read in them, as it changes at each keystroke (0831 R5). */
const openSyncNow = () => openSync.value;
/** The open document's saving held up, for its banner: the window drawn again as that changes, not at each standing. */
const saving = computed(() => status.value?.saving ?? null);

// Your changes that were not kept, in any file (1084; notKept.ts): in the one bar over the page until seen (1114 §3),
// as one of the window's own that wait (ownNotifications.ts). Not said of the one open, whose own bar says so.
const notKeptToSay = computed(() => unseenOf(link.value?.notKept ?? []).filter((f) => f.path !== path.value));
/** Those the dialog lists, while it is open. */
const notKeptShown = shallowRef<NotKeptFile[] | null>(null);
/** Seen: one saved as a copy, or all of them dismissed. One opened is seen in its own bar. */
const seeNotKept = (files: NotKeptFile[]) => seen(...files.flatMap((f) => f.commits));
function closeNotKept(open?: string) {
  notKeptShown.value = null;
  if (open) void select(open);
}
// A claim of ownership dismissed (1074), as People asks it: the device's list's answer, where the workspace's host
// raises it (dismissed on all your devices). Where no hub answers with a list (a host served alone), this browser's own.
const claimsHere = useDismissed();
const claimListed = (fork: string) => notifications.listed.value.find((n) => coreOwn(n, claimKey(fork)) && n.about?.workspace === chosen.value);
provide(CLAIMS_SEEN, {
  isDismissed: (fork) => (notifications.kept.value ? !!claimListed(fork)?.dismissed : claimsHere.isDismissed(fork)),
  dismiss: (fork) => {
    if (!notifications.kept.value) return claimsHere.dismiss(fork);
    // Not in the list as the page last read it (the host has just said it): read again first.
    const now = async () => claimListed(fork) ?? (await notifications.load().then(() => claimListed(fork)));
    void now().then((n) => n && notifications.dismiss(n.key));
  },
});
// A copy of a workspace that is backed up, itself with no backup yet (1077; backupWanted.ts).
const { addWantedBackup } = useBackupWanted({ link, loadLink });
// The connection to the host, said plainly while it is lost (0662), after a few seconds; the page's code refused
// (connectionLost.ts).
const { offline, rejected } = useConnectionLost({ status: () => status.value, typed: () => !!type.value, link: () => link.value, own: () => props.shell.managesHost, baseUrl: () => api.value.baseUrl });
// The host heard again with a newer page than this one (1158), said until the page is loaded again or it is put away.
const pageOld = ref(false);
// How many edits are not yet sent, told to a shell that asks (a browser's tab, before it is closed with any: 0136).
// Every pane's (0178): a document not shown in the active pane has edits on their way too.
watch(() => rooms.unsent(), (n) => props.shell.unsent?.(n));
// How many workspaces are still opening, or being copied here (listed as opening), told likewise (0531): the tab asks
// before it is closed while any are. The list is read again every second meanwhile (workspaces.ts), so this follows.
watch(() => hub.value?.filter((w) => w.opening).length ?? 0, (n) => props.shell.opening?.(n), { immediate: true });
const reload = () => location.reload();
function reconnect() {
  if (props.shell.reconnect) props.shell.reconnect();
  else reload();
}

// Versions of a pane's file: a past one, or an outside edit's copy, shown in its place and restored; one saved by name
// (versions.ts).
const { view, showNotKept, outsideConflict, restoreVersion } = useVersions({
  typeAt,
  type: () => type.value,
  document: () => activeDoc.value,
  viewing: () => viewing.value,
  restoreKeeps: () => fh.restoreKeeps(),
  historyChanged: () => void historyKey.value++,
});

/**
 * The file a panel is about: the open document; a file shown as it is, for a panel that says `shown` (0214); the
 * document while a version of it is shown in its place, for one that says `versions` (0317: History).
 */
function panelPath(panel: SurfacePanel): string | null {
  if (workedPath.value && workedType.value) return !viewing.value || panel.versions ? workedPath.value : null;
  if (!path.value) return null;
  return panel.shown && shownAt(path.value) ? path.value : null;
}
/** A version of the open document shown in its place, as a panel asks (0317: History's), or the document again. */
function showVersion(v: DocumentVersion | null) {
  // Of a document in a folder's text (1155): in its own tab, as it has no place of its own there.
  if (v && !path.value && workedPath.value) select(workedPath.value);
  void view(v ? { hash: v.id, author: v.author.name, email: v.author.email, date: v.date, subject: v.subject, coAuthors: v.coAuthors, path: v.path, kind: v.kind } : null);
}
// The history has a version more (a save, a version saved, a merge): components listening are told (0317).
// A document's room says each version made of it; a file shown as it is has none, and is told by its change (1167).
watch([historyKey, () => path.value && shownDrawn.value.get(path.value)], () => fh.historyChanged());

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
// Where one pane is seen at a time, there is one (0443, changes 0343): the others' tabs joined into it, beside again with
// room for two; what was joined the open workspace's (joinedPanes.ts).
useJoinedPanes(() => oneAtATime.value);
// What is done to the panes and their tabs: opened, shown, closed, back and forward, the pane beside, a tab's menu,
// drops, a split resized (paneCommands.ts).
// A document opened as it is made, written in before it is there (1036, writingAhead.ts).
const ahead = useWritingAhead({
  docs: () => docs,
  append: () => {
    const host = api.value;
    return (p, text) => host.appendToFile(p, text);
  },
});
/** The main area, where the panes are: its size says what room each would have (0489). */
const panesArea = useTemplateRef<HTMLElement>('panesArea');
const { openTarget, select, openWhenMade, openFolderTab, activateGroup, showTab, stepTab, showTabAt, stepPane, goToPane, movePane, moveTab, closeTab, stillThere, goTab, splitPane, splitWindow, closePane, closeActivePane, tabMenu, paneMenu, drops, resizeSplit, closePeek, unpeek, turnPeek } = usePaneCommands({
  pages: () => fh.pages.value,
  folderViews: () => fh.folderViews.value,
  folderTarget: (path) => (listed.value.some((f) => f.path.startsWith(`${path}/`)) ? folderTarget(path) : null),
  coreMenu,
  narrow: () => oneAtATime.value,
  room: () => room(),
  // Not a document still being made, nor a new one with no file yet: neither is there for another window to show.
  openWindow: (target) => target.kind !== 'making' && !(target.kind === 'file' && drafts.value.has(target.path)) && !!props.shell.openWindow?.({ id: L.newId('w'), ...(chosen.value ? { workspace: chosen.value } : {}), shows: L.targetOf(target) as unknown as Json }),
  created: (p) => created(p),
  ahead,
  area: () => (panesArea.value ? { w: panesArea.value.clientWidth, h: panesArea.value.clientHeight } : null),
  // A pane gone to by its key (0993): the focus in its document; where it shows none, out of the pane left, so that
  // what is typed next goes into no other.
  focusPane: (group) => void nextTick(() => {
    const doc = docs.of(group);
    if (doc) return doc.focus();
    const pane = document.querySelector(`[data-testid="pane"][data-group="${CSS.escape(group)}"]`);
    const was = document.activeElement;
    if (was instanceof HTMLElement && !pane?.contains(was)) was.blur();
  }),
});
// Windows of their own opened again as the desktop app starts (1137, ownWindows.ts).
useOwnWindows({
  shell: props.shell,
  own: ownWindow,
  workspaces: () => (hubKnown.value ? (hub.value ?? []).map((w) => w.id) : null),
  shown: () => {
    const t = ready.value ? tabOf(layout.value.active) : null;
    if (!t || t.kind === 'making' || (t.kind === 'file' && drafts.value.has(t.path))) return null;
    return { ...(chosen.value ? { workspace: chosen.value } : {}), shows: L.targetOf(t) as unknown as Json };
  },
});
// The browser's own Back and Forward (0395): through the places seen in this window, not out of Kuraa (browserTrail.ts).
// Made after the panes are read (useTabPlaces), so that it sees another workspace's only once they are.
useBrowserTrail({
  panesOf: () => panesOf.value,
  switchTo: (id) => void switchWorkspace(id),
  stillThere,
});
/** A format's commands as its editor module lists them (1000 M3). */
const formatMenu = (typeId: string | undefined) => (typeId ? (allEditors.value[typeId]?.menu ?? []) : []);
// What can be done now, by name (0192: Go to file's, after `>`): the core's own, then every component's (appCommands.ts).
const { core, commandList } = useAppCommands({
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
  tabKeys: () => !props.shell.unsent,
  stepTab: (step) => stepTab(step),
  stepPane: (step) => stepPane(step),
  goToPane: (side) => goToPane(side),
  movePane: (side) => movePane(side),
  moveTab: (step) => moveTab(step),
  // Go's workspaces (0909): those the workspaces' menu shows, with their keys; a host of one workspace's, on no list, not.
  workspaces: () =>
    workspaceKeys.state.shown.value
      .filter((w) => w.id !== '')
      .map((w) => ({ id: w.id, name: w.name, keys: workspaceKeys.state.keyOf(w), open: ready.value && w.id === chosen.value })),
  // As its key: not under a dialog, but Settings alone, which stays open on it (0552).
  openWorkspace: (id) => {
    if (!dialogOpen() || (settingsOpen.value && dialogsOpen() === 1)) void openWorkspace(id);
  },
  splitPane: (side) => splitPane(side),
  splitWindow: (side) => splitWindow(side),
  closePane: () => closeActivePane(),
  closeTab: (group, tab) => closeTab(group, tab),
  navigationDrawn: () => !!layoutMount.value,
  navHidden,
  setNavHidden,
  type: () => type.value,
  viewing: () => viewing.value,
  fileShown: () => !!(path.value && !type.value && shownAt(path.value)),
  hasSource: () => hasSource.value,
  document: () => activeDoc.value,
  showSource,
  formatBar: formatBar.shown,
  setFormatBar: formatBar.set,
  readOnly: () => readOnly.value,
  conflicts: () => fileAt(path.value)?.conflicts ?? 0,
  formatMenu: () => formatMenu(type.value?.id),
  openSettings: (section) => openSettings(section),
  // Where this app opens `kuraa:` links (0502): the open document's, by its id where it has one (0182).
  ...(props.shell.platform?.get('links') ? { copyLink: () => void copyLink() } : {}),
  toggleHelp,
  changeShortcuts,
  // Send a report… (0936): where this page runs its device's hub, whose logs a report holds.
  ...(props.shell.managesHost && !props.shell.signedIn ? { sendReport: () => void (reporting.value = true) } : {}),
  // The list of the device's notifications (1114 §2), where a part in use draws one.
  notifications: () => (notificationLists.value.length ? () => void openNotificationList() : null),
  coreKeys,
  editorKeys: (keys) => shortcuts.editorKeys(keys),
  undo: (redo) => undoWhereFocused(redo, (r) => fileOps.undo(r)),
  featureCommands: () => fh.featureCommandList(),
});
/** Commands as their listeners are told of a change: by their ids, words, keys and whether they can be done (0909). */
const commandsSaid = (list: { id: string; label: string; keys?: string | undefined; disabled?: boolean | undefined }[]) => list.map((c) => `${c.id}\u0000${c.label}\u0000${c.keys ?? ''}\u0000${c.disabled ? 1 : ''}`).join('\n');
// Told by the commands' ids, words and keys: the core's and the components' each said apart, so that what changes the
// one (a title typed changes the core's, by the open document's conflicts) does not make the other again (0831 R5).
watch([computed(() => commandsSaid(core.value)), computed(() => commandsSaid(fh.featureCommandList()))], () => {
  for (const fn of commandListeners) fn();
});

// Each pane as the template draws it, its tabs as its strip draws them, and a peek over them (0490) (paneViews.ts).
const { shownTabs, treeViews, peekView } = usePaneViews({
  groupIds,
  typeAt,
  mismatchAt,
  shownAt,
  shownMountOf,
  docs,
  sourceIn,
  pictured,
  readOnlyIn,
  accessOf,
  view,
  restoreVersion,
  fh,
  fileAt,
  nameOf,
  liveTitles,
  crumbsOf,
  stillThere,
  folderMountOf,
  pageMountOf,
});

// What the window itself knows waits (an update, your recovery key, changes of yours not kept), with the hub's list:
// one list (1114 §1, §2).
const ownNotifications = useOwnNotifications(() => {
  const update = updateWaiting.value;
  const notKept = notKeptToSay.value;
  return [
    ...(update ? [updateEntry(update, () => (notice.value = update.notice))] : []),
    ...(notKept.length ? [notKeptEntry(notKept.length, () => (notKeptShown.value = notKept), () => seeNotKept(notKept))] : []),
  ];
});
// The window's own first, then what is of the workspace open in it, then the rest (of no workspace, of another): the
// mark says first what is about where you are.
const allNotifications = computed(() => {
  const here = (n: NotificationListed) => !!chosen.value && n.about?.workspace === chosen.value;
  const listed = notifications.listed.value;
  return [...ownNotifications.listed.value, ...listed.filter(here), ...listed.filter((n) => !here(n))];
});
/**
 * One of the device's notifications opened (1114 §1, §2): the window's own as the window shows it; another seen, and
 * its document opened, in its workspace, where it is about one. About nothing that opens: false, and from the mark
 * where no list shows them, what it says said again.
 */
/**
 * Buttons of the hub's own notifications that the window does itself, by the notification's key and the button's id:
 * what opens something of the window's (Settings), which no host can.
 */
function windowAnswers(n: NotificationListed | undefined): Record<string, () => void> | undefined {
  if (!n) return undefined;
  if (coreOwn(n, CORE_RECOVERY)) return { save: () => void openSettingsAt({ section: 'you', open: 'save-recovery' }) };
  // A server you run that could be updated (0951): its own view, where Update… is.
  if (coreOwn(n, CORE_SERVER_NEWER)) return { see: () => openYourServer(n.id.slice(CORE_SERVER_NEWER.length)) };
  // A component you added that could be updated (1143): its row in Settings, where Update is.
  if (coreOwn(n, CORE_COMPONENT_NEWER)) return { see: () => openAddedComponent(n.id.slice(CORE_COMPONENT_NEWER.length)) };
  // What a workspace's host says of its copies (1074) and of the backup it is still to be given (1077): People, and
  // the address asked for, in that workspace, gone to first where it is another.
  const ws = n.about?.workspace;
  const there = (run: () => void) => () => void (!ws || ws === chosen.value ? run() : void openInWorkspace(ws).then((opened) => opened && run()));
  if (coreOwn(n, COPIES_KEY)) return { see: there(() => openSettings('workspace')) };
  if (coreOwn(n, BACKUP_WANTED_KEY)) return { add: there(() => void addWantedBackup()) };
  return undefined;
}
function openNotification(n: NotificationListed, from: 'mark' | 'list' = 'mark'): boolean {
  if (ownNotifications.own(n.key)) {
    ownNotifications.open(n.key);
    return true;
  }
  // One whose button is the window's: opened, it is its first button's.
  const answer = Object.values(windowAnswers(n) ?? {})[0];
  if (answer) {
    answer();
    return true;
  }
  void notifications.seen([n.key]);
  const ws = n.about?.workspace;
  const p = n.about?.path;
  // Its place in the document, where what raised it gave one (`about.anchor`) as a search match says one: its line and
  // the words there, found in the document as it is now.
  const a = n.about?.anchor as Partial<MatchTarget> | null | undefined;
  const at: MatchTarget | null = a && typeof a === 'object' && typeof a.line === 'number' && typeof a.at === 'number' && typeof a.query === 'string' && a.query ? { line: a.line, at: a.at, query: a.query, caseSensitive: a.caseSensitive !== false } : null;
  if (ws && ws !== chosen.value) void openInWorkspace(ws, p).then((opened) => void (opened && p && at && openMatch(p, at)));
  else if (p && at) void openMatch(p, at);
  else if (p) void openAtText(p);
  else {
    if (from === 'mark') notify(n.body ? `${n.title}. ${n.body}` : n.title);
    return false;
  }
  return true;
}
/** The workspace one is of, by its name, where that is not the one open. */
const elsewhereName = (n: NotificationListed | undefined) => {
  const ws = n?.about?.workspace;
  return ws && ws !== chosen.value ? (hub.value?.find((w) => w.id === ws)?.name ?? null) : null;
};
/** The list given to the part that draws it (`kuraa.page.notifications`). */
const notificationsService: PageNotificationsService = {
  now: () => allNotifications.value,
  onChange: (fn) => watch(allNotifications, (list) => fn(list)),
  seen: (keys) => notifications.seen(keys.filter((key) => !ownNotifications.own(key))),
  dismiss: async (key) => (ownNotifications.own(key) ? ownNotifications.dismiss(key) : notifications.dismiss(key)),
  act: async (key, action) => {
    // The window's own: done by the window, the list out of its way.
    if (ownNotifications.own(key)) {
      listOpen?.close('done');
      return ownNotifications.act(key, action);
    }
    const n = notifications.listed.value.find((l) => l.key === key);
    const answer = windowAnswers(n)?.[action];
    if (answer) {
      listOpen?.close('done');
      return answer();
    }
    if (n) await pressNotification(n, action);
  },
  open: (key) => {
    const n = allNotifications.value.find((l) => l.key === key);
    return !!n && openNotification(n, 'list');
  },
  workspaceOf: (key) => elsewhereName(allNotifications.value.find((l) => l.key === key)),
  here: async () => (await hubApi.value?.notifications.here()) ?? null,
  setHere: async (on) => void (await hubApi.value?.notifications.setHere(on)),
};
// The list (1114 §2), drawn by the first part in use that contributes one (`notificationLists`), in a popover from
// the mark; a sheet at a phone's width. Opened again while open, it closes.
let listOpen: WindowTransient | null = null;
/** What the list is opened by: the mark; where there is none, navigation's button while it is seen (it carries the dot). */
const markEl = () => {
  const mark = document.querySelector<HTMLElement>('[data-testid="window-waiting"]');
  if (mark) return mark;
  const nav = document.querySelector<HTMLElement>('[data-testid="show-navigation"]');
  return nav?.getClientRects().length ? nav : null;
};
/** The list opened (or, open, closed); false where no part draws one. */
function openNotificationList(): boolean {
  const part = notificationLists.value[0];
  if (!part) return false;
  if (listOpen?.open()) {
    listOpen.close('done');
    return true;
  }
  const by = markEl();
  try {
    listOpen = windowPrimitives.popover(
      () => markEl() ?? { x: window.innerWidth - 24, y: window.innerHeight - 24 },
      (el, transient) => part.value.mount(el, { close: () => transient.close('done') }),
      { label: S.commands.notifications, testid: 'notification-list', owner: () => markEl() ?? by },
    );
  } catch (e) {
    // A part that cannot draw it: as with none, the mark opens what it names.
    console.error(`[kuraa] the feature ${part.active.feature.id} could not draw the list of notifications`, e);
    return false;
  }
  return true;
}
// While you are looking (1114 §4): what is new about the document open in front of you is seen, and nothing said;
// what else is new is a note in the corner, with Open, while this window is in front (not in front, the system's).
useWhileLooking({
  listed: notifications.listed,
  known: notifications.known,
  workspace: () => chosen.value,
  path: () => path.value,
  seen: notifications.seen,
  say: (news) => {
    const n = news[0]!;
    const elsewhere = elsewhereName(n);
    // One: its words, opened where it is about a document; several: how many, and the list.
    const open = news.length > 1 ? pressMark : n.about?.path || elsewhere ? () => void openNotification(n) : null;
    notice.value = {
      kind: 'info',
      text: news.length > 1 ? S.app.notificationsNew(news.length) : elsewhere ? S.app.inWorkspace(elsewhere, n.title) : n.title,
      ...(news.length === 1 && n.body ? { detail: n.body } : {}),
      ...(open ? { actions: [{ label: S.app.notificationOpen, run: open, testid: 'notification-open' }] } : {}),
      fades: true,
    };
  },
});
/** The mark pressed: the list; with no part to draw one, the first that waits opened. */
function pressMark() {
  if (!openNotificationList()) sayWaiting();
}
// The one bar (1114 §3): what is urgent of the device's notifications, the first with its own buttons, and how many more.
const urgent = computed(() => waitingOf(allNotifications.value).urgent);
/** The workspace an urgent one is of, by its name, where that is not the one open. */
const urgentIn = computed(() => elsewhereName(urgent.value[0]));
/** A button of a notification's pressed: answered by the component that raised it; why it did nothing said, where it did not. */
async function pressNotification(n: NotificationListed, action: string) {
  // One at a time: a second press while the first is answered does nothing.
  if (pressing.value) return;
  pressing.value = true;
  try {
    const why = await notifications.act(n.key, action);
    if (why) notify(why, 'warn');
  } finally {
    pressing.value = false;
  }
}
const pressing = ref(false);
// The window's row (0514, WindowRow.vue): where it is drawn and what it shows, and the window's lower right (windowRow.ts).
const { rowShown, rowTop, rowPane, rowBeside, rowShort, navWindowButtons, buttonsOverTop, rowOthers, rowPerson, rowProps, rowWaiting, cornerWaiting, cornerShown, bandOthers, rowOver, shortRowEl, cornerPane, topPanes, personPane, sayWaiting } = useWindowRow({
  shell: () => props.shell,
  pageAlone,
  compact,
  oneAtATime,
  layoutMount,
  navAway,
  navHidden,
  navDrawn: navWidth.drawn,
  treeViews,
  placed,
  panesArea,
  status,
  docMenu,
  notifications: allNotifications,
  openNotification,
  severalSignedIn,
  paneApp: () => paneApp,
});
/** The peek's own (0490), for what is within it. */
const peekEl = ref<HTMLElement | null>(null);
/** Its head, by which a phone's is drawn down to close it (1016), as its other sheets are (0345). */
const peekHead = ref<HTMLElement | null>(null);
watch(peekHead, (head, _was, stopped) => {
  // From anywhere along its top, the document's ⋯ and crumbs too, which are on one line with its head (1026).
  if (head && peekEl.value) stopped(sheetSwipe(peekEl.value, peekEl.value, { enabled: () => compact.value, close: closePeek, from: (y) => y <= head.getBoundingClientRect().bottom }));
}, { flush: 'post' });
/**
 * Escape closes the peek (0490), wherever the focus is (in it, in the file tree it was opened from, nowhere), but where
 * something took the key first (a menu, a search, the editor's own) or is a place of its own to type or choose in: a
 * dialog, a menu, a field outside the peek.
 */
function peekKey(e: KeyboardEvent): boolean {
  if (e.key !== 'Escape' || !layout.value.peek) return false;
  const at = e.target instanceof Element ? e.target : null;
  if (at && !peekEl.value?.contains(at) && at.closest('dialog, [role="menu"], [role="dialog"], input, textarea, select, [contenteditable="true"]')) return false;
  e.preventDefault();
  closePeek();
  return true;
}
pageKeys.register('peek', { inDialog: () => true, hear: peekKey });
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
/** What a pane reads of the app, and does to it (PaneGroup.vue; paneApp.ts). */
const paneApp = makePaneApp(shellState, {
  shell: () => props.shell,
  docMenu,
  openSync,
  narrow: oneAtATime,
  formatBar: formatBar.shown,
  othersHere: () => bandOthers.value,
  fh,
  docs,
  openSettingsAt,
  drops,
  paneStyle,
  activateGroup,
  shownTabs,
  showTab,
  closeTab,
  tabMenu,
  paneMenu,
  splitPane,
  // ＋ in a pane's tabs (0352): a new document in a new tab there, as the sidebar's ＋ makes one; held, one chosen.
  newTab: (group) => {
    draftIn = group;
    void fileOps.create(newDocumentFolder.value).finally(() => (draftIn = null));
  },
  pickTab: (group) => (newTabIn.value = group),
  bodyRef,
  aheadIn: (group) => ahead.of(shellState.panes.tabOf(group)),
  closePane,
  goTab,
  folderScrolled,
  showFolder: (folder) => showFolder(folder),
  followCrumb,
  openDocMenu,
  showYou: () => openSettings('you'),
  showNotKept: (commit) => void showNotKept(commit),
  readOnlyIn,
  backToNow: (group) => void view(null, group),
  restoreVersion: () => void restoreVersion(),
  linkOf,
  linkAct,
  showPage,
  fileAt,
  // The bar over a document's conflicts (0192): its format's command for the next, with its keys as they are now (1000 M3).
  conflictsCommand: (typeId) => {
    const c = formatMenu(typeId).find((x) => x.when === 'conflicts');
    return c ? { id: c.id, label: c.label, keys: c.keys ? shortcuts.editorKeys(c.keys) : '' } : null;
  },
});

// What navigation is told (0087): the layout, of the workspace and what it places; the views, of the files and the open
// one, and of the workspace (its name, its id: 0379). The files as listed, not as typed in an open document: that is
// told of its file alone (0835, `edited` above).
watch([workspaceTitle, connection, views, fh.panelButtons, fh.search, fileOps.newMenuOpen, ready, hub, chosen, navHidden, newDocumentFolder, mayMake.here, navWindowButtons], () => navEvents.layout.tell());
watch([treeListed, folderMarks, orders, folderIcons, marksAsked, features, path, mainView, () => workspace.value?.name, () => navApp.filesComing(), () => navApp.workspace().id], () => navEvents.files.tell());
</script>

<template>
  <div :class="['app', { 'page-alone': pageAlone, 'buttons-over-top': !!buttonsOverTop }]" :style="buttonsOverTop ? { '--window-buttons': buttonsOverTop } : undefined">
    <WindowRow
      v-if="rowTop"
      v-bind="rowProps"
      @waiting="pressMark"
      @menu="openDocMenu"
      @person="openSettings('you')"
    />
    <!-- Whose window this is, where several people are signed in, each in a window of their own (0479): their colour (in the window's row instead where it is drawn, 0514). -->
    <div v-if="severalSignedIn && !rowShown" class="person-band" :style="{ backgroundColor: settings.color }" :title="settings.name" data-testid="person-band" />
    <!-- The page alone (0120) left on a touch screen (0349): its keyboard has no Escape, and an iPhone no full screen to leave. -->
    <button v-if="pageAlone" type="button" class="page-alone-leave" :aria-label="S.app.leavePageAloneLabel" data-testid="page-alone-leave" @click="fh.setPageAlone(false)">{{ S.app.leavePageAlone }}</button>
    <div v-if="rejected" class="banner warn" role="alert" data-testid="rejected-banner" :data-tauri-drag-region="buttonsOverTop ? 'deep' : undefined">
      <template v-if="shell.managesHost">{{ S.offline.rejectedManaged }} <button type="button" data-testid="reconnect" @click="reconnect">{{ S.offline.reconnect }}</button></template>
      <template v-else>{{ S.offline.rejected }} <button type="button" data-testid="change-code" @click="openSettings('you')">{{ S.offline.changeCode }}</button></template>
    </div>
    <div v-else-if="offline" class="banner warn" role="status" data-testid="offline-banner" :data-tauri-drag-region="buttonsOverTop ? 'deep' : undefined">
      <strong>{{ S.offline.title }}</strong> {{ S.offline.kept }} <span v-if="status?.unsynced" data-testid="offline-unsent">{{ S.offline.unsent(status.unsynced) }}</span>
      <button type="button" data-testid="offline-retry" @click="path && type ? rooms.reconnect(layout.active) : loadLink()">{{ S.offline.retry }}</button>
    </div>
    <div v-if="pageOld" class="banner warn" role="status" data-testid="newer-page" :data-tauri-drag-region="buttonsOverTop ? 'deep' : undefined">
      {{ S.app.newerPage }} <button type="button" data-testid="newer-page-reload" @click="reload">{{ S.later.reload }}</button>
      <button type="button" data-testid="newer-page-dismiss" @click="pageOld = false">{{ S.common.dismiss }}</button>
    </div>
    <div v-if="saving" class="banner warn" role="status" data-testid="saving-banner" :data-tauri-drag-region="buttonsOverTop ? 'deep' : undefined">
      <strong>{{ saving.state === 'paused' ? S.saving.paused : S.saving.failing }}.</strong> {{ saving.message }}
      <template v-if="saving.state === 'failing'"> {{ S.saving.retrying }}</template>
    </div>
    <!-- What is urgent of the device's notifications (1114 §3): one bar, the first with its own buttons, and how many more. -->
    <div v-if="urgent[0]" class="banner warn" role="alert" data-testid="notification-bar" :data-tauri-drag-region="buttonsOverTop ? 'deep' : undefined">
      <strong>{{ urgentIn ? S.app.inWorkspace(urgentIn, urgent[0].title) : urgent[0].title }}</strong> {{ urgent[0].body }}
      <button v-for="a in urgent[0].actions ?? []" :key="a.id" type="button" :disabled="pressing" :data-testid="`notification-bar-${a.id}`" @click="notificationsService.act(urgent[0].key, a.id)">{{ a.label }}</button>
      <button type="button" data-testid="notification-bar-dismiss" @click="notificationsService.dismiss(urgent[0].key)">{{ S.common.dismiss }}</button>
      <button v-if="urgent.length > 1 && notificationLists.length" type="button" data-testid="notification-bar-more" @click="openNotificationList">{{ S.app.andMore(urgent.length - 1) }}</button>
      <span v-else-if="urgent.length > 1" class="muted" data-testid="notification-bar-more">{{ S.app.andMore(urgent.length - 1) }}</span>
    </div>
    <ErrorBanner v-if="error && !(hubNewer && newerData(error))" :error="error"><button type="button" @click="error = null">{{ S.common.dismiss }}</button></ErrorBanner>

    <div
      :class="['panes', { 'side-open': !!sidePanel, 'edge-open': !!inspectorPanel, 'no-layout': !layoutMount || navAway, 'nav-hidden': navHidden && !!layoutMount, 'nav-drawer': navDrawer, 'nav-full': navDrawer && navForm === 'full' }]"
      :style="[widthStyle, { '--row-over': `${rowOver}px` }]"
    >
      <!-- Navigation (0087): the layout in use draws it here; with none that gives it, the core's menu at the upper left. -->
      <!-- A click in it closes a peek over the page first (0490), so that what it opens is the page's; a drag from it does not. -->
      <FeatureMount v-if="layoutMount && !navAway" :key="navLayoutKey" class="layout-area" :mount="layoutMount" @click.capture="closePeek" />
      <div v-else class="layout-none" data-testid="layout-none" />
      <!-- A phone's width (0294): the page dimmed beside the drawer; pressed, the drawer goes. Here while the drawer is
           closed too, unseen, to come and go with the page (1037). -->
      <div v-if="navDrawer" class="nav-scrim" aria-hidden="true" data-testid="nav-scrim" @click="setNavHidden(true)" />
      <!-- The mark (1114 §1) while the drawer is open: at its foot's left, as the button that brought it is aside with
           the page. Pressed, the list. -->
      <button
        v-if="navDrawer && !navHidden && !navAway && layoutMount && rowWaiting"
        type="button"
        class="window-row-sign nav-drawer-sign"
        :title="rowWaiting.title"
        data-testid="window-waiting"
        @click="pressMark"
      >
        <WaitingMark :kind="rowWaiting.kind" />
        {{ rowWaiting.label }}
      </button>
      <!-- Its edge (0186): dragged, or moved by the arrow keys, to make it wider or narrower; not while it is put away (nor a drawer, 0294). -->
      <WidthDivider v-if="layoutMount && !navHidden && !navDrawer && !navAway" class="nav-divider" :column="navWidth" side="left" :label="S.app.navigationWidth" :away="setNavHidden" data-testid="nav-divider" />
      <!-- Navigation hidden (0168), by a layout with no narrow form (0180): at its lower left (0190), a quiet button that shows it again. -->
      <!-- The window's row, short (0565): on a Mac's window, navigation put away, the room for the window's buttons alone,
           over the panes' top left; the page beside it running to the window's top. -->
      <WindowRow
        v-if="rowShort"
        ref="shortRowEl"
        v-bind="rowProps"
        short
      />
      <!-- While something waits for you or is new (the mark, 1114 §1), it carries a dot: at a phone's width, and
           wherever navigation is put away, nothing else of the mark is on the page. -->
      <!-- Hidden, not taken out, while navigation is drawn: a swipe begun on it, the drawer opening under the finger, keeps
           its touches coming to the page (0994; a node taken out would take them with it). A drawer's goes aside with the
           page, out of reach under what dims it (1037). -->
      <button
        v-if="layoutMount && !navAway"
        v-show="navHidden || navDrawer"
        type="button"
        :class="['nav-show', { 'nav-show-waiting': !!rowWaiting }]"
        :inert="!navHidden"
        :title="`${S.app.showNavigation} (${keyLabel(APP_KEYS.navigation)})`"
        :aria-label="rowWaiting ? S.app.showNavigationWaiting : S.app.showNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        data-testid="show-navigation"
        @click="setNavHidden(false); drawerOpened()"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg><span v-if="rowWaiting" class="nav-show-dot" aria-hidden="true" data-testid="navigation-waiting" /></button>
      <!-- At a phone's width (0994): a grip at the left edge, where the drawer is swiped out from (0342), saying it is
           there; pressed, it opens it too. The button above is the way to it for a screen reader and the keyboard. -->
      <button
        v-if="navDrawer && !pageAlone"
        v-show="navHidden"
        type="button"
        class="nav-grip"
        tabindex="-1"
        aria-hidden="true"
        data-testid="nav-grip"
        @click="setNavHidden(false); drawerOpened()"
      />
      <FallbackMenu
        v-if="(fallback || navAway) && (ready || hub)"
        :workspaces="hubItems"
        :open="ready"
        @new-file="fileOps.create()"
        @files="listingFiles = true"
        @settings="openSettings()"
      />

      <main class="pane pane-centre">
        <WindowRow
          v-if="rowBeside"
          v-bind="rowProps"
          beside
          @waiting="pressMark"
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
              <li v-for="w in hub" :key="w.id">{{ S.app.cannotOpenOne(w.name, explain(w.error).text) }}
                <button v-if="w.takeBack && canAdd" type="button" :data-testid="`take-back:${w.id}`" @click="takeBackWorkspace(w.id)">{{ S.app.takeBack }}</button>
              </li>
            </ul>
            <p v-if="canAdd">{{ S.app.workspaceIs }}</p>
            <p v-else>{{ S.app.noneOpen }}</p>
            <div v-if="canAdd" class="actions">
              <button type="button" class="primary" data-testid="add-workspace-button" @click="addingWorkspace = true">{{ S.app.addWorkspace }}</button>
              <button v-if="canOpenFolder" type="button" data-testid="open-folder-button" @click="openFolder">{{ S.app.openFolder }}</button>
            </div>
            <!-- Yours on your other devices are not offered here (0880, which ends 0461's offer): Settings › You has them. -->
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
            :nav-corner="navCorner && v.active"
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
          <div v-if="peekView && (compact || layout.peek?.how === 'center')" class="peek-scrim" aria-hidden="true" data-testid="peek-scrim" @pointerdown="closePeek" />
          <div
            v-if="peekView"
            ref="peekEl"
            :class="['peek', compact ? 'sheet' : layout.peek?.how]"
            tabindex="-1"
            role="dialog"
            :aria-label="S.peek.label"
            data-testid="peek"
            :data-how="layout.peek?.how"
          >
            <WidthDivider v-if="!compact && layout.peek?.how === 'side'" class="peek-divider" :column="peekWidth" side="right" :label="S.peek.width" data-testid="peek-divider" />
            <!-- On a phone (1016), one sheet however it was asked for, drawn down by its head to close it. -->
            <div ref="peekHead" class="peek-bar">
              <span v-if="compact" class="peek-grab" aria-hidden="true" />
              <button
                v-if="!compact"
                type="button"
                :title="layout.peek?.how === 'side' ? S.peek.toCenter : S.peek.toSide"
                :aria-label="layout.peek?.how === 'side' ? S.peek.toCenter : S.peek.toSide"
                data-testid="peek-how"
                @click="turnPeek"
              >
                <svg v-if="layout.peek?.how === 'side'" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="4.5" y="5" width="7" height="6" rx="1" fill="currentColor" /></svg>
                <svg v-else viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="8.5" y="4.5" width="4" height="7" rx="1" fill="currentColor" /></svg>
              </button>
              <button v-if="!oneAtATime" type="button" :title="S.peek.openBeside" :aria-label="S.peek.openBeside" data-testid="peek-beside" @click="unpeek('beside')">
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 3v10" stroke="currentColor" stroke-width="1.3" /></svg>
              </button>
              <button type="button" :title="S.peek.openAsPage" :aria-label="S.peek.openAsPage" data-testid="peek-open" @click="unpeek('here')">
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
              <button type="button" :title="`${S.peek.close} (Esc)`" :aria-label="S.peek.close" data-testid="peek-close" @click="closePeek">×</button>
            </div>
            <div class="peek-pane">
              <PaneGroup :v="peekView" :count="1" :app="paneApp" />
            </div>
          </div>
        </div>
        <!-- At the window's lower right (0564; in the window's row before, 0514): who else has the open document open, by
             their monograms in their colours, overlapping a little; and, where the row is not over navigation, what waits
             for you (an update; your recovery key, 0949), pressed, said again. -->
        <div v-if="cornerShown" class="window-corner">
          <button
            v-if="cornerWaiting"
            type="button"
            class="window-row-sign"
            :title="cornerWaiting.title"
            data-testid="window-waiting"
            @click="pressMark"
          >
            <WaitingMark :kind="cornerWaiting.kind" />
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
      <WidthDivider v-if="inspectorPanel && !oneAtATime" class="panel-divider" :column="inspectorWidth" side="right" :label="S.app.inspectorWidth" data-testid="inspector-divider" />
    </div>

    <NoticeToast :notice="shownNotice" @dismiss="dismissNotice" />

    <FileActions v-if="ready" :read-only="readOnly" :registry="hostRegistry" />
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
      v-if="docMenu && workedPath && (workedType || shownAt(workedPath)) && !viewing"
      :anchor="docMenu.anchor"
      :read-only="path ? readOnly : !activeDoc?.view()?.editable"
      :name="nameOf(workedPath)"
      :type="workedType ?? null"
      :status="status"
      :has-source="hasSource"
      :show-source="showSource"
      :format-bar="formatBar.shown.value"
      :feature-menu="featureMenu()"
      :feature-footer="featureFooter()"
      :open-in="!!openInHow && !drafts.has(workedPath)"
      :own-files="ownFilesOf(workedPath, shellState.fileByPath.value, hostRegistry).length > 0"
      @open-in="void openInApp(workedPath!)"
      @files="fileOps.dialogs.ownFiles.value = workedPath"
      @toggle-source="showSource = !showSource"
      @toggle-format-bar="formatBar.set(!formatBar.shown.value)"
      @help="toggleHelp"
      @settings="openSettings('document')"
      @remove="void fileOps.remove(workedPath!)"
      @close="docMenu = null"
    />
    <HelpSheet
      v-if="helpOpen"
      :editors="helpEditors"
      :workspace-keys="workspaceKeys.help.value"
      :shortcuts="shortcuts"
      :core-keys="coreKeys"
      :tab-keys="!props.shell.unsent"
      :changing="helpChanging"
      @close="helpOpen = false; helpChanging = false"
    />
    <SendReportDialog v-if="reporting && hubApi" :hub="hubApi" @done="reporting = false" />
    <ReleaseNotesDialog v-if="releaseNotes" :releases="releaseNotes" :restart="props.shell.restartToUpdate ? () => props.shell.restartToUpdate?.() : undefined" @close="releaseNotes = null" />
    <NotKeptDialog v-if="notKeptShown" :api="api" :files="notKeptShown" :platform="shell.platform" @close="closeNotKept()" @open="closeNotKept" @saved="(f) => seeNotKept([f])" />
    <OpenInDialog v-if="openInFor" :api="api" :path="openInFor.path" :copy="openInFor.copy" :name="openInFor.path === workedPath ? nameOf(workedPath) : null" @close="openInFor = null" />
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
      :doc-name="settingsPath ? nameOf(settingsPath) : null"
      :recent-documents="settingsPath ? [] : recent.listed(recentKey(), null, (p) => fileByPath.has(p)).map((p) => ({ path: p, name: nameOf(p) }))"
      :shared="sharedWithDevices"
      :header="header"
      :opening="!!path && !!type && !drafts.has(path) && !activeView"
      :document-view="activeDocView"
      :document-header="activeDocHeader"
      :workspace="workspace"
      :documents="fileTypeChoices(hostRegistry).find((t) => t.isDefault) ?? null"
      :can-remove-workspace="canAdd && !!chosen"
      :can-duplicate-workspace="canOpenFolder && canAdd && !!chosen"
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
      @listed="loadHub()"
      @editing="setEditing"
      @rename-workspace="renameWorkspace"
      @workspace-behaves="void refreshTree()"
      @remove-workspace="chosen && removeWorkspace(chosen)"
      @delete-workspace="chosen && deleteWorkspace(chosen)"
      @duplicate-workspace="chosen && duplicateWorkspace(chosen)"
      @switch-workspace="(id: string) => void switchWorkspace(id)"
      @invite="invite"
      @rejoin="chosen && (addingWorkspace = { id: chosen, name: workspace?.name ?? S.app.thisWorkspace })"
      @open-yours="(w) => void openYours(w)"
      @your-server="openYourServer"
      @permissions="openPermissions"
      @open-document="(p: string) => select(p)"
      @open-file="(p: string) => (fileByPath.has(p) ? select(p) : void refreshTree().then(() => select(p)))"
      @close="closeSettings"
    />
    <!-- A workspace made for something of a component's (1086: a site linked to it), over Settings, where it is asked for. -->
    <AddWorkspaceDialog v-if="namingWorkspace" :hub="hubApi" :suggested="namingWorkspace.name" @added="(w: HubWorkspace) => namingWorkspace?.done(w)" @cancel="namingWorkspace?.done(null)" />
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
