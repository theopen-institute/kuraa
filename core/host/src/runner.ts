// Running code chunks, through what features contribute to the core's points for it (0427 §6).
//
// The runner knows no language and no place to run code: engines and
// environments come from features (see @kuraa-writer/run-kit and run-providers.ts). For
// each document and engine it opens a session in the environment, runs requests
// one at a time, broadcasts each run's progress and outputs to everyone with the
// document open, and caches the latest output of each chunk in
// .git/kuraa/work/outputs (never in the document).
//
// Runner is the face of its parts (0831 R10b), each a module of its own: where code runs and on what terms
// (run-environment.ts, which says who decides what), the tools (run-tools.ts), the engines' packages
// (run-packages.ts), each document's sessions and its runs in turn (run-sessions.ts), and the outputs cached
// (run-cache.ts).
import type { DocumentRenderer, Engine, PackageInfo, PackageResult, RenderContext, Renderer, RenderTools, Tool } from '@kuraa-writer/run-kit';
import type { ChunkRef, MadeFrom, RunRecord } from '@kuraa-writer/run-kit';
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import type { RunSessionInfo } from './run-messages.js';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { RunProviders } from './run-providers.js';
import type { OfferedFor } from './peers/index.js';
import { RunCache } from './run-cache.js';
import { RunEnvironment, type HostAllows, type RunDescription, type RunOptions } from './run-environment.js';
import type { ToolInfo, ToolResult, ToolStores } from './tools.js';
import { RunTools } from './run-tools.js';
import { RunPackages } from './run-packages.js';
import { RunSessions } from './run-sessions.js';

export class Runner {
  constructor(o: {
    root: string;
    stateDir: string;
    providers: RunProviders;
    options: RunOptions | undefined;
    broadcast: (path: string, message: RoomMessage) => void;
    /** To everyone with any document of the workspace open. */
    broadcastAll: (message: RoomMessage) => void;
    /** Commit workspace files an engine changed (its package manifest), crediting `by`: an engine's before kuraa.run.engines 1.2. */
    commit: (paths: string[], message: string, by: PresenceUser | null) => Promise<void>;
    /**
     * Write a workspace file and commit it, crediting `by`, in the host's turn (1000 R3): an engine's package manifest,
     * a tool's record of its parts. Nothing where it holds `text` already.
     */
    write: (path: string, text: string, message: string, by: PresenceUser | null) => Promise<void>;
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
    this.environment = new RunEnvironment(o);
    this.cache = new RunCache({ stateDir: o.stateDir });
    this.tools = new RunTools(this.environment, o);
    this.packages = new RunPackages(this.environment, o);
    this.sessions = new RunSessions(this.environment, this.packages, this.cache, o);
  }

  /** The latest output of each chunk (run-cache.ts). */
  private readonly cache: RunCache;

  /** The tools the features give, and what renders use of them (run-tools.ts). */
  private readonly tools: RunTools;

  /** An engine's packages, one change at a time (run-packages.ts). */
  private readonly packages: RunPackages;

  /** Where code runs, and on what terms (run-environment.ts). */
  private readonly environment: RunEnvironment;

  /** Each document's sessions, and its runs in turn (run-sessions.ts). */
  private readonly sessions: RunSessions;

  get enabled(): boolean {
    return this.environment.enabled;
  }

  /** The engines that are on, by id. */
  get turnedOn(): string[] {
    return [...this.environment.on];
  }

  /** Every engine, environment and renderer the features loaded give (RunEnvironment.catalog). */
  catalog(): ReturnType<RunEnvironment['catalog']> {
    return this.environment.catalog();
  }

  /** The engine that runs chunks of `name` (a chunk's engine, e.g. `r`). */
  engineFor(name: string): Engine | undefined {
    return this.environment.engineFor(name);
  }

  /** Be told when where code runs becomes available or no longer is (0368). Returns how to stop. */
  onAvailability(fn: () => void): () => void {
    return this.environment.onAvailability(fn);
  }

  /** The renderers that need no environment (0107), every one loaded. */
  get standaloneRenderers(): Renderer[] {
    return this.environment.standaloneRenderers;
  }

  /** The engines that are on and render documents (where code runs), with what they render. */
  get engineRenderers(): { engine: Engine; renderer: DocumentRenderer }[] {
    return this.environment.engineRenderers;
  }

  describe(): Promise<RunDescription> {
    return this.environment.describe();
  }

  /** The engine that renders a file, by its extension (renders.ts), if one that is on does. */
  rendererFor(path: string): { engine: Engine; renderer: DocumentRenderer } | null {
    return this.environment.rendererFor(path);
  }

  /** Whether documents are rendered where code runs even where a renderer with no environment would render them (0107). */
  get renderWhereCodeRuns(): boolean {
    return this.environment.renderWhereCodeRuns;
  }

  /** Whom this host renders for without running code, besides its own people (0368, step 4). */
  get renderFor(): OfferedFor {
    return this.environment.renderFor;
  }

  /** Whom this host runs code for besides its own people (0368). */
  get runFor(): OfferedFor {
    return this.environment.runFor;
  }

  /** The longest a run may take here, in ms; 0: none (0137). */
  get maxRunMs(): number {
    return this.environment.maxRunMs;
  }

  /** The most sessions at once on this host (0136); as many renders where code runs (renders.ts). */
  get maxSessions(): number {
    return this.environment.maxSessions;
  }

  /** The longest a render may take, in ms. */
  get renderTimeLimitMs(): number {
    return this.environment.renderTimeLimitMs;
  }

  /** A renderer that converts files of a kind (an extension, '.docx') into Markdown (0116), if one is loaded. */
  converterFor(ext: string): Renderer | null {
    return this.environment.converterFor(ext);
  }

  /** A renderer that needs no environment (0107) for a file, by its extension or by what it reads (RunEnvironment.standaloneFor). */
  standaloneFor(path: string, type?: DocumentType): Renderer | null {
    return this.environment.standaloneFor(path, type);
  }

  /** What a render works with (RunEnvironment.renderContext). Throws, saying why, if the environment is not there. */
  renderContext(engine: Engine, scratch: string, signal: AbortSignal, status: (m: string) => void, tools?: RenderTools, path?: string): Promise<RenderContext> {
    return this.environment.renderContext(engine, scratch, signal, status, tools, path);
  }

  /** Whether people here may download tools and add to them (and install packages). */
  get allowInstalls(): boolean {
    return this.environment.allowInstalls;
  }

  /** What this host lets code do (0201): its operator's, shown to everyone using it. */
  get allows(): HostAllows {
    return this.environment.allows;
  }

  // -------------------------------------------------------------------------
  // Tools (decision 0045; run-tools.ts)

  tool(id: string): Tool | undefined {
    return this.tools.tool(id);
  }

  /** Whether there is a tool by this id. (What components fetch when first needed is the downloads service's: downloads.ts, 0625.) */
  hasTool(id: string): boolean {
    return this.tools.hasTool(id);
  }

  /** Every tool the features give, how each stands on this computer, and whose it is. */
  listTools(): Promise<{ allowInstalls: boolean; arch: string | null; tools: ToolInfo[] }> {
    return this.tools.listTools();
  }

  /** Start downloading a tool (or join its download). Resolves once it has started; `done` when it has finished. */
  downloadTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    return this.tools.downloadTool(id);
  }

