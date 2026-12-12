// A book opened from its bytes (0460), by foliate-js: its zip read, its package and contents parsed, each chapter
// made ready to draw, nothing in it run. Only an EPUB: foliate-js reads PDFs, MOBI, FB2 and comics too, which its own
// `makeBook` would pick by sniffing; here a file is an EPUB because its format claimed it, as 0198 decides by name.
//
// Nothing in a book runs (0018, as a PDF's forms and scripts are off, 0198). The app's policy is what holds that: a
// chapter is drawn in a frame of the page's own origin (foliate-js needs one, to lay it out in columns), which takes
// the page's policy with it, and the page's lets only the app's own scripts run (`script-src 'self'`), no script of a
// `blob:` and no inline one or handler. As well, scripts are taken out before a chapter is drawn: a script file of the
// book is never loaded, and each chapter loses its `<script>`s, its `on…` handlers and its `javascript:` links.
import { EPUB } from 'foliate-js/epub.js';
import { BlobReader, BlobWriter, configure, TextWriter, ZipReader } from 'foliate-js/vendor/zip.js';
import { isLocked } from './where.js';

/** What the view needs of a book opened by foliate-js (its `EPUB`). */
export interface Book {
  metadata?: { title?: unknown; language?: unknown };
  toc?: import('./where.js').ContentsItem[];
  /** Its chapters, in the order the book is read (its spine): each parsed on its own, where it is, and whether in that order. */
  sections: { createDocument?(): Promise<Document>; cfi?: string; linear?: string }[];
  rendition?: { layout?: string };
  destroy?(): void;
}

/** A book that could not be opened, said in words. */
export class Unreadable extends Error {
  constructor(readonly why: 'locked' | 'damaged', cause?: unknown) {
    super(why === 'locked' ? 'locked' : 'damaged', { cause });
  }
}

const MARKUP = new Set(['application/xhtml+xml', 'text/html', 'image/svg+xml']);
const CSS = 'text/css';
const JAVASCRIPT = /^\s*javascript:/i;
/** An address on the web, or anywhere but the book: `https://…`, `//host/…`. */
const OUTSIDE = /^\s*(?:[a-z][\w+.-]*:|\/\/)/i;
/** What an element loads from its address as the chapter is drawn (a link of `<a>` is followed only when clicked). */
const LOADS = /^(src|srcset|poster|data|background)$/i;
/** Whether an address is outside the book: the web, not one of the book's own files foliate-js made (`blob:`) nor `data:`. */
const fromOutside = (address: string) => OUTSIDE.test(address) && !/^\s*(blob|data):/i.test(address);

