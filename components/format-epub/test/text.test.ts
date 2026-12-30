// An EPUB's text read on the host, without a DOM (0213: search finds words in books), its places counted as its view
// counts them; and what is found in an open book (0460). That the two agree in a browser, on a book written as books are
// found, is dev/tests/e2e/epub-files.spec.ts.
import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';
import { zipSync } from 'fflate';
import { epubFile } from '../src/index.js';
import { bookText } from '../src/places.js';
import { EPUB_MOST, epubText } from '../src/text.js';
import { folded, foundIn } from '../src/view/find.js';
import { foundBook, simpleBook, xhtml, zip } from '../../../dev/tests/e2e/epubs.js';

const bytes = (b: Buffer) => new Uint8Array(b);

describe("a book's text on the host", () => {
  it('is its chapters in the order it is read, however its files are written', async () => {
    const { text, pages } = await epubFile.text!(bytes(foundBook('heron')));
    expect(text).toBe([
      'I.\u00a0The Shore', 'Cafés & boats—the café', 'by the sea, \u{1f30a} wide.', 'first line', '  second line', 'A', 'B', '1 < 2 and on',
      'Not well\u00a0formed', 'a line on & more', 'Another', 'One', 'Two',
      'North',
      'V', 'Long after, the heron came back to the café.',
      'A note apart.', '',
    ].join('\n'));
    // A book has no pages of its own to say a line by.
    expect(pages).toBeUndefined();
  });

  it("has each chapter's text where the walk of its document has it", async () => {
    const bodies = [
      '<h1>  One\n </h1><p>The <em>tide</em>,<br/>  then   the sea.</p><script>var x = "&lt;p>";</script><p epub:type="footnote">A note<sup>1</sup>.</p>',
      '<div><p>Two</p>loose words<ul><li>a<ul><li>b</li></ul></li></ul></div><svg xmlns="http://www.w3.org/2000/svg"><text>drawn</text></svg><p>after</p>',
      '<p>x<span hidden="">no</span> y</p><pre>\n  kept\n</pre>',
    ];
    const book = simpleBook('Three', bodies.map((b, i) => [`Chapter ${i}`, b]));
    const viewed = await bookText(bodies.map((b) => ({ load: async () => new DOMParser().parseFromString(xhtml('T', b), 'text/xml') as unknown as Document, linear: true })));
    expect((await epubText(bytes(book))).text).toBe(viewed.text);
  });

  it('refuses a locked book, what is no EPUB, and one that unpacks past the bounds, before unpacking it', async () => {
    const files = (more: Record<string, string>) => zipSync(Object.fromEntries(Object.entries({
      'META-INF/container.xml': '<container><rootfiles><rootfile full-path="p.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      'p.opf': '<package><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
      'a.xhtml': '<html><body><p>Words.</p></body></html>',
      ...more,
    }).map(([name, text]) => [name, new TextEncoder().encode(text)])));
    expect((await epubText(files({}))).text).toBe('Words.\n');
    const locked = '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>';
    await expect(epubText(files({ 'META-INF/encryption.xml': locked }))).rejects.toThrow('locked');
    await expect(epubText(new TextEncoder().encode('not a zip'))).rejects.toThrow();
    await expect(epubText(bytes(zip([['mimetype', 'application/epub+zip']])))).rejects.toThrow('not an EPUB');
    // A chapter of one letter repeated, a thousandth of its size in the zip.
    const large = files({ 'a.xhtml': 'a'.repeat(200_000) });
    expect(large.length).toBeLessThan(5_000);
    await expect(epubText(large, {}, { ...EPUB_MOST, bytes: 100_000 })).rejects.toThrow('unpacks to more');
    await expect(epubText(large, {}, { ...EPUB_MOST, files: 2 })).rejects.toThrow('more than 2 files');
    await expect(epubText(files({ 'a.xhtml': '<b>'.repeat(200) }), {}, { ...EPUB_MOST, tags: 100 })).rejects.toThrow('more than 100 tags');
    // What it holds besides its chapters (its pictures) is not unpacked, nor counted.
    expect((await epubText(files({ 'cover.png': 'a'.repeat(200_000) }), {}, { ...EPUB_MOST, bytes: 100_000 })).text).toBe('Words.\n');
  });

  it('stops when told to, the host let in between chapters', async () => {
    const stop = new AbortController();
    const reading = epubText(bytes(simpleBook('Long', Array.from({ length: 50 }, (_, i) => [`C${i}`, '<p>x</p>']))), { signal: stop.signal });
    setImmediate(() => stop.abort(new Error('told to')));
    await expect(reading).rejects.toThrow('told to');
  });
});

describe('found in an open book', () => {
  const found = (text: string, query: string, caseSensitive = false) => foundIn(folded(text, caseSensitive), query, caseSensitive).map(({ from, to }) => text.slice(from, to));

  it('finds words by case only where asked, accents aside, across a line’s end', () => {
    expect(found('The tide. THE TIDE.', 'tide')).toEqual(['tide', 'TIDE']);
    expect(found('The tide. THE TIDE.', 'tide', true)).toEqual(['tide']);
    expect(found('A résumé, a re\u0301sume\u0301, a resume', 'resume')).toEqual(['résumé', 're\u0301sume\u0301', 'resume']);
    expect(found('a resume', 'Résumé')).toEqual(['resume']);
    expect(found('the end\n  of the line', ' end of ')).toEqual(['end\n  of']);
    expect(found('aaaa', 'aa')).toEqual(['aa', 'aa']);
    expect(found('words', ' ')).toEqual([]);
    expect(found('words', 'none')).toEqual([]);
  });

  it('says where each is in the text, whatever is before it', () => {
    expect(found('\u{1f30a}\u{1f30a} İstanbul ﬂat 한국 が', 'istanbul')).toEqual(['İstanbul']);
    expect(found('\u{1f30a}\u{1f30a} İstanbul 한국어 が', '국어')).toEqual(['국어']);
    // A letter of its own in a script, not one with an accent.
    expect(found('か が', 'か')).toEqual(['か']);
  });
});
