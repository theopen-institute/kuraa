// A PDF's text, as places in it are counted (0202): each page's text items (pdf.js's, in their order) one after
// another, a line ended where pdf.js says one ends, and a blank line between pages. Places in a PDF (a passage
// highlighted, commented on) are offsets in this text, as a document's are in its file's text; what pdf.js draws
// over each page (its text layer: a span for each item, in order) is mapped to it item by item.

/** A text item of a page, as pdf.js gives it (`getTextContent`): marked content has no `str`, and is passed over. */
export interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

export interface PdfPageText {
  /** Where the page's text starts and ends in the whole. */
  start: number;
  end: number;
  /** Where each of its text items (those with `str`, in order: the text layer's spans) starts in the whole. */
  items: number[];
}

export interface PdfText {
  text: string;
  /** Page by page, the first at 0. */
  pages: PdfPageText[];
}

/** Between one page's text and the next's. */
export const PAGE_BREAK = '\n\n';

/** The text of a PDF from its pages' text items. */
export function pdfTextOf(pages: readonly { items: readonly PdfTextItem[] }[]): PdfText {
  let text = '';
  const out: PdfPageText[] = [];
  pages.forEach((page, i) => {
    if (i) text += PAGE_BREAK;
    const start = text.length;
    const items: number[] = [];
    for (const item of page.items) {
      if (item.str === undefined) continue;
      items.push(text.length);
      text += item.str;
      if (item.hasEOL) text += '\n';
    }
    out.push({ start, end: text.length, items });
  });
  return { text, pages: out };
}

/** The page (1-based) a place in the text is on: the last whose text starts at or before it. */
export function pageAt(t: PdfText, offset: number): number {
  let n = 1;
  t.pages.forEach((p, i) => {
    if (p.start <= offset) n = i + 1;
  });
  return n;
}

/** A passage of the text as selected, less the spaces and line ends at its ends. */
export function trimmed(text: string, from: number, to: number): { from: number; to: number } {
  while (from < to && /\s/.test(text[from]!)) from++;
  while (to > from && /\s/.test(text[to - 1]!)) to--;
  return { from, to };
}

/** A passage marked over a PDF (a highlight, a comment's passage), by its place in the text. */
export interface PdfMark {
  id: string;
  from: number;
  to: number;
  /** #rrggbb: its maker's colour. */
  color: string;
  /** A comment's passage is underlined too, so it reads as something to open; a coded one (0511) lighter, underlined in its code's colour. */
  kind?: 'highlight' | 'comment' | 'coding';
  /** Said when the pointer rests on it. */
  title?: string;
}

/** The passage selected in a PDF, by its place in the text, and where it is on the screen. */
export interface PdfSelection {
  from: number;
  to: number;
  rect: DOMRect;
  /** The page it ends on, on the screen (0794: a comment's ＋ beside it). */
  page?: DOMRect;
}

/** Where a PDF is being read (0214): the page at the top of the view, how far down it (0 to 1), and the zoom (null: the width). */
export interface PdfPlace {
  page: number;
  at: number;
  zoom: number | null;
}

/** A place as it was kept, if it is one; else null (kept by another version, or by hand). */
export function pdfPlaceOf(v: unknown): PdfPlace | null {
  const p = v as Partial<PdfPlace> | null;
  if (!p || typeof p !== 'object') return null;
  const page = Number.isInteger(p.page) && (p.page as number) >= 1 ? (p.page as number) : null;
  const at = typeof p.at === 'number' && p.at >= 0 && p.at <= 1 ? p.at : null;
  const zoom = p.zoom === null ? null : typeof p.zoom === 'number' && p.zoom >= 0.25 && p.zoom <= 4 ? p.zoom : undefined;
  return page !== null && at !== null && zoom !== undefined ? { page, at, zoom } : null;
}
