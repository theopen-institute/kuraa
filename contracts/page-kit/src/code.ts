// `kuraa.code` (0011, 0092, 0322, 0368, 0423 §4): the open document's code session, its chunks' runner and runs, and
// the workspace's packages, as the core's service to page parts gives them. Apart from index.ts since 0792 R7. Since
// 1000 M2 the runners and their sessions are Running code's (`@kuraa-writer/code/contract`'s `code.runner`, which an
// editor asks), and the core serves this by asking it; what the host runs, and its routes, are `kuraa.running`'s.
import type { PackageInfo, PackageResult } from '@kuraa-writer/kernel';
import type { Room } from './rooms.js';
import { coreServicePoint } from './services.js';

/** `kuraa.code` 1.x, a service point of the core's, always given: a document's code (0092). @since kuraa.code 1.0 */
export const KURAA_CODE = coreServicePoint<CodeService>('kuraa.code', 1);

/**
 * The open document's code session (0011, 0092), where its type runs code: the
 * session on the host that runs its chunks, as this client follows it. The
 * chunks, their code and their run keys are the core's (its node views); a
 * component offers the rest: each chunk's run controls and output (0322),
 * running everything, stopping, starting again, the packages.
 */
export interface CodeService {
  /** The open document's session, or null (none open, or its type runs no code). */
  session(): CodeSession | null;
  /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
  onSession(fn: () => void): () => void;
  /**
   * Draw each runnable code chunk's run controls and output (0322): asked as each is shown, it fills `chunk.actions`
   * and `chunk.output` until the stop it returns is called (the chunk gone, or drawing stopped). The first component's
   * to draw takes every chunk; where none does, a chunk has neither, and its run keys (CODE_RUN_KEYS) do nothing.
   * Returns how to stop drawing.
   */
  drawChunks(draw: (chunk: CodeChunkView) => () => void): () => void;
  /**
   * A document's runner, for the editor that finds and draws its chunks (0423 §4): its room's (`kuraa.rooms`), told what
   * the host runs and where (0368) and the runs it reports. Running code's since 1000 M2 (`code.runner`, which an editor
   * asks now), asked by the core for this: until Running code is in use, one that runs and draws nothing, becoming its
   * runner as it comes. Null where its document's type runs no code.
   * @since kuraa.code 1.1
   */
  runner(room: Room): DocumentRunner | null;
}

/**
 * A runnable code chunk as an editor finds it in its document (by its type's hints), for its runner
 * (`DocumentRunner.setChunks`). Its code's hash is the runner's to make.
 * @since kuraa.code 1.1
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

/** What draws code chunks' run controls and output (`CodeService.drawChunks`' function). @since kuraa.code 1.1 */
export type CodeChunkDrawer = (chunk: CodeChunkView) => () => void;

/**
 * A document's runner (`CodeService.runner`, 0423 §4): which run is which chunk's, how each stands, running them. The
 * editor tells it the chunks it finds, a moment after each edit, and draws each through the component that draws chunks
 * (`drawer`); what the host runs, where, and the outputs kept with the document are the core's.
 * @since kuraa.code 1.1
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

/**
 * The keys that run a code chunk where a component draws it (CodeService.drawChunks), as key bindings write them:
 * the chunk, and the line or selection in it (as RStudio's). The core handles them, in the chunk's code.
 */
export const CODE_RUN_KEYS = { chunk: 'Mod-Shift-Enter', line: 'Mod-Enter' } as const;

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
   * @since kuraa.code 1.2
   */
  key?: string;
}

/** The state of a session where nothing has run (0842): the key above a document's first chunk. @since kuraa.code 1.2 */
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
  /** The key of the state above it (0842): the last of `above`'s, or CODE_FRESH_STATE. @since kuraa.code 1.2 */
  from?: string;
  /**
   * How its output shown was made (0842): its chunk's key and the key above it as it ran, and the state its session held
   * as it began (null: what no reading of the document makes). Null where there is no output, or one without keys.
   * @since kuraa.code 1.2
   */
  output?: { key: string; from: string; at: string | null } | null;
  /**
   * The state its engine's session here will hold once the runs queued are done (`at`, as `output`'s), the states its
   * engine keeps (`kept`, by key) and whether it keeps any (`keeps`): a run whose `from` is kept starts from it. Null
   * where not known here. @since kuraa.code 1.2
   */
  state?: { at: string | null; kept: string[]; keeps: boolean } | null;
}

/**
 * A runnable code chunk, for a component to draw its run controls and output (CodeService.drawChunks). What its run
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
   * above it then (0842, @since kuraa.code 1.2).
   */
  chunk: { label: string | null; index: number; codeHash: string; partial?: boolean; key?: string; from?: string };
  state: 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
  /** What it produced, in order. */
  outputs: CodeOutput[];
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

export interface CodeSession {
  /** How it stands now (read anew when onChange says). */
  status(): CodeSessionStatus;
  /** Be told when how it stands changes. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Run every chunk, top to bottom. */
  runAll(): Promise<void>;
  /**
   * Run the chunks whose output is not up to date (0842), from the first such to the last, each from the nearest state
   * the session holds or keeps. @since kuraa.code 1.2
   */
  runOutOfDate?(): Promise<void>;
  /** Interrupt, and drop queued runs. */
  interrupt(): Promise<unknown>;
  /** A fresh session: everything defined so far is gone. */
  restart(): Promise<unknown>;
  /** The workspace's packages for an engine (0014). */
  listPackages(engine: string): Promise<PackageInfo[]>;
  installPackages(engine: string, refs: string[]): Promise<PackageResult>;
  removePackages(engine: string, names: string[]): Promise<PackageResult>;
}

export interface CodeSessionStatus {
  /** The language, as people call it: 'R'. */
  engine: string;
  /** The session's state: 'none', 'starting', 'ready', 'busy', 'stopped', 'failed'. */
  state: string;
  /** What it says as it starts, if anything. */
  message: string | null;
  /** Where code runs (0019), if the host says. */
  environment: { label: string; sandboxed: boolean; available: boolean; message?: string } | null;
  /** Why code cannot run now (Podman missing, say), or null. */
  unavailable: string | null;
  /** Something is running or queued. */
  busy: boolean;
  /** How many chunks this host runs have an output that is not up to date, or none (0842). @since kuraa.code 1.2 */
  outOfDate?: number;
  /** The document has chunks this host can run. */
  runnable: boolean;
  /** The engine whose packages the workspace keeps (null: none). */
  packageEngine: string | null;
  /** The engines, by id and label. */
  engines: { id: string; label: string }[];
  /** Whether people may install packages here (the host's choice). */
  allowInstalls: boolean;
  /** The latest the host said of packages being changed: for an engine, what it says, and when. */
  packageNews: { engine: string; message: string; at: number } | null;
}

/**
 * A package as the workspace has it (0014), and what installing or removing packages came to (`log` always there, and
 * `restart`): the kernel's, the same as run-kit's.
 */
export type { PackageInfo, PackageResult };
