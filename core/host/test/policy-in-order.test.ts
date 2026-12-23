// The policy from records in one order (0504, step 1; 0918): an operation is its statement's person's, wherever the
// statement falls; a key revoked cuts only what comes after it, and nothing later changes how one before it was judged.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { identitiesOf, whoOf } from '../src/peers/who.js';
import { policyByLog as policyInOrder } from '../src/peers/log.js';
import { PolicyMaking, type PolicyMakingContext } from '../src/peers/policyMaking.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[] }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
/** The device passing the records on: whose it is matters to none of them. */
const relay = crypto.keyPair();

function person(): Person {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}

const events = (p: Person) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, relay));
function vouch(key: Key, p: Person, name: string, held = false, box?: string) {
  const m = vouchMessage(hex(key), p.id, name, held, box);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), ...(held ? { held } : {}), ...(box ? { box } : {}) }, relay);
}
/** A person's statement for a key as a device (0702): a vouch naming its box key. */
const device = (key: Key, p: Person, name: string) => vouch(key, p, name, false, 'cd'.repeat(32));
const revoke = (key: Key, p: Person) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity') }, relay);
const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, ...(e.person !== undefined ? { person: e.person, n: e.n } : {}) }, relay);

const ada = person();
const bo = person();
const cy = person();
const laptop = crypto.keyPair();
const phone = crypto.keyPair();
const boKey = crypto.keyPair();
const known = [...events(ada), device(laptop, ada, 'Ada'), device(phone, ada, 'Ada'), ...events(bo), device(boKey, bo, 'Bo'), ...events(cy)];

/** A history from Ada's genesis, each operation on the one before it: `ops[1]` the first made. */
function history(...made: [PolicyOp, Key][]) {
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
  const ops = [genesis];
  for (const [op, key] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], key));
  return { pin: genesis.id, ops, records: ops.map(record) };
}

const member = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'member' });

