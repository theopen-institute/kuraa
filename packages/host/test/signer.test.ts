import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { describe, expect, it } from 'vitest';
import { epochId, makeEpochKey, openBack, openBlock, openLockboxWith, openSealed, p256Signer, refusal, sealBack, sealBlock, sealLockbox, sign, signer, SignRefused, type EpochKey } from '../src/signer.js';
import { signedText } from '@kuraa-writer/kernel/signed';

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

describe('the signer (0742, step 1): a key signs only what its role says', () => {
  it('signs a kind its role signs, as Ed25519 does', () => {
    const k = crypto.keyPair();
    const m = Buffer.from(signedText('kuraa-policy', 'w', '1'));
    expect(crypto.verify(m, sign('device', k, m), k.publicKey)).toBe(true);
    const commit = Buffer.from('SSHSIG\0\0\0\x03git');
    expect(crypto.verify(commit, sign('device', k, commit), k.publicKey)).toBe(true);
  });

  it('refuses a kind its role does not sign, and anything that is no signed text', () => {
    const k = crypto.keyPair();
    expect(() => sign('device', k, signedText('kuraa-identity', 'x'))).toThrow(SignRefused);
    expect(() => sign('identity', k, signedText('kuraa-policy', 'x'))).toThrow(SignRefused);
    expect(() => sign('device', k, 'hello')).toThrow(SignRefused);
    expect(() => sign('device', k, Buffer.alloc(0))).toThrow(SignRefused);
    // A kind named only by a prefix of one it signs is none.
    expect(refusal('device', Buffer.from(signedText('kuraa-policy-x', 'w')), hex(k))).not.toBeNull();
  });

  it('lets a device’s key vouch for no key but its own; an identity, for any', () => {
    const device = crypto.keyPair();
    const other = crypto.keyPair();
    expect(refusal('device', Buffer.from(signedText('kuraa-vouch', hex(device), 'id')), hex(device))).toBeNull();
    expect(() => sign('device', device, signedText('kuraa-vouch', hex(other), 'id'))).toThrow(/its own/);
    expect(() => sign('device', device, signedText('kuraa-device', hex(other), 'id'))).toThrow(/its own/);
    expect(refusal('identity', Buffer.from(signedText('kuraa-vouch', hex(other), 'id')), hex(device))).toBeNull();
  });

  it('signs a server-add proof as the role it is: the identity’s `as`, a device’s `device`', () => {
    const k = crypto.keyPair();
    expect(refusal('identity', Buffer.from(signedText('kuraa-server-add/1', 'as', 'x')), hex(k))).toBeNull();
    expect(refusal('device', Buffer.from(signedText('kuraa-server-add/1', 'device', 'x')), hex(k))).toBeNull();
    expect(refusal('device', Buffer.from(signedText('kuraa-server-add/1', 'as', 'x')), hex(k))).not.toBeNull();
    expect(refusal('identity', Buffer.from(signedText('kuraa-server-add/1', 'device', 'x')), hex(k))).not.toBeNull();
  });

  it('signs with a P-256 key kept in software only as an identity’s key signs', () => {
    const chip = p256Signer();
    expect(chip.sign(Buffer.from(signedText('kuraa-identity', 'x')))).toHaveLength(64);
    expect(() => chip.sign(Buffer.from(signedText('kuraa-policy', 'x')))).toThrow(SignRefused);
  });

  it('opens what was sealed to a box key, and nothing else', () => {
    const pk = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
    const sk = Buffer.alloc(sodium.crypto_box_SECRETKEYBYTES);
    sodium.crypto_box_keypair(pk, sk);
    const sealed = Buffer.alloc(5 + sodium.crypto_box_SEALBYTES);
    sodium.crypto_box_seal(sealed, Buffer.from('hello'), pk);
    expect(openSealed({ publicKey: pk, secretKey: sk }, sealed, 'kuraa-settings-key')?.toString()).toBe('hello');
    sealed.writeUInt8(sealed.readUInt8(sealed.length - 1) ^ 1, sealed.length - 1);
    expect(openSealed({ publicKey: pk, secretKey: sk }, sealed, 'kuraa-settings-key')).toBeNull();
    expect(openSealed({ publicKey: pk, secretKey: sk }, Buffer.alloc(3), 'kuraa-settings-key')).toBeNull();
  });

  it('names a key by its public half: one it does not hold, it signs with for no one', () => {
    const k = crypto.keyPair();
    expect(() => sign('device', { publicKey: k.publicKey }, signedText('kuraa-policy', 'w'))).toThrow(/no key/);
    sign('device', k, signedText('kuraa-policy', 'w'));
    expect(crypto.verify(Buffer.from(signedText('kuraa-policy', 'w')), sign('device', { publicKey: k.publicKey }, signedText('kuraa-policy', 'w')), k.publicKey)).toBe(true);
  });
});

