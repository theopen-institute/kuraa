// Links between documents (docs/decisions/0182-links-between-documents.md): what
// other components may rely on. A document's permanent id is a field of its
// header (`kuraa-document-id`; `document-id` before 0207, still read); a link
// names it (`<doc:k7f3q2>`, `[words](doc:k7f3q2)`), and where the document is
// and what it is called are looked up, never written into the link.
//
// The id, the field it is kept in and a link's address are the workspace's, as
// the core's index and imports read them too: @kuraa-writer/feature-kit/workspace
// gives them (`DOCUMENT_ID_FIELD`, `documentIdIn`, `documentIdFields`,
// `newDocumentId`, `documentHref`; 0426, H3). Here is what is Links' own: how a
// link names a heading, and what its host half says of where each id is.

/**
 * An identifier made from words, as pandoc's auto_identifiers makes one (Pandoc's Markdown, not GitHub's):
 * a heading's, which a link may name after its document's id (`doc:k7f3q2#the-harbour`).
 */
export function pandocIdentifier(words: string): string {
  // By code point, not UTF-16 unit, so that a letter beyond the Basic Multilingual Plane is kept, as pandoc keeps it.
  const kept = [...words]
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
