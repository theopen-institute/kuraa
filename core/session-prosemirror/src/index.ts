// ProseMirror's binding to the session's rooms (0627, 0423 §4: `room.prosemirror({ schema })` is the core's, its one
// copy of y-prosemirror): a document of a schema written into a room's Yjs document (an XML fragment under FRAGMENT)
// and read back, and anchors, places in it that move with everyone's typing (0082), made and read as ProseMirror's
// positions. The same on the host and in a browser: nothing here needs a view. The page's half (the editor's plugins)
// is ./client; the host's (rooms' states) ./server.
//
// y-prosemirror maps between Yjs and ProseMirror positions through an editor's binding, which the host has none of.
// Here a position is found by walking the fragment, sizing each element as ProseMirror would (a leaf 1, any other node
// its content and two), from the schema.
import * as Y from 'yjs';
import { prosemirrorToYXmlFragment, updateYFragment, yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { FRAGMENT, type FeatureJson, type RoomContent } from '@kuraa-writer/session/content';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Yjs types its nodes loosely
type YType = Y.AbstractType<any>;

/** ProseMirror's size of each node of a fragment, from the schema, remembered for one use. */
function sizer(schema: Schema): (t: YType) => number {
  const cache = new Map<YType, number>();
  const size = (t: YType): number => {
    if (t instanceof Y.XmlText) return t.length;
    const known = cache.get(t);
    if (known !== undefined) return known;
    const el = t as Y.XmlElement;
    let s: number;
    if (schema.nodes[el.nodeName]?.isLeaf) s = 1;
    else {
      s = 2;
      for (const c of el.toArray()) s += size(c as YType);
    }
    cache.set(t, s);
    return s;
  };
  return size;
}

/** The Yjs type and index a ProseMirror position is at, inside `parent` (whose content starts at 0). */
function locate(parent: Y.XmlFragment | Y.XmlElement, pos: number, size: (t: YType) => number): { type: YType; index: number } {
  let offset = 0;
  const kids = parent.toArray() as YType[];
  for (let i = 0; i < kids.length; i++) {
    const c = kids[i]!;
    if (c instanceof Y.XmlText) {
      const len = c.length;
      if (pos <= offset + len) return { type: c, index: pos - offset };
      offset += len;
      continue;
    }
    const s = size(c);
    if (pos <= offset) return { type: parent as YType, index: i };
    if (pos < offset + s) {
      // Inside it: in its content, unless it is a leaf (then before it).
      if (s === 1) return { type: parent as YType, index: i };
      const inner = Math.min(Math.max(pos - offset - 1, 0), s - 2);
      return locate(c as Y.XmlElement, inner, size);
    }
    offset += s;
  }
  return { type: parent as YType, index: kids.length };
}

/** An anchor at a ProseMirror position of a room's document. */
export function anchorIn(ydoc: Y.Doc, schema: Schema, pos: number, assoc: -1 | 1 = 1): FeatureJson {
  const fragment = ydoc.getXmlFragment(FRAGMENT);
  const at = locate(fragment, Math.max(0, pos), sizer(schema));
  const rel = Y.createRelativePositionFromTypeIndex(at.type, at.index, assoc < 0 ? -1 : 0);
  return Y.relativePositionToJSON(rel) as FeatureJson;
}

/** Where an anchor is in a room's document, as a ProseMirror position; null if it is not an anchor, or what it was at is gone. */
export function positionIn(ydoc: Y.Doc, schema: Schema, anchor: FeatureJson): number | null {
  if (!anchor || typeof anchor !== 'object' || Array.isArray(anchor)) return null;
  let abs: Y.AbsolutePosition | null;
  try {
    abs = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(anchor), ydoc);
  } catch {
    return null;
  }
  if (!abs) return null;
  const fragment = ydoc.getXmlFragment(FRAGMENT);
  const size = sizer(schema);
  let t = abs.type as YType;
  let pos = 0;
  if (t instanceof Y.XmlText) pos = abs.index;
  else {
    const kids = (t as Y.XmlElement).toArray() as YType[];
    for (let i = 0; i < abs.index && i < kids.length; i++) pos += size(kids[i]!);
  }
  while (t !== (fragment as YType)) {
    if (!t._item || t._item.deleted) return null;
    const parent = t._item.parent as YType | null;
    if (!parent || !(parent instanceof Y.XmlElement || parent instanceof Y.XmlFragment)) return null;
    let before = 0;
    for (const k of parent.toArray() as YType[]) {
      if (k === t) break;
      before += size(k);
    }
    pos += before + (t instanceof Y.XmlText ? 0 : 1);
    t = parent;
  }
  return pos;
}

/** A room's document as ProseMirror's, of a schema. */
export function readDocument(ydoc: Y.Doc, schema: Schema): PMNode {
  return yXmlFragmentToProseMirrorRootNode(ydoc.getXmlFragment(FRAGMENT), schema);
}

/** Make a document the room's, as a minimal difference (within a transaction of the caller's: who makes the edit). */
export function updateDocument(ydoc: Y.Doc, doc: PMNode): void {
  updateYFragment(ydoc, ydoc.getXmlFragment(FRAGMENT), doc, { mapping: new Map(), isOMark: new Map() });
}

const contents = new WeakMap<Schema, RoomContent<PMNode>>();

/** ProseMirror's binding to rooms, for documents of a schema: one for each schema. */
export function roomContent(schema: Schema): RoomContent<PMNode> {
  let c = contents.get(schema);
  if (!c) {
    c = {
      seed: (ydoc, doc) => void prosemirrorToYXmlFragment(doc, ydoc.getXmlFragment(FRAGMENT)),
      update: updateDocument,
      read: (ydoc) => readDocument(ydoc, schema),
      anchorAt: (ydoc, pos, assoc) => anchorIn(ydoc, schema, pos, assoc),
      positionOf: (ydoc, anchor) => positionIn(ydoc, schema, anchor),
    };
    contents.set(schema, c);
  }
  return c;
}
