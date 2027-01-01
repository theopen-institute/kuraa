// Comments for you, as notifications (1113 §2, step 5; before it a notice said once, 0391): from what comes in from
// another device (a merge), someone else's comment on a document of yours, or their reply to a comment of yours, each
// raised into the device's list as what happened: its key the comment's own id and its time the comment's, so every
// device of yours works out the same one, and what you saw or dismissed on one is so on all. A comment taken back is
// withdrawn. A document is yours where you have worked on it on this device (its edits saved here, remembered) or
// have comments on it yourself; a comment is yours where it is in your own file (0136), never by the name written
// in it. The list shows them under their document; the system says the newest for a document where Kuraa is not in
// front (the hub tells what is new to the notices' listeners).
import type { NotificationGiven, WorkspaceContext } from '@kuraa-writer/host-kit';
import { aboutOf, annotationsDocOf, creatorOf, EXTENSION, findPassage, kindOf, readPage, SUFFIX, textForFinding, textOf, type Item } from '@kuraa-writer/annotations/contract';
import { ownerOf } from '@kuraa-writer/host-kit';

/** Documents worked on here, remembered for this (the feature's store): the newest last, at most this many. */
const MINE_MOST = 500;
const MINE = 'notice-documents';

/** A comment's key in the list, from its id (`urn:uuid:…`): what a key may not hold made a hyphen. */
export function keyOf(id: string): string {
  return `c/${id.replace(/^urn:uuid:/, '').replace(/[^A-Za-z0-9._:@/-]/g, '-')}`.slice(0, 200);
}

/** A place in a document's text as a search match says one (page-kit's `MatchTarget`): its line and the words there. */
export interface Place {
  line: number;
  at: number;
  query: string;
  caseSensitive: boolean;
}

/**
 * A range of a document's text as a place to open it at: its line (from 1), where it starts there, and its words as far
 * as the line goes, found again in the document as it is then, so text changed before it meanwhile does not move it.
 * Null for a range of no words.
 */
export function placeIn(text: string, range: { from: number; to: number }): Place | null {
  const start = text.lastIndexOf('\n', range.from - 1) + 1;
  const query = text.slice(range.from, range.to).split('\n')[0]!;
  if (!query.trim()) return null;
  return { line: text.slice(0, start).split('\n').length, at: range.from - start, query, caseSensitive: true };
}

/**
 * The notification for someone's comment on a document of yours, or their reply to a comment of yours: who and on
 * what, its words, the document it opens, whose it is (`owner`: the person whose file it is in, 0136), and when it
 * was made, as the comment says; `now` only where it says no time. `place`: its passage in the document's text as it
 * was found when this was worked out (`placeIn`), which the list's row opens the document at.
 */
export function notificationFor(doc: string, item: Item, what: 'reply' | 'comment', owner: string | null, now: number, place: Place | null = null): NotificationGiven {
  const name = doc.slice(doc.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '') || doc;
  const who = creatorOf(item) || 'Someone';
  const words = textOf(item).trim();
  const made = Date.parse(String(item.created ?? ''));
  return {
    key: keyOf(String(item.id)),
    kind: 'comments',
    at: Number.isFinite(made) && made > 0 ? made : now,
    title: what === 'reply' ? `${who} replied to your comment on ${name}` : `${who} commented on ${name}`,
    ...(words ? { body: words.length > 300 ? `${words.slice(0, 299)}…` : words } : {}),
    together: { who, said: what === 'reply' ? '{who} replied to you' : '{who} commented' },
    about: { path: doc, ...(place ? { anchor: { ...place } } : {}) },
    ...(owner ? { by: owner } : {}),
  };
}

/** The items of `after` not in `before`, by id. */
export function added(before: readonly Item[], after: readonly Item[]): Item[] {
  const had = new Set(before.map((i) => String(i.id)));
  return after.filter((i) => !had.has(String(i.id)));
}

const said = (x: Item) => kindOf(x) === 'comment' || kindOf(x) === 'reply';

/** Watch what comes in, and raise others' comments and replies for you. Returns how to stop. */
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
    const worked = new Set(await remembered());
    const raise: NotificationGiven[] = [];
    const gone: string[] = [];
    for (const [i, p] of theirs.entries()) {
      const doc = annotationsDocOf(ctx, p)!;
      const was = readPage(before[i] ?? null);
      const now = readPage(await ctx.read(p));
      // Taken back since (deleted there): no longer something that happened for you.
      gone.push(...added(now, was).filter(said).map((x) => keyOf(String(x.id))));
      const fresh = added(was, now).filter(said);
      if (!fresh.length) continue;
      const own = readPage(await ctx.read(ctx.companionOf(doc, { person: me, suffix: SUFFIX, extension: EXTENSION })));
      const ownIds = new Set(own.map((x) => String(x.id)));
      const yours = worked.has(doc) || own.length > 0;
      // Where each is in the document, as its text is now: a comment's passage, a reply's the comment's it answers.
      let text: Promise<string | null> | undefined;
      const placeOf = async (of: Item | undefined) => {
        const passage = of ? aboutOf(of) : null;
        if (passage?.kind !== 'passage') return null;
        const docText = await (text ??= textForFinding(ctx, doc).catch(() => null));
        const found = docText === null ? null : findPassage(docText, passage);
        return found ? placeIn(docText!, found) : null;
      };
      for (const x of fresh) {
        const about = aboutOf(x);
        if (kindOf(x) === 'reply' && about?.kind === 'annotation' && ownIds.has(about.id)) raise.push(notificationFor(doc, x, 'reply', ownerOf(p), Date.now(), await placeOf(own.find((o) => String(o.id) === about.id))));
        else if (kindOf(x) === 'comment' && yours) raise.push(notificationFor(doc, x, 'comment', ownerOf(p), Date.now(), await placeOf(x)));
      }
    }
    // All of them together, the oldest first: the hub tells the newest for each document, once.
    for (const key of gone) ctx.notifications.withdraw(key);
    for (const n of raise.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))) ctx.notifications.raise(n);
  });
  return () => {
    stopSave();
    stopMerge();
  };
}
