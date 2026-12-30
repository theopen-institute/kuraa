// Office documents in the workspace (decision 0219): a shown type (0198) whose view edits, the file kept as it is,
// in its own format, by LibreOffice. The core says which files it claims and how they look in the file list; the
// host and the client both load this. What runs LibreOffice in the host is ./service (the format's service, 0428
// §6), what draws a document in the page ./view: neither is loaded where it is not used.
import type { FileIcon, ShownType } from '@kuraa-writer/format-kit';

/** The formats it opens, by extension, and the format LibreOffice saves each back in (as its saveAs names them). */
const FORMATS: { [ext: string]: string } = { docx: 'docx', odt: 'odt', xlsx: 'xlsx', ods: 'ods', pptx: 'pptx', odp: 'odp' };
/** What kind of document each is, for its icon. */
const KIND: { [format: string]: 'text' | 'sheet' | 'slides' } = { docx: 'text', odt: 'text', xlsx: 'sheet', ods: 'sheet', pptx: 'slides', odp: 'slides' };

/** The format a file is saved back in, by its extension; null for one it does not open. */
export function officeFormatOf(path: string): string | null {
  const m = /[^/]\.([A-Za-z0-9]+)$/.exec(path);
  return m ? FORMATS[m[1]!.toLowerCase()] ?? null : null;
}

/** A page with its corner folded and lines of text on it, the first line a heading. Strokes in a 16×16 box. */
export const officeIcon: FileIcon = {
  paths: ['M4 1.5h5.5l3 3v10H4z', 'M9.5 1.5v3h3', 'M6 7h3', 'M6 9.5h4.5', 'M6 12h4.5'],
};
/** A grid of cells, its first row and column set apart: a spreadsheet. */
export const sheetIcon: FileIcon = {
  paths: ['M2 2.5h12v11H2z', 'M2 5.5h12', 'M2 9.5h12', 'M5.5 2.5v11', 'M9.75 5.5v8'],
};
/** A screen on its stand, a heading and a box on it: a presentation. */
export const slidesIcon: FileIcon = {
  paths: ['M1.5 2.5h13v9h-13z', 'M8 11.5v2.5', 'M5.5 14h5', 'M4 5h5', 'M4 7.5h3.5v2H4z'],
};

/** A file's icon, by the kind of document it is. */
export function officeIconOf(path: string): FileIcon {
  const kind = KIND[officeFormatOf(path) ?? ''];
  return kind === 'sheet' ? sheetIcon : kind === 'slides' ? slidesIcon : officeIcon;
}

export const officeFile: ShownType = {
  shown: true,
  id: 'office',
  version: 1,
  label: 'Office documents',
  description: 'Word, Excel, PowerPoint and OpenDocument files, edited with LibreOffice',
  match: (path) => officeFormatOf(path) !== null,
  mediaType: 'application/octet-stream',
  icon: (path) => officeIconOf(path),
  // Its words, for search to find them in (0213, 1115): read by the host alone.
  text: async (bytes, o) => (await import('./text.js')).officeText(bytes, o),
  // Its system colours fixed as it is added (0683): read where a file is added, not where one is only shown.
  kept: async (bytes) => (await import('./kept.js')).keptOffice(bytes),
  // Its fields kept in the file, as its custom properties (0766): read and written where the host asks.
  properties: {
    where: 'in the file, as its custom properties',
    read: async (bytes) => (await import('./properties.js')).readProperties(bytes),
    write: async (bytes, fields) => (await import('./properties.js')).writeProperties(bytes, fields),
  },
};
