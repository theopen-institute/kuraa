// Annotations on a file shown as it is (docs/decisions/0202-highlights-and-comments-on-pdfs.md): a PDF's passages
// highlighted and commented on, as a document's are, in each person's own file beside it
// (`paper.pdf.annotations/@<identity ID>.jsonld`), W3C Web Annotations whose target names the passage by a page
// (a FragmentSelector, RFC 3778's `page=3`), its quote with what is around it, and its place in the PDF's text.
//
// The file has no room: what is shown is read from everyone's files (the core's companions), and what you do is
// written to yours through the host half's `shown` route, one change at a time. Its view (FilePlaces) says what is
// selected and draws the marks; this draws the rest: a bar by the selection (Highlight, Comment), and a card at a
// mark with its thread (the comment and its replies, as an inline comment's), or a highlight's maker, and Remove.
import type { FeatureShownContext, FileSelection, Json, PassageMark } from '@kuraa/feature-kit/client';
import { SUFFIX, aboutOf, creatorColourOf, findPassage, kindOf, readPage, selectorsFor, textOf, type Item } from './format.js';
import { composer, openCard, type Card } from './commentbox.js';
import { threadView, type Message, type Thread, type ThreadView } from './inline.js';

/** What it shares with the rest of the client half (client.ts), given it, so neither imports the other. */
export interface ShownHelpers {
  /** A new annotation of yours: a comment or reply (with its text), or a highlight (none). */
  newItem(ctx: FeatureShownContext, me: string, motivation: 'commenting' | 'replying' | 'highlighting', value: string, target: Json): Item;
  /** Who made an annotation, in words, and a quiet note where it names another (0136). */
  whoMade(ctx: FeatureShownContext, a: { item: Item; person: string | null }): { name: string; title: string | undefined };
  /** When, as shown. */
  when(iso: string): string;
  /** The half's styles, once. */
  injectStyle(): void;
  /** Whether the workspace comments. */
  commenting(ctx: FeatureShownContext): boolean;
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
  noIdentity: 'You have no identity in this workspace yet, so nothing of yours can be kept',
  failed: (why: string) => `Not kept: ${why}`,
  you: 'You',
  thread: 'A comment on the PDF',
  highlightCard: 'A highlight on the PDF',
};

const COLOUR = /^#[0-9a-f]{6}$/i;
/** A highlight with no colour of its maker's kept. */
const DEFAULT_COLOUR = '#e0b000';
/** The layer its marks are drawn in: the feature's id. */
const LAYER = 'annotations';

interface Held {
  person: string;
  item: Item;
}

