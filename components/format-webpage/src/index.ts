// Web pages saved as HTML, in the workspace or at a reference library (1155): a shown type, as images are (0209), drawn
// as a page that runs nothing. In the workspace the file is text too: Text, a document type, has it (its code edited
// together, merged by lines), and the page is shown first, by this one's view, its code one step away, as an SVG's is
// (1116). The host and the client both load this; the view (./view), the client alone.
import type { FileIcon, ShownType } from '@kuraa-writer/format-kit';

/** A browser's window: its bar over its page. Strokes in a 16×16 box. */
export const webpageIcon: FileIcon = {
  paths: ['M2 3h12v10H2z', 'M2 6h12', 'M4 4.5h.01', 'M6 4.5h.01'],
};

export const webpageFile: ShownType = {
  shown: true,
  id: 'webpage',
  version: 1,
  label: 'Web pages',
  description: 'Saved pages (HTML), seen as pages; nothing in them runs, or is fetched from the web',
  // A name before the extension: `.html` alone is a hidden file, not a page.
  match: (path) => /[^/]\.html?$/i.test(path),
  mediaType: 'text/html',
  icon: () => webpageIcon,
};
