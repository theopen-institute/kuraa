// Comments (docs/decisions/0082-annotations.md, 0133, 0129), a type of annotation on the base
// (docs/decisions/0299-comments-and-coding-on-one-base.md): comments and replies, on passages and documents.
//
// - Written and read where the text is (./commentbox): Comment beside a selection (⌥⌘M) opens a box just below it to
//   write in, Enter saves; commented passages are tinted, with a speech bubble in the margin at each (0129), in its
//   maker's colour, which opens its thread in a card below the passage (reply, edit or delete your own). In any
//   document you read, whether or not you may change it.
// - Inline comments (./inline; 0133): a comment whose thread is drawn in the text, after its passage's block, as a
//   conversation (Inline comment, ⌥⇧⌘M, on a selection or the caret's block).
// - The Comments panel (⌥⌘K): the document's threads in order, each comment with its replies; reply, and edit or
//   delete your own; comment on the whole document; whose are shown (everyone's, or yours: your choice, in this
//   browser); those resolved, folded; and those no longer found, whose passages are gone.
// - A thread is resolved, by whoever may comment, for everyone: gone from the text, the margin and the panel's list,
//   and kept, in the panel, to be read or reopened; a reply reopens it too.
// - Recent comments (a panel of the workspace): everyone's newest, each opening at its passage.
// - On the document as a whole (0082, revision): each comment's thread under its title, drawn as an inline
//   comment's is, begun from Comment there (shown while the title is pointed at) or from the Comments panel.
// - Marks made on a device (docs/decisions/0181-devices.md, step 2): the highlights made on a reMarkable on what was
//   sent of the document, read from the device through the host and shown as your own layer (underlined in the text,
//   listed in the Comments panel under From your reMarkable): yours alone, in no file. Keep (one, or all) makes each an
//   annotation of yours, a highlight (motivation `highlighting`), drawn and replied to as a comment is. Ink made there
//   (step 3) the same: its drawing shown; kept, a comment of yours whose body is the drawing, on the words it is over
//   or beside, or on the document, saying where it was. Send to reMarkable with comments (step 4) renders the document
//   as a PDF and sends it with the comments shown here drawn in: on the tablet, highlights on their passages and the
//   comments beside them.
// - A file shown as it is (./shown; 0202: a PDF): its passages highlighted and commented on.
import { TextSelection } from 'prosemirror-state';
import { Decoration, type EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { KURAA_RENDERS, browserStorage, contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2, type SentComment, type FeatureState, type Json, type PageContext, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS, type EditorParts, type MarginItem } from '@kuraa-writer/editor/contract';
import { DEVICE_SERVICE, type DeviceMark, type DeviceService, type DeviceView } from '@kuraa-writer/devices/contract';
import { INLINE_CLASS, KINDS, button, creator, creatorColourOf, el, findPassage, imageOf, isInline, namesOf, overlaps, resolvingOf, screenAt, select, shownText, textOf, topAction, touchScreen, viewLink, when, whoMade, type ClientKind, type Item, type KindEditor, type Passage, type PeopleContext, type RoomAnnotation, type Shown, type Store, type Whose } from '@kuraa-writer/annotations/contract';
import { COMMENT_ICON } from './icons.js';
import STYLES from '../styles.css?inline';
import { RECENT } from '../routes.js';
import { composer as cardComposer, openCard, type Card } from './commentbox.js';
import { threadView, type Thread, type ThreadView } from './inline.js';
import { mountShownComments, onShownComments, shownCommentsOf, shownFile } from './shown.js';
import { written } from './written.js';

const COMMENT_KEYS = 'Mod-Alt-m';
const INLINE_KEYS = 'Mod-Alt-Shift-m';
const PANEL_KEYS = 'Mod-Alt-k';

/** What comments keep of the open document, beside the base's (`base`). */
interface Doc {
  base: Store;
  /** A comment being written on a passage, in its box at the text: anchors at its ends, and its quote. */
  pending: { from: Json; to: Json; quote: string } | null;
  /** The card open at the text (a comment being written, or a thread), and what it is for (`new`, or the comment's id). */
  card: Card | null;
  cardFor: string | null;
  /** Its editor is going (its document closed, or drawn in another made anew). */
  going?: boolean;
  /** A comment being written on the whole document (in a thread at the top of the document). */
  onDocument: boolean;
  /** The comment a reply is being written to, or being edited. */
  replyTo: string | null;
  editing: string | null;
  /** The thread to show (its bubble was clicked). */
  focus: string | null;
  /** Inline comments' threads, drawn in the text (one element each, kept while the thread is), by comment id ('new': one begun). */
  threads: Map<string, ThreadView>;
  /** The threads drawn as the text's decorations were last drawn (inline, and under the title): the others let go after. */
  kept: Set<string>;
  /** An inline comment begun: anchors at its passage's ends (one place, for an empty block), its quote, and whether it is its block as a whole. */
  inlineNew: { from: Json; to: Json; quote: string; whole: boolean } | null;
  /** The inline comment whose thread is pointed at or written in: its passage shown in the text. */
  inlineHover: string | null;
  /** Marks made on a device on what was sent of the document (0181): read through the host, yours alone, in no file. */
  marks: DeviceMark[];
  /** What the devices said where they could not be read, or marks not asked for yet; null where all is well. */
  marksNote: string | null;
  /** Where each mark not kept is in the text, for the document as it was last looked at. */
  marksPlaced: { doc: Node; placed: Placed[] } | null;
  /** Ask the devices again (`fresh`: their lists too). */
  loadMarks: (fresh?: boolean) => void;
}

/** Each live document's, by its path: for the panels. Each open editor's, by its view: for the commands. */
const docs = new Map<string, Doc>();
const byView = new WeakMap<EditorView, Doc>();

/**
 * This component's own context, for the workspace open (its surfaces, its uses: devices, renders); none yet on a page
 * with no workspace activated, as in a test. The base's, which its drawing is given, is the annotations base's.
 */
let ownCtx: PageContext | null = null;

/**
 * Comments hidden (0680): the reader's choice, for every document, kept in this browser (as whose are shown, 0082),
 * from the document's ⋯ menu. Hidden, a document draws none of them, and says under its title how many there are, with
 * Show; writing one shows them again. The Comments panel still lists them, being asked for.
 */
const HIDDEN_KEY = 'kuraa:comments-hidden';
let hidden = browserStorage().local.get(HIDDEN_KEY) === '1';
function setHidden(on: boolean) {
  if (on === hidden) return;
  hidden = on;
  browserStorage().local.set(HIDDEN_KEY, on ? '1' : '0');
  for (const d of docs.values()) {
    d.card?.close('away');
    d.base.tell();
    d.base.redrawSoon();
  }
}
/** How many comments a document has (threads, but those resolved: a reply is part of its comment's), as they are shown to this reader. */
const commentCount = (base: Store, doc: Node) => base.collect(doc).filter((s) => s.kind === 'comment' && !s.resolved).length;

/** Its surfaces: the document's comments (the feature's own id), and the workspace's newest. */
const COMMENTS = 'comments';
const RECENT_SURFACE = 'comments.recent';

/** A device's mark, not kept, where it is in the text. */
interface Placed { mark: DeviceMark; from: number; to: number }

/** The id of a comment on the document being begun, as its thread is known by. */
const DOC_NEW = 'doc:new';

/** A comment, or a highlight kept from a device: what is drawn at its passage and listed as a thread. */
const threaded = (kind: Shown['kind']) => kind === 'comment' || kind === 'highlight';
/** One of these still open, not resolved: what the text, the margin and what a device is sent have. */
const open = (s: Shown) => threaded(s.kind) && !s.resolved;

/** A mark's colour as the text shows it. */
const MARK_COLOURS: Record<string, string> = { yellow: '#e8c200', green: '#4caf50', pink: '#e91e8c', blue: '#2196f3', red: '#e53935', gray: '#9e9e9e' };

/** The device's marks not kept, each where it is in the text now (as files' annotations are found: by quote, in the source). */
function placedMarks(store: Doc, doc: Node): Placed[] {
  if (store.marksPlaced?.doc === doc) return store.marksPlaced.placed;
  const kept = new Set(store.base.collect(doc).map((s) => s.id));
  const placed: Placed[] = [];
  const marks = store.marks.filter((m) => m.passage && !kept.has(m.id));
  if (marks.length) {
    const text = store.base.ctx.type.serialize(doc);
    const map = store.base.ctx.sourceMap(doc);
    for (const mark of marks) {
      const at = findPassage(text, { kind: 'passage', ...mark.passage! });
      if (!at || at.to <= at.from) continue;
      const from = map.toDoc(at.from, 1);
      const to = map.toDoc(at.to, -1);
      if (from !== null && to !== null && from < to && to <= doc.content.size) placed.push({ mark, from, to });
    }
  }
  store.marksPlaced = { doc, placed };
  return placed;
}

/** Ink's drawing, as an image's address (an SVG of paths alone, made by the device's component: shown as an image, it runs nothing). */
const drawingOf = (mark: DeviceMark) => (mark.svg ? `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(mark.svg)))}` : null);

/** Where a device's mark was, in words, for one about the page rather than a passage. */
function whereOn(mark: DeviceMark): string {
  const page = mark.page === null ? `A page added on your ${mark.device.label}` : `Page ${mark.page}`;
  if (mark.placed === 'near' && mark.text) return `${page}, near “${mark.text}”`;
  if ((mark.placed === 'over' || mark.placed === 'beside') && mark.text) return `${page}, ${mark.placed} “${mark.text}” (not found in the text now)`;
  return page;
}

/**
 * A device's mark kept: an annotation of yours, called by the mark's own id. A highlight, at its passage. Ink, a
 * comment whose body is its drawing: at its passage where it has one, else on the document, saying where it was.
 */
function keepMark(store: Doc, mark: DeviceMark): boolean {
  const state = store.base.ctx.state;
  const view = store.base.view;
  if (!state || !view) return false;
  const p = mark.passage ? placedMarks(store, view.state.doc).find((x) => x.mark.id === mark.id) : undefined;
  if (mark.kind === 'highlight' && !p) return false;
  const name = store.base.ctx.path.slice(store.base.ctx.path.lastIndexOf('/') + 1);
  const now = new Date().toISOString();
  const drawing = drawingOf(mark);
  const target: Json = p && mark.passage
    ? { source: `../${name}`, ...(mark.kind === 'highlight' ? { styleClass: `highlight-${mark.colour}` } : {}), selector: [{ type: 'TextQuoteSelector', exact: mark.passage.exact, prefix: mark.passage.prefix, suffix: mark.passage.suffix }] }
    : `../${name}`;
  const item: Item = {
    id: mark.id,
    type: 'Annotation',
    motivation: mark.kind === 'highlight' ? 'highlighting' : 'commenting',
    created: now,
    modified: now,
    creator: creator(store.base.ctx, state.me),
    generator: { type: 'Software', name: mark.device.label },
    ...(mark.kind === 'ink' && drawing ? { body: p ? { type: 'Image', id: drawing, format: 'image/svg+xml' } : [{ type: 'TextualBody', value: whereOn(mark), format: 'text/markdown', purpose: 'commenting' }, { type: 'Image', id: drawing, format: 'image/svg+xml' }] } : {}),
    target,
  };
  state.update({ set: { [mark.id]: (p ? { item, from: state.anchorAt(p.from, 1), to: state.anchorAt(p.to, -1) } : { item }) as unknown as Json } });
  store.marksPlaced = null;
  return true;
}

/**
 * The document's threads as they are sent with it, to a device (step 4) or in a Word document (0216): each comment or
 * highlight kept, on its passage or the document, with its replies; one whose passage is gone goes too, and is said to
 * be not found; one resolved said to be.
 */
function threadsToSend(ctx: PeopleContext, all: readonly Shown[]): SentComment[] {
  const replies = new Map<string, Shown[]>();
  for (const a of all) if (a.kind === 'reply' && a.about?.kind === 'annotation') replies.set(a.about.id, [...(replies.get(a.about.id) ?? []), a]);
  const dated = (a: Shown) => (a.item.created ? { date: String(a.item.created) } : {});
  return all.filter((a) => threaded(a.kind)).sort((a, b) => (a.from ?? Infinity) - (b.from ?? Infinity) || String(a.item.created).localeCompare(String(b.item.created))).map((a) => {
    const text = textOf(a.item);
    return {
      quote: a.about?.kind === 'passage' && a.about.exact ? { exact: a.about.exact, prefix: a.about.prefix, suffix: a.about.suffix } : null,
      by: whoMade(ctx, a).name,
      text: text || shownText(a.item),
      ...(a.kind === 'highlight' && !text ? { highlightOnly: true } : {}),
      ...dated(a),
      ...(a.resolved ? { resolved: true } : {}),
      replies: (replies.get(a.id) ?? []).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created))).map((r) => ({ by: whoMade(ctx, r).name, text: shownText(r.item), ...dated(r) })),
    };
  });
}

