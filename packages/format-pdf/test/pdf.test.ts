// PDFs, a shown type (0198): which files they are, and how they are told from document types.
import { describe, expect, it } from 'vitest';
import { isShownType, shownTypeFor, type ShownType } from '@kuraa-writer/kernel';
import { pdfFile, pdfIcon } from '../src/index.js';

describe('the PDF format', () => {
  it('claims PDFs by name, in any case, and nothing else', () => {
    for (const p of ['paper.pdf', 'sources/Smith 2020.PDF', 'a/b/c.Pdf']) expect(pdfFile.match(p)).toBe(true);
    // `.pdf` alone is a hidden file with no extension; the rest are other files.
    for (const p of ['.pdf', 'sources/.pdf', 'paper.pdf.md', 'pdf', 'notes.txt', 'paper.pdfx']) expect(pdfFile.match(p)).toBe(false);
  });

  it('is a shown type: no schema, nothing parsed', () => {
    expect(isShownType(pdfFile)).toBe(true);
    expect('parse' in pdfFile).toBe(false);
    expect(pdfFile.mediaType).toBe('application/pdf');
  });

  it('has an icon of strokes in a 16×16 box', () => {
    expect(pdfFile.icon!('paper.pdf')).toBe(pdfIcon);
    for (const d of pdfIcon.paths) expect(d).toMatch(/^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+$/);
  });
});

describe('shownTypeFor', () => {
  it('takes the shown type of the highest priority that claims the file', () => {
    const low: ShownType = { ...pdfFile, id: 'low', priority: -1 };
    const high: ShownType = { ...pdfFile, id: 'high', priority: 5 };
    expect(shownTypeFor([low, pdfFile, high], 'a.pdf')?.id).toBe('high');
    expect(shownTypeFor([low, pdfFile], 'a.pdf')?.id).toBe('pdf');
    expect(shownTypeFor([pdfFile], 'a.md')).toBeUndefined();
  });
});
