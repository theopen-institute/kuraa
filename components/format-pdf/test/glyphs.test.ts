// Every glyph a PDF's pages draw, where it is exactly (0251): read from the page's drawing, with each font's measures.
// The field note is 0181's spike's PDF (Typst, US Letter, Libertinus Serif at 11 points), the one 0251's spike
// highlighted; its numbers below are those Zotero gave a highlight made in it on "described the same sequence:".
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ShownGlyph } from '@kuraa-writer/kernel';
import { pdfFile } from '../src/index.js';
import { tinyPdf } from '../../../dev/tests/e2e/pdfs.js';

const fieldNote = new Uint8Array(readFileSync(new URL('./fixtures/field-note.pdf', import.meta.url)));

/** The glyphs spelling `words` (spaces aside), the first such run. */
function spelling(glyphs: ShownGlyph[], words: string): ShownGlyph[] {
  const inked = glyphs.filter((g) => g.text.trim());
  const want = words.replace(/\s/g, '');
  for (let i = 0; i < inked.length; i++) {
    let s = '';
    for (let j = i; j < inked.length && s.length < want.length; j++) {
      s += inked[j]!.text;
      if (s === want) return inked.slice(i, j + 1);
      if (!want.startsWith(s)) break;
    }
  }
  return [];
}

describe('a PDF’s glyphs (0251)', () => {
  it('places each where it is drawn, with its font’s descent and cap height', async () => {
    const [page] = await pdfFile.glyphs!(fieldNote);
    expect(page!.box).toEqual([0, 0, 612, 792]);
    expect(page!.width).toBe(612);
    // Typst gives its pages labels of their own.
    expect(page!.label).toBe('1');
    const run = spelling(page!.glyphs, 'described the same sequence:');
    expect(run.length).toBeGreaterThan(20);
    const first = run[0]!, last = run[run.length - 1]!;
    // Across: as Zotero's own highlight on these words runs, 308.582 to 442.136 in the page's space.
    expect(first.x0).toBeCloseTo(308.582, 2);
    expect(last.x1).toBeCloseTo(442.136, 2);
    // Up: its bottom (the baseline less the descent) at 367.014 and its top (the cap height) at 376.958, y upwards.
    expect(792 - (first.base + first.descent)).toBeCloseTo(367.014, 2);
    expect(792 - (first.base - first.cap!)).toBeCloseTo(376.958, 2);
    // Libertinus Serif's own: an ascent of 0.894 and a cap height of 0.658 of 11 points.
    expect(first.ascent).toBeCloseTo(9.834, 2);
    expect(first.cap).toBeCloseTo(7.238, 2);
  });

  it('gives a ligature as one glyph of several characters', async () => {
    const [page] = await pdfFile.glyphs!(fieldNote);
    const ligatures = page!.glyphs.filter((g) => g.text.length > 1);
    expect(ligatures.length).toBeGreaterThan(0);
    // Libertinus's: fi, fl, ff, ffi, ffl, and ft.
    expect(ligatures.every((g) => ['fi', 'fl', 'ff', 'ffi', 'ffl', 'ft'].includes(g.text))).toBe(true);
  });

  it('reads a PDF whose fonts say no cap height: none given, the font’s ascent there', async () => {
    const [page] = await pdfFile.glyphs!(tinyPdf('Tidal flats'));
    const run = spelling(page!.glyphs, 'Tidal flats');
    expect(run.map((g) => g.text).join('')).toBe('Tidalflats');
    expect(run.every((g) => g.ascent > 0 && g.descent > 0 && g.cap === null)).toBe(true);
    expect(run[0]!.x1).toBeGreaterThan(run[0]!.x0);
  });

  it('refuses what is not a PDF', async () => {
    await expect(pdfFile.glyphs!(new TextEncoder().encode('not a pdf'))).rejects.toThrow();
  });
});