  removeTool(id: string): Promise<{ ok: boolean; message: string; done: Promise<ToolResult> }> {
    return this.tools.removeTool(id);
  }

  /** Add parts to a tool (LaTeX packages), and record them in the workspace, crediting `by`. */
  addToolParts(id: string, names: string[], by: PresenceUser | null, status?: (m: string) => void): Promise<ToolResult & { added: string[] }> {
    return this.tools.addToolParts(id, names, by, status);
  }

  /** The tools one render may use (RunTools.renderTools), for whoever asked for it. */
  renderTools(by: PresenceUser | null, status: (m: string) => void): ReturnType<RunTools['renderTools']> {
    return this.tools.renderTools(by, status);
  }

  /** What to offer people for a tool a render needs: its name and size, if they may download it here. */
  toolOffer(id: string): { tool: string; label: string; downloadBytes: number } | null {
    return this.tools.toolOffer(id);
  }

  listPackages(engineId: string): Promise<PackageInfo[]> {
    return this.packages.listPackages(engineId);
  }

  installPackages(engineId: string, refs: string[], by: PresenceUser | null): Promise<PackageResult> {
    return this.packages.installPackages(engineId, refs, by);
  }

  removePackages(engineId: string, names: string[], by: PresenceUser | null): Promise<PackageResult> {
    return this.packages.removePackages(engineId, names, by);
  }

  /** The latest run of each chunk, as cached. */
  outputs(path: string): Promise<RunRecord[]> {
    return this.cache.outputs(path);
  }

  /** Every document's cached runs (for sharing them with the workspace's other devices: peers/outputs.ts). */
  cached(): Promise<{ path: string; runs: RunRecord[] }[]> {
    return this.cache.cached();
  }

  /** Hear of every change to the cached runs, by document. */
  onCacheChanged(fn: (path: string) => void): () => void {
    return this.cache.onCacheChanged(fn);
  }

  /** Forget one chunk's output, or all of a document's. Returns the runs forgotten, by id. */
  clear(path: string, chunk?: ChunkRef): Promise<string[]> {
    return this.cache.clear(path, chunk);
  }

  /** Forget these runs, wherever they are cached (another device's person cleared them). */
  forgetRuns(ids: Set<string>): Promise<{ path: string; ids: string[] }[]> {
    return this.cache.forgetRuns(ids);
  }

  /** Hear of every change to a run (queued, running, finished, cancelled), as people with its document open do. */
  onRun(fn: (run: RunRecord) => void): () => void {
    return this.sessions.onRun(fn);
  }

  /** How a document's session stands. */
  session(path: string): RunSessionInfo {
    return this.sessions.session(path);
  }

  /** Whether any run, of any document, is under way or waiting its turn here (0710: a server device runs on for it). */
  busy(): boolean {
    return this.sessions.busy();
  }

  /** Runs for a document that have not finished, in order. */
  pending(path: string): RunRecord[] {
    return this.sessions.pending(path);
  }

  /** Queue code from a chunk of the document at `path`. */
  run(path: string, req: { engine: Engine; code: string; header: string; chunk: ChunkRef; by: PresenceUser; askedFrom?: string; id?: string }): RunRecord {
    return this.sessions.run(path, req);
  }

  /** Stop what is running for a document, and drop what is queued. */
  interrupt(path: string): void {
    this.sessions.interrupt(path);
  }

  /** Stop one run of a document's, by its id, and forget what it made: the device it was run for no longer wants it (1000 A11). */
  dropRun(path: string, id: string): void {
    this.sessions.dropRun(path, id);
  }

  /** Fresh sessions for a document: everything defined so far is gone. */
  restart(path: string): Promise<void> {
    return this.sessions.restart(path);
  }

  async close(): Promise<void> {
    this.sessions.closing();
    // What is being started for this host (an image being built, an installer) is not wanted now (0136).
    this.environment.close();
    this.tools.close();
    await this.sessions.close();
  }
}
