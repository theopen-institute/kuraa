// Documents' comments as they are sent out with them, read on the host (0999: a book's documents' comments, in its
// Word render, and a document's own, 1118; the core's `kuraa.document-comments`). As the panel sends one document's (0216): each comment or
// highlight, on its passage or the whole document, with its replies after it; a highlight with nothing written marked
// so, for the renderer to leave out; a resolved thread said to be, for Word to fold away as the panel does. Everyone's
// this device holds, each by whose own file it is in, by the name the workspace knows them by (0136), else the name
// written in it, dated as it was made.
import { ownerOf, type DocumentComments, type WorkspaceContext } from '@kuraa-writer/host-kit';
import type { SentComment } from '@kuraa-writer/feature-kit';
import { aboutOf, annotationsDocOf, authorOf, kindOf, readPage, resolvedIn, shownText, textOf, type Item } from '@kuraa-writer/annotations/contract';

/** One annotation read, with whose file it is in. */
interface Read {
  item: Item;
  owner: string | null;
}

/** A document's threads from everyone's annotations on it, as they are sent (see the top of this file). */
export function threadsOf(everyone: readonly Read[], names: { readonly [person: string]: string }, of?: string): SentComment[] {
  // Only one person's (1118), as the panel's *Only yours* shows them; whether resolved, by everyone's word.
  const all = of === undefined ? everyone : everyone.filter((r) => r.owner === of);
  const by = (r: Read) => authorOf(r.item, r.owner, (p) => names[p]).name;
  const created = (r: Read) => String(r.item.created ?? '');
  const dated = (r: Read) => (created(r) ? { date: created(r) } : {});
  const replies = new Map<string, Read[]>();
  for (const r of all) {
    const about = aboutOf(r.item);
    if (kindOf(r.item) === 'reply' && about?.kind === 'annotation') replies.set(about.id, [...(replies.get(about.id) ?? []), r]);
  }
  const where = (r: Read) => {
    const about = aboutOf(r.item);
    return about?.kind === 'passage' ? (about.start ?? Infinity) : -1;
  };
  const resolved = resolvedIn(everyone.map((r) => r.item));
  return all
    .filter((r) => kindOf(r.item) === 'comment' || kindOf(r.item) === 'highlight')
    .sort((a, b) => where(a) - where(b) || created(a).localeCompare(created(b)))
    .map((r) => {
      const about = aboutOf(r.item);
      const text = textOf(r.item);
      return {
        quote: about?.kind === 'passage' && about.exact ? { exact: about.exact, prefix: about.prefix, suffix: about.suffix } : null,
        by: by(r),
        text: text || shownText(r.item),
        ...(kindOf(r.item) === 'highlight' && !text ? { highlightOnly: true } : {}),
        ...dated(r),
        ...(resolved.has(String(r.item.id)) ? { resolved: true } : {}),
        replies: (replies.get(String(r.item.id)) ?? []).sort((x, y) => created(x).localeCompare(created(y))).map((x) => ({ by: by(x), text: shownText(x.item), ...dated(x) })),
      };
    });
}

/** The comments on the documents asked for, everyone's this device holds or one person's (the core's `kuraa.document-comments`). */
export function documentComments(ctx: WorkspaceContext): DocumentComments {
  return {
    async comments(paths, names, of) {
      const wanted = new Set(paths);
      const read = new Map<string, Read[]>();
      for (const p of await ctx.list()) {
        const doc = annotationsDocOf(ctx, p);
        if (!doc || !wanted.has(doc)) continue;
        const owner = ownerOf(p);
        read.set(doc, [...(read.get(doc) ?? []), ...readPage(await ctx.read(p)).map((item) => ({ item, owner }))]);
      }
      const out: { [path: string]: SentComment[] } = {};
      for (const [doc, all] of read) {
        const threads = threadsOf(all, names, of);
        if (threads.length) out[doc] = threads;
      }
      return out;
    },
  };
}
