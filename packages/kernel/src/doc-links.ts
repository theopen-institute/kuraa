// A link to a document by its id (0182): `doc:` and the id its header gives (`kuraa-document-id`), with a heading after
// it where one is named (`doc:k7f3q2#the-harbour`). The address is Kuraa's own, the same in every format that can hold
// a link, so what reads one (the workspace's index, the links component, a format's parser) reads it here.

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
