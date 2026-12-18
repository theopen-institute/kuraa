// The genesis carries its state (0915; 0712's one set of rules): the workspace's policy as its founder signs it, from
// which everything after it is judged; the pin is the genesis. A workspace from before (a genesis of the old form and
// the fresh start its devices followed) is read as one: the start a genesis with its state and no parents, its ID its
// own; an old genesis with no start, one whose state is its owner alone.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { firstState, makeOp, readEntry, readOp, type SignedEntry, type SignedOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { genesisStateOf } from '../src/peers/founding.js';
import { pinIn } from '../src/peers/policyOrder.js';
import { readRecord, signRecord, type MemberRecord } from '../src/peers/records.js';
import { joinOp } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const relay = crypto.keyPair();

function people() {
  const list: { key: Key; id: string }[] = [];
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') };
    list.push(p);
    return p;
  };
  return { person, personOf: (k: string) => list.find((p) => hex(p.key) === k)?.id ?? null };
}

/** A history of signed operations, each after the one before unless said, read as judging reads them. */
function history() {
  const signed: SignedEntry[] = [];
  const add = (op: SignedOp, key: Key, parents?: string[]) => {
    const e = makeOp(WS, op, parents ?? (op.t === 'genesis' ? [] : [signed[signed.length - 1]!.id]), key);
    signed.push(e);
    return e;
  };
  const entries = () => signed.map(readEntry);
  const judge = (pin: string, personOf: (k: string) => string | null) => evaluateInOrder(linearOrder(entries()), { workspace: WS, pin, personOf });
  const record = (e: SignedEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay);
  return { signed, add, entries, judge, record };
}

const join = (pin: string, granter: Key, signer: Key) =>
  joinOp(WS, pin, { signer: hex(signer), granter, link: crypto.randomBytes(8).toString('hex'), role: 'member', once: false, issuer: hex(granter) });

describe('the genesis carries its state (0915)', () => {
  it('is judged from: its owner and places as it says, a key it dropped out, links made under it letting people in', () => {
    const { person, personOf } = people();
    const O = person();
    const A = person();
    const M = person();
    const gone = crypto.keyPair();
    const h = history();
    const state = { ...firstState(O.id), groups: [['workspace', [[A.id, 'admin'], [O.id, 'admin'], [M.id, 'member']].sort((a, b) => (a[0]! < b[0]! ? -1 : 1))]] as never, dropped: [[hex(gone), []]] as [string, string[]][] };
    const genesis = h.add({ t: 'genesis', state }, O.key);
    const p = h.judge(genesis.id, personOf);
    expect(p.founded).toBe(true);
    expect(p.owner).toBe(O.id);
    expect(p.role(A.id)).toBe('admin');
    expect(p.role(M.id)).toBe('member');
    expect(p.out.keys.has(hex(gone))).toBe(true);
    // Its state as the genesis says it is the policy's, read back.
    expect(genesisStateOf(p).groups).toEqual(state.groups);
    const Bo = person();
    const fresh = join(genesis.id, O.key, Bo.key);
    h.add({ t: 'admit', link: fresh.link, key: hex(Bo.key) }, O.key);
    h.add(fresh, Bo.key);
    expect(h.judge(genesis.id, personOf).role(Bo.id)).toBe('member');
    // Nothing judged before it, and no other genesis counts.
    const rival = makeOp(WS, { t: 'genesis', state: firstState(Bo.id) }, [], Bo.key);
    h.signed.push(rival);
    expect(h.judge(genesis.id, personOf).owner).toBe(O.id);
    expect(h.judge(rival.id, personOf).owner).toBe(Bo.id);
  });

  it('is made by its owner alone: a state naming someone else as owner is judged as theirs', () => {
    const { person, personOf } = people();
    const O = person();
    const B = person();
    const h = history();
    const genesis = h.add({ t: 'genesis', state: firstState(B.id) }, O.key);
    // The state is the word: whoever signed, the owner is whom it names (founding checks the signer is the owner).
    expect(h.judge(genesis.id, personOf).owner).toBe(B.id);
  });

  it('is of a shape every device reads: travels as a record, its hash and signature checked', () => {
    const { person } = people();
    const O = person();
    const h = history();
    const genesis = h.add({ t: 'genesis', state: firstState(O.id) }, O.key);
    const r = readRecord(JSON.parse(JSON.stringify(h.record(genesis))));
    expect(r?.subject).toBe(genesis.id);
    expect(readOp({ t: 'genesis', state: firstState(O.id) })).toEqual({ t: 'genesis', state: firstState(O.id) });
    // Tampered with: not read.
    const forged = { ...h.record(genesis), op: { t: 'genesis', state: firstState(person().id) } };
    expect(readRecord(JSON.parse(JSON.stringify(forged)))).toBeNull();
  });
});

describe('a workspace from before, read as one (0915, TRANSITION until 0.36)', () => {
  it('reads the fresh start its devices followed as the genesis: its state, no parents, its ID its own', () => {
    const { person, personOf } = people();
    const O = person();
    const A = person();
    const h = history();
    const old = h.add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, O.key);
    const state = { ...firstState(O.id), groups: [['workspace', [[A.id, 'admin'], [O.id, 'admin']].sort((a, b) => (a[0]! < b[0]! ? -1 : 1))]] as never };
    const start = h.add({ t: 'start', from: old.id, state }, O.key);
    const read = readEntry(start);
    expect(read.id).toBe(start.id);
    expect(read.parents).toEqual([]);
    expect(read.op).toEqual({ t: 'genesis', state });
    // Pinned to the start, as every device is now: judged from its state, what came before not judged.
    const B = person();
    h.add({ t: 'grant', group: 'workspace', who: B.id, role: 'member' }, A.key);
    const p = h.judge(start.id, personOf);
    expect(p.owner).toBe(O.id);
    expect(p.role(A.id)).toBe('admin');
    expect(p.role(B.id)).toBe('member');
    expect(p.geneses).toEqual([start.id]);
    // The records' order begins with the start too, the least ID of the starts from the first genesis.
    const records: MemberRecord[] = h.signed.map(h.record);
    expect(pinIn(records, WS)).toBe(start.id);
    // The record still checks as signed: its hash is of the start as signed, not as read.
    expect(readRecord(JSON.parse(JSON.stringify(h.record(start))))?.subject).toBe(start.id);
  });

  it('reads an old genesis with no start as one whose state is its owner alone, and judges what follows by today’s rules', () => {
    const { person, personOf } = people();
    const O = person();
    const A = person();
    const h = history();
    const old = h.add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
    expect(readEntry(old).op).toEqual({ t: 'genesis', state: firstState(O.id) });
    const gone = crypto.keyPair();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, O.key);
    h.add({ t: 'drop', key: hex(gone) }, O.key);
    const p = h.judge(old.id, personOf);
    expect(p.founded).toBe(true);
    expect(p.owner).toBe(O.id);
    expect(p.role(A.id)).toBe('admin');
    expect(p.out.keys.has(hex(gone))).toBe(true);
    // A's word counts from there on: an admin by the grant, which what A makes comes after.
    const e = h.add({ t: 'grant', group: 'workspace', who: person().id, role: 'member' }, A.key);
    expect(h.judge(old.id, personOf).counted.has(e.id)).toBe(true);
  });
});
