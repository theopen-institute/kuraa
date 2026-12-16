// The run broker's word to the pages with a document open (0627): its runs, those gone, a document's session with an
// engine, a workspace's packages. Carried by the session's generic channel (`{ type: 'feature' }`, as a component's
// word is) under the runs service's name, so that the session names no broker's records. The client reads them so
// (its runs.ts, RUNS_WORD).
// Types alone of what it names, so that the peer layer (peers.ts, which tells of runs waiting for another device) takes
// nothing more with it (0601 §5).
import type { RunRecord, RunStep } from '@kuraa-writer/run-kit';
import type { FeatureJson, RoomMessage } from '@kuraa-writer/session/server';

/** The channel the run broker speaks on in rooms: the runs service's name (run-kit's RUNS_SERVICE, `kuraa.runs`). */
export const RUNS_WORD = 'kuraa.runs';

export type RunSessionState = 'none' | 'starting' | 'ready' | 'busy' | 'stopped' | 'failed';

/** A document's session with an engine (R, say), in an environment (a container, say). */
export interface RunSessionInfo {
  path: string;
  engine: string | null;
  environment: string | null;
  state: RunSessionState;
  /** Progress while starting, why it failed or stopped, or a description once ready (the R version). */
  message: string | null;
  /** The live session, if there is one. */
  id: string | null;
  /** What the live session has run, in order: none without one. */
  steps: RunStep[];
  /**
   * The state it holds (0842): `fresh`, a chunk's key, or null where it holds what no reading of the document makes (or
   * there is none). Absent from older hosts.
   */
  at?: string | null;
  /** The states its engine keeps, by key (0842), and whether it keeps any at all (`keeps`). Absent from older hosts. */
  kept?: string[];
  keeps?: boolean;
}

/** What the run broker says. Outputs are never written into the file: every client with the document open sees the same runs. */
export type RunsMessage =
  | { type: 'run'; run: RunRecord }
  /** These runs are gone: cleared here, or on another device of the workspace. */
  | { type: 'runs-removed'; path: string; ids: string[] }
  | { type: 'run-session'; session: RunSessionInfo }
  /** A workspace's packages changed (installed, removed, restored). */
  | { type: 'packages'; engine: string; message: string };

/** The run broker's word as a room message: about `path`, or every document open (null). */
export function runsMessage(path: string | null, message: RunsMessage): RoomMessage {
  return { type: 'feature', feature: RUNS_WORD, message: message as unknown as FeatureJson, path };
}

/** The run broker's words among a room's messages (for its tests). */
export function runsSaid(messages: readonly RoomMessage[]): RunsMessage[] {
  return messages.flatMap((m) => (m.type === 'feature' && m.feature === RUNS_WORD ? [m.message as unknown as RunsMessage] : []));
}