/** An annotation's drawing, shown as an image under its text, where it has one. */
function drawingEl(item: Item): HTMLElement | null {
  const src = imageOf(item);
  if (!src) return null;
  const img = document.createElement('img');
  img.className = 'comments-drawing';
  img.src = src;
  img.alt = shownText(item);
  img.dataset.testid = 'annotations-drawing';
  return img;
}


/** A comment of yours changed: its text, and when. */
function editComment(state: FeatureState, id: string, text: string) {
  const was = state.entries()[id] as unknown as RoomAnnotation | undefined;
  if (!was) return;
  const b = (was.item.body && typeof was.item.body === 'object' && !Array.isArray(was.item.body) ? was.item.body : {}) as { [k: string]: Json };
  state.update({ set: { [id]: { ...was, item: { ...was.item, body: { ...b, value: text }, modified: new Date().toISOString() } } as unknown as Json } });
}

/**
 * A comment of yours on a passage shown in the text (an inline one), or in the margin (1152): its target's class says
 * which. Not said as edited, its words being as they were.
 */
function showInline(base: Store, id: string, inline: boolean) {
  const state = base.ctx.state;
  const was = state?.entries()[id] as unknown as RoomAnnotation | undefined;
  const target = was?.item.target;
  if (!state || !was || !target || typeof target !== 'object' || Array.isArray(target)) return;
  const { styleClass, ...rest } = target;
  const others = [styleClass].flat().filter((c): c is string => typeof c === 'string' && c !== INLINE_CLASS);
  const classes = inline ? [...others, INLINE_CLASS] : others;
  state.update({ set: { [id]: { ...was, item: { ...was.item, target: { ...rest, ...(classes.length ? { styleClass: classes.length > 1 ? classes : classes[0]! } : {}) } } } as unknown as Json } });
  base.tell();
}

/**
 * What you said of whether a comment's thread is resolved, by id: another word of yours takes its place, and it goes
 * with the comment.
 */
const saidOf = (state: FeatureState, id: string) => Object.entries(state.entries()).flatMap(([key, v]) => (resolvingOf((v as unknown as RoomAnnotation).item)?.id === id ? [key] : []));

/** An annotation of yours taken away. */
const removeOwn = (state: FeatureState, id: string) => state.update({ remove: [id, ...saidOf(state, id)] });

/** Resolve a comment's thread, or reopen it, for everyone. */
function resolveThread(base: Store, doc: Node, id: string, resolved: boolean) {
  const state = base.ctx.state;
  if (!state) return;
  const item = resolving(base.ctx, state.me, id, resolved, base.collect(doc).map((s) => s.item));
  state.update({ set: { [String(item.id)]: { item } as unknown as Json }, remove: saidOf(state, id) });
  base.tell();
}

/**
 * A comment typed and not saved as its editor went (1125): the document's room moved to another device's session, or
 * the document was renamed elsewhere, and its editor made anew. Its box opened again, with what was typed, by the editor
 * that has its passage next, within a moment.
 */
let unsaved: { text: string; quote: string; before: string; after: string; until: number } | null = null;
const UNSAVED_MS = 15_000;
/** How much of the text on each side of the passage is to be as it was. */
const AROUND = 40;

/** Where the passage of a comment not saved is in a document: in its block, between the same words. */
function placeOfUnsaved(doc: Node): { from: number; to: number } | null {
  if (!unsaved) return null;
  const { quote, before, after } = unsaved;
  let found: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found || !node.isTextblock) return !found;
    // One character for each place in the block, so that where the words are is where they are in the document.
    const text = node.textBetween(0, node.content.size, '\ufffc', '\ufffc');
    const at = text.length === node.content.size ? text.indexOf(before + quote + after) : -1;
    if (at >= 0) found = { from: pos + 1 + at + before.length, to: pos + 1 + at + before.length + quote.length };
    return false;
  });
  return found;
}

function takeUpUnsaved(store: Doc, view: EditorView) {
  if (!unsaved || hidden || !store.base.ctx.state || store.card || view.isDestroyed) return;
  if (Date.now() > unsaved.until) {
    unsaved = null;
    return;
  }
  const at = placeOfUnsaved(view.state.doc);
  if (!at) return;
  const { text } = unsaved;
  unsaved = null;
  openCommentBox(store, view, at, text);
}

/**
 * Write a comment on what is selected, in a box just below it (Comment beside a selection, ⌥⌘M): Enter saves it, as a
 * comment of yours. False where there is nothing to comment on (no room, comments off, a selection of nothing but space).
 * `begun`: what was typed in it already.
 */
function openCommentBox(store: Doc, view: EditorView, range?: { from: number; to: number }, begun = ''): boolean {
  const { ctx } = store.base;
  const room = ctx.state;
  if (!room || view.isDestroyed) return false;
  setHidden(false);
  const { from, to } = range ?? view.state.selection;
  const quote = from < to ? view.state.doc.textBetween(from, to, ' ') : '';
  if (!quote.trim()) return false;
  store.base.closeOpen();
  const pending = { from: room.anchorAt(from, 1), to: room.anchorAt(to, -1), quote };
  store.pending = pending;
  store.cardFor = 'new';
  let typed = begun;
  let saved = false;
  const block = view.state.doc.resolve(from);
  const within = to <= block.end() ? { before: block.parent.textBetween(Math.max(0, block.parentOffset - AROUND), block.parentOffset, '\ufffc', '\ufffc'), after: block.parent.textBetween(to - block.start(), Math.min(block.parent.content.size, to - block.start() + AROUND), '\ufffc', '\ufffc') } : null;
  const where = () => [ctx.state?.positionOf(pending.from) ?? null, ctx.state?.positionOf(pending.to) ?? null] as const;
  store.card = openCard(ctx.window, {
    testid: 'comment-box',
    label: 'Comment on the passage selected',
    at: () => screenAt(view, ...where()),
    holding: () => typed.trim() !== '',
    draw: (card) => card.append(
      el('div', { cls: 'comments-card-head', text: `Comment as ${ctx.person().name || 'you'}` }),
      cardComposer({
        testid: 'comment-box-text',
        placeholder: 'Your comment',
        initial: begun,
        action: 'Comment',
        autofocus: true,
        input: (t) => {
          typed = t;
        },
        save: (text) => {
          const state = ctx.state;
          if (!state) return;
          const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
          const item = newItem(ctx, state.me, 'commenting', text, { source: `../${name}`, selector: [{ type: 'TextQuoteSelector', exact: pending.quote }] });
          state.update({ set: { [String(item.id)]: { item, from: pending.from, to: pending.to } as unknown as Json } });
          saved = true;
          store.card?.close('done');
        },
        cancel: () => store.card?.close('escape'),
      }),
    ),
    closed: (how) => {
      store.card = null;
      store.cardFor = null;
      store.pending = null;
      store.base.tell();
      if (store.going && !saved && typed.trim() && within) unsaved = { text: typed, quote, ...within, until: Date.now() + UNSAVED_MS };
      // Back in the text (not where something else was clicked): the passage selected again, or, saved, the caret after it.
      if (how === 'away' || view.isDestroyed) return;
      const [a, b] = where();
      if (a !== null && b !== null && a <= b && b <= view.state.doc.content.size) {
        try {
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, saved ? b : a, b)));
        } catch { /* not a place text can be selected at: as it was */ }
      }
      view.focus();
    },
  });
  store.base.tell();
  return true;
}

