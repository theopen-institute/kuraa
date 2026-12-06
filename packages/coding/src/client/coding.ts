// Coding (docs/decisions/0082-annotations.md, "Coding by #"), a type of annotation on the base
// (docs/decisions/0299-comments-and-coding-on-one-base.md), where the workspace codes: # typed over a selection, or at
// the caret, opens a box to name a code (./codebox): those there are suggested, and Enter applies the one named, or
// makes it (Code beside a selection, and ⌥⌘U, open it too). Each coding is a tag in the right margin with its code's
// name; its passage is highlighted only while it, or the passage, is pointed at; a tag opens what can be done (remove
// yours, find every passage with the code). Codes on the document as a whole are chips under its title. The Codes panel
// (the codebook as a tree, with counts: add, rename, define, colour, nest, merge, delete); the Retrieve panel (every
// passage coded with a code, and those under it, across the workspace).
import { TextSelection } from 'prosemirror-state';
import { Decoration, type EditorView } from 'prosemirror-view';
import type { Node, ResolvedPos } from 'prosemirror-model';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES, type Json, type PageContext, type SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS, type EditorParts, type MarginItem } from '@kuraa-writer/editor/contract';
import { KINDS, authorIn, button, codeOf, creator, el, namesOf, topAction, useStyle, viewLink, whoMade, type ClientKind, type Item, type KindEditor, type PeopleContext, type Shown, type Store } from '@kuraa-writer/annotations/contract';
import { CODEBOOK, codeTree, resolveCode, type Code, type Codebook } from '../codebook.js';
import { openCodeBox, openMenu, type Suggestion } from './codebox.js';
import { CHANGE_CODEBOOK, CODEBOOK_NOW, COUNTS, RETRIEVE, type CodebookChange } from '../routes.js';

const CODE_KEYS = 'Mod-Alt-u';

/** What coding keeps of the open document, beside the base's (`base`). */
interface Doc {
  base: Store;
  /** What is being coded while the code box is open (a passage, or a point: both ends one place): shown in the text meanwhile. */
  coding: { from: Json; to: Json } | null;
  /** The code box open for the document as a whole. */
  codingDocument: boolean;
  /** How to close the code box, while it is open. */
  closeBox: (() => void) | null;
  /** How to close the menu a tag in the margin last opened (closed already, it does nothing). */
  closeMenu: (() => void) | null;
  /** Typing as text what the code box was given (`#`, `# `): # then is typed, not taken for a code. */
  typing: boolean;
  /** The codings pointed at: by their tag in the margin, or by their passage in the text (their groups' keys). */
  hoverTag: string | null;
  hoverText: Set<string>;
  /** Its section under the title: the document's codes as a whole (made with the band), and what it showed as last drawn. */
  section: HTMLElement | null;
  codesShown: string;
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

/** This component's own context, for the workspace open: the codebook's routes, its surfaces. */
let ownCtx: PageContext | null = null;
/** Its surfaces: the codebook, and every passage coded with a code. */
const CODES_SURFACE = 'coding.codes';
const RETRIEVE_SURFACE = 'coding.retrieve';
/** What the codebook is read and changed through: a page's context (its own, or the base's for a document). */
type CodebookContext = Pick<PageContext, 'route' | 'onMessage' | 'notify'>;
/** Its own context; the one given where it has none yet (a page with no workspace activated, as in a test). */
const own = (fallback: CodebookContext): CodebookContext => ownCtx ?? fallback;
/** Each open editor's, by its view: for the commands. */
const byView = new WeakMap<EditorView, Doc>();

/** The codebook for a feature context (its workspace), loaded once and kept up to date. */
export function codesOf(given: CodebookContext): Codes {
  const ctx = own(given);
  let c = codebooks.get(ctx.route);
  if (c) return c;
  const codes: Codes = {
    book: { scheme: '', label: 'Codebook', codes: [] },
    path: CODEBOOK,
    loaded: false,
    listeners: new Set(),
    async reload() {
      try {
        const r = await ctx.route(CODEBOOK_NOW);
        codes.book = r.book;
        codes.path = r.path;
      } catch { /* off, or the host cannot say: as it was */ }
      codes.loaded = true;
      for (const fn of [...codes.listeners]) fn();
    },
  };
  c = codes;
  codebooks.set(ctx.route, c);
  ctx.onMessage((m) => {
    if (m && typeof m === 'object' && !Array.isArray(m) && (m as { codebook?: unknown }).codebook) void codes.reload();
  });
  void codes.reload();
  return c;
}

/** A coding's code, as it is now (merged codes followed), or null: none, or one deleted (shown as no longer in the codebook). */
const codeFor = (codes: Codes, item: Item): Code | null => {
  const id = codeOf(item);
  const code = id ? resolveCode(codes.book, id) : null;
  return code && !code.deleted ? code : null;
};

/** The document's codings as a whole: one chip for each code, everyone's, by the code's name. */
function documentGroups(store: Doc, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of store.base.collect(doc)) {
    if (s.kind !== 'coding' || s.about?.kind !== 'document') continue;
    const code = codeFor(codes, s.item);
    const key = `${code?.id ?? codeOf(s.item) ?? ''}@document`;
    const g = groups.get(key) ?? { key, code, from: 0, to: 0, point: false, whole: true, list: [] };
    g.list.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.code?.label ?? '￿').localeCompare(b.code?.label ?? '￿'));
}

