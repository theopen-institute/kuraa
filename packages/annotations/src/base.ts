// The annotations' base, client half (docs/decisions/0290-comments-and-coding-on-one-base.md): what every type of
// annotation needs, and only the base does. Everyone's annotations in the open document, found where they are (the
// room's, and the files of people not in it); whose are shown; the editor's one plugin, which asks each type what it
// draws in the text and the margin and does with what is typed; the band under the title, where each type has its
// action and its section; one thing open at the text at a time.
//
// The types (./comments, ./coding) are each a `ClientKind`, built on this and never on each other: the shape the
// base's point `annotations.kinds` is to have once they are components of their own (0290, step 2).
import { Plugin, PluginKey, TextSelection, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { browserStorage, type ClientFeature, type FeatureClientContext, type FeatureCommand, type FeatureDocumentContext, type FeatureEditor, type FeatureEditorContext, type FeatureMenuEntry, type FeaturePanel, type FeatureShown, type FeatureShownContext, type Json, type MarginItem } from '@kuraa/feature-kit/client';
import { SUFFIX, aboutOf, findPassage, isPoint, kindOf, readPage, type About, type Item } from './format.js';
import { button, el, type ScreenBox } from './dom.js';
import { namesOf } from './people.js';
import type { RoomAnnotation } from './index.js';

/** An annotation as shown: whose, where it is in the document now (if it is about a passage that is found). */
export interface Shown {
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

/** What the open document's editor, its types and its panels share. */
export interface Store {
  ctx: FeatureEditorContext;
  view: EditorView | null;
  /** People's files, as they are (those with no device in the room are shown from them). */
  files: { person: string; text: string }[];
  /** What is typed, by composer, so drawing again keeps it. */
  drafts: Map<string, string>;
  listeners: Set<() => void>;
  /** Found passages of people's files, for one document. */
  cached: { doc: Node | null; shown: Shown[] };
  /**
   * Everyone's, as last found for one document (0136): found once for a document and a state of the room, not by every
   * reader at every transaction (each anchor's place costs a walk of the document). Let go (`stale`) when the room's
   * state, the files, or whose are shown change, and when the editor has taken a change to the text.
   */
  all: { doc: Node; whose: Whose; shown: readonly Shown[] } | null;
  /** What is drawn at the top of the document, about it as a whole (made once, kept while the document is open). */
  top: TopBand | null;
  /** Close what is open at the text, whichever type opened it: a box, a card, a menu. */
  closeOpen(): void;
  /** Draw them again soon (once for many asking at once), and what the editor's types and the margin show. */
  redrawSoon(): void;
  /** Where something a type draws fails: nothing drawn, said once (0136). */
  safely<T>(what: string, otherwise: T, fn: () => T): T;
}

// ---------------------------------------------------------------------------
// What a type of annotation is, to the base: what it does for each open document, and as a whole.

/** A type's section under the title, and its action there (begin one on the document as a whole). */
export interface TopPart {
  /** Where its section goes among the others: lower first. */
  order: number;
  /** Its action and its section, made once for the document. */
  make(): { action: HTMLElement; section: HTMLElement };
  /** Whether it has anything to show there, and whether one can be begun there now. */
  wants(doc: Node): { has: boolean; canBegin: boolean };
  /** Draw its section again where it changed, its action shown or not. */
  draw(view: EditorView, doc: Node): void;
}

/** What a type does in one open document. Only while it is on, unless said. */
export interface KindEditor {
  /** Its commands, by id: true if it did. */
  commands?: { [id: string]: (view: EditorView) => boolean };
  /** What can be done with the selected text (asked only where yours can be kept). */
  selectionActions?(): FeatureMenuEntry[];
  /** What it draws in the text. */
  decorations?(doc: Node): Decoration[];
  /** After each time the text's decorations are drawn, the band under the title with them (asked on or off). */
  drawn?(): void;
  /** Its marks in the margin. */
  margin?(view: EditorView): MarginItem[];
  /** Its part of the band under the title (asked on or off: it says what it wants). */
  top?: TopPart;
  /** Text typed: true if it took it. */
  handleTextInput?(view: EditorView, from: number, to: number, text: string): boolean;
  mousemove?(view: EditorView, e: MouseEvent): void;
  mouseleave?(): void;
  /** Close what it has open at the text. */
  close?(): void;
  /** Turned on or off for the workspace (seen when the margin is next drawn). */
  switched?(on: boolean): void;
  /** What it draws apart from the editor's decorations, drawn again where what it shows changed (each time the base redraws). */
  redrawn?(): void;
  /** The editor's view: shown, changed, gone. */
  mounted?(view: EditorView): void;
  update?(view: EditorView, prev: EditorState): void;
  unmounted?(): void;
  destroy?(): void;
}

/** A type of annotation (comments, coding): what the base asks of it. */
export interface ClientKind {
  id: string;
  /** Whether the workspace has it on. */
  on(ctx: FeatureClientContext): boolean;
  /** What it does in an open document (made on or off: it checks `on` where it acts). */
  editor(store: Store): KindEditor;
  commands?: FeatureCommand[];
  panels?: FeaturePanel[];
  documentMenu?(ctx: FeatureDocumentContext): FeatureMenuEntry[];
  /** Its switch, drawn in the list of components under Annotations. */
  setting?(ctx: FeatureClientContext): HTMLElement;
  /** As a workspace is opened: how to let go of it. */
  activate?(ctx: FeatureClientContext): (() => void) | void;
  /** A file shown as it is (0202: a PDF). */
  shown?(ctx: FeatureShownContext): FeatureShown | (() => void) | void;
  /** What the client gives it besides (0181: `devices`, `renders`). */
  uses?: ClientFeature['uses'];
  /** Its styles. */
  css: string;
}

// ---------------------------------------------------------------------------
// Everyone's annotations, found.

/** The live document's store, by path, for its panels. */
export const stores = new Map<string, Store>();
export const tell = (s: Store) => {
  for (const fn of [...s.listeners]) fn();
};

// Whose are shown: the reader's choice (0082), kept in this browser.
const WHOSE_KEY = 'kuraa:annotations-whose';
export type Whose = 'everyone' | 'mine';
export const loadWhose = (): Whose => (browserStorage().local.get(WHOSE_KEY) === 'mine' ? 'mine' : 'everyone');
export const saveWhose = (w: Whose) => browserStorage().local.set(WHOSE_KEY, w);

/** What was found is no longer so (0136): found again when next asked for; the files' passages too, where they may have changed. */
export function stale(store: Store, files = true) {
  store.all = null;
  if (files) store.cached = { doc: null, shown: [] };
}

/** Everyone's annotations in a document, as shown: the room's, and the files of people with no device in it. Not to be changed: kept (0136). */
export function collect(store: Store, doc: Node): readonly Shown[] {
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

export const key = new PluginKey('kuraa-annotations');

/** Show a passage selected, and bring it into view. */
export function select(view: EditorView, s: Shown) {
  const size = view.state.doc.content.size;
  if (s.from === null || s.to === null || s.to > size) return;
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, s.from, s.to)).scrollIntoView());
}

