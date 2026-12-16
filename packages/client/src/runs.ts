// A document's runner, the core's (0423 §4: `kuraa.code` 1.1, made with its room in rooms.ts): the runs the host
// reports for a document, and which run belongs to which of the chunks its editor finds (chunks.ts, the editor's half;
// how they are drawn is a component's: 0322).
//
// Chunks have no ids in the file, so runs are matched to chunks in passes: by
// label, then by code, then by position among unlabelled chunks. A run claimed
// in an earlier pass is not offered to later ones, so a chunk inserted above
// another does not take over its output.
//
// What the host's run broker says of a document's runs comes in its room, on the session's generic channel under the
// runs service's name (RUNS_WORD, 0627: the host's run-messages.ts), read here as RunsMessage.
import { hashText } from '@kuraa-writer/kernel';
import type { ChunkRef, RunRecord, RunStep } from '@kuraa-writer/run-kit';
import type { HostApi, RunInfo, RunSessionInfo } from './api.js';
import type { CodeChunkFound, CodeChunkState, DocumentRunner } from '@kuraa-writer/page-kit';
import { chunkDrawer, onChunkDrawers } from './code.js';
import { S } from './strings.js';
import { after, chainKey, FRESH, startFrom, upToDate, type SessionState } from './run-states.js';

/** The channel the host's run broker speaks on in rooms: the runs service's name (run-kit's RUNS_SERVICE). */
export const RUNS_WORD = 'kuraa.runs';

/** What the run broker says in a room (the host's run-messages.ts). */
export type RunsMessage =
  | { type: 'run'; run: RunRecord }
  /** These runs are gone: cleared here, or on another device of the workspace. */
  | { type: 'runs-removed'; path: string; ids: string[] }
  | { type: 'run-session'; session: RunSessionInfo }
  /** A workspace's packages changed (installed, removed, restored). */
  | { type: 'packages'; engine: string; message: string };

/** A chunk as the editor found it, with its code's hash, which runs name it by; and its key and the one above it (0842). */
export interface Chunk extends CodeChunkFound {
  codeHash: string;
  key?: string;
  from?: string;
}

/** A chunk found, its hash made (one that has one already kept as it is). */
const hashed = (c: CodeChunkFound): Chunk => ('codeHash' in c && typeof c.codeHash === 'string' ? (c as Chunk) : { ...c, codeHash: hashText(c.code) });

const FINISHED = new Set(['done', 'failed', 'interrupted']);
const PENDING = new Set(['queued', 'running']);

export interface ChunkState {
  /** The latest finished run, whose outputs are shown. */
  last: RunRecord | null;
  /** A run waiting or under way: here, or else on another device of the workspace (its `device` says which: 0062). */
  pending: RunRecord | null;
  /** The chunk's code has changed since `last` ran. */
  stale: boolean;
}

const EMPTY: ChunkState = { last: null, pending: null, stale: false };

const key = (c: Chunk) => ({ label: c.label, index: c.index, codeHash: c.codeHash, ...(c.key ? { key: c.key } : {}) });

export class ChunkRunner {
  private readonly runs = new Map<string, RunRecord>();
  private chunks: Chunk[] = [];
  private byPos = new Map<number, Chunk>();
  private states = new Map<number, ChunkState>();
  /** The steps a session of each engine has run or has queued; worked out once per change, not once per chunk. */
  private stepsCache = new Map<string, RunStep[]>();
  private readonly listeners = new Set<() => void>();
  session: RunSessionInfo;
  /** The latest news about packages (an install's progress or result), and a counter that changes with it. */
  packageNews: { engine: string; message: string; at: number } | null = null;
  /** Bumped on every change. */
  version = 0;

  constructor(
    private readonly api: HostApi,
    readonly path: string,
    private current: RunInfo,
    private readonly user: () => { name: string; email: string; color: string },
  ) {
    this.session = { path, engine: null, environment: null, state: 'none', message: null, id: null, steps: [] };
  }

  /** What the host runs, and where. */
  get info(): RunInfo {
    return this.current;
  }

  /**
   * What the host runs changed (learnt after the document opened, or where it
   * runs became available or not): its chunks shown as they now stand, without
   * opening the document again.
   */
  setInfo(info: RunInfo): void {
    this.current = info;
    this.emit();
  }

