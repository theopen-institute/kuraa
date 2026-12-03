// The annotations feature's client half (./index has its host half): comments
// and replies, on passages and documents (docs/decisions/0082-annotations.md).
//
// - Comments (where the workspace comments: so unless turned off), written and
//   read where the text is (./commentbox): Comment beside a selection (⌥⌘M)
//   opens a box just below it to write in, Enter saves; commented passages are
//   tinted, with a speech bubble in the margin at each (0129), in its maker's
//   colour, which opens its thread in a card
//   below the passage (reply, edit or delete your own). In any document you
//   read, whether or not you may change it.
// - Inline comments (./inline; docs/decisions/0133-inline-comments.md): a
//   comment whose thread is drawn in the text, after its passage's block, as a
//   conversation (Inline comment, ⌥⇧⌘M, on a selection or the caret's block).
// - The Comments panel (⌥⌘K): the document's threads in order, each comment
//   with its replies; reply, and edit or delete your own; comment on the whole
//   document; whose are shown (everyone's, or yours: your choice, in this
//   browser); and those no longer found, whose passages are gone.
// - Recent comments (a panel of the workspace): everyone's newest, each opening
//   at its passage.
// - On the document as a whole (0082, revision): its comments and its codes
//   under its title, above its text: each comment's thread drawn as an inline
//   comment's is, its codes as chips (each opening what a tag in the margin
//   does). Begun from Comment and Code, shown under the title while it is
//   pointed at, or from the Comments panel.
// - Coding (where the workspace codes): # typed over a selection, or at the
//   caret, opens a box to name a code (./codebox): those there are suggested,
//   and Enter applies the one named, or makes it (Code beside a selection, and
//   ⌥⌘U, open it too). Each coding is a tag in the right margin with its code's
//   name; its passage is highlighted only while it, or the passage, is pointed
//   at; a tag opens what can be done (remove yours, find every passage with the
//   code). The Codes panel (the codebook as a tree, with counts: add, rename,
//   define, colour, nest, merge, delete); the Retrieve panel (every passage
//   coded with a code, and those under it, across the workspace).
//
// - Marks made on a device (docs/decisions/0181-devices.md, step 2): the
//   highlights made on a reMarkable on what was sent of the document, read from
//   the device through the host and shown as your own layer (underlined in the
//   text, listed in the Comments panel under From your reMarkable): yours alone,
//   in no file. Keep (one, or all) makes each an annotation of yours, a highlight
//   (motivation `highlighting`), drawn and replied to as a comment is. Ink made
//   there (step 3) the same: its drawing shown; kept, a comment of yours whose
//   body is the drawing, on the words it is over or beside, or on the document,
//   saying where it was. Send to reMarkable with comments (step 4) renders the
//   document as a PDF and sends it with the comments shown here drawn in: on the
//   tablet, highlights on their passages and the comments beside them.
//
// Yours are in the room, changed live; everyone else's are in the room while a
// device of theirs is, else read from their files and found again by quote.
// Drawn with the DOM alone: a feature does not depend on the client's framework.
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Node, ResolvedPos } from 'prosemirror-model';
import { browserStorage, defineClientFeature, type FeatureClientContext, type FeatureEditorContext, type FeaturePanelContext, type Json, type MarginItem } from '@kuraa/feature-kit/client';
import { INLINE_CLASS, SUFFIX, aboutOf, authorOf, codeOf, creatorColourOf, findPassage, imageOf, isInline, isPoint, kindOf, readPage, shownText, textOf, type About, type Item } from './format.js';
import { S } from './strings.js';
import { CODEBOOK, codeTree, resolveCode, type Code, type Codebook } from './codebook.js';
import { openCodeBox, openMenu, type ScreenBox, type Suggestion } from './codebox.js';
import { composer as cardComposer, openCard, type Card } from './commentbox.js';
import { INLINE_CSS, threadView, type Thread, type ThreadView } from './inline.js';
import { SHOWN_CSS, mountShownComments, onShownComments, shownCommentsOf, shownFile } from './shown.js';
import type { RoomAnnotation } from './index.js';
import type { DeviceMark, DeviceView } from '@kuraa/devices/contract';
import type { SentComment } from '@kuraa/feature-kit/client';
import { DEVICE_SERVICE, type DeviceService } from '@kuraa/devices/contract';

const COMMENT_KEYS = 'Mod-Alt-m';
const INLINE_KEYS = 'Mod-Alt-Shift-m';
const PANEL_KEYS = 'Mod-Alt-k';
const CODE_KEYS = 'Mod-Alt-u';

/** An annotation as shown: whose, where it is in the document now (if it is about a passage that is found). */
interface Shown {
  id: string;
  person: string;
  mine: boolean;
  item: Item;
  kind: 'comment' | 'reply' | 'coding' | 'highlight' | 'other';
  about: About | null;
  from: number | null;
  to: number | null;
  /** About a passage no longer found. */
  lost: boolean;
}

/** What the open document's editor and its panel share. */
interface Store {
  ctx: FeatureEditorContext;
  view: EditorView | null;
  /** People's files, as they are (those with no device in the room are shown from them). */
  files: { person: string; text: string }[];
  /** A comment being written on a passage, in its box at the text: anchors at its ends, and its quote. */
  pending: { from: Json; to: Json; quote: string } | null;
  /** The card open at the text (a comment being written, or a thread), and what it is for (`new`, or the comment's id). */
  card: Card | null;
  cardFor: string | null;
  /** A comment being written on the whole document (in a thread at the top of the document). */
  onDocument: boolean;
  /** The code box open for the document as a whole. */
  codingDocument: boolean;
  /** What is drawn at the top of the document, about it as a whole (made once, kept while the document is open). */
  top: TopBand | null;
  /** The comment a reply is being written to, or being edited. */
  replyTo: string | null;
  editing: string | null;
  /** What is typed, by composer, so drawing again keeps it. */
  drafts: Map<string, string>;
  /** The thread to show (its 💬 was clicked). */
  focus: string | null;
  listeners: Set<() => void>;
  /** Found passages of people's files, for one document. */
  cached: { doc: Node | null; shown: Shown[] };
  /**
   * Everyone's, as last found for one document (0136): found once for a document and a state of the room, not by every
   * reader at every transaction (each anchor's place costs a walk of the document). Let go (`stale`) when the room's
   * state, the files, or whose are shown change, and when the editor has taken a change to the text.
   */
  all: { doc: Node; whose: Whose; shown: readonly Shown[] } | null;
  /** What is being coded while the code box is open (a passage, or a point: both ends one place): shown in the text meanwhile. */
  coding: { from: Json; to: Json } | null;
  /** How to close the code box, while it is open. */
  closeBox: (() => void) | null;
  /** How to close the menu a tag in the margin last opened (closed already, it does nothing). */
  closeMenu: (() => void) | null;
  /** Typing as text what the code box was given (`#`, `# `): # then is typed, not taken for a code. */
  typing: boolean;
  /** The codings pointed at: by their tag in the margin, or by their passage in the text (their groups' keys). */
  hoverTag: string | null;
  hoverText: Set<string>;
  /** Inline comments' threads, drawn in the text (one element each, kept while the thread is), by comment id ('new': one begun). */
  threads: Map<string, ThreadView>;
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

/** A device's mark, not kept, where it is in the text. */
interface Placed { mark: DeviceMark; from: number; to: number }

/**
 * What is drawn under the document's title about it as a whole: what begins a comment or a code on it (shown while the
 * title is pointed at), its codes, then its comments' threads.
 */
interface TopBand {
  element: HTMLElement;
  actions: HTMLElement;
  comment: HTMLElement;
  code: HTMLElement;
  codes: HTMLElement;
  threads: HTMLElement;
  /** What the codes' row shows, as it was last drawn. */
  codesShown: string;
}

/** The id of a comment on the document being begun, as its thread is known by. */
const DOC_NEW = 'doc:new';

/** The header block a document's format draws as its title (the Pandoc format's front matter), first in the document. */
const HEADER_NODE = 'front_matter';

/** A comment, or a highlight kept from a device: what is drawn at its passage and listed as a thread. */
const threaded = (kind: Shown['kind']) => kind === 'comment' || kind === 'highlight';

/** A mark's colour as the text shows it. */
const MARK_COLOURS: Record<string, string> = { yellow: '#e8c200', green: '#4caf50', pink: '#e91e8c', blue: '#2196f3', red: '#e53935', gray: '#9e9e9e' };

/** The device's marks not kept, each where it is in the text now (as files' annotations are found: by quote, in the source). */
function placedMarks(store: Store, doc: Node): Placed[] {
  if (store.marksPlaced?.doc === doc) return store.marksPlaced.placed;
  const kept = new Set(collect(store, doc).map((s) => s.id));
  const placed: Placed[] = [];
  const marks = store.marks.filter((m) => m.passage && !kept.has(m.id));
  if (marks.length) {
    const text = store.ctx.type.serialize(doc);
    const map = store.ctx.sourceMap(doc);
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
function keepMark(store: Store, mark: DeviceMark): boolean {
  const state = store.ctx.state;
  const view = store.view;
  if (!state || !view) return false;
  const p = mark.passage ? placedMarks(store, view.state.doc).find((x) => x.mark.id === mark.id) : undefined;
  if (mark.kind === 'highlight' && !p) return false;
  const name = store.ctx.path.slice(store.ctx.path.lastIndexOf('/') + 1);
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
    creator: creator(store.ctx, state.me),
    generator: { type: 'Software', name: mark.device.label },
    ...(mark.kind === 'ink' && drawing ? { body: p ? { type: 'Image', id: drawing, format: 'image/svg+xml' } : [{ type: 'TextualBody', value: whereOn(mark), format: 'text/markdown', purpose: 'commenting' }, { type: 'Image', id: drawing, format: 'image/svg+xml' }] } : {}),
    target,
  };
  state.update({ set: { [mark.id]: (p ? { item, from: state.anchorAt(p.from, 1), to: state.anchorAt(p.to, -1) } : { item }) as unknown as Json } });
  store.marksPlaced = null;
  return true;
}

/**
 * The document's threads as they are sent with it to a device (step 4): each comment or highlight kept, on its
 * passage or the document, with its replies; one whose passage is gone goes too, and is said to be not found.
 */
function threadsToSend(ctx: FeatureClientContext, all: readonly Shown[]): SentComment[] {
  const replies = new Map<string, Shown[]>();
  for (const a of all) if (a.kind === 'reply' && a.about?.kind === 'annotation') replies.set(a.about.id, [...(replies.get(a.about.id) ?? []), a]);
  return all.filter((a) => threaded(a.kind)).sort((a, b) => (a.from ?? Infinity) - (b.from ?? Infinity) || String(a.item.created).localeCompare(String(b.item.created))).map((a) => {
    const text = textOf(a.item);
    return {
      quote: a.about?.kind === 'passage' && a.about.exact ? { exact: a.about.exact, prefix: a.about.prefix, suffix: a.about.suffix } : null,
      by: whoMade(ctx, a).name,
      text: text || shownText(a.item),
      ...(a.kind === 'highlight' && !text ? { highlightOnly: true } : {}),
      replies: (replies.get(a.id) ?? []).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created))).map((r) => ({ by: whoMade(ctx, r).name, text: shownText(r.item) })),
    };
  });
}

/** An annotation's drawing, shown as an image under its text, where it has one. */
function drawingEl(item: Item): HTMLElement | null {
  const src = imageOf(item);
  if (!src) return null;
  const img = document.createElement('img');
  img.className = 'kuraa-drawing';
  img.src = src;
  img.alt = shownText(item);
  img.dataset.testid = 'annotations-drawing';
  return img;
}

// ---------------------------------------------------------------------------
// The codebook, as the client has it: one per workspace (per feature context), read from the host and read again
// when it says it changed.

export interface Codes {
  book: Codebook;
  path: string;
  loaded: boolean;
  listeners: Set<() => void>;
  reload(): Promise<void>;
}
const codebooks = new WeakMap<object, Codes>();

/** The codebook for a feature context (its workspace), loaded once and kept up to date. */
export function codesOf(ctx: FeatureClientContext): Codes {
  let c = codebooks.get(ctx.request);
  if (c) return c;
  const codes: Codes = {
    book: { scheme: '', label: 'Codebook', codes: [] },
    path: CODEBOOK,
    loaded: false,
    listeners: new Set(),
    async reload() {
      try {
        const r = (await ctx.request('GET', 'codebook')) as unknown as { path: string; book: Codebook };
        codes.book = r.book;
        codes.path = r.path;
      } catch { /* off, or the host cannot say: as it was */ }
      codes.loaded = true;
      for (const fn of [...codes.listeners]) fn();
    },
  };
  c = codes;
  codebooks.set(ctx.request, c);
  ctx.onMessage((m) => {
    if (m && typeof m === 'object' && !Array.isArray(m) && (m as { codebook?: unknown }).codebook) void codes.reload();
  });
  void codes.reload();
  return c;
}

// ---------------------------------------------------------------------------
// People's names (0136): an annotation is shown as by whose own file it is in, by the name the workspace knows them
// by, asked of the core (one per feature context, as the codebook is) and kept; asked again where someone is not known
// (one just joined, another workspace opened), at most every so often.

export interface Names {
  known: Map<string, string>;
  /** Changed each time what is known changes: what is drawn from it is drawn again. */
  version: number;
  listeners: Set<() => void>;
  /** Ask the core again, unless it was asked a moment ago. */
  ask(): void;
}
const ASK_AGAIN_MS = 20_000;
const peopleNames = new WeakMap<object, Names>();

/** The names of the workspace's people for a feature context, loaded once and asked again where one is missing. */
export function namesOf(ctx: FeatureClientContext): Names {
  let n = peopleNames.get(ctx.request);
  if (n) return n;
  let last = -Infinity;
  let asking = false;
  const names: Names = {
    known: new Map(),
    version: 0,
    listeners: new Set(),
    ask() {
      if (asking || !ctx.people || Date.now() - last < ASK_AGAIN_MS) return;
      asking = true;
      last = Date.now();
      ctx.people().then((got) => {
        // Added to, never taken from: someone since taken out keeps the name they had, not the one their file says.
        let changed = false;
        for (const [id, name] of Object.entries(got)) {
          if (typeof name !== 'string' || !name.trim() || names.known.get(id) === name.trim()) continue;
          names.known.set(id, name.trim());
          changed = true;
        }
        if (!changed) return;
        names.version++;
        for (const fn of [...names.listeners]) fn();
      }, () => undefined).finally(() => {
        asking = false;
      });
    },
  };
  n = names;
  peopleNames.set(ctx.request, n);
  names.ask();
  return n;
}

