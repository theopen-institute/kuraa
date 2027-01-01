// What the types of annotation do with the editor's view, the same everywhere
// (docs/decisions/0299-comments-and-coding-on-one-base.md): a passage shown, where it is on screen, an action under the title.
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Shown } from '../kinds.js';
import { button, el, type ScreenBox } from './dom.js';

/** Show a passage selected, and bring it into view. */
export function select(view: EditorView, s: Pick<Shown, 'from' | 'to'>) {
  const size = view.state.doc.content.size;
  if (s.from === null || s.to === null || s.to > size) return;
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, s.from, s.to)).scrollIntoView());
}

/**
 * A touch screen: its pointer coarse, as the editor tells one (0318), so that nothing is pointed at before it is tapped.
 * @since annotations.kinds 1.3
 */
export const touchScreen = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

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

/**
 * An icon, a line drawing in the text's colour (paths in a 16×16 box, never an emoji), with this class for its size:
 * the base's `annotations-icon` gives it its thin strokes.
 */
export function lineIcon(path: string, cls: string): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('annotations-icon', cls);
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

/** An action under the title: its icon (a line drawing, paths in a 16×16 box), and its label, said in full to a screen reader and as its tooltip. */
export function topAction(icon: string, label: string, full: string, testid: string, run: () => void): HTMLElement {
  const b = button('', run, testid, 'annotations-top-action');
  b.append(lineIcon(icon, 'annotations-top-icon'), el('span', { text: label }));
  b.title = full;
  b.setAttribute('aria-label', full);
  return b;
}
