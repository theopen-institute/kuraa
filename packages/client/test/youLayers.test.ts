import { describe, expect, it } from 'vitest';
import { differences, layered, routed } from '../src/youLayers.js';

describe('a component’s settings for you set otherwise (0669)', () => {
  it('lays the workspace’s, then this device’s, over your default, a null taking a setting away', () => {
    expect(layered({ a: 1, b: false }, { a: 2 }, { b: null, c: 'x' })).toEqual({ a: 2, c: 'x' });
    expect(layered({ a: 1 }, undefined, undefined)).toEqual({ a: 1 });
  });

  it('keeps only what differs from your default, one your default has and the place lacks as null', () => {
    // Smart punctuation off by default (false), on in the workspace (absent).
    expect(differences({ smartPunctuation: false }, {})).toEqual({ smartPunctuation: null });
    expect(differences({ a: 1 }, { a: 1, b: 2 })).toEqual({ b: 2 });
    expect(differences({ a: 1 }, { a: 1 })).toBeNull();
    expect(differences({}, null)).toBeNull();
  });

  it('keeps a change the component makes itself where each setting comes from', () => {
    const l = { dflt: { a: 1, b: 1, c: 1 }, workspace: { b: 2 }, here: { c: 3 } };
    // a from your default, b from the workspace, c from this device: each changed there.
    expect(routed(l, { a: 9, b: 8, c: 7 })).toEqual({ dflt: { a: 9, b: 1, c: 1 }, workspace: { b: 8 }, here: { c: 7 } });
    // Nothing changed: nothing kept.
    expect(routed(l, { a: 1, b: 2, c: 3 })).toEqual({});
    // A difference that comes to be your default is given up.
    expect(routed(l, { a: 1, b: 1, c: 3 })).toEqual({ workspace: null });
    // Taken away where it is set otherwise: kept as taken away there, not in your default.
    expect(routed({ dflt: { k: false }, here: { k: false } }, {})).toEqual({ here: { k: null } });
  });
});
