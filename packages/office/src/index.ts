// Office documents in the workspace (decision 0219): a shown type (0198) whose view edits, the file kept as it is,
// in its own format, by LibreOffice. The core says which files it claims and how they look in the file list; the
// host and the client both load this. What runs LibreOffice in the host is ./service (a run component's format
// service), what draws a document in the page ./view: neither is loaded where it is not used.
import type { FileIcon, ShownType } from '@kuraa/kernel';

/** The formats it opens, by extension, and the format LibreOffice saves each back in (as its saveAs names them). */
const FORMATS: { [ext: string]: string } = { docx: 'docx', odt: 'odt' };

/** The format a file is saved back in, by its extension; null for one it does not open. */
export function officeFormatOf(path: string): string | null {
  const m = /[^/]\.([A-Za-z0-9]+)$/.exec(path);
  return m ? FORMATS[m[1]!.toLowerCase()] ?? null : null;
}

/** A page with its corner folded and lines of text on it, the first line a heading. Strokes in a 16×16 box. */
export const officeIcon: FileIcon = {
  paths: ['M4 1.5h5.5l3 3v10H4z', 'M9.5 1.5v3h3', 'M6 7h3', 'M6 9.5h4.5', 'M6 12h4.5'],
};

export const officeFile: ShownType = {
  shown: true,
  id: 'office',
  version: 1,
  label: 'Office documents',
  description: 'Word and OpenDocument text documents in the workspace (.docx, .odt), opened and edited as they are by LibreOffice, run here, and saved back in their own format',
  match: (path) => officeFormatOf(path) !== null,
  mediaType: 'application/octet-stream',
  icon: () => officeIcon,
};
