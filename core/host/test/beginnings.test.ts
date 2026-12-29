// Which of several beginnings of a workspace's log a device goes to (1086: beginnings.ts, elsewhere), on trees alone.
import { describe, expect, it } from 'vitest';
import { elsewhere, type Stands } from '../src/peers/beginnings.js';

/** `tree`: each beginning and what it goes on from. */
const from = (tree: Record<string, string | undefined>) => new Map(Object.entries(tree));
const by = (said: Record<string, Stands>) => (id: string): Stands => said[id] ?? 0;

describe('the way to go where a log was begun again more than one way', () => {
  it('is a device’s own where nothing else was begun, or it alone is stood by', () => {
    expect(elsewhere(from({ a: undefined }), 'a', by({}))).toBeNull();
    expect(elsewhere(from({ a: undefined, b: 'a' }), 'b', by({ b: 2 }))).toBeNull();
    // What goes on from its own is not elsewhere: it is gone on under as any beginning is.
    expect(elsewhere(from({ a: undefined, b: 'a' }), 'a', by({ b: 2 }))).toBeNull();
    expect(elsewhere(from({ a: undefined, b: 'a', c: 'a' }), 'b', by({ b: 1 }))).toBeNull();
    // None stood by at all: no reason to move.
    expect(elsewhere(from({ a: undefined, b: 'a', c: 'a' }), 'c', by({}))).toBeNull();
  });

  it('is the one the owner stands by, however far back it parts from the device’s own', () => {
    expect(elsewhere(from({ a: undefined, b: 'a', c: 'a' }), 'b', by({ c: 1 }))).toBe('c');
    expect(elsewhere(from({ a: undefined, b: 'a', b2: 'b', b3: 'b2', c: 'a' }), 'b3', by({ c: 2 }))).toBe('c');
  });

  it('counts all that goes on from each', () => {
    const tree = from({ a: undefined, b: 'a', c: 'a', c2: 'c', c3: 'c2' });
    expect(elsewhere(tree, 'b', by({ b: 1, c3: 2 }))).toBe('c');
    expect(elsewhere(from({ a: undefined, b: 'a', b2: 'b', c: 'a' }), 'b', by({ b2: 2, c: 1 }))).toBeNull();
  });

  it('is the lesser of two made by devices that are in, the same from either', () => {
    const tree = from({ a: undefined, b: 'a', b2: 'b', c: 'a', c2: 'c' });
    expect(elsewhere(tree, 'c2', by({ b2: 2, c: 2 }))).toBe('b');
    expect(elsewhere(tree, 'b2', by({ b2: 2, c: 2 }))).toBeNull();
  });

  it('is neither of two under each of which changes are confirmed: each has settled what the other would undo', () => {
    const tree = from({ a: undefined, b: 'a', c: 'a' });
    expect(elsewhere(tree, 'b', by({ b: 1, c: 1 }))).toBeNull();
    expect(elsewhere(tree, 'c', by({ b: 1, c: 1 }))).toBeNull();
    // Tidied by the owner on one: the others go to that.
    expect(elsewhere(from({ a: undefined, b: 'a', b2: 'b', c: 'a' }), 'c', by({ b: 1, b2: 2, c: 1 }))).toBe('b');
  });

  it('is found on records that go round in a ring, or lack their first', () => {
    expect(elsewhere(from({ a: 'c', b: 'a', c: 'b' }), 'b', by({ a: 2, b: 2, c: 2 }))).toBeNull();
    expect(elsewhere(from({ b: 'gone', c: 'gone' }), 'c', by({ b: 2 }))).toBe('b');
  });
});
