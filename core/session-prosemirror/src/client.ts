// ProseMirror's binding to a room on the page (0627): what `room.prosemirror({ schema })` gives an editor (0423 §4: the
// sync, the others' cursors, undo, whether an edit came from the room, the document as the room has it), and what the
// core's rooms read of a room as documents (what was typed and not acknowledged, carried in: 0136). Over the session's
// engine-neutral connection (@kuraa-writer/session/client): its Yjs document and presence.
import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { redo, undo, yCursorPlugin, ySyncPlugin, ySyncPluginKey, yUndoPlugin } from 'y-prosemirror';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { Command, Plugin, Transaction } from 'prosemirror-state';
import { FRAGMENT, type RoomConnection } from '@kuraa-writer/session/client';
import { readDocument, updateDocument } from './index.js';
import { caretBuilder, presencePlugin, selectionBuilder } from './presence.js';
import { undoSteps } from './undoSteps.js';

export { typedHere } from './presence.js';
export { roomContent } from './index.js';

/** The room's presence as an editor has it (prosemirror-kit's `RoomPresence`, 0882): a field told, and what every page says of it. */
export interface RoomPresence {
  tell(field: string, value: unknown): void;
  told(field: string): unknown[];
  onTold(listener: () => void): () => void;
}

/** A room as ProseMirror's documents of a schema, and its editor's plugins. */
export interface ProseMirrorBinding {
  plugins(): Plugin[];
  undo: Command;
  redo: Command;
  /**
   * Whether a transaction came from the room (another client, the host) or from
   * undo/redo, rather than from this user's own editing. Plugins that tidy the
   * document after an edit should act only on this user's edits, so that two
   * clients never make the same structural change at once.
   */
  isRemote(tr: Transaction): boolean;
  /** The room content as ProseMirror, e.g. for a source view. */
  snapshot(): PMNode;
  /** Make a document the room's, as a minimal difference: an edit of this client's (before the editor is made). */
  apply(doc: PMNode): void;
  /** Edits made here the host has not acknowledged, as documents (the session's `unsent`). */
  unsent(): { base: PMNode; ours: PMNode } | null;
  /** Edits an earlier room of this file held here that the host never had, as documents (the session's `left`). */
  left(): Promise<{ base: PMNode; ours: PMNode } | null>;
  /** What this page tells the room's other editors in passing, and they it (0882): the room's awareness, by field. */
  presence: RoomPresence;
}

/** The room's awareness as an editor's presence (0882): a field told, every page's word of it, and told as any changes. */
export function roomPresence(awareness: Awareness): RoomPresence {
  return {
    tell: (field, value) => awareness.setLocalStateField(field, value),
    told: (field) => {
      const values: unknown[] = [];
      awareness.getStates().forEach((state) => {
        const v = (state as Record<string, unknown> | null)?.[field];
        if (v !== undefined && v !== null) values.push(v);
      });
      return values;
    },
    onTold: (listener) => {
      awareness.on('change', listener);
      return () => awareness.off('change', listener);
    },
  };
}

/** ProseMirror's binding to a room, for documents of a schema. */
export function prosemirrorBinding(conn: RoomConnection, schema: Schema): ProseMirrorBinding {
  const read = (ydoc: Y.Doc) => readDocument(ydoc, schema);
  return {
    plugins: () => [
      ySyncPlugin(conn.doc.getXmlFragment(FRAGMENT)),
      yCursorPlugin(conn.awareness, { cursorBuilder: caretBuilder(conn.awareness), selectionBuilder, awarenessStateFilter: (_own, other) => conn.someoneElse(other) }),
      // Others quietly (0436): a monogram in the margin at their line, their caret only while they type.
      presencePlugin(conn.awareness, (clientId) => conn.someoneElse(clientId)),
      yUndoPlugin(),
      // An edit marked an undo step of its own (0537) never taken back with the edits beside it.
      undoSteps(),
    ],
    undo: (state, dispatch) => (dispatch ? undo(state) : true),
    redo: (state, dispatch) => (dispatch ? redo(state) : true),
    isRemote: (tr) => (tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin === true,
    snapshot: () => read(conn.doc),
    apply: (doc) => conn.transact((ydoc) => updateDocument(ydoc, doc)),
    unsent: () => conn.unsent(read),
    left: () => conn.left(read),
    presence: roomPresence(conn.awareness),
  };
}