/** Where a passage is on screen now, for a box or card to open just below its end; null where it cannot be said. */
export function screenAt(view: EditorView, from: number | null, to: number | null): ScreenBox | null {
  if (view.isDestroyed || from === null || to === null || from > to || to > view.state.doc.content.size) return null;
  try {
    const end = view.coordsAtPos(to, -1);
    return { left: end.left, top: view.coordsAtPos(from).top, bottom: end.bottom };
  } catch {
    return null;
  }
}

/** The name the document's annotations give it: beside them, one folder up. */
export const sourceName = (ctx: FeatureClientContext & { path: string }) => `../${ctx.path.slice(ctx.path.lastIndexOf('/') + 1)}`;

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

/** An action under the title: its icon (a line drawing, paths in a 16×16 box), and its label, said in full to a screen reader and as its tooltip. */
export function topAction(icon: string, label: string, full: string, testid: string, run: () => void): HTMLElement {
  const b = button('', run, testid, 'kuraa-top-action');
  b.append(topIcon(icon), el('span', { text: label }));
  b.title = full;
  b.setAttribute('aria-label', full);
  return b;
}

/** The band under the document's title (made once), with each type's action and section. */
function topBand(store: Store, parts: TopPart[]): TopBand {
  if (store.top) return store.top;
  const made = parts.map((part) => ({ part, ...part.make() }));
  const actions = el('div', { cls: 'kuraa-top-actions', testid: 'document-actions' }, ...made.map((m) => m.action));
  const sections = [...made].sort((a, b) => a.part.order - b.part.order).map((m) => m.section);
  const element = el('div', { cls: 'kuraa-top', testid: 'document-annotations' }, actions, ...sections);
  element.contentEditable = 'false';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'On the document as a whole');
  // Their keys are their own (a button's or a chip's Enter), not the editor's.
  actions.addEventListener('keydown', (e) => e.stopPropagation());
  store.top = { element, actions, parts: made.map((m) => ({ part: m.part, action: m.action })) };
  return store.top;
}

