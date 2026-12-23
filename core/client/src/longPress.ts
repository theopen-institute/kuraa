// A long press does what a right-click does (0221's step 6, 0309). A touch held still for HOLD_MS gives what was
// pressed a `contextmenu` event, as a right-click would, at the finger: every menu Kuraa opens on a right-click (a
// file's in the tree or a folder's view, a tab's, a row of a set's, the ＋ button's) opens on a long press, with no
// handler of its own. iOS sends no `contextmenu` for a long press; Android does, and then this sends none.
//
// Taken (the event's default prevented, as every menu's handler does), the rest of that press is the menu's: the
// finger lifted is neither a click on what was pressed nor a choice of the menu's item under it (Reka UI's items are
// chosen as a pointer is let go over them). Not taken, nothing more is done: the system's own long press goes on.
//
// Not in what is edited (a document's text, a field): a long press there is how iOS selects a word and moves the
// cursor. Nor where the finger moved more than SLOP first (a scroll, a drag), nor with more than one finger.
//
// A press that is a menu's is the menu's alone (0342): WebKit's own long press, which comes at about the same time, is
// turned away: the word under the finger not selected (`selectstart`), the row not lifted for a drag (`dragstart`).
// Whichever comes first: WebKit's beginning before HOLD_MS asks for the menu then, and the system's goes on only where
// nothing took it (a corkboard's card, which has no menu, is still lifted and dragged). Heard on the window, as the
// page's first listener (installed before the app is drawn), and stopped there: a drag library listening on the window
// would otherwise begin a drag of its own (the drawer put away, for a drop on the page).
//
// Held and then moved (0347), a press whose menu opened drags what was pressed, as iOS does: the menu goes, and the
// finger's moves are a drag of the draggable it was on (a row of the file tree or of a set, a pane's tab), made by
// `touchDrag` of the browser's drag events, its own having been turned away for the menu. Meanwhile the page does not
// scroll under the finger (its `touchmove`s taken), and the finger's pointer moves go to no one else: the drag library
// takes a pointer's move as a sign that its drag is over.
//
// A menu the system draws (1017: an iPhone's) takes the finger as it opens, and no drag could follow. So where what is
// pressed can be dragged, `pressSettled` says when the press is a menu's for good (let go, or held STILL_MS more), or
// that it became a drag, and no menu is to open.
//
// A press taken by a menu is said on the page (`LONG_PRESS_MENU`, on `root`): a moment a person may feel (0369, step 4:
// haptics), as a phone's own long press is felt.
import { touchDrag, type TouchDrag } from './touchDrag.js';

/** Said on the document when a long press opened a menu. */
export const LONG_PRESS_MENU = 'kuraa-long-press-menu';

const HOLD_MS = 450;
const SLOP = 10;
/** A press that is a menu's, held still this much longer, is no drag: the system's menu opens under the finger. */
const STILL_MS = 350;

/** The press that is a menu's now, on something that can be dragged, until it is told which it is. */
let settling: { which: Promise<boolean>; settle: (menu: boolean) => void } | null = null;
/** Whether the press a menu is being opened for is the menu's (false: it became a drag); null where nothing is to be waited for. */
export const pressSettled = (): Promise<boolean> | null => settling?.which ?? null;