describe('a space’s epoch keys in the signer (0743, step 1b)', () => {
  const WS = 'ab'.repeat(16);
  const SPACE = 'cd'.repeat(16);
  const boxPair = () => {
    const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
    const secretKey = Buffer.alloc(sodium.crypto_box_SECRETKEYBYTES);
    sodium.crypto_box_keypair(publicKey, secretKey);
    return { publicKey, secretKey };
  };

  it('are made inside it, named by their epoch, and never given back', () => {
    const key = makeEpochKey(WS, SPACE);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(signer().kind).toBe('in-host');
    expect(makeEpochKey(WS, SPACE)).not.toBe(key);
  });

  it('open from a lockbox only with its box key, and only as the epoch they are said to be', () => {
    const key = makeEpochKey(WS, SPACE);
    const b = boxPair();
    const sealed = sealLockbox(key, b.publicKey.toString('hex'));
    expect(openLockboxWith(b, sealed, WS, SPACE, key)).toBe(key);
    expect(openLockboxWith(boxPair(), sealed, WS, SPACE, key)).toBeNull();
    // The same key said to be another epoch's (another space's): refused.
    expect(openLockboxWith(b, sealed, WS, 'ef'.repeat(16), key)).toBeNull();
    expect(openLockboxWith(b, sealed, WS, SPACE, makeEpochKey(WS, SPACE))).toBeNull();
  });

  it('seal an earlier one, opened only by the later and only bound as it was', () => {
    const earlier = makeEpochKey(WS, SPACE);
    const later = makeEpochKey(WS, SPACE);
    const ad = Buffer.from('bound');
    const back = sealBack(later, earlier, ad);
    expect(openBack(later, back, ad, WS, SPACE, earlier)).toBe(earlier);
    expect(openBack(later, back, Buffer.from('other'), WS, SPACE, earlier)).toBeNull();
    expect(openBack(makeEpochKey(WS, SPACE), back, ad, WS, SPACE, earlier)).toBeNull();
    expect(openBack('00'.repeat(32) as EpochKey, back, ad, WS, SPACE, earlier)).toBeNull();
  });

  it('seal a pack block in place, opened only by its epoch at its place', () => {
    const key = makeEpochKey(WS, SPACE);
    const plain = Buffer.from('a pack block');
    const body = Buffer.from(plain);
    const seal = sealBlock(key, Buffer.from('place 1'), body);
    expect(body.equals(plain)).toBe(false);
    expect(openBlock(key, Buffer.from('place 2'), Buffer.from(body), seal)).toBe(false);
    expect(openBlock(makeEpochKey(WS, SPACE), Buffer.from('place 1'), Buffer.from(body), seal)).toBe(false);
    expect(openBlock(key, Buffer.from('place 1'), body, seal)).toBe(true);
    expect(body.equals(plain)).toBe(true);
    expect(() => sealBlock('00'.repeat(32) as EpochKey, Buffer.from('p'), Buffer.from('x'))).toThrow(SignRefused);
  });

  it('name each epoch as the host’s records do', () => {
    expect(epochId(WS, SPACE, Buffer.alloc(32))).toMatch(/^[0-9a-f]{64}$/);
  });
});
