// The page above the on-screen keyboard (0221's step 6, 0314). On a phone the keyboard covers the page's lower part
// without making the page smaller: iOS's browser and web views shrink only what is seen (the visual viewport), and
// scroll the page under it so the field typed in shows, its top bar scrolled away. So while the keyboard is up, the
// page is fitted to what is seen: the root (`#root`, the app) pinned to the visual viewport, its top where the visual
// viewport's top is and its bottom on the keyboard's top (`html.keyboard`, with `--keyboard` the height covered and
// `--viewport-top` where the seen part starts). Everything placed at the page's foot (a sheet, the drawer's button)
// is then above the keyboard, and the top bar stays. Where the platform makes the page smaller itself (an app's view
// resized for the keyboard, Android's Chrome), nothing is covered and this does nothing.
//
// The caret, where text is edited, is kept in view as the keyboard comes up and the page shrinks: scrolled to, in the
// nearest part of the page that scrolls, if it ended under the keyboard. Where the app says where the keyboard comes to
// rest (the iPhone app), that is taken over what the visual viewport says.

/** Less than this covered is the browser's own bars moving, not a keyboard. */
const KEYBOARD_FROM = 80;
/** How long after it comes up the keyboard is still coming to rest (its last look again is at 700 ms). */
const SETTLES_MS = 1000;

/**
 * Told by an app that knows where the keyboard comes to rest (the iPhone app: the system's own frame, as it is about to
 * move and again once it has, its row of suggestions included): `covered`, the height of the page it covers. Taken in
 * place of what the visual viewport says, which WebKit's web views do not always bring up to date (the formatting bar
 * was left partly under the keyboard, 0717).
 */
export const KEYBOARD_TOLD = 'kuraa-keyboard';
export interface KeyboardTold { covered: number }

/** The nearest element `el` is in that scrolls up and down. */
function scroller(el: Element | null): HTMLElement | null {
  for (let e = el instanceof HTMLElement ? el : el?.parentElement ?? null; e; e = e.parentElement) {
    const { overflowY } = getComputedStyle(e);
    if ((overflowY === 'auto' || overflowY === 'scroll') && e.scrollHeight > e.clientHeight) return e;
  }
  return null;
}

/** The caret (or the selection's end) scrolled into what is seen, if text is being edited and it is not. */
function caretInView(view: VisualViewport) {
  const active = document.activeElement as HTMLElement | null;
  if (!active?.isContentEditable && !(active instanceof HTMLInputElement) && !(active instanceof HTMLTextAreaElement)) return;
  const selection = document.getSelection();
  const rect = active.isContentEditable && selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : active.getBoundingClientRect();
  if (!rect.height && !rect.width) return;
  // In the pinned root's terms: what is seen runs from 0 to the visual viewport's height, and of the part that scrolls,
  // to its foot, if that is higher (a bar under it: the formatting bar, 0315).
  const shift = document.documentElement.classList.contains('keyboard') ? view.offsetTop : 0;
  const top = rect.top - shift;
  const box = scroller(active.isContentEditable && selection?.rangeCount ? selection.getRangeAt(0).startContainer.parentElement : active);
  const foot = Math.min(view.height, box ? box.getBoundingClientRect().bottom - shift : Infinity);
  const margin = 24;
  const below = top + rect.height - (foot - margin);
  const above = margin - top;
  // Brought up from under the keyboard: with room under it to write on, a third of what is seen (0857), not on its edge.
  const room = Math.max(margin, Math.round(Math.min(view.height, foot) / 3));
  const by = below > 0 ? below + room - margin : above > 0 ? -above : 0;
  if (by) box?.scrollBy({ top: by });
}

/** The page fitted to what the on-screen keyboard leaves seen, from now on; the function given stops it. */
export function keyboardFit(win: Window = window): () => void {
  const view = win.visualViewport;
  if (!view) return () => {};
  const root = win.document.documentElement;
  let frame = 0;
  let up = false;
  /** Since when the keyboard has been up, and where the root's foot was last put: the caret followed while it settles. */
  let upSince = 0;
  let foot = '';
  /** What the app last said the keyboard covers; null where no app says (a browser). */
  let told: number | null = null;

  function fit() {
    frame = 0;
    const offset = Math.max(0, Math.round(view!.offsetTop));
    const seen = Math.max(0, Math.round(win.innerHeight - view!.height - offset));
    // What the app says is the screen's: the keyboard's top so far from the web view's foot. The pinned root's foot is
    // the page's, which the web view has scrolled up by the visual viewport's offset to show the field typed in: as far
    // above the keyboard, a gap under the formatting bar, unless taken off (0857).
    const covered = told === null ? seen : Math.max(0, told - offset);
    const now = (told ?? seen) >= KEYBOARD_FROM;
    if (now) {
      root.style.setProperty('--keyboard', `${covered}px`);
      root.style.setProperty('--viewport-top', `${Math.round(view!.offsetTop)}px`);
    } else {
      root.style.removeProperty('--keyboard');
      root.style.removeProperty('--viewport-top');
    }
    root.classList.toggle('keyboard', now);
    // Coming up, and as it comes to rest (its row of suggestions shown after it, the page scrolled under it): the caret
    // where it can be seen, once the page is laid out again. Only while it settles, not as the text is scrolled after.
    const at = `${covered}/${offset}`;
    if (now && !up) upSince = Date.now();
    if (now && (!up || (at !== foot && Date.now() - upSince < SETTLES_MS))) requestAnimationFrame(() => caretInView(view!));
    foot = now ? at : '';
    up = now;
  }
  // Looked at again a little after each change: WebKit's web views do not always say where the keyboard came to rest
  // (its row of suggestions shown after it, another keyboard chosen, an animation in two steps), and the formatting bar
  // was left partly under it, fitted to a keyboard as it was on its way.
  const AGAIN_MS = [120, 350, 700];
  let again: ReturnType<typeof setTimeout>[] = [];
  const soon = () => {
    if (!frame) frame = requestAnimationFrame(fit);
    for (const t of again) clearTimeout(t);
    again = AGAIN_MS.map((ms) => setTimeout(() => {
      if (!frame) frame = requestAnimationFrame(fit);
    }, ms));
  };
  const heard = (e: Event) => {
    const covered = (e as CustomEvent<KeyboardTold>).detail?.covered;
    if (typeof covered !== 'number' || !Number.isFinite(covered)) return;
    told = Math.max(0, Math.round(covered));
    soon();
  };
  win.addEventListener(KEYBOARD_TOLD, heard);
  view.addEventListener('resize', soon);
  view.addEventListener('scroll', soon);
  // A field taken or let go of brings the keyboard up or down; the window resized (turned) moves it.
  win.addEventListener('focusin', soon);
  win.addEventListener('focusout', soon);
  win.addEventListener('resize', soon);
  fit();
  return () => {
    cancelAnimationFrame(frame);
    for (const t of again) clearTimeout(t);
    win.removeEventListener(KEYBOARD_TOLD, heard);
    view.removeEventListener('resize', soon);
    view.removeEventListener('scroll', soon);
    win.removeEventListener('focusin', soon);
    win.removeEventListener('focusout', soon);
    win.removeEventListener('resize', soon);
    root.classList.remove('keyboard');
    root.style.removeProperty('--keyboard');
    root.style.removeProperty('--viewport-top');
  };
}