/**
 * Open the code box for the document as a whole, at its codes at the top: the code named there (or made) applied to
 * it, as a coding of yours (one you have already given it is not given again). False where it cannot be coded.
 */
function openDocumentCoding(store: Doc, view: EditorView): boolean {
  const { ctx } = store.base;
  if (!ctx.state || view.isDestroyed) return false;
  store.base.closeOpen();
  const codes = codesOf(ctx);
  store.codingDocument = true;
  store.base.redrawNow();
  const row = store.section;
  const placed = !!row && !row.hidden && row.isConnected;
  if (placed) row.scrollIntoView({ block: 'nearest' });
  const r = placed ? row.getBoundingClientRect() : view.dom.getBoundingClientRect();
  const closed = () => {
    store.closeBox = null;
    store.codingDocument = false;
    store.base.tell();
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
        const had = store.base.collect(view.state.doc).some((s) => s.mine && s.kind === 'coding' && s.about?.kind === 'document' && (codeFor(codes, s.item)?.id ?? codeOf(s.item)) === wanted);
        if (had) return;
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newCoding(ctx, state.me, id, `../${name}`);
        state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
        store.base.tell();
      });
    },
    cancel: () => closed(),
  });
  store.base.tell();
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
async function newCode(given: CodebookContext, codes: Codes, label: string): Promise<string | null> {
  const ctx = own(given);
  try {
    const r = await ctx.route(CHANGE_CODEBOOK, { body: { op: 'add', label } });
    codes.book = r.book;
    for (const fn of [...codes.listeners]) fn();
    return r.id;
  } catch (e) {
    ctx.notify(`The code “${label}” was not made: ${(e as Error).message}`, 'warn');
    return null;
  }
}

