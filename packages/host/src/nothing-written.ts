// Whether a new document has anything written in it yet (0682): what its file is made for (0097), and what keeps a
// document New file made from being taken away again when it is left empty.
import { DOCUMENT_ID_FIELD, type DocumentType } from '@kuraa-writer/kernel';

/** The fields a document is given whatever is in it (its id, 0182; by its name before 0207 too): never something written. */
const GIVEN = new Set([DOCUMENT_ID_FIELD, 'document-id']);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);

/**
 * Whether `text` has nothing written in it beyond what a new document there began with (`begun`: its folder's
 * template, the fields features give it, or nothing): no title (one typed and taken away again is none), no field
 * set otherwise than it began, no text of its own. Its id is never something written, as every document has one.
 * Where its header cannot be read, something is (nothing is taken for nothing).
 */
export function nothingWritten(type: DocumentType, text: string, begun: string): boolean {
  if (!type.header) return text.trim() === begun.trim();
  const fields = type.header.read(text);
  const began = type.header.read(begun) ?? {};
  if (!fields) return false;
  for (const [key, value] of Object.entries(fields)) {
    if (GIVEN.has(key) || same(value, began[key])) continue;
    if (blank(value) && blank(began[key])) continue;
    return false;
  }
  for (const [key, value] of Object.entries(began)) if (!GIVEN.has(key) && !(key in fields) && !blank(value)) return false;
  const body = type.header.body(text);
  const begunBody = type.header.body(begun);
  if (body.trim() === begunBody.trim()) return true;
  try {
    return type.parse(body).doc.eq(type.parse(begunBody).doc);
  } catch {
    return false;
  }
}
