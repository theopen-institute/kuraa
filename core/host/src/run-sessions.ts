// Each document's sessions with its engines, and its runs, one at a time (0024, 0136, 0137): Runner's sessions (0831
// R10b). A run is queued, given to the document's session for its engine (opened as needed, in room made for it, shown
// only what the document's readers all may read), timed against the longest a run may take, and told to everyone with
// the document open; what a run its session had made is cached (run-cache.ts).
//
// A session may be interrupted, restarted or left idle at any point, also while
// it is still starting (restoring packages, building an image): a run waiting
// for it is then cancelled, and a session dropped before it opened never opens.
import { hashing, randomBytes } from './base/crypto.js';
import { lstat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { ChunkOutput, Engine, EngineSession, Environment, RunResult, SandboxProcess } from '@kuraa-writer/run-kit';
import { emptiedDir } from '@kuraa-writer/run-kit/node';
import { FRESH_STATE, STATE_KEY, type ChunkRef, type MadeFrom, type RunRecord, type RunStep } from '@kuraa-writer/run-kit';
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import { runsMessage, type RunSessionInfo } from './run-messages.js';
import type { RunEnvironment, RunOptions } from './run-environment.js';
import type { RunPackages } from './run-packages.js';
import type { RunCache } from './run-cache.js';
import { inState } from './base/stateFolder.js';

const MAX_TEXT = 200_000;
/** The most outputs a run keeps (a loop that draws ten thousand plots, say). */
const MAX_OUTPUTS = 1000;

/** The most steps a session's history keeps (the oldest go first). */
const MAX_STEPS = 1000;
/** The most kept states a session is told an engine holds (0842): an engine keeps a few; more is not believed. */
const MAX_KEPT = 100;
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
  /** No longer wanted by the device it was run for (dropRun): cancelled however it ends, and what it made no chunk's output. */
  dropped?: boolean;
}

const CANCELLED = Symbol('cancelled');
/** A length of time in words: "30 seconds", "an hour", "90 minutes", "2 hours". */
const minutes = (ms: number): string => {
  if (ms < 60_000) return Math.round(ms / 1000) <= 1 ? 'a second' : `${Math.round(ms / 1000)} seconds`;
  const m = Math.round(ms / 60_000);
  return m === 60 ? 'an hour' : m % 60 === 0 ? `${m / 60} hours` : m === 1 ? 'a minute' : `${m} minutes`;
};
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
  /**
   * The state it holds (0842): FRESH_STATE as it starts, a chunk's key once that chunk ran in full on the state its key
   * follows from, null once it holds what no reading of the document makes. A line or selection leaves it as it was.
   */
  at: string | null;
  /** Whether its engine keeps states and goes back to them (EngineSession.keeps), once it is ready. */
  keeps: boolean;
  /** The states its engine keeps now, by key, and the steps the session had run when each was kept. */
  kept: Map<string, RunStep[]>;
}

const NO_SESSION = (path: string, message: string | null = null): RunSessionInfo => ({ path, engine: null, environment: null, state: 'none', message, id: null, steps: [], at: null, kept: [], keeps: false });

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

/**
 * The states a session's engine says it keeps now (0842): those already known keep the steps they were kept with; one
 * new is the state the run just made, whose steps are set once its step is added. Only keys as pages make them.
 */
function keptNow(s: { kept: Map<string, RunStep[]> }, said: unknown[]): void {
  const keys = said.filter((k): k is string => typeof k === 'string' && STATE_KEY.test(k) && k !== FRESH_STATE).slice(0, MAX_KEPT);
  s.kept = new Map(keys.map((k) => [k, s.kept.get(k) ?? []]));
}

/** A run's id, as this host makes them: its time, then six random hex digits. */
export const RUN_ID = /^[0-9a-z]{1,12}-[0-9a-f]{6}$/;

