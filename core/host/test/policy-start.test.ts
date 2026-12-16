// A workspace's fresh start (0712): the owner's word for its policy as it stands, judged from then on as a genesis is,
// by one set of rules. Followed only where its copy alone says it is the owner's (0712, step 5: what came before is
// judged no more), goes on from the genesis a device is pinned to, and lifts no drop; links made before it let no one
// in. A workspace pinned to a genesis with no start waits for its owner.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder } from '../src/peers/judging.js';
import { firstState, startStateOf, whyNotFollow } from '../src/peers/start.js';
import { joinOp } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

function history() {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  let pin: string | null = null;
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const now = () => evaluateInOrder(entries, { workspace: WS, pin, personOf });
  const add = (op: PolicyOp, key: Key, parents?: string[]) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : (parents ?? (entries.length ? [entries[entries.length - 1]!.id] : [])), key);
    entries.push(e);
    if (op.t === 'genesis') pin = e.id;
    return e;
  };
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') };
    people.push(p);
    return p;
  };
  const O = person();
  const genesis = add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
  return { entries, now, add, person, personOf, O, genesis, pinTo: (id: string) => (pin = id) };
}

const join = (pin: string, granter: Key, signer: Key) =>
  joinOp(WS, pin, { signer: hex(signer), granter, link: crypto.randomBytes(8).toString('hex'), role: 'member', once: false, issuer: hex(granter) });

describe('a fresh start of the policy (0712)', () => {
  it('is judged from as a genesis: places kept, old links dead', () => {
    const h = history();
    const A = h.person();
    const M = h.person();
    const gone = crypto.keyPair();
    const state = { ...firstState(h.O.id), groups: [['workspace', [[A.id, 'admin'], [h.O.id, 'admin'], [M.id, 'member']].sort((a, b) => (a[0]! < b[0]! ? -1 : 1))]] as never, dropped: [[hex(gone), []]] as [string, string[]][] };
    const start = h.add({ t: 'start', from: h.genesis.id, state }, h.O.key);
    h.pinTo(start.id);
    const after = h.now();
    expect(after.waiting).toBe(false);
    expect(after.owner).toBe(h.O.id);
    expect(after.role(A.id)).toBe('admin');
    expect(after.role(M.id)).toBe('member');
    expect(after.out.keys.has(hex(gone))).toBe(true);
    // Its state as the start says it is the policy's, read back.
    expect(startStateOf(after).groups).toEqual(state.groups);
    // A link granted under the genesis lets no one in; one granted under the start does.
    const Eve = h.person();
    const old = join(h.genesis.id, h.O.key, Eve.key);
    h.add({ t: 'admit', link: old.link, key: hex(Eve.key) }, h.O.key);
    h.add(old, Eve.key);
    expect(h.now().role(Eve.id)).toBeNull();
    const Bo = h.person();
    const fresh = join(start.id, h.O.key, Bo.key);
    h.add({ t: 'admit', link: fresh.link, key: hex(Bo.key) }, h.O.key);
    h.add(fresh, Bo.key);
    expect(h.now().role(Bo.id)).toBe('member');
  });

  it('pinned to a genesis with no start, waits for its owner: nothing before is judged, drops kept', () => {
    const h = history();
    const A = h.person();
    const gone = crypto.keyPair();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'drop', key: hex(gone) }, h.O.key);
    // A drop by someone not the owner: not taken.
    const kept = crypto.keyPair();
    h.add({ t: 'drop', key: hex(kept) }, A.key);
    const p = h.now();
    expect(p.waiting).toBe(true);
    expect(p.owner).toBe(h.O.id);
    expect(p.role(h.O.id)).toBe('admin');
    expect(p.role(A.id)).toBeNull();
    expect(p.out.keys.has(hex(gone))).toBe(true);
    expect(p.out.keys.has(hex(kept))).toBe(false);
  });

  it('is followed only where its copy alone says it is the owner’s (0712, step 5)', () => {
    const h = history();
    const A = h.person();
    const gone = crypto.keyPair();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    const drop = h.add({ t: 'drop', key: hex(gone) }, h.O.key);
    const st = { ...firstState(h.O.id), dropped: [[hex(gone), []]] as [string, string[]][] };
    const personOfEntry = (e: PolicyEntry) => h.personOf(e.signer);
    const why = (e: PolicyEntry, pin = h.genesis.id) => whyNotFollow(h.entries, e, h.personOf(e.signer), pin, personOfEntry);
    const at = [drop.id];
    // The owner's, going on from the pinned genesis, every drop kept: followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key, at))).toBeNull();
    // An admin's: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, A.key, at))).toMatch(/owner/);
    // From another genesis, or a device pinned to none: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key, at), 'ef'.repeat(32))).toMatch(/another history/);
    // The dropped key let back in: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: { ...st, dropped: [] } }, h.O.key, at))).toMatch(/dropped key back/);
    // Its owner not an admin of the workspace in it: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: { ...st, groups: [['workspace', [[A.id, 'admin']]]] } }, h.O.key, at))).toMatch(/another owner/);
  });

  it('is not followed where the owner may have changed before it, or its key was dropped by its owner', () => {
    const h = history();
    const B = h.person();
    const st = firstState(h.O.id);
    const why = (e: PolicyEntry) => whyNotFollow(h.entries, e, h.personOf(e.signer), h.genesis.id, (x) => h.personOf(x.signer));
    // A second key of the owner's, which they drop before the start that key signs.
    const second = crypto.keyPair();
    const before = h.entries.length;
    const people = h.personOf;
    const signerOf = (k: string) => (k === hex(second) ? h.O.id : people(k));
    const dropOwn = h.add({ t: 'drop', key: hex(second) }, h.O.key);
    const byDropped = h.add({ t: 'start', from: h.genesis.id, state: st }, second, [dropOwn.id]);
    expect(whyNotFollow(h.entries, byDropped, h.O.id, h.genesis.id, (x) => signerOf(x.signer))).toMatch(/dropped/);
    h.entries.splice(before);
    // An owner operation before it: only the old rules could tell who the owner is.
    const owner = h.add({ t: 'owner', who: B.id }, h.O.key);
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key, [owner.id]))).toMatch(/owner may have changed/);
    // One after it says nothing about it.
    h.entries.splice(before);
    const start = h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key);
    h.add({ t: 'owner', who: B.id }, h.O.key, [start.id]);
    expect(why(start)).toBeNull();
  });
});
