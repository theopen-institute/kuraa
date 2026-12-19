// What the server keeping your identity sets for you (0699), as it is laid over your settings where they are read here:
// a component set always so, so everywhere (your switches and exceptions for it set aside); one set at first, so where
// you never switched it. And what a server says is read as that alone.
import { describe, expect, it } from 'vitest';
import { setsOf, withServerSets } from '../src/serverSets.js';

describe('what the server keeping your identity sets for you (0699)', () => {
  it('laid over your settings: always so over your switches; at first, under them', () => {
    const yours = { name: 'Ada', personFeatures: { library: true, words: false }, personFeaturesIn: { w1: { library: true, words: true } } };
    const sets = { components: { library: { on: false, fixed: true }, words: { on: true, fixed: false }, khaani: { on: true, fixed: false } } };
    expect(withServerSets(yours, sets)).toEqual({
      name: 'Ada',
      personFeatures: { library: false, words: false, khaani: true },
      personFeaturesIn: { w1: { words: true } },
    });
    // Nothing set: as they are.
    expect(withServerSets(yours, null)).toBe(yours);
    expect(withServerSets(yours, { components: {} })).toBe(yours);
    // What it was given is not changed.
    expect(yours.personFeatures).toEqual({ library: true, words: false });
  });

  it('reads what a server says as components alone, each on or off', () => {
    expect(setsOf({ components: { library: { on: false, fixed: true }, words: { on: 'yes' }, khaani: { on: true } } })).toEqual({ components: { library: { on: false, fixed: true }, khaani: { on: true, fixed: false } } });
    expect(setsOf(null)).toBeNull();
    expect(setsOf({ components: [] })).toBeNull();
  });

  it('where reports go (0936): theirs where you named none; read only as an address', () => {
    const sets = { components: {}, reportsTo: 'https://kuraa.example.org' };
    expect(withServerSets({ name: 'Ada' }, sets)).toEqual({ name: 'Ada', reportsTo: 'https://kuraa.example.org' });
    expect(withServerSets({ name: 'Ada', reportsTo: 'https://mine.example.org' }, sets).reportsTo).toBe('https://mine.example.org');
    expect(setsOf({ components: {}, reportsTo: 'https://kuraa.example.org/' })?.reportsTo).toBe('https://kuraa.example.org');
    expect(setsOf({ components: {}, reportsTo: 'javascript:alert(1)' })).not.toHaveProperty('reportsTo');
  });
});
