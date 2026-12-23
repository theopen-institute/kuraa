// Servers in a workspace's policy (decision 0099): a key no person vouched for, in by its own join with
// the owner's invite link for a server; reading everything in the workspace, every space too (0110),
// changing nothing, acting in nothing, taken out by the owner's drop of its key.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, readOp, type JoinRole, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { evaluate, handoverOp, joinOp, newSpace } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;

/** People: each a signing key, the identity it is, and that identity's own key (what a handover is signed with: 0979). */
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), identity: crypto.keyPair() });
const [ada, bo, cy] = [person(), person(), person()];
const people = [ada, bo, cy];
const personOf = (k: string) => people.find((p) => p.key.publicKey.toString('hex') === k)?.id ?? null;
const identityKey = (who: string, k: string) => people.find((p) => p.id === who)?.identity.publicKey.toString('hex') === k;
/** A server: a signing key, no identity. */
const server = () => {
  const key = crypto.keyPair();
  return { key, id: key.publicKey.toString('hex') };
};
const hexOf = (k: { key: Key }) => k.key.publicKey.toString('hex');
const ISSUER = 'ee'.repeat(32);

function history() {
  const entries: PolicyEntry[] = [];
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf, identityKey });
  const now = () => evaluate(entries, ctx());
  const add = (op: PolicyOp, by: { key: Key }, parents = op.t === 'genesis' ? [] : now().heads) => {
    const e = makeOp(WS, op, parents, by.key);
    entries.push(e);
    return e;
  };
  // Its genesis, which joins name.
  const genesis = add({ t: 'genesis', state: firstState(ada.id) }, ada);
  /** `who` joins by a link `granter` made, let in by `admitter`'s device first. */
  const join = (who: { key: Key }, granter: { key: Key }, o: { link?: string; role?: JoinRole; once?: boolean; admitter?: { key: Key } | null; parents?: string[] } = {}) => {
    const link = o.link ?? crypto.randomBytes(8).toString('hex');
    const role = o.role ?? 'server';
    const once = o.once ?? true;
    if (o.admitter !== null) add({ t: 'admit', link, key: hexOf(who) }, o.admitter ?? ada);
    return add(joinOp(WS, genesis.id, { signer: hexOf(who), granter: granter.key, link, role, once, issuer: ISSUER }), who, o.parents);
  };
  /** The policy with `order` last, in that order (as a base might put them), and the rest before it, parents first. */
  const inOrder = (order: PolicyEntry[]) => evaluateInOrder([...linearOrder(entries.filter((e) => !order.includes(e))), ...order], ctx());
  /** A handover by its giver's identity's own act (0979), made with their signing key. */
  const handover = (by: (typeof people)[number], to: { id: string }) => handoverOp(WS, genesis.id, by.identity, hexOf(by), to.id);
  return { entries, ctx, now, add, join, genesis, inOrder, handover };
}

