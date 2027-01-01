// What an item's file is, for the item's page and the file's own tab (0179, 0185).

interface FileLike { type: string; name?: string | null }

export const isPdf = (f: FileLike) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? '');
export const EPUB = 'application/epub+zip';
export const isEpub = (f: FileLike) => f.type === EPUB || /\.epub$/i.test(f.name ?? '');
export const WEB_PAGE = 'text/html';
/** A page kept as HTML: a snapshot (1155). */
export const isWebPage = (f: FileLike) => f.type === WEB_PAGE;
export const isImage = (f: FileLike) => /^image\/(png|jpeg|gif|webp|avif)$/.test(f.type);

/**
 * A linked file's address, where it is one on the web (http or https), to open in the browser; else none. It is the
 * library's (a Zotero group's: anyone in it may write one), so `javascript:` and the like are never a link (0792 A6).
 */
export function webLinkOf(f: { url?: string | null }): string | null {
  const url = (f.url ?? '').trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** What the `file` page is shown by (0185): a file of an item, with what the item is called and where it is from. */
export const fileShown = (item: { id: string; title: string; from: string }, f: { key: string; title: string; type: string; name: string | null }) => ({
  item: item.id, key: f.key, title: f.name ?? f.title, type: f.type, name: f.name, itemTitle: item.title, from: item.from,
});

/** A size, for people: 340 KB, 12.4 MB. */
export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