/** A comment as a card shows it, or a reply to it: who wrote it and when, and what they wrote. */
function entryIn(ctx: PeopleContext, a: Shown, reply: boolean, ...said: HTMLElement[]): HTMLElement {
  const who = whoMade(ctx, a);
  return el('div', { cls: reply ? 'comments-card-entry comments-card-reply' : 'comments-card-entry', testid: reply ? 'thread-reply' : 'thread-comment' },
    el('div', { cls: 'annotations-meta', text: `${a.mine ? 'You' : who.name} · ${when(String(a.item.created ?? ''))}${a.item.modified && a.item.modified !== a.item.created ? ' · edited' : ''}`, title: a.mine ? undefined : who.title }),
    ...said);
}

/** What one wrote: its text, and its drawing where it has one. */
const saidIn = (a: Shown): HTMLElement[] => [el('div', { cls: 'annotations-text', text: shownText(a.item) }), ...[drawingEl(a.item)].filter((x): x is HTMLElement => !!x)];

/** The replies to a comment, in the order written. */
const repliesTo = (all: readonly Shown[], id: string): Shown[] =>
  all.filter((a) => a.kind === 'reply' && a.about?.kind === 'annotation' && a.about.id === id).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)));

/**
 * The comments on a passage, for a card another type opened there (1150): each open one and its replies, to be read, and
 * a way to its own card, where it is answered. Not one shown in the text (0133).
 */
function commentsBeside(store: Doc, view: EditorView, passage: Passage): HTMLElement | null {
  const all = store.base.collect(view.state.doc);
  const here = all.filter((s) => open(s) && !isInline(s.item) && s.from !== null && s.to !== null && overlaps({ from: s.from, to: s.to }, passage));
  if (!here.length) return null;
  return el('div', { cls: 'comments-beside', testid: 'comments-beside' }, ...here.flatMap((c) => [
    entryIn(store.base.ctx, c, false, ...saidIn(c)),
    ...repliesTo(all, c.id).map((r) => entryIn(store.base.ctx, r, true, ...saidIn(r))),
    el('div', { cls: 'comments-card-tools' }, button(store.base.ctx.state ? 'Reply…' : 'Open', () => openThread(store, view, c.id), 'comments-beside-open', 'comments-card-link')),
  ]));
}

/** A comment's thread, in a card just below its passage (its bubble in the margin): read it, reply, edit or delete your own. */
function openThread(store: Doc, view: EditorView, id: string, owner?: HTMLElement) {
  const { ctx } = store.base;
  // Its bubble again: closed.
  if (store.cardFor === id) {
    store.card?.close('done');
    return;
  }
  store.base.closeOpen();
  const draft = (k: string) => `card:${id}:${k}`;
  let editing: string | null = null;
  const thread = () => {
    const all = store.base.collect(view.state.doc);
    const c = all.find((a) => a.id === id && threaded(a.kind));
    if (!c) return null;
    return { c, replies: repliesTo(all, id) };
  };
  /** What else is on its passage (1150): its codes. */
  const beside = (t: ReturnType<typeof thread>) => (t && t.c.from !== null && t.c.to !== null ? store.base.beside({ from: t.c.from, to: t.c.to }) : []);
  const sign = (t: ReturnType<typeof thread>) => JSON.stringify([editing, beside(t).map((e) => e.outerHTML), namesOf(ctx).version, t ? [t.c.resolved, ...[t.c, ...t.replies].map((a) => [a.id, a.item.modified ?? '', textOf(a.item)])] : null]);
  let shownAs = '';
  const holding = () => [...store.base.drafts].some(([k, v]) => k.startsWith(draft('')) && v.trim() !== '');
  const follow = () => {
    const t = thread();
    // Gone, or resolved (kept open while something typed in it is not saved).
    if (!t || (t.c.resolved && !holding())) card.close('done');
    else if (sign(t) !== shownAs) card.redraw();
    else card.move();
  };
  // Its own card from here on, as it is first drawn too: what is beside it is the other types'.
  store.cardFor = id;
  const card: Card = openCard(ctx.window, {
    testid: 'comment-thread',
    label: 'A comment and its replies',
    owner: () => owner ?? null,
    at: () => {
      const t = thread();
      return t ? screenAt(view, t.c.from, t.c.to) : null;
    },
    holding,
    draw: (box) => {
      const t = thread();
      shownAs = sign(t);
      if (!t) return;
      const state = ctx.state;
      const quote = t.c.about?.kind === 'passage' ? t.c.about.exact : '';
      if (quote) box.append(el('div', { cls: 'comments-card-quote', text: `“${quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}”` }));
      box.append(...beside(t));
      for (const a of [t.c, ...t.replies]) {
        const row = entryIn(ctx, a, a !== t.c);
        if (editing === a.id && a.mine && state) {
          const k = draft(`edit:${a.id}`);
          const stop = () => {
            store.base.drafts.delete(k);
            editing = null;
            card.redraw();
          };
          row.append(cardComposer({
            testid: 'thread-edit',
            placeholder: 'Your comment',
            action: 'Save',
            autofocus: true,
            initial: store.base.drafts.get(k) ?? textOf(a.item),
            input: (v) => store.base.drafts.set(k, v),
            save: (text) => {
              store.base.drafts.delete(k);
              editing = null;
              editComment(state, a.id, text);
              card.redraw();
            },
            cancel: stop,
          }));
        } else {
          row.append(...saidIn(a));
          if (a.mine && state) {
            row.append(el('div', { cls: 'comments-card-tools' }, button('Edit', () => {
              editing = a.id;
              card.redraw();
              card.element.querySelector<HTMLTextAreaElement>('textarea[data-testid="thread-edit"]')?.focus();
            }, 'thread-edit-button', 'comments-card-link'), button('Delete', () => {
              removeOwn(state, a.id);
              store.base.tell();
            }, 'thread-delete', 'comments-card-link danger')));
          }
        }
        box.append(row);
      }
      if (state && editing === null) {
        const k = draft('reply');
        box.append(cardComposer({
          testid: 'thread-reply-text',
          placeholder: 'Reply',
          action: 'Reply',
          autofocus: true,
          initial: store.base.drafts.get(k) ?? '',
          input: (v) => store.base.drafts.set(k, v),
          save: (text) => {
            const item = newItem(ctx, state.me, 'replying', text, id);
            store.base.drafts.delete(k);
            state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
            store.base.tell();
          },
        }));
      }
      box.append(el('div', { cls: 'comments-card-foot' }, button('All comments in the panel', () => {
        card.close('done');
        store.focus = id;
        ownCtx?.window.open(COMMENTS);
        store.base.tell();
      }, 'thread-panel', 'comments-card-link'), t.c.mine && state && t.c.about?.kind === 'passage' && !t.c.resolved ? button('Show in the text', () => {
        card.close('done');
        showInline(store.base, id, true);
      }, 'thread-to-inline', 'comments-card-link') : null, state ? button(t.c.resolved ? 'Reopen' : 'Resolve', () => resolveThread(store.base, view.state.doc, id, !t.c.resolved), 'thread-resolve', 'comments-card-link') : null));
    },
    closed: (how) => {
      store.base.listeners.delete(follow);
      for (const k of [...store.base.drafts.keys()]) if (k.startsWith(draft(''))) store.base.drafts.delete(k);
      store.card = null;
      store.cardFor = null;
      if (store.focus === id) store.focus = null;
      store.base.tell();
      if (how === 'escape' && !view.isDestroyed) view.focus();
    },
  });
  store.card = card;
  store.focus = id;
  // Its thread changing (a reply, an edit, anyone's) drawn again; the text moving, followed.
  store.base.listeners.add(follow);
  store.base.tell();
}

// ---------------------------------------------------------------------------
// Inline comments (docs/decisions/0133-inline-comments.md): a comment's thread in the text, after its passage's block.

/**
 * Where a thread is drawn for a passage: just after the block its end is in (a paragraph, a heading, an item's
 * paragraph), or after the table it is in (never in a cell: a table as prosemirror-tables knows one, by its `tableRole`). Null where it is not in a block.
 */
function afterBlock(doc: Node, from: number, to: number): number | null {
  // A passage ending at the very start of a block (all of the one before selected, say) is the one before's.
  const end = to > from && doc.resolve(to).parentOffset === 0 && to > 1 ? Math.max(from, to - 2) : to;
  const $p = doc.resolve(Math.min(end, doc.content.size));
  for (let d = 1; d <= $p.depth; d++) {
    const n = $p.node(d);
    if (n.type.spec.tableRole === 'table') return $p.after(d);
  }
  let d = $p.depth;
  while (d > 0 && !$p.node(d).isTextblock) d--;
  return d > 0 ? $p.after(d) : null;
}

