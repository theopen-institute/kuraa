// The components a hub has (hub.ts; 0196): what runs code here as the features on for the device contribute (0427 §6),
// the open-source projects they rest on (0267), adding one from a folder and taking one out of the Components folder
// (step 8), and those an author is making, watched and loaded again as their build changes (step 11). The hub's
// options' `hosts` are what they change: every workspace opened again with them.
import { readFileSync, watch, type FSWatcher } from 'node:fs';
import { isThereFollowing } from './base/files.js';
import { cp, mkdir, rename, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { acknowledgmentsOf, type Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { RendererPage } from '@kuraa-writer/run-kit';
import { HttpError } from './base/errors.js';
import { loadComponents, loadedIds, manifestProblem, withLoaded, type ComponentInfo, type LoadedComponents } from './component-packages.js';
import { runProviders, type RunProviders } from './run-providers.js';
import type { SerialQueue } from './base/serial.js';
import type { SettingsView } from './settings.js';
import type { HubOptions } from './hub-types.js';
import type { CatalogueStanding, ComponentUpdate } from '@kuraa-writer/core-routes';
import { offeredFor, providedOf } from './catalogue.js';
import { CATALOGUE_FOR_MS, fetchCatalogue, storedCatalogue, type CatalogueHeld, type CatalogueOptions } from './catalogue-store.js';
import { badVersions, chosenFetched, fetchVersion, pruneFetched, toFetch } from './catalogue-fetched.js';
import { carriedOf } from './catalogue-start.js';
import compare from 'semver/functions/compare.js';
import valid from 'semver/functions/valid.js';
import { dropUpdate, fetchRepository, forgetSource, notOlder, packageOf, putUpdate, readSource, repositoryFolder, stagingFolder, unpackZip, UPDATES, waitingUpdate, writeCommit, writeSource, type ComponentSource, type Fetched } from './component-sources.js';
import type { Login } from './repository.js';
import type { DeviceBudget } from './budget.js';

/** How long a repository looked at is not looked at again unless asked (0925 §5). */
const CHECKED_FOR_MS = 10 * 60_000;
/** How long one is not looked at again on its own, with nobody asking (1143). */
const LOOKED_FOR_MS = 24 * 60 * 60_000;
/** The most a zip file sent from the page may be (0925 §3), as base64 within the body's 64 MB. */
const ZIP_MOST_SENT = 48 * 1024 * 1024;

/** What a hub's components are given of it. */
export interface HubComponentsPort {
  /** The hub's options: their `hosts` changed as components are added or loaded again. */
  readonly o: Pick<HubOptions, 'hosts' | 'componentsDir' | 'withoutComponents' | 'fromCatalogue'>;
  /** The hub's turn: adding and removing, one at a time. */
  readonly serial: SerialQueue;
  /** Only the owner (0047), else 403. */
  mayOwn(): void;
  /** Whether a feature's contributions to what runs code are read here (0427 §6). */
  runsHere(id: string): boolean;
  /** Whether this device looks for updates on its own (0964); where not said, it does. Off, only what is asked for (`force`) is fetched. */
  looks?(): boolean;
  /** The device's budget (0389): the catalogue looked at and its versions fetched on their own only while it spends. */
  readonly budget: Pick<DeviceBudget, 'budget' | 'onBudget'>;
  /** Where the catalogue is read from and with which keys: Kuraa's own unless said (a test's). */
  readonly catalogue?: CatalogueOptions;
  /** Every workspace opened again with the options as they now are. */
  reconfigure(): Promise<void>;
  /** Told what an added component could be updated to, each time it is looked at; null once it could not (1143). */
  newerSaid?(c: ComponentInfo & { id: string }, newer: string | null): void;
  /** What the Preferences dialog shows, as it is once a component is added or taken out. */
  settingsView(): Promise<SettingsView>;
  log(m: string): void;
  /** The sign-in Kuraa keeps for a repository's site (0925 §4), else none. */
  signIn?(url: string): Promise<Login | null>;
  /** Where a token for a site is added (1000 K9: the git site's label that keeps them), said where a site asks for one. */
  tokensAt?(): string | null;
}

/** What a component is added from (0925), as it was asked for, checked. */
type From =
  | { kind: 'folder'; path: string }
  | { kind: 'git'; url: unknown; branch?: string; folder: string[] }
  | { kind: 'zip'; name: string; bytes: Buffer; replace?: string };

/** What was asked for, or why it is no way of adding one (400). */
function fromOf(raw: unknown): From {
  const o = (typeof raw === 'string' ? { path: raw } : raw) as Record<string, unknown> | null;
  if (o && typeof o === 'object' && typeof o.path === 'string') {
    if (!isAbsolute(o.path)) throw new HttpError(400, 'Which folder? Its full path');
    return { kind: 'folder', path: o.path };
  }
  const git = o?.git as Record<string, unknown> | undefined;
  if (git && typeof git === 'object') {
    let folder: string[];
    try {
      folder = repositoryFolder(git.folder);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    return { kind: 'git', url: git.url, ...(typeof git.branch === 'string' && git.branch.trim() ? { branch: git.branch.trim() } : {}), folder };
  }
  const zip = o?.zip as Record<string, unknown> | undefined;
  if (zip && typeof zip === 'object' && typeof zip.data === 'string') {
    if (zip.data.length > (ZIP_MOST_SENT * 4) / 3 + 4) throw new HttpError(413, `The zip file is larger than ${ZIP_MOST_SENT / 1024 / 1024} MB`);
    const name = typeof zip.name === 'string' && zip.name.trim() ? zip.name.trim().slice(0, 200) : 'component.zip';
    return { kind: 'zip', name, bytes: Buffer.from(zip.data, 'base64'), ...(typeof o?.replace === 'string' ? { replace: o.replace } : {}) };
  }
  throw new HttpError(400, 'Add a component from a folder, a git repository or a zip file');
}

export class HubComponents {
  constructor(private readonly p: HubComponentsPort) {}

  /**
   * The engines and environments loaded: a setting naming another is passed over. And the component each is from, by
   * its id (`owners`): its options are its component's (1000 M1).
   */
  loaded: { engines: string[]; environments: string[]; owners: Map<string, string> } | undefined;
  /** What the renderers loaded give the render page (0426 H7), in the order they were loaded. */
  renderPages: RendererPage[] = [];

  /**
   * What runs code here (0427 §6: what the features on for the device contribute); null, saying why in the log, where
   * it cannot be read.
   */
  async loadComponents(): Promise<RunProviders | null> {
    this.lookForNewer();
    // The catalogue read meanwhile (0944), at most once a day, so that Settings has it without waiting for it.
    this.readCatalogue().catch((e: unknown) => this.p.log(`components: the catalogue: ${(e as Error).message}`));
    try {
      const c = runProviders(this.p.o.hosts?.features, this.p.o.hosts?.manifests, { on: (id) => this.p.runsHere(id) });
      const owners = new Map<string, string>();
      for (const [key, feature] of c.featureOf) {
        const [what, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
        if (what === 'engine' || what === 'environment') owners.set(id, feature);
      }
      this.loaded = { engines: [...c.engines.keys()], environments: [...c.environments.keys()], owners };
      this.renderPages = [...c.renderers.values()].flatMap((r) => (r.page ? [r.page] : []));
      return c;
    } catch (e) {
      this.p.log(`could not read what runs code here: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments, beside the core's:
   * its features' (a tablet's among them), its formats' services' and what each manifest says (0474: a page part's own,
   * the editor's emoji picker; a format's, PDF.js, 0634). Anyone's to see, as the app's own list is.
   */
  async acknowledgments(): Promise<Acknowledgment[]> {
    const out: Acknowledgment[] = [];
    // And its shown types' services' (0428 §6: LibreOffice's).
    for (const [, s] of this.p.o.hosts?.formatServices ?? []) {
      for (const a of acknowledgmentsOf(s.acknowledges, (why) => this.p.log(`the service ${s.label}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    for (const f of this.p.o.hosts?.features ?? []) {
      for (const a of acknowledgmentsOf(f.acknowledges, (why) => this.p.log(`the feature ${f.id}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    for (const m of this.p.o.hosts?.manifests ?? []) {
      const { id, acknowledges } = m as { id?: unknown; acknowledges?: unknown };
      for (const a of acknowledgmentsOf(acknowledges, (why) => this.p.log(`the component ${String(id)}: ${why}`))) if (!out.some((b) => b.name === a.name)) out.push(a);
    }
    return out;
  }

  /** The Components folder, where one can be added; else why not. */
  private folder(): string {
    const dir = this.p.o.componentsDir;
    if (!dir) throw new HttpError(404, 'This host has no Components folder, so none can be added here');
    if (this.p.o.withoutComponents) throw new HttpError(409, 'Kuraa was started without added components. Start it as usual to add one.');
    return dir;
  }

  /**
   * Add a component (0196, step 8; 0925), its owner's alone: from a folder of this computer, a git repository's branch
   * (the host's copy of it fetched, the tip's files written out; never built) or a zip file. Staged in the Components
   * folder's staging folder, checked by its manifest, moved in, loaded, and every workspace opened again with it; its
   * source kept by the host. One that cannot be loaded is not added, saying why. A zip file that `replace`s a component
   * already here is its update instead, in use when the app starts again.
   */
  async addComponent(raw: unknown): Promise<SettingsView> {
    this.p.mayOwn();
    const dir = this.folder();
    const from = fromOf(raw);
    const staging = await stagingFolder(dir);
    try {
      let at: string;
      let source: ComponentSource;
      // What is fetched or unpacked first, outside the hub's turn: a repository may take a while.
      try {
        if (from.kind === 'folder') {
          if (!isThereFollowing(join(from.path, 'package.json'))) throw new HttpError(400, `${from.path} is not a component: it has no package.json`);
          at = join(staging, 'c');
          await cp(from.path, at, { recursive: true, filter: (src) => !/[\\/](node_modules|\.git)$/.test(src) });
          source = { kind: 'folder', path: from.path };
        } else if (from.kind === 'git') {
          const r = await fetchRepository(dir, from.url, { branch: from.branch }, this.p.signIn, () => this.p.tokensAt?.() ?? null);
          at = await writeCommit(r.repo, r.commit, from.folder, join(staging, 'c'));
          source = { kind: 'git', url: r.url, branch: r.branch, ...(r.tag !== undefined ? { tag: r.tag } : {}), ...(from.folder.length ? { folder: from.folder.join('/') } : {}), commit: r.commit };
        } else {
          at = await unpackZip(from.bytes, join(staging, 'c'));
          source = { kind: 'zip', name: from.name };
        }
      } catch (e) {
        throw e instanceof HttpError ? e : new HttpError(400, (e as Error).message, e);
      }
      const shown = from.kind === 'folder' ? from.path : from.kind === 'zip' ? from.name : source.kind === 'git' ? source.url : '';
      return await this.p.serial(() => this.install(dir, at, source, shown, from.kind === 'zip' ? from.replace : undefined));
    } finally {
      await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** A component's manifest as staged, checked: its id, its version; or why it is none this host can add (400). */
  private async checked(at: string, shown: string): Promise<{ id: string; version: string | null; label: string }> {
    let pkg: Record<string, unknown>;
    try {
      pkg = await packageOf(at);
    } catch {
      throw new HttpError(400, `${shown} is not a component: its package.json could not be read`);
    }
    const problem = pkg.kuraa === undefined ? 'its package.json has no "kuraa" manifest' : manifestProblem(pkg.kuraa, false);
    if (problem) throw new HttpError(400, `${shown} is not a component this host can add: ${problem}`);
    const id = (pkg.kuraa as { id: string }).id;
    return { id, version: typeof pkg.version === 'string' ? pkg.version : null, label: typeof (pkg.kuraa as { label?: unknown }).label === 'string' ? (pkg.kuraa as { label: string }).label : id };
  }

  /** A staged component moved in and loaded (or put aside as an update of `replace`; `anyVersion`, an older one too), in the hub's turn. */
  private async install(dir: string, at: string, source: ComponentSource, shown: string, replace?: string, anyVersion = false): Promise<SettingsView> {
    this.p.mayOwn();
    const { id, version } = await this.checked(at, shown);
    const listed = (this.p.o.hosts?.components ?? []).find((c) => c.id === id && !c.removed);
    if (replace !== undefined) {
      if (replace !== id) throw new HttpError(400, `${shown} holds ${id}, not ${replace}`);
      if (!listed || listed.from !== 'folder') throw new HttpError(404, `No component ${id} in the Components folder to update`);
      if (!anyVersion && !notOlder(version, listed.version)) throw new HttpError(409, `${shown} holds version ${version} of ${listed.label}, older than the ${listed.version} here`);
      await putUpdate(dir, id, at, source);
      this.p.log(`put version ${version ?? '?'} of the component ${id} beside the one in use, from ${shown}: in use when the app starts again`);
      return this.p.settingsView();
    }
    if (listed) throw new HttpError(409, `${listed.label} (${id}) is added already: update it from Your components`);
    // Removed, but in use until the app starts again (a module once loaded stays): another version of it would be
    // two of its ids at once, which no workspace opens with.
    const removed = (this.p.o.hosts?.components ?? []).find((c) => c.id === id && c.removed);
    if (removed) throw new HttpError(409, `${removed.label} (${id}) was removed but is still in use. Restart Kuraa, then add this version.`);
    const to = join(dir, id);
    if (isThereFollowing(to)) throw new HttpError(409, `${to} is there already. Remove it and restart Kuraa to add another version.`);
    await mkdir(dir, { recursive: true });
    await rename(at, to);
    // Checked against every id loaded (0196): one already in use is refused, not added to take every workspace down.
    const loaded = await loadComponents([to], { tolerant: true, from: 'folder', loaded: loadedIds(this.p.o.hosts ?? {}), manifests: this.p.o.hosts?.manifests });
    const info = loaded.components[0];
    if (!info || info.problem) {
      await rm(to, { recursive: true, force: true });
      throw new HttpError(400, info?.problem ?? `${shown} could not be loaded`);
    }
    await writeSource(dir, id, source);
    const hosts = this.p.o.hosts ?? {};
    this.p.o.hosts = withLoaded(hosts, loaded);
    this.p.log(`added the component ${info.label} (${id}) from ${shown}`);
    await this.p.reconfigure();
    return this.p.settingsView();
  }

  /** What a component's repository had as it was looked at, or null once it is updated or gone: kept, and said (1143). */
  private looked(c: ComponentInfo & { id: string }, update: ComponentUpdate | null): void {
    this.p.newerSaid?.(c, update && 'version' in update ? update.version : null);
  }

  /** Each repository looked at (0925 §5): when, what it had newer, and the versions there are to choose (1155). */
  private checks = new Map<string, { at: number; update: ComponentUpdate | null; versions: string[] }>();

  /** Kuraa's catalogue (0944 §2), as last read: kept in the Components folder, fetched at most once a day. */
  private catalogue: CatalogueHeld = { read: null, fetched: null, problem: null };
  private catalogueRead = false;

  /**
   * The catalogue read (0944 §4): the one kept here the first time, then fetched where `force`, or not fetched for a day
   * (and never on its own where the device does not look for updates, 0964).
   * None where the host has no Components folder or was started without components (a phone's, until 0944 §9).
   */
  readCatalogue(force = false): Promise<void> {
    // One reading at a time: one asked for meanwhile waits for it, then reads again only where it is forced.
    const before = this.reading ?? Promise.resolve();
    const next: Promise<void> = before.catch(() => undefined).then(() => this.readCatalogueNow(force)).finally(() => {
      if (this.reading === next) this.reading = null;
    });
    this.reading = next;
    return next;
  }
  private reading: Promise<void> | null = null;

  private async readCatalogueNow(force: boolean): Promise<void> {
    const dir = this.p.o.componentsDir;
    if (!dir || this.p.o.withoutComponents) return;
    if (!this.catalogueRead) {
      this.catalogueRead = true;
      this.catalogue = { ...this.catalogue, read: await storedCatalogue(dir, this.p.catalogue) };
      this.bad = await badVersions(dir);
    }
    if (!force && this.catalogue.fetched !== null && Date.now() - this.catalogue.fetched < CATALOGUE_FOR_MS) {
      // Looked at today, its versions' fetching put off by the budget (0389): fetched now, the budget allowing.
      if (this.ownPutOff && this.p.looks?.() !== false && !this.putOff()) this.fetchOwnSoon(dir, false);
      return;
    }
    // Not on its own where the device does not look for updates (0964): the one kept here stands until it is asked for.
    if (!force && this.p.looks?.() === false) return;
    // Nor while the device saves data or battery, or is offline (0389): looked at once it may, or when asked for.
    if (!force && this.putOff()) return;
    const r = await fetchCatalogue(dir, this.p.catalogue);
    this.catalogue = { read: r.read, fetched: Date.now(), problem: r.problem };
    if (r.problem) this.p.log(`components: the catalogue: ${r.problem}`);
    // Its newer versions of Kuraa's own fetched in the background (step 4), not waited for by whoever asked for it.
    this.fetchOwnSoon(dir, force);
  }

  /**
   * Kuraa's own components' newer versions fetched in the background: one fetching at a time; one asked for (`asked`)
   * after the one under way, which the budget may have stopped; one on its own not where one is under way.
   */
  private fetchOwnSoon(dir: string, asked: boolean): void {
    if (this.fetchingOwn && !asked) return;
    const next: Promise<void> = (this.fetchingOwn ?? Promise.resolve())
      .then(() => this.fetchOwn(dir, asked))
      .catch((e: unknown) => this.p.log(`components: fetching from the catalogue: ${(e as Error).message}`))
      .finally(() => {
        if (this.fetchingOwn === next) this.fetchingOwn = null;
      });
    this.fetchingOwn = next;
  }

  /** The fetching of Kuraa's own components' newer versions, while it goes on. */
  private fetchingOwn: Promise<void> | null = null;
  /** Versions not fetched because the budget said to save (0389): fetched once it no longer does. */
  private ownPutOff = false;
  /** Listening for the budget to allow what was put off, while something is; said in the log once each time. */
  private stopWaiting: (() => void) | null = null;

  /** Why what Kuraa does on its own with the catalogue waits now (0389): the device offline, or saving data or battery. */
  private saving(): string | null {
    const b = this.p.budget.budget();
    if (!b.online) return 'is offline';
    if (b.data === 'save') return 'saves data';
    if (b.battery === 'save') return 'saves battery';
    return null;
  }

  /**
   * Whether the catalogue's look or downloads wait for the budget (0389). The first time, said in the log, with why, and
   * the budget listened to: once it allows, the catalogue read again on its own, which fetches what was put off.
   */
  private putOff(): boolean {
    const why = this.saving();
    if (!why) return false;
    if (!this.stopWaiting) {
      this.p.log(`components: the catalogue and its updates wait while this device ${why}; looked at once it no longer does`);
      this.stopWaiting = this.p.budget.onBudget(() => {
        if (this.saving()) return;
        this.stopWaiting?.();
        this.stopWaiting = null;
        this.readCatalogue().catch((e: unknown) => this.p.log(`components: the catalogue: ${(e as Error).message}`));
      });
    }
    return true;
  }
  /** Why a version of a component could not be fetched, by its id, until it is. */
  private fetchProblems = new Map<string, string>();
  /** The versions fetched and waiting for the host to start again (0944 §5), by component. */
  private ready = new Map<string, string>();

  /**
   * Each of Kuraa's own components the catalogue offers a newer version of (§4), where this host may run it and it is
   * not fetched yet: fetched, checked, kept; then those no longer needed taken away. Nothing new by an expired catalogue.
   */
  private async fetchOwn(dir: string, asked: boolean): Promise<void> {
    const read = this.catalogue.read;
    if (!read || read.expired) return;
    const inUse = carriedOf(this.p.o.hosts ?? {});
    this.ownPutOff = false;
    const set = providedOf(this.p.o.hosts?.manifests);
    for (const { id, version } of await toFetch(dir, read.catalogue, inUse, 'node', undefined, set)) {
      // Each on its own only while the budget allows (0389): the rest once it does again; asked for, regardless.
      if (!asked && this.putOff()) {
        this.ownPutOff = true;
        break;
      }
      try {
        await fetchVersion(dir, id, version, this.p.catalogue?.fetch);
        this.fetchProblems.delete(id);
        this.p.log(`components: fetched ${id} ${version.version} from the catalogue, in use once the host starts again`);
      } catch (e) {
        this.fetchProblems.set(id, (e as Error).message);
        this.p.log(`components: could not fetch ${id} ${version.version}: ${(e as Error).message}`);
      }
    }
    this.ready = new Map([...(await chosenFetched(dir, read.catalogue, inUse, 'node', undefined, set))].map(([id, v]) => [id, v.version]));
    const keep = new Map<string, string[]>([...(this.p.o.fromCatalogue ?? [])].map(([id, r]) => [id, [r.version]]));
    for (const [id, v] of this.ready) keep.set(id, [...(keep.get(id) ?? []), v]);
    await pruneFetched(dir, keep);
    this.bad = await badVersions(dir);
  }

  /** The versions that failed their trial here (§4), by component, as last read. */
  private bad = new Map<string, Map<string, string>>();

  /**
   * How the host stands with the catalogue, for Settings (0944): each component here (Kuraa's own, carried, or one in
   * the Components folder) with a newer version listed, offered where this host may run it, else the newest's problem.
   */
  catalogueStanding(): CatalogueStanding | null {
    if (!this.p.o.componentsDir || this.p.o.withoutComponents) return null;
    const { read, fetched, problem } = this.catalogue;
    const here = new Map<string, string>();
    for (const m of (this.p.o.hosts?.manifests ?? []) as { id?: unknown; version?: unknown }[]) {
      if (typeof m.id === 'string' && typeof m.version === 'string') here.set(m.id, m.version);
    }
    for (const c of this.p.o.hosts?.components ?? []) if (c.id && c.version && !c.removed) here.set(c.id, c.version);
    return {
      serial: read?.catalogue.serial ?? null,
      fetched,
      expired: read?.expired ?? false,
      problem,
      offered: read ? offeredFor(read.catalogue, here, 'node', undefined, providedOf(this.p.o.hosts?.manifests)) : {},
      inUse: Object.fromEntries(this.p.o.fromCatalogue ?? []),
      ready: Object.fromEntries(this.ready),
      unfetched: Object.fromEntries(this.fetchProblems),
      // Those newer than the version in use: one older was passed by another since.
      failed: Object.fromEntries([...this.bad].flatMap(([id, m]) => {
        const newer = [...m].filter(([v]) => valid(v) && (!valid(here.get(id) ?? '') || compare(v, here.get(id)!) > 0)).sort(([a], [b]) => compare(a, b));
        return newer.length ? [[id, Object.fromEntries(newer)]] : [];
      })),
    };
  }

  /**
   * The components from repositories looked at for a newer commit on their branch (0925 §5): `force`, each now; else
   * those not looked at for ten minutes. A newer commit is offered where its manifest is sound, its id the same and its
   * version not lower; else why not is said.
   */
  async checkUpdates(force = false): Promise<SettingsView> {
    this.p.mayOwn();
    await this.readCatalogue(force);
    await this.checkRepositories(force ? 0 : CHECKED_FOR_MS);
    return this.p.settingsView();
  }

  /** Each added component's repository looked at now, and nothing else (1147: `kuraa components check`). */
  checkAdded(): Promise<void> {
    return this.checkRepositories(0);
  }

  /** The components from repositories looked at, those not looked at for `kept` (0: each, as was asked for). */
  private async checkRepositories(kept: number): Promise<void> {
    const dir = this.p.o.componentsDir;
    // Not on its own where the device does not look for updates (0964): its row's Check for updates asks.
    if (!dir || (kept && this.p.looks?.() === false)) return;
    for (const c of this.p.o.hosts?.components ?? []) {
      if (!c.id || c.from !== 'folder' || c.removed) continue;
      const s = await readSource(dir, c.id);
      if (s?.kind !== 'git') continue;
      const last = this.checks.get(c.id);
      if (kept && last && Date.now() - last.at < kept) continue;
      const { update, versions = last?.versions ?? [] } = await this.newer(dir, c, s);
      this.checks.set(c.id, { at: Date.now(), update, versions });
      // One updated already waits for the app to start again: nothing more to do about it.
      this.looked({ ...c, id: c.id }, (await waitingUpdate(dir, c.id)) === null ? update : null);
    }
  }

  /**
   * The same on its own, for those an update can be told of (1143): as the hub starts and as its workspaces are opened
   * again, each at most once a day, and not while the device saves or is offline (0389).
   */
  private lookForNewer(): void {
    if (!this.p.newerSaid || this.p.o.withoutComponents || this.looking || this.saving()) return;
    this.looking = this.checkRepositories(LOOKED_FOR_MS)
      .catch((e: unknown) => this.p.log(`components: looking for newer versions: ${(e as Error).message}`))
      .finally(() => (this.looking = null));
  }
  private looking: Promise<void> | null = null;

  /**
   * What a component's branch (or the version it is held to) has now, beyond the commit installed: offered, or why not;
   * null where it has nothing newer. And the repository's versions, where it answered.
   */
  private async newer(dir: string, c: ComponentInfo, s: Extract<ComponentSource, { kind: 'git' }>): Promise<{ update: ComponentUpdate | null; versions?: string[] }> {
    let r: Fetched;
    try {
      r = await fetchRepository(dir, s.url, s, this.p.signIn, () => this.p.tokensAt?.() ?? null);
    } catch (e) {
      return { update: { commit: s.commit, problem: (e as Error).message } };
    }
    return { update: await this.offered(r, c, s), versions: r.versions };
  }

  /** What was fetched, as an update to the commit installed: offered, or why not; null where it is that commit. */
  private async offered(r: Fetched, c: ComponentInfo, s: Extract<ComponentSource, { kind: 'git' }>): Promise<ComponentUpdate | null> {
    if (r.commit === s.commit) return null;
    try {
      const text = await r.repo.fileAt(r.commit, `${s.folder ? `${s.folder}/` : ''}package.json`);
      if (!text) return { commit: r.commit, problem: 'its newest commit has no package.json there' };
      const pkg = JSON.parse(text.toString('utf8')) as Record<string, unknown>;
      const problem = pkg.kuraa === undefined ? 'its package.json has no "kuraa" manifest' : manifestProblem(pkg.kuraa, false);
      if (problem) return { commit: r.commit, problem };
      const id = (pkg.kuraa as { id: string }).id;
      if (id !== c.id) return { commit: r.commit, problem: `its newest commit is another component, ${id}` };
      const version = typeof pkg.version === 'string' ? pkg.version : '';
      if (!notOlder(version, c.version)) return { commit: r.commit, problem: `its newest commit is version ${version}, older than the ${c.version} here` };
      return { commit: r.commit, version };
    } catch (e) {
      return { commit: s.commit, problem: (e as Error).message };
    }
  }

  /**
   * A component from a repository updated to its branch's newest commit (0925 §5, §6), as checked again now: written
   * out, checked, and put beside the one in use, to take its place when the app starts again. `version` (1155): a tag
   * of the repository to hold to from now on, older or newer; null, its branch followed again.
   */
  async updateComponent(id: string, version?: string | null): Promise<SettingsView> {
    this.p.mayOwn();
    const dir = this.folder();
    const c = (this.p.o.hosts?.components ?? []).find((x) => x.id === id && x.from === 'folder' && !x.removed);
    if (!c) throw new HttpError(404, `No component ${id} in the Components folder`);
    const s = await readSource(dir, id);
    if (s?.kind !== 'git') throw new HttpError(409, `${c.label} did not come from a git repository. Update it from a zip file or a folder.`);
    const staging = await stagingFolder(dir);
    try {
      let at: string;
      let source: ComponentSource;
      try {
        const r = await fetchRepository(dir, s.url, version === undefined ? s : { branch: s.branch, ...(version === null ? {} : { tag: version }) }, this.p.signIn, () => this.p.tokensAt?.() ?? null);
        source = { kind: 'git', url: s.url, branch: s.branch, ...(r.tag !== undefined ? { tag: r.tag } : {}), ...(s.folder ? { folder: s.folder } : {}), commit: r.commit };
        if (r.commit === s.commit) {
          if (version === undefined) throw new HttpError(409, `${c.label} is up to date with ${s.tag ?? s.branch}`);
          // The version in use: only what is followed changes, and an update waiting is given up.
          return await this.p.serial(async () => {
            await writeSource(dir, id, source);
            await dropUpdate(dir, id);
            this.checks.delete(id);
            return this.p.settingsView();
          });
        }
        at = await writeCommit(r.repo, r.commit, repositoryFolder(s.folder), join(staging, 'c'));
      } catch (e) {
        throw e instanceof HttpError ? e : new HttpError(400, (e as Error).message, e);
      }
      const view = await this.p.serial(() => this.install(dir, at, source, s.url, id, version !== undefined));
      this.checks.delete(id);
      this.looked({ ...c, id }, null);
      return view;
    } finally {
      await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** The components as Settings shows them (0925 §7): each one's source, the update found, one waiting for a restart. */
  async shown(list: readonly ComponentInfo[]): Promise<ComponentInfo[]> {
    const dir = this.p.o.componentsDir;
    if (!dir) return [...list];
    return Promise.all(list.map(async (c) => {
      if (!c.id || c.from !== 'folder' || c.removed) return c;
      const [source, updated] = await Promise.all([readSource(dir, c.id), waitingUpdate(dir, c.id)]);
      const check = this.checks.get(c.id);
      return {
        ...c,
        source: source ?? { kind: 'folder' as const, path: c.path },
        ...(check ? { checked: check.at, versions: check.versions, update: check.update && updated === null ? check.update : null } : {}),
        ...(updated !== null ? { updated } : {}),
      };
    }));
  }

  /**
   * Take a component out of the Components folder (0196, step 8): its folder removed now; it is in use until the app
   * starts again (a module once loaded cannot be unloaded), and Settings says so. One that could not be loaded is gone
   * at once.
   */
  removeComponent(id: string): Promise<SettingsView> {
    return this.p.serial(async () => {
      this.p.mayOwn();
      const c = (this.p.o.hosts?.components ?? []).find((x) => x.id === id && x.from === 'folder' && !x.removed);
      if (!c || !this.p.o.componentsDir) throw new HttpError(404, `No component ${id} in the Components folder`);
      const at = resolve(c.path);
      if (dirname(at) !== resolve(this.p.o.componentsDir)) throw new HttpError(409, `${at} is not in the Components folder`);
      await rm(at, { recursive: true, force: true });
      // What the host kept of where it came from, and an update waiting for it, gone with it (0925).
      await forgetSource(this.p.o.componentsDir, id);
      await rm(join(this.p.o.componentsDir, UPDATES, encodeURIComponent(id)), { recursive: true, force: true });
      await rm(join(this.p.o.componentsDir, UPDATES, `${encodeURIComponent(id)}.json`), { force: true });
      this.checks.delete(id);
      this.looked({ ...c, id }, null);
      // One that could not be loaded brought nothing (1000 K2): gone at once, with nothing to wait for.
      if (c.problem) {
        if (this.p.o.hosts) this.p.o.hosts = { ...this.p.o.hosts, components: (this.p.o.hosts.components ?? []).filter((x) => x !== c) };
        this.p.log(`removed the component ${c.label} (${id}), which was not in use`);
        return this.p.settingsView();
      }
      c.removed = true;
      this.p.log(`removed the component ${c.label} (${id}): gone when the app starts again`);
      return this.p.settingsView();
    });
  }

  /** Components an author is making (0196, step 11), by folder: what each brought when it was last loaded. */
  private dev = new Map<string, LoadedComponents>();
  private devWatchers: FSWatcher[] = [];
  private devLoads = 0;

  /** Watch each component an author is making, and load it again (every workspace opened again) when its built files change. */
  watchComponents(dev: Map<string, LoadedComponents>): void {
    for (const [dir, loaded] of dev) {
      this.dev.set(dir, loaded);
      // The folders its modules are in (its dist/), as its manifest names them; its own folder, where it names none.
      let watched = [dir];
      try {
        // Its page module is `page` (0403; `client` before it, 1000 C3: a page half's build was not watched).
        const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa?: { host?: string; page?: string; theme?: string; languages?: string[]; exportStyles?: string[] } }).kuraa ?? {};
        // An export style's folder watched itself (0471), as a file's folder is.
        const styles = Array.isArray(m.exportStyles) ? m.exportStyles.filter((f): f is string => typeof f === 'string' && !!f).map((f) => resolve(dir, f)) : [];
        watched = [...new Set([...[m.host, m.page, m.theme, ...(Array.isArray(m.languages) ? m.languages : [])].filter((f): f is string => typeof f === 'string' && !!f).map((f) => dirname(resolve(dir, f))), ...styles])];
        // eslint-disable-next-line kuraa/read-not-absent -- only what is watched
      } catch { /* listed already, with why */ }
      let timer: ReturnType<typeof setTimeout> | undefined;
      for (const at of watched) {
        try {
          const w = watch(at, () => {
            clearTimeout(timer);
            timer = setTimeout(() => void this.reloadComponent(dir).catch((e: Error) => this.p.log(`reloading ${dir} failed: ${e.message}`)), 300);
          });
          this.devWatchers.push(w);
        } catch (e) {
          this.p.log(`cannot watch ${at} for changes: ${(e as Error).message}`);
        }
      }
      this.p.log(`watching the component in ${dir}: it is loaded again as its build changes`);
    }
  }

  /** A component an author is making, loaded again: what it brought before taken out, what it brings now put in, every workspace opened again. */
  reloadComponent(dir: string): Promise<void> {
    return this.p.serial(async () => {
      const before = this.dev.get(dir);
      const hosts = this.p.o.hosts ?? {};
      const less = <T>(list: readonly T[] | undefined, old: readonly unknown[] | undefined): T[] => (list ?? []).filter((x) => !old?.includes(x));
      const without = {
        ...hosts, features: less(hosts.features, before?.features), themes: less(hosts.themes, before?.themes), styles: less(hosts.styles, before?.styles), languages: less(hosts.languages, before?.languages), exportStyles: less(hosts.exportStyles, before?.exportStyles), clients: less(hosts.clients, before?.clients),
        components: less(hosts.components, before?.components), manifests: less(hosts.manifests, before?.manifests), ...(hosts.types ? { types: less(hosts.types, before?.formats) } : {}),
        // A shown type's service replaced, not added again at each load (1000 C3).
        ...(hosts.formatServices ? { formatServices: less(hosts.formatServices, before?.formatServices) } : {}),
      };
      // Checked against every id loaded but its own before (0196): its next build taking another's id is listed, with why, and brings nothing.
      const loaded = await loadComponents([dir], { tolerant: true, from: 'flag', fresh: ++this.devLoads, loaded: loadedIds(without), manifests: without.manifests });
      this.p.o.hosts = withLoaded(without, loaded);
      this.dev.set(dir, loaded);
      const problem = loaded.components[0]?.problem;
      this.p.log(`loaded the component in ${dir} again${problem ? `, which cannot be used: ${problem}` : ''}; the page loads its part again when the page is loaded again`);
      await this.p.reconfigure();
    });
  }

  /** The hub closing: the components an author is making no longer watched. */
  close(): void {
    for (const w of this.devWatchers.splice(0)) w.close();
    this.stopWaiting?.();
    this.stopWaiting = null;
  }
}
