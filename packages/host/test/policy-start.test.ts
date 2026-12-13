// A workspace's fresh start (0712): the owner's word for its policy as it stands, judged from then on as a genesis is,
// by one set of rules. Followed only where it is the owner's, goes on from the genesis a device is pinned to, and lifts
// no drop; links made before it let no one in.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { KNOWN_RULES } from '../src/peers/policy.js';
import { boundGrantMessage, linkProofMessage, makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder } from '../src/peers/judging.js';
import { startStateOf, whyNotFollow } from '../src/peers/start.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const sig = (m: Buffer, k: Key) => crypto.sign(m, k.secretKey).toString('hex');

function history() {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  let pin: string | null = null;
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const now = () => evaluateInOrder(entries, { workspace: WS, pin, personOf });
  const add = (op: PolicyOp, key: Key, parents?: string[]) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : (parents ?? now().heads), key);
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
  add({ t: 'rules', v: 16 }, O.key);
  return { entries, now, add, person, personOf, O, genesis, pinTo: (id: string) => (pin = id) };
}

/** A join by a link of its own key that `granter` made, naming the genesis `from`. */
function joinOp(from: string, granter: Key, signer: Key): PolicyOp {
  const link = crypto.randomBytes(8).toString('hex');
  const linkKey = crypto.keyPair();
  return {
    t: 'join', group: 'workspace', role: 'member', link, once: false, granter: hex(granter),
    grant: sig(boundGrantMessage(WS, from, link, 'workspace', 'member', false, 0, hex(granter), hex(linkKey), ''), granter),
    expires: 0, issuer: hex(granter), linkKey: hex(linkKey), linkProof: sig(linkProofMessage(WS, link, hex(signer)), linkKey),
  };
}

describe('a fresh start of the policy (0712)', () => {
  it('is judged from as a genesis: places kept, one set of rules, no rules op, old links dead', () => {
    const h = history();
    const A = h.person();
    const M = h.person();
    const gone = crypto.keyPair();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    h.add({ t: 'drop', key: hex(gone) }, h.O.key);
    const before = h.now();
    expect(before.rulesVersion).toBe(16);
    const start = h.add({ t: 'start', from: h.genesis.id, state: startStateOf(before) }, h.O.key);
    h.pinTo(start.id);
    const after = h.now();
    expect(after.owner).toBe(h.O.id);
    expect(after.role(A.id)).toBe('admin');
    expect(after.role(M.id)).toBe('member');
    expect(after.out.keys.has(hex(gone))).toBe(true);
    expect(after.rulesVersion).toBe(KNOWN_RULES);
    // No rules to adopt: refused.
    h.add({ t: 'rules', v: 12 }, h.O.key);
    expect(h.now().rulesVersion).toBe(KNOWN_RULES);
    // A link granted under the old genesis lets no one in; one granted under the start does.
    const Eve = h.person();
    const old = joinOp(h.genesis.id, h.O.key, Eve.key) as Extract<PolicyOp, { t: 'join' }>;
    h.add({ t: 'admit', link: old.link, key: hex(Eve.key) }, h.O.key);
    h.add(old, Eve.key);
    expect(h.now().role(Eve.id)).toBeNull();
    const Bo = h.person();
    const fresh = joinOp(start.id, h.O.key, Bo.key) as Extract<PolicyOp, { t: 'join' }>;
    h.add({ t: 'admit', link: fresh.link, key: hex(Bo.key) }, h.O.key);
    h.add(fresh, Bo.key);
    expect(h.now().role(Bo.id)).toBe('member');
  });

  it('is followed only where it is the owner’s, goes on from the pinned genesis, and lifts no drop', () => {
    const h = history();
    const A = h.person();
    const gone = crypto.keyPair();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'drop', key: hex(gone) }, h.O.key);
    const p = h.now();
    const why = (e: PolicyEntry, pin = h.genesis.id) => whyNotFollow(p, h.entries, e, h.personOf(e.signer), pin);
    const st = startStateOf(p);
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key))).toBeNull();
    // An admin's: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, A.key))).toMatch(/owner/);
    // From another genesis: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: st }, h.O.key), 'ef'.repeat(32))).toMatch(/another history/);
    // The dropped key let back in: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: { ...st, dropped: [] } }, h.O.key))).toMatch(/dropped key/);
    // Its owner not an admin of the workspace in it: not followed.
    expect(why(h.add({ t: 'start', from: h.genesis.id, state: { ...st, groups: st.groups.map(([g, m]) => [g, m.filter(([w]) => w !== h.O.id)]) } }, h.O.key))).toMatch(/no owner/);
  });
});
