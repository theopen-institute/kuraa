// A browser tab closed, or loaded again, with edits not yet sent to the host (0136): the browser
// asks first. The edits are kept in this browser for the next visit, but someone closing the tab
// takes them to be saved, and may next open the document somewhere else. Only the page in a
// browser has this (shell.ts): the desktop apps' windows are never kept from closing.

type Unloads = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * To be told how many edits are not yet sent, as that changes. It listens for the page's unload
 * only while there are some: a page that listens is not kept by the browser to go back to.
 */
export function leaveGuard(target: Unloads = window): (count: number) => void {
  let listening = false;
  const ask = (e: BeforeUnloadEvent) => {
    // The browser shows its own words; both of these are needed, for one browser or another.
    e.preventDefault();
    e.returnValue = '';
  };
  return (count) => {
    const some = count > 0;
    if (some === listening) return;
    listening = some;
    if (some) target.addEventListener('beforeunload', ask);
    else target.removeEventListener('beforeunload', ask);
  };
}
