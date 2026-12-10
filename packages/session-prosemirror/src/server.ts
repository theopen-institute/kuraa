// Rooms' states as ProseMirror's documents, for the host (0627): the session's state helpers (session/server) with
// ProseMirror's binding (./index) given, as the host had them when the session named ProseMirror itself.
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { decodeState, encodeState, featuresOfState as featuresIn, patchState as patchIn, type FeatureSeed, type FeatureView } from '@kuraa-writer/session/server';
import { roomContent } from './index.js';

export { roomContent } from './index.js';

/**
 * A ProseMirror document as a room state without a running relay: a session's first state (0077), written by a client
 * id of its own, with what features keep for this host's person seeded (0082). See session's encodeState.
 */
export function encodeDoc(doc: PMNode, features?: { person: string; seed: FeatureSeed }): Uint8Array {
  return encodeState(roomContent(doc.type.schema), doc, features);
}

/** A room state's document, as ProseMirror's, of a schema. */
export function decodeDoc(state: Uint8Array, schema: Schema): PMNode {
  return decodeState(state, roomContent(schema));
}

/** Apply a document to a saved room state as a minimal difference; returns the new state. */
export function patchState(state: Uint8Array, next: PMNode): Uint8Array {
  return patchIn(state, roomContent(next.type.schema), next);
}

/** What features keep in a room's state (0082), its anchors read as ProseMirror's positions in a document of a schema. */
export function featuresOfState(state: Uint8Array, schema: Schema): FeatureView {
  return featuresIn(state, roomContent(schema));
}
