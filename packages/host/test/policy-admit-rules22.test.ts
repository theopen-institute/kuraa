// The rules of 0711 (`rules` 22): a join by an invite link counts only where whoever let its holder in could have made
// the link: an admin of its group (the owner, for a link that makes admins or one for a server), or a server, by a link
// for one person. A link's expiry is checked by the clock of the device letting someone in, which no rule reads, so a
// member holding an expired link of an admin's can no longer let people in by it.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { ADMIT_RULES } from '../src/peers/policy.js';
import { boundGrantMessage, linkProofMessage, makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder } from '../src/peers/judging.js';
import { Inviting, NOT_MINE_TO_LET_IN, type InvitingContext } from '../src/peers/inviting.js';
import type { InviteLink } from '../src/peers/invite.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const sig = (m: Buffer, k: Key) => crypto.sign(m, k.secretKey).toString('hex');

function history(rules: number) {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  const now = () => evaluateInOrder(entries, ctx());
  const add = (op: PolicyOp, key: Key) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : now().heads, key);
    entries.push(e);
    return e;
  };
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') };
    people.push(p);
    return p;
  };
  const O = person();
  const genesis = add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
  add({ t: 'rules', v: rules }, O.key);
  return { now, add, person, O, genesis };
}

let n = 0;
/** A join by a link of its own key that `granter` made (expired or not: no rule reads the time), into `group` as `role`. */
function joinOp(h: ReturnType<typeof history>, granter: Key, signer: Key, o: { group?: string; role?: 'member' | 'admin' | 'server'; once?: boolean } = {}): PolicyOp {
  const group = o.group ?? 'workspace';
  const role = o.role ?? 'member';
  const once = o.once ?? true;
  const link = (n++).toString(16).padStart(16, '0');
  const linkKey = crypto.keyPair();
  const reads = role === 'server' ? 'all' : '';
  return {
    t: 'join', group, role, link, once, granter: hex(granter),
    grant: sig(boundGrantMessage(WS, h.genesis.id, link, group, role, once, 1, hex(granter), hex(linkKey), reads), granter),
    expires: 1, issuer: hex(granter), linkKey: hex(linkKey), linkProof: sig(linkProofMessage(WS, link, hex(signer)), linkKey),
    ...(role === 'server' ? { reads: 'all' as const } : {}),
  };
}

/** `who` lets `joiner` in by the join's link, then the joiner joins: whether they are in, as what. */
function letInBy(h: ReturnType<typeof history>, who: Key, join: PolicyOp, joiner: Key) {
  h.add({ t: 'admit', link: (join as Extract<PolicyOp, { t: 'join' }>).link, key: hex(joiner) }, who);
  h.add(join, joiner);
}

