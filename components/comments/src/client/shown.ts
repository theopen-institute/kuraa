// Annotations on a file shown as it is (docs/decisions/0202-highlights-and-comments-on-pdfs.md): a PDF's passages
// highlighted and commented on, as a document's are, in each person's own file beside it
// (`paper.pdf.annotations/@<identity ID>.jsonld`), W3C Web Annotations whose target names the passage by a page
// (a FragmentSelector, RFC 3778's `page=3`), its quote with what is around it, and its place in the PDF's text.
//
// The file has no room: what is shown is read from everyone's files (the core's companions), and what you do is
// written to yours through the host half's `shown` route, one change at a time. Its view (FilePlaces) says what is
// selected and draws the marks; this draws the rest: what it offers for a passage selected (Highlight, Comment: in the
// file's right-click menu, 0794), a ＋ in the page's margin to comment on it, and a card at a mark with its thread (the
// comment and its replies, as an inline comment's), or a highlight's maker, and Remove.
//
// On a picture (1152) a comment is on an area of it, or a spot, named as a media fragment (`xywh=percent:…`): chosen in
// its view, the ＋ beside it; the rest is as on a PDF.
import type { AreaMark, FileArea } from '@kuraa-writer/format-kit';
import type { FeatureMenuItem, FileSelection, Json, PassageMark } from '@kuraa-writer/page-kit';
import { SHOWN, SUFFIX, aboutOf, areaSelector, creatorColourOf, findPassage, kindOf, readPage, resolvedIn, selectorsFor, textOf, type AnnotatedFile, type ClientKind, type Item } from '@kuraa-writer/annotations/contract';
import { composer, openCard, type Card } from './commentbox.js';
import { threadView, type Message, type Thread, type ThreadView } from './inline.js';
import { lineIcon } from '@kuraa-writer/annotations/contract';
import { COMMENT_ICON } from './icons.js';
import { written } from './written.js';
import { browserStorage } from '@kuraa-writer/page-kit';

/** What it shares with the rest of the client half (client.ts), given it, so neither imports the other. */
export interface ShownHelpers {
  /** A new annotation of yours: a comment or reply (with its text), or a highlight (none). */
  newItem(ctx: AnnotatedFile, me: string, motivation: 'commenting' | 'replying' | 'highlighting', value: string, target: Json): Item;
  /** A comment's thread said by you to be resolved, or reopened: after all that is `said` in it. */
  resolving(ctx: AnnotatedFile, me: string, id: string, resolved: boolean, said: Item[]): Item;
  /** Who made an annotation, in words, and a quiet note where it names another (0136). */
  whoMade(ctx: AnnotatedFile, a: { item: Item; person: string | null }): { name: string; title: string | undefined };
  /** When, as shown. */
  when(iso: string): string;
  /** The half's styles, once. */
  /** Open one of the component's panels (Comments), by its own context: the context given here is the base's. */
  openPanel(id: string): void;
  /** Tell the person something, by its own context: the base's manifest does not say it may (0417 §9), Comments' does. */
  notify(text: string, kind?: 'info' | 'warn'): void;
}

/** What it says. */
const T = {
  highlight: 'Highlight',
  comment: 'Comment',
  commentOn: 'Comment on this passage',
  commentOnArea: 'Comment here',
  write: 'Write a comment…',
  save: 'Comment',
  reply: 'Reply…',
  remove: 'Remove',
  highlighted: (who: string, when: string) => `Highlighted by ${who}${when ? `, ${when}` : ''}`,
  noIdentity: 'Set your name in Settings first',
  failed: (why: string) => `Not kept: ${why}`,
  you: 'You',
  thread: 'A comment and its replies',
  highlightCard: 'A highlight',
  comments: (n: number) => (n ? String(n) : ''),
  commentsTitle: 'Comments on this file',
  commentsHeading: (n: number) => `${n} ${n === 1 ? 'comment' : 'comments'}`,
  highlightsHeading: (n: number) => `${n} ${n === 1 ? 'highlight' : 'highlights'}`,
  replyTo: 'Reply',
  area: 'An area of the picture',
  spot: 'A spot in the picture',
  showIt: 'Show where it is',
  resolvedHeading: (n: number) => `Resolved (${n})`,
  notFound: 'No longer found in the file',
  newest: 'Newest first',
  places: 'In the file’s order',
  none: 'No comments or highlights yet. Select text to add one.',
  nonePicture: 'No comments yet. Click the picture, or drag over part of it, to add one.',
};

