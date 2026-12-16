// A device's marks on a PDF, drawn as a PDF reader draws its own (0251): the owner's field note as their tablet left
// it (fixtures/field-note-marks.json, its first page's marks as the reMarkable component reads them) on its PDF
// (fixtures/field-note.pdf). The numbers a highlight must come to are those Zotero gave one the owner made in it on
// the same words, and those 0251's spike found Zotero's reader took as its own.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { DeviceHighlight, DeviceInk } from '@kuraa-writer/feature-kit';
import type { ShownGlyphPage } from '@kuraa-writer/references/contract';
import { highlightAsDrawn, inkAsDrawn } from '../src/pdf-marks.js';

const pdf = new Uint8Array(readFileSync(new URL('../../../core/host/test/fixtures/field-note.pdf', import.meta.url)));
const marks = JSON.parse(readFileSync(new URL('../../../core/host/test/fixtures/field-note-marks.json', import.meta.url), 'utf8')) as (DeviceHighlight | DeviceInk)[];
const highlight = (text: string) => marks.find((m): m is DeviceHighlight => m.kind === 'highlight' && m.text.startsWith(text))!;
const inks = marks.filter((m): m is DeviceInk => m.kind === 'ink');

describe('a device’s marks drawn on a PDF (0251)', () => {
  let page: ShownGlyphPage;
  beforeAll(async () => {
    [page] = (await pdfFile.glyphs!(pdf)) as [ShownGlyphPage];
  });

  it('draws a highlight as Zotero draws one made on the same words: its line, its place in the page’s order', () => {
    const a = highlightAsDrawn(page, 0, highlight('described'), 'urn:test:described')!;
    expect(a).toMatchObject({ from: 'urn:test:described', kind: 'highlight', page: 0, pageLabel: '1', colour: '#3faa4f', text: 'described the same sequence:' });
    // Zotero's own, made by the owner on these words: 308.582–442.136 by 367.014–376.958, sort index 00000|000946|00415.
    expect(a.rects).toHaveLength(1);
    const [left, bottom, right, top] = a.rects![0]!;
    expect(left).toBeCloseTo(308.582, 2);
    expect(bottom).toBeCloseTo(367.014, 2);
    expect(right).toBeCloseTo(442.136, 2);
    expect(top).toBeCloseTo(376.958, 2);
    expect(a.order.offset).toBe(946);
    expect(Math.floor(a.order.top)).toBe(415);
  });

  it('draws a passage over two lines as two, top to bottom, its text the PDF’s', () => {
    const a = highlightAsDrawn(page, 0, highlight('Her neighbour'), 'urn:test:neighbour')!;
    expect(a.rects).toHaveLength(2);
    const [one, two] = a.rects as [[number, number, number, number], [number, number, number, number]];
    expect(one[1]!).toBeGreaterThan(two[3]!);
    // Each line from its first glyph to its last: the first to the text's right edge, the second short.
    expect(one[0]).toBeCloseTo(90, 1);
    expect(one[2]).toBeCloseTo(522, 1);
    expect(two[0]).toBeCloseTo(90, 1);
    expect(two[2]!).toBeLessThan(200);
    // Its height as Zotero's: descent to cap height, 9.944 points at 11.
    expect(one[3]! - one[1]!).toBeCloseTo(9.944, 2);
    expect(a.text).toBe('Her neighbour put it differently: the officials were not cruel, only overwhelmed, and the difference mattered to him. He');
    expect(a.order.offset).toBe(344);
  });

  it('starts a highlight at its first word, not at the quotation mark the tablet’s box takes in', () => {
    const a = highlightAsDrawn(page, 0, highlight('I never'), 'urn:test:never')!;
    expect(a.rects![0]![0]).toBeCloseTo(396.667, 2);
    expect(a.rects![0]![2]).toBeCloseTo(516.797, 2);
    expect(a.order.offset).toBe(105);
  });

  it('writes the tablet’s boxes as they are where its text is not on the page', () => {
    const made = { ...highlight('described'), text: 'words this page does not have' };
    const a = highlightAsDrawn(page, 0, made, 'urn:test:elsewhere')!;
    const box = made.rects![0]!;
    // From the page's top middle to its own space, y upwards.
    expect(a.rects![0]![0]).toBeCloseTo(306 + box.x, 3);
    expect(a.rects![0]![3]).toBeCloseTo(792 - box.y, 3);
    expect(a.text).toBe('words this page does not have');
  });

  it('says nothing of a highlight that does not say where it lies', () => {
    const { rects: _r, ...without } = highlight('described');
    expect(highlightAsDrawn(page, 0, without, 'urn:test:nowhere')).toBeNull();
  });

  it('moves ink into the file’s space: the underline under the words it is under, the note in the margin', () => {
    const [underline, , note] = inks.map((m, i) => inkAsDrawn(page, 0, m, `urn:test:ink${i}`)!);
    expect(underline).toMatchObject({ kind: 'ink', page: 0, pageLabel: '1', colour: '#000000' });
    expect(underline!.paths).toHaveLength(1);
    // Its points in the page's space: across 128 to 286, just under its line ("…who had been helped before spoke…").
    const xs = underline!.paths![0]!.filter((_, i) => i % 2 === 0), ys = underline!.paths![0]!.filter((_, i) => i % 2 === 1);
    expect(Math.round(Math.min(...xs))).toBe(128);
    expect(Math.round(Math.max(...xs))).toBe(286);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(4);
    expect(underline!.width).toBeGreaterThan(0.5);
    expect(underline!.width).toBeLessThan(3);
    // The note in the margin: ten strokes, right of the text's edge.
    expect(note!.paths).toHaveLength(10);
    expect(Math.min(...note!.paths!.flatMap((p) => p.filter((_, i) => i % 2 === 0)))).toBeGreaterThan(522);
    // In the page's order: after the glyphs above it.
    expect(underline!.order.offset).toBeGreaterThan(0);
    expect(underline!.order.offset).toBeLessThan(page.glyphs.length);
  });

  it('says nothing of ink not placed on the page (anchored to typed text)', () => {
    expect(inkAsDrawn(page, 0, { ...inks[0]!, box: null }, 'urn:test:anchored')).toBeNull();
  });
});