/** Whether a passage is its block as a whole (then not quoted: the block is just above its thread). */
function wholeBlock(doc: Node, from: number, to: number): boolean {
  if (to > doc.content.size) return false;
  const $f = doc.resolve(from);
  return $f.parent.isTextblock && from === $f.start() && to === $f.end();
}

/** An inline comment's thread as it is now: the comment, its replies in the order written, everyone's. */
function inlineThread(store: Doc, id: string): Thread | null {
  const view = store.base.view;
  if (!view || view.isDestroyed) return null;
  const doc = view.state.doc;
  if (id === 'new') {
    const n = store.inlineNew;
    return n ? { quote: n.whole || !n.quote ? null : n.quote, messages: [], canWrite: !!store.base.ctx.state } : null;
  }
  const all = store.base.collect(doc);
  const c = all.find((a) => a.id === id && a.kind === 'comment' && isInline(a.item));
  if (!c || c.from === null || c.to === null) return null;
  const replies = repliesTo(all, id);
  const quote = c.about?.kind === 'passage' && c.about.exact && !wholeBlock(doc, c.from, c.to) ? c.about.exact : null;
  return { quote, canWrite: !!store.base.ctx.state, messages: messagesOf(store, [c, ...replies]) };
}

/** A thread's messages as shown: the comment, then its replies. */
function messagesOf(store: Doc, list: Shown[]): Thread['messages'] {
  return list.map((a) => {
      // By whose own file it is in (0136), with a note where it names another.
      const by = whoMade(store.base.ctx, a);
      return {
        id: a.id,
        person: a.person,
        who: a.mine ? 'You' : by.name,
        named: a.mine ? null : by.title ?? null,
        // Yours in your colour as it is now; others' in the colour their annotation kept (0129).
        color: (a.mine && /^#[0-9a-f]{6}$/i.test(store.base.ctx.person().color) ? store.base.ctx.person().color : null) || creatorColourOf(a.item),
        mine: a.mine,
        when: when(String(a.item.created ?? '')),
        edited: !!a.item.modified && a.item.modified !== a.item.created,
        text: textOf(a.item),
      };
  });
}

/** Back in the text, the caret after an inline comment's passage (or where one was begun). */
function backToText(store: Doc, view: EditorView, anchors: { from: Json; to: Json } | null, select = false) {
  if (view.isDestroyed) return;
  const room = store.base.ctx.state;
  const a = anchors && room ? room.positionOf(anchors.from) : null;
  const b = anchors && room ? room.positionOf(anchors.to) : null;
  if (a !== null && b !== null && a <= b && b <= view.state.doc.content.size) {
    try {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, select ? a : b, b)));
    } catch { /* not a place text can be selected at: as it was */ }
  }
  view.focus();
}

/** The element of an inline comment's thread (made once, kept while it is). */
function threadFor(store: Doc, view: EditorView, id: string): ThreadView {
  let t = store.threads.get(id);
  if (t) return t;
  const { ctx } = store.base;
  const anchorsOf = (): { from: Json; to: Json } | null => {
    if (id === 'new') return store.inlineNew;
    const e = ctx.state?.entries()[id] as unknown as RoomAnnotation | undefined;
    if (e?.from !== undefined && e.to !== undefined) return { from: e.from, to: e.to };
    // Someone else's: the caret after its passage, as it is now.
    const s = store.base.collect(view.state.doc).find((a) => a.id === id);
    return s && s.to !== null && ctx.state ? { from: ctx.state.anchorAt(s.to, -1), to: ctx.state.anchorAt(s.to, -1) } : null;
  };
  t = threadView({
    id,
    model: () => inlineThread(store, id),
    drafts: store.base.drafts,
    send: (text) => {
      const state = ctx.state;
      if (!state) return;
      if (id === 'new') {
        const n = store.inlineNew;
        if (!n) return;
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newItem(ctx, state.me, 'commenting', text, { source: `../${name}`, styleClass: INLINE_CLASS, selector: [{ type: 'TextQuoteSelector', exact: n.quote }] });
        state.update({ set: { [String(item.id)]: { item, from: n.from, to: n.to } as unknown as Json } });
        store.inlineNew = null;
        store.inlineHover = null;
        store.base.tell();
        backToText(store, view, n);
        return;
      }
      const item = newItem(ctx, state.me, 'replying', text, id);
      state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
      store.base.tell();
    },
    edit: (cid, text) => {
      if (ctx.state) editComment(ctx.state, cid, text);
      store.base.tell();
    },
    remove: (cid) => {
      if (ctx.state) removeOwn(ctx.state, cid);
      store.base.tell();
    },
    resolve: (resolved) => {
      store.inlineHover = null;
      resolveThread(store.base, view.state.doc, id, resolved);
    },
    toMargin: () => {
      store.inlineHover = null;
      showInline(store.base, id, false);
    },
    cancel: () => {
      const n = store.inlineNew;
      for (const k of [...store.base.drafts.keys()]) if (k.startsWith('inline:new:')) store.base.drafts.delete(k);
      store.inlineNew = null;
      store.inlineHover = null;
      store.base.tell();
      backToText(store, view, n, true);
    },
    hover: (on) => {
      const now = on ? id : store.inlineHover === id ? null : store.inlineHover;
      if (now === store.inlineHover) return;
      store.inlineHover = now;
      store.base.tell();
    },
    leave: () => backToText(store, view, anchorsOf()),
  });
  store.threads.set(id, t);
  return t;
}

/**
 * Begin an inline comment (Inline comment, ⌥⇧⌘M): on what is selected, or, with nothing selected, on the block the
 * caret is in; its first message written in a box in the text, after that block, Enter saving it. False where there is
 * nothing to comment on (no room, comments off, a selection of nothing but space, the caret not in a block of text).
 */
function openInline(store: Doc, view: EditorView): boolean {
  const { ctx } = store.base;
  const room = ctx.state;
  if (!room || view.isDestroyed) return false;
  setHidden(false);
  const sel = view.state.selection;
  let { from, to } = sel;
  if (from === to) {
    if (!sel.$from.parent.isTextblock || sel.$from.parent.type.spec.code) return false;
    from = sel.$from.start();
    to = sel.$from.end();
  }
  const quote = from < to ? view.state.doc.textBetween(from, to, ' ') : '';
  // A selection of nothing but space is nothing to comment on; an empty block is a place (a point) to.
  if (from < to && !quote.trim()) return false;
  store.base.closeOpen();
  for (const k of [...store.base.drafts.keys()]) if (k.startsWith('inline:new:')) store.base.drafts.delete(k);
  store.threads.delete('new');
  const point = from === to;
  store.inlineNew = {
    from: point ? room.anchorAt(from, -1) : room.anchorAt(from, 1),
    to: point ? room.anchorAt(from, -1) : room.anchorAt(to, -1),
    quote,
    whole: wholeBlock(view.state.doc, from, to),
  };
  store.inlineHover = 'new';
  store.base.tell();
  // Drawn now, not when the editor is next told, and the box to write in focused at once: what is typed next is
  // the comment's, never the document's (a moment later, it would replace what was selected).
  store.base.redrawNow();
  const t = store.threads.get('new');
  if (t) {
    t.element.scrollIntoView({ block: 'nearest' });
    t.focus();
  }
  return true;
}

// ---------------------------------------------------------------------------
// On the document as a whole (0082, revision): its comments and codes, at the top of the document.

/** The threads at the top of the document, in the order written: its comments on it as a whole (and one being begun). */
function documentThreads(store: Doc, doc: Node): string[] {
  const ids = store.base.collect(doc).filter((a) => open(a) && a.about?.kind === 'document')
    .sort((a, b) => String(a.item.created).localeCompare(String(b.item.created))).map((a) => a.id);
  if (store.onDocument && store.base.ctx.state) ids.push(DOC_NEW);
  return ids;
}

/** A comment on the document's thread as it is now (one being begun: no message yet). */
function documentThread(store: Doc, id: string): Thread | null {
  const view = store.base.view;
  if (!view || view.isDestroyed) return null;
  if (id === DOC_NEW) return store.onDocument ? { quote: null, messages: [], canWrite: !!store.base.ctx.state } : null;
  const all = store.base.collect(view.state.doc);
  const c = all.find((a) => a.id === id && threaded(a.kind) && a.about?.kind === 'document');
  if (!c) return null;
  const replies = all.filter((a) => a.kind === 'reply' && a.about?.kind === 'annotation' && a.about.id === id).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)));
  return { quote: null, canWrite: !!store.base.ctx.state, messages: messagesOf(store, [c, ...replies]) };
}

/** The element of a comment on the document's thread (made once, kept while it is), drawn as an inline comment's is. */
function documentThreadFor(store: Doc, view: EditorView, id: string): ThreadView {
  let t = store.threads.get(id);
  if (t) return t;
  const { ctx } = store.base;
  const back = () => {
    if (!view.isDestroyed) view.focus();
  };
  t = threadView({
    id,
    begun: id === DOC_NEW,
    newTitle: 'New comment on the document',
    testid: 'document',
    model: () => documentThread(store, id),
    drafts: store.base.drafts,
    send: (text) => {
      const state = ctx.state;
      if (!state) return;
      if (id === DOC_NEW) {
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newItem(ctx, state.me, 'commenting', text, `../${name}`);
        state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
        store.onDocument = false;
        store.base.tell();
        back();
        return;
      }
      const item = newItem(ctx, state.me, 'replying', text, id);
      state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
      store.base.tell();
    },
    edit: (cid, text) => {
      if (ctx.state) editComment(ctx.state, cid, text);
      store.base.tell();
    },
    remove: (cid) => {
      if (ctx.state) removeOwn(ctx.state, cid);
      store.base.tell();
    },
    resolve: (resolved) => resolveThread(store.base, view.state.doc, id, resolved),
    cancel: () => {
      for (const k of [...store.base.drafts.keys()]) if (k.startsWith(`inline:${DOC_NEW}:`)) store.base.drafts.delete(k);
      store.onDocument = false;
      store.base.tell();
      back();
    },
    hover: () => undefined,
    leave: back,
  });
  store.threads.set(id, t);
  return t;
}

