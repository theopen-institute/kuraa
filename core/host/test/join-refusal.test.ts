// Which turnings away of a join stand however often it is tried (1037: join.ts, refusalLasts): a join cut short is
// gone on with through the others (hub-joins.ts, goOnWith).
import { describe, expect, it } from 'vitest';
import { refusalLasts } from '../src/peers/join.js';
import { POLICY_AWAITED } from '../src/peers/inviting.js';
import { byeHeardHere } from '../src/peers/hearing.js';

describe('a join turned away', () => {
  it('is not for good where the device could not say yet, or the two run Kuraas that do not sync', () => {
    expect(refusalLasts(`not paired with this device, and ${POLICY_AWAITED}`)).toBe(false);
    expect(refusalLasts(byeHeardHere('the other device runs an older kuraa: update that one to sync'))).toBe(false);
    expect(refusalLasts(byeHeardHere('this device runs an older kuraa: update it to sync'))).toBe(false);
  });

  it('is for good where the link itself is refused', () => {
    expect(refusalLasts('not paired with this device, and the link was used, or revoked')).toBe(true);
    expect(refusalLasts('the link was revoked')).toBe(true);
    expect(refusalLasts('the computer the link was made on was removed')).toBe(true);
  });
});
