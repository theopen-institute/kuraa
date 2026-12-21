// Running code's contract (1000 M2): what other components may rely on. Its page part offers a document's runner as a
// service in the page (`PagePart.services`, `code.runner`): the editor that finds a document's runnable chunks asks it
// for the runner of the document's room (`ctx.service(CODE_RUNNER)`, while Running code is in use), tells it the chunks
// it finds, and draws each through what draws chunks. Which run is which chunk's, how each stands and running them are
// this component's (the core's until 1000 M2, `kuraa.code` 1.1's `runner`, which the core still serves by asking this);
// what the host runs, and its routes, are the core's `kuraa.running`.
import { servicePoint } from '@kuraa-writer/feature-kit';
import type { CodeChunkDrawer, CodeSession, DocumentRunner, Room } from '@kuraa-writer/page-kit';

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
   * Draw each runnable code chunk's run controls and output (0322), as `kuraa.code`'s `drawChunks` says: Running code's
   * own first, then those given here, in order. Returns how to stop drawing.
   */
  drawChunks(draw: CodeChunkDrawer): () => void;
}

/** A document's runner (`kuraa.code` 1.1's `DocumentRunner`), let go of as its room is closed. */
export interface CodeRunner extends DocumentRunner {
  /** Let go of it: its room closed. What it was told after is passed over. */
  close(): void;
}
