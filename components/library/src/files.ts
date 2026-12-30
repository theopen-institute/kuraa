// What an item's file is, for the item's page and the file's own tab (0179, 0185).

interface FileLike { type: string; name?: string | null }

export const isPdf = (f: FileLike) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? '');
export const EPUB = 'application/epub+zip';
export const isEpub = (f: FileLike) => f.type === EPUB || /\.epub$/i.test(f.name ?? '');
export const isImage = (f: FileLike) => /^image\/(png|jpeg|gif|webp|avif)$/.test(f.type);

/**
 * A linked file's address, where it is one on the web (http or https), to open in the browser; else none. It is the
 * library's (a Zotero group's: anyone in it may write one), so `javascript:` and the like are never a link (0792 A6).
 */
export function webLinkOf(f: { url?: string | null }): string | null {
  const url = (f.url ?? '').trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** A size, for people: 340 KB, 12.4 MB. */
export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
