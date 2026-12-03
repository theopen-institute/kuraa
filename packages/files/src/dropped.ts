// What was dropped on the file list from the computer (0209, 0297, 0301): files on their own, and folders walked to
// their files, each with its path in the folder dropped (the folder's name first). Hidden files and folders (a
// name starting with a dot: .DS_Store, .git) are left out, as the computer's own file manager leaves them unshown.
//
// A dropped item says whether it is a folder only while the drop is going on (`webkitGetAsEntry`), so the items
// are taken at once and walked after.

/** A dropped file, and its path in the folder dropped ('' for one dropped on its own). */
export interface DroppedFile {
  file: File;
  path: string;
}

/** An item dropped, as it was while the drop went on: its file, and its entry (a folder's, to walk). */
export interface DroppedItem {
  file: File | null;
  entry: FileSystemEntry | null;
}

/** The items dropped, taken while the drop is going on. */
export function droppedItems(items: DataTransferItem[]): DroppedItem[] {
  return items.filter((i) => i.kind === 'file').map((i) => ({ file: i.getAsFile(), entry: typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null }));
}

/** Files found in dropped folders past which the walk stops: the app adds far fewer at once, and says so. */
const MOST = 10_000;

/** The files dropped: those on their own as they came, and each folder's, walked (at most MOST of them). */
export async function droppedFiles(items: DroppedItem[]): Promise<DroppedFile[]> {
  const out: DroppedFile[] = [];
  const walk = async (dir: FileSystemDirectoryEntry, path: string): Promise<void> => {
    for (const e of await readAll(dir)) {
      if (out.length > MOST) return;
      if (e.name.startsWith('.')) continue;
      const at = `${path}/${e.name}`;
      if (e.isDirectory) await walk(e as FileSystemDirectoryEntry, at);
      else if (e.isFile) out.push({ file: await fileOf(e as FileSystemFileEntry), path: at });
    }
  };
  for (const { file, entry } of items) {
    if (entry?.isDirectory) await walk(entry as FileSystemDirectoryEntry, entry.name);
    else if (file) out.push({ file, path: '' });
  }
  return out;
}

/** A folder's entries, all of them (a browser gives them a hundred or so at a time), by name. */
async function readAll(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!some.length) return all.sort((a, b) => a.name.localeCompare(b.name));
    all.push(...some);
  }
}

const fileOf = (e: FileSystemFileEntry) => new Promise<File>((resolve, reject) => e.file(resolve, reject));
