// The places in a picture, as its view offers them (1152; FilePlaces, 0202): it has no text, and its places are areas of
// it, in parts of its width and height, or a spot. One is chosen by a click (a spot) or, with a mouse or a pen, a drag
// (an area): a finger's drag moves the picture; or by keys (1156): Enter puts a spot in the middle of what is shown, the
// arrows move it, and with Shift make it an area. Only while something listens, as where comments are on. What is marked
// is drawn over the picture by its view (ImageFile.vue), larger and smaller with it.
import { shallowRef } from 'vue';
import type { AreaMark, FileArea, FilePlaces } from '@kuraa-writer/format-kit';

/** How far a press moves before it is a drag, in the screen's pixels. */
const DRAG = 4;

/** How far an arrow moves what is chosen, in parts of the picture; and which way each goes. */
const STEP = 0.01;
const ARROWS: { readonly [key: string]: readonly [number, number] } = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

const within = (n: number) => Math.min(1, Math.max(0, n));

/** The point of a picture under a point of the screen, in parts of it; one outside it, at its nearest edge. */
export function pointIn(box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, at: { x: number; y: number }): { x: number; y: number } {
  return { x: within((at.x - box.left) / box.width), y: within((at.y - box.top) / box.height) };
}

/** The area between two points, whichever way it was drawn. */
export function between(a: { x: number; y: number }, b: { x: number; y: number }): FileArea {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** An area's place over the picture, as its style: a spot's has no size of its own. */
export const styleOf = (a: FileArea) => ({ left: `${a.x * 100}%`, top: `${a.y * 100}%`, ...(a.w || a.h ? { width: `${a.w * 100}%`, height: `${a.h * 100}%` } : {}) });

/** The places of the picture drawn in `picture`, scrolled in `pane`. */
export function pictureAreas(picture: () => HTMLElement | null, pane: () => HTMLElement | null) {
  const marks = shallowRef<ReadonlyMap<string, AreaMark[]>>(new Map());
  const chosen = shallowRef<FileArea | null>(null);
  const choosing = new Set<(area: FileArea | null, rect: DOMRect | null) => void>();
  const clicks = new Set<(layer: string, id: string, rect: DOMRect) => void>();
  const on = <T>(all: Set<T>, fn: T) => {
    all.add(fn);
    return () => void all.delete(fn);
  };

  function rectOf(a: FileArea): DOMRect | null {
    const box = picture()?.getBoundingClientRect();
    return box ? new DOMRect(box.left + a.x * box.width, box.top + a.y * box.height, a.w * box.width, a.h * box.height) : null;
  }
  const tell = () => {
    for (const fn of [...choosing]) fn(chosen.value, chosen.value && rectOf(chosen.value));
  };
  function choose(area: FileArea | null) {
    if (!area && !chosen.value) return;
    chosen.value = area;
    tell();
  }

  /** Where a press began, and whether it has become a drag. */
  let press: { x: number; y: number; id: number; dragged: boolean } | null = null;
  let dragged = false;
  function down(e: PointerEvent) {
    dragged = false;
    press = e.button === 0 && e.pointerType !== 'touch' && choosing.size ? { x: e.clientX, y: e.clientY, id: e.pointerId, dragged: false } : null;
  }
  function move(e: PointerEvent) {
    const el = picture();
    if (!press || press.id !== e.pointerId || !el) return;
    if (!press.dragged) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG) return;
      press.dragged = true;
      // The drag's own from here on, outside the picture too.
      el.setPointerCapture(e.pointerId);
      choose(null);
    }
    const box = el.getBoundingClientRect();
    chosen.value = between(pointIn(box, press), pointIn(box, { x: e.clientX, y: e.clientY }));
  }
  function up() {
    dragged = !!press?.dragged;
    press = null;
    if (dragged) tell();
  }
  /** A spot chosen; or, one chosen already, no longer. A drag's own click is not one. */
  function click(e: MouseEvent) {
    const el = picture();
    if (dragged || !choosing.size || !el) return void (dragged = false);
    choose(chosen.value ? null : { ...pointIn(el.getBoundingClientRect(), { x: e.clientX, y: e.clientY }), w: 0, h: 0 });
  }

  /** A place chosen, or moved, by a key (1156); whether the key was one of these. */
  function byKey(e: Pick<KeyboardEvent, 'key' | 'shiftKey'>): boolean {
    const a = chosen.value;
    const way = ARROWS[e.key];
    if (!choosing.size) return false;
    if (e.key === 'Enter' && !a) {
      const box = picture()?.getBoundingClientRect();
      const seen = pane()?.getBoundingClientRect();
      if (!box || !seen) return false;
      const middle = (from: number, to: number, start: number, end: number) => (Math.max(from, start) + Math.min(to, end)) / 2;
      choose({ ...pointIn(box, { x: middle(box.left, box.right, seen.left, seen.right), y: middle(box.top, box.bottom, seen.top, seen.bottom) }), w: 0, h: 0 });
      return true;
    }
    if (!a || !way) return false;
    const [dx, dy] = way;
    const moved = e.shiftKey
      ? { ...a, w: Math.min(1 - a.x, Math.max(0, a.w + dx)), h: Math.min(1 - a.y, Math.max(0, a.h + dy)) }
      : { ...a, x: Math.min(1 - a.w, Math.max(0, a.x + dx)), y: Math.min(1 - a.h, Math.max(0, a.y + dy)) };
    choose(moved);
    places.areas!.reveal(moved);
    return true;
  }

  const places: FilePlaces = {
    text: '',
    fragment: () => null,
    selection: () => null,
    onSelection: () => () => undefined,
    clearSelection: () => undefined,
    mark: () => undefined,
    onMarkClick: (fn) => on(clicks, fn),
    reveal: () => undefined,
    markRect: (layer, id) => {
      const m = marks.value.get(layer)?.find((x) => x.id === id);
      return m ? rectOf(m.area) : null;
    },
    areas: {
      onChoose: (fn) => on(choosing, fn),
      choose,
      mark: (layer, list) => {
        marks.value = new Map(marks.value).set(layer, list);
      },
      reveal: (area) => {
        const at = rectOf(area);
        const el = pane();
        const box = el?.getBoundingClientRect();
        if (!at || !el || !box) return;
        if (at.left >= box.left && at.right <= box.right && at.top >= box.top && at.bottom <= box.bottom) return;
        el.scrollBy(at.left + at.width / 2 - box.left - box.width / 2, at.top + at.height / 2 - box.top - box.height / 2);
      },
    },
  };
  return {
    places, marks, chosen, down, move, up, click, choose, byKey,
    /** The picture drawn at another size, or elsewhere: what is chosen is told again, where it now is. */
    moved: () => {
      if (chosen.value && !press) tell();
    },
    clicked: (layer: string, mark: AreaMark) => {
      const rect = rectOf(mark.area);
      if (rect) for (const fn of [...clicks]) fn(layer, mark.id, rect);
    },
  };
}
