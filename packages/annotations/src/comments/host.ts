// Comments' host half (docs/decisions/0082-annotations.md; a type of annotation on the base,
// docs/decisions/0290-comments-and-coding-on-one-base.md): the workspace's newest comments, what a search can be
// narrowed by of a document's comments, and which annotations it takes on a file shown as it is (0202).
import { ownerOf, type FeatureContext, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import type { PropertySource, PropertyValues } from '@kuraa/search/contract';
import { aboutOf, creatorOf, findPassage, kindOf, readPage, textOf, type Item } from '../format.js';
import { annotationsOf, type HostKind } from '../host-kind.js';

/**
 * What a search can be narrowed by of a document's comments (Search's point, 0218): `comments`, how many comments are on
 * it (threads, not replies). Everyone's this device holds, read when asked; a file with none has none.
 */
function properties(ctx: FeatureContext): PropertySource {
  return {
    properties: [{ key: 'comments', kind: 'number', about: 'how many comments are on it' }],
    async values(paths) {
      const out: PropertyValues = {};
      for (const [doc, pages] of await annotationsOf(ctx, paths)) {
        const n = pages.flat().filter((item) => kindOf(item) === 'comment').length;
        if (n) out[doc] = { comments: n };
      }
      return out;
    },
  };
}

/** On a file shown as it is: highlights, comments and replies; a reply answers a comment, the others are on a passage. */
function takes(item: Item): string | null | undefined {
  const kind = kindOf(item);
  if (kind !== 'highlight' && kind !== 'comment' && kind !== 'reply') return undefined;
  const about = aboutOf(item);
  if (kind === 'reply' ? about?.kind !== 'annotation' : about?.kind !== 'passage') return kind === 'reply' ? 'A reply answers a comment' : 'A highlight or a comment is on a passage';
  return null;
}

export const commentsHost: HostKind = {
  id: 'comments',
  properties,
  takes,
  open(ctx) {
    return {
      routes: [
        {
          // The workspace's newest comments and replies, everyone's, on the documents this device holds.
          method: 'GET',
          path: 'recent',
          async handle({ query }): Promise<FeatureResponse> {
            const limit = Math.min(Number(query.get('limit')) || 50, 200);
            // Each with whose own file it is in (`person`), which says who wrote it (0136); `by` is the name written
            // inside, which proves nothing: for the client to show only where it knows nobody by that ID.
            const out: { path: string; person: string; id: string; kind: string; text: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null }[] = [];
            for (const p of await ctx.list()) {
              const doc = ctx.documentOf(p);
              const person = ownerOf(p);
              if (!doc || !person) continue;
              const items = readPage(await ctx.read(p));
              if (!items.length) continue;
              const docText = await ctx.read(doc);
              for (const item of items) {
                const kind = kindOf(item);
                if (kind !== 'comment' && kind !== 'reply') continue;
                const about = aboutOf(item);
                const found = about?.kind === 'passage' && docText !== null ? findPassage(docText, about) : null;
                out.push({ path: doc, person, id: String(item.id), kind, text: textOf(item), by: creatorOf(item), created: String(item.created ?? ''), quote: about?.kind === 'passage' ? about.exact : null, at: found });
              }
            }
            out.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
            return { body: out.slice(0, limit) as unknown as Json };
          },
        },
      ],
    };
  },
};
