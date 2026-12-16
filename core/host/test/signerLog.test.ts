// What a signer was asked to sign (0743, step 5): the signer inside the host keeps it as the app's does (apps/signer's
// signed.rs, tested there with the same cases): counted by role, kind and key, the last few hundred kept, refused or not.
import crypto from 'hypercore-crypto';
import { describe, expect, it } from 'vitest';
import { InHostSigner, kindSaid, SIGNED_KEPT, SignRefused, Signings } from '../src/signerCore.js';

describe('what a signer signed', () => {
  it('says a kind as the app’s signer says it', () => {
    expect(kindSaid(Buffer.from('kuraa-policy\0x'))).toBe('kuraa-policy');
    expect(kindSaid(Buffer.from('SSHSIG\0\0\0\x01'))).toBe('SSHSIG');
    expect(kindSaid(Buffer.from('\x01\x02weird kind\0x'))).toBe('weirdkind');
    expect(kindSaid(Buffer.alloc(0))).toBe('unnamed');
  });

  it('counts each kind and keeps the last few hundred', () => {
    const s = new Signings();
    for (let i = 0; i < SIGNED_KEPT; i++) s.add('device', Buffer.from('kuraa-policy\0x'), 'ab');
    s.add('identity', Buffer.from('kuraa-policy\0x'), 'cd', 'an identity’s key signs no "kuraa-policy" message');
    s.add('device', Buffer.from('\x01\x02weird kind\0x'), 'ab', 'no');
    const log = s.log();
    expect(log.recent).toHaveLength(SIGNED_KEPT);
    expect(log.counts.find((c) => c.role === 'device' && c.kind === 'kuraa-policy')).toMatchObject({ signed: SIGNED_KEPT, refused: 0 });
    expect(log.counts.some((c) => c.role === 'identity' && c.refused === 1)).toBe(true);
    expect(log.counts.some((c) => c.kind === 'weirdkind')).toBe(true);
    expect(log.recent.at(-1)?.refused).toBe('no');
  });

  it('logs what the host’s own signer signs and refuses', () => {
    const s = new InHostSigner();
    const pair = crypto.keyPair();
    const key = s.adopt('sign', pair.secretKey);
    s.sign('device', key, Buffer.from('kuraa-policy\0x'));
    expect(() => s.sign('identity', key, Buffer.from('kuraa-policy\0x'))).toThrow(SignRefused);
    expect(() => s.sign('device', '00'.repeat(32), Buffer.from('kuraa-policy\0x'))).toThrow(SignRefused);
    const log = s.signed();
    expect(log.counts).toEqual(
      expect.arrayContaining([
        { role: 'device', kind: 'kuraa-policy', key, signed: 1, refused: 0 },
        { role: 'identity', kind: 'kuraa-policy', key, signed: 0, refused: 1 },
        { role: 'device', kind: 'kuraa-policy', key: '00'.repeat(32), signed: 0, refused: 1 },
      ]),
    );
    expect(log.recent.map((e) => !!e.refused)).toEqual([false, true, true]);
  });
});
