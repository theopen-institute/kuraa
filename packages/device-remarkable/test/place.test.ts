// Placing ink made on a device by the PDF's own text (docs/decisions/0181-devices.md, step 3; the component's since
// 0242, the text read by the PDF format's layout), on the owner's field note as Kuraa rendered and sent it, at the four places their ink is (as @kuraa-writer/device-remarkable reads
// them from their page: points from the page's top, x from its middle). What the owner said they marked: an
// underline under "who had been helped before spoke", a circle round "and some".
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readable, readableQuote } from '@kuraa-writer/feature-kit/workspace';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { PdfPage } from '@kuraa-writer/devices/contract';
import { lineText, placeInk } from '../src/place.js';

const PDF = new Uint8Array(readFileSync(new URL('./fixtures/field-note.pdf', import.meta.url)));
const NOTE = readFileSync(new URL('./fixtures/field-note.md', import.meta.url), 'utf8');
/** The PDF's text where it lies, as the host gives it a device: the PDF format's. */
const pdfText = (pdf: Uint8Array) => pdfFile.layout!(pdf);
/** The ink's boxes, as the component gives them (229 dpi), with the page's middle added. */
const at = (page: PdfPage, b: { x: number; y: number; w: number; h: number }) => ({ x0: page.width / 2 + b.x, y0: b.y, x1: page.width / 2 + b.x + b.w, y1: b.y + b.h });
const UNDERLINE = { x: -178.27, y: 514.29, w: 158.4, h: 3.5 };
const CIRCLE = { x: 97.21, y: 449.74, w: 40.6, h: 25.47 };
const NOTE_INK = { x: 218.58, y: 238.29, w: 67.93, h: 61.65 };
const ARROW = { x: 226.01, y: 407.4, w: 35.86, h: 12.89 };

describe('placing ink by a PDF’s text (0181, step 3)', () => {
  it('reads a PDF’s text as lines, each character where it is', async () => {
    const pages = await pdfText(PDF);
    expect(pages.map((p) => [Math.round(p.width), Math.round(p.height)])).toEqual([[612, 792], [612, 792]]);
    const texts = pages[0]!.lines.map((l) => lineText(l));
    expect(texts[0]).toBe('A Field Note on Flooded Councils');
    expect(texts).toContain('Those who had been helped before spoke of being forgotten; those who never had spoke of');
    const line = pages[0]!.lines.find((l) => lineText(l).startsWith('Those who'))!;
    expect(line.y1 - line.y0).toBeGreaterThan(8);
    for (let i = 1; i < line.chars.length; i++) expect(line.chars[i]!.x0).toBeGreaterThanOrEqual(line.chars[i - 1]!.x0);
  });

  it('takes the words ink is over, whole: the owner’s underline and circle', async () => {
    const page = (await pdfText(PDF))[0]!;
    expect(placeInk(page, at(page, UNDERLINE))).toEqual({ how: 'over', text: 'who had been helped before spoke' });
    expect(placeInk(page, at(page, CIRCLE))).toEqual({ how: 'over', text: 'and some' });
  });

  it('takes the line beside ink in the margin: the owner’s note and arrow', async () => {
    const page = (await pdfText(PDF))[0]!;
    const note = placeInk(page, at(page, NOTE_INK));
    expect(note.how).toBe('beside');
    expect(note.text).toMatch(/^were spread\. “They did what they could/);
    const arrow = placeInk(page, at(page, ARROW));
    expect(arrow).toEqual({ how: 'beside', text: 'Café owners, fishermen and retired teachers all described the same sequence: the warning that' });
    // Each in the source as a reader reads it, where the Devices feature then places it as a highlight is (0196, step 10).
    expect(readable(NOTE).text).toContain(readableQuote(note.text!).slice(0, 60));
    expect(readable(NOTE).text).toContain(readableQuote(arrow.text!));
  });

  it('says only what ink was near where it is far from any text, and nothing on a page with none', async () => {
    const page = (await pdfText(PDF))[0]!;
    // Below the last line, far from it: near its words only.
    const far = placeInk(page, { x0: 300, y0: 760, x1: 340, y1: 780 });
    expect(far.how).toBe('near');
    expect(placeInk({ width: 612, height: 792, lines: [] }, { x0: 1, y0: 1, x1: 2, y1: 2 })).toEqual({ how: 'near', text: null });
  });
});
