// Text colour, background and alignment (0439), from the formatting bar: a colour is a class of the span the text is in
// (`[words]{.red}`, `{.yellow-background}`), an alignment a class of the div the paragraphs are in (`::: text-center`).
// Each bar button opens a small menu at the selection, as a table's does: swatches for colours, four for alignment.
import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { findWrapping } from 'prosemirror-transform';
import { TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart } from './icons.js';
import type { IconNode } from '@kuraa-writer/prosemirror-kit';
import { placeBy } from '@kuraa-writer/feature-ui';
import { isIndexed, withIndexed } from '../indexed.js';
import { ALIGNS, ALIGN_NAMES, COLOURS, COLOUR_NAMES, alignOf, colourOf, withAlign, withColour, type Align, type Colour, type ColourKind } from '../looks.js';

const spanAttrs = (marks: readonly Mark[], span: Mark['type']): string => String(span.isInSet(marks)?.attrs.attrs ?? '');

/**
 * The span each stretch of the selection is in changed, by its attributes: its others kept, the span gone where nothing
 * is left of it. With nothing selected, on what is typed next, as bold is.
 */
function changeSpan(change: (attrs: string) => string): Command {
  return (state, dispatch) => {
    const span = state.schema.marks.span;
    if (!span) return false;
    const { from, to, empty, $from } = state.selection;
    if (empty) {
      if (!$from.parent.inlineContent || !$from.parent.type.allowsMarkType(span)) return false;
      if (dispatch) {
        const marks = state.storedMarks ?? $from.marks();
        const next = change(spanAttrs(marks, span));
        const set = span.removeFromSet(marks);
        dispatch(state.tr.setStoredMarks(next ? span.create({ attrs: next }).addToSet(set) : set));
      }
      return true;
    }
    let can = false;
    const tr = state.tr;
    state.doc.nodesBetween(from, to, (node, pos, parent) => {
      if (!node.isInline) return true;
      if (!parent?.type.allowsMarkType(span)) return false;
      can = true;
      const a = Math.max(pos, from);
      const b = Math.min(pos + node.nodeSize, to);
      const next = change(spanAttrs(node.marks, span));
      tr.removeMark(a, b, span);
      if (next) tr.addMark(a, b, span.create({ attrs: next }));
      return false;
    });
    if (can && dispatch) dispatch(tr.scrollIntoView());
    return can;
  };
}

/** Set a colour of a kind over the selection, or take it away (null): a class of the span each stretch of it is in. */
export const setColour = (kind: ColourKind, colour: Colour | null): Command => changeSpan((raw) => withColour(raw, kind, colour));

/** The words selected marked as a term of the index (1159), or no longer where they are. */
export const toggleIndexed: Command = (state, dispatch, view) => {
  const span = state.schema.marks.span;
  const { from, to, empty } = state.selection;
  if (!span || empty) return false;
  let marked = true;
  state.doc.nodesBetween(from, to, (node) => {
    if (node.isText && !isIndexed(spanAttrs(node.marks, span))) marked = false;
    return !node.isInline;
  });
  return changeSpan((raw) => withIndexed(raw, !marked))(state, dispatch, view);
};

/** The colour of a kind where the cursor is, or over all of what is selected: null for none, undefined for several. */
export function colourAt(state: EditorState, kind: ColourKind): Colour | null | undefined {
  const span = state.schema.marks.span;
  if (!span) return null;
  const { from, to, empty, $from } = state.selection;
  if (empty) return colourOf(spanAttrs(state.storedMarks ?? $from.marks(), span), kind);
  const seen = new Set<Colour | null>();
  state.doc.nodesBetween(from, to, (node) => {
    if (node.isInline) seen.add(colourOf(spanAttrs(node.marks, span), kind));
    return !node.isInline;
  });
  return seen.size === 1 ? [...seen][0]! : seen.size ? undefined : null;
}

