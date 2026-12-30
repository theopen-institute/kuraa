// Where code runs, and on what terms (0427 §6, 0045, 0137, 0368): Runner's environment (0831 R10b). The engines turned
// on, the environment chosen and checked, what a workspace asks for (.kuraa/run.json) within what the operator allows,
// and what an engine's sessions, its package manager and a render each work with.
//
// Who decides what: the operator (host options, from flags) passes the features,
// turns engines on, chooses the environment and sets the limits; an environment
// that is not sandboxed only if they say so. A workspace may ask, in
// .kuraa/run.json, for what its engines need (an image, packages) and for more
// access (writing the workspace, the network); it gets more access only where
// the operator allows it. If the environment is unavailable, nothing runs.
import { hashing } from './base/crypto.js';
import { lstat, mkdir, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  DEFAULT_POLICY, parseSize,
  type ComponentContext, type Engine, type Environment, type EnvironmentStatus,
  type DocumentRenderer, type Policy, type RenderContext, type Renderer, type RenderTools,
} from '@kuraa-writer/run-kit';
import { confinedTo, PathRefused } from '@kuraa-writer/kernel/workspace-paths';
import type { RoomMessage } from '@kuraa-writer/session/server';
import { runsMessage } from './run-messages.js';
import { absent } from './base/files.js';
import { formRead, runsCode, type DocumentType } from '@kuraa-writer/kernel';
import type { RunProviders } from './run-providers.js';
import type { OfferedFor } from './peers/index.js';
import { inState } from './base/stateFolder.js';

export interface RunOptions {
  /** Engines to turn on, by id: ['r']. None: running is off. */
  engines: string[];
  /** Where code runs, by environment id: 'podman'. Default: the only environment loaded. */
  environment?: string;
  /**
   * Components named by path or package name (--component), loaded with their manifests as the host starts
   * (withComponents). What runs code comes from features (0427 §6), passed as features are.
   */
  components?: string[];
  /** Use an environment that is not sandboxed: code then runs with whatever rights it has there. */
  allowUnsandboxed?: boolean;
  /**
   * Options by engine or environment id: { podman: { podman: '/path/to/podman' } }. The hub fills them from each one's
   * component's options (1000 M1: its manifest's, as the device's owner set them and as given where it started).
   */
  options?: Record<string, unknown>;
  /** Let a workspace ask to write to itself (default: read-only). */
  allowWorkspaceWrite?: boolean;
  /** Let a workspace ask for the network (default: none). */
  allowNetwork?: boolean;
  /** Limits for each session. */
  memory?: string;
  cpus?: number;
  /** The most each process may write (scratch, its temporary files), e.g. '2g'. */
  disk?: string;
  /**
   * Let people install packages (install.packages() in a chunk, the Packages
   * panel) and download tools and add to them (TeX and its packages, decision
   * 0045). Installs run apart from the workspace, with the network.
   */
  allowInstalls?: boolean;
  /** Where engines keep what is shared by every workspace (a package cache). Default: the user's app data folder. */
  dataDir?: string;
  /** The longest a render of a document may take once its process has started, in ms (default: 10 minutes). */
  renderTimeoutMs?: number;
  /**
   * The longest a run of a chunk may take once its session has it, in ms (0137, 0368: default DEFAULT_MAX_RUN_MS, an
   * hour; 0: none). Past it the run is interrupted, and its session stopped if that does not end it.
   */
  maxRunMs?: number;
  /** A workspace may ask for longer runs than maxRunMs (`.kuraa/run.json`, `"longestRun"`, in minutes). */
  allowLongerRuns?: boolean;
  /**
   * Whom this host runs code for besides its own people (0368): nobody (the default), its person's other devices, or
   * anyone in the workspace. Only sandboxed, whatever it says.
   */
  runFor?: OfferedFor;
  /**
   * Whom this host renders documents for that need no code run (0368, step 4): its person's other devices (the
   * default), anyone in the workspace, or nobody. A render that runs code is for those it runs code for (runFor).
   */
  renderFor?: OfferedFor;
  /** The most sessions at once, each a document's with an engine, and the most renders where code runs at once (default: DEFAULT_MAX_SESSIONS). */
  maxSessions?: number;
  /**
   * Render documents a renderer with no environment renders (Markdown, by the
   * built-in pandoc: 0107) where code runs instead, wherever an engine there
   * renders them: the R image's pandoc, and LaTeX. Off: the built-in pandoc.
   */
  renderWhereCodeRuns?: boolean;
}

