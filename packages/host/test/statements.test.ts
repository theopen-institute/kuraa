// Your settings' statements (decision 0702, step 3d): a statement for each of your devices, by the signing key it
// names, which the device takes and says in each workspace as its own.
import { describe, expect, it } from 'vitest';
import { readStatements, changeStatements } from '../src/you.js';

describe('your settings’ statements (0702)', () => {
  it('keep a statement by the signing key it names, an object, taken back by null; the rest passed over', () => {
    const key = 'ab'.repeat(32);
    let t = changeStatements('', { [key]: { id: 'x', proof: 'p' }, nothex: { id: 'y' }, ['cd'.repeat(32)]: 'not a vouch' }, 1000);
    expect(readStatements(t)).toEqual({ [key]: { id: 'x', proof: 'p' } });
    t = changeStatements(t, { [key]: null }, 900);
    expect(readStatements(t)).toEqual({});
    // A null for one it never had: nothing written.
    expect(changeStatements('', { [key]: null }, 1000)).toBe(changeStatements('', {}, 1000));
  });
});
