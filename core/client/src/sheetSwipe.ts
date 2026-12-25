// A sheet drawn down to close it (0345). Below 900px a side panel, the history or the inspector is a sheet over the
// page's lower part (0294), closed by its ×; now also, as a phone's sheets are, by a finger drawn down from its head.
// The sheet follows the finger; let go, it closes if drawn down more than a third of its height or flicked down, and
// otherwise goes back. A finger that moves across first is left alone (the head's buttons, a scroll of its own).
//
// Touch events, as the drawer's (drawerSwipe.ts): once the move is told to be downward, nothing under it scrolls.

/** Moved this far before it is told whether it is a swipe (px). */
const DECIDE = 8;
/** Faster than this downward as it is let go, it closes, however far it was drawn (px a ms). */
const FLICK = 0.4;
/** A finger's speed is measured over at least this long (ms). */
const FRAME_MS = 16;
/** How long the sheet takes to go, or to come back (ms). */
const SETTLE_MS = 180;

export interface SheetSwipeContext {
  /** Whether the panel is a sheet now (narrower than 900px). */
  enabled: () => boolean;
  /** Close it, as its × does. */
  close: () => void;
  /** Where on `head` one may begin (1026: a peek's, whose head is drawn over its document's top line); not given, anywhere. */
  from?: (y: number) => boolean;
}

/** Swipes down that close `sheet`, begun on `head`; the function given stops it. */
export function sheetSwipe(sheet: HTMLElement, head: HTMLElement, ctx: SheetSwipeContext): () => void {
  const view = sheet.ownerDocument.defaultView ?? window;
  let finger: { id: number; x: number; y: number; swipe: boolean | null; last: { y: number; t: number }; speed: number } | null = null;
  let settling = 0;
  const still = () => view.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clear() {
    sheet.style.transform = '';
    sheet.style.transition = '';
  }

  const start = (e: TouchEvent) => {
    if (finger || e.touches.length !== 1 || !ctx.enabled()) return;
    const t = e.touches[0]!;
    if (ctx.from && !ctx.from(t.clientY)) return;
    finger = { id: t.identifier, x: t.clientX, y: t.clientY, swipe: null, last: { y: t.clientY, t: e.timeStamp }, speed: 0 };
  };
  const move = (e: TouchEvent) => {
    if (!finger) return;
    const t = [...e.changedTouches].find((x) => x.identifier === finger!.id);
    if (!t) return;
    const dx = t.clientX - finger.x;
    const dy = t.clientY - finger.y;
    if (finger.swipe === null) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      finger.swipe = dy > 0 && dy > Math.abs(dx);
      if (!finger.swipe) {
        finger = null;
        return;
      }
      view.clearTimeout(settling);
      sheet.style.transition = 'none';
    }
    e.preventDefault();
    const dt = e.timeStamp - finger.last.t;
    if (dt >= FRAME_MS) {
      finger.speed = (t.clientY - finger.last.y) / dt;
      finger.last = { y: t.clientY, t: e.timeStamp };
    }
    sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
  };
  const end = (e: TouchEvent) => {
    if (!finger) return;
    const t = [...e.changedTouches].find((x) => x.identifier === finger!.id);
    if (!t) return;
    const f = finger;
    finger = null;
    if (!f.swipe) return;
    // The lift that ends a swipe is no tap on what it is over (the head's ×).
    if (e.cancelable) e.preventDefault();
    const dy = Math.max(0, t.clientY - f.y);
    const closing = e.type === 'touchend' && (dy > sheet.offsetHeight / 3 || f.speed > FLICK);
    if (still()) {
      clear();
      if (closing) ctx.close();
      return;
    }
    sheet.style.transition = `transform ${SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
    sheet.style.transform = closing ? 'translateY(100%)' : '';
    settling = view.setTimeout(() => {
      clear();
      if (closing) ctx.close();
    }, SETTLE_MS);
  };

  const passive = { passive: true } as const;
  const active = { passive: false } as const;
  head.addEventListener('touchstart', start, passive);
  head.addEventListener('touchmove', move, active);
  head.addEventListener('touchend', end, active);
  head.addEventListener('touchcancel', end, active);
  return () => {
    view.clearTimeout(settling);
    head.removeEventListener('touchstart', start);
    head.removeEventListener('touchmove', move);
    head.removeEventListener('touchend', end);
    head.removeEventListener('touchcancel', end);
    clear();
  };
}