/** The folders in the data folder that hold packages and tools: each engine's (runner.ts), and the tools fetched (tools.ts). */
export const toolFolders = (dataDir = defaultDataDir()): string[] => ['engines', 'tools'].map((f) => join(dataDir, f));

/** The per-user folder for data shared by workspaces on this computer. */
export function defaultDataDir(): string {
  const home = homedir();
  if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'kuraa');
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'kuraa');
  return join(process.env.XDG_DATA_HOME ?? join(home, '.local', 'share'), 'kuraa');
}

/** The small file that marks a folder as one kuraa keeps packages and tools in (settings.ts checks for it). */
export const DATA_MARKER = '.kuraa-data';

/** Mark a folder as one kuraa keeps packages and tools in (made if need be); once is enough. */
export async function markDataDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  // eslint-disable-next-line kuraa/write-whole -- a mark that is there or not; its words are never read
  await writeFile(join(dir, DATA_MARKER), 'kuraa keeps packages and tools in this folder.\n', { flag: 'wx' }).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'EEXIST') throw e;
  });
}

/** What a workspace asks for, in .kuraa/run.json. */
export interface WorkspaceRunConfig {
  access?: { workspace?: unknown; network?: unknown };
  /** The longest a run may take, in minutes (0137): less than the host's, always; more, where it allows longer runs. */
  longestRun?: unknown;
  [engine: string]: unknown;
}

/** What a host lets code do (0201): its operator's, shown to everyone using it. */
export interface HostAllows {
  /** Code in documents runs here. */
  runCode: boolean;
  /** Where it runs, while it does. */
  environment: { label: string; sandboxed: boolean } | null;
  /** A workspace may ask for the network while its code runs. */
  network: boolean;
  /** The longest a run may take here, in ms (0137); null: no longest. @since 0368 */
  longestRun?: number | null;
  /** A workspace may ask to write to its own folder. */
  write: boolean;
  /** People may install packages and download tools. */
  installs: boolean;
}

export interface RunDescription {
  enabled: boolean;
  engines: { id: string; label: string; handles: string[]; packages: boolean }[];
  /** Whether people may install packages here. */
  allowInstalls: boolean;
  /** Where code runs, and whether it is there. */
  environment: { id: string; label: string; sandboxed: boolean; available: boolean; message: string } | null;
}

/** A file's extension, lower case, with the dot; '' for none. */
export const extensionOf = (path: string): string => {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') ? path.slice(dot).toLowerCase() : '';
};
/** The most sessions a host runs at once, unless its operator says (--max-sessions): each may use the policy's memory (4g by default). */
export const DEFAULT_MAX_SESSIONS = 8;
/** The longest a run of a chunk may take, unless the host's operator says otherwise (0137, 0368): an hour. */
export const DEFAULT_MAX_RUN_MS = 60 * 60_000;

export class RunEnvironment {
  private readonly checked = new Map<string, { at: number; status: EnvironmentStatus }>();
  private readonly checking = new Map<string, Promise<EnvironmentStatus>>();
  /** Aborted as the host closes: given to engines and environments with what they start. */
  private readonly closing = new AbortController();
  /** The engines that are on. */
  readonly on: string[];

  constructor(private readonly o: {
    root: string;
    stateDir: string;
    providers: RunProviders;
    options: RunOptions | undefined;
    /** To everyone with any document of the workspace open. */
    broadcastAll: (message: RoomMessage) => void;
    log: (m: string) => void;
    /** Workspace files code run for a document must not see (0066: files not everyone who reads the document reads). */
    hidden?: (path: string) => Promise<string[]>;
  }) {
    // What runs code never keeps a workspace from opening: an engine or environment missing, or several to choose
    // from, leaves running code off here, said in the log (and by Settings), and the workspace opens without it.
    const known = (id: string) => {
      if (o.providers.engines.has(id)) return true;
      o.log(`running code: no engine "${id}" is loaded (known: ${[...o.providers.engines.keys()].join(', ') || 'none'}); passed over`);
      return false;
    };
    this.on = (o.options?.engines ?? []).filter(known);
    // One engine for each kind of chunk: two on for one would leave which runs it to the order they were loaded in.
    const handledBy = new Map<string, string>();
    let clash: string | null = null;
    for (const id of this.on) {
      for (const h of o.providers.engines.get(id)!.handles.map((x) => x.toLowerCase())) {
        const other = handledBy.get(h);
        if (other && other !== id) clash ??= `the engines "${other}" and "${id}" both run ${h} chunks: turn on one of them`;
        handledBy.set(h, id);
      }
    }
    this.env = clash ? this.off(clash) : this.chooseEnvironment();
    if (o.options?.disk !== undefined && parseSize(o.options.disk) === null) throw new Error(`--disk takes a size such as 2g, not "${o.options.disk}".`);
    const most = o.options?.maxSessions;
    if (most !== undefined && (!Number.isInteger(most) || most < 1)) throw new Error(`--max-sessions takes a whole number of at least 1, not "${most}".`);
    this.dataDir = o.options?.dataDir ?? defaultDataDir();
    this.workspaceKey = hashing('sha1').update(resolve(o.root)).digest('hex').slice(0, 16);
  }