/**
 * Who made an annotation, as shown (0136): the person whose own file it is in (`owner`), by the name the workspace knows
 * them by; you, where it has not said (a workspace not synced, where every file of yours is yours by your ID), by your
 * name here. The name written inside only where nobody by that ID is known (authorOf).
 */
function authorIn(ctx: FeatureClientContext, item: Item, owner: string | null): { name: string; named: string | null } {
  const names = namesOf(ctx);
  return authorOf(item, owner, (person) => {
    const known = names.known.get(person);
    if (known) return known;
    if (person === ctx.status().me) return ctx.person().name;
    names.ask();
    return null;
  });
}

/** Who made an annotation, in words ('Someone' where nothing names them), and a quiet note where it names another (0136). */
function whoMade(ctx: FeatureClientContext, a: { item: Item; person: string | null }): { name: string; title: string | undefined } {
  const { name, named } = authorIn(ctx, a.item, a.person);
  return { name: name || S.someone, title: named ? S.namedOther(named) : undefined };
}

/** Whether the workspace codes. */
const coding = (ctx: FeatureClientContext) => ctx.status().settings.coding === true;
/** Whether the workspace comments: so unless turned off (it always did, before it could be). */
const commenting = (ctx: FeatureClientContext) => ctx.status().settings.comments !== false;
/** A coding's code, as it is now (merged codes followed), or null: none, or one deleted (shown as no longer in the codebook). */
const codeFor = (codes: Codes, item: Item): Code | null => {
  const id = codeOf(item);
  const code = id ? resolveCode(codes.book, id) : null;
  return code && !code.deleted ? code : null;
};

/** The live document's store, by path, for its panel. */
const stores = new Map<string, Store>();
const tell = (s: Store) => {
  for (const fn of [...s.listeners]) fn();
};

// Whose are shown: the reader's choice (0082), kept in this browser.
const WHOSE_KEY = 'kuraa:annotations-whose';
type Whose = 'everyone' | 'mine';
const loadWhose = (): Whose => (browserStorage().local.get(WHOSE_KEY) === 'mine' ? 'mine' : 'everyone');
const saveWhose = (w: Whose) => browserStorage().local.set(WHOSE_KEY, w);

/** What was found is no longer so (0136): found again when next asked for; the files' passages too, where they may have changed. */
function stale(store: Store, files = true) {
  store.all = null;
  if (files) store.cached = { doc: null, shown: [] };
}

/** Everyone's annotations in a document, as shown: the room's, and the files of people with no device in it. Not to be changed: kept (0136). */
function collect(store: Store, doc: Node): readonly Shown[] {
  const { ctx } = store;
  const state = ctx.state;
  const whose: Whose = state ? loadWhose() : 'everyone';
  if (store.all && store.all.doc === doc && store.all.whose === whose) return store.all.shown;
  const out: Shown[] = [];
  const live = new Set<string>();
  if (state) {
    const add = (person: string, entries: { [key: string]: Json }, mine: boolean) => {
      for (const [id, v] of Object.entries(entries)) {
        const e = v as unknown as RoomAnnotation;
        if (!e || typeof e !== 'object' || !e.item) continue;
        const from = e.from !== undefined && !e.lost ? state.positionOf(e.from) : null;
        const to = e.to !== undefined && !e.lost ? state.positionOf(e.to) : null;
        const found = from !== null && to !== null && (to > from || (to === from && isPoint(aboutOf(e.item)))) && to <= doc.content.size;
        // Anchored at a passage: about it, as the text has it now (a new one names its passage only once its file is written).
        const named = aboutOf(e.item);
        const about: About | null = found && named?.kind !== 'passage' ? { kind: 'passage', exact: doc.textBetween(from!, to!, ' '), prefix: '', suffix: '', start: null, end: null } : named;
        out.push({ id, person, mine, item: e.item, kind: kindOf(e.item), about, from: found ? from : null, to: found ? to : null, lost: about?.kind === 'passage' && !found });
      }
    };
    live.add(state.me);
    add(state.me, state.entries(), true);
    for (const [p, entries] of Object.entries(state.others())) {
      live.add(p);
      add(p, entries, false);
    }
  }
  if (store.cached.doc !== doc) {
    const files = store.files.filter((f) => !live.has(f.person));
    const shown: Shown[] = [];
    if (files.length) {
      const text = ctx.type.serialize(doc);
      const map = ctx.sourceMap(doc);
      for (const f of files) {
        for (const item of readPage(f.text)) {
          const about = aboutOf(item);
          const at = about?.kind === 'passage' ? findPassage(text, about) : null;
          const point = at !== null && isPoint(about);
          const from = at ? map.toDoc(at.from, point ? -1 : 1) : null;
          shown.push({ id: String(item.id), person: f.person, mine: state?.me === f.person, item, kind: kindOf(item), about, from, to: at ? (point ? from : map.toDoc(at.to, -1)) : null, lost: about?.kind === 'passage' && !at });
        }
      }
    }
    store.cached = { doc, shown };
  }
  const all = [...out, ...store.cached.shown.filter((s) => !live.has(s.person))];
  const shown = whose === 'mine' ? all.filter((s) => s.mine) : all;
  store.all = { doc, whose, shown };
  return shown;
}

const key = new PluginKey('kuraa-annotations');

/** Show a passage selected, and bring it into view. */
function select(view: EditorView, s: Shown) {
  const size = view.state.doc.content.size;
  if (s.from === null || s.to === null || s.to > size) return;
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, s.from, s.to)).scrollIntoView());
}

/** Close what is open at the text: the code box, a tag's menu, a comment's card. */
function closeOpen(store: Store) {
  store.closeBox?.();
  store.closeMenu?.();
  store.closeMenu = null;
  store.card?.close('away');
}

/** Where a passage is on screen now, for a box or card to open just below its end; null where it cannot be said. */
function screenAt(view: EditorView, from: number | null, to: number | null): ScreenBox | null {
  if (view.isDestroyed || from === null || to === null || from > to || to > view.state.doc.content.size) return null;
  try {
    const end = view.coordsAtPos(to, -1);
    return { left: end.left, top: view.coordsAtPos(from).top, bottom: end.bottom };
  } catch {
    return null;
  }
}

/** A comment of yours changed: its text, and when. */
function editComment(state: NonNullable<FeatureEditorContext['state']>, id: string, text: string) {
  const was = state.entries()[id] as unknown as RoomAnnotation | undefined;
  if (!was) return;
  const b = (was.item.body && typeof was.item.body === 'object' && !Array.isArray(was.item.body) ? was.item.body : {}) as { [k: string]: Json };
  state.update({ set: { [id]: { ...was, item: { ...was.item, body: { ...b, value: text }, modified: new Date().toISOString() } } as unknown as Json } });
}

/**
 * Write a comment on what is selected, in a box just below it (Comment beside a selection, ⌥⌘M): Enter saves it, as a
 * comment of yours. False where there is nothing to comment on (no room, comments off, a selection of nothing but space).
 */
