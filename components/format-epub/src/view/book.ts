// A book opened from its bytes (0460), by foliate-js: its zip read, its package and contents parsed, each chapter
// made ready to draw, nothing in it run. Only an EPUB: foliate-js reads PDFs, MOBI, FB2 and comics too, which its own
// `makeBook` would pick by sniffing; here a file is an EPUB because its format claimed it, as 0198 decides by name.
//
// Nothing in a book runs (0018, as a PDF's forms and scripts are off, 0198). The app's policy is what holds that: a
// chapter is drawn in a frame of the page's own origin (foliate-js needs one, to lay it out in columns), which takes
// the page's policy with it, and the page's lets only the app's own scripts run (`script-src 'self'`), no script of a
// `blob:` and no inline one or handler. As well, scripts are taken out before a chapter is drawn: a script file of the
// book is never loaded, and each chapter loses its `<script>`s, its `on…` handlers, its frames' `srcdoc`s, its `<base>`
// and its `javascript:` links (as a browser reads an address: `java&#9;script:` too), and carries a policy of its own
// that lets nothing in it run (0792 A6). The frame cannot be given an origin of its own (a sandbox without
// `allow-same-origin`): foliate-js lays the chapter out from the page, through the frame's document, and listens there.
import { EPUB } from 'foliate-js/epub.js';
import { BlobReader, BlobWriter, configure, TextWriter, ZipReader } from 'foliate-js/vendor/zip.js';
import { CHAPTERS, essenceOf, HTML, isLocked, SVG, XHTML } from '../file.js';

/** What the view needs of a book opened by foliate-js (its `EPUB`). */
export interface Book {
  metadata?: { title?: unknown; language?: unknown };
  toc?: import('./where.js').ContentsItem[];
  /** Its chapters, in the order the book is read (its spine): its file, each parsed on its own, where it is, and whether in that order. */
  sections: { id?: string; createDocument?(): Promise<Document>; cfi?: string; linear?: string }[];
  rendition?: { layout?: string };
  /** Its files, as its package lists them, each with the media type it was given. */
  resources?: { manifest?: { href?: string; mediaType?: unknown }[] };
  destroy?(): void;
}

/** A book that could not be opened, said in words. */
export class Unreadable extends Error {
  constructor(readonly why: 'locked' | 'damaged', cause?: unknown) {
    super(why === 'locked' ? 'locked' : 'damaged', { cause });
  }
}

const MARKUP = new Set([XHTML, HTML, SVG]);
const CSS = 'text/css';
/**
 * What a book's file is handed on as when it is neither markup nor a stylesheet: a picture (not an SVG, which is
 * markup), a sound, a film or a font, which run nothing.
 */
const INERT = /^(?:image\/(?!svg\+xml$)[\w.+-]+|audio\/[\w.+-]+|video\/[\w.+-]+|font\/[\w.+-]+|application\/(?:font-[\w.+-]+|x-font-[\w.+-]+|vnd\.ms-opentype))$/;
/** The type of a file of any other kind: shown, if framed, as its text, never as markup (0972). */
export const AS_TEXT = 'text/plain';
const SCRIPT_TYPE = /\/(?:x-)?(?:javascript|ecmascript)$/;
const JAVASCRIPT = /^javascript:/i;
/** An address on the web, or anywhere but the book: `https://…`, `//host/…`. */
const OUTSIDE = /^(?:[a-z][\w+.-]*:|\/\/)/i;
/** What an element loads from its address as the chapter is drawn (a link of `<a>` is followed only when clicked). */
const LOADS = /^(src|srcset|poster|data|background)$/i;
/** What an SVG animation sets another attribute to (`<set attributeName="href" to="javascript:…">`): its values, apart by `;`. */
const SETS = /^(to|from|by|values)$/i;
/**
 * An address as a browser reads it (the URL standard): white space and controls before it left out, and a tab or a
 * line's end anywhere in it, so that `java&#9;script:` is `javascript:`.
 */
