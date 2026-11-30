// Ink as marks (decision 0178, step 3): strokes near one another one mark, an eraser's left out, anchored and
// unanchored never together, placed in fractions of the page's width, drawn as paths and nothing else.
import { describe, expect, it } from 'vitest';
import { inkMarks, svgOf, type Stroke } from '../src/ink.js';

const BALLPOINT = 2;
const ERASER = 6;
const HIGHLIGHTER = 5;
const line = (id: string, x0: number, y0: number, x1: number, y1: number, o: Partial<Stroke> = {}): Stroke => ({
  id, tool: BALLPOINT, color: 0, thicknessScale: 1, anchored: false,
  points: [{ x: x0, y: y0, width: 8 }, { x: x1, y: y1, width: 8 }], ...o,
});

describe('ink as marks (0178, step 3)', () => {
  it('makes one mark of strokes near one another, or in a chain, and another of those far off', () => {
    const marks = inkMarks('p', [
      line('1:1', 0, 100, 40, 100), line('1:2', 60, 100, 100, 100), line('1:3', 120, 110, 160, 110), // a word, letter by letter
      line('1:4', -500, 900, -100, 900), // an underline, far below
    ]);
    expect(marks.map((m) => [m.id, (m.svg.match(/<path /g) ?? []).length])).toEqual([['p:1:1', 3], ['p:1:4', 1]]);
    // In the file's points (229 units to the inch on a Paper Pro): x from the page's middle, y from its top.
    const k = 229 / 72;
    expect(marks[0]!.box).toEqual({ x: 0, y: 100 / k, w: 160 / k, h: 10 / k });
    expect(marks[1]!.box!.x).toBeCloseTo(-500 / k);
    expect(inkMarks('p', [line('1:1', -226, 100, 40, 100)], 226)[0]!.box!.x).toBeCloseTo(-72);
  });

  it('leaves out an eraser’s strokes, and never joins ink anchored to typed text with ink that is not', () => {
    const marks = inkMarks('p', [
      line('1:1', 0, 0, 40, 0),
      line('1:2', 10, 0, 50, 0, { tool: ERASER }),
      line('1:3', 20, 10, 60, 10, { anchored: true }),
    ]);
    expect(marks.map((m) => [m.id, m.box === null])).toEqual([['p:1:1', false], ['p:1:3', true]]);
  });

  it('draws each stroke as a path in its colour and pen, a highlighter’s wide and see-through, and nothing else', () => {
    const svg = svgOf([line('1:1', 0, 0, 100, 0, { color: 6 }), line('1:2', 0, 20, 100, 20, { tool: HIGHLIGHTER, color: 3 })]);
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 124 44" width="124" height="44">'
      + '<path d="M12 12L112 12" fill="none" stroke="#2f6fd6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
      + '<path d="M12 32L112 32" fill="none" stroke="#f2d300" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.4"/>'
      + '</svg>');
  });
});