  /** Where engines keep what every workspace shares. */
  readonly dataDir: string;
  /** A stable short id for the workspace, for what engines keep for it in dataDir. */
  private readonly workspaceKey: string;

  /** Where code runs: the one the operator named, else the only one loaded. */
  readonly env: Environment | null;

  /** Given to engines and environments with what they start: aborted as the host closes. */
  get signal(): AbortSignal {
    return this.closing.signal;
  }

  /** What is being started for this host (an image being built, an installer) is not wanted now (0136). */
  close(): void {
    this.closing.abort();
  }

  /** Running code left off, and why, in the log: never an error that keeps the workspace from opening. */
  private off(why: string): null {
    this.o.log(`running code is off: ${why}`);
    return null;
  }

  private chooseEnvironment(): Environment | null {
    const { providers, options } = this.o;
    const all = [...providers.environments.values()];
    if (options?.environment) {
      const env = providers.environments.get(options.environment);
      if (!env) return this.off(`no environment "${options.environment}" is loaded (known: ${all.map((e) => e.id).join(', ') || 'none'})`);
      return this.checkSandbox(env);
    }
    if (!this.on.length) return all.length === 1 ? all[0]! : null;
    if (all.length === 0) return this.off('engines are on, but no environment to run code in is loaded (each switched off, or none added)');
    if (all.length > 1) return this.off(`several environments are loaded (${all.map((e) => e.id).join(', ')}); choose one in Settings or with --env`);
    return this.checkSandbox(all[0]!);
  }

  private checkSandbox(env: Environment): Environment | null {
    if (!env.sandboxed && this.on.length && !this.o.options?.allowUnsandboxed) {
      return this.off(`the environment "${env.id}" is not sandboxed: code would run ${env.label} with whatever rights it has there. Use it only with --allow-unsandboxed`);
    }
    return env;
  }

  get enabled(): boolean {
    return this.on.length > 0 && this.env !== null;
  }

  /**
   * Every engine, environment and renderer the features loaded give, which are on, and whether each environment is
   * there; each with the feature that gives it (`feature`), which Settings lists it under.
   */
  async catalog(): Promise<{
    engines: { id: string; label: string; description: string; on: boolean; feature: string | null }[];
    environments: { id: string; label: string; description: string; sandboxed: boolean; on: boolean; available: boolean; message: string; feature: string | null }[];
    renderers: { id: string; label: string; feature: string | null }[];
  }> {
    const { providers } = this.o;
    const featureOf = (what: string, id: string) => providers.featureOf.get(`${what}:${id}`) ?? null;
    return {
      engines: [...providers.engines.values()].map((e) => ({ id: e.id, label: e.label, description: e.description ?? '', on: this.on.includes(e.id), feature: featureOf('engine', e.id) })),
      environments: await Promise.all([...providers.environments.values()].map(async (e) => ({
        id: e.id, label: e.label, description: e.description ?? '', sandboxed: e.sandboxed, feature: featureOf('environment', e.id),
        on: this.enabled && e === this.env, ...(await this.status(e)),
      }))),
      renderers: [...providers.renderers.values()].map((r) => ({ id: r.id, label: r.label, feature: featureOf('renderer', r.id) })),
    };
  }

  /** The engines that are on. */
  get engines(): Engine[] {
    return this.on.map((id) => this.o.providers.engines.get(id)!);
  }

  /** The engine that runs chunks of `name` (a chunk's engine, e.g. `r`). */
  engineFor(name: string): Engine | undefined {
    return this.engines.find((e) => e.handles.includes(name.toLowerCase()));
  }

