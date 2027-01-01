// `kuraa.running` (1000 M2): what the open workspace's host runs and where (0368), and its routes for running a
// document's code chunks, its session and the workspace's packages, as the core's service to page parts gives them. What
// a document's chunks are, which run is which chunk's and how they are drawn are a component's (the Code component's
// runner, `code.runner`); a document's runs as the host says them as they change come in its room, on the runs
// service's word (`room.onWord(RUNS_WORD, …)`, `kuraa.rooms` 2.1).
import type { ChunkRef, DocumentRuns, PackageInfo, PackageResult, RunInfo, RunRecord, RunRequest } from '@kuraa-writer/kernel';
import { coreServicePoint } from './services.js';

/** `kuraa.running` 1.x, a service point of the core's, always given: running a document's code. @since kuraa.running 1.0 */
export const KURAA_RUNNING = coreServicePoint<RunningService>('kuraa.running', 1);

/**
 * The word a document's room carries what the host's run broker says of its runs on (`Room.onWord`): the runs service's
 * name (run-kit's RUNS_SERVICE), each word a RunsWord.
 * @since kuraa.running 1.0
 */
export const RUNS_WORD = 'kuraa.runs';

/** What the host's run broker says in a document's room (`RUNS_WORD`). @since kuraa.running 1.0 */
export type RunsWord =
  /** A run of the room's document, new or changed (`cancelled`: gone). */
  | { type: 'run'; run: RunRecord }
  /** These runs are gone: cleared here, or on another device of the workspace. */
  | { type: 'runs-removed'; path: string; ids: string[] }
  /** The document's session changed. */
  | { type: 'run-session'; session: DocumentRuns['session'] }
  /** A workspace's packages changed (installed, removed, restored): for an engine, what it says. */
  | { type: 'packages'; engine: string; message: string };

/**
 * Running a document's code (1000 M2): what the open workspace's host runs, and its routes. Each call is the open
 * workspace's, and rejects as the page's own calls do (the host refusing a run says why). Who asks is you: the core
 * names you in what it asks.
 * @since kuraa.running 1.0
 */
export interface RunningService {
  /**
   * What the open workspace's host runs and where (0368): its engines, where it runs them and whether that is available,
   * the devices that would run code for this one. Nothing runs (`enabled` false, no `runsFor`) until the host has said.
   */
  info(): RunInfo;
  /** Be told when what the host runs, or where, changed. Returns how to stop. */
  onInfo(fn: () => void): () => void;
  /** A document's runs as the host keeps them, those waiting, its session, and the runs this device asked others for. */
  runs(path: string): Promise<DocumentRuns>;
  /** The files a run's output was made from, as they were, in a zip (0081); refused where it does not say. @since kuraa.running 1.1 */
  madeFrom(path: string, run: string): Promise<Blob>;
  /** Run a chunk (or part of it): here, or on a device that runs code for this one (0368). The run as it is queued. */
  run(request: Omit<RunRequest, 'by'>): Promise<RunRecord>;
  /** Stop what runs for a document, here and on the devices asked to run it; drop what waits. */
  interrupt(path: string): Promise<unknown>;
  /** Start the document's session again, fresh. */
  restart(path: string): Promise<unknown>;
  /** Clear a document's outputs, for everyone: a chunk's, or (none said) every chunk's. */
  clear(path: string, chunk?: ChunkRef): Promise<unknown>;
  /** The workspace's packages for an engine (0014). */
  packages(engine: string): Promise<PackageInfo[]>;
  /** Install packages for an engine. */
  install(engine: string, refs: string[]): Promise<PackageResult>;
  /** Remove packages for an engine. */
  remove(engine: string, names: string[]): Promise<PackageResult>;
}

/**
 * A chunk's code hashed as runs name it (`ChunkRef.codeHash`), the same everywhere a run is matched to its chunk: the
 * kernel's, given here for the runner that asks the host to run a chunk.
 * @since kuraa.running 1.0
 */
export { hashText } from '@kuraa-writer/kernel';

/** A run's shapes, as the page is given them: the kernel's, the same as run-kit's and the host's. */
export type { ChunkOutput, ChunkRef, DocumentRuns, MadeFrom, RunBasis, RunInfo, RunRecord, RunRequest, RunSessionInfo, RunSessionState, RunState, RunStep } from '@kuraa-writer/kernel';
