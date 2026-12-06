// Comments told while Kuraa is not in front (0391: the `comments` notice): from what comes in from another device (a
// merge), someone else's comment on a document of yours, or their reply to a comment of yours. A document is yours
// where you have worked on it on this device (its edits saved here, remembered) or have comments on it yourself; a
// comment is yours where it is in your own file (0136), never by the name written in it.
import type { WorkspaceContext, Notice } from '@kuraa-writer/feature-kit/host';
import { aboutOf, annotationsDocOf, creatorOf, EXTENSION, kindOf, readPage, SUFFIX, textOf, type Item } from '@kuraa-writer/annotations/contract';
import { ownerOf } from '@kuraa-writer/feature-kit/host';

/** Documents worked on here, remembered for this (the feature's store): the newest last, at most this many. */
const MINE_MOST = 500;
const MINE = 'notice-documents';

/** What a document's new comments say, as one notice: who, how many, the first's words. */
export interface NewOnDocument {
  doc: string;
  /** Replies to yours, and comments by others on a document of yours; each by the name written in it. */
  replies: { by: string; text: string }[];
  comments: { by: string; text: string }[];
}

/** The notice for a document's new comments and replies, or null where there are none for you. */
export function noticeFor(n: NewOnDocument): Notice | null {
  const name = n.doc.slice(n.doc.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '') || n.doc;
  const first = n.replies[0] ?? n.comments[0];
  if (!first) return null;
  const count = n.replies.length + n.comments.length;
  const who = first.by || 'Someone';
  const title =
    count > 1 ? `${count} new comments on ${name}` : n.replies.length ? `${who} replied to your comment on ${name}` : `${who} commented on ${name}`;
  const words = first.text.trim();
  return { kind: 'comments', title, ...(words ? { body: words.length > 300 ? `${words.slice(0, 299)}…` : words } : {}), path: n.doc, tag: `comments:${n.doc}` };
}

/** The items of `after` not in `before`, by id. */
export function added(before: readonly Item[], after: readonly Item[]): Item[] {
  const had = new Set(before.map((i) => String(i.id)));
  return after.filter((i) => !had.has(String(i.id)));
}

/** Watch what comes in, and tell of others' comments and replies for you. Returns how to stop. */
export function watchComments(ctx: WorkspaceContext): () => void {
  let mine: string[] | null = null;
  const remembered = async () => (mine ??= ((await ctx.kept(MINE).json().catch(() => null)) as string[] | null) ?? []);
  const stopSave = ctx.on('save', async ({ path }) => {
    const list = await remembered();
    if (list[list.length - 1] === path) return;
    mine = [...list.filter((p) => p !== path), path].slice(-MINE_MOST);
    await ctx.kept(MINE).setJson(mine);
  });
  const stopMerge = ctx.on('merge', async ({ from, paths }) => {
    const me = ctx.me();
    // The first sync of a workspace brings everything: none of it is news.
    if (!me || !from) return;
    const theirs = paths.filter((p) => {
      const owner = annotationsDocOf(ctx, p) ? ownerOf(p) : null;
      return owner && owner !== me;
    });
    if (!theirs.length) return;
    const before = await ctx.history.read(theirs.map((path) => ({ commit: from, path })));
    const byDoc = new Map<string, NewOnDocument>();
    const worked = new Set(await remembered());
    for (const [i, p] of theirs.entries()) {
      const doc = annotationsDocOf(ctx, p)!;
      const fresh = added(readPage(before[i] ?? null), readPage(await ctx.read(p))).filter((x) => kindOf(x) === 'comment' || kindOf(x) === 'reply');
      if (!fresh.length) continue;
      const own = readPage(await ctx.read(ctx.companionOf(doc, { person: me, suffix: SUFFIX, extension: EXTENSION })));
      const ownIds = new Set(own.map((x) => String(x.id)));
      const yours = worked.has(doc) || own.length > 0;
      const n = byDoc.get(doc) ?? { doc, replies: [], comments: [] };
      for (const x of fresh) {
        const about = aboutOf(x);
        if (kindOf(x) === 'reply' && about?.kind === 'annotation' && ownIds.has(about.id)) n.replies.push({ by: creatorOf(x), text: textOf(x) });
        else if (kindOf(x) === 'comment' && yours) n.comments.push({ by: creatorOf(x), text: textOf(x) });
      }
      byDoc.set(doc, n);
    }
    for (const n of byDoc.values()) {
      const notice = noticeFor(n);
      if (notice) ctx.notice(notice);
    }
  });
  return () => {
    stopSave();
    stopMerge();
  };
}
