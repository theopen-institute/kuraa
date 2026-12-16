// Images cropped (0448) and turned (0449): the crop and the turn read from and written to an image's attributes
// (`crop="top right bottom left"`, percentages of its own size), and dragged by its
// handles, each side kept within the image and some of it always left showing.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '../src/index.js';
import { formatCrop, imageCrop, imageRotation, MIN_CROP_LEFT, turnedCrop, withImageCrop, withImageRotation } from '../src/attributes.js';
import { draggedCrop } from '../src/editor/images.js';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('an image’s crop', () => {
  it('is read as CSS writes an inset: top, right, bottom, left, one to four values', () => {
    expect(imageCrop('{crop="10% 0% 25% 5%"}')).toEqual({ top: 0.1, right: 0, bottom: 0.25, left: 0.05 });
    expect(imageCrop('{crop=10%}')).toEqual({ top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 });
    expect(imageCrop('{crop="10% 20%"}')).toEqual({ top: 0.1, right: 0.2, bottom: 0.1, left: 0.2 });
    expect(imageCrop('{crop="10% 20% 30%"}')).toEqual({ top: 0.1, right: 0.2, bottom: 0.3, left: 0.2 });
    expect(imageCrop('{width=60% crop="0 0 12.5% 0"}')).toEqual({ top: 0, right: 0, bottom: 0.125, left: 0 });
  });

  it('is none where it says none, cuts nothing, cannot be read, or would leave nothing', () => {
    expect(imageCrop('{width=60%}')).toBeNull();
    expect(imageCrop('{crop="0% 0% 0% 0%"}')).toBeNull();
    expect(imageCrop('{crop="10px 0 0 0"}')).toBeNull();
    expect(imageCrop('{crop="a b"}')).toBeNull();
    expect(imageCrop('{crop="1% 1% 1% 1% 1%"}')).toBeNull();
    expect(imageCrop('{crop="50% 0 50% 0"}')).toBeNull();
  });

  it('is written in tenths of a percent at most, and taken away when nothing is cut', () => {
    expect(formatCrop({ top: 0.1, right: 0, bottom: 0.25, left: 0.05 })).toBe('10% 0% 25% 5%');
    expect(formatCrop({ top: 1 / 3, right: 0, bottom: 0, left: 0 })).toBe('33.3% 0% 0% 0%');
    expect(formatCrop(none)).toBeNull();
    expect(withImageCrop('{width=60% fig-align=right}', { top: 0.1, right: 0, bottom: 0.2, left: 0 })).toBe('{width=60% fig-align=right crop="10% 0% 20% 0%"}');
    expect(withImageCrop('{width=60% crop="10% 0% 20% 0%"}', none)).toBe('{width=60%}');
    expect(withImageCrop('{crop="10% 0% 20% 0%"}', null)).toBe('');
  });

  it('is kept in the file as written, round the editor', () => {
    const src = '![The coast](blue.png){width=60% crop="10% 0% 25% 5%"}\n';
    expect(md.serialize(md.parse(src).doc)).toBe(src);
  });
});

describe('a crop dragged', () => {
  const start = { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 };
  const near = (got: typeof start, want: typeof start) => {
    for (const k of ['top', 'right', 'bottom', 'left'] as const) expect(got[k], k).toBeCloseTo(want[k]);
  };

  it('moves the sides of its handle: an edge one, a corner two', () => {
    near(draggedCrop(start, 'w', 0.2, 0.5), { ...start, left: 0.3 });
    near(draggedCrop(start, 'se', -0.1, -0.2), { top: 0.1, left: 0.1, right: 0.2, bottom: 0.3 });
    near(draggedCrop(start, 'n', 0, -0.5), { ...start, top: 0 });
  });

  it('leaves some of the image showing however far a side is dragged', () => {
    const c = draggedCrop(start, 'e', -2, 0);
    expect(1 - c.left - c.right).toBeCloseTo(MIN_CROP_LEFT);
  });

  it('moved whole, keeps its size and stays on the image', () => {
    near(draggedCrop(start, 'move', 0.05, -0.05), { top: 0.05, right: 0.05, bottom: 0.15, left: 0.15 });
    near(draggedCrop(start, 'move', 1, 1), { top: 0.2, right: 0, bottom: 0, left: 0.2 });
  });
});

describe('an image’s turn (0449)', () => {
  it('is read in quarter turns clockwise, a negative one anticlockwise, anything else none', () => {
    expect(imageRotation('{rotate=90}')).toBe(90);
    expect(imageRotation('{width=50% rotate=270}')).toBe(270);
    expect(imageRotation('{rotate=-90}')).toBe(270);
    expect(imageRotation('{rotate=450}')).toBe(90);
    expect(imageRotation('{rotate=360}')).toBe(0);
    expect(imageRotation('{rotate=45}')).toBe(0);
    expect(imageRotation('{rotate=left}')).toBe(0);
    expect(imageRotation('{width=50%}')).toBe(0);
  });

  it('is written as degrees, and none at all unturned', () => {
    expect(withImageRotation('{width=50%}', 90)).toBe('{width=50% rotate=90}');
    expect(withImageRotation('{width=50% rotate=90}', 180)).toBe('{width=50% rotate=180}');
    expect(withImageRotation('{width=50% rotate=270}', 0)).toBe('{width=50%}');
  });

  it('takes the crop with it a quarter at a time: what was cut from the left, from the top', () => {
    const c = { top: 0.1, right: 0.2, bottom: 0.3, left: 0.4 };
    expect(turnedCrop(c)).toEqual({ top: 0.4, right: 0.1, bottom: 0.2, left: 0.3 });
    expect(turnedCrop(turnedCrop(turnedCrop(turnedCrop(c))))).toEqual(c);
    expect(turnedCrop(null)).toBeNull();
  });
});
