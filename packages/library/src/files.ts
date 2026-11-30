// What an item's file is, for the item's page and the file's own tab (0179, 0184).

interface FileLike { type: string; name?: string | null }

export const isPdf = (f: FileLike) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? '');
export const isImage = (f: FileLike) => /^image\/(png|jpeg|gif|webp|avif)$/.test(f.type);

/** A size, for people: 340 KB, 12.4 MB. */
export function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
