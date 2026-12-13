// The rules of 0174 (`rules` 14): a key a server holds (a server device's) changes nothing about the workspace, but what its
// own marks had in their past; marked only by a vouch, nothing at all. Its edits, and an admit, are not of it.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { admittedGrantMessage, makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluate } from './policyOf.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const sig = (m: Buffer, k: Key) => crypto.sign(m, k.secretKey).toString('hex');

/** A history, with which keys are held: each one's marks (their policyHeads); [[]] for a vouch's mark alone. */
function history(rules: 13 | 14) {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  const held = new Map<string, string[][]>();
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf, heldKey: (k: string) => held.get(k) });
  const now = () => evaluate(entries, ctx());
  const add = (op: PolicyOp, key: Key, parents?: string[]) => {
    const e = makeOp(WS, op, parents ?? (op.t === 'genesis' ? [] : now().heads), key);
    entries.push(e);
    return e;
  };
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') };
    people.push(p);
    return p;
  };
  /** A second key of someone's: a server device of theirs on a server. */
  const serverDeviceOf = (p: { id: string }) => {
    const s = { key: crypto.keyPair(), id: p.id };
    people.push(s);
    return s;
  };
  /** The server device's own mark, with the policy operations it has now (or those given). */
  const mark = (k: Key, heads = now().heads) => held.set(hex(k), [...(held.get(hex(k)) ?? []), heads]);
  const O = person();
  const genesis = add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
  add({ t: 'rules', v: rules }, O.key);
  return { entries, now, add, person, serverDeviceOf, mark, held, O, genesis };
}

describe('keys a server holds (0174, rules 14)', () => {
  it('under rules 13, count as before', () => {
    const h = history(13);
    const serverDevice = h.serverDeviceOf(h.O);
    h.held.set(hex(serverDevice.key), [[]]);
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, serverDevice.key);
    expect(h.now().role(M.id)).toBe('member');
  });

  it('marked only by a vouch, change nothing about the workspace: not who is in, roles, readers, links, owner, keys', () => {
    const h = history(14);
    const serverDevice = h.serverDeviceOf(h.O);
    h.held.set(hex(serverDevice.key), [[]]);
    const M = h.person();
    const B = h.person();
    h.add({ t: 'grant', group: 'workspace', who: B.id, role: 'member' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, serverDevice.key);
    expect(h.now().role(M.id)).toBeNull();
    h.add({ t: 'revoke', group: 'workspace', who: B.id }, serverDevice.key);
    expect(h.now().role(B.id)).toBe('member');
    h.add({ t: 'owner', who: B.id }, serverDevice.key);
    expect(h.now().owner).toBe(h.O.id);
    h.add({ t: 'rule', path: 'plan.md', by: [h.O.id] }, serverDevice.key);
    expect(h.now().rules.size).toBe(0);
    h.add({ t: 'drop', key: hex(B.key) }, serverDevice.key);
    expect(h.now().out.keys.has(hex(B.key))).toBe(false);
    // The same, from the owner's own computer: counts.
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    expect(h.now().role(M.id)).toBe('member');
  });

  it('marked by their own word, keep what they did before it, and nothing after, whatever parents are named', () => {
    const h = history(14);
    const serverDevice = h.serverDeviceOf(h.O);
    const M = h.person();
    const N = h.person();
    const before = h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, serverDevice.key);
    h.mark(serverDevice.key);
    expect(h.now().role(M.id)).toBe('member');
    h.add({ t: 'grant', group: 'workspace', who: N.id, role: 'member' }, serverDevice.key);
    expect(h.now().role(N.id)).toBeNull();
    // Made after the mark, as if before it (its parents from then): still in no mark's past.
    h.add({ t: 'grant', group: 'workspace', who: N.id, role: 'admin' }, serverDevice.key, [before.id]);
    expect(h.now().role(N.id)).toBeNull();
  });

  it('cannot widen what an earlier mark allowed by marking again', () => {
    const h = history(14);
    const serverDevice = h.serverDeviceOf(h.O);
    const M = h.person();
    h.mark(serverDevice.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, serverDevice.key);
    // A later mark naming that grant: the first mark did not have it, so it still does not count.
    h.mark(serverDevice.key);
    expect(h.now().role(M.id)).toBeNull();
  });

  it('let no one in by a link they granted, after their mark', () => {
    const h = history(14);
    const serverDevice = h.serverDeviceOf(h.O);
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    h.mark(serverDevice.key);
    const P = h.person();
    const link = '3333333333333333';
    h.add({ t: 'admit', link, key: hex(P.key) }, M.key);
    h.add({ t: 'join', group: 'workspace', role: 'member', link, once: true, granter: hex(serverDevice.key), grant: sig(admittedGrantMessage(WS, h.genesis.id, link, 'workspace', 'member', true, 0, hex(serverDevice.key)), serverDevice.key), expires: 0, issuer: hex(serverDevice.key) }, P.key);
    expect(h.now().role(P.id)).toBeNull();
    // The owner's link, from her own computer: lets them in.
    const Q = h.person();
    const link2 = '4444444444444444';
    h.add({ t: 'admit', link: link2, key: hex(Q.key) }, M.key);
    h.add({ t: 'join', group: 'workspace', role: 'member', link: link2, once: true, granter: hex(h.O.key), grant: sig(admittedGrantMessage(WS, h.genesis.id, link2, 'workspace', 'member', true, 0, hex(h.O.key)), h.O.key), expires: 0, issuer: hex(h.O.key) }, Q.key);
    expect(h.now().role(Q.id)).toBe('member');
  });

  it('still let someone in by a link another checked, and say so (admit): what a server does', () => {
    const h = history(14);
    const A = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'member' }, h.O.key);
    const serverDevice = h.serverDeviceOf(A);
    h.held.set(hex(serverDevice.key), [[]]);
    const P = h.person();
    const link = '5555555555555555';
    h.add({ t: 'admit', link, key: hex(P.key) }, serverDevice.key);
    h.add({ t: 'join', group: 'workspace', role: 'member', link, once: true, granter: hex(h.O.key), grant: sig(admittedGrantMessage(WS, h.genesis.id, link, 'workspace', 'member', true, 0, hex(h.O.key)), h.O.key), expires: 0, issuer: hex(h.O.key) }, P.key);
    expect(h.now().role(P.id)).toBe('member');
  });
});