  /**
   * Whether chunks of `engine` are run at all (an engine handles them), available now or not: here, or by another
   * device that would run them for this one (0368).
   */
  canRun(engine: string): boolean {
    return this.engineId(engine) !== undefined;
  }

  /** Whether this device runs chunks of `engine` itself, where it runs code now (else they are sent: 0368). */
  private runsHere(engine: string): boolean {
    return !!this.info.environment?.available && this.info.engines.some((e) => e.handles.includes(engine.toLowerCase()));
  }

  /**
   * The device a chunk of `engine` is sent to (0368), where this device does not run it itself: the first online one
   * that would run it for this one; else the first that would once online (the run waits for it). Null: run here, or
   * by none.
   */
  runsOn(engine: string): { device: string; online: boolean } | null {
    if (this.runsHere(engine)) return null;
    const e = engine.toLowerCase();
    const them = this.info.runsFor?.filter((d) => d.engines.some((x) => x.handles.includes(e))) ?? [];
    const d = them.find((x) => x.online) ?? them[0];
    return d ? { device: d.device, online: d.online } : null;
  }

  /**
   * Why code cannot run now, though an engine would run it: where it runs here is not available (Podman missing or
   * stopped), in the environment's own words, and no other device would run it for this one, online or once online
   * (0368: a run waits for one that is not); with which device could. Null if it can.
   */
  get unavailable(): string | null {
    const env = this.info.environment;
    if (env?.available) return null;
    if (this.info.runsFor?.length) return null;
    if (!env) return null;
    return [env.message || S.code.cannotRun, this.info.elsewhere].filter(Boolean).join(' ');
  }

  /** The id of the engine that runs chunks of `engine` (a chunk's engine, e.g. `r`): this device's, or another's (0368). */
  private engineId(engine: string): string | undefined {
    const e = engine.toLowerCase();
    return (this.info.engines.find((x) => x.handles.includes(e)) ?? this.elsewhereEngines.find((x) => x.handles.includes(e)))?.id;
  }

  /** The engines other devices would run for this one (0368). */
  private get elsewhereEngines(): { id: string; label: string; handles: string[] }[] {
    return this.info.runsFor?.flatMap((d) => d.engines) ?? [];
  }

  /** The chunks above `c` that the same engine runs: those whose code its session shares. */
  private above(c: Chunk, engine: string): Chunk[] {
    return this.chunks.filter((a) => a.pos < c.pos && this.engineId(a.engine) === engine);
  }

  /** The engine's name for the session's engine, or for the document's chunks: 'R'. */
  get engineLabel(): string {
    const engines = [...this.info.engines, ...this.elsewhereEngines];
    const byId = engines.find((e) => e.id === this.session.engine);
    const used = engines.find((e) => this.chunks.some((c) => e.handles.includes(c.engine)));
    return (byId ?? used)?.label ?? S.code.engine;
  }

  get hasRunnableChunks(): boolean {
    return this.chunks.some((c) => this.canRun(c.engine));
  }

  /**
   * Whether this device runs or has queued anything for the document, or asked another device to (0368): those it can
   * stop. Another device's own runs are its own to stop.
   */
  get busy(): boolean {
    return [...this.runs.values()].some((r) => (!r.device || this.askedElsewhere.has(r.id)) && PENDING.has(r.state));
  }

  /** The runs this device asked another to run (0368), by id: stopped from here as its own are. */
  private readonly askedElsewhere = new Set<string>();

  /** Whether this device asked another to run this run (0368). */
  askedHere(id: string): boolean {
    return this.askedElsewhere.has(id);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.stepsCache.clear();
    this.keyChunks();
    this.assign();
    this.version++;
    for (const fn of this.listeners) fn();
  }

  async load(): Promise<void> {
    const r = await this.api.runs(this.path);
    for (const run of [...r.runs, ...r.pending]) if (!this.runs.has(run.id)) this.runs.set(run.id, run);
    // Those this device asked another to run (0368), asked before this page loaded: its to stop still.
    for (const id of r.asked ?? []) this.askedElsewhere.add(id);
    this.session = r.session;
    this.emit();
  }

