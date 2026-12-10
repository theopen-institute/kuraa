// An identity made in the browser (0174, step 2) is one the host takes as its own would be: its log resolves,
// its ID is the host's, a rotation by its recovery key is the host's, its vouches read as the host's do; and what
// the passkey seals opens with that passkey's secret alone.
import { describe, expect, it } from 'vitest';
import { identityId as hostIdentityId, readEvent, resolve } from '../../../packages/host/src/peers/kel.js';
import { checkVouched, readVouched } from '../../../packages/host/src/peers/approvals.js';
import { readRecord, signRecord } from '../../../packages/host/src/peers/records.js';
import { identityId, incept, keyFromSecret, newKey, rotate, seal, sealingKey, unseal, vouchFor, vouchPresent, type Inception, type KeyHex } from '../src/identity.js';

/** A key as the host takes one (Buffers). */
const asBuffers = (k: KeyHex) => ({ publicKey: Buffer.from(k.publicKey, 'hex'), secretKey: Buffer.from(k.secretKey, 'hex') });

describe('an identity made in the browser (0174)', () => {
  it('has a log the host resolves, its ID the host’s, rotated by its recovery key as the host would', async () => {
    const key = await newKey();
    const recovery = await newKey();
    const icp = await incept(key, recovery.publicKey);
    expect(readEvent(icp)).not.toBeNull();
    const state = resolve([icp as never]);
    expect(state?.current).toBe(key.publicKey);
    const id = await identityId(icp);
    expect(id).toBe(hostIdentityId(icp as never));
    expect(state?.id).toBe(id);
    // Lost passkey: the recovery key becomes its key, the next one committed to; the seat's key kept.
    const next = await newKey();
    const seat = (await newKey()).publicKey;
    const rot = await rotate([icp], recovery, next.publicKey, [seat]);
    const after = resolve([icp as never, rot as never]);
    expect(after?.current).toBe(recovery.publicKey);
    expect(after?.disputed).toBeFalsy();
    // Not the key it waits for: refused.
    await expect(rotate([icp, rot], recovery, next.publicKey, [])).rejects.toThrow('not the one this identity is waiting for');
  });

  it('vouches for a seat’s key, marked held, and for a present key, as the host reads them', async () => {
    const identity = await newKey();
    const recovery = await newKey();
    const icp: Inception = await incept(identity, recovery.publicKey);
    const id = await identityId(icp);
    const seat = (await newKey()).publicKey;
    const v = await vouchFor(identity, id, [icp], 'Bo', seat, true);
    expect(readVouched(v, seat)).toMatchObject({ id, name: 'Bo', held: true });
    // The mark is in what was signed: without it, not a vouch.
    const { held: _held, ...unmarked } = v;
    expect(readVouched(unmarked, seat)).toBeNull();
    // Which check failed, said: the mark read differently (two releases apart), or another key's approval.
    expect(checkVouched(unmarked, seat)).toEqual({ why: expect.stringContaining('releases apart') });
    expect(checkVouched(v, (await newKey()).publicKey)).toEqual({ why: expect.stringContaining('not signed for this seat') });
    expect(checkVouched({ ...v, personKey: (await newKey()).publicKey }, seat)).toEqual({ why: expect.stringContaining('no longer uses') });
    expect(checkVouched({ ...v, events: [{ t: 'later' }] }, seat)).toEqual({ why: expect.stringContaining('does not read') });
    // The present key: unmarked, with its own signature too, as a vouch record carries both.
    const present = await newKey();
    const p = await vouchPresent(identity, id, [icp], 'Bo', present);
    const device = asBuffers(await newKey());
    const rec = signRecord({ kind: 'vouch', workspace: 'ab'.repeat(16), subject: p.key, person: id, personKey: p.personKey, name: 'Bo', proof: p.proof, keyProof: p.keyProof }, device);
    expect(readRecord(JSON.parse(JSON.stringify(rec)))).not.toBeNull();
  });

  it('seals the keys so only that passkey’s secret opens them', async () => {
    const prf = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const what = { v: 1 as const, id: 'cd'.repeat(32), identity: (await newKey()).secretKey, present: (await newKey()).secretKey };
    const sealed = await seal(await sealingKey(prf), what);
    expect(JSON.stringify(sealed)).not.toContain(what.identity);
    expect(await unseal(await sealingKey(prf), sealed)).toEqual(what);
    await expect(unseal(await sealingKey(globalThis.crypto.getRandomValues(new Uint8Array(32))), sealed)).rejects.toThrow('does not open');
    // The secret halves come back as keys.
    expect((await keyFromSecret(what.identity)).secretKey).toBe(what.identity);
  });
});
