// What text ink made on a device is about (decision 0181, step 3; the host's before 0242): placed by the words of the
// page it was made on, as the PDF format reads where they lie (DeviceContext.pdfText).
import type { InkPlace, PdfPage } from '@kuraa-writer/devices/contract';

type PdfLine = PdfPage['lines'][number];

/** A line's words, from one character to another, on one line. */
export const lineText = (l: PdfLine, from = 0, to = l.chars.length) => l.chars.slice(from, to).map((c) => c.ch).join('').replace(/\s+/g, ' ').trim();

/**
 * What text ink is about, from where it is (in points from the page's top left): the words it lies over (a circle,
 * an underline, a word struck through), else the line beside it (a note in the margin, an arrow), else only the
 * nearest line's opening words, to say where it was.
 */
export function placeInk(page: PdfPage, box: { x0: number; y0: number; x1: number; y1: number }): InkPlace {
  const lines = page.lines.filter((l) => l.chars.some((c) => c.ch.trim()));
  if (!lines.length) return { how: 'near', text: null };
  const height = (l: PdfLine) => l.y1 - l.y0;
  const thin = box.y1 - box.y0 < Math.min(...lines.map(height)) / 2;
  // Over text: the lines it covers half of (a thin mark: the one it touches, or the one just above it: an underline),
  // and of each, the characters within it from side to side.
  const covered = thin
    ? lines.filter((l) => l.y0 <= box.y1 && l.y1 >= box.y0 - height(l) * 0.4).slice(-1)
    : lines.filter((l) => Math.min(l.y1, box.y1) - Math.max(l.y0, box.y0) >= height(l) / 2);
  // Word by word: a word more than two fifths of whose width is covered is taken whole (an underline begun inside a
  // word, a circle cutting one off); one it only touches is not. Two fifths from the owner's own marks: their
  // underline of "who had been helped before spoke" covers 46% of "who" and 26% of the "of" after "spoke" (where a
  // character is, in a run of text, is only spread evenly across it: rough for a proportional font).
  const over = covered.map((l) => {
    const words: { from: number; to: number }[] = [];
    l.chars.forEach((c, i) => {
      if (!c.ch.trim()) return;
      const last = words[words.length - 1];
      if (last && last.to === i) last.to = i + 1;
      else words.push({ from: i, to: i + 1 });
    });
    const taken = words.filter((w) => {
      const x0 = l.chars[w.from]!.x0;
      const x1 = l.chars[w.to - 1]!.x1;
      return x1 > x0 && (Math.min(x1, box.x1) - Math.max(x0, box.x0)) / (x1 - x0) > 0.4;
    });
    return taken.length ? lineText(l, taken[0]!.from, taken[taken.length - 1]!.to) : '';
  }).filter(Boolean);
  if (over.join('').replace(/\s/g, '').length >= 2) return { how: 'over', text: over.join(' ') };
  // Beside it: the line nearest its middle, within three lines' height.
  const mid = (box.y0 + box.y1) / 2;
  const nearest = lines.reduce((a, b) => (Math.abs((b.y0 + b.y1) / 2 - mid) < Math.abs((a.y0 + a.y1) / 2 - mid) ? b : a));
  const off = Math.abs((nearest.y0 + nearest.y1) / 2 - mid);
  if (off <= height(nearest) * 3 && (box.x0 >= Math.max(...nearest.chars.map((c) => c.x1)) - 2 || box.x1 <= Math.min(...nearest.chars.map((c) => c.x0)) + 2 || off <= height(nearest))) {
    return { how: 'beside', text: lineText(nearest) };
  }
  return { how: 'near', text: lineText(nearest).split(' ').slice(0, 6).join(' ') };
}