function openCommentBox(store: Store, view: EditorView, range?: { from: number; to: number }): boolean {
  const { ctx } = store;
  const room = ctx.state;
  if (!room || !commenting(ctx) || view.isDestroyed) return false;
  const { from, to } = range ?? view.state.selection;
  const quote = from < to ? view.state.doc.textBetween(from, to, ' ') : '';
  if (!quote.trim()) return false;
  closeOpen(store);
  const pending = { from: room.anchorAt(from, 1), to: room.anchorAt(to, -1), quote };
  store.pending = pending;
  store.cardFor = 'new';
  let typed = '';
  let saved = false;
  const where = () => [ctx.state?.positionOf(pending.from) ?? null, ctx.state?.positionOf(pending.to) ?? null] as const;
  store.card = openCard({
    testid: 'comment-box',
    label: 'Comment on the passage selected',
    at: () => screenAt(view, ...where()),
    holding: () => typed.trim() !== '',
    draw: (card) => card.append(
      el('div', { cls: 'kuraa-card-head', text: `Comment as ${ctx.person().name || 'you'}` }),
      cardComposer({
        testid: 'comment-box-text',
        placeholder: 'Your comment',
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
      tell(store);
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
  tell(store);
  return true;
}

/** A comment's thread, in a card just below its passage (its 💬 in the margin): read it, reply, edit or delete your own. */
function openThread(store: Store, view: EditorView, id: string, owner?: HTMLElement) {
  const { ctx } = store;
  // Its 💬 again: closed.
  if (store.cardFor === id) {
    store.card?.close('done');
    return;
  }
  closeOpen(store);
  const draft = (k: string) => `card:${id}:${k}`;
  let editing: string | null = null;
  const thread = () => {
    const all = collect(store, view.state.doc);
    const c = all.find((a) => a.id === id && threaded(a.kind));
    if (!c) return null;
    const replies = all.filter((a) => a.kind === 'reply' && a.about?.kind === 'annotation' && a.about.id === id);
    return { c, replies: replies.sort((x, y) => String(x.item.created).localeCompare(String(y.item.created))) };
  };
  const sign = (t: ReturnType<typeof thread>) => JSON.stringify([editing, namesOf(ctx).version, t ? [t.c, ...t.replies].map((a) => [a.id, a.item.modified ?? '', textOf(a.item)]) : null]);
  let shownAs = '';
  const follow = () => {
    const t = thread();
    if (!t) card.close('done');
    else if (sign(t) !== shownAs) card.redraw();
    else card.move();
  };
  const card: Card = openCard({
    testid: 'comment-thread',
    label: 'A comment and its replies',
    owner: () => owner ?? null,
    at: () => {
      const t = thread();
      return t ? screenAt(view, t.c.from, t.c.to) : null;
    },
    holding: () => [...store.drafts].some(([k, v]) => k.startsWith(draft('')) && v.trim() !== ''),
    draw: (box) => {
      const t = thread();
      shownAs = sign(t);
      if (!t) return;
      const state = ctx.state;
      const quote = t.c.about?.kind === 'passage' ? t.c.about.exact : '';
      if (quote) box.append(el('div', { cls: 'kuraa-card-quote', text: `“${quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}”` }));
      for (const a of [t.c, ...t.replies]) {
        const row = el('div', { cls: a === t.c ? 'kuraa-card-entry' : 'kuraa-card-entry kuraa-card-reply', testid: a === t.c ? 'thread-comment' : 'thread-reply' });
        const who = whoMade(ctx, a);
        row.append(el('div', { cls: 'kuraa-meta', text: `${a.mine ? 'You' : who.name} · ${when(String(a.item.created ?? ''))}${a.item.modified && a.item.modified !== a.item.created ? ' · edited' : ''}`, title: a.mine ? undefined : who.title }));
        if (editing === a.id && a.mine && state) {
          const k = draft(`edit:${a.id}`);
          const stop = () => {
            store.drafts.delete(k);
            editing = null;
            card.redraw();
          };
          row.append(cardComposer({
            testid: 'thread-edit',
            placeholder: 'Your comment',
            action: 'Save',
            autofocus: true,
            initial: store.drafts.get(k) ?? textOf(a.item),
            input: (v) => store.drafts.set(k, v),
            save: (text) => {
              store.drafts.delete(k);
              editing = null;
              editComment(state, a.id, text);
              card.redraw();
            },
            cancel: stop,
          }));
        } else {
          row.append(el('div', { cls: 'kuraa-text', text: shownText(a.item) }), ...[drawingEl(a.item)].filter((x): x is HTMLElement => !!x));
          if (a.mine && state) {
            row.append(el('div', { cls: 'kuraa-card-tools' }, button('Edit', () => {
              editing = a.id;
              card.redraw();
              card.element.querySelector<HTMLTextAreaElement>('textarea[data-testid="thread-edit"]')?.focus();
            }, 'thread-edit-button', 'kuraa-card-link'), button('Delete', () => {
              state.update({ remove: [a.id] });
              tell(store);
            }, 'thread-delete', 'kuraa-card-link danger')));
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
          initial: store.drafts.get(k) ?? '',
          input: (v) => store.drafts.set(k, v),
          save: (text) => {
            const item = newItem(ctx, state.me, 'replying', text, id);
            store.drafts.delete(k);
            state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
            tell(store);
          },
        }));
      }
      box.append(el('div', { cls: 'kuraa-card-foot' }, button('All comments in the panel', () => {
        card.close('done');
        store.focus = id;
        ctx.openPanel('comments');
        tell(store);
      }, 'thread-panel', 'kuraa-card-link')));
    },
    closed: (how) => {
      store.listeners.delete(follow);
      for (const k of [...store.drafts.keys()]) if (k.startsWith(draft(''))) store.drafts.delete(k);
      store.card = null;
      store.cardFor = null;
      if (store.focus === id) store.focus = null;
      tell(store);
      if (how === 'escape' && !view.isDestroyed) view.focus();
    },
  });
  store.card = card;
  store.cardFor = id;
  store.focus = id;
  // Its thread changing (a reply, an edit, anyone's) drawn again; the text moving, followed.
  store.listeners.add(follow);
  tell(store);
}

// ---------------------------------------------------------------------------
// Inline comments (docs/decisions/0133-inline-comments.md): a comment's thread in the text, after its passage's block.

/**
 * Where a thread is drawn for a passage: just after the block its end is in (a paragraph, a heading, an item's
 * paragraph), or after the table it is in (never in a cell). Null where it is not in a block.
 */
function afterBlock(doc: Node, from: number, to: number): number | null {
  // A passage ending at the very start of a block (all of the one before selected, say) is the one before's.
  const end = to > from && doc.resolve(to).parentOffset === 0 && to > 1 ? Math.max(from, to - 2) : to;
  const $p = doc.resolve(Math.min(end, doc.content.size));
  for (let d = 1; d <= $p.depth; d++) {
    const n = $p.node(d);
    if (n.type.spec.tableRole === 'table' || n.type.name === 'table') return $p.after(d);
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
function inlineThread(store: Store, id: string): Thread | null {
  const view = store.view;
  if (!view || view.isDestroyed || !commenting(store.ctx)) return null;
  const doc = view.state.doc;
  if (id === 'new') {
    const n = store.inlineNew;
    return n ? { quote: n.whole || !n.quote ? null : n.quote, messages: [], canWrite: !!store.ctx.state } : null;
  }
  const all = collect(store, doc);
  const c = all.find((a) => a.id === id && a.kind === 'comment' && isInline(a.item));
  if (!c || c.from === null || c.to === null) return null;
  const replies = all.filter((a) => a.kind === 'reply' && a.about?.kind === 'annotation' && a.about.id === id).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)));
  const quote = c.about?.kind === 'passage' && c.about.exact && !wholeBlock(doc, c.from, c.to) ? c.about.exact : null;
  return { quote, canWrite: !!store.ctx.state, messages: messagesOf(store, [c, ...replies]) };
}

/** A thread's messages as shown: the comment, then its replies. */
function messagesOf(store: Store, list: Shown[]): Thread['messages'] {
  return list.map((a) => {
      // By whose own file it is in (0136), with a note where it names another.
      const by = whoMade(store.ctx, a);
      return {
        id: a.id,
        person: a.person,
        who: a.mine ? 'You' : by.name,
        named: a.mine ? null : by.title ?? null,
        // Yours in your colour as it is now; others' in the colour their annotation kept (0129).
        color: (a.mine && /^#[0-9a-f]{6}$/i.test(store.ctx.person().color) ? store.ctx.person().color : null) || creatorColourOf(a.item),
        mine: a.mine,
        when: when(String(a.item.created ?? '')),
        edited: !!a.item.modified && a.item.modified !== a.item.created,
        text: textOf(a.item),
      };
  });
}

/** Back in the text, the caret after an inline comment's passage (or where one was begun). */
function backToText(store: Store, view: EditorView, anchors: { from: Json; to: Json } | null, select = false) {
  if (view.isDestroyed) return;
  const room = store.ctx.state;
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
function threadFor(store: Store, view: EditorView, id: string): ThreadView {
  let t = store.threads.get(id);
  if (t) return t;
  const { ctx } = store;
  const anchorsOf = (): { from: Json; to: Json } | null => {
    if (id === 'new') return store.inlineNew;
    const e = ctx.state?.entries()[id] as unknown as RoomAnnotation | undefined;
    if (e?.from !== undefined && e.to !== undefined) return { from: e.from, to: e.to };
    // Someone else's: the caret after its passage, as it is now.
    const s = collect(store, view.state.doc).find((a) => a.id === id);
    return s && s.to !== null && ctx.state ? { from: ctx.state.anchorAt(s.to, -1), to: ctx.state.anchorAt(s.to, -1) } : null;
  };
  t = threadView({
    id,
    model: () => inlineThread(store, id),
    drafts: store.drafts,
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
        tell(store);
        backToText(store, view, n);
        return;
      }
      const item = newItem(ctx, state.me, 'replying', text, id);
      state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
      tell(store);
    },
    edit: (cid, text) => {
      if (ctx.state) editComment(ctx.state, cid, text);
      tell(store);
    },
    remove: (cid) => {
      ctx.state?.update({ remove: [cid] });
      tell(store);
    },
    cancel: () => {
      const n = store.inlineNew;
      for (const k of [...store.drafts.keys()]) if (k.startsWith('inline:new:')) store.drafts.delete(k);
      store.inlineNew = null;
      store.inlineHover = null;
      tell(store);
      backToText(store, view, n, true);
    },
    hover: (on) => {
      const now = on ? id : store.inlineHover === id ? null : store.inlineHover;
      if (now === store.inlineHover) return;
      store.inlineHover = now;
      tell(store);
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
function openInline(store: Store, view: EditorView): boolean {
  const { ctx } = store;
  const room = ctx.state;
  if (!room || !commenting(ctx) || view.isDestroyed) return false;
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
  closeOpen(store);
  for (const k of [...store.drafts.keys()]) if (k.startsWith('inline:new:')) store.drafts.delete(k);
  store.threads.delete('new');
  const point = from === to;
  store.inlineNew = {
    from: point ? room.anchorAt(from, -1) : room.anchorAt(from, 1),
    to: point ? room.anchorAt(from, -1) : room.anchorAt(to, -1),
    quote,
    whole: wholeBlock(view.state.doc, from, to),
  };
  store.inlineHover = 'new';
  tell(store);
  // Drawn now, not when the editor is next told, and the box to write in focused at once: what is typed next is
  // the comment's, never the document's (a moment later, it would replace what was selected).
  view.dispatch(view.state.tr.setMeta(key, true));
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
function documentThreads(store: Store, doc: Node): string[] {
  if (!commenting(store.ctx)) return [];
  const ids = collect(store, doc).filter((a) => threaded(a.kind) && a.about?.kind === 'document')
    .sort((a, b) => String(a.item.created).localeCompare(String(b.item.created))).map((a) => a.id);
  if (store.onDocument && store.ctx.state) ids.push(DOC_NEW);
  return ids;
}

/** A comment on the document's thread as it is now (one being begun: no message yet). */
function documentThread(store: Store, id: string): Thread | null {
  const view = store.view;
  if (!view || view.isDestroyed || !commenting(store.ctx)) return null;
  if (id === DOC_NEW) return store.onDocument ? { quote: null, messages: [], canWrite: !!store.ctx.state } : null;
  const all = collect(store, view.state.doc);
  const c = all.find((a) => a.id === id && threaded(a.kind) && a.about?.kind === 'document');
  if (!c) return null;
  const replies = all.filter((a) => a.kind === 'reply' && a.about?.kind === 'annotation' && a.about.id === id).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)));
  return { quote: null, canWrite: !!store.ctx.state, messages: messagesOf(store, [c, ...replies]) };
}

/** The element of a comment on the document's thread (made once, kept while it is), drawn as an inline comment's is. */
function documentThreadFor(store: Store, view: EditorView, id: string): ThreadView {
  let t = store.threads.get(id);
  if (t) return t;
  const { ctx } = store;
  const back = () => {
    if (!view.isDestroyed) view.focus();
  };
  t = threadView({
    id,
    begun: id === DOC_NEW,
    newTitle: 'New comment on the document',
    testid: 'document',
    model: () => documentThread(store, id),
    drafts: store.drafts,
    send: (text) => {
      const state = ctx.state;
      if (!state) return;
      if (id === DOC_NEW) {
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newItem(ctx, state.me, 'commenting', text, `../${name}`);
        state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
        store.onDocument = false;
        tell(store);
        back();
        return;
      }
      const item = newItem(ctx, state.me, 'replying', text, id);
      state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
      tell(store);
    },
    edit: (cid, text) => {
      if (ctx.state) editComment(ctx.state, cid, text);
      tell(store);
    },
    remove: (cid) => {
      ctx.state?.update({ remove: [cid] });
      tell(store);
    },
    cancel: () => {
      for (const k of [...store.drafts.keys()]) if (k.startsWith(`inline:${DOC_NEW}:`)) store.drafts.delete(k);
      store.onDocument = false;
      tell(store);
      back();
    },
    hover: () => undefined,
    leave: back,
  });
  store.threads.set(id, t);
  return t;
}

/** The document's codings as a whole: one chip for each code, everyone's, by the code's name. */
function documentGroups(store: Store, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of collect(store, doc)) {
    if (s.kind !== 'coding' || s.about?.kind !== 'document') continue;
    const code = codeFor(codes, s.item);
    const key = `${code?.id ?? codeOf(s.item) ?? ''}@document`;
    const g = groups.get(key) ?? { key, code, from: 0, to: 0, point: false, whole: true, list: [] };
    g.list.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.code?.label ?? '￿').localeCompare(b.code?.label ?? '￿'));
}

/** The top actions' icons: line drawings in the text's colour (paths in a 16×16 box), not emoji. */
const TOP_ICONS = {
  comment: 'M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7l-3 2.5V11.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z',
  code: 'M6.5 2.5 5 13.5M11 2.5 9.5 13.5M2.5 6h11M2 10.5h11',
};

function topIcon(path: string): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('kuraa-top-icon');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

/** An action under the title: its icon, and its label, said in full to a screen reader and as its tooltip. */
function topAction(icon: string, label: string, full: string, testid: string, run: () => void): HTMLElement {
  const b = button('', run, testid, 'kuraa-top-action');
  b.append(topIcon(icon), el('span', { text: label }));
  b.title = full;
  b.setAttribute('aria-label', full);
  return b;
}

/** The band under the document's title (made once). */
function topBand(store: Store): TopBand {
  if (store.top) return store.top;
  const live = (fn: (view: EditorView) => void) => () => {
    const view = store.view;
    if (view && !view.isDestroyed) fn(view);
  };
  const comment = topAction(TOP_ICONS.comment, 'Comment', 'Comment on the document', 'document-comment-add', live((view) => void beginDocumentComment(store, view)));
  const code = topAction(TOP_ICONS.code, 'Code', 'Code the document as a whole', 'document-code-add', live((view) => void openDocumentCoding(store, view)));
  const actions = el('div', { cls: 'kuraa-top-actions', testid: 'document-actions' }, comment, code);
  const codes = el('div', { cls: 'kuraa-top-codes', testid: 'document-codes' });
  const threads = el('div', { cls: 'kuraa-top-threads' });
  const element = el('div', { cls: 'kuraa-top', testid: 'document-annotations' }, actions, codes, threads);
  element.contentEditable = 'false';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'On the document as a whole');
  // Their keys are their own (a button's or a chip's Enter), not the editor's.
  actions.addEventListener('keydown', (e) => e.stopPropagation());
  codes.addEventListener('keydown', (e) => e.stopPropagation());
  store.top = { element, actions, comment, code, codes, threads, codesShown: '' };
  return store.top;
}

/**
 * Draw what is under the title again, where it changed: what begins a comment or a code on the document, its codes'
 * chips, and its threads (each kept, so what is typed in one stays). Whether there is anything to draw there.
 */
function drawTop(store: Store, view: EditorView, codes: Codes, doc: Node): boolean {
  const { ctx } = store;
  const groups = coding(ctx) ? documentGroups(store, codes, doc) : [];
  const ids = documentThreads(store, doc);
  const showCodes = coding(ctx) && (groups.length > 0 || store.codingDocument);
  // What begins one: where yours can be written (the document need not be one you may change).
  const canComment = !!ctx.state && commenting(ctx);
  const canCode = !!ctx.state && coding(ctx);
  if (!showCodes && !ids.length && !canComment && !canCode) return false;
  const band = topBand(store);
  band.comment.hidden = !canComment;
  band.code.hidden = !canCode;
  band.actions.hidden = !canComment && !canCode;
  // Nothing on it yet: only the actions, drawn over the space under the title, taking none of their own.
  band.element.classList.toggle('kuraa-top-empty', !showCodes && !ids.length);
  const who = (g: Group) => [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
  const shown = JSON.stringify([showCodes, !!ctx.state, namesOf(ctx).version, groups.map((g) => [g.key, g.code?.label, g.code?.color, who(g)])]);
  if (shown !== band.codesShown) {
    band.codesShown = shown;
    band.codes.hidden = !showCodes;
    band.codes.replaceChildren();
    if (showCodes) {
      band.codes.append(el('span', { cls: 'kuraa-top-label', text: 'Coded' }));
      for (const g of groups) {
        const label = g.code?.label ?? NO_CODE;
        const by = who(g);
        const chip = el('button', { cls: 'kuraa-top-code', testid: 'document-code', title: `${label}: the document as a whole, coded by ${by.join(', ')}` }, label);
        chip.type = 'button';
        chip.dataset.code = g.code?.id ?? '';
        chip.setAttribute('style', `--kuraa-code: ${g.code?.color ?? '#888888'}`);
        if (by.length > 1) chip.append(el('span', { cls: 'kuraa-top-count', text: String(by.length) }));
        chip.onclick = () => tagMenu(store, g, chip);
        band.codes.append(chip);
      }
    }
  }
  // The threads, in order: each element moved only where it is not already in its place.
  const want = ids.map((id) => documentThreadFor(store, view, id).element);
  want.forEach((e, i) => {
    if (band.threads.children[i] !== e) band.threads.insertBefore(e, band.threads.children[i] ?? null);
  });
  while (band.threads.children.length > want.length) band.threads.lastElementChild!.remove();
  return true;
}

/** Begin a comment on the document as a whole, in a thread at its top. False where none can be written. */
function beginDocumentComment(store: Store, view: EditorView): boolean {
  if (!store.ctx.state || !commenting(store.ctx) || view.isDestroyed) return false;
  closeOpen(store);
  if (!store.onDocument) {
    for (const k of [...store.drafts.keys()]) if (k.startsWith(`inline:${DOC_NEW}:`)) store.drafts.delete(k);
    store.threads.delete(DOC_NEW);
    store.onDocument = true;
    tell(store);
  }
  // Drawn now, and the box to write in focused at once.
  view.dispatch(view.state.tr.setMeta(key, true));
  const t = store.threads.get(DOC_NEW);
  if (t) {
    t.element.scrollIntoView({ block: 'nearest' });
    t.focus();
  }
  return true;
}

/**
 * Open the code box for the document as a whole, at its codes at the top: the code named there (or made) applied to
 * it, as a coding of yours (one you have already given it is not given again). False where it cannot be coded.
 */
function openDocumentCoding(store: Store, view: EditorView): boolean {
  const { ctx } = store;
  if (!ctx.state || !coding(ctx) || view.isDestroyed) return false;
  closeOpen(store);
  const codes = codesOf(ctx);
  store.codingDocument = true;
  view.dispatch(view.state.tr.setMeta(key, true));
  const row = store.top?.codes;
  const placed = !!row && !row.hidden && row.isConnected;
  if (placed) row.scrollIntoView({ block: 'nearest' });
  const r = placed ? row.getBoundingClientRect() : view.dom.getBoundingClientRect();
  const closed = () => {
    store.closeBox = null;
    store.codingDocument = false;
    tell(store);
    if (!view.isDestroyed) view.focus();
  };
  store.closeBox = openCodeBox({
    at: { left: r.left, top: r.top, bottom: placed ? r.bottom : r.top },
    point: false,
    whole: true,
    codes: () => suggestions(codes.book),
    choose: (choice) => {
      closed();
      void ('id' in choice ? Promise.resolve(choice.id) : newCode(ctx, codes, choice.label)).then((id) => {
        const state = ctx.state;
        if (!id || !state || view.isDestroyed) return;
        const wanted = resolveCode(codes.book, id)?.id ?? id;
        const had = collect(store, view.state.doc).some((s) => s.mine && s.kind === 'coding' && s.about?.kind === 'document' && (codeFor(codes, s.item)?.id ?? codeOf(s.item)) === wanted);
        if (had) return;
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newCoding(ctx, state.me, id, `../${name}`);
        state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
        tell(store);
      });
    },
    cancel: () => closed(),
  });
  tell(store);
  return true;
}

/** The codes to suggest, in the codebook's order, each with its parents' names. */
function suggestions(book: Codebook): Suggestion[] {
  const byId = new Map(book.codes.map((c) => [c.id, c]));
  return codeTree(book).map(({ code }) => {
    const parents: string[] = [];
    const seen = new Set([code.id]);
    for (let up = code.broader ? byId.get(code.broader) : undefined; up && !seen.has(up.id); up = up.broader ? byId.get(up.broader) : undefined) {
      seen.add(up.id);
      if (!up.deleted) parents.unshift(up.label);
    }
    return { code, parents };
  });
}

/** Whether the selection is in code (a code block, inline code): there, # is only ever typed. */
const inCode = (...at: ResolvedPos[]) => at.some(($p) => !!$p.parent.type.spec.code || $p.marks().some((m) => !!m.type.spec.code));

/** Make a code, by its name: its id, or null (said why) where it could not be made. */
async function newCode(ctx: FeatureClientContext, codes: Codes, label: string): Promise<string | null> {
  try {
    const r = (await ctx.request('POST', 'codebook', { op: 'add', label })) as unknown as { id: string | null; book: Codebook };
    codes.book = r.book;
    for (const fn of [...codes.listeners]) fn();
    return r.id;
  } catch (e) {
    ctx.notify(`The code “${label}” was not made: ${(e as Error).message}`, 'warn');
    return null;
  }
}

/** Type text as if typed (input rules and all: `# ` at a line's start is a heading's), not taken for a code. */
function typeAsText(store: Store, view: EditorView, text: string) {
  store.typing = true;
  try {
    for (const ch of text) {
      const { from, to } = view.state.selection;
      const plain = () => view.state.tr.insertText(ch, from, to);
      if (!view.someProp('handleTextInput', (f) => f(view, from, to, ch, plain))) view.dispatch(plain());
    }
  } finally {
    store.typing = false;
  }
}

/**
 * Open the code box for what is selected, or for the point at the caret: the code named there (or made) applied to it,
 * as a coding of yours. False where there is nothing to code (no room, coding off, a selection of nothing but space).
 */
function openCoding(store: Store, view: EditorView, range?: { from: number; to: number }): boolean {
  const { ctx } = store;
  const room = ctx.state;
  if (!room || !coding(ctx) || view.isDestroyed) return false;
  // Where # was typed, as the editor says (its selection may not yet have caught up with a click), else the selection.
  const { from, to } = range ?? view.state.selection;
  const empty = from === to;
  const quote = empty ? '' : view.state.doc.textBetween(from, to, ' ');
  if (!empty && !quote.trim()) return false;
  closeOpen(store);
  const codes = codesOf(ctx);
  // A point: both ends at the caret, kept after what is before it as text is typed there.
  const anchors = empty ? { from: room.anchorAt(from, -1), to: room.anchorAt(from, -1) } : { from: room.anchorAt(from, 1), to: room.anchorAt(to, -1) };
  store.coding = anchors;
  const end = view.coordsAtPos(to);
  const closed = () => {
    store.closeBox = null;
    store.coding = null;
    tell(store);
    if (view.isDestroyed) return;
    // Back where # was typed: the passage selected again (to code it again, say), or the caret at the point.
    const a = ctx.state?.positionOf(anchors.from) ?? null;
    const b = ctx.state?.positionOf(anchors.to) ?? null;
    const size = view.state.doc.content.size;
    if (a !== null && b !== null && a <= b && b <= size) {
      try {
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, a, b)));
      } catch { /* not a place text can be selected at: as it was */ }
    }
    view.focus();
  };
  store.closeBox = openCodeBox({
    at: { left: end.left, top: view.coordsAtPos(from).top, bottom: end.bottom },
    point: empty,
    codes: () => suggestions(codes.book),
    choose: (choice) => {
      closed();
      void ('id' in choice ? Promise.resolve(choice.id) : newCode(ctx, codes, choice.label)).then((id) => {
        const state = ctx.state;
        if (!id || !state) return;
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newCoding(ctx, state.me, id, { source: `../${name}`, selector: [{ type: 'TextQuoteSelector', exact: quote }] });
        state.update({ set: { [String(item.id)]: { item, ...anchors } as unknown as Json } });
        tell(store);
      });
    },
    cancel: (typed) => {
      closed();
      if (typed && !view.isDestroyed) typeAsText(store, view, typed);
    },
  });
  tell(store);
  return true;
}