/** Begin a comment on the document as a whole, in a thread at its top. False where none can be written. */
function beginDocumentComment(store: Doc, view: EditorView): boolean {
  if (!store.base.ctx.state || view.isDestroyed) return false;
  setHidden(false);
  store.base.closeOpen();
  if (!store.onDocument) {
    for (const k of [...store.base.drafts.keys()]) if (k.startsWith(`inline:${DOC_NEW}:`)) store.base.drafts.delete(k);
    store.threads.delete(DOC_NEW);
    store.onDocument = true;
    store.base.tell();
  }
  // Drawn now, and the box to write in focused at once.
  store.base.redrawNow();
  const t = store.threads.get(DOC_NEW);
  if (t) {
    t.element.scrollIntoView({ block: 'nearest' });
    t.focus();
  }
  return true;
}

function editor(base: Store): KindEditor {
  const { ctx } = base;
  const store: Doc = { base, pending: null, card: null, cardFor: null, onDocument: false, replyTo: null, editing: null, focus: null, threads: new Map(), kept: new Set(), inlineNew: null, inlineHover: null, marks: [], marksNote: null, marksPlaced: null, loadMarks: () => undefined };
  if (ctx.state) docs.set(ctx.path, store);
  // Marks made on a device (0181): asked of the host for the live document, as it opens, when a device is paired or
  // unpaired, and when asked again (the Comments panel). Not for a past version, nor where no device can be reached.
  // The Devices feature's (0298), while it is in use: none, and no marks are asked for.
  const devices: DeviceService | undefined = ctx.state ? (ownCtx ? ownCtx.service(DEVICE_SERVICE) : ctx.service(DEVICE_SERVICE)) ?? undefined : undefined;
  store.loadMarks = (fresh = false) => {
    if (!devices) return;
    devices.marks(ctx.path, fresh).then((r) => {
      store.marks = r.marks;
      store.marksNote = r.problems.length ? r.problems.join(' ') : null;
      store.marksPlaced = null;
      base.tell();
    }, (e: unknown) => {
      store.marksNote = ctx.explain(e).text;
      base.tell();
    });
  };
  store.loadMarks();
  const stopDevices = devices?.onChange(() => store.loadMarks(true));
  // A device synced (the host tells each open document): its marks asked for again, what it has sent listed afresh.
  const stopMarks = devices?.onMarks(() => store.loadMarks());
  let section: HTMLElement | null = null;
  const live = (fn: (view: EditorView) => void) => () => {
    const view = base.view;
    if (view && !view.isDestroyed) fn(view);
  };
  const stop = () => {
    store.going = true;
    stopDevices?.();
    stopMarks?.();
  };
  return {
    decorations: (doc) => {
      const size = doc.content.size;
      // Hidden (0680): none drawn in the text, nor a device's marks.
      const shown = hidden ? [] : base.collect(doc).filter((s) => open(s) && s.from !== null && s.to !== null && s.to <= size);
      const decos = shown.filter((s) => !isInline(s.item)).map((s) =>
        Decoration.inline(s.from!, s.to!, { class: s.id === store.focus ? 'comments-commented comments-commented-focus' : 'comments-commented', 'data-annotation': s.id }));
      // Marks made on a device, not kept: underlined in their colour, yours alone (0181).
      for (const p of hidden ? [] : placedMarks(store, doc)) {
        const ink = p.mark.kind === 'ink';
        decos.push(Decoration.inline(p.from, p.to, { class: 'comments-device-mark', 'data-device-mark': p.mark.id, style: `--kuraa-mark: ${ink ? '#555555' : (MARK_COLOURS[p.mark.colour] ?? MARK_COLOURS.yellow)}`, title: `${ink ? 'Written on' : 'Highlighted on'} ${p.mark.device.label}` }));
      }
      // Inline comments: each thread after its passage's block, in the order of the text; its passage shown while it is pointed at.
      if (base.view) {
        const view = base.view;
        const threads: { id: string; at: number; from: number; to: number; created: string }[] = [];
        for (const s of shown) {
          if (s.kind !== 'comment' || !isInline(s.item)) continue;
          const at = afterBlock(doc, s.from!, s.to!);
          if (at !== null) threads.push({ id: s.id, at, from: s.from!, to: s.to!, created: String(s.item.created ?? '') });
        }
        const n = store.inlineNew;
        const room = ctx.state;
        if (n && room) {
          const from = room.positionOf(n.from);
          const to = room.positionOf(n.to);
          const at = from !== null && to !== null && from <= to && to <= size ? afterBlock(doc, from, to) : null;
          // Begun: after the others at its block, the passage shown meanwhile.
          if (at !== null) threads.push({ id: 'new', at, from: from!, to: to!, created: '\uffff' });
          else store.inlineNew = null;
        }
        threads.sort((a, b) => a.at - b.at || a.from - b.from || a.created.localeCompare(b.created));
        for (const t of threads) {
          store.kept.add(t.id);
          decos.push(Decoration.widget(t.at, () => base.safely('draw a thread', null, () => threadFor(store, view, t.id).element) ?? document.createElement('span'), { side: 1, key: `inline:${t.id}`, ignoreSelection: true, stopEvent: () => true }));
          if (store.inlineHover === t.id && t.to > t.from) decos.push(Decoration.inline(t.from, t.to, { class: 'comments-inline-passage' }));
        }
      }
      // What is being commented on, while its box is open (the selection is not shown while the box has the focus).
      if (store.pending && ctx.state) {
        const from = ctx.state.positionOf(store.pending.from);
        const to = ctx.state.positionOf(store.pending.to);
        if (from !== null && to !== null && from < to && to <= size) decos.push(Decoration.inline(from, to, { class: 'annotations-now' }));
      }
      return decos;
    },
    drawn: () => {
      // Threads no longer shown let go (what was typed in them is kept in the drafts).
      for (const id of [...store.threads.keys()]) if (!store.kept.has(id)) store.threads.delete(id);
      store.kept.clear();
    },
    // In the card of a passage's codes (1150): the comments on it.
    beside: (view, passage) => (hidden || store.cardFor !== null ? null : commentsBeside(store, view, passage)),
    // A speech bubble at each comment, in its maker's colour (yours as it is now, for your own), opening its thread below its passage.
    // Not an inline comment's: its thread is in the text (0133). And one to comment on the text selected (0791).
    margin: (view) => [...(hidden ? [] : base.collect(view.state.doc)).filter((s) => s.from !== null && open(s) && !isInline(s.item)).map((s) => ({
      key: s.id,
      pos: s.from!,
      label: 'Comment',
      icon: BUBBLE,
      color: (s.mine ? ctx.person().color : null) || creatorColourOf(s.item) || undefined,
      title: `${whoMade(ctx, s).name}: ${shownText(s.item)}`,
      active: store.cardFor === s.id,
      run: (at: HTMLElement) => openThread(store, view, s.id, at),
    } satisfies MarginItem)), ...newCommentMark(store, view)],
    // Its threads on the document as a whole, under its title, each kept, so what is typed in one stays.
    top: {
      order: 20,
      make: () => {
        section = el('div', { cls: 'comments-top-threads' });
        return { action: topAction(COMMENT_ICON, 'Comment', 'Comment on the document', 'document-comment-add', live((view) => void beginDocumentComment(store, view))), section };
      },
      // What begins one: where yours can be written (the document need not be one you may change). Hidden (0680): how
      // many there are, said, where there are any.
      wants: (doc) => ({ has: hidden ? commentCount(base, doc) > 0 : documentThreads(store, doc).length > 0, canBegin: !!ctx.state }),
      draw: (view, doc) => {
        if (hidden) {
          const n = commentCount(base, doc);
          const text = n === 1 ? '1 comment, hidden' : `${n} comments, hidden`;
          const box = section!;
          const note = box.firstElementChild?.classList.contains('comments-hidden-note') ? (box.firstElementChild as HTMLElement) : null;
          if (note?.dataset.text === text) return;
          const show = button('Show', () => setHidden(false), 'comments-show', 'comments-show');
          show.title = 'Show comments again, in every document';
          const line = el('p', { cls: 'comments-hidden-note', testid: 'comments-hidden-note' }, el('span', {}, text), ' · ', show);
          line.dataset.text = text;
          box.replaceChildren(line);
          return;
        }
        section!.querySelector(':scope > .comments-hidden-note')?.remove();
        const ids = documentThreads(store, doc);
        for (const id of ids) store.kept.add(id);
        // The threads, in order: each element moved only where it is not already in its place.
        const want = ids.map((id) => documentThreadFor(store, view, id).element);
        const box = section!;
        want.forEach((e, i) => {
          if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null);
        });
        while (box.children.length > want.length) box.lastElementChild!.remove();
      },
    },
    close: () => store.card?.close('away'),
    // Inline threads drawn again where what they show changed (a reply, an edit, anyone's).
    redrawn: () => {
      for (const t of store.threads.values()) t.update();
    },
    mounted: (view) => {
      byView.set(view, store);
      store.going = false;
      // Once the editor is drawn, where its passage is to be seen.
      if (unsaved) setTimeout(() => takeUpUnsaved(store, view), 0);
    },
    update: () => {
      store.card?.move();
      if (unsaved && !store.card && base.view) takeUpUnsaved(store, base.view);
    },
    unmounted: stop,
    destroy: () => {
      stop();
      store.threads.clear();
      if (docs.get(ctx.path) === store) docs.delete(ctx.path);
    },
  };
}

