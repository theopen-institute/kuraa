// A divider's drag (the sidebar's, a pane's), followed on the window wherever the pointer goes (over a pane, an
// editor) until it is let go. The pointer's events and the mouse's both: where a browser says only the mouse's
// (WebKit, after a drag and drop), those carry it.

/** Each move told to `move` until the pointer is let go, then `done`, once. */
export function followPointer(move: (e: MouseEvent) => void, done: () => void): void {
  const moves = ['pointermove', 'mousemove'] as const;
  const ends = ['pointerup', 'pointercancel', 'mouseup'] as const;
  let ended = false;
  const up = () => {
    if (ended) return;
    ended = true;
    for (const t of moves) window.removeEventListener(t, move);
    for (const t of ends) window.removeEventListener(t, up);
    done();
  };
  for (const t of moves) window.addEventListener(t, move);
  for (const t of ends) window.addEventListener(t, up);
}