describe('the policy in one order (0504, 0918)', () => {
  it('counts what a key signed before its revocation, and nothing after it', () => {
    const h = history([member(bo), phone], [member(cy), phone]);
    const [genesis, first, second] = h.records as [MemberRecord, MemberRecord, MemberRecord];
    const p = policyInOrder([...known, genesis, first, revoke(phone, ada), second], WS, h.pin);
    expect(p.counted.has(h.ops[1]!.id)).toBe(true);
    expect(p.counted.has(h.ops[2]!.id)).toBe(false);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    // The revocation before both: neither.
    const q = policyInOrder([...known, genesis, revoke(phone, ada), first, second], WS, h.pin);
    expect(q.groups.get(WORKSPACE)!.has(bo.id)).toBe(false);
  });

  it('counts an operation by the statement for its key before it in the log, and nothing by a key no one had stated yet (0918, 1013)', () => {
    const h = history([member(cy), boKey]);
    const withBo = history([member(bo), laptop], [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop], [member(cy), boKey]);
    const [g, toBo, admin, byBo] = withBo.records as MemberRecord[];
    const unknown = known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey)));
    // Bo's key stated before his operation: it counts; stated after it, or not at all: it counts for nothing (the log
    // has an operation after the claim on its key, logOrder).
    expect(policyInOrder([...unknown, g!, toBo!, admin!, byBo!, device(boKey, bo, 'Bo')], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    expect(policyInOrder([...unknown, g!, toBo!, admin!, device(boKey, bo, 'Bo'), byBo!], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    expect(policyInOrder([...unknown, g!, toBo!, admin!, byBo!], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    // Bo never let in: refused wherever it falls.
    expect(policyInOrder([...known, ...h.records], WS, h.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
  });

  it('an operation naming its maker’s statement (0918) counts by a statement of its person’s before it, and not with none on record, nor by another person’s', () => {
    const statement = (p: Person, key: Key, n: number) => signRecord({ kind: 'vouch', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), name: 'X', proof: 'ab'.repeat(64), keyProof: 'cd'.repeat(64), box: 'cd'.repeat(32), n }, relay);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
    const admin = makeOp(WS, { t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, [genesis.id], laptop);
    const op = makeOp(WS, member(cy), [admin.id], boKey, { person: bo.id, n: 7 });
    expect(op.person).toBe(bo.id);
    const base = [...known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey))), record(genesis), record(admin)];
    const has = (rs: MemberRecord[]) => policyInOrder([...base, ...rs, record(op)], WS, genesis.id).groups.get(WORKSPACE)!.has(cy.id);
    expect(has([statement(bo, boKey, 7)])).toBe(true);
    // A later statement of the key by its person, which replaced the one named in the store (0713): still by it.
    expect(has([statement(bo, boKey, 9)])).toBe(true);
    // One before the one it names: by it too, as the key is its maker's by an entry before the operation, and a later
    // statement of the same claim must change nothing placed (1013, the review of 22 December). None: not yet.
    expect(has([statement(bo, boKey, 6)])).toBe(true);
    expect(has([])).toBe(false);
    // A statement of that number by another identity for the key: no one's.
    expect(has([statement(ada, boKey, 7)])).toBe(false);
  });

  it('an operation made here names a statement judging reads: none by a key never its person’s (0939, 0.35.2)', async () => {
    // Bo's statement for his key, and one naming him for it with a higher number, by a key never his identity's (only
    // whoever holds his device's key could make it): the operation names his own, which judging counts it by.
    const stranger = crypto.keyPair();
    const statement = (by: Key, n: number) => signRecord({ kind: 'vouch', workspace: WS, subject: hex(boKey), person: bo.id, personKey: hex(by), name: 'Bo', proof: 'ab'.repeat(64), keyProof: 'cd'.repeat(64), box: 'cd'.repeat(32), n }, relay);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
    const admin = makeOp(WS, { t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, [genesis.id], laptop);
    const list = [...known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey))), statement(bo.key, 3), statement(stranger, 8), record(genesis), record(admin)];
    const making = new PolicyMaking({ records: async () => list, who: async (l: MemberRecord[]) => whoOf(l, identitiesOf(l)), identities: identitiesOf } as unknown as PolicyMakingContext);
    const by = await making.statementFor(hex(boKey));
    expect(by).toEqual({ person: bo.id, n: 3 });
    const op = makeOp(WS, member(cy), [admin.id], boKey, by);
    expect(policyInOrder([...list, record(op)], WS, genesis.id).groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
  });

  it('counts a key only by a statement for it as a device (0702)', () => {
    const h = history([member(bo), phone], [member(cy), laptop]);
    const [genesis, toBo, toCy] = h.records as MemberRecord[];
    // Ada's phone only vouched for the old way, with no box key: nothing it signs counts; her stated laptop's does.
    const old = [...known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(phone))), vouch(phone, ada, 'Ada')];
    const p = policyInOrder([...old, genesis!, toBo!, toCy!], WS, h.pin);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(false);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    // Stated as a device, before it signed: it counts.
    expect(policyInOrder([...known, genesis!, toBo!, toCy!], WS, h.pin).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
  });

  it('never changes how one before was judged, a revocation falling anywhere (settled stays settled)', () => {
    const h = history(
      [member(bo), phone],
      [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop],
      [member(cy), boKey],
      [{ t: 'revoke', group: WORKSPACE, who: cy.id }, phone],
      [member(cy), boKey],
      [{ t: 'perm', path: 'chapters/', write: [bo.id] }, boKey],
      [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'member' }, phone],
    );
    const loose = [revoke(phone, ada)];
    let s = 7;
    const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), s);
    for (let run = 0; run < 40; run++) {
      // The operations in their order, the revocation anywhere among them; who is who first, as recordOrder has it.
      const among: MemberRecord[] = [...h.records];
      for (const r of loose) among.splice(next() % (among.length + 1), 0, r);
      for (const first of [h.records[1]!, h.records[0]!]) among.unshift(...among.splice(among.indexOf(first), 1));
      const order = [...known, ...among];
      const whole = policyInOrder(order, WS, h.pin);
      for (let k = known.length + 2; k < order.length; k++) {
        const part = policyInOrder(order.slice(0, k), WS, h.pin);
        const had = new Set(order.slice(0, k).filter((r) => r.kind === 'policy').map((r) => r.subject));
        expect([...part.counted].sort()).toEqual([...whole.counted].filter((id) => had.has(id)).sort());
        expect(part.applied).toEqual(whole.applied.filter((id) => had.has(id)));
        expect(part.clashes).toEqual(whole.clashes.filter((c) => had.has(c.lost)));
      }
    }
  });

  it('counts an operation that reached the order before its parent, from right after that parent, the same on every device', () => {
    const h = history([member(bo), phone], [member(cy), laptop]);
    const [genesis, first, second] = h.records as [MemberRecord, MemberRecord, MemberRecord];
    // The second (made after the first) appended first: as when the first was made while the base was still opening.
    const p = policyInOrder([...known, genesis, second, first], WS, h.pin);
    expect(p.counted.has(h.ops[1]!.id)).toBe(true);
    expect(p.counted.has(h.ops[2]!.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    // Judged where it falls once its parent has come, not where it reached the order: its key revoked in between cuts it.
    const cut = policyInOrder([...known, genesis, second, revoke(laptop, ada), first], WS, h.pin);
    expect(cut.counted.has(h.ops[1]!.id)).toBe(true);
    expect(cut.counted.has(h.ops[2]!.id)).toBe(false);
    // One whose parent never comes counts for nothing, and holds nothing else up.
    const alone = policyInOrder([...known, genesis, second], WS, h.pin);
    expect(alone.counted.has(h.ops[2]!.id)).toBe(false);
    expect(alone.groups.get(WORKSPACE)!.has(bo.id)).toBe(false);
  });
});

