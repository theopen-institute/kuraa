// The features at work in the page (0082, 0087, 0089, 0091; 0417 §3): how each the host has stands for the open
// workspace, which this person hid, the page parts in use with what each is given, and everything drawn from what they
// contribute (their surfaces, menu items, help lines, navigation and views, and what they show on a past version).
// App.vue only places what this gives it.
//
// Each feature has one context for as long as the page is open (FeatureContexts): how features stand changing is read
// through it, never by making it anew, so a surface or view drawn stays drawn and a part started stays started.
import type { Format } from '@kuraa-writer/format-kit';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import { NO_PLATFORM, type Platform } from '@kuraa-writer/platform-kit';
import { KURAA_FILE_MARKS, type Page, type FileMark, type NavigationFile, type Elsewhere, type MatchTarget, type OpenIn, type PaletteCommand, type Person, type SearchField, type SettingsPlace, type WayToOpen, type FeaturePoints, type OpenDocument, type RoomsService, type BlocksService, type NameInFiles, type FormatsService, type RunInfo } from '@kuraa-writer/page-kit';
import { guarded, HOST_SLOT_POINTS, isDeviceSlot, pointOwner, isWorkspaceSlot, type Contributed, type ContributionPoint, type DeviceSlot, type FeatureSettings, type Json, type WorkspaceSlot } from '@kuraa-writer/feature-kit';
import { type PageNotificationsService, type SyncStateService } from '@kuraa-writer/page-kit';
import type { KeyOwner } from './commands.js';
import type { EditorView } from 'prosemirror-view';
import type { HostApi } from './api.js';
import { EDITOR_FOOTER, type FooterLine, type ShownView } from '@kuraa-writer/editor/contract';
import { contributedTo, folderTextFrom, pointRefusals, providerFor, providersFor, slotProvided, surfaceToTurnOn, tabsOf, type Provider, type Slot } from './pointsInUse.js';
import { activeFeatures, chosenOn, FeatureContexts, featureRelations, FeatureMessages, contributionsFor, namesPoint, providesPoint, type ActiveFeature, type FeatureApp, type ShellWindow, type RunningFeature } from './features.js';
import type { DeviceFeatures } from './featureScopes.js';
import type { ComponentSet, HubApi } from './hubApi.js';
import type { Refusal } from './surfaces.js';
import { editorLayer } from './editorLayer.js';
import { explain } from './errors.js';
import { showHost } from '@kuraa-writer/feature-ui/queries';
import type { QueryClient } from '@tanstack/vue-query';
import { keyLabel } from './keys.js';
import { S } from './strings.js';
import type { YourSettings } from './yourSettings.js';
import type { PopupMenu } from '@kuraa-writer/platform-kit';
import { SPEND, type Budget, type Moment } from '@kuraa-writer/page-kit';
import { useComponentClients } from './componentClients.js';
import { tell, useCoreHost } from './featureCoreHost.js';
import { CODE_RUNNER, type CodeRunnerLike } from './codeOne.js';
import { useFeatureCommands } from './featureCommands.js';
import { useFeatureStatus } from './featureStatus.js';
import { SURFACE, usePanels } from './panels.js';
import { useShownFrame } from './shownFrame.js';
import { useFeatureNavigation } from './featureNavigation.js';
export type { NavigationSlot } from './featureNavigation.js';