  receive(m: RunsMessage): void {
    if (m.type === 'run' && m.run.path === this.path) {
      if (m.run.state === 'cancelled') this.runs.delete(m.run.id);
      else this.runs.set(m.run.id, m.run);
      this.emit();
    } else if (m.type === 'runs-removed' && m.path === this.path) {
      for (const id of m.ids) this.runs.delete(id);
      this.emit();
    } else if (m.type === 'packages') {
      this.packageNews = { engine: m.engine, message: m.message, at: Date.now() };
      this.emit();
    } else if (m.type === 'run-session' && m.session.path === this.path) {
      this.session = m.session;
      this.emit();
    }
  }

  setChunks(found: readonly CodeChunkFound[]): void {
    const chunks = found.map(hashed);
    this.chunks = chunks;
    this.byPos = new Map(chunks.map((c) => [c.pos, c]));
    this.emit();
  }

  chunkAt(pos: number): Chunk | undefined {
    return this.byPos.get(pos);
  }

  state(pos: number): ChunkState {
    return this.states.get(pos) ?? EMPTY;
  }

  private assign(): void {
    const claimed = new Set<string>();
    const mine = new Map<number, RunRecord[]>();
    const runs = [...this.runs.values()];
    const pass = (match: (c: Chunk, r: RunRecord) => boolean) => {
      for (const c of this.chunks) {
        for (const r of runs) {
          if (claimed.has(r.id) || !match(c, r)) continue;
          claimed.add(r.id);
          const list = mine.get(c.pos);
          if (list) list.push(r);
          else mine.set(c.pos, [r]);
        }
      }
    };
    pass((c, r) => c.label !== null && r.chunk.label === c.label);
    // By code: first the run made at the chunk's own place, so that of two chunks that read the same each has its own (0136).
    pass((c, r) => r.chunk.codeHash === c.codeHash && c.label === null && r.chunk.label === null && r.chunk.index === c.index);
    pass((c, r) => r.chunk.codeHash === c.codeHash && (c.label === null || r.chunk.label === null));
    pass((c, r) => c.label === null && r.chunk.label === null && r.chunk.index === c.index);
    this.states = new Map();
    for (const c of this.chunks) {
      const list = (mine.get(c.pos) ?? []).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
      const last = [...list].reverse().find((r) => FINISHED.has(r.state)) ?? null;
      const pending = [...list].reverse().find((r) => (!r.device || this.askedElsewhere.has(r.id)) && PENDING.has(r.state)) ?? [...list].reverse().find((r) => PENDING.has(r.state)) ?? null;
      this.states.set(c.pos, { last, pending, stale: !!last && !last.chunk.partial && last.chunk.codeHash !== c.codeHash });
    }
  }

  /** The engine whose session runs a chunk, or its language where none does: the chunks sharing a session share a chain. */
  private sessionOf(c: CodeChunkFound): string {
    return this.engineId(c.engine) ?? `?${c.engine.toLowerCase()}`;
  }

  /** Each chunk's key and the key above it (0842), from the top, a chain for each engine's session. */
  private keyChunks(): void {
    const last = new Map<string, string>();
    this.chunks = this.chunks.map((c) => {
      const engine = this.sessionOf(c);
      const from = last.get(engine) ?? FRESH;
      const key = chainKey(from, c.header, c.code);
      last.set(engine, key);
      return c.key === key && c.from === from ? c : { ...c, key, from };
    });
    this.byPos = new Map(this.chunks.map((c) => [c.pos, c]));
  }

  /** The key of a chunk and the one above it: as last worked out, or, for one just made, from the chunks above it. */
  private keyOf(c: Chunk): { key: string; from: string } {
    const known = this.byPos.get(c.pos);
    if (known?.key && known.from && known.code === c.code && known.header === c.header) return { key: known.key, from: known.from };
    const engine = this.sessionOf(c);
    const above = this.chunks.filter((a) => a.pos < c.pos && this.sessionOf(a) === engine).at(-1);
    const from = above?.key ?? FRESH;
    return { key: chainKey(from, c.header, c.code), from };
  }

  private ref(c: Chunk, code: string, partial: boolean): ChunkRef {
    return { label: c.label, index: c.index, codeHash: partial ? c.codeHash : hashText(code), partial, ...(partial ? {} : this.keyOf({ ...c, code })) };
  }

