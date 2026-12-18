// A page's typed text laid out as a reMarkable lays it out (0252): against reMarkable's own export of the owner's
// test notebook (docs/spikes/remarkable/frame.ts), where its baselines are and where its handwriting hangs.
import { describe, expect, it } from 'vitest';
import { layOut } from '../src/typedLayout.js';

/** Words as wide as half their size a letter: enough to wrap by. */
const measure = (s: string, size: number) => s.length * size * 0.5;

const notebook = {
  x: -468, y: 234, width: 936,
  paragraphs: [
    { style: 'heading' as const, text: 'One item' },
    { style: 'numbered' as const, text: 'Item', number: 1 },
    { style: 'numbered' as const, text: 'Another', number: 2 },
    { style: 'numbered' as const, text: 'Third', number: 3 },
    { style: 'plain' as const, text: 'Added from Kuraa. A word. Added' },
    { style: 'plain' as const, text: '' },
    { style: 'plain' as const, text: '' },
    { style: 'plain' as const, text: 'Kuraa, while the tablet was offline.' },
    ...Array.from({ length: 9 }, () => ({ style: 'plain' as const, text: '' })),
    { style: 'plain' as const, text: 'Typed word' },
  ],
};

describe('typed text laid out as a reMarkable lays it out (0252)', () => {
  it('puts each line’s baseline where the tablet’s export has it', () => {
    const { lines } = layOut(notebook, measure);
    const at = (i: number) => lines.find((l) => l.paragraph === i)!.baseline;
    // The export's baselines, in the page's units from its top.
    expect(at(0)).toBeCloseTo(297.4, 0);
    expect(at(1)).toBeCloseTo(367.9, 0);
    expect(at(2)).toBeCloseTo(437.5, 0);
    expect(at(3)).toBeCloseTo(507.1, 0);
    expect(at(4)).toBeCloseTo(576.7, 0);
    expect(at(7)).toBeCloseTo(785.4, 0);
    expect(at(17)).toBeCloseTo(1481.4, 0);
    // A list item's words in from its number's.
    expect(lines[1]!.x).toBe(-468 + 48);
  });

  it('hangs handwriting from its character’s baseline, and the text’s end from its last line’s', () => {
    const { hangAt } = layOut(notebook, measure);
    // Where the tablet hung the owner's groups, in its export (to within two units).
    expect(hangAt({ paragraph: 0, offset: 7 })).toBeCloseTo(297, -1);
    expect(hangAt({ paragraph: 3, offset: 5 })).toBeCloseTo(507, -1);
    expect(hangAt({ paragraph: 7, offset: 36 })).toBeCloseTo(785, -1);
    expect(hangAt({ paragraph: 9, offset: 0 })).toBeCloseTo(922, -1);
    expect(hangAt({ paragraph: 14, offset: 0 })).toBeCloseTo(1272, -1);
    expect(hangAt({ paragraph: 15, offset: 0 })).toBeCloseTo(1342, -1);
    expect(hangAt('end')).toBeCloseTo(1481, -1);
  });

  it('wraps a paragraph wider than the block, each line a pitch below the last, a character hung from its own line', () => {
    const long = { x: -468, y: 234, width: 936, paragraphs: [{ style: 'plain' as const, text: 'word '.repeat(30).trim() }] };
    const { lines, hangAt } = layOut(long, measure);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((l) => l.text).join('')).toBe(long.paragraphs[0]!.text);
    expect(lines[1]!.baseline - lines[0]!.baseline).toBeCloseTo(69.6, 1);
    expect(hangAt({ paragraph: 0, offset: lines[1]!.start })).toBe(lines[1]!.baseline);
  });
});
