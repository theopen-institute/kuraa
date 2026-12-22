// Types shared by both sides of the session layer. No runtime dependencies, and no text engine's nor broker's (0627):
// a room holds a document an engine's binding writes and reads (content.ts), and its messages are the core's own and
// the generic `feature` channel, which the brokers (the runs) and components speak through.

/**
 * The name of the shared type that holds the document in every room: a root type of the room's Yjs document, of the
 * kind its engine's binding makes it (ProseMirror's: an XML fragment).
 */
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
  /** `restored`: the file was deleted while the room held edits not yet written, and is written again with them (1000 A3). */
  | { type: 'outside-change'; at: string; merged: boolean; restored?: boolean }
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
  /** A tool (TeX, say) is being downloaded, changed or removed: ask the host how tools stand (GET /api/tools). */
  | { type: 'tools'; at: string }
  /**
   * What a feature's host half tells its client halves (0082): about `path`, or the workspace (null). A device paired
   * here says it changed (0181: a tablet synced). The core's brokers speak here too, under their service's name (0627:
   * the runs, `kuraa.runs`): the session carries no broker's records.
   */
  | { type: 'feature'; feature: string; message: FeatureJson; path: string | null };

/** What features keep in rooms and tell clients: JSON (0082). */
export type FeatureJson = null | boolean | number | string | FeatureJson[] | { [key: string]: FeatureJson };
