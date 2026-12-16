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
 * Files pasted in a window where nothing else took them (heard last, after every place in it), handed to `add` while
 * the paste goes on (a folder is one only then); `add` says whether it took them. Returns how to stop.
 */
export function takePastedFiles(win: Window, add: (items: DroppedItem[]) => boolean): () => void {
  const paste = (e: ClipboardEvent) => {
    if (e.defaultPrevented || !e.clipboardData || takesItself(e.target)) return;
    const items = droppedItems(e.clipboardData.items);
    if (items.length && add(items)) e.preventDefault();
  };
  win.addEventListener('paste', paste);
  return () => win.removeEventListener('paste', paste);
}