/**
 * A comment begun from the margin (0791): a bubble with ＋ at the line where the text selected begins, while text is
 * selected in the document and the editor has the focus, where yours can be kept (the base's room); as Comment in the
 * text's right-click menu and ⌥⌘M, which it says. None while a new comment's box is open. None on a touch screen
 * (0987), where Comment is in the bar at the foot (0343): there, as the margin of a narrow pane is made room for while
 * anything is in it, the bubble coming and going with the selection had every line wrapped again.
 */
function newCommentMark(store: Doc, view: EditorView): MarginItem[] {
  const sel = view.state.selection;
  if (!store.base.ctx.state || store.cardFor === 'new' || sel.empty || !view.hasFocus() || touchScreen()) return [];
  if (!view.state.doc.textBetween(sel.from, sel.to, ' ').trim()) return [];
  const keys = ownCtx?.keyLabel(COMMENT_KEYS);
  return [{
    key: 'comment-new',
    pos: sel.from,
    label: 'Comment',
    icon: NEW_BUBBLE,
    color: 'var(--muted)',
    title: keys ? `Comment (${keys})` : 'Comment',
    run: () => void openCommentBox(store, view),
    testid: 'comment-new',
  }];
}

/** A comment in the margin (0129): a speech bubble, as line art in a 16×16 box. */
const BUBBLE = { paths: ['M3 2.5h10a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H7.5l-3.25 2.75v-2.75H3A1.5 1.5 0 0 1 1.5 10V4A1.5 1.5 0 0 1 3 2.5z'] };
/** A new comment (0791): the bubble with ＋ in it. */
const NEW_BUBBLE = { paths: [...BUBBLE.paths, 'M8 4.75v4.5M5.75 7h4.5'] };

/**
 * A new annotation of this person's: a comment or a reply, with its text; a highlight (0202), with none; what they say
 * of a thread (`resolving`).
 */
function newItem(ctx: PeopleContext, me: string, motivation: 'commenting' | 'replying' | 'highlighting' | 'moderating', value: string, target: Json): Item {
  const now = new Date().toISOString();
  return {
    id: `urn:uuid:${crypto.randomUUID()}`,
    type: 'Annotation',
    motivation,
    created: now,
    modified: now,
    creator: creator(ctx, me),
    ...(motivation === 'highlighting' ? {} : { body: { type: 'TextualBody', value, format: 'text/markdown', purpose: motivation } }),
    target,
  };
}

/**
 * A comment's thread said by this person to be resolved, or reopened (`resolvingOf`): made after all `said` in it, whose
 * clocks may be ahead of this one, as the last word counts.
 */
function resolving(ctx: PeopleContext, me: string, id: string, resolved: boolean, said: Item[]): Item {
  const item = newItem(ctx, me, 'moderating', resolved ? 'resolved' : 'reopened', id);
  const times = said.map((i) => (i.target === id ? Date.parse(String(i.created)) || 0 : 0));
  const at = new Date(Math.max(Date.parse(String(item.created)), ...times.map((t) => t + 1))).toISOString();
  return { ...item, created: at, modified: at };
}

/**
 * The Comments panel: a document's (mountComments), or, beside a PDF (0214), its comments and highlights as the PDF's
 * view of them lists them (shown.ts), each opened at its passage. Which, as what is open changes.
 */
function mountCommentsPanel(root: HTMLElement, ctx: PageContext, surface: SurfaceFrame): () => void {
  // Beside the document, its frame has the open one.
  const opened = surface.document!;
  let showing: string | null = null;
  let stop: (() => void) | null = null;
  const pick = () => {
    const pdf = shownCommentsOf(opened.path());
    const want = pdf ? `shown:${pdf.path}` : 'document';
    if (want === showing) return;
    stop?.();
    root.replaceChildren();
    showing = want;
    stop = pdf ? mountShownComments(root, pdf) : mountComments(root, ctx, opened);
  };
  pick();
  const stops = [opened.onChange(pick), onShownComments(pick)];
  return () => {
    for (const s of stops) s();
    stop?.();
  };
}

