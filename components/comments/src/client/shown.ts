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
import type { FeatureMenuItem, FileSelection, Json, PassageMark } from '@kuraa-writer/page-kit';
import { SHOWN, SUFFIX, aboutOf, creatorColourOf, findPassage, kindOf, readPage, resolvedIn, selectorsFor, textOf, type AnnotatedFile, type ClientKind, type Item } from '@kuraa-writer/annotations/contract';
import { composer, openCard, type Card } from './commentbox.js';
import { threadView, type Message, type Thread, type ThreadView } from './inline.js';
import { lineIcon } from '@kuraa-writer/annotations/contract';
import { COMMENT_ICON } from './icons.js';
import { written } from './written.js';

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
  write: 'Write a comment…',
  save: 'Comment',
  reply: 'Reply…',
  remove: 'Remove',
  highlighted: (who: string, when: string) => `Highlighted by ${who}${when ? `, ${when}` : ''}`,
  noIdentity: 'Set your name in Settings first',
  failed: (why: string) => `Not kept: ${why}`,
  you: 'You',
  thread: 'A comment on the PDF',
  highlightCard: 'A highlight on the PDF',
  comments: (n: number) => (n ? String(n) : ''),
  commentsTitle: 'Comments on this PDF',
  commentsHeading: (n: number) => `${n} ${n === 1 ? 'comment' : 'comments'}`,
  highlightsHeading: (n: number) => `${n} ${n === 1 ? 'highlight' : 'highlights'}`,
  replies: (n: number) => `${n} ${n === 1 ? 'reply' : 'replies'}`,
  showIt: 'Show it in the PDF',
  resolvedHeading: (n: number) => `Resolved (${n})`,
  notFound: 'No longer found in the PDF',
  none: 'No comments or highlights yet. Select text to add one.',
};

const COLOUR = /^#[0-9a-f]{6}$/i;
/** A new comment (0794): the comment's bubble with ＋ in it. */
const NEW_COMMENT_ICON = `${COMMENT_ICON} M8 5.25v4.5M5.75 7.5h4.5`;
/** A highlight with no colour of its maker's kept. */
const DEFAULT_COLOUR = '#e0b000';
/** The layer its marks are drawn in: the feature's id. */
const LAYER = 'annotations';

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

  const passageOf = (item: Item): { from: number; to: number } | null => {
    const about = aboutOf(item);
    return about?.kind === 'passage' ? findPassage(places.text, about) : null;
  };
  // Yours in your colour as it is now; others' in the colour their annotation kept (0129).
  const colourOf = (a: Held) => (a.person === me() && COLOUR.test(ctx.person().color) ? ctx.person().color : creatorColourOf(a.item)) ?? DEFAULT_COLOUR;
  const whoOf = (a: Held) => (a.person === me() ? { name: T.you, title: undefined } : h.whoMade(ctx, a));

  /** The comments whose threads are resolved: not drawn, listed apart. */
  const resolved = () => resolvedIn(held.map((a) => a.item));

  function draw() {
    const marks: PassageMark[] = [];
    const done = resolved();
    for (const a of held) {
      const kind = kindOf(a.item);
      if (kind !== 'highlight' && kind !== 'comment') continue;
      if (done.has(String(a.item.id)) && reading !== a.item.id) continue;
      const at = passageOf(a.item);
      if (!at) continue;
      const who = whoOf(a).name;
      marks.push({ id: String(a.item.id), from: at.from, to: at.to, color: colourOf(a), kind: kind === 'comment' ? 'comment' : 'highlight', title: kind === 'comment' ? `${who}: ${textOf(a.item)}` : T.highlighted(who, '') });
    }
    places.mark(LAYER, marks);
    drawChip();
    for (const fn of [...entry.listeners]) fn();
  }

  // The Comments panel's view of this PDF (0214): its annotations, and how to go to one.
  const entry: ShownComments = {
    path: ctx.path,
    listeners: new Set(),
    list: () => {
      const done = resolved();
      return held.map((a) => ({ ...a, resolved: done.has(String(a.item.id)), kind: kindOf(a.item), at: passageOf(a.item), who: whoOf(a).name, when: h.when(String(a.item.created ?? '')), color: colourOf(a) }));
    },
    open: (id) => void goTo(id),
  };

  /** An annotation brought into view, and its card opened beside its mark. */
  async function goTo(id: string) {
    const a = held.find((x) => String(x.item.id) === id);
    const at = a ? passageOf(a.item) : null;
    if (!a || !at) return;
    closeCard();
    if (resolved().has(id)) {
      reading = id;
      draw();
    }
    await places.reveal(at.from);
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

  /** A passage's target, as a W3C annotation names it: its page, its quote with what is around it, and its place. */
  const targetOf = (from: number, to: number): Json => {
    const page = places.fragment(from);
    return {
      source: ctx.path.slice(ctx.path.lastIndexOf('/') + 1),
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
    { label: T.comment, testid: 'pdf-comment', run: () => beginComment(sel) },
  ]);

  async function highlight(s: FileSelection) {
    const p = passage(s);
    const mine = me();
    if (!p) return;
    if (!mine) return void h.notify(T.noIdentity, 'warn');
    places.clearSelection();
    await change({ put: h.newItem(ctx, mine, 'highlighting', '', targetOf(p.from, p.to)) });
  }

  /** A card below the passage, to write a comment on it. */
  function beginComment(s: FileSelection) {
    const p = passage(s);
    const mine = me();
    if (!p) return;
    if (!mine) return void h.notify(T.noIdentity, 'warn');
    closeCard();
    const rect = s.rect;
    const c = openCard(ctx.window, {
      testid: 'pdf-comment-card',
      label: T.commentOn,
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
          places.clearSelection();
          void change({ put: h.newItem(ctx, mine, 'commenting', text, targetOf(p.from, p.to)) });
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
      send: (text) => {
        const mine = me();
        if (mine) void change({ put: h.newItem(ctx, mine, 'replying', text, id) });
      },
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
   * ends on, at its first line; just inside the page where the pane has no room beside it. Not on a file edited as it is
   * shown, which keeps no annotations; gone as the file is scrolled, which would leave it behind.
   */
  let plus: HTMLButtonElement | null = null;
  const hidePlus = () => {
    plus?.remove();
    plus = null;
  };
  const showPlus = (sel: FileSelection | null) => {
    hidePlus();
    if (!sel || places.live || !passage(sel)) return;
    const at = ctx.layer.getBoundingClientRect();
    const page = sel.page ?? sel.rect;
    const size = 26;
    let left = page.right + 6 - at.left;
    if (left + size > at.width - 4) left = page.right - size - 6 - at.left;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'comments-shown-new';
    b.dataset.testid = 'pdf-comment-new';
    b.title = T.commentOn;
    b.setAttribute('aria-label', T.commentOn);
    b.style.left = `${Math.max(4, left)}px`;
    b.style.top = `${Math.max(4, sel.rect.top - at.top - 4)}px`;
    b.append(lineIcon(NEW_COMMENT_ICON, 'comments-shown-new-icon'));
    // Not taking the selection away as it is pressed.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      hidePlus();
      beginComment(sel);
    });
    ctx.layer.append(b);
    plus = b;
  };
  const scrolled = () => hidePlus();
  const scroller = ctx.layer.parentElement;
  scroller?.addEventListener('scroll', scrolled, { capture: true, passive: true });

  const stops = [
    places.onSelection(showPlus),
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
    },
  };
}

