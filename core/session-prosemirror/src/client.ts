// ProseMirror's binding to a room on the page (0627): what `room.prosemirror({ schema })` gives an editor (0423 §4: the
// sync, the others' cursors, undo, whether an edit came from the room, the document as the room has it), and what the
// core's rooms read of a room as documents (what was typed and not acknowledged, carried in: 0136). Over the session's
// engine-neutral connection (@kuraa-writer/session/client): its Yjs document and presence.
import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { redo, undo, yCursorPlugin, ySyncPlugin, ySyncPluginKey, yUndoPlugin } from 'y-prosemirror';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { Command, Plugin, Transaction } from 'prosemirror-state';
import { FRAGMENT, ownIn, type FeatureJson, type RoomConnection } from '@kuraa-writer/session/client';
import { positionIn, readDocument, updateDocument } from './index.js';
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

/**
 * What a person did in a room to what a feature keeps of theirs there (0082: a comment of theirs written, changed or
 * removed): the entry as they left it, or null; and where each of its anchors was in the document then.
 */
export interface OwnChange {
  feature: string;
  key: string;
  value: FeatureJson | null;
  at: { [field: string]: { pos: number; assoc: -1 | 1 } };
}

/** Edits made in a room that its host never had: the document without them and with them, and what was done to one's own entries. */
export interface Unsent {
  base: PMNode;
  ours: PMNode;
  own: OwnChange[];
}

/** Who a person is to a feature, whose entries in a room are then theirs; null where it keeps none for them. */
export type WhoIs = (feature: string) => string | null;

type Entries = ReturnType<typeof ownIn>;

/** What differs between a person's entries as the host had them and as they are, their anchors read in `ydoc`, which has the latter. */
function ownChanges(base: Entries, ours: Entries, place: (anchor: FeatureJson) => number | null): OwnChange[] {
  const out: OwnChange[] = [];
  for (const feature of new Set([...Object.keys(base), ...Object.keys(ours)])) {
    const was = base[feature] ?? {};
    const now = ours[feature] ?? {};
    for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
      const value = now[key] ?? null;
      if (JSON.stringify(value) === JSON.stringify(was[key] ?? null)) continue;
      const at: OwnChange['at'] = {};
      for (const [field, v] of Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})) {
        const pos = place(v);
        if (pos !== null) at[field] = { pos, assoc: (v as { assoc?: number }).assoc! < 0 ? -1 : 1 };
      }
      out.push({ feature, key, value, at });
    }
  }
  return out;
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
  /** Edits made here the host has not acknowledged, as documents (the session's `unsent`), and `me`'s own entries. */
  unsent(me: WhoIs): Unsent | null;
  /** Edits an earlier room of this file held here that the host never had, so too (the session's `left`). */
  left(me: WhoIs): Promise<Unsent | null>;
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
  /** A room's document, one's own entries in it, and their anchors' places: read at once, as the room may be let go of after. */
  const readOwn = (me: WhoIs) => (ydoc: Y.Doc) => {
    const own = ownIn(ydoc, me);
    const places = new Map<FeatureJson, number | null>();
    for (const e of Object.values(own).flatMap((entries) => Object.values(entries))) {
      if (e && typeof e === 'object' && !Array.isArray(e)) for (const v of Object.values(e)) places.set(v, positionIn(ydoc, schema, v));
    }
    return { doc: read(ydoc), own, place: (anchor: FeatureJson) => places.get(anchor) ?? null };
  };
  const changed = (x: { base: ReturnType<ReturnType<typeof readOwn>>; ours: ReturnType<ReturnType<typeof readOwn>> } | null): Unsent | null =>
    x && { base: x.base.doc, ours: x.ours.doc, own: ownChanges(x.base.own, x.ours.own, x.ours.place) };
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
    unsent: (me) => changed(conn.unsent(readOwn(me))),
    left: async (me) => changed(await conn.left(readOwn(me))),
    presence: roomPresence(conn.awareness),
  };
}