// 0708, as 1013 has it: a key revoked counts for nothing after its revocation in the log, and what it did before stands.
// What a stolen device did that its revoker had not seen comes after the revocation where neither is placed yet
// (logOrder: log.test.ts, identity-regressions.test.ts).
describe('a revocation by its own person, where it is in the log (0708, 1013)', () => {
  const laptopDevice = crypto.keyPair();
  const signs = signRecord({ kind: 'signs', workspace: WS, subject: hex(laptop), proof: sign(signsMessage(hex(laptopDevice)), laptop, 'device') }, laptopDevice);
  const stated = [device(laptop, ada, 'Ada'), device(phone, ada, 'Ada'), device(boKey, bo, 'Bo'), signs];
  const revokedBy = (key: Key, p: Person, by: Key, policyHeads: string[]) =>
    signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity'), policyHeads }, by);

  it('cuts what the revoked key did after it in the log, and nothing before it', () => {
    const h = history([member(bo), phone], [member(cy), phone]);
    const [genesis, toBo, toCy] = h.records as MemberRecord[];
    const has = (p: ReturnType<typeof policyInOrder>, who: Person) => p.groups.get(WORKSPACE)!.has(who.id);
    // Ada's phone stolen: her laptop had seen Bo let in by it, not Cy.
    const revocation = revokedBy(phone, ada, laptopDevice, [h.ops[1]!.id]);
    const p = policyInOrder([...known, ...stated, genesis!, toBo!, revocation, toCy!], WS, h.pin);
    expect(has(p, bo)).toBe(true);
    expect(has(p, cy)).toBe(false);
    // Placed after both, it undoes neither: undoing is a new entry.
    expect(has(policyInOrder([...known, ...stated, genesis!, toBo!, toCy!, revocation], WS, h.pin), cy)).toBe(true);
    // No revocation: both.
    expect(has(policyInOrder([...known, ...stated, genesis!, toBo!, toCy!], WS, h.pin), cy)).toBe(true);
    // Passed on by a device not hers (an admin's, where she has none in): by the order alone, both before it counting.
    expect(has(policyInOrder([...known, ...stated, genesis!, toBo!, toCy!, revokedBy(phone, ada, relay, [h.ops[1]!.id])], WS, h.pin), cy)).toBe(true);
  });

});

