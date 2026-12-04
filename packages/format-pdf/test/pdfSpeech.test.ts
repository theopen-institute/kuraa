// A PDF's text as it is read aloud (0254): what is left out (a running head, a page number, a footnote, a numeric
// citation), a word broken at a line's end joined, paragraphs, and each character said mapped to its place in the
// PDF's text.
import { describe, expect, it } from 'vitest';
import { pdfLines, pdfSpeechOf, type SpeechItem, type SpeechPage } from '../src/view/pdfSpeech.js';

/** A page of lines, each one item: [text, x, baseline y, size]. Offsets counted as pdfTextOf would, a line a line. */
function pages(...ps: [string, number, number, number][][]): { pages: SpeechPage[]; text: string } {
  let text = '';
  const out: SpeechPage[] = [];
  for (const lines of ps) {
    const items: SpeechItem[] = lines.map(([str, x, y, h]) => {
      const it = { str, hasEOL: true, x, y, w: str.length * h * 0.5, h, rot: false, offset: text.length };
      text += `${str}\n`;
      return it;
    });
    text += '\n';
    out.push({ x0: 0, y0: 0, width: 600, height: 800, items });
  }
  return { pages: out, text };
}

describe('pdfSpeechOf', () => {
  const head = (n: number): [string, number, number, number][] => [
    ['Journal of the Coast', 200, 770, 9],
    ['1. The tide', 72, 700, 14],
    ['The tide came in over the harbour wall and the boats rose with it, slowly, one', 72, 670, 10],
    ['by one, until the whole quay was afloat [12]. Then it ebbed, as tides do, all at', 72, 656, 10],
    ['once, leaving the hulls on the mud. The fishermen said it was the high-', 72, 642, 10],
    ['est tide they had seen since the storm.¹', 72, 628, 10],
    ['¹ A storm in the winter of 1953.', 72, 100, 7],
    [String(n), 300, 30, 9],
  ];
  const { pages: ps, text } = pages(head(1), head(2));
  const said = pdfSpeechOf(ps);

  it('leaves out running heads, page numbers, footnotes and numeric citations', () => {
    expect(said.text).not.toContain('Journal of the Coast');
    expect(said.text).not.toContain('A storm in the winter');
    expect(said.text).not.toContain('[12]');
    expect(said.text).not.toMatch(/\n[12]\n/);
    const kinds = pdfLines(ps).filter((l) => l.page === 1).map((l) => l.kind);
    expect(kinds).toEqual(['header-footer', 'heading', 'body', 'body', 'body', 'body', 'footnote', 'header-footer']);
  });

  it('reads the heading as its own, the paragraph as one, a word broken at a line’s end whole', () => {
    const first = said.text.split('\n')[0];
    expect(first).toBe('1. The tide');
    const para = said.text.split('\n')[1]!;
    expect(para).toContain('slowly, one by one, until the whole quay was afloat. Then');
    expect(para).toContain('it was the highest tide they had seen since the storm.');
  });

  it('maps each character said to its place in the PDF’s text', () => {
    for (const word of ['quay', 'afloat', 'fishermen', 'storm']) {
      const at = said.text.indexOf(word);
      const run = said.runs.find((r) => r.s <= at && at + word.length <= r.s + r.n && r.to - r.from === r.n)!;
      expect(text.slice(run.from + (at - run.s), run.from + (at - run.s) + word.length)).toBe(word);
    }
    // "highest", broken over two lines: each half where it is.
    const at = said.text.indexOf('highest');
    const halves = said.runs.filter((r) => r.s < at + 7 && r.s + r.n > at && r.to - r.from === r.n);
    expect(halves.map((r) => text.slice(r.from + Math.max(0, at - r.s), r.from + Math.min(r.n, at + 7 - r.s)))).toEqual(['high', 'est']);
  });
});