/** Where a long press is the system's: text being edited. */
function edited(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** Long presses turned into `contextmenu` events, on `root`'s page from now on; the function given stops it. */
export function longPress(root: Document = document): () => void {
  const view = root.defaultView ?? window;
  let held: { x: number; y: number; screenX: number; screenY: number; id: number; target: Element } | null = null;
  let timer = 0;
  /** The pointer whose press became a menu's: its moves, its letting go and its click go no further. */
  let swallowing: number | null = null;
  let swallowedUntil = 0;
  /** Where the press that is a menu's was, and what it pressed: moved from there, what it pressed is dragged. */
  let pressed: { x: number; y: number; target: Element } | null = null;
  /** The drag the press became, once moved (null if it is none, or not yet; false if what it pressed drags not). */
  let dragging: TouchDrag | null | false = null;
  /** The drag the press became being begun: its `dragstart` is the press's, not WebKit's. */
  let beginning = false;

  const cancel = () => {
    view.clearTimeout(timer);
    held = null;
  };

  /** Whether the press now is a menu's (asked for now if it was still being held): what WebKit begins on it, turned away. */
  function menus(): boolean {
    if (held) {
      view.clearTimeout(timer);
      fire();
    }
    return swallowing !== null;
  }

  function fire() {
    const h = held;
    held = null;
    if (!h || !h.target.isConnected) return;
    const menu = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: h.x,
      clientY: h.y,
      screenX: h.screenX,
      screenY: h.screenY,
      button: 2,
      view,
    });
    if (h.target.dispatchEvent(menu)) return;
    swallowing = h.id;
    if (h.target.closest('[draggable="true"]')) settleLater();
    root.dispatchEvent(new Event(LONG_PRESS_MENU));
    pressed = { x: h.x, y: h.y, target: h.target };
    dragging = null;
    // A click the platform makes of the press comes just after it is let go; none comes on its own later.
    swallowedUntil = Number.POSITIVE_INFINITY;
  }

  function settleLater() {
    let told: (menu: boolean) => void = () => {};
    const which = new Promise<boolean>((r) => (told = r));
    const still = view.setTimeout(() => settling?.settle(true), STILL_MS);
    settling = {
      which,
      settle: (menu) => {
        view.clearTimeout(still);
        settling = null;
        told(menu);
      },
    };
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    swallowing = null;
    swallowedUntil = 0;
    stopDragging();
    if (!e.isPrimary || held || edited(e.target)) return cancel();
    held = { x: e.clientX, y: e.clientY, screenX: e.screenX, screenY: e.screenY, id: e.pointerId, target: e.target as Element };
    timer = view.setTimeout(fire, HOLD_MS);
  };
  const move = (e: PointerEvent) => {
    if (swallowing === e.pointerId) {
      if (dragging === null && pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > SLOP) {
        const source = pressed.target.isConnected ? pressed.target.closest<HTMLElement>('[draggable="true"]') : null;
        beginning = true;
        try {
          dragging = (source && touchDrag(source, e.clientX, e.clientY)) ?? false;
        } finally {
          beginning = false;
        }
        settling?.settle(!dragging);
      } else if (dragging) dragging.move(e.clientX, e.clientY);
      e.stopImmediatePropagation();
      return swallow(e);
    }
    if (held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLOP) cancel();
  };
  const up = (e: PointerEvent) => {
    if (swallowing === e.pointerId) {
      settling?.settle(true);
      if (dragging) {
        if (e.type === 'pointerup') dragging.end(e.clientX, e.clientY);
        else dragging.cancel();
      }
      dragging = null;
      pressed = null;
      swallow(e);
      swallowing = null;
      swallowedUntil = e.timeStamp + 600;
      return;
    }
    if (held?.id === e.pointerId) cancel();
  };
  const click = (e: MouseEvent) => {
    if (e.timeStamp > swallowedUntil) return;
    swallowedUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  };
  /** WebKit's own long press beginning (a word selected, a row lifted for a drag): not on a press that is a menu's. */
  const system = (e: Event) => {
    if (beginning || !menus()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  /** The platform's own `contextmenu` (Android, a mouse's): the menu is its, not this one's. */
  const native = (e: MouseEvent) => {
    if (e.isTrusted && held) cancel();
  };
  /** The page kept from scrolling under a press that is a menu's (or a drag), and its swipes (the drawer's) from it. */
  const touchMove = (e: TouchEvent) => {
    if (swallowing === null) return;
    e.preventDefault();
    e.stopPropagation();
  };
  /** A drag under way given up (a new press: the last one's end never came). */
  function stopDragging() {
    settling?.settle(false);
    if (dragging) dragging.cancel();
    dragging = null;
    pressed = null;
  }
  function swallow(e: Event) {
    e.preventDefault();
    e.stopPropagation();
  }

  const options = { capture: true } as const;
  root.addEventListener('pointerdown', down, options);
  // On the window, before the drag library's own listener there (added as a drag begins), which a move would end.
  view.addEventListener('pointermove', move, options);
  view.addEventListener('touchmove', touchMove, { capture: true, passive: false });
  root.addEventListener('pointerup', up, options);
  root.addEventListener('pointercancel', up, options);
  root.addEventListener('click', click, options);
  root.addEventListener('contextmenu', native, options);
  view.addEventListener('selectstart', system, options);
  view.addEventListener('dragstart', system, options);
  root.addEventListener('scroll', cancel, options);
  return () => {
    cancel();
    root.removeEventListener('pointerdown', down, options);
    stopDragging();
    view.removeEventListener('pointermove', move, options);
    view.removeEventListener('touchmove', touchMove, { capture: true });
    root.removeEventListener('pointerup', up, options);
    root.removeEventListener('pointercancel', up, options);
    root.removeEventListener('click', click, options);
    root.removeEventListener('contextmenu', native, options);
    view.removeEventListener('selectstart', system, options);
    view.removeEventListener('dragstart', system, options);
    root.removeEventListener('scroll', cancel, options);
  };
}
