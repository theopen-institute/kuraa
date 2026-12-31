// Find and replace in the rich view, through prosemirror-search (0160): its
// plugin keeps the query and marks the matches with decorations, which only this
// view sees; its commands go from match to match. Replacing is an
// ordinary edit, so it reaches everyone like typing. What is ours: the text is
// matched as written (a regular expression of the query's characters), never in
// a code block (they have their own editors), and with case set aside by
// Unicode's case folding, which keeps each character where it is (İ, whose lower
// case is two characters, put every match after it one late: 0136); and what
// replaces a match is inserted as typed. What is code is its type's to say (0428 §3: `semantics.code`), where it says.
import type { Node } from 'prosemirror-model';
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from 'prosemirror-state';
import { UNDO_STEP } from '@kuraa-writer/prosemirror-kit';
import { findNextNoWrap, findPrevNoWrap, getMatchHighlights, search, SearchQuery, setSearchState } from 'prosemirror-search';
import type { EditorView } from 'prosemirror-view';

export interface Match { from: number; to: number }

/** The query's characters, each as itself in a regular expression (the `u` flag's rules). */
const literally = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** What says a block is code: the document's type's meaning (`semantics.code`), kept in the editor's state by `codeIn`. */
const codeKey = new PluginKey<((node: Node) => boolean) | null>('find-code');

/**
 * The editor's blocks of code as its document's type says (`semantics.code`); without a type that says, ProseMirror's
 * own flag (`spec.code`). Before `findPlugin` among the editor's plugins: prosemirror-search marks the matches as its
 * state is made, which reads this one's.
 */
export const codeIn = (code: ((node: Node) => unknown) | undefined) => new Plugin({
  key: codeKey,
  state: { init: () => (code ? (node: Node) => !!code(node) : null), apply: (_tr, v) => v },
});

/** Not in a code block. */
const notInCode = (state: EditorState, m: Match) => {
  const parent = state.doc.resolve(m.from).parent;
  const code = codeKey.getState(state);
  return !(code ? code(parent) : parent.type.spec.code);
};

/**
 * The query for `text`: a regular expression of its characters, as the
 * library's own string search lowercases the whole text and so counts places
 * in it wrongly after a character whose lower case is longer; the `i` flag (with
 * `u`) folds case a character at a time.
 */
export function query(text: string, caseSensitive: boolean): SearchQuery {
  return new SearchQuery({ search: literally(text), regexp: true, caseSensitive, filter: notInCode });
}

/** The plugin: matches marked (`ProseMirror-search-match`, the selected one `ProseMirror-active-search-match`). */
export const findPlugin = () => search();

/** Every match, in order. */
export function findMatches(state: EditorState): Match[] {
  return getMatchHighlights(state).find().map((d) => ({ from: d.from, to: d.to })).sort((a, b) => a.from - b.from);
}

/** Every match of a query, in order, whether or not it is the one marked. */
export function matchesOf(state: EditorState, q: SearchQuery): Match[] {
  const out: Match[] = [];
  for (let m = q.findNext(state); m; m = q.findNext(state, m.to)) out.push({ from: m.from, to: m.to });
  return out;
}

/** How many matches, and which is selected (1-based; 0 if none is). */
export function findCount(state: EditorState): { total: number; current: number } {
  const matches = findMatches(state);
  const { from, to } = state.selection;
  return { total: matches.length, current: matches.findIndex((m) => m.from === from && m.to === to) + 1 };
}

/** Where the cursor was as the bar was opened: typing looks from there, and Escape puts it back. */
export interface Place { anchor: number; head: number }

export const placeOf = (view: EditorView): Place => ({ anchor: view.state.selection.anchor, head: view.state.selection.head });

/** The cursor back at `place` (as near as the document now allows). */
export function putBack(view: EditorView, place: Place): void {
  const { doc } = view.state;
  const at = (n: number) => doc.resolve(Math.min(n, doc.content.size));
  view.dispatch(view.state.tr.setSelection(TextSelection.between(at(place.anchor), at(place.head))));
}

/**
 * Look for `text`, selecting the match at or after `from` (the cursor, by
 * default), as typing in the bar goes there; nothing for no text.
 */
export function setQuery(view: EditorView, text: string, caseSensitive: boolean, from = view.state.selection.from): void {
  const q = query(text, caseSensitive);
  const tr = setSearchState(view.state.tr, q);
  const start = Math.min(from, view.state.doc.content.size);
  const at = q.valid ? (q.findNext(view.state, start) ?? q.findNext(view.state, 0)) : null;
  if (at) tr.setSelection(TextSelection.create(tr.doc, at.from, at.to));
  view.dispatch(tr);
  if (at) reveal(view);
}

