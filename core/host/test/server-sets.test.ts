// What the server keeping your identity sets for you (0699), as it is laid over your settings where they are read here:
// a component set always so, so everywhere (your switches and exceptions for it set aside); one set at first, so where
// you never switched it. And what a server says is read as that alone.
import { describe, expect, it } from 'vitest';
import { componentSetOf, setsOf, setsOnServerDevice, withServerSets } from '../src/serverSets.js';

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

  it('reads where one that is not part of Kuraa is from (1152): a web address alone, with no one’s password in it', () => {
    const from = (git: unknown, label: unknown = 'Tides') => componentSetOf({ on: true, label, git });
    expect(from({ url: 'https://github.com/ada/tides.git', branch: 'built', folder: 'dist' })).toEqual({ on: true, fixed: false, label: 'Tides', git: { url: 'https://github.com/ada/tides.git', branch: 'built', folder: 'dist' } });
    for (const url of ['http://example.org/x', 'https://ada:secret@example.org/x', 'file:///etc', 'ssh://git@example.org/x', 7]) expect(from({ url })).toEqual({ on: true, fixed: false, label: 'Tides' });
    expect(from(null, 3)).toEqual({ on: true, fixed: false });
    expect(componentSetOf({ label: 'Tides' })).toBeNull();
  });

  it('where reports go (0936): theirs where you named none; read only as an address', () => {
    const sets = { components: {}, reportsTo: 'https://kuraa.example.org' };
    expect(withServerSets({ name: 'Ada' }, sets)).toEqual({ name: 'Ada', reportsTo: 'https://kuraa.example.org' });
    expect(withServerSets({ name: 'Ada', reportsTo: 'https://mine.example.org' }, sets).reportsTo).toBe('https://mine.example.org');
    expect(setsOf({ components: {}, reportsTo: 'https://kuraa.example.org/' })?.reportsTo).toBe('https://kuraa.example.org');
    expect(setsOf({ components: {}, reportsTo: 'javascript:alert(1)' })).not.toHaveProperty('reportsTo');
  });

  it('on a server device (0950): the server it is on over the one keeping your identity, component by component', () => {
    const account = { server: 'Home', sets: { components: { a: { on: true, fixed: false }, b: { on: true, fixed: true } }, reportsTo: 'https://home.example.org' } };
    const here = { name: 'Lab', sets: { components: { b: { on: false, fixed: true }, 'sync-git': { on: false, fixed: true } }, reportsTo: 'https://lab.example.org' } };
    expect(setsOnServerDevice(account, here)).toEqual({ server: 'Lab', sets: { components: { a: { on: true, fixed: false }, b: { on: false, fixed: true }, 'sync-git': { on: false, fixed: true } }, reportsTo: 'https://home.example.org' } });
    // It sets nothing, or is not asked: the account's alone; neither: none.
    expect(setsOnServerDevice(account, { name: 'Lab', sets: { components: {} } })).toBe(account);
    expect(setsOnServerDevice(account, null)).toBe(account);
    expect(setsOnServerDevice(null, here)).toEqual({ server: 'Lab', sets: here.sets });
    expect(setsOnServerDevice(null, null)).toBeNull();
  });
});
