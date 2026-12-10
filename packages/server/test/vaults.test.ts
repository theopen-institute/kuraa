// A vault's devices (0620): a device's vouch counts where the key sealed in the vault made it, or an earlier key of the
// identity's that every change since kept the device under, as a workspace counts it (kel.ts: vouchCounts).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { edSigner, incept, resolveIdentity, vouchMessage } from '@kuraa-writer/host';
import { move } from '../../host/src/peers/kel.js';
import { vouchedBy } from '../src/vaults.js';

const hex = (b: Buffer) => b.toString('hex');
const vouch = (by: { secretKey: Buffer }, device: string, person: string, name: string) => hex(crypto.sign(vouchMessage(device, person, name), by.secretKey));

describe('a vault’s devices', () => {
  it('counts a vouch by the key in the vault, or by an earlier key that kept the device', async () => {
    const first = crypto.keyPair();
    const recovery = crypto.keyPair();
    const kept = hex(crypto.keyPair().publicKey);
    const dropped = hex(crypto.keyPair().publicKey);
    const icp = incept(first, recovery);
    const person = resolveIdentity([icp])!.id;
    // Moved into a vault's key, keeping one device and not the other.
    const sealed = crypto.keyPair();
    const events = [icp, await move([icp], edSigner(first), edSigner(sealed), [kept])];
    const v = { key: hex(sealed.publicKey), person, events };

    expect(vouchedBy(v, dropped, 'Ada', vouch(sealed, dropped, person, 'Ada'))).toBe(true);
    expect(vouchedBy(v, kept, 'Ada', vouch(first, kept, person, 'Ada'))).toBe(true);
    expect(vouchedBy(v, dropped, 'Ada', vouch(first, dropped, person, 'Ada'))).toBe(false);
    expect(vouchedBy(v, kept, 'Ada', vouch(crypto.keyPair(), kept, person, 'Ada'))).toBe(false);
    // Said under another name than it was vouched for: not that vouch.
    expect(vouchedBy(v, kept, 'Bo', vouch(first, kept, person, 'Ada'))).toBe(false);
  });
});
