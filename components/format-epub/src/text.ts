// An EPUB's text as places in it are counted (0693), read for the host (0213: search finds words in it): its chapters'
// text, in the order the book is read, by the same walk its view counts places with (./places.ts), so that an offset
// found in this text is one the view brings into view. The host has no DOM, on a computer or on a phone: the zip is read
// with fflate, and its markup by htmlparser2 into as much of a tree as the walk needs. Nothing in a book is run, drawn
// or fetched here. A book is anybody's: what it unpacks to is bounded before it is unpacked, as an office file's parts
// are (0972), and chapters are read one at a time, the host's other work let in between them, until it is stopped or
// has as much text as the host keeps. Loaded only once a book's text is asked for (index.ts), which the client never does.
import { unzipSync } from 'fflate';
import { Parser } from 'htmlparser2';
import type { ShownText } from '@kuraa-writer/format-kit';
import { CHAPTERS, essenceOf, isLocked, SVG } from './file.js';
import { bookText, type Chapter } from './places.js';

/** The most a book's chapters may unpack to and how many tags they may have, all together, and how many files it may hold. */
export const EPUB_MOST = { bytes: 32 * 1024 * 1024, tags: 1_000_000, files: 10_000 };
/** As much text as the host keeps of a file: no more chapters are read past it. */
const MOST_TEXT = 4 * 1024 * 1024;

/** The files of a book that `wanted` names, as text. Throws where it is not a zip, or past the bounds: by the sizes the zip declares, which the unpacking holds each file to. */
function filesOf(bytes: Uint8Array, wanted: (name: string) => boolean, most: typeof EPUB_MOST): Map<string, string> {
  let count = 0;
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (++count > most.files) throw new Error(`it holds more than ${most.files} files`);
      if (!wanted(f.name)) return false;
      total += f.compression === 0 ? f.size : f.originalSize;
      if (total > most.bytes) throw new Error(`its text unpacks to more than ${most.bytes / 1024 / 1024} MB`);
      return true;
    },
  });
  // Each tag is a part of what is made of them (below), many times its size: counted before any is.
  let tags = 0;
  for (const data of Object.values(files)) for (let i = data.indexOf(0x3c); i >= 0; i = data.indexOf(0x3c, i + 1)) tags++;
  if (tags > most.tags) throw new Error(`it has more than ${most.tags} tags`);
  const utf8 = new TextDecoder();
  // A line's end as a parser reads one, however the file writes it.
  return new Map(Object.entries(files).map(([name, data]) => [name, utf8.decode(data).replace(/\r\n?/g, '\n')]));
}

/** An element or a stretch of text, with as much of the DOM's own names as the walk (./places.ts) reads. */
class Part {
  firstChild: Part | null = null;
  nextSibling: Part | null = null;
  private last: Part | null = null;

  constructor(
    readonly nodeType: 1 | 3,
    readonly localName: string,
    public data: string,
    private readonly attributes: Record<string, string> = {},
  ) {}

  append(child: Part): Part {
    if (this.last) this.last.nextSibling = child;
    else this.firstChild = child;
    return (this.last = child);
  }

  /** Text put after what is in it: one stretch with the text before it, which the parser gives a piece at a time. */
  addText(data: string): void {
    if (this.last?.nodeType === 3) this.last.data += data;
    else this.append(new Part(3, '', data));
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes[name] !== undefined;
  }

  /** The elements in it, of a name where one is given. */
  children(name?: string): Part[] {
    const out: Part[] = [];
    for (let c = this.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (!name || c.localName === name)) out.push(c);
    return out;
  }
}

/**
 * Markup read into its parts. `xml`: as XML; else as a chapter is: HTML's entities known and its empty elements empty,
 * and one closed in itself (`<a id="p1"/>`) closed, so that one of XHTML and one that is not well formed, which the view
 * reads as HTML, have the text they have there.
 */
function parsed(text: string, xml = false): Part {
  const top = new Part(1, '', '');
  const open = [top];
  const parser = new Parser(
    {
      onopentag: (name, attributes) => void open.push(open.at(-1)!.append(new Part(1, name.slice(name.indexOf(':') + 1), '', attributes))),
      onclosetag: () => void open.pop(),
      ontext: (data) => open.at(-1)!.addText(data),
    },
    { xmlMode: xml, recognizeSelfClosing: true, recognizeCDATA: true },
  );
  parser.end(text);
  return top;
}

/** A chapter as the walk reads it: its body, or, of a picture (SVG) that is a chapter, all of it. */
function chapterOf(text: string, type: string): Chapter {
  const top = parsed(text);
  const root = top.children()[0];
  const body = root?.localName === 'html' ? (root.children('body')[0] ?? root) : type === SVG && root ? root : top;
  return { body, documentElement: body } as unknown as Chapter;
}

/** The place in the zip of a file that the one at `from` names, as foliate-js finds it. */
function pathOf(href: string, from: string): string {
  const root = 'https://book.invalid/';
  try {
    const url = new URL(href, root + from);
    url.search = '';
    return decodeURI(url.href.replace(root, ''));
  } catch {
    return href;
  }
}

/** A book's text. Rejects where it is locked (DRM), is no EPUB, or is past the bounds, and once `signal` is aborted. */
export async function epubText(bytes: Uint8Array, o?: { signal?: AbortSignal }, most = EPUB_MOST): Promise<ShownText> {
  const CONTAINER = 'META-INF/container.xml';
  const ENCRYPTION = 'META-INF/encryption.xml';
  const about = filesOf(bytes, (name) => name === CONTAINER || name === ENCRYPTION, most);
  if (isLocked(about.get(ENCRYPTION))) throw new Error('it is locked (DRM)');
  const container = parsed(about.get(CONTAINER) ?? '', true).children('container')[0];
  const packageAt = container?.children('rootfiles')[0]?.children('rootfile')
    .find((f) => f.getAttribute('media-type') === 'application/oebps-package+xml')?.getAttribute('full-path');
  const packaged = packageAt ? parsed(filesOf(bytes, (name) => name === packageAt, most).get(packageAt) ?? '', true).children('package')[0] : undefined;
  if (!packageAt || !packaged) throw new Error('it is not an EPUB');

  const items = new Map((packaged.children('manifest')[0]?.children('item') ?? []).map((item) => [
    item.getAttribute('id'),
    { path: pathOf(item.getAttribute('href') ?? '', packageAt), type: essenceOf(item.getAttribute('media-type') ?? '') },
  ]));
  const spine = (packaged.children('spine')[0]?.children('itemref') ?? []).flatMap((ref) => {
    const item = items.get(ref.getAttribute('idref'));
    return item ? [{ ...item, linear: ref.getAttribute('linear') !== 'no' }] : [];
  });
  const read = new Set(spine.filter((s) => CHAPTERS.has(s.type)).map((s) => s.path));
  const files = filesOf(bytes, (name) => read.has(name), most);
  const chapters = spine.map(({ path, type, linear }) => ({
    linear,
    load: async () => {
      // The host's other work first, and its word to stop, if it gives one.
      await new Promise<void>((resolve) => setImmediate(resolve));
      const text = CHAPTERS.has(type) ? files.get(path) : undefined;
      if (text === undefined) throw new Error('no such chapter');
      return chapterOf(text, type);
    },
  }));
  return { text: (await bookText(chapters, o?.signal, MOST_TEXT)).text };
}
