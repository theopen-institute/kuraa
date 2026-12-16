// The policy in the workspace's base (0504, step 3): who writes and who settles as the order says, and a workspace from
// before moved into it as what counted.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { firstBase, membersOf, movingOrder, policyOf, recordsIn } from '../src/peers/policyOrder.js';
import { startAfter } from './policyOf.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[] }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
const log = () => crypto.keyPair().publicKey.toString('hex');

function person(): Person {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}

/** A device: its own key, the key it signs with, its log in the base. */
interface Device { device: Key; signing: Key; writer: string }
const device = (): Device => ({ device: crypto.keyPair(), signing: crypto.keyPair(), writer: log() });

const events = (p: Person, by: Key) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, by));
const signs = (d: Device, writer: string | undefined = d.writer) =>
  signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), ...(writer ? { writer } : {}) }, d.device);
function vouch(d: Device, p: Person, name: string) {
  const m = vouchMessage(hex(d.signing), p.id, name, false, BOX);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key, 'identity'), keyProof: sign(m, d.signing, 'device'), box: BOX }, d.device);
}
/** A device's box key, which its person's statement names (0702): a statement, which alone makes a key a device. */
const BOX = 'cd'.repeat(32);
const record = (e: PolicyEntry, by: Key) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, by);
/** A device of a person's, in the records: its person's log, the key it signs with, that key vouched for. */
const of = (d: Device, p: Person, name: string, writer?: string) => [...events(p, d.device), signs(d, writer), vouch(d, p, name)];

const ada = person();
const bo = person();
const laptop = device();
const phone = device();
const desk = device();
const boLaptop = device();

/** Ada's workspace: its genesis and its start (0712) by her laptop, then each operation on the one before: `ops[2]` the first. */
function history(...made: [PolicyOp, Device][]) {
  const genesis = makeOp(WS, { t: 'genesis', admins: [ada.id], legacy: false }, [], laptop.signing);
  const ops = [genesis, startAfter(WS, genesis, laptop.signing)];
  for (const [op, d] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], d.signing));
  return { ops, records: ops.map((e, i) => record(e, (i < 2 ? laptop : made[i - 2]![1]).device)) };
}

describe('who writes to the base and who settles (0504)', () => {
  it('a laptop and a phone: both write, the one that came first settles', () => {
    const h = history();
    const m = membersOf([...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), ...h.records], WS);
    expect(m.writers).toEqual([laptop.writer, phone.writer]);
    expect(m.indexers).toEqual([laptop.writer]);
  });

  it('three of the owner’s devices settle; someone else’s writes only; one naming no log, neither', () => {
    const h = history([{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop]);
    const m = membersOf([...of(laptop, ada, 'Ada'), ...of(boLaptop, bo, 'Bo'), ...of(phone, ada, 'Ada'), ...of(desk, ada, 'Ada'), ...h.records], WS);
    expect(m.indexers).toEqual([laptop.writer, phone.writer, desk.writer]);
    expect(m.writers).toContain(boLaptop.writer);
    const none = membersOf([...of(laptop, ada, 'Ada'), ...of(boLaptop, bo, 'Bo', ''), ...h.records], WS);
    expect(none.writers).toEqual([laptop.writer]);
  });

  it('no one in until the order says so', () => {
    const h = history();
    // Bo's device, its records in the base, Bo never let in: no writer.
    expect(membersOf([...of(laptop, ada, 'Ada'), ...of(boLaptop, bo, 'Bo'), ...h.records], WS).writers).toEqual([laptop.writer]);
    // Before the genesis: no policy, so every device with a person is in (as with no policy: 0038), the laptop settling.
    expect(membersOf([...of(laptop, ada, 'Ada')], WS).indexers).toEqual([]);
  });
});