const COLOUR = /^#[0-9a-f]{6}$/i;
/** A new comment (0794): the comment's bubble with ＋ in it. */
const NEW_COMMENT_ICON = `${COMMENT_ICON} M8 5.25v4.5M5.75 7.5h4.5`;
/** A highlight with no colour of its maker's kept. */
const DEFAULT_COLOUR = '#e0b000';
/** The layer its marks are drawn in: the feature's id. */
const LAYER = 'annotations';

/** Where an annotation is in the file: a passage of its text, or an area of a picture (1152). */
type Place = { from: number; to: number } | { area: FileArea };

export interface Held {
  person: string;
  item: Item;
}

export function shownFile(ctx: AnnotatedFile, h: ShownHelpers): ReturnType<NonNullable<ClientKind['shown']>> {
  const places = ctx.places;
  const me = () => ctx.status().me;
  let held: Held[] = [];
  let stopped = false;
  let card: { card: Card; id: string; view?: ThreadView } | null = null;
  /** The resolved comment opened from the panel: its mark drawn while its card is open. */
  let reading: string | null = null;
  const drafts = new Map<string, string>();

  const placeOf = (item: Item): Place | null => {
    const about = aboutOf(item);
    if (about?.kind === 'area') return places.areas ? { area: about.area } : null;
    return about?.kind === 'passage' ? findPassage(places.text, about) : null;
  };
  // Yours in your colour as it is now; others' in the colour their annotation kept (0129).
  const colourOf = (a: Held) => (a.person === me() && COLOUR.test(ctx.person().color) ? ctx.person().color : creatorColourOf(a.item)) ?? DEFAULT_COLOUR;
  const whoOf = (a: Held) => (a.person === me() ? { name: T.you, title: undefined } : h.whoMade(ctx, a));

  /** The comments whose threads are resolved: not drawn, listed apart. */
  const resolved = () => resolvedIn(held.map((a) => a.item));

  function draw() {
    const marks: PassageMark[] = [];
    const areas: AreaMark[] = [];
    const done = resolved();
    for (const a of held) {
      const kind = kindOf(a.item);
      if (kind !== 'highlight' && kind !== 'comment') continue;
      if (done.has(String(a.item.id)) && reading !== a.item.id) continue;
      const at = placeOf(a.item);
      if (!at) continue;
      const who = whoOf(a).name;
      const mark = { id: String(a.item.id), color: colourOf(a), title: kind === 'comment' ? `${who}: ${textOf(a.item)}` : T.highlighted(who, '') };
      if ('area' in at) areas.push({ ...mark, area: at.area });
      else marks.push({ ...mark, from: at.from, to: at.to, kind: kind === 'comment' ? 'comment' : 'highlight' });
    }
    places.mark(LAYER, marks);
    places.areas?.mark(LAYER, areas);
    drawChip();
    for (const fn of [...entry.listeners]) fn();
  }

  // The Comments panel's view of this file (0214): its annotations, how to go to one, and to reply to one (1152).
  const entry: ShownComments = {
    path: ctx.path,
    listeners: new Set(),
    list: () => {
      const done = resolved();
      return held.map((a) => ({ ...a, resolved: done.has(String(a.item.id)), kind: kindOf(a.item), at: placeOf(a.item), who: whoOf(a).name, when: h.when(String(a.item.created ?? '')), color: colourOf(a) }));
    },
    open: (id) => void goTo(id),
    picture: !!places.areas,
    canReply: () => !!me(),
    reply: (id, text) => reply(id, text),
  };

  /** An annotation brought into view, and its card opened beside its mark. */
  async function goTo(id: string) {
    const a = held.find((x) => String(x.item.id) === id);
    const at = a ? placeOf(a.item) : null;
    if (!a || !at) return;
    closeCard();
    if (resolved().has(id)) {
      reading = id;
      draw();
    }
    if ('area' in at) places.areas?.reveal(at.area);
    else await places.reveal(at.from);
    if (stopped) return;
    const rect = places.markRect?.(LAYER, id) ?? ctx.layer.getBoundingClientRect();
    openMark(id, rect);
  }

  /** A quiet button at the file's foot, saying how many comments it has: the Comments panel opened. */
  let chip: HTMLButtonElement | null = null;
  function drawChip() {
    const done = resolved();
    const n = held.filter((a) => kindOf(a.item) === 'comment' && !done.has(String(a.item.id))).length;
    if (!chip) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'comments-shown-chip';
      chip.dataset.testid = 'pdf-comments-open';
      chip.addEventListener('click', () => h.openPanel('comments'));
      ctx.layer.append(chip);
    }
    chip.replaceChildren(lineIcon(COMMENT_ICON, 'comments-shown-chip-icon'), T.comments(n));
    chip.title = T.commentsTitle;
    chip.setAttribute('aria-label', n ? `${T.commentsTitle}: ${n}` : T.commentsTitle);
  }

  async function load() {
    const files = await ctx.companions(SUFFIX);
    if (stopped) return;
    held = files.flatMap((f) => readPage(f.text).map((item) => ({ person: f.person, item })));
    draw();
    card?.view?.update();
  }

  /** One change to your own file, through the host half; what is shown then follows what it kept. */
  async function change(body: { put: Item } | { remove: string }): Promise<boolean> {
    const mine = me();
    if (!mine) {
      h.notify(T.noIdentity, 'warn');
      return false;
    }
    try {
      const r = await ctx.route(SHOWN, { body: { path: ctx.path, ...body } });
      if (stopped) return true;
      held = [...held.filter((a) => a.person !== mine), ...r.items.map((item) => ({ person: mine, item }))];
      draw();
      card?.view?.update();
      return true;
    } catch (e) {
      h.notify(T.failed(ctx.explain(e).text), 'warn');
      return false;
    }
  }

  /** A reply of yours to a comment; whether it was kept. */
  const reply = (id: string, text: string): Promise<boolean> => {
    const mine = me();
    return mine ? change({ put: h.newItem(ctx, mine, 'replying', text, id) }) : Promise.resolve(false);
  };

  /**
   * A place's target, as a W3C annotation names it: a passage's page, its quote with what is around it, and its place; an
   * area as a part of the picture.
   */
  const targetOf = (at: Place): Json => {
    const source = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
    if ('area' in at) return { source, selector: [areaSelector(at.area)] };
    const { from, to } = at;
    const page = places.fragment(from);
    return {
      source,
      selector: [...(page ? [{ type: 'FragmentSelector', conformsTo: page.conformsTo, value: page.value }] : []), ...selectorsFor(places.text, from, to)],
    };
  };

  /** The passage selected, less the spaces at its ends; null where nothing is left. */
  const passage = (s: FileSelection) => {
    let { from, to } = s;
    while (from < to && /\s/.test(places.text[from]!)) from++;
    while (to > from && /\s/.test(places.text[to - 1]!)) to--;
    return to > from ? { from, to } : null;
  };

  const box = (r: DOMRect) => ({ left: r.left, top: r.top, bottom: r.bottom });

  /** What it offers for a passage selected (0215; in the file's right-click menu, 0794): Highlight, Comment. */
  const selectionActions = (sel: FileSelection): FeatureMenuItem[] => (!passage(sel) ? [] : [
    { label: T.highlight, testid: 'pdf-highlight', run: () => void highlight(sel) },
    { label: T.comment, testid: 'pdf-comment', run: () => beginComment(passage(sel), sel.rect) },
  ]);

  /** Nothing chosen in the file any more: no passage, no area. */
  const clear = () => {
    places.clearSelection();
    places.areas?.choose(null);
  };

  async function highlight(s: FileSelection) {
    const p = passage(s);
    const mine = me();
    if (!p) return;
    if (!mine) return void h.notify(T.noIdentity, 'warn');
    places.clearSelection();
    await change({ put: h.newItem(ctx, mine, 'highlighting', '', targetOf(p)) });
  }

  /** A card below the passage, or the area, to write a comment on it. */
  function beginComment(p: Place | null, rect: DOMRect) {
    const mine = me();
    if (!p) return;
    if (!mine) return void h.notify(T.noIdentity, 'warn');
    closeCard();
    const c = openCard(ctx.window, {
      testid: 'pdf-comment-card',
      label: places.areas ? T.commentOnArea : T.commentOn,
      at: () => box(rect),
      holding: () => !!drafts.get('new')?.trim(),
      draw: (el) => el.append(composer({
        testid: 'pdf-comment-box',
        placeholder: T.write,
        action: T.save,
        autofocus: true,
        initial: drafts.get('new') ?? '',
        input: (t) => drafts.set('new', t),
        save: (text) => {
          drafts.delete('new');
          c.close('done');
          clear();
          void change({ put: h.newItem(ctx, mine, 'commenting', text, targetOf(p)) });
        },
        cancel: () => c.close('done'),
      })),
      closed: () => {
        if (card?.card === c) card = null;
      },
    });
    card = { card: c, id: 'new' };
  }

  function closeCard() {
    card?.card.close('done');
    card = null;
  }

  /** A comment's thread as the inline view shows one: the comment, then its replies, in the order written. */
  function threadOf(id: string): Thread | null {
    const root = held.find((a) => String(a.item.id) === id && kindOf(a.item) === 'comment');
    if (!root) return null;
    const replies = held.filter((a) => kindOf(a.item) === 'reply' && aboutOf(a.item)?.kind === 'annotation' && (aboutOf(a.item) as { id: string }).id === id);
    replies.sort((a, b) => String(a.item.created ?? '').localeCompare(String(b.item.created ?? '')));
    const message = (a: Held): Message => {
      const who = whoOf(a);
      return {
        id: String(a.item.id),
        person: a.person,
        color: a.person === me() && COLOUR.test(ctx.person().color) ? ctx.person().color : creatorColourOf(a.item),
        who: who.name,
        named: who.title ?? null,
        mine: a.person === me(),
        when: h.when(String(a.item.created ?? '')),
        edited: !!a.item.modified && a.item.modified !== a.item.created,
        text: textOf(a.item),
      };
    };
    return { quote: null, messages: [root, ...replies].map(message), canWrite: !!me(), resolved: resolved().has(id) };
  }

  /** A mark clicked: its thread (a comment), or who highlighted it and Remove (yours). */
  function openMark(id: string, rect: DOMRect) {
    closeCard();
    const a = held.find((x) => String(x.item.id) === id);
    if (!a) return;
    if (kindOf(a.item) === 'highlight') {
      const c = openCard(ctx.window, {
        testid: 'pdf-highlight-card',
        label: T.highlightCard,
        at: () => box(rect),
        holding: () => false,
        draw: (el) => {
          const line = document.createElement('p');
          line.className = 'comments-shown-said';
          line.textContent = T.highlighted(whoOf(a).name, h.when(String(a.item.created ?? '')));
          el.append(line);
          if (a.person === me()) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'comments-card-link';
            remove.textContent = T.remove;
            remove.dataset.testid = 'pdf-highlight-remove';
            remove.addEventListener('click', () => {
              c.close('done');
              void change({ remove: id });
            });
            el.append(remove);
          }
        },
        closed: () => {
          if (card?.card === c) card = null;
        },
      });
      card = { card: c, id };
      return;
    }
    const view = threadView({
      id,
      model: () => threadOf(id),
      drafts,
      send: (text) => void reply(id, text),
      edit: (mid, text) => {
        const m = held.find((x) => String(x.item.id) === mid && x.person === me());
        if (m) void change({ put: { ...m.item, body: { type: 'TextualBody', value: text, format: 'text/markdown', purpose: m.item.motivation === 'replying' ? 'replying' : 'commenting' } } });
      },
      remove: (mid) => {
        void change({ remove: mid });
        if (mid === id) closeCard();
      },
      resolve: (on) => {
        const mine = me();
        if (!mine) return;
        void change({ put: h.resolving(ctx, mine, id, on, held.map((x) => x.item)) });
        if (on) closeCard();
      },
      hover: () => undefined,
      leave: () => closeCard(),
    });
    const c = openCard(ctx.window, {
      testid: 'pdf-thread-card',
      label: T.thread,
      at: () => box(rect),
      holding: () => [...drafts.values()].some((d) => d.trim()),
      draw: (el) => {
        view.update();
        el.append(view.element);
      },
      closed: () => {
        if (card?.card === c) card = null;
        if (reading !== id) return;
        reading = null;
        draw();
      },
    });
    card = { card: c, id, view };
  }

  /**
   * A ＋ to comment on the passage selected (0794, as a document's, 0791): a speech bubble with ＋, beside the page it
   * ends on, at its first line, or beside the area chosen; just inside where the pane has no room beside it. Not on a file
   * edited as it is shown, which keeps no annotations; gone as the file is scrolled, which would leave it behind.
   */
  let plus: HTMLButtonElement | null = null;
  const hidePlus = () => {
    plus?.remove();
    plus = null;
  };
  const showPlus = (p: Place | null, rect: DOMRect, page: DOMRect) => {
    hidePlus();
    if (!p || places.live) return;
    const label = 'area' in p ? T.commentOnArea : T.commentOn;
    const at = ctx.layer.getBoundingClientRect();
    const size = 26;
    let left = page.right + 6 - at.left;
    if (left + size > at.width - 4) left = page.right - size - 6 - at.left;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'comments-shown-new';
    b.dataset.testid = 'pdf-comment-new';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.style.left = `${Math.max(4, left)}px`;
    b.style.top = `${Math.max(4, rect.top - at.top - 4)}px`;
    b.append(lineIcon(NEW_COMMENT_ICON, 'comments-shown-new-icon'));
    // Not taking the selection away as it is pressed.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      hidePlus();
      beginComment(p, rect);
    });
    ctx.layer.append(b);
    plus = b;
  };
  const scrolled = () => hidePlus();
  const scroller = ctx.layer.parentElement;
  scroller?.addEventListener('scroll', scrolled, { capture: true, passive: true });

  // The ＋ of an area chosen in a picture by keys, pressed by one too (1156).
  const entered = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.defaultPrevented || !plus || (e.target as HTMLElement).closest('button, input, textarea, [contenteditable]')) return;
    e.preventDefault();
    plus.click();
  };
  if (places.areas) scroller?.addEventListener('keydown', entered);

  const stops = [
    () => scroller?.removeEventListener('keydown', entered),
    places.onSelection((sel) => (sel ? showPlus(passage(sel), sel.rect, sel.page ?? sel.rect) : hidePlus())),
    places.areas?.onChoose((area, rect) => (area && rect ? showPlus({ area }, rect, rect) : hidePlus())) ?? (() => undefined),
    () => scroller?.removeEventListener('scroll', scrolled, { capture: true }),
    places.onMarkClick((layer, id, rect) => {
      if (layer === LAYER) openMark(id, rect);
    }),
    // Others' annotations come by git: read again when the host says files changed, not for one file edited alone here
    // (0834: a title typed).
    ctx.files.onChange((file) => {
      if (!file) void load();
    }),
  ];
  register(entry);
  void load();
  return {
    selectionActions,
    stop: () => {
      stopped = true;
      for (const s of stops) s();
      unregister(entry);
      closeCard();
      chip?.remove();
      hidePlus();
      places.mark(LAYER, []);
      places.areas?.mark(LAYER, []);
    },
  };
}

