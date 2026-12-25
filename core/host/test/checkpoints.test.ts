// The policy's order settled by checkpoints in the records (0903: checkpoints.ts, policyOrder.ts recordOrder). What is
// promised: every device reads one order from the same records, however they came; a checkpoint closes backdating (a
// removed admin's operation naming old parents, its ID ground lower than the removal's, lands after it); a fork between
// the owner's devices is read one way, the loser's records placed again; a handover passes the pen; a device of the
// owner's that is revoked cannot build a chain of its own, nor write on past its revocation; a checkpoint placing what
// is placed already, or nothing, counts for nothing; one naming a record not held waits; the key revocations and the
// secrets' marks are placed as they came to the owner's device, after the operations.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import crypto from 'hypercore-crypto';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { NO_STATE, checkpointId, checkpointsOf, readChain, nextCheckpoint, type Checkpoint } from '../src/peers/checkpoints.js';
import { recordOrder } from '../src/peers/policyOrder.js';
import { checkpointMessage, policyEntry, recordKey, sign, signRecord, signsMessage, type MemberRecord } from '../src/peers/records.js';
import { appointsAfter, handoverOp, joinOp } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
/** A device: its own key and the key it signs operations with. */
interface Device { device: Key; signing: Key }

/** A workspace with its genesis by the owner's first device, and people with devices of their own. */
function history() {
  const persons = new Map<string, string>();
  const entries: PolicyEntry[] = [];
  /** Every record: the devices' `signs`, the operations, and what else is made (revocations, marks, checkpoints). */
  const records: MemberRecord[] = [];
  let pin: string | null = null;
  const personOf = (k: string) => persons.get(k) ?? null;
  // Each person's identity's own key: what a handover is signed with (0979).
  const identities = new Map<string, Key>();
  const identityKey = (who: string, k: string) => { const i = identities.get(who); return !!i && hex(i) === k; };
  const ctx = () => ({ workspace: WS, pin, personOf, identityKey });
  let clock = 1000;
  const at = () => ++clock;
  const add = (op: PolicyOp, d: Device, parents?: string[]) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : (parents ?? (entries.length ? [entries[entries.length - 1]!.id] : [])), d.signing);
    entries.push(e);
    records.push(signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, at: at() }, d.device));
    return e;
  };
  const person = () => {
    const id = crypto.keyPair().publicKey.toString('hex');
    const identity = crypto.keyPair();
    identities.set(id, identity);
    const device = (): Device => {
      const d = { device: crypto.keyPair(), signing: crypto.keyPair() };
      persons.set(hex(d.signing), id);
      records.push(signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), at: at() }, d.device));
      return d;
    };
    return { id, identity, key: device(), device };
  };
  const O = person();
  const genesis = add({ t: 'genesis', state: firstState(O.id) }, O.key);
  pin = genesis.id;
  /** A checkpoint record by `d`, saying `previous` and `placed`; kept among the records unless `keep` is false. */
  const checkpoint = (previous: string | null, placed: string[], d: Device, keep = true, appoints: { n: number; key: string } | null | undefined = appointsAfter(records, previous, hex(d.signing))) => {
    // The state it says is asked of no one here (the judges of this file's histories have no `agrees`).
    appoints ??= undefined;
    const id = checkpointId(previous, placed, NO_STATE, appoints);
    const r = signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed, state: NO_STATE, ...(previous ? { previous } : {}), ...(appoints ? { n: appoints.n } : {}), signer: hex(d.signing), proof: sign(checkpointMessage(WS, id), d.signing, 'device'), at: at() }, d.device);
    if (keep) records.push(r);
    return r;
  };
  // The chain judged as the order is, by who is who as the test says it (no identities on record here).
  const byKeys = (keys: readonly string[]) => keys.map((k) => records.find((r) => recordKey(r) === k)).filter((r): r is MemberRecord => !!r);
  const revokedIn = (keys: readonly string[], k: string) => byKeys(keys).some((r) => r.kind === 'revoke-key' && r.subject === k && personOf(k) === r.person);
  const chainJudge = { policy: (keys: readonly string[]) => judge(byKeys(keys)), is: (keys: readonly string[], k: string, p: string) => personOf(k) === p && !revokedIn(keys, k), };
  const read = (list: MemberRecord[] = records) => recordOrder(list, WS, pin, undefined, chainJudge);
  /** The next checkpoint as the order reads it, written by `d`. */
  const next = (d: Device) => {
    const at = read();
    const said = nextCheckpoint(at);
    return said ? checkpoint(said.previous, said.placed, d, true, at.writer === hex(d.signing) && !at.open ? null : { n: at.appointed + (at.writer === hex(d.signing) ? 0 : 1), key: hex(d.signing) }) : null;
  };
  const judge = (order: MemberRecord[]) => evaluateInOrder(order.filter((r) => r.kind === 'policy').map(policyEntry), ctx());
  /** A revocation of a device's signing key by its person's identity (the proof not looked at here), passed on by `d`. */
  const revokeKey = (key: string, d: Device) => {
    const r = signRecord({ kind: 'revoke-key', workspace: WS, subject: key, person: personOf(key)!, personKey: 'ab'.repeat(32), proof: 'cd'.repeat(32), heads: [], policyHeads: entries.length ? [entries[entries.length - 1]!.id] : [], at: at() }, d.device);
    records.push(r);
    return r;
  };
  /** Someone let in by a link of `granter`'s (admitted by their device, then their join): the admit and the join. */
  const letIn = (granter: Device, who: { key: Device }, parents?: string[]) => {
    const j = joinOp(WS, genesis.id, { signer: hex(who.key.signing), granter: granter.signing, link: crypto.randomBytes(8).toString('hex'), role: 'member', once: false, issuer: hex(granter.signing) });
    const admit = add({ t: 'admit', link: j.link, key: hex(who.key.signing) }, granter, parents);
    const joined = add(j, who.key, [admit.id]);
    return { admit, joined };
  };
  const keyOf = (e: PolicyEntry) => `p:${e.id}`;
  const keysOf = (x: { admit: PolicyEntry; joined: PolicyEntry }) => [keyOf(x.admit), keyOf(x.joined)];
  const ids = (c: Checkpoint[]) => c.map((x) => x.id);
  /** A handover by its giver's identity's own act (0979), for the operation the device `d` of theirs makes. */
  const handover = (by: { identity: Key }, d: Device, to: { id: string }) => handoverOp(WS, genesis.id, by.identity, hex(d.signing), to.id);
  return { entries, records, add, person, O, genesis, read, judge, chainJudge, ctx, letIn, checkpoint, next, revokeKey, keyOf, keysOf, ids, handover };
}
const opsOf = (list: MemberRecord[]) => list.filter((r) => r.kind === 'policy').map((r) => r.subject);
const subject = (r: MemberRecord) => r.subject;

