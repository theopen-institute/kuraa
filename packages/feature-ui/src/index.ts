// What components draw with, so that every one looks as the app does (0091):
// a file's icon, drawn as the core draws it (0023), framework-free here and as a
// Vue component (`@kuraa-writer/feature-ui/FileIcon.vue`), used by the client and by
// components alike; a header field's value edited as its kind says
// (`@kuraa-writer/feature-ui/FieldInput.vue`, 0210: a checkbox, text, number, date,
// choice or tags); and the page's look a component may rely on, said here, as
// it is part of the contract.
//
// The look a component may rely on:
//
//   Colours, fonts and sizes, as CSS variables (the client's style.css defines them, a theme sets them): --bg,
//   --surface, --panel, --text, --muted, --border, --selected, --accent, --accent-soft, --warn, --warn-soft,
//   --code-bg; --font, --serif, --mono; the scale's --fs-…, --sp-…, --r-…. Each colour has a dark-mode value.
//
//   The page's common classes, with their rules (COMMON_CLASSES, COMMON_STYLES: ./common.ts, 0426 H1), which the
//   core puts on the page once, before anything else's: quieter text, buttons to press, banners, a field, settings'
//   rows, a dialog's actions, a small round light, text only screen readers read, a file's icon.
//
//   The page's own look of an element (a button, a field, the focus ring, a touch screen's sizes), which the client
//   gives every element on the page.
//
// Anything else a component draws is its own to style, in its own package, under classes prefixed with its id (0426
// §3). The frame a surface is drawn in (a pane and its heading, a dialog's window) is the core's: it draws and styles
// it, and a component draws inside it.
//
// A box a component draws itself by something on screen (a menu at the text, a list that follows typing) is placed as
// the window's popovers are: `placeBy` (./place.ts, Floating UI's, 0497).
//
// What a part reads of the host, and reads again, it reads as the core's parts do, through the page's one cache of
// answers (TanStack Query's, 0363): `useForHost`, and `useForHostPages` for a list a page at a time (./query.ts, 0520).
import type { FileIcon } from '@kuraa-writer/kernel';

export { COMMON_CLASSES, COMMON_STYLES } from './common.js';
export { placeBy, type PlaceAt, type PlaceOptions, type Placed } from './place.js';
export { useForHost, useForHostPages, type ForHost, type ForHostOptions, type ForHostPages, type ForHostPagesOptions } from './query.js';

/** A file's icon (the kernel's), as a format defines it: given here so that feature-ui needs nothing unpublished (0196). */
export type { FileIcon };

const SVG = 'http://www.w3.org/2000/svg';

/** A file's icon as an element: thin strokes in the text's colour, no fill; without one, a small dot. */
export function fileIconElement(icon?: FileIcon, doc: Document = document): SVGSVGElement {
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'file-icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (icon) {
    for (const d of icon.paths) {
      const path = doc.createElementNS(SVG, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
  } else {
    const dot = doc.createElementNS(SVG, 'circle');
    dot.setAttribute('cx', '8');
    dot.setAttribute('cy', '8');
    dot.setAttribute('r', '1.25');
    dot.setAttribute('class', 'file-icon-dot');
    svg.append(dot);
  }
  return svg;
}
