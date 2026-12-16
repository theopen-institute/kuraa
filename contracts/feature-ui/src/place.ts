// A box put by a place on screen, by Floating UI (the library reka-ui's menus are placed by, 0345): below what it is by,
// above where there is no room below, kept inside the window, no taller than the room there is; and placed again as
// what it is by moves, the page scrolls or is resized, or the box grows (0497). The window's popovers, and the boxes a
// component draws itself by the text (a code's box, a table's menu, the citation picker), are placed by it, so that
// none writes its own sums.
import { autoUpdate, computePosition, flip, offset, shift, size, type VirtualElement } from '@floating-ui/dom';

/**
 * What a box is put by: an element, a point of the page (in CSS pixels from its top left), or a line of text (`left` at
 * its start, below its `bottom`, else above its `top`).
 * @since feature-ui 0.4
 */
export type PlaceAt = Element | { x: number; y: number } | { left: number; top: number; bottom: number };

/**
 * How a box is put (`placeBy`).
 * @since feature-ui 0.4
 */
export interface PlaceOptions {
  /** Between it and what it is by, in pixels: 4 where not said. */
  gap?: number;
  /** Kept this far inside the window's edges, in pixels: 8 where not said. */
  margin?: number;
  /** Placed again as things move (true where not said); false: placed once (a menu that closes as the page scrolls). */
  follow?: boolean;
}

/**
 * A box placed: placed again now (`move`: what it is by moved, and nothing it hears says so), and no longer followed
 * (`stop`, as it closes).
 * @since feature-ui 0.4
 */
export interface Placed {
  move(): void;
  stop(): void;
}

const isElement = (at: unknown): at is Element => typeof Element !== 'undefined' && at instanceof Element;

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height });

/** A place as Floating UI reads one: an element's box as it is when asked, else the point's or the line's. */
function reference(at: () => PlaceAt | null): VirtualElement {
  return {
    getBoundingClientRect() {
      const a = at();
      if (!a) return rect(0, 0, 0, 0);
      if (isElement(a)) return a.getBoundingClientRect();
      if ('x' in a) return rect(a.x, a.y, 0, 0);
      return rect(a.left, a.top, 0, Math.max(0, a.bottom - a.top));
    },
  };
}

/**
 * Put `box` (fixed on the page, `position: fixed`) by `at`: under its left edge, above it where there is no room below,
 * shifted to stay inside the window, and no taller than the room there is where its own style sets no `max-height`
 * (`--kuraa-room` says that room, for a style of its own to read). `at` a function: asked each time it is placed (what
 * it is by may move; null leaves it by what it was by). Placed again, but for `follow: false`, as the page scrolls
 * (anywhere) or is resized, as the box grows, and as the element it is by moves or changes size, until `stop`.
 * @since feature-ui 0.4
 */
export function placeBy(box: HTMLElement, at: PlaceAt | (() => PlaceAt | null), o: PlaceOptions = {}): Placed {
  const gap = o.gap ?? 4;
  const margin = o.margin ?? 8;
  const asked = typeof at === 'function' ? at : () => at;
  // What it was last put by: asked once each time it is placed.
  let last: PlaceAt | null = null;
  const ref = reference(() => last);
  // Its own style's limit kept, where it has one; else the room there is.
  const ownLimit = getComputedStyle(box).maxHeight !== 'none';
  let stopped = false;
  const place = () => {
    if (stopped) return;
    last = asked() ?? last;
    if (!last) return;
    if (!box.style.left) {
      // Under it at once (Floating UI answers a moment later, before the page is drawn): not at the window's corner
      // while focus goes in.
      const r = ref.getBoundingClientRect();
      box.style.left = `${r.left}px`;
      box.style.top = `${r.bottom + gap}px`;
    }
    void computePosition(ref, box, {
      strategy: 'fixed',
      placement: 'bottom-start',
      middleware: [
        offset(gap),
        flip({ padding: margin, fallbackPlacements: ['top-start'] }),
        shift({ padding: margin }),
        size({
          padding: margin,
          apply({ availableHeight }) {
            const room = `${Math.max(0, Math.floor(availableHeight))}px`;
            box.style.setProperty('--kuraa-room', room);
            if (ownLimit) return;
            box.style.maxHeight = room;
            // Scrolled within, rather than spilling out, where it is taller than that.
            if (box.scrollHeight > availableHeight && getComputedStyle(box).overflowY === 'visible') box.style.overflowY = 'auto';
          },
        }),
      ],
    }).then(({ x, y }) => {
      if (stopped) return;
      box.style.left = `${x}px`;
      box.style.top = `${y}px`;
    });
  };
  place();
  if (o.follow === false) return { move: place, stop: () => void (stopped = true) };
  // Floating UI hears the scrolling of what holds an element it is by; a point or a line (or a function, which may
  // give either) says nothing of what holds it, so any scroll on the page is heard, but the box's own.
  const still = isElement(at) ? at : null;
  const scrolled = (e: Event) => {
    if (e.target instanceof Node && box.contains(e.target)) return;
    place();
  };
  if (!still) window.addEventListener('scroll', scrolled, true);
  const unfollow = autoUpdate(still ?? ref, box, place);
  return {
    move: place,
    stop() {
      if (stopped) return;
      stopped = true;
      unfollow();
      if (!still) window.removeEventListener('scroll', scrolled, true);
    },
  };
}
