// A bye's reason, said from its sender's side, turned to the side of the device that gets it (hearing.ts, byeHeardHere):
// a device joining by a link and told its own Kuraa is older was told to update "the other device", the link's.
import { describe, expect, it } from 'vitest';
import { byeHeardHere } from '../src/peers/hearing.js';

describe('a bye heard on the device it turns away', () => {
  it('says which device is older from this side', () => {
    expect(byeHeardHere('the other device runs an older kuraa: update that one to sync')).toBe('this device runs an older Kuraa: update it to sync');
    expect(byeHeardHere('this device runs an older kuraa: update it to sync')).toBe('the other device runs an older Kuraa: update that one to sync');
  });
  it('leaves any other reason as it came', () => {
    expect(byeHeardHere('not in this workspace')).toBe('not in this workspace');
  });
});