/** A new run's id. */
export const newRunId = (): string => `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;

export class RunSessions {
  private readonly sessions = new Map<string, Session>();
  private readonly queues = new Map<string, Job[]>();
  private readonly active = new Map<string, Job>();
  private readonly idle = new Map<string, NodeJS.Timeout>();
  private closed = false;

  constructor(
    private readonly environment: RunEnvironment,
    private readonly packages: RunPackages,
    private readonly cache: RunCache,
    private readonly o: {
      root: string;
      stateDir: string;
      options: RunOptions | undefined;
      broadcast: (path: string, message: RoomMessage) => void;
      log: (m: string) => void;
      idleMs?: number;
      /** How long an engine has to settle a run once its session has stopped (default SETTLE_MS; the tests' is shorter). */
      settleMs?: number;
      /** How long a run past its longest time has, once interrupted, before its session is stopped (default OVERRUN_GRACE_MS; the tests' is shorter). */
      overrunGraceMs?: number;
      /** What code run for a document reads now: the commits, and the files that differ from them (0081). */
      madeFrom?: (path: string) => Promise<MadeFrom>;
      /**
       * Whether a workspace file other than `except` changed on the disk since `since` (Date.now()'s), as the host's
       * watcher heard: a session's next run waits out the names its environment keeps after one (`namesKeptMs`).
       */
      changedSince?: (since: number, except: string) => boolean;
    },
  ) {}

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
  run(path: string, req: { engine: Engine; code: string; header: string; chunk: ChunkRef; by: PresenceUser; askedFrom?: string; id?: string }): RunRecord {
    // An id the asking device gave it (0368: a run that waited there, shown under it), where none here has it.
    const given = req.id && RUN_ID.test(req.id) && !this.pending(path).some((r) => r.id === req.id) ? req.id : null;
    const record: RunRecord = {
      id: given ?? newRunId(),
      path, chunk: req.chunk, engine: req.engine.id, state: 'queued', outputs: [],
      by: { name: req.by.name, color: req.by.color }, ...(req.askedFrom ? { askedFrom: req.askedFrom } : {}),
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
    s.info = { path: s.path, engine: s.engine.id, environment: s.environment.id, state, message, id: s.id, steps: [...s.history], at: s.at, kept: [...s.kept.keys()], keeps: s.keeps };
    this.o.broadcast(s.path, runsMessage(s.path, { type: 'run-session', session: s.info }));
  }

  /** Drop a session that is still the document's, telling everyone why. Its process is stopped by whoever drops it, if it is not already gone. */
  private forget(s: Session, state: 'stopped' | 'failed', why: string | null): boolean {
    if (this.sessions.get(s.key) !== s) return false;
    this.sessions.delete(s.key);
    this.drop(s);
    s.info = { path: s.path, engine: s.engine.id, environment: s.environment.id, state, message: why, id: null, steps: [], at: null, kept: [], keeps: false };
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
    const most = this.environment.maxSessions;
    while (this.sessions.size >= most) {
      const idle = [...this.sessions.values()]
        .filter((s) => s.path !== path && !this.active.has(s.path) && !this.queues.get(s.path)?.length)
        .sort((a, b) => a.usedAt - b.usedAt)[0];
      if (!idle) throw new Error(`This host is running code for ${most} documents, its limit. Try again when one finishes.`);
      this.forget(idle, 'stopped', `Stopped to make room for another document. The next run starts afresh.`);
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
      key, path, id: randomBytes(6).toString('hex'), engine, environment: this.environment.env!,
      session: null, opened: null!, dropped: false, whenGone: new Set(), hide: null, hideStamps: null, processes: [], lastRun: null, usedAt: ++this.uses, ready: false, history: [],
      at: FRESH_STATE, keeps: false, kept: new Map(), info: NO_SESSION(path),
    };
    this.sessions.set(key, s);
    this.setInfo(s, 'starting', null);
    s.opened = this.open(s);
    s.opened.catch((e: Error) => this.forget(s, 'failed', e.message));
    return s;
  }

  private async open(s: Session): Promise<EngineSession> {
    const { engine, path } = s;
    await this.environment.available();
    const config = await this.environment.config();
    // A fresh clone, or another machine: install what the workspace's manifest lists.
    if (engine.packages && this.o.options?.allowInstalls) {
      const restored = await this.packages.restore(engine, engine.packages, (m) => this.setInfo(s, 'starting', m))
        .catch((e: Error) => ({ ok: false, message: e.message, log: '', restart: false }));
      if (restored && !restored.ok) this.o.log(`${engine.id} (${path}): restoring packages failed: ${restored.message}\n${restored.log}`);
    }
    // Restarted (or the host closed) while the packages were restored: open nothing.
    if (s.dropped) throw new Error('The session was stopped before it started.');
    const byNow = () => this.active.get(path)?.record.by ? { ...this.active.get(path)!.record.by, email: '' } : null;
    // Scratch of its own, emptied: what an earlier session left (all it was allowed to write, say) is not this one's.
    // Another folder if that one cannot be emptied (0136): what code left never stops the document's next session.
    const scratch = await emptiedDir(inState(this.o.stateDir, 'run', 'scratch', `${hashing('sha1').update(path).digest('hex').slice(0, 12)}-${engine.id}`));
    if (s.dropped) throw new Error('The session was stopped before it started.');
    // What code run for this document may read: not files some of its readers may not (0066).
    const ctx = this.environment.context(engine, config);
    const hide = await this.environment.hiddenNow(path);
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
      install: (refs) => this.packages.installPackages(engine.id, refs, byNow()),
      remove: (names) => this.packages.removePackages(engine.id, names, byNow()),
      usedFromEnvironment: (used) => this.packages.recordUsed(engine, used, byNow()),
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
    if (job.dropped) Object.assign(record, { state: 'cancelled', outputs: [] });
    this.active.delete(path);
    this.tellRun(path, record);
    // Only a run its session was given made the chunk's output (0136). One that never got that far (its session could
    // not start: an image that would not build, say; or this host had no room for it) ran nothing: the chunk keeps
    // what it last made, here and on the other devices, and the runs queued behind it for that engine fail with it,
    // rather than each starting the session again (Run all on fifty chunks: fifty builds).
    if (job.reached) await this.cache.remember(record).catch((e) => this.o.log(`could not cache outputs: ${e}`));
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
      const hide = await this.unlessCancelled(job, this.environment.hiddenNow(path));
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
      s.keeps = session.keeps?.() === true;
      this.setInfo(s, 'ready', version);
    }
    // The state it runs on (0842): a whole chunk whose state above is not what the session holds, but is kept (or is a
    // fresh session's), starts from that, where its engine goes back to kept states.
    const { from, key, partial } = record.chunk;
    const whole = !partial && from !== undefined && key !== undefined;
    const restore = whole && s.keeps && s.at !== from && (from === FRESH_STATE || s.kept.has(from)) ? from : undefined;
    const keep = whole && s.keeps ? key : undefined;
    record.basis = restore !== undefined
      ? { session: s.id, steps: [...(s.kept.get(restore) ?? [])], at: restore }
      : { session: s.id, steps: [...s.history], at: s.at };
    // What its code can read, as it starts: kept with its outputs, so they can be made again from it.
    const made = await this.unlessCancelled(job, Promise.resolve(this.o.madeFrom?.(path).catch((e: Error) => {
      this.o.log(`could not say what ${path} was run from: ${e.message}`);
      return undefined;
    })));
    if (made) record.madeFrom = made;
    // Interrupted as it was about to start (0136): it never starts. Given to the session now, it would run whole, the
    // interrupt having gone to an engine with nothing to stop.
    if (job.interrupted) throw CANCELLED;
    const longest = await this.unlessCancelled(job, this.environment.longestRun());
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
      const result = await this.settled(s, session.run({
        id: record.id, code: job.code, header: job.header, dir: dirname(resolve(this.o.root, path)),
        ...(restore !== undefined ? { restore } : {}), ...(keep !== undefined ? { keep } : {}),
      })).catch((e: unknown) => {
        if (overran) return { outputs: [], interrupted: true } as RunResult;
        throw e;
      });
      if (restore !== undefined) {
        // Gone back: the session holds what it held when that state was kept. Not (a kept state lost): as it was.
        if (result.restored === true) {
          s.history = [...(s.kept.get(restore) ?? [])];
          s.at = restore;
        } else record.basis = { session: s.id, steps: [...s.history], at: s.at };
      }
      if (Array.isArray(result.kept)) keptNow(s, result.kept);
      record.outputs = tidy(result.outputs);
      if (overran) record.outputs.push({ type: 'error', text: `Stopped after ${minutes(longest)}, the longest a run may take here.` });
      if (afresh) record.outputs.unshift({ type: 'note', text: `Started afresh for this run: ${afresh}. Nothing run before it is defined now.` });
      record.state = overran ? 'failed' : result.interrupted ? 'interrupted' : record.outputs.some((o) => o.type === 'error') ? 'failed' : 'done';
      if (result.interrupted && !overran) record.outputs.push({ type: 'note', text: 'Interrupted.' });
    } finally {
      clearTimeout(limit);
      clearTimeout(grace);
      s.lastRun = { ended: Date.now() };
      const { label, index, codeHash } = record.chunk;
      const complete = !partial && record.state === 'done';
      addStep(s.history, { label, index, codeHash, complete }, !!partial);
      // What it holds now (0842): this chunk's state, where it ran in full on the state above it; else what no reading of
      // the document makes. A line or selection run by hand is taken as looking, not changing.
      if (!partial) s.at = whole && complete && record.basis?.at === from ? key! : null;
      if (s.at !== null && s.kept.has(s.at) && s.at === key) s.kept.set(s.at, [...s.history]);
      this.setInfo(s, 'ready');
    }
  }

  /** Stop what is running for a document, and drop what is queued. */
  interrupt(path: string): void {
    // Said, so that a Stop that did not take can be told apart in a log: one before the run reached its session, one
    // its session had (run.spec's Stop once left a run going on CI, with nothing here to say which).
    const active = this.active.get(path);
    const queued = this.queues.get(path)?.length ?? 0;
    this.o.log(`${path}: stop asked: ${active ? (active.reached ? 'a run its session has' : 'a run not yet at its session') : 'nothing running'}${queued ? `, ${queued} queued dropped` : ''}`);
    for (const job of this.queues.get(path)?.splice(0) ?? []) this.cancelled(job);
    this.active.get(path)?.cancel();
    for (const s of this.sessionsOf(path)) s.session?.interrupt();
  }

  /** A run taken out of its queue: said to be cancelled. */
  private cancelled({ record }: Job): void {
    record.state = 'cancelled';
    record.finishedAt = new Date().toISOString();
    this.tellRun(record.path, record);
  }

  /**
   * Stop one run of a document's, and none of the others: the device it was run for no longer wants it, and may have
   * asked another (1000 A11). Waiting its turn, it is dropped; running, interrupted as Stop does. What it made is thrown
   * away: the chunk keeps the output it had, here and on the other devices. Nothing, where it has ended.
   */
  dropRun(path: string, id: string): void {
    const queue = this.queues.get(path) ?? [];
    const at = queue.findIndex((j) => j.record.id === id);
    if (at >= 0) return this.cancelled(queue.splice(at, 1)[0]!);
    const active = this.active.get(path);
    if (active?.record.id !== id) return;
    active.dropped = true;
    active.cancel();
    if (active.reached) this.sessions.get(`${path}\0${active.engine.id}`)?.session?.interrupt();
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

  /** Runs nothing more: the host is closing (close() then stops what runs). */
  closing(): void {
    this.closed = true;
  }

  async close(): Promise<void> {
    this.closed = true;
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
