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
// A press that is a menu's is the menu's alone (0338): WebKit's own long press, which comes at about the same time, is
// turned away: the word under the finger not selected (`selectstart`), the row not lifted for a drag (`dragstart`).
// Whichever comes first: WebKit's beginning before HOLD_MS asks for the menu then, and the system's goes on only where
// nothing took it (a corkboard's card, which has no menu, is still lifted and dragged). Heard on the window, as the
// page's first listener (installed before the app is drawn), and stopped there: a drag library listening on the window
// would otherwise begin a drag of its own (the drawer put away, for a drop on the page).
const HOLD_MS = 450;
const SLOP = 10;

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
    // A click the platform makes of the press comes just after it is let go; none comes on its own later.
    swallowedUntil = Number.POSITIVE_INFINITY;
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    swallowing = null;
    swallowedUntil = 0;
    if (!e.isPrimary || held || edited(e.target)) return cancel();
    held = { x: e.clientX, y: e.clientY, screenX: e.screenX, screenY: e.screenY, id: e.pointerId, target: e.target as Element };
    timer = view.setTimeout(fire, HOLD_MS);
  };
  const move = (e: PointerEvent) => {
    if (swallowing === e.pointerId) return swallow(e);
    if (held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLOP) cancel();
  };
  const up = (e: PointerEvent) => {
    if (swallowing === e.pointerId) {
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
    if (!menus()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  /** The platform's own `contextmenu` (Android, a mouse's): the menu is its, not this one's. */
  const native = (e: MouseEvent) => {
    if (e.isTrusted && held) cancel();
  };
  function swallow(e: Event) {
    e.preventDefault();
    e.stopPropagation();
  }

  const options = { capture: true } as const;
  root.addEventListener('pointerdown', down, options);
  root.addEventListener('pointermove', move, options);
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
    root.removeEventListener('pointermove', move, options);
    root.removeEventListener('pointerup', up, options);
    root.removeEventListener('pointercancel', up, options);
    root.removeEventListener('click', click, options);
    root.removeEventListener('contextmenu', native, options);
    view.removeEventListener('selectstart', system, options);
    view.removeEventListener('dragstart', system, options);
    root.removeEventListener('scroll', cancel, options);
  };
}
