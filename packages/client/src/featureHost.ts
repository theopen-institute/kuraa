// The features at work in the page (0082, 0087, 0089, 0091; 0417 §3): how each the host has stands for the open
// workspace, which this person hid, the page parts in use with what each is given, and everything drawn from what they
// contribute (their surfaces, menu items, help lines, navigation and views, and what they show on a past version).
// App.vue only places what this gives it.
//
// Each feature has one context for as long as the page is open (FeatureContexts): how features stand changing is read
// through it, never by making it anew, so a surface or view drawn stays drawn and a part started stays started.
import { isBlockRenderer, isFormat, type Format } from '@kuraa-writer/format-kit';
import { addBlockRenderer } from './blockDrawings.js';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import { NO_PLATFORM, type Platform } from '@kuraa-writer/platform-kit';
import { KURAA_FILE_MARKS, SHELL_MENUS_2, SHELL_VIEWS, browserStorage, isPage, type Page, type CodeSession, type CoreHost, type FileMark, type NavigationFile, type Elsewhere, type FeatureMenuEntry, type FeatureMenuItem, type FeatureStatus, type MatchTarget, type OpenIn, type PaletteCommand, type Person, type SearchField, type SettingsPlace, type Surface, type SurfaceFrame, type SurfaceNarrow, type WindowClosing, type DocumentMenuContext, type FeaturePoints, type OpenDocument, type RoomsService, type BlocksService, type NameInFiles, type DocumentRunner, type EditorCommand, type FormatsService, type Room } from '@kuraa-writer/page-kit';
import { HOST_SLOT_POINTS, servicesByName, isDeviceSlot, isWorkspaceSlot, type DeviceSlot, type FeatureSettings, type Json, type SlotChoices, type WorkspaceSlot } from '@kuraa-writer/feature-kit';
import { type SyncStateService } from '@kuraa-writer/page-kit';
import { claimKeys, commandHelp, commandSlot, commandsOf, isCommandItem, isMenuNote, menuItem, normalKeys, type BoundCommand, type KeyOwner, type MenuLine } from './commands.js';
import type { FilePlaces, FileSelection } from '@kuraa-writer/format-kit';
import type { EditorView } from 'prosemirror-view';
import type { HostApi } from './api.js';
import { EDITOR_FOOTER, SHOWN_PLACES, type FooterLine, type ShownParts, type ShownView } from '@kuraa-writer/editor/contract';
import { contributedTo, contributes, ownTo, pointRefusals, providerFor, providersFor, slotProvided, surfaceToTurnOn, tabsOf, type Slot } from './pointsInUse.js';
import { activeFeatures, FeatureContexts, featureRelations, FeatureMessages, loadHiddenFeatures, contributionsFor, namesPoint, pageFeatures, saveHiddenFeatures, type ActiveFeature, type FeatureApp, type FeatureChoices, type RunningFeature, type ShellWindow } from './features.js';
import { loadPersonFeatures, savePersonFeatures, type DeviceFeatures } from './featureScopes.js';
import type { HubApi } from './hubApi.js';
import { isNarrow, narrowForm, readSurfaces, type PanelPlace, type PlacedSurface, type Refusal, type SurfacePanel } from './surfaces.js';
import { editorLayer, editorLayers, layerFor } from './editorLayer.js';
import { explain } from './errors.js';
import { addChunkDrawer } from './code.js';
import { pageBackups } from './backupService.js';
import { makeQueryClient } from './forApi.js';
import { showHost } from '@kuraa-writer/feature-ui/queries';
import type { QueryClient } from '@tanstack/vue-query';
import { keyLabel, keyMatches } from './keys.js';
import { S } from './strings.js';
import type { ContextItem } from './ContextMenu.vue';
import type { PopupMenu } from '@kuraa-writer/platform-kit';
import { SPEND, type Budget, type Moment } from '@kuraa-writer/page-kit';
import { PAGE_SERVED, pageAsServed, unservedOnPage } from './pointsServed.js';