  /** What the workspace asks for, in .kuraa/run.json. */
  async config(): Promise<WorkspaceRunConfig> {
    try {
      // Never through a link (0037), confined as every workspace path (1000 R3).
      const parsed = JSON.parse((await confinedTo(this.o.root).readBytes('.kuraa/run.json')).toString('utf8')) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as WorkspaceRunConfig) : {};
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'ELOOP' || e instanceof PathRefused) this.o.log(`ignoring .kuraa/run.json: ${(e as Error).message}`);
      else if (code !== 'ENOENT') this.o.log(`.kuraa/run.json is not valid JSON; ignoring it (${(e as Error).message})`);
      return {};
    }
  }

  /**
   * Whether an environment is there, checked again once the last check is 10 seconds old: one check at a
   * time, shared by all who ask while it is made (Podman's takes seconds on a Mac, where it runs in a
   * machine of its own). `shown`: for what is only shown (the workspace's description, which the page
   * waits on as it opens and after a file is made elsewhere), the last check's, while the next is made, if it found the
   * environment there: one that did not is made again first, or one failed check (Podman busy a moment) refuses every
   * render asked for until the next is made (0.28.1's candidate: render.spec's second render, and its retry's first).
   */
  async status(env: Environment, shown = false): Promise<EnvironmentStatus> {
    const hit = this.checked.get(env.id);
    if (hit && Date.now() - hit.at < 10_000) return hit.status;
    let checking = this.checking.get(env.id);
    if (!checking) {
      checking = env.check(this.o.options?.options?.[env.id])
        .catch((e: Error): EnvironmentStatus => ({ available: false, message: e.message }))
        .then((status) => {
          const was = this.checked.get(env.id)?.status.available;
          this.checked.set(env.id, { at: Date.now(), status });
          // There, or no longer (Podman started or stopped): whoever listens is told (0368: what this device offers).
          if (was !== status.available) for (const fn of this.availabilityListeners) fn();
          return status;
        })
        .finally(() => this.checking.delete(env.id));
      this.checking.set(env.id, checking);
    }
    return shown && hit?.status.available ? hit.status : checking;
  }

  private readonly availabilityListeners = new Set<() => void>();

  /** Be told when where code runs becomes available or no longer is (0368). Returns how to stop. */
  onAvailability(fn: () => void): () => void {
    this.availabilityListeners.add(fn);
    return () => this.availabilityListeners.delete(fn);
  }

  /** The renderers that need no environment (0107), every one loaded. */
  get standaloneRenderers(): Renderer[] {
    return [...(this.o.providers.renderers?.values() ?? [])];
  }

  /** The engines that are on and render documents (where code runs), with what they render. */
  get engineRenderers(): { engine: Engine; renderer: DocumentRenderer }[] {
    return this.enabled ? this.engines.flatMap((engine) => (engine.render ? [{ engine, renderer: engine.render }] : [])) : [];
  }

  async describe(): Promise<RunDescription> {
    if (!this.enabled) return { enabled: false, engines: [], allowInstalls: false, environment: null };
    const env = this.env!;
    const status = await this.status(env, true);
    return {
      enabled: true,
      engines: this.engines.map((e) => ({ id: e.id, label: e.label, handles: e.handles, packages: !!e.packages })),
      allowInstalls: !!this.o.options?.allowInstalls,
      environment: { id: env.id, label: env.label, sandboxed: env.sandboxed, ...status },
    };
  }

  /** What code may do, as the workspace asks within what the host allows. */
  policy(config: WorkspaceRunConfig): Policy {
    const opts = this.o.options!;
    const access = config.access ?? {};
    const wantsWrite = access.workspace === 'read-write';
    const wantsNetwork = access.network === true;
    if (wantsWrite && !opts.allowWorkspaceWrite) this.o.log('the workspace asks to write to itself; this host does not allow it');
    if (wantsNetwork && !opts.allowNetwork) this.o.log('the workspace asks for the network; this host does not allow it');
    return {
      ...DEFAULT_POLICY,
      workspace: wantsWrite && opts.allowWorkspaceWrite ? 'read-write' : 'read-only',
      network: wantsNetwork && opts.allowNetwork === true,
      memory: opts.memory ?? DEFAULT_POLICY.memory,
      cpus: opts.cpus ?? DEFAULT_POLICY.cpus,
      disk: opts.disk ?? DEFAULT_POLICY.disk,
    };
  }

  /** The data folder marked as kuraa's, the first time packages or tools use it. */
  private marked: Promise<void> | null = null;
  markData(): void {
    this.marked ??= markDataDir(this.dataDir).catch((e: Error) => this.o.log(`could not mark ${this.dataDir} as the data folder: ${e.message}`));
  }

  /** What an engine's sessions and its package manager both get, for this workspace. */
  context(engine: Engine, config: WorkspaceRunConfig): ComponentContext {
    const environment = this.env!;
    this.markData();
    return {
      environment,
      environmentOptions: this.o.options?.options?.[environment.id],
      workspace: this.o.root,
      files: inState(this.o.stateDir, 'run', 'engines', engine.id),
      dataDir: join(this.dataDir, 'engines', engine.id),
      workspaceKey: this.workspaceKey,
      policy: this.policy(config),
      requirements: config[engine.id],
      options: this.o.options?.options?.[engine.id],
      allowInstalls: !!this.o.options?.allowInstalls,
      signal: this.closing.signal,
      log: (m) => this.o.log(`${engine.id}: ${m}`),
      status: (m) => this.o.broadcastAll(runsMessage(null, { type: 'packages', engine: engine.id, message: m })),
    };
  }

  /** The environment, if it can run processes now; else why not. */
  async available(): Promise<Environment> {
    if (!this.env) throw new Error('Running code is off on this device: no environment to run it in.');
    const status = await this.status(this.env);
    if (!status.available) throw new Error(status.message);
    return this.env;
  }

  /** The engine that renders a file, by its extension (renders.ts), if one that is on does. */
  rendererFor(path: string): { engine: Engine; renderer: DocumentRenderer } | null {
    const ext = extensionOf(path);
    if (!this.enabled || !ext) return null;
    for (const engine of this.engines) if (engine.render?.extensions.includes(ext)) return { engine, renderer: engine.render };
    return null;
  }

  /** Whether documents are rendered where code runs even where a renderer with no environment would render them (0107). */
  get renderWhereCodeRuns(): boolean {
    return !!this.o.options?.renderWhereCodeRuns;
  }

  /** The most sessions at once on this host (0136); as many renders where code runs (renders.ts). */
  /** Whom this host renders for without running code, besides its own people (0368, step 4). */
  get renderFor(): OfferedFor {
    const f = this.o.options?.renderFor;
    return f === 'nobody' || f === 'members' ? f : 'own';
  }

  /** Whom this host runs code for besides its own people (0368). */
  get runFor(): OfferedFor {
    const f = this.o.options?.runFor;
    return f === 'own' || f === 'members' ? f : 'nobody';
  }

  /** The longest a run may take here, in ms; 0: none (0137). */
  get maxRunMs(): number {
    const ms = this.o.options?.maxRunMs ?? DEFAULT_MAX_RUN_MS;
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  /** The longest a run of this workspace may take, in ms, as it asks within what the host allows (0137); 0: none. */
  async longestRun(): Promise<number> {
    const host = this.maxRunMs;
    const asked = (await this.config()).longestRun;
    if (typeof asked !== 'number' || !Number.isFinite(asked) || asked <= 0) return host;
    const ms = asked * 60_000;
    if (host && ms <= host) return ms;
    if (this.o.options?.allowLongerRuns) return ms;
    this.o.log(`the workspace asks for runs of up to ${asked} minutes; this host allows ${host ? `${Math.round(host / 60_000)}` : 'any number of'} minutes`);
    return host;
  }

  get maxSessions(): number {
    return this.o.options?.maxSessions ?? DEFAULT_MAX_SESSIONS;
  }

  /** The longest a render may take, in ms. */
  get renderTimeLimitMs(): number {
    return this.o.options?.renderTimeoutMs ?? 10 * 60_000;
  }

  /** A renderer that converts files of a kind (an extension, '.docx') into Markdown (0116), if one is loaded. */
  converterFor(ext: string): Renderer | null {
    for (const r of this.o.providers.renderers?.values() ?? []) if (r.convert && r.convertsFrom?.includes(ext.toLowerCase())) return r;
    return null;
  }

  /**
   * A renderer that needs no environment (0107) for a file, by its extension, or by what it reads (0428 §4: a form
   * a `type` that runs no code gives, its `interchange`): on wherever it is loaded, code
   * running or not.
   */
  standaloneFor(path: string, type?: DocumentType): Renderer | null {
    const ext = extensionOf(path);
    const renderers = [...(this.o.providers.renderers?.values() ?? [])];
    if (ext) for (const r of renderers) if (r.extensions.includes(ext)) return r;
    if (type && !runsCode(type)) for (const r of renderers) if (formRead(type, r.reads)) return r;
    return null;
  }

  /**
   * What a render works with: as a session's, but the workspace only read and no
   * network, whatever the workspace asks for. Throws, saying why, if the
   * environment is not there.
   */
  async renderContext(engine: Engine, scratch: string, signal: AbortSignal, status: (m: string) => void, tools?: RenderTools, path?: string): Promise<RenderContext> {
    await this.available();
    const ctx = this.context(engine, await this.config());
    const hide = path ? await this.hiddenNow(path) : [];
    return {
      ...ctx,
      policy: { ...ctx.policy, workspace: 'read-only', network: false, hide: [...ctx.policy.hide, ...hide] },
      scratch,
      timeLimitMs: this.renderTimeLimitMs,
      signal,
      log: (m) => this.o.log(`${engine.id} render: ${m}`),
      status,
      ...(tools ? { tools } : {}),
    };
  }

  /**
   * What code run for a document must not see now (0066), as an environment is
   * to hide it (hiddenOnDisk). Asked as each session opens and before each run:
   * spaces and their readers change while a session lives.
   */
  async hiddenNow(path: string): Promise<string[]> {
    const hide = (await this.o.hidden?.(path)) ?? [];
    return hide.length ? hiddenOnDisk(this.o.root, hide) : [];
  }

  /** Whether people here may download tools and add to them (and install packages). */
  get allowInstalls(): boolean {
    return !!this.o.options?.allowInstalls;
  }

  /**
   * What this host lets code do (0201): its operator's, shown to everyone using it. Running code, and where; whether
   * a workspace may ask for the network or to write its own folder; whether people may install packages and tools.
   */
  get allows(): HostAllows {
    const o = this.o.options;
    return {
      runCode: this.enabled,
      environment: this.enabled ? { label: this.env!.label, sandboxed: this.env!.sandboxed } : null,
      network: !!o?.allowNetwork,
      write: !!o?.allowWorkspaceWrite,
      installs: !!o?.allowInstalls,
      longestRun: this.maxRunMs || null,
    };
  }
}