/** The heading the selection is in, alone, if it is in one. */
function headingAt(state: EditorState): { node: PMNode; pos: number } | null {
  const { $from, $to } = state.selection;
  const heading = state.schema.nodes.heading;
  return heading && $from.parent.type === heading && $from.sameParent($to) ? { node: $from.parent, pos: $from.before() } : null;
}

/** The deepest aligned div holding all of the selection, if any. */
function alignedDivAt(state: EditorState): { node: PMNode; pos: number } | null {
  const div = state.schema.nodes.fenced_div;
  const { $from, $to } = state.selection;
  if (!div) return null;
  for (let d = $from.sharedDepth($to.pos); d > 0; d--) {
    const node = $from.node(d);
    if (node.type === div && alignOf(String(node.attrs.attrs)) !== null) return { node, pos: $from.before(d) };
  }
  return null;
}

/** The alignment where the selection is: a heading's own, else the aligned div's it is in; null for the text's own. */
export function alignAt(state: EditorState): Align | null {
  const h = headingAt(state);
  const own = h ? alignOf(String(h.node.attrs.attrs)) : null;
  if (own) return own;
  const d = alignedDivAt(state);
  return d ? alignOf(String(d.node.attrs.attrs)) : null;
}

/**
 * Align the paragraphs selected, or give them the text's own alignment again (null): a heading that says its own
 * changes it; else the aligned div they are all in changes its class (and goes, where it said nothing else); else they
 * are put in a new div, `::: text-center`. Not in a table: its cells are aligned by its columns.
 */
export function setAlign(align: Align | null): Command {
  return (state, dispatch) => {
    const div = state.schema.nodes.fenced_div;
    if (!div) return false;
    const { $from, $to } = state.selection;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.spec.tableRole === 'table') return false;
    const h = headingAt(state);
    if (h && alignOf(String(h.node.attrs.attrs))) {
      if (dispatch) dispatch(state.tr.setNodeMarkup(h.pos, undefined, { ...h.node.attrs, attrs: withAlign(String(h.node.attrs.attrs), align, false) }).scrollIntoView());
      return true;
    }
    const at = alignedDivAt(state);
    if (at) {
      if (dispatch) {
        const next = withAlign(String(at.node.attrs.attrs), align);
        const tr = next
          ? state.tr.setNodeMarkup(at.pos, undefined, { ...at.node.attrs, attrs: next })
          : state.tr.replaceWith(at.pos, at.pos + at.node.nodeSize, at.node.content);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    if (align === null) return true;
    const range = $from.blockRange($to);
    const wrapping = range && findWrapping(range, div, { attrs: withAlign('', align) });
    if (!range || !wrapping) return false;
    if (dispatch) dispatch(state.tr.wrap(range, wrapping).scrollIntoView());
    return true;
  };
}

/** The alignment text has of itself where the cursor is: left, or right where it runs right to left. */
function ownAlign(view: EditorView): Align {
  const { node } = view.domAtPos(view.state.selection.from);
  const el = (node.nodeType === 1 ? node : node.parentElement) as Element | null;
  return el && getComputedStyle(el).direction === 'rtl' ? 'right' : 'left';
}

// ---------------------------------------------------------------------------
// The menus

const SVG = 'http://www.w3.org/2000/svg';

/** One of Lucide's icons (24 by 24, stroked), as the bar's. */
export function lucideIcon(node: IconNode): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of node) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
    svg.append(el);
  }
  return svg;
}

/** The alignment icons, by alignment: Lucide's lines of a paragraph, set so. */
export const ALIGN_ICONS: Record<Align, IconNode> = {
  left: TextAlignStart,
  center: TextAlignCenter,
  right: TextAlignEnd,
  justify: TextAlignJustify,
};

interface Item { el: HTMLButtonElement; run: Command }

