// A finding's repair as an edit (0586 §5): a section added where it belongs, with its heading's id; a shape's fixed
// words put back over what was written there. Made by the type's semantics, in its schema; offered under the title
// (./ShapeLine.vue) and in place (./editor.ts), done only when pressed.
import type { EditorState, Transaction } from 'prosemirror-state';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { Shape, ShapeRepair } from '@kuraa-writer/format-kit/shapes';

/** The edit a repair makes in the document as it is now, or null where the type cannot make it (or it is a field's). */
export function repairEdit(state: EditorState, type: DocumentType, shape: Shape, r: ShapeRepair): Transaction | null {
  const make = type.semantics?.make;
  const size = state.doc.content.size;
  if (r.t === 'add-section') {
    const part = shape.parts[r.part];
    const node = make?.heading?.(r.level, r.heading, part?.kind === 'section' ? (part.heading.id ?? undefined) : undefined);
    return node ? state.tr.insert(Math.min(r.at, size), node).scrollIntoView() : null;
  }
  if (r.t === 'restore-text') {
    const node = make?.paragraph?.(r.text);
    return node ? state.tr.replaceWith(Math.min(r.from, size), Math.min(r.to, size), node).scrollIntoView() : null;
  }
  return null;
}
