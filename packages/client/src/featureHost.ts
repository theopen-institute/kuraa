// The features at work in the client (0082, 0087, 0089, 0091): how each the host
// has stands for the open workspace, which this person hid, the client halves in
// use with what each is given, and everything drawn from what they contribute
// (their panels, menu items, help lines, layouts and views, and what they show
// on a past version). App.vue only places what this gives it.
//
// Each feature has one context for as long as the page is open (FeatureContexts):
// how features stand changing is read through it, never by making it anew, so a
// panel, layout or view drawn stays drawn and a feature started stays started.
import { FORMAT_API_MINOR, FORMAT_API_VERSION, isBlockRenderer, isFormat, type Format } from '@kuraa/editor-kit';
import { addBlockRenderer } from './blockDrawings.js';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { sourceMapOf, type DocumentType } from '@kuraa/kernel';
import { browserStorage, contributionsTo, type ClientFeature, type CodeSession, type CoreHost, type EmbeddedEditor, type EmbedOptions, type DocumentHeader, type FileMark, type NavigationFile, type FeatureMenuEntry, type FeatureMenuItem, type FeaturePanel as FeaturePanelSpec, type FeatureSearchContext, type FeatureShown, type FeatureStatus, type MatchTarget, type OpenIn, type PaletteCommand, type Person, type SearchField, type SettingsPlace, type SystemSpeech, type TextEditorHandle, type TextEditorOptions } from '@kuraa/feature-kit/client';
import type { FeatureSettings, Json } from '@kuraa/feature-kit';
import { claimKeys, commandHelp, commandsOf, isCommandItem, isMenuNote, menuItem, type BoundCommand, type KeyOwner, type MenuLine } from './commands.js';
import type { EditorUi, FilePlaces, FileSelection } from '@kuraa/editor-kit';
import type { Node as PMNode } from 'prosemirror-model';
import type { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { CommitInfo, HostApi } from './api.js';
import { activeFeatures, FeatureContexts, featureRelations, FeatureMessages, loadHiddenFeatures, saveHiddenFeatures, trackedContext, type ActiveFeature, type FeatureApp } from './features.js';
import { explain } from './errors.js';
import { guardPlugin } from './guardPlugin.js';
import { keyLabel, keyMatches } from './keys.js';
import { citeInOpenDocument, lastClosedForQuoting, quoteInOpenDocument, DEVICE_MARKS_CHANGED, DEVICES_CHANGED, PDF_LINKS_CHANGED, REFERENCES_CHANGED } from './workspaceFiles.js';
import { S } from './strings.js';
import type { ContextItem } from './ContextMenu.vue';

/** What the ⋯ menu's entries are given of the open document, as the menu opens (0094). */
export interface OpenDocument {
  view(): EditorView | null;
  header(): DocumentHeader | null;
}

/** Kuraa's own render formats' names, for a host of an earlier release that does not say them (0196, step 9). */
const STANDARD_LABELS: Record<string, string> = { html: 'HTML', docx: 'Word', pdf: 'PDF', epub: 'EPUB' };

export interface FeatureHostOptions {
  /** The client halves the shell passed, by id. */
  clients: () => Record<string, ClientFeature>;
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
  person(): Person;
  notify(text: string, kind?: 'info' | 'warn'): void;
  ui: EditorUi;
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  openMatch(path: string, target: MatchTarget): void;
  /** What can be done now, by name (0192): the core's and the features'. */
  commandList?(): PaletteCommand[];
  /** The workspace's files, as the file tree has them (0157), and being told when they change. */
  files?(): NavigationFile[];
  onFilesChange?(fn: () => void): () => void;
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
  /** A file shown as it is is open (0198: a PDF), where a document's panels that say `shown` can be shown (0214). */
  fileShown?(): boolean;
  /** A panel was asked for: menus over the page close. */
  panelAsked?(): void;
  /** Keys that are not features' to take (0091): the app's, and the formats' editor modules'. */
  takenKeys?(): KeyOwner[];
  /** Do a feature's `editor` command in the open document (its FeatureEditor's `commands`). */
  runEditorCommand?(feature: string, id: string): void;
  /** The open document's code session (0092), if it runs code. */
  codeSession?(): CodeSession | null;
  /** A feature's marks on files changed (0093): navigation asks for them again. */
  marksChanged?(): void;
  /** A workspace file's type, as the client opens it (0123). */
  typeOf(path: string): DocumentType | undefined;
  /** Navigation's order and place, and ＋'s new document, for every feature (0147). */
  order?(folder: string): string[] | null;
  place?(path: string, folder: string, names: string[]): Promise<boolean>;
  newFile?(folder?: string): Promise<string | null>;
  deleteFile?(path: string): Promise<void>;
  /** A document's editor drawn by a component (0148). */
  mountEditor?(element: HTMLElement, path: string, o?: EmbedOptions): EmbeddedEditor;
  /** Text that is not a file edited (0177: a note in place). */
  mountTextEditor?(element: HTMLElement, o: TextEditorOptions): TextEditorHandle;
  /** The system's voices, where the shell offers them (0254). */
  systemSpeech?(): SystemSpeech | null;
}

/** A panel open, and how many times it has been asked for (0089). */
type OpenPanel = { feature: string; panel: string; asks: number };
/** A panel open that can be shown now, with its feature in use and its spec. */
export type ShownPanel = { active: ActiveFeature; panel: FeaturePanelSpec; asks: number };

const LAYOUT_KEY = 'kuraa:layout';
/** The inspector open on this device (0210): `feature:panel`, or nothing. */
const INSPECTOR_KEY = 'kuraa:inspector';
function readInspector(): OpenPanel | null {
  const v = browserStorage().local.get(INSPECTOR_KEY);
  const at = v ? v.indexOf(':') : -1;
  return v && at > 0 ? { feature: v.slice(0, at), panel: v.slice(at + 1), asks: 0 } : null;
}

export function useFeatureHost(o: FeatureHostOptions) {
  const { api, ready } = o;

  // How each feature stands for the open workspace: asked when it opens, and again when told something changed.
  const status = shallowRef<FeatureStatus[]>([]);
  /** The host has said how features stand for this workspace. */
  const known = ref(false);
  const hidden = ref(loadHiddenFeatures());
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
    try {
      list = await at.features();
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
    known.value = true;
  }
  /**
   * Components' client halves the host serves (0196, step 6), loaded once each for this page: a module of this page's
   * origin (the only scripts its policy lets run), its default export a client half or a list of them, which import
   * what the page shares (its import map). The app's own, built into the page, come first where both have an id.
   */
  const loaded = shallowRef<Record<string, ClientFeature>>({});
  const tried = new Set<string>();
  const clients = (): Record<string, ClientFeature> => ({ ...loaded.value, ...o.clients() });
  async function loadClients(at: HostApi): Promise<void> {
    let list: { id: string; url: string }[];
    try {
      list = await at.componentClients();
    } catch {
      return;
    }
    const add: Record<string, ClientFeature> = {};
    const formats: Format[] = [];
    for (const { id, url } of list) {
      const href = new URL(url, at.baseUrl).href;
      if (tried.has(href)) continue;
      tried.add(href);
      if (new URL(href).origin !== location.origin) {
        console.warn(`[kuraa] the component ${id}'s client half is not loaded: it is from another host than this page`);
        continue;
      }
      try {
        const mod = (await import(/* @vite-ignore */ href)) as { default?: unknown };
        const given = mod.default ?? mod;
        for (const f of Array.isArray(given) ? given : [given]) {
          const c = f as Partial<ClientFeature> | null;
          if (isBlockRenderer(f)) {
            // A block renderer (0196, step 12): drawn in the editor from now on, where its version is one this page serves.
            addBlockRenderer(f, id);
          } else if (isFormat(f)) {
            // A format's page half (its type, and its editor or view), where its version is one this page serves.
            const minor = f.apiMinor ?? 0;
            if (f.apiVersion === FORMAT_API_VERSION && minor <= FORMAT_API_MINOR) formats.push(f);
            else console.warn(`[kuraa] the component ${id}'s format ${f.type.id} was written for version ${f.apiVersion}.${minor} of the format API; this page speaks ${FORMAT_API_VERSION}.${FORMAT_API_MINOR}: not used`);
          } else if (c && typeof c === 'object' && typeof c.id === 'string' && typeof c.apiVersion === 'number') add[c.id] = c as ClientFeature;
          else console.warn(`[kuraa] the component ${id}'s client module gives something that is neither a client half (defineClientFeature), a format (defineFormat) nor a block renderer (defineBlockRenderer)`);
        }
      } catch (e) {
        console.warn(`[kuraa] the component ${id}'s client half could not be loaded`, e);
      }
    }
    if (Object.keys(add).length) loaded.value = { ...loaded.value, ...add };
    if (formats.length && o.formats) o.formats.value = [...o.formats.value, ...formats];
  }
  watch([api, ready], () => {
    if (ready.value) void loadClients(api.value);
  }, { immediate: true });

  watch([api, ready], () => {
    clearTimeout(retry);
    retryMs = 0;
    status.value = [];
    known.value = false;
    if (ready.value) void load();
  }, { immediate: true });

  /** Told when the host says a tool changed (downloaded, removed): components that follow tools (0089). */
  const toolListeners = new Set<() => void>();
  /** Told when the open document's code session is another (0092). */
  const codeListeners = new Set<() => void>();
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
  /** The host's own services, offered to components (0089, 0091): always the open workspace's. */
  /** A PDF link made, kept or ended here (0251): said, so the views of links look again. */
  const changed = <T>(v: T): T => {
    window.dispatchEvent(new Event(PDF_LINKS_CHANGED));
    return v;
  };
  const coreHost: CoreHost = {
    renders: {
      // Each format described (0196, step 9): as the host says, or, from a host of an earlier release, Kuraa's own as named here.
      info: async (p) => {
        const info = await api.value.renders(p);
        return { ...info, described: info.described ?? info.formats.map((id) => ({ id, label: STANDARD_LABELS[id] ?? id, extension: `.${id}`, mediaType: '' })) };
      },
      render: (p, format, compile, opts) => api.value.render(p, format, o.person(), compile, opts?.comments),
      output: (p, format) => api.value.renderOutput(p, format),
      madeFrom: (p, format) => api.value.renderMadeFrom(p, format),
    },
    documents: {
      setHeader: async (p, fields) => {
        await api.value.setHeader(p, fields, o.person());
      },
      history: async (p) => (await api.value.history(p)).map((c) => ({
        id: c.hash, date: c.date, author: { name: c.author, email: c.email }, coAuthors: c.coAuthors, path: c.path, kind: c.kind,
      })),
    },
    code: {
      session: () => o.codeSession?.() ?? null,
      onSession: (fn) => {
        codeListeners.add(fn);
        return () => codeListeners.delete(fn);
      },
    },
    // The person's reference libraries (0177, step 2), through the host, with their own key.
    references: {
      sources: async () => {
        const r = await api.value.references();
        return r.sources.map((s) => ({
          id: s.id,
          label: s.label,
          account: s.account?.name ?? null,
          libraries: (s.account?.libraries ?? []).filter((l) => l.on).map((l) => ({ id: l.id, name: l.name, size: l.copy?.size ?? 0, updated: l.copy?.updated ?? null })),
        }));
      },
      collections: (source, library) => api.value.referenceCollections(source, library),
      items: (source, library, q) => api.value.referenceItems(source, library, q),
      item: (id) => api.value.referenceItem(id),
      cited: async () => (await api.value.citedReferences()).cited,
      updateCited: async (entries) => (await api.value.updateCitedReferences(entries, o.person())).updated,
      citeInDocument: (id) => citeInOpenDocument(id),
      // Where no document is open to quote in (the PDF shown in its place), the last one written in, opened beside it (0215).
      quoteInDocument: async (q) => {
        if (await quoteInOpenDocument(q)) return true;
        const doc = lastClosedForQuoting();
        if (!doc) return false;
        o.openFile(doc, undefined, { in: 'beside' });
        for (let tries = 0; tries < 50; tries++) {
          await new Promise((r) => setTimeout(r, 100));
          if (await quoteInOpenDocument(q)) return true;
        }
        return false;
      },
      notes: (item) => api.value.referenceNotes(item),
      libraryNotes: (source, library) => api.value.referenceLibraryNotes(source, library),
      file: (item, key, opts) => api.value.referenceFile(item, key, opts),
      note: (id) => api.value.referenceNote(id),
      copyNote: (id, folder) => api.value.copyReferenceNote(id, folder ?? '', o.person()),
      newNote: (item, path) => api.value.newReferenceNote(item, path, o.person()),
      startNote: (item) => api.value.startReferenceNote(item),
      linkNote: (id, folder) => api.value.linkReferenceNote(id, folder ?? '', o.person()),
      links: (now) => api.value.referenceLinks(now),
      unlink: (path) => api.value.unlinkReferenceNote(path, o.person()),
      takeOver: (path) => api.value.takeOverReferenceLink(path, o.person()),
      editNote: (id) => api.value.editReferenceNote(id),
      saveNote: (id, text, base, version) => api.value.saveReferenceNote(id, text, base, version),
      search: async (text) => {
        const r = await api.value.searchReferences(text, null);
        return { label: r.label ?? '', items: r.items };
      },
      noteKey: (item) => api.value.referenceNoteKey(item),
      linkDocument: (id, path) => api.value.linkDocumentToNote(id, path, o.person()),
      onChange: (fn) => {
        window.addEventListener(REFERENCES_CHANGED, fn);
        return () => window.removeEventListener(REFERENCES_CHANGED, fn);
      },
    },
    // The person's paired devices (0181), through the host, with their own pairing.
    devices: {
      list: async () => {
        const r = await api.value.pairedDevices();
        return r.devices.filter((d) => d.account && d.send).map((d) => ({ id: d.id, label: d.label, formats: d.send!.formats }));
      },
      send: (device, path, comments) => api.value.sendToDevice(device, path, comments),
      marks: (path, fresh) => api.value.deviceMarks(path, fresh),
      captures: async () => (await api.value.deviceCaptures()).captures,
      take: (device, id, folder) => api.value.takeCapture(device, id, folder, o.person()),
      link: (device, id, folder) => api.value.linkCapture(device, id, folder, o.person()),
      overview: async (fresh) => (await api.value.deviceOverview(fresh)).devices,
      library: (device) => api.value.deviceLibrary(device),
      open: (device, id, opts) => api.value.deviceDocument(device, id, opts),
      pages: (device, id, opts) => api.value.devicePages(device, id, opts),
      edit: (device, id, edits) => api.value.editDevicePages(device, id, edits),
      onMarks: (fn) => {
        window.addEventListener(DEVICE_MARKS_CHANGED, fn);
        return () => window.removeEventListener(DEVICE_MARKS_CHANGED, fn);
      },
      onChange: (fn) => {
        window.addEventListener(DEVICES_CHANGED, fn);
        return () => window.removeEventListener(DEVICES_CHANGED, fn);
      },
    },
    // The person's PDF links (0251), through the host: what is done here said, so their views look again.
    pdfLinks: {
      list: async () => (await api.value.pdfLinks()).links,
      send: async (t) => changed((await api.value.sendPdfLink(t)).link),
      link: async (t) => changed((await api.value.linkPdf(t)).link),
      copy: (t) => api.value.copyPdfMarks(t),
      match: async (device, document) => (await api.value.matchPdf(device, document)).match,
      keep: async (id) => changed((await api.value.keepPdfLink(id)).link),
      unlink: async (id) => {
        await api.value.unlinkPdf(id);
        changed(null);
      },
      onChange: (fn) => {
        window.addEventListener(PDF_LINKS_CHANGED, fn);
        return () => window.removeEventListener(PDF_LINKS_CHANGED, fn);
      },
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
    notify: (text, kind) => o.notify(text, kind),
    ui: o.ui,
    openPanel: (feature, panel) => askPanel(feature, panel),
    closePanel: (feature, panel) => closePanel(feature, panel),
    setPageAlone: (on) => setPageAlone(on),
    pageAlone: () => pageAlone.value,
    onPageAlone: (fn) => {
      pageAloneListeners.add(fn);
      return () => pageAloneListeners.delete(fn);
    },
    openFile: (p, at, how) => o.openFile(p, at, how),
    commandList: () => o.commandList?.() ?? [],
    openMatch: (p, target) => o.openMatch(p, target),
    files: () => o.files?.() ?? [],
    onFilesChange: (fn) => o.onFilesChange?.(fn) ?? (() => undefined),
    host: coreHost,
    explain,
    keyLabel,
    moveFile: (from, to) => o.moveFile(from, to),
    showFolder: (folder, view, how) => o.showFolder?.(folder, view, how) ?? false,
    showPage: (feature, page, arg, opts) => o.showPage?.(feature, page, arg, opts) ?? false,
    shownPage: (feature) => o.shownPage?.(feature) ?? null,
    openSettings: (place) => o.openSettings?.(place),
    filesChanged: () => o.filesChanged?.(),
    marksChanged: () => o.marksChanged?.(),
    typeOf: (p) => o.typeOf(p),
    changed: () => void load(),
    // Components' own points (0146): what the client halves in use bring, each guarded.
    contributions: (feature, point) => contributionsTo(feature, point, features.value.map((f) => f.feature), (from, e) => {
      console.error(`[kuraa] ${from}: its contribution to ${point.id} failed; taken as saying nothing`, e);
    }),
    onContributions: (feature, fn) => {
      const set = contributionListeners.get(feature) ?? new Set();
      set.add(fn);
      contributionListeners.set(feature, set);
      return () => set.delete(fn);
    },
    // A folder's own text (0147): the first client half in use that says.
    folderText: (folder, names) => {
      for (const f of features.value) {
        if (!f.feature.folderText) continue;
        try {
          const name = f.feature.folderText(folder, names);
          if (typeof name === 'string' && names.includes(name)) return name;
        } catch (e) {
          console.error(`[kuraa] the feature ${f.feature.id} failed to say a folder's text`, e);
        }
      }
      return null;
    },
    youSettings: (feature) => o.you?.get(feature) ?? {},
    setYouSettings: (feature, settings) => o.you?.set(feature, settings),
    onYouSettings: (fn) => o.you?.on(fn) ?? (() => undefined),
    order: (folder) => o.order?.(folder) ?? null,
    place: async (path, folder, names) => (await o.place?.(path, folder, names)) ?? false,
    newFile: async (folder) => (await o.newFile?.(folder)) ?? null,
    deleteFile: async (path) => {
      if (!o.deleteFile) throw new Error('Files cannot be deleted from here.');
      await o.deleteFile(path);
    },
    mountEditor: (element, path, opts) => {
      if (!o.mountEditor) throw new Error('Documents cannot be edited from here.');
      return o.mountEditor(element, path, opts);
    },
    mountTextEditor: (element, opts) => {
      if (!o.mountTextEditor) throw new Error('Text cannot be edited from here.');
      return o.mountTextEditor(element, opts);
    },
    systemSpeech: () => o.systemSpeech?.() ?? null,
  };
  /** Told, by feature, when the client halves in use change, so contributions to its points may have (0146). */
  const contributionListeners = new Map<string, Set<() => void>>();
  const contexts = new FeatureContexts(app, messages, () => status.value);

  /** The client halves in use: on for the workspace, and not hidden by this person. */
  const features = computed(() => activeFeatures(clients(), status.value, hidden.value, contexts));
  /** Every client half on for the workspace, hidden or not: for their parts of Settings. */
  const forSettings = computed(() => activeFeatures(clients(), status.value, [], contexts));
  /** How each feature stands with the others (0146): what it needs, adds to, and what builds on it, for Settings › Components. */
  const relations = computed(() => featureRelations(status.value, clients(), hidden.value));
  // The client halves in use changed: those that listen are told, as what is contributed to their points may have.
  watch(() => features.value.map((f) => f.feature.id).join(' '), () => {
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

  // Features in use are started (activate), and stopped when they go out of use or another workspace opens: their
  // own stop, then every subscription made through the context they were started with (0189).
  const activated = new Map<string, () => void>();
  /** Those whose activate threw: not started again (at every change) until they go out of use and come back. */
  const failedToStart = new Set<string>();
  const stop = (id: string, fn: () => void) => {
    try { fn(); } catch (e) { console.error(`[kuraa] the feature ${id} did not stop cleanly`, e); }
  };
  watch(features, (list) => {
    const keep = new Set<string>();
    for (const f of list) {
      if (!f.feature.activate) continue;
      const id = f.feature.id;
      keep.add(id);
      if (activated.has(id) || failedToStart.has(id)) continue;
      const tracked = trackedContext(f.ctx);
      try {
        const own = f.feature.activate(tracked.ctx);
        activated.set(id, () => {
          try {
            if (typeof own === 'function') own();
          } finally {
            tracked.undo();
          }
        });
      } catch (e) {
        console.error(`[kuraa] the feature ${id} could not start`, e);
        tracked.undo();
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
    clearTimeout(retry);
    for (const [id, fn] of activated) stop(id, fn);
    activated.clear();
    failedToStart.clear();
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

  // Panels (0082, 0089): one beside the document at a time, and any over it (the Outline).
  const side = shallowRef<OpenPanel | null>(null);
  const over = shallowRef<OpenPanel[]>([]);
  // The inspector (0210): a column of its own beside the side panel, one at a time, open until closed, and
  // remembered on this device (`feature:panel`), so it is there again after a reload or in another workspace.
  const inspector = shallowRef<OpenPanel | null>(readInspector());
  watch(inspector, (open) => {
    if (open) browserStorage().local.set(INSPECTOR_KEY, `${open.feature}:${open.panel}`);
    else browserStorage().local.remove(INSPECTOR_KEY);
  });
  const findPanel = (feature: string, panel: string) => features.value.find((f) => f.feature.id === feature)?.feature.panels?.find((p) => p.id === panel);
  /** Whether a panel may be shown now: a workspace's always; a document's with a document, or beside a shown file where it says so (0214). */
  const panelHere = (panel: FeaturePanelSpec) => panel.about !== 'document' || o.documentShown() || (!!panel.shown && !!o.fileShown?.());
  /** Whether a command may be used now: a document's with a document; a panel's where its panel may be shown. */
  const commandHere = (c: BoundCommand) => {
    if (c.about !== 'document') return true;
    if (o.documentShown()) return true;
    const panel = c.panel ? findPanel(c.feature, c.panel) : undefined;
    return !!panel && panelHere(panel);
  };
  function shown(open: OpenPanel | null): ShownPanel | null {
    if (!open) return null;
    const active = features.value.find((f) => f.feature.id === open.feature);
    const panel = active?.feature.panels?.find((p) => p.id === open.panel);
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
  /** Ask for a panel: open it (beside the document, in place of the one there, or over it), or ask it again if it is open. */
  function askPanel(feature: string, panel: string) {
    o.panelAsked?.();
    const spec = findPanel(feature, panel);
    if (!spec) return;
    const same = (x: OpenPanel | null) => x?.feature === feature && x.panel === panel;
    if (spec.place === 'inspector') {
      const was = inspector.value;
      inspector.value = was && same(was) && inspectorPanel.value ? { ...was, asks: was.asks + 1 } : { feature, panel, asks: 1 };
    } else if (spec.place === 'over' || spec.place === 'dialog' || spec.place === 'foot') {
      const was = over.value.find(same);
      over.value = was ? over.value.map((x) => (x === was ? { ...x, asks: x.asks + 1 } : x)) : [...over.value, { feature, panel, asks: 1 }];
    } else {
      const was = side.value;
      side.value = was && same(was) && sidePanel.value ? { ...was, asks: was.asks + 1 } : { feature, panel, asks: 1 };
    }
  }
  function closePanel(feature: string, panel: string) {
    if (side.value?.feature === feature && side.value.panel === panel) side.value = null;
    if (inspector.value?.feature === feature && inspector.value.panel === panel) inspector.value = null;
    over.value = over.value.filter((x) => !(x.feature === feature && x.panel === panel));
  }
  /** The workspace's search (0156): the first feature in use with one. Navigation draws its field, and shows what it finds. */
  const search = computed(() => {
    const f = features.value.find((x) => x.feature.search);
    return f ? { active: f, spec: f.feature.search! } : null;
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
      const ctx: FeatureSearchContext = { ...s.active.ctx, field };
      return s.spec.mount(element, ctx);
    } catch (e) {
      console.error(`[kuraa] the feature ${s.active.feature.id}'s search failed to draw`, e);
      return () => {};
    }
  }
  /** The workspace's panels with an icon: offered as buttons where navigation is (0089). */
  const panelButtons = computed(() => features.value.flatMap((f) => (f.feature.panels ?? [])
    .filter((p) => p.about === 'workspace' && p.icon)
    .map((p) => ({ feature: f.feature.id, id: p.id, label: p.label, keys: p.keys, icon: p.icon! }))));

  // Commands (0091): each feature's, and one for each of its panels, with their
  // keys bound once (the first to claim keys has them; keys the app or a format
  // has are never taken), filling menu items that name them, and on the sheet.
  const allCommands = computed<BoundCommand[]>(() => features.value.flatMap((f) => commandsOf(f.feature, f.feature.helpGroup ?? f.status.label, f.ctx)));
  const claimed = computed(() => claimKeys(allCommands.value, o.takenKeys?.() ?? []));
  /** The commands, those refused their keys without them (they are still done from menus). */
  const commands = computed(() => {
    const refused = new Set(claimed.value.refused.map((r) => r.command));
    return allCommands.value.map((c) => (refused.has(c) ? { ...c, keys: undefined } : c));
  });
  const said = new Set<string>();
  watch(() => claimed.value.refused, (refused) => {
    for (const { command: c, by } of refused) {
      const k = `${c.feature}:${c.id}:${c.keys}`;
      if (said.has(k)) continue;
      said.add(k);
      console.warn(`[kuraa] the feature ${c.feature}'s command ${c.id} is not bound to ${c.keys}: ${by} has those keys`);
    }
  }, { immediate: true });
  /** The `editor` commands that have keys: bound in the open document's editor. */
  const editorCommands = computed(() => commands.value.filter((c) => c.about === 'editor' && c.keys));
  function runCommand(c: BoundCommand) {
    if (c.search) askSearch();
    else if (c.view) askView(`${c.feature}:${c.view}`);
    else if (c.panel) askPanel(c.feature, c.panel);
    else if (c.about === 'editor') o.runEditorCommand?.(c.feature, c.id);
    else if (!commandHere(c)) return;
    else c.run?.();
  }
  /**
   * A key pressed on the page that a command answers to (an `editor` one is the
   * editor's): done. A panel's keys open it; if it is open, close it, or ask it
   * again where it does not toggle (0089). True if it was a command's.
   */
  function commandKey(e: KeyboardEvent): boolean {
    for (const c of commands.value) {
      if (!c.keys || c.about === 'editor' || !keyMatches(e, c.keys)) continue;
      // A document's command waits for a document (the keys do nothing without one).
      if (!commandHere(c)) return false;
      e.preventDefault();
      if (c.search) {
        askSearch();
      } else if (c.view) {
        askView(`${c.feature}:${c.view}`);
      } else if (c.panel) {
        const spec = findPanel(c.feature, c.panel);
        if (panelOpen(c.feature, c.panel) && spec?.toggle !== false) closePanel(c.feature, c.panel);
        else askPanel(c.feature, c.panel);
      } else {
        c.run?.();
      }
      return true;
    }
    return false;
  }
  /**
   * Every feature's commands and panels that may be used now, by name (0192: Go to file's, after `>`): a document's and
   * the editor's only while a document is shown; Go to file's own dialog, and a search's field, not among them.
   */
  function featureCommandList(): PaletteCommand[] {
    return commands.value
      .filter((c) => !c.search && (c.about === 'editor' ? o.documentShown() : commandHere(c)) && !(c.feature === 'quickopen' && c.panel === 'open'))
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
   * What features add to the open document's ⋯ menu (0192): their panels, together under Show, each ticked while it
   * is open; and the rest, each feature's lines in a group of their own, those of features with one heading on the
   * shortcuts sheet (Preview's and the Outline's) together. Made as the menu opens, each given the document's live
   * view and header (0094: its words).
   */
  function documentMenu(path: string, type: DocumentType, source: boolean, doc: OpenDocument): { panels: (FeatureMenuItem & { checked: boolean })[]; groups: MenuLine[][] } {
    const panels: (FeatureMenuItem & { checked: boolean })[] = [];
    const groups = new Map<string, MenuLine[]>();
    for (const f of features.value) {
      let entries: FeatureMenuEntry[];
      try {
        entries = f.feature.documentMenu?.({ ...f.ctx, path, type, source, ...doc }) ?? [];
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
        // A panel shown with the document (beside it, over it, at its foot) under Show; one that is a dialog, a thing
        // to do, with the rest.
        if (c?.panel && !isMenuNote(line) && findPanel(f.feature.id, c.panel)?.place !== 'dialog') panels.push({ ...line, checked: panelOpen(f.feature.id, c.panel) });
        else lines.push(line);
      }
      if (!lines.length) continue;
      const key = f.feature.helpGroup ?? `feature:${f.feature.id}`;
      groups.set(key, [...(groups.get(key) ?? []), ...lines]);
    }
    return { panels, groups: [...groups.values()] };
  }
  /** Lines features add to the ⋯ menu's foot, above whether it is saved (0094: its word count). */
  function documentFooter(path: string, type: DocumentType, source: boolean, doc: OpenDocument): { text: string; testid?: string; title?: string; run?(): void }[] {
    return features.value.flatMap((f) => {
      try {
        const line = f.feature.documentFooter?.({ ...f.ctx, path, type, source, ...doc });
        return line ? [line] : [];
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to the menu's foot`, e);
        return [];
      }
    });
  }
  /** Header fields the features in use keep for themselves (0182): not listed in Document settings' fields. */
  function ownHeaderFields(): string[] {
    return [...new Set(features.value.flatMap((f) => f.feature.ownHeaderFields ?? []))];
  }
  /** Header fields a past version restored keeps as they are now (0182), as the features in use say. */
  function restoreKeeps(): string[] {
    return [...new Set(features.value.flatMap((f) => f.feature.restoreKeeps ?? []))];
  }
  /** A link followed in a document, offered to the features first (0182): whether one took it. */
  function openLink(href: string, from: string | null): boolean {
    for (const f of features.value) {
      try {
        if (f.feature.openLink?.(href, from, f.ctx)) return true;
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not follow a link`, e);
      }
    }
    return false;
  }
  /** Items features add to a file's right-click menu. */
  function fileMenu(path: string): ContextItem[] {
    return features.value.flatMap((f) => {
      try {
        return menuItems(f.feature.id, f.feature.fileMenu?.(path, f.ctx) ?? []).map((i) => ({ label: i.label, run: i.run, testid: i.testid }));
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to a file's menu`, e);
        return [];
      }
    });
  }
  /** Features' marks on a file or folder (0093), for navigation. */
  function fileMarks(path: string): FileMark[] {
    return features.value.flatMap((f) => {
      try {
        const m = f.feature.marks?.(path, f.ctx);
        return m ? [m] : [];
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not mark a file`, e);
        return [];
      }
    });
  }
  /** Their lines on the Markdown and shortcuts sheet, as editor modules' are given: their commands' keys, then their own lines. */
  const help = computed(() => Object.fromEntries(features.value.flatMap((f) => {
    const lines = [...commandHelp(commands.value.filter((c) => c.feature === f.feature.id)), ...(f.feature.help ?? [])];
    return lines.length ? [[`feature:${f.feature.id}`, { help: lines }]] : [];
  })));

  /**
   * A file shown as it is, open, with the places its view names in it (0202): each feature in use that acts there
   * (`shown`) started on it, and again as the features in use change; each guarded, so one that fails keeps no other
   * from it. Returns how to stop them all (the file closed).
   */
  function shownFile(path: string, type: string, places: FilePlaces, layer: HTMLElement): () => void {
    const host = api.value;
    let started: { id: string; shown: FeatureShown | null; stop: (() => void) | null }[] = [];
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
      for (const f of features.value) {
        if (!f.feature.shown) continue;
        try {
          const got = f.feature.shown({
            ...f.ctx, path, type, places, layer,
            companions: async (suffix) => (await host.companions(path, suffix).catch(() => [])).map((c) => ({ person: c.person, text: c.text })),
          });
          // A function (2.1) is how it stops; an object (2.7) may offer actions for a selection too.
          const shown = got && typeof got === 'object' ? got : null;
          started.push({ id: f.feature.id, shown, stop: typeof got === 'function' ? got : shown?.stop ? () => shown.stop!() : null });
        } catch (e) {
          console.error(`[kuraa] the feature ${f.feature.id} could not act on ${path}`, e);
        }
      }
    };
    start();
    const offSelection = places.onSelection(showBar);
    const unwatch = watch(() => features.value.filter((f) => f.feature.shown).map((f) => f.feature.id).join(' '), start);
    return () => {
      offSelection();
      unwatch();
      stopAll();
    };
  }

  /** What features show on a past version of a document, with what was kept beside it then. */
  function pastEditors(path: string, type: DocumentType, commit: CommitInfo): ((doc: PMNode) => { plugins: Plugin[]; destroy(): void }) | undefined {
    const list = features.value.filter((f) => f.feature.editor);
    if (!list.length) return undefined;
    const at = commit.path || path;
    const host = api.value;
    return () => {
      const made = list.flatMap((f) => {
        try {
          return [{ id: f.feature.id, editor: f.feature.editor!({
            ...f.ctx, path: at, type, schema: type.schema, readOnly: true, state: null,
            companions: async (suffix) => (await host.companions(at, suffix, commit.hash).catch(() => [])).map((c) => ({ person: c.person, text: c.text })),
            sourceMap: (d) => sourceMapOf(type, d, type.parse(type.serialize(d))),
            redraw: () => undefined,
          }) }];
        } catch (e) {
          console.error(`[kuraa] the feature ${f.feature.id} could not show a past version`, e);
          return [];
        }
      });
      // Each feature's plugins guarded (0189), and each taken down on its own: one that fails never blanks the version, or keeps another from stopping.
      const plugins = made.flatMap(({ id, editor }) => {
        try {
          return (editor.plugins?.() ?? []).map((plugin) => guardPlugin(plugin, (e, where) => console.error(`[kuraa] the feature ${id}'s plugin failed (${where}) on a past version`, e)));
        } catch (e) {
          console.error(`[kuraa] the feature ${id} has no plugins for a past version`, e);
          return [];
        }
      });
      const destroy = () => made.forEach(({ id, editor }) => {
        try {
          editor.destroy?.();
        } catch (e) {
          console.error(`[kuraa] the feature ${id} did not close a past version cleanly`, e);
        }
      });
      return { plugins, destroy };
    };
  }

  // Navigation (0087): a layout places it, views show the files. Until the host
  // has said how features stand for the workspace (and with none open), the
  // client's own layouts and views are used, as on by default, so the page does
  // not start without them and then change.
  const storedLayout = browserStorage().local.get(LAYOUT_KEY);
  const navFeatures = computed<ActiveFeature[]>(() => {
    if (known.value && ready.value) return features.value;
    const assumed: FeatureStatus[] = Object.values(clients())
      .filter((f) => f.layout || f.views?.length)
      .map((f) => ({ id: f.id, label: f.id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: false, companions: [], me: null }));
    return activeFeatures(clients(), assumed, hidden.value, contexts);
  });
  /** The layout in use: the one this person chose (in this browser), else the first. */
  const layout = computed(() => {
    const layouts = navFeatures.value.filter((f) => f.feature.layout);
    return layouts.find((f) => f.feature.layout!.id === storedLayout) ?? layouts[0] ?? null;
  });
  /** The layout that could not draw itself (its `feature:layout`), if one could not (0189): taken as none. */
  const layoutFailed = ref<string | null>(null);
  const layoutKey = (l: ActiveFeature | null) => (l?.feature.layout ? `${l.feature.id}:${l.feature.layout.id}` : '');
  /** A layout's mount threw: navigation is the core's menu, as with no layout, rather than an empty column. */
  function layoutCouldNotDraw(key: string) {
    layoutFailed.value = key;
  }
  /** No layout gives navigation (or the one there is could not draw itself): the core's own menu at the upper left. */
  const fallback = computed(() => !layout.value?.feature.layout?.navigation || layoutFailed.value === layoutKey(layout.value));
  const views = computed(() => (ready.value ? navFeatures.value.flatMap((f) => (f.feature.views ?? []).map((view) => ({ active: f, view }))) : []));
  /** Views of a folder for the main area (0096), by `feature:view`, from the features in use. */
  const folderViews = computed(() => (ready.value ? features.value.flatMap((f) => (f.feature.folderViews ?? []).map((view) => ({ active: f, view, key: `${f.feature.id}:${view.id}` }))) : []));
  /** The pages features show in the main area (0179), each by its feature's id and its own. */
  const pages = computed(() => (ready.value ? features.value.flatMap((f) => (f.feature.pages ?? []).map((page) => ({ active: f, page, key: `${f.feature.id}:${page.id}` }))) : []));

  return {
    status, known, hidden, setHidden, load, turn, messages, coreHost, toolsChanged, codeChanged,
    features, forSettings, relations, dispose,
    sidePanel, inspectorPanel, overPanels, dialogPanels, footPanels, askPanel, closePanel, panelOpen, panelButtons, pageAlone, setPageAlone,
    search, askSearch, onSearchAsked, mountSearch, onViewAsked,
    commands, editorCommands, commandKey, menuItems, menuLines, runCommand,
    documentMenu, documentFooter, featureCommandList, fileMenu, fileMarks, help, pastEditors, shownFile, openLink, restoreKeeps, ownHeaderFields,
    layout, fallback, layoutFailed, layoutCouldNotDraw, views, folderViews, pages,
  };
}

export type FeatureHost = ReturnType<typeof useFeatureHost>;