describe('the policy settled by checkpoints (0903)', () => {
  it('reads one order on every device from the same records, however they came, and a prefix of it holding less', () => {
    const h = history();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, h.O.key);
    const c1 = h.next(h.O.key)!;
    const cy = h.person();
    h.letIn(h.O.key, cy);
    const c2 = h.next(h.O.key)!;
    expect(c2.previous).toBe(c1.subject);
    const reference = h.read();
    expect(h.judge(reference.order).role(cy.id)).toBe('member');
    expect(reference.tail).toEqual([]);
    expect(reference.waitingFor).toBeNull();
    expect(reference.placed.map(subject)).toEqual(h.entries.map((e) => e.id));
    expect(h.ids(reference.chain)).toEqual([c1.subject, c2.subject]);
    // (Who is who comes first, as it came: the records that are placed, and what is not placed yet, in one order.)
    const settledPart = (r: MemberRecord) => r.kind !== 'signs';
    fc.assert(fc.property(fc.shuffledSubarray(h.records, { minLength: h.records.length }), (list) => {
      const got = h.read(list);
      expect(got.order.filter(settledPart).map(recordKey)).toEqual(reference.order.filter(settledPart).map(recordKey));
      expect(h.ids(got.chain)).toEqual([c1.subject, c2.subject]);
    }));
    // Holding less: what is settled is a prefix of the whole, never another order (nothing flaps as records come).
    fc.assert(fc.property(fc.shuffledSubarray(h.records), (list) => {
      const got = h.read([...list, c1, c2]);
      expect(reference.placed.slice(0, got.placed.length).map(recordKey)).toEqual(got.placed.map(recordKey));
    }));
  });

  it('closes backdating: a removed admin’s operation ground below the removal’s ID lands after it, and counts for nothing', () => {
    const h = history();
    const bo = h.person();
    const cy = h.person();
    h.letIn(h.O.key, bo);
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, h.O.key);
    const cyIn = h.letIn(h.O.key, cy).joined;
    const out = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, h.O.key);
    expect(h.judge(h.read().order).role(bo.id)).toBeNull();
    expect(h.judge(h.read().order).role(cy.id)).toBe('member');
    h.next(h.O.key);
    // Bo, out, writes as if not: an operation naming the parent the removal names, its ID ground until it is the lower.
    let forged: PolicyEntry | null = null;
    for (let k = 0; k < 400 && !forged; k++) {
      const e = makeOp(WS, { t: 'grant', group: `team${k}`, who: cy.id, role: 'member' }, [cyIn.id], bo.key.signing);
      if (e.id < out.id) forged = e;
    }
    expect(forged).not.toBeNull();
    const forgedRecord = signRecord({ kind: 'policy', workspace: WS, subject: forged!.id, op: forged!.op, parents: forged!.parents, signer: forged!.signer, proof: forged!.proof }, bo.key.device);
    // By the fallback order alone, it falls before the removal, and counts.
    const alone = evaluateInOrder(linearOrder([...h.entries, forged!]), h.ctx());
    expect(alone.role(cy.id, (forged!.op as { group: string }).group)).toBe('member');
    // Under the checkpoint, it falls after, and Bo was out by then.
    const read = h.read([...h.records, forgedRecord]);
    expect(opsOf(read.order).indexOf(forged!.id)).toBeGreaterThan(opsOf(read.order).indexOf(out.id));
    expect(h.judge(read.order).role(cy.id, (forged!.op as { group: string }).group)).toBeNull();
  });

  it('reads a fork one way: the writer’s branch; a second writer appointed while the first stands is not read, and its operations are placed by the first', () => {
    const h = history();
    const phone = h.O.device();
    const bo = h.person();
    const cy = h.person();
    const c0 = h.next(h.O.key)!;
    // Each of the owner's devices lets one person in, apart from the other, and writes a checkpoint from c0: the
    // laptop as the writer it is, the phone appointing itself (a changed app: ours does not, while the laptop stands).
    const boIn = h.letIn(h.O.key, bo, [h.genesis.id]);
    const cyIn = h.letIn(phone, cy, [h.genesis.id]);
    const a = h.checkpoint(c0.subject, h.keysOf(boIn), h.O.key);
    const b = h.checkpoint(c0.subject, h.keysOf(cyIn), phone);
    expect(a.n).toBeUndefined();
    expect(b.n).toBe(2);
    const read = h.read();
    expect(h.ids(read.chain)).toEqual([c0.subject, a.subject]);
    // What the phone placed is in the tail, and judged there: both people are in.
    expect(read.tail.map(recordKey)).toEqual(h.keysOf(cyIn));
    expect(h.judge(read.order).role(bo.id)).toBe('member');
    expect(h.judge(read.order).role(cy.id)).toBe('member');
    // The writer places them; the phone's branch, however long, is never read while the laptop's key is the owner's.
    const c2 = h.next(h.O.key)!;
    expect(c2.previous).toBe(a.subject);
    expect(c2.placed).toEqual(h.keysOf(cyIn));
    const more = h.checkpoint(b.subject, h.keysOf(boIn), phone, true, null);
    h.checkpoint(more.subject, [h.keyOf(h.genesis)], phone, true, null);
    expect(h.ids(h.read().chain)).toEqual([c0.subject, a.subject, c2.subject]);
    expect(h.read().tail).toEqual([]);
  });

  it('passes the pen at a handover, and a stale device of the old owner cannot take it back', () => {
    const h = history();
    const bo = h.person();
    const oldPhone = h.O.device();
    h.letIn(h.O.key, bo);
    const c1 = h.next(h.O.key)!;
    const handover = h.add(h.handover(h.O, h.O.key, bo), h.O.key);
    // The old owner's device places the handover: its last.
    const c2 = h.next(h.O.key)!;
    expect(c2.placed).toEqual([h.keyOf(handover)]);
    expect(h.judge(h.read().order).owner).toBe(bo.id);
    const cy = h.person();
    const cyIn = h.letIn(bo.key, cy);
    const placed = h.keysOf(cyIn);
    // After it, only Bo's devices write: the old owner's checkpoint from c2 is not read.
    h.checkpoint(c2.subject, placed, h.O.key);
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
    const byNew = h.checkpoint(c2.subject, placed, bo.key);
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject, byNew.subject]);
    // A device of the old owner's that never saw the handover forks from c1: one checkpoint against two, it loses.
    h.checkpoint(c1.subject, placed, oldPhone);
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject, byNew.subject]);
    expect(h.judge(h.read().order).owner).toBe(bo.id);
  });

  it('a device of the owner’s revoked writes no more once its revocation is placed; a chain of its own from before, appointing itself, is not read (1013)', () => {
    const h = history();
    const phone = h.O.device();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    const c1 = h.next(h.O.key)!;
    // The phone, stolen: the owner revokes its key on her laptop, and the laptop places the revocation.
    const cut = h.revokeKey(hex(phone.signing), h.O.key);
    const c2 = h.next(h.O.key)!;
    expect(c2.placed).toEqual([recordKey(cut)]);
    const cy = h.person();
    const cyIn = h.letIn(h.O.key, cy);
    // The phone, from c2 on: not read; the laptop's, read.
    h.checkpoint(c2.subject, h.keysOf(cyIn), phone);
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
    expect(h.read().tail.map(recordKey)).toEqual(h.keysOf(cyIn));
    const c3 = h.next(h.O.key)!;
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject, c3.subject]);
    // From before its revocation, the phone builds a longer chain of its own, placing what it likes.
    const dee = h.person();
    const deeIn = h.letIn(phone, dee, [h.genesis.id]);
    const p1 = h.checkpoint(c1.subject, [h.keyOf(deeIn.admit)], phone);
    const p2 = h.checkpoint(p1.subject, [h.keyOf(deeIn.joined)], phone);
    const p3 = h.checkpoint(p2.subject, h.keysOf(cyIn), phone);
    const held = new Map(h.records.filter((r) => r.kind === 'policy' || r.kind === 'revoke-key').map((r) => [recordKey(r), r]));
    // It appointed itself while the laptop's term stood: no writer, and its branch is not read.
    expect(readChain(held, checkpointsOf(h.records, WS), h.chainJudge).chain.map((c) => c.id)).toEqual([c1.subject, c2.subject, c3.subject]);
    // Had it not appointed itself, it would be no writer's, and count for nothing.
    const plain = h.checkpoint(c1.subject, [h.keyOf(deeIn.admit)], phone, false, null);
    expect(readChain(held, checkpointsOf([...h.records.filter((r) => ![p1, p2, p3].includes(r)), plain], WS), h.chainJudge).chain.map((c) => c.id)).toEqual([c1.subject, c2.subject, c3.subject]);
  });

  describe('one writer at a time (1013)', () => {
    it('only the writer’s key writes on; another device of the owner’s becomes the writer only once the first is signed out', () => {
      const h = history();
      const phone = h.O.device();
      const [bo, cy, dee] = [h.person(), h.person(), h.person()];
      h.letIn(h.O.key, bo);
      const c1 = h.next(h.O.key)!;
      expect(h.read().writer).toBe(hex(h.O.key.signing));
      expect(h.read().appointed).toBe(1);
      const cyIn = h.letIn(h.O.key, cy);
      // The phone, saying nothing of the writer: no checkpoint. Nor saying it is the second while the laptop stands,
      // nor with a number that is not the next, nor the writer appointing itself again.
      h.checkpoint(c1.subject, h.keysOf(cyIn), phone, true, null);
      h.checkpoint(c1.subject, h.keysOf(cyIn), phone, true, { n: 2, key: hex(phone.signing) });
      h.checkpoint(c1.subject, [], phone, true, { n: 2, key: hex(phone.signing) });
      h.checkpoint(c1.subject, h.keysOf(cyIn), h.O.key, true, { n: 2, key: hex(h.O.key.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject]);
      // The laptop signed out (lost), its revocation placed by the checkpoint that appoints: the phone is the writer.
      const cut = h.revokeKey(hex(h.O.key.signing), phone);
      h.checkpoint(c1.subject, [...h.keysOf(cyIn), recordKey(cut)], phone, true, { n: 3, key: hex(phone.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject]);
      const c2 = h.checkpoint(c1.subject, [...h.keysOf(cyIn), recordKey(cut)], phone, true, { n: 2, key: hex(phone.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
      expect(h.read().writer).toBe(hex(phone.signing));
      // The laptop writes on beside it, twice as long: not read. Nor after the phone's.
      const l1 = h.checkpoint(c1.subject, [h.keyOf(cyIn.admit)], h.O.key, true, null);
      const l2 = h.checkpoint(l1.subject, [h.keyOf(cyIn.joined)], h.O.key, true, null);
      h.checkpoint(l2.subject, [recordKey(cut)], h.O.key, true, null);
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
      expect(h.ids(h.read([...h.records].reverse()).chain)).toEqual([c1.subject, c2.subject]);
      const deeIn = h.letIn(phone, dee);
      h.checkpoint(c2.subject, h.keysOf(deeIn), h.O.key, true, null);
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
      const c3 = h.next(phone)!;
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject, c3.subject]);
      expect(h.judge(h.read().order).role(cy.id)).toBe('member');
      expect(h.judge(h.read().order).role(dee.id)).toBe('member');
    });

    it('a key of the owner’s signed out does not take the chain by dropping the writer’s key in the checkpoint that appoints it (the second full audit, R1)', () => {
      const h = history();
      const phone = h.O.device();
      const c1 = h.next(h.O.key)!;
      // The phone stolen: signed out by the owner's identity, the laptop placing it.
      h.revokeKey(hex(phone.signing), h.O.key);
      const c2 = h.next(h.O.key)!;
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
      // From before that placing, the phone drops the laptop's key (a person's key drops their own) and appoints itself.
      const drop = h.add({ t: 'drop', key: hex(h.O.key.signing), cutoff: [] }, phone, [h.genesis.id]);
      h.checkpoint(c1.subject, [h.keyOf(drop)], phone, true, { n: 2, key: hex(phone.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
      expect(h.read().writer).toBe(hex(h.O.key.signing));
    });

    it('no one’s key but a device’s of the owner’s is appointed', () => {
      const h = history();
      const bo = h.person();
      h.letIn(h.O.key, bo);
      const c1 = h.next(h.O.key)!;
      const cyIn = h.letIn(h.O.key, h.person());
      h.checkpoint(c1.subject, h.keysOf(cyIn), bo.key, true, { n: 2, key: hex(bo.key.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject]);
    });

    it('of two branches with as many writers, the longer, then the least ID, whatever order they came in', () => {
      const h = history();
      const [phone, tablet] = [h.O.device(), h.O.device()];
      h.letIn(h.O.key, h.person());
      const c1 = h.next(h.O.key)!;
      const cyIn = h.letIn(h.O.key, h.person());
      // The laptop lost and signed out: the phone and the tablet, apart, each place that and go on as the writer.
      const cut = h.revokeKey(hex(h.O.key.signing), phone);
      const placed = [...h.keysOf(cyIn), recordKey(cut)];
      const a = h.checkpoint(c1.subject, placed, phone, true, { n: 2, key: hex(phone.signing) });
      const b = h.checkpoint(c1.subject, placed, tablet, true, { n: 2, key: hex(tablet.signing) });
      const least = a.subject < b.subject ? a : b;
      expect(h.ids(h.read().chain)).toEqual([c1.subject, least.subject]);
      expect(h.ids(h.read([...h.records].reverse()).chain)).toEqual([c1.subject, least.subject]);
      // As many writers on each, both the owner's own devices: one is read, and it is no dispute.
      expect(h.read().dispute).toBe(false);
      // The other goes on: the longer now.
      const other = least === a ? b : a;
      const by = other === a ? phone : tablet;
      const deeIn = h.letIn(by, h.person());
      const more = h.checkpoint(other.subject, h.keysOf(deeIn), by, true, null);
      expect(h.ids(h.read().chain)).toEqual([c1.subject, other.subject, more.subject]);
      expect(h.ids(h.read([...h.records].reverse()).chain)).toEqual([c1.subject, other.subject, more.subject]);
    });

    it('two branches with as many writers that end with two owners are a dispute', () => {
      const h = history();
      const bo = h.person();
      const oldPhone = h.O.device();
      h.letIn(h.O.key, bo);
      const c1 = h.next(h.O.key)!;
      const handover = h.add(h.handover(h.O, h.O.key, bo), h.O.key);
      const c2 = h.next(h.O.key)!;
      expect(c2.placed).toEqual([h.keyOf(handover)]);
      // Bo's device goes on after the handover. From before it, the old owner's phone signs the laptop out and goes
      // on as the writer beside it (a changed app, or a phone that never saw the handover).
      const c3 = h.checkpoint(c2.subject, [], bo.key, true, { n: 2, key: hex(bo.key.signing) });
      expect(h.read().dispute).toBe(false);
      const cut = h.revokeKey(hex(h.O.key.signing), oldPhone);
      h.checkpoint(c1.subject, [recordKey(cut)], oldPhone, true, { n: 2, key: hex(oldPhone.signing) });
      expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject, c3.subject]);
      expect(h.read().dispute).toBe(true);
    });

    // The audit of 24 December: the branch with the most writers is read, and one key made itself as many as it liked.
    it('the writer’s own key going on after its ended term keeps its number', () => {
      const h = history();
      const me = hex(h.O.key.signing);
      const c1 = h.next(h.O.key)!;
      const end = h.checkpoint(c1.subject, [], h.O.key, true, null);
      // As the next in number: no checkpoint.
      h.checkpoint(end.subject, [], h.O.key, true, { n: 2, key: me });
      expect(h.read()).toMatchObject({ open: true, ended: true, appointed: 1 });
      const again = h.checkpoint(end.subject, [], h.O.key, true, { n: 1, key: me });
      expect(h.ids(h.read().chain)).toEqual([c1.subject, end.subject, again.subject]);
      expect(h.read()).toMatchObject({ open: false, ended: false, writer: me, appointed: 1 });
    });

    it('a stolen writer, signed out, does not take the chain back by ending its term and appointing itself again', () => {
      const h = history();
      const phone = h.O.device();
      const laptop = hex(h.O.key.signing);
      h.letIn(h.O.key, h.person());
      const c1 = h.next(h.O.key)!;
      const cut = h.revokeKey(laptop, phone);
      const c2 = h.checkpoint(c1.subject, [recordKey(cut)], phone, true, { n: 2, key: hex(phone.signing) });
      // The laptop, from before it was signed out: its term ended and taken again, twice, with the numbers that once counted.
      const e1 = h.checkpoint(c1.subject, [], h.O.key, true, null);
      const a1 = h.checkpoint(e1.subject, [], h.O.key, true, { n: 2, key: laptop });
      const e2 = h.checkpoint(a1.subject, [], h.O.key, true, null);
      h.checkpoint(e2.subject, [], h.O.key, true, { n: 3, key: laptop });
      // And with the number it keeps: a branch of one writer, however long.
      let at = e1;
      for (let i = 0; i < 4; i++) {
        const a = h.checkpoint(at.subject, [], h.O.key, true, { n: 1, key: laptop });
        at = h.checkpoint(a.subject, [], h.O.key, true, null);
      }
      for (const list of [h.records, [...h.records].reverse()]) {
        expect(h.ids(h.read(list).chain)).toEqual([c1.subject, c2.subject]);
        expect(h.read(list)).toMatchObject({ writer: hex(phone.signing), appointed: 2, dispute: false, tail: [] });
      }
    });

    it('nor does an owner of before, from before the handover', () => {
      const h = history();
      const bo = h.person();
      const old = hex(h.O.key.signing);
      h.letIn(h.O.key, bo);
      const c1 = h.next(h.O.key)!;
      h.add(h.handover(h.O, h.O.key, bo), h.O.key);
      const c2 = h.next(h.O.key)!;
      const c3 = h.checkpoint(c2.subject, [], bo.key, true, { n: 2, key: hex(bo.key.signing) });
      const e1 = h.checkpoint(c1.subject, [], h.O.key, true, null);
      const a1 = h.checkpoint(e1.subject, [], h.O.key, true, { n: 2, key: old });
      const e2 = h.checkpoint(a1.subject, [], h.O.key, true, null);
      h.checkpoint(e2.subject, [], h.O.key, true, { n: 3, key: old });
      const again = h.checkpoint(e1.subject, [], h.O.key, true, { n: 1, key: old });
      h.checkpoint(again.subject, [], h.O.key, true, null);
      for (const list of [h.records, [...h.records].reverse()]) {
        expect(h.ids(h.read(list).chain)).toEqual([c1.subject, c2.subject, c3.subject]);
        expect(h.read(list)).toMatchObject({ writer: hex(bo.key.signing), appointed: 2, dispute: false });
        expect(h.judge(h.read(list).order).owner).toBe(bo.id);
      }
    });
  });

  it('a checkpoint that says no state is read all the same: the state is a check, and optional', () => {
    const h = history();
    h.letIn(h.O.key, h.person());
    const said = nextCheckpoint(h.read())!;
    const appoints = { n: 1, key: hex(h.O.key.signing) };
    const id = checkpointId(null, said.placed, undefined, appoints);
    expect(id).not.toBe(checkpointId(null, said.placed, NO_STATE, appoints));
    h.records.push(signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed: said.placed, n: 1, signer: appoints.key, proof: sign(checkpointMessage(WS, id), h.O.key.signing, 'device'), at: 1 }, h.O.key.device));
    expect(h.ids(h.read().chain)).toEqual([id]);
    expect(h.read().tail).toEqual([]);
  });

  // The review of 24 December: the writer was whichever of the owner's devices opened first, and could not be moved.
  it('the writer ends its term by a checkpoint that places nothing: nothing more of its counts, and any device of the owner’s is appointed next, that one too', () => {
    const h = history();
    const phone = h.O.device();
    const c1 = h.next(h.O.key)!;
    // Placing nothing by a device that is not the writer: no checkpoint.
    h.checkpoint(c1.subject, [], phone, true, null);
    expect(h.read()).toMatchObject({ open: false, ended: false });
    const end = h.checkpoint(c1.subject, [], h.O.key, true, null);
    expect(h.ids(h.read().chain)).toEqual([c1.subject, end.subject]);
    expect(h.read()).toMatchObject({ open: true, ended: true, writer: hex(h.O.key.signing), appointed: 1 });
    // The one that ended writes on all the same: not read.
    const bo = h.person();
    const boIn = h.letIn(h.O.key, bo);
    h.checkpoint(end.subject, h.keysOf(boIn), h.O.key, true, null);
    expect(h.read().tail.map(recordKey)).toEqual(h.keysOf(boIn));
    // The owner's other device goes on.
    const c2 = h.next(phone)!;
    expect(h.read()).toMatchObject({ open: false, ended: false, writer: hex(phone.signing), appointed: 2, tail: [] });
    // It ends its term too, and the first is appointed again.
    const end2 = h.checkpoint(c2.subject, [], phone, true, null);
    const c3 = h.checkpoint(end2.subject, [], h.O.key, true, { n: 3, key: hex(h.O.key.signing) });
    expect(h.ids(h.read().chain)).toEqual([c1.subject, end.subject, c2.subject, end2.subject, c3.subject]);
    expect(h.read()).toMatchObject({ open: false, writer: hex(h.O.key.signing), appointed: 3 });
  });

  it('a checkpoint placing what is placed already, or not saying its own ID, counts for nothing', () => {
    const h = history();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    const c1 = h.next(h.O.key)!;
    const cy = h.person();
    const cyIn = h.letIn(h.O.key, cy);
    // Again the genesis among them: not read, the places left in the tail.
    h.checkpoint(c1.subject, [h.keyOf(h.genesis), ...h.keysOf(cyIn)], h.O.key);
    expect(h.ids(h.read().chain)).toEqual([c1.subject]);
    expect(h.read().tail.map(recordKey)).toEqual(h.keysOf(cyIn));
    h.records.push(signRecord({ kind: 'checkpoint', workspace: WS, subject: 'ab'.repeat(32), placed: h.keysOf(cyIn), previous: c1.subject }, h.O.key.device));
    expect(h.ids(h.read().chain)).toEqual([c1.subject]);
    const c2 = h.next(h.O.key)!;
    expect(c2.placed).toEqual(h.keysOf(cyIn));
    expect(h.ids(h.read().chain)).toEqual([c1.subject, c2.subject]);
  });

  it('waits where a checkpoint places a record not held, and judges the tail meanwhile', () => {
    const h = history();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    const c1 = h.next(h.O.key)!;
    const missing = `p:${'ff'.repeat(32)}`;
    h.checkpoint(c1.subject, [missing], h.O.key);
    const cy = h.person();
    const cyIn = h.letIn(h.O.key, cy);
    const read = h.read();
    expect(h.ids(read.chain)).toEqual([c1.subject]);
    expect(read.waitingFor).toBe(missing);
    expect(read.tail.map(recordKey)).toEqual(h.keysOf(cyIn));
    expect(h.judge(read.order).role(cy.id)).toBe('member');
    expect(h.judge(read.order).role(bo.id)).toBe('member');
    // Nothing written on top of a chain that waits.
    expect(nextCheckpoint(read)).toBeNull();
  });

  it('places a key revocation after the operations, and keeps it so everywhere, however the records come (1013)', () => {
    const h = history();
    const phone = h.O.device();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    const cut = h.revokeKey(hex(phone.signing), h.O.key);
    const read = h.read();
    expect(read.tail.map(recordKey)).toEqual([...h.entries.map(h.keyOf), recordKey(cut)]);
    // The tail is worked out from the records alone: the same whichever came first here.
    const swapped = [cut, ...h.records.filter((r) => r !== cut)];
    expect(h.read(swapped).tail.map(recordKey)).toEqual(read.tail.map(recordKey));
    // Placed, the order is everyone's.
    const c1 = h.next(h.O.key)!;
    expect(c1.placed!.slice(-1)).toEqual([recordKey(cut)]);
    fc.assert(fc.property(fc.shuffledSubarray(h.records, { minLength: h.records.length }), (list) => {
      expect(h.read(list).placed.slice(-1).map(recordKey)).toEqual([recordKey(cut)]);
    }));
  });
});
