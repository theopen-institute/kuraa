// EPUBs, a shown type (0460): which files they are, and what their view lists, says and keeps.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DOMParser as LinkedomParser } from 'linkedom';
import { isShownType, shownTypeFor } from '@kuraa-writer/kernel';
import { isLocked } from '../src/file.js';
import { epubFile, epubIcon } from '../src/index.js';
import { AS_TEXT, CHAPTER_CSP, guarded, handedOn, scrubbed, scrubbedCss } from '../src/view/book.js';
import { bookStyles, contentsLines, MAX_SIZE, MIN_SIZE, percentText, placeOf, stepSize } from '../src/view/where.js';

describe('the EPUB format', () => {
  it('claims EPUBs by name, in any case, and nothing else', () => {
    for (const p of ['book.epub', 'library/The Waves.EPUB', 'a/b.Epub']) expect(epubFile.match(p)).toBe(true);
    for (const p of ['.epub', 'a/.epub', 'book.epub.md', 'epub', 'book.mobi', 'book.azw3', 'paper.pdf', 'book.epub3']) expect(epubFile.match(p)).toBe(false);
  });

  it('is a shown type: no schema, nothing parsed', () => {
    expect(isShownType(epubFile)).toBe(true);
    expect('parse' in epubFile).toBe(false);
    expect(epubFile.mediaType).toBe('application/epub+zip');
  });

  it('has an icon of strokes in a 16×16 box', () => {
    expect(epubFile.icon!('book.epub')).toBe(epubIcon);
    for (const d of epubIcon.paths) expect(d).toMatch(/^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+$/);
  });

  it('is found for a book among other shown types', () => {
    const pdf = { ...epubFile, id: 'pdf', match: (p: string) => p.endsWith('.pdf') };
    expect(shownTypeFor([pdf, epubFile], 'books/waves.epub')?.id).toBe('epub');
    expect(shownTypeFor([pdf, epubFile], 'paper.pdf')?.id).toBe('pdf');
  });
});