/** Codings of one code at one passage (or point), everyone's: one tag in the margin. */
interface Group {
  key: string;
  code: Code | null;
  from: number;
  to: number;
  point: boolean;
  /** The document as a whole, not a passage (its chip at the top of the document). */
  whole?: boolean;
  list: Shown[];
}

/** The document's codings as tags: one for each code at each passage, in the order of the text. */
function codedGroups(store: Store, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of collect(store, doc)) {
    if (s.kind !== 'coding' || s.from === null || s.to === null) continue;
    const code = codeFor(codes, s.item);
    const key = `${code?.id ?? codeOf(s.item) ?? ''}@${s.from}-${s.to}`;
    const g = groups.get(key) ?? { key, code, from: s.from, to: s.to, point: s.from === s.to, list: [] };
    g.list.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.from - b.from || a.to - b.to || (a.code?.label ?? '').localeCompare(b.code?.label ?? ''));
}

const NO_CODE = 'A code no longer in the codebook';

/** What can be done with a tag's codings: remove yours, find every passage with its code, open the codebook. */
function tagMenu(store: Store, g: Group, at: HTMLElement) {
  const { ctx } = store;
  const state = ctx.state;
  const mine = g.list.filter((s) => s.mine);
  const who = [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
  const quote = g.list[0]?.about?.kind === 'passage' ? g.list[0].about.exact : '';
  const label = g.code?.label ?? NO_CODE;
  // One at a time, and none left open when its document closes (0136): what it offers acts on this document's room.
  store.closeMenu?.();
  store.closeMenu = openMenu(at, {
    title: label,
    color: g.code?.color,
    lines: [g.whole ? 'The document as a whole' : g.point ? 'At a point in the text' : `“${quote.length > 90 ? `${quote.slice(0, 90)}…` : quote}”`, `Coded by ${who.join(', ')}`],
    items: [
      ...(mine.length && state ? [{ label: mine.length > 1 ? 'Remove your codings' : 'Remove your coding', testid: 'code-remove', danger: true, run: () => {
        state.update({ remove: mine.map((s) => s.id) });
        store.hoverTag = null;
        tell(store);
      } }] : []),
      ...(g.code ? [{ label: `Everything coded “${label}”`, testid: 'code-retrieve', run: () => {
        retrieveWanted = { code: g.code!.id, below: true };
        for (const fn of [...retrieveListeners]) fn();
        ctx.openPanel('retrieve');
      } }] : []),
      { label: 'The codebook…', testid: 'code-codebook', run: () => ctx.openPanel('codes') },
    ],
  });
}

function editor(ctx: FeatureEditorContext) {
  injectStyle();
  const store: Store = { ctx, view: null, files: [], pending: null, onDocument: false, codingDocument: false, top: null, replyTo: null, editing: null, drafts: new Map(), focus: null, listeners: new Set(), cached: { doc: null, shown: [] }, all: null, card: null, cardFor: null, coding: null, closeBox: null, closeMenu: null, typing: false, hoverTag: null, hoverText: new Set(), threads: new Map(), inlineNew: null, inlineHover: null, marks: [], marksNote: null, marksPlaced: null, loadMarks: () => undefined };
  const codes = codesOf(ctx);
  // Marks made on a device (0181): asked of the host for the live document, as it opens, when a device is paired or
  // unpaired, and when asked again (the Comments panel). Not for a past version, nor where no device can be reached.
  // The Devices feature's (0298), while it is in use: none, and no marks are asked for.
  const devices: DeviceService | undefined = ctx.state ? ctx.service<DeviceService>(DEVICE_SERVICE) ?? undefined : undefined;
  store.loadMarks = (fresh = false) => {
    if (!devices) return;
    devices.marks(ctx.path, fresh).then((r) => {
      store.marks = r.marks;
      store.marksNote = r.problems.length ? r.problems.join(' ') : null;
      store.marksPlaced = null;
      tell(store);
    }, (e: unknown) => {
      store.marksNote = ctx.explain(e).text;
      tell(store);
    });
  };
  store.loadMarks();
  const stopDevices = devices?.onChange(() => store.loadMarks(true));
  // A device synced (the host tells each open document): its marks asked for again, what it has sent listed afresh.
  const stopMarks = devices?.onMarks(() => store.loadMarks());
  const names = namesOf(ctx);
  /** The passages pointed at in the text: drawn again only where that changed. */
  const hoverText = (keys: Set<string>) => {
    if (keys.size === store.hoverText.size && [...keys].every((k) => store.hoverText.has(k))) return;
    store.hoverText = keys;
    tell(store);
  };
  // Only the live document's is its panel's (a past version's is its own).
  if (ctx.state) stores.set(ctx.path, store);
  /** Where the pointer last was over the text, until it is looked up (at the next frame), and whether a look is due. */
  let pointer: { left: number; top: number } | null = null;
  let pointing = false;
  const frame = (fn: () => void) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  let liveKey = '';
  const switches = () => `${commenting(ctx)} ${coding(ctx)}`;
  let switched = switches();
  const load = async () => {
    store.files = await ctx.companions(SUFFIX).catch(() => []);
    stale(store);
    tell(store);
  };
  // What it draws in the text never stops the editor (0136): a prop of a plugin that throws breaks the document it is
  // in for as long as it is open, so where this one fails it draws nothing, and says so once (not at every keystroke).
  const said = new Set<string>();
  const safely = <T>(what: string, otherwise: T, fn: () => T): T => {
    try {
      return fn();
    } catch (e) {
      if (!said.has(what)) console.error(`[kuraa] annotations could not ${what} (${ctx.path})`, e);
      said.add(what);
      return otherwise;
    }
  };
  const plugin = new Plugin({
    key,
    props: {
      decorations: (state) => safely('draw in the text', DecorationSet.empty, () => {
        const size = state.doc.content.size;
        const shown = collect(store, state.doc).filter((s) => s.from !== null && s.to !== null && s.to <= size);
        const decos = commenting(ctx) ? shown.filter((s) => threaded(s.kind) && !isInline(s.item)).map((s) =>
          Decoration.inline(s.from!, s.to!, { class: s.id === store.focus ? 'kuraa-commented kuraa-commented-focus' : 'kuraa-commented', 'data-annotation': s.id })) : [];
        // Marks made on a device, not kept: underlined in their colour, yours alone (0181).
        if (commenting(ctx)) {
          for (const p of placedMarks(store, state.doc)) {
            const ink = p.mark.kind === 'ink';
            decos.push(Decoration.inline(p.from, p.to, { class: 'kuraa-device-mark', 'data-device-mark': p.mark.id, style: `--kuraa-mark: ${ink ? '#555555' : (MARK_COLOURS[p.mark.colour] ?? MARK_COLOURS.yellow)}`, title: `${ink ? 'Written on' : 'Highlighted on'} ${p.mark.device.label}: keep it from the Comments panel` }));
          }
        }
        // Inline comments: each thread after its passage's block, in the order of the text; its passage shown while it is pointed at.
        const kept = new Set<string>();
        if (commenting(ctx) && store.view) {
          const view = store.view;
          const threads: { id: string; at: number; from: number; to: number; created: string }[] = [];
          for (const s of shown) {
            if (s.kind !== 'comment' || !isInline(s.item)) continue;
            const at = afterBlock(state.doc, s.from!, s.to!);
            if (at !== null) threads.push({ id: s.id, at, from: s.from!, to: s.to!, created: String(s.item.created ?? '') });
          }
          const n = store.inlineNew;
          const room = ctx.state;
          if (n && room) {
            const from = room.positionOf(n.from);
            const to = room.positionOf(n.to);
            const at = from !== null && to !== null && from <= to && to <= size ? afterBlock(state.doc, from, to) : null;
            // Begun: after the others at its block, the passage shown meanwhile.
            if (at !== null) threads.push({ id: 'new', at, from: from!, to: to!, created: '\uffff' });
            else store.inlineNew = null;
          }
          threads.sort((a, b) => a.at - b.at || a.from - b.from || a.created.localeCompare(b.created));
          for (const t of threads) {
            kept.add(t.id);
            decos.push(Decoration.widget(t.at, () => safely('draw a thread', null, () => threadFor(store, view, t.id).element) ?? document.createElement('span'), { side: 1, key: `inline:${t.id}`, ignoreSelection: true, stopEvent: () => true }));
            if (store.inlineHover === t.id && t.to > t.from) decos.push(Decoration.inline(t.from, t.to, { class: 'kuraa-inline-passage' }));
          }
        }
        // On the document as a whole: its codes and its comments' threads, under its title. The title is the header,
        // its first block, where it has one (drawn as its title), else drawn before the text (no header yet, or none).
        if (store.view) {
          const view = store.view;
          if (safely('draw what is on the document', false, () => drawTop(store, view, codes, state.doc))) {
            for (const id of documentThreads(store, state.doc)) kept.add(id);
            const first = state.doc.firstChild;
            const at = first?.type.name === HEADER_NODE ? first.nodeSize : 0;
            decos.push(Decoration.widget(at, () => store.top!.element, { side: at ? -1 : 1, key: 'document-top', ignoreSelection: true, stopEvent: () => true }));
          }
        }
        // Threads no longer shown let go (what was typed in them is kept in the drafts).
        for (const id of [...store.threads.keys()]) if (!kept.has(id)) store.threads.delete(id);
        // What is being commented on, while its box is open (the selection is not shown while the box has the focus).
        if (store.pending && ctx.state) {
          const from = ctx.state.positionOf(store.pending.from);
          const to = ctx.state.positionOf(store.pending.to);
          if (from !== null && to !== null && from < to && to <= size) decos.push(Decoration.inline(from, to, { class: 'kuraa-now' }));
        }
        // Coded passages: shown only while pointed at (their tag in the margin, or the passage), in their code's colour.
        if (coding(ctx)) {
          const pointed = new Set([...store.hoverText, ...(store.hoverTag ? [store.hoverTag] : [])]);
          if (pointed.size) {
            for (const g of codedGroups(store, codes, state.doc)) {
              if (!pointed.has(g.key)) continue;
              const style = `--kuraa-code: ${g.code?.color ?? '#888'}`;
              if (g.point) decos.push(Decoration.widget(g.from, () => pin(style), { side: -1, key: `pin:${g.key}`, ignoreSelection: true }));
              else decos.push(Decoration.inline(g.from, g.to, { class: 'kuraa-coded-hover', style }));
            }
          }
          // What is being coded, while the code box is open (the selection is not shown while the box has the focus).
          const room = ctx.state;
          if (store.coding && room) {
            const from = room.positionOf(store.coding.from);
            const to = room.positionOf(store.coding.to);
            if (from !== null && to !== null && to <= size) {
              if (to > from) decos.push(Decoration.inline(from, to, { class: 'kuraa-now' }));
              else if (to === from) decos.push(Decoration.widget(from, () => pin('--kuraa-code: var(--accent, #c08a00)'), { side: -1, key: 'pin:now', ignoreSelection: true }));
            }
          }
        }
        return DecorationSet.create(state.doc, decos);
      }),
      // # over a selection, or at the caret: the code box, not a #. (Not in code, and not while typing what the box gave back.)
      handleTextInput: (view, from, to, text) => text === '#' && !store.typing && coding(ctx) && !!ctx.state && !inCode(view.state.doc.resolve(from), view.state.doc.resolve(to)) && openCoding(store, view, { from, to }),
      handleDOMEvents: {
        // A coded passage pointed at: highlighted, its tags too.
        mousemove: (view, e) => {
          if (!coding(ctx)) return false;
          // Looked up once a frame, where the pointer then is, not at every move of it (0136).
          pointer = { left: e.clientX, top: e.clientY };
          if (pointing) return false;
          pointing = true;
          frame(() => {
            pointing = false;
            const where = pointer;
            pointer = null;
            if (!where || view.isDestroyed || !coding(ctx)) return;
            hoverText(safely('find what is pointed at', new Set<string>(), () => {
              const at = view.posAtCoords(where);
              const keys = new Set<string>();
              if (at && at.inside >= 0) {
                for (const g of codedGroups(store, codes, view.state.doc)) if (!g.point && g.from <= at.pos && at.pos < g.to) keys.add(g.key);
              }
              return keys;
            }));
          });
          return false;
        },
        mouseleave: () => {
          pointer = null;
          hoverText(new Set());
          return false;
        },
      },
    },
    view: (view) => {
      store.view = view;
      let queued = false;
      const redraw = () => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
          // Inline threads drawn again where what they show changed (a reply, an edit, anyone's).
          for (const t of store.threads.values()) t.update();
          ctx.redraw();
        });
      };
      store.listeners.add(redraw);
      codes.listeners.add(redraw);
      // People's names come (0136): what names them drawn again, here, in the card and in the panel.
      const named = () => tell(store);
      names.listeners.add(named);
      // People coming and going from the room: their files read again (shown from them while they are away).
      const off = ctx.state?.observe(() => {
        const now = ctx.state ? [ctx.state.me, ...Object.keys(ctx.state.others())].sort().join() : '';
        if (now !== liveKey) {
          liveKey = now;
          void load();
        }
        stale(store);
        tell(store);
      });
      void load();
      return {
        update: (view, prev) => {
          // The text changed: the room has it only now (its binding's view comes before this one), so places found
          // while the editor drew this change were the ones before it. Found again by whoever asks next (0136).
          if (prev.doc !== view.state.doc) stale(store, false);
          store.card?.move();
        },
        destroy: () => {
          off?.();
          stopDevices?.();
          stopMarks?.();
          closeOpen(store);
          store.listeners.delete(redraw);
          codes.listeners.delete(redraw);
          names.listeners.delete(named);
          if (stores.get(ctx.path) === store) stores.delete(ctx.path);
        },
      };
    },
  });
  return {
    plugins: () => [plugin],
    // Its commands (0091): their keys are bound by the core, in the editor.
    commands: { comment: (view: EditorView) => openCommentBox(store, view), inline: (view: EditorView) => openInline(store, view), code: (view: EditorView) => openCoding(store, view) },
    margin: (view: EditorView) => {
      // Comments or coding turned on or off (the margin is drawn again then): the text's highlights drawn again too.
      const now = switches();
      if (now !== switched) {
        switched = now;
        if (!commenting(ctx) && store.cardFor) store.card?.close('away');
        queueMicrotask(() => {
          if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
        });
      }
      const shown = collect(store, view.state.doc).filter((s) => s.from !== null);
      // A speech bubble at each comment, in its maker's colour (yours as it is now, for your own), opening its thread below its passage.
      // Not an inline comment's: its thread is in the text (0133).
      const items: MarginItem[] = commenting(ctx) ? shown.filter((s) => threaded(s.kind) && !isInline(s.item)).map((s) => ({
        key: s.id,
        pos: s.from!,
        label: '💬',
        icon: BUBBLE,
        color: (s.mine ? ctx.person().color : null) || creatorColourOf(s.item) || undefined,
        title: `${whoMade(ctx, s).name}: ${shownText(s.item)}`,
        active: store.cardFor === s.id,
        run: (at: HTMLElement) => openThread(store, view, s.id, at),
      })) : [];
      if (!coding(ctx)) return items;
      // A tag for each code at each passage, in its colour, at the passage's first line.
      const tags: MarginItem[] = codedGroups(store, codes, view.state.doc).map((g) => {
        const who = [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
        const label = g.code?.label ?? NO_CODE;
        return {
          key: `code:${g.key}`,
          pos: g.from,
          kind: 'tag',
          label,
          title: `${label}${g.point ? ' (at a point)' : ''}, coded by ${who.join(', ')}`,
          color: g.code?.color ?? '#888888',
          active: store.hoverTag === g.key || store.hoverText.has(g.key),
          hover: (on: boolean) => {
            store.hoverTag = on ? g.key : store.hoverTag === g.key ? null : store.hoverTag;
            tell(store);
          },
          run: (at: HTMLElement) => tagMenu(store, g, at),
        };
      });
      return [...items, ...tags];
    },
    selectionActions: () => (ctx.state ? [
      ...(commenting(ctx) ? [{ command: 'comment', testid: 'annotations-comment' }, { command: 'inline', label: 'Inline', testid: 'annotations-inline' }] : []),
      ...(coding(ctx) ? [{ command: 'code', testid: 'annotations-code' }] : []),
    ] : []),
    destroy: () => {
      closeOpen(store);
      store.threads.clear();
      store.top = null;
      if (stores.get(ctx.path) === store) stores.delete(ctx.path);
    },
  };
}

