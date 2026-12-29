// Which of the workspace's secrets counts (0916): the one the last removal that counts carries, in the records' one
// order (0903), never the latest by a clock.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, xwingKeyMessage, xwingStatementMessage, type MemberRecord } from '../src/peers/records.js';
import type { Policy } from '../src/peers/policy.js';
import type { SealedSecret } from '../src/peers/policyOps.js';
import { currentSecret, revocationCarries } from '../src/peers/workspaceSecret.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { identitiesOf, whoOf } from '../src/peers/who.js';
import { withoutKeyRecords } from '../src/peers/portable.js';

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
const revokeKey = (key: typeof ada, at: number, secret?: SealedSecret, subject = 'ff'.repeat(32)): MemberRecord =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject, at, ...(secret ? { secret } : {}) }, key);
const policy = (counted: MemberRecord[]) => ({ counted: new Set(counted.map((r) => r.subject)) }) as unknown as Policy;
const all = new Set([hex(ada), hex(cy)]);
/** Every key's revocation may carry a secret (what revocationCarries says is tried below). */
const any = () => true;

describe('the secret that counts (0916)', () => {
  // Cy's clock runs an hour ahead; Ada's removal comes after in the order, dated earlier.
  const ahead = revoke('a1', cy, now + 3600_000, sealed('c1'));
  const later = revoke('a2', ada, now, sealed('a2'));

  it('is the one the last counted removal in the order carries, however their makers’ clocks dated them', () => {
    expect(currentSecret([ahead, later], WS, policy([ahead, later]), all, any)?.sealed.hash).toBe('a2'.repeat(32));
    expect(currentSecret([later, ahead], WS, policy([ahead, later]), all, any)?.sealed.hash).toBe('c1'.repeat(32));
  });

  it('passes over a removal the policy did not count, and a key’s revocation by a device out', () => {
    expect(currentSecret([ahead, later], WS, policy([ahead]), all, any)?.sealed.hash).toBe('c1'.repeat(32));
    const cut = revokeKey(cy, now + 1, sealed('c3'));
    expect(currentSecret([later, cut], WS, policy([later]), all, any)?.sealed.hash).toBe('c3'.repeat(32));
    expect(currentSecret([later, cut], WS, policy([later]), new Set([hex(ada)]), any)?.sealed.hash).toBe('a2'.repeat(32));
  });

  it('is none where no removal carries one (the config’s stays), and a drop’s counts as a revocation’s does', () => {
    expect(currentSecret([], WS, policy([]), all, any)).toBeNull();
    const bare = revoke('a4', ada, now);
    expect(currentSecret([bare, revokeKey(cy, now)], WS, policy([bare]), all, any)).toBeNull();
    const dropped = drop('a5', ada, now, sealed('a5'));
    expect(currentSecret([later, dropped], WS, policy([later, dropped]), all, any)?.record.subject).toBe(dropped.subject);
    // Another workspace's: not this one's.
    expect(currentSecret([signRecord({ kind: 'policy', workspace: 'other', subject: 'a6'.repeat(32), at: now, op: { t: 'revoke', group: 'workspace', who: PERSON, secret: sealed('a6') } }, ada)], WS, policy([]), all, any)).toBeNull();
  });

  // 1052: a sign-out is no entry of the log, and stands where the primary device noted its key.
  it('takes a sign-out’s where its key was noted, after everything until it is, and of two in one place the same on every device', () => {
    const [k1, k2] = ['e1'.repeat(32), 'e2'.repeat(32)];
    const one = revokeKey(cy, now, sealed('d1'), k1);
    const two = revokeKey(ada, now, sealed('d2'), k2);
    const greater = one.sig > two.sig ? 'd1' : 'd2';
    // Neither noted yet: the same one, in whichever order they came.
    expect(currentSecret([one, two, later], WS, policy([later]), all, any)?.sealed.hash).toBe(greater.repeat(32));
    expect(currentSecret([two, one, later], WS, policy([later]), all, any)?.sealed.hash).toBe(greater.repeat(32));
    // One noted before the removal: the removal's counts, placed after it; the other, not noted yet, after both.
    const noted = (order: MemberRecord[], at: [string, number][]) => Object.assign(order, { notedAt: new Map(at) });
    expect(currentSecret(noted([one, later], [[k1, 1]]), WS, policy([later]), all, any)?.sealed.hash).toBe('a2'.repeat(32));
    expect(currentSecret(noted([one, two, later], [[k1, 2]]), WS, policy([later]), all, any)?.sealed.hash).toBe('d2'.repeat(32));
    // Both noted, the first after the removal and the second after that: the second's, however the records came.
    expect(currentSecret(noted([two, one, later], [[k1, 3], [k2, 3]]), WS, policy([later]), all, any)?.sealed.hash).toBe(greater.repeat(32));
    expect(currentSecret(noted([two, one, later, ahead], [[k1, 3], [k2, 4]]), WS, policy([later, ahead]), all, any)?.sealed.hash).toBe('d2'.repeat(32));
    expect(currentSecret(noted([two, one, later, ahead], [[k1, 4], [k2, 3]]), WS, policy([later, ahead]), all, any)?.sealed.hash).toBe('d1'.repeat(32));
  });
});

