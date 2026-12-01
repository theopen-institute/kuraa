// A PDF's text, as places in it are counted (0201): its pages' items one after another, a line ended where pdf.js
// says, a blank line between pages, each item's start kept for the span that draws it.
import { describe, expect, it } from 'vitest';
import { PAGE_BREAK, pageAt, pdfTextOf, trimmed } from '../src/pdfText.js';

describe('pdfTextOf', () => {
  const t = pdfTextOf([
    { items: [{ str: 'Tidal flats', hasEOL: true }, { type: 'beginMarkedContent' } as never, { str: 'in winter' }, { str: '' }] },
    { items: [] },
    { items: [{ str: 'Page three' }] },
  ]);

  it('joins the items, line ends and pages, passing over marked content', () => {
    expect(t.text).toBe(`Tidal flats\nin winter${PAGE_BREAK}${PAGE_BREAK}Page three`);
  });

  it('keeps where each item (each span of the text layer) starts, page by page', () => {
    expect(t.pages[0]).toEqual({ start: 0, end: 21, items: [0, 12, 21] });
    expect(t.text.slice(t.pages[0]!.items[1]!, t.pages[0]!.items[1]! + 9)).toBe('in winter');
    expect(t.pages[1]).toEqual({ start: 23, end: 23, items: [] });
    expect(t.pages[2]).toEqual({ start: 25, end: 35, items: [25] });
  });

  it('says the page a place is on, an empty page included', () => {
    expect(pageAt(t, 0)).toBe(1);
    expect(pageAt(t, 20)).toBe(1);
    expect(pageAt(t, 23)).toBe(2);
    expect(pageAt(t, t.text.indexOf('three'))).toBe(3);
  });
});

describe('trimmed', () => {
  it('leaves out the spaces and line ends at a passage’s ends', () => {
    expect(trimmed(' \nflats \n', 0, 9)).toEqual({ from: 2, to: 7 });
    expect(trimmed('   ', 0, 3)).toEqual({ from: 3, to: 3 });
  });
});
