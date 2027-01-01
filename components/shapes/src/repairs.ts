// A finding's repair as an edit (0586 §5): a section added where it belongs, with its heading's id; a shape's fixed
// words put back over what was written there. Made by the type's semantics, in its schema; offered under the title
// (./ShapeLine.vue) and in place (./editor.ts), done only when pressed; and in a template brought up to its shape
// (./refresh.ts).
import type { EditorState, Transaction } from 'prosemirror-state';
import type { Transform } from 'prosemirror-transform';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { Shape, ShapeRepair } from './contract.js';

/** What a repair changes in the document `tr` has, or null where the type cannot make it (or it is a field's). */
export function repaired<T extends Transform>(tr: T, type: Pick<DocumentType, 'semantics'>, shape: Shape, r: ShapeRepair): T | null {
  const make = type.semantics?.make;
  const size = tr.doc.content.size;
  if (r.t === 'add-section') {
    const part = shape.parts[r.part];
    const node = make?.heading?.(r.level, r.heading, part?.kind === 'section' ? (part.heading.id ?? undefined) : undefined);
    return node ? tr.insert(Math.min(r.at, size), node) : null;
  }
  if (r.t === 'restore-text') {
    const node = make?.paragraph?.(r.text);
    return node ? tr.replaceWith(Math.min(r.from, size), Math.min(r.to, size), node) : null;
  }
  return null;
}

/** The edit a repair makes in an editor's document as it is now, or null where there is none (repaired). */
export function repairEdit(state: EditorState, type: DocumentType, shape: Shape, r: ShapeRepair): Transaction | null {
  return repaired(state.tr, type, shape, r)?.scrollIntoView() ?? null;
}