const asRead = (address: string) => address.replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+/, '');
/** Whether an address is outside the book: the web, not one of the book's own files foliate-js made (`blob:`) nor `data:`. */
const fromOutside = (address: string) => OUTSIDE.test(asRead(address)) && !/^(blob|data):/i.test(asRead(address));
/** Whether an address runs what it says. */
const runs = (address: string) => JAVASCRIPT.test(asRead(address));
/** The policy a chapter carries itself (0792 A6), besides the page's, which its frame takes too: nothing in it runs, loads a plugin, or moves its base or a form elsewhere. */
export const CHAPTER_CSP = "script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** CSS's text with its escapes read, as CSS reads them: `\75 ` (hex, and the white space ending it), `\r` (any other character). */
function cssUnescaped(text: string): string {
  return text.replace(/\\(?:([0-9a-fA-F]{1,6})[ \t\n\r\f]?|([^\n\r\f0-9a-fA-F]))/g, (_m, hex: string | undefined, char: string | undefined) => {
    if (char !== undefined) return char;
    const code = Number.parseInt(hex!, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code);
  });
}

/** A function of CSS and what is between its brackets (a string may hold a bracket); its name as written, escapes and all. */
const CSS_FUNCTION = /((?:[\w-]|\\[0-9a-fA-F]{1,6}[ \t\n\r\f]?|\\[^\n\r\f0-9a-fA-F])+)\(((?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[^()"'])*)\)/g;
/** The functions of CSS that load what an address names: `url(…)`, and the images that name one by a string. */
const CSS_LOADS = new Set(['url', 'src', 'image', 'image-set', '-webkit-image-set', 'cross-fade', '-webkit-cross-fade']);
/** The addresses a function names: `url`'s one (written plain or as a string), the others' strings. */
function addressesOf(name: string, args: string): string[] {
  const strings = [...args.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1] ?? m[2] ?? '');
  return name === 'url' && !/^\s*["']/.test(args) ? [args.trim()] : strings;
}

/**
 * A stylesheet's text with nothing it would fetch from outside the book: such a function that loads (`url(…)`,
 * `image-set("…")`, its name or address written with CSS's escapes or not) made `url("")`, such an `@import` dropped.
 */
export function scrubbedCss(css: string): string {
  // The imports first: one by `url(…)` is dropped whole, not left importing nothing.
  return css
    .replace(/@import\s*(?:url\()?\s*["']?\s*(?:https?:|\/\/)[^;]*;?/gi, '')
    .replace(CSS_FUNCTION, (whole, written: string, args: string) => {
      const name = cssUnescaped(written).toLowerCase();
      if (!CSS_LOADS.has(name)) return whole;
      return addressesOf(name, args).some((a) => fromOutside(cssUnescaped(a))) ? 'url("")' : whole;
    });
}

/**
 * A chapter (or picture) of markup with nothing in it that would run, and nothing it would fetch from outside the
 * book (a picture on the web would tell its server the book was opened): its `<script>`s, `on…` handlers and
 * `javascript:` addresses taken out, and what it would load from the web. Its text kept as it was otherwise.
 */
export function scrubbed(text: string, type: string): string {
  const doc = new DOMParser().parseFromString(text, type as DOMParserSupportedType);
  // Whatever was parsed is scrubbed, even where the parser said something was wrong: foliate-js gives each chapter here
  // as it wrote it out again (always well formed), so a `<parsererror>` found is one the book wrote itself, and must
  // not let its chapter through as it is (0792 A6).
  let changed = false;
  // A stylesheet of XSLT named by a processing instruction would have the browser make the chapter again, from what
  // nothing here scrubbed; only a stylesheet of CSS is kept (one of the book's own, scrubbed as it is loaded).
  for (const node of [...doc.childNodes]) {
    if (node.nodeType !== 7 || (node as ProcessingInstruction).target.toLowerCase() !== 'xml-stylesheet') continue;
    if (/\btype\s*=\s*(["'])text\/css\1/i.test((node as ProcessingInstruction).data)) continue;
    node.parentNode?.removeChild(node);
    changed = true;
  }
  // A refresh would take the chapter's frame elsewhere (the policy lets a frame show only what the page makes, as well);
  // a base would send what is left of its addresses elsewhere.
  for (const el of doc.querySelectorAll('script, base, meta[http-equiv]')) {
    if (el.localName === 'meta' && !/refresh/i.test(el.getAttribute('http-equiv') ?? '')) continue;
    el.remove();
    changed = true;
  }
  for (const el of doc.querySelectorAll('*')) {
    const name = el.localName.toLowerCase();
    for (const attr of [...el.attributes]) {
      const key = attr.localName;
      // A frame's own page, written in the attribute (`srcdoc`), is never scrubbed: left out.
      const ran = /^on/i.test(key) || key.toLowerCase() === 'srcdoc'
        || ((key === 'href' || key === 'action' || key === 'formaction' || LOADS.test(key)) && runs(attr.value))
        || (SETS.test(key) && attr.value.split(';').some(runs));
      // A stylesheet linked, or a picture an SVG draws (`<image href>`, `xlink:href`), is loaded; a link of `<a>` is not.
      const loads = LOADS.test(key) || (key === 'href' && (name === 'link' || name === 'image' || name === 'use' || name === 'feimage'));
      // srcset: candidates apart by commas, each an address and its size.
      const addresses = key === 'srcset' ? attr.value.split(',').map((c) => c.trim().split(/\s+/)[0] ?? '') : [attr.value];
      if (ran || (loads && addresses.some(fromOutside))) {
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
  // Its own policy, first in its head, so that nothing in it runs even where its frame took none of the page's: a
  // `blob:` frame takes the policy of the page that made it in the browsers that follow CSP 3, not in every one. Only
  // where it has a head: one put in would move its body, and every place in it (EPUB CFI) with it.
  const head = [...(doc.documentElement?.children ?? [])].find((c) => c.localName.toLowerCase() === 'head');
  if (head) {
    const meta = doc.createElementNS(head.namespaceURI, 'meta');
    meta.setAttribute('http-equiv', 'Content-Security-Policy');
    meta.setAttribute('content', CHAPTER_CSP);
    head.insertBefore(meta, head.firstChild);
    changed = true;
  }
  return changed ? new XMLSerializer().serializeToString(doc) : text;
}

/**
 * A file of the book as it is handed to its frame: markup and stylesheets scrubbed, by their type's essence however it
 * is written; a picture, sound, film or font as it is; anything else as text, which runs nothing, so that a type
 * written in a way not foreseen here fails closed (0972).
 */
export function handedOn(type: string, data: unknown): { type: string; data: unknown } {
  const essence = essenceOf(type);
  if (MARKUP.has(essence) || essence === CSS) {
    // foliate-js gives what it parsed as text; anything else of these kinds was never scrubbed, and is not shown as markup.
    return {
      type: essence,
      data: Promise.resolve(data).then((d) => (typeof d !== 'string' ? '' : essence === CSS ? scrubbedCss(d) : scrubbed(d, essence))),
    };
  }
  return INERT.test(essence) ? { type: essence, data } : { type: AS_TEXT, data };
}

/**
 * A book opened by foliate-js, made to scrub what it draws: its files' types read as a browser reads them, its
 * scripts never made a URL, and each file handed to its frame as `handedOn` says.
 */
export function guarded<B extends Book & { transformTarget?: EventTarget }>(book: B): B {
  // Each file's type as a browser would read it, so that foliate-js parses (and this scrubs) a chapter whose type is
  // written in capitals or with a parameter, as it does one written as it expects (0972).
  for (const item of book.resources?.manifest ?? []) if (typeof item.mediaType === 'string') item.mediaType = essenceOf(item.mediaType);
  // A script of the book is never made a URL; markup is drawn without what would run.
  book.transformTarget?.addEventListener('load', (e) => {
    const detail = (e as CustomEvent<{ type: string; isScript: boolean; allow: boolean | Promise<boolean> }>).detail;
    if (detail.isScript || SCRIPT_TYPE.test(essenceOf(String(detail.type ?? '')))) detail.allow = false;
  });
  book.transformTarget?.addEventListener('data', (e) => {
    const detail = (e as CustomEvent<{ data: unknown; type: string }>).detail;
    const handed = handedOn(String(detail.type ?? ''), detail.data);
    detail.type = handed.type;
    detail.data = handed.data;
  });
  return book;
}

/**
 * A chapter parsed as it is drawn: one of XHTML that is not well formed read again as HTML, as foliate-js does before
 * it draws it (its own `createDocument` does not, and gave the parser's complaint as the chapter's text).
 */
function chapterParsed(text: string, type: string): Document {
  const doc = new DOMParser().parseFromString(text, type as DOMParserSupportedType);
  const broken = type === XHTML && (doc.querySelector('parsererror') || !doc.documentElement?.namespaceURI);
  return broken ? new DOMParser().parseFromString(text, HTML) : doc;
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
  guarded(book);
  // Its chapters by their types now: foliate-js changes that of one not well formed as it draws it.
  const types = new Map((book.resources?.manifest ?? []).map((item) => [item.href, String(item.mediaType)]));
  for (const section of book.sections) {
    const type = types.get(section.id) ?? '';
    section.createDocument = async () => {
      const text = CHAPTERS.has(type) ? await loadText(section.id!) : null;
      if (text === null) throw new Error('no such chapter');
      return chapterParsed(text, type);
    };
  }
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
