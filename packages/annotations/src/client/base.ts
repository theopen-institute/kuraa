// The annotations' base, client half (docs/decisions/0299-comments-and-coding-on-one-base.md): what every type of
// annotation needs, and only the base does. Everyone's annotations in the open document, found where they are (the
// room's, and the files of people not in it); whose are shown; the editor's one plugin, which asks each type in use
// what it draws in the text and the margin and does with what is typed; the band under the title, where each type has
// its action and its section; one thing open at the text at a time.
//
// The types are components of their own (comments, coding), each contributing to the base's point `annotations.kinds`
// (../kinds): given each open document's Store, they draw in it. Which are in use is the core's to say; as that
// changes, an open document's types are made again.
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { browserStorage, type FeatureEditor, type FeatureEditorContext, type FeatureShown, type FeatureShownContext, type Json } from '@kuraa/feature-kit/client';
import { SUFFIX, aboutOf, findPassage, isPoint, kindOf, readPage, type About } from '../format.js';
import { KINDS, type KindEditor, type RoomAnnotation, type Shown, type Store, type TopPart, type Whose } from '../kinds.js';
import { el } from '../kit/dom.js';
import { namesOf } from '../kit/people.js';
import { KIT_CSS, useStyle } from '../kit/style.js';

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
}

// Whose are shown: the reader's choice (0082), kept in this browser.
const WHOSE_KEY = 'kuraa:annotations-whose';
const loadWhose = (): Whose => (browserStorage().local.get(WHOSE_KEY) === 'mine' ? 'mine' : 'everyone');
const saveWhose = (w: Whose) => browserStorage().local.set(WHOSE_KEY, w);
/** Every open document's, to be told when whose are shown changes. */
const open = new Set<Base>();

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
// The band under the title (0082, revision): each type's action, shown while the title is pointed at, then each type's
// section, in their order.

/** The header block a document's format draws as its title (the Pandoc format's front matter), first in the document. */
const HEADER_NODE = 'front_matter';

interface TopBand {
  element: HTMLElement;
  actions: HTMLElement;
  parts: { part: TopPart; action: HTMLElement }[];
}

/** The band under the document's title (made once for the types in use), with each type's action and section. */
function topBand(store: Base, parts: TopPart[]): TopBand {
  if (store.top) return store.top;
  const made = parts.map((part) => ({ part, ...part.make() }));
  const actions = el('div', { cls: 'kuraa-top-actions', testid: 'document-actions' }, ...made.map((m) => m.action));
  const sections = [...made].sort((a, b) => a.part.order - b.part.order).map((m) => m.section);
  const element = el('div', { cls: 'kuraa-top', testid: 'document-annotations' }, actions, ...sections);
  element.contentEditable = 'false';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'On the document as a whole');
  // Their keys are their own (a button's Enter), not the editor's.
  actions.addEventListener('keydown', (e) => e.stopPropagation());
  store.top = { element, actions, parts: made.map((m) => ({ part: m.part, action: m.action })) };
  return store.top;
}

/** Draw what is under the title again, where it changed. Whether there is anything to draw there. */
function drawTop(store: Base, parts: TopPart[], view: EditorView, doc: Node): boolean {
  const wants = parts.map((p) => p.wants(doc));
  if (!wants.some((w) => w.has || w.canBegin)) return false;
  const band = topBand(store, parts);
  band.actions.hidden = !wants.some((w) => w.canBegin);
  // Nothing on it yet: only the actions, drawn over the space under the title, taking none of their own.
  band.element.classList.toggle('kuraa-top-empty', !wants.some((w) => w.has));
  parts.forEach((p, i) => {
    band.parts[i]!.action.hidden = !wants[i]!.canBegin;
    p.draw(view, doc);
  });
  return true;
}

// ---------------------------------------------------------------------------
// The editor: one plugin, asking each type in use.

export function editor(ctx: FeatureEditorContext): FeatureEditor {
  injectStyle();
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
  let queued = false;
  const store: Base = {
    ctx, view: null, files: [], drafts: new Map(), listeners: new Set(), cached: { doc: null, shown: [] }, all: null, top: null,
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
      e.close?.();
      if (store.view) e.unmounted?.();
      e.destroy?.();
    }
    store.top = null;
    editors = ctx.contributions(KINDS).flatMap((c) => {
      const made = safely(`start ${c.from}`, undefined, () => c.value.editor(store));
      return made ? [made] : [];
    });
    parts = editors.flatMap((e) => (e.top ? [e.top] : []));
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
        if (store.view && parts.length) {
          const view = store.view;
          if (safely('draw what is on the document', false, () => drawTop(store, parts, view, state.doc))) {
            const first = state.doc.firstChild;
            const at = first?.type.name === HEADER_NODE ? first.nodeSize : 0;
            decos.push(Decoration.widget(at, () => store.top!.element, { side: at ? -1 : 1, key: 'document-top', ignoreSelection: true, stopEvent: () => true }));
          }
        }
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
        },
      };
    },
  });
  return {
    plugins: () => [plugin],
    margin: (view: EditorView) => editors.flatMap((e) => (e.margin ? e.margin(view) : [])),
    destroy: () => {
      stopKinds();
      store.closeOpen();
      for (const e of editors) e.destroy?.();
      editors = [];
      store.top = null;
      open.delete(store);
    },
  };
}

/** A file shown as it is (0202: a PDF): each type in use that shows annotations there, with the base's context. */
export function shown(ctx: FeatureShownContext): FeatureShown {
  const all = ctx.contributions(KINDS).flatMap((c): FeatureShown[] => {
    const s = c.value.shown?.(ctx);
    return typeof s === 'function' ? [{ stop: s }] : s ? [s] : [];
  });
  return {
    selectionActions: (selection) => all.flatMap((s) => s.selectionActions?.(selection) ?? []),
    stop: () => {
      for (const s of all) s.stop?.();
    },
  };
}

/** Its styles, once: what the types share, and the band under the title. */
export function injectStyle() {
  useStyle('annotations', KIT_CSS);
  useStyle('annotations-top', TOP_CSS);
}

/**
 * On the document as a whole, under its title: set apart from the text, as an inline comment's thread is. What begins
 * one is drawn in the space between the title and what is under it, taking none of its own, shown while the title (or
 * it) is pointed at or has the focus; always where nothing points (a touch screen), faintly. Each type's section is its own.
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
`;
