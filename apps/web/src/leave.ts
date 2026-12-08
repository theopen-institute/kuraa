// A browser tab closed, or loaded again, while something is under way: the browser asks first.
// - Edits not yet sent to the host (0136). They are kept in this browser for the next visit, but someone closing the
//   tab takes them to be saved, and may next open the document somewhere else.
// - A workspace still opening, or being copied here (0531). The host goes on with it, but someone closing the tab
//   takes it to be stopped, or the tab to be needed for it.
// Only the page in a browser has this (shell.ts): the desktop apps' windows are never kept from closing.

type Unloads = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * One guard for the page, and for each reason a function to be told how many of it there are, as that changes. It
 * listens for the page's unload only while there are some of any: a page that listens is not kept by the browser to
 * go back to.
 */
export function leaveGuard(target: Unloads = window): (reason: string) => (count: number) => void {
  const counts = new Map<string, number>();
  let listening = false;
  const ask = (e: BeforeUnloadEvent) => {
    // The browser shows its own words; both of these are needed, for one browser or another.
    e.preventDefault();
    e.returnValue = '';
  };
  return (reason) => (count) => {
    counts.set(reason, count);
    const some = [...counts.values()].some((n) => n > 0);
    if (some === listening) return;
    listening = some;
    if (some) target.addEventListener('beforeunload', ask);
    else target.removeEventListener('beforeunload', ask);
  };
}

/** What a shell in a browser is given of the guard: edits not yet sent, and workspaces opening. */
export function leaveGuards(target?: Unloads): { unsent: (count: number) => void; opening: (count: number) => void } {
  const guard = leaveGuard(target);
  return { unsent: guard('unsent'), opening: guard('opening') };
}
