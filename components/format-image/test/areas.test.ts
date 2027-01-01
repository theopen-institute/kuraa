// The areas of a picture (1152): where a press and a drag fall in it, and where a mark is drawn.
import { describe, expect, it } from 'vitest';
import { between, pictureAreas, pointIn, styleOf } from '../src/view/areas.js';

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

  it('are chosen by keys too, while something listens: a spot in the middle of what is shown, moved, and made an area (1156)', () => {
    const rect = (left: number, top: number, width: number, height: number) => ({ getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }), scrollBy: () => undefined }) as unknown as HTMLElement;
    const a = pictureAreas(() => rect(0, 0, 400, 200), () => rect(0, 0, 200, 200));
    const press = (key: string, shiftKey = false) => a.byKey({ key, shiftKey });
    globalThis.DOMRect ??= class { constructor(readonly left: number, readonly top: number, readonly width: number, readonly height: number) {} } as unknown as typeof DOMRect;
    expect(press('Enter')).toBe(false);
    a.places.areas!.onChoose(() => undefined);
    expect(press('ArrowLeft')).toBe(false);
    expect(press('Enter')).toBe(true);
    expect(a.chosen.value).toEqual({ x: 0.25, y: 0.5, w: 0, h: 0 });
    press('ArrowRight');
    press('ArrowDown', true);
    expect(a.chosen.value).toEqual({ x: 0.26, y: 0.5, w: 0, h: 0.01 });
    for (let n = 0; n < 200; n++) press('ArrowDown');
    expect(a.chosen.value!.y).toBe(0.99);
    // With one chosen, Enter is whoever takes it's.
    expect(press('Enter')).toBe(false);
  });

  it('are drawn over it in parts of it, a spot with no size of its own', () => {
    expect(styleOf({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 })).toEqual({ left: '25%', top: '50%', width: '50%', height: '25%' });
    expect(styleOf({ x: 0.25, y: 0.5, w: 0, h: 0 })).toEqual({ left: '25%', top: '50%' });
  });
});