/** Draw what is under the title again, where it changed. Whether there is anything to draw there. */
function drawTop(store: Store, parts: TopPart[], view: EditorView, doc: Node): boolean {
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
// The editor: one plugin, asking each type.

export function baseEditor(kinds: ClientKind[]) {
  return (ctx: FeatureEditorContext): FeatureEditor => {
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
    let queued = false;
    const store: Store = {
      ctx, view: null, files: [], drafts: new Map(), listeners: new Set(), cached: { doc: null, shown: [] }, all: null, top: null,
      closeOpen: () => {
        for (const k of editors) k.close?.();
      },
      redrawSoon: () => {
        const view = store.view;
        if (queued || !view) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
          redrawn();
          ctx.redraw();
        });
      },
      safely,
    };
    const editors = kinds.map((k) => k.editor(store));
    const on = kinds.map((k) => () => k.on(ctx));
    const parts = editors.flatMap((e) => (e.top ? [e.top] : []));
    /** What each type draws apart from the editor's decorations, drawn again (inline threads, say). */
    const redrawn = () => {
      for (const e of editors) e.redrawn?.();
    };
    const names = namesOf(ctx);
    // Only the live document's is its panels' (a past version's is its own).
    if (ctx.state) stores.set(ctx.path, store);
    let liveKey = '';
    const switches = () => on.map((f) => String(f())).join(' ');
    let switched = switches();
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
          editors.forEach((e, i) => {
            if (e.decorations && on[i]!()) decos.push(...safely('draw in the text', [] as Decoration[], () => e.decorations!(state.doc)));
          });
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
        handleTextInput: (view, from, to, text) => editors.some((e, i) => !!e.handleTextInput && on[i]!() && e.handleTextInput(view, from, to, text)),
        handleDOMEvents: {
          mousemove: (view, e) => {
            editors.forEach((k, i) => {
              if (k.mousemove && on[i]!()) k.mousemove(view, e);
            });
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
            if (stores.get(ctx.path) === store) stores.delete(ctx.path);
          },
        };
      },
    });
    const commands: { [id: string]: (view: EditorView) => boolean } = {};
    for (const e of editors) Object.assign(commands, e.commands ?? {});
    return {
      plugins: () => [plugin],
      // Its commands (0091): their keys are bound by the core, in the editor.
      commands,
      margin: (view: EditorView) => {
        // A type turned on or off (the margin is drawn again then): the text's highlights drawn again too.
        const now = switches();
        if (now !== switched) {
          switched = now;
          editors.forEach((e, i) => e.switched?.(on[i]!()));
          queueMicrotask(() => {
            if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true));
          });
        }
        return editors.flatMap((e, i) => (e.margin && on[i]!() ? e.margin(view) : []));
      },
      selectionActions: () => (ctx.state ? editors.flatMap((e, i) => (e.selectionActions && on[i]!() ? e.selectionActions() : [])) : []),
      destroy: () => {
        store.closeOpen();
        for (const e of editors) e.destroy?.();
        store.top = null;
        if (stores.get(ctx.path) === store) stores.delete(ctx.path);
      },
    };
  };
}

// ---------------------------------------------------------------------------
// Settings › Components, under Annotations (drawn in its row): each type on or off for the workspace.

