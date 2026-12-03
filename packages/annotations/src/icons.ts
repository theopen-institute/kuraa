// The annotations' icons: line drawings in the text's colour (paths in a 16×16 box), never emoji.

/** A comment: a speech bubble. */
export const COMMENT_ICON = 'M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7l-3 2.5V11.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z';
/** A code: a hash. */
export const CODE_ICON = 'M6.5 2.5 5 13.5M11 2.5 9.5 13.5M2.5 6h11M2 10.5h11';

/** An icon drawn from one of these paths, with this class (its size, stroke and colour set in CSS). */
export function lineIcon(path: string, cls: string): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add(cls);
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

/** The CSS a line icon needs beside its class's size: thin strokes in the text's colour. */
export const LINE_ICON_CSS = 'flex: none; fill: none; stroke: currentColor; stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round;';
