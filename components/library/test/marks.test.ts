// A mark at a library, placed on the page it is drawn over (1118).
import { describe, expect, it } from 'vitest';
import { shareOf } from '../src/marks.js';

describe('a box in a PDF’s own space, as a share of its page', () => {
  it('is measured from the page’s top left, y down', () => {
    const page = { size: { width: 400, height: 200 }, place: (x: number, y: number): [number, number] => [x, 200 - y] };
    expect(shareOf([40, 100, 240, 120], page)).toEqual({ left: 0.1, top: 0.4, width: 0.5, height: 0.1 });
  });

  it('is right on a page turned a quarter round, whose box’s corners change places', () => {
    const page = { size: { width: 200, height: 400 }, place: (x: number, y: number): [number, number] => [y, x] };
    expect(shareOf([40, 100, 240, 120], page)).toEqual({ left: 0.5, top: 0.1, width: 0.1, height: 0.5 });
  });
});
