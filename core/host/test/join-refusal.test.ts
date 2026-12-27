// Which turnings away of a join stand however often it is tried (1040: join.ts, refusalLasts): a join cut short is
// gone on with through the others (hub-joins.ts, goOnWith).
import { describe, expect, it } from 'vitest';
import { refusalLasts } from '../src/peers/join.js';

describe('a join turned away', () => {
  it('is not for good where the device could not say yet, or the two run Kuraas that do not sync', () => {
    expect(refusalLasts('awaited')).toBe(false);
    expect(refusalLasts('older')).toBe(false);
  });

  it('is for good where the link itself is refused', () => {
    expect(refusalLasts(undefined)).toBe(true);
    expect(refusalLasts('removed')).toBe(true);
  });
});
