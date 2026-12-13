// The policy from records in one order (0504, step 1): who is who as far as the order has come. A key revoked, or
// marked held, cuts only what comes after it, and nothing later changes how one before it was judged.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { heldMessage, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { DEVICE_RULES, KNOWN_RULES, REVOCATION_RULES, WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { policyInOrder } from '../src/peers/who.js';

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
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key), keyProof: sign(m, key), ...(held ? { held } : {}), ...(box ? { box } : {}) }, relay);
}
/** A person's statement for a key as a device (0702): a vouch naming its box key. */
const device = (key: Key, p: Person, name: string) => vouch(key, p, name, false, 'cd'.repeat(32));
const revoke = (key: Key, p: Person) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key) }, relay);
const held = (key: Key) => signRecord({ kind: 'held', workspace: WS, subject: hex(key), keyProof: sign(heldMessage(hex(key)), key), policyHeads: [] }, relay);
const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay);

const ada = person();
const bo = person();
const cy = person();
const laptop = crypto.keyPair();
const phone = crypto.keyPair();
const boKey = crypto.keyPair();
const known = [...events(ada), vouch(laptop, ada, 'Ada'), vouch(phone, ada, 'Ada'), ...events(bo), vouch(boKey, bo, 'Bo'), ...events(cy)];

/** A history from Ada's genesis, each operation on the one before it. */
function history(...made: [PolicyOp, Key][]) {
  const genesis = makeOp(WS, { t: 'genesis', admins: [ada.id], legacy: false }, [], laptop);
  const ops = [genesis];
  for (const [op, key] of made) ops.push(makeOp(WS, op, [ops[ops.length - 1]!.id], key));
  return { pin: genesis.id, ops, records: ops.map(record) };
}

const member = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'member' });