/** The most folders looked into to find those hidden whole: past it, each file is hidden by its own name. */
const MAX_FOLDERS_READ = 2000;

/**
 * Workspace files to hide from code, as an environment is given them (0136):
 * only those on this device's disk (a file of a space this device does not hold
 * is not there to be seen, and nothing can be put over a name that is not
 * there), and a folder in place of its files where everything in it is hidden
 * (an environment may need an option for each name, and a command line has an
 * end: Windows' at a few hundred of them). Sorted, so two askings can be compared.
 */
export async function hiddenOnDisk(root: string, hidden: string[]): Promise<string[]> {
  const here = new Set<string>();
  for (const p of hidden) {
    const rel = p.replace(/^\/+|\/+$/g, '');
    // Not there only where there is no such file (0832): one that could not be looked at is never left unhidden.
    if (rel && (await lstat(join(root, rel)).then(() => true, (e) => absent(e, false)))) here.add(rel);
  }
  // Whether everything in a folder is hidden: each folder read once, and only so many in all.
  let read = 0;
  const whole = new Map<string, Promise<boolean>>();
  const hiddenWhole = (dir: string): Promise<boolean> => {
    let known = whole.get(dir);
    if (!known) {
      known = (async () => {
        if (++read > MAX_FOLDERS_READ) return false;
        // eslint-disable-next-line kuraa/read-not-absent -- each file then hidden by its own name
        const found = await readdir(join(root, dir), { withFileTypes: true }).catch(() => null);
        if (!found) return false;
        for (const e of found) {
          const rel = `${dir}/${e.name}`;
          if (here.has(rel)) continue;
          // A link, or anything else that is no folder, is something not hidden.
          if (!e.isDirectory() || !(await hiddenWhole(rel))) return false;
        }
        return true;
      })();
      whole.set(dir, known);
    }
    return known;
  };
  const out = new Set<string>();
  for (const rel of here) {
    const parts = rel.split('/');
    let as = rel;
    // The outermost folder hidden whole stands for it.
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join('/');
      if (await hiddenWhole(dir)) {
        as = dir;
        break;
      }
    }
    out.add(as);
  }
  return [...out].sort();
}
