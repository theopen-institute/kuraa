// Which of the workspace's secrets counts (0916): the one the last removal that counts carries, in the records' one
// order (0903), never the latest by a clock.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { signRecord, type MemberRecord } from '../src/peers/records.js';
import type { Policy } from '../src/peers/policy.js';
import type { SealedSecret } from '../src/peers/policyOps.js';
import { currentSecret } from '../src/peers/workspaceSecret.js';

const WS = 'ws-secret-order';
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const [ada, cy] = [crypto.keyPair(), crypto.keyPair()];
const now = Date.now();
const PERSON = 'p'.repeat(64);

const sealed = (n: string): SealedSecret => ({ hash: n.repeat(32), to: [] });
/** A revocation of PERSON from the workspace by `key`, `at`, carrying `secret` where given. */
const revoke = (id: string, key: typeof ada, at: number, secret?: SealedSecret): MemberRecord =>
  signRecord({ kind: 'policy', workspace: WS, subject: id.repeat(32), at, op: { t: 'revoke', group: 'workspace', who: PERSON, ...(secret ? { secret } : {}) } }, key);
const drop = (id: string, key: typeof ada, at: number, secret: SealedSecret): MemberRecord =>
  signRecord({ kind: 'policy', workspace: WS, subject: id.repeat(32), at, op: { t: 'drop', key: 'ee'.repeat(32), ...{ secret } } }, key);
const revokeKey = (key: typeof ada, at: number, secret?: SealedSecret): MemberRecord =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: 'ff'.repeat(32), at, ...(secret ? { secret } : {}) }, key);
const policy = (counted: MemberRecord[]) => ({ counted: new Set(counted.map((r) => r.subject)) }) as unknown as Policy;
const all = new Set([hex(ada), hex(cy)]);

describe('the secret that counts (0916)', () => {
  // Cy's clock runs an hour ahead; Ada's removal comes after in the order, dated earlier.
  const ahead = revoke('a1', cy, now + 3600_000, sealed('c1'));
  const later = revoke('a2', ada, now, sealed('a2'));

  it('is the one the last counted removal in the order carries, however their makers’ clocks dated them', () => {
    expect(currentSecret([ahead, later], WS, policy([ahead, later]), all)?.sealed.hash).toBe('a2'.repeat(32));
    expect(currentSecret([later, ahead], WS, policy([ahead, later]), all)?.sealed.hash).toBe('c1'.repeat(32));
  });

  it('passes over a removal the policy did not count, and a key’s revocation by a device out', () => {
    expect(currentSecret([ahead, later], WS, policy([ahead]), all)?.sealed.hash).toBe('c1'.repeat(32));
    const cut = revokeKey(cy, now + 1, sealed('c3'));
    expect(currentSecret([later, cut], WS, policy([later]), all)?.sealed.hash).toBe('c3'.repeat(32));
    expect(currentSecret([later, cut], WS, policy([later]), new Set([hex(ada)]))?.sealed.hash).toBe('a2'.repeat(32));
  });

  it('is none where no removal carries one (the config’s stays), and a drop’s counts as a revocation’s does', () => {
    expect(currentSecret([], WS, policy([]), all)).toBeNull();
    const bare = revoke('a4', ada, now);
    expect(currentSecret([bare, revokeKey(cy, now)], WS, policy([bare]), all)).toBeNull();
    const dropped = drop('a5', ada, now, sealed('a5'));
    expect(currentSecret([later, dropped], WS, policy([later, dropped]), all)?.record.subject).toBe(dropped.subject);
    // Another workspace's: not this one's.
    expect(currentSecret([signRecord({ kind: 'policy', workspace: 'other', subject: 'a6'.repeat(32), at: now, op: { t: 'revoke', group: 'workspace', who: PERSON, secret: sealed('a6') } }, ada)], WS, policy([]), all)).toBeNull();
  });
});
