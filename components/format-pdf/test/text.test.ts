// A PDF's text, read for the host (0213: search finds words in it): its pages' text items as pdf.js gives them, joined
// as its view joins them (pdfTextOf, 0202), so that a place found in it is one the view brings into view.
import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfTextOf, type PdfTextItem } from '../src/pdfText.js';
import { pdfFile } from '../src/index.js';
import { pagesPdf, tinyPdf } from '../../../dev/tests/e2e/pdfs.js';

describe('a PDF’s text (0213)', () => {
  const pdf = pagesPdf([['The tide (came) back', 'over the flats'], [], ['Kelp at dusk']]);

  it('is its pages’ text as the view counts places in it, and where each page starts', async () => {
    const t = await pdfFile.text!(pdf);
    // As pdfTextOf joins pdf.js's items, read here as the view reads them.
    const doc = await getDocument({ data: pdf.slice(), verbosity: 0 }).promise;
    const pages: { items: PdfTextItem[] }[] = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push({ items: (await (await doc.getPage(n)).getTextContent()).items as PdfTextItem[] });
    const model = pdfTextOf(pages);
    expect(t.text).toBe(model.text);
    expect(t.pages).toEqual(model.pages.map((p) => p.start));
    expect(t.text).toContain('The tide (came) back');
    expect(t.text).toContain('Kelp at dusk');
    // The page a place is on, as search says a line of it (its pageOf): the pages started at or before it.
    const pageOf = (offset: number) => t.pages!.filter((start) => start <= offset).length;
    expect(pageOf(t.text.indexOf('flats'))).toBe(1);
    expect(pageOf(t.text.indexOf('Kelp'))).toBe(3);
  });

  it('reads a page of one line, given its bytes as Node reads them (a Buffer) too', async () => {
    expect((await pdfFile.text!(tinyPdf('Tidal flats'))).text.trim()).toBe('Tidal flats');
    expect((await pdfFile.text!(Buffer.from(tinyPdf('Tidal flats')))).text.trim()).toBe('Tidal flats');
  });

  it('rejects what is not a PDF, and stops when told', async () => {
    await expect(pdfFile.text!(new TextEncoder().encode('not a pdf at all'))).rejects.toThrow();
    const stop = new AbortController();
    stop.abort(new Error('too long'));
    await expect(pdfFile.text!(pdf, { signal: stop.signal })).rejects.toThrow('too long');
  });
});