/** A point coded, as it is shown while pointed at: a pin between two characters, in its code's colour. */
function pin(style: string) {
  const s = document.createElement('span');
  s.className = 'kuraa-point';
  s.setAttribute('style', style);
  return s;
}

// ---------------------------------------------------------------------------
// The Comments panel

/** This person, as their annotations name them: their identity, name and cursor colour (0129) as they are now. */
function creator(ctx: FeatureClientContext, me: string): Json {
  const { name, color } = ctx.person();
  return { id: `urn:kuraa:person:${me}`, type: 'Person', name, ...(/^#[0-9a-f]{6}$/i.test(color) ? { color } : {}) };
}

/** A comment in the margin (0129): a speech bubble, as line art in a 16×16 box. */
const BUBBLE = { paths: ['M3 2.5h10a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H7.5l-3.25 2.75v-2.75H3A1.5 1.5 0 0 1 1.5 10V4A1.5 1.5 0 0 1 3 2.5z'] };

/** A new annotation of this person's: a comment or a reply, with its text; a highlight (0202), with none. */
function newItem(ctx: FeatureClientContext, me: string, motivation: 'commenting' | 'replying' | 'highlighting', value: string, target: Json): Item {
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

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, o: { cls?: string; text?: string; testid?: string; title?: string } = {}, ...kids: (globalThis.Node | string | null)[]) => {
  const e = document.createElement(tag);
  if (o.cls) e.className = o.cls;
  if (o.text !== undefined) e.textContent = o.text;
  if (o.testid) e.dataset.testid = o.testid;
  if (o.title) e.title = o.title;
  for (const k of kids) if (k !== null) e.append(k);
  return e;
};

/**
 * A link at the top of a panel to its companion: the document's Comments and
 * Recent comments (in every document), Codes and Retrieve coded passages; one
 * in place of the other, as a tab is (the ⋯ menu offers Comments and Codes).
 */
function viewLink(pctx: FeaturePanelContext, text: string, testid: string, panel: string, needsDocument = false): HTMLElement {
  const b = el('button', { cls: 'kuraa-view-link', text, testid });
  b.type = 'button';
  b.onclick = () => pctx.openPanel(panel);
  // To the document's comments: only while a document is open.
  if (needsDocument) {
    const show = () => (b.hidden = !pctx.path());
    show();
    pctx.onDocument(show);
  }
  return b;
}
const button = (label: string, run: () => void, testid?: string, cls?: string) => {
  const b = el('button', { text: label, testid, cls });
  b.type = 'button';
  b.onclick = run;
  return b;
};
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * The Comments panel: a document's (mountComments), or, beside a PDF (0214), its comments and highlights as the PDF's
 * view of them lists them (shown.ts), each opened at its passage. Which, as what is open changes.
 */
function mountCommentsPanel(root: HTMLElement, pctx: FeaturePanelContext): () => void {
  injectStyle();
  let showing: string | null = null;
  let stop: (() => void) | null = null;
  const pick = () => {
    const pdf = shownCommentsOf(pctx.path());
    const want = pdf ? `shown:${pdf.path}` : 'document';
    if (want === showing) return;
    stop?.();
    root.replaceChildren();
    showing = want;
    stop = pdf ? mountShownComments(root, pdf) : mountComments(root, pctx);
  };
  pick();
  const stops = [pctx.onDocument(pick), onShownComments(pick)];
  return () => {
    for (const s of stops) s();
    stop?.();
  };
}

function mountComments(root: HTMLElement, pctx: FeaturePanelContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'kuraa-comments', testid: 'annotations-panel' });
  root.append(viewLink(pctx, 'Recent comments in every document →', 'annotations-to-recent', 'recent'), body);
  let store: Store | null = null;
  const watch = () => {
    const now = stores.get(pctx.path() ?? '') ?? null;
    if (now === store) return;
    if (store) store.listeners.delete(told);
    store = now;
    store?.listeners.add(told);
  };

  // The boxes to type in that the panel has (by id), and the one that had the focus when it was last drawn again
  // (0136): a box takes the focus when it is first opened, and keeps it, with its selection, through a redraw; one
  // already open never takes it from where the person has since gone (the text, say).
  let composers = new Set<string>();
  let wasOpen = new Set<string>();
  let held: { id: string; start: number; end: number } | null = null;

  /** A composer: a box to type in, kept as typed whatever is drawn again, with what to do with it. */
  const composer = (id: string, placeholder: string, save: (text: string) => void, cancel: () => void, initial = '') => {
    const s = store!;
    const box = el('textarea', { testid: `annotations-text-${id.split(':')[0]}` });
    box.dataset.composer = id;
    composers.add(id);
    box.placeholder = placeholder;
    box.value = s.drafts.get(id) ?? initial;
    box.oninput = () => s.drafts.set(id, box.value);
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
      s.drafts.delete(id);
      save(text);
    };
    const stop = () => {
      s.drafts.delete(id);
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
    return el('div', { cls: 'kuraa-composer' }, box, el('div', { cls: 'kuraa-actions' }, button('Save', go, 'annotations-save'), button('Cancel', stop, 'annotations-cancel')));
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
    const devices: DeviceService | undefined = pctx.service<DeviceService>(DEVICE_SERVICE) ?? undefined;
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
    const view = pctx.view();
    const path = pctx.path();
    if (!s || !view || !path) return;
    sending = `Rendering ${path.slice(path.lastIndexOf('/') + 1)} as a PDF…`;
    draw();
    try {
      let state = await pctx.host.renders.render(path, 'pdf');
      for (let i = 0; state.state === 'rendering' && i < 600; i++) {
        await new Promise((r) => setTimeout(r, 500));
        state = (await pctx.host.renders.info(path)).renders.find((r) => r.format === 'pdf') ?? state;
      }
      if (state.state !== 'done') throw new Error(state.message || 'The PDF could not be made.');
      const comments = threadsToSend(pctx, collect(s, view.state.doc));
      sending = `Sending to your ${d.label}…`;
      draw();
      const r = await pctx.service<DeviceService>(DEVICE_SERVICE)!.send(d.id, path, comments);
      const n = comments.length;
      sending = `Sent to your ${d.label}: ${r.name}, in ${['Kuraa', ...r.folder].join(' / ')}, ${n === 1 ? 'with its comment' : `with ${n} comments`}${r.atEnd ? ` (${r.atEnd} on a page at the end)` : ''}.`;
    } catch (e) {
      sending = pctx.explain(e).text;
    }
    draw();
  }
  /** Render the document as Word with the comments shown here as Word's own (0216), and save it. */
  let exporting: string | null = null;
  async function exportToWord() {
    const s = store;
    const view = pctx.view();
    const path = pctx.path();
    if (!s || !view || !path) return;
    const name = `${path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '')}.docx`;
    exporting = `Rendering ${name} with its comments…`;
    draw();
    try {
      const comments = threadsToSend(pctx, collect(s, view.state.doc));
      let state = await pctx.host.renders.render(path, 'docx', undefined, { comments });
      for (let i = 0; state.state === 'rendering' && i < 600; i++) {
        await new Promise((r) => setTimeout(r, 500));
        state = (await pctx.host.renders.info(path)).renders.find((r) => r.format === 'docx') ?? state;
      }
      if (state.state !== 'done') throw new Error(state.message || 'The Word document could not be made.');
      const url = URL.createObjectURL(await pctx.host.renders.output(path, 'docx'));
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      exporting = `Saved ${name}. ${state.message.replace(/^.*?(With \d+ comments?[^.]*\.|No comments to put in\.).*$/s, '$1')}`;
    } catch (e) {
      exporting = pctx.explain(e).text;
    }
    draw();
  }
  const sign = (s: Store, all: readonly Shown[]) => JSON.stringify([
    pctx.path(), pctx.state()?.me ?? null, commenting(pctx), loadWhose(), s.onDocument, s.replyTo, s.editing, s.focus, namesOf(pctx).version,
    all.map((a) => [a.id, a.item.modified ?? '', textOf(a.item), a.lost, a.from === null, a.about?.kind === 'passage' ? a.about.exact : '']),
    s.marks.map((m) => [m.id, m.passage?.exact ?? null]), s.marksNote, sendable.map((d) => d.id), sending, exporting,
  ]);
  /** The document's store told of something: drawn again only if what is shown changed. */
  const told = () => draw(false);
  function draw(force = true) {
    watch();
    const s = store;
    const state = pctx.state();
    const view = pctx.view();
    if (s && view && !force) {
      if (sign(s, collect(s, view.state.doc)) === shownAs) return;
    }
    const active = document.activeElement;
    held = active instanceof HTMLTextAreaElement && body.contains(active) && active.dataset.composer ? { id: active.dataset.composer, start: active.selectionStart, end: active.selectionEnd } : null;
    wasOpen = composers;
    composers = new Set();
    shownAs = '';
    body.replaceChildren();
    if (!commenting(pctx)) {
      body.append(el('p', { cls: 'kuraa-note', text: 'Comments are off for this workspace (Settings › Components, under Annotations). Those made are kept.' }));
      return;
    }
    if (!s || !view) {
      body.append(el('p', { cls: 'kuraa-note', text: 'Open a document to comment on it.' }));
      return;
    }
    const me = state?.me ?? null;
    const doc = view.state.doc;
    const all = collect(s, doc);
    shownAs = sign(s, all);

    // What can be done here, and whose are shown.
    const whose = el('select', { testid: 'annotations-whose', title: 'Whose comments are shown: yours to choose, on this device' }) as HTMLSelectElement;
    for (const [v, label] of [['everyone', 'Everyone’s'], ['mine', 'Only yours']] as const) {
      const o = el('option', { text: label });
      o.value = v;
      whose.append(o);
    }
    whose.value = loadWhose();
    whose.onchange = () => {
      saveWhose(whose.value as Whose);
      stale(s);
      tell(s);
    };
    body.append(el('div', { cls: 'kuraa-bar' }, state ? button('Comment on the document', () => {
      beginDocumentComment(s, view);
    }, 'annotations-on-document') : null, el('label', { text: 'Show ' }, whose)));
    if (!state) body.append(el('p', { cls: 'kuraa-note', text: 'Your comments are not kept here: this computer has no identity of yours yet, or the document is opened where comments are not kept.' }));

    // The document as Word, with the comments shown here as Word's own (0216).
    if (all.some((a) => threaded(a.kind))) {
      const b = button('Export to Word with comments', () => void exportToWord(), 'annotations-export-word');
      b.title = 'Render the document as a Word document with the comments shown here as Word’s own, each on its words, and save it';
      body.append(el('div', { cls: 'kuraa-bar kuraa-send' }, b));
      if (exporting) body.append(el('p', { cls: 'kuraa-note', text: exporting, testid: 'annotations-export-status' }));
    }

    // Send the document to a device with its comments (step 4).
    if (sendable.length && state) {
      const row = el('div', { cls: 'kuraa-bar kuraa-send', testid: 'annotations-send' });
      for (const d of sendable) {
        const b = button(`Send to ${d.label} with comments`, () => void sendWithComments(d), `annotations-send-to-${d.id}`);
        b.title = `Render the document as a PDF and send it to your ${d.label}, with the comments shown here drawn in: highlights on their passages, the comments beside them`;
        row.append(b);
      }
      body.append(row);
      if (sending) body.append(el('p', { cls: 'kuraa-note', text: sending, testid: 'annotations-send-status' }));
    }

    // Marks made on a device on what was sent of this document (0181): yours alone, in no file, until kept.
    const keptIds = new Set(all.map((a) => a.id));
    const fromDevice = s.marks.filter((m) => !keptIds.has(m.id));
    if (fromDevice.length || s.marksNote) {
      const labels = [...new Set(fromDevice.map((m) => m.device.label))];
      const box = el('div', { cls: 'kuraa-device-marks', testid: 'annotations-device-marks' });
      box.append(el('h4', { text: `From your ${labels.join(' and ') || 'devices'}` }));
      box.append(el('p', { cls: 'kuraa-note', text: 'Only you see these, until you keep them: kept, each is a highlight of yours, which everyone who reads the document sees.' }));
      const placed = new Map(placedMarks(s, doc).map((p) => [p.mark.id, p]));
      // A highlight can be kept where it is found; ink always (on the document, where it has no passage).
      const keepable = fromDevice.filter((m) => placed.has(m.id) || m.kind === 'ink');
      const bar = el('div', { cls: 'kuraa-bar' });
      if (state && keepable.length > 1) bar.append(button(`Keep all ${keepable.length}`, () => {
        for (const m of keepable) keepMark(s, m);
        tell(s);
      }, 'annotations-keep-all'));
      bar.append(button('Check again', () => s.loadMarks(true), 'annotations-marks-check'));
      box.append(bar);
      if (s.marksNote) box.append(el('p', { cls: 'kuraa-note warn', text: s.marksNote, testid: 'annotations-marks-note' }));
      for (const m of fromDevice) {
        const at = placed.get(m.id);
        const row = el('div', { cls: 'kuraa-device-mark-row', testid: 'annotations-device-mark' });
        row.dataset.mark = m.id;
        row.dataset.kind = m.kind;
        const shown = m.kind === 'ink' ? (at && m.passage ? `${m.placed === 'beside' ? 'Beside' : 'On'} “${m.passage.exact}”` : whereOn(m)) : `“${m.text ?? ''}”`;
        const quote = at ? button(shown, () => {
          view.focus();
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at.from, at.to)).scrollIntoView());
        }, 'annotations-device-mark-quote', 'kuraa-quote') : el(m.kind === 'ink' ? 'p' : 'blockquote', { text: shown, cls: m.kind === 'ink' ? 'kuraa-note' : undefined });
        if (at) quote.title = 'Show it in the document';
        quote.style.setProperty('--kuraa-mark', m.kind === 'ink' ? '#555555' : (MARK_COLOURS[m.colour] ?? MARK_COLOURS.yellow!));
        row.append(quote);
        const drawing = drawingOf(m);
        if (drawing) {
          const img = el('img', { cls: 'kuraa-drawing', testid: 'annotations-device-drawing' }) as HTMLImageElement;
          img.src = drawing;
          img.alt = `Written on ${m.device.label}`;
          row.append(img);
        }
        const where = m.page === null ? `a page added on your ${m.device.label}` : `page ${m.page}`;
        row.append(el('div', { cls: 'kuraa-meta', text: at || m.kind === 'ink' ? `${m.sent}, ${where}` : `${m.sent}, ${where}: not found in the text now` }));
        if ((at || m.kind === 'ink') && state) row.append(el('div', { cls: 'kuraa-actions' }, button(at || m.kind !== 'ink' ? 'Keep' : 'Keep, on the document', () => {
          keepMark(s, m);
          tell(s);
        }, 'annotations-keep')));
        box.append(row);
      }
      body.append(box);
    }

    // A comment on the document is written at its top, as one on a passage is at the passage.

    // The threads: comments on the document first, then each on a passage, in the order of the text; their replies under them.
    const replies = new Map<string, Shown[]>();
    for (const a of all) if (a.kind === 'reply' && a.about?.kind === 'annotation') replies.set(a.about.id, [...(replies.get(a.about.id) ?? []), a]);
    const comments = all.filter((a) => threaded(a.kind) && !a.lost);
    comments.sort((a, b) => (a.from ?? -1) - (b.from ?? -1) || String(a.item.created).localeCompare(String(b.item.created)));
    const shownIds = new Set(comments.map((c) => c.id));

    const entry = (a: Shown, isReply: boolean) => {
      const wrap = el('div', { cls: isReply ? 'kuraa-reply' : 'kuraa-comment', testid: isReply ? 'annotations-reply' : 'annotations-comment-row' });
      const who = whoMade(pctx, a);
      wrap.append(el('div', { cls: 'kuraa-meta', text: `${who.name} · ${when(String(a.item.created ?? ''))}${a.item.modified && a.item.modified !== a.item.created ? ' · edited' : ''}`, title: a.mine ? undefined : who.title }));
      if (s.editing === a.id && a.mine && state) {
        wrap.append(composer(`edit:${a.id}`, 'Your comment', (text) => {
          editComment(state, a.id, text);
          s.editing = null;
          tell(s);
        }, () => {
          s.editing = null;
          tell(s);
        }, textOf(a.item)));
      } else {
        wrap.append(el('div', { cls: 'kuraa-text', text: shownText(a.item) }), ...[drawingEl(a.item)].filter((x): x is HTMLElement => !!x));
        const actions = el('div', { cls: 'kuraa-actions' });
        if (!isReply && state) actions.append(button('Reply', () => {
          s.replyTo = a.id;
          tell(s);
        }, 'annotations-reply-button'));
        if (a.mine && state) {
          actions.append(button('Edit', () => {
            s.editing = a.id;
            tell(s);
          }, 'annotations-edit'), button('Delete', () => {
            state.update({ remove: [a.id] });
            tell(s);
          }, 'annotations-delete', 'danger'));
        }
        if (actions.childNodes.length) wrap.append(actions);
      }
      return wrap;
    };

    const list = el('div', { cls: 'kuraa-threads' });
    for (const c of comments) {
      const thread = el('div', { cls: c.id === s.focus ? 'kuraa-thread kuraa-focus' : 'kuraa-thread', testid: 'annotations-thread' });
      thread.dataset.annotation = c.id;
      if (c.about?.kind === 'passage') {
        const q = button(`“${c.about.exact}”`, () => {
          s.focus = c.id;
          select(view, c);
          tell(s);
        }, 'annotations-quote', 'kuraa-quote');
        q.title = 'Show it in the document';
        thread.append(q);
      } else thread.append(el('p', { cls: 'kuraa-note', text: 'On the document' }));
      if (isInline(c.item)) thread.append(el('p', { cls: 'kuraa-note', text: 'Inline: shown in the text', testid: 'annotations-inline-note' }));
      thread.append(entry(c, false));
      for (const r of (replies.get(c.id) ?? []).sort((x, y) => String(x.item.created).localeCompare(String(y.item.created)))) thread.append(entry(r, true));
      if (s.replyTo === c.id && state) {
        thread.append(composer(`reply:${c.id}`, 'Your reply', (text) => {
          const item = newItem(pctx, me!, 'replying', text, c.id);
          state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
          s.replyTo = null;
          tell(s);
        }, () => {
          s.replyTo = null;
          tell(s);
        }));
      }
      list.append(thread);
      if (c.id === s.focus) queueMicrotask(() => thread.scrollIntoView({ block: 'nearest' }));
    }
    if (!comments.length && !s.onDocument) list.append(el('p', { cls: 'kuraa-note', text: 'No comments yet. Select some text, then Comment (or press ⌥⌘M), and write it there.' }));
    body.append(list);

    // No longer found: comments whose passages are gone, and replies whose comments are gone. Kept, never dropped.
    const lost = all.filter((a) => (threaded(a.kind) && a.lost) || (a.kind === 'reply' && a.about?.kind === 'annotation' && !shownIds.has(a.about.id) && !all.some((x) => x.id === (a.about as { id: string }).id && threaded(x.kind))));
    if (lost.length) {
      const box = el('details', { cls: 'kuraa-lost', testid: 'annotations-lost' });
      box.append(el('summary', { text: `No longer found (${lost.length})` }));
      for (const a of lost) {
        const row = el('div', { cls: 'kuraa-comment' });
        if (a.about?.kind === 'passage') row.append(el('blockquote', { text: a.about.exact }));
        const who = whoMade(pctx, a);
        row.append(el('div', { cls: 'kuraa-meta', text: `${who.name} · ${when(String(a.item.created ?? ''))}`, title: a.mine ? undefined : who.title }), el('div', { cls: 'kuraa-text', text: shownText(a.item) }));
        if (a.mine && state) row.append(el('div', { cls: 'kuraa-actions' }, button('Delete', () => state.update({ remove: [a.id] }), 'annotations-delete', 'danger')));
        box.append(row);
      }
      body.append(box);
    }
  }

  draw();
  // The document changing (typing, another opened): drawn again only if what is shown changed.
  const off = pctx.onDocument(() => draw(false));
  return () => {
    off();
    stopSendable?.();
    if (store) store.listeners.delete(told);
    body.remove();
  };
}

