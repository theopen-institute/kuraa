// A page part's context, faked (0417 §12): the workspace's files in memory, what the part says, opens and asks
// recorded, its settings in memory, its routes answered by the handlers the test gives (checked by their definitions,
// as the host checks them), any `may` refused on request, and services given or absent (the editor's: fakeFormats,
// fakeBlocks, fakeCode, services.ts). Started with `start(page)`, its contributions read with `contributionsOf`.
import { isBytes, offersOf, pointOwner, serviceMajorProblem, serviceName, servicesByName, SPEND, type Budget, type Contributed, type Contribution, type ContributionPoint, type FeatureSettings, type FeatureStatus, type Json, type Person, type RouteDef, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { checkedPagePart, KURAA_SYNC_STATE, type SyncState, type SyncStateService } from '@kuraa-writer/page-kit';
import { callRoute, type PartRoute } from '@kuraa-writer/host-kit';
import { KURAA_ROOMS, type RoomsService } from '@kuraa-writer/page-kit';
import type { DialogOptions, DocumentFiles, EditorCommand, Elsewhere, FileDrag, FileDropTarget, FileMark, ImageToAdd, Moment, NavigationFile, OpenIn, Page, PageContext, PagePart, PaletteCommand, Platform, PopoverOptions, ProviderSlot, SettingsPlace, ShellProviders, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient } from '@kuraa-writer/page-kit';
import { budgetOf, EVERY_MAY, FAKE_ME, FAKE_PERSON, listeners, refusal, settingsBySchema } from './base.js';
import type { FakeRooms } from './rooms.js';
import { fakeDrags, type FakeDrags } from './drags.js';

type DocumentType = NonNullable<ReturnType<PageContext['files']['typeOf']>>;

/** What a fake page context is told. */
export interface FakePageOptions {
  /** Its feature's id: `test` where unsaid. */
  id?: string;
  person?: Person;
  people?: { [id: string]: string };
  /** How the host says the feature stands, beside what the fake says (on, its settings, its `may`). */
  status?: Partial<FeatureStatus>;
  settings?: FeatureSettings;
  /**
   * Its host part's settings schema (`HostFeature.settings`, 0417 §4): settings saved that it does not take are refused,
   * in the host's words, as the host refuses them.
   */
  settingsSchema?: StandardSchemaV1<unknown, unknown>;
  you?: FeatureSettings;
  /**
   * How the workspace syncs (`kuraa.sync-state`, 0417 §6), for a part whose manifest names it: given as the service's
   * `now()` (null: not read yet), changed with `setSyncState`. Unsaid: the service is not here.
   */
  syncState?: SyncState | null;
  /**
   * Documents' rooms (`kuraa.rooms`, 0423 §4), for a part whose manifest names them (`fakeRooms`): `open` refused, as the
   * page refuses it, without `workspace.live` in `may`. Unsaid: the service is not here.
   */
  rooms?: FakeRooms;
  /** What its manifest's `may` says: every entry where unsaid. A member needing one not here refuses, as the page's does. */
  may?: readonly string[];
  /** Its host part's routes (`route(def, handler)`, or the part's own `routes`): what `ctx.route` asks. */
  routes?: readonly PartRoute[];
  /** The workspace's files, as the file tree has them. */
  files?: NavigationFile[];
  order?: { [folder: string]: string[] };
  marks?: { [path: string]: FileMark[] };
  typeOf?(path: string): DocumentType | undefined;
  folderText?(folder: string, names: readonly string[]): string | null;
  elsewhere?: Elsewhere;
  /** The files opened lately (0955), most recent first; none by default. */
  recent?: string[];
  /** Files links name that are not yours to read (0960); none by default. */
  notYours?: string[];
  /** Whether the person only reads the workspace, and may make nothing in it (0508); not by default. */
  onlyReads?: boolean;
  /**
   * Services its manifest names, by name (null: none here now): the core's (`kuraa.formats`: fakeFormats; `kuraa.blocks`:
   * fakeBlocks; `kuraa.code`: fakeCode), the editor's, other features'. Its own (under its id) its part offers, once
   * started, as the page gives them; others throw.
   */
  services?: { [name: string]: object | null };
  /** Slots' providers (`ctx.provider`), by slot: none where unsaid. */
  providers?: { [K in Exclude<ProviderSlot, 'themeEditor'>]?: NonNullable<ShellProviders[K]> };
  /** The workspace's files' texts and images, as a document reaches them (`files.of`), by path: none where unsaid. */
  texts?: { [path: string]: string };
  /** Every component's `editor` commands (`window.editorCommands`). */
  editorCommands?: EditorCommand[];
  /** A modal dialog open over the page (`window.modalOpen`): none where unsaid. */
  modalOpen?: boolean;
  /** The device's services (`fakePlatform`): none where unsaid. */
  platform?: Platform;
  budget?: Budget;
  /** What the components in use contribute to its own points, by the point's id. */
  contributions?: { [point: string]: Contributed<unknown>[] };
  commands?: PaletteCommand[];
  /** How the person answers what the window asks: cancelled (null, false) where unsaid. */
  answers?: {
    ask?(message: string, value?: string): string | null;
    confirm?(message: string): boolean;
    choose?<T>(items: WindowChoice<T>[]): T | null;
    chooseImages?(images: ImageToAdd[]): ImageToAdd[] | null;
    /** The item chosen from a menu, run as the menu closes; none where unsaid. */
    menu?(items: WindowMenuItem[]): WindowMenuItem | null;
  };
}

/** A popover or a dialog the part opened. */
export interface FakeTransient {
  kind: 'popover' | 'dialog';
  options: PopoverOptions | DialogOptions;
  transient: WindowTransient;
}

/** A fake page context, and what the test reads of it and does to it. */
export interface FakePageContext extends PageContext, FakeDrags {
  /** What it said (`notify`). */
  readonly notified: { text: string; kind: 'info' | 'warn'; document: boolean }[];
  /** The files it opened, where, and at what. */
  readonly opened: { path: string; at?: { from: number; to: number }; in?: OpenIn; match?: Json }[];
  /** The routes it asked, with what. */
  readonly asked: { def: RouteDef; input: unknown }[];
  /** The menus it opened, and what was in each. */
  readonly menus: { at: WindowAnchor; items: WindowMenuItem[] }[];
  readonly transients: FakeTransient[];
  /** What it asked the person (`ask`, `confirm`, `choose`, `chooseImages`). */
  readonly questions: { kind: 'ask' | 'confirm' | 'choose' | 'chooseImages'; message?: string; items?: unknown[] }[];
  /** The links it followed (`window.openLink`), and from where. */
  readonly links: { href: string; from: string | null }[];
  /** The images kept beside a document (`files.of(path).uploadImage`), by the document and the name asked. */
  readonly uploaded: { doc: string; name: string; path: string }[];
  /** The elements it gave as layers over an editor (`window.overEditor`), while not stopped. */
  readonly layers: HTMLElement[];
  /** The surfaces it opened and closed. */
  readonly surfaces: { did: 'open' | 'close'; id: string; arg?: Json }[];
  /** What it showed in the main area or in Settings. */
  readonly shown: ({ folder: string; view?: string } | { files: string[]; view?: string } | { page: string; arg: Json } | { settings: SettingsPlace })[];
  readonly moments: Moment[];
  /** Its `files.changed()` and `files.marksChanged()`, in order. */
  readonly changes: ('files' | 'marks')[];
  /** The file an element made a handle by `files.dragFile` drags now, if it is one and has one to drag; else null. */
  dragged(element: HTMLElement): string | null;
  /**
   * A workspace file dropped on an element made a target by `files.dropTarget` (⌥ held, and where, as said): whether it
   * took it (it accepts it, is told it is over it, then of the drop).
   */
  dropFile(element: HTMLElement, path: string, o?: { altKey?: boolean; x?: number; y?: number }): boolean;
  /** Its host part told it something. */
  tell(message: Json, path?: string | null): void;
  /** Its settings for the workspace changed (here or by anyone in it). */
  setSettings(settings: FeatureSettings): void;
  /** How the workspace syncs changed (`kuraa.sync-state`): those listening told. */
  setSyncState(state: SyncState | null): void;
  setBudget(budget: Budget): void;
  /** The workspace's files changed. */
  setFiles(files: NavigationFile[]): void;
  /** One file edited alone (0834: its title typed in an open document): the list has it so, those listening told with it. */
  editFile(file: NavigationFile): void;
  credentialsChanged(): void;
  contributionsChanged(): void;
  /** Every component's `editor` commands changed (`window.onEditorCommandsChange`). */
  setEditorCommands(commands: EditorCommand[]): void;
  /** A modal dialog opened over the page, or closed (`window.modalOpen`). */
  setModalOpen(open: boolean): void;
  /** Its page part started with this context, as the page starts it. */
  start(page: Page): PagePart;
  /** The part stopped as the page stops it: its `close`, then every subscription made through the context undone. */
  stop(): void;
  /** How many subscriptions made through the context are not undone. */
  listening(): number;
}

/** What a part contributes to one point, as the point's reader has it. */
export function contributionsOf<T>(part: PagePart | { contributes?: readonly Contribution[] } | void, point: ContributionPoint<T>): T[] {
  return (part?.contributes ?? []).filter((c) => c.point.id === point.id && c.point.version === point.version).map((c) => c.contribution as T);
}

/** How a workspace syncs (`kuraa.sync-state`), as a test says it: its devices' and online copies' standings, the rest as all is well. */
export function fakeSyncState(standings: SyncState['standings'] = [], more: Partial<Omit<SyncState, 'standings'>> = {}): SyncState {
  return { removed: false, offline: false, noContactSince: null, standings, ...more };
}

/** An element for a popover or a dialog: the page's, where the test has one; else a bare stand-in. */
const element = (): HTMLElement => (globalThis.document?.createElement('div') ?? { dataset: {} }) as HTMLElement;

/**
 * A page part's context (0417 §3, §12), in memory: files and their marks, `notify`, the window's menus, popovers,
 * dialogs, questions and surfaces recorded, settings in memory, routes answered by the handlers given, `may` refused
 * where the options leave it out, services given or absent.
 */
export function fakePageContext(o: FakePageOptions = {}): FakePageContext {
  const id = o.id ?? 'test';
  const may = o.may ?? EVERY_MAY;
  const person = o.person ?? FAKE_PERSON;
  const b = budgetOf(o.budget ?? SPEND);
  let settings = o.settings ?? {};
  let you = o.you ?? {};
  let syncState = o.syncState ?? null;
  let files = [...(o.files ?? [])];
  const order = { ...o.order };
  const folderIcons = new Map<string, string>();
  let alone = false;
  let part: PagePart | void;
  /** The services its part offers while it runs, read as the page reads them (`ownServices`). */
  let offered: { [name: string]: object } = {};
  let shownPage: { page: string; arg: Json } | null = null;
  const subs = new Set<() => void>();
  const sub = (stop: () => void) => {
    const once = () => void (subs.delete(once) && stop());
    subs.add(once);
    return once;
  };
  const told = { sync: listeners<[SyncState | null]>(), settings: listeners<[FeatureSettings]>(), you: listeners<[FeatureSettings]>(), files: listeners<[file?: NavigationFile]>(), message: listeners<[Json, string | null]>(), credentials: listeners<[]>(), contributions: listeners<[]>(), moment: listeners<[Moment]>(), alone: listeners<[boolean]>(), commands: listeners<[]>(), editorCommands: listeners<[]>() };
  let editorCommands = [...(o.editorCommands ?? [])];
  let modalOpen = o.modalOpen ?? false;
  const check = (entry: string, doing: string) => {
    if (!may.includes(entry)) throw refusal(id, entry, doing);
  };
  const gated = <A extends unknown[], R>(entry: string, doing: string, run: (...a: A) => R) => async (...a: A): Promise<Awaited<R>> => {
    check(entry, doing);
    const r = await run(...a);
    told.files.tell();
    return r;
  };
  // Its file drags' handles and targets (`files.dragFile`, `files.dropTarget`), by element.
  const handles = new Map<HTMLElement, string | (() => string | null)>();
  const targets = new Map<HTMLElement, FileDropTarget>();
  const under = (path: string, from: string) => path === from || path.startsWith(`${from.replace(/\/$/, '')}/`);
  const rec = {
    notified: [] as FakePageContext['notified'][number][],
    opened: [] as FakePageContext['opened'][number][],
    asked: [] as { def: RouteDef; input: unknown }[],
    menus: [] as { at: WindowAnchor; items: WindowMenuItem[] }[],
    transients: [] as FakeTransient[],
    questions: [] as FakePageContext['questions'][number][],
    surfaces: [] as FakePageContext['surfaces'][number][],
    shown: [] as FakePageContext['shown'][number][],
    moments: [] as Moment[],
    changes: [] as ('files' | 'marks')[],
    links: [] as FakePageContext['links'][number][],
    uploaded: [] as FakePageContext['uploaded'][number][],
    layers: [] as HTMLElement[],
  };
  // A document's files (`files.of`): the texts the test gives; images shown at made-up addresses, kept beside it under
  // images/, until closed.
  const documentFiles = (doc: string): DocumentFiles => {
    let closed = false;
    const folder = doc.includes('/') ? doc.slice(0, doc.lastIndexOf('/') + 1) : '';
    return {
      text: async (path) => o.texts?.[path] ?? null,
      imageUrl: async (path) => (!closed && o.texts && path in o.texts ? `fake-image:${path}` : null),
      uploadImage: async (_file, name) => {
        const path = `images/${name}`;
        rec.uploaded.push({ doc, name, path: folder + path });
        return path;
      },
      commit: async () => null,
      close: () => void (closed = true),
    };
  };
  const transient = (kind: FakeTransient['kind'], mount: WindowMount, options: PopoverOptions | DialogOptions): WindowTransient => {
    let open = true;
    const mounted: { stop?: ((how: WindowClosing) => void) | void } = {};
    let closed!: (how: WindowClosing) => void;
    const t: WindowTransient = {
      element: element(),
      close: (how = 'done') => {
        if (!open) return;
        open = false;
        mounted.stop?.(how);
        closed(how);
      },
      move: () => undefined,
      open: () => open,
      closed: new Promise((r) => (closed = r)),
    };
    for (const x of rec.transients) if (x.transient.open()) x.transient.close('replaced');
    rec.transients.push({ kind, options, transient: t });
    mounted.stop = mount(t.element, t);
    return t;
  };
  // How the workspace syncs (`kuraa.sync-state`): as the test says, those listening told as it changes.
  const syncService: SyncStateService = { now: () => syncState, onChange: (fn) => sub(told.sync.add(fn)) };
  // Documents' rooms (`kuraa.rooms`): the test's, opened only where `may` says `workspace.live`, as the page has it.
  const roomsService: RoomsService | null = o.rooms
    ? {
        open: (path, options) => {
          check('workspace.live', 'opens a document live');
          return o.rooms!.open(path, options);
        },
        opens: (path) => o.rooms!.opens(path),
      }
    : null;
  // Its drags (0426 H4: `ctx.drag`), drags.ts: items, targets, lists scrolled, listeners, a drag played by the test.
  const drags = fakeDrags(sub);
  const ctx: PageContext = {
    person: () => person,
    people: async () => o.people ?? {},
    status: () => ({ id, label: id, description: '', on: true, host: true, workspace: true, mayChange: true, companions: [], me: FAKE_ME, ...o.status, settings, points: { requires: {}, uses: {}, provides: {}, ...o.status?.points, may: [...may] } }),
    you: {
      get: () => you,
      set: (s) => told.you.tell((you = s ?? {})),
      onChanged: (fn) => sub(told.you.add(fn)),
    },
    settings: {
      get: () => settings,
      // Refused, as the host refuses them, where its schema does not take them.
      save: async (s) => {
        settingsBySchema(id, o.settingsSchema, s);
        told.settings.tell((settings = s));
      },
      onChanged: (fn) => sub(told.settings.add(fn)),
    },
    // Asked as the host would ask its part's route: what is sent checked by the definition, then the reply.
    route: (async (def: RouteDef, input: { body?: unknown } = {}) => {
      rec.asked.push({ def, input });
      const body = input.body instanceof Blob ? new Uint8Array(await input.body.arrayBuffer()) : input.body;
      const reply = await callRoute(o.routes, def, { ...input, body, person } as never);
      if (!isBytes(def.reply)) return reply;
      const bytes = reply as { data: Uint8Array | AsyncIterable<Uint8Array>; type: string };
      const chunks: Uint8Array[] = [];
      if (bytes.data instanceof Uint8Array) chunks.push(bytes.data);
      else for await (const c of bytes.data) chunks.push(c);
      return new Response(new Blob(chunks as BlobPart[], { type: bytes.type }));
    }) as PageContext['route'],
    notify: (text, kind = 'info', options) => {
      check('notify', 'tells you something');
      rec.notified.push({ text, kind, document: options?.document ?? false });
    },
    platform: (name) => o.platform?.get(name) ?? null,
    // By its point's token (0468) or by name, as before it.
    service: ((asked: string | { readonly id: string }) => {
      const name = serviceName(asked);
      if (name === KURAA_SYNC_STATE.id && o.syncState !== undefined) return syncService;
      if (name === KURAA_ROOMS.id && o.rooms) return roomsService;
      // Its own (1000 K1: under its whole id, `acme.words.counts` acme.words'), as its part offers it, named or not.
      if (pointOwner(name) === id && !(o.services && name in o.services)) return offered[name] ?? null;
      if (!o.services || !(name in o.services)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so`);
      return o.services[name] ?? null;
    }) as PageContext['service'],
    budget: b.budget,
    onBudget: (fn) => sub(b.onBudget(fn)),
    moment: (m) => {
      rec.moments.push(m);
      told.moment.tell(m);
    },
    onMoment: (fn) => sub(told.moment.add(fn)),
    explain: (e) => ({ text: e instanceof Error ? e.message : String(e), details: null }),
    keyLabel: (keys) => keys,
    onMessage: (fn) => sub(told.message.add(fn)),
    onCredentialsChange: (fn) => sub(told.credentials.add(fn)),
    contributions: <T>(point: ContributionPoint<T>) => (o.contributions?.[point.id] ?? []) as Contributed<T>[],
    onContributions: (fn) => sub(told.contributions.add(fn)),
    files: {
      list: () => files,
      onChange: (fn) => sub(told.files.add(fn)),
      typeOf: (path) => o.typeOf?.(path),
      order: (folder) => order[folder] ?? null,
      folderIcon: (folder) => folderIcons.get(folder) ?? null,
      setFolderIcon: gated('workspace.edit', 'sets a folder’s icon', async (folder: string, icon: string | null) => {
        if (icon === null) folderIcons.delete(folder);
        else folderIcons.set(folder, icon);
        told.files.tell();
      }),
      folderText: (folder, names) => o.folderText?.(folder, names) ?? null,
      elsewhere: () => o.elsewhere ?? null,
      recent: () => [...(o.recent ?? [])],
      notYours: (path) => (o.notYours ?? []).includes(path),
      mayMakeIn: async () => !o.onlyReads,
      open: (path, at, w) => void rec.opened.push({ path, ...(at ? { at } : {}), ...(w?.in ? { in: w.in } : {}) }),
      openWhenMade: (_title, made, w) => void made.then((path) => rec.opened.push({ path, ...(w?.in ? { in: w.in } : {}) }), () => undefined),
      openMatch: (path, target) => void rec.opened.push({ path, match: target as unknown as Json }),
      move: gated('workspace.move', 'moves a file', (from: string, to: string) => {
        files = files.map((f) => (under(f.path, from) ? { ...f, path: to + f.path.slice(from.length) } : f));
      }),
      delete: gated('workspace.delete', 'deletes a file', (path: string) => {
        const gone = files.filter((f) => under(f.path, path));
        files = files.filter((f) => !gone.includes(f));
        return async () => void (files = [...files, ...gone]);
      }),
      create: gated('workspace.create', 'makes a document', (folder = '') => {
        const at = (n: number) => `${folder ? `${folder}/` : ''}Untitled${n ? ` ${n + 1}` : ''}.md`;
        let n = 0;
        while (files.some((f) => f.path === at(n))) n++;
        files = [...files, { path: at(n), type: 'pandoc-markdown', title: null }];
        rec.opened.push({ path: at(n) });
        return at(n);
      }),
      // Files added as they are (kuraa.page.files 1.2): each at its path in the folder, a folder dropped keeping its own.
      add: gated('workspace.create', 'adds files', (folder: string, added: File[], paths: string[] = []) => {
        const made = added.map((f, i) => `${folder ? `${folder}/` : ''}${paths[i] || f.name}`);
        files = [...files, ...made.map((path) => ({ path, type: null, title: null }))];
        return made;
      }),
      place: gated('workspace.edit', 'arranges a folder', (path: string, folder: string, names: string[]) => {
        const name = path.replace(/\/$/, '').split('/').pop()!;
        const to = folder ? `${folder}/${name}` : name;
        if (to !== path.replace(/\/$/, '')) files = files.map((f) => (under(f.path, path) ? { ...f, path: to + f.path.slice(path.replace(/\/$/, '').length) } : f));
        order[folder] = names;
        return true;
      }),
      changed: () => {
        rec.changes.push('files');
        told.files.tell();
      },
      marksChanged: () => void rec.changes.push('marks'),
      marks: (path) => o.marks?.[path] ?? [],
      dragFile: (el, path) => {
        handles.set(el, path);
        return sub(() => handles.delete(el));
      },
      dropTarget: (el, target) => {
        targets.set(el, target);
        return sub(() => targets.delete(el));
      },
      of: (path) => {
        const f = documentFiles(path);
        const stop = sub(f.close);
        return { ...f, close: stop };
      },
    },
    window: {
      menu: async (at, items) => {
        rec.menus.push({ at, items });
        o.answers?.menu?.(items)?.run();
      },
      choose: async <T>(items: WindowChoice<T>[]) => {
        rec.questions.push({ kind: 'choose', items });
        return o.answers?.choose?.(items) ?? null;
      },
      popover: (_at, mount, options) => transient('popover', mount, options),
      dialog: (mount, options) => transient('dialog', mount, options),
      ask: async (message, value) => (rec.questions.push({ kind: 'ask', message }), o.answers?.ask?.(message, value) ?? null),
      confirm: async (message) => (rec.questions.push({ kind: 'confirm', message }), o.answers?.confirm?.(message) ?? false),
      chooseImages: async (images) => (rec.questions.push({ kind: 'chooseImages', items: images }), o.answers?.chooseImages?.(images) ?? null),
      open: (surfaceId, arg) => void rec.surfaces.push({ did: 'open', id: surfaceId, ...(arg === undefined ? {} : { arg }) }),
      close: (surfaceId) => void rec.surfaces.push({ did: 'close', id: surfaceId }),
      showFolder: (folder, view) => (rec.shown.push({ folder, ...(view ? { view } : {}) }), true),
      showFiles: (paths, view) => (rec.shown.push({ files: [...paths], ...(view ? { view } : {}) }), true),
      showPage: (page, arg) => (rec.shown.push((shownPage = { page, arg })), true),
      shownPage: () => shownPage,
      waysToOpen: () => (['here', 'tab', 'beside', 'side-peek', 'center-peek'] as const).map((w) => ({ in: w, name: w, menu: w, also: [] })),
      openSettings: (place) => void rec.shown.push({ settings: place }),
      mayMakeWorkspace: () => false,
      newWorkspace: async () => null,
      setPageAlone: (on) => void (alone !== on && told.alone.tell((alone = on))),
      pageAlone: () => alone,
      onPageAlone: (fn) => sub(told.alone.add(fn)),
      commandList: () => o.commands ?? [],
      onCommandListChange: (fn) => sub(told.commands.add(fn)),
      overEditor: (el) => {
        rec.layers.push(el);
        return sub(() => {
          const i = rec.layers.indexOf(el);
          if (i >= 0) rec.layers.splice(i, 1);
        });
      },
      openLink: (href, from) => void rec.links.push({ href, from }),
      editorCommands: () => editorCommands,
      onEditorCommandsChange: (fn) => sub(told.editorCommands.add(fn)),
      modalOpen: () => modalOpen,
    },
    provider: ((slot: Exclude<ProviderSlot, 'themeEditor'>) => o.providers?.[slot] ?? null) as PageContext['provider'],
    drag: drags.drag,
  };
  return Object.assign(ctx, rec, drags.fakes, {
    tell: (message: Json, path: string | null = null) => told.message.tell(message, path),
    setSettings: (s: FeatureSettings) => told.settings.tell((settings = s)),
    setSyncState: (s: SyncState | null) => told.sync.tell((syncState = s)),
    setBudget: b.setBudget,
    setFiles: (f: NavigationFile[]) => {
      files = [...f];
      told.files.tell();
    },
    editFile: (file: NavigationFile) => {
      files = files.map((f) => (f.path === file.path ? file : f));
      told.files.tell(file);
    },
    credentialsChanged: () => told.credentials.tell(),
    contributionsChanged: () => told.contributions.tell(),
    setEditorCommands: (c: EditorCommand[]) => {
      editorCommands = [...c];
      told.editorCommands.tell();
    },
    setModalOpen: (open: boolean) => void (modalOpen = open),
    dragged: (el: HTMLElement) => {
      const path = handles.get(el);
      return path === undefined ? null : typeof path === 'function' ? path() : path;
    },
    dropFile: (el: HTMLElement, path: string, w: { altKey?: boolean; x?: number; y?: number } = {}) => {
      const target = targets.get(el);
      const drag: FileDrag = { path, altKey: w.altKey ?? false, x: w.x ?? 0, y: w.y ?? 0 };
      if (!target || !(target.accepts?.(drag) ?? true)) return false;
      target.over?.(true);
      target.over?.(false);
      target.drop(drag);
      return true;
    },
    // Its services read as the page reads them (1000 K1): only those under its own id, an object, in the major its manifest
    // provides; any other is refused here, where the page says it in the console and leaves it out.
    // What it gives held to what the page kit says, as the page holds it (1000 K2): a part that could not start there, or
    // an entry the page leaves out, refused here.
    start(page: Page) {
      const checked = checkedPagePart(page.page(ctx));
      if ('problem' in checked) throw new Error(`[kuraa] the feature ${page.id} could not start: ${checked.problem}`);
      if (checked.leftOut.length) throw new Error(`[kuraa] the feature ${page.id}: ${checked.leftOut.join('; ')} (the page leaves it out)`);
      part = checked.part;
      const provides = o.status?.points?.provides;
      for (const x of offersOf(part.services)) {
        const problem = serviceMajorProblem(x.point, provides?.[x.point.id]);
        if (problem) throw new Error(`[kuraa] the feature ${page.id}'s service ${x.point.id}: ${problem}: the page leaves it out`);
      }
      const given = servicesByName(part.services) ?? {};
      for (const [name, service] of Object.entries(given)) {
        if (pointOwner(name) !== page.id || !service || typeof service !== 'object') throw new Error(`[kuraa] the feature ${page.id}'s service ${name} is not one of its own (${page.id}.…), or not an object: the page leaves it out`);
      }
      offered = given;
      return part;
    },
    stop() {
      part?.close?.();
      part = undefined;
      offered = {};
      for (const stop of [...subs]) stop();
    },
    listening: () => subs.size,
  });
}
