// An identity as a stable ID with keys that change (kel.ts, decision 0066).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { p256 } from '@noble/curves/nist.js';
import { eventHash, identityId, incept, move, readEvent, resolve, revocationCounts, rotate, vouchCounts } from '../src/peers/kel.js';
import { edSigner, lowS, p256Signer, verifyBy } from '../src/peers/keyKinds.js';

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

describe('an identity’s log', () => {
  it('keeps one ID while its key changes, from its events in any order', () => {
    const [k0, k1, k2, k3] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const r1 = rotate([icp], k1, k2, []);
    const r2 = rotate([icp, r1], k2, k3, []);
    const id = identityId(icp);
    for (const order of [[icp, r1, r2], [r2, icp, r1], [r1, r2, icp, r1]]) {
      const s = resolve(order, id)!;
      expect(s.id).toBe(id);
      expect(s.current).toBe(hex(k2));
      expect(s.disputed).toBe(false);
    }
    // Missing a step: as far as it is known.
    expect(resolve([icp, r2], id)!.current).toBe(hex(k0));
    // Every event survives being passed on as JSON; one changed after signing is not an event.
    for (const e of [icp, r1, r2]) expect(readEvent(JSON.parse(JSON.stringify(e)))).toEqual(e);
    expect(readEvent({ ...r1, keep: ['aa'.repeat(32)] })).toBeNull();
    expect(readEvent({ ...icp, next: 'bb'.repeat(32) })).toBeNull();
    expect(eventHash(r1)).not.toBe(eventHash(r2));
  });

  it('is in dispute when its recovery key was used twice: then only a device either side keeps counts (0712)', () => {
    const [k0, k1] = [crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const [signing, other] = ['cc'.repeat(32), 'dd'.repeat(32)];
    const one = rotate([icp], k1, crypto.keyPair(), [signing]);
    const two = rotate([icp], k1, crypto.keyPair(), []);
    const s = resolve([icp, one, two])!;
    expect(s.disputed).toBe(true);
    // Vouched for before the fork, and kept by one side: still counts; one neither keeps does not.
    expect(vouchCounts(s, hex(k0), signing)).toBe(true);
    expect(vouchCounts(s, hex(k0), other)).toBe(false);
    // Nothing either side's key vouches for counts.
    expect(vouchCounts(s, hex(k1), signing)).toBe(false);
    expect(revocationCounts(s, hex(k0), signing, [hex(k0)])).toBe(false);
    expect(() => rotate([icp, one, two], k1, crypto.keyPair(), [])).toThrow('dispute');
  });

  it('counts an earlier key’s vouch only for keys every later rotation kept, and its revocation unless one did', () => {
    const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const [a, b] = ['aa'.repeat(32), 'bb'.repeat(32)];
    const icp = incept(k0, k1);
    const s = resolve([icp, rotate([icp], k1, k2, [a])])!;
    expect(vouchCounts(s, hex(k1), b)).toBe(true);
    expect(vouchCounts(s, hex(k0), a)).toBe(true);
    expect(vouchCounts(s, hex(k0), b)).toBe(false);
    expect(vouchCounts(s, hex(k2), b)).toBe(false); // not (yet) one of its keys
    expect(revocationCounts(s, hex(k0), a, [hex(k0)])).toBe(false);
    expect(revocationCounts(s, hex(k0), b, [hex(k0)])).toBe(true);
    expect(revocationCounts(s, hex(k1), a, [hex(k0)])).toBe(true);
  });

  it('counts no revocation by a key replaced of a key vouched for after it (0453, H1)', () => {
    const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const c = 'cc'.repeat(32);
    const icp = incept(k0, k1);
    const s = resolve([icp, rotate([icp], k1, k2, [])])!;
    // c, vouched for by the identity's key now: whoever kept the key it replaced cannot revoke it, its person can.
    expect(revocationCounts(s, hex(k0), c, [hex(k1)])).toBe(false);
    expect(revocationCounts(s, hex(k1), c, [hex(k1)])).toBe(true);
    // A key no key of the identity's vouched for is no one's to revoke but by the key now.
    expect(revocationCounts(s, hex(k0), c, [])).toBe(false);
  });
});

describe('a move (0454): the identity handed to a new key, by its key now', () => {
  it('makes the new key (P-256, a chip’s) the identity’s, the recovery key still able to take it back', async () => {
    const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const chip = p256Signer();
    const kept = 'cc'.repeat(32);
    const mv = await move([icp], edSigner(k0), chip, [kept]);
    expect(chip.publicKey).toMatch(/^0[23][0-9a-f]{64}$/);
    // As it travels: whole, it is one; changed, or signed by one key only, it is none.
    expect(readEvent(JSON.parse(JSON.stringify(mv)))).toEqual(mv);
    expect(readEvent({ ...mv, keySig: mv.sig })).toBeNull();
    expect(readEvent({ ...mv, keep: [] })).toBeNull();
    const s = resolve([mv, icp])!;
    expect(s.current).toBe(chip.publicKey);
    expect(s.disputed).toBe(false);
    // What the key it left vouched for counts only where the move kept it; the new key's counts.
    expect(vouchCounts(s, hex(k0), kept)).toBe(true);
    expect(vouchCounts(s, hex(k0), 'dd'.repeat(32))).toBe(false);
    expect(vouchCounts(s, chip.publicKey, 'dd'.repeat(32))).toBe(true);
    // The recovery key, committed to before the move, replaces the moved key, and a move after that goes on from it.
    const rot = rotate([icp, mv], k1, k2, []);
    expect(resolve([icp, mv, rot])!.current).toBe(hex(k1));
    const again = await move([icp, mv, rot], edSigner(k1), p256Signer(), []);
    expect(resolve([icp, mv, rot, again])!.current).toBe(again.key);
  });

  it('signed twice (a retry; a P-256 key signs differently each time) is one move, and what follows either follows it (0473, L3)', async () => {
    const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    // As a secure chip signs: each signature with fresh randomness.
    const soft = p256Signer();
    const chip = { publicKey: soft.publicKey, sign: (m: Uint8Array) => Buffer.from(p256.sign(m, soft.secretKey, { lowS: true, prehash: true, format: 'compact', extraEntropy: true })) };
    const at = Date.now();
    const once = await move([icp], edSigner(k0), chip, [], at);
    const twice = await move([icp], edSigner(k0), chip, [], at);
    expect(eventHash(once)).not.toBe(eventHash(twice));
    for (const log of [[icp, once, twice], [twice, icp, once]]) expect(resolve(log)).toMatchObject({ current: chip.publicKey, disputed: false });
    // A recovery after either twin goes on from the move.
    const after = rotate([icp, twice], k1, k2, []);
    for (const log of [[icp, once, twice, after], [icp, twice, once, after]]) expect(resolve(log)).toMatchObject({ current: hex(k1), disputed: false });
    // Another move from the same place, to another key: still two changes, a dispute.
    const other = await move([icp], edSigner(k0), p256Signer(), [], at);
    expect(resolve([icp, once, twice, other])!.disputed).toBe(true);
    // Her recovery after either signing of her move settles it for that move (0702, low: one after the twin known by
    // the later hash was missed).
    const later = eventHash(once) > eventHash(twice) ? once : twice;
    const back = rotate([icp, later], k1, k2, []);
    expect(resolve([icp, once, twice, other, back])).toMatchObject({ current: hex(k1), disputed: false });
  });

  it('is refused but from the identity’s key now, and to a key it never had', async () => {
    const [k0, k1] = [crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    await expect(move([icp], edSigner(k1), p256Signer(), [])).rejects.toThrow('key as it is now');
    await expect(move([icp], edSigner(k0), edSigner(k0), [])).rejects.toThrow('before');
  });

  it('leaves the identity in dispute made twice from one place (its key in two hands), unless the recovery key settles it there', async () => {
    const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const one = await move([icp], edSigner(k0), p256Signer(), []);
    const two = await move([icp], edSigner(k0), p256Signer(), []);
    expect(resolve([icp, one, two])!.disputed).toBe(true);
    // A thief's move and the person's recovery from the same place: the recovery is the one followed.
    const rot = rotate([icp], k1, k2, []);
    const s = resolve([icp, one, two, rot])!;
    expect(s.disputed).toBe(false);
    expect(s.current).toBe(hex(k1));
  });

  it('follows, of two moves at one place, the one the recovery key was used after (0473, H1), wherever that recovery was made', async () => {
    const [k0, k1, k2, k3] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const hers = await move([icp], edSigner(k0), p256Signer(), []);
    const theirs = await move([icp], edSigner(k0), p256Signer(), []);
    // Made on a device that never saw the thief's move: after hers.
    const rot = rotate([icp, hers], k1, k2, []);
    const s = resolve([icp, theirs, hers, rot])!;
    expect(s.disputed).toBe(false);
    expect(s.events.map(eventHash)).toEqual([icp, hers, rot].map(eventHash));
    // The recovery key used below both: still a dispute (whoever holds it is on both sides).
    const other = rotate([icp, theirs], k1, k3, []);
    expect(resolve([icp, theirs, hers, rot, other])!.disputed).toBe(true);
  });

  it('recovers at the place two moves dispute, but never beside two recoveries (0473, H1)', async () => {
    const [k0, k1, k2, k3] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const one = await move([icp], edSigner(k0), p256Signer(), []);
    const two = await move([icp], edSigner(k0), p256Signer(), []);
    const rot = rotate([icp, one, two], k1, k2, []);
    expect(rot.prior).toBe(eventHash(icp));
    expect(resolve([icp, one, two, rot])!.current).toBe(hex(k1));
    const again = rotate([icp], k1, k3, []);
    expect(() => rotate([icp, rot, again], k1, crypto.keyPair(), [])).toThrow('in dispute');
  });

  it('takes a P-256 signature only in its low form, the one an event is hashed with', async () => {
    const [k0, k1] = [crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, k1);
    const chip = p256Signer();
    const mv = await move([icp], edSigner(k0), chip, []);
    // The same signature turned high (s into n - s), as ECDSA allows anyone: refused, so no second event at its place.
    const sig = p256.Signature.fromBytes(Buffer.from(mv.keySig, 'hex'), 'compact');
    const high = Buffer.from(new p256.Signature(sig.r, p256.Point.CURVE().n - sig.s).toBytes('compact'));
    expect(readEvent({ ...mv, keySig: high.toString('hex') })).toBeNull();
    // A chip's signature, which may come high, made low before it is kept.
    expect(lowS(high).toString('hex')).toBe(mv.keySig);
    const text = Buffer.from('kuraa-identity\0a message');
    expect(verifyBy(chip.publicKey, text, lowS(await chip.sign(text)))).toBe(true);
    expect(verifyBy(chip.publicKey, text, crypto.sign(text, k0.secretKey))).toBe(false);
  });
});