/** The workspace's newest comments, everyone's, each opening at its passage. */
function mountRecent(root: HTMLElement, pctx: FeaturePanelContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'kuraa-comments', testid: 'annotations-recent' });
  root.append(viewLink(pctx, '← Comments in this document', 'annotations-to-comments', 'comments', true), body);
  let live = true;
  // `by` is the name written inside; whose own file it is in (`person`, absent from an older host) says who wrote it (0136).
  let rows: { path: string; person?: string; id: string; kind: string; text: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null }[] | null = null;
  const draw = async () => {
    rows = null;
    if (!commenting(pctx)) {
      body.replaceChildren(el('p', { cls: 'kuraa-note', text: 'Comments are off for this workspace (Settings › Components, under Annotations). Those made are kept.' }));
      return;
    }
    body.replaceChildren(el('p', { cls: 'kuraa-note', text: 'Looking…' }));
    try {
      const got = (await pctx.request('GET', 'recent')) as unknown as NonNullable<typeof rows>;
      if (!live) return;
      rows = got;
    } catch (e) {
      if (live) body.replaceChildren(el('p', { cls: 'kuraa-note', text: (e as Error).message }));
      return;
    }
    show();
  };
  /** The rows, as they are (drawn again as people's names come). */
  const show = () => {
    if (!rows) return;
    body.replaceChildren();
    if (!rows.length) body.append(el('p', { cls: 'kuraa-note', text: 'No comments in this workspace yet.' }));
    for (const r of rows) {
      const row = el('button', { cls: 'kuraa-recent', testid: 'annotations-recent-row' });
      row.type = 'button';
      const who = whoMade(pctx, { item: { creator: { name: r.by } }, person: r.person ?? null });
      row.append(el('span', { cls: 'kuraa-meta', text: `${r.path} · ${who.name} · ${when(r.created)}${r.kind === 'reply' ? ' · reply' : ''}`, title: who.title }));
      if (r.quote) row.append(el('blockquote', { text: r.quote }));
      row.append(el('span', { cls: 'kuraa-text', text: r.text }));
      row.onclick = () => pctx.openFile(r.path, r.at ?? undefined);
      body.append(row);
    }
  };
  const names = namesOf(pctx);
  names.listeners.add(show);
  void draw();
  return () => {
    live = false;
    names.listeners.delete(show);
    body.remove();
  };
}

// ---------------------------------------------------------------------------
// Coding: the Codes panel and the Retrieve panel

/** A new coding of this person's: a passage (or the document as a whole, its target its name alone) classified with a code. */
function newCoding(ctx: FeatureClientContext, me: string, code: string, target: Json): Item {
  const now = new Date().toISOString();
  return {
    id: `urn:uuid:${crypto.randomUUID()}`,
    type: 'Annotation',
    motivation: 'classifying',
    created: now,
    modified: now,
    creator: creator(ctx, me),
    body: { type: 'SpecificResource', source: code, purpose: 'classifying' },
    target,
  };
}

/** What the Retrieve panel is to show, when a code's Retrieve was chosen. */
let retrieveWanted: { code: string; below: boolean } | null = null;
const retrieveListeners = new Set<() => void>();

