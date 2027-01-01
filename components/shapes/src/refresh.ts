// A template brought up to its shape (1156): what the shape asks that the template lacks, put in by the repairs an open
// document is offered (./repairs.ts), one after another until none is left. A part added where it belongs, the shape's
// fixed words put back, its version said where the template says one. What needs a choice (a field's value, a link) or
// takes something away is left: it is said where the template is open.
import { Transform } from 'prosemirror-transform';
import type { DocumentType } from '@kuraa-writer/format-kit';
import { checkShape, SHAPE_VERSION_FIELD, shapesOf, type Shape } from './contract.js';
import { repaired } from './repairs.js';

/** The most repairs made in one template: each is of one part, and a shape has far fewer. */
const MOST = 200;

/** A template's text as its shapes ask, or null where it already is (or its type has none to ask). `path`: where it is. */
export function upToShape(type: DocumentType, shapes: ReadonlyMap<string, Shape>, path: string, text: string): string | null {
  const { semantics, header } = type;
  if (!semantics || !header) return null;
  const fields = header.read(text) ?? {};
  const own = shapesOf(shapes, { path, fields, type: type.id });
  if (!own.length) return null;
  const parsed = type.parse(text);
  const tr = new Transform(parsed.doc);
  const block = header.block;
  let version: number | null = null;
  const next = (): boolean => {
    for (const shape of own) {
      const { findings } = checkShape(shape, { doc: tr.doc, semantics, ...(block ? { isHeader: (n) => block.is(n) } : {}), fields });
      for (const { repair } of findings) {
        if (repair?.t === 'set-version') version = repair.version;
        else if (repair && repaired(tr, type, shape, repair)) return true;
      }
    }
    return false;
  };
  for (let n = 0; n < MOST && next(); n++);
  if (!tr.docChanged && version === null) return null;
  const body = tr.docChanged ? type.serialize(tr.doc, parsed) : text;
  return version === null ? body : header.write(body, { [SHAPE_VERSION_FIELD]: version });
}
