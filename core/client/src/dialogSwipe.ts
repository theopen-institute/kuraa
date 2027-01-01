// Back in a dialog by a swipe (0992): on a touch screen, a finger drawn in from the dialog's left edge goes back out of
// the page shown in it (a section of Settings, a person in Settings › Workspace, …), as phones' own
// settings do and as its ‹ link does: the last of those links shown (`.subpanel-back`, or a button marked
// `data-back`), the one a mouse's back button presses (ModalDialog.vue). The page follows the finger; let go far
// enough in, or flicked, it goes back, and otherwise slides back where it was. Where no ‹ link is shown (Settings' list
// of sections) a finger at the edge is left alone.
//
// Touch events, as the drawer's (drawerSwipe.ts): once the move is told to be sideways, nothing under it scrolls.

/** How near the dialog's left edge a finger must land (px). */
const EDGE = 24;
/** Moved this far before it is told whether it is a swipe (px). */
const DECIDE = 8;
/** Drawn this far in, it goes back when let go (px). */
const FAR = 80;
/** Faster than this as it is let go, it goes back however far it was drawn (px a ms). */
const FLICK = 0.4;
/** A finger's speed is measured over at least this long (ms). */
const FRAME_MS = 16;

/** The ‹ link a dialog's page shows to go back out of it, the last of them shown; null where there is none. */
export function backLink(root: ParentNode): HTMLButtonElement | null {
  return backLinks(root).at(-1) ?? null;
}

/** Every such link shown, outermost first: a page within a page has one for each. */
export function backLinks(root: ParentNode): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('.subpanel-back, [data-back]')].filter((b) => !b.disabled && b.getClientRects().length > 0);
}

/** Swipes back in `dialog` from now on; the function given stops it. */
export function dialogSwipe(dialog: HTMLDialogElement): () => void {
  let finger: { id: number; x: number; y: number; swipe: boolean | null; page: HTMLElement; last: { x: number; t: number }; speed: number } | null = null;

  /** The box drawn in the dialog (its first element), which follows the finger. */
  const page = () => dialog.firstElementChild instanceof HTMLElement ? dialog.firstElementChild : null;
  const touchOf = (e: TouchEvent) => finger && [...e.changedTouches].find((t) => t.identifier === finger!.id);

  /** The page put back where the stylesheet has it, sliding there unless it went back (`gone`). */
  function release(el: HTMLElement, gone: boolean) {
    el.style.transition = gone ? '' : 'transform 160ms cubic-bezier(0.2, 0, 0, 1)';
    el.style.transform = '';
    if (!gone) el.addEventListener('transitionend', () => (el.style.transition = ''), { once: true });
  }

  const start = (e: TouchEvent) => {
    // A second finger put down: a pinch or a slip, not this swipe, and the page slides back where it was.
    if (finger?.swipe) release(finger.page, false);
    finger = null;
    if (e.touches.length !== 1) return;
    const t = e.changedTouches[0]!;
    const el = page();
    if (!el || !backLink(dialog)) return;
    if (t.clientX - el.getBoundingClientRect().left > EDGE) return;
    // Not from what takes its own touches (touch-action: none, a slider's or a handle's).
    const target = e.target instanceof Element ? e.target : null;
    if (target && getComputedStyle(target).touchAction === 'none') return;
    finger = { id: t.identifier, x: t.clientX, y: t.clientY, swipe: null, page: el, last: { x: t.clientX, t: e.timeStamp }, speed: 0 };
  };

  const move = (e: TouchEvent) => {
    const t = touchOf(e);
    if (!t || !finger) return;
    const dx = t.clientX - finger.x;
    const dy = t.clientY - finger.y;
    if (finger.swipe === null) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      // Rightward and more across than up or down; anything else is a scroll, left to the page.
      finger.swipe = dx > 0 && Math.abs(dx) > Math.abs(dy);
      if (!finger.swipe) {
        finger = null;
        return;
      }
    }
    e.preventDefault();
    const dt = e.timeStamp - finger.last.t;
    if (dt >= FRAME_MS) {
      finger.speed = (t.clientX - finger.last.x) / dt;
      finger.last = { x: t.clientX, t: e.timeStamp };
    }
    finger.page.style.transition = 'none';
    finger.page.style.transform = `translateX(${Math.max(0, dx)}px)`;
  };

  const end = (e: TouchEvent) => {
    const t = touchOf(e);
    if (!t || !finger) return;
    const f = finger;
    finger = null;
    if (!f.swipe) return;
    const dx = t.clientX - f.x;
    const back = e.type === 'touchend' && (f.speed > FLICK || (dx > FAR && f.speed >= 0));
    release(f.page, back);
    if (back) backLink(dialog)?.click();
    // A swipe is no tap: the click a platform might make of it on what it ended over goes nowhere.
    if (e.type === 'touchend') e.preventDefault();
  };

  const options = { capture: true, passive: false } as const;
  dialog.addEventListener('touchstart', start, { capture: true, passive: true });
  dialog.addEventListener('touchmove', move, options);
  dialog.addEventListener('touchend', end, options);
  dialog.addEventListener('touchcancel', end, options);
  return () => {
    finger = null;
    dialog.removeEventListener('touchstart', start, { capture: true });
    dialog.removeEventListener('touchmove', move, { capture: true });
    dialog.removeEventListener('touchend', end, { capture: true });
    dialog.removeEventListener('touchcancel', end, { capture: true });
  };
}