export interface FeatureHostOptions {
  /** The page parts the shell passed (definePage), by their features' ids. */
  clients: () => Record<string, Page>;
  /** The page's cache of answers (0363), which what the services read of the host is kept in. Absent: one of their own. */
  queries?: QueryClient;
  /**
   * The manifests of the page parts passed (each package's `kuraa`, 0403), Kuraa's own: what each requires, uses,
   * provides and may do, for those started before the host has said (`navigation: true`: the editor's, 0423 step 4),
   * whose context gives only what its manifest names. Absent: started so with none (navigation draws without services).
   */
  manifests?: () => readonly { readonly id: string }[];
  /** Each feature's settings for you (0205, part 4: ctx.you): yours, kept where your settings are; else none kept. */
  you?: {
    get(feature: string): FeatureSettings;
    set(feature: string, settings: FeatureSettings | null): void;
    on(fn: (feature: string) => void): () => void;
  };
  /** Formats from components' client modules (0196, step 7), added as they are loaded: the app's types follow them. */
  formats?: Ref<Format[]>;
  /** The open workspace's host, and whether it is ready to be asked. */
  api: Ref<HostApi>;
  ready: Ref<boolean>;
  /**
   * The hub, which says how the features for you and for this device stand with no workspace open (0417 §10): those on
   * run there too, and across a change of workspace. None (a test's): they run only with a workspace open.
   */
  hub?: () => HubApi | null;
  /** This device's features as switched here (0417 §10, featureScopes.ts); none switched where not given. */
  device?: DeviceFeatures;
  /** The open workspace, as a person's exceptions name it (0657). */
  workspaceKey?: () => string | null;
  /** What the server keeping your identity sets for you (0699): its components, on or off, at first or always. */
  serverSets?: () => { name: string; components: Readonly<Record<string, Readonly<ComponentSet>>> } | undefined;
  person(): Person;
  /** The name a render's file gives as its author where the document names none (0458): yours, unless you turned it off. */
  author?(): string | null;
  /** Whether that name is put in (0458), shown and changed where you export (0484); none (a test's): never, unchanged. */
  nameInFiles?: NameInFiles;
  /** Your settings (1000 S8): the features for you switched on or off, and for which workspaces otherwise. */
  yours?: Pick<YourSettings, 'value'>;
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
  /** The window's primitives (0417): a menu, a popover, a dialog, a choice, the questions. */
  window: ShellWindow;
  /** The open document's live editor, where a surface over an editor opens with none named or focused (0417 §2). */
  documentView?(): EditorView | null;
  /** Navigation shown again, put away, and whether it is shown: a surface in the navigation region opened, closed (0417 §2). */
  showNavigation?(): void;
  hideNavigation?(): void;
  navigationShown?(): boolean;
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  openMatch(path: string, target: MatchTarget): void;
  /** What can be done now, by name (0192): the core's and the features'. */
  commandList?(): PaletteCommand[];
  onCommandListChange?(fn: () => void): () => void;
  /** What the device may spend now (0389), and being told when it changes; everything, where not given (a test's). */
  budget?(): Budget;
  onBudget?(fn: (budget: Budget) => void): () => void;
  /** The workspace's files, as the file tree has them (0157), and being told when they change: of one file edited alone, with it (0835). */
  files?(): NavigationFile[];
  onFilesChange?(fn: (file?: NavigationFile) => void): () => void;
  /** The files opened lately in this workspace on this device (0955), most recent first, but the one shown now. */
  recentFiles?(): string[];
  /** Whether a file a link names is not this person's to read (0960: notYours.ts). */
  notYours?(path: string): boolean;
  /** Whether you may make a file in a folder (0508: mayMake.ts). */
  mayMakeIn?(folder: string): Promise<boolean>;
  /** The device's other workspaces, open, as a link may import a document of theirs (0415); null where there are none. */
  elsewhere?(): Elsewhere | null;
  moveFile(from: string, to: string): Promise<void>;
  /** Show a folder in the main area, in a folder view (0096, 0142): whether it was. */
  showFolder?(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /** Show several files together, in a folder view that offers selections (0150): whether they were. */
  showFiles?(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  /** A feature's page in the main area (0179), and the one shown. */
  showPage?(feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }): boolean;
  shownPage?(feature: string): { page: string; arg: Json } | null;
  waysToOpen?(): WayToOpen[];
  openWhenMade?(title: string, made: Promise<string>, o?: { in?: OpenIn }): void;
  /** Settings, opened at a place (0183). */
  openSettings?(place: SettingsPlace): void;
  /** Whether a workspace may be made here, and one made for something of a component's (1086). */
  mayMakeWorkspace?(): boolean;
  newWorkspace?(name: string): Promise<{ name: string; api: HostApi; open(): void } | null>;
  /** Files made or changed by a feature's host half (0142): the file list asked for again. */
  filesChanged?(): void;
  /** A live document is open (a document's panels can be shown, its keys work). */
  documentShown(): boolean;
  /** The open document's path, while one is shown: given to a `document` command (0317). */
  documentPath?(): string | null;
  /** A version of the open document is shown in its place, where a panel that says `versions` stays (0317). */
  versionShown?(): boolean;
  /** A version was saved by a feature: the history has one more. */
  committed?(): void;
  /** A file shown as it is is open (0198: a PDF), where a document's panels that say `shown` can be shown (0214). */
  fileShown?(): boolean;
  /** A panel was asked for: menus over the page close. */
  panelAsked?(): void;
  /** Keys that are not features' to take (0091): the app's, and the formats' editor modules'. */
  takenKeys?(): KeyOwner[];
  /** A command's keys as you changed them (0526), by its slot and its keys at first: '' for none. */
  shortcutOf?(slot: string, initial?: string): string;
  /** Keys a component names (its own command's, an editor module's), as they are now (0526); as named if not known. */
  shownKeys?(keys: string): string;
  /** Do a feature's `editor` command in the open document (its `editor.plugins` contribution's `commands`). */
  editorShown?(): boolean;
  runEditorCommand?(feature: string, id: string): boolean | undefined;
  /** What the open workspace's host runs, and where (0368): `kuraa.running`'s (1000 M2). */
  runInfo?(): RunInfo | undefined;
  /** The workspace is shared through a server, where pages can be published from it (0268, 0328). */
  shared?(): boolean;
  /** A feature's marks on files changed (0093): navigation asks for them again. */
  marksChanged?(): void;
  /** A workspace file's type, as the client opens it (0123). */
  typeOf(path: string): DocumentType | undefined;
  /** Navigation's order and place, and ＋'s new document, for every feature (0147). */
  order?(folder: string): string[] | null;
  /** A folder's own icon (1131), and it set. */
  folderIcon?(folder: string): string | null;
  setFolderIcon?(folder: string, icon: string | null): Promise<void>;
  place?(path: string, folder: string, names: string[]): Promise<boolean>;
  newFile?(folder?: string): Promise<string | null>;
  addFiles?(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
  deleteFile?(path: string): Promise<(() => Promise<void>) | null>;
  /** A file shown by its format's view inside a contribution (0417 §3: `shown.view`). */
  shownView?(): ShownView | null;
  /** What this device offers (0369): the shell's services, and the browser's. */
  platform?(): Platform;
  /** How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state`); none where not given (a test's). */
  syncState?(): SyncStateService | null;
  /** The device's notifications (1114 §2: `kuraa.page.notifications`); none where not given (a test's). */
  notifications?(): PageNotificationsService | null;
  /** Documents' rooms (0423 §4: `kuraa.rooms`), the core's, as a page part is given them; none where not given (a test's). */
  rooms?(): RoomsService | null;
  /** What a document's format does in an editor, and block renderers (0423 §4: `kuraa.formats`, `kuraa.blocks`). */
  formatsService?(): FormatsService | null;
  blocksService?(): BlocksService | null;
  /** A link followed as ⌘-click does (the `openLink` slot's provider, else the core's: a web address, a file). */
  followLink?(href: string, from: string | null): void;
}

/**
 * A slot as Settings offers it (0417 §7): its name, whose it is to choose (the workspace's, or this device's), what
 * fills it (each by what a choice names: a feature's id, a navigation surface's), and the one used now.
 */
export interface SlotOffer {
  slot: WorkspaceSlot | DeviceSlot;
  scope: 'workspace' | 'device';
  candidates: { id: string; label: string }[];
  /** The one used now: the one chosen where it is a candidate, else the first. */
  used: string;
}

/** The slots Settings offers a choice for in one scope (0417 §7): those more than one feature fills; one, or none, offers none. */
export const offeredSlots = (offers: readonly SlotOffer[], scope: SlotOffer['scope']): SlotOffer[] => offers.filter((o) => o.scope === scope && o.candidates.length > 1);

export function useFeatureHost(o: FeatureHostOptions) {
  const { api, ready } = o;
  // The host the page shows, said to feature-ui's cache (0524): what a component's part reads through useForHost is
  // kept under it, so an answer from the workspace shown before never lands on this one's.
  const stopShowingHost = showHost(() => api.value);

  const messages = new FeatureMessages();
  const momentListeners = new Set<(m: Moment) => void>();
  const { clients, stop: stopClients } = useComponentClients(o);
  const { status, known, personChosen, personIn, personHere, choices, workspaceSlots, load, settled, statusNow, scoped, turn, setPersonHere, stop: stopStatus } = useFeatureStatus(o);

  // `kuraa.code` asks Running code's service of runners while it is in use (1000 M2), as other parts would.
  const { coreHost, toolsChanged, codeChanged, codeServiceChanged, historyChanged } = useCoreHost(o, { codeRunner: () => contexts.service(CODE_RUNNER) as CodeRunnerLike | null });
  const app: FeatureApp = {
    api: () => api.value,
    person: () => o.person(),
    notify: (text, kind, options) => o.notify(text, kind, options),
    window: o.window,
    openSurface: (id, arg, how) => openSurface(id, arg, how),
    closeSurface: (id) => closeSurface(id),
    setPageAlone: (on) => setPageAlone(on),
    pageAlone: () => pageAlone.value,
    onPageAlone: (fn) => {
      pageAloneListeners.add(fn);
      return () => pageAloneListeners.delete(fn);
    },
    openFile: (p, at, how) => o.openFile(p, at, how),
    commandList: () => o.commandList?.() ?? [],
    onCommandListChange: (fn) => o.onCommandListChange?.(fn) ?? (() => undefined),
    moment: (m) => moment(m),
    // Moments told to every part in use (0369: haptics).
    onMoment: (fn) => {
      momentListeners.add(fn);
      return () => momentListeners.delete(fn);
    },
    budget: () => o.budget?.() ?? SPEND,
    onBudget: (fn) => o.onBudget?.(fn) ?? (() => undefined),
    openMatch: (p, target) => o.openMatch(p, target),
    files: () => o.files?.() ?? [],
    recentFiles: () => o.recentFiles?.() ?? [],
    notYours: (p) => o.notYours?.(p) ?? false,
    mayMakeIn: async (folder) => (await o.mayMakeIn?.(folder)) ?? true,
    elsewhere: () => o.elsewhere?.() ?? null,
    onFilesChange: (fn) => o.onFilesChange?.(fn) ?? (() => undefined),
    host: coreHost,
    explain,
    keyLabel: (keys: string) => keyLabel(shownKeys(keys)),
    moveFile: (from, to) => o.moveFile(from, to),
    showFolder: (folder, view, how) => o.showFolder?.(folder, view, how) ?? false,
    showFiles: (paths, view, how) => o.showFiles?.(paths, view, how) ?? false,
    showPage: (feature, page, arg, opts) => o.showPage?.(feature, page, arg, opts) ?? false,
    shownPage: (feature) => o.shownPage?.(feature) ?? null,
    waysToOpen: () => o.waysToOpen?.() ?? [],
    openWhenMade: (title, made, how) => o.openWhenMade?.(title, made, how),
    openSettings: (place) => o.openSettings?.(place),
    mayMakeWorkspace: () => o.mayMakeWorkspace?.() ?? false,
    newWorkspace: async (name) => (await o.newWorkspace?.(name)) ?? null,
    filesChanged: () => o.filesChanged?.(),
    marksChanged: () => o.marksChanged?.(),
    marks: (p) => fileMarks(p),
    typeOf: (p) => o.typeOf(p),
    changed: () => void load(),
    // Components' own points (0146): what the page parts in use bring, each guarded.
    // Only where its manifest provides the point, and from those whose manifests name it (0403).
    contributions: (feature, point) => contributionsFor(feature, statusNow.value.find((s) => s.id === feature.id)?.points ?? ownPoints(feature.id), point, features.value, (from, e) => {
      console.error(`[kuraa] ${from}: its contribution to ${point.id} failed; taken as saying nothing`, e);
    }),
    onContributions: (feature, fn) => {
      const set = contributionListeners.get(feature) ?? new Set();
      set.add(fn);
      contributionListeners.set(feature, set);
      return () => set.delete(fn);
    },
    // A folder's own text (0147): as the slot's provider says (0417 §7).
    folderText: (folder, names) => {
      const p = provider('folderText');
      if (!p) return null;
      try {
        const name = p.given.folderText(folder, names);
        return typeof name === 'string' && names.includes(name) ? name : null;
      } catch (e) {
        console.error(`[kuraa] the feature ${p.active.feature.id} failed to say a folder's text`, e);
        return null;
      }
    },
    // The kind of a folder's new documents (1143): by its extension, as the slot's provider says.
    newExtension: (folder) => {
      const p = provider('draftText');
      try {
        const extension = p?.given.extension(folder);
        return typeof extension === 'string' ? extension : null;
      } catch (e) {
        slotFailed(p!.active.feature.id, 'draftText', e);
        return null;
      }
    },
    youSettings: (feature) => o.you?.get(feature) ?? {},
    setYouSettings: (feature, settings) => o.you?.set(feature, settings),
    onYouSettings: (fn) => o.you?.on(fn) ?? (() => undefined),
    order: (folder) => o.order?.(folder) ?? null,
    folderIcon: (folder) => o.folderIcon?.(folder) ?? null,
    setFolderIcon: async (folder, icon) => o.setFolderIcon?.(folder, icon),
    place: async (path, folder, names) => (await o.place?.(path, folder, names)) ?? false,
    newFile: async (folder) => (await o.newFile?.(folder)) ?? null,
    addFiles: async (folder, files, paths, emptyFolders) => (await o.addFiles?.(folder, files, paths, emptyFolders)) ?? [],
    deleteFile: async (path) => {
      if (!o.deleteFile) throw new Error('Files cannot be deleted from here.');
      return o.deleteFile(path);
    },
    shownView: () => o.shownView?.() ?? null,
    platform: () => o.platform?.() ?? NO_PLATFORM,
    syncState: () => o.syncState?.() ?? null,
    notifications: () => o.notifications?.() ?? null,
    rooms: () => o.rooms?.() ?? null,
    formats: () => o.formatsService?.() ?? null,
    blocks: () => o.blocksService?.() ?? null,
    // A slot's provider as a part is given it, guarded as a contribution is (1000 K4): one that throws or rejects, a
    // citing one say, gives nothing for that call, said once, and the part asking goes on (the editor opens its document).
    provider: (slot) => {
      const p = provider(slot);
      return guarded(slotProvided(slot, p?.given ?? null), (e) => slotFailed(p!.active.feature.id, slot, e)) as never;
    },
    // The layer over an editor (0417 §2), in the element it gives: its frames the shell's (editorLayer.ts).
    overEditor: (element, view) => editorLayer(view, element).stop,
    openLink: (href, from) => o.followLink?.(href, from),
    editorCommands: () => editorCommandList.value,
    onEditorCommandsChange: (fn) => watch(() => JSON.stringify(editorCommandList.value), () => fn()),
  };
  /** Told, by feature, when the page parts in use change, so contributions to its points may have (0146). */
  const contributionListeners = new Map<string, Set<() => void>>();
  // The page parts in use offer each other services (0298): those of `features`, as they stand when one is asked for.
  const contexts = new FeatureContexts(app, messages, () => statusNow.value, (): readonly ActiveFeature[] => features.value);

  /** The page parts in use: the workspace's on for it; those for you and this device as switched (0592). */
  const features = computed((): ActiveFeature[] => activeFeatures(clients(), statusNow.value, contexts, choices.value));

  // Slots (0417 §7): one contribution at a time, the one chosen in Settings (the workspace's, or this device's for its
  // own), else the first in use (Kuraa's own, listed first).
  /** What is chosen for a slot: the device's for its own (navigation, pop-up menus), else the workspace's. */
  const chosenFor = (slot: WorkspaceSlot | DeviceSlot): string | undefined => (isDeviceSlot(slot) ? o.device?.slots()[slot] : workspaceSlots.value[slot]);
  /** The one provider of a page's slot used now (0417 §7). */
  /** A folder's text (1000 K10): one choice for both halves, as the host makes it. */
  const folderTextChoice = () => folderTextFrom(statusNow.value, (s) => s.on && chosenOn(s, choices.value), providersFor(features.value, 'folderText').map((p) => p.active.feature.id), chosenFor('folderText'));
  /** A slot's provider: the chosen, else the first; a folder's text this page's half of the one used for both, if it fills it. */
  const provider = <K extends Exclude<Slot, 'themeEditor'>>(slot: K): Provider<K> | null => {
    if (slot !== 'folderText') return providerFor(features.value, slot, chosenFor(slot));
    const { used } = folderTextChoice();
    return (providersFor(features.value, 'folderText').find((p) => p.active.feature.id === used) ?? null) as Provider<K> | null;
  };
  /** A slot's provider failed as a part asked it: said once for each provider and slot. */
  const slotFailures = new Set<string>();
  const slotFailed = (id: string, slot: string, e: unknown) => {
    if (slotFailures.has(`${id}:${slot}`)) return;
    slotFailures.add(`${id}:${slot}`);
    console.error(`[kuraa] the feature ${id} failed as the provider of ${slot}: taken as giving nothing`, e);
  };
  /** Citing (0177) as the slot's provider gives it, for the editors: none where none does. */
  const citing = computed(() => slotProvided('citing', provider('citing')?.given ?? null));
  /** The page parts in use, for their parts of Settings: since 0592 those in use, as none is hidden for one person. */
  const forSettings = features;
  /** Those whose function threw, and why, in a line: not started again (at every change) until they go out of use and come back. */
  const failedToStart = shallowRef<ReadonlyMap<string, string>>(new Map());
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it, for Settings › Components. */
  // With what the shell refused of each (0417 §2: keys others have, surfaces it cannot place), and why its page part
  // could not start (1000 K2).
  const relations = computed(() => {
    const out = featureRelations(statusNow.value, clients(), choices.value, contexts.platform(), formatPoints.value);
    for (const r of refusals.value) out.get(r.feature)?.refused.push(r.text);
    for (const [id, why] of failedToStart.value) {
      const at = out.get(id);
      if (at) at.couldNotStart = why;
    }
    return out;
  });
  // The page parts in use changed, or what one contributes (made as it starts: 0417 §3), or one's settings (what it
  // draws in a document may follow them: the editor read its points so as the client's, 0423 step 2): those that listen
  // are told, as what is contributed to their points may have.
  const contributionsSeen = new WeakMap<object, number>();
  let contributionsMade = 0;
  const contributionsKey = (f: ActiveFeature): string => {
    const list = f.feature.contributes;
    let n = contributionsSeen.get(list);
    if (n === undefined) contributionsSeen.set(list, (n = ++contributionsMade));
    return `${f.feature.id}#${n}#${JSON.stringify(f.status.settings ?? {})}`;
  };
  watch(() => features.value.map(contributionsKey).join(' '), () => {
    const inUse = new Set(features.value.map((f) => f.feature.id));
    for (const [id, set] of contributionListeners) {
      if (!inUse.has(id)) continue;
      for (const fn of [...set]) {
        try { fn(); } catch (e) { console.error(`[kuraa] the feature ${id} failed on contributions changing`, e); }
      }
    }
  });

  // The page alone (0120): asked by a component (composition mode); the app hides all else and goes full screen.
  const pageAlone = ref(false);
  const pageAloneListeners = new Set<(on: boolean) => void>();
  function setPageAlone(on: boolean) {
    if (on && !(o.editorShown?.() ?? o.documentShown()) && !o.versionShown?.()) return;
    if (pageAlone.value === on) return;
    pageAlone.value = on;
    for (const fn of [...pageAloneListeners]) {
      try {
        fn(on);
      } catch (e) {
        console.warn('[kuraa] a component did not take the page alone changing', e);
      }
    }
  }

  const {
    surfacesRead, surfaces, surfaceById, findPanel, panelHere, panelNarrow,
    sidePanel, inspectorPanel, overPanels, dialogPanels, footPanels, askPanel, closePanel, panelOpen,
    openSurface, closeSurface, surfaceOpen,
  } = usePanels(o, { features, navigation: () => navigation.value });
  /** The workspace's search (0156): the slot's provider (0417 §7). Navigation draws its field, and shows what it finds. */
  const search = computed(() => {
    const p = provider('search');
    return p ? { active: p.active, spec: p.given } : null;
  });
  const searchAskedListeners = new Set<() => void>();
  /** Its keys pressed (⇧⌘F): navigation puts the cursor in its field. */
  function askSearch() {
    tell(searchAskedListeners, 'the search being asked for');
  }
  function onSearchAsked(fn: () => void): () => void {
    searchAskedListeners.add(fn);
    return () => searchAskedListeners.delete(fn);
  }
  const viewAskedListeners = new Set<(key: string) => void>();
  /** A navigation view's keys pressed (0176): navigation shows it, by `feature:view`. */
  function askView(key: string) {
    for (const fn of [...viewAskedListeners]) {
      try {
        fn(key);
      } catch (e) {
        console.error('[kuraa] a component failed on a view being asked for', e);
      }
    }
  }
  function onViewAsked(fn: (key: string) => void): () => void {
    viewAskedListeners.add(fn);
    return () => viewAskedListeners.delete(fn);
  }
  /** What the search finds for what is in the field, drawn into an element; how to take it down. */
  function mountSearch(element: HTMLElement, field: SearchField): () => void {
    const s = search.value;
    if (!s) return () => {};
    try {
      return s.spec.mount(element, field);
    } catch (e) {
      console.error(`[kuraa] the feature ${s.active.feature.id}'s search failed to draw`, e);
      return () => {};
    }
  }
  /** The workspace's surfaces beside the document with an icon: offered as buttons where navigation is (0089, 0417 §2). */
  const panelButtons = computed(() => surfaces.value
    .filter(({ surface: x }) => x.place.region === 'beside' && (x.about ?? 'workspace') === 'workspace' && x.icon)
    .map(({ active, surface: x }) => ({ feature: active.feature.id, id: `${SURFACE}${x.id}`, label: x.label, keys: commands.value.find((c) => c.surface === x.id)?.keys, icon: x.icon! })));

  const { commands, claimed, shownKeys, editorCommandList, runCommand, commandKey, typedKeys, featureCommandList, menuLines, menuItems, documentMenu, shownFileMenu, fileMenu, ofKind, help } = useFeatureCommands(o, { features, search, surfaces, surfaceById, findPanel, panelHere, openSurface, closeSurface, surfaceOpen, askSearch, askView });
  const saidSurface = new Set<string>();
  /** What is refused of the features' contributions to the shell's other points (its views among them), the editor's and file marks. */
  const pointsRefused = computed(() => pointRefusals(features.value));
  watch(() => [...surfacesRead.value.refused, ...pointsRefused.value], (refused) => {
    for (const r of refused) {
      const k = `${r.feature}:${r.text}`;
      if (saidSurface.has(k)) continue;
      saidSurface.add(k);
      console.warn(`[kuraa] the feature ${r.feature}: ${r.text}`);
    }
  }, { immediate: true });
  /** What the shell refused of each feature in use (0417 §2), in words: keys something else has, surfaces it cannot place. */
  const refusals = computed((): Refusal[] => [
    // What was left out of what a part gave as it started (1000 K2), said in the console as it was.
    ...features.value.flatMap((f) => f.feature.leftOut.map((text) => ({ feature: f.feature.id, text }))),
    ...surfacesRead.value.refused,
    ...pointsRefused.value,
    ...claimed.value.refused.map(({ command: c, by }) => ({ feature: c.feature, text: S.features.keysRefused(keyLabel(c.keys!), c.label, by) })),
  ]);
  /**
   * A menu of the page's drawn another way (0369, step 4: the System pop-up menus): by the slot's provider (0417 §7, this
   * device's choice); null where none draws it (the page draws it). `settled` (1017): once a press says it is a menu's.
   */
  function drawMenu(menu: PopupMenu, settled?: Promise<boolean> | null): Promise<string | null> | null {
    const p = provider('popupMenus');
    if (!p) return null;
    // One with a heading or a note only where the device's menus have them (1017: an iPhone's); else the page's own.
    if (menu.items.some((i) => i?.line) && !contexts.platform().serves('popupMenus', '1.4')) return null;
    if (settled) {
      return settled.then((is) => {
        const drawn = is ? drawMenu(menu) : Promise.resolve(null);
        if (!drawn) throw new Error('Not a menu the system draws.');
        return drawn;
      });
    }
    try {
      return p.given.draw(menu) ?? null;
    } catch (e) {
      console.error(`[kuraa] the feature ${p.active.feature.id} could not draw a menu`, e);
      return null;
    }
  }
  /** Whether the system draws the page's menus here (1154): its own Paste in one is done by it, files and all. */
  const systemMenus = () => !!provider('popupMenus');
  /** A moment a person may feel (0369, step 4: haptics), the core's or a feature's: every part in use told of it (`onMoment`). */
  function moment(m: Moment): void {
    for (const fn of [...momentListeners]) {
      try {
        fn(m);
      } catch (e) {
        console.error('[kuraa] a feature failed on a moment', e);
      }
    }
  }
  /** Lines features add to the ⋯ menu's foot (`editor.footer`), above whether it is saved (0094: its word count). */
  function documentFooter(path: string, type: DocumentType, source: boolean, doc: OpenDocument | null): FooterLine[] {
    return contributedTo(features.value, EDITOR_FOOTER).flatMap(({ active, value }) => {
      try {
        const line = value.line({ path, type, source, view: () => doc?.view() ?? null, header: () => doc?.header() ?? null });
        return line ? [line] : [];
      } catch (e) {
        console.error(`[kuraa] the feature ${active.feature.id} could not add to the menu's foot`, e);
        return [];
      }
    });
  }
  /** Header fields the features in use keep for themselves (0182): not listed in Document settings' fields, as their manifests say (`header.own`, 0417). */
  function ownHeaderFields(): string[] {
    return [...new Set(features.value.flatMap((f) => f.status.header?.own ?? []))];
  }
  /** Header fields a past version restored keeps as they are now (0182), as the features in use say (`header.kept`). */
  function restoreKeeps(): string[] {
    return [...new Set(features.value.flatMap((f) => f.status.header?.kept ?? []))];
  }
  /** A link followed in a document, offered to the slot's provider first (0182; 0417 §7): whether it took it. */
  function openLink(href: string, from: string | null): boolean {
    const p = provider('openLink');
    if (!p) return false;
    try {
      return p.given.openLink(href, from) === true;
    } catch (e) {
      console.error(`[kuraa] the feature ${p.active.feature.id} could not follow a link`, e);
      return false;
    }
  }
  /** Features' marks on a file or folder (0093; `kuraa.file-marks`, 0417 §6), for whatever shows files. */
  function fileMarks(path: string): FileMark[] {
    return contributedTo(features.value, KURAA_FILE_MARKS).flatMap(({ active, value }) => {
      try {
        const m = value.mark(path);
        return m ? [m] : [];
      } catch (e) {
        console.error(`[kuraa] the feature ${active.feature.id} could not mark a file`, e);
        return [];
      }
    });
  }

  const { shownFile, shownMenu, offerActions } = useShownFrame({ api, features, menu: (at, items) => o.window.menu(at, items) });

  /** A page part's points as its manifest passed with it says them (Kuraa's own), for before the host has said. */
  const manifestPoints = computed(() => {
    const out = new Map<string, FeaturePoints>();
    for (const m of (o.manifests?.() ?? []) as readonly ManifestPoints[]) {
      const points: FeaturePoints = { requires: { ...m.requires }, uses: { ...m.uses }, provides: { ...m.provides }, may: [...(m.may ?? [])] };
      for (const id of m.brings?.features ?? []) out.set(id, points);
    }
    return out;
  });
  const ownPoints = (id: string): FeaturePoints | undefined => manifestPoints.value.get(id);
  /**
   * The formats' own points (0906), as the manifests passed say them (Kuraa's own: format-pandoc's
   * `format-pandoc.callouts`), by the format's component: a format runs no part, so the page gathers their contributions
   * for it (`formatContributions`), and they are not taken for points no feature here offers.
   */
  const formatPoints = computed(() => {
    const out = new Map<string, FeaturePoints & { label?: string }>();
    for (const m of (o.manifests?.() ?? []) as readonly (ManifestPoints & { id?: string; label?: string })[]) {
      if (!m.brings?.formats?.length || !m.id || !Object.keys(m.provides ?? {}).length) continue;
      out.set(m.id, { requires: { ...m.requires }, uses: { ...m.uses }, provides: { ...m.provides }, may: [...(m.may ?? [])], ...(m.label ? { label: m.label } : {}) });
    }
    return out;
  });
  /** The contributions of the page parts in use to a format's own point (0906): none for a point no format here provides. */
  const formatContributions = <T>(point: ContributionPoint<T>): Contributed<T>[] => {
    const owner = pointOwner(point.id);
    const points = formatPoints.value.get(owner);
    if (!points || !providesPoint(points, point)) return [];
    return contributionsFor({ id: owner }, points, point, features.value, (from, e) => {
      console.error(`[kuraa] ${from}: its contribution to ${point.id} failed; taken as saying nothing`, e);
    });
  };

  const { startable, navigationSurfaces, navigation, layoutFailed, layoutCouldNotDraw, fallback, views } = useFeatureNavigation({
    settled, ready, features, clients, contexts, ownPoints, surfaces, chosen: () => chosenFor('navigation'),
  });

  // Page parts in use are started, and stopped when they go out of use or another workspace opens: their own close,
  // then every subscription made through the context they were started with (0189). Each by its record, not its id
  // alone: a newer version of one of the app's own, from the catalogue (0944), comes after the one built in was started,
  // and is started in its place, that one stopped first (1034); so too where the one before could not start.
  const activated = new Map<string, { feature: RunningFeature; stop: () => void }>();
  const failedAs = new Map<string, RunningFeature>();
  const stop = (id: string, fn: () => void) => {
    try { fn(); } catch (e) { console.error(`[kuraa] the feature ${id} did not stop cleanly`, e); }
  };
  watch(startable, (list) => {
    const keep = new Set<string>();
    const failed = new Map(failedToStart.value);
    for (const f of list) {
      const id = f.feature.id;
      keep.add(id);
      const before = activated.get(id);
      if (before && before.feature !== f.feature) {
        activated.delete(id);
        stop(id, before.stop);
      }
      if (failedAs.get(id) !== f.feature) failed.delete(id);
      if (activated.has(id) || failed.has(id)) continue;
      try {
        activated.set(id, { feature: f.feature, stop: f.feature.start(f.ctx) });
      } catch (e) {
        console.error(`[kuraa] the feature ${id} could not start`, e);
        // Its error's first line, for its page in Settings.
        failedAs.set(id, f.feature);
        failed.set(id, (e instanceof Error ? e.message : String(e)).trim().split('\n')[0]!.trim());
      }
    }
    for (const [id, was] of [...activated]) {
      if (keep.has(id)) continue;
      activated.delete(id);
      stop(id, was.stop);
    }
    for (const id of [...failed.keys()]) if (!keep.has(id)) failed.delete(id);
    if (failed.size || failedToStart.value.size) failedToStart.value = failed;
    // Running code's service of runners (1000 M2) come or gone with its part: `kuraa.code` asks the one there is now.
    codeServiceChanged();
  }, { immediate: true });
  function dispose() {
    stopShowingHost();
    stopStatus();
    stopClients();
    for (const [id, was] of activated) stop(id, was.stop);
    activated.clear();
    failedAs.clear();
    failedToStart.value = new Map();
  }
  /**
   * The slots as Settings offers them (0417 §7), each with what may fill it: a page's provider, the features in use that
   * fill it; a host's one-answer point, the features on whose manifests name it (the host asks them); the folder's text,
   * either; navigation, the surfaces in its region. The used one is the chosen, where it is among them, else the first.
   */
  const slotOffers = computed((): SlotOffer[] => {
    const label = (id: string) => statusNow.value.find((s) => s.id === id)?.label ?? id;
    const byFeature = (ids: string[]) => [...new Set(ids)].map((id) => ({ id, label: label(id) }));
    const onNaming = (point: string) => status.value.filter((s) => s.on && namesPoint(s.points, point)).map((s) => s.id);
    const offer = (slot: WorkspaceSlot | DeviceSlot, candidates: { id: string; label: string }[]): SlotOffer => {
      const chosen = chosenFor(slot);
      return { slot, scope: isWorkspaceSlot(slot) ? 'workspace' : 'device', candidates, used: candidates.find((c) => c.id === chosen)?.id ?? candidates[0]?.id ?? '' };
    };
    const page = (slot: 'popupMenus' | 'citing' | 'search' | 'openLink' | 'folderText') => providersFor(features.value, slot).map((p) => p.active.feature.id);
    return [
      offer('navigation', navigationSurfaces.value.map((n) => ({ id: n.id, label: n.surface.label }))),
      offer('popupMenus', byFeature(page('popupMenus'))),
      offer('search', byFeature(page('search'))),
      offer('citing', byFeature(page('citing'))),
      offer('openLink', byFeature(page('openLink'))),
      offer('folderText', byFeature(folderTextChoice().candidates)),
      ...(['compileFolder', 'draftText', 'renderLinks', 'sendBack'] as const).map((slot) => offer(slot, byFeature(onNaming(HOST_SLOT_POINTS[slot]!)))),
    ];
  });
  /** Choose what a slot takes (0417 §7): the workspace's, for everyone in it; this device's, kept on it. */
  async function setSlot(slot: WorkspaceSlot | DeviceSlot, chosen: string | null): Promise<void> {
    if (isDeviceSlot(slot)) {
      await o.device?.setSlot(slot, chosen);
      return;
    }
    const at = api.value;
    const slots = await at.setSlot(slot, chosen, o.person());
    if (at === api.value) workspaceSlots.value = slots;
  }

  /** What the features in use open in tabs (0417 §1: `shell.tabs`). */
  // A document's surface from what is started (0423 §2: the editor's part runs before the host has said, so a document
  // restored over a reload is drawn at once); folders' views and pages from what is in use.
  const tabs = computed(() => {
    if (!ready.value) return { folders: [], pages: [], documents: [] };
    const inUse = tabsOf(features.value);
    return settled.value ? inUse : { ...inUse, documents: tabsOf(startable.value).documents };
  });
  /** Views of a folder for the main area (0096), by `feature:view`, from the features in use. */
  const folderViews = computed(() => tabs.value.folders);
  /** The pages features show in the main area (0179), each by its feature's id and its own. */
  const pages = computed(() => tabs.value.pages);
  /** The surfaces features give to open documents in a tab (0423 §2, 0434 §5: `shell.document-surface`), after Kuraa's own editor. */
  const documentTabs = computed(() => tabs.value.documents.map((d) => d.tab));
  /** The features whose surfaces open documents: the only one may not be turned off (0423 §2). */
  const documentSurfaceOwners = computed(() => [...new Set(tabs.value.documents.map((d) => d.active.feature.id))]);
  /** The component to turn on where none in use opens a document (0613 §4.8): Settings › Components is opened at it. */
  const documentSurfaceOffered = computed(() => surfaceToTurnOn(statusNow.value, new Set(features.value.map((f) => f.feature.id)), [...manifestPoints.value.keys()], (s) => s.points ?? ownPoints(s.id)));

  return {
    status, known, personChosen, personIn, personHere, setPersonHere, choices, scoped, load, turn, messages, coreHost, toolsChanged, codeChanged, historyChanged,
    slotOffers, setSlot, citing,
    features, forSettings, relations, formatContributions, dispose,
    sidePanel, inspectorPanel, overPanels, dialogPanels, footPanels, askPanel, closePanel, panelOpen, panelButtons, pageAlone, setPageAlone,
    search, askSearch, onSearchAsked, mountSearch, onViewAsked,
    commands, commandKey, typedKeys, menuItems, menuLines, runCommand,
    documentMenu, shownFileMenu, documentFooter, drawMenu, systemMenus, featureCommandList, moment, fileMenu, ofKind, fileMarks, help, shownFile, shownMenu, offerActions, openLink, restoreKeeps, ownHeaderFields,
    navigation, fallback, layoutFailed, layoutCouldNotDraw, views, folderViews, pages, documentTabs, documentSurfaceOwners, documentSurfaceOffered,
    surfaces, openSurface, closeSurface, surfaceOpen, panelNarrow,
    // Which file is a folder's own text (0147), as components are told it: for the way back from a document (0574).
    folderText: app.folderText,
    newExtension: app.newExtension,
  };
}

/** What a manifest passed with the page parts says of a feature's points (0403). */
interface ManifestPoints {
  brings?: { features?: readonly string[]; formats?: readonly string[] };
  requires?: { readonly [point: string]: string };
  uses?: { readonly [point: string]: string };
  provides?: { readonly [point: string]: string };
  may?: readonly string[];
}


export type FeatureHost = ReturnType<typeof useFeatureHost>;