function mountCodes(root: HTMLElement, pctx: FeaturePanelContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'kuraa-comments kuraa-codes', testid: 'annotations-codes' });
  root.append(viewLink(pctx, 'Retrieve coded passages →', 'annotations-to-retrieve', 'retrieve'), body);
  const codes = codesOf(pctx);
  let counts: { [id: string]: number } = {};
  let editing: string | null = null;
  let error: string | null = null;
  /**
   * What is typed or chosen in the panel's boxes, by box (`label:<code>`, `new`…): drawing the panel again (someone else
   * codes, the counts change) keeps it, and the focus where it was, until it is saved or given up.
   */
  const drafts = new Map<string, string>();
  const kept = <T extends HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(box: T, key: string, initial: string): T => {
    box.dataset.key = key;
    box.value = drafts.get(key) ?? initial;
    const keep = () => drafts.set(key, box.value);
    if (box instanceof HTMLSelectElement || (box instanceof HTMLInputElement && box.type === 'color')) box.addEventListener('change', keep);
    box.addEventListener('input', keep);
    return box;
  };
  const forget = (prefix: string) => {
    for (const k of [...drafts.keys()]) if (k === prefix || k.endsWith(`:${prefix}`)) drafts.delete(k);
  };
  const loadCounts = async () => {
    try {
      const got = (await pctx.request('GET', 'counts')) as unknown as { [id: string]: number };
      if (JSON.stringify(got) === JSON.stringify(counts)) return;
      counts = got;
    } catch {
      counts = {};
    }
    draw();
  };
  // Counts are of what is written (a coding a moment after it is made): asked again a little after anything changes.
  let countsTimer: ReturnType<typeof setTimeout> | undefined;
  const countsSoon = () => {
    clearTimeout(countsTimer);
    countsTimer = setTimeout(() => void loadCounts(), 1500);
  };
  const change = async (b: Json) => {
    error = null;
    try {
      const r = (await pctx.request('POST', 'codebook', b)) as unknown as { id: string | null; book: Codebook };
      codes.book = r.book;
      for (const fn of [...codes.listeners]) fn();
      return r.id;
    } catch (e) {
      error = (e as Error).message;
      draw();
      return null;
    }
  };
  function draw() {
    // Where the focus is, to put it back once drawn again.
    const active = document.activeElement as (HTMLElement & { selectionStart?: number | null; selectionEnd?: number | null }) | null;
    const focusKey = active && body.contains(active) ? active.dataset.key ?? null : null;
    const caret = focusKey ? [active!.selectionStart ?? null, active!.selectionEnd ?? null] as const : null;
    body.replaceChildren();
    if (!coding(pctx)) {
      body.append(el('p', { cls: 'kuraa-note', text: 'Coding is off for this workspace. Turn it on in Settings › Components, under Annotations.' }));
      return;
    }
    if (focusKey) {
      queueMicrotask(() => {
        const again = body.querySelector<HTMLElement & { setSelectionRange?: (a: number, b: number) => void }>(`[data-key="${CSS.escape(focusKey)}"]`);
        if (!again) return;
        again.focus();
        if (caret && caret[0] !== null && caret[1] !== null && again.setSelectionRange) {
          try {
            again.setSelectionRange(caret[0], caret[1]);
          } catch { /* a box with no caret */ }
        }
      });
    }
    if (error) body.append(el('p', { cls: 'kuraa-note kuraa-error', text: error }));
    const tree = codeTree(codes.book);
    // The codebook: a tree, each with its count; add, and change each.
    const list = el('div', { cls: 'kuraa-codebook', testid: 'codes-tree' });
    if (!tree.length) list.append(el('p', { cls: 'kuraa-note', text: 'No codes yet: add one below, or select some text (or put the caret anywhere) and type #.' }));
    for (const { code, depth } of tree) {
      const row = el('div', { cls: 'kuraa-code', testid: 'codes-row' });
      row.style.paddingLeft = `${depth * 14}px`;
      const head = el('div', { cls: 'kuraa-code-head' }, swatch(code.color), el('span', { cls: 'kuraa-code-label', text: code.label }), el('span', { cls: 'kuraa-meta', text: String(counts[code.id] ?? 0) }));
      head.append(button('Retrieve', () => {
        retrieveWanted = { code: code.id, below: true };
        for (const fn of [...retrieveListeners]) fn();
        pctx.openPanel('retrieve');
      }, 'codes-retrieve'), button(editing === code.id ? 'Done' : 'Edit', () => {
        editing = editing === code.id ? null : code.id;
        draw();
      }, 'codes-edit'));
      row.append(head);
      if (code.definition && editing !== code.id) row.append(el('div', { cls: 'kuraa-meta kuraa-text', text: code.definition }));
      if (editing === code.id) row.append(codeEditor(code));
      list.append(row);
    }
    body.append(list);
    const name = kept(el('input', { testid: 'codes-new-name' }) as HTMLInputElement, 'new', '');
    name.placeholder = 'A new code';
    const add = () => {
      if (!name.value.trim()) return;
      void change({ op: 'add', label: name.value.trim() }).then((id) => {
        if (id === null) return;
        forget('new');
        draw();
      });
    };
    name.onkeydown = (e) => {
      if (e.key === 'Enter') add();
    };
    body.append(el('div', { cls: 'kuraa-bar' }, name, button('Add', add, 'codes-add')));
  }

  /** A code's settings: its name, what it means, its colour, where it goes; merging it into another; deleting it. */
  function codeEditor(code: Code) {
    const others = codeTree(codes.book).filter(({ code: c }) => c.id !== code.id);
    const box = el('div', { cls: 'kuraa-composer', testid: 'codes-editor' });
    const label = kept(el('input', { testid: 'codes-label' }) as HTMLInputElement, `label:${code.id}`, code.label);
    const definition = kept(el('textarea', { testid: 'codes-definition' }) as HTMLTextAreaElement, `definition:${code.id}`, code.definition ?? '');
    definition.placeholder = 'What it means, and when to use it';
    const colour = el('input', { testid: 'codes-colour' }) as HTMLInputElement;
    colour.type = 'color';
    kept(colour, `colour:${code.id}`, code.color ?? '#888888');
    const parent = el('select', { testid: 'codes-parent' }) as HTMLSelectElement;
    const top = el('option', { text: '(at the top)' });
    top.value = '';
    parent.append(top);
    for (const { code: c, depth } of others) {
      const o = el('option', { text: `${'  '.repeat(depth)}${c.label}` });
      o.value = c.id;
      parent.append(o);
    }
    kept(parent, `parent:${code.id}`, code.broader ?? '');
    // Done only once saved: refused (a name left empty, a parent under itself), it stays open as typed, saying why.
    const done = (id: string | null) => {
      if (id === null) return false;
      editing = null;
      forget(code.id);
      draw();
      return true;
    };
    box.append(
      el('label', { text: 'Name ' }, label),
      el('label', { text: 'Means ' }, definition),
      el('label', { text: 'Colour ' }, colour),
      el('label', { text: 'Under ' }, parent),
      el('div', { cls: 'kuraa-actions' }, button('Save', () => void change({ op: 'change', id: code.id, label: label.value, definition: definition.value, color: colour.value, broader: parent.value || null }).then(done), 'codes-save')),
    );
    const into = el('select', { testid: 'codes-merge-into' }) as HTMLSelectElement;
    for (const { code: c, depth } of others) {
      const o = el('option', { text: `${'  '.repeat(depth)}${c.label}` });
      o.value = c.id;
      into.append(o);
    }
    if (others.length) {
      kept(into, `into:${code.id}`, others[0]!.code.id);
      box.append(el('div', { cls: 'kuraa-actions' }, el('label', { text: 'Merge into ' }, into), button('Merge', () => void pctx.ui.askConfirm(`Merge “${code.label}” into the code chosen? Passages coded with it count as that code’s, everyone’s.`, 'Merge').then((ok) => {
        if (!ok) return;
        void change({ op: 'merge', id: code.id, into: into.value }).then((id) => {
          if (done(id)) void loadCounts();
        });
      }), 'codes-merge')));
    }
    box.append(el('div', { cls: 'kuraa-actions' }, button('Delete…', () => void pctx.ui.askConfirm(`Delete the code “${code.label}”? Codes under it move up. It is kept in the codebook, marked deleted, so passages coded with it (everyone’s own) still say what they were.`, 'Delete', true).then((ok) => {
      if (!ok) return;
      void change({ op: 'delete', id: code.id }).then((id) => {
        if (done(id)) void loadCounts();
      });
    }), 'codes-delete', 'danger')));
    return box;
  }

  codes.listeners.add(draw);
  draw();
  void loadCounts();
  const off = pctx.onDocument(() => countsSoon());
  return () => {
    clearTimeout(countsTimer);
    off();
    codes.listeners.delete(draw);
    body.remove();
  };
}

/** Every passage coded with a code (and those under it, if asked), across the workspace, each opening at its passage. */
function mountRetrieve(root: HTMLElement, pctx: FeaturePanelContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'kuraa-comments', testid: 'annotations-retrieve' });
  root.append(viewLink(pctx, '← Codes', 'annotations-to-codes', 'codes'), body);
  const codes = codesOf(pctx);
  let wanted = retrieveWanted;
  let rows: { path: string; person: string; id: string; code: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null; whole?: boolean }[] = [];
  let asked = 0;
  const load = async () => {
    const n = ++asked;
    if (!wanted) {
      rows = [];
      draw();
      return;
    }
    try {
      const got = (await pctx.request('GET', `retrieve?code=${encodeURIComponent(wanted.code)}&below=${wanted.below ? 1 : 0}`)) as unknown as typeof rows;
      if (n === asked) rows = got;
    } catch {
      if (n === asked) rows = [];
    }
    draw();
  };
  function draw() {
    body.replaceChildren();
    if (!coding(pctx)) {
      body.append(el('p', { cls: 'kuraa-note', text: 'Coding is off for this workspace.' }));
      return;
    }
    const tree = codeTree(codes.book);
    const pick = el('select', { testid: 'retrieve-code' }) as HTMLSelectElement;
    const none = el('option', { text: 'Choose a code' });
    none.value = '';
    pick.append(none);
    for (const { code, depth } of tree) {
      const o = el('option', { text: `${'  '.repeat(depth)}${code.label}` });
      o.value = code.id;
      pick.append(o);
    }
    pick.value = wanted?.code ?? '';
    pick.onchange = () => {
      wanted = pick.value ? { code: pick.value, below: wanted?.below ?? true } : null;
      void load();
    };
    const below = el('input', { testid: 'retrieve-below' }) as HTMLInputElement;
    below.type = 'checkbox';
    below.checked = wanted?.below ?? true;
    below.onchange = () => {
      if (wanted) wanted = { ...wanted, below: below.checked };
      void load();
    };
    body.append(el('div', { cls: 'kuraa-bar' }, pick, el('label', {}, below, ' and the codes under it')));
    if (!wanted) return;
    const wholes = rows.filter((r) => r.whole).length;
    const passages = rows.length - wholes;
    const count = [passages || !wholes ? `${passages} passage${passages === 1 ? '' : 's'}` : null, wholes ? `${wholes} whole document${wholes === 1 ? '' : 's'}` : null];
    body.append(el('p', { cls: 'kuraa-note', testid: 'retrieve-count', text: count.filter(Boolean).join(', ') }));
    for (const r of rows) {
      const code = resolveCode(codes.book, r.code);
      const row = el('button', { cls: 'kuraa-recent', testid: 'retrieve-row' });
      row.type = 'button';
      // By whose own file it is in (0136); `by`, the name written inside, only where nobody by that ID is known.
      const who = whoMade(pctx, { item: { creator: { name: r.by } }, person: r.person || null });
      row.append(el('span', { cls: 'kuraa-meta', text: `${r.path} · ${who.name}${code && code.id !== wanted.code ? ` · ${code.label}` : ''}`, title: who.title }));
      if (r.whole) row.append(el('span', { cls: 'kuraa-note', text: 'The document as a whole' }));
      else if (r.quote) row.append(el('blockquote', { text: r.quote }));
      row.onclick = () => pctx.openFile(r.path, r.at ?? undefined);
      body.append(row);
    }
  }
  const follow = () => {
    wanted = retrieveWanted;
    void load();
  };
  retrieveListeners.add(follow);
  codes.listeners.add(draw);
  const names = namesOf(pctx);
  names.listeners.add(draw);
  void load();
  return () => {
    retrieveListeners.delete(follow);
    codes.listeners.delete(draw);
    names.listeners.delete(draw);
    body.remove();
  };
}

/** A small square of a code's colour. */
const swatch = (color: string | undefined) => {
  const s = el('span', { cls: 'kuraa-swatch' });
  s.style.background = color ?? '#888';
  return s;
};

/** Settings › Components, under Annotations (drawn in its row): comments and coding, each on or off for the workspace. */
function mountSettings(root: HTMLElement, ctx: FeatureClientContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'kuraa-settings' });
  const choice = (key: 'comments' | 'coding', name: string, about: string, on: () => boolean, said: (on: boolean) => string) => {
    const box = el('input', { testid: `annotations-${key}` }) as HTMLInputElement;
    box.type = 'checkbox';
    box.checked = on();
    box.disabled = !ctx.status().mayChange;
    box.setAttribute('aria-label', name);
    box.onchange = async () => {
      box.disabled = true;
      try {
        await ctx.saveSettings({ ...ctx.status().settings, [key]: box.checked });
        ctx.notify(said(box.checked));
      } catch (e) {
        box.checked = !box.checked;
        ctx.notify((e as Error).message, 'warn');
      } finally {
        box.disabled = !ctx.status().mayChange;
      }
    };
    return el('label', { cls: 'kuraa-switch' }, box, el('span', { cls: 'kuraa-switch-text' }, el('span', { cls: 'kuraa-switch-name', text: name }), el('span', { cls: 'kuraa-meta', text: about })));
  };
  body.append(
    choice('comments', 'Comments', 'Select text and press ⌥⌘M (or Comment) to comment on it; reply to anyone’s.', () => commenting(ctx),
      (on) => (on ? 'Comments are on for this workspace.' : 'Comments are off for this workspace. Those made are kept.')),
    choice('coding', 'Coding', `Select text, or put the caret anywhere, and type # to code it. The codebook is ${codesOf(ctx).path}, everyone’s; each person’s codings are their own.`, () => coding(ctx),
      (on) => (on ? 'Coding is on for this workspace.' : 'Coding is off for this workspace. Codings and the codebook are kept.')),
  );
  root.append(body);
  return () => body.remove();
}

