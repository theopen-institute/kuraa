// Comments (docs/decisions/0082-annotations.md, 0133), a type of annotation on the annotations base
// (docs/decisions/0299-comments-and-coding-on-one-base.md): comments and replies on passages and documents, each
// person's kept in their own file beside the document, never in it. Its host half is here: the workspace's newest
// comments, what a search can be narrowed by of a document's comments, which annotations the base keeps for it on a
// file shown as it is (0202), and documents' comments for a book's Word render (0999: ./sent.ts). Its client half is
// ./client.
import { contribute, contributeOpened, defineHost, DOCUMENT_COMMENTS, ownerOf, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { PROPERTIES, type PropertySource, type PropertyValues } from '@kuraa-writer/search/contract';
import { watchComments } from './notices.js';
import { documentComments } from './sent.js';
import { RECENT } from './routes.js';
import { HOST_KINDS, aboutOf, annotationsDocOf, annotationsOf, creatorOf, findPassage, kindOf, readPage, resolvedIn, resolvingOf, textForFinding, textOf, type Item } from '@kuraa-writer/annotations/contract';

/**
 * What a search can be narrowed by of a document's comments (Search's point, 0218): `comments`, how many comments are on
 * it (threads, not replies; those resolved left out). Everyone's this device holds, read when asked; a file with none
 * has none.
 */
function properties(ctx: WorkspaceContext): PropertySource {
  return {
    properties: [{ key: 'comments', kind: 'number', about: 'how many comments are on it' }],
    async values(paths) {
      const out: PropertyValues = {};
      for (const [doc, pages] of await annotationsOf(ctx, paths)) {
        const items = pages.flat();
        const resolved = resolvedIn(items);
        const n = items.filter((item) => kindOf(item) === 'comment' && !resolved.has(String(item.id))).length;
        if (n) out[doc] = { comments: n };
      }
      return out;
    },
  };
}

/**
 * On a file shown as it is: highlights, comments and replies, and a comment said to be resolved; a reply answers a
 * comment, the others are on a passage, or a comment on an area of a picture (1152).
 */
function takes(item: Item): string | null | undefined {
  if (resolvingOf(item)) return null;
  const kind = kindOf(item);
  if (kind !== 'highlight' && kind !== 'comment' && kind !== 'reply') return undefined;
  const about = aboutOf(item);
  if (kind === 'reply') return about?.kind === 'annotation' ? null : 'A reply answers a comment';
  if (about?.kind === 'passage' || (kind === 'comment' && about?.kind === 'area')) return null;
  return 'A highlight or a comment is on a passage';
}

export const commentsFeature = defineHost({
  id: 'comments',
  contributes: [contribute(HOST_KINDS, { takes }), contributeOpened(PROPERTIES, properties)],
  workspace(ctx) {
    // Others' comments and replies for you, told while Kuraa is not in front (0391).
    const stopWatching = watchComments(ctx);
    return {
      close: stopWatching,
      // Documents' comments as they are sent out with them (0999: a book's, in its Word render).
      contributes: [contribute(DOCUMENT_COMMENTS, documentComments(ctx))],
      routes: [
        // The workspace's newest comments and replies, everyone's, on the documents this device holds.
        route(RECENT, async ({ query }) => {
          const limit = Math.min(query.limit || 50, 200);
          // Each with whose own file it is in (`person`), which says who wrote it (0136); `by` is the name written
          // inside, which proves nothing: for the client to show only where it knows nobody by that ID.
          const out: { path: string; person: string; id: string; kind: string; text: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null }[] = [];
          // Each document's text, read once for everyone's files beside it: a PDF's as its format reads it (0511).
          const texts = new Map<string, Promise<string | null>>();
          for (const p of await ctx.list()) {
            const doc = annotationsDocOf(ctx, p);
            const person = ownerOf(p);
            if (!doc || !person) continue;
            const items = readPage(await ctx.read(p));
            if (!items.length) continue;
            if (!texts.has(doc)) texts.set(doc, textForFinding(ctx, doc));
            const docText = await texts.get(doc)!;
            for (const item of items) {
              const kind = kindOf(item);
              if (kind !== 'comment' && kind !== 'reply') continue;
              const about = aboutOf(item);
              const found = about?.kind === 'passage' && docText !== null ? findPassage(docText, about) : null;
              out.push({ path: doc, person, id: String(item.id), kind, text: textOf(item), by: creatorOf(item), created: String(item.created ?? ''), quote: about?.kind === 'passage' ? about.exact : null, at: found });
            }
          }
          out.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
          return out.slice(0, limit);
        }),
      ],
    };
  },
});

export default commentsFeature;
