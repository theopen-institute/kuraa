import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { Room, DocumentRunner, CodeSession, CodeChunkDrawer } from '../page-kit/index.js';

/** `code.runner` 1.x, a service point: documents' runners, as an editor asks for them (`ctx.service(CODE_RUNNER)`). */
declare const CODE_RUNNER: _kuraa_writer_feature_kit.ServicePoint<CodeRunnerService>;
/**
 * Documents' runners (`code.runner` 1.0), and their sessions: one runner for each room asked of, told what the host
 * runs and where (0368) as that changes, and the runs the host reports in the room (its word, `kuraa.runs`).
 */
interface CodeRunnerService {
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
interface CodeRunner extends DocumentRunner {
    /** Let go of it: its room closed. What it was told after is passed over. */
    close(): void;
}
/** A runner whose runner may come later (`lateRunner`): asked again as `refresh` says it may be another. */
interface LateRunner extends CodeRunner {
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
declare function lateRunner(get: () => CodeRunner | null): LateRunner;

export { CODE_RUNNER, lateRunner };
export type { CodeRunner, CodeRunnerService, LateRunner };