describe('the policy in one order, who is who as far as it has come (0504)', () => {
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

  it('counts nothing by a key before it is a person’s, and what it signs once it is', () => {
    const h = history([member(cy), boKey]);
    const withBo = history([member(bo), laptop], [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop], [member(cy), boKey]);
    const [g, toBo, admin, byBo] = withBo.records as MemberRecord[];
    const unknown = known.filter((r) => !(r.kind === 'vouch' && r.subject === hex(boKey)));
    // Bo's key vouched for only after its operation: not Bo's then.
    expect(policyInOrder([...unknown, g!, toBo!, admin!, byBo!, vouch(boKey, bo, 'Bo')], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    expect(policyInOrder([...unknown, g!, toBo!, admin!, vouch(boKey, bo, 'Bo'), byBo!], WS, withBo.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
    // Bo never let in: refused wherever it falls.
    expect(policyInOrder([...known, ...h.records], WS, h.pin).groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
  });

  it('lets a key marked held change the workspace before the mark, not after it (rules 14 to 16)', () => {
    const h = history([{ t: 'rules', v: DEVICE_RULES - 1 }, laptop], [member(bo), phone], [member(cy), phone]);
    const [genesis, rules, first, second] = h.records as MemberRecord[];
    const p = policyInOrder([...known, genesis!, rules!, first!, held(phone), second!], WS, h.pin);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
  });

  it('counts a key only by a statement for it as a device from rules 17 on, what it signed before as it was (0702)', () => {
    const h = history([member(bo), phone], [{ t: 'rules', v: DEVICE_RULES }, laptop], [member(cy), phone], [{ t: 'grant', group: WORKSPACE, who: cy.id, role: 'admin' }, laptop]);
    const [genesis, toBo, rules, toCy, admin] = h.records as MemberRecord[];
    // Ada's laptop stated as a device, her phone only vouched for the old way: its grant before the break counts, after it not.
    const p = policyInOrder([...known, device(laptop, ada, 'Ada'), genesis!, toBo!, rules!, toCy!], WS, h.pin);
    expect(p.rulesVersion).toBe(DEVICE_RULES);
    expect(p.groups.get(WORKSPACE)!.has(bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    // Stated as a device too, before it signed: it counts after the break as before.
    const q = policyInOrder([...known, device(laptop, ada, 'Ada'), device(phone, ada, 'Ada'), genesis!, toBo!, rules!, toCy!], WS, h.pin);
    expect(q.groups.get(WORKSPACE)!.get(cy.id)).toBe('member');
    // The stated laptop's word after the break counts: Cy made an admin by it.
    expect(policyInOrder([...known, device(laptop, ada, 'Ada'), genesis!, toBo!, rules!, toCy!, admin!], WS, h.pin).groups.get(WORKSPACE)!.get(cy.id)).toBe('admin');
    // No statement for the laptop: the rules raised by it, and nothing it signs after counts, the admin given to no one.
    const r = policyInOrder([...known, genesis!, toBo!, rules!, toCy!, admin!], WS, h.pin);
    expect(r.rulesVersion).toBe(DEVICE_RULES);
    expect(r.groups.get(WORKSPACE)!.has(cy.id)).toBe(false);
    expect(KNOWN_RULES).toBeGreaterThanOrEqual(DEVICE_RULES);
  });

  it('never changes how one before was judged, identity records falling anywhere (settled stays settled)', () => {
    const h = history(
      [member(bo), phone],
      [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, laptop],
      [member(cy), boKey],
      [{ t: 'revoke', group: WORKSPACE, who: cy.id }, phone],
      [member(cy), boKey],
      [{ t: 'rules', v: KNOWN_RULES }, laptop],
      [{ t: 'perm', path: 'chapters/', write: [bo.id] }, boKey],
      [{ t: 'grant', group: WORKSPACE, who: bo.id, role: 'member' }, phone],
    );
    const loose = [...known, revoke(phone, ada), held(boKey)];
    let s = 7;
    const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), s);
    for (let run = 0; run < 40; run++) {
      // The operations in their order, the records of who is who anywhere among them.
      const order: MemberRecord[] = [...h.records];
      for (const r of loose) order.splice(next() % (order.length + 1), 0, r);
      if (order.indexOf(h.records[0]!) > 0) order.unshift(...order.splice(order.indexOf(h.records[0]!), 1));
      const whole = policyInOrder(order, WS, h.pin);
      for (let k = 1; k < order.length; k++) {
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

// 0707: from rules 21 on, a key revoked by a device of its own person counts only where that device had seen what it
// did, wherever it fell in the order: what a stolen device did before its revocation reached the order is cut too.
describe('a revocation by its own person, reaching back (0707)', () => {
  const laptopDevice = crypto.keyPair();
  const signs = signRecord({ kind: 'signs', workspace: WS, subject: hex(laptop), proof: sign(signsMessage(hex(laptopDevice)), laptop) }, laptopDevice);
  const stated = [device(laptop, ada, 'Ada'), device(phone, ada, 'Ada'), device(boKey, bo, 'Bo'), signs];
  const revokedBy = (key: Key, p: Person, by: Key, policyHeads: string[]) =>
    signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key), policyHeads }, by);

  it('cuts what the revoked key did that its revoker had not seen, though it came first in the order', () => {
    const h = history([{ t: 'rules', v: REVOCATION_RULES }, laptop], [member(bo), phone], [member(cy), phone]);
    const [genesis, rules, toBo, toCy] = h.records as MemberRecord[];
    const has = (p: ReturnType<typeof policyInOrder>, who: Person) => p.groups.get(WORKSPACE)!.has(who.id);
    // Ada's phone stolen: her laptop had seen Bo let in by it, not Cy.
    const revocation = revokedBy(phone, ada, laptopDevice, [h.ops[2]!.id]);
    const p = policyInOrder([...known, ...stated, genesis!, rules!, toBo!, toCy!, revocation], WS, h.pin);
    expect(p.rulesVersion).toBe(REVOCATION_RULES);
    expect(has(p, bo)).toBe(true);
    expect(has(p, cy)).toBe(false);
    // No revocation: both.
    expect(has(policyInOrder([...known, ...stated, genesis!, rules!, toBo!, toCy!], WS, h.pin), cy)).toBe(true);
    // Passed on by a device not hers (an admin's, where she has none in): by the order alone, both before it counting.
    expect(has(policyInOrder([...known, ...stated, genesis!, rules!, toBo!, toCy!, revokedBy(phone, ada, relay, [h.ops[2]!.id])], WS, h.pin), cy)).toBe(true);
  });

  it('cuts by the order alone under rules before 21', () => {
    const h = history([{ t: 'rules', v: DEVICE_RULES }, laptop], [member(bo), phone], [member(cy), phone]);
    const [genesis, rules, toBo, toCy] = h.records as MemberRecord[];
    const p = policyInOrder([...known, ...stated, genesis!, rules!, toBo!, toCy!, revokedBy(phone, ada, laptopDevice, [h.ops[2]!.id])], WS, h.pin);
    expect(p.groups.get(WORKSPACE)!.has(cy.id)).toBe(true);
  });
});
