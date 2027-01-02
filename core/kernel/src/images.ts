// Images that can be added to a workspace (decision 0108): what kind of image a file is, known by its bytes, the
// largest one kept, and the kinds of details a file can carry beyond its picture, which a shown type's `clean` removes
// (0630: the cleaning itself is the image format's, format-image's clean.ts, as the kernel knows no format). What the
// kits give components of images (feature-kit's workspace, format-kit) and what the core asks to be cleaned before it
// keeps a file (the host refuses an image no format here can clean).
//
// It runs on the host and in the page, so it uses neither the DOM nor Node.

/** The images that can be added: those every browser shows, and SVG (only ever shown as an image). @since feature-kit 5.0 */
export type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg';

/** Each image type's MIME type. @since feature-kit 5.0 */
export const IMAGE_MIME: Record<ImageType, string> = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
};

/** Video and sound a browser plays, by extension: shown in a document's text as an image is written. @since kuraa.format 4.24 */
export const MEDIA_MIME: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
};

/** What a file written as an image is (`![A walk](walk.mp4)`), by its name: one played, a PDF, or null, an image. @since kuraa.format 4.24, feature-kit 7.5 */
export function mediaKind(src: string): 'video' | 'audio' | 'pdf' | null {
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src)?.[1]?.toLowerCase() ?? '';
  return ext === 'pdf' ? 'pdf' : ((Object.hasOwn(MEDIA_MIME, ext) ? MEDIA_MIME[ext]!.split('/')[0] : null) as 'video' | 'audio' | null);
}

/** The largest image that may be kept in a workspace (after its details are removed and it is made smaller, if it is). @since feature-kit 5.0 */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * A file this size or larger is a large one: the dialog that adds images says
 * so, and suggests a smaller size. It is also the size above which devices may
 * one day fetch a file only when it is needed, rather than with its history
 * (0108: partial clones, not built).
 */
export const LARGE_FILE_BYTES = 1024 * 1024;

/** A kind of detail an image file can carry beyond its picture. @since kuraa.format 4.6 */
export type ImageDetail = 'location' | 'camera' | 'date' | 'author' | 'description' | 'software' | 'thumbnail' | 'appended' | 'other';

/** The order details are listed in: those people most often do not know are there first. @since kuraa.format 4.6 */
export const IMAGE_DETAILS: readonly ImageDetail[] = ['location', 'camera', 'date', 'author', 'description', 'thumbnail', 'appended', 'software', 'other'];

/**
 * The kinds an image is cleaned as (ShownType.clean): those that may be added to a document (ImageType), and the
 * photos of phones and cameras, HEIC and AVIF (0976), cleaned to be kept as files of their own, as are
 * TIFF pictures (4.18, 1147). @since kuraa.format 4.12
 */
export type CleanedType = ImageType | 'heic' | 'avif' | 'tiff';

/** An image cleaned (ShownType.clean, 0108): its kind, its bytes as kept, and what was removed. @since kuraa.format 4.6 */
export interface CleanedImage {
  type: CleanedType;
  /** The file with only its picture: what is kept. */
  bytes: Uint8Array<ArrayBuffer>;
  /** What was in the file and is not kept, in IMAGE_DETAILS's order. */
  removed: ImageDetail[];
}

/** The kind of image the bytes are, or null. An SVG must at least look like one. @since feature-kit 5.0 */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 6 && ascii(b, 0, 6).match(/^GIF8[79]a$/)) return 'gif';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  // The decoder drops a byte order mark, and trimStart one left.
  const head = utf8(b.subarray(0, 4096)).trimStart();
  if ((head.startsWith('<?xml') || head.startsWith('<svg') || head.startsWith('<!--') || head.startsWith('<!DOCTYPE svg')) && /<svg[\s>]/.test(head)) return 'svg';
  return null;
}

function ascii(b: Uint8Array, at: number, n: number): string {
  let s = '';
  for (let i = at; i < at + n && i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
}

function utf8(b: Uint8Array): string {
  return new TextDecoder('utf-8').decode(b);
}
