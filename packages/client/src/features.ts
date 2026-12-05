// Features in the client (docs/decisions/0082-annotations.md): the client halves
// the shell passes (mountApp's `features`), used only where the host has the
// feature loaded and on for the workspace, and this person has not hidden it; a
// person's or a device's feature where it is on for you or this device (0417 §10).
// What each is given (FeatureClientContext) is made here, from what the app
// gives: the host's API, you, notices, dialogs, and opening panels and files.
// The editor (Editor.vue) adds the open document's part; App.vue draws panels,
// menus and settings from what the features contribute.
import { FEATURE_API_MINOR, FEATURE_API_VERSION, POINTS, browserStorage, contributionsTo, serves, versionParts, versionText, inUseWith, passedOver, type ClientFeature, type Contributed, type Contribution, type FeatureServiceName, type EmbeddedEditor, type EmbedOptions, type CoreHost, type CoreService, type ExtensionPoint, type Extending, type FeatureClientContext, type FeatureWindow, type TextEditorHandle, type TextEditorOptions, type NavigationFile, type Elsewhere, type FeaturePoints, type FeatureStatus, type Json, type MatchTarget, type Moment, type Budget, type OpenIn, type PaletteCommand, type Person, type SettingsPlace, isPage, type Page, type PageContext, type PagePart } from '@kuraa/feature-kit/client';
import { NO_PLATFORM, platformLacks, platformServiceLabel, platformServiceOf, type Platform, type PlatformServiceName } from '@kuraa/feature-kit/platform';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';
import type { FeatureSettings } from '@kuraa/feature-kit';
import type { EditorUi } from '@kuraa/editor-kit';
import type { DocumentType } from '@kuraa/kernel';
import type { HostApi } from './api.js';
import type { RouteDef } from '@kuraa/feature-kit';
import type { EditorView } from 'prosemirror-view';
import { EDITOR_EMBED, SHOWN_VIEW, type EditorEmbed, type ShownView } from '@kuraa/editor/contract';
import type { FileMark } from '@kuraa/feature-kit/client';
import { shallowRef, watch } from 'vue';

/**
 * The window's primitives as the shell makes them (featureWindow.ts), for every page half: a feature's context adds
 * opening and closing surfaces, which are the features' runtime's (featureHost.ts).
 */
export type ShellWindow = Omit<FeatureWindow, 'open' | 'close'> & {
  /** Every popover and dialog it has open closed (`replaced`): a surface opened in the dialog layer. */
  closeTransients?(): void;
};

const HIDDEN_KEY = 'kuraa:features-hidden';

/** Whether a feature's manifest names a point (0403): one it requires, uses or provides. */
export const namesPoint = (points: FeaturePoints | undefined, point: string): boolean =>
  !!points && (point in points.requires || point in points.uses || point in points.provides);

/** Whether a feature's manifest provides an extension point in its token's major (0403): `files.rows` 1 as 1.n. */
export const providesPoint = (points: FeaturePoints | undefined, point: { id: string; version: number }): boolean => {
  const own = points?.provides[point.id];
  return own !== undefined && versionParts(own as `${number}.${number}`).major === point.version;
};

/**
 * What the client halves in use contribute to one of a feature's own points (0146): only where its manifest provides
 * the point, in the token's major, and from those whose manifests name it (0403); each guarded, its failures told.
 */
export function contributionsFor<T>(feature: { id: string }, points: FeaturePoints | undefined, point: ExtensionPoint<T>, inUse: readonly { feature: ClientFeature; status: FeatureStatus }[], failed: (from: string, e: unknown) => void): Contributed<T>[] {
  if (!providesPoint(points, point)) {
    throw new Error(`The feature ${feature.id} asks for the contributions to ${point.id} ${point.version}.0, which its manifest does not provide ("provides": { "${point.id}": "${point.version}.0" }).`);
  }
  return contributionsTo({ id: feature.id, provides: [point] }, point, inUse.filter((f) => namesPoint(f.status.points, point.id)).map((f) => f.feature), failed);
}

/**
 * The feature contract a feature's manifest requires, where this page does not serve it (0403: a page may be another
 * version than its host): as people read it ('4.30'). Null where it does, or the host has no manifest for it.
 */
export function featureNotServed(points: FeaturePoints | undefined): string | null {
  const asked = points?.requires['kuraa.feature'];
  return asked !== undefined && !serves(POINTS['kuraa.feature'], asked) ? asked : null;
}

/** What the device must offer for a feature to be any use (0369): the platform's points its manifest requires (0403). */
const platformNeeds = (points: FeaturePoints | undefined): { [point: string]: string } => Object.fromEntries(Object.entries(points?.requires ?? {}).filter(([p]) => p.startsWith('platform.')));

