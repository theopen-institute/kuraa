// Files dropped on the editor's empty space (0447): its margins beside the text, the space below it. The text is a
// column narrower than its pane, and only the column took a drop: one beside it or below it was nobody's, and a
// browser opened the file in place of the app (an image from a website: its address). Now such a drop is the text's,
// as a click there is (blankPos): passed to the line beside it, or to the end of the text below it, as if dropped
// there, so whatever takes a drop there (an image added, a file's text) takes it. While files are dragged there, a
// caret shows where they would go. A drag of the page's own (text, a tab, a file of the workspace) is left as it was.
import { Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** Where in the scroller a dropped file would go: a caret's top, left and height, in the scroller's content. */
export interface DropCaret {
  top: number;
  left: number;
  height: number;
}

/** Whether a drag carries files of the computer (an image dragged from a website too). */
export const carriesFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/**
 * The point on the text a point in its empty space stands for: on the line beside it (beside the text), or the end of
 * the text (below it). None above the text: that is the title's and what is over it.
 */
export function textPointFor(v: EditorView, x: number, y: number): { x: number; y: number } | null {
  const box = v.dom.getBoundingClientRect();
  if (y < box.top) return null;
  if (y < box.bottom) return { x: clamp(x, box.left + 1, box.right - 1), y };
  const end = v.coordsAtPos(Selection.atEnd(v.state.doc).head);
  return { x: clamp(end.left, box.left + 1, box.right - 1), y: (end.top + end.bottom) / 2 };
}

/**
 * Drops of files on the scroller's empty space passed to the text (`view`'s), and the caret shown meanwhile
 * (`caret`, null when none). Nothing where `skip` says of where the pointer is or the text there (a part over the
 * title, a dialog, the title itself, which takes no drop). Its cleanup.
 */
export function blankDrops(
  scroller: HTMLElement,
  view: () => EditorView | null,
  caret: (at: DropCaret | null) => void,
  skip: (target: Element) => boolean = () => false,
): () => void {
  /** Where on the text a drag over the empty space would go: the element there and the point. */
  const targetOf = (e: DragEvent) => {
    const v = view();
    const from = e.target as Element;
    if (!v || v.isDestroyed || !v.editable || !carriesFiles(e) || !(from instanceof Element)) return null;
    if (v.dom.contains(from) || skip(from)) return null;
    const at = textPointFor(v, e.clientX, e.clientY);
    const element = at && (v.root as Document).elementFromPoint(at.x, at.y);
    return at && element && v.dom.contains(element) && !skip(element) ? { v, at, element } : null;
  };
  const show = (t: ReturnType<typeof targetOf>) => {
    if (!t) return caret(null);
    const pos = t.v.posAtCoords({ left: t.at.x, top: t.at.y });
    if (!pos) return caret(null);
    const c = t.v.coordsAtPos(TextSelection.near(t.v.state.doc.resolve(pos.pos)).head);
    const box = scroller.getBoundingClientRect();
    caret({ top: c.top - box.top + scroller.scrollTop, left: c.left - box.left + scroller.scrollLeft, height: c.bottom - c.top });
  };
  const over = (e: DragEvent) => {
    const t = targetOf(e);
    show(t);
    if (!t) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'copy';
  };
  const leave = (e: DragEvent) => {
    if (!scroller.contains(e.relatedTarget as Node | null)) caret(null);
  };
  const drop = (e: DragEvent) => {
    const t = targetOf(e);
    caret(null);
    if (!t) return;
    e.preventDefault();
    // As if dropped on the text there: the editor's own drop, and what takes it (its handlers, the title's refusal).
    const win = scroller.ownerDocument.defaultView ?? window;
    const passed = new win.DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: t.at.x,
      clientY: t.at.y,
      screenX: e.screenX + t.at.x - e.clientX,
      screenY: e.screenY + t.at.y - e.clientY,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
      dataTransfer: e.dataTransfer,
    });
    // An engine that does not take a DataTransfer given: the drop's own.
    if (!passed.dataTransfer) Object.defineProperty(passed, 'dataTransfer', { value: e.dataTransfer });
    t.element.dispatchEvent(passed);
  };
  const end = () => caret(null);
  scroller.addEventListener('dragover', over);
  scroller.addEventListener('dragleave', leave);
  scroller.addEventListener('drop', drop);
  window.addEventListener('dragend', end);
  return () => {
    scroller.removeEventListener('dragover', over);
    scroller.removeEventListener('dragleave', leave);
    scroller.removeEventListener('drop', drop);
    window.removeEventListener('dragend', end);
    caret(null);
  };
}