describe('a workspace from before, moved into its base (0504)', () => {
  const revoke = (d: Device, p: Person, policyHeads?: string[]) =>
    signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(d.signing)), p.key, 'identity'), ...(policyHeads ? { policyHeads } : {}) }, laptop.device);
  const member = (id: string): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: id, role: 'member' });
  const carol = person();

  it('keeps what a revoked key signed before its revoker had seen it, and nothing after', () => {
    const h = history([member(bo.id), phone], [member(carol.id), phone]);
    const held = [...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), ...h.records, revoke(phone, ada, [h.ops[2]!.id])];
    const p = policyOf(movingOrder(held, WS), WS);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(carol.id)).toBe(false);
  });

  it('a revocation that said nothing of the policy cuts nothing, as before', () => {
    const h = history([member(bo.id), phone], [member(carol.id), phone]);
    const held = [...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), revoke(phone, ada), ...h.records];
    const order = movingOrder(held, WS);
    expect(order[order.length - 1]!.kind).toBe('revoke-key');
    expect(policyOf(order, WS).groups.get(WORKSPACE)!.has(carol.id)).toBe(true);
  });

  // 0806: a device recovering Ada's identity, with none of hers kept, copying her workspace (no base's order yet).
  describe('an identity recovered, its old devices left behind', () => {
    const recovery = crypto.keyPair();
    const firstKey = crypto.keyPair();
    const icp = incept(firstKey, recovery);
    const her: Person = { id: identityId(icp), key: firstKey, events: [icp] };
    const fresh = device();
    const rot = rotate([icp], recovery, crypto.keyPair(), []);
    const after: Person = { ...her, key: recovery, events: [icp, rot] };
    const atRecovery = (by: Device) => signRecord({ kind: 'key-event', workspace: WS, subject: her.id, event: rot }, by.device);
    const founded = (made: [PolicyOp, Device][]) => {
      const genesis = makeOp(WS, { t: 'genesis', admins: [her.id], legacy: false }, [], laptop.signing);
      const ops = [genesis, startAfter(WS, genesis, laptop.signing)];
      for (const [op, d] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], d.signing));
      return { ops, records: ops.map((e) => record(e, laptop.device)) };
    };

    it('keeps what they did: the recovery, said of nothing, goes last', () => {
      const h = founded([[member(bo.id), laptop]]);
      // As a copy takes them: her new device's records, the recovery among them, before the workspace's operations.
      const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), atRecovery(fresh), signs(fresh), vouch(fresh, after, 'Ada'), ...h.records];
      const order = movingOrder(held, WS);
      expect(order[order.length - 1]).toBe(held[3]);
      expect(policyOf(order, WS).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    });

    it('cuts what they did after her own revocation of them had seen, as any revoked key', () => {
      const h = founded([[member(bo.id), laptop], [member(carol.id), laptop]]);
      const revoked = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(laptop.signing), person: her.id, personKey: hex(recovery), proof: sign(revokeKeyMessage(hex(laptop.signing)), recovery, 'identity'), policyHeads: [h.ops[2]!.id] }, fresh.device);
      const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), atRecovery(fresh), signs(fresh), vouch(fresh, after, 'Ada'), revoked, ...h.records];
      const p = policyOf(movingOrder(held, WS), WS);
      expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
      expect(p.groups.get(WORKSPACE)!.has(carol.id)).toBe(false);
    });
  });

  it('puts each record in once, who is who first, operations parents first', () => {
    const h = history([member(bo.id), laptop], [member(carol.id), laptop]);
    const held: MemberRecord[] = [...h.records].reverse().concat(of(laptop, ada, 'Ada'));
    const order = movingOrder(held, WS);
    expect(order.length).toBe(held.length);
    expect(order.slice(0, 3).map((r) => r.kind)).toEqual(['key-event', 'signs', 'vouch']);
    expect(order.slice(3).map((r) => r.subject)).toEqual(h.ops.map((e) => e.id));
  });
});

// 0747: a device that settled appended its own `signs` again each time its base opened (0751); the order read carries
// each record once, in the place it first came.
describe('the order as read (recordsIn)', () => {
  it('carries each record once, where it first came', () => {
    const key = crypto.keyPair();
    const a = signRecord({ kind: 'rekey', workspace: WS, subject: 'aa'.repeat(32) }, key);
    const b = signRecord({ kind: 'rekey', workspace: WS, subject: 'bb'.repeat(32) }, key);
    const order = [a, b, a, a, b].map((entry) => ({ entry: entry as unknown as Record<string, unknown>, writer: 'w' }));
    expect(recordsIn(order, WS).map((r) => r.subject)).toEqual([a.subject, b.subject]);
  });
});

describe('the base begun again, of two from one (firstBase)', () => {
  it('takes the least key, whatever the clocks said', () => {
    const key = crypto.keyPair();
    const base = (subject: string, at: number) => ({ ...signRecord({ kind: 'base', workspace: WS, subject, previous: 'cc'.repeat(32) }, key), at });
    const earlier = base('bb'.repeat(32), 1_000);
    const later = base('aa'.repeat(32), 2_000);
    expect(firstBase([earlier, later])?.subject).toBe(later.subject);
    expect(firstBase([later, earlier])?.subject).toBe(later.subject);
    expect(firstBase([])).toBeUndefined();
  });
});
