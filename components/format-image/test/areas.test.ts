// The areas of a picture (1152): where a press and a drag fall in it, and where a mark is drawn.
import { describe, expect, it } from 'vitest';
import { between, pointIn, styleOf } from '../src/view/areas.js';

describe('the areas of a picture', () => {
  const box = { left: 100, top: 50, width: 400, height: 200 };

  it('are in parts of it, whatever its size on the screen, and never outside it', () => {
    expect(pointIn(box, { x: 200, y: 100 })).toEqual({ x: 0.25, y: 0.25 });
    expect(pointIn(box, { x: 0, y: 900 })).toEqual({ x: 0, y: 1 });
  });

  it('are the same whichever way they are drawn', () => {
    const a = { x: 0.25, y: 0.5 };
    const b = { x: 0.75, y: 0.25 };
    expect(between(a, b)).toEqual({ x: 0.25, y: 0.25, w: 0.5, h: 0.25 });
    expect(between(b, a)).toEqual(between(a, b));
  });

  it('are drawn over it in parts of it, a spot with no size of its own', () => {
    expect(styleOf({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 })).toEqual({ left: '25%', top: '50%', width: '50%', height: '25%' });
    expect(styleOf({ x: 0.25, y: 0.5, w: 0, h: 0 })).toEqual({ left: '25%', top: '50%' });
  });
});
