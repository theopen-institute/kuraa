// A page's typed text laid out as a reMarkable lays it out (0252), to draw it where
// the tablet does and hang its handwriting from it: each line's baseline, from the
// text block's top, in the page's units.
//
// Measured on reMarkable's own export of the owner's test notebook (a Paper Pro,
// 2026-12-02; spikes/remarkable/frame.ts): plain text 32 units tall, a heading 64;
// baselines 69.6 apart, 70.5 after a heading's; a heading's first baseline 63.4 below
// the block's top; a list item's words 48 in from its number's. And a group of
// handwriting hung from a character hangs from the baseline of that character's line
// (the text's end: from its last line's), to within two units for every group
// measured. Not measured, and guessed: a first line that is not a heading (its
// baseline at the same share of its line as a heading's), bold (plain's size, bold),
// a bullet's and a checkbox's indent (a list item's), and where the tablet wraps (the
// words that fit the block's width, in the font this page draws them in).
import type { DevicePage } from '@kuraa/feature-kit/client';

type Text = NonNullable<DevicePage['text']>;
type Style = Text['paragraphs'][number]['style'];

/** Baseline to baseline, after a line of each style. */
const PITCH: Record<string, number> = { heading: 70.5 };
const PLAIN_PITCH = 69.6;
/** A first line's baseline below the block's top, by its style. */
const FIRST: Record<string, number> = { heading: 63.4 };
const PLAIN_FIRST = Math.round((63.4 / 70.5) * 69.6 * 10) / 10;
/** How tall its letters are, and how heavy. */
export const SIZE: Record<string, number> = { heading: 64 };
const PLAIN_SIZE = 32;
export const WEIGHT: Record<string, number> = { heading: 600, bold: 700 };
/** How far a list item's words are in from the block's edge. */
export const INDENT: Record<string, number> = { numbered: 48, bullet: 48, check: 48, checked: 48, bullet2: 96 };

export const sizeOf = (s: Style) => SIZE[s] ?? PLAIN_SIZE;
export const weightOf = (s: Style) => WEIGHT[s] ?? 400;

/** A line of the text, laid out: its paragraph, which of its characters, its words, where it starts and its baseline. */
export interface Line { paragraph: number; start: number; end: number; text: string; x: number; baseline: number; style: Style }

/** How wide some words are, at a size and weight: the page's own font's measure. */
export type Measure = (words: string, size: number, weight: number) => number;

/** A paragraph's lines: as many of its words on each as fit `width` (a word wider than that broken where it must be). */
function wrap(text: string, width: number, fits: (s: string) => boolean): { start: number; end: number }[] {
  if (!text) return [{ start: 0, end: 0 }];
  const out: { start: number; end: number }[] = [];
  let start = 0;
  while (start < text.length) {
    let end = start;
    // Word by word (a word with the spaces after it), while the line fits.
    const words = /\S*\s*/g;
    words.lastIndex = start;
    for (let m = words.exec(text); m && m[0]; m = words.exec(text)) {
      const next = m.index + m[0].length;
      if (end > start && !fits(text.slice(start, next).trimEnd())) break;
      end = next;
    }
    // A word wider than the line: as much of it as fits.
    if (!fits(text.slice(start, end).trimEnd())) {
      end = start + 1;
      while (end < text.length && fits(text.slice(start, end + 1))) end++;
    }
    out.push({ start, end });
    start = end;
  }
  return out;
}

/** The text's lines, each with its baseline; and where a group hung from a character of it hangs. */
export function layOut(text: Text, measure: Measure): { lines: Line[]; hangAt: (anchor: { paragraph: number; offset: number } | 'end') => number } {
  const lines: Line[] = [];
  let baseline = text.y;
  let prev: Style | null = null;
  text.paragraphs.forEach((p, i) => {
    const indent = INDENT[p.style] ?? 0;
    const size = sizeOf(p.style);
    const weight = weightOf(p.style);
    for (const { start, end } of wrap(p.text, text.width - indent, (s) => measure(s, size, weight) <= text.width - indent)) {
      baseline += prev === null ? FIRST[p.style] ?? PLAIN_FIRST : PITCH[prev] ?? PLAIN_PITCH;
      prev = p.style;
      lines.push({ paragraph: i, start, end, text: p.text.slice(start, end), x: text.x + indent, baseline: Math.round(baseline * 10) / 10, style: p.style });
    }
  });
  const hangAt = (anchor: { paragraph: number; offset: number } | 'end') => {
    if (anchor === 'end') return lines.at(-1)?.baseline ?? text.y;
    const mine = lines.filter((l) => l.paragraph === anchor.paragraph);
    const line = mine.find((l) => anchor.offset >= l.start && anchor.offset < l.end) ?? mine.at(-1) ?? lines.at(-1);
    return line?.baseline ?? text.y;
  };
  return { lines, hangAt };
}
