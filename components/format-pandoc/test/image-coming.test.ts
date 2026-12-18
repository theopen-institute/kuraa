// A picture not here yet (0881): the shape a device adding an image tells through the session, read back as it comes
// (checked: another page may say anything), and told again whole with each image this page adds.
import { describe, expect, it } from 'vitest';
import { IMAGES_TOLD, shapeTold, tellImage } from '../src/editor/images.js';

describe('the shape the session tells of an image (0881)', () => {
  it('finds the image by its path among what every page tells, rounded to pixels', () => {
    const told = [{ 'a/b.png': { width: 10, height: 20 } }, { 'report.md.files/plot.png': { width: 1200.4, height: 800.6 } }];
    expect(shapeTold(told, 'report.md.files/plot.png')).toEqual({ width: 1200, height: 801 });
    expect(shapeTold(told, 'a/b.png')).toEqual({ width: 10, height: 20 });
    expect(shapeTold(told, 'nowhere.png')).toBeNull();
  });

  it('takes nothing that is not a size: missing sides, strings, nothing, too small or too large', () => {
    expect(shapeTold([null, 'x', 3, { 'p.png': null }, { 'p.png': 'wide' }, { 'p.png': { width: 10 } }], 'p.png')).toBeNull();
    expect(shapeTold([{ 'p.png': { width: '10', height: 20 } }], 'p.png')).toBeNull();
    expect(shapeTold([{ 'p.png': { width: 0, height: 20 } }, { 'p.png': { width: 10, height: Infinity } }], 'p.png')).toBeNull();
    expect(shapeTold([{ 'p.png': { width: 10, height: 200_000 } }], 'p.png')).toBeNull();
    // The first page that tells a good one.
    expect(shapeTold([{ 'p.png': { width: -1, height: 2 } }, { 'p.png': { width: 3, height: 4 } }], 'p.png')).toEqual({ width: 3, height: 4 });
  });

  it('tells the room each image this page added, all of them again with each new one, in the images field', () => {
    const said: [string, unknown][] = [];
    const presence = { tell: (field: string, value: unknown) => void said.push([field, value]), told: () => [], onTold: () => () => {} };
    tellImage(presence, 'd.md.files/one.png', { width: 1, height: 2 });
    tellImage(presence, 'd.md.files/two.png', { width: 3, height: 4 });
    expect(said).toEqual([
      [IMAGES_TOLD, { 'd.md.files/one.png': { width: 1, height: 2 } }],
      [IMAGES_TOLD, { 'd.md.files/one.png': { width: 1, height: 2 }, 'd.md.files/two.png': { width: 3, height: 4 } }],
    ]);
    // What one room's page told is read back as a shape.
    expect(shapeTold([said[1]![1]], 'd.md.files/two.png')).toEqual({ width: 3, height: 4 });
    // No presence (a past version, a page before it): nothing told, nothing thrown.
    tellImage(undefined, 'x.png', { width: 1, height: 1 });
  });
});
