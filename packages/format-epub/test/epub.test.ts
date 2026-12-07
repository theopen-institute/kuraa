// EPUBs, a shown type (0460): which files they are, and what their view lists, says and keeps.
import { describe, expect, it } from 'vitest';
import { isShownType, shownTypeFor } from '@kuraa-writer/kernel';
import { epubFile, epubIcon } from '../src/index.js';
import { scrubbedCss } from '../src/view/book.js';
import { bookStyles, contentsLines, isLocked, MAX_SIZE, MIN_SIZE, percentText, placeOf, stepSize } from '../src/view/where.js';

describe('the EPUB format', () => {
  it('claims EPUBs by name, in any case, and nothing else', () => {
    for (const p of ['book.epub', 'library/The Waves.EPUB', 'a/b.Epub']) expect(epubFile.match(p)).toBe(true);
    for (const p of ['.epub', 'a/.epub', 'book.epub.md', 'epub', 'book.mobi', 'book.azw3', 'paper.pdf', 'book.epub3']) expect(epubFile.match(p)).toBe(false);
  });

  it('is a shown type: no schema, nothing parsed, nothing read on the host', () => {
    expect(isShownType(epubFile)).toBe(true);
    expect('parse' in epubFile).toBe(false);
    expect(epubFile.text).toBeUndefined();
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
    expect(placeOf(undefined)).toEqual({ cfi: undefined, flow: 'paginated', size: 100 });
    expect(placeOf({ cfi: 'epubcfi(/6/4!/4/2/1:0)', flow: 'scrolled', size: 140 })).toEqual({ cfi: 'epubcfi(/6/4!/4/2/1:0)', flow: 'scrolled', size: 140 });
    // A PDF's page and zoom, a size that is no step, an address that is no CFI.
    expect(placeOf({ page: 3, zoom: 1.5 })).toEqual({ cfi: undefined, flow: 'paginated', size: 100 });
    expect(placeOf({ cfi: 'javascript:1', flow: 'sideways', size: 999 })).toEqual({ cfi: undefined, flow: 'paginated', size: 100 });
    expect(placeOf('epubcfi(/6/4)')).toEqual({ cfi: undefined, flow: 'paginated', size: 100 });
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
});