describe('who lets someone in by a link (0711, rules 22)', () => {
  it('a member’s admit lets no one in by an admin’s link; the admin’s does', () => {
    const h = history(ADMIT_RULES);
    const A = h.person();
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    // M holds A's link, long expired, and lets Eve in by it: not counted.
    const Eve = h.person();
    letInBy(h, M.key, joinOp(h, A.key, Eve.key, { once: false }), Eve.key);
    expect(h.now().role(Eve.id)).toBeNull();
    // A lets Bo in by a link of theirs: counted.
    const Bo = h.person();
    letInBy(h, A.key, joinOp(h, A.key, Bo.key), Bo.key);
    expect(h.now().role(Bo.id)).toBe('member');
  });

  it('under rules 21, a member’s admit counts, as before', () => {
    const h = history(ADMIT_RULES - 1);
    const A = h.person();
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    const Eve = h.person();
    letInBy(h, M.key, joinOp(h, A.key, Eve.key, { once: false }), Eve.key);
    expect(h.now().role(Eve.id)).toBe('member');
  });

  it('a link that makes admins needs the owner’s admit; a group’s, an admin of the group’s', () => {
    const h = history(ADMIT_RULES);
    const A = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    // An admin lets someone in by the owner's link that makes admins: not counted; the owner's admit is.
    const Cy = h.person();
    letInBy(h, A.key, joinOp(h, h.O.key, Cy.key, { role: 'admin' }), Cy.key);
    expect(h.now().role(Cy.id)).toBeNull();
    const Di = h.person();
    letInBy(h, h.O.key, joinOp(h, h.O.key, Di.key, { role: 'admin' }), Di.key);
    expect(h.now().role(Di.id)).toBe('admin');

    // A group of its own: its admin lets someone in the workspace into it; a member of it does not.
    const G = h.person();
    const Ga = h.person();
    h.add({ t: 'grant', group: 'workspace', who: G.id, role: 'member' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: Ga.id, role: 'member' }, h.O.key);
    h.add({ t: 'grant', group: 'team', who: Ga.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'team', who: G.id, role: 'member' }, Ga.key);
    const Ed = h.person();
    h.add({ t: 'grant', group: 'workspace', who: Ed.id, role: 'member' }, h.O.key);
    letInBy(h, G.key, joinOp(h, Ga.key, Ed.key, { group: 'team' }), Ed.key);
    expect(h.now().role(Ed.id, 'team')).toBeNull();
    const Fa = h.person();
    h.add({ t: 'grant', group: 'workspace', who: Fa.id, role: 'member' }, h.O.key);
    letInBy(h, Ga.key, joinOp(h, Ga.key, Fa.key, { group: 'team' }), Fa.key);
    expect(h.now().role(Fa.id, 'team')).toBe('member');
  });

  it('a server lets someone in by a link for one person, never by one for anyone', () => {
    const h = history(ADMIT_RULES);
    const S = crypto.keyPair();
    letInBy(h, h.O.key, joinOp(h, h.O.key, S, { role: 'server' }), S);
    expect(h.now().servers.has(hex(S))).toBe(true);
    const Bo = h.person();
    letInBy(h, S, joinOp(h, h.O.key, Bo.key), Bo.key);
    expect(h.now().role(Bo.id)).toBe('member');
    const Eve = h.person();
    letInBy(h, S, joinOp(h, h.O.key, Eve.key, { once: false }), Eve.key);
    expect(h.now().role(Eve.id)).toBeNull();
  });

  it('judges who let them in as they are at the join: an admin no longer one lets no one in', () => {
    const h = history(ADMIT_RULES);
    const A = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    const Bo = h.person();
    const join = joinOp(h, h.O.key, Bo.key);
    h.add({ t: 'admit', link: (join as Extract<PolicyOp, { t: 'join' }>).link, key: hex(Bo.key) }, A.key);
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'member' }, h.O.key);
    h.add(join, Bo.key);
    expect(h.now().role(Bo.id)).toBeNull();
  });
});

describe('a device asked to let someone in by a link (0711)', () => {
  /** This device's word, signing with `me`'s key, on a link into `group` as `role`, the policy as `h` has it. */
  const asked = (h: ReturnType<typeof history>, me: { key: Key; id: string }, group = 'workspace', role: 'member' | 'admin' | 'server' = 'member') => {
    const ctx = {
      records: async () => [],
      policy: async () => h.now(),
      who: async () => ({ personOf: new Map([[hex(me.key), { key: me.id }]]) }),
    } as unknown as InvitingContext;
    const l = { grant: { group, role } } as unknown as InviteLink;
    return new Inviting(ctx).refuseLetIn(l, hex(me.key));
  };

  it('leaves it to a device of someone who could have made the link, under rules 22; lets them in itself under rules 21', async () => {
    const h = history(ADMIT_RULES);
    const A = h.person();
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    expect(await asked(h, M)).toBe(NOT_MINE_TO_LET_IN);
    expect(await asked(h, A)).toBeNull();
    expect(await asked(h, A, 'workspace', 'admin')).toBe(NOT_MINE_TO_LET_IN);
    expect(await asked(h, h.O, 'workspace', 'admin')).toBeNull();
    expect(await asked(h, A, 'workspace', 'server')).toBe(NOT_MINE_TO_LET_IN);

    const old = history(ADMIT_RULES - 1);
    const M2 = old.person();
    old.add({ t: 'grant', group: 'workspace', who: M2.id, role: 'member' }, old.O.key);
    expect(await asked(old, M2)).toBeNull();
  });
});