describe('a key stated by a later key of its identity (0.34.1)', () => {
  // Dee's identity began with one key and was rotated to her recovery key, which stated both her devices: under the
  // log's first event no statement for them counts yet, which is not their word ending there. 0.34.0 ended it there,
  // so a device revoked since lost all it had signed: App Testing's first admits, and the people they let in.
  const first = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(first, recovery);
  const dee: Person = { id: identityId(icp), key: recovery, events: [icp, rotate([icp], recovery, crypto.keyPair(), [])] };
  const old = crypto.keyPair();
  const now = crypto.keyPair();
  const stated = [...events(dee), device(old, dee, 'Dee'), device(now, dee, 'Dee'), ...events(bo), device(boKey, bo, 'Bo')];

  it('counts what a device stated by a later key signed before its revocation, as any revoked key’s', () => {
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(dee.id) }, [], now);
    const toBo = makeOp(WS, member(bo), [genesis.id], old);
    const p = policyInOrder([...stated, record(genesis), record(toBo), revoke(old, dee)], WS, genesis.id);
    expect(p.counted.has(toBo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    // After its revocation, nothing.
    const toCy = makeOp(WS, member(cy), [toBo.id], old);
    const q = policyInOrder([...stated, ...events(cy), record(genesis), record(toBo), revoke(old, dee), record(toCy)], WS, genesis.id);
    expect(q.groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
  });
});

describe('a key left behind and kept again (0801, 0.34.2)', () => {
  // Fay's laptop was stated by the key her identity began with. A recovery left it behind; a later recovery kept it
  // again, as the recovery key's word on which keys are still hers. Its word stops at the first and starts again at
  // the second: 0.34.1 never started it again, so all it signed since counted for nothing once it was revoked.
  const first = crypto.keyPair();
  const [r0, r1, r2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const laptopKey = crypto.keyPair();
  const icp = incept(first, r0);
  const id = identityId(icp);
  const leaves = rotate([icp], r0, r1, []);
  const keeps = rotate([icp, leaves], r1, r2, [hex(laptopKey)]);
  const asFirst: Person = { id, key: first, events: [icp, leaves, keeps] };
  const asNow: Person = { id, key: r1, events: [icp, leaves, keeps] };
  const at = (e: KeyEvent) => signRecord({ kind: 'key-event', workspace: WS, subject: id, event: e }, relay);
  const fayDevice = crypto.keyPair();
  const stated = [at(icp), device(laptopKey, asFirst, 'Fay'), device(fayDevice, asFirst, 'Fay'), ...events(bo), device(boKey, bo, 'Bo'), ...events(cy)];

  it('counts what it signed once kept again, and not what it signed while left behind', () => {
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(id) }, [], fayDevice);
    const between = makeOp(WS, member(bo), [genesis.id], laptopKey);
    const after = makeOp(WS, member(cy), [between.id], laptopKey);
    // Fay's other device, kept by neither recovery, signed the genesis before either.
    const p = policyInOrder([...stated, record(genesis), at(leaves), record(between), at(keeps), record(after), revoke(laptopKey, asNow)], WS, genesis.id);
    expect(p.counted.has(between.id)).toBe(false);
    expect(p.counted.has(after.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
  });
});

describe('a person whose identity is in dispute (0712, 0.34.2)', () => {
  // Gil's recovery key was used twice: one change keeps his laptop, the other nothing. His laptop still counts as his
  // (either side keeps it), so what it signed under his numbered statement is still his: 0.34.0 and 0.34.1 left it no
  // one's, so every grant and admit he made since 0.34 went, and the people they let in with them.
  const [g0, g1] = [crypto.keyPair(), crypto.keyPair()];
  const icp = incept(g0, g1);
  const gil: Person = { id: identityId(icp), key: g0, events: [icp] };
  const gilLaptop = crypto.keyPair();
  const m = vouchMessage(hex(gilLaptop), gil.id, 'Gil', false, 'cd'.repeat(32));
  const statement = signRecord({ kind: 'vouch', workspace: WS, subject: hex(gilLaptop), person: gil.id, personKey: hex(g0), name: 'Gil', proof: sign(m, g0, 'identity'), keyProof: sign(m, gilLaptop, 'device'), box: 'cd'.repeat(32), n: 1 }, relay);
  const fork = [rotate([icp], g1, crypto.keyPair(), [hex(gilLaptop)]), rotate([icp], g1, crypto.keyPair(), [])];
  const at = (e: KeyEvent) => signRecord({ kind: 'key-event', workspace: WS, subject: gil.id, event: e }, relay);
  const by = { person: gil.id, n: 1 };

  it('still counts what his device signed under his statement', () => {
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(gil.id) }, [], gilLaptop, by);
    const toBo = makeOp(WS, member(bo), [genesis.id], gilLaptop, by);
    const base = [...events(gil), statement, ...events(bo), device(boKey, bo, 'Bo'), record(genesis), record(toBo)];
    for (const order of [base, [...base, ...fork.map(at)]]) expect(policyInOrder(order, WS, genesis.id).groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
  });
});