let styled = false;
/** Its styles, once, in the app's colours. */
function injectStyle() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const css = `
.kuraa-device-mark { text-decoration: underline 2px dashed var(--kuraa-mark, #e8c200); text-underline-offset: 3px; }
.kuraa-device-marks { margin: 8px 0 12px; padding: 8px 10px; border: 1px dashed var(--border, #ccc); border-radius: 6px; }
.kuraa-device-marks h4 { margin: 0 0 4px; font-size: 13px; }
.kuraa-device-mark-row { margin: 8px 0; }
.kuraa-device-mark-row .kuraa-quote { border-left: 3px solid var(--kuraa-mark, #e8c200); padding-left: 6px; }
.kuraa-drawing { display: block; max-width: 100%; max-height: 160px; margin: 4px 0; background: #fff; border: 1px solid var(--border, #ddd); border-radius: 4px; }
.kuraa-commented { background: color-mix(in srgb, var(--accent, #c08a00) 16%, transparent); border-bottom: 2px solid color-mix(in srgb, var(--accent, #c08a00) 45%, transparent); }
.kuraa-commented-focus { background: color-mix(in srgb, var(--accent, #c08a00) 30%, transparent); }
.kuraa-comments { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 24px; overflow: auto; font: 13px/1.45 var(--font, system-ui); }
.kuraa-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.kuraa-thread { border: 1px solid var(--border, #ddd); border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
.kuraa-focus { border-color: var(--accent, #c08a00); box-shadow: 0 0 0 1px var(--accent, #c08a00); }
.kuraa-quote { all: unset; cursor: pointer; color: var(--muted, #666); font-style: italic; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.kuraa-quote:hover, .kuraa-quote:focus-visible { color: inherit; text-decoration: underline; }
.kuraa-comments blockquote { margin: 0; padding-left: 8px; border-left: 3px solid var(--border, #ddd); color: var(--muted, #666); font-style: italic; }
.kuraa-reply { margin-left: 12px; padding-left: 8px; border-left: 2px solid var(--border, #ddd); }
.kuraa-meta { color: var(--muted, #666); font-size: 12px; }
.kuraa-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.kuraa-note { color: var(--muted, #666); margin: 0; }
.kuraa-view-link { display: block; border: 0; background: none; padding: 6px 10px 0; color: var(--accent, #2e6b5a); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.kuraa-view-link:hover { text-decoration: underline; }
.kuraa-actions { display: flex; gap: 6px; }
.kuraa-composer { display: flex; flex-direction: column; gap: 6px; }
.kuraa-composer textarea { min-height: 64px; resize: vertical; font: inherit; padding: 6px; border: 1px solid var(--border, #ddd); border-radius: 4px; background: var(--bg, #fff); color: inherit; }
.kuraa-lost summary { cursor: pointer; color: var(--muted, #666); }
.kuraa-recent { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border: 1px solid var(--border, #ddd); border-radius: 6px; }
.kuraa-recent:hover, .kuraa-recent:focus-visible { border-color: var(--accent, #c08a00); }
.kuraa-coded-hover { background: color-mix(in srgb, var(--kuraa-code, #888) 24%, transparent); box-shadow: 0 2px 0 color-mix(in srgb, var(--kuraa-code, #888) 70%, transparent); border-radius: 2px; }
.kuraa-now { background: var(--selected, color-mix(in srgb, var(--accent, #c08a00) 22%, transparent)); }
.kuraa-point { display: inline-block; width: 3px; height: 1.15em; margin: 0 -1.5px; vertical-align: -0.2em; border-radius: 2px; background: var(--kuraa-code, #888); pointer-events: none; }
.kuraa-codebox { position: fixed; z-index: 50; min-width: 240px; max-width: 360px; padding: 4px; background: var(--bg, #fff); color: var(--text, inherit); border: 1px solid var(--border, #ddd); border-radius: 8px; box-shadow: 0 6px 24px rgb(0 0 0 / 16%); font: 13px/1.4 var(--font, system-ui); }
.kuraa-codebox-input { display: flex; align-items: center; gap: 2px; padding: 2px 6px; border-bottom: 1px solid var(--border, #ddd); margin-bottom: 3px; }
.kuraa-codebox-hash { color: var(--muted, #666); font-weight: 600; }
.kuraa-codebox-input input { flex: 1; min-width: 0; border: 0; outline: none; background: none; color: inherit; font: inherit; padding: 4px 2px; }
.kuraa-codebox-list { display: flex; flex-direction: column; max-height: 240px; overflow: auto; }
.kuraa-codebox-row { display: flex; align-items: center; gap: 0; padding: 4px 6px; border-radius: 4px; cursor: pointer; white-space: nowrap; }
.kuraa-codebox-row.selected, .kuraa-codebox-row:hover { background: var(--accent-soft, #eee); }
.kuraa-codebox-label { overflow: hidden; text-overflow: ellipsis; }
.kuraa-codebox-parents { margin-left: auto; padding-left: 10px; color: var(--muted, #666); font-size: 12px; overflow: hidden; text-overflow: ellipsis; }
.kuraa-codebox-plus { width: 10px; margin-right: 6px; text-align: center; color: var(--muted, #666); font-weight: 600; }
.kuraa-codebox-empty { padding: 4px 6px; color: var(--muted, #666); }
.kuraa-codebox-hint { padding: 4px 6px 2px; color: var(--muted, #666); font-size: 11px; border-top: 1px solid var(--border, #ddd); margin-top: 3px; }
.kuraa-card { width: 320px; min-width: 0; max-width: calc(100vw - 16px); padding: 8px 10px; display: flex; flex-direction: column; gap: 8px; }
.kuraa-card-head { color: var(--muted, #666); font-size: 12px; }
.kuraa-card-quote { color: var(--muted, #666); font-size: 12px; font-style: italic; border-left: 2px solid var(--accent, #c08a00); padding-left: 6px; overflow-wrap: anywhere; }
.kuraa-card-entry { display: flex; flex-direction: column; gap: 2px; }
.kuraa-card-reply { margin-left: 8px; padding-left: 8px; border-left: 2px solid var(--border, #ddd); }
.kuraa-card-tools { display: flex; gap: 10px; }
.kuraa-card-link { all: unset; cursor: pointer; color: var(--muted, #666); font-size: 12px; }
.kuraa-card-link:hover, .kuraa-card-link:focus-visible { color: var(--text, inherit); text-decoration: underline; }
.kuraa-card-link.danger:hover { color: var(--danger, #b42318); }
.kuraa-card-composer { display: flex; flex-direction: column; gap: 4px; }
.kuraa-card-composer textarea { resize: none; font: inherit; line-height: 1.4; padding: 5px 8px; border: 1px solid var(--border, #ddd); border-radius: 6px; background: var(--bg, #fff); color: inherit; outline: none; }
.kuraa-card-composer textarea:focus { border-color: var(--accent, #c08a00); }
.kuraa-card-actions { display: flex; align-items: center; gap: 10px; }
.kuraa-card-hint { margin-right: auto; color: var(--muted, #666); font-size: 11.5px; }
.kuraa-card-send { font: inherit; font-size: 12px; padding: 2px 10px; border-radius: 5px; border: 1px solid var(--accent, #c08a00); background: var(--accent, #c08a00); color: var(--bg, #fff); cursor: pointer; }
.kuraa-card-send:disabled { opacity: 0.45; cursor: default; }
.kuraa-card-foot { border-top: 1px solid var(--border, #ddd); padding-top: 6px; }
.kuraa-switch { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; align-items: start; cursor: pointer; }
.kuraa-switch > input { margin: 3px 0 0; }
.kuraa-switch-text { display: grid; gap: 1px; min-width: 0; }
.kuraa-codemenu { display: flex; flex-direction: column; gap: 2px; padding: 6px; outline: none; }
.kuraa-codemenu-title { display: flex; align-items: center; font-weight: 600; padding: 2px 4px; }
.kuraa-codemenu-line { color: var(--muted, #666); font-size: 12px; padding: 0 4px 2px; overflow-wrap: anywhere; }
.kuraa-codemenu-item { all: unset; cursor: pointer; padding: 4px 6px; border-radius: 4px; }
.kuraa-codemenu-item:first-of-type { margin-top: 4px; }
.kuraa-codemenu-item:hover, .kuraa-codemenu-item:focus-visible { background: var(--accent-soft, #eee); }
.kuraa-codemenu-item.danger { color: var(--danger, #b42318); }
.kuraa-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: baseline; flex: none; }
.kuraa-code { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; border-bottom: 1px solid var(--border, #ddd); }
.kuraa-code-head { display: flex; align-items: center; gap: 6px; }
.kuraa-code-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-code-list { display: flex; flex-direction: column; max-height: 220px; overflow: auto; }
.kuraa-code-choice { all: unset; cursor: pointer; display: flex; align-items: center; padding: 3px 6px; border-radius: 4px; }
.kuraa-code-choice:hover, .kuraa-code-choice:focus-visible { background: var(--accent-soft, #eee); }
.kuraa-codes input:not([type]), .kuraa-codes select { font: inherit; padding: 4px 6px; border: 1px solid var(--border, #ddd); border-radius: 4px; background: var(--bg, #fff); color: inherit; }
.kuraa-codes label { display: flex; gap: 6px; align-items: center; }
.kuraa-error { color: var(--danger, #b42318); }
.kuraa-settings { display: flex; flex-direction: column; gap: 6px; }
.kuraa-check { display: flex; gap: 6px; align-items: center; }
`;
  const style = document.createElement('style');
  style.dataset.feature = 'annotations';
  style.textContent = css + INLINE_CSS + SHOWN_CSS + TOP_CSS;
  document.head.append(style);
}

/**
 * One workspace's codes are not another's (0136): the context, and so the codebook kept for it, lasts as long as the
 * page, and a workspace opened after another offered the first one's codes, and coded with them. As each is opened
 * its codebook is read afresh, and what the last one asked Retrieve for is let go of.
 */
function forWorkspace(ctx: FeatureClientContext): () => void {
  const afresh = (read: boolean) => {
    retrieveWanted = null;
    const codes = codebooks.get(ctx.request);
    if (!codes) return;
    codes.book = { scheme: '', label: 'Codebook', codes: [] };
    codes.path = CODEBOOK;
    codes.loaded = false;
    if (read) void codes.reload();
    else for (const fn of [...codes.listeners]) fn();
  };
  afresh(true);
  return () => afresh(false);
}

export const annotationsClient = defineClientFeature({
  id: 'annotations',
  // Marks made on a device (0181), shown as the person's own layer and kept as highlights; the document sent there
  // with its comments (rendered first).
  uses: [DEVICE_SERVICE, 'renders'],
  activate: forWorkspace,
  editor,
  // A file shown as it is (0202: a PDF): its passages highlighted and commented on.
  shown: (ctx) => shownFile(ctx, { newItem, whoMade, when, injectStyle, commenting }),
  helpGroup: 'Comments and coding',
  // Done in the open document, by its editor (commands, in editor()), with the focus there.
  commands: [
    { id: 'comment', label: 'Comment', keys: COMMENT_KEYS, about: 'editor', help: 'Comment on the selected text, in a box beside it (↵ saves)' },
    { id: 'inline', label: 'Inline comment', keys: INLINE_KEYS, about: 'editor', help: 'Comment on the selected text, or the paragraph the caret is in, as a discussion shown in the text after it (↵ saves)' },
    { id: 'code', label: 'Code #', keys: CODE_KEYS, about: 'editor', help: 'Code the selected text, or the point at the caret, as typing # does (where the workspace codes)' },
  ],
  panels: [
    // Beside a PDF too (0214), listing its comments and highlights.
    { id: 'comments', label: 'Comments', about: 'document', shown: true, keys: PANEL_KEYS, help: 'Show the document’s comments', mount: mountCommentsPanel },
    { id: 'recent', label: 'Recent comments', about: 'workspace', mount: mountRecent },
    { id: 'codes', label: 'Codes', about: 'workspace', mount: mountCodes },
    { id: 'retrieve', label: 'Retrieve', about: 'workspace', mount: mountRetrieve },
  ],
  // The comments' and codes' panels, under Show (0192). An inline comment is made at the selection (its actions, its
  // keys); a comment or a code on the document as a whole, under its title (shown while it is pointed at).
  documentMenu: (ctx) => [
    ...(commenting(ctx) ? [{ command: 'panel:comments', testid: 'menu-comments' }] : []),
    ...(coding(ctx) ? [{ command: 'panel:codes', testid: 'menu-codes' }] : []),
  ],
  settings: { workspace: { label: 'Annotations', inline: true, mount: mountSettings } },
});

export const clients = { annotations: annotationsClient };

/**
 * On the document as a whole, under its title: set apart from the text, as an inline comment's thread is. What begins
 * one is drawn in the space between the title and what is under it, taking none of its own, shown while the title (or
 * it) is pointed at or has the focus; always where nothing points (a touch screen), faintly.
 */
const TOP_CSS = `
.kuraa-top { position: relative; margin: 0 0 1.2em; display: flex; flex-direction: column; gap: 8px; font: 13.5px/1.45 var(--font, system-ui); white-space: normal; cursor: default; user-select: text; }
.kuraa-top:not(.kuraa-top-empty) { padding-top: 6px; }
.kuraa-top.kuraa-top-empty { display: block; margin: 0; }
.kuraa-top-actions { position: absolute; left: -6px; bottom: 100%; display: flex; gap: 2px; visibility: hidden; opacity: 0; transition: opacity 0.15s, visibility 0s 0.15s; }
.kuraa-top-actions[hidden] { display: none; }
.kuraa-top:has(> .kuraa-top-actions:not([hidden])) { padding-top: 10px; }
.kuraa-top:has(> .kuraa-top-actions:not([hidden])) > .kuraa-top-actions { transform: translateY(5px); }
.ProseMirror:has(.doc-title-block:hover) .kuraa-top-actions, .ProseMirror:has(.doc-title-block:focus-within) .kuraa-top-actions, .kuraa-top-actions:hover, .kuraa-top-actions:focus-within { visibility: visible; opacity: 1; transition: opacity 0.15s; }
@media (hover: none) { .kuraa-top-actions { visibility: visible; opacity: 0.7; } }
.kuraa-top-action { all: unset; display: inline-flex; align-items: center; gap: 5px; padding: 1px 6px; border-radius: 6px; color: var(--muted, #666); font: 12px/18px var(--font, system-ui); cursor: pointer; white-space: nowrap; }
.kuraa-top-action[hidden] { display: none; }
.kuraa-top-action:hover, .kuraa-top-action:focus-visible { background: color-mix(in srgb, var(--text, #000) 8%, transparent); color: var(--text, inherit); }
.kuraa-top-action:focus-visible { outline: 2px solid var(--accent, #4a7); outline-offset: -2px; }
.kuraa-top-icon { flex: none; width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round; }
.kuraa-top-codes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.kuraa-top-codes[hidden] { display: none; }
.kuraa-top-label { color: var(--muted, #666); font-size: 12px; font-weight: 600; margin-right: 2px; }
.kuraa-top-code { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 1px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--kuraa-code) 50%, transparent); background: color-mix(in srgb, var(--kuraa-code) 12%, var(--surface, #fff)); color: var(--text, inherit); font: 12.5px/1.6 var(--font, system-ui); cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-top-code::before { content: ''; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--kuraa-code); }
.kuraa-top-code:hover, .kuraa-top-code:focus-visible { background: color-mix(in srgb, var(--kuraa-code) 22%, var(--surface, #fff)); }
.kuraa-top-count { color: var(--muted, #666); font-size: 11px; }
.kuraa-top-threads { display: flex; flex-direction: column; gap: 8px; }
.kuraa-top-threads:empty { display: none; }
.kuraa-top .kuraa-inline { margin: 0; }
`;