function mountComments(root: HTMLElement, ctx: PageContext, opened: NonNullable<SurfaceFrame['document']>): () => void {
  const body = el('div', { cls: 'annotations-panel', testid: 'annotations-panel' });
  root.append(viewLink('Recent comments in every document →', 'annotations-to-recent', () => ctx.window.open(RECENT_SURFACE)), body);
  let store: Doc | null = null;
  const watch = () => {
    const now = docs.get(opened.path() ?? '') ?? null;
    if (now === store) return;
    if (store) store.base.listeners.delete(told);
    store = now;
    store?.base.listeners.add(told);
  };

  // The boxes to type in that the panel has (by id), and the one that had the focus when it was last drawn again
  // (0136): a box takes the focus when it is first opened, and keeps it, with its selection, through a redraw; one
  // already open never takes it from where the person has since gone (the text, say).
  let composers = new Set<string>();
  let wasOpen = new Set<string>();
  let held: { id: string; start: number; end: number } | null = null;
  /** Whether those resolved are unfolded: kept as the panel is drawn again. */
  let unfolded = false;

  /** A composer: a box to type in, kept as typed whatever is drawn again, with what to do with it. */
  const composer = (id: string, placeholder: string, save: (text: string) => void, cancel: () => void, initial = '') => {
    const s = store!;
    const box = el('textarea', { testid: `annotations-text-${id.split(':')[0]}` });
    box.dataset.composer = id;
    composers.add(id);
    box.placeholder = placeholder;
    box.value = s.base.drafts.get(id) ?? initial;
    box.oninput = () => s.base.drafts.set(id, box.value);
    box.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        go();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        stop();
      }
    };
    const go = () => {
      const text = box.value.trim();
      if (!text) return;
      s.base.drafts.delete(id);
      save(text);
    };
    const stop = () => {
      s.base.drafts.delete(id);
      cancel();
    };
    const at = held?.id === id ? held : wasOpen.has(id) ? null : { start: box.value.length, end: box.value.length };
    if (at) {
      queueMicrotask(() => {
        if (!box.isConnected) return;
        box.focus();
        box.setSelectionRange(Math.min(at.start, box.value.length), Math.min(at.end, box.value.length));
      });
    }
    return el('div', { cls: 'annotations-composer' }, box, el('div', { cls: 'annotations-actions' }, button('Save', go, 'annotations-save'), button('Cancel', stop, 'annotations-cancel')));
  };

  /**
   * What the panel shows, in short: drawn again only when it changes (a click is not lost to a redraw as someone types;
   * nor, 0136, to whatever else the document's store tells of: a passage pointed at, a card opened at the text).
   */
  let shownAs = '';
  // Devices to send the document to with its comments (step 4): those paired here that take a PDF.
  let sendable: DeviceView[] = [];
  let sending: string | null = null;
  const loadSendable = () => {
    const devices: DeviceService | undefined = ctx.service(DEVICE_SERVICE) ?? undefined;
    void devices?.list().then((l) => {
      sendable = l.filter((d) => d.formats.includes('pdf'));
      draw();
    }, () => undefined);
    return devices?.onChange(loadSendable);
  };
  const stopSendable = loadSendable();
  /** Render the document as a PDF (as Export does), then send it with its comments drawn in. */
  async function sendWithComments(d: DeviceView) {
    const s = store;
    const view = opened.view();
    const path = opened.path();
    if (!s || !view || !path) return;
    sending = `Rendering ${path.slice(path.lastIndexOf('/') + 1)} as a PDF…`;
    draw();
    try {
      let state = await ctx.service(KURAA_RENDERS).render(path, 'pdf');
      for (let i = 0; state.state === 'rendering' && i < 600; i++) {
        await new Promise((r) => setTimeout(r, 500));
        state = (await ctx.service(KURAA_RENDERS).info(path)).renders.find((r) => r.format === 'pdf') ?? state;
      }
      if (state.state !== 'done') throw new Error(state.message || 'The PDF could not be made.');
      // Those resolved left out: what is drawn on a page is not folded away.
      const comments = threadsToSend(ctx, s.base.collect(view.state.doc)).filter((c) => !c.resolved);
      sending = `Sending to your ${d.label}…`;
      draw();
      const r = await ctx.service(DEVICE_SERVICE)!.send(d.id, path, comments);
      const n = comments.length;
      sending = `Sent to your ${d.label}: ${r.name}, in ${['Kuraa', ...r.folder].join(' / ')}, ${n === 1 ? 'with its comment' : `with ${n} comments`}${r.atEnd ? ` (${r.atEnd} on a page at the end)` : ''}.`;
    } catch (e) {
      sending = ctx.explain(e).text;
    }
    draw();
  }
  /** Render the document as Word with the comments shown here as Word's own (0216), and save it. */
  let exporting: string | null = null;
  async function exportToWord() {
    const s = store;
    const view = opened.view();
    const path = opened.path();
    if (!s || !view || !path) return;
    const name = `${path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '')}.docx`;
    exporting = `Rendering ${name} with its comments…`;
    draw();
    try {
      const comments = threadsToSend(ctx, s.base.collect(view.state.doc));
      let state = await ctx.service(KURAA_RENDERS).render(path, 'docx', undefined, { comments });
      for (let i = 0; state.state === 'rendering' && i < 600; i++) {
        await new Promise((r) => setTimeout(r, 500));
        state = (await ctx.service(KURAA_RENDERS).info(path)).renders.find((r) => r.format === 'docx') ?? state;
      }
      if (state.state !== 'done') throw new Error(state.message || 'The Word document could not be made.');
      // Saved where the person says (0369): the desktop app's save dialog, an iPhone's share sheet, a browser's downloads.
      await ctx.platform('save')?.save({ name, data: await ctx.service(KURAA_RENDERS).output(path, 'docx') });
      exporting = `Saved ${name}. ${state.message.replace(/^.*?(With \d+ comments?[^.]*\.|No comments to put in\.).*$/s, '$1')}`;
    } catch (e) {
      exporting = ctx.explain(e).text;
    }
    draw();
  }
  const sign = (s: Doc, all: readonly Shown[]) => JSON.stringify([
    opened.path(), s.base.ctx.state?.me ?? null, s.base.whose(), s.onDocument, s.replyTo, s.editing, s.focus, namesOf(ctx).version,
    all.map((a) => [a.id, a.item.modified ?? '', textOf(a.item), a.lost, a.resolved, a.from === null, a.about?.kind === 'passage' ? a.about.exact : '']),
    s.marks.map((m) => [m.id, m.passage?.exact ?? null]), s.marksNote, sendable.map((d) => d.id), sending, exporting,
  ]);
  /** The document's store told of something: drawn again only if what is shown changed. */
  const told = () => draw(false);
  function draw(force = true) {
    watch();
    const s = store;
    // Written into the base's room, which the document's annotations are kept in.
    const state = s?.base.ctx.state ?? null;
    const view = opened.view();
    if (s && view && !force) {
      if (sign(s, s.base.collect(view.state.doc)) === shownAs) return;
    }
    const active = document.activeElement;
    held = active instanceof HTMLTextAreaElement && body.contains(active) && active.dataset.composer ? { id: active.dataset.composer, start: active.selectionStart, end: active.selectionEnd } : null;
    wasOpen = composers;
    composers = new Set();
    shownAs = '';
    body.replaceChildren();
    if (!s || !view) {
      body.append(el('p', { cls: 'annotations-note', text: 'Open a document to comment on it.' }));
      return;
    }
    const me = state?.me ?? null;
    const doc = view.state.doc;
    const all = s.base.collect(doc);
    shownAs = sign(s, all);

    // What can be done here, and whose are shown.
    const whose = el('select', { testid: 'annotations-whose', title: 'Whose comments are shown: yours to choose, on this device' }) as HTMLSelectElement;
    for (const [v, label] of [['everyone', 'Everyone’s'], ['mine', 'Only yours']] as const) {
      const o = el('option', { text: label });
      o.value = v;
      whose.append(o);
    }
    whose.value = s.base.whose();
    whose.onchange = () => {
      s.base.setWhose(whose.value as Whose);
    };
    body.append(el('div', { cls: 'annotations-bar' }, state ? button('Comment on the document', () => {
      beginDocumentComment(s, view);
    }, 'annotations-on-document') : null, el('label', { text: 'Show ' }, whose)));
    if (!state) body.append(el('p', { cls: 'annotations-note', text: 'Comments can’t be saved here.' }));

    // The document as Word, with the comments shown here as Word's own (0216), those resolved folded there as here.
    if (all.some((a) => threaded(a.kind))) {
      const b = button('Export to Word with comments', () => void exportToWord(), 'annotations-export-word');
      b.title = 'Save as a Word document with these comments';
      body.append(el('div', { cls: 'annotations-bar comments-send' }, b));
      if (exporting) body.append(el('p', { cls: 'annotations-note', text: exporting, testid: 'annotations-export-status' }));
    }

    // Send the document to a device with its comments (step 4).
    if (sendable.length && state) {
      const row = el('div', { cls: 'annotations-bar comments-send', testid: 'annotations-send' });
      for (const d of sendable) {
        const b = button(`Send to ${d.label} with comments`, () => void sendWithComments(d), `annotations-send-to-${d.id}`);
        b.title = `Send to your ${d.label} as a PDF with these comments`;
        row.append(b);
      }
      body.append(row);
      if (sending) body.append(el('p', { cls: 'annotations-note', text: sending, testid: 'annotations-send-status' }));
    }

    // Marks made on a device on what was sent of this document (0181): yours alone, in no file, until kept.
    const keptIds = new Set(all.map((a) => a.id));
    const fromDevice = s.marks.filter((m) => !keptIds.has(m.id));
    if (fromDevice.length || s.marksNote) {
      const labels = [...new Set(fromDevice.map((m) => m.device.label))];
      const box = el('div', { cls: 'comments-device-marks', testid: 'annotations-device-marks' });
      box.append(el('h4', { text: `From your ${labels.join(' and ') || 'devices'}` }));
      box.append(el('p', { cls: 'annotations-note', text: 'Only you see these until you keep them.' }));
      const placed = new Map(placedMarks(s, doc).map((p) => [p.mark.id, p]));
      // A highlight can be kept where it is found; ink always (on the document, where it has no passage).
      const keepable = fromDevice.filter((m) => placed.has(m.id) || m.kind === 'ink');
      const bar = el('div', { cls: 'annotations-bar' });
      if (state && keepable.length > 1) bar.append(button(`Keep all ${keepable.length}`, () => {
        for (const m of keepable) keepMark(s, m);
        s.base.tell();
      }, 'annotations-keep-all'));
      bar.append(button('Check again', () => s.loadMarks(true), 'annotations-marks-check'));
      box.append(bar);
      if (s.marksNote) box.append(el('p', { cls: 'annotations-note warn', text: s.marksNote, testid: 'annotations-marks-note' }));
      for (const m of fromDevice) {
        const at = placed.get(m.id);
        const row = el('div', { cls: 'comments-device-mark-row', testid: 'annotations-device-mark' });
        row.dataset.mark = m.id;
        row.dataset.kind = m.kind;
        const shown = m.kind === 'ink' ? (at && m.passage ? `${m.placed === 'beside' ? 'Beside' : 'On'} “${m.passage.exact}”` : whereOn(m)) : `“${m.text ?? ''}”`;
        const quote = at ? button(shown, () => {
          view.focus();
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at.from, at.to)).scrollIntoView());
        }, 'annotations-device-mark-quote', 'annotations-quote') : el(m.kind === 'ink' ? 'p' : 'blockquote', { text: shown, cls: m.kind === 'ink' ? 'annotations-note' : undefined });
        if (at) quote.title = 'Show it in the document';
        quote.style.setProperty('--kuraa-mark', m.kind === 'ink' ? '#555555' : (MARK_COLOURS[m.colour] ?? MARK_COLOURS.yellow!));
        row.append(quote);
        const drawing = drawingOf(m);
        if (drawing) {
          const img = el('img', { cls: 'comments-drawing', testid: 'annotations-device-drawing' }) as HTMLImageElement;
          img.src = drawing;
          img.alt = `Written on ${m.device.label}`;
          row.append(img);
        }
        const where = m.page === null ? `a page added on your ${m.device.label}` : `page ${m.page}`;
        row.append(el('div', { cls: 'annotations-meta', text: at || m.kind === 'ink' ? `${m.sent}, ${where}` : `${m.sent}, ${where}: not found in the text now` }));
        if ((at || m.kind === 'ink') && state) row.append(el('div', { cls: 'annotations-actions' }, button(at || m.kind !== 'ink' ? 'Keep' : 'Keep, on the document', () => {
          keepMark(s, m);
          s.base.tell();
        }, 'annotations-keep')));
        box.append(row);
      }
      body.append(box);
    }

    // A comment on the document is written at its top, as one on a passage is at the passage.

    // The threads: comments on the document first, then each on a passage, in the order of the text; their replies under them.
    const replies = new Map<string, Shown[]>();
    for (const a of all) if (a.kind === 'reply' && a.about?.kind === 'annotation') replies.set(a.about.id, [...(replies.get(a.about.id) ?? []), a]);
    const inOrder = (a: Shown, b: Shown) => (a.from ?? -1) - (b.from ?? -1) || String(a.item.created).localeCompare(String(b.item.created));
    const comments = all.filter((a) => open(a) && !a.lost).sort(inOrder);
    const resolved = all.filter((a) => threaded(a.kind) && a.resolved).sort(inOrder);
    const shownIds = new Set(comments.map((c) => c.id));

    const entry = (a: Shown, isReply: boolean) => {
      const wrap = el('div', { cls: isReply ? 'comments-reply' : 'comments-comment', testid: isReply ? 'annotations-reply' : 'annotations-comment-row' });
      const who = whoMade(ctx, a);
      wrap.append(el('div', { cls: 'annotations-meta', text: `${who.name} · ${when(String(a.item.created ?? ''))}${a.item.modified && a.item.modified !== a.item.created ? ' · edited' : ''}`, title: a.mine ? undefined : who.title }));
      if (s.editing === a.id && a.mine && state) {
        wrap.append(composer(`edit:${a.id}`, 'Your comment', (text) => {
          editComment(state, a.id, text);
          s.editing = null;
          s.base.tell();
        }, () => {
          s.editing = null;
          s.base.tell();
        }, textOf(a.item)));
      } else {
        const text = el('div', { cls: 'annotations-text' });
        text.append(...written(shownText(a.item)));
        wrap.append(text, ...[drawingEl(a.item)].filter((x): x is HTMLElement => !!x));
        const actions = el('div', { cls: 'annotations-actions' });
        if (!isReply && state) actions.append(button('Reply', () => {
          s.replyTo = a.id;
          s.base.tell();
        }, 'annotations-reply-button'), button(a.resolved ? 'Reopen' : 'Resolve', () => resolveThread(s.base, doc, a.id, !a.resolved), 'annotations-resolve'));
        if (a.mine && state) {
          actions.append(button('Edit', () => {
            s.editing = a.id;
            s.base.tell();
          }, 'annotations-edit'), button('Delete', () => {
            removeOwn(state, a.id);
            s.base.tell();
          }, 'annotations-delete', 'danger'));
        }
        if (actions.childNodes.length) wrap.append(actions);
      }
      return wrap;
    };

    const threadOf = (c: Shown) => {
      const thread = el('div', { cls: c.id === s.focus ? 'comments-thread comments-focus' : 'comments-thread', testid: 'annotations-thread' });
      thread.dataset.annotation = c.id;
      if (c.about?.kind === 'passage' && c.lost) thread.append(el('blockquote', { text: c.about.exact }));
      else if (c.about?.kind === 'passage') {
        const q = button(`“${c.about.exact}”`, () => {
          s.focus = c.id;
          select(view, c);
          s.base.tell();
        }, 'annotations-quote', 'annotations-quote');
        q.title = 'Show it in the document';
        thread.append(q);
      } else thread.append(el('p', { cls: 'annotations-note', text: 'On the document' }));
      if (isInline(c.item)) thread.append(el('p', { cls: 'annotations-note', text: 'Inline: shown in the text', testid: 'annotations-inline-note' }));
      thread.append(entry(c, false));
      for (const r of (replies.get(c.id) ?? []).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)))) thread.append(entry(r, true));
      if (s.replyTo === c.id && state) {
        thread.append(composer(`reply:${c.id}`, 'Your reply', (text) => {
          const item = newItem(ctx, me!, 'replying', text, c.id);
          state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
          s.replyTo = null;
          s.base.tell();
        }, () => {
          s.replyTo = null;
          s.base.tell();
        }));
      }
      if (c.id === s.focus) queueMicrotask(() => thread.scrollIntoView({ block: 'nearest' }));
      return thread;
    };
    const list = el('div', { cls: 'comments-threads' }, ...comments.map(threadOf));
    if (!comments.length && !resolved.length && !s.onDocument) list.append(el('p', { cls: 'annotations-note', text: 'No comments yet. Select some text, then Comment (⌥⌘M).' }));
    body.append(list);

    if (resolved.length) {
      const box = el('details', { cls: 'comments-lost', testid: 'annotations-resolved' }, el('summary', { text: `Resolved (${resolved.length})` }), el('div', { cls: 'comments-threads' }, ...resolved.map(threadOf)));
      box.open = unfolded;
      box.ontoggle = () => (unfolded = box.open);
      body.append(box);
    }

    // No longer found: comments whose passages are gone, and replies whose comments are gone. Kept, never dropped.
    const lost = all.filter((a) => (open(a) && a.lost) || (a.kind === 'reply' && a.about?.kind === 'annotation' && !shownIds.has(a.about.id) && !all.some((x) => x.id === (a.about as { id: string }).id && threaded(x.kind))));
    if (lost.length) {
      const box = el('details', { cls: 'comments-lost', testid: 'annotations-lost' });
      box.append(el('summary', { text: `No longer found (${lost.length})` }));
      for (const a of lost) {
        const row = el('div', { cls: 'comments-comment' });
        if (a.about?.kind === 'passage') row.append(el('blockquote', { text: a.about.exact }));
        const who = whoMade(ctx, a);
        row.append(el('div', { cls: 'annotations-meta', text: `${who.name} · ${when(String(a.item.created ?? ''))}`, title: a.mine ? undefined : who.title }), el('div', { cls: 'annotations-text', text: shownText(a.item) }));
        if (a.mine && state) row.append(el('div', { cls: 'annotations-actions' }, button('Delete', () => removeOwn(state, a.id), 'annotations-delete', 'danger')));
        box.append(row);
      }
      body.append(box);
    }
  }

  draw();
  // The document changing (typing, another opened): drawn again only if what is shown changed.
  const off = opened.onChange(() => draw(false));
  return () => {
    off();
    stopSendable?.();
    if (store) store.base.listeners.delete(told);
    body.remove();
  };
}