export function shownFile(ctx: FeatureShownContext, h: ShownHelpers): () => void {
  if (!h.commenting(ctx)) return () => undefined;
  h.injectStyle();
  const places = ctx.places;
  const me = () => ctx.status().me;
  let held: Held[] = [];
  let stopped = false;
  let bar: HTMLElement | null = null;
  let card: { card: Card; id: string; view?: ThreadView } | null = null;
  const drafts = new Map<string, string>();

  const passageOf = (item: Item): { from: number; to: number } | null => {
    const about = aboutOf(item);
    return about?.kind === 'passage' ? findPassage(places.text, about) : null;
  };
  // Yours in your colour as it is now; others' in the colour their annotation kept (0129).
  const colourOf = (a: Held) => (a.person === me() && COLOUR.test(ctx.person().color) ? ctx.person().color : creatorColourOf(a.item)) ?? DEFAULT_COLOUR;
  const whoOf = (a: Held) => (a.person === me() ? { name: T.you, title: undefined } : h.whoMade(ctx, a));

  function draw() {
    const marks: PassageMark[] = [];
    for (const a of held) {
      const kind = kindOf(a.item);
      if (kind !== 'highlight' && kind !== 'comment') continue;
      const at = passageOf(a.item);
      if (!at) continue;
      const who = whoOf(a).name;
      marks.push({ id: String(a.item.id), from: at.from, to: at.to, color: colourOf(a), kind: kind === 'comment' ? 'comment' : 'highlight', title: kind === 'comment' ? `${who}: ${textOf(a.item)}` : T.highlighted(who, '') });
    }
    places.mark(LAYER, marks);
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
      ctx.notify(T.noIdentity, 'warn');
      return false;
    }
    try {
      const r = (await ctx.request('POST', 'shown', { path: ctx.path, ...body } as unknown as Json)) as unknown as { items: Item[] };
      if (stopped) return true;
      held = [...held.filter((a) => a.person !== mine), ...r.items.map((item) => ({ person: mine, item }))];
      draw();
      card?.view?.update();
      return true;
    } catch (e) {
      ctx.notify(T.failed(ctx.explain(e).text), 'warn');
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

  function hideBar() {
    bar?.remove();
    bar = null;
  }

  /** A bar above the selection: Highlight, Comment. */
  function showBar(s: FileSelection | null) {
    hideBar();
    if (!s || !passage(s) || card) return;
    const at = ctx.layer.getBoundingClientRect();
    const b = document.createElement('div');
    b.className = 'kuraa-shown-bar';
    b.dataset.testid = 'pdf-selection-bar';
    b.setAttribute('role', 'toolbar');
    const action = (label: string, testid: string, run: () => void) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.testid = testid;
      // Not taking the selection away as it is pressed.
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', run);
      b.append(button);
    };
    action(T.highlight, 'pdf-highlight', () => void highlight(s));
    action(T.comment, 'pdf-comment', () => beginComment(s));
    b.style.left = `${Math.max(4, s.rect.left - at.left)}px`;
    b.style.top = `${Math.max(4, s.rect.top - at.top - 34)}px`;
    ctx.layer.append(b);
    bar = b;
  }

  async function highlight(s: FileSelection) {
    const p = passage(s);
    const mine = me();
    hideBar();
    if (!p) return;
    if (!mine) return void ctx.notify(T.noIdentity, 'warn');
    places.clearSelection();
    await change({ put: h.newItem(ctx, mine, 'highlighting', '', targetOf(p.from, p.to)) });
  }

  /** A card below the passage, to write a comment on it. */
  function beginComment(s: FileSelection) {
    const p = passage(s);
    const mine = me();
    hideBar();
    if (!p) return;
    if (!mine) return void ctx.notify(T.noIdentity, 'warn');
    closeCard();
    const rect = s.rect;
    const c = openCard({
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
    return { quote: null, messages: [root, ...replies].map(message), canWrite: !!me() };
  }

  /** A mark clicked: its thread (a comment), or who highlighted it and Remove (yours). */
  function openMark(id: string, rect: DOMRect) {
    hideBar();
    closeCard();
    const a = held.find((x) => String(x.item.id) === id);
    if (!a) return;
    if (kindOf(a.item) === 'highlight') {
      const c = openCard({
        testid: 'pdf-highlight-card',
        label: T.highlightCard,
        at: () => box(rect),
        holding: () => false,
        draw: (el) => {
          const line = document.createElement('p');
          line.className = 'kuraa-shown-said';
          line.textContent = T.highlighted(whoOf(a).name, h.when(String(a.item.created ?? '')));
          el.append(line);
          if (a.person === me()) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'kuraa-card-link';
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
      hover: () => undefined,
      leave: () => closeCard(),
    });
    const c = openCard({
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
      },
    });
    card = { card: c, id, view };
  }

  const stops = [
    places.onSelection((s) => showBar(s)),
    places.onMarkClick((layer, id, rect) => {
      if (layer === LAYER) openMark(id, rect);
    }),
    // Others' annotations come by git: read again when the host says files changed.
    ...(ctx.onFilesChange ? [ctx.onFilesChange(() => void load())] : []),
  ];
  void load();
  return () => {
    stopped = true;
    for (const s of stops) s();
    hideBar();
    closeCard();
    places.mark(LAYER, []);
  };
}

/** Its styles: the bar by the selection (the card is the inline comments' own). */
export const SHOWN_CSS = `
.kuraa-shown-bar { position: absolute; display: flex; gap: 2px; padding: 3px; border: 1px solid var(--border, #ddd); border-radius: 8px; background: var(--surface, #fff); box-shadow: 0 2px 8px rgb(0 0 0 / 0.15); font: 12px var(--font, system-ui); z-index: 1; }
.kuraa-shown-bar button { border: 0; background: none; padding: 3px 8px; border-radius: 5px; cursor: pointer; color: inherit; font: inherit; }
.kuraa-shown-bar button:hover, .kuraa-shown-bar button:focus-visible { background: var(--accent-soft, #f3e7c4); }
.kuraa-shown-said { margin: 0 0 6px; font-size: 12px; color: var(--muted, #666); }
`;
