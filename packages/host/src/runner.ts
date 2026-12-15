// Running code chunks, through what features contribute to the core's points for it (0427 §6).
//
// The runner knows no language and no place to run code: engines and
// environments come from features (see @kuraa-writer/run-kit and run-providers.ts). For
// each document and engine it opens a session in the environment, runs requests
// one at a time, broadcasts each run's progress and outputs to everyone with the
// document open, and caches the latest output of each chunk in
// .git/kuraa/outputs (never in the document).
//
// A session may be interrupted, restarted or left idle at any point, also while
// it is still starting (restoring packages, building an image): a run waiting
// for it is then cancelled, and a session dropped before it opened never opens.
//
// Who decides what: the operator (host options, from flags) passes the features,
// turns engines on, chooses the environment and sets the limits; an environment
// that is not sandboxed only if they say so. A workspace may ask, in
// .kuraa/run.json, for what its engines need (an image, packages) and for more
// access (writing the workspace, the network); it gets more access only where
// the operator allows it. If the environment is unavailable, nothing runs.
import { hashing, randomBytes } from './crypto.js';
import { lstat, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  DEFAULT_POLICY, parseSize,
  type ChunkOutput, type ComponentContext, type Engine, type EngineSession, type Environment, type EnvironmentStatus,
  type DocumentRenderer, type PackageContext, type PackageInfo, type PackageResult, type Policy, type RenderContext, type Renderer, type RenderTools, type RunResult,
  type SandboxProcess, type Tool, type ToolUse,
} from '@kuraa-writer/run-kit';
import { emptiedDir, readWorkspaceFile, writeWorkspaceFile } from '@kuraa-writer/run-kit/node';
import type { ChunkRef, MadeFrom, RunRecord, RunStep } from '@kuraa-writer/run-kit';
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import { runsMessage, type RunSessionInfo } from './run-messages.js';
import { runsCode, type DocumentType } from '@kuraa-writer/kernel';
import type { RunProviders } from './run-providers.js';
import type { OfferedFor } from './peers/offers.js';
import { absent, writeAtomic } from './files.js';
import type { ToolEnv, ToolInfo, ToolResult, ToolStore, ToolStores } from './tools.js';
import { thisDevice } from './device.js';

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
  /** Options by engine or environment id: { podman: { podman: '/path/to/podman' } }. */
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
interface WorkspaceRunConfig {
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

const MAX_TEXT = 200_000;
/** A file's extension, lower case, with the dot; '' for none. */
export const extensionOf = (path: string): string => {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') ? path.slice(dot).toLowerCase() : '';
};
/** The most outputs a run keeps (a loop that draws ten thousand plots, say). */
const MAX_OUTPUTS = 1000;
/** The most sessions a host runs at once, unless its operator says (--max-sessions): each may use the policy's memory (4g by default). */
export const DEFAULT_MAX_SESSIONS = 8;
/** How long a part of a tool that could not be added is not tried again on its own (Runner.partsRefused). */
const PARTS_AGAIN_MS = 60 * 60_000;

/** The most packages remembered as already passed on to be recorded as used from the environment (0136). */
const MAX_RECORDED = 10_000;
/** The most steps a session's history keeps (the oldest go first). */
const MAX_STEPS = 1000;
/** How long an engine has, once a session has stopped or ended, to say how the run it was given ended (settled()). */
const SETTLE_MS = 15_000;

/** A run waiting for its turn, or running. */
interface Job {
  record: RunRecord;
  engine: Engine;
  code: string;
  header: string;
  /** Interrupt was asked for: a run still waiting for its session to start then never runs. */
  cancel(): void;
  cancelled: Promise<typeof CANCELLED>;
  /** Whether interrupt has been asked for: looked at last thing before the run is given to its session. */
  interrupted: boolean;
  /** Given to its session to run: only then is what it made the chunk's output (0136). */
  reached: boolean;
}

const CANCELLED = Symbol('cancelled');
/** A length of time in words: "30 seconds", "an hour", "90 minutes", "2 hours". */
const minutes = (ms: number): string => {
  if (ms < 60_000) return Math.round(ms / 1000) <= 1 ? 'a second' : `${Math.round(ms / 1000)} seconds`;
  const m = Math.round(ms / 60_000);
  return m === 60 ? 'an hour' : m % 60 === 0 ? `${m / 60} hours` : m === 1 ? 'a minute' : `${m} minutes`;
};
/** The longest a run of a chunk may take, unless the host's operator says otherwise (0137, 0368): an hour. */
export const DEFAULT_MAX_RUN_MS = 60 * 60_000;
/** How long an interrupted run that went past its longest time has to end before its session is stopped. */
const OVERRUN_GRACE_MS = 15_000;

/**
 * A document's session with an engine. Its history is what it has run, in order,
 * so that clients can tell which outputs were computed from code that has since
 * changed (see decision 0024). It is listed as soon as it starts opening (to
 * show progress), so `session` is null until the engine has opened it.
 */
interface Session {
  key: string;
  path: string;
  id: string;
  engine: Engine;
  environment: Environment;
  /** The engine's session, once opened. */
  session: EngineSession | null;
  opened: Promise<EngineSession>;
  /** Restarted, stopped or ended: no longer the document's session, and not to be opened. */
  dropped: boolean;
  /** Told once it is dropped (drop()). */
  whenGone: Set<() => void>;
  /** The workspace paths hidden from it (besides the policy's own), once it has been told them: as it opens. */
  hide: string[] | null;
  /**
   * Which file or folder on disk each hidden path was as it opened (hideStamps): one replaced since (a save writes a new
   * file and renames it over the old; a checkout does the same) is no longer covered by what hides it (0137), unless
   * the environment shows the session the workspace afresh before each run (`processes`' refresh).
   */
  hideStamps: string[] | null;
  /** The environment's processes started for it that see the workspace, while they run: refreshed before each run. */
  processes: SandboxProcess[];
  /** When it last ran something, as a count of the host's runs: the one unused longest makes room for another. */
  usedAt: number;
  /** When its last run ended (Date.now()'s): its code may have looked up names until then. */
  lastRun: { ended: number } | null;
  info: RunSessionInfo;
  ready: boolean;
  history: RunStep[];
}

const NO_SESSION = (path: string, message: string | null = null): RunSessionInfo => ({ path, engine: null, environment: null, state: 'none', message, id: null, steps: [] });

/**
 * Add a run to a history. An earlier run of the same chunk and code adds nothing
 * the later one does not, so it goes; but a line or selection run again from a
 * chunk that has run in full leaves that run standing (the session still has it).
 */
function addStep(history: RunStep[], step: RunStep, partial: boolean): void {
  const same = history.findIndex((h) => h.label === step.label && h.index === step.index && h.codeHash === step.codeHash);
  if (same >= 0 && partial && history[same]!.complete) return;
  if (same >= 0) history.splice(same, 1);
  history.push(step);
  if (history.length > MAX_STEPS) history.splice(0, history.length - MAX_STEPS);
}

/** A run's id, as this host makes them: its time, then six random hex digits. */
export const RUN_ID = /^[0-9a-z]{1,12}-[0-9a-f]{6}$/;

/** A new run's id. */
export const newRunId = (): string => `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;

export class Runner {
  private readonly sessions = new Map<string, Session>();
  private readonly queues = new Map<string, Job[]>();
  private readonly active = new Map<string, Job>();
  private readonly idle = new Map<string, NodeJS.Timeout>();
  private readonly checked = new Map<string, { at: number; status: EnvironmentStatus }>();
  private readonly checking = new Map<string, Promise<EnvironmentStatus>>();
  private closed = false;
  /** Aborted as the host closes: given to engines and environments with what they start. */
  private readonly closing = new AbortController();
  /** The engines that are on. */
  private readonly on: string[];

  constructor(private readonly o: {
    root: string;
    stateDir: string;
    providers: RunProviders;
    options: RunOptions | undefined;
    broadcast: (path: string, message: RoomMessage) => void;
    /** To everyone with any document of the workspace open. */
    broadcastAll: (message: RoomMessage) => void;
    /** Commit workspace files an engine changed (its package manifest), crediting `by`. */
    commit: (paths: string[], message: string, by: PresenceUser | null) => Promise<void>;
    log: (m: string) => void;
    /** The device's tool stores (Device.tools, 0831 R7): its host's device's. Default: the process's device's. */
    tools?: ToolStores;
    idleMs?: number;
    /** How long an engine has to settle a run once its session has stopped (default SETTLE_MS; the tests' is shorter). */
    settleMs?: number;
    /** How long a run past its longest time has, once interrupted, before its session is stopped (default OVERRUN_GRACE_MS; the tests' is shorter). */
    overrunGraceMs?: number;
    /** Workspace files code run for a document must not see (0066: files not everyone who reads the document reads). */
    hidden?: (path: string) => Promise<string[]>;
    /** What code run for a document reads now: the commits, and the files that differ from them (0081). */
    madeFrom?: (path: string) => Promise<MadeFrom>;
    /**
     * Whether a workspace file other than `except` changed on the disk since `since` (Date.now()'s), as the host's
     * watcher heard: a session's next run waits out the names its environment keeps after one (`namesKeptMs`).
     */
    changedSince?: (since: number, except: string) => boolean;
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
    this.tools = (o.tools ?? thisDevice().tools).at(this.dataDir);
    this.unsubscribeTools = this.tools.subscribe(() => o.broadcastAll({ type: 'tools', at: new Date().toISOString() }));
  }

  /** Tools, kept once per computer in the data folder (tools.ts), the device's store of it. */
  private readonly tools: ToolStore;
  private readonly unsubscribeTools: () => void;

  /** Where engines keep what every workspace shares. */
  private readonly dataDir: string;
  /** A stable short id for the workspace, for what engines keep for it in dataDir. */
  private readonly workspaceKey: string;

  /** Where code runs: the one the operator named, else the only one loaded. */
  private readonly env: Environment | null;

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
    if (all.length === 0) return this.off('engines are on, but no environment to run code in is loaded (Podman, say, switched off)');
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

  /** The engines that are on, by id. */
  get turnedOn(): string[] {
    return [...this.on];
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

  private get engines(): Engine[] {
    return this.on.map((id) => this.o.providers.engines.get(id)!);
  }

  /** The engine that runs chunks of `name` (a chunk's engine, e.g. `r`). */
  engineFor(name: string): Engine | undefined {
    return this.engines.find((e) => e.handles.includes(name.toLowerCase()));
  }

  private async config(): Promise<WorkspaceRunConfig> {
    try {
      // Never through a link (0037).
      const parsed = JSON.parse((await readWorkspaceFile(this.o.root, '.kuraa/run.json')).toString('utf8')) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as WorkspaceRunConfig) : {};
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'ELOOP') this.o.log(`ignoring .kuraa/run.json: ${(e as Error).message}`);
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
  private async status(env: Environment, shown = false): Promise<EnvironmentStatus> {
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

  private policy(config: WorkspaceRunConfig): Policy {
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

  private installs: Promise<unknown> = Promise.resolve();
  /** The data folder marked as kuraa's, the first time packages or tools use it. */
  private marked: Promise<void> | null = null;
  private markData(): void {
    this.marked ??= markDataDir(this.dataDir).catch((e: Error) => this.o.log(`could not mark ${this.dataDir} as the data folder: ${e.message}`));
  }
  private recorded = new Set<string>();

  /** What an engine's sessions and its package manager both get, for this workspace. */
  private context(engine: Engine, config: WorkspaceRunConfig): ComponentContext {
    const environment = this.env!;
    this.markData();
    return {
      environment,
      environmentOptions: this.o.options?.options?.[environment.id],
      workspace: this.o.root,
      files: join(this.o.stateDir, 'run', 'engines', engine.id),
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
  private async available(): Promise<Environment> {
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
  private async longestRun(): Promise<number> {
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
   * A renderer that needs no environment (0107) for a file, by its extension, or by what it reads (0428 §4: `reads:
   * ['pandoc']`, a document of a `type` that gives Pandoc's Markdown and runs no code): on wherever it is loaded, code
   * running or not.
   */
  standaloneFor(path: string, type?: DocumentType): Renderer | null {
    const ext = extensionOf(path);
    const renderers = [...(this.o.providers.renderers?.values() ?? [])];
    if (ext) for (const r of renderers) if (r.extensions.includes(ext)) return r;
    if (type?.toPandoc && !runsCode(type)) for (const r of renderers) if (r.reads?.includes('pandoc')) return r;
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

  // -------------------------------------------------------------------------
  // Tools (decision 0045; tools.ts keeps them)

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

  tool(id: string): Tool | undefined {
    return this.o.providers.tools.get(id);
  }

  /** Whether there is a tool by this id. (What components fetch when first needed is the downloads service's: downloads.ts, 0625.) */
  hasTool(id: string): boolean {
    return !!this.tool(id);
  }

  /** Where installers run, and the environment's architecture. Throws, saying why, if code cannot run here. */
  private async toolEnv(): Promise<ToolEnv> {
    if (!this.enabled) throw new Error('Running code is turned off on this host, and tools are used only where code runs.');
    const environment = await this.available();
    const { arch } = await this.status(environment);
    return {
      environment,
      options: this.o.options?.options?.[environment.id],
      policy: this.policy({}),
      arch: arch ?? null,
      log: (m) => this.o.log(`tools: ${m}`),
      signal: this.closing.signal,
    };
  }

  /** Every tool the features give, how each stands on this computer, and whose it is. */
  async listTools(): Promise<{ allowInstalls: boolean; arch: string | null; tools: ToolInfo[] }> {
    const arch = this.enabled ? ((await this.status(this.env!)).arch ?? null) : null;
    const tools = await Promise.all([...this.o.providers.tools.values()].map(async (t) => ({ ...(await this.tools.info(t, arch)), component: this.o.providers.featureOf.get(`tool:${t.id}`) ?? null })));
    return { allowInstalls: this.allowInstalls && this.enabled, arch, tools };
  }

  /** Start downloading a tool (or join its download). Resolves once it has started; `done` when it has finished. */
  async downloadTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    const tool = this.toolOrThrow(id);
    if (!this.allowInstalls) return refused('Downloading tools is turned off in this host’s Settings (Let documents install packages and download tools).');
    const env = await this.toolEnv();
    const why = this.tools.cannotInstall(tool, env.arch);
    if (why) return refused(why);
    this.markData();
    const done = this.tools.install(tool, env);
    void done.then((r) => this.o.log(`tools: ${r.message}${r.ok ? '' : `\n${r.log}`}`), (e: Error) => this.o.log(`tools: ${tool.id}: ${e.message}`));
    return { ok: true, message: `Downloading ${tool.label}…`, done };
  }

  async removeTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    const tool = this.toolOrThrow(id);
    if (!this.allowInstalls) return refused('Removing tools is turned off in this host’s Settings (Let documents install packages and download tools).');
    const done = this.tools.remove(tool);
    void done.catch((e: Error) => this.o.log(`tools: could not remove ${tool.id}: ${e.message}`));
    return { ok: true, message: `Removing ${tool.label}…`, done };
  }

  /**
   * Parts of a tool that could not be added (a name the tool's repository does not have, the network down), by tool
   * and name, and when: not tried again on their own (before a render, or as a render's log asks) for a while, rather
   * than an installer started at every render. Added by hand (Settings), always tried.
   */
  private readonly partsRefused = new Map<string, number>();

  private untried(tool: Tool, names: string[]): string[] {
    const now = Date.now();
    return names.filter((n) => now - (this.partsRefused.get(`${tool.id}\0${n}`) ?? -Infinity) >= PARTS_AGAIN_MS);
  }

  private refused(tool: Tool, asked: string[], added: string[]): void {
    for (const n of asked) if (!added.includes(n)) this.partsRefused.set(`${tool.id}\0${n}`, Date.now());
  }

  /** Add parts to a tool (LaTeX packages), and record them in the workspace, crediting `by`. */
  async addToolParts(id: string, names: string[], by: PresenceUser | null, status?: (m: string) => void): Promise<ToolResult & { added: string[] }> {
    const tool = this.toolOrThrow(id);
    if (!tool.parts) return { ok: false, message: `${tool.label} has no parts to add.`, log: '', added: [] };
    if (!this.allowInstalls) return { ok: false, message: `Adding ${tool.parts.label} is turned off in this host’s Settings (Let documents install packages and download tools).`, log: '', added: [] };
    const result = await this.tools.addParts(tool, names, await this.toolEnv(), status);
    if (result.added.length) await this.recordParts(tool, result.added, by).catch((e: Error) => this.o.log(`could not record ${tool.parts!.label}: ${e.message}`));
    return result;
  }

  private toolOrThrow(id: string): Tool {
    const tool = this.tool(id);
    if (!tool) throw new Error(`This host has no tool called "${id}".`);
    return tool;
  }

  /** The parts of a tool the workspace records (its documents needed them), checked as the tool would. */
  private async recordedParts(tool: Tool): Promise<string[]> {
    if (!tool.parts) return [];
    try {
      const parsed = JSON.parse((await readWorkspaceFile(this.o.root, tool.parts.record)).toString('utf8')) as { packages?: unknown };
      return Array.isArray(parsed.packages) ? parsed.packages.filter((p): p is string => typeof p === 'string' && tool.parts!.valid(p)) : [];
    } catch {
      return [];
    }
  }

  /** Add parts to the workspace's record (`{ "packages": [...] }`, sorted), and commit it. */
  private async recordParts(tool: Tool, names: string[], by: PresenceUser | null): Promise<void> {
    const parts = tool.parts!;
    const now = await this.recordedParts(tool);
    const fresh = names.filter((n) => !now.includes(n));
    if (!fresh.length) return;
    // Never through a link (0037).
    await writeWorkspaceFile(this.o.root, parts.record, `${JSON.stringify({ packages: [...new Set([...now, ...fresh])].sort() }, null, 2)}\n`);
    await this.o.commit([parts.record], `${parts.label}: add ${fresh.join(', ')}`, by);
  }

  /**
   * The tools one render may use (RenderContext.tools), for whoever asked for it:
   * what it used is released when the render has finished, and `repair` adds
   * the parts a failed render's log says were missing.
   */
  renderTools(by: PresenceUser | null, status: (m: string) => void): RenderTools & {
    repair(log: string): Promise<{ ok: boolean; message: string; added: string[] } | null>;
    release(): void;
  } {
    const used = new Map<string, Tool>();
    const releases: (() => void)[] = [];
    const tried = new Set<string>();
    const have = new Map<string, string[]>();
    return {
      use: async (id: string): Promise<ToolUse> => {
        const tool = this.tool(id);
        if (!tool) return { ok: false, reason: 'This host does not offer it.', canDownload: false };
        let env: ToolEnv;
        try {
          env = await this.toolEnv();
        } catch (e) {
          return { ok: false, reason: (e as Error).message, canDownload: false };
        }
        const unsupported = this.tools.cannotInstall(tool, env.arch);
        if (unsupported) return { ok: false, reason: unsupported, canDownload: false };
        // What the workspace's documents needed before (on another computer, say): added first, where allowed.
        const record = env.arch ? await this.tools.record(tool, env.arch) : null;
        if (record && tool.parts && this.allowInstalls) {
          const missing = this.untried(tool, (await this.recordedParts(tool)).filter((p) => !record.parts.includes(p)));
          if (missing.length) {
            status(`Adding the ${tool.parts.label} this workspace uses: ${missing.join(', ')}…`);
            const added = await this.tools.addParts(tool, missing, env, status).catch((e: Error) => ({ ok: false, message: e.message, log: '', added: [] as string[] }));
            if (!added.ok) this.refused(tool, missing, added.added);
            if (!added.ok) this.o.log(`tools: ${added.message}\n${added.log}`);
          }
        }
        const held = await this.tools.acquire(tool, env.arch);
        if (!held) {
          const busy = this.tools.busy(tool);
          const reason = busy === 'downloading' ? `${tool.label} is being downloaded.`
            : busy === 'removing' ? `${tool.label} is being removed from this computer.`
              : this.allowInstalls ? `${tool.label} is not on this computer yet.`
                : `${tool.label} is not on this computer, and downloading it is turned off on this host.`;
          return { ok: false, reason, canDownload: this.allowInstalls && busy !== 'removing' };
        }
        releases.push(held.release);
        used.set(tool.id, tool);
        have.set(tool.id, held.record.parts);
        const arch = held.record.arch;
        return { ok: true, mounts: [{ host: held.files, inside: tool.inside, access: 'read-only' }], path: tool.path(arch), env: tool.env?.(arch) ?? {} };
      },
      repair: async (log: string) => {
        for (const tool of used.values()) {
          const parts = tool.parts;
          if (!parts) continue;
          const names = this.untried(tool, parts.missing(log).filter((n) => parts.valid(n) && !tried.has(n) && !have.get(tool.id)?.includes(n)));
          if (!names.length) continue;
          if (!this.allowInstalls) {
            return { ok: false, message: `It needs ${parts.label} this computer does not have: ${names.join(', ')}. Adding them is turned off in this host’s Settings (Let documents install packages and download tools).`, added: [] };
          }
          for (const n of names) tried.add(n);
          status(`Adding ${parts.label}: ${names.join(', ')}…`);
          const result = await this.addToolParts(tool.id, names, by, status).catch((e: Error) => ({ ok: false, message: e.message, log: '', added: [] as string[] }));
          if (!result.ok) this.refused(tool, names, result.added);
          if (!result.added.length) return { ok: false, message: result.message, added: [] };
          have.set(tool.id, [...(have.get(tool.id) ?? []), ...result.added]);
          return { ok: true, message: result.message, added: result.added };
        }
        return null;
      },
      release: () => {
        for (const r of releases.splice(0)) r();
      },
    };
  }

  /** What to offer people for a tool a render needs: its name and size, if they may download it here. */
  toolOffer(id: string): { tool: string; label: string; downloadBytes: number } | null {
    const tool = this.tool(id);
    return tool && this.allowInstalls ? { tool: tool.id, label: tool.label, downloadBytes: tool.downloadBytes } : null;
  }

  /** What a package manager works with, for this workspace, crediting `by`. */
  private async packageContext(engine: Engine, by: PresenceUser | null): Promise<PackageContext> {
    await this.available();
    return {
      ...this.context(engine, await this.config()),
      log: (m) => this.o.log(`${engine.id} packages: ${m}`),
      commit: (paths, message) => this.o.commit(paths, message, by),
    };
  }

  /** One package operation at a time per workspace. */
  private queueInstall<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.installs.then(fn, fn);
    this.installs = run.catch(() => undefined);
    return run;
  }

  private packagesOf(engineId: string): Engine & { packages: NonNullable<Engine['packages']> } {
    const engine = this.engines.find((e) => e.id === engineId);
    if (!engine?.packages) throw new Error(`No engine here manages ${engineId} packages.`);
    return engine as Engine & { packages: NonNullable<Engine['packages']> };
  }

  async listPackages(engineId: string): Promise<PackageInfo[]> {
    const engine = this.packagesOf(engineId);
    return engine.packages.list(await this.packageContext(engine, null));
  }

  async installPackages(engineId: string, refs: string[], by: PresenceUser | null): Promise<PackageResult> {
    if (!this.o.options?.allowInstalls) return { ok: false, message: 'Installing packages is turned off in this host’s Settings (Let documents install packages and download tools).', log: '', restart: false };
    const engine = this.packagesOf(engineId);
    const result = await this.queueInstall(async () => engine.packages.install(await this.packageContext(engine, by), refs));
    this.o.broadcastAll(runsMessage(null, { type: 'packages', engine: engine.id, message: result.message }));
    return result;
  }

  async removePackages(engineId: string, names: string[], by: PresenceUser | null): Promise<PackageResult> {
    if (!this.o.options?.allowInstalls) return { ok: false, message: 'Changing packages is turned off in this host’s Settings (Let documents install packages and download tools).', log: '', restart: false };
    const engine = this.packagesOf(engineId);
    const result = await this.queueInstall(async () => engine.packages.remove(await this.packageContext(engine, by), names));
    this.o.broadcastAll(runsMessage(null, { type: 'packages', engine: engine.id, message: result.message }));
    return result;
  }

  private cacheFile(path: string): string {
    return join(this.o.stateDir, 'outputs', hashing('sha1').update(path).digest('hex') + '.json');
  }

  /** The latest run of each chunk, as cached. */
  async outputs(path: string): Promise<RunRecord[]> {
    try {
      return (JSON.parse(await readFile(this.cacheFile(path), 'utf8')) as { runs: RunRecord[] }).runs;
      // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
    } catch {
      return [];
    }
  }

  /** Cache files as last read, by name: read again only once changed (another device's publish asks for all of them). */
  private readonly parsed = new Map<string, { mtimeMs: number; size: number; path: string; runs: RunRecord[] }>();

  /** Every document's cached runs (for sharing them with the workspace's other devices: peers/outputs.ts). */
  async cached(): Promise<{ path: string; runs: RunRecord[] }[]> {
    const dir = join(this.o.stateDir, 'outputs');
    // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json'));
    const out: { path: string; runs: RunRecord[] }[] = [];
    for (const name of names) {
      try {
        const file = join(dir, name);
        const { mtimeMs, size } = await stat(file);
        let c = this.parsed.get(name);
        if (!c || c.mtimeMs !== mtimeMs || c.size !== size) {
          const v = JSON.parse(await readFile(file, 'utf8')) as { path?: unknown; runs?: unknown };
          if (typeof v.path !== 'string' || !Array.isArray(v.runs)) continue;
          c = { mtimeMs, size, path: v.path, runs: v.runs as RunRecord[] };
          this.parsed.set(name, c);
        }
        out.push({ path: c.path, runs: c.runs });
        // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
      } catch { /* being written, or not one */ }
    }
    for (const name of this.parsed.keys()) if (!names.includes(name)) this.parsed.delete(name);
    return out;
  }

  private readonly runListeners = new Set<(run: RunRecord) => void>();

  /** Hear of every change to a run (queued, running, finished, cancelled), as people with its document open do. */
  onRun(fn: (run: RunRecord) => void): () => void {
    this.runListeners.add(fn);
    return () => this.runListeners.delete(fn);
  }

  /** Tell people with the document open how a run stands, and whoever listens (peers/outputs.ts: the other devices). */
  private tellRun(path: string, record: RunRecord): void {
    this.o.broadcast(path, runsMessage(path, { type: 'run', run: record }));
    for (const fn of this.runListeners) {
      try {
        fn(record);
      } catch (e) {
        this.o.log(`telling of a run failed: ${(e as Error).message}`);
      }
    }
  }

  private readonly cacheListeners = new Set<(path: string) => void>();

  /** Hear of every change to the cached runs, by document. */
  onCacheChanged(fn: (path: string) => void): () => void {
    this.cacheListeners.add(fn);
    return () => this.cacheListeners.delete(fn);
  }

  private readonly cacheChanges = new Map<string, Promise<unknown>>();

  /**
   * Change a document's cached runs. One change at a time per document (a run
   * finishing and a clear would otherwise each write over the other), each
   * written whole, so a reader never finds half a file and loses every output.
   */
  private changeCache(path: string, change: (runs: RunRecord[]) => RunRecord[]): Promise<void> {
    const next = (this.cacheChanges.get(path) ?? Promise.resolve()).then(async () => {
      const before = await this.outputs(path);
      const runs = change(before);
      if (runs.length === before.length && runs.every((r, i) => r === before[i])) return;
      const file = this.cacheFile(path);
      // Read again next time, whatever its time and size say (a filesystem's times may be coarse).
      this.parsed.delete(basename(file));
      if (!runs.length) await rm(file, { force: true });
      else {
        await mkdir(dirname(file), { recursive: true });
        await writeAtomic(file, JSON.stringify({ path, runs }));
      }
      for (const fn of this.cacheListeners) fn(path);
    });
    const settled = next.catch(() => undefined);
    this.cacheChanges.set(path, settled);
    void settled.then(() => {
      if (this.cacheChanges.get(path) === settled) this.cacheChanges.delete(path);
    });
    return next;
  }

  private sessionsOf(path: string): Session[] {
    return [...this.sessions.values()].filter((s) => s.path === path);
  }

  session(path: string): RunSessionInfo {
    return this.sessionsOf(path)[0]?.info ?? NO_SESSION(path);
  }

  /** Whether any run, of any document, is under way or waiting its turn here (0710: a server device runs on for it). */
  busy(): boolean {
    return this.active.size > 0 || [...this.queues.values()].some((q) => q.length > 0);
  }

  /** Runs for a document that have not finished, in order. */
  pending(path: string): RunRecord[] {
    const active = this.active.get(path);
    return [...(active ? [active.record] : []), ...(this.queues.get(path) ?? []).map((j) => j.record)];
  }

  /** Queue code from a chunk of the document at `path`. */
  run(path: string, req: { engine: Engine; code: string; header: string; chunk: ChunkRef; by: PresenceUser; id?: string }): RunRecord {
    // An id the asking device gave it (0368: a run that waited there, shown under it), where none here has it.
    const given = req.id && RUN_ID.test(req.id) && !this.pending(path).some((r) => r.id === req.id) ? req.id : null;
    const record: RunRecord = {
      id: given ?? newRunId(),
      path, chunk: req.chunk, engine: req.engine.id, state: 'queued', outputs: [],
      by: { name: req.by.name, color: req.by.color },
      queuedAt: new Date().toISOString(), finishedAt: null, ms: null,
    };
    const job: Job = { record, engine: req.engine, code: req.code, header: req.header, cancel: () => undefined, cancelled: null!, interrupted: false, reached: false };
    job.cancelled = new Promise<typeof CANCELLED>((resolve) => (job.cancel = () => {
      job.interrupted = true;
      resolve(CANCELLED);
    }));
    const queue = this.queues.get(path) ?? [];
    queue.push(job);
    this.queues.set(path, queue);
    this.tellRun(path, record);
    void this.pump(path);
    return record;
  }

  /** Tell everyone how a live session is doing; nothing once it has been dropped. */
  private setInfo(s: Session, state: 'starting' | 'ready' | 'busy', message: string | null = s.info.message): void {
    if (this.sessions.get(s.key) !== s) return;
    s.info = { path: s.path, engine: s.engine.id, environment: s.environment.id, state, message, id: s.id, steps: [...s.history] };
    this.o.broadcast(s.path, runsMessage(s.path, { type: 'run-session', session: s.info }));
  }

  /** Drop a session that is still the document's, telling everyone why. Its process is stopped by whoever drops it, if it is not already gone. */
  private forget(s: Session, state: 'stopped' | 'failed', why: string | null): boolean {
    if (this.sessions.get(s.key) !== s) return false;
    this.sessions.delete(s.key);
    this.drop(s);
    s.info = { path: s.path, engine: s.engine.id, environment: s.environment.id, state, message: why, id: null, steps: [] };
    this.o.broadcast(s.path, runsMessage(s.path, { type: 'run-session', session: s.info }));
    return true;
  }

  /** No longer the document's session, nor to be opened: a run waiting on its engine is told (settled()). */
  private drop(s: Session): void {
    if (s.dropped) return;
    s.dropped = true;
    for (const fn of s.whenGone) fn();
    s.whenGone.clear();
  }

  /**
   * A run's result as its engine gives it; or, if its session has been stopped or has ended and the engine has still
   * not said how the run ended a while later, an error saying so. The contract asks an engine to settle a run as its
   * session stops (run-kit's EngineSession.run); one that does not leaves no document's runs waiting for ever (0136).
   */
  private settled(s: Session, run: Promise<RunResult>): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      let timer: NodeJS.Timeout | undefined;
      const gone = () => {
        timer = setTimeout(() => reject(new Error('Its session stopped, and the engine never said how this run ended.')), this.o.settleMs ?? SETTLE_MS);
        timer.unref();
      };
      const over = () => {
        clearTimeout(timer);
        s.whenGone.delete(gone);
      };
      if (s.dropped) gone();
      else s.whenGone.add(gone);
      run.then((r) => (over(), resolve(r)), (e: unknown) => (over(), reject(e)));
    });
  }

  /** Stop a session's process, even one still opening (it then never starts). */
  private stopSession(s: Session): Promise<void> {
    this.drop(s);
    return s.session ? s.session.stop().catch((e: Error) => this.o.log(`could not stop ${s.engine.id} (${s.path}): ${e.message}`)) : Promise.resolve();
  }

  /** Counts the runs, to tell which session was used longest ago. */
  private uses = 0;

  /**
   * Room for one more session (0136): each is a process with the memory the
   * policy allows it, and a session lives until it has been idle a good while,
   * so without an end to them, opening document after document fills the
   * computer. Past the most this host runs at once, the session unused longest
   * whose document runs nothing now is stopped; if every one is busy, the run
   * that asked is refused, saying so.
   */
  private makeRoom(path: string): void {
    const most = this.o.options?.maxSessions ?? DEFAULT_MAX_SESSIONS;
    while (this.sessions.size >= most) {
      const idle = [...this.sessions.values()]
        .filter((s) => s.path !== path && !this.active.has(s.path) && !this.queues.get(s.path)?.length)
        .sort((a, b) => a.usedAt - b.usedAt)[0];
      if (!idle) throw new Error(`This host runs code for ${most} documents at once, and all are busy now. Run this again when one of them has finished.`);
      this.forget(idle, 'stopped', `Stopped to make room: this host runs code for ${most} documents at once, and another needed it. The next run starts afresh.`);
      void this.stopSession(idle).then(() => this.o.log(`stopped the ${idle.engine.id} session for ${idle.path} to make room for ${path}`));
    }
  }

  /** The document's session for an engine, opening it if needed. */
  private sessionFor(path: string, engine: Engine): Session {
    const key = `${path}\0${engine.id}`;
    const existing = this.sessions.get(key);
    if (existing) return existing;
    this.makeRoom(path);
    const s: Session = {
      key, path, id: randomBytes(6).toString('hex'), engine, environment: this.env!,
      session: null, opened: null!, dropped: false, whenGone: new Set(), hide: null, hideStamps: null, processes: [], lastRun: null, usedAt: ++this.uses, ready: false, history: [], info: NO_SESSION(path),
    };
    this.sessions.set(key, s);
    this.setInfo(s, 'starting', null);
    s.opened = this.open(s);
    s.opened.catch((e: Error) => this.forget(s, 'failed', e.message));
    return s;
  }

  /**
   * What code run for a document must not see now (0066), as an environment is
   * to hide it (hiddenOnDisk). Asked as each session opens and before each run:
   * spaces and their readers change while a session lives.
   */
  private async hiddenNow(path: string): Promise<string[]> {
    const hide = (await this.o.hidden?.(path)) ?? [];
    return hide.length ? hiddenOnDisk(this.o.root, hide) : [];
  }

  private async open(s: Session): Promise<EngineSession> {
    const { engine, path } = s;
    await this.available();
    const config = await this.config();
    // A fresh clone, or another machine: install what the workspace's manifest lists.
    if (engine.packages && this.o.options?.allowInstalls) {
      const pkgs = engine.packages;
      const restored = await this.queueInstall(async () => {
        const pctx = await this.packageContext(engine, null);
        return pkgs.restore({ ...pctx, status: (m) => this.setInfo(s, 'starting', m) });
      }).catch((e: Error) => ({ ok: false, message: e.message, log: '', restart: false }));
      if (restored && !restored.ok) this.o.log(`${engine.id} (${path}): restoring packages failed: ${restored.message}\n${restored.log}`);
    }
    // Restarted (or the host closed) while the packages were restored: open nothing.
    if (s.dropped) throw new Error('The session was stopped before it started.');
    const byNow = () => this.active.get(path)?.record.by ? { ...this.active.get(path)!.record.by, email: '' } : null;
    // Scratch of its own, emptied: what an earlier session left (all it was allowed to write, say) is not this one's.
    // Another folder if that one cannot be emptied (0136): what code left never stops the document's next session.
    const scratch = await emptiedDir(join(this.o.stateDir, 'run', 'scratch', `${hashing('sha1').update(path).digest('hex').slice(0, 12)}-${engine.id}`));
    if (s.dropped) throw new Error('The session was stopped before it started.');
    // What code run for this document may read: not files some of its readers may not (0066).
    const ctx = this.context(engine, config);
    const hide = await this.hiddenNow(path);
    s.hide = hide;
    s.hideStamps = await hideStamps(this.o.root, hide);
    // Restarted, left idle or closed while that was asked (0136): opened now, its process would be nobody's to stop.
    if (s.dropped) throw new Error('The session was stopped before it started.');
    // Its processes kept as the environment starts them, to be shown the workspace afresh before each run (0137).
    const environment = ctx.environment;
    const watched: Environment = Object.assign(Object.create(environment) as Environment, {
      start: async (req: Parameters<Environment['start']>[0], options: unknown) => {
        const proc = await environment.start(req, options);
        if (req.policy.workspace !== 'none') {
          s.processes.push(proc);
          void proc.exited.then(() => {
            const i = s.processes.indexOf(proc);
            if (i >= 0) s.processes.splice(i, 1);
          });
        }
        return proc;
      },
    });
    const session = engine.open({
      ...ctx,
      environment: watched,
      policy: { ...ctx.policy, hide: [...ctx.policy.hide, ...hide] },
      scratch,
      install: (refs) => this.installPackages(engine.id, refs, byNow()),
      remove: (names) => this.removePackages(engine.id, names, byNow()),
      usedFromEnvironment: (used) => {
        const fresh = used.filter((p) => !this.recorded.has(`${engine.id}:${p.name}@${p.version}`));
        if (!fresh.length || !engine.packages) return;
        for (const p of fresh) this.recorded.add(`${engine.id}:${p.name}@${p.version}`);
        // A process can name packages without end: the oldest are forgotten (and, named again, asked again: recording twice changes nothing).
        for (const key of this.recorded) {
          if (this.recorded.size <= MAX_RECORDED) break;
          this.recorded.delete(key);
        }
        const by = byNow();
        void this.queueInstall(async () => engine.packages!.recordUsed(await this.packageContext(engine, by), fresh))
          .catch((e: Error) => this.o.log(`could not record packages: ${e.message}`));
      },
      log: (m) => this.o.log(`${engine.id} (${path}): ${m}`),
      status: (m) => this.setInfo(s, s.ready ? (s.info.state as 'ready' | 'busy') : 'starting', m),
    });
    s.session = session;
    void session.ended.then((why) => this.forget(s, s.ready ? 'stopped' : 'failed', why));
    return session;
  }

  /** `p`, unless the job is interrupted first. */
  private async unlessCancelled<T>(job: Job, p: Promise<T>): Promise<T> {
    const r = await Promise.race([p, job.cancelled]);
    if (r === CANCELLED) throw CANCELLED;
    return r as T;
  }

  private async pump(path: string): Promise<void> {
    if (this.active.has(path) || this.closed) return;
    const job = this.queues.get(path)?.shift();
    if (!job) {
      this.scheduleIdle(path);
      return;
    }
    clearTimeout(this.idle.get(path));
    this.active.set(path, job);
    const { record } = job;
    record.state = 'running';
    this.tellRun(path, record);
    const started = Date.now();
    try {
      await this.execute(path, job);
    } catch (e) {
      // Interrupted before the session could run it: it never ran, as if it had still been queued.
      if (e === CANCELLED) record.state = 'cancelled';
      else {
        record.state = 'failed';
        record.outputs.push({ type: 'error', text: (e as Error).message });
      }
    }
    record.ms = Date.now() - started;
    record.finishedAt = new Date().toISOString();
    this.active.delete(path);
    this.tellRun(path, record);
    // Only a run its session was given made the chunk's output (0136). One that never got that far (its session could
    // not start: an image that would not build, say; or this host had no room for it) ran nothing: the chunk keeps
    // what it last made, here and on the other devices, and the runs queued behind it for that engine fail with it,
    // rather than each starting the session again (Run all on fifty chunks: fifty builds).
    if (job.reached) await this.remember(record).catch((e) => this.o.log(`could not cache outputs: ${e}`));
    else if (record.state === 'failed') this.failQueued(path, job.engine, record.outputs);
    void this.pump(path);
  }

  /** Fail a document's runs waiting for an engine, with what the run before them failed with: they would fail so too. */
  private failQueued(path: string, engine: Engine, outputs: ChunkOutput[]): void {
    const queue = this.queues.get(path);
    if (!queue) return;
    const now = new Date().toISOString();
    for (const job of queue.filter((j) => j.engine === engine)) {
      queue.splice(queue.indexOf(job), 1);
      Object.assign(job.record, { state: 'failed', outputs: outputs.map((o) => ({ ...o })), finishedAt: now, ms: 0 });
      this.tellRun(path, job.record);
    }
  }

  private async execute(path: string, job: Job): Promise<void> {
    const { record } = job;
    let s = this.sessionFor(path, job.engine);
    // A session opened for an earlier run was shown the workspace as it might be read then. If what
    // this document's code may not see has changed since (a file put in a space fewer people read,
    // a reader added to the document), it is no session for this run: a fresh one, and the run says so (0136).
    let afresh: string | null = null;
    if (s.hide) {
      const hide = await this.unlessCancelled(job, this.hiddenNow(path));
      const changed = hide.length !== s.hide.length || hide.some((p, i) => p !== s.hide![i]);
      // Where the environment shows the session each folder holding a hidden file as a folder of its own, made again
      // before each run (0137), a hidden file replaced on disk is still not in it: only a hidden folder's matters.
      const shownAfresh = s.processes.length > 0 && s.processes.every((p) => p.refresh);
      // Or something it hides was replaced on disk since it opened (0137): what hid the old one does not cover the new.
      const replaced = !changed && s.hideStamps !== null && replacedSince(s.hideStamps, await this.unlessCancelled(job, hideStamps(this.o.root, hide)), shownAfresh);
      // Shown the workspace as it is now; a folder added or taken away beside a hidden file only a new session shows.
      const unshown = !changed && !replaced && !(await this.unlessCancelled(job, refreshed(s.processes)));
      if (this.sessions.get(s.key) === s && (changed || replaced || unshown)) {
        const why = changed
          ? ['Stopped: which files this document’s code may read has changed.', 'what it may not see has changed', 'which files this document’s code may read has changed']
          : replaced
            ? ['Stopped: a file this document’s code may not read was saved, so its session starts afresh.', 'a file it may not see was replaced', 'a file this document’s code may not read was saved']
            : ['Stopped: a folder was added or taken away beside a file this document’s code may not read, so its session starts afresh.', 'a folder beside a file it may not see was added or taken away', 'a folder was added or taken away beside a file this document’s code may not read'];
        this.forget(s, 'stopped', why[0]!);
        await this.stopSession(s);
        this.o.log(`stopped the ${s.engine.id} session for ${path}: ${why[1]}`);
        afresh = why[2]!;
      }
      s = this.sessionFor(path, job.engine);
    }
    // A file its code looked up, replaced on the disk since, is not found for a moment (Podman's machine on a Mac
    // keeps a name it looked up 5 s, and the file under the name is another now: `namesKeptMs`): this run waits that
    // out, where one was heard after the last run ended. Not what was heard as it ran, nor just after, which is mostly
    // what its own code wrote (written in its session, so known there); nor the document itself (its code comes to
    // the session as it is, not from the disk); nor in a session new for this run.
    const cache = s.environment.namesKeptMs ?? 0;
    const last = afresh ? null : s.lastRun;
    if (cache > 0 && last && Date.now() < last.ended + cache && this.o.changedSince?.(last.ended + OWN_WRITES_HEARD_MS, path)) {
      const ms = last.ended + cache - Date.now();
      this.o.log(`${path}: waiting ${ms} ms for files saved since the last run to reach its session`);
      await this.unlessCancelled(job, new Promise((r) => setTimeout(r, ms)));
    }
    s.usedAt = ++this.uses;
    const session = await this.unlessCancelled(job, s.opened);
    const version = await this.unlessCancelled(job, session.ready);
    if (!s.ready) {
      s.ready = true;
      this.setInfo(s, 'ready', version);
    }
    record.basis = { session: s.id, steps: [...s.history] };
    // What its code can read, as it starts: kept with its outputs, so they can be made again from it.
    const made = await this.unlessCancelled(job, Promise.resolve(this.o.madeFrom?.(path).catch((e: Error) => {
      this.o.log(`could not say what ${path} was run from: ${e.message}`);
      return undefined;
    })));
    if (made) record.madeFrom = made;
    // Interrupted as it was about to start (0136): it never starts. Given to the session now, it would run whole, the
    // interrupt having gone to an engine with nothing to stop.
    if (job.interrupted) throw CANCELLED;
    const longest = await this.unlessCancelled(job, this.longestRun());
    if (job.interrupted) throw CANCELLED;
    this.setInfo(s, 'busy');
    job.reached = true;
    // Past its longest time (0137): interrupted; and where that does not end it (code that does not listen), its
    // session stopped, the run said to have been, and the next run starting afresh.
    let overran = false;
    let grace: NodeJS.Timeout | undefined;
    const limit = longest ? setTimeout(() => {
      overran = true;
      this.o.log(`a run of ${path} went past ${minutes(longest)}: interrupted`);
      session.interrupt();
      grace = setTimeout(() => {
        if (this.sessions.get(s.key) !== s) return;
        this.forget(s, 'stopped', `Stopped: a run went past ${minutes(longest)}, the longest a run may take here.`);
        void this.stopSession(s);
      }, this.o.overrunGraceMs ?? OVERRUN_GRACE_MS);
      grace.unref();
    }, longest) : undefined;
    limit?.unref();
    try {
      const result = await this.settled(s, session.run({ id: record.id, code: job.code, header: job.header, dir: dirname(resolve(this.o.root, path)) })).catch((e: unknown) => {
        if (overran) return { outputs: [], interrupted: true } as RunResult;
        throw e;
      });
      record.outputs = tidy(result.outputs);
      if (overran) record.outputs.push({ type: 'error', text: `Stopped after ${minutes(longest)}, the longest a run may take here.` });
      if (afresh) record.outputs.unshift({ type: 'note', text: `Started afresh for this run: ${afresh}. Nothing run before it is defined now.` });
      record.state = overran ? 'failed' : result.interrupted ? 'interrupted' : record.outputs.some((o) => o.type === 'error') ? 'failed' : 'done';
      if (result.interrupted && !overran) record.outputs.push({ type: 'note', text: 'Interrupted.' });
    } finally {
      clearTimeout(limit);
      clearTimeout(grace);
      s.lastRun = { ended: Date.now() };
      const { label, index, codeHash, partial } = record.chunk;
      addStep(s.history, { label, index, codeHash, complete: !partial && record.state === 'done' }, !!partial);
      this.setInfo(s, 'ready');
    }
  }

  /**
   * Keep the latest run of each chunk: the same label, or without labels the
   * same position. By its code only where neither says (one has a label, the
   * other none: a chunk given a label where it stands, or one that lost it),
   * and then only at the same position: two chunks that read the same are two
   * chunks, each with its output (0136).
   */
  private async remember(record: RunRecord): Promise<void> {
    if (record.state === 'cancelled') return;
    const c = record.chunk;
    const same = (r: RunRecord) =>
      c.label !== null && r.chunk.label !== null ? r.chunk.label === c.label
        : r.chunk.index === c.index && (c.label === r.chunk.label || r.chunk.codeHash === c.codeHash);
    await this.changeCache(record.path, (runs) => [...runs.filter((r) => !same(r)), record]);
  }

  /** Forget one chunk's output, or all of a document's. Returns the runs forgotten, by id. */
  async clear(path: string, chunk?: ChunkRef): Promise<string[]> {
    const gone = (r: RunRecord) => !chunk || (r.chunk.index === chunk.index && r.chunk.label === chunk.label && r.chunk.codeHash === chunk.codeHash);
    const ids: string[] = [];
    await this.changeCache(path, (runs) => runs.filter((r) => {
      if (!gone(r)) return true;
      ids.push(r.id);
      return false;
    }));
    return ids;
  }

  /** Forget these runs, wherever they are cached (another device's person cleared them). */
  async forgetRuns(ids: Set<string>): Promise<{ path: string; ids: string[] }[]> {
    const out: { path: string; ids: string[] }[] = [];
    for (const { path, runs } of await this.cached()) {
      if (!runs.some((r) => ids.has(r.id))) continue;
      const gone: string[] = [];
      await this.changeCache(path, (now) => now.filter((r) => {
        if (!ids.has(r.id)) return true;
        gone.push(r.id);
        return false;
      }));
      if (gone.length) out.push({ path, ids: gone });
    }
    return out;
  }

  /** Stop what is running for a document, and drop what is queued. */
  interrupt(path: string): void {
    // Said, so that a Stop that did not take can be told apart in a log: one before the run reached its session, one
    // its session had (run.spec's Stop once left a run going on CI, with nothing here to say which).
    const active = this.active.get(path);
    const queued = this.queues.get(path)?.length ?? 0;
    this.o.log(`${path}: stop asked: ${active ? (active.reached ? 'a run its session has' : 'a run not yet at its session') : 'nothing running'}${queued ? `, ${queued} queued dropped` : ''}`);
    for (const job of this.queues.get(path)?.splice(0) ?? []) {
      job.record.state = 'cancelled';
      job.record.finishedAt = new Date().toISOString();
      this.tellRun(path, job.record);
    }
    this.active.get(path)?.cancel();
    for (const s of this.sessionsOf(path)) s.session?.interrupt();
  }

  /** Fresh sessions for a document: everything defined so far is gone. */
  async restart(path: string): Promise<void> {
    this.interrupt(path);
    const sessions = this.sessionsOf(path);
    for (const s of sessions) this.sessions.delete(s.key);
    await Promise.all(sessions.map((s) => this.stopSession(s)));
    this.o.broadcast(path, runsMessage(path, { type: 'run-session', session: NO_SESSION(path, 'Restarted.') }));
  }

  /** A document's sessions have been idle for idleMs: stop them to give the memory back. */
  private scheduleIdle(path: string): void {
    clearTimeout(this.idle.get(path));
    this.idle.set(path, setTimeout(() => {
      this.idle.delete(path);
      if (this.active.has(path) || this.queues.get(path)?.length) return;
      for (const s of this.sessionsOf(path)) {
        // Its history goes with it: everyone must see that nothing has run now (decision 0024).
        this.forget(s, 'stopped', 'Stopped after a while without runs. The next run starts afresh.');
        void this.stopSession(s).then(() => this.o.log(`stopped idle ${s.engine.id} session for ${path}`));
      }
    }, this.o.idleMs ?? 60 * 60 * 1000).unref());
  }

  async close(): Promise<void> {
    this.closed = true;
    // What is being started for this host (an image being built, an installer) is not wanted now (0136).
    this.closing.abort();
    this.unsubscribeTools();
    for (const t of this.idle.values()) clearTimeout(t);
    this.idle.clear();
    for (const path of new Set([...this.queues.keys(), ...this.active.keys()])) this.interrupt(path);
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(sessions.map((s) => this.stopSession(s)));
  }
}

/** How long after a run ends what its code wrote may still be heard by the host's watcher. */
const OWN_WRITES_HEARD_MS = 500;

/**
 * Which file or folder on disk each hidden path is now (whether a folder, its device and inode), to compare (0137): a
 * path replaced (a new file renamed over it, a folder moved away and made again) is another, and what was put over the
 * old one in a session no longer covers it. One gone is said as gone.
 */
async function hideStamps(root: string, hide: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const rel of hide) {
    // eslint-disable-next-line kuraa/read-not-absent -- taken as replaced: only a new session
    const st = await lstat(join(root, rel)).catch(() => null);
    out.push(st ? `${st.isDirectory() ? 'd' : 'f'}:${st.dev}:${st.ino}` : '-');
  }
  return out;
}

/**
 * Whether a hidden path is another on disk than it was (hideStamps, for the same paths). A file's change is passed
 * over where the session's folders holding hidden files are made afresh before each run (`filesShownAfresh`): a file
 * replaced is left out of them as the one before was. A folder's never is: an empty one lies over the old.
 */
export function replacedSince(before: string[], now: string[], filesShownAfresh: boolean): boolean {
  if (before.length !== now.length) return true;
  return before.some((b, i) => b !== now[i] && !(filesShownAfresh && !b.startsWith('d') && !now[i]!.startsWith('d')));
}

/** Show each process the workspace as it is now (SandboxProcess.refresh); false where one can only be by a new one. */
async function refreshed(processes: SandboxProcess[]): Promise<boolean> {
  const all = await Promise.all(processes.map((p) => (p.refresh ? p.refresh().catch(() => false) : Promise.resolve(true))));
  return all.every(Boolean);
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

function refused(message: string): { ok: false; message: string; done: Promise<ToolResult> } {
  return { ok: false, message, done: Promise.resolve({ ok: false, message, log: '' }) };
}

/** Merge adjacent text, and cap its size and the number of outputs. */
function tidy(outputs: ChunkOutput[]): ChunkOutput[] {
  const out: ChunkOutput[] = [];
  for (const o of outputs) {
    const prev = out[out.length - 1];
    if (o.type === 'text' && prev?.type === 'text') prev.text += o.text;
    else out.push({ ...o });
  }
  for (const o of out) {
    if ('text' in o && o.text.length > MAX_TEXT) o.text = `${o.text.slice(0, MAX_TEXT)}\n… (${o.text.length - MAX_TEXT} more characters not shown)`;
  }
  if (out.length > MAX_OUTPUTS) out.splice(MAX_OUTPUTS, Infinity, { type: 'note', text: `${out.length - MAX_OUTPUTS} more outputs not shown.` });
  return out;
}
