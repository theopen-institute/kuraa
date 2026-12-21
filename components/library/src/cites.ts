// What a search can be narrowed by of a document's citations (Search's point, 0218; 0988): `cites`, the citation keys
// it cites (`[see @hall2017, p. 3]`, `@hall2017`), as its type parses them. Read from the documents this device holds,
// when asked; nothing indexed or kept.
import type { DocumentType } from '@kuraa-writer/feature-kit';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import type { PropertySource, PropertyValues } from '@kuraa-writer/search/contract';

/** A document larger than this is not read for its citations (a book's worth of text). */
const MAX_BYTES = 4_000_000;

type Doc = ReturnType<DocumentType['parse']>['doc'];

/**
 * A key cited in a citation's Markdown (`[see @a, p. 3; -@b]`, `@a [p. 3]`, `@{odd key}`), as Pandoc reads one (format-pandoc's
 * CITATION_KEY: a letter, digit or _, then those and punctuation inside it), after the citation's start, a space, `[` or `;`.
 * Read here, not from format-pandoc's contract, which depends on the Library's.
 */
const CITED = /(?:^|[\s[;])-?@(\{[^{}\n]+\}|[\p{L}\p{N}_](?:[\p{L}\p{N}_]|[:.#$%&\-+?<>~/](?=[\p{L}\p{N}_]))*)/gu;

/** The keys a citation's Markdown cites. */
export const keysOfCitation = (text: string): string[] => [...text.matchAll(CITED)].map((m) => (m[1]!.startsWith('{') ? m[1]!.slice(1, -1) : m[1]!));

/** The keys a parsed document cites, each once, sorted: its citations' (Pandoc's, a node of their own), wherever they are. */
export function citedKeys(doc: Doc): string[] {
  const keys = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name !== 'citation') return true;
    for (const key of keysOfCitation(String(node.attrs.text ?? ''))) keys.add(key);
    return false;
  });
  return [...keys].sort();
}

/** The Library's property for a search: what each asked document cites, read as it is now (open, its room's text). */
export function citeProperties(ctx: WorkspaceContext): PropertySource {
  return {
    properties: [{ key: 'cites', kind: 'tags', about: 'a reference it cites, by its key' }],
    async values(paths) {
      const out: PropertyValues = {};
      for (const path of paths) {
        const type = ctx.typeOf(path);
        if (!type || ctx.belongsTo(path) !== null) continue;
        const text = (await ctx.live(path)) ?? (await ctx.read(path, { maxBytes: MAX_BYTES }));
        // No @, no citation: not parsed.
        if (text === null || !text.includes('@')) continue;
        const keys = citedKeys(type.parse(text).doc);
        if (keys.length) out[path] = { cites: keys };
      }
      return out;
    },
  };
}
