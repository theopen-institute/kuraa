// What the EPUB view says and keeps (0460), apart from the DOM: its contents as a list, where the reader is, the size
// of its type, the place kept with its tab. Tested on their own (test/epub.test.ts).

/** A heading of a book's contents, as its navigation document names it (foliate-js's `book.toc`). */
export interface ContentsItem {
  label?: string;
  href?: string;
  subitems?: ContentsItem[] | null;
}

/** A heading of the contents as the view lists it: one line each, indented by its depth. */
export interface ContentsLine {
  label: string;
  href: string;
  depth: number;
}

/** The contents, depth first, as one list; headings with nowhere to go, or no words, left out (their own headings kept). */
export function contentsLines(toc: readonly ContentsItem[] | null | undefined, depth = 0): ContentsLine[] {
  const lines: ContentsLine[] = [];
  for (const item of toc ?? []) {
    const label = (item.label ?? '').replace(/\s+/g, ' ').trim();
    if (label && item.href) lines.push({ label, href: item.href, depth });
    lines.push(...contentsLines(item.subitems, depth + 1));
  }
  return lines;
}

/** How far through the book, as people read it: `34%`; never 100% before its end, nor 0% after its start. */
export function percentText(fraction: number | undefined): string {
  if (fraction === undefined || !Number.isFinite(fraction)) return '';
  const f = Math.min(1, Math.max(0, fraction));
  const p = Math.round(f * 100);
  return `${f > 0 && p === 0 ? 1 : f < 1 && p === 100 ? 99 : p}%`;
}

/** The type's size, in percent of the book's own: a step at a time, within reason. */
export const SIZES = [70, 80, 90, 100, 110, 120, 140, 160, 190, 220] as const;
export const DEFAULT_SIZE = 100;
export const MIN_SIZE = SIZES[0];
export const MAX_SIZE = SIZES[SIZES.length - 1] as (typeof SIZES)[number];

/** One step larger (1) or smaller (−1) than `size`, staying at either end. */
export function stepSize(size: number, by: 1 | -1): number {
  if (by > 0) return SIZES.find((s) => s > size) ?? MAX_SIZE;
  return [...SIZES].reverse().find((s) => s < size) ?? MIN_SIZE;
}

/** How a book is read: a page at a time, turned, or one long column, scrolled. */
export type Flow = 'paginated' | 'scrolled';

/**
 * The type a book is read in (1152): its own, or one with serifs or without, over what the book asks for. Each of those is
 * the computer's: the book is a page of its own, without the app's fonts.
 */
export const FONTS = { book: null, serif: '"Iowan Old Style", Charter, Georgia, serif', sans: 'system-ui, sans-serif' } as const;
export type BookFont = keyof typeof FONTS;

/** How long a line may be, in pixels (1152): a column no wider, whatever the pane. */
export const WIDTHS = { narrow: 520, medium: 680, wide: 900 } as const;
export type LineWidth = keyof typeof WIDTHS;

/**
 * The colours a book is read in (1153): the app's, or sepia, a warm page with brown text, whether the app is light or dark.
 * The page and its text, as CSS; null, the app's.
 */
export const COLOURS = { app: null, sepia: { page: '#f4ecd8', text: '#433422' } } as const;
export type BookColours = keyof typeof COLOURS;

const among = <T extends object>(of: T, given: unknown, or: keyof T): keyof T => (typeof given === 'string' && Object.hasOwn(of, given) ? (given as keyof T) : or);

/** Where the view was left, kept with its tab (`FormatViewContext.keep`, 0214): the place in the book and how it was read. */
export interface EpubPlace {
  /** The place in the book, as an EPUB CFI (foliate-js's `lastLocation.cfi`). */
  cfi?: string;
  flow: Flow;
  size: number;
  font: BookFont;
  width: LineWidth;
  colours: BookColours;
}

/** A place given back (`FormatViewContext.place`): this view's own shape, or the first time nothing; anything else passed over. */
export function placeOf(given: unknown): EpubPlace {
  const p = (given && typeof given === 'object' ? given : {}) as Partial<Record<keyof EpubPlace, unknown>>;
  return {
    cfi: typeof p.cfi === 'string' && p.cfi.startsWith('epubcfi(') ? p.cfi : undefined,
    flow: p.flow === 'scrolled' ? 'scrolled' : 'paginated',
    size: typeof p.size === 'number' && (SIZES as readonly number[]).includes(p.size) ? p.size : DEFAULT_SIZE,
    font: among(FONTS, p.font, 'book'),
    width: among(WIDTHS, p.width, 'medium'),
    colours: among(COLOURS, p.colours, 'app'),
  };
}

/**
 * The look given each chapter, over the book's own (foliate-js's `setStyles`): the app's colour for its text where
 * the book gives none, links as the text with a line under them, the size chosen, and lines a little apart; the font
 * chosen over the book's, but for code, which keeps its own.
 */
export function bookStyles({ size, color, scheme, font = 'book' }: { size: number; color: string; scheme: 'light' | 'dark'; font?: BookFont }): string {
  return [
    `html { color-scheme: ${scheme}; color: ${color}; font-size: ${size}%; }`,
    'body { color: inherit; background: none; }',
    'a:any-link { color: inherit; text-decoration: underline; }',
    'p, li, blockquote, dd { line-height: 1.5; }',
    'img, svg, video { max-width: 100%; }',
    ...(FONTS[font] ? [`body, body :not(pre, code, kbd, samp, pre *, code *, svg *, math *) { font-family: ${FONTS[font]} !important; }`] : []),
  ].join('\n');
}