// ---------------------------------------------------------------------------
// The Comments panel beside a PDF (docs/decisions/0214-reading-pdfs.md), or a picture (1152)

/** An annotation of a file shown as it is, as the panel lists it. */
export interface ListedAnnotation extends Held {
  kind: ReturnType<typeof kindOf>;
  /** A comment whose thread is resolved. */
  resolved: boolean;
  /** Where it is in the file; null where it is no longer found (or it has no place of its own: a reply). */
  at: Place | null;
  who: string;
  when: string;
  color: string;
}

/**
 * A file open now, for the Comments panel: its annotations, how to go to one (its place shown, its card opened), and to
 * reply to a comment (told whether it was kept), where you may.
 */
export interface ShownComments {
  path: string;
  list(): ListedAnnotation[];
  open(id: string): void;
  /** Whether it is a picture, its comments on areas of it. */
  picture: boolean;
  canReply(): boolean;
  reply(id: string, text: string): Promise<boolean>;
  listeners: Set<() => void>;
}

/** The PDFs open now, by path (the last opened, where it is open twice). */
const open = new Map<string, ShownComments>();
const openListeners = new Set<() => void>();
const told = () => {
  for (const fn of [...openListeners]) fn();
};
function register(e: ShownComments) {
  open.set(e.path, e);
  told();
}
function unregister(e: ShownComments) {
  if (open.get(e.path) === e) open.delete(e.path);
  told();
}
/** The PDF open at a path, if it is open and its annotations shown. */
export const shownCommentsOf = (path: string | null): ShownComments | null => (path ? open.get(path) ?? null : null);
/** Be told when a PDF is opened or closed. Returns how to stop. */
export function onShownComments(fn: () => void): () => void {
  openListeners.add(fn);
  return () => openListeners.delete(fn);
}

