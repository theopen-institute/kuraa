// Running code's contract (1000 M2): what other components may rely on. Its page part offers a document's runner as a
// service in the page (`PagePart.services`, `code.runner`): the editor that finds a document's runnable chunks asks it
// for the runner of the document's room (`ctx.service(CODE_RUNNER)`, while Running code is in use), tells it the chunks
// it finds, and draws each through what draws chunks. Which run is which chunk's, how each stands and running them are
// this component's, and so are the types that say it, here (the core's until 1000 M2: `kuraa.code` 1's, which the core
// still serves by asking this, its declarations kept in page-kit as they were). What the host runs, and its routes, are the
// core's `kuraa.running`. With it, how an editor holds a runner that may come later (`lateRunner`): the editor opens a
// document as the page starts, before Running code is in use.
import { servicePoint } from '@kuraa-writer/feature-kit';
import type { CodeSession, Room } from '@kuraa-writer/page-kit';

/** `code.runner` 1.x, a service point: documents' runners, as an editor asks for them (`ctx.service(CODE_RUNNER)`). */
export const CODE_RUNNER = servicePoint<CodeRunnerService>('code.runner', 1);

/**
 * Documents' runners (`code.runner` 1.0), and their sessions: one runner for each room asked of, told what the host
 * runs and where (0368) as that changes, and the runs the host reports in the room (its word, `kuraa.runs`).
 */
export interface CodeRunnerService {
  /**
   * The runner of a document's room, for the editor that finds and draws its chunks: the same for the same room, until
   * let go of (`close`, as the room is closed). It shows the outputs kept with the document once the room is ready and
   * code runs here or on a device that runs it for this one.
   */
  runner(room: Room): CodeRunner;
  /**
   * The session of a document open here, as the ⋯ menu and the Packages dialog show it: its runner's, the room asked of
   * last that is not let go of; null where none is open, or code runs nowhere for it.
   */
  session(path: string): CodeSession | null;
  /** Be told when a document's session may be another (a runner made or let go of, code turned on or off). Returns how to stop. */
  onSession(fn: () => void): () => void;
  /**
   * Draw each runnable code chunk's run controls and output (0322): asked as each is shown, it fills `chunk.actions` and
   * `chunk.output` until the stop it returns is called (the chunk gone, or drawing stopped). One draws every chunk:
   * Running code's own first, then those given here, in order. Returns how to stop drawing.
   */
  drawChunks(draw: CodeChunkDrawer): () => void;
}

/**
 * A runnable code chunk as an editor finds it in its document (by its type's hints), for its runner
 * (`DocumentRunner.setChunks`). Its code's hash is the runner's to make.
 */
export interface CodeChunkFound {
  /** Where it is in the document (its node's position). */
  pos: number;
  /** Its place among the document's runnable chunks. */
  index: number;
  /** The engine its header names (`r`), its label where it has one, and its header as written. */
  engine: string;
  label: string | null;
  header: string;
  code: string;
}

/** What draws code chunks' run controls and output (`CodeRunnerService.drawChunks`' function). */
export type CodeChunkDrawer = (chunk: CodeChunkView) => () => void;

/**
 * A document's runner (`CodeRunnerService.runner`, 0423 §4): which run is which chunk's, how each stands, running them. The
 * editor tells it the chunks it finds, a moment after each edit, and draws each through the component that draws chunks
 * (`drawer`); what the host runs, where, and the outputs kept with the document are the core's.
 */
export interface DocumentRunner {
  /** The document's chunks, as the editor finds them now: the runs the host reported matched to them again. */
  setChunks(chunks: readonly CodeChunkFound[]): void;
  /** The place among the runnable chunks of the chunk at a position, as last set; undefined where none was there. */
  indexAt(pos: number): number | undefined;
  /** Whether chunks of an engine (`r`) run at all, here or on another device for this one (0368), available now or not. */
  canRun(engine: string): boolean;
  /** Why code cannot run now, though an engine would run it, in words; null where it can. */
  unavailable(): string | null;
  /**
   * How the chunk at a position stands, but for what its drawing was refused (`CodeChunkRun.error`, its drawer's): null
   * where it cannot run here. `found`: the chunk there as the editor reads it now, asked only where it is not among those
   * last set (one just made).
   */
  stands(pos: number, found?: () => CodeChunkFound | null): Omit<CodeChunkRun, 'error'> | null;
  /** Run a chunk, or part of it (a line, a selection). Rejects, saying why, where the host refuses. */
  run(chunk: CodeChunkFound, part?: string): Promise<void>;
  /** Run the chunks above the one at a position with these places (`CodeChunkKey.index`), in order. */
  runFirst(pos: number, chunks: number[]): Promise<void>;
  /** Interrupt the document's session on this device, and drop the runs queued there. */
  interrupt(): Promise<unknown>;
  /** Clear the output of the chunk at a position, for everyone. */
  clear(pos: number): Promise<void>;
  /** Be told when how its chunks stand may have changed. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** What draws chunks' run controls and output now (the first component's to say it does), or none. */
  drawer(): CodeChunkDrawer | null;
  /** Be told when what draws chunks may be another. Returns how to stop. */
  onDrawer(fn: () => void): () => void;
}