/** Kuraa's own render formats' names, for a host of an earlier release that does not say them (0196, step 9). */
const STANDARD_LABELS: Record<string, string> = { html: 'HTML', docx: 'Word', pdf: 'PDF', epub: 'EPUB' };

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
  person(): Person;
  /** The name a render's file gives as its author where the document names none (0458): yours, unless you turned it off. */
  author?(): string | null;
  /** Whether that name is put in (0458), shown and changed where you export (0484); none (a test's): never, unchanged. */
  nameInFiles?: NameInFiles;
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
  /** The workspace's files, as the file tree has them (0157), and being told when they change. */
  files?(): NavigationFile[];
  onFilesChange?(fn: () => void): () => void;
  /** The device's other workspaces, open, as a link may import a document of theirs (0415); null where there are none. */
  elsewhere?(): Elsewhere | null;
  moveFile(from: string, to: string): Promise<void>;
  /** Show a folder in the main area, in a folder view (0096, 0142): whether it was. */
  showFolder?(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /** A feature's page in the main area (0179), and the one shown. */
  showPage?(feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }): boolean;
  shownPage?(feature: string): { page: string; arg: Json } | null;
  /** Settings, opened at a place (0183). */
  openSettings?(place: SettingsPlace): void;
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
  runEditorCommand?(feature: string, id: string): boolean | undefined;
  /** The open document's code session (0092), if it runs code. */
  codeSession?(): CodeSession | null;
  /** The workspace is shared through a server, where pages can be published from it (0268, 0328). */
  shared?(): boolean;
  /** A feature's marks on files changed (0093): navigation asks for them again. */
  marksChanged?(): void;
  /** A workspace file's type, as the client opens it (0123). */
  typeOf(path: string): DocumentType | undefined;
  /** Navigation's order and place, and ＋'s new document, for every feature (0147). */
  order?(folder: string): string[] | null;
  place?(path: string, folder: string, names: string[]): Promise<boolean>;
  newFile?(folder?: string): Promise<string | null>;
  addFiles?(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
  deleteFile?(path: string): Promise<void>;
  /** A file shown by its format's view inside a contribution (0417 §3: `shown.view`). */
  shownView?(): ShownView | null;
  /** What this device offers (0369): the shell's services, and the browser's. */
  platform?(): Platform;
  /** How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state`); none where not given (a test's). */
  syncState?(): SyncStateService | null;
  /** Documents' rooms (0423 §4: `kuraa.rooms`), the core's, as a page part is given them; none where not given (a test's). */
  rooms?(): RoomsService | null;
  /** What a document's format does in an editor, and block renderers (0423 §4: `kuraa.formats`, `kuraa.blocks`). */
  formatsService?(): FormatsService | null;
  blocksService?(): BlocksService | null;
  /** A room's runner (0423 §4: `kuraa.code` 1.1), the core's, made with the room. */
  runnerOf?(room: Room): DocumentRunner | null;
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

/** A surface open as a panel (`surface:<id>`), how many times it has been asked for (0089), and what it was last opened with (0417 §2). */
type OpenPanel = { feature: string; panel: string; asks: number; arg?: Json };
/** A panel open that can be shown now, with its feature in use and its surface as a panel. */
export type ShownPanel = { active: ActiveFeature; panel: SurfacePanel; asks: number };

/** Where a surface is shown with the document, listed under Show in its ⋯ menu as panels beside it are (0417 §2). */
const SHOWN_BESIDE = new Set(['side', 'beside', 'over']);
/** The inspector open on this device (0210): `feature:surface:<id>`, or nothing. */
const INSPECTOR_KEY = 'kuraa:inspector';
function readInspector(): OpenPanel | null {
  const v = browserStorage().local.get(INSPECTOR_KEY);
  const at = v ? v.indexOf(':') : -1;
  return v && at > 0 ? { feature: v.slice(0, at), panel: v.slice(at + 1), asks: 0 } : null;
}

export function useFeatureHost(o: FeatureHostOptions) {
  const { api, ready } = o;
  // The host the page shows, said to feature-ui's cache (0524): what a component's part reads through useForHost is
  // kept under it, so an answer from the workspace shown before never lands on this one's.
  const stopShowingHost = showHost(() => api.value);

  // How each feature stands for the open workspace: asked when it opens, and again when told something changed.
  const status = shallowRef<FeatureStatus[]>([]);
  /** The host has said how features stand for this workspace. */
  const known = ref(false);
  /** The features this person hid before 0592, until they are carried over to their switches (hiddenAsChoices, in App). */
  const hidden = ref(loadHiddenFeatures());
  /** The features for you switched on or off (0417 §10), as this page has them: yours, kept as your settings are. */
  const personChosen = shallowRef<Record<string, boolean>>(loadPersonFeatures());
  /** Which features for you and for this device are switched on or off. */
  const choices = computed((): FeatureChoices => ({ person: personChosen.value, device: o.device?.choices() ?? {} }));
  /** How the features for you and for this device stand with no workspace open, as the hub says (0417 §10). */
  const scopedStatus = shallowRef<FeatureStatus[]>([]);
  /** What the open workspace chose for its slots (0417 §7), as its host says: asked with how features stand. */
  const workspaceSlots = shallowRef<SlotChoices>({});
  watch(() => o.hub?.() ?? null, (hub) => {
    if (!hub) return;
    hub.scopedFeatures().then((list) => {
      if ((o.hub?.() ?? null) === hub && list && JSON.stringify(list) !== JSON.stringify(scopedStatus.value)) scopedStatus.value = list;
    }, () => undefined);
  }, { immediate: true });
  const messages = new FeatureMessages();
  let asked = 0;
  /** Asking again after the host did not answer (0189): how long until then, and the timer. */
  let retryMs = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  async function load() {
    const at = api.value;
    const n = ++asked;
    clearTimeout(retry);
    let list: FeatureStatus[];
    let slots: SlotChoices;
    try {
      [list, slots] = await Promise.all([at.features(), at.slots()]);
    } catch (e) {
      // No answer is not "no features": what is drawn stays as it is (or as assumed, until the host has said), and the
      // host is asked again, a little later each time. Taken as none, every feature stopped, navigation went and every
      // open document was opened again, until something else happened to ask.
      if (at !== api.value || n !== asked) return;
      retryMs = Math.min(retryMs ? retryMs * 2 : 1000, 30_000);
      console.warn(`[kuraa] the host did not say how features stand; asking again in ${retryMs / 1000}s`, e);
      retry = setTimeout(() => {
        if (at === api.value && n === asked) void load();
      }, retryMs);
      return;
    }
    if (at !== api.value || n !== asked) return;
    retryMs = 0;
    // Only a change is taken: the same answer keeps what is drawn from it.
    if (JSON.stringify(list) !== JSON.stringify(status.value)) status.value = list;
    if (JSON.stringify(slots) !== JSON.stringify(workspaceSlots.value)) workspaceSlots.value = slots;
    known.value = true;
  }
  /**
   * Components' page parts the host serves (0196, step 6), loaded once each for this page: a module of this page's
   * origin (the only scripts its policy lets run), its default export a page part (definePage) or a list of them, which
   * import what the page shares (its import map). The app's own, built into the page, come first where both have an id.
   */
  const loaded = shallowRef<Record<string, Page>>({});
  /** The page modules loaded, or being loaded now: one that failed to load is taken off, to be tried again. */
  const tried = new Set<string>();
  /** Asking again for the page parts after the host did not list them or one did not load: as `load`'s (0189). */
  let clientsRetryMs = 0;
  let clientsRetry: ReturnType<typeof setTimeout> | undefined;
  // Each page part run as a record of 5.0's shape (0417 §3: its contributions, services and styles while it runs).
  const momentListeners = new Set<(m: Moment) => void>();
  const asFeature = pageFeatures();
  const clients = (): Record<string, RunningFeature> => Object.fromEntries(Object.entries({ ...loaded.value, ...o.clients() }).map(([id, page]) => [id, asFeature(page)]));
  async function loadClients(at: HostApi): Promise<void> {
    clearTimeout(clientsRetry);
    let list: { id: string; url: string; requires?: { [point: string]: string }; uses?: { [point: string]: string } }[];
    /** A part not loaded this time that may load another: asked again a little later each time, as `load` is. */
    let failed = false;
    try {
      list = await at.componentClients();
    } catch {
      failed = true;
      list = [];
    }
    const add: Record<string, Page> = {};
    const formats: Format[] = [];
    for (const { id, url, requires, uses } of list) {
      const href = new URL(url, at.baseUrl).href;
      if (tried.has(href)) continue;
      tried.add(href);
      // The core's points its manifest requires that this page does not serve, newest or an older major (0403: a page
      // may be another version than its host, the app's showing a server's; 0434 §2): its module not used, saying which.
      const unserved = unservedOnPage(requires);
      if (unserved.length) {
        console.warn(`[kuraa] the component ${id}'s page part was written for ${unserved.map(([p, v]) => `${p} ${v}`).join(', ')}; this page offers ${unserved.map(([p]) => `${p} ${PAGE_SERVED.offered[p] ?? `${PAGE_SERVED.served[p]?.join(', ')} alone`}`).join(', ')}: not used`);
        continue;
      }
      if (new URL(href).origin !== location.origin) {
        console.warn(`[kuraa] the component ${id}'s page part is not loaded: it is from another host than this page`);
        continue;
      }
      try {
        const mod = (await import(/* @vite-ignore */ href)) as { default?: unknown };
        const given = mod.default ?? mod;
        for (const f of Array.isArray(given) ? given : [given]) {
          if (isPage(f) && requires && !requires['kuraa.page']) {
            // Its manifest says its page part brings block renderers alone (0475): a page part it gives is not used.
            console.warn(`[kuraa] the component ${id}'s page module gives a page part (definePage), but its manifest does not require "kuraa.page": not used`);
          } else if (isPage(f)) {
            // A feature's page part (0417 §3: definePage).
            // In the majors its manifest names (0434 §4): through the translations where one is older than the newest.
            add[f.id] = pageAsServed(f, { requires, uses });
          } else if (isBlockRenderer(f)) {
            // A block renderer (0196, step 12): drawn in the editor from now on, where its version is one this page serves.
            addBlockRenderer(f, id);
          } else if (isFormat(f)) {
            // A format's page half (its type, and its editor or view); the services it offers other formats only those
            // under its component's id (0426 step 6), as a feature's.
            const services = f.services ? Object.fromEntries(Object.entries(servicesByName(f.services) ?? {}).filter(([name]) => name.startsWith(`${id}.`))) : undefined;
            formats.push(services ? { ...f, services } : f);
          } else console.warn(`[kuraa] the component ${id}'s page module gives something that is neither a page part (definePage), a format (defineFormat) nor a block renderer (defineBlockRenderer)`);
        }
      } catch (e) {
        // Not loaded (the host restarting, the network gone a moment): not taken as tried, so asked for again.
        tried.delete(href);
        failed = true;
        console.warn(`[kuraa] the component ${id}'s page module could not be loaded`, e);
      }
    }
    if (Object.keys(add).length) loaded.value = { ...loaded.value, ...add };
    if (formats.length && o.formats) o.formats.value = [...o.formats.value, ...formats];
    if (at !== api.value || !ready.value) return;
    if (!failed) {
      clientsRetryMs = 0;
      return;
    }
    clientsRetryMs = Math.min(clientsRetryMs ? clientsRetryMs * 2 : 1000, 30_000);
    clearTimeout(clientsRetry);
    clientsRetry = setTimeout(() => {
      if (at === api.value && ready.value) void loadClients(at);
    }, clientsRetryMs);
  }
  watch([api, ready], () => {
    clearTimeout(clientsRetry);
    clientsRetryMs = 0;
    if (ready.value) void loadClients(api.value);
  }, { immediate: true });

  watch([api, ready], () => {
    clearTimeout(retry);
    retryMs = 0;
    status.value = [];
    workspaceSlots.value = {};
    known.value = false;
    if (ready.value) void load();
  }, { immediate: true });

  /** Told when the host says a tool changed (downloaded, removed): components that follow tools (0089). */
  const toolListeners = new Set<() => void>();
  /** Told when the open document's code session is another (0092). */
  const codeListeners = new Set<() => void>();
  /** Told when the history may have a version more (DocumentService.onHistory, 0317). */
  const historyListeners = new Set<() => void>();
  function historyChanged() {
    for (const fn of [...historyListeners]) {
      try {
        fn();
      } catch (e) {
        console.warn('[kuraa] a component did not take the history changing', e);
      }
    }
  }
  const tell = (set: Set<() => void>, what: string) => {
    for (const fn of [...set]) {
      try {
        fn();
      } catch (e) {
        console.error(`[kuraa] a component failed on ${what}`, e);
      }
    }
  };
  const toolsChanged = () => tell(toolListeners, 'a tool changing');
  const codeChanged = () => tell(codeListeners, 'the code session changing');
  /** Your personal backups of the open workspace (0422), for the panel a feature draws. */
  const backups = pageBackups(() => api.value, o.queries ?? makeQueryClient());
  watch(api, () => backups.workspaceChanged());
  /** The host's own services, offered to components (0089, 0091): always the open workspace's. */
  const coreHost: CoreHost = {
    backups: backups.service,
    renders: {
      // Each format described (0196, step 9): as the host says, or, from a host of an earlier release, Kuraa's own as named here.
      info: async (p) => {
        const info = await api.value.renders(p);
        return { ...info, described: info.described ?? info.formats.map((id) => ({ id, label: STANDARD_LABELS[id] ?? id, extension: `.${id}`, mediaType: '' })) };
      },
      render: (p, format, compile, opts) => api.value.render(p, format, o.person(), compile, opts?.comments, o.author?.() ?? null),
      output: (p, format) => api.value.renderOutput(p, format),
      madeFrom: (p, format) => api.value.renderMadeFrom(p, format),
      nameInFiles: o.nameInFiles ?? { on: () => false, set: () => undefined, onChange: () => () => undefined },
    },
    documents: {
      setHeader: async (p, fields) => {
        await api.value.setHeader(p, fields, o.person());
      },
      history: async (p) => (await api.value.history(p)).map((c) => ({
        id: c.hash, date: c.date, author: { name: c.author, email: c.email }, coAuthors: c.coAuthors, path: c.path, kind: c.kind, subject: c.subject,
      })),
      saveVersion: async (p, name) => {
        await api.value.version(p, name);
        o.committed?.();
      },
      onHistory: (fn) => {
        historyListeners.add(fn);
        return () => historyListeners.delete(fn);
      },
    },
    code: {
      session: () => o.codeSession?.() ?? null,
      onSession: (fn) => {
        codeListeners.add(fn);
        return () => codeListeners.delete(fn);
      },
      drawChunks: (fn) => addChunkDrawer(fn),
      runner: (room) => o.runnerOf?.(room) ?? null,
    },
    // Pages published (0268): the Publish dialog a feature's (0328), who may publish the host's.
    publications: {
      offered: () => o.shared?.() ?? false,
      list: (p) => api.value.publications(p),
      publish: (p, update) => api.value.publish(p, update),
      unpublish: (p, id) => api.value.unpublish(p, id),
    },
    tools: {
      list: () => api.value.tools(),
      download: async (id) => {
        await api.value.downloadTool(id);
      },
      onChanged: (fn) => {
        toolListeners.add(fn);
        return () => toolListeners.delete(fn);
      },
    },
  };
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
    elsewhere: () => o.elsewhere?.() ?? null,
    onFilesChange: (fn) => o.onFilesChange?.(fn) ?? (() => undefined),
    host: coreHost,
    explain,
    keyLabel: (keys: string) => keyLabel(shownKeys(keys)),
    moveFile: (from, to) => o.moveFile(from, to),
    showFolder: (folder, view, how) => o.showFolder?.(folder, view, how) ?? false,
    showPage: (feature, page, arg, opts) => o.showPage?.(feature, page, arg, opts) ?? false,
    shownPage: (feature) => o.shownPage?.(feature) ?? null,
    openSettings: (place) => o.openSettings?.(place),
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
    youSettings: (feature) => o.you?.get(feature) ?? {},
    setYouSettings: (feature, settings) => o.you?.set(feature, settings),
    onYouSettings: (fn) => o.you?.on(fn) ?? (() => undefined),
    order: (folder) => o.order?.(folder) ?? null,
    place: async (path, folder, names) => (await o.place?.(path, folder, names)) ?? false,
    newFile: async (folder) => (await o.newFile?.(folder)) ?? null,
    addFiles: async (folder, files, paths, emptyFolders) => (await o.addFiles?.(folder, files, paths, emptyFolders)) ?? [],
    deleteFile: async (path) => {
      if (!o.deleteFile) throw new Error('Files cannot be deleted from here.');
      await o.deleteFile(path);
    },
    shownView: () => o.shownView?.() ?? null,
    platform: () => o.platform?.() ?? NO_PLATFORM,
    syncState: () => o.syncState?.() ?? null,
    rooms: () => o.rooms?.() ?? null,
    formats: () => o.formatsService?.() ?? null,
    blocks: () => o.blocksService?.() ?? null,
    provider: (slot) => slotProvided(slot, provider(slot)?.given ?? null) as never,
    // The layer over an editor (0417 §2), in the element it gives: its frames the shell's (editorLayer.ts).
    overEditor: (element, view) => editorLayer(view, element).stop,
    openLink: (href, from) => o.followLink?.(href, from),
    editorCommands: () => editorCommandList.value,
    onEditorCommandsChange: (fn) => watch(() => JSON.stringify(editorCommandList.value), () => fn()),
  };
  /** Told, by feature, when the page parts in use change, so contributions to its points may have (0146). */
  const contributionListeners = new Map<string, Set<() => void>>();
  /** The host has said how features stand for the open workspace. */
  const settled = computed(() => known.value && ready.value);
  /**
   * How features stand now: as the open workspace's host says, once it has; until then, and with none open, the features
   * for you and for this device as the hub says (0417 §10), so that those on run there too, and run on across a change of
   * workspace, as both list them.
   */
  const statusNow = computed(() => (settled.value ? status.value : scopedStatus.value));
  // The page parts in use offer each other services (0298): those of `features`, as they stand when one is asked for.
  const contexts = new FeatureContexts(app, messages, () => statusNow.value, (): readonly ActiveFeature[] => features.value);

  /** The page parts in use: the workspace's on for it; those for you and this device as switched (0592). */
  const features = computed((): ActiveFeature[] => activeFeatures(clients(), statusNow.value, contexts, choices.value));

  // Slots (0417 §7): one contribution at a time, the one chosen in Settings (the workspace's, or this device's for its
  // own), else the first in use (Kuraa's own, listed first).
  /** What is chosen for a slot: the device's for its own (navigation, pop-up menus), else the workspace's. */
  const chosenFor = (slot: WorkspaceSlot | DeviceSlot): string | undefined => (isDeviceSlot(slot) ? o.device?.slots()[slot] : workspaceSlots.value[slot]);
  /** The one provider of a page's slot used now (0417 §7). */
  const provider = <K extends Exclude<Slot, 'themeEditor'>>(slot: K) => providerFor(features.value, slot, chosenFor(slot));
  /** Citing (0177) as the slot's provider gives it, for the editors: none where none does. */
  const citing = computed(() => slotProvided('citing', provider('citing')?.given ?? null));
  /** The page parts in use, for their parts of Settings: since 0592 those in use, as none is hidden for one person. */
  const forSettings = features;
  /** The features for you and for this device (0417 §10), as they stand now: for Settings › Components and Settings › Host. */
  const scoped = computed(() => statusNow.value.filter((s) => (s.scope ?? 'workspace') !== 'workspace'));
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it, for Settings › Components. */
  // With what the shell refused of each (0417 §2: keys others have, surfaces it cannot place).
  const relations = computed(() => {
    const out = featureRelations(statusNow.value, clients(), choices.value, contexts.platform());
    for (const r of refusals.value) out.get(r.feature)?.refused.push(r.text);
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
  /** Turn a feature on or off for the workspace (Settings › Components), and follow it once it is. */
  async function turn(id: string, on: boolean) {
    const at = api.value;
    const s = await at.setFeature(id, { on }, o.person());
    if (at !== api.value) return;
    o.notify(on ? S.features.turnedOn(s.label) : S.features.turnedOff(s.label));
    await load();
  }
  function setHidden(ids: string[]) {
    hidden.value = ids;
    saveHiddenFeatures(ids);
  }
  /** The features for you switched on or off, whole (yours from another computer, or changed here): kept in this browser too. */
  function setPersonChoices(switches: Record<string, boolean>) {
    personChosen.value = switches;
    savePersonFeatures(switches);
  }

  // The page alone (0120): asked by a component (composition mode); the app hides all else and goes full screen.
  const pageAlone = ref(false);
  const pageAloneListeners = new Set<(on: boolean) => void>();
  function setPageAlone(on: boolean) {
    if (on && !o.documentShown()) return;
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

  // Surfaces placed as panels (0082, 0089; 0417 §2): one beside the document at a time, and any over it (the Outline).
  const side = shallowRef<OpenPanel | null>(null);
  const over = shallowRef<OpenPanel[]>([]);
  // The inspector (0210): a column of its own beside the side panel, one at a time, open until closed, and
  // remembered on this device (`feature:surface:<id>`), so it is there again after a reload or in another workspace.
  const inspector = shallowRef<OpenPanel | null>(readInspector());
  watch(inspector, (open) => {
    if (open) browserStorage().local.set(INSPECTOR_KEY, `${open.feature}:${open.panel}`);
    else browserStorage().local.remove(INSPECTOR_KEY);
  });
  // The shell's surfaces (0417 §2): what the features in use contribute to `shell.surfaces`, read as what is in use
  // changes. Those in `side`, `beside`, `foot`, `over` and `dialog` are placed as panels, by `surface:<id>` among their
  // feature's, one at a time in each place of the layer; the one in navigation in its slot (`navigation`); those over
  // an editor in that editor's layer (editorLayer.ts).
  const surfacesRead = computed(() => readSurfaces(features.value));
  const surfaces = computed(() => surfacesRead.value.surfaces);
  const surfaceById = (id: string) => surfaces.value.find((x) => x.surface.id === id);
  const SURFACE = 'surface:';
  /** Each surface placed as a panel, made once for it (so what is drawn is not drawn again as how features stand changes). */
  const asPanels = new WeakMap<Surface, SurfacePanel>();
  /** How each surface placed as a panel was last closed (by `feature:panel`), for its stop. */
  const closings = new Map<string, WindowClosing>();
  const PANEL_PLACE: { readonly [place: string]: PanelPlace } = { dialog: 'dialog', over: 'over', beside: 'side', side: 'inspector', foot: 'foot' };
  function surfacePanel(placed: PlacedSurface): SurfacePanel | null {
    const { active, surface } = placed;
    const place = PANEL_PLACE[surface.place.layer ?? surface.place.region ?? ''];
    if (!place) return null;
    let made = asPanels.get(surface);
    if (!made) {
      const panel = `${SURFACE}${surface.id}`;
      const record = () => [side.value, inspector.value, ...over.value].find((x) => x?.feature === active.feature.id && x.panel === panel) ?? null;
      made = {
        id: panel,
        label: surface.label,
        about: surface.about ?? 'workspace',
        ...(surface.shown ? { shown: true } : {}),
        ...(surface.versions ? { versions: true } : {}),
        ...(surface.icon ? { icon: surface.icon } : {}),
        place,
        mount(element, panelCtx) {
          const frame: SurfaceFrame = {
            id: surface.id,
            arg: () => record()?.arg,
            // Opened again while open: each ask after the one it was opened with.
            onShown: (fn) => {
              let seen = record()?.asks ?? 0;
              return panelCtx.onAsk(() => {
                const now = record();
                if (!now || now.asks <= seen) return;
                seen = now.asks;
                fn(now.arg);
              });
            },
            close: () => closeSurface(surface.id, 'done'),
            narrow: () => isNarrow(surface),
            editor: null,
            navigation: null,
            document: {
              path: () => panelCtx.path(),
              view: () => panelCtx.view(),
              state: () => panelCtx.state(),
              header: () => panelCtx.header(),
              sync: () => panelCtx.document(),
              opened: () => panelCtx.open(),
              onChange: (fn) => panelCtx.onDocument(fn),
              showVersion: (v) => panelCtx.showVersion(v),
              shownVersion: () => panelCtx.shownVersion(),
            },
            hold: (on) => panelCtx.holdOpen(on),
          };
          const stop = surface.mount(element, frame);
          return () => {
            const key = `${active.feature.id}:${panel}`;
            const how = closings.get(key) ?? 'away';
            closings.delete(key);
            stop?.(how);
          };
        },
      };
      asPanels.set(surface, made);
      ofPanels.set(made, surface);
    }
    return made;
  }
  const ofPanels = new WeakMap<SurfacePanel, Surface>();
  /** A panel's narrow form (0417 §2): for its frame's look on a small screen. */
  const panelNarrow = (panel: SurfacePanel): SurfaceNarrow | null => {
    const surface = ofPanels.get(panel);
    return surface ? narrowForm(surface) : null;
  };
  const findPanel = (feature: string, panel: string): SurfacePanel | undefined => {
    if (!panel.startsWith(SURFACE)) return undefined;
    const placed = surfaceById(panel.slice(SURFACE.length));
    return placed && placed.active.feature.id === feature ? surfacePanel(placed) ?? undefined : undefined;
  };
  /** Whether a panel may be shown now: a workspace's always; a document's with a document, beside a shown file where it says so (0214), or beside a version of it where it says so (0317). */
  const panelHere = (panel: SurfacePanel) => panel.about !== 'document' || o.documentShown() || (!!panel.shown && !!o.fileShown?.())
    || (!!panel.versions && !!o.versionShown?.());
  /** Whether a command may be used now: a document's with a document; a surface's where it may be shown. */
  const commandHere = (c: BoundCommand) => {
    if (c.about !== 'document') return true;
    if (o.documentShown()) return true;
    // A surface's about the document (beside a shown file, or a version, where it says so).
    const panel = c.surface ? findPanel(c.feature, `${SURFACE}${c.surface}`) : undefined;
    return !!panel && panelHere(panel);
  };
  function shown(open: OpenPanel | null): ShownPanel | null {
    if (!open) return null;
    const active = features.value.find((f) => f.feature.id === open.feature);
    const panel = active ? findPanel(open.feature, open.panel) : undefined;
    if (!active || !panel || !panelHere(panel)) return null;
    return { active, panel, asks: open.asks };
  }
  const sidePanel = computed(() => shown(side.value));
  const inspectorPanel = computed(() => {
    const p = shown(inspector.value);
    return p?.panel.place === 'inspector' ? p : null;
  });
  const overPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place !== 'dialog' && p.panel.place !== 'foot'));
  /** At the foot of the page (0120): a count, a status. */
  const footPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place === 'foot'));
  /** Dialogs (0092): over the whole page, each as it was asked for. */
  const dialogPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place === 'dialog'));
  function panelOpen(feature: string, panel: string): boolean {
    const same = (s: ShownPanel | null) => s?.active.feature.id === feature && s.panel.id === panel;
    return same(sidePanel.value) || same(inspectorPanel.value) || overPanels.value.some(same) || dialogPanels.value.some(same) || footPanels.value.some(same);
  }
  /**
   * Ask for a surface placed as a panel: open it (beside the document, in place of the one there, or over it), or ask
   * it again if it is open, with what it is opened with (`arg`).
   */
  function askPanel(feature: string, panel: string, arg?: Json) {
    o.panelAsked?.();
    const spec = findPanel(feature, panel);
    if (!spec) return;
    const same = (x: OpenPanel | null) => x?.feature === feature && x.panel === panel;
    const again = (x: OpenPanel): OpenPanel => ({ ...x, asks: x.asks + 1, arg });
    const first: OpenPanel = { feature, panel, asks: 1, ...(arg !== undefined ? { arg } : {}) };
    if (spec.place === 'inspector') {
      const was = inspector.value;
      inspector.value = was && same(was) && inspectorPanel.value ? again(was) : first;
    } else if (spec.place === 'over' || spec.place === 'dialog' || spec.place === 'foot') {
      const was = over.value.find(same);
      over.value = was ? over.value.map((x) => (x === was ? again(x) : x)) : [...over.value, first];
    } else {
      const was = side.value;
      side.value = was && same(was) && sidePanel.value ? again(was) : first;
    }
  }
  /** Close a panel, if it is open, its surface told how (0417 §2: `escape`, `away`, `replaced`, `done`). */
  function closePanel(feature: string, panel: string, how: WindowClosing = 'done') {
    if (panelOpen(feature, panel)) closings.set(`${feature}:${panel}`, how);
    if (side.value?.feature === feature && side.value.panel === panel) side.value = null;
    if (inspector.value?.feature === feature && inspector.value.panel === panel) inspector.value = null;
    over.value = over.value.filter((x) => !(x.feature === feature && x.panel === panel));
  }
  /**
   * A surface opened by its id (0417 §2), with what to open it with: in its place, the one before in its place of the
   * layer closed (`replaced`), and in the dialog layer the window's popovers and dialogs too; told again where it is
   * open. Nothing where no surface in use has that id, or its narrow form is `hidden` and the window is that narrow.
   */
  function openSurface(id: string, arg?: Json, how?: { editor?: EditorView }): void {
    const placed = surfaceById(id) ?? (navigation.value?.surface?.id === id ? { surface: navigation.value.surface } : null);
    if (!placed) {
      console.warn(`[kuraa] no surface in use is "${id}": not opened`);
      return;
    }
    const { surface } = placed;
    if (narrowForm(surface) === 'hidden' && isNarrow(surface)) return;
    const { layer, region } = surface.place;
    if (region === 'navigation') {
      // Navigation's is the one in use, chosen in its slot (0417 §7): opened, it is shown.
      if (navigation.value?.surface?.id === id) o.showNavigation?.();
      return;
    }
    if (!('active' in placed)) return;
    if (layer === 'over-editor') {
      const target = layerFor(how?.editor, o.documentView?.());
      if (!target) console.warn(`[kuraa] the surface ${id} goes over an editor, and none is shown: not opened`);
      target?.open(placed, arg);
      return;
    }
    if (layer === 'dialog' || layer === 'over') {
      for (const other of surfaces.value) {
        if (other.surface.id !== id && other.surface.place.layer === layer) closePanel(other.active.feature.id, `${SURFACE}${other.surface.id}`, 'replaced');
      }
      if (layer === 'dialog' && !surfaceOpen(id)) o.window.closeTransients?.();
    }
    askPanel(placed.active.feature.id, `${SURFACE}${id}`, arg);
  }
  /** A surface closed by its id, where it is open (over every editor; navigation put away). */
  function closeSurface(id: string, how: WindowClosing = 'done'): void {
    if (navigation.value?.surface?.id === id) {
      o.hideNavigation?.();
      return;
    }
    const placed = surfaceById(id);
    if (!placed || placed.surface.place.region === 'navigation') return;
    if (placed.surface.place.layer === 'over-editor') {
      for (const l of editorLayers()) l.close(id, how);
    } else {
      closePanel(placed.active.feature.id, `${SURFACE}${id}`, how);
    }
  }
  /** Whether a surface is open: navigation's shown, over any editor, or placed as a panel. */
  function surfaceOpen(id: string): boolean {
    if (navigation.value?.surface?.id === id) return o.navigationShown?.() ?? true;
    const placed = surfaceById(id);
    if (!placed || placed.surface.place.region === 'navigation') return false;
    if (placed.surface.place.layer === 'over-editor') return editorLayers().some((l) => l.isOpen(id));
    return panelOpen(placed.active.feature.id, `${SURFACE}${id}`);
  }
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

  /** A feature's group, as its contributions to `shell.menus` say it (the first that does): its sheet's heading, its menus'. */
  const groupOf = (f: ActiveFeature): string | undefined => ownTo(f, SHELL_MENUS_2).find((m) => m.group !== undefined)?.group;
  // Commands (0091): each feature's, and one for each of its surfaces with keys and its views, with their keys bound
  // once (the first to claim keys has them; keys the app or a format has are never taken), filling menu items that name
  // them, and on the sheet. Each feature's from the shell's points (0417 §1: `shell.menus`, its search from
  // `shell.search`).
  const allCommands = computed<BoundCommand[]>(() => features.value.flatMap((f) => commandsOf(f.feature, groupOf(f) ?? f.status.label, {
    menus: ownTo(f, SHELL_MENUS_2),
    // Only the slot's search has its keys (0417 §7).
    search: search.value?.active === f ? search.value.spec : null,
    surfaces: surfaces.value.filter((x) => x.active === f).map((x) => x.surface),
    documentPath: () => o.documentPath?.() ?? null,
    views: contributedTo([f], SHELL_VIEWS).map((x) => x.value),
  })));
  // One keyboard map (0417 §2, 0418 §4): the app's keys and the formats' first, then each feature's, surfaces' among
  // them, in the order features are listed; a claim on keys something has already is refused as the feature comes into
  // use, said in the console and in Settings › Components.
  // Each command's keys as you changed them (0526), or as its feature says them; none where you gave those to another.
  const chosen = computed(() => allCommands.value.map((c): BoundCommand => {
    const keys = o.shortcutOf ? o.shortcutOf(commandSlot(c), c.keys) || undefined : c.keys;
    return { ...c, keys, ...(c.keys ? { initialKeys: c.keys } : {}) };
  }));
  const claimed = computed(() => claimKeys(chosen.value, o.takenKeys?.() ?? []));
  /** The commands, those refused their keys without them (they are still done from menus). */
  const commands = computed(() => {
    const refused = new Set(claimed.value.refused.map((r) => r.command));
    return chosen.value.map((c) => (refused.has(c) ? { ...c, keys: undefined } : c));
  });
  /**
   * Keys as a component names them, as they are now (0526): a command's, as it said them, the keys it has now (none: '');
   * any other, an editor module's say, as the page has it.
   */
  function shownKeys(keys: string): string {
    const n = normalKeys(keys);
    const c = commands.value.find((x) => x.initialKeys && normalKeys(x.initialKeys) === n);
    if (c) return c.keys ?? '';
    return o.shownKeys?.(keys) ?? keys;
  }
  const said = new Set<string>();
  watch(() => claimed.value.refused, (refused) => {
    for (const { command: c, by } of refused) {
      const k = `${c.feature}:${c.id}:${c.keys}`;
      if (said.has(k)) continue;
      said.add(k);
      console.warn(`[kuraa] the feature ${c.feature}'s command ${c.id} is not bound to ${c.keys}: ${by} has those keys`);
    }
  }, { immediate: true });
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
    ...surfacesRead.value.refused,
    ...pointsRefused.value,
    ...claimed.value.refused.map(({ command: c, by }) => ({ feature: c.feature, text: S.features.keysRefused(keyLabel(c.keys!), c.label, by) })),
  ]);
  /** The `editor` commands (0091), each by its feature and id: an editor binds those with keys while it has the focus. */
  const editorCommandList = computed((): EditorCommand[] => commands.value.filter((c) => c.about === 'editor').map((c) => ({ feature: c.feature, id: c.id, label: c.label, ...(c.keys ? { keys: c.keys } : {}) })));

  function runCommand(c: BoundCommand) {
    if (c.surface) openSurface(c.surface);
    else if (c.search) askSearch();
    else if (c.view) askView(`${c.feature}:${c.view}`);
    else if (c.about === 'editor') o.runEditorCommand?.(c.feature, c.id);
    else if (!commandHere(c)) return;
    else c.run?.();
  }
  /**
   * A key pressed on the page that a command answers to: done. A surface's keys open it; if it is open, close it, or
   * ask it again where it does not toggle (0089, 0417 §2). An `editor` one's, pressed outside the editor (which does it
   * itself), is done in the open document's editor, where it is shown and the command applies (0313: ⌘F with the
   * focus elsewhere). True if it was a command's.
   */
  function commandKey(e: KeyboardEvent): boolean {
    for (const c of commands.value) {
      if (!c.keys || !keyMatches(e, c.keys)) continue;
      if (c.about === 'editor') {
        if (!o.documentShown() || !o.runEditorCommand?.(c.feature, c.id)) continue;
        e.preventDefault();
        return true;
      }
      // A document's command waits for a document (the keys do nothing without one).
      if (!commandHere(c)) return false;
      e.preventDefault();
      if (c.surface) {
        // A surface's keys open it, and close it while it is open where it toggles (0417 §2).
        if (surfaceOpen(c.surface) && surfaceById(c.surface)?.surface.opens?.toggle !== false) closeSurface(c.surface);
        else openSurface(c.surface);
      } else if (c.search) {
        askSearch();
      } else if (c.view) {
        askView(`${c.feature}:${c.view}`);
      } else {
        c.run?.();
      }
      return true;
    }
    return false;
  }
  /**
   * A menu of the page's drawn another way (0369, step 4: the System pop-up menus): by the slot's provider (0417 §7, this
   * device's choice); null where none draws it (the page draws it).
   */
  function drawMenu(menu: PopupMenu): Promise<string | null> | null {
    const p = provider('popupMenus');
    if (!p) return null;
    try {
      return p.given.draw(menu) ?? null;
    } catch (e) {
      console.error(`[kuraa] the feature ${p.active.feature.id} could not draw a menu`, e);
      return null;
    }
  }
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
  /**
   * Every feature's commands that may be used now, by name (0192: Go to file's, after `>`): a document's and
   * the editor's only while a document is shown; Go to file's own dialog, and a search's field, not among them.
   */
  function featureCommandList(): PaletteCommand[] {
    return commands.value
      // Not a surface's that is open (Go to file's own, listing them).
      .filter((c) => !c.search && (c.about === 'editor' ? o.documentShown() : commandHere(c)) && !(c.surface && surfaceOpen(c.surface)))
      .map((c) => ({ id: `${c.feature}:${c.id}`, label: c.label, keys: c.keys, group: c.group, run: () => runCommand(c) }));
  }
  /** A feature's menu entries as lines to draw: a command named by its label, keys and what it does (0091); notes as they are. */
  function menuLines(feature: string, entries: FeatureMenuEntry[]): MenuLine[] {
    return entries.flatMap((e) => menuItem(e, (id) => commands.value.find((c) => c.feature === feature && c.id === id), runCommand) ?? []);
  }
  /** A feature's menu entries as items, where a menu has no lines of words (a file's, ＋). */
  function menuItems(feature: string, entries: FeatureMenuEntry[]): FeatureMenuItem[] {
    return menuLines(feature, entries).filter((l): l is FeatureMenuItem => !isMenuNote(l));
  }

  /**
   * What features add to the open document's ⋯ menu (0192): their surfaces shown with the document, together under
   * Show, each ticked while it is open; and the rest, each feature's lines in a group of their own, those of features with one heading on the
   * shortcuts sheet (Preview's and the Outline's) together. Made as the menu opens, each given the open document (0423
   * §3: as its surface gave it, none while it opens), its live view and header (0094: its words).
   */
  function documentMenu(path: string, type: DocumentType, source: boolean, doc: OpenDocument | null): { panels: (FeatureMenuItem & { checked: boolean })[]; groups: MenuLine[][] } {
    const panels: (FeatureMenuItem & { checked: boolean })[] = [];
    const groups = new Map<string, MenuLine[]>();
    for (const f of features.value) {
      let entries: FeatureMenuEntry[];
      try {
        // Its entries from `shell.menus` (0417 §1), each given the document.
        const document: DocumentMenuContext = { path, type, source, view: () => doc?.view() ?? null, header: () => doc?.header() ?? null, opened: () => doc };
        entries = ownTo(f, SHELL_MENUS_2).flatMap((m) => m.documentMenu?.(document) ?? []);
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to the menu`, e);
        continue;
      }
      const find = (id: string) => commands.value.find((c) => c.feature === f.feature.id && c.id === id);
      const lines: MenuLine[] = [];
      for (const e of entries) {
        const c = isCommandItem(e) ? find(e.command) : undefined;
        const line = menuItem(e, find, runCommand);
        if (!line) continue;
        // A surface beside the document, in the side column or over it under Show (0417 §2); one that is a dialog, a
        // thing to do, with the rest.
        const surface = c?.surface ? surfaceById(c.surface)?.surface : undefined;
        if (surface && !isMenuNote(line) && SHOWN_BESIDE.has(surface.place.region ?? surface.place.layer ?? '')) panels.push({ ...line, checked: surfaceOpen(surface.id) });
        else lines.push(line);
      }
      if (!lines.length) continue;
      const key = groupOf(f) ?? `feature:${f.feature.id}`;
      groups.set(key, [...(groups.get(key) ?? []), ...lines]);
    }
    return { panels, groups: [...groups.values()] };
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
  /** Items features add to a file's right-click menu (0417 §1: `shell.menus`). */
  function fileMenu(path: string): ContextItem[] {
    return features.value.flatMap((f) => {
      try {
        return menuItems(f.feature.id, ownTo(f, SHELL_MENUS_2).flatMap((m) => m.fileMenu?.(path) ?? [])).map((i) => ({ label: i.label, run: i.run, testid: i.testid, ...(i.makes ? { makes: true } : {}), ...(i.addsFiles ? { addsFiles: true } : {}), ...(i.folderKind ? { folderKind: i.folderKind } : {}) }));
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to a file's menu`, e);
        return [];
      }
    });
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
  /** Their lines on the Markdown and shortcuts sheet, as editor modules' are given: their commands' keys, then their own lines. */
  const help = computed(() => Object.fromEntries(features.value.flatMap((f) => {
    const lines = [...commandHelp(commands.value.filter((c) => c.feature === f.feature.id), { keyless: true }), ...ownTo(f, SHELL_MENUS_2).flatMap((m) => m.help ?? [])];
    return lines.length ? [[`feature:${f.feature.id}`, { help: lines }]] : [];
  })));

  /**
   * A file shown as it is, open, with the places its view names in it (0202): each contribution to `shown.places` of the
   * features in use started on it, and again as the features in use change; each guarded, so one that fails keeps no
   * other from it. Returns how to stop them all (the file closed).
   */
  function shownFile(path: string, type: string, places: FilePlaces, layer: HTMLElement): () => void {
    const host = api.value;
    let started: { id: string; shown: ShownParts | null; stop: (() => void) | null }[] = [];
    let bar: HTMLElement | null = null;
    const hideBar = () => {
      bar?.remove();
      bar = null;
    };
    /**
     * The passage selected (0215): one bar above it with what every feature offers for it (Highlight, Comment, Quote),
     * in the order the features are; none where none offers anything. An action chosen hides it.
     */
    const showBar = (sel: FileSelection | null) => {
      hideBar();
      if (!sel || sel.to <= sel.from || !places.text.slice(sel.from, sel.to).trim()) return;
      const items = started.flatMap((s) => {
        try {
          return s.shown?.selectionActions?.(sel) ?? [];
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} offered nothing for a selection in ${path}`, e);
          return [];
        }
      });
      if (!items.length) return;
      const at = layer.getBoundingClientRect();
      const b = document.createElement('div');
      b.className = 'shown-selection-bar';
      b.dataset.testid = 'shown-selection-bar';
      b.setAttribute('role', 'toolbar');
      for (const item of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.label;
        if (item.testid) button.dataset.testid = item.testid;
        if (item.title) button.title = item.title;
        button.disabled = !!item.disabled;
        // Not taking the selection away as it is pressed.
        button.addEventListener('mousedown', (e) => e.preventDefault());
        button.addEventListener('click', () => {
          hideBar();
          try {
            item.run();
          } catch (e) {
            console.error(`[kuraa] ${item.label} failed in ${path}`, e);
          }
        });
        b.append(button);
      }
      b.style.left = `${Math.max(4, sel.rect.left - at.left)}px`;
      b.style.top = `${Math.max(4, sel.rect.top - at.top - 34)}px`;
      layer.append(b);
      bar = b;
    };
    const stopAll = () => {
      hideBar();
      for (const s of started) {
        try {
          s.stop?.();
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} did not stop on ${path}`, e);
        }
        places.mark(s.id, []);
      }
      started = [];
      layer.replaceChildren();
    };
    const start = () => {
      stopAll();
      for (const { active, value } of contributedTo(features.value, SHOWN_PLACES)) {
        try {
          const shown = value.open({
            path, type, places, layer,
            companions: async (suffix) => (await host.companions(path, suffix).catch(() => [])).map((c) => ({ person: c.person, text: c.text })),
          });
          started.push({ id: active.feature.id, shown, stop: shown?.stop ? () => shown.stop!() : null });
        } catch (e) {
          console.error(`[kuraa] the feature ${active.feature.id} could not act on ${path}`, e);
        }
      }
    };
    start();
    const offSelection = places.onSelection(showBar);
    const unwatch = watch(() => features.value.filter((f) => contributes(f, SHOWN_PLACES)).map((f) => f.feature.id).join(' '), start);
    return () => {
      offSelection();
      unwatch();
      stopAll();
    };
  }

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

  // Navigation (0087; 0417 §2): a surface in the navigation region places it, views show the files. Until the host has
  // said how features stand for the workspace (and with none open), the page parts that draw navigation or what it
  // shows (`{ navigation: true }`) are used, as on by default, so the page does not start without them and then change.
  const navFeatures = computed<ActiveFeature[]>(() => {
    if (settled.value) return features.value;
    const assumed: FeatureStatus[] = Object.values(clients())
      .filter((f) => f.navigation)
      .map((f) => {
        const points = ownPoints(f.id);
        return { id: f.id, label: f.id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: false, companions: [], me: null, ...(points ? { points } : {}) };
      });
    return activeFeatures(clients(), assumed, contexts);
  });
  /**
   * What is started: the features in use, and until the host has said how features stand, the page parts that draw
   * navigation or what it shows, as assumed (0417 §3: `{ navigation: true }`), whose contributions exist only while they
   * run. A page part's started so is kept running once the host has said, where it is in use, and stopped where not.
   */
  const startable = computed((): ActiveFeature[] => {
    if (settled.value) return features.value;
    const ids = new Set(features.value.map((f) => f.feature.id));
    return [...features.value, ...navFeatures.value.filter((f) => f.feature.navigation && !ids.has(f.feature.id))];
  });

  // Page parts in use are started, and stopped when they go out of use or another workspace opens: their own close,
  // then every subscription made through the context they were started with (0189).
  const activated = new Map<string, () => void>();
  /** Those whose function threw: not started again (at every change) until they go out of use and come back. */
  const failedToStart = new Set<string>();
  const stop = (id: string, fn: () => void) => {
    try { fn(); } catch (e) { console.error(`[kuraa] the feature ${id} did not stop cleanly`, e); }
  };
  watch(startable, (list) => {
    const keep = new Set<string>();
    for (const f of list) {
      const id = f.feature.id;
      keep.add(id);
      if (activated.has(id) || failedToStart.has(id)) continue;
      try {
        activated.set(id, f.feature.start(f.ctx));
      } catch (e) {
        console.error(`[kuraa] the feature ${id} could not start`, e);
        failedToStart.add(id);
      }
    }
    for (const [id, fn] of [...activated]) {
      if (keep.has(id)) continue;
      activated.delete(id);
      stop(id, fn);
    }
    for (const id of [...failedToStart]) if (!keep.has(id)) failedToStart.delete(id);
  }, { immediate: true });
  function dispose() {
    stopShowingHost();
    clearTimeout(retry);
    clearTimeout(clientsRetry);
    for (const [id, fn] of activated) stop(id, fn);
    activated.clear();
    failedToStart.clear();
  }
  /** The surfaces in the navigation region (0417 §2), in the order features are listed: the navigation slot's candidates. */
  const navigationSurfaces = computed((): NavigationSlot[] => {
    const placed = settled.value ? surfaces.value : readSurfaces(navFeatures.value).surfaces;
    return navFeatures.value.flatMap((f): NavigationSlot[] => placed
      .filter((x) => x.active === f && x.surface.place.region === 'navigation')
      .map((x) => ({ active: f, key: `surface:${x.surface.id}`, id: x.surface.id, surface: x.surface })));
  });
  /**
   * Navigation in use (0087; 0417 §2, §7: the navigation region, a slot): the surface this device chose (Settings › This
   * device), else the first, among the features' surfaces in the navigation region. Its key: `surface:<id>`.
   */
  const navigation = computed((): NavigationSlot | null => {
    const slots = navigationSurfaces.value;
    const chosen = chosenFor('navigation');
    return slots.find((x) => x.id === chosen) ?? slots[0] ?? null;
  });
  /** The navigation that could not draw itself (its key), if one could not (0189): taken as none. */
  const layoutFailed = ref<string | null>(null);
  /** Navigation's mount threw: navigation is the core's menu, as with none, rather than an empty column. */
  function layoutCouldNotDraw(key: string) {
    layoutFailed.value = key;
  }
  /**
   * No surface gives navigation (or the one there is could not draw itself, or says it is not navigation, a bar of its
   * own): the core's own menu at the upper left. A surface in the navigation region gives it (it offers the workspaces
   * and Settings).
   */
  const fallback = computed(() => {
    const n = navigation.value;
    return !n || n.surface.navigation === false || layoutFailed.value === n.key;
  });
  /** The views of the files (`shell.views`, 0424), for whichever navigation is in place: the shell keeps their keys. */
  const views = computed(() => (ready.value ? contributedTo(navFeatures.value, SHELL_VIEWS).map(({ active, value: view }) => ({ active, view })) : []));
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
      offer('folderText', byFeature([...page('folderText'), ...onNaming(HOST_SLOT_POINTS.folderText!)])),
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
    status, known, hidden, setHidden, personChosen, setPersonChoices, choices, scoped, load, turn, messages, coreHost, toolsChanged, codeChanged, historyChanged,
    slotOffers, setSlot, citing,
    features, forSettings, relations, dispose,
    sidePanel, inspectorPanel, overPanels, dialogPanels, footPanels, askPanel, closePanel, panelOpen, panelButtons, pageAlone, setPageAlone,
    search, askSearch, onSearchAsked, mountSearch, onViewAsked,
    commands, commandKey, menuItems, menuLines, runCommand,
    documentMenu, documentFooter, drawMenu, featureCommandList, moment, fileMenu, fileMarks, help, shownFile, openLink, restoreKeeps, ownHeaderFields,
    navigation, fallback, layoutFailed, layoutCouldNotDraw, views, folderViews, pages, documentTabs, documentSurfaceOwners, documentSurfaceOffered,
    surfaces, openSurface, closeSurface, surfaceOpen, panelNarrow,
    // Which file is a folder's own text (0147), as components are told it: for the way back from a document (0574).
    folderText: app.folderText,
  };
}

/** What a manifest passed with the page parts says of a feature's points (0403). */
interface ManifestPoints {
  brings?: { features?: readonly string[] };
  requires?: { readonly [point: string]: string };
  uses?: { readonly [point: string]: string };
  provides?: { readonly [point: string]: string };
  may?: readonly string[];
}

/** What gives navigation (0417 §2): a surface in the navigation region. */
export interface NavigationSlot {
  active: ActiveFeature;
  /** `surface:<id>`. */
  key: string;
  /** The surface's id: what this person's choice names. */
  id: string;
  surface: Surface;
}

export type FeatureHost = ReturnType<typeof useFeatureHost>;
