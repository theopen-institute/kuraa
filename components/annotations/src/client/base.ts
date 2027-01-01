// The annotations' base, client half (docs/decisions/0299-comments-and-coding-on-one-base.md): what every type of
// annotation needs, and only the base does. Everyone's annotations in the open document, found where they are (the
// room's, and the files of people not in it); whose are shown; the editor's one plugin, which asks each type in use
// what it draws in the text and the margin and does with what is typed; the band under the title, where each type has
// its section, and the row above it, where each has its action (0530: beside Add icon and Add cover, the editor's
// `editor.overTitle`; in the band where the document has no such row); one thing open at the text at a time.
//
// The types are components of their own (comments, coding), each contributing to the base's point `annotations.kinds`
// (../kinds): given each open document's Store, they draw in it. Which are in use is the core's to say; as that
// changes, an open document's types are made again.
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { browserStorage, type Json } from '@kuraa-writer/page-kit';
import type { EditorParts, MarginRoom, OverTitleDocument, ShownParts } from '@kuraa-writer/editor/contract';
import { SUFFIX, aboutOf, findPassage, isPoint, kindOf, readPage, resolvedIn, type About } from '../format.js';
import { KINDS, type AnnotatedDocument, type AnnotatedFile, type KindEditor, type RoomAnnotation, type Shown, type Store, type TopPart, type Whose } from '../kinds.js';
import { el } from '../kit/dom.js';
import { namesOf } from '../kit/people.js';

/** The base's own, for one open document, besides what it gives the types. */
interface Base extends Store {
  /** People's files, as they are (those with no device in the room are shown from them). */
  files: { person: string; text: string }[];
  /** Found passages of people's files, for one document. */
  cached: { doc: Node | null; shown: Shown[] };
  /**
   * Everyone's, as last found for one document (0136): found once for a document and a state of the room, not by every
   * reader at every transaction (each anchor's place costs a walk of the document). Let go (`stale`) when the room's
   * state, the files, or whose are shown change, and when the editor has taken a change to the text.
   */
  all: { doc: Node; whose: Whose; shown: readonly Shown[] } | null;
  /** What is drawn at the top of the document, about it as a whole (made once while the same types are in use). */
  top: TopBand | null;
  /** The row above the title (0530), while the editor draws one for this document: each type's action offered there. */
  row: OverTitleDocument | null;
  /** What was last offered there (the types', by their component), so it is offered again only as that changes; null, nothing yet. */
  rowShown: string | null;
  /** Said under the title (0680): what the document has that no type in use shows, as last said. */
  unshown: { text: string; element: HTMLElement } | null;
}

// ---------------------------------------------------------------------------
// What no type in use shows (0680): the core's own types, by what their annotations are for (W3C's motivations, as
// `kindOf` reads them). One switched off for the workspace (Comments, Coding), what it would show is still in each
// person's file beside the document: said under the title, so that it is not there unseen, with the way to its page in
// Settings (which says who may switch it).
const OWN_TYPES: { kind: ReturnType<typeof kindOf>; component: string; label: string; one: string; many: string }[] = [
  { kind: 'comment', component: 'comments', label: 'Comments', one: 'comment', many: 'comments' },
  { kind: 'coding', component: 'coding', label: 'Coding', one: 'coding', many: 'codings' },
];

/** What the document has that no type in use shows, said; null where there is nothing so. */
function unshown(store: Base, doc: Node, inUse: ReadonlySet<string>): HTMLElement | null {
  const off = OWN_TYPES.filter((t) => !inUse.has(t.component));
  if (!off.length) return null;
  const shown = collect(store, doc);
  const lines = off.flatMap((t) => {
    const n = shown.filter((s) => s.kind === t.kind && !s.resolved).length;
    return n ? [{ t, n, text: `${n} ${n === 1 ? t.one : t.many} not shown. ${t.label} is off in this workspace.` }] : [];
  });
  const text = lines.map((l) => l.text).join(' ');
  if (!text) return (store.unshown = null);
  if (store.unshown?.text === text) return store.unshown.element;
  const element = el('div', { cls: 'annotations-unshown', testid: 'annotations-unshown' }, ...lines.map(({ t, text }) => {
    const open = el('button', { cls: 'annotations-unshown-open', text: `${t.label} settings…`, testid: `annotations-unshown-open:${t.component}` });
    open.type = 'button';
    open.onclick = () => store.ctx.window.openSettings({ section: 'components', kind: 'features', id: t.component });
    return el('p', { testid: `annotations-unshown:${t.component}` }, el('span', { text }), ' ', open);
  }));
  element.contentEditable = 'false';
  store.unshown = { text, element };
  return element;
}