/** Type text as if typed (input rules and all: `# ` at a line's start is a heading's), not taken for a code. */
function typeAsText(store: Doc, view: EditorView, text: string) {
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
function openCoding(store: Doc, view: EditorView, range?: { from: number; to: number }): boolean {
  const { ctx } = store.base;
  const room = ctx.state;
  if (!room || view.isDestroyed) return false;
  // Where # was typed, as the editor says (its selection may not yet have caught up with a click), else the selection.
  const { from, to } = range ?? view.state.selection;
  const empty = from === to;
  const quote = empty ? '' : view.state.doc.textBetween(from, to, ' ');
  if (!empty && !quote.trim()) return false;
  store.base.closeOpen();
  const codes = codesOf(ctx);
  // A point: both ends at the caret, kept after what is before it as text is typed there.
  const anchors = empty ? { from: room.anchorAt(from, -1), to: room.anchorAt(from, -1) } : { from: room.anchorAt(from, 1), to: room.anchorAt(to, -1) };
  store.coding = anchors;
  const end = view.coordsAtPos(to);
  const closed = () => {
    store.closeBox = null;
    store.coding = null;
    store.base.tell();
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
        store.base.tell();
      });
    },
    cancel: (typed) => {
      closed();
      if (typed && !view.isDestroyed) typeAsText(store, view, typed);
    },
  });
  store.base.tell();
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
function codedGroups(store: Doc, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of store.base.collect(doc)) {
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
function tagMenu(store: Doc, g: Group, at: HTMLElement) {
  const { ctx } = store.base;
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
        store.base.tell();
      } }] : []),
      ...(g.code ? [{ label: `Everything coded “${label}”`, testid: 'code-retrieve', run: () => {
        retrieveWanted = { code: g.code!.id, below: true };
        for (const fn of [...retrieveListeners]) fn();
        ownCtx?.window.open(RETRIEVE_SURFACE);
      } }] : []),
      { label: 'The codebook…', testid: 'code-codebook', run: () => ownCtx?.window.open(CODES_SURFACE) },
    ],
  });
}

/** The code action's icon under the title: a line drawing in the text's colour (paths in a 16×16 box). */
const CODE_ICON = 'M6.5 2.5 5 13.5M11 2.5 9.5 13.5M2.5 6h11M2 10.5h11';