describe('servers in the policy (0099)', () => {
  it('reads a server’s join only for the workspace', () => {
    const base = { t: 'join', role: 'server', link: '0123456789abcdef', once: true, granter: 'aa'.repeat(32), grant: 'bb'.repeat(64), expires: 0, issuer: 'cc'.repeat(32) };
    expect(readOp({ ...base, group: 'workspace' })).not.toBeNull();
    expect(readOp({ ...base, group: 'editors' })).toBeNull();
  });

  it('takes a server in by its own join, with the owner’s link for one server, let in by a device in the workspace', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    const s = server();
    h.join(s, ada);
    const p = h.now();
    expect(p.isServer(s.id)).toBe(true);
    expect([...p.servers]).toEqual([s.id]);
    // Not a person: in no group, no role, not among the people.
    expect(p.role(s.id)).toBeNull();
    expect(p.people().map((x) => x.id)).not.toContain(s.id);
  });

  it('refuses a server’s join by an admin’s link, a link for anyone, one no device let it in by, or a link used', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    const [s1, s2, s3, s4, s5] = [server(), server(), server(), server(), server()];
    // An admin is not the owner.
    h.join(s1, bo);
    // A link for anyone.
    h.join(s2, ada, { once: false });
    // No device said it let it in.
    h.join(s3, ada, { admitter: null });
    // A link for one server, used by another.
    const link = '00112233aabbccdd';
    h.join(s4, ada, { link });
    h.join(s5, ada, { link });
    const p = h.now();
    expect([...p.servers]).toEqual([s4.id]);
  });

  it('refuses a server’s join signed by a person’s key, and a person’s join by a server’s link', () => {
    const h = history();
    // Cy (a person) holds a link for a server: their join is a person's, and counts for nothing.
    h.join(cy, ada);
    const p = h.now();
    expect(p.servers.size).toBe(0);
    expect(p.role(cy.id)).toBeNull();
  });

  it('counts nothing else a server signs, no grant, no rule; but its admit, letting someone in by their link', () => {
    const h = history();
    const s = server();
    h.join(s, ada);
    h.add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, s);
    h.add({ t: 'perm', path: '', write: [s.id] }, s);
    const before = h.now().applied.length;
    expect(h.now().role(cy.id)).toBeNull();
    expect(h.now().rules.size).toBe(0);
    // Its admit counts (0099): Cy, let in by the server by Ada's link, is in once Cy joins by it.
    const link = '7777666655554444';
    h.add({ t: 'admit', link, key: hexOf(cy) }, s);
    expect(h.now().applied.length).toBe(before + 1);
    h.join(cy, ada, { link, role: 'member', admitter: null });
    expect(h.now().role(cy.id)).toBe('member');
    // A stranger's key's admit does not.
    h.add({ t: 'admit', link: '1111222233334444', key: hexOf(bo) }, server());
    expect(h.now().applied.length).toBe(before + 2);
  });

  it('puts a server in no group: a grant naming it counts for nothing', () => {
    const h = history();
    const s = server();
    h.join(s, ada);
    h.add({ t: 'grant', group: 'workspace', who: s.id, role: 'member' }, ada);
    h.add({ t: 'grant', group: 'editors', who: s.id, role: 'member' }, ada);
    const p = h.now();
    expect(p.role(s.id)).toBeNull();
    expect(p.groups.get('editors')?.has(s.id) ?? false).toBe(false);
  });

  it('lets a server read everything, every space too (0110), and change nothing', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, ada);
    const s = server();
    h.join(s, ada);
    const making = [newSpace(WS, ada.id, [ada.id, s.id].sort(), 'a1'.repeat(16)), newSpace(WS, ada.id, [ada.id], 'b2'.repeat(16)), newSpace(WS, ada.id, ['admins'], 'c3'.repeat(16)), newSpace(WS, bo.id, [bo.id], 'd4'.repeat(16))];
    const [named, unnamed, admins, bos] = making.map((op) => op.id) as [string, string, string, string];
    making.forEach((op, i) => h.add(op, i < 3 ? ada : bo));
    let p = h.now();
    expect(p.mayRead(s.id, null)).toBe(true);
    for (const sp of [named, unnamed, admins, bos]) expect(p.mayRead(s.id, sp)).toBe(true);
    // A space not made (its operation not come): no one's, the server's neither.
    expect(p.mayRead(s.id, 'e5'.repeat(16))).toBe(false);
    // Nothing written: where no rule says, where a rule names it, its "own" files.
    expect(p.mayWrite(s.id, 'a.md')).toBe(false);
    h.add({ t: 'perm', path: 'notes/', write: [s.id] }, ada);
    p = h.now();
    expect(p.mayWrite(s.id, 'notes/a.md')).toBe(false);
    expect(p.mayWrite(s.id, `a.md.notes/@${s.id}.json`)).toBe(false);
    // Bo still writes where no rule says.
    expect(p.mayWrite(bo.id, 'a.md')).toBe(true);
    // Taken out, it reads nothing.
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, ada);
    p = h.now();
    expect(p.mayRead(s.id, null)).toBe(false);
    expect(p.mayRead(s.id, bos)).toBe(false);
  });

  it('takes a server out by the owner’s drop of its key, for good; an admin may not', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    const s = server();
    h.join(s, ada);
    h.add({ t: 'drop', key: s.id }, bo);
    expect(h.now().isServer(s.id)).toBe(true);
    h.add({ t: 'drop', key: s.id }, ada);
    expect(h.now().isServer(s.id)).toBe(false);
    expect(h.now().out.keys.has(s.id)).toBe(true);
    // Invited again, it does not come back: its key was dropped for good.
    h.join(s, ada);
    expect(h.now().isServer(s.id)).toBe(false);
  });

  it('takes a server out by the owner, as a person is taken out, and lets it back in by a new link; an admin may not', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    const s = server();
    const first = '0a0a0a0a0a0a0a0a';
    h.join(s, ada, { link: first });
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, bo);
    expect(h.now().isServer(s.id)).toBe(true);
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, ada);
    expect(h.now().isServer(s.id)).toBe(false);
    expect(h.now().out.keys.has(s.id)).toBe(false);
    // Out: its cutoff on record, as anyone's taken out.
    expect(h.now().out.people.has(s.id)).toBe(true);
    // Not by the link it came in by (used), but by a new one, of the owner's.
    h.join(s, ada, { link: first });
    expect(h.now().isServer(s.id)).toBe(false);
    h.join(s, bo);
    expect(h.now().isServer(s.id)).toBe(false);
    h.join(s, ada);
    const p = h.now();
    expect(p.isServer(s.id)).toBe(true);
    expect(p.out.people.has(s.id)).toBe(false);
    expect(p.role(s.id)).toBeNull();
    // The same from the operations in any order.
    expect([...evaluate([...h.entries].reverse(), h.ctx()).servers]).toEqual([s.id]);
  });

  it('keeps a server’s key the owner’s to drop once it is taken out: an admin may not', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    const s = server();
    h.join(s, ada);
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, ada);
    h.add({ t: 'drop', key: s.id }, bo);
    expect(h.now().out.keys.has(s.id)).toBe(false);
    h.add({ t: 'drop', key: s.id }, ada);
    expect(h.now().out.keys.has(s.id)).toBe(true);
  });

  it('counts a taking out and a drop made at the same time both: out, and for good', () => {
    const h = history();
    const s = server();
    h.join(s, ada);
    const at = h.now().heads;
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, ada, at);
    h.add({ t: 'drop', key: s.id }, ada, at);
    const p = h.now();
    expect(p.isServer(s.id)).toBe(false);
    expect(p.out.keys.has(s.id)).toBe(true);
    expect(evaluate([...h.entries].reverse(), h.ctx()).out.keys.has(s.id)).toBe(true);
  });

  it('keeps a drop for good, unlike a taking out: no link lets the key back in', () => {
    const h = history();
    const s = server();
    h.join(s, ada);
    h.add({ t: 'drop', key: s.id }, ada);
    h.join(s, ada);
    expect(h.now().isServer(s.id)).toBe(false);
    // Nor taken out and back: a dropped key is no one's word.
    h.add({ t: 'revoke', group: 'workspace', who: s.id }, ada);
    h.join(s, ada);
    expect(h.now().isServer(s.id)).toBe(false);
  });

  it('keeps a key dropped at the same time as its server’s join out, whichever comes first', () => {
    const h = history();
    const s = server();
    const at = h.now().heads;
    h.add({ t: 'admit', link: '1234123412341234', key: s.id }, ada, at);
    const afterAdmit = h.now().heads;
    // The owner drops the key, not having seen the join; the join, not having seen the drop.
    const drop = h.add({ t: 'drop', key: s.id }, ada, afterAdmit);
    const join = h.join(s, ada, { link: '1234123412341234', admitter: null, parents: afterAdmit });
    // The drop first: the join, by a key dropped, is refused. The join first: the drop takes the server out after it.
    const p = h.inOrder([drop, join]);
    expect(p.isServer(s.id)).toBe(false);
    expect(p.clashes).toEqual([{ lost: join.id, won: null, why: 'refused', refused: 'droppedKey' }]);
    expect(h.inOrder([join, drop]).isServer(s.id)).toBe(false);
    expect(h.now().isServer(s.id)).toBe(false);
    const again = evaluate([...h.entries].reverse(), h.ctx());
    expect([...again.servers]).toEqual([...h.now().servers]);
    expect(again.clashes).toEqual(h.now().clashes);
  });

  it('refuses a server’s join after its link was unlinked; before it, the join stands (the owner takes the server out)', () => {
    const h = history();
    const s = server();
    h.add({ t: 'admit', link: '5678567856785678', key: s.id }, ada);
    const at = h.now().heads;
    const unlink = h.add({ t: 'unlink', link: '5678567856785678', group: 'workspace' }, ada, at);
    const join = h.join(s, ada, { link: '5678567856785678', admitter: null, parents: at });
    const p = h.inOrder([unlink, join]);
    expect(p.isServer(s.id)).toBe(false);
    expect(p.clashes).toEqual([{ lost: join.id, won: null, why: 'refused', refused: 'unlinked' }]);
    // An unlink takes back no join before it (0504; with no base, 0616).
    expect(h.inOrder([join, unlink]).isServer(s.id)).toBe(true);
  });

  it('has several servers, each in by a link of its own', () => {
    const h = history();
    const [s1, s2] = [server(), server()];
    h.join(s1, ada);
    h.join(s2, ada);
    expect([...h.now().servers].sort()).toEqual([s1.id, s2.id].sort());
  });

  it('keeps a server’s join counting when the owner hands the role on, and lets the new owner drop it', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, ada);
    const s = server();
    h.join(s, ada);
    h.add(h.handover(ada, bo), ada);
    expect(h.now().isServer(s.id)).toBe(true);
    h.add({ t: 'drop', key: s.id }, ada);
    expect(h.now().isServer(s.id)).toBe(true);
    h.add({ t: 'drop', key: s.id }, bo);
    expect(h.now().isServer(s.id)).toBe(false);
  });
});