// Whose are shown: the reader's choice (0082), kept in this browser.
const WHOSE_KEY = 'kuraa:annotations-whose';
const loadWhose = (): Whose => (browserStorage().local.get(WHOSE_KEY) === 'mine' ? 'mine' : 'everyone');
const saveWhose = (w: Whose) => browserStorage().local.set(WHOSE_KEY, w);
/** Every open document's, to be told when whose are shown changes. */
const open = new Set<Base>();
/** Each open document's, by its editor's view: the row above its title (0530) is given by the view. */
const byView = new WeakMap<EditorView, Base>();

/** Everyone's annotations in a document, as shown: the room's, and the files of people with no device in it. Not to be changed: kept (0136). */
function collect(store: Base, doc: Node): readonly Shown[] {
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
        out.push({ id, person, mine, item: e.item, kind: kindOf(e.item), about, from: found ? from : null, to: found ? to : null, lost: about?.kind === 'passage' && !found, resolved: false });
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
          shown.push({ id: String(item.id), person: f.person, mine: state?.me === f.person, item, kind: kindOf(item), about, from, to: at ? (point ? from : map.toDoc(at.to, -1)) : null, lost: about?.kind === 'passage' && !at, resolved: false });
        }
      }
    }
    store.cached = { doc, shown };
  }
  const all = [...out, ...store.cached.shown.filter((s) => !live.has(s.person))];
  const resolved = resolvedIn(all.map((s) => s.item));
  for (const s of all) s.resolved = resolved.has(s.id);
  const shown = whose === 'mine' ? all.filter((s) => s.mine) : all;
  store.all = { doc, whose, shown };
  return shown;
}

/** What was found is no longer so (0136): found again when next asked for; the files' passages too, where they may have changed. */
function stale(store: Base, files = true) {
  store.all = null;
  if (files) store.cached = { doc: null, shown: [] };
}

const tell = (s: Store) => {
  for (const fn of [...s.listeners]) fn();
};

const key = new PluginKey('kuraa-annotations');

// ---------------------------------------------------------------------------
// The band under the title (0082, revision): each type's section, in their order; and each type's action, shown while
// the title is pointed at, in the row above the title where the editor draws one (0530), else in the band.

interface TopBand {
  element: HTMLElement;
  actions: HTMLElement;
  parts: { part: TopPart; action: HTMLElement }[];
}

/** The band under the document's title (made once for the types in use), with each type's action and section. */
function topBand(store: Base, parts: TopPart[]): TopBand {
  if (store.top) return store.top;
  const made = parts.map((part) => ({ part, ...part.make() }));
  const actions = el('div', { cls: 'annotations-top-actions', testid: 'document-actions' }, ...made.map((m) => m.action));
  const sections = [...made].sort((a, b) => a.part.order - b.part.order).map((m) => m.section);
  const element = el('div', { cls: 'annotations-top', testid: 'document-annotations' }, actions, ...sections);
  element.contentEditable = 'false';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'On the document as a whole');
  // Their keys are their own (a button's Enter), not the editor's.
  actions.addEventListener('keydown', (e) => e.stopPropagation());
  store.top = { element, actions, parts: made.map((m) => ({ part: m.part, action: m.action })) };
  return store.top;
}

/** Draw what is under the title again, where it changed. Whether there is anything to draw there. */
function drawTop(store: Base, parts: TopPart[], wants: { has: boolean; canBegin: boolean }[], view: EditorView, doc: Node): boolean {
  // The actions in the row above the title, where there is one: then nothing is drawn here until there is something.
  const offered = !!store.row;
  if (!wants.some((w) => w.has || (w.canBegin && !offered))) return false;
  const band = topBand(store, parts);
  band.actions.hidden = offered || !wants.some((w) => w.canBegin);
  // Nothing on it yet: only the actions, drawn over the space under the title, taking none of their own.
  band.element.classList.toggle('annotations-top-empty', !wants.some((w) => w.has));
  parts.forEach((p, i) => {
    band.parts[i]!.action.hidden = !wants[i]!.canBegin;
    p.draw(view, doc);
  });
  return true;
}

/**
 * Each type's action in the row above the title (0530), where the editor draws one: those that can be begun now, in
 * their order, each as it says itself (its label; in full, its tooltip), done as it is. Offered where the document may
 * not be changed too: what it makes is the person's own, in their file, not the document's.
 */