/** A stylesheet's text with nothing it would fetch from outside the book: such a `url(…)` emptied, such an `@import` dropped. */
export function scrubbedCss(css: string): string {
  // The imports first: one by `url(…)` is dropped whole, not left importing nothing.
  return css
    .replace(/@import\s+(?:url\()?\s*["']?\s*(?:https?:|\/\/)[^;]*;?/gi, '')
    .replace(/url\(\s*(["']?)\s*((?:[a-z][\w+.-]*:|\/\/)[^"')]*)\1\s*\)/gi, (whole, _q, url: string) => (fromOutside(url) ? 'url("")' : whole));
}

/**
 * A chapter (or picture) of markup with nothing in it that would run, and nothing it would fetch from outside the
 * book (a picture on the web would tell its server the book was opened): its `<script>`s, `on…` handlers and
 * `javascript:` addresses taken out, and what it would load from the web. Its text kept as it was otherwise.
 */
export function scrubbed(text: string, type: string): string {
  const doc = new DOMParser().parseFromString(text, type as DOMParserSupportedType);
  if (doc.querySelector('parsererror')) return text; // foliate-js has parsed it already; what it could not parse, it draws as HTML
  let changed = false;
  // A refresh would take the chapter's frame elsewhere (the policy lets a frame show only what the page makes, as well).
  for (const el of doc.querySelectorAll('script, meta[http-equiv]')) {
    if (el.localName === 'meta' && !/refresh/i.test(el.getAttribute('http-equiv') ?? '')) continue;
    el.remove();
    changed = true;
  }
  for (const el of doc.querySelectorAll('*')) {
    const name = el.localName.toLowerCase();
    for (const attr of [...el.attributes]) {
      const key = attr.localName;
      const runs = /^on/i.test(key) || ((key === 'href' || key === 'action' || key === 'formaction' || LOADS.test(key)) && JAVASCRIPT.test(attr.value));
      // A stylesheet linked, or a picture an SVG draws (`<image href>`, `xlink:href`), is loaded; a link of `<a>` is not.
      const loads = LOADS.test(key) || (key === 'href' && (name === 'link' || name === 'image' || name === 'use' || name === 'feimage'));
      // srcset: candidates apart by commas, each an address and its size.
      const addresses = key === 'srcset' ? attr.value.split(',').map((c) => c.trim().split(/\s+/)[0] ?? '') : [attr.value];
      if (runs || (loads && addresses.some(fromOutside))) {
        el.removeAttributeNode(attr);
        changed = true;
      } else if (key === 'style') {
        const css = scrubbedCss(attr.value);
        if (css !== attr.value) {
          attr.value = css;
          changed = true;
        }
      }
    }
  }
  for (const el of doc.querySelectorAll('style')) {
    const css = scrubbedCss(el.textContent ?? '');
    if (css !== el.textContent) {
      el.textContent = css;
      changed = true;
    }
  }
  return changed ? new XMLSerializer().serializeToString(doc) : text;
}

/** The book in `file`, opened: rejects with `Unreadable` where it is locked or cannot be read as an EPUB. */
export async function openBook(file: Blob): Promise<Book> {
  configure({ useWebWorkers: false });
  let reader: ZipReader;
  let entries: { filename: string; uncompressedSize: number; getData(writer: unknown): Promise<unknown> }[];
  try {
    reader = new ZipReader(new BlobReader(file));
    entries = await reader.getEntries();
  } catch (e) {
    throw new Unreadable('damaged', e);
  }
  const map = new Map(entries.map((e) => [e.filename, e]));
  const loadText = (name: string) => (map.has(name) ? (map.get(name)!.getData(new TextWriter()) as Promise<string>) : null);
  const loadBlob = (name: string, type?: string) => (map.has(name) ? (map.get(name)!.getData(new BlobWriter(type)) as Promise<Blob>) : null);
  const getSize = (name: string) => map.get(name)?.uncompressedSize ?? 0;

  if (isLocked(await loadText('META-INF/encryption.xml'))) throw new Unreadable('locked');

  let book: Book & { transformTarget?: EventTarget };
  try {
    book = (await new EPUB({ loadText, loadBlob, getSize }).init()) as Book & { transformTarget?: EventTarget };
  } catch (e) {
    throw new Unreadable('damaged', e);
  }
  if (!book.sections?.length) throw new Unreadable('damaged');
  // A script of the book is never made a URL; markup is drawn without what would run.
  book.transformTarget?.addEventListener('load', (e) => {
    const detail = (e as CustomEvent<{ isScript: boolean; allow: boolean | Promise<boolean> }>).detail;
    if (detail.isScript) detail.allow = false;
  });
  book.transformTarget?.addEventListener('data', (e) => {
    const detail = (e as CustomEvent<{ data: unknown; type: string }>).detail;
    const { type } = detail;
    if (MARKUP.has(type)) detail.data = Promise.resolve(detail.data).then((d) => (typeof d === 'string' ? scrubbed(d, type) : d));
    else if (type === CSS) detail.data = Promise.resolve(detail.data).then((d) => (typeof d === 'string' ? scrubbedCss(d) : d));
  });
  return book;
}

/** A book's title, in its metadata as a string or a map of languages to strings (foliate-js); else none. */
export function titleOf(book: Book): string | undefined {
  const t = book.metadata?.title;
  if (typeof t === 'string') return t.trim() || undefined;
  if (t && typeof t === 'object') {
    const first = Object.values(t as Record<string, unknown>).find((v) => typeof v === 'string' && v.trim());
    return typeof first === 'string' ? first.trim() : undefined;
  }
  return undefined;
}
