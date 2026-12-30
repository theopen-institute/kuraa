// EPUBs in the workspace (0460): a shown type, as PDFs (0198) and images (0209) are, a book shown as it is and never
// edited. The core says which files it shows and how they look in the file list; the host and the client both load
// it. What it does in the client, the book laid out in pages by foliate-js, is its view module (./view), which the
// host never loads; its text, read on the host (0213: search), is ./text, loaded only when asked.
import type { FileIcon, ShownType } from '@kuraa-writer/format-kit';

/** A book lying open: its two pages and its spine. Strokes in a 16×16 box. */
export const epubIcon: FileIcon = {
  paths: ['M8 4v9.5', 'M8 4C6.5 3 4 2.6 1.5 3v9.5c2.5-.4 5 0 6.5 1', 'M8 4c1.5-1 4-1.4 6.5-1v9.5c-2.5-.4-5 0-6.5 1'],
};

export const epubFile: ShownType = {
  shown: true,
  id: 'epub',
  version: 1,
  label: 'EPUB',
  description: 'Read a page at a time or scrolled, by their contents; never changed',
  // A name before the extension: `.epub` alone is a hidden file, not a book.
  match: (path) => /[^/]\.epub$/i.test(path),
  mediaType: 'application/epub+zip',
  icon: () => epubIcon,
  // Its text, as its view counts places in it (0693), for search to find words in (0213): read by the host alone.
  text: async (bytes, o) => (await import('./text.js')).epubText(bytes, o),
};