/** Where in the file a place comes, to list them in its order: along its text, or down a picture, then across it. */
const along = (at: Place | null): [number, number] => (!at ? [Infinity, 0] : 'area' in at ? [at.area.y, at.area.x] : [at.from, 0]);
function inOrder(a: ListedAnnotation, b: ListedAnnotation): number {
  const [x, y] = [along(a.at), along(b.at)];
  if (x[0] !== y[0]) return x[0] < y[0] ? -1 : 1;
  return x[1] - y[1] || String(a.item.created ?? '').localeCompare(String(b.item.created ?? ''));
}

/** Whether the list has the newest first, as Recent comments has (1155), not the file's order: this browser's, for every file. */
const NEWEST_KEY = 'kuraa:comments-newest';
const latest = (a: ListedAnnotation, b: ListedAnnotation) => String(b.item.created ?? '').localeCompare(String(a.item.created ?? ''));

/**
 * The panel's list for a file shown as it is: its comments in the order of their places, or the newest first, each with its replies and a box
 * to reply in (1152), then its highlights, then the comments resolved, folded; in each, those no longer found last.
 */
export function mountShownComments(root: HTMLElement, e: ShownComments): () => void {
  const body = document.createElement('div');
  body.className = 'annotations-panel comments-shown-comments';
  body.dataset.testid = 'pdf-comments-panel';
  root.append(body);
  /** The comment being replied to, and what is typed to each: kept as the list is drawn again. */
  let replyingTo: string | null = null;
  const drafts = new Map<string, string>();
  const said = (a: ListedAnnotation) => {
    const text = document.createElement('div');
    text.className = 'comments-shown-text';
    text.append(...written(textOf(a.item)));
    return text;
  };
  const byline = (a: ListedAnnotation) => {
    const meta = document.createElement('div');
    meta.className = 'comments-shown-meta';
    meta.textContent = [a.who, a.when].filter(Boolean).join(' · ');
    return meta;
  };
  /** What is under a comment: its replies, and Reply, or the box to write one in. */
  const thread = (id: string, replies: ListedAnnotation[]): HTMLElement[] => {
    const under = replies.map((a) => {
      const r = document.createElement('div');
      r.className = 'comments-reply';
      r.dataset.testid = 'pdf-comments-reply';
      r.append(byline(a), said(a));
      return r;
    });
    if (!e.canReply()) return under;
    const stop = () => {
      drafts.delete(id);
      if (replyingTo === id) replyingTo = null;
      draw();
    };
    if (replyingTo === id) {
      return [...under, composer({
        testid: 'pdf-comments-reply-text',
        placeholder: T.reply,
        action: T.replyTo,
        initial: drafts.get(id) ?? '',
        input: (t) => drafts.set(id, t),
        // Kept as typed until it is: one that could not be said stays in its box.
        save: (text) => void e.reply(id, text).then((kept) => {
          if (kept) stop();
        }),
        cancel: stop,
      })];
    }
    const begin = document.createElement('button');
    begin.type = 'button';
    begin.className = 'comments-card-link';
    begin.dataset.testid = 'pdf-comments-reply-begin';
    begin.textContent = T.replyTo;
    begin.addEventListener('click', () => {
      replyingTo = id;
      draw();
      body.querySelector('textarea')?.focus();
    });
    return [...under, begin];
  };
  const row = (a: ListedAnnotation, replies: ListedAnnotation[]) => {
    const r = document.createElement('div');
    r.className = 'comments-shown-row';
    r.dataset.testid = `pdf-comments-row:${String(a.item.id)}`;
    r.style.setProperty('--kuraa-mark', a.color);
    const about = aboutOf(a.item);
    const quote = document.createElement('button');
    quote.type = 'button';
    quote.className = 'annotations-quote';
    quote.textContent = about?.kind === 'passage' ? about.exact : about?.kind === 'area' ? (about.area.w || about.area.h ? T.area : T.spot) : '';
    quote.title = a.at ? T.showIt : T.notFound;
    quote.disabled = !a.at;
    quote.addEventListener('click', () => e.open(String(a.item.id)));
    r.append(quote, byline(a));
    if (a.kind === 'comment') r.append(said(a), ...thread(String(a.item.id), replies));
    return r;
  };
  /** What was drawn last: drawn again only if it changed. Any file changed in the workspace reads the annotations
   * again, and rows replaced under a click lose it. */
  let drawn: string | null = null;
  /** Whether those resolved are unfolded: kept as it is drawn again. */
  let unfolded = false;
  let newest = browserStorage().local.get(NEWEST_KEY) === '1';
  const draw = () => {
    const all = e.list();
    const order = newest ? latest : inOrder;
    const replies = (id: string) => all.filter((a) => a.kind === 'reply' && (aboutOf(a.item) as { id?: string } | null)?.id === id).sort(inOrder);
    const comments = all.filter((a) => a.kind === 'comment' && !a.resolved).sort(order);
    const done = all.filter((a) => a.kind === 'comment' && a.resolved).sort(order);
    const highlights = all.filter((a) => a.kind === 'highlight').sort(order);
    const now = JSON.stringify([newest, replyingTo, e.canReply(), all.map((a) => [a.item, a.resolved, a.at, a.who, a.when, a.color])]);
    if (now === drawn) return;
    drawn = now;
    // The focus kept in the box a reply is being written in, where it was.
    const active = document.activeElement;
    const typing = active instanceof HTMLTextAreaElement && body.contains(active) ? [active.selectionStart, active.selectionEnd] as const : null;
    queueMicrotask(() => {
      const box = typing && body.querySelector('textarea');
      if (!box) return;
      box.focus();
      box.setSelectionRange(...typing);
    });
    body.replaceChildren();
    if (!comments.length && !highlights.length && !done.length) {
      const none = document.createElement('p');
      none.className = 'muted comments-shown-none';
      none.textContent = e.picture ? T.nonePicture : T.none;
      body.append(none);
      return;
    }
    const listed = (a: ListedAnnotation) => row(a, replies(String(a.item.id)));
    const section = (title: string, items: ListedAnnotation[]) => {
      if (!items.length) return;
      const h = document.createElement('h4');
      h.className = 'comments-shown-heading';
      h.textContent = title;
      body.append(h, ...items.map(listed));
    };
    if (all.length > 1) {
      const turn = document.createElement('button');
      turn.type = 'button';
      turn.className = 'comments-card-link comments-shown-order';
      turn.dataset.testid = 'pdf-comments-order';
      turn.textContent = newest ? T.places : T.newest;
      turn.addEventListener('click', () => {
        newest = !newest;
        if (newest) browserStorage().local.set(NEWEST_KEY, '1');
        else browserStorage().local.remove(NEWEST_KEY);
        draw();
      });
      body.append(turn);
    }
    section(T.commentsHeading(comments.length), comments);
    section(T.highlightsHeading(highlights.length), highlights);
    if (!done.length) return;
    const box = document.createElement('details');
    box.className = 'comments-lost';
    box.dataset.testid = 'pdf-comments-resolved';
    box.open = unfolded;
    box.addEventListener('toggle', () => (unfolded = box.open));
    const summary = document.createElement('summary');
    summary.textContent = T.resolvedHeading(done.length);
    box.append(summary, ...done.map(listed));
    body.append(box);
  };
  draw();
  e.listeners.add(draw);
  return () => {
    e.listeners.delete(draw);
    body.remove();
  };
}