/** A menu at the selection, as a table's: its buttons in reach of the arrow keys, Escape closing it. */
function openMenu(view: EditorView, testid: string, label: string, fill: (menu: HTMLElement) => Item[]): void {
  document.querySelector('.format-pandoc-looks-menu')?.remove();
  const menu = document.createElement('div');
  menu.className = `format-pandoc-looks-menu format-pandoc-${testid}`;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  menu.dataset.testid = testid;
  const close = () => {
    menu.remove();
    window.removeEventListener('mousedown', outside, true);
    window.removeEventListener('scroll', close, true);
    window.removeEventListener('blur', close);
  };
  const outside = (e: Event) => {
    if (!menu.contains(e.target as Node)) close();
  };
  for (const item of fill(menu)) {
    item.el.type = 'button';
    item.el.disabled = !item.run(view.state, undefined, view);
    item.el.addEventListener('click', () => {
      close();
      view.focus();
      item.run(view.state, view.dispatch, view);
    });
  }
  menu.addEventListener('keydown', (e) => {
    const buttons = [...menu.querySelectorAll('button')].filter((b) => !b.disabled);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      view.focus();
    } else if (step) {
      e.preventDefault();
      buttons[(i + step + buttons.length) % buttons.length]?.focus();
    }
  });
  document.body.append(menu);
  // Under the selection, above it where there is no room below (0497); closed, not followed, as the page scrolls.
  placeBy(menu, view.coordsAtPos(view.state.selection.from), { margin: 4, follow: false });
  (menu.querySelector<HTMLButtonElement>('[aria-checked="true"]:not(:disabled)') ?? menu.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
  window.addEventListener('mousedown', outside, true);
  window.addEventListener('scroll', close, true);
  window.addEventListener('blur', close);
}

function button(className: string, label: string, testid: string, on: boolean): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = className;
  b.setAttribute('role', 'menuitemradio');
  b.setAttribute('aria-checked', String(on));
  b.setAttribute('aria-label', label);
  b.title = label;
  b.dataset.testid = testid;
  return b;
}

/** The colour menu: a row of text colours (the text's own first), a row of backgrounds (none first). */
export const openColourMenu: Command = (state, dispatch, view) => {
  if (!state.schema.marks.span) return false;
  if (!dispatch || !view) return true;
  openMenu(view, 'colour-menu', 'Colour', (menu) => {
    const items: Item[] = [];
    for (const kind of ['text', 'background'] as const) {
      const heading = document.createElement('div');
      heading.className = 'format-pandoc-looks-heading';
      heading.textContent = kind === 'text' ? 'Text' : 'Background';
      const row = document.createElement('div');
      row.className = 'format-pandoc-looks-swatches';
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', heading.textContent);
      const current = colourAt(state, kind);
      for (const c of [null, ...COLOURS]) {
        const label = c === null ? (kind === 'text' ? 'The text’s own colour' : 'No background') : `${COLOUR_NAMES[c]} ${kind === 'text' ? 'text' : 'background'}`;
        const b = button(`format-pandoc-swatch format-pandoc-swatch-${kind}`, label, `colour:${kind}:${c ?? 'none'}`, current === c);
        if (c) b.dataset.colour = c;
        // A text colour shown as a letter in it; a background as a square of it, a line across where there is none.
        b.textContent = kind === 'text' ? 'A' : '';
        items.push({ el: b, run: setColour(kind, c) });
        row.append(b);
      }
      menu.append(heading, row);
    }
    return items;
  });
  return true;
};

/** The alignment menu: Left, Centre, Right, Justified, the one in effect ticked. */
export const openAlignMenu: Command = (state, dispatch, view) => {
  if (!state.schema.nodes.fenced_div || !setAlign('center')(state)) return false;
  if (!dispatch || !view) return true;
  const own = ownAlign(view);
  const current = alignAt(state) ?? own;
  openMenu(view, 'align-menu', 'Alignment', (menu) => ALIGNS.map((a) => {
    const b = button('format-pandoc-looks-row', ALIGN_NAMES[a], `align:${a}`, current === a);
    const words = document.createElement('span');
    words.textContent = ALIGN_NAMES[a];
    b.append(lucideIcon(ALIGN_ICONS[a]), words);
    menu.append(b);
    return { el: b, run: setAlign(a === own ? null : a) };
  }));
  return true;
};
