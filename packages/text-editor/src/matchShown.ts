// A search's match shown where it is (0595): marked in the text, as find's current match is, and brought to the middle
// of what the page shows. The mark follows the text through every change, its own or another person's, and goes once
// the person does something in the text (a click, a key, a touch) or another match is shown.
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

const key = new PluginKey<DecorationSet>('matchShown');

/** The match marked from `from` to `to` (none for an empty range), as a transaction's meta. */
export function showMatch(tr: Transaction, range: { from: number; to: number } | null): Transaction {
  return tr.setMeta(key, range && range.to > range.from ? range : null);
}

/** Whether a match is marked. */
function matchMarked(state: EditorState): boolean {
  return (key.getState(state)?.find().length ?? 0) > 0;
}

export function matchShown(): Plugin<DecorationSet> {
  /** The mark taken away, once the person does something in the text. */
  const clear = (view: EditorView) => {
    if (matchMarked(view.state)) view.dispatch(showMatch(view.state.tr, null));
    return false;
  };
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        const asked = tr.getMeta(key) as { from: number; to: number } | null | undefined;
        if (asked === null) return DecorationSet.empty;
        if (asked) return DecorationSet.create(tr.doc, [Decoration.inline(asked.from, asked.to, { class: 'editor-match-shown' })]);
        return set.map(tr.mapping, tr.doc);
      },
    },
    props: {
      decorations: (state) => key.getState(state),
      handleDOMEvents: { mousedown: clear, keydown: clear, touchstart: clear },
    },
  });
}

/** What scrolls the page: the editor's nearest ancestor that scrolls. */
export function scrollerOf(view: EditorView): HTMLElement | null {
  for (let at = view.dom.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return null;
}

/**
 * The page scrolled so that `from`–`to` is in the middle of what it shows (as near as the page's ends allow); a range
 * taller than the page, its start a little below the top. False where it cannot be told (not laid out).
 */
export function centreOn(view: EditorView, range: { from: number; to: number }): boolean {
  const scroller = scrollerOf(view);
  if (!scroller) return false;
  let top: number;
  let bottom: number;
  try {
    const a = view.coordsAtPos(range.from, 1);
    const b = view.coordsAtPos(range.to, -1);
    top = Math.min(a.top, b.top);
    bottom = Math.max(a.bottom, b.bottom);
  } catch {
    return false;
  }
  const box = scroller.getBoundingClientRect();
  if (!box.height) return false;
  const middle = box.top + box.height / 2;
  const by = bottom - top > box.height * 0.8 ? top - (box.top + box.height * 0.1) : (top + bottom) / 2 - middle;
  if (Math.abs(by) >= 1) scroller.scrollTop += by;
  return true;
}
