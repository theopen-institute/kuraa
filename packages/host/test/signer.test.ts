import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { describe, expect, it } from 'vitest';
import { openSealed, p256Signer, refusal, sign, SignRefused } from '../src/signer.js';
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
    expect(openSealed({ publicKey: pk, secretKey: sk }, sealed)?.toString()).toBe('hello');
    sealed.writeUInt8(sealed.readUInt8(sealed.length - 1) ^ 1, sealed.length - 1);
    expect(openSealed({ publicKey: pk, secretKey: sk }, sealed)).toBeNull();
    expect(openSealed({ publicKey: pk, secretKey: sk }, Buffer.alloc(3))).toBeNull();
  });
});