/** Which chunk it is, as runs name chunks (CodeChunkState). */
export interface CodeChunkKey {
  label: string | null;
  /** Its place among the document's runnable chunks. */
  index: number;
  /** The hash of its code as it now reads. */
  codeHash: string;
  /**
   * The state a session reaches by running the document from the top down to it, in order, from a fresh start (0842):
   * a hash of the key above it and its code and options, as it now reads. Absent from steps a session ran.
   */
  key?: string;
}

/** The state of a session where nothing has run (0842): the key above a document's first chunk. */
export const CODE_FRESH_STATE = 'fresh';

/** A step a session ran: which version of which chunk, and whether in full. */
export interface CodeStep extends CodeChunkKey {
  complete: boolean;
}

/** A code chunk's place among the others, and what ran before its output and in its session (CodeChunkRun.chunk). */
export interface CodeChunkState {
  chunk: CodeChunkKey & { engine: string };
  /** The chunks above it that its engine runs, in document order, as they now read. */
  above: CodeChunkKey[];
  /** What its session had run before its output shown was made, or null (no output, or one from before this was kept). */
  outputAfter: CodeStep[] | null;
  /** What its engine's session here will have run once the runs queued are done; null where that is not known here. */
  session: CodeStep[] | null;
  /** The key of the state above it (0842): the last of `above`'s, or CODE_FRESH_STATE. */
  from?: string;
  /**
   * How its output shown was made (0842): its chunk's key and the key above it as it ran, and the state its session held
   * as it began (null: what no reading of the document makes). Null where there is no output, or one without keys.
   */
  output?: { key: string; from: string; at: string | null } | null;
  /**
   * The state its engine's session here will hold once the runs queued are done (`at`, as `output`'s), the states its
   * engine keeps (`kept`, by key) and whether it keeps any (`keeps`): a run whose `from` is kept starts from it. Null
   * where not known here.
   */
  state?: { at: string | null; kept: string[]; keeps: boolean } | null;
}

/**
 * A runnable code chunk, for a component to draw its run controls and output (CodeRunnerService.drawChunks). What its run
 * calls cannot start (the host refuses, say) is said in `state().error` until the next.
 */
export interface CodeChunkView {
  /** In its header, before Copy: its run controls. */
  readonly actions: HTMLElement;
  /** Below its code (hidden as it is given): its output. */
  readonly output: HTMLElement;
  /** How it stands; null while it cannot run here (no engine runs its language). */
  state(): CodeChunkRun | null;
  /** Be told when how it stands may have changed. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Run it, as it now reads. */
  run(): void;
  /** Run the chunks above it with these places (CodeChunkKey.index), in order: those to run first. */
  runFirst(chunks: number[]): void;
  /** Interrupt its session on this device, and drop the runs queued there. */
  interrupt(): void;
  /** Clear its output, for everyone. */
  clear(): void;
}

/** How a code chunk stands (CodeChunkView.state). */
export interface CodeChunkRun {
  /** Which it is, the chunks above it, and what its output and its session ran after (0320). */
  chunk: CodeChunkState;
  /** Its latest finished run, whose outputs are shown. */
  last: CodeRun | null;
  /**
   * A run waiting or under way: here, or on another device of the workspace (its `device` says which: 0062), not this
   * one's to stop unless this one asked it there (`askedHere`, 0368).
   */
  pending: CodeRun | null;
  /** `pending` is a run this device asked another to run (0368): stopped from here as its own runs are. */
  askedHere?: boolean;
  /** Its code has changed since `last` ran. */
  stale: boolean;
  /** Why code cannot run now, though an engine would run it (where it runs is not available), or null. */
  unavailable: string | null;
  /**
   * The device it is run on when run from here, where not this one (0368: one that runs it for this one), and whether
   * it is online now (else the run waits for it); null: run here.
   */
  runsOn?: { device: string; online: boolean } | null;
  /** Why its latest run, clear or interrupt asked for here could not be done, or null. */
  error: string | null;
}