/** A type's switch for the workspace, saved in the base's settings under its key. */
export function switchFor(ctx: FeatureClientContext, o: { key: string; name: string; about: string; on: () => boolean; said: (on: boolean) => string }): HTMLElement {
  const box = el('input', { testid: `annotations-${o.key}` }) as HTMLInputElement;
  box.type = 'checkbox';
  box.checked = o.on();
  box.disabled = !ctx.status().mayChange;
  box.setAttribute('aria-label', o.name);
  box.onchange = async () => {
    box.disabled = true;
    try {
      await ctx.saveSettings({ ...ctx.status().settings, [o.key]: box.checked });
      ctx.notify(o.said(box.checked));
    } catch (e) {
      box.checked = !box.checked;
      ctx.notify((e as Error).message, 'warn');
    } finally {
      box.disabled = !ctx.status().mayChange;
    }
  };
  return el('label', { cls: 'kuraa-switch' }, box, el('span', { cls: 'kuraa-switch-text' }, el('span', { cls: 'kuraa-switch-name', text: o.name }), el('span', { cls: 'kuraa-meta', text: o.about })));
}

export function mountSettings(kinds: ClientKind[]) {
  return (root: HTMLElement, ctx: FeatureClientContext): (() => void) => {
    injectStyle();
    const body = el('div', { cls: 'kuraa-settings' }, ...kinds.flatMap((k) => (k.setting ? [k.setting(ctx)] : [])));
    root.append(body);
    return () => body.remove();
  };
}

// ---------------------------------------------------------------------------
// Styles: the base's, then each type's (added as the half is put together), once, in the app's colours.

const kindStyles: string[] = [];
/** A type's styles, drawn after the base's. */
export function addStyles(css: string) {
  kindStyles.push(css);
}
let styled = false;
export function injectStyle() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const style = document.createElement('style');
  style.dataset.feature = 'annotations';
  style.textContent = BASE_CSS + kindStyles.join('') + TOP_CSS;
  document.head.append(style);
}

const BASE_CSS = `
.kuraa-comments { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 24px; overflow: auto; font: 13px/1.45 var(--font, system-ui); }
.kuraa-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.kuraa-quote { all: unset; cursor: pointer; color: var(--muted, #666); font-style: italic; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.kuraa-quote:hover, .kuraa-quote:focus-visible { color: inherit; text-decoration: underline; }
.kuraa-comments blockquote { margin: 0; padding-left: 8px; border-left: 3px solid var(--border, #ddd); color: var(--muted, #666); font-style: italic; }
.kuraa-meta { color: var(--muted, #666); font-size: 12px; }
.kuraa-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.kuraa-note { color: var(--muted, #666); margin: 0; }
.kuraa-view-link { display: block; border: 0; background: none; padding: 6px 10px 0; color: var(--accent, #2e6b5a); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.kuraa-view-link:hover { text-decoration: underline; }
.kuraa-actions { display: flex; gap: 6px; }
.kuraa-composer { display: flex; flex-direction: column; gap: 6px; }
.kuraa-composer textarea { min-height: 64px; resize: vertical; font: inherit; padding: 6px; border: 1px solid var(--border, #ddd); border-radius: 4px; background: var(--bg, #fff); color: inherit; }
.kuraa-recent { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border: 1px solid var(--border, #ddd); border-radius: 6px; }
.kuraa-recent:hover, .kuraa-recent:focus-visible { border-color: var(--accent, #c08a00); }
.kuraa-now { background: var(--selected, color-mix(in srgb, var(--accent, #c08a00) 22%, transparent)); }
.kuraa-codebox { position: fixed; z-index: 50; min-width: 240px; max-width: 360px; padding: 4px; background: var(--bg, #fff); color: var(--text, inherit); border: 1px solid var(--border, #ddd); border-radius: 8px; box-shadow: 0 6px 24px rgb(0 0 0 / 16%); font: 13px/1.4 var(--font, system-ui); }
.kuraa-switch { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; align-items: start; cursor: pointer; }
.kuraa-switch > input { margin: 3px 0 0; }
.kuraa-switch-text { display: grid; gap: 1px; min-width: 0; }
.kuraa-error { color: var(--danger, #b42318); }
.kuraa-settings { display: flex; flex-direction: column; gap: 6px; }
.kuraa-check { display: flex; gap: 6px; align-items: center; }
`;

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
