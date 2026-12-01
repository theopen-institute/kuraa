// PDFs in the workspace (0191): a shown type, a file shown as it is and never
// edited. The core says which files it shows and how they look in the file
// list; the host and the client both load it. What it does in the client, its
// pages drawn by pdf.js, is its view module (./view), which the host never loads.
import type { FileIcon, ShownType } from '@kuraa/kernel';

/** A page with its corner folded, a figure and a line on it: a page laid out to be read. Strokes in a 16×16 box. */
export const pdfIcon: FileIcon = {
  paths: ['M4 1.5h5.5l3 3v10H4z', 'M9.5 1.5v3h3', 'M6 6.5h4.5v3H6z', 'M6 11.5h4.5'],
};

export const pdfFile: ShownType = {
  shown: true,
  id: 'pdf',
  version: 1,
  label: 'PDF',
  description: 'PDFs in the workspace (.pdf), shown as they are and never changed: read, and their text selected and copied',
  // A name before the extension: `.pdf` alone is a hidden file, not a PDF.
  match: (path) => /[^/]\.pdf$/i.test(path),
  mediaType: 'application/pdf',
  icon: () => pdfIcon,
};
