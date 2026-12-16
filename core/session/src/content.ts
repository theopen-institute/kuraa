// A room's document as an engine has it (0627): the session keeps rooms, presence, acknowledgements and what features
// keep in them, and names no text engine. How a document of an engine is written into a room's Yjs document (under
// FRAGMENT), read back, and how a place in it is named so that it moves with everyone's typing, is that engine's
// binding's: ProseMirror's is @kuraa-writer/session-prosemirror. Another engine (a CodeMirror text, say) would bring
// its own, and its rooms would be the same rooms.
import type * as Y from 'yjs';
import { FRAGMENT, type FeatureJson } from './model.js';

export { FRAGMENT } from './model.js';
export type { FeatureJson } from './model.js';

/** An engine's binding to a room's Yjs document, for documents of one kind (`D`: ProseMirror's nodes of one schema). */
export interface RoomContent<D> {
  /** Write a document into a room's Yjs document that holds none yet. */
  seed(ydoc: Y.Doc, doc: D): void;
  /** Make the room's document this one, as a minimal difference (what an editor sends for an edit). */
  update(ydoc: Y.Doc, doc: D): void;
  /** The room's document as it is. */
  read(ydoc: Y.Doc): D;
  /** An anchor at a place of the document, in the engine's positions, that moves with everyone's typing (0082). */
  anchorAt(ydoc: Y.Doc, pos: number, assoc?: -1 | 1): FeatureJson;
  /** Where an anchor is now, in the engine's positions; null if it is not one, or what it was at is gone. */
  positionOf(ydoc: Y.Doc, anchor: FeatureJson): number | null;
}

/** The root type that holds a room's document, whatever its kind; undefined while nothing made or sent it. */
export function documentType(ydoc: Y.Doc): Y.AbstractType<unknown> | undefined {
  return ydoc.share.get(FRAGMENT) as Y.AbstractType<unknown> | undefined;
}

/** Whether the room holds a document yet: its root type has anything in it. */
export function hasDocument(ydoc: Y.Doc): boolean {
  return (documentType(ydoc)?._length ?? 0) > 0;
}

