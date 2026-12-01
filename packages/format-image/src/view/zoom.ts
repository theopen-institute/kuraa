// How an image is drawn in its pane (0209): whole (fitted, never made larger
// than its own size), or at a zoom of its own; and how large it is, in words.

/** The least and the most an image is zoomed: a twentieth, and sixteen times its own size. */
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 16;
/** One step of − or +. */
export const ZOOM_STEP = 1.25;

/** The zoom that shows the whole image in a box: no larger than its own size. 1 where either has no size. */
export function fitZoom(image: { width: number; height: number }, box: { width: number; height: number }): number {
  if (image.width <= 0 || image.height <= 0 || box.width <= 0 || box.height <= 0) return 1;
  return Math.min(1, box.width / image.width, box.height / image.height);
}

/** A zoom kept between the least and the most. */
export const clampZoom = (z: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/**
 * One step larger (1) or smaller (-1) from a zoom, passing through its own size (100%) on the way, as people
 * expect to land there.
 */
export function stepZoom(from: number, by: 1 | -1): number {
  const to = clampZoom(by > 0 ? from * ZOOM_STEP : from / ZOOM_STEP);
  return (from < 1 && to > 1) || (from > 1 && to < 1) ? 1 : to;
}

/** A zoom as people read it: '100%', '8%', '1600%'. */
export const zoomText = (z: number): string => `${Math.round(z * 100)}%`;

/** A kind of image as people name it, from its file's name. */
export function kindOf(name: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
  return ({ jpg: 'JPEG', jpeg: 'JPEG', webp: 'WebP' } as Record<string, string>)[ext] ?? ext.toUpperCase();
}

/** A file's size in bytes, as people read it, as the dialog that adds images says it: '840 bytes', '66 KB', '3.1 MB'. */
export function bytesText(n: number): string {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${n < 10 * 1024 ? (n / 1024).toFixed(1) : Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${n < 10 * 1024 * 1024 ? (n / 1048576).toFixed(1) : Math.round(n / 1048576)} MB`;
  return `${(n / 1073741824).toFixed(1)} GB`;
}
