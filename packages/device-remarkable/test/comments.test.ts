// A document's comments drawn into the PDF sent to a device (docs/decisions/0181-devices.md, step 4): highlights on
// their passages, the comments beside them in the margin as text boxes (what a reMarkable shows: it opens nothing
// when one is tapped), the rest on a page of comments at the end; each annotation holding its comment whole.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { SentComment } from '@kuraa-writer/devices/contract';
import { drawable, withComments as drawn } from '../src/comments.js';
import { lineText } from '../src/place.js';

const PDF = new Uint8Array(readFileSync(new URL('./fixtures/field-note.pdf', import.meta.url)));
/** The PDF's text where it lies, as the host gives it a device: the PDF format's. */
const pdfText = (pdf: Uint8Array) => pdfFile.layout!(pdf);
const withComments = (pdf: Uint8Array, comments: SentComment[]) => drawn(pdf, comments, pdfText);
const COMMENTS: SentComment[] = [
  { quote: { exact: 'I never trusted the council' }, by: 'Ana', text: 'Is this the 2019 council, or the new one?', replies: [{ by: 'Ben', text: 'The new one: she moved in 2021.' }] },
  { quote: { exact: 'Nobody came for three days.' }, by: 'Ana', text: 'Three days is in every account. Ελέγξτε τις ημερομηνίες.', replies: [] },
  { quote: { exact: 'the officials were not cruel, only *overwhelmed*' }, by: 'Ben', text: 'هذا مهم جدا', replies: [] },
  { quote: { exact: 'reached the affluent streets first' }, by: 'Ana', text: '', highlightOnly: true, replies: [] },
  { quote: { exact: 'A sentence that is not in this version at all' }, by: 'Ana', text: 'Where did this go?', replies: [] },
  { quote: null, by: 'Ben', text: 'Overall: strong, but the second half needs the dates.', replies: [] },
];

/** A page's annotations: each one's kind and its text. */
async function annotations(bytes: Uint8Array, page = 0) {
  const doc = await PDFDocument.load(bytes);
  const annots = doc.getPage(page).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  return (annots?.asArray() ?? []).map((r) => {
    const d = doc.context.lookup(r, PDFDict);
    const text = d.lookup(PDFName.of('Contents'));
    return { kind: String(d.lookup(PDFName.of('Subtype'))).slice(1), text: text instanceof PDFHexString || text instanceof PDFString ? text.decodeText() : '', appearance: !!d.lookup(PDFName.of('AP')) };
  });
}

describe('comments drawn into a PDF sent to a device (0181, step 4)', () => {
  it('highlights each passage found, with a box beside it in the margin, and keeps each comment whole in its annotation', async () => {
    const r = await withComments(PDF, COMMENTS);
    expect([r.inMargin, r.atEnd]).toEqual([3, 2]);
    const a = await annotations(r.pdf);
    expect(a.filter((x) => x.kind === 'Highlight')).toHaveLength(4);
    const boxes = a.filter((x) => x.kind === 'FreeText');
    expect(boxes.map((x) => x.text)).toEqual([
      'Ana: Is this the 2019 council, or the new one?\n↳ Ben: The new one: she moved in 2021.',
      'Ana: Three days is in every account. Ελέγξτε τις ημερομηνίες.',
      // Whole in the annotation, in any script: drawn as "[…]" where the font cannot draw it faithfully.
      'Ben: هذا مهم جدا',
    ]);
    // Each with its appearance drawn, which is what the tablet shows (the PDF's own links have none).
    expect(a.filter((x) => x.kind === 'Highlight' || x.kind === 'FreeText').every((x) => x.appearance)).toBe(true);
    // A highlight kept, with nothing written: highlighted, no box.
    expect(a.filter((x) => x.kind === 'Highlight').map((x) => x.text)).toContain('Ana: ');
  });

  it('puts what has no place on a page of comments at the end, numbered, saying where each was', async () => {
    const r = await withComments(PDF, COMMENTS);
    const pages = await pdfText(r.pdf);
    expect(pages).toHaveLength(3);
    const end = pages[2]!.lines.map((l) => lineText(l));
    expect(end[0]).toBe('Comments');
    expect(end).toContain('[1] On “A sentence that is not in this version at all” (not found in this version)');
    expect(end).toContain('Ana: Where did this go?');
    expect(end).toContain('[2] On the document');
    expect(end).toContain('Ben: Overall: strong, but the second half needs the dates.');
    // The document's own pages, and their text, as they were.
    const before = await pdfText(PDF);
    expect(pages.slice(0, 2).map((p) => p.lines.map((l) => lineText(l)))).toEqual(before.map((p) => p.lines.map((l) => lineText(l))));
  });

  it('numbers a comment in the margin and puts it at the end where the margin beside it is full', async () => {
    const many: SentComment[] = Array.from({ length: 12 }, (_, i) => ({ quote: { exact: 'I never trusted the council' }, by: 'Ana', text: `Comment ${i + 1}, long enough to take many lines in the narrow margin of the page: it goes on, and on, and on, about the council and the flood and who came and who did not.`, replies: [] }));
    const r = await withComments(PDF, many);
    expect(r.inMargin + r.atEnd).toBe(12);
    expect(r.atEnd).toBeGreaterThan(0);
    const boxes = (await annotations(r.pdf)).filter((x) => x.kind === 'FreeText');
    expect(boxes).toHaveLength(12);
    const end = (await pdfText(r.pdf)).at(-1)!.lines.map((l) => lineText(l));
    expect(end.some((l) => /^\[1\] On “After the flood, the first thing anyone mentioned/.test(l))).toBe(true);
  });

  it('leaves a PDF with no comments as it is', async () => {
    const r = await withComments(PDF, []);
    expect(r.pdf).toBe(PDF);
  });

  it('draws what the font cannot draw faithfully as […]: characters it lacks, and writing from right to left', () => {
    const has = (cp: number) => cp < 0x3000;
    expect(drawable('Ana: plain, Ελληνικά, Кириллица.', has)).toBe('Ana: plain, Ελληνικά, Кириллица.');
    expect(drawable('Li: 这个主题 — and more', has)).toBe('Li: […] — and more');
    expect(drawable('Ben: هذا مهم جدا', has)).toBe('Ben: […]');
    expect(drawable('Dan: שלום world', has)).toBe('Dan: […] world');
  });
});
