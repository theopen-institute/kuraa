// The drawer swiped (0342): at a phone's width navigation is a drawer (0294) beneath the page, which goes aside from over
// it (1037). It is opened by a finger drawn in from the window's left edge, and closed by one drawn back to the left over
// it, or over the page dimmed beside it, as apps do; or by one drawn to the right anywhere on the page (1024), but where a finger moved sideways is something
// else's: text being typed in or selected, a field or a slider, what scrolls sideways, what takes such moves itself
// (`takesSideways`). The page follows the finger; let go, it opens if it was drawn more than half out or flicked out, and
// closes otherwise (and the other way round). The button at the page's top left and a press on the page dimmed still do it.
//
// Touch events, not pointer events: once a sideways swipe is told apart from a scroll (its first move more across than
// up or down), the page is kept from scrolling under it, which only a touch's moves can do (a pointer's are cancelled
// as the page begins to scroll). A finger that moves up or down first is a scroll, and left alone. A swipe given up (a
// second finger put down, or the finger taken by the system's own gesture) leaves the drawer as it was before it.

/** How near the left edge a finger draws the drawer out whatever it lands on, but what takes its own touches (px). */
const EDGE = 24;
/** Away from the edge, how much more across than up or down a swipe must be: a scroll goes a little sideways too. */
const ACROSS = 2;
/** Away from the edge, moved within this long of landing (ms): a finger held first is a selection's, or a menu's. */
const AT_ONCE = 300;
/** Moved this far before it is told whether it is a swipe (px). */
const DECIDE = 8;
/** Faster than this as it is let go, it goes where it was flicked, however far it was drawn (px a ms). */
const FLICK = 0.4;
/** A finger's speed is measured over at least this long (ms). */
const FRAME_MS = 16;

/** Whether an element leaves sideways moves to the page, by its `touch-action` (`pan-y` alone, or `none`, says they are its own). */
const leavesSideways = (action: string) => /auto|manipulation|pan-x|pan-right/.test(action);

/**
 * Whether a finger moved sideways on `target` is something else's than the drawer's (1024): a field's or a slider's, text
 * being typed in (it moves the cursor; the keyboard up, as the text of a document just opened has the focus already), a page with something selected (it moves the selection's ends), what scrolls
 * sideways, wherever it is scrolled to (a wide table, a line of code, the tabs), and what takes such moves itself.
 */
export function takesSideways(target: Element): boolean {
  if (target.closest('input, textarea, select, [role="slider"]')) return true;
  const doc = target.ownerDocument;
  const focused = doc.activeElement;
  const typing = doc.documentElement.classList.contains('keyboard');
  if (typing && focused instanceof HTMLElement && focused.isContentEditable && focused.contains(target)) return true;
  if (doc.getSelection()?.isCollapsed === false) return true;
  for (let el: Element | null = target; el && el !== doc.documentElement; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (!leavesSideways(style.touchAction || 'auto')) return true;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(style.overflowX)) return true;
  }
  return false;
}

export interface DrawerSwipeContext {
  /** Whether navigation is a drawer now (a phone's width, with a layout that draws it). */
  enabled: () => boolean;
  /** Whether the drawer is open. */
  open: () => boolean;
  setOpen: (open: boolean) => void;
  /** A swipe let go of, the drawer settling open or closed (what is felt as it opens: haptics). */
  settled?: (open: boolean) => void;
  /** The drawer's own element (the layout's, inside `.layout-area`), which lies beneath the page (1037). */
  drawer: () => HTMLElement | null;
  /** What dims the page beside the drawer. */
  scrim: () => HTMLElement | null;
  /** All that goes aside from over the drawer: the page, what lies over it, and what dims it. */
  page: () => Iterable<HTMLElement>;
}

/** Swipes that open and close the drawer, on `root`'s page from now on; the function given stops it. */
export function drawerSwipe(ctx: DrawerSwipeContext, root: Document = document): () => void {
  /** A finger being followed: where it landed, whether it opens or closes, and, once told, whether it is a swipe. */
  let finger: { id: number; x: number; y: number; t: number; opening: boolean; on: Element | null; swipe: boolean | null; width: number; last: { x: number; t: number }; speed: number } | null = null;

  /**
   * The page drawn `x` aside from over the drawer (0 closed, its width open), following the finger: its own transitions
   * off meanwhile. In 3D, as WebKit then moves it as it was painted, and paints nothing again at each move.
   */
  function draw(x: number) {
    const el = ctx.drawer();
    if (!el || !finger) return;
    el.style.visibility = 'visible';
    for (const part of ctx.page()) {
      part.style.transition = 'none';
      part.style.transform = `translate3d(${x}px, 0, 0)`;
    }
    const scrim = ctx.scrim();
    if (scrim) scrim.style.opacity = String(x / finger.width);
  }

  /** The finger's drawing let go of: the page's place the stylesheet's again, which moves it there. */
  function release() {
    const el = ctx.drawer();
    if (el) el.style.visibility = '';
    for (const part of ctx.page()) {
      part.style.transition = '';
      part.style.transform = '';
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
    // Closed: a finger landing at the left edge, or anywhere on the page (told apart as it moves). Open: one landing on
    // the drawer or the page dimmed beside it.
    // Not in a dialog over the page (Settings), nor in a component's window at its foot (a sheet, 0679): the drawer is
    // behind them, and a swipe there is theirs (0992).
    if (target instanceof Element && target.closest('dialog, .window-popover')) return;
    // Not from what takes its own touches (touch-action: none, as an image's resize handle near the edge does): the
    // finger is theirs.
    if (!open && target instanceof Element && getComputedStyle(target).touchAction === 'none') return;
    if (open && !(target && (drawer?.contains(target) || ctx.scrim()?.contains(target)))) return;
    const width = drawer?.getBoundingClientRect().width || 320;
    const away = !open && t.clientX > EDGE;
    if (away && !(target instanceof Element)) return;
    finger = { id: t.identifier, x: t.clientX, y: t.clientY, t: e.timeStamp, opening: !open, on: away ? (target as Element) : null, swipe: null, width, last: { x: t.clientX, t: e.timeStamp }, speed: 0 };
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
      // Away from the edge, one plainly across, made at once, where nothing else takes it: asked only now, as it
      // measures the page.
      if (finger.swipe && finger.on) finger.swipe = dx > ACROSS * Math.abs(dy) && e.timeStamp - finger.t < AT_ONCE && !takesSideways(finger.on);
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
    const x = Math.min(finger.width, Math.max(0, finger.opening ? dx : finger.width + dx));
    // Opening: the drawer shown (its state open) as soon as it is drawn, so it is there beneath the page.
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