function editor(base: Store): KindEditor {
  const { ctx } = base;
  const store: Doc = { base, coding: null, codingDocument: false, closeBox: null, closeMenu: null, typing: false, hoverTag: null, hoverText: new Set(), section: null, codesShown: '' };
  const codes = codesOf(ctx);
  /** The passages pointed at in the text: drawn again only where that changed. */
  const hoverText = (keys: Set<string>) => {
    if (keys.size === store.hoverText.size && [...keys].every((k) => store.hoverText.has(k))) return;
    store.hoverText = keys;
    base.tell();
  };
  /** Where the pointer last was over the text, until it is looked up (at the next frame), and whether a look is due. */
  let pointer: { left: number; top: number } | null = null;
  let pointing = false;
  const frame = (fn: () => void) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  const redraw = () => base.redrawSoon();
  const live = (fn: (view: EditorView) => void) => () => {
    const view = base.view;
    if (view && !view.isDestroyed) fn(view);
  };
  const who = (g: Group) => [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
  return {
    decorations: (doc) => {
      const size = doc.content.size;
      const decos: Decoration[] = [];
      // Coded passages: shown only while pointed at (their tag in the margin, or the passage), in their code's colour.
      const pointed = new Set([...store.hoverText, ...(store.hoverTag ? [store.hoverTag] : [])]);
      if (pointed.size) {
        for (const g of codedGroups(store, codes, doc)) {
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
          if (to > from) decos.push(Decoration.inline(from, to, { class: 'annotations-now' }));
          else if (to === from) decos.push(Decoration.widget(from, () => pin('--kuraa-code: var(--accent, #c08a00)'), { side: -1, key: 'pin:now', ignoreSelection: true }));
        }
      }
      return decos;
    },
    // A tag for each code at each passage, in its colour, at the passage's first line.
    margin: (view) => codedGroups(store, codes, view.state.doc).map((g) => {
      const label = g.code?.label ?? NO_CODE;
      return {
        key: `code:${g.key}`,
        pos: g.from,
        kind: 'tag',
        label,
        title: `${label}${g.point ? ' (at a point)' : ''}, coded by ${who(g).join(', ')}`,
        color: g.code?.color ?? '#888888',
        active: store.hoverTag === g.key || store.hoverText.has(g.key),
        hover: (on: boolean) => {
          store.hoverTag = on ? g.key : store.hoverTag === g.key ? null : store.hoverTag;
          base.tell();
        },
        run: (at: HTMLElement) => tagMenu(store, g, at),
      } satisfies MarginItem;
    }),
    // Its codes on the document as a whole, under its title: chips, each in its code's colour, saying who coded it.
    top: {
      order: 10,
      make: () => {
        const section = el('div', { cls: 'kuraa-top-codes', testid: 'document-codes' });
        // Their keys are their own (a chip's Enter), not the editor's.
        section.addEventListener('keydown', (e) => e.stopPropagation());
        store.section = section;
        return { action: topAction(CODE_ICON, 'Code', 'Code the document as a whole', 'document-code-add', live((view) => void openDocumentCoding(store, view))), section };
      },
      wants: (doc) => {
        const groups = documentGroups(store, codes, doc);
        return { has: groups.length > 0 || store.codingDocument, canBegin: !!ctx.state };
      },
      draw: (_view, doc) => {
        const section = store.section!;
        const groups = documentGroups(store, codes, doc);
        const showCodes = groups.length > 0 || store.codingDocument;
        const shown = JSON.stringify([showCodes, !!ctx.state, namesOf(ctx).version, groups.map((g) => [g.key, g.code?.label, g.code?.color, who(g)])]);
        if (shown === store.codesShown) return;
        store.codesShown = shown;
        section.hidden = !showCodes;
        section.replaceChildren();
        if (!showCodes) return;
        section.append(el('span', { cls: 'kuraa-top-label', text: 'Coded' }));
        for (const g of groups) {
          const label = g.code?.label ?? NO_CODE;
          const by = who(g);
          const chip = el('button', { cls: 'kuraa-top-code', testid: 'document-code', title: `${label}: the document as a whole, coded by ${by.join(', ')}` }, label);
          chip.type = 'button';
          chip.dataset.code = g.code?.id ?? '';
          chip.setAttribute('style', `--kuraa-code: ${g.code?.color ?? '#888888'}`);
          if (by.length > 1) chip.append(el('span', { cls: 'kuraa-top-count', text: String(by.length) }));
          chip.onclick = () => tagMenu(store, g, chip);
          section.append(chip);
        }
      },
    },
    // # over a selection, or at the caret: the code box, not a #. (Not in code, and not while typing what the box gave back.)
    handleTextInput: (view, from, to, text) => text === '#' && !store.typing && !!ctx.state && !inCode(view.state.doc.resolve(from), view.state.doc.resolve(to)) && openCoding(store, view, { from, to }),
    // A coded passage pointed at: highlighted, its tags too.
    mousemove: (view, e) => {
      // Looked up once a frame, where the pointer then is, not at every move of it (0136).
      pointer = { left: e.clientX, top: e.clientY };
      if (pointing) return;
      pointing = true;
      frame(() => {
        pointing = false;
        const where = pointer;
        pointer = null;
        if (!where || view.isDestroyed) return;
        hoverText(base.safely('find what is pointed at', new Set<string>(), () => {
          const at = view.posAtCoords(where);
          const keys = new Set<string>();
          if (at && at.inside >= 0) {
            for (const g of codedGroups(store, codes, view.state.doc)) if (!g.point && g.from <= at.pos && at.pos < g.to) keys.add(g.key);
          }
          return keys;
        }));
      });
    },
    mouseleave: () => {
      pointer = null;
      hoverText(new Set());
    },
    close: () => {
      store.closeBox?.();
      store.closeMenu?.();
      store.closeMenu = null;
    },
    mounted: (view) => {
      byView.set(view, store);
      codes.listeners.add(redraw);
    },
    unmounted: () => codes.listeners.delete(redraw),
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
// Coding: the Codes panel and the Retrieve panel

/** A new coding of this person's: a passage (or the document as a whole, its target its name alone) classified with a code. */
function newCoding(ctx: PeopleContext, me: string, code: string, target: Json): Item {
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

function mountCodes(root: HTMLElement, ctx: PageContext, surface: SurfaceFrame): () => void {
  injectStyle();
  const body = el('div', { cls: 'annotations-panel kuraa-codes', testid: 'annotations-codes' });
  root.append(viewLink('Retrieve coded passages →', 'annotations-to-retrieve', () => ctx.window.open(RETRIEVE_SURFACE)), body);
  const codes = codesOf(ctx);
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
      const got = await ctx.route(COUNTS);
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
  const change = async (b: CodebookChange) => {
    error = null;
    try {
      const r = await ctx.route(CHANGE_CODEBOOK, { body: b });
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
    if (error) body.append(el('p', { cls: 'annotations-note annotations-error', text: error }));
    const tree = codeTree(codes.book);
    // The codebook: a tree, each with its count; add, and change each.
    const list = el('div', { cls: 'kuraa-codebook', testid: 'codes-tree' });
    if (!tree.length) list.append(el('p', { cls: 'annotations-note', text: 'No codes yet: add one below, or select some text (or put the caret anywhere) and type #.' }));
    for (const { code, depth } of tree) {
      const row = el('div', { cls: 'kuraa-code', testid: 'codes-row' });
      row.style.paddingLeft = `${depth * 14}px`;
      const head = el('div', { cls: 'kuraa-code-head' }, swatch(code.color), el('span', { cls: 'kuraa-code-label', text: code.label }), el('span', { cls: 'annotations-meta', text: String(counts[code.id] ?? 0) }));
      head.append(button('Retrieve', () => {
        retrieveWanted = { code: code.id, below: true };
        for (const fn of [...retrieveListeners]) fn();
        ctx.window.open(RETRIEVE_SURFACE);
      }, 'codes-retrieve'), button(editing === code.id ? 'Done' : 'Edit', () => {
        editing = editing === code.id ? null : code.id;
        draw();
      }, 'codes-edit'));
      row.append(head);
      if (code.definition && editing !== code.id) row.append(el('div', { cls: 'annotations-meta annotations-text', text: code.definition }));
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
    body.append(el('div', { cls: 'annotations-bar' }, name, button('Add', add, 'codes-add')));
  }

  /** A code's settings: its name, what it means, its colour, where it goes; merging it into another; deleting it. */
  function codeEditor(code: Code) {
    const others = codeTree(codes.book).filter(({ code: c }) => c.id !== code.id);
    const box = el('div', { cls: 'annotations-composer', testid: 'codes-editor' });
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
      el('div', { cls: 'annotations-actions' }, button('Save', () => void change({ op: 'change', id: code.id, label: label.value, definition: definition.value, color: colour.value, broader: parent.value || null }).then(done), 'codes-save')),
    );
    const into = el('select', { testid: 'codes-merge-into' }) as HTMLSelectElement;
    for (const { code: c, depth } of others) {
      const o = el('option', { text: `${'  '.repeat(depth)}${c.label}` });
      o.value = c.id;
      into.append(o);
    }
    if (others.length) {
      kept(into, `into:${code.id}`, others[0]!.code.id);
      box.append(el('div', { cls: 'annotations-actions' }, el('label', { text: 'Merge into ' }, into), button('Merge', () => void ctx.window.confirm(`Merge “${code.label}” into the code chosen? Passages coded with it count as that code’s, everyone’s.`, 'Merge').then((ok) => {
        if (!ok) return;
        void change({ op: 'merge', id: code.id, into: into.value }).then((id) => {
          if (done(id)) void loadCounts();
        });
      }), 'codes-merge')));
    }
    box.append(el('div', { cls: 'annotations-actions' }, button('Delete…', () => void ctx.window.confirm(`Delete the code “${code.label}”? Codes under it move up. It is kept in the codebook, marked deleted, so passages coded with it (everyone’s own) still say what they were.`, 'Delete', true).then((ok) => {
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
  const off = surface.document?.onChange(() => countsSoon()) ?? (() => undefined);
  return () => {
    clearTimeout(countsTimer);
    off();
    codes.listeners.delete(draw);
    body.remove();
  };
}

/** Every passage coded with a code (and those under it, if asked), across the workspace, each opening at its passage. */
function mountRetrieve(root: HTMLElement, ctx: PageContext): () => void {
  injectStyle();
  const body = el('div', { cls: 'annotations-panel', testid: 'annotations-retrieve' });
  root.append(viewLink('← Codes', 'annotations-to-codes', () => ctx.window.open(CODES_SURFACE)), body);
  const codes = codesOf(ctx);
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
      const got = await ctx.route(RETRIEVE, { query: { code: wanted.code, below: wanted.below ? '1' : '0' } });
      if (n === asked) rows = got;
    } catch {
      if (n === asked) rows = [];
    }
    draw();
  };
  function draw() {
    body.replaceChildren();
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
    body.append(el('div', { cls: 'annotations-bar' }, pick, el('label', {}, below, ' and the codes under it')));
    if (!wanted) return;
    const wholes = rows.filter((r) => r.whole).length;
    const passages = rows.length - wholes;
    const count = [passages || !wholes ? `${passages} passage${passages === 1 ? '' : 's'}` : null, wholes ? `${wholes} whole document${wholes === 1 ? '' : 's'}` : null];
    body.append(el('p', { cls: 'annotations-note', testid: 'retrieve-count', text: count.filter(Boolean).join(', ') }));
    for (const r of rows) {
      const code = resolveCode(codes.book, r.code);
      const row = el('button', { cls: 'annotations-recent', testid: 'retrieve-row' });
      row.type = 'button';
      // By whose own file it is in (0136); `by`, the name written inside, only where nobody by that ID is known.
      const who = whoMade(ctx, { item: { creator: { name: r.by } }, person: r.person || null });
      row.append(el('span', { cls: 'annotations-meta', text: `${r.path} · ${who.name}${code && code.id !== wanted.code ? ` · ${code.label}` : ''}`, title: who.title }));
      if (r.whole) row.append(el('span', { cls: 'annotations-note', text: 'The document as a whole' }));
      else if (r.quote) row.append(el('blockquote', { text: r.quote }));
      row.onclick = () => ctx.files.open(r.path, r.at ?? undefined);
      body.append(row);
    }
  }
  const follow = () => {
    wanted = retrieveWanted;
    void load();
  };
  retrieveListeners.add(follow);
  codes.listeners.add(draw);
  const names = namesOf(ctx);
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

/**
 * One workspace's codes are not another's (0136): the context, and so the codebook kept for it, lasts as long as the
 * page, and a workspace opened after another offered the first one's codes, and coded with them. As each is opened
 * its codebook is read afresh, and what the last one asked Retrieve for is let go of.
 */
function forWorkspace(ctx: PageContext): () => void {
  const afresh = (read: boolean) => {
    retrieveWanted = null;
    const codes = codebooks.get(ctx.route);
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

/** Its styles, once: what the types share, then its own. */
function injectStyle() {
  useStyle('coding', CODING_CSS);
}

/** Its own editor half: its command, and what it offers beside a selection, done in the base's document (by its view). */
function ownEditor(): EditorParts {
  return {
    commands: {
      code: (view) => {
        const d = byView.get(view);
        return !!d && openCoding(d, view);
      },
    },
    // Where yours can be kept (the base's room).
    selectionActions: (view) => (byView.get(view)?.base.ctx.state ? [{ command: 'code', testid: 'annotations-code' }] : []),
  };
}

/** What it contributes to the base: its drawing in each open document. */
export const codingKind: ClientKind = {
  editor: (base) => {
    injectStyle();
    return editor(base);
  },
};

// Its page part (0417 §3): the workspace's codebook read as it comes into use, through its own context, kept while it
// is in use.
export const codingPage = definePage('coding', (ctx) => {
  ownCtx = ctx;
  const done = forWorkspace(ctx);
  return {
    contributes: [
      // What it draws, it draws in the base's editor (its contribution, given each open document's annotations).
      contribute(KINDS, codingKind),
      contribute(EDITOR_PLUGINS, { open: () => ownEditor() }),
      contribute(SHELL_MENUS, {
        group: 'Coding',
        commands: [
          { id: 'code', label: 'Code #', keys: CODE_KEYS, about: 'editor', help: 'Code the selected text, or the point at the caret, as typing # does' },
        ],
        // The codes' surface, under Show (0192); a code on the document as a whole, under its title.
        documentMenu: () => [{ command: 'codes', testid: 'menu-codes' }],
      }),
      contribute(SHELL_SURFACES, {
        id: CODES_SURFACE,
        label: 'Codes',
        place: { region: 'beside' },
        opens: {},
        mount: (element, surface) => mountCodes(element, ctx, surface),
      }),
      contribute(SHELL_SURFACES, {
        id: RETRIEVE_SURFACE,
        label: 'Retrieve',
        place: { region: 'beside' },
        opens: {},
        mount: (element) => mountRetrieve(element, ctx),
      }),
    ],
    close() {
      done();
      if (ownCtx === ctx) ownCtx = null;
    },
  };
});

const CODING_CSS = `
.kuraa-coded-hover { background: color-mix(in srgb, var(--kuraa-code, #888) 24%, transparent); box-shadow: 0 2px 0 color-mix(in srgb, var(--kuraa-code, #888) 70%, transparent); border-radius: 2px; }
.kuraa-point { display: inline-block; width: 3px; height: 1.15em; margin: 0 -1.5px; vertical-align: -0.2em; border-radius: 2px; background: var(--kuraa-code, #888); pointer-events: none; }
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
.kuraa-codemenu { display: flex; flex-direction: column; gap: 2px; padding: 6px; outline: none; }
.kuraa-codemenu-title { display: flex; align-items: center; font-weight: 600; padding: 2px 4px; }
.kuraa-codemenu-line { color: var(--muted, #666); font-size: 12px; padding: 0 4px 2px; overflow-wrap: anywhere; }
.kuraa-codemenu-item { all: unset; cursor: pointer; padding: 4px 6px; border-radius: 4px; }
.kuraa-codemenu-item:first-of-type { margin-top: 4px; }
.kuraa-codemenu-item:hover, .kuraa-codemenu-item:focus-visible { background: var(--accent-soft, #eee); }
.kuraa-codemenu-item.danger { color: var(--warn); }
.kuraa-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: baseline; flex: none; }
.kuraa-code { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; border-bottom: 1px solid var(--border, #ddd); }
.kuraa-code-head { display: flex; align-items: center; gap: 6px; }
.kuraa-code-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-code-list { display: flex; flex-direction: column; max-height: 220px; overflow: auto; }
.kuraa-code-choice { all: unset; cursor: pointer; display: flex; align-items: center; padding: 3px 6px; border-radius: 4px; }
.kuraa-code-choice:hover, .kuraa-code-choice:focus-visible { background: var(--accent-soft, #eee); }
.kuraa-codes input:not([type]), .kuraa-codes select { font: inherit; padding: 4px 6px; border: 1px solid var(--border, #ddd); border-radius: 4px; background: var(--bg, #fff); color: inherit; }
.kuraa-codes label { display: flex; gap: 6px; align-items: center; }
.kuraa-top-codes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.kuraa-top-codes[hidden] { display: none; }
.kuraa-top-label { color: var(--muted, #666); font-size: 12px; font-weight: 600; margin-right: 2px; }
.kuraa-top-code { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 1px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--kuraa-code) 50%, transparent); background: color-mix(in srgb, var(--kuraa-code) 12%, var(--surface, #fff)); color: var(--text, inherit); font: 12.5px/1.6 var(--font, system-ui); cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-top-code::before { content: ''; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--kuraa-code); }
.kuraa-top-code:hover, .kuraa-top-code:focus-visible { background: color-mix(in srgb, var(--kuraa-code) 22%, var(--surface, #fff)); }
.kuraa-top-count { color: var(--muted, #666); font-size: 11px; }
`;
