// The policy's records in the one order (0504, 0903: policyOrder.ts, recordOrder) where no checkpoint counts yet: who is
// who first, the operations parents first, each revocation after what its maker had seen, a recovery's changes after
// its own revocations' heads; as a workspace from before was moved into its base, and as the tail is read today.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkpointMessage, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, move, rotate, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { handoverOp } from './policyOf.js';
import { recordOrder } from '../src/peers/policyOrder.js';
import { movingOrder, policyOf, stateSaid } from './policyOrderOf.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import { recordKey } from '../src/peers/records.js';
import { logKey } from '../src/peers/log.js';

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

/** A device: its own key, the key it signs with, and the log in the base its `signs` named (0504: read still, said no more). */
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

/** Ada's workspace: its genesis by her laptop, then each operation on the one before: `ops[1]` the first. */
function history(...made: [PolicyOp, Device][]) {
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop.signing);
  const ops = [genesis];
  for (const [op, d] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], d.signing));
  return { ops, records: ops.map((e, i) => record(e, (i < 1 ? laptop : made[i - 1]![1]).device)) };
}

describe('the records in one order, with no checkpoint yet (0504, 0903)', () => {
  const revoke = (d: Device, p: Person, policyHeads?: string[]) =>
    signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(d.signing)), p.key, 'identity'), ...(policyHeads ? { policyHeads } : {}) }, laptop.device);
  const member = (id: string): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: id, role: 'member' });
  const carol = person();

  it('keeps what a revoked key signed before its revoker had seen it, and nothing after', () => {
    const h = history([member(bo.id), phone], [member(carol.id), phone]);
    const held = [...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), ...h.records, revoke(phone, ada, [h.ops[1]!.id])];
    const p = policyOf(movingOrder(held, WS), WS);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(carol.id)).toBe(false);
  });

  // One of before 0.30 (none is made so now): it had a rank of its own, last, so it cut nothing; it now goes as any
  // revocation does, first of what is free, and what its key did after it counts for nothing (the careful one, 1013).
  it('a revocation that says nothing of what it had seen goes first, as one that had seen nothing', () => {
    const h = history([member(bo.id), phone], [member(carol.id), phone]);
    const held = [...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), revoke(phone, ada), ...h.records];
    const order = movingOrder(held, WS);
    expect(order.findIndex((r) => r.kind === 'revoke-key')).toBeLessThan(order.findIndex((r) => r.kind === 'policy' && r.subject === h.ops[1]!.id));
    expect(policyOf(order, WS).groups.get(WORKSPACE)!.has(carol.id)).toBe(false);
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
      const genesis = makeOp(WS, { t: 'genesis', state: firstState(her.id) }, [], laptop.signing);
      const ops = [genesis];
      for (const [op, d] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], d.signing));
      return { ops, records: ops.map((e) => record(e, laptop.device)) };
    };

    it('keeps what they did: the recovery, said of nothing, comes after it', () => {
      const h = founded([[member(bo.id), laptop]]);
      // As a copy takes them: her new device's records, the recovery among them, before the workspace's operations.
      const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), atRecovery(fresh), signs(fresh), vouch(fresh, after, 'Ada'), ...h.records];
      const order = movingOrder(held, WS);
      // As late as what rests on it lets it: before her new device's claim alone.
      expect(order.slice(-2)).toEqual([held[3], held[5]]);
      expect(policyOf(order, WS).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    });

    // Her revocation of them, made by the identity's key the recovery brought in, comes after the recovery, which
    // goes as late as what rests on it lets it: what the old device did beside it stands (till 0.37 it was kept behind
    // the revocation: gone, 1013), and is undone by a new entry where it should not.
    it('leaves what they did beside her own revocation of them, which comes with the recovery', () => {
      const h = founded([[member(bo.id), laptop], [member(carol.id), laptop]]);
      const revoked = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(laptop.signing), person: her.id, personKey: hex(recovery), proof: sign(revokeKeyMessage(hex(laptop.signing)), recovery, 'identity'), policyHeads: [h.ops[1]!.id] }, fresh.device);
      const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), atRecovery(fresh), signs(fresh), vouch(fresh, after, 'Ada'), revoked, ...h.records];
      const p = policyOf(movingOrder(held, WS), WS);
      expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
      expect(p.groups.get(WORKSPACE)!.has(carol.id)).toBe(true);
    });

    // 0801: a thief holding her identity's key moves it, leaving her laptop out; her recovery takes it back, keeping the
    // laptop. The laptop was never left behind (kel.ts, vouchCounts), and she never revokes it: the thief's move and the
    // recovery go last only for a key the recovery itself leaves behind, not for good (0.35.2).
    describe('a thief’s move undone by a recovery keeping her laptop', () => {
      const stolen = crypto.keyPair();
      const thiefs = device();
      const by = (e: KeyEvent, d: Device) => signRecord({ kind: 'key-event', workspace: WS, subject: her.id, event: e }, d.device);
      const moved = async (keep: string[]) => {
        const mov = await move([icp], edSigner(firstKey), edSigner(stolen), keep);
        const back = rotate([icp, mov], recovery, crypto.keyPair(), [hex(laptop.signing)]);
        return { mov: by(mov, thiefs), back: by(back, fresh), asThief: { ...her, key: stolen, events: [icp, mov] }, asNow: { ...her, key: recovery, events: [icp, mov, back] } };
      };

      it('leaves nothing behind where the thief stated no device: her laptop’s work stands', async () => {
        const h = founded([[member(bo.id), laptop]]);
        const t = await moved([]);
        const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), t.mov, t.back, ...h.records];
        const order = movingOrder(held, WS);
        expect(order.indexOf(t.mov)).toBeLessThan(order.indexOf(t.back));
        expect(policyOf(order, WS).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
      });

      it('places the recovery and her revocation of the thief’s device after what that device did, which stands until undone', async () => {
        const h = founded([[member(bo.id), thiefs], [member(carol.id), thiefs]]);
        const t = await moved([]);
        const revoked = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(thiefs.signing), person: her.id, personKey: hex(recovery), proof: sign(revokeKeyMessage(hex(thiefs.signing)), recovery, 'identity'), policyHeads: [h.ops[1]!.id] }, laptop.device);
        const held = [...events(her, laptop.device), signs(laptop), vouch(laptop, her, 'Ada'), t.mov, signs(thiefs), vouch(thiefs, t.asThief, 'Ada'), t.back, revoked, ...h.records];
        const order = movingOrder(held, WS);
        const at = (r: MemberRecord) => order.findIndex((x) => recordKey(x) === recordKey(r));
        // The thief's device's work rests on the move that made its claim; the recovery, and her revocation with it,
        // come after it all (1013: a revocation keeps nothing back; what the device let in is taken out by a new entry).
        expect(at(t.mov)).toBeLessThan(at(h.records[1]!));
        expect(at(h.records[2]!)).toBeLessThan(at(t.back));
        expect(at(t.back)).toBeLessThan(at(revoked));
        const p = policyOf(order, WS);
        expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
        expect(p.groups.get(WORKSPACE)!.has(carol.id)).toBe(true);
      });
    });
  });

  it('a revocation naming an operation not held yet waits for nothing, and comes after that operation where it is here first', () => {
    // Ada's phone let Bo in; her laptop saw it and revoked the phone. This device has the revocation, not Bo's grant.
    // Till 0.37 the revocation waited for the grant (0.34.2), and for good where the grant never came, the log never
    // settling (16 of the 28 logs on the owner's Mac, the review of 23 December). It waits no more: settled before the
    // grant comes, it cuts the grant, which is made again (1013, the careful one); the grant here first, it stands.
    const h = history([member(bo.id), phone]);
    const r = revoke(phone, ada, [h.ops[1]!.id]);
    const before = recordOrder([...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), h.records[0]!, r], WS, h.ops[0]!.id);
    // Each entry after what it rests on: Ada's identity, her laptop's claim, the genesis it signed; her phone's claim
    // where its key falls; the revocation with them, waiting for nothing.
    const kinds = before.tail.map((x) => x.kind);
    expect([...kinds].sort()).toEqual(['key-event', 'policy', 'revoke-key', 'vouch', 'vouch']);
    expect(before.tail.findIndex((x) => x.kind === 'vouch' && x.subject === hex(laptop.signing))).toBeLessThan(kinds.indexOf('policy'));
    expect(before.settles).toBe(5);
    expect(before.tailWaitsFor).toBeNull();
    expect(nextCheckpoint(before)!.placed).toEqual(before.tail.map(logKey));
    const after = recordOrder([...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), h.records[0]!, r, h.records[1]!], WS, h.ops[0]!.id);
    expect(after.tail.slice(-2).map(recordKey)).toEqual([h.records[1]!, r].map(recordKey));
    expect(after.settles).toBe(6);
    expect(policyOf(after.order, WS).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
  });

  it('reads the chain by the order’s own judge: a revoked device’s handover placed after its revocation hands nothing over (0.34.2)', () => {
    // Ada's phone, revoked (the revocation passed on by Bo's device, so its place alone cuts), then hands the
    // workspace to Bo. The chain's judge of its own counted that, the order's does not: the chain read Bo as the owner
    // while the order, and the device writing the checkpoints, read Ada.
    const boDevice = device();
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop.signing);
    const toBo = makeOp(WS, member(bo.id), [genesis.id], laptop.signing);
    const handover = makeOp(WS, handoverOp(WS, genesis.id, ada.key, hex(phone.signing), bo.id), [toBo.id], phone.signing);
    const revoked = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(phone.signing), person: ada.id, personKey: hex(ada.key), proof: sign(revokeKeyMessage(hex(phone.signing)), ada.key, 'identity'), policyHeads: [toBo.id] }, boDevice.device);
    const ops = [record(genesis, laptop.device), record(toBo, laptop.device), revoked, record(handover, phone.device)];
    const who = [...of(laptop, ada, 'Ada'), ...of(phone, ada, 'Ada'), ...of(boDevice, bo, 'Bo')];
    const placed = [...new Set([...who.filter((x) => x.kind !== 'signs'), ...ops].map(logKey))];
    const state = stateSaid([...who, ...ops], WS, genesis.id, null, placed);
    const id = checkpointId(null, placed, state);
    const c1 = signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed, state, signer: hex(laptop.signing), proof: sign(checkpointMessage(WS, id), laptop.signing, 'device') }, laptop.device);
    const read = recordOrder([...who, ...ops, c1], WS, genesis.id);
    expect(read.chain.map((c) => c.id)).toEqual([c1.subject]);
    expect(read.owner).toBe(ada.id);
    expect(policyOf(read.order, WS).owner).toBe(ada.id);
  });

  it('puts each record in once, each after what it rests on, operations parents first', () => {
    const h = history([member(bo.id), laptop], [member(carol.id), laptop]);
    const held: MemberRecord[] = [...h.records].reverse().concat(of(laptop, ada, 'Ada'));
    const order = movingOrder(held, WS);
    expect(order.length).toBe(held.length);
    expect(order.slice(0, 3).map((r) => r.kind)).toEqual(['signs', 'key-event', 'vouch']);
    expect(order.slice(3).map((r) => r.subject)).toEqual(h.ops.map((e) => e.id));
  });
});