/** A run of a code chunk (CodeChunkRun), as the host reports it. */
export interface CodeRun {
  id: string;
  /**
   * Which chunk it ran, as it read then, and whether only part of it (a line or a selection); its key and the key
   * above it then (0842).
   */
  chunk: { label: string | null; index: number; codeHash: string; partial?: boolean; key?: string; from?: string };
  state: 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
  /** What it produced, in order. */
  outputs: CodeOutput[];
  /** The document it ran in, and what its output was made from, where the run says (0081). */
  path?: string;
  madeFrom?: object;
  /** Who ran it. */
  by: { name: string; color: string };
  /** The device of the workspace it ran on, where another than this one (0058). */
  device?: string;
  /** Waiting on this device until `device`, which would run it, is online (0368). */
  waiting?: boolean;
  queuedAt: string;
  finishedAt: string | null;
  ms: number | null;
}

/** A piece of a chunk's output (CodeRun.outputs). */
export type CodeOutput =
  | { type: 'text' | 'message' | 'warning' | 'error' | 'note'; text: string }
  | { type: 'image'; mime: string; data: string; width: number; height: number }
  | { type: 'table'; columns: string[]; types: string[]; data: string[][]; rownames: string[] | null; nrow: number; ncol: number };

/** A document's runner (`DocumentRunner`), let go of as its room is closed. */
export interface CodeRunner extends DocumentRunner {
  /** Let go of it: its room closed. What it was told after is passed over. */
  close(): void;
}

/** A runner whose runner may come later (`lateRunner`): asked again as `refresh` says it may be another. */
export interface LateRunner extends CodeRunner {
  /** Ask again: Running code may have come or gone (the components in use changed). */
  refresh(): void;
}

/**
 * The runner of a document's room as an editor holds it while Running code may not be in use yet (1000 M2: the editor
 * opens a document as the page starts, before the host has said how features stand): `get` asks for it
 * (`ctx.service(CODE_RUNNER)?.runner(room) ?? null`), again at each `refresh` (as the components in use change). Until
 * there is one it runs and draws nothing; as one comes it is told the chunks this was told, and those listening here
 * are told; `close` lets go of the one there is.
 */
export function lateRunner(get: () => CodeRunner | null): LateRunner {
  let current = get();
  let chunks: Parameters<DocumentRunner['setChunks']>[0] | null = null;
  let closed = false;
  const changed = new Set<() => void>();
  const drawers = new Set<() => void>();
  const tell = (fns: Set<() => void>) => {
    for (const fn of [...fns]) fn();
  };
  let stops: (() => void)[] = [];
  const follow = () => {
    for (const stop of stops) stop();
    stops = current ? [current.onChange(() => tell(changed)), current.onDrawer(() => tell(drawers))] : [];
  };
  follow();
  return {
    refresh() {
      if (closed) return;
      const now = get();
      if (now === current) return;
      current = now;
      // Told the chunks before it is followed: those listening here told once, below.
      if (now && chunks) now.setChunks(chunks);
      follow();
      tell(changed);
      tell(drawers);
    },
    close() {
      closed = true;
      for (const stop of stops) stop();
      stops = [];
      current?.close();
      current = null;
    },
    setChunks: (found) => {
      chunks = found;
      current?.setChunks(found);
    },
    indexAt: (pos) => current?.indexAt(pos),
    canRun: (engine) => current?.canRun(engine) ?? false,
    unavailable: () => current?.unavailable() ?? null,
    stands: (pos, found) => current?.stands(pos, found) ?? null,
    run: async (chunk, part) => current?.run(chunk, part),
    runFirst: async (pos, list) => current?.runFirst(pos, list),
    interrupt: async () => current?.interrupt(),
    clear: async (pos) => current?.clear(pos),
    onChange: (fn) => {
      changed.add(fn);
      return () => void changed.delete(fn);
    },
    drawer: () => current?.drawer() ?? null,
    onDrawer: (fn) => {
      drawers.add(fn);
      return () => void drawers.delete(fn);
    },
  };
}
