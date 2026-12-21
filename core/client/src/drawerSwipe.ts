// The drawer swiped (0342): at a phone's width navigation is a drawer over the page (0294), opened by a finger drawn in
// from the window's left edge and closed by one drawn back to the left over it (or over the page dimmed behind it), as
// apps do. The drawer follows the finger; let go, it opens if it was drawn more than half out or flicked out, and
// closes otherwise (and the other way round). The button at the lower left and a press on the page dimmed still do it.
//
// Touch events, not pointer events: once a sideways swipe is told apart from a scroll (its first move more across than
// up or down), the page is kept from scrolling under it, which only a touch's moves can do (a pointer's are cancelled
// as the page begins to scroll). A finger that moves up or down first is a scroll, and left alone. A swipe given up (a
// second finger put down, or the finger taken by the system's own gesture) leaves the drawer as it was before it.

/** How near the left edge a finger must land to draw the drawer out (px). */
const EDGE = 24;
/** Moved this far before it is told whether it is a swipe (px). */
const DECIDE = 8;
/** Faster than this as it is let go, it goes where it was flicked, however far it was drawn (px a ms). */
const FLICK = 0.4;
/** A finger's speed is measured over at least this long (ms). */
const FRAME_MS = 16;

export interface DrawerSwipeContext {
  /** Whether navigation is a drawer now (a phone's width, with a layout that draws it). */
  enabled: () => boolean;
  /** Whether the drawer is open. */
  open: () => boolean;
  setOpen: (open: boolean) => void;
  /** A swipe let go of, the drawer settling open or closed (what is felt as it opens: haptics). */
  settled?: (open: boolean) => void;
  /** The drawer's own element (the layout's, inside `.layout-area`), and the page dimmed behind it, if drawn. */
  drawer: () => HTMLElement | null;
  scrim: () => HTMLElement | null;
}

/** Swipes that open and close the drawer, on `root`'s page from now on; the function given stops it. */
export function drawerSwipe(ctx: DrawerSwipeContext, root: Document = document): () => void {
  /** A finger being followed: where it landed, whether it opens or closes, and, once told, whether it is a swipe. */
  let finger: { id: number; x: number; y: number; opening: boolean; swipe: boolean | null; width: number; last: { x: number; t: number }; speed: number } | null = null;

  /** The drawer drawn at `x` (0 open, -width closed), following the finger: its own transition off meanwhile. */
  function draw(x: number) {
    const el = ctx.drawer();
    if (!el || !finger) return;
    el.style.transition = 'none';
    el.style.visibility = 'visible';
    el.style.transform = `translateX(${x}px)`;
    const scrim = ctx.scrim();
    if (scrim) scrim.style.opacity = String(1 + x / finger.width);
  }

  /** The finger's drawing let go of: the drawer's place the stylesheet's again, which moves it there. */
  function release() {
    const el = ctx.drawer();
    if (el) {
      el.style.transition = '';
      el.style.visibility = '';
      el.style.transform = '';
    }
    const scrim = ctx.scrim();
    if (scrim) scrim.style.opacity = '';
  }

  const touchOf = (e: TouchEvent) => finger && [...e.changedTouches].find((t) => t.identifier === finger!.id);

  /** The finger no longer followed, and the drawer, if it was being drawn, back where it was before it. */
  function abandon() {
    const f = finger;
    finger = null;
    if (!f?.swipe) return;
    release();
    if (ctx.open() !== !f.opening) ctx.setOpen(!f.opening);
  }

  const start = (e: TouchEvent) => {
    // A second finger put down: a pinch or a slip, not this swipe.
    abandon();
    if (!ctx.enabled() || e.touches.length !== 1) return;
    const t = e.changedTouches[0]!;
    const open = ctx.open();
    const target = e.target instanceof Node ? e.target : null;
    const drawer = ctx.drawer();
    // Closed: a finger landing at the left edge. Open: one landing on the drawer or the page dimmed behind it.
    if (!open && t.clientX > EDGE) return;
    // Not in a dialog over the page (Settings), nor in a component's window at its foot (a sheet, 0679): the drawer is
    // behind them, and a swipe there is theirs (0992).
    if (target instanceof Element && target.closest('dialog, .window-popover')) return;
    // Not from what takes its own touches (touch-action: none, as an image's resize handle near the edge does): the
    // finger is theirs.
    if (!open && target instanceof Element && getComputedStyle(target).touchAction === 'none') return;
    if (open && !(target && (drawer?.contains(target) || ctx.scrim()?.contains(target)))) return;
    const width = drawer?.getBoundingClientRect().width || 320;
    finger = { id: t.identifier, x: t.clientX, y: t.clientY, opening: !open, swipe: null, width, last: { x: t.clientX, t: e.timeStamp }, speed: 0 };
  };

  const move = (e: TouchEvent) => {
    const t = touchOf(e);
    if (!t || !finger) return;
    const dx = t.clientX - finger.x;
    const dy = t.clientY - finger.y;
    if (finger.swipe === null) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      // A swipe the way the drawer goes, more across than up or down; anything else is a scroll, left to the page.
      finger.swipe = Math.abs(dx) > Math.abs(dy) && (finger.opening ? dx > 0 : dx < 0);
      if (!finger.swipe) {
        finger = null;
        return;
      }
    }
    if (!finger.swipe) return;
    // The finger's moves the drawer's alone, not also what it landed on: a book's page turned under it (an EPUB's,
    // which follows a finger's moves of its own).
    e.preventDefault();
    e.stopPropagation();
    // Its speed over a frame's time at least: two moves a moment apart are no flick.
    const dt = e.timeStamp - finger.last.t;
    if (dt >= FRAME_MS) {
      finger.speed = (t.clientX - finger.last.x) / dt;
      finger.last = { x: t.clientX, t: e.timeStamp };
    }
    const x = finger.opening ? Math.min(0, -finger.width + dx) : Math.min(0, Math.max(-finger.width, dx));
    // Opening: the drawer shown (its state open) as soon as it is drawn, so it is there to follow the finger.
    if (finger.opening && !ctx.open()) ctx.setOpen(true);
    draw(x);
  };

  const end = (e: TouchEvent) => {
    const t = touchOf(e);
    if (!t || !finger) return;
    // Taken by the system (its own swipe from the edge, a call): not let go of, so nothing is settled by it.
    if (e.type === 'touchcancel') return abandon();
    const f = finger;
    finger = null;
    if (!f.swipe) return;
    const dx = t.clientX - f.x;
    const drawn = f.opening ? dx / f.width : 1 + dx / f.width;
    const open = Math.abs(f.speed) > FLICK ? f.speed > 0 : drawn > 0.5;
    release();
    const was = !f.opening;
    if (ctx.open() !== open) ctx.setOpen(open);
    if (open !== was) ctx.settled?.(open);
    // A swipe is no tap: the click a platform might make of it on what it ended over goes nowhere.
    e.preventDefault();
    e.stopPropagation();
  };

  const options = { capture: true, passive: false } as const;
  root.addEventListener('touchstart', start, { capture: true, passive: true });
  root.addEventListener('touchmove', move, options);
  root.addEventListener('touchend', end, options);
  root.addEventListener('touchcancel', end, options);
  return () => {
    finger = null;
    root.removeEventListener('touchstart', start, { capture: true });
    root.removeEventListener('touchmove', move, { capture: true });
    root.removeEventListener('touchend', end, { capture: true });
    root.removeEventListener('touchcancel', end, { capture: true });
  };
}
