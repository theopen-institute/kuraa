// Images in the workspace (0209): a shown type, as PDFs are (0198), a file shown
// as it is and never edited. The core says which files it shows and how they
// look in the file list; the host and the client both load it. What it does in
// the client, the picture drawn with its size and a zoom, is its view module
// (./view), which the host never loads. An image's details are removed by it before it is kept (./clean.ts, 0108,
// 0630): on the host, and in the page that shows what will be kept.
import type { FileIcon, ShownType } from '@kuraa-writer/format-kit';
import { cleanImage } from './clean.js';

/**
 * The kinds it shows, by extension: those every engine the app runs in draws (the desktop app's WebKit too). An SVG
 * is text too: Text, a document type, has it (its code edited together, merged by lines), and the page shows its picture
 * first, by this one's view, its code one step away (1116).
 */
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'] as const;

/** A picture in a frame: a sun over a hill. Strokes in a 16×16 box. */
export const imageIcon: FileIcon = {
  paths: ['M2 3h12v10H2z', 'M2 11.5l3.5-3.5 3 3 2-2 3.5 3.5', 'M9.5 6a1 1 0 1 0 2 0a1 1 0 1 0-2 0'],
};

// A name before the extension: `.png` alone is a hidden file, not an image.
const MATCH = new RegExp(`[^/]\\.(${IMAGE_EXTENSIONS.join('|')})$`, 'i');

export const imageFile: ShownType = {
  shown: true,
  id: 'image',
  version: 1,
  label: 'Images',
  description: 'Seen whole or at their own size; never changed',
  match: (path) => MATCH.test(path),
  mediaType: 'image/*',
  icon: () => imageIcon,
  clean: cleanImage,
};
