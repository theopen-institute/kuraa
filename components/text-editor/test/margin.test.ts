import { describe, expect, it } from 'vitest';
import { marginLayout } from '../src/margin.js';

describe('the margin', () => {
  it('keeps margin marks clear of each other, in order down the page', () => {
    const laid = marginLayout([{ top: 100 }, { top: 10 }, { top: 15 }, { top: 300 }], 22);
    expect(laid.map((m) => m.at)).toEqual([10, 32, 100, 300]);
  });
});