/** Mark a query's matches, the selection left where it is. */
export function mark(view: EditorView, q: SearchQuery): void {
  view.dispatch(setSearchState(view.state.tr, q));
}

/** Let go of the selected match, as one in another document is gone to: the cursor put before it. */
export function letGo(view: EditorView): void {
  if (findCount(view.state).current) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.selection.from)));
}

/** What scrolls `el`: the nearest thing around it that does; the window's own, where nothing does. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Room kept above a match brought into sight, for what lies over the editor's top (the bar itself), and below it. */
const CLEAR = 72;

/**
 * The selected match brought into sight, to the middle of what scrolls it, where it is not in sight already.
 * ProseMirror's own scrolling to the selection does nothing while the cursor is outside the editor, as it is in the
 * bar's field, so the arrows and Return selected a match and left it off the page (1078).
 */
export function reveal(view: EditorView): void {
  const el = view.dom.querySelector<HTMLElement>('.ProseMirror-active-search-match');
  if (!el) return;
  const box = scroller(el)?.getBoundingClientRect();
  const top = Math.max(box?.top ?? 0, 0) + CLEAR;
  const bottom = Math.min(box?.bottom ?? innerHeight, innerHeight) - CLEAR / 2;
  const r = el.getBoundingClientRect();
  if (r.top < top || r.bottom > bottom) el.scrollIntoView({ block: 'center', inline: 'nearest' });
}

/**
 * The selected match kept in sight as the page is laid out anew around it (the editors of the documents before it, made
 * as they come near: 1115), until the person scrolls or presses somewhere, or it is stopped. The browser's own keeping
 * of the place (`overflow-anchor`) is off meanwhile: it moved by what was drawn once more after this had, past the match.
 */
export function keepInSight(view: EditorView): () => void {
  const box = typeof ResizeObserver === 'function' ? scroller(view.dom) : null;
  const text = box?.firstElementChild;
  if (!box || !text) return () => undefined;
  const theirs = ['wheel', 'touchmove', 'pointerdown'];
  const resized = new ResizeObserver(() => {
    if (!view.isDestroyed) reveal(view);
  });
  const { overflowAnchor } = box.style;
  box.style.overflowAnchor = 'none';
  const stop = () => {
    resized.disconnect();
    box.style.overflowAnchor = overflowAnchor;
    for (const e of theirs) box.removeEventListener(e, stop);
  };
  resized.observe(text);
  for (const e of theirs) box.addEventListener(e, stop, { passive: true });
  return stop;
}

/** Go to the next (or previous) match after the selection, selecting it and bringing it into sight: whether there is one before the document's end. */
export function step(view: EditorView, dir: 1 | -1): boolean {
  const go: Command = dir > 0 ? findNextNoWrap : findPrevNoWrap;
  if (!go(view.state, view.dispatch, view)) return false;
  reveal(view);
  return true;
}

/** Go to the document's first match, or its last: whether it has one. */
export function goToEnd(view: EditorView, end: 'first' | 'last'): boolean {
  const matches = findMatches(view.state);
  const m = end === 'first' ? matches[0] : matches.at(-1);
  if (!m) return false;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, m.from, m.to)));
  reveal(view);
  return true;
}

/** Put `replacement` in place of a match, as typed (the library's own replacing reads `$` as a group's, and loses one at the start). */
function put(tr: Transaction, m: Match, replacement: string): void {
  if (replacement) tr.insertText(replacement, m.from, m.to);
  else tr.delete(m.from, m.to);
}

/** Replace the selected match, the cursor left after it: whether one was selected, in a document that may be changed. */
export function replaceOne(view: EditorView, replacement: string): boolean {
  if (!view.editable) return false;
  const { from, to } = view.state.selection;
  const on = findMatches(view.state).find((m) => m.from === from && m.to === to);
  if (!on) return false;
  const { tr } = view.state;
  put(tr, on, replacement);
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(on.to))));
  return true;
}

/** Replace every match, in one edit and one step of undo; nothing in a document that may not be changed. */
export function replaceAll(view: EditorView, q: SearchQuery, replacement: string): void {
  if (!view.editable) return;
  const { tr } = view.state;
  for (const m of matchesOf(view.state, q).reverse()) put(tr, m, replacement);
  if (tr.docChanged) view.dispatch(tr.setMeta(UNDO_STEP, true).scrollIntoView());
}