// The audit of 20 December (0974, P-1): a member's device made a key's revocation carrying a secret of noise, or left a
// group with one, and it was the secret that counts: every join refused, the devices split between secrets.
describe('a secret counts only from a removal that counts (0974)', () => {
  type Key = ReturnType<typeof crypto.keyPair>;
  interface Person { id: string; key: Key; events: KeyEvent[] }
  interface Device { device: Key; signing: Key }
  const person = (): Person => {
    const key = crypto.keyPair();
    const icp = incept(key, crypto.keyPair());
    return { id: identityId(icp), key, events: [icp] };
  };
  const device = (): Device => ({ device: crypto.keyPair(), signing: crypto.keyPair() });
  const who = (p: Person, d: Device): MemberRecord[] => {
    const m = vouchMessage(hex(d.signing), p.id, 'X', false, 'cd'.repeat(32));
    return [
      ...p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e, at: now }, d.device)),
      signRecord({ kind: 'vouch', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), name: 'X', proof: sign(m, p.key, 'identity'), keyProof: sign(m, d.signing, 'device'), box: 'cd'.repeat(32), at: now }, d.device),
      signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), at: now }, d.device),
    ];
  };
  /** `p`'s identity's revocation of `key`, passed on by `by`, carrying `secret`. */
  const revocation = (p: Person, key: string, by: Device, secret: SealedSecret) =>
    signRecord({ kind: 'revoke-key', workspace: WS, subject: key, person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(key), p.key, 'identity'), policyHeads: [], secret, at: now + 1 }, by.device);
  const owner = person();
  const mal = person();
  const [desk, laptop, phone] = [device(), device(), device()];
  const base = [...who(owner, desk), ...who(mal, laptop), ...who(mal, phone)];
  const inside = new Set([desk, laptop, phone].map((d) => hex(d.device)));
  const counted = (rs: MemberRecord[]) => ({ counted: new Set(rs.map((r) => r.subject)), isAdmin: (id: string | null) => id === owner.id }) as unknown as Policy;
  const real = revoke('a2', ada, now, sealed('a2'));
  const current = (records: MemberRecord[], order: MemberRecord[]) => {
    const list = [...base, ...records];
    const policy = counted([real]);
    return currentSecret(order, WS, policy, inside, revocationCarries(list, whoOf(list, identitiesOf(list)), policy))?.sealed.hash;
  };

  it('a member’s revocation of a key that is no one’s, carrying noise, is not the secret', () => {
    const junk = revocation(mal, hex(crypto.keyPair()), laptop, sealed('d1'));
    expect(current([junk], [real, junk])).toBe('a2'.repeat(32));
  });

  it('nor someone’s revocation of another’s key, nor one passed on by the device revoked', () => {
    // Mal's identity "revokes" the owner's desk's key.
    const other = revocation(mal, hex(desk.signing), laptop, sealed('d2'));
    expect(current([other], [real, other])).toBe('a2'.repeat(32));
    const itself = revocation(mal, hex(phone.signing), phone, sealed('d3'));
    expect(current([itself], [real, itself])).toBe('a2'.repeat(32));
  });

  it('a person’s revocation of a device of their own, passed on by another of theirs or by an admin’s, is', () => {
    const own = revocation(mal, hex(phone.signing), laptop, sealed('c3'));
    expect(current([own], [real, own])).toBe('c3'.repeat(32));
    const byAdmin = revocation(mal, hex(phone.signing), desk, sealed('c4'));
    expect(current([byAdmin], [real, byAdmin])).toBe('c4'.repeat(32));
  });

  describe('once the device revoked is back with a new key, whose record takes the place of the one before (1029)', () => {
    /** The identity of `p` naming `xwing` for `key`, as each device's is on record (0755). */
    const named = (p: Person, key: Key, xwing: string, n = 1): MemberRecord => {
      const keyProof = sign(xwingKeyMessage(hex(key), xwing), key, 'device');
      return signRecord({ kind: 'xwing', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), xwing, n, keyProof, proof: sign(xwingStatementMessage(hex(key), p.id, xwing, n, keyProof), p.key, 'identity'), at: now }, key);
    };
    const [phoneX, laptopX, deskX] = ['1a', '2b', '3c'].map((x) => x.repeat(1216)) as [string, string, string];
    const again: Device = { device: phone.device, signing: crypto.keyPair() };
    // As the devices keep them: the phone's word for the key it signed with before is gone, the vouch for it kept.
    const kept = [...base.filter((r) => !(r.kind === 'signs' && r.subject === hex(phone.signing))), ...who(mal, again)];
    const xwings = [named(mal, phone.signing, phoneX), named(mal, again.signing, phoneX), named(mal, laptop.signing, laptopX), named(owner, desk.signing, deskX)];
    const read = (r: MemberRecord, records = [...kept, ...xwings]) => {
      const list = [...records, r];
      const policy = counted([real]);
      return currentSecret([real, r], WS, policy, inside, revocationCarries(list, whoOf(list, identitiesOf(list)), policy))?.sealed.hash;
    };

    it('its revocation carries the secret still, by another of the person’s devices or by an admin’s', () => {
      expect(read(revocation(mal, hex(phone.signing), laptop, sealed('c3')))).toBe('c3'.repeat(32));
      expect(read(revocation(mal, hex(phone.signing), desk, sealed('c4')))).toBe('c4'.repeat(32));
    });

    // The list in your settings leaves key records out (1088): a copy made from one alone read the secret of before.
    it('and read the same from what your settings’ list keeps of the workspace', () => {
      for (const [r, hash] of [[revocation(mal, hex(phone.signing), laptop, sealed('c3')), 'c3'], [revocation(mal, hex(phone.signing), desk, sealed('c4')), 'c4'], [revocation(mal, hex(phone.signing), again, sealed('d1')), 'a2']] as const) {
        const { records } = withoutKeyRecords({ id: WS, secret: 'b2'.repeat(32), forkedFrom: null, genesis: null, branch: 'main', records: [...kept, ...xwings, r] });
        expect(read(r, (records as MemberRecord[]).filter((x) => x !== r))).toBe(hash.repeat(32));
      }
      // Those of no sign-out that carries a secret are left out.
      const { records } = withoutKeyRecords({ id: WS, secret: 'b2'.repeat(32), forkedFrom: null, genesis: null, branch: 'main', records: [...kept, ...xwings] });
      expect((records as MemberRecord[]).some((x) => x.kind === 'xwing')).toBe(false);
    });

    it('never one passed on by the device itself, nor another’s, nor of a key no device is known by, nor by a device not in', () => {
      expect(read(revocation(mal, hex(phone.signing), again, sealed('d1')))).toBe('a2'.repeat(32));
      expect(read(revocation(owner, hex(phone.signing), desk, sealed('d2')))).toBe('a2'.repeat(32));
      expect(read(revocation(mal, hex(crypto.keyPair()), laptop, sealed('d3')))).toBe('a2'.repeat(32));
      expect(read(revocation(mal, hex(phone.signing), device(), sealed('d4')))).toBe('a2'.repeat(32));
    });

    it('none where the X-Wing keys do not tell the two computers apart: as before 1029', () => {
      const own = revocation(mal, hex(phone.signing), laptop, sealed('e1'));
      expect(read(own, kept)).toBe('a2'.repeat(32));
      expect(read(own, [...kept, named(mal, phone.signing, phoneX)])).toBe('a2'.repeat(32));
      expect(read(own, [...kept, named(mal, laptop.signing, laptopX)])).toBe('a2'.repeat(32));
      // Named by an identity key that is not the person's.
      expect(read(own, [...kept, named(mal, laptop.signing, laptopX), named({ ...mal, key: crypto.keyPair() }, phone.signing, phoneX)])).toBe('a2'.repeat(32));
    });
  });

  it('a removal from a group other than the workspace (anyone may leave one) carries none', () => {
    const left = signRecord({ kind: 'policy', workspace: WS, subject: 'a7'.repeat(32), at: now, op: { t: 'revoke', group: 'editors', who: PERSON, secret: sealed('e1') } }, cy);
    expect(currentSecret([real, left], WS, policy([real, left]), all, any)?.sealed.hash).toBe('a2'.repeat(32));
  });
});