  /** Run a chunk, or part of it (a line or a selection). */
  async run(found: CodeChunkFound, part?: string): Promise<void> {
    const c = hashed(found);
    const code = part ?? c.code;
    const run = await this.api.run({ path: this.path, engine: c.engine, code, header: c.header, chunk: this.ref(c, code, part !== undefined), by: this.user() });
    // Asked of another device (0368): this device's to stop. The host's broadcast may have arrived first, with a later
    // state, and drawn the run as that device's own (Run, not Stop): drawn again now it is known to be asked from here.
    const asked = !!run.device && !this.askedElsewhere.has(run.id);
    if (asked) this.askedElsewhere.add(run.id);
    if (!this.runs.has(run.id)) this.runs.set(run.id, run);
    else if (!asked) return;
    this.emit();
  }

  /**
   * The chunk at `pos` as the component drawing it is told (0320, 0322): the chunks above it its engine runs, what its
   * output's session had run before it, and what the session will have run (counting runs already queued), where known here.
   */
  chunkState(pos: number, found: CodeChunkFound | undefined = this.chunkAt(pos)): CodeChunkState | null {
    const c = found && hashed(found);
    const engine = c && this.engineId(c.engine);
    if (!c || !engine) return null;
    const last = this.state(pos).last;
    const ran = last?.basis && last.engine ? last : null;
    const keys = this.keyOf(c);
    const made = ran?.chunk.key && ran.chunk.from && ran.basis && 'at' in ran.basis ? { key: ran.chunk.key, from: ran.chunk.from, at: ran.basis.at ?? null } : null;
    return {
      chunk: { ...key(c), key: keys.key, engine },
      above: this.above(c, engine).map(key),
      outputAfter: ran ? ran.basis!.steps : null,
      // The session known here is another engine's (a document with R and Python chunks): not known.
      session: this.session.id && this.session.engine !== engine ? null : this.stepsOf(engine),
      from: keys.from,
      output: made,
      state: this.stateOf(engine),
    };
  }

  /**
   * What the engine's session here will hold once the runs queued for it are done, and what it keeps (0842): a session
   * not yet started, or stopped, starts fresh. Null where it is another engine's, or the host does not say (an older one).
   */
  private stateOf(engine: string): SessionState | null {
    const s = this.session;
    if (s.id && s.engine !== engine) return null;
    const now: SessionState | null = !s.id ? { at: FRESH, kept: [], keeps: false } : s.at === undefined ? null : { at: s.at, kept: s.kept ?? [], keeps: !!s.keeps };
    return now && after(now, this.queuedFor(engine));
  }

  /** This device's runs waiting or under way for an engine's session, in order. */
  private queuedFor(engine: string): RunRecord[] {
    // This device's session's: another device's runs go to a session of its own.
    return [...this.runs.values()]
      .filter((r) => !r.device && PENDING.has(r.state) && r.engine === engine)
      .sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  }

  /** Whether the output of the chunk at `pos` is up to date (0842): false where there is none, or one from before keys. */
  private isUpToDate(c: Chunk): boolean {
    const last = this.state(c.pos).last;
    return !!last && !!c.key && !!c.from && upToDate(last, { key: c.key, from: c.from }) === true;
  }

  /** How many chunks this device runs have an output that is not up to date (0842). */
  get outOfDate(): number {
    return this.chunks.filter((c) => this.canRun(c.engine) && !this.isUpToDate(c)).length;
  }

  /**
   * Run what is out of date (0842): for each engine's chunks, from the first whose output is not up to date to the last,
   * starting from the nearest state above it the session holds or keeps. Where it holds none and keeps none (an engine
   * that keeps nothing, after runs out of order), the session starts afresh, and runs from the top.
   */
  async runOutOfDate(): Promise<void> {
    if (this.unavailable) return;
    const engines = [...new Set(this.chunks.filter((c) => this.canRun(c.engine)).map((c) => this.sessionOf(c)))];
    for (const engine of engines) {
      const chunks = this.chunks.filter((c) => this.sessionOf(c) === engine);
      const first = chunks.findIndex((c) => !this.isUpToDate(c));
      if (first < 0) continue;
      const keyed = chunks.map((c) => ({ key: c.key!, from: c.from! }));
      const state = this.stateOf(engine);
      let start = state ? startFrom(keyed, first, state) : first - 1;
      if (start === null) {
        await this.restart();
        start = -1;
      }
      for (const c of chunks.slice(start + 1)) await this.run(c);
    }
  }

