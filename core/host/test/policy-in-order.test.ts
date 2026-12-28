// The policy from records in one order (0504, step 1; 0918): an operation is its statement's person's, wherever the
// statement falls (1052: whose a key is, is its person's to say, in no log). Where a signed-out key's word ends is the
// primary device's note (log.test.ts, own-devices.test.ts).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { readRecord, revokeKeyMessage, sign, signRecord, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { entrySigned, makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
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
  it('counts an operation by a statement for its key, wherever that falls, and nothing by a key no one has stated (0918, 1052)', () => {
    const h = history([member(cy), boKey]);
    const withBo = history([member(bo), laptop], [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop], [member(cy), boKey]);
    const [g, toBo, admin, byBo] = withBo.records as MemberRecord[];
    const unknown = known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey)));
    expect(policyInOrder([...unknown, g!, toBo!, admin!, byBo!, device(boKey, bo, 'Bo')], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    expect(policyInOrder([...unknown, g!, toBo!, admin!, device(boKey, bo, 'Bo'), byBo!], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    expect(policyInOrder([...unknown, g!, toBo!, admin!, byBo!], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    // Bo never let in: refused wherever it falls.
    expect(policyInOrder([...known, ...h.records], WS, h.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
  });

  it('an operation made before 1067, naming its maker’s statement by number (0918), counts by a statement of its person’s before it, and not with none on record, nor by another person’s', () => {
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

  it('an operation names its person and no number of a statement (1067), and counts by any statement of theirs for its key', () => {
    const statement = (p: Person, n: number) => signRecord({ kind: 'vouch', workspace: WS, subject: hex(boKey), person: p.id, personKey: hex(p.key), name: 'X', proof: 'ab'.repeat(64), keyProof: 'cd'.repeat(64), box: 'cd'.repeat(32), n }, relay);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop, { person: ada.id });
    const admin = makeOp(WS, { t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, [genesis.id], laptop, { person: ada.id });
    const op = makeOp(WS, member(cy), [admin.id], boKey, { person: bo.id });
    expect(op).not.toHaveProperty('n');
    // As a device takes it from another: read, its signature good, and as it was said.
    const taken = readRecord(JSON.parse(JSON.stringify(record(op))));
    expect(taken).toMatchObject({ subject: op.id, person: bo.id });
    const base = [...known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey))), record(genesis), record(admin)];
    const has = (rs: MemberRecord[]) => policyInOrder([...base, ...rs, taken!], WS, genesis.id).groups.get(WORKSPACE)!.has(cy.id);
    expect(has([statement(bo, 7)])).toBe(true);
    expect(has([])).toBe(false);
    expect(has([statement(ada, 7)])).toBe(false);
    // The number is in the signature of one that has it: neither taken off, nor put on, nor there with no person.
    const before = makeOp(WS, member(cy), [admin.id], boKey, { person: bo.id, n: 7 });
    expect(entrySigned(WS, before)).toBe(true);
    expect(entrySigned(WS, op)).toBe(true);
    const { n: _n, ...without } = before;
    const { person: _person, ...alone } = before;
    for (const changed of [without, alone, { ...before, n: 8 }, { ...op, n: 7 }, { ...op, person: ada.id }]) expect(entrySigned(WS, changed)).toBe(false);
  });

  it('an operation made here names its person as judging reads them: not by a statement of a key never its person’s (0939, 0.35.2)', async () => {
    // Bo's statement for his key, and one naming him for it with a higher number, by a key never his identity's (only
    // whoever holds his device's key could make it): the operation names him, and judging counts it by his own.
    const stranger = crypto.keyPair();
    const statement = (by: Key, n: number) => signRecord({ kind: 'vouch', workspace: WS, subject: hex(boKey), person: bo.id, personKey: hex(by), name: 'Bo', proof: 'ab'.repeat(64), keyProof: 'cd'.repeat(64), box: 'cd'.repeat(32), n }, relay);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
    const admin = makeOp(WS, { t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, [genesis.id], laptop);
    const list = [...known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey))), statement(bo.key, 3), statement(stranger, 8), record(genesis), record(admin)];
    const making = new PolicyMaking({ records: async () => list, who: async (l: MemberRecord[]) => whoOf(l, identitiesOf(l)), identities: identitiesOf } as unknown as PolicyMakingContext);
    const by = await making.makerFor(hex(boKey));
    expect(by).toEqual({ person: bo.id });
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
    // One whose parent never comes counts for nothing, and holds nothing else up.
    const alone = policyInOrder([...known, genesis, second], WS, h.pin);
    expect(alone.counted.has(h.ops[2]!.id)).toBe(false);
    expect(alone.groups.get(WORKSPACE)!.has(bo.id)).toBe(false);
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
  });
});
