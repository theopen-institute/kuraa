// Policy operations held whole (bringing.ts, wholeOps): a fresh start by the genesis it goes on from (0819).
import { describe, expect, it } from 'vitest';
import { wholeOps } from '../src/peers/bringing.js';
import type { MemberRecord } from '../src/peers/records.js';

const op = (subject: string, parents: string[], o: unknown): MemberRecord => ({ kind: 'policy', subject, parents, op: o }) as MemberRecord;
const genesis = op('g', [], { t: 'genesis' });
const start = op('s', ['old-head'], { t: 'start', from: 'g' });
const after = op('a', ['s'], { t: 'grant' });

describe('policy operations held whole (0121, 0819)', () => {
  it('holds a fresh start whose parents from before it were let go of, by its genesis, and what comes after it', () => {
    // As the owner's settings had them (2026-12-15): the base's order carries the genesis and the start, not the old log.
    expect([...wholeOps([genesis, start, after])].sort()).toEqual(['a', 'g', 's']);
  });

  it('holds no start without its genesis, nor any other operation without its parents', () => {
    expect([...wholeOps([start, after])]).toEqual([]);
    expect([...wholeOps([genesis, op('x', ['missing'], { t: 'grant' })])]).toEqual(['g']);
  });
});