  /** What the engine's session will have run once the runs queued for it are done. */
  private stepsOf(engine: string): RunStep[] {
    let steps = this.stepsCache.get(engine);
    if (!steps) {
      const queued = [...this.runs.values()]
        // This device's session's: another device's runs go to a session of its own.
        .filter((r) => !r.device && PENDING.has(r.state) && r.engine === engine)
        .sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
        .map((r) => ({ label: r.chunk.label, index: r.chunk.index, codeHash: r.chunk.codeHash, complete: !r.chunk.partial }));
      steps = [...this.session.steps, ...queued];
      this.stepsCache.set(engine, steps);
    }
    return steps;
  }

  /** Run the chunks above `pos` with these places (CodeChunkKey.index), in order: those a component said to run first. */
  async runFirst(pos: number, indexes: number[]): Promise<void> {
    const c = this.chunkAt(pos);
    const engine = c && this.engineId(c.engine);
    if (!c || !engine) return;
    const above = this.above(c, engine);
    for (const i of indexes) {
      const a = above.find((x) => x.index === i);
      if (a) await this.run(a);
    }
  }

  async runAll(): Promise<void> {
    if (this.unavailable) return;
    for (const c of this.chunks) if (this.canRun(c.engine)) await this.run(c);
  }

  interrupt(): Promise<unknown> {
    return this.api.interruptRuns(this.path);
  }

  restart(): Promise<unknown> {
    return this.api.restartRuns(this.path);
  }

  /** The engine whose packages this document's chunks use, if it manages packages. */
  get packageEngine(): string | null {
    const engine = this.info.engines.find((e) => e.packages && this.chunks.some((c) => e.handles.includes(c.engine)));
    return engine?.id ?? null;
  }

  listPackages(engine: string) {
    return this.api.packages(engine);
  }

  installPackages(engine: string, refs: string[]) {
    return this.api.installPackages(engine, refs, this.user());
  }

  removePackages(engine: string, names: string[]) {
    return this.api.removePackages(engine, names, this.user());
  }

  async clear(pos: number): Promise<void> {
    const s = this.state(pos);
    if (!s.last) return;
    for (const [id, r] of this.runs) if (r.id === s.last.id || (r.chunk.codeHash === s.last.chunk.codeHash && FINISHED.has(r.state))) this.runs.delete(id);
    this.emit();
    await this.api.clearRuns(this.path, s.last.chunk);
  }
}

const runners = new WeakMap<ChunkRunner, DocumentRunner>();

/** A runner as an editor is given it (`kuraa.code` 1.1's `runner`): the same object for the same runner. */
export function documentRunner(r: ChunkRunner): DocumentRunner {
  let d = runners.get(r);
  if (!d) {
    d = {
      setChunks: (chunks) => r.setChunks(chunks),
      indexAt: (pos) => r.chunkAt(pos)?.index,
      canRun: (engine) => r.canRun(engine),
      unavailable: () => r.unavailable,
      stands: (pos, found) => {
        // A chunk just made is not among the runner's until its chunks are next set: its place guessed till then.
        const at = r.chunkAt(pos);
        let c: CodeChunkFound | undefined = at;
        let chunk = at ? r.chunkState(pos, at) : null;
        if (!chunk) {
          c = found?.() ?? undefined;
          chunk = c ? r.chunkState(pos, c) : null;
        }
        if (!chunk) return null;
        const st = r.state(pos);
        const engine = (at ?? c)?.engine;
        return { chunk, last: st.last, pending: st.pending, stale: st.stale, unavailable: r.unavailable, runsOn: engine ? r.runsOn(engine) : null, askedHere: !!st.pending && r.askedHere(st.pending.id) };
      },
      run: (chunk, part) => r.run(chunk, part),
      runFirst: (pos, chunks) => r.runFirst(pos, chunks),
      interrupt: () => r.interrupt(),
      clear: (pos) => r.clear(pos),
      onChange: (fn) => r.subscribe(fn),
      drawer: () => chunkDrawer(),
      onDrawer: (fn) => onChunkDrawers(fn),
    };
    runners.set(r, d);
  }
  return d;
}
