// Policy operations held whole (bringing.ts, wholeOps): each by its parents as judging reads it; a fresh start from before
// is a genesis, whole by itself (0915; 0819).
import { describe, expect, it } from 'vitest';
import { wholeOps } from '../src/peers/bringing.js';
import type { MemberRecord } from '../src/peers/records.js';

const op = (subject: string, parents: string[], o: unknown): MemberRecord => ({ kind: 'policy', subject, parents, op: o }) as MemberRecord;
const genesis = op('g', [], { t: 'genesis', state: {} });
const start = op('s', ['old-head'], { t: 'start', from: 'g', state: {} });
const after = op('a', ['s'], { t: 'grant' });

describe('policy operations held whole (0121, 0819, 0915)', () => {
  it('holds a fresh start from before whole by itself, as the genesis it is read as, and what comes after it', () => {
    expect([...wholeOps([genesis, start, after])].sort()).toEqual(['a', 'g', 's']);
    expect([...wholeOps([start, after])].sort()).toEqual(['a', 's']);
  });

  it('holds no operation without its parents', () => {
    expect([...wholeOps([genesis, op('x', ['missing'], { t: 'grant' })])]).toEqual(['g']);
    expect([...wholeOps([after])]).toEqual([]);
  });
});
