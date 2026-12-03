import { describe, expect, it } from 'vitest';
import { huesFor, ownColours } from '../src/comments/inline.js';

describe('people’s colours in an inline thread', () => {
  it('gives each person in a thread a hue of their own, the same for them whatever else is in it', () => {
    const people = Array.from({ length: 10 }, (_, i) => String(i).repeat(64));
    const hues = huesFor(people);
    expect(new Set(hues.values()).size).toBe(10);
    // The first to write keeps their own, wherever they are.
    for (const p of people) expect(huesFor([p, ...people]).get(p)).toBe(huesFor([p]).get(p));
    // Written again: the same.
    expect(huesFor([people[0]!, people[1]!, people[0]!]).size).toBe(2);
  });

  it('never gives two people one colour: one kept by someone earlier in the thread is not taken again (0136)', () => {
    // Bo's annotations keep Ada's colour; he answers her.
    const own = ownColours([{ person: 'ada', color: '#AA3355' }, { person: 'bo', color: '#aa3355' }, { person: 'cy', color: null }, { person: 'ada', color: '#000000' }]);
    expect([...own]).toEqual([['ada', '#AA3355']]);
    // Bo first: his, and Ada takes a hue of her own.
    expect([...ownColours([{ person: 'bo', color: '#aa3355' }, { person: 'ada', color: '#aa3355' }])]).toEqual([['bo', '#aa3355']]);
    // A later message of someone whose first kept none, or one taken: the first of theirs that is free.
    expect(ownColours([{ person: 'ada', color: '#aa3355' }, { person: 'bo', color: '#aa3355' }, { person: 'bo', color: '#123456' }]).get('bo')).toBe('#123456');
  });
});
