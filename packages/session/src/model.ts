// Types shared by both sides of the session layer. No runtime dependencies.
import type { RunRecord, RunStep } from '@kuraa-writer/run-kit';

// A run's record is the run contract's (0319: the code component shares runs through the core's `runs` service).
export type { ChunkOutput, ChunkRef, RunState, RunStep, RunBasis, MadeFrom, RunRecord } from '@kuraa-writer/run-kit';

/** The name of the shared type that holds the document in every room. */
export const FRAGMENT = 'doc';

export interface PresenceUser {
  name: string;
  email: string;
  color: string;
}

/** The colour shown for someone whose own is none, or not a colour. */
export const NEUTRAL_COLOUR = '#888888';
const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * A peer's colour as the page may draw it (L5, 0613): `#rgb` or `#rrggbb` alone, else the neutral one. Each peer sets
 * its own in the room's awareness, so it is checked as it comes in, never put into CSS as it was sent (`url(…)`).
 */
export function peerColour(color: unknown): string {
  return typeof color === 'string' && COLOUR.test(color) ? color : NEUTRAL_COLOUR;
}

/** Messages the host sends to every client in a room. */
export type RoomMessage =
  | { type: 'flushed'; at: string; hash: string }
  | { type: 'committed'; at: string; commit: string; message: string }
  | { type: 'outside-change'; at: string; merged: boolean }
  | { type: 'conflict'; at: string; savedAs: string }
  /** The room was replaced: move to `room`. `why` says why, when it is not another device's room joined. */
  | { type: 'reseeded'; at: string; room: string; why?: string }
  /**
   * Saving is held up, or going again: paused while a git operation runs outside
   * the app, failing (a write or commit did not go through, and is tried again),
   * or ok. The message is for people, to show as it is.
   */
  | { type: 'save-status'; at: string; state: 'paused' | 'failing' | 'ok'; message: string }
  /** Files changed under everyone (a merge from another device): reload the list. */
  | { type: 'files-changed'; at: string }
  /**
   * The room's file was renamed (`to`) or deleted (`to` null), here or on another
   * device, and the room is closed: open `to` instead, or nothing.
   */
  | { type: 'gone'; at: string; to: string | null }
  | { type: 'run'; run: RunRecord }
  /** These runs are gone: cleared here, or on another device of the workspace. */
  | { type: 'runs-removed'; path: string; ids: string[] }
  | { type: 'run-session'; session: RunSessionInfo }
  /** A workspace's packages changed (installed, removed, restored). */
  | { type: 'packages'; engine: string; message: string }
  /** A tool (TeX, say) is being downloaded, changed or removed: ask the host how tools stand (GET /api/tools). */
  | { type: 'tools'; at: string }
  /** A device paired here says it changed (0181: a tablet synced): its marks on what was sent may be others now. */
  /** What a feature's host half tells its client halves (0082): about `path`, or the workspace (null). */
  | { type: 'feature'; feature: string; message: FeatureJson; path: string | null };

/** What features keep in rooms and tell clients: JSON (0082). */
export type FeatureJson = null | boolean | number | string | FeatureJson[] | { [key: string]: FeatureJson };

// Running code chunks. The host runs them; every client with the document open
// sees the same runs and outputs. Outputs are never written into the file.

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
}
