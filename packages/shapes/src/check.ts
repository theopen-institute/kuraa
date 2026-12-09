// A document checked against the shapes that apply to it, on the page (0586 §5): its header's fields read through its
// type, the shapes known (./store.ts) chosen by them, and format-kit's checker run over its tree, a link followed to
// the document it names among those known. Shared by the line under the title (./ShapeLine.vue) and the editor's
// guard, cues and fields (./editor.ts).
import type { Node } from 'prosemirror-model';
import type { DocumentType } from '@kuraa-writer/format-kit';
import { documentIdOf } from '@kuraa-writer/format-kit';
import { checkShape, type Shape, type ShapeResult } from '@kuraa-writer/format-kit/shapes';
import { shapesOf } from './contract.js';
import { known, type ShapesKnown } from './store.js';

export interface Checked {
  shape: Shape;
  result: ShapeResult;
}

/** A document's header fields, as its type reads its header block. */
export function fieldsOf(type: DocumentType, doc: Node): Record<string, unknown> {
  const block = type.header?.block;
  let fields: Record<string, unknown> = {};
  if (block) doc.forEach((n) => {
    if (block.is(n)) fields = block.read(n) ?? {};
  });
  return fields;
}

/** The document checked against each shape that applies to it (or those given), as it is in `doc`. */
export function checkDocument(type: DocumentType, doc: Node, path: string, o: { k?: ShapesKnown; shapes?: readonly Shape[] } = {}): { fields: Record<string, unknown>; checked: Checked[] } {
  const sem = type.semantics;
  const k = o.k ?? known.value;
  const fields = fieldsOf(type, doc);
  if (!sem) return { fields, checked: [] };
  const block = type.header?.block;
  const lookup = (target: string) => {
    const id = documentIdOf(target);
    const d = id ? k.byId.get(id) : k.byPath.get(target);
    return d ? { shapes: d.shapes } : null;
  };
  const shapes = o.shapes ?? shapesOf(k.shapes, { path, fields, type: type.id });
  return {
    fields,
    checked: shapes.map((shape) => ({
      shape,
      result: checkShape(shape, { doc, semantics: sem, isHeader: block ? (n) => block.is(n) : undefined, fields, lookup, shapeName: (id) => k.shapes.get(id)?.name }),
    })),
  };
}