/** The features this person has hidden, in this browser (Settings › Components, You). */
export function loadHiddenFeatures(): string[] {
  try {
    const v = JSON.parse(browserStorage().local.get(HIDDEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenFeatures(ids: string[]): void {
  browserStorage().local.set(HIDDEN_KEY, JSON.stringify(ids));
}

/** What the app gives features. */
export interface FeatureApp {
  api(): HostApi;
  person(): Person;
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
  ui: EditorUi;
  /** The window's primitives (0417), the shell's: the same for every feature. */
  window: ShellWindow;
  /** A surface opened, or closed, by its id (0417 §2: `ctx.window.open`, `close`), any feature's. */
  openSurface(id: string, arg?: Json, o?: { editor?: EditorView }): void;
  closeSurface(id: string): void;
  openPanel(feature: string, panel: string): void;
  closePanel(feature: string, panel: string): void;
  setPageAlone(on: boolean): void;
  pageAlone(): boolean;
  onPageAlone(fn: (on: boolean) => void): () => void;
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /** What can be done now, by name (0192), and being told when it may have changed (0369, step 4). */
  commandList(): PaletteCommand[];
  onCommandListChange(fn: () => void): () => void;
  /** A moment a person may feel (0369, step 4), told to every feature in use. */
  moment(m: Moment): void;
  /** What the device may spend now (0389), and being told when it changes. */
  budget(): Budget;
  onBudget(fn: (budget: Budget) => void): () => void;
  /** The workspace's files, as the file tree has them (0157), and being told when they change. */
  files(): NavigationFile[];
  onFilesChange(fn: () => void): () => void;
  /** The device's other workspaces, open (0415): null where there are none. */
  elsewhere?(): Elsewhere | null;
  openMatch(path: string, target: MatchTarget): void;
  /** The host's own calls, offered to components (0089). */
  host: CoreHost;
  explain(error: unknown): { text: string; details: string | null };
  keyLabel(keys: string): string;
  moveFile(from: string, to: string): Promise<void>;
  /** Show a folder in the main area, in a folder view (0096, 0142). */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /** One of a feature's pages in the main area (0179), and the one shown. */
  showPage(feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }): boolean;
  shownPage(feature: string): { page: string; arg: Json } | null;
  /** Settings, opened at a place (0183). */
  openSettings(place: SettingsPlace): void;
  /** Files made or changed by a feature's host half (0142): the file list asked for again. */
  filesChanged(): void;
  /** A feature's settings for you (0205, part 4: `ctx.you`), setting them, and being told, by feature, when they change. */
  youSettings(feature: string): FeatureSettings;
  setYouSettings(feature: string, settings: FeatureSettings | null): void;
  onYouSettings(fn: (feature: string) => void): () => void;
  /** A feature's marks on files changed (0093): navigation asks again. */
  marksChanged(): void;
  /** A feature's settings or choice changed: ask the host how features stand again. */
  changed(): void;
  /** A workspace file's type, as the client opens it (0123). */
  typeOf(path: string): DocumentType | undefined;
  /** What the client halves in use contribute to one of a feature's own points (0146), guarded. */
  contributions<T>(feature: ClientFeature, point: ExtensionPoint<T>): Contributed<T>[];
  /** Be told, for a feature, when the client halves in use change (0146). */
  onContributions(feature: string, fn: () => void): () => void;
  /** The name of a folder's own text, as the first client half in use that says (0147). */
  folderText(folder: string, names: readonly string[]): string | null;
  /** Navigation's order and place, and ＋'s new document, for every feature (0147). */
  order(folder: string): string[] | null;
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  newFile(folder?: string): Promise<string | null>;
  deleteFile(path: string): Promise<void>;
  /** A document's editor drawn by a component (0148). */
  mountEditor(element: HTMLElement, path: string, o?: EmbedOptions): EmbeddedEditor;
  /** Text that is not a file edited (0177). */
  mountTextEditor(element: HTMLElement, o: TextEditorOptions): TextEditorHandle;
  /** What this device offers (0369): the app's services, or the browser's; none where not given. */
  platform?(): Platform;
}

/** What hosts tell features' client halves, passed on to whoever listens (Editor.vue hears it from rooms). */
export class FeatureMessages {
  private readonly listeners = new Map<string, Set<(message: Json, path: string | null) => void>>();

  on(feature: string, fn: (message: Json, path: string | null) => void): () => void {
    const set = this.listeners.get(feature) ?? new Set();
    set.add(fn);
    this.listeners.set(feature, set);
    return () => set.delete(fn);
  }

  emit(feature: string, message: Json, path: string | null): void {
    for (const fn of [...(this.listeners.get(feature) ?? [])]) {
      try {
        fn(message, path);
      } catch (e) {
        console.error(`[kuraa] the feature ${feature} failed on a message`, e);
      }
    }
  }
}

/**
 * A client half in use: the feature, how it stands now (read anew each time),
 * and what it is given. The same object, and the same context, for as long as
 * the page is open (0091): how features stand changing (one turned on, a
 * feature's settings saved, a merge) never draws a panel or view again, nor
 * starts a feature again.
 */
export interface ActiveFeature {
  readonly feature: ClientFeature;
  readonly status: FeatureStatus;
  readonly ctx: FeatureClientContext;
}

/** Each feature's one ActiveFeature and context, made once and kept; and the services they offer each other (0298). */
export class FeatureContexts {
  private readonly made = new Map<string, { feature: ClientFeature; active: ActiveFeature; last: FeatureStatus }>();
  private readonly offered = new Map<string, { by: ClientFeature; service: object }>();

  /**
   * `live`: how features stand as the host says now (none: what each was last said to be, as assumed). `inUse`: the
   * client halves in use now, whose services others may have.
   */
  constructor(private readonly app: FeatureApp, private readonly messages: FeatureMessages, private readonly live: () => FeatureStatus[], private readonly inUse: () => readonly ActiveFeature[] = () => []) {}

  /**
   * A service a client half in use offers (`ClientFeature.services`, 0298), by name: made once, from its own context,
   * and kept for as long as the page is open (the same for every feature asking); null where the feature whose id
   * names it is not in use, or offers none by that name, or failed to make it (said in the console).
   */
  service(name: string, by?: string): object | null {
    const owner = name.slice(0, name.indexOf('.'));
    // A feature's own service, asked by itself: its own context, in use or not yet said to be (a view drawn before the
    // host has said how features stand, as on reload: the same context, and so the same service, once it has).
    const provider = this.inUse().find((f) => f.feature.id === owner) ?? (by === owner ? this.made.get(owner)?.active : undefined);
    // A page part's (0417 §3): made in its function, beside its contributions, while it runs.
    const part = provider ? pagePartOf(provider.feature) : undefined;
    if (part) return part.services()?.[name] ?? null;
    const make = (provider?.feature.services as Record<string, ((ctx: FeatureClientContext) => object) | undefined> | undefined)?.[name];
    if (!provider || !make) return null;
    let m = this.offered.get(name);
    if (!m || m.by !== provider.feature) {
      try {
        m = { by: provider.feature, service: make(provider.ctx) };
      } catch (e) {
        console.error(`[kuraa] the feature ${owner} could not make its service ${name}`, e);
        return null;
      }
      this.offered.set(name, m);
    }
    return m.service;
  }

  /** What this device offers (0369), for which features it can start. */
  platform(): Platform {
    return this.app.platform?.() ?? NO_PLATFORM;
  }

  /** The feature in use, `status` being how it stands where the host has not said (yet). */
  of(feature: ClientFeature, status: FeatureStatus): ActiveFeature {
    let m = this.made.get(feature.id);
    if (!m || m.feature !== feature) {
      const entry: { feature: ClientFeature; active?: ActiveFeature; last: FeatureStatus } = { feature, last: status };
      const current = () => this.live().find((s) => s.id === feature.id) ?? entry.last;
      const ctx = clientContext(feature, current, this.app, this.messages, (name) => this.service(name, feature.id));
      entry.active = { feature, ctx, get status() { return current(); } };
      m = entry as { feature: ClientFeature; active: ActiveFeature; last: FeatureStatus };
      this.made.set(feature.id, m);
    }
    m.last = status;
    return m.active;
  }
}

/** Which features for you and for this device are switched on or off (0417 §10, featureScopes.ts), by id. */
export interface FeatureChoices {
  person: Readonly<Record<string, boolean>>;
  device: Readonly<Record<string, boolean>>;
}
export const NO_CHOICES: FeatureChoices = { person: {}, device: {} };

/**
 * Whether a feature is on by its scope's choice (0417 §10): a workspace's always (the host has said); a person's or a
 * device's as switched for you or for this device, else as its manifest's `onByDefault` says.
 */
export function chosenOn(status: Pick<FeatureStatus, 'id' | 'scope' | 'onByDefault'>, choices: FeatureChoices): boolean {
  const scope = status.scope ?? 'workspace';
  return scope === 'workspace' || (choices[scope][status.id] ?? status.onByDefault === true);
}

/** Client halves passed over for their version, said once each in the console (0189). */
const saidOtherVersion = new Set<string>();

/**
 * The client halves to use: written for this contract, with their host half
 * loaded and on for the workspace, and not hidden by this person, nor any
 * feature it requires (0146: the host has already counted those that are
 * off), and with all this device offers that its manifest requires (0369,
 * 0403: `platform.menuBar`). In the order the host lists them. A person's or a
 * device's feature (0417 §10) is on as switched for you or for this device
 * (`choices`), not hidden.
 */
export function activeFeatures(clients: Record<string, ClientFeature>, status: FeatureStatus[], hidden: string[], contexts: FeatureContexts, choices: FeatureChoices = NO_CHOICES): ActiveFeature[] {
  const by = new Map(status.map((s) => [s.id, s]));
  const usable = (x: string) => {
    const s = by.get(x);
    return !!s?.on && ((s.scope ?? 'workspace') === 'workspace' ? !hidden.includes(x) : chosenOn(s, choices));
  };
  const inUse = (id: string) => inUseWith(id, usable, (x) => by.get(x)?.requires);
  const out: ActiveFeature[] = [];
  for (const s of status) {
    const feature = clients[s.id];
    const other = feature ? featureNotServed(s.points) : null;
    if (other !== null && !saidOtherVersion.has(s.id)) {
      saidOtherVersion.add(s.id);
      console.warn(`[kuraa] the feature ${s.id}'s client half was written for version ${other} of the feature API; this client speaks ${versionText(FEATURE_API_VERSION, FEATURE_API_MINOR)}: not used`);
    }
    if (!feature || other !== null || !inUse(s.id)) continue;
    // What it needs of the device, where this one lacks it: not started here, never pretended (0369). Settings says why.
    if (platformLacks(platformNeeds(s.points), contexts.platform()).length) continue;
    out.push(contexts.of(feature, s));
  }
  return out;
}

/** How a feature stands with others (0146), for Settings › Components: each a list of features' labels, or sentences. */
export interface FeatureRelations {
  /** The features it requires (those providing the points of others' its manifest requires, as the host says). */
  needs: string[];
  /** Of those, what is off here, or hidden by you: why it is not in use. */
  waitingFor: string[];
  /** The features whose points it contributes to, on either half. */
  addsTo: string[];
  /** The features that contribute to its points. */
  builtOnBy: string[];
  /** Its contributions no feature here can use, and why. */
  passedOver: { point: string; version: number; offered: number[]; owner: string | null }[];
  /** The feature contract its manifest requires, where this page does not serve it (0189, 0403): it is not used. */
  otherVersion: string | null;
  /** What its client half needs of the device that this one does not offer (0369), as people read it: it is not used here. */
  lacks: string[];
  /** What the shell refused of it (0417 §2): keys something else has, a surface it cannot place; each in words. */
  refused: string[];
}

/** `files.rows@1` as a point. */
const fromKey = (key: string): { id: string; version: number } => ({ id: key.slice(0, key.lastIndexOf('@')), version: Number(key.slice(key.lastIndexOf('@') + 1)) });

/**
 * How each feature the host lists stands with the others (0146): from what it
 * requires and provides, as its manifest says (0403, through the host), and
 * what each half contributes (the host's as the host says, the page's as the
 * page has it). A contribution reaches only a point on its own half; which half
 * offers a point the manifest does not say, so each is taken to.
 */
export function featureRelations(status: FeatureStatus[], clients: Record<string, ClientFeature>, hidden: string[] = [], platform: Platform = NO_PLATFORM): Map<string, FeatureRelations> {
  const label = (id: string) => status.find((s) => s.id === id)?.label ?? id;
  const owner = (point: string) => point.slice(0, point.indexOf('.'));
  // Its own points, as its manifest says them (0403), each in its major: the manifest does not say which half offers
  // one, so each half is taken to.
  const own = (s: FeatureStatus) => Object.entries(s.points?.provides ?? {}).map(([id, v]) => ({ id, version: versionParts(v as `${number}.${number}`).major }));
  const hostHalves: Extending[] = status.map((s) => ({
    id: s.id,
    provides: own(s),
    contributes: (s.contributes ?? []).map((k) => ({ point: fromKey(k), contribution: null })),
  }));
  const clientHalves: Extending[] = status.flatMap((s) => (clients[s.id] ? [{ id: s.id, provides: own(s), contributes: clients[s.id]!.contributes }] : []));
  const loaded = new Set(status.map((s) => s.id));
  const out = new Map<string, FeatureRelations>();
  for (const s of status) {
    const needs = (s.requires ?? []).map(label);
    const waitingFor = (s.requires ?? []).filter((r) => !status.find((x) => x.id === r)?.on || hidden.includes(r)).map(label);
    const same = (a: { id: string; version: number }, b: { id: string; version: number }) => a.id === b.id && a.version === b.version;
    const addsTo = new Set<string>();
    const builtOnBy = new Set<string>();
    for (const halves of [hostHalves, clientHalves]) {
      const own = halves.find((h) => h.id === s.id);
      // Its contributions to points another feature offers on this half.
      for (const c of own?.contributes ?? []) {
        if (owner(c.point.id) !== s.id && halves.some((h) => (h.provides ?? []).some((p) => same(p, c.point)))) addsTo.add(owner(c.point.id));
      }
      // Other features' contributions to its points on this half.
      for (const h of halves) {
        if (h.id !== s.id && (h.contributes ?? []).some((c) => (own?.provides ?? []).some((p) => same(p, c.point)))) builtOnBy.add(h.id);
      }
    }
    // A contribution to the core's own points, the shell's or the editor's (0417 §5, §2, §1) is the core's to take, not
    // a component's.
    const passed = [...passedOver(hostHalves), ...passedOver(clientHalves)]
      .filter((x) => x.from === s.id && !/^(kuraa|shell|editor|shown|platform)\./.test(x.point))
      .map((x) => ({ point: x.point, version: x.version, offered: x.offered, owner: loaded.has(owner(x.point)) ? label(owner(x.point)) : null }));
    const client = clients[s.id];
    // Each as people read it; one the device has at an older version, with the version needed (0403).
    const needed = platformNeeds(s.points);
    const lacks = client ? platformLacks(needed, platform).map((name) => (platformServiceOf(`platform.${name}`) && platform.has(name as PlatformServiceName) ? `${platformServiceLabel(name)} ${needed[`platform.${name}`]}` : platformServiceLabel(name))) : [];
    out.set(s.id, { needs, waitingFor, addsTo: [...addsTo].map(label), builtOnBy: [...builtOnBy].map(label), passedOver: passed, otherVersion: client ? featureNotServed(s.points) : null, lacks, refused: [] });
  }
  return out;
}

/** What a client half is given, wherever it is used; `services`, other features' services by name (0298), where they are in use. */
export function clientContext(feature: ClientFeature, status: () => FeatureStatus, app: FeatureApp, messages: FeatureMessages, services: (name: string) => object | null = () => null): FeatureClientContext {
  // Only what its manifest names (0403), as the host says it now.
  const named = (point: string) => namesPoint(status().points, point);
  const platform = (name: string): object | null => {
    if (!named(`platform.${name}`)) throw new Error(`The feature ${feature.id} uses the device's ${name} without its manifest saying so ("uses": { "platform.${name}": "1.0" }).`);
    // Only where the device offers it at a version serving the one its manifest names (0403): a member since then the
    // app might not have.
    const service = platformServiceOf(`platform.${name}`);
    const points = status().points;
    const asked = points?.requires[`platform.${name}`] ?? points?.uses[`platform.${name}`] ?? points?.provides[`platform.${name}`] ?? '1.0';
    const device = app.platform?.() ?? NO_PLATFORM;
    return service && device.serves(service, asked) ? device.get(service) : null;
  };
  return {
    status,
    person: () => app.person(),
    // The policy's people, by the names their identities give (0136): what a person's own files are shown as. Two of
    // one name, each with the start of their identity's ID (0292), so a comment says which.
    people: async () => {
      const p = await forThisWorkspace(app.api, (api) => api.peers());
      const out: { [id: string]: string } = {};
      if (p.enabled) for (const x of p.people?.people ?? []) if (x.name?.trim()) out[x.id] = x.tag ? `${x.name.trim()} (${x.tag})` : x.name.trim();
      return out;
    },
    route: ((def: RouteDef, input: Parameters<HostApi['featureRoute']>[2] = {}) => forThisWorkspace(app.api, (api) => api.featureRoute(feature.id, def, input, app.person()))) as FeatureClientContext['route'],
    saveSettings: async (settings) => {
      await app.api().setFeature(feature.id, { settings }, app.person());
      app.changed();
    },
    you: {
      get: () => app.youSettings(feature.id),
      set: (settings) => app.setYouSettings(feature.id, settings),
      onChanged: (fn) => app.onYouSettings((id) => {
        if (id === feature.id) fn(app.youSettings(feature.id));
      }),
    },
    // Only where its manifest says it may (0417 §9).
    notify: (text, kind, options) => {
      if (!status().points?.may.includes('notify')) throw new Error(`The feature ${feature.id} tells you something without its manifest saying it may ("may": ["notify"]).`);
      app.notify(text, kind, options);
    },
    ui: app.ui,
    // The window's primitives, and surfaces opened and closed by their id (0417 §2).
    window: { ...withoutShell(app.window), open: (id, arg, o) => app.openSurface(id, arg, o), close: (id) => app.closeSurface(id) },
    openPanel: (id) => app.openPanel(feature.id, id),
    closePanel: (id) => app.closePanel(feature.id, id),
    setPageAlone: (on) => app.setPageAlone(on),
    pageAlone: () => app.pageAlone(),
    onPageAlone: (fn) => app.onPageAlone(fn),
    openFile: (path, at, o) => app.openFile(path, at, o),
    commandList: () => app.commandList(),
    onCommandListChange: (fn) => app.onCommandListChange(fn),
    moment: (m) => app.moment(m),
    budget: () => app.budget(),
    onBudget: (fn) => app.onBudget(fn),
    files: () => app.files(),
    onFilesChange: (fn) => app.onFilesChange(fn),
    elsewhere: () => app.elsewhere?.() ?? null,
    onCredentialsChange: (fn) => {
      window.addEventListener(CREDENTIALS_CHANGED, fn);
      return () => window.removeEventListener(CREDENTIALS_CHANGED, fn);
    },
    onMessage: (fn) => messages.on(feature.id, fn),
    openMatch: (path, target) => app.openMatch(path, target),
    host: servicesFor(feature, () => status().points, app.host, app.api),
    // Another feature's service (0298): only one its manifest names, as on the host; asked anew each time, as features go in and out of use.
    service: <T extends object>(name: string) => {
      // The device's, by the same name (0369): 'platform.speech'.
      if (name.startsWith('platform.')) return platform(name.slice('platform.'.length)) as T | null;
      // Its own (`library.references` the Library's) it provides, whether or not the host has said its manifest yet.
      if (name.slice(0, name.indexOf('.')) !== feature.id && !named(name)) throw new Error(`The feature ${feature.id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
      return services(name) as T | null;
    },
    explain: (error) => app.explain(error),
    keyLabel: (keys) => app.keyLabel(keys),
    moveFile: (from, to) => app.moveFile(from, to),
    showFolder: (folder, view, o) => app.showFolder(folder, view, o),
    showPage: (page, arg, o) => app.showPage(feature.id, page, arg, o),
    shownPage: () => app.shownPage(feature.id),
    openSettings: (place) => app.openSettings(place),
    filesChanged: () => app.filesChanged(),
    marksChanged: () => app.marksChanged(),
    typeOf: (path) => app.typeOf(path),
    contributions: (point) => app.contributions(feature, point),
    onContributions: (fn) => app.onContributions(feature.id, fn),
    folderText: (folder, names) => app.folderText(folder, names),
    order: (folder) => app.order(folder),
    place: (path, folder, names) => app.place(path, folder, names),
    newFile: (folder) => app.newFile(folder),
    deleteFile: (path) => app.deleteFile(path),
    mountEditor: (element, path, o) => app.mountEditor(element, path, o),
    mountTextEditor: (element, o) => app.mountTextEditor(element, o),
    // Deprecated (0369): platform('speech'), without saying so in `uses`, as it was given before.
    systemSpeech: () => (app.platform?.() ?? NO_PLATFORM).get('speech'),
    platform: (<K extends PlatformServiceName>(name: K) => platform(name)) as FeatureClientContext['platform'],
  };
}

/** The window's primitives a feature is given: not what is the shell's alone (closing every transient). */
function withoutShell(w: ShellWindow): Omit<FeatureWindow, 'open' | 'close'> {
  const { closeTransients: _shell, ...rest } = w ?? {};
  return rest;
}

/**
 * An answer asked of one workspace that comes once another is open (0189): never
 * given to the feature as the open workspace's (Links had looked one workspace's
 * links up in another's ids). A feature's context is the same in every workspace
 * of the page, so it cannot tell by itself.
 */
export class WorkspaceChanged extends Error {
  constructor() {
    super('Another workspace was opened while this was being asked: its answer is not used.');
    this.name = 'WorkspaceChanged';
  }
}

/** Ask the workspace open now; rejected (WorkspaceChanged) where another is open by the time the answer comes. */
export async function forThisWorkspace<A, T>(current: () => A, ask: (api: A) => Promise<T>): Promise<T> {
  const at = current();
  const answer = await ask(at);
  if (current() !== at) throw new WorkspaceChanged();
  return answer;
}

/** A service whose calls answer only for the workspace they were asked of (forThisWorkspace). */
function forWorkspaceOnly<T extends object>(service: T, current: () => unknown): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(service)) {
    out[k] = typeof v !== 'function' ? v : (...args: unknown[]) => {
      const at = current();
      const r = (v as (...a: unknown[]) => unknown)(...args);
      return r instanceof Promise ? r.then((answer) => {
        if (current() !== at) throw new WorkspaceChanged();
        return answer;
      }) : r;
    };
  }
  return out as T;
}

/**
 * The host's services a feature is given (0091): those its manifest names, each the core's point (`kuraa.documents`,
 * 0403), read from `points` each time. Using one it does not name throws, saying so, so what each feature asks of the
 * host is in its manifest. With `current` (the workspace's API now), an answer that comes once another workspace is
 * open is refused (0189).
 */
export function servicesFor(feature: { id: string }, points: () => FeaturePoints | undefined, host: CoreHost, current?: () => unknown): CoreHost {
  const out = {} as CoreHost;
  const made = new Map<CoreService, unknown>();
  for (const name of Object.keys(host) as CoreService[]) {
    Object.defineProperty(out, name, {
      enumerable: true,
      get: () => {
        if (!namesPoint(points(), `kuraa.${name}`)) throw new Error(`The feature ${feature.id} uses the host's ${name} without its manifest saying so ("uses": { "kuraa.${name}": "1.0" }).`);
        const service = host[name];
        if (!current || !service) return service;
        if (!made.has(name)) made.set(name, forWorkspaceOnly(service, current));
        return made.get(name);
      },
    });
  }
  return out;
}

/**
 * A feature's context for its `activate` (0189), whose subscriptions (to messages,
 * files, contributions, the page alone, and the host's and other features' services' `on…`) are all
 * undone by `undo`, after the feature's own stop: one it forgot is not carried into
 * the next workspace, nor made twice by an `activate` run again. Everything else is
 * the context's own, the same functions.
 */
export function trackedContext(ctx: FeatureClientContext): { ctx: FeatureClientContext; undo(): void } {
  const stops = new Set<() => void>();
  const track = <A extends unknown[]>(on: (...args: A) => () => void) => (...args: A): (() => void) => {
    const stop = on(...args);
    const once = () => {
      if (!stops.delete(once)) return;
      stop();
    };
    stops.add(once);
    return once;
  };
  // A service's own `on…`, tracked: the host's, and other features' (0298).
  const tracking = (service: object) => Object.fromEntries(Object.entries(service).map(([k, v]) => [k, typeof v === 'function' && /^on[A-Z]/.test(k) ? track(v as (...a: unknown[]) => () => void) : v]));
  const host = {} as CoreHost;
  const made = new Map<CoreService, unknown>();
  for (const name of Object.keys(ctx.host) as CoreService[]) {
    Object.defineProperty(host, name, {
      enumerable: true,
      // Asked of the context's own each time: one the feature did not say it uses still throws, saying so.
      get: () => {
        const service = ctx.host[name] as object | undefined;
        if (!service) return service;
        if (!made.has(name)) made.set(name, tracking(service));
        return made.get(name);
      },
    });
  }
  const services = new Map<string, { of: object; tracked: object }>();
  return {
    ctx: {
      ...ctx,
      host,
      // Asked of the context's own each time (one not said throws; one not in use is null), each tracked once.
      service: <T extends object>(name: Parameters<FeatureClientContext['service']>[0]) => {
        const s = ctx.service<T>(name);
        if (!s) return null;
        let m = services.get(name);
        if (!m || m.of !== s) services.set(name, (m = { of: s, tracked: tracking(s) }));
        return m.tracked as T;
      },
      // Its popovers and dialogs (0417): closed with it, as what it heard is stopped.
      ...(ctx.window ? { window: trackedWindow(ctx.window, stops) } : {}),
      onMessage: track(ctx.onMessage),
      onCredentialsChange: track(ctx.onCredentialsChange),
      onPageAlone: track(ctx.onPageAlone),
      ...(ctx.onCommandListChange ? { onCommandListChange: track(ctx.onCommandListChange) } : {}),
      ...(ctx.onBudget ? { onBudget: track(ctx.onBudget) } : {}),
      // Its settings for you (0205, part 4): there in every context the core makes; passed over where a context has none.
      ...(ctx.you ? { you: { ...ctx.you, onChanged: track(ctx.you.onChanged) } } : {}),
      ...(ctx.onFilesChange ? { onFilesChange: track(ctx.onFilesChange) } : {}),
      ...(ctx.onContributions ? { onContributions: track(ctx.onContributions) } : {}),
    },
    undo: () => {
      for (const stop of [...stops]) {
        try {
          stop();
        } catch (e) {
          console.error('[kuraa] a subscription did not stop cleanly', e);
        }
      }
    },
  };
}

/** The window's primitives (0417) for a feature's context: the popovers and dialogs it opens closed when it is stopped. */
function trackedWindow(window: FeatureWindow, stops: Set<() => void>): FeatureWindow {
  const tracked = <A extends unknown[]>(open: (...args: A) => ReturnType<FeatureWindow['popover']>) => (...args: A) => {
    const shown = open(...args);
    const stop = () => shown.close('done');
    stops.add(stop);
    void shown.closed.then(() => stops.delete(stop));
    return shown;
  };
  return { ...window, popover: tracked(window.popover), dialog: tracked(window.dialog) };
}

/**
 * What the core gives every page part beside its feature's context (0417 §3): moments to be told of, every component's
 * marks on a file, and a shown file's view. A test's core may give none.
 */
export interface PageCore {
  onMoment?(fn: (moment: Moment) => void): () => void;
  marks?(path: string): FileMark[];
  shownView?(): ShownView | null;
}

/** A page part as the core runs it: its page, and the services it made, while it runs. */
interface RunningPart {
  readonly page: Page;
  services(): { readonly [name: string]: object } | null;
}

/** Each page part read as a client half, by that client half. */
const pageParts = new WeakMap<ClientFeature, RunningPart>();

/** The page part a client half is, if it is one (0417 §3). */
export const pagePartOf = (feature: ClientFeature): RunningPart | undefined => pageParts.get(feature);

/**
 * Whether a client half is a page part that draws navigation or what navigation shows (`definePage(…, { navigation:
 * true })`): started before the host has said how features stand.
 */
export const drawsNavigation = (feature: ClientFeature): boolean => !!pageParts.get(feature)?.page.navigation;

/**
 * Feature 5.0's page parts (0417 §3, `definePage`) as the core reads page halves while it reads both frames: each a
 * client half whose `activate` calls the part's function with its context (made from the feature's tracked context, so
 * every subscription is undone as it stops), and whose `contributes` are what the part gave, while it runs, read by
 * whatever is drawn from contributions (`contributionsFor`, the shell's surfaces) as they come and go; its services
 * likewise, for other features (FeatureContexts). Feature 4's page halves are given back as they are. One made for each
 * part (its state this core's), so its context lasts.
 */
export function pageFeatures(core: PageCore = {}): (module: ClientFeature | Page) => ClientFeature {
  const made = new WeakMap<Page, ClientFeature>();
  return (module) => {
    if (!isPage(module)) return module;
    let feature = made.get(module);
    if (!feature) made.set(module, (feature = pageFeature(module, core)));
    return feature;
  };
}

/** A page part as a client half: started as `activate` is, its contributions and services those it gave while it runs. */
function pageFeature(page: Page, core: PageCore): ClientFeature {
  const running = shallowRef<Contribution[]>([]);
  let services: { readonly [name: string]: object } | null = null;
  const feature: ClientFeature = {
    id: page.id,
    get contributes() {
      return running.value;
    },
    activate(ctx) {
      const made = pageContext(page.id, ctx, core);
      let part: PagePart;
      try {
        part = page.page(made.ctx) ?? {};
      } catch (e) {
        made.undo();
        throw e;
      }
      const styles = part.styles ? addStyles(page.id, part.styles) : null;
      services = ownServices(page.id, part.services);
      running.value = [...(part.contributes ?? [])];
      // Its contributions and services withdrawn first (what is drawn of them taken down), then its own close, then its
      // styles and what it subscribed to through its context.
      return () => {
        running.value = [];
        services = null;
        try {
          part.close?.();
        } finally {
          styles?.remove();
          made.undo();
        }
      };
    },
  };
  pageParts.set(feature, { page, services: () => services });
  return feature;
}

/** A page part's services (0298), only those named under its feature's id: any other said, and left out. */
function ownServices(feature: string, given: PagePart['services']): { readonly [name: string]: object } | null {
  if (!given) return null;
  const out: { [name: string]: object } = {};
  for (const [name, service] of Object.entries(given)) {
    if (name.slice(0, name.indexOf('.')) !== feature || !service || typeof service !== 'object') {
      console.error(`[kuraa] the feature ${feature}'s service ${name} is not one of its own (${feature}.…), or not an object: left out`);
      continue;
    }
    out[name] = service;
  }
  return out;
}

/** A feature's styles on the page (0417 §3), as it comes into use: taken away (`remove`) as it goes. */
function addStyles(feature: string, css: string): HTMLStyleElement | null {
  if (typeof document === 'undefined') return null;
  const style = document.createElement('style');
  style.dataset.feature = feature;
  style.textContent = css;
  document.head.append(style);
  return style;
}

/**
 * A page part's context (0417 §3), made from its feature's context (tracked, as `activate`'s is): the base, `files` and
 * `window`. What writes to the workspace is refused, saying the entry it needs, where its manifest's `may` lacks it
 * (0417 §9), as the host refuses its host part. What it subscribes to of its own (its settings changing) is undone by
 * `undo`.
 */
export function pageContext(feature: string, ctx: FeatureClientContext, core: PageCore = {}): { ctx: PageContext; undo(): void } {
  const stops = new Set<() => void>();
  /** A subscription of its own, undone with the context. */
  const own = (stop: () => void): (() => void) => {
    const once = () => {
      if (!stops.delete(once)) return;
      stop();
    };
    stops.add(once);
    return once;
  };
  // The editor inside a contribution (0417 §3: `mountEditor` and `mountTextEditor` before), as the page gives them.
  const embed: EditorEmbed = { document: (element, path, o) => ctx.mountEditor(element, path, o), text: (element, o) => ctx.mountTextEditor(element, o) };
  /** The editor's service and the views of shown files' (`editor.embed`, `shown.view`): only where its manifest names them. */
  const coreService = (name: string): object | null => {
    if (!namesPoint(ctx.status().points, name)) throw new Error(`The feature ${feature} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
    return name === EDITOR_EMBED ? embed : core.shownView?.() ?? null;
  };
  const may = (entry: string, doing: string) => {
    if (!ctx.status().points?.may.includes(entry)) throw new Error(`The feature ${feature} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
  };
  const gated = <A extends unknown[], R>(entry: string, doing: string, run: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
    may(entry, doing);
    return run(...args);
  };
  const settings = () => ctx.status().settings ?? {};
  const page: PageContext = {
    person: () => ctx.person(),
    people: () => ctx.people(),
    status: () => ctx.status(),
    you: ctx.you,
    settings: {
      get: settings,
      save: (s) => ctx.saveSettings(s),
      // How the feature stands is the host's answer, which the page follows: told when its settings are other than they were.
      onChanged: (fn) => own(watch(() => JSON.stringify(settings()), () => fn(settings()))),
    },
    route: ctx.route,
    notify: (text, kind, options) => ctx.notify(text, kind, options),
    platform: ctx.platform,
    // The core's by its point (`kuraa.documents`: `host` goes, 0417 §3), else another feature's, its own or the device's.
    service: ((name: string) => {
      const kuraa = name.startsWith('kuraa.') ? name.slice('kuraa.'.length) : null;
      if (kuraa && kuraa in ctx.host) return ctx.host[kuraa as CoreService];
      if (name === EDITOR_EMBED || name === SHOWN_VIEW) return coreService(name);
      return ctx.service(name as FeatureServiceName);
    }) as PageContext['service'],
    budget: () => ctx.budget(),
    onBudget: (fn) => ctx.onBudget(fn),
    moment: (m) => ctx.moment(m),
    // Moments told to every part in use (0369: haptics), undone as it stops.
    onMoment: (fn) => own(core.onMoment?.(fn) ?? (() => undefined)),
    explain: (error) => ctx.explain(error),
    keyLabel: (keys) => ctx.keyLabel(keys),
    onMessage: (fn) => ctx.onMessage(fn),
    onCredentialsChange: (fn) => ctx.onCredentialsChange(fn),
    contributions: (point) => ctx.contributions(point),
    onContributions: (fn) => ctx.onContributions(fn),
    files: {
      list: () => ctx.files(),
      onChange: (fn) => ctx.onFilesChange?.(fn) ?? (() => undefined),
      typeOf: (path) => ctx.typeOf(path),
      order: (folder) => ctx.order(folder),
      folderText: (folder, names) => ctx.folderText(folder, names),
      elsewhere: () => ctx.elsewhere?.() ?? null,
      open: (path, at, o) => ctx.openFile(path, at, o),
      openMatch: (path, target) => ctx.openMatch(path, target),
      move: gated('workspace.move', 'moves a file', (from: string, to: string) => ctx.moveFile(from, to)),
      delete: gated('workspace.delete', 'deletes a file', (path: string) => ctx.deleteFile(path)),
      create: gated('workspace.create', 'makes a document', (folder?: string) => ctx.newFile(folder)),
      place: gated('workspace.edit', 'arranges a folder', (path: string, folder: string, names: string[]) => ctx.place(path, folder, names)),
      changed: () => ctx.filesChanged(),
      marksChanged: () => ctx.marksChanged(),
      marks: (path) => core.marks?.(path) ?? [],
    },
    window: {
      ...ctx.window,
      showFolder: (folder, view, o) => ctx.showFolder(folder, view, o),
      showPage: (id, arg, o) => ctx.showPage(id, arg, o),
      shownPage: () => ctx.shownPage(),
      openSettings: (place) => ctx.openSettings(place),
      setPageAlone: (on) => ctx.setPageAlone(on),
      pageAlone: () => ctx.pageAlone(),
      onPageAlone: (fn) => ctx.onPageAlone(fn),
      commandList: () => ctx.commandList(),
      onCommandListChange: (fn) => ctx.onCommandListChange(fn),
    },
  };
  return {
    ctx: page,
    undo: () => {
      for (const stop of [...stops]) {
        try {
          stop();
        } catch (e) {
          console.error('[kuraa] a subscription did not stop cleanly', e);
        }
      }
      stops.clear();
    },
  };
}

/**
 * Where margin marks go, top to bottom: each at its line, or just below the one
 * before it where they would overlap (`gap` apart at least).
 */
export function marginLayout<T extends { top: number }>(items: T[], gap = 22): (T & { at: number })[] {
  const sorted = [...items].sort((a, b) => a.top - b.top);
  let last = -Infinity;
  return sorted.map((item) => {
    const at = Math.max(item.top, last + gap);
    last = at;
    return { ...item, at };
  });
}
