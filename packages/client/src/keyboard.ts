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
// nearest part of the page that scrolls, if it ended under the keyboard.

/** Less than this covered is the browser's own bars moving, not a keyboard. */
const KEYBOARD_FROM = 80;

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
  const by = below > 0 ? below : above > 0 ? -above : 0;
  if (by) box?.scrollBy({ top: by });
}

/** The page fitted to what the on-screen keyboard leaves seen, from now on; the function given stops it. */
export function keyboardFit(win: Window = window): () => void {
  const view = win.visualViewport;
  if (!view) return () => {};
  const root = win.document.documentElement;
  let frame = 0;
  let up = false;

  function fit() {
    frame = 0;
    const covered = Math.max(0, Math.round(win.innerHeight - view!.height - view!.offsetTop));
    const now = covered >= KEYBOARD_FROM;
    if (now) {
      root.style.setProperty('--keyboard', `${covered}px`);
      root.style.setProperty('--viewport-top', `${Math.round(view!.offsetTop)}px`);
    } else {
      root.style.removeProperty('--keyboard');
      root.style.removeProperty('--viewport-top');
    }
    root.classList.toggle('keyboard', now);
    // Coming up (or the page shrinking under it): the caret where it can be seen, once the page is laid out again.
    if (now && !up) requestAnimationFrame(() => caretInView(view!));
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
