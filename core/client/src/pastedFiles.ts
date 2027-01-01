// Files and folders pasted (0481): copied in the Finder (File Explorer, a file manager) and pasted into the app, added
// as files dropped on the file list are (0297, 0301), a folder with its files. On the file list a paste goes where a
// drop there would (the list's own, FilesView); anywhere else that is not text, where ＋ makes a new document (0378). A
// paste in text, a field or a dialog is theirs, as before: a picture pasted into a document is still the document's.
import { droppedItems, type DroppedItem } from '@kuraa-writer/page-kit';

/** A place that takes a paste itself (editable text, a field), or one no file is added from (a dialog). */
function takesItself(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select, dialog, [role="dialog"], [role="alertdialog"]')) return true;
  return target instanceof HTMLElement ? target.isContentEditable : !!target.closest('[contenteditable=""], [contenteditable="true"]');
}

/**
 * The folder whose menu with a Paste in it was opened last (1153), which a paste right after is for: the system does
 * that paste, and says only that one came. Let go of as the person does something else on the page.
 */
export function pastingInto(win: Window) {
  let folder: string | null = null;
  const forget = () => (folder = null);
  for (const type of ['keydown', 'pointerdown']) win.addEventListener(type, forget, true);
  return {
    opened: (menuOf: string) => void (folder = menuOf),
    /** The folder, once. */
    take(): string | null {
      const f = folder;
      folder = null;
      return f;
    },
    stop() {
      for (const type of ['keydown', 'pointerdown']) win.removeEventListener(type, forget, true);
    },
  };
}

/**
 * Files pasted in a window where nothing else took them (heard last, after every place in it), handed to `add` while
 * the paste goes on (a folder is one only then); `add` says whether it took them. Those pasted from a folder's menu
 * (`into`) go in it, before any place hears of them. Returns how to stop.
 */
export function takePastedFiles(win: Window, add: (items: DroppedItem[], folder?: string) => boolean, into: () => string | null = () => null): () => void {
  const fromMenu = (e: ClipboardEvent) => {
    const folder = into();
    const items = folder !== null && e.clipboardData ? droppedItems(e.clipboardData.items) : [];
    if (folder === null || !items.length || !add(items, folder)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const paste = (e: ClipboardEvent) => {
    if (e.defaultPrevented || !e.clipboardData || takesItself(e.target)) return;
    const items = droppedItems(e.clipboardData.items);
    if (items.length && add(items)) e.preventDefault();
  };
  win.addEventListener('paste', fromMenu, true);
  win.addEventListener('paste', paste);
  return () => {
    win.removeEventListener('paste', fromMenu, true);
    win.removeEventListener('paste', paste);
  };
}
