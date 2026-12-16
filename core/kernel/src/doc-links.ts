// A link to a document by its id (0182): `doc:` and the id its header gives (`kuraa-document-id`), with a heading after
// it where one is named (`doc:k7f3q2#the-harbour`). The address is Kuraa's own, the same in every format that can hold
// a link, so what reads one (the workspace's index, the links component, a format's parser) reads it here; and the
// header field the id is kept in, and a new id, which the index, imports and the links component read and make alike
// (from Links' contract, 0426 H3).
import { fieldIn, writingFields } from './fields.js';

/** What a link to a document by its id begins with. @since feature-kit 5.0 */
export const DOC_SCHEME = 'doc:';
/** A document's id, as a link may name it. @since feature-kit 5.0 */
export const DOCUMENT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
/** A heading's identifier, as a link to a document may name one after its id (`doc:k7f3q2#the-harbour`). */
export const HEADING_ANCHOR = /^[^\s#<>()[\]"'`\\]{1,200}$/u;

/** The document a link's address names, and the heading in it, if one (`doc:k7f3q2#the-harbour`); null for any other address. @since feature-kit 5.0 */
export function documentLinkOf(href: unknown): { id: string; anchor: string | null } | null {
  const u = String(href ?? '').trim();
  if (u.slice(0, DOC_SCHEME.length).toLowerCase() !== DOC_SCHEME) return null;
  const [id = '', anchor, more] = u.slice(DOC_SCHEME.length).split('#');
  if (!DOCUMENT_ID.test(id) || more !== undefined) return null;
  if (anchor === undefined) return { id, anchor: null };
  return HEADING_ANCHOR.test(anchor) ? { id, anchor } : null;
}

/** The id a link's address names (`doc:k7f3q2` → `k7f3q2`), or null for any other address. @since feature-kit 5.0 */
export function documentIdOf(href: unknown): string | null {
  return documentLinkOf(href)?.id ?? null;
}

/** The address of a link to the document with this id (`k7f3q2` → `doc:k7f3q2`). @since feature-kit 5.0 */
export const documentHref = (id: string): string => `${DOC_SCHEME}${id}`;

/** The header field a document's id is kept in (0207: one of Kuraa's own; `document-id` before, still read). @since feature-kit 5.0 */
export const DOCUMENT_ID_FIELD = 'kuraa-document-id';

/**
 * The id a header's fields give a document, by the field's name now or before 0207 (YAML reads an id of digits as a
 * number); null where it has none, or none a link could name. @since feature-kit 5.0
 */
export function documentIdIn(fields: Record<string, unknown> | null | undefined): string | null {
  const v = fieldIn(fields, DOCUMENT_ID_FIELD);
  const id = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : '';
  return DOCUMENT_ID.test(id) ? id : null;
}

/** The header fields giving a document this id: by the field's name now, its name before 0207 taken away. @since feature-kit 5.0 */
export const documentIdFields = (id: string): Record<string, string | null> => writingFields({ [DOCUMENT_ID_FIELD]: id });

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A new document id: eight lowercase letters and digits, at random (36⁸, about 2.8 × 10¹²). @since feature-kit 5.0 */
export function newDocumentId(): string {
  const bytes = new Uint8Array(8);
  let out = '';
  // A byte is one of 256; 252 (7 × 36) of them map evenly onto 36 characters, so the four from 252 up are passed over.
  while (out.length < 8) {
    globalThis.crypto.getRandomValues(bytes);
    for (const b of bytes) if (b < 252 && out.length < 8) out += ID_ALPHABET[b % 36];
  }
  return out;
}
