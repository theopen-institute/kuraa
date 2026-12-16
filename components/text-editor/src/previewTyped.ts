// What was typed in a document's preview while its room connected (0653), carried into the room once it is there: made
// as it was typed where the room holds the file it was typed in (almost always), else merged into what the room holds,
// as edits a replaced room never had are (0136, the core's carry.ts).
import { mergeWords, type DocumentType, type MergeSide } from '@kuraa-writer/format-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** What was typed: the document as the preview's text read (`base`), and as it was when the room was there (`ours`). */
export interface PreviewTyped {
  base: PMNode;
  ours: PMNode;
}

/**
 * The document the room should hold with what was typed in it (`room`: what it holds now): the preview's own where the
 * room holds what the preview was drawn from; else what was typed merged into the room's, as merges are made (0025); null
 * where there is nothing to make, or both changed the same words otherwise (a format with no merge of its own): the room's
 * is kept then, as it may hold someone's words.
 */
export function typedInto(type: DocumentType, typed: PreviewTyped, room: PMNode, sides: [MergeSide, MergeSide]): PMNode | null {
  if (room.eq(typed.base)) return typed.ours;
  const b = type.serialize(typed.base);
  const o = type.serialize(typed.ours);
  if (o === b) return null;
  const t = type.serialize(room);
  const merged = type.merge ? type.merge(b, o, t, sides).text : mergeWords(b, o, t);
  return merged === null || merged === t ? null : type.parse(merged).doc;
}

/** Make the view's document `to`, changing only what differs (so the room is told only that): one transaction. */
export function makeDocument(view: EditorView, to: PMNode): void {
  const now = view.state.doc;
  const start = now.content.findDiffStart(to.content);
  if (start === null) return;
  let { a, b } = now.content.findDiffEnd(to.content)!;
  // Where the same content repeats, the start and the end found can cross: widened to meet.
  const overlap = start - Math.min(a, b);
  if (overlap > 0) {
    a += overlap;
    b += overlap;
  }
  view.dispatch(view.state.tr.replace(start, a, to.slice(start, b)));
}

/** Put the cursor where it was in the preview (`anchor`, `head`), as near as the document now allows. */
export function placeCursor(view: EditorView, at: { anchor: number; head: number }): void {
  const doc = view.state.doc;
  const clamp = (p: number) => Math.max(0, Math.min(p, doc.content.size));
  let selection: Selection;
  try {
    selection = TextSelection.between(doc.resolve(clamp(at.anchor)), doc.resolve(clamp(at.head)));
  } catch {
    selection = Selection.atStart(doc);
  }
  view.dispatch(view.state.tr.setSelection(selection));
}
