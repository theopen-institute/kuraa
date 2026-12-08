// Scroll bars kept out of the way. Where the system draws scroll bars over the content (macOS with a trackpad), they
// show only while scrolling, and the page leaves them alone. Where it draws them beside the content, always shown
// (macOS with a mouse attached or set to show them always, Windows, Linux), a wide track and thumb stood beside every
// list and pane. There the page draws its own: thin and faint, with no track (style.css, `data-scroll-bars` on <html>).
//
// Which kind the system draws is measured: a box that always scrolls, whose bar takes room only if it is the kind
// drawn beside. Measured before the app is drawn, and again when the window is resized or comes back to the front, as
// the system's setting (or a mouse plugged in) may have changed meanwhile. WebKit draws a scroll bar as the page's
// rules were when it was made, so one already on the page when the kind changes keeps its look until it is drawn
// again (its pane reopened). The box is left out of the page's own scroll bars (style.css), or it would measure those.

const PROBE_CLASS = 'scroll-bar-probe';

/** Whether the system's scroll bars take room beside the content: always shown, not drawn over it. */
function barsTakeRoom(doc: Document): boolean {
  const probe = doc.createElement('div');
  probe.className = PROBE_CLASS;
  probe.style.cssText = 'position: fixed; left: -10000px; top: 0; width: 100px; height: 100px; overflow: scroll; visibility: hidden; pointer-events: none;';
  doc.body.appendChild(probe);
  const room = probe.offsetWidth - probe.clientWidth;
  probe.remove();
  return room > 0;
}

/** Keep `data-scroll-bars="beside"` on the document's root while the system's scroll bars take room, until the returned function is called. */
export function trackScrollBars(doc: Document = document): () => void {
  const root = doc.documentElement;
  const win = doc.defaultView ?? window;
  const measure = () => {
    if (!doc.body) return;
    if (barsTakeRoom(doc)) root.dataset.scrollBars = 'beside';
    else delete root.dataset.scrollBars;
  };
  measure();
  win.addEventListener('resize', measure);
  win.addEventListener('focus', measure);
  return () => {
    win.removeEventListener('resize', measure);
    win.removeEventListener('focus', measure);
    delete root.dataset.scrollBars;
  };
}
