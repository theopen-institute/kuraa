// Where the line being written sits on the screen (decision 0558).
//
// - While one types, it is never let into the bottom quarter of what the page shows: the page scrolls it up to there,
//   where ProseMirror's own scrolling would leave it at the window's foot. A click never scrolls (ProseMirror scrolls
//   only for what asks it to: typing, keys, commands).
// - Nothing that is not one's own typing moves it: when the text is laid out anew (a theme's size, line spacing or face
//   changed, the window or the pane resized, a picture loaded above, someone else's change above it), the line keeps
//   its height on the screen. Out of sight, the line at the top of what the page shows keeps its place instead. The
//   browser's own scroll anchoring (`overflow-anchor`, which keeps some element of its choosing in place, and moved
//   the line being written as line spacing changed) is off on the scroller for it (styles.css); WebKit, the desktop
//   app on macOS, has none. Composition mode's typewriter scrolling (0120) still puts the line where that mode keeps it.
// - Nor does a change from elsewhere scroll to the caret: the room's binding asks to, for each change another device
//   makes while the caret is in sight, and the page jumped as someone else typed, the person typing nothing (a tester:
//   "scrolls/jerks upwards and downwards… even doing nothing"). Undo and redo, which come back through the room too,
//   still do.
// - Nor is the caret a document opens with (0905: at the end of its text, the page at its top) a line being written: the
//   page keeps its top as its pictures load. Kept as one, a short text with pictures was scrolled down to its end.
import { Plugin, PluginKey, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { scrollerOf } from './matchShown.js';

/** How far down what the page shows the line being written may go while one types. */
const LOWEST = 0.75;
/** A layout this soon after the page scrolled to what was typed is the typing's (a line added), not one to undo: in ms. */
const TYPED = 200;

const OPENING = new PluginKey('caretPlace');
/** Said once the caret has been put where a document opens: no line of the person's, until they type or move it. */
export const openedHere = (view: EditorView): void => view.dispatch(view.state.tr.setMeta(OPENING, true));

/** The top and bottom of a place in the text, on the screen; null where it cannot be told. */
function placeAt(view: EditorView, pos: number): { top: number; bottom: number } | null {
  try {
    const at = view.coordsAtPos(pos);
    return { top: at.top, bottom: at.bottom };
  } catch {
    return null;
  }
}

/**
 * `fromElsewhere`: whether a transaction is a change another device made (not this person's, nor their undo or redo),
 * which keeps the line where it is rather than scrolling to it.
 */
export function caretPlace(fromElsewhere: (tr: Transaction) => boolean = () => false): Plugin {
  /** When the page last scrolled to the selection for what was typed or done. */
  let scrolledAt = -Infinity;
  /** Whether what was last dispatched asked to scroll to the selection only for changes from elsewhere. */
  let elsewhere = false;
  /** The place kept where it is on the screen: the line being written, else the top line shown; and how far down. */
  let kept: { pos: number; offset: number } | null = null;
  /** The caret is where the document opened with it (openedHere). */
  let asOpened = false;
  return new Plugin({
    key: OPENING,
    // The place kept, followed through every change, so a change from elsewhere keeps it in its text.
    appendTransaction(trs) {
      if (kept) for (const tr of trs) kept = { ...kept, pos: tr.mapping.map(kept.pos) };
      for (const tr of trs) {
        if (tr.getMeta(OPENING)) asOpened = true;
        else if ((tr.selectionSet || tr.scrolledIntoView) && !fromElsewhere(tr)) asOpened = false;
      }
      const scrolling = trs.filter((tr) => tr.scrolledIntoView);
      elsewhere = scrolling.length > 0 && scrolling.every(fromElsewhere);
      return null;
    },
    props: {
      handleScrollToSelection(view) {
        // Someone else's change: not scrolled to, the place kept as it was (the update below, the observer above).
        if (elsewhere) return true;
        scrolledAt = performance.now();
        const scroller = scrollerOf(view);
        const caret = placeAt(view, view.state.selection.head);
        if (!scroller || !caret) return false;
        const box = scroller.getBoundingClientRect();
        const lowest = box.top + box.height * LOWEST;
        // Above the page's top, or not a place to type at: ProseMirror's own.
        if (caret.bottom <= lowest || caret.top < box.top || !view.state.selection.empty) return false;
        scroller.scrollTop += caret.bottom - lowest;
        return true;
      },
    },
    view(view) {
      const scroller = scrollerOf(view);
      if (!scroller || typeof ResizeObserver !== 'function') return {};
      const keep = () => {
        if (view.isDestroyed) return;
        const box = scroller.getBoundingClientRect();
        const head = view.state.selection.head;
        const caret = asOpened ? null : placeAt(view, head);
        if (caret && caret.bottom > box.top && caret.top < box.bottom) {
          kept = { pos: head, offset: caret.top - box.top };
          return;
        }
        const text = view.dom.getBoundingClientRect();
        const top = view.posAtCoords({ left: text.left + text.width / 2, top: Math.max(box.top, text.top) + 4 });
        const at = top ? placeAt(view, top.pos) : null;
        kept = top && at ? { pos: top.pos, offset: at.top - box.top } : null;
      };
      const resized = new ResizeObserver(() => {
        if (view.isDestroyed) return;
        // Laid out anew for what was just typed: as ProseMirror and typewriter scrolling have placed it.
        if (!kept || performance.now() - scrolledAt < TYPED || kept.pos > view.state.doc.content.size) return keep();
        const at = placeAt(view, kept.pos);
        if (!at) return keep();
        const by = at.top - scroller.getBoundingClientRect().top - kept.offset;
        if (Math.abs(by) >= 1) scroller.scrollTop += by;
        keep();
      });
      resized.observe(view.dom);
      resized.observe(scroller);
      scroller.addEventListener('scroll', keep, { passive: true });
      keep();
      return {
        // Kept from where it is now once ProseMirror has scrolled (after this, in the same update), where this was one's
        // own: typing or keys, which scroll to the selection, or the selection moved. A change from elsewhere keeps the
        // place it had, followed into the text as changed, put back as it is laid out.
        update(v, prev) {
          const at = performance.now();
          queueMicrotask(() => {
            if (scrolledAt >= at || v.state.doc === prev.doc) keep();
          });
        },
        destroy() {
          resized.disconnect();
          scroller.removeEventListener('scroll', keep);
        },
      };
    },
  });
}