function offerTop(store: Base, parts: TopPart[], from: string[], wants: { canBegin: boolean }[]): void {
  const row = store.row;
  if (!row) return;
  const band = parts.length ? topBand(store, parts) : null;
  const begun = band ? band.parts.flatMap((p, i) => (wants[i]?.canBegin ? [{ id: from[i]!, action: p.action }] : [])) : [];
  const shown = begun.map((b) => b.id).join();
  if (shown === store.rowShown) return;
  store.rowShown = shown;
  row.offers(begun.map(({ id, action }) => ({ id, label: action.textContent ?? '', title: action.title || undefined, changes: false, run: () => action.click() })));
}

/**
 * The row above an open document's title (0530; the editor's `editor.overTitle`, a part drawing nothing in the band
 * over it): its types' actions offered there, by the base of the document its view shows, found again as the
 * document is drawn anew. Returns how to stop.
 */
export function overTitle(doc: OverTitleDocument): () => void {
  let at: Base | null = null;
  const leave = () => {
    if (at?.row === doc) {
      at.row = null;
      at.rowShown = null;
      doc.offers([]);
      // Its actions back in the band.
      at.redrawNow();
    }
    at = null;
  };
  const find = () => {
    const view = doc.view();
    const s = view && !view.isDestroyed ? (byView.get(view) ?? null) : null;
    if (s === at) return;
    leave();
    if (!s) return;
    at = s;
    s.row = doc;
    s.rowShown = null;
    s.redrawNow();
  };
  find();
  const off = doc.onDocument(find);
  return () => {
    off();
    leave();
  };
}

// ---------------------------------------------------------------------------
// The editor: one plugin, asking each type in use.

