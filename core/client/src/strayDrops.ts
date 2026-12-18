// Files dropped where nothing takes them (0447): refused, not opened. A browser's own way with a file dropped on a page
// that does not take it is to open the file in place of the page (an image from a website: its address), and the app
// was gone with whatever was being done. So a drag of files over a place that takes no drop shows that it would not be
// taken, and a drop that nothing took does nothing. Places that take one (the text, the file list, a field for files)
// are as they were: each takes it first, and what it takes is not refused here.

/** Whether a drag carries files of the computer. */
const carriesFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');

/**
 * A place the engine itself takes a drop of files on: editable text, a field for files. Not a field for text, which
 * shows it would take one (the + of a copy) and takes nothing (a set's rows, all fields: 0890).
 */
function takesItself(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input[type=file]')) return true;
  return target instanceof HTMLElement ? target.isContentEditable : !!target.closest('[contenteditable=""], [contenteditable="true"]');
}

/** Stray drops of files refused in a window (heard last, after every place in it); its cleanup. */
export function refuseStrayDrops(win: Window): () => void {
  const over = (e: DragEvent) => {
    if (e.defaultPrevented || !carriesFiles(e) || takesItself(e.target)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'none';
  };
  const drop = (e: DragEvent) => {
    if (e.defaultPrevented || !carriesFiles(e) || (e.target instanceof Element && e.target.closest('input[type=file]'))) return;
    e.preventDefault();
  };
  win.addEventListener('dragover', over);
  win.addEventListener('drop', drop);
  return () => {
    win.removeEventListener('dragover', over);
    win.removeEventListener('drop', drop);
  };
}