describe('a server blocking its own key (0112)', () => {
  it('counts a server’s drop of its own key, for good; not of another’s, nor by a key never a server', () => {
    const h = history();
    const s = server();
    const t = server();
    h.join(s, ada);
    h.join(t, ada);
    // Of another server's key: nothing.
    h.add({ t: 'drop', key: t.id }, s);
    expect(h.now().isServer(t.id)).toBe(true);
    // Of its own: out, for good.
    h.add({ t: 'drop', key: s.id }, s);
    expect(h.now().isServer(s.id)).toBe(false);
    expect(h.now().out.keys.has(s.id)).toBe(true);
    h.join(s, ada);
    expect(h.now().isServer(s.id)).toBe(false);
    // A key never a server's: its drop of itself counts for nothing.
    const stranger = server();
    h.add({ t: 'drop', key: stranger.id }, stranger);
    expect(h.now().out.keys.has(stranger.id)).toBe(false);
  });
});

describe('a server letting people in (0112)', () => {
  it('counts its admit only for a link for one person: by a link for anyone, only where a person let them in', () => {
    const h = history();
    const s = server();
    h.join(s, ada);
    // Bo, by a link for one person, let in by the server: in.
    h.join(bo, ada, { role: 'member', once: true, admitter: s });
    expect(h.now().role(bo.id)).toBe('member');
    // Cy, by a link for anyone (whose grant every join by it carries), let in by the server alone: not in.
    const anyone = 'ab'.repeat(8);
    h.join(cy, ada, { role: 'member', once: false, link: anyone, admitter: s });
    expect(h.now().role(cy.id)).toBeNull();
    // Let in by a person who could have made it (0711), by the same link: in.
    h.add({ t: 'admit', link: anyone, key: hexOf(cy) }, ada);
    h.join(cy, ada, { role: 'member', once: false, link: anyone, admitter: null });
    expect(h.now().role(cy.id)).toBe('member');
  });
});