export function editor(ctx: AnnotatedDocument): EditorParts {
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
  /** The types in use, each with what it does in this document: made again as that changes. */
  let editors: KindEditor[] = [];
  let parts: TopPart[] = [];
  /** Each part's component (comments, coding): its offer's id in the row above the title. */
  let partsFrom: string[] = [];
  /** The types in use, by their component (0680: what none of them shows, said). */
  let inUse: ReadonlySet<string> = new Set();
  let queued = false;
  const store: Base = {
    ctx, view: null, files: [], drafts: new Map(), listeners: new Set(), cached: { doc: null, shown: [] }, all: null, top: null, row: null, rowShown: null, unshown: null,
    collect: (doc) => collect(store, doc),
    tell: () => tell(store),
    stale: (files) => stale(store, files),
    whose: () => (ctx.state ? loadWhose() : 'everyone'),
    setWhose: (w) => {
      saveWhose(w);
      for (const s of open) {
        stale(s);
        tell(s);
      }
    },
    beside: (passage) => {
      const view = store.view;
      return view && !view.isDestroyed ? editors.flatMap((e) => safely('show what else is on a passage', null, () => e.beside?.(view, passage) ?? null) ?? []) : [];
    },
    closeOpen: () => {
      for (const k of editors) k.close?.();
    },
    redrawNow: () => {
      const view = store.view;
      if (view && !view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
    },
    redrawSoon: () => {
      const view = store.view;
      if (queued || !view) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
        for (const e of editors) e.redrawn?.();
        ctx.redraw();
      });
    },
    safely,
  };
  /** Each type in use, as the core says (in the order components are listed): what it does here, made afresh. */
  const make = () => {
    for (const e of editors) {
      if (store.view) e.unmounted?.();
      e.close?.();
      e.destroy?.();
    }
    store.top = null;
    store.rowShown = null;
    const made = ctx.contributions(KINDS).flatMap((c) => {
      const e = safely(`start ${c.from}`, undefined, () => c.value.editor(store));
      return e ? [{ from: c.from, editor: e }] : [];
    });
    editors = made.map((m) => m.editor);
    inUse = new Set(made.map((m) => m.from));
    parts = made.flatMap((m) => (m.editor.top ? [m.editor.top] : []));
    partsFrom = made.flatMap((m) => (m.editor.top ? [m.from] : []));
    if (store.view) for (const e of editors) e.mounted?.(store.view);
  };
  make();
  // A type turned on or off (or hidden by this person): made again, and everything drawn again.
  const stopKinds = ctx.onContributions(() => {
    make();
    stale(store);
    tell(store);
    ctx.redraw();
  });
  const names = namesOf(ctx);
  let liveKey = '';
  const load = async () => {
    store.files = await ctx.companions(SUFFIX).catch(() => []);
    stale(store);
    tell(store);
  };
  const plugin = new Plugin({
    key,
    props: {
      decorations: (state) => {
        const decos: Decoration[] = [];
        for (const e of editors) if (e.decorations) decos.push(...safely('draw in the text', [] as Decoration[], () => e.decorations!(state.doc)));
        // On the document as a whole: each type's section under its title. The title is the header, its first block,
        // where it has one (drawn as its title), else drawn before the text (no header yet, or none).
        // Their actions in the row above the title, where the editor draws one (0530).
        const wants = store.view ? safely('say what is on the document', [], () => parts.map((p) => p.wants(state.doc))) : [];
        if (store.view) safely('offer what begins one on the document', undefined, () => offerTop(store, parts, partsFrom, wants));
        /** After the header block its format draws as its title (0428 §2: its type's `header.block`), first in it. */
        const titleEnd = () => {
          const first = state.doc.firstChild;
          return first && ctx.type.header?.block?.is(first) ? first.nodeSize : 0;
        };
        if (store.view && parts.length && wants.length === parts.length) {
          const view = store.view;
          if (safely('draw what is on the document', false, () => drawTop(store, parts, wants, view, state.doc))) {
            const at = titleEnd();
            decos.push(Decoration.widget(at, () => store.top!.element, { side: at ? -1 : 1, key: 'document-top', ignoreSelection: true, stopEvent: () => true }));
          }
        }
        // What no type in use shows (0680), after the band.
        const note = store.view ? safely('say what is not shown', null, () => unshown(store, state.doc, inUse)) : null;
        const at = note ? safely('say what is not shown', null, titleEnd) : null;
        if (note && at !== null) decos.push(Decoration.widget(at, () => note, { side: at ? -1 : 1, key: `unshown:${store.unshown!.text}`, ignoreSelection: true, stopEvent: () => true }));
        for (const e of editors) e.drawn?.();
        return DecorationSet.create(state.doc, decos);
      },
      handleTextInput: (view, from, to, text) => editors.some((e) => !!e.handleTextInput && e.handleTextInput(view, from, to, text)),
      handleDOMEvents: {
        mousemove: (view, e) => {
          for (const k of editors) k.mousemove?.(view, e);
          return false;
        },
        mouseleave: () => {
          for (const k of editors) k.mouseleave?.();
          return false;
        },
      },
    },
    view: (view) => {
      store.view = view;
      open.add(store);
      byView.set(view, store);
      const redraw = () => store.redrawSoon();
      store.listeners.add(redraw);
      for (const e of editors) e.mounted?.(view);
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
          for (const e of editors) e.update?.(view, prev);
        },
        destroy: () => {
          off?.();
          for (const e of editors) e.unmounted?.();
          store.closeOpen();
          store.listeners.delete(redraw);
          names.listeners.delete(named);
          open.delete(store);
          byView.delete(view);
          // Its actions no longer offered above the title: a document drawn anew offers its own.
          store.row?.offers([]);
          store.row = null;
        },
      };
    },
  });
  return {
    plugins: () => [plugin],
    margin: (view: EditorView, room?: MarginRoom) => editors.flatMap((e) => (e.margin ? e.margin(view, room) : [])),
    destroy: () => {
      stopKinds();
      // Told that their editor goes before what they have open is closed, as where the editor goes first (above).
      if (store.view) for (const e of editors) e.unmounted?.();
      store.closeOpen();
      for (const e of editors) e.destroy?.();
      editors = [];
      store.top = null;
      store.row?.offers([]);
      store.row = null;
      open.delete(store);
    },
  };
}

/**
 * A file shown as it is (0202: a PDF): each type in use that shows annotations there, with the base's context. Not one
 * edited as it is shown (0693: an Office document): its text moves under what an annotation would keep of it.
 */
export function shown(ctx: AnnotatedFile): ShownParts {
  if (ctx.places.live) return {};
  // Each type by its component: one switched on after the file is open is started then, one gone stopped, and the others
  // left as they are, a comment being written in them too.
  const started = new Map<string, ShownParts>();
  const read = () => {
    const inUse = ctx.contributions(KINDS);
    for (const [from, s] of [...started]) {
      if (inUse.some((c) => c.from === from)) continue;
      started.delete(from);
      s.stop?.();
    }
    for (const { from, value } of inUse) {
      if (started.has(from)) continue;
      const s = value.shown?.(ctx);
      started.set(from, typeof s === 'function' ? { stop: s } : (s ?? {}));
    }
  };
  read();
  const stopKinds = ctx.onContributions(read);
  return {
    selectionActions: (selection) => [...started.values()].flatMap((s) => s.selectionActions?.(selection) ?? []),
    stop: () => {
      stopKinds();
      for (const s of started.values()) s.stop?.();
    },
  };
}
