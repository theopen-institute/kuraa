import { describe, expect, it } from 'vitest';
import { oneEachDevice, type CopyOf } from '../src/peers/deviceCopies.js';

const device = (key: string, o: Partial<CopyOf> = {}): CopyOf => ({ key, person: 'peter', server: false, thisComputer: false, online: false, lastSeen: null, lastSynced: null, ...o });

describe('one entry for each device (the iPhone of 21 December)', () => {
  // App Testing's records then: five copies of one phone, each joined afresh, all signing with its one key.
  const signs: Record<string, string> = { c1: 'phone', c2: 'phone', c3: 'phone', c4: 'phone', c5: 'phone', mac: 'laptop', mateo: 'mateo-phone' };
  const said: Record<string, number> = { c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 };
  const keyOf = (k: string) => signs[k] ?? null;
  const saidOf = (k: string) => said[k] ?? 0;

  it('lists a person’s copies signing with one key once: the one connected, with when any was last seen and synced', () => {
    const list = [
      device('c1', { lastSeen: 100, lastSynced: 90 }),
      device('c2', { lastSeen: 300 }),
      device('c3'),
      device('c4', { online: true, lastSeen: 200, lastSynced: 400 }),
      device('c5'),
      device('mac', { thisComputer: true }),
      device('mateo', { person: 'mateo' }),
    ];
    const one = oneEachDevice(list, keyOf, saidOf);
    expect(one.map((d) => d.key)).toEqual(['c4', 'mac', 'mateo']);
    // Seen last, as the latest of its copies: what Remove… says, "It was in use … Is it really gone?".
    expect(one[0]).toMatchObject({ online: true, lastSeen: 300, lastSynced: 400 });
  });

  it('shows the copy seen last where none is connected, else the one made last', () => {
    expect(oneEachDevice([device('c1', { lastSeen: 100 }), device('c2', { lastSeen: 300 }), device('c3')], keyOf, saidOf).map((d) => d.key)).toEqual(['c2']);
    expect(oneEachDevice([device('c1'), device('c5'), device('c3')], keyOf, saidOf).map((d) => d.key)).toEqual(['c5']);
  });

  it('leaves this computer’s copies, servers’, another person’s and those whose key is not known as they are', () => {
    const list = [
      device('c1', { thisComputer: true }),
      device('c2', { thisComputer: true }),
      device('c3', { server: true }),
      device('c4', { server: true }),
      device('c5', { person: null }),
      device('x'),
      device('y'),
    ];
    expect(oneEachDevice(list, keyOf, saidOf).map((d) => d.key)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'x', 'y']);
    // One key, two people: each their own.
    expect(oneEachDevice([device('c1'), device('c2', { person: 'mateo' })], keyOf, saidOf).map((d) => d.key)).toEqual(['c1', 'c2']);
  });
});