/** The workspace's newest comments, everyone's, each opening at its passage. */
function mountRecent(root: HTMLElement, ctx: PageContext, surface: SurfaceFrame): () => void {
  const body = el('div', { cls: 'annotations-panel', testid: 'annotations-recent' });
  root.append(viewLink('← Comments in this document', 'annotations-to-comments', () => ctx.window.open(COMMENTS), surface.document), body);
  let live = true;
  // `by` is the name written inside; whose own file it is in (`person`, absent from an older host) says who wrote it (0136).
  let rows: { path: string; person?: string; id: string; kind: string; text: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null }[] | null = null;
  const draw = async () => {
    rows = null;
    body.replaceChildren(el('p', { cls: 'annotations-note', text: 'Looking…' }));
    try {
      const got = await ctx.route(RECENT, { query: {} });
      if (!live) return;
      rows = got;
    } catch (e) {
      if (live) body.replaceChildren(el('p', { cls: 'annotations-note', text: (e as Error).message }));
      return;
    }
    show();
  };
  /** The rows, as they are (drawn again as people's names come). */
  const show = () => {
    if (!rows) return;
    body.replaceChildren();
    if (!rows.length) body.append(el('p', { cls: 'annotations-note', text: 'No comments in this workspace yet.' }));
    for (const r of rows) {
      const row = el('button', { cls: 'annotations-recent', testid: 'annotations-recent-row' });
      row.type = 'button';
      const who = whoMade(ctx, { item: { creator: { name: r.by } }, person: r.person ?? null });
      row.append(el('span', { cls: 'annotations-meta', text: `${r.path} · ${who.name} · ${when(r.created)}${r.kind === 'reply' ? ' · reply' : ''}`, title: who.title }));
      if (r.quote) row.append(el('blockquote', { text: r.quote }));
      row.append(el('span', { cls: 'annotations-text', text: r.text }));
      row.onclick = () => ctx.files.open(r.path, r.at ?? undefined);
      body.append(row);
    }
  };
  const names = namesOf(ctx);
  names.listeners.add(show);
  void draw();
  return () => {
    live = false;
    names.listeners.delete(show);
    body.remove();
  };
}

/** Its own editor half: its commands, and what it offers beside a selection, done in the base's document (by its view). */
function ownEditor(): EditorParts {
  return {
    commands: {
      comment: (view) => {
        const d = byView.get(view);
        return !!d && openCommentBox(d, view);
      },
      inline: (view) => {
        const d = byView.get(view);
        return !!d && openInline(d, view);
      },
    },
    // Where yours can be kept (the base's room).
    selectionActions: (view) => (byView.get(view)?.base.ctx.state ? [{ command: 'comment', testid: 'annotations-comment' }, { command: 'inline', label: 'Inline', testid: 'annotations-inline' }] : []),
  };
}

/** What it contributes to the base: its drawing in each open document, and on a file shown as it is. */
export const commentsKind: ClientKind = {
  editor: (base) => editor(base),
  // A file shown as it is (0202: a PDF), with the base's context (whose route writes the files there): its passages
  // highlighted and commented on. Its panels and what it tells, by its own context.
  shown: (ctx) => shownFile(ctx, { newItem, resolving, whoMade, when, openPanel: (id) => ownCtx?.window.open(id), notify: (text, kind) => ownCtx?.notify(text, kind) }),
};

// Its page part (0417 §3). Marks made on a device (0181), shown as the person's own layer and kept as highlights; the
// document sent there with its comments (rendered first): through its own context, kept while it is in use.
export const commentsPage = definePage('comments', (ctx) => {
  ownCtx = ctx;
  return {
    contributes: [
      // What it draws, it draws in the base's editor (its contribution, given each open document's annotations).
      contribute(KINDS, commentsKind),
      // Done in the open document, by its editor (commands, in ownEditor()), with the focus there.
      contribute(EDITOR_PLUGINS, { open: () => ownEditor() }),
      contribute(SHELL_MENUS_2, {
        group: 'Comments',
        commands: [
          { id: 'comment', label: 'Comment', keys: COMMENT_KEYS, about: 'editor', help: 'Comment on the selected text, in a box beside it (↵ saves)' },
          { id: 'inline', label: 'Inline comment', keys: INLINE_KEYS, about: 'editor', help: 'Comment on the selected text' },
        ],
        // The comments' surface, under Show (0192). An inline comment is made at the selection (its actions, its keys);
        // a comment on the document as a whole, under its title (shown while it is pointed at).
        documentMenu: () => [
          { command: COMMENTS, testid: 'menu-comments' },
          // Hidden or shown (0680), for every document: the item says what it does.
          hidden
            ? { label: 'Show comments', title: 'Show comments in every document', run: () => setHidden(false), testid: 'menu-comments-show' }
            : { label: 'Hide comments', title: 'Hide comments in every document, for you', run: () => setHidden(true), testid: 'menu-comments-hide' },
        ],
      }),
      // Beside the document, and beside a PDF too (0214), listing its comments and highlights.
      contribute(SHELL_SURFACES_2, {
        id: COMMENTS,
        label: 'Comments',
        place: { region: 'beside' },
        about: 'document',
        shown: true,
        opens: { keys: PANEL_KEYS, help: 'Show the document’s comments' },
        mount: (element, surface) => mountCommentsPanel(element, ctx, surface),
      }),
      contribute(SHELL_SURFACES_2, {
        id: RECENT_SURFACE,
        label: 'Recent comments',
        place: { region: 'beside' },
        opens: {},
        mount: (element, surface) => mountRecent(element, ctx, surface),
      }),
    ],
    styles: STYLES,
    close() {
      if (ownCtx === ctx) ownCtx = null;
    },
  };
});