describe('the owner, in control of the workspace (0110)', () => {
  it('reads every space, and stops when no longer the owner', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    h.add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, ada);
    const made = newSpace(WS, cy.id, [cy.id]);
    const cys = made.id;
    h.add(made, cy);
    let p = h.now();
    expect(p.mayRead(ada.id, cys)).toBe(true);
    // An admin who is not the owner: only what names them.
    expect(p.mayRead(bo.id, cys)).toBe(false);
    // The owner's role handed to Bo: Bo reads it, Ada no longer.
    h.add(h.handover(ada, bo), ada);
    p = h.now();
    expect(p.mayRead(bo.id, cys)).toBe(true);
    expect(p.mayRead(ada.id, cys)).toBe(false);
  });

  it('keeps a space its maker’s where another makes it again at the same time, whichever falls first in the order (0932)', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    h.add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, ada);
    const before = h.now().heads;
    const made = newSpace(WS, cy.id, [cy.id]);
    const cys = made.id;
    const cys1 = h.add(made, cy);
    // Bo, an admin, "makes" Cy's space too, as if at the same time (his operation not after hers), naming the admins.
    const bos = h.add({ t: 'space', id: cys, audience: ['admins'] }, bo, before);
    // As a base puts them, his after hers (he made it later): refused, not his to change.
    const p = h.inOrder([cys1, bos]);
    expect(p.mayRead(bo.id, cys)).toBe(false);
    expect(p.mayRead(cy.id, cys)).toBe(true);
    expect(p.mayRead(ada.id, cys)).toBe(true);
    expect(p.mayChangeSpace(bo.id, cys)).toBe(false);
    expect(p.mayChangeSpace(cy.id, cys)).toBe(true);
    expect(p.clashes).toEqual([{ lost: bos.id, won: null, why: 'refused', refused: 'notTheirs' }]);
    // Put first (not placed yet, his ID ground lower): no space is made without a nonce, which makes its ID its
    // maker's, so his makes none and hers stands. Before 0932 it was his, and hers refused.
    const q = h.inOrder([bos, cys1]);
    expect(q.mayChangeSpace(bo.id, cys)).toBe(false);
    expect(q.mayChangeSpace(cy.id, cys)).toBe(true);
    expect(q.mayRead(bo.id, cys)).toBe(false);
    expect(q.clashes).toEqual([{ lost: bos.id, won: null, why: 'refused', refused: 'other' }]);
    // Nor with a nonce of his own: the ID is not his.
    const forged = h.add({ t: 'space', id: cys, audience: [bo.id], nonce: 'ab'.repeat(16) }, bo, before);
    expect(h.inOrder([forged, cys1]).mayChangeSpace(bo.id, cys)).toBe(false);
  });

  it('lets only whoever made a space, or the owner, change who reads it: not another admin', () => {
    const h = history();
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, ada);
    h.add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, ada);
    const made = newSpace(WS, cy.id, [cy.id]);
    const cys = made.id;
    h.add(made, cy);
    // Bo, an admin, adding himself: does not count.
    h.add({ t: 'space', id: cys, audience: [bo.id, cy.id].sort() }, bo);
    let p = h.now();
    expect(p.spaces.get(cys)!.audience).toEqual([cy.id]);
    expect(p.mayRead(bo.id, cys)).toBe(false);
    expect(p.mayChangeSpace(bo.id, cys)).toBe(false);
    expect(p.mayChangeSpace(cy.id, cys)).toBe(true);
    expect(p.mayChangeSpace(ada.id, cys)).toBe(true);
    // The owner may, and Cy may.
    h.add({ t: 'space', id: cys, audience: [bo.id, cy.id].sort() }, ada);
    p = h.now();
    expect(p.spaces.get(cys)!.audience).toEqual([bo.id, cy.id].sort());
    h.add({ t: 'space', id: cys, audience: [cy.id] }, cy);
    expect(h.now().spaces.get(cys)!.audience).toEqual([cy.id]);
  });
});
