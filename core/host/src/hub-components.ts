// The components a hub has (hub.ts; 0196): what runs code here as the features on for the device contribute (0427 §6),
// the open-source projects they rest on (0267), adding one from a folder and taking one out of the Components folder
// (step 8), and those an author is making, watched and loaded again as their build changes (step 11). The hub's
// options' `hosts` are what they change: every workspace opened again with them.
import { readFileSync, watch, type FSWatcher } from 'node:fs';
import { isThereFollowing } from './base/files.js';
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { acknowledgmentsOf, type Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { RendererPage } from '@kuraa-writer/run-kit';
import { HttpError } from './base/errors.js';
import { loadComponents, loadedIds, manifestProblem, withLoaded, type LoadedComponents } from './component-packages.js';
import { runProviders, type RunProviders } from './run-providers.js';
import type { SerialQueue } from './base/serial.js';
import type { SettingsView } from './settings.js';
import type { HubOptions } from './hub-types.js';

/** What a hub's components are given of it. */
export interface HubComponentsPort {
  /** The hub's options: their `hosts` changed as components are added or loaded again. */
  readonly o: Pick<HubOptions, 'hosts' | 'componentsDir' | 'withoutComponents'>;
  /** The hub's turn: adding and removing, one at a time. */
  readonly serial: SerialQueue;
  /** Only the owner (0047), else 403. */
  mayOwn(): void;
  /** Whether a feature's contributions to what runs code are read here (0427 §6). */
  runsHere(id: string): boolean;
  /** Every workspace opened again with the options as they now are. */
  reconfigure(): Promise<void>;
  /** What the Preferences dialog shows, as it is once a component is added or taken out. */
  settingsView(): Promise<SettingsView>;
  log(m: string): void;
}

export class HubComponents {
  constructor(private readonly p: HubComponentsPort) {}

  /** The engines and environments loaded: a setting naming another is passed over. */
  loaded: { engines: string[]; environments: string[] } | undefined;
  /** What the renderers loaded give the render page (0426 H7), in the order they were loaded. */
  renderPages: RendererPage[] = [];

  /**
   * What runs code here (0427 §6: what the features on for the device contribute); null, saying why in the log, where
   * it cannot be read.
   */
  async loadComponents(): Promise<RunProviders | null> {
    try {
      const c = runProviders(this.p.o.hosts?.features, this.p.o.hosts?.manifests, { on: (id) => this.p.runsHere(id) });
      this.loaded = { engines: [...c.engines.keys()], environments: [...c.environments.keys()] };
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

  /**
   * Add a component from a folder (0196, step 8: Add from a folder…), its owner's alone: checked by its manifest, copied
   * into the Components folder (not its node_modules or .git: a component brings what it needs built into it), loaded,
   * and every workspace opened again with it. One that cannot be loaded is not added, saying why.
   */
  addComponent(from: unknown): Promise<SettingsView> {
    return this.p.serial(async () => {
      this.p.mayOwn();
      const dir = this.p.o.componentsDir;
      if (!dir) throw new HttpError(404, 'This host has no Components folder: its components are named when it starts');
      if (this.p.o.withoutComponents) throw new HttpError(409, 'Started without components from elsewhere: start it as usual to add one');
      if (typeof from !== 'string' || !isAbsolute(from)) throw new HttpError(400, 'Which folder? Its full path');
      let pkg: Record<string, unknown>;
      try {
        pkg = JSON.parse(await readFile(join(from, 'package.json'), 'utf8')) as Record<string, unknown>;
        // eslint-disable-next-line kuraa/read-not-absent -- refused
      } catch {
        throw new HttpError(400, `${from} is not a component: it has no package.json`);
      }
      const problem = pkg.kuraa === undefined ? 'its package.json has no "kuraa" manifest' : manifestProblem(pkg.kuraa, typeof pkg.name === 'string' ? pkg.name : null);
      if (problem) throw new HttpError(400, `${from} is not a component this host can add: ${problem}`);
      const id = (pkg.kuraa as { id: string }).id;
      const listed = (this.p.o.hosts?.components ?? []).find((c) => c.id === id && !c.removed);
      if (listed) throw new HttpError(409, `${listed.label} (${id}) is added already: remove it, and start the app again, to add another version`);
      // Removed, but in use until the app starts again (a module once loaded stays): another version of it would be
      // two of its ids at once, which no workspace opens with.
      const removed = (this.p.o.hosts?.components ?? []).find((c) => c.id === id && c.removed);
      if (removed) throw new HttpError(409, `${removed.label} (${id}) was removed, and is in use until the app starts again: start the app again, then add this version`);
      const to = join(dir, id);
      if (isThereFollowing(to)) throw new HttpError(409, `${to} is there already: remove it, and start the app again, to add another version`);
      await mkdir(dir, { recursive: true });
      await cp(from, to, { recursive: true, filter: (src) => !/[\\/](node_modules|\.git)$/.test(src) });
      // Checked against every id loaded (0196): one already in use is refused, not added to take every workspace down.
      const loaded = await loadComponents([to], { tolerant: true, from: 'folder', loaded: loadedIds(this.p.o.hosts ?? {}) });
      const info = loaded.components[0];
      if (!info || info.problem) {
        await rm(to, { recursive: true, force: true });
        throw new HttpError(400, info?.problem ?? `${from} could not be loaded`);
      }
      const hosts = this.p.o.hosts ?? {};
      this.p.o.hosts = withLoaded(hosts, loaded);
      this.p.log(`added the component ${info.label} (${id}) from ${from}`);
      await this.p.reconfigure();
      return this.p.settingsView();
    });
  }

  /**
   * Take a component out of the Components folder (0196, step 8): its folder removed now; it is in use until the app
   * starts again (a module once loaded cannot be unloaded), and Settings says so.
   */
  removeComponent(id: string): Promise<SettingsView> {
    return this.p.serial(async () => {
      this.p.mayOwn();
      const c = (this.p.o.hosts?.components ?? []).find((x) => x.id === id && x.from === 'folder' && !x.removed);
      if (!c || !this.p.o.componentsDir) throw new HttpError(404, `No component ${id} in the Components folder`);
      const at = resolve(c.path);
      if (dirname(at) !== resolve(this.p.o.componentsDir)) throw new HttpError(409, `${at} is not in the Components folder`);
      await rm(at, { recursive: true, force: true });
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
        const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa?: { host?: string; client?: string; theme?: string; languages?: string[]; exportStyles?: string[] } }).kuraa ?? {};
        // An export style's folder watched itself (0471), as a file's folder is.
        const styles = Array.isArray(m.exportStyles) ? m.exportStyles.filter((f): f is string => typeof f === 'string' && !!f).map((f) => resolve(dir, f)) : [];
        watched = [...new Set([...[m.host, m.client, m.theme, ...(Array.isArray(m.languages) ? m.languages : [])].filter((f): f is string => typeof f === 'string' && !!f).map((f) => dirname(resolve(dir, f))), ...styles])];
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
        components: less(hosts.components, before?.components), ...(hosts.types ? { types: less(hosts.types, before?.formats) } : {}),
      };
      // Checked against every id loaded but its own before (0196): its next build taking another's id is listed, with why, and brings nothing.
      const loaded = await loadComponents([dir], { tolerant: true, from: 'flag', fresh: ++this.devLoads, loaded: loadedIds(without) });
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
  }
}
