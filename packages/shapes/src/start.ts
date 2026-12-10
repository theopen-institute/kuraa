// What a new document of a shape begins with (0586 §8, 0591 §1–2), as its type writes it: its header's fields (the
// field the shape applies by, where it is begun from a shape by name; `shape-version` where it records one) and its
// required parts, no title. Shared by Shapes' service (`starter`), which Templates asks for a draft's text.
import type { DocumentType } from '@kuraa-writer/format-kit';
import { starterBlocks, starterFields, type Shape } from '@kuraa-writer/format-kit/shapes';
import { shapesOf } from './contract.js';

/** The field a shape applies to documents by, and its value (the first it names), or null where it applies otherwise. */
export function fieldOf(shape: Shape): { field: string; is: string } | null {
  for (const a of shape.applies) if ('field' in a) return a;
  return null;
}

/** Whether a shape asks anything of a new document: a field, or a part it requires. */
const asksOf = (shape: Shape, type: Pick<DocumentType, 'semantics'>) =>
  Object.keys(starterFields(shape)).length > 0 || (!!type.semantics?.make && starterBlocks(shape, type.semantics.make).length > 0);

/**
 * A new document's text from a shape: `fields` (and its own starter fields) in its header, its required parts after,
 * as `type` writes them; null where the type has no header, or there is nothing to begin with.
 */
export function starterText(type: Pick<DocumentType, 'header' | 'schema' | 'serialize' | 'semantics'>, shape: Shape, fields: Record<string, unknown> = {}): string | null {
  if (!type.header) return null;
  const all = { ...fields, ...starterFields(shape) };
  const make = type.semantics?.make;
  const blocks = make ? starterBlocks(shape, make) : [];
  const body = blocks.length ? `${type.serialize(type.schema.topNodeType.create(null, blocks)).trim()}\n` : '';
  const head = Object.keys(all).length ? type.header.write('', all) : '';
  if (!head && !body) return null;
  return head ? (body ? type.header.withBody(head, body) : head) : body;
}

/**
 * What a new document at `path` of `type` begins with (0591): of the shape named (`id`), the field it applies by set;
 * else of the first shape applying to it by where it is (its folder or type: a draft has no header to read a field
 * from) that asks anything of it. Null for nothing.
 */
export function starterFor(shapes: ReadonlyMap<string, Shape>, path: string, type: Pick<DocumentType, 'id' | 'header' | 'schema' | 'serialize' | 'semantics'>, id?: string): string | null {
  if (id !== undefined) {
    const shape = shapes.get(id);
    if (!shape) return null;
    const by = fieldOf(shape);
    return starterText(type, shape, by ? { [by.field]: by.is } : {});
  }
  const shape = shapesOf(shapes, { path, fields: {}, type: type.id }).find((s) => asksOf(s, type));
  return shape ? starterText(type, shape) : null;
}