// ---------------------------------------------------------------------------
// The Comments panel beside a PDF (docs/decisions/0214-reading-pdfs.md)

/** An annotation of a PDF as the panel lists it. */
export interface ListedAnnotation extends Held {
  kind: ReturnType<typeof kindOf>;
  /** A comment whose thread is resolved. */
  resolved: boolean;
  /** Where its passage is in the PDF's text; null where it is no longer found (or it has none: a reply). */
  at: { from: number; to: number } | null;
  who: string;
  when: string;
  color: string;
}

/** A PDF open now, for the Comments panel: its annotations, and how to go to one (its passage shown, its card opened). */
export interface ShownComments {
  path: string;
  list(): ListedAnnotation[];
  open(id: string): void;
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

/**
 * The panel's list for a PDF: its comments in the order of their passages, then its highlights, then the comments
 * resolved, folded; in each, those no longer found last.
 */
export function mountShownComments(root: HTMLElement, e: ShownComments): () => void {
  const body = document.createElement('div');
  body.className = 'annotations-panel comments-shown-comments';
  body.dataset.testid = 'pdf-comments-panel';
  root.append(body);
  const byPlace = (a: ListedAnnotation, b: ListedAnnotation) => (a.at?.from ?? Infinity) - (b.at?.from ?? Infinity) || a.when.localeCompare(b.when);
  const row = (a: ListedAnnotation, replies: number) => {
    const r = document.createElement('div');
    r.className = 'comments-shown-row';
    r.dataset.testid = `pdf-comments-row:${String(a.item.id)}`;
    r.style.setProperty('--kuraa-mark', a.color);
    const about = aboutOf(a.item);
    const quote = document.createElement('button');
    quote.type = 'button';
    quote.className = 'annotations-quote';
    quote.textContent = about?.kind === 'passage' ? about.exact : '';
    quote.title = a.at ? T.showIt : T.notFound;
    quote.disabled = !a.at;
    quote.addEventListener('click', () => e.open(String(a.item.id)));
    const meta = document.createElement('div');
    meta.className = 'comments-shown-meta';
    meta.textContent = [a.who, a.when, replies ? T.replies(replies) : ''].filter(Boolean).join(' · ');
    r.append(quote, meta);
    if (a.kind === 'comment') {
      const text = document.createElement('div');
      text.className = 'comments-shown-text';
      text.append(...written(textOf(a.item)));
      r.append(text);
    }
    return r;
  };
  /** What was drawn last: drawn again only if it changed. Any file changed in the workspace reads the annotations
   * again, and rows replaced under a click lose it. */
  let drawn: string | null = null;
  /** Whether those resolved are unfolded: kept as it is drawn again. */
  let unfolded = false;
  const draw = () => {
    const all = e.list();
    const replies = (id: string) => all.filter((a) => a.kind === 'reply' && (aboutOf(a.item) as { id?: string } | null)?.id === id).length;
    const comments = all.filter((a) => a.kind === 'comment' && !a.resolved).sort(byPlace);
    const done = all.filter((a) => a.kind === 'comment' && a.resolved).sort(byPlace);
    const highlights = all.filter((a) => a.kind === 'highlight').sort(byPlace);
    const now = JSON.stringify([...comments, ...highlights, ...done].map((a) => [a.item, a.resolved, a.at, a.who, a.when, a.color, replies(String(a.item.id))]));
    if (now === drawn) return;
    drawn = now;
    body.replaceChildren();
    if (!comments.length && !highlights.length && !done.length) {
      const none = document.createElement('p');
      none.className = 'muted comments-shown-none';
      none.textContent = T.none;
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