describe('reading a book', () => {
  it('lists its contents depth first, indented, leaving out headings with nowhere to go', () => {
    const toc = [
      { label: ' Part  One ', href: 'p1.xhtml', subitems: [{ label: 'Chapter 1', href: 'c1.xhtml' }, { label: 'Chapter 2', href: 'c2.xhtml#s' }] },
      // A heading with no address of its own: its own headings kept, a level in.
      { label: 'Part Two', subitems: [{ label: 'Chapter 3', href: 'c3.xhtml' }] },
      { label: '', href: 'blank.xhtml' },
    ];
    expect(contentsLines(toc)).toEqual([
      { label: 'Part One', href: 'p1.xhtml', depth: 0 },
      { label: 'Chapter 1', href: 'c1.xhtml', depth: 1 },
      { label: 'Chapter 2', href: 'c2.xhtml#s', depth: 1 },
      { label: 'Chapter 3', href: 'c3.xhtml', depth: 1 },
    ]);
    expect(contentsLines(undefined)).toEqual([]);
  });

  it('says how far through it is, never 0% once started nor 100% before its end', () => {
    expect(percentText(0)).toBe('0%');
    expect(percentText(0.001)).toBe('1%');
    expect(percentText(0.344)).toBe('34%');
    expect(percentText(0.999)).toBe('99%');
    expect(percentText(1)).toBe('100%');
    expect(percentText(undefined)).toBe('');
    expect(percentText(Number.NaN)).toBe('');
  });

  it('steps the size of its type, staying at either end', () => {
    expect(stepSize(100, 1)).toBe(110);
    expect(stepSize(100, -1)).toBe(90);
    expect(stepSize(105, 1)).toBe(110);
    expect(stepSize(105, -1)).toBe(100);
    expect(stepSize(MAX_SIZE, 1)).toBe(MAX_SIZE);
    expect(stepSize(MIN_SIZE, -1)).toBe(MIN_SIZE);
  });

  it('keeps where it was left in its own shape, passing over any other', () => {
    const asItIs = { cfi: undefined, flow: 'paginated', size: 100, font: 'book', width: 'medium', colours: 'app' };
    expect(placeOf(undefined)).toEqual(asItIs);
    const left = { cfi: 'epubcfi(/6/4!/4/2/1:0)', flow: 'scrolled', size: 140, font: 'serif', width: 'wide', colours: 'sepia' };
    expect(placeOf(left)).toEqual(left);
    // A PDF's page and zoom, a size that is no step, an address that is no CFI.
    expect(placeOf({ page: 3, zoom: 1.5 })).toEqual(asItIs);
    expect(placeOf({ cfi: 'javascript:1', flow: 'sideways', size: 999, font: 'toString', width: 7, colours: 'green' })).toEqual(asItIs);
    expect(placeOf('epubcfi(/6/4)')).toEqual(asItIs);
  });

  it('tells a locked book from one whose fonts are only obfuscated', () => {
    expect(isLocked(null)).toBe(false);
    const fonts = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
      <enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></enc:EncryptedData>
      <enc:EncryptedData><enc:EncryptionMethod Algorithm='http://ns.adobe.com/pdf/enc#RC'/></enc:EncryptedData></encryption>`;
    expect(isLocked(fonts)).toBe(false);
    const adept = `<encryption><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>`;
    expect(isLocked(adept)).toBe(true);
    expect(isLocked(fonts.replace('</encryption>', adept.slice('<encryption>'.length)))).toBe(true);
  });

  it('draws its chapters in the colour and size given', () => {
    const css = bookStyles({ size: 120, color: 'rgb(230, 230, 230)', scheme: 'dark' });
    expect(css).toContain('font-size: 120%');
    expect(css).toContain('color: rgb(230, 230, 230)');
    expect(css).toContain('color-scheme: dark');
    // The book's own font, unless another is chosen (1152).
    expect(css).not.toContain('font-family');
    expect(bookStyles({ size: 100, color: 'black', scheme: 'light', font: 'sans' })).toContain('font-family: system-ui, sans-serif !important');
  });
});

describe('nothing fetched from outside a book', () => {
  it('empties a stylesheet’s addresses on the web, keeping the book’s own', () => {
    expect(scrubbedCss('p { background: url(https://example.org/pixel.png) }')).toBe('p { background: url("") }');
    expect(scrubbedCss("p { background: url( '//example.org/a.png' ) }")).toBe('p { background: url("") }');
    expect(scrubbedCss('@font-face { src: url("blob:http://localhost/1") }')).toBe('@font-face { src: url("blob:http://localhost/1") }');
    expect(scrubbedCss('p { background: url(data:image/png;base64,AAA) }')).toBe('p { background: url(data:image/png;base64,AAA) }');
    expect(scrubbedCss('p { background: url(images/a.png) }')).toBe('p { background: url(images/a.png) }');
    expect(scrubbedCss('@import "https://example.org/x.css";\np {}')).toBe('\np {}');
    expect(scrubbedCss('@import url(https://example.org/x.css);p{}')).toBe('p{}');
  });

  it('empties them however they are written: escaped, without a space, in an image set (0792 A6)', () => {
    expect(scrubbedCss('@import"https://example.org/x.css";p{}')).toBe('p{}');
    expect(scrubbedCss('p { background: \\75rl(https://example.org/pixel.png) }')).toBe('p { background: url("") }');
    expect(scrubbedCss('p { background: u\\rl(https://example.org/pixel.png) }')).toBe('p { background: url("") }');
    expect(scrubbedCss('p { background: url(https\\3a //example.org/pixel.png) }')).toBe('p { background: url("") }');
    expect(scrubbedCss('p { background: url("ht\\9 tps://example.org/pixel.png") }')).toBe('p { background: url("") }');
    expect(scrubbedCss('p { background: image-set("https://example.org/a.png" 1x, "b.png" 2x) }')).toBe('p { background: url("") }');
    expect(scrubbedCss("p { background: -webkit-image-set('//example.org/a.png' 1x) }")).toBe('p { background: url("") }');
    expect(scrubbedCss('p { background: image-set(url(https://example.org/a.png) 1x) }')).toBe('p { background: image-set(url("") 1x) }');
    // The book's own, and what loads nothing, as they were.
    expect(scrubbedCss('p { background: image-set("a.png" 1x, url(blob:http://localhost/2) 2x) }')).toBe('p { background: image-set("a.png" 1x, url(blob:http://localhost/2) 2x) }');
    expect(scrubbedCss('p { width: calc(var(--x) * 2); color: rgb(0 0 0); content: "\\201C" }')).toBe('p { width: calc(var(--x) * 2); color: rgb(0 0 0); content: "\\201C" }');
  });
});

describe('nothing in a book runs', () => {
  // As the page has them, linkedom's here (its documents written out by their toString).
  const globals = globalThis as unknown as Record<string, unknown>;
  const before = { DOMParser: globals.DOMParser, XMLSerializer: globals.XMLSerializer };
  beforeAll(() => {
    globals.DOMParser = LinkedomParser;
    globals.XMLSerializer = class {
      serializeToString(d: { toString(): string }) {
        return d.toString();
      }
    };
  });
  afterAll(() => Object.assign(globals, before));
  const chapter = (head: string, body: string) => `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink"><head>${head}<title>T</title></head><body>${body}</body></html>`;

  it('takes out what would run, however it is written, and gives the chapter a policy that lets nothing run', () => {
    const out = scrubbed(chapter(
      '<base href="https://example.org/"/><meta http-equiv="refresh" content="0;url=https://example.org/"/><script src="a.js"></script>',
      [
        '<p onclick="alert(1)" ONMOUSEOVER="alert(2)">Hello</p>',
        '<a href="javascript:alert(3)">one</a><a href="java&#x09;script:alert(4)">two</a><a href=" &#x0A;JavaScript:alert(5)">three</a>',
        '<iframe srcdoc="&lt;script&gt;alert(6)&lt;/script&gt;"></iframe>',
        '<svg xmlns="http://www.w3.org/2000/svg"><a><set attributeName="href" to="javascript:alert(7)"/><animate attributeName="href" values="#a;javascript:alert(8)"/><text>x</text></a></svg>',
        '<form action="javascript:alert(9)"><button formaction="javascript:alert(10)">go</button></form>',
        '<img src="https://example.org/pixel.png" alt="p"/><img src="images/a.png" alt="a"/>',
        '<a href="chapter2.xhtml">next</a><a href="https://example.org/">the web</a>',
      ].join(''),
    ), 'application/xhtml+xml');
    expect(out).not.toMatch(/<script|<base|refresh|onclick|onmouseover|srcdoc|alert\(/i);
    expect(out).not.toContain('https://example.org/pixel.png');
    // The book's own, and a link to the web (followed only when clicked, outside the app), kept.
    expect(out).toContain('images/a.png');
    expect(out).toContain('href="chapter2.xhtml"');
    expect(out).toContain('href="https://example.org/"');
    expect(out).toContain('<p>Hello</p>');
    // Its own policy first in its head.
    const meta = /<head>(<meta [^>]*>)/.exec(out)?.[1] ?? '';
    expect(meta).toContain('http-equiv="Content-Security-Policy"');
    expect(meta).toContain(`content="${CHAPTER_CSP}"`);
  });

  it('scrubs a chapter that says its parser failed, rather than letting it through as it is', () => {
    const out = scrubbed(chapter('', '<parsererror xmlns="http://www.w3.org/1999/xhtml">x</parsererror><script>alert(1)</script><p onclick="alert(2)">p</p>'), 'application/xhtml+xml');
    expect(out).not.toMatch(/<script|onclick/);
  });

  it('gives no head to a chapter without one: every place in it stays where it was', () => {
    const out = scrubbed('<html xmlns="http://www.w3.org/1999/xhtml"><body><p>p</p></body></html>', 'application/xhtml+xml');
    expect(out).not.toContain('<head');
    expect(out).toContain('<p>p</p>');
  });

  // 0972 (security audit of 2026-12-20, CP-1): a chapter whose type was written otherwise went to its frame unscrubbed.
  it('scrubs a chapter and a stylesheet by their type however it is written, and hands on any other kind as text', async () => {
    const page = chapter('', '<script>alert(1)</script><p onclick="alert(2)">p</p>');
    for (const type of ['APPLICATION/XHTML+XML', 'application/xhtml+xml; charset=utf-8', ' Text/HTML ']) {
      const handed = handedOn(type, page);
      expect(handed.type).toBe(type.split(';')[0]!.trim().toLowerCase());
      const out = (await handed.data) as string;
      expect(out).not.toMatch(/<script|onclick|alert/);
      expect(out).toContain(CHAPTER_CSP);
    }
    const css = handedOn('TEXT/CSS', 'p { background: url(https://example.org/p.png) }');
    expect(css.type).toBe('text/css');
    expect(await css.data).not.toContain('example.org');
    // Markup given as bytes, never parsed nor scrubbed, is not handed on.
    expect(await handedOn('image/SVG+xml', new Blob(['<svg onload="alert(1)"/>'])).data).toBe('');
    // A picture, a font, a sound: as they are, by their essence.
    const picture = new Blob(['x']);
    expect(handedOn('IMAGE/PNG', picture)).toEqual({ type: 'image/png', data: picture });
    expect(handedOn('application/vnd.ms-opentype', picture).type).toBe('application/vnd.ms-opentype');
    expect(handedOn('font/woff2', picture).type).toBe('font/woff2');
    // Anything else, as text: a type not foreseen fails closed.
    for (const type of ['application/xml', 'application/xslt+xml', 'text/xml', 'application/x-unknown', 'TEXT/JAVASCRIPT', '']) {
      expect(handedOn(type, picture).type).toBe(AS_TEXT);
    }
  });

  it('has foliate-js read a book’s types as a browser does, and refuses its scripts however their type is written', async () => {
    // A book as foliate-js opened it: its manifest's types as the package wrote them.
    const transformTarget = new EventTarget();
    const book = guarded({ sections: [{}], resources: { manifest: [{ mediaType: 'APPLICATION/XHTML+XML' }, { mediaType: 'Text/CSS; charset=utf-8' }, { mediaType: 'image/png' }] }, transformTarget });
    // So that foliate-js parses and rewrites them, and they reach the scrubber as markup and CSS.
    expect(book.resources?.manifest?.map((i) => i.mediaType)).toEqual(['application/xhtml+xml', 'text/css', 'image/png']);
    const load = { type: 'TEXT/JAVASCRIPT', isScript: false, allow: true as boolean };
    transformTarget.dispatchEvent(new CustomEvent('load', { detail: load }));
    expect(load.allow).toBe(false);
    const data = { type: 'APPLICATION/XHTML+XML', data: Promise.resolve(new Blob(['<p onclick="alert(1)">p</p>'])) as unknown };
    transformTarget.dispatchEvent(new CustomEvent('data', { detail: data }));
    expect(data.type).toBe('application/xhtml+xml');
    expect(await data.data).toBe('');
  });
});
