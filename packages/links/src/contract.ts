// Links between documents (docs/decisions/0182-links-between-documents.md): what
// other components may rely on. A document's permanent id is a field of its
// header (`kuraa-document-id`; `document-id` before 0207, still read); a link
// names it (`<doc:k7f3q2>`, `[words](doc:k7f3q2)`), and where the document is
// and what it is called are looked up, never written into the link.

import { DOCUMENT_ID, DOC_SCHEME, fieldIn, writingFields } from '@kuraa-writer/feature-kit/workspace';

/** The header field a document's id is kept in (0207: one of Kuraa's own; `document-id` before, still read). */
export const ID_FIELD = 'kuraa-document-id';

/** The header fields giving a document this id: by the field's name now, its name before 0207 taken away. */
export const idFields = (id: string): Record<string, string | null> => writingFields({ [ID_FIELD]: id });

/** What a link's address begins with (a document by its id), and a document's id as a link names one: the kernel's. */
export { DOC_SCHEME, DOCUMENT_ID } from '@kuraa-writer/feature-kit/workspace';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A new id: eight lowercase letters and digits, at random (36⁸, about 2.8 × 10¹²). */
export function newDocumentId(): string {
  const bytes = new Uint8Array(8);
  let out = '';
  // A byte is one of 256; 252 (7 × 36) of them map evenly onto 36 characters, so the four from 252 up are passed over.
  while (out.length < 8) {
    globalThis.crypto.getRandomValues(bytes);
    for (const b of bytes) if (b < 252 && out.length < 8) out += ALPHABET[b % 36];
  }
  return out;
}

/** The id a header's fields give a document, or null (none, or not one a link could name). */
export function idInHeader(fields: Record<string, unknown> | null | undefined): string | null {
  const v = fieldIn(fields, ID_FIELD);
  const id = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : '';
  return DOCUMENT_ID.test(id) ? id : null;
}

/** The address of a link to the document with this id. */
export const docHref = (id: string): string => `${DOC_SCHEME}${id}`;

/**
 * An identifier made from words, as pandoc's auto_identifiers makes one (Pandoc's Markdown, not GitHub's):
 * a heading's, which a link may name after its document's id (`doc:k7f3q2#the-harbour`).
 */
export function pandocIdentifier(words: string): string {
  const kept = words
    .split('')
    .filter((c) => /[\p{L}\p{N}_\-. \t\n]/u.test(c))
    .join('')
    .replace(/[ \t\n]+/g, '-')
    .toLocaleLowerCase();
  const first = kept.search(/\p{L}/u);
  return first < 0 ? 'section' : kept.slice(first);
}

/**
 * Where each id is, as the host half says (`GET ids`): the path of the document
 * that carries it; the title of each such document as its header says now (null
 * where it has none); and, where more than one carries the same id (a copy made
 * outside the app), all of them, the one a link goes to first.
 */
export interface IdLookup {
  ids: { [id: string]: string };
  titles: { [path: string]: string | null };
  twice: { [id: string]: string[] };
  /** Each such document's headings (a link may go to one: `doc:k7f3q2#the-harbour`), with their lines in the file. */
  headings?: { [path: string]: { anchor: string; text: string; line: number | null }[] };
  /** What its headings were renamed from, as this device saw them reworded: a link naming one still goes to it. */
  aliases?: { [path: string]: { [from: string]: string } };
}
