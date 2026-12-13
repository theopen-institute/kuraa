// A workspace's policy: groups of admins and members, the same on every device (policy.ts, decision 0066).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { hashedPath, pathsAbove, permissionPaths, type Role } from '../src/peers/policy.js';
import { admittedGrantMessage, makeOp, readOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { evaluate } from './policyOf.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;

/** People: each a signing key, and the identity it is (as vouches would say). */
const person = () => {
  const key = crypto.keyPair();
  return { key, id: crypto.keyPair().publicKey.toString('hex') };
};
const [ada, bo, cy, dee] = [person(), person(), person(), person()];
const people = [ada, bo, cy, dee];
const personOf = (k: string) => people.find((p) => p.key.publicKey.toString('hex') === k)?.id ?? null;

/** A history being made: each operation after all before it. */
function history(pin = true) {
  const entries: PolicyEntry[] = [];
  const ctx = () => ({ workspace: WS, pin: pin ? entries[0]?.id ?? null : null, personOf });
  const now = () => evaluate(entries, ctx());
  const add = (op: PolicyOp, by: { key: Key }, parents = op.t === 'genesis' ? [] : now().heads) => {
    const e = makeOp(WS, op, parents, by.key);
    entries.push(e);
    return e;
  };
  return { entries, ctx, now, add };
}

const grant = (who: { id: string }, role: Role, group = 'workspace'): PolicyOp => ({ t: 'grant', group, who: who.id, role });
const ISSUER = 'ee'.repeat(32);
const sign = (by: { key: Key }, genesis: string | null, link: string, group: string, role: Role, once: boolean) =>
  crypto.sign(admittedGrantMessage(WS, genesis, link, group, role, once, 0, ISSUER), by.key.secretKey).toString('hex');

describe('a workspace’s policy', () => {
  it('lets admins, and only admins, change who is in it; keeps one admin', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    expect(h.now().role(ada.id)).toBe('admin');
    h.add(grant(bo, 'member'), ada);
    expect(h.now().role(bo.id)).toBe('member');
    // A member may not.
    h.add(grant(cy, 'admin'), bo);
    expect(h.now().role(cy.id)).toBeNull();
    // The only admin may not stop being one, nor be taken out.
    h.add(grant(ada, 'member'), ada);
    h.add({ t: 'revoke', group: 'workspace', who: ada.id }, ada);
    expect(h.now().role(ada.id)).toBe('admin');
    // Ada, the owner, may not leave; once she has given Bo the role, she may (0070).
    h.add(grant(bo, 'admin'), ada);
    h.add({ t: 'revoke', group: 'workspace', who: ada.id }, ada);
    expect(h.now().role(ada.id)).toBe('admin');
    h.add({ t: 'owner', who: bo.id }, ada);
    expect(h.now().owner).toBe(bo.id);
    h.add({ t: 'revoke', group: 'workspace', who: ada.id }, ada);
    expect(h.now().role(ada.id)).toBeNull();
    expect(h.now().people()).toEqual([{ id: bo.id, role: 'admin' }]);
  });

  it('has groups the workspace’s admins make, each managed by its own admins too, inside the workspace', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    h.add(grant(cy, 'member'), ada);
    // Bo may not make a group; Ada may, and makes him its admin.
    h.add(grant(bo, 'admin', 'editors'), bo);
    expect(h.now().groups.has('editors')).toBe(false);
    h.add(grant(bo, 'admin', 'editors'), ada);
    h.add(grant(cy, 'member', 'editors'), bo);
    expect(h.now().role(cy.id, 'editors')).toBe('member');
    // No one outside the workspace is put in a group.
    h.add(grant(dee, 'member', 'editors'), bo);
    expect(h.now().role(dee.id, 'editors')).toBeNull();
    // A group in a group: its members are members.
    h.add({ t: 'grant', group: 'team', who: 'group:editors', role: 'member' }, ada);
    expect(h.now().role(cy.id, 'team')).toBe('member');
    // Anyone may leave a group; out of the workspace is out of every group.
    h.add({ t: 'revoke', group: 'editors', who: cy.id }, cy);
    expect(h.now().role(cy.id, 'editors')).toBeNull();
    h.add({ t: 'revoke', group: 'workspace', who: bo.id }, ada);
    expect(h.now().groups.get('editors')!.has(bo.id)).toBe(false);
  });

  it('puts whoever an admin’s invite link let in in its group, as it says; a link for one person, once', () => {
    const h = history();
    const g = h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    const link = '0123456789abcdef';
    /** `who` joins by a link with a grant `by` signed (as `signedAs` says, if not what the join says), let in by Ada's device first. */
    const join = (who: { key: Key }, by: { key: Key }, role: Role, once: boolean, o: { genesis?: string; link?: string; signedAs?: Role } = {}) => {
      const l = o.link ?? link;
      h.add({ t: 'admit', link: l, key: who.key.publicKey.toString('hex') }, ada);
      return h.add({ t: 'join', group: 'workspace', role, link: l, once, granter: by.key.publicKey.toString('hex'), grant: sign(by, o.genesis ?? g.id, l, 'workspace', o.signedAs ?? role, once), expires: 0, issuer: ISSUER }, who);
    };
    join(bo, ada, 'member', true);
    expect(h.now().role(bo.id)).toBe('member');
    // Used: no one else comes in by it.
    join(cy, ada, 'member', true);
    expect(h.now().role(cy.id)).toBeNull();
    // Whom it let in, for the links made listed (InviteDialog): the first.
    expect(h.now().usedBy.get(link)).toBe(bo.id);
    // A member's grant lets no one in; nor one for another history of the workspace.
    const other = '1123456789abcdef';
    join(cy, bo, 'admin', false, { link: other });
    expect(h.now().role(cy.id)).toBeNull();
    join(cy, ada, 'member', false, { link: other, genesis: 'cd'.repeat(32) });
    expect(h.now().role(cy.id)).toBeNull();
    // A grant changed after it was signed (member to admin) counts for nothing.
    join(dee, ada, 'admin', false, { link: other, signedAs: 'member' });
    expect(h.now().role(dee.id)).toBeNull();
    // Nor one no device in the workspace let its holder in by (0075), however signed.
    const third = '2123456789abcdef';
    h.add({ t: 'join', group: 'workspace', role: 'member', link: third, once: false, granter: ada.key.publicKey.toString('hex'), grant: sign(ada, g.id, third, 'workspace', 'member', false), expires: 0, issuer: ISSUER }, dee);
    expect(h.now().role(dee.id)).toBeNull();
    // Let in, it counts.
    join(dee, ada, 'member', false, { link: third });
    expect(h.now().role(dee.id)).toBe('member');
  });

  it('lets no one in by a link whose maker’s computer was removed before (0702, M12)', () => {
    const h = history();
    const g = h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'admin'), ada);
    const link = '0123456789abcdef';
    const joinBy = (who: { key: Key }) => {
      h.add({ t: 'admit', link, key: who.key.publicKey.toString('hex') }, ada);
      return h.add({ t: 'join', group: 'workspace', role: 'member', link, once: false, granter: bo.key.publicKey.toString('hex'), grant: sign(bo, g.id, link, 'workspace', 'member', false), expires: 0, issuer: ISSUER }, who);
    };
    joinBy(cy);
    expect(h.now().role(cy.id)).toBe('member');
    // Bo's computer removed, Bo still an admin: the link it made lets no one in now.
    h.add({ t: 'drop', key: bo.key.publicKey.toString('hex') }, ada);
    expect(h.now().role(bo.id)).toBe('admin');
    const late = joinBy(dee);
    expect(h.now().role(dee.id)).toBeNull();
    expect(h.now().clashes.find((c) => c.lost === late.id)?.refused).toBe('droppedKey');
  });

  it('keeps someone taken out out of links for anyone, their cutoff kept; one who left comes back by any (0702, M13)', () => {
    const h = history();
    const g = h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    const joinBy = (who: { key: Key }, link: string, once: boolean) => {
      h.add({ t: 'admit', link, key: who.key.publicKey.toString('hex') }, ada);
      return h.add({ t: 'join', group: 'workspace', role: 'member', link, once, granter: ada.key.publicKey.toString('hex'), grant: sign(ada, g.id, link, 'workspace', 'member', once), expires: 0, issuer: ISSUER }, who);
    };
    const anyone = '0123456789abcdef';
    joinBy(bo, anyone, false);
    joinBy(cy, anyone, false);
    h.add({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: ['c1'] }, ada);
    h.add({ t: 'revoke', group: 'workspace', who: cy.id }, cy);
    const back = joinBy(bo, anyone, false);
    expect(h.now().role(bo.id)).toBeNull();
    expect(h.now().clashes.find((c) => c.lost === back.id)?.refused).toBe('takenOut');
    expect(h.now().out.people.get(bo.id)?.commits).toEqual(['c1']);
    // Cy left by herself: any link brings her back.
    joinBy(cy, anyone, false);
    expect(h.now().role(cy.id)).toBe('member');
    // A link for Bo alone does, as an admin's adding him would.
    joinBy(bo, '1123456789abcdef', true);
    expect(h.now().role(bo.id)).toBe('member');
  });

  it('lets a group admin’s link put in the group only someone in the workspace; a workspace admin’s, anyone (0702, M14)', () => {
    const h = history();
    const g = h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    h.add(grant(cy, 'member'), ada);
    h.add(grant(bo, 'admin', 'editors'), ada);
    const joinBy = (who: { key: Key }, by: { key: Key }, link: string) => {
      h.add({ t: 'admit', link, key: who.key.publicKey.toString('hex') }, ada);
      return h.add({ t: 'join', group: 'editors', role: 'member', link, once: false, granter: by.key.publicKey.toString('hex'), grant: sign(by, g.id, link, 'editors', 'member', false), expires: 0, issuer: ISSUER }, who);
    };
    const bos = '0123456789abcdef';
    joinBy(cy, bo, bos);
    expect(h.now().role(cy.id, 'editors')).toBe('member');
    const outsider = joinBy(dee, bo, bos);
    expect(h.now().role(dee.id)).toBeNull();
    expect(h.now().clashes.find((c) => c.lost === outsider.id)?.refused).toBe('groupLink');
    joinBy(dee, ada, '1123456789abcdef');
    expect(h.now().role(dee.id)).toBe('member');
    expect(h.now().role(dee.id, 'editors')).toBe('member');
  });

  it('is the same from its operations in any order, and counts only those from the genesis it is pinned to', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'admin'), ada);
    h.add(grant(cy, 'member'), bo);
    h.add(grant(dee, 'member'), cy);
    const want = h.now();
    const shuffled = [...h.entries].reverse();
    const again = evaluate(shuffled, h.ctx());
    expect(again.people()).toEqual(want.people());
    expect(again.heads).toEqual(want.heads);
    expect(again.version).toBe(want.version);
    // A second genesis, by someone who would be its admin, counts for nothing; nor what descends from it.
    const rival = makeOp(WS, { t: 'genesis', admins: [dee.id], legacy: false }, [], dee.key);
    const after = makeOp(WS, grant(cy, 'admin'), [rival.id], dee.key);
    expect(evaluate([...h.entries, rival, after], h.ctx()).people()).toEqual(want.people());
    // Missing an operation's parent: it waits.
    expect(evaluate(h.entries.filter((_, i) => i !== 1), h.ctx()).role(cy.id)).toBeNull();
  });

  it('puts operations in one order whatever order they come in: parents first, then the least ID among those ready', () => {
    const h = history();
    const g = h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    // Many made at the same time, all after the genesis alone; then one after all of them, and some after that.
    const side = Array.from({ length: 60 }, (_, i) => h.add({ t: 'rule', path: `d${i}/`, by: ['admins'] }, ada, [g.id]));
    const join = h.add({ t: 'perm', path: 'x/', write: ['admins'] }, ada, side.map((e) => e.id));
    const after = Array.from({ length: 20 }, (_, i) => h.add({ t: 'rule', path: `e${i}/`, by: ['admins'] }, ada, [join.id]));
    const want = [g, ...[...side].sort((a, b) => (a.id < b.id ? -1 : 1)), join, ...[...after].sort((a, b) => (a.id < b.id ? -1 : 1))].map((e) => e.id);
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let round = 0; round < 20; round++) {
      const shuffled = [...h.entries].sort(() => random() - 0.5);
      const p = evaluate(shuffled, h.ctx());
      expect(p.judged).toEqual(want.slice(1));
      expect(p.applied).toEqual(want);
    }
  });

  it('reads no legacy genesis, seal, verifier, witness, email entry or join from before links were let in by (0163)', () => {
    const admins = [ada.id];
    expect(readOp({ t: 'genesis', admins, legacy: false })).toEqual({ t: 'genesis', admins, legacy: false });
    expect(readOp({ t: 'genesis', admins, legacy: true })).toBeNull();
    expect(readOp({ t: 'seal', geneses: [ada.id] })).toBeNull();
    expect(readOp({ t: 'verifier', key: 'ab'.repeat(32), url: 'https://verify.example.org' })).toBeNull();
    expect(readOp({ t: 'witness', who: bo.id, on: true })).toBeNull();
    expect(readOp({ t: 'grant', group: 'workspace', who: 'email:bo@uni.edu', role: 'member' })).toBeNull();
    expect(readOp({ t: 'rule', path: '', by: ['email:bo@uni.edu'] })).toBeNull();
    const join = { t: 'join', group: 'workspace', role: 'member', link: '0123456789abcdef', once: true, granter: ada.id, grant: 'ab'.repeat(64) };
    expect(readOp(join)).toBeNull();
    expect(readOp({ ...join, expires: 0, issuer: bo.id })).toEqual({ ...join, expires: 0, issuer: bo.id });
  });

  it('says who may change what: the most specific rule for a file, people, groups or admins; anyone where none', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    h.add(grant(cy, 'member'), ada);
    h.add(grant(cy, 'member', 'editors'), ada);
    expect(h.now().mayWrite(bo.id, 'notes.md')).toBe(true);
    expect(h.now().mayWrite(null, 'notes.md')).toBe(true);
    // A member may not make rules; an admin may.
    h.add({ t: 'rule', path: '', by: ['admins'] }, bo);
    expect(h.now().rules.size).toBe(0);
    h.add({ t: 'rule', path: '', by: ['admins'] }, ada);
    h.add({ t: 'rule', path: 'chapters/', by: ['group:editors'] }, ada);
    h.add({ t: 'rule', path: 'chapters/bo.md', by: [bo.id] }, ada);
    const p = h.now();
    expect(p.mayWrite(ada.id, 'notes.md')).toBe(true);
    expect(p.mayWrite(bo.id, 'notes.md')).toBe(false);
    expect(p.mayWrite(null, 'notes.md')).toBe(false);
    expect(p.mayWrite(cy.id, 'chapters/one.md')).toBe(true);
    // The folder's rule counts in it, not the whole workspace's: Ada is no editor.
    expect(p.mayWrite(ada.id, 'chapters/one.md')).toBe(false);
    expect(p.mayWrite(bo.id, 'chapters/bo.md')).toBe(true);
    expect(p.mayWrite(cy.id, 'chapters/bo.md')).toBe(false);
    expect(p.ruleFor('chapters/sub/x.md')).toMatchObject({ path: 'chapters/', by: ['group:editors'] });
    // A rule naming no one is taken away.
    h.add({ t: 'rule', path: 'chapters/', by: [] }, ada);
    expect(h.now().ruleFor('chapters/one.md')).toMatchObject({ path: '', by: ['admins'] });
  });

  // 0616: where there is no base's order too, two made at the same time are put one after the other (by a base as it
  // settles; with none, the lower ID first), each judged by all before it: no restrictive wins (0078), none narrowed.
  describe('changes made at the same time: one after the other, each judged by all before it (0616)', () => {
    /** A workspace whose admins are Ada and Bo, Cy a member: the point both branches start from. */
    const start = () => {
      const h = history();
      h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
      h.add(grant(bo, 'admin'), ada);
      h.add(grant(cy, 'member'), ada);
      return { h, base: h.now().heads };
    };
    /** The policy with `order` last, in that order (as a base might put them), and the rest before it, parents first. */
    const inOrder = (h: ReturnType<typeof history>, order: PolicyEntry[]) => evaluateInOrder([...linearOrder(h.entries.filter((e) => !order.includes(e))), ...order], h.ctx());
    /** Two made at the same time, as a device with no base puts them: the lower ID first. */
    const noBase = (a: PolicyEntry, b: PolicyEntry) => (a.id < b.id ? [a, b] : [b, a]);
    const refused = (refusal: string, ...lost: PolicyEntry[]) => lost.map((e) => ({ lost: e.id, won: null, why: 'refused', refused: refusal })).sort((x, y) => (x.lost < y.lost ? -1 : 1));

    it('are put in one order with no base, the lower ID first, whatever order they came in', () => {
      const { h, base } = start();
      const a = h.add({ t: 'revoke', group: 'workspace', who: cy.id }, ada, base);
      const b = h.add(grant(cy, 'member', 'team'), bo, base);
      expect(h.now().applied).toEqual(inOrder(h, noBase(a, b)).applied);
      expect(evaluate([...h.entries].reverse(), h.ctx()).applied).toEqual(h.now().applied);
      // Cy is out either way: put in the team and then taken out of everything, or taken out and then not put in.
      expect(h.now().role(cy.id)).toBeNull();
      expect(inOrder(h, [a, b]).clashes).toEqual(refused('notMember', b));
    });

    it('a removal first: what the one taken out does after it is refused; before it, it stands (a late removal takes back nothing)', () => {
      const { h, base } = start();
      const out = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, ada, base);
      // Bo, at the same time, makes Dee a member and a rule.
      const letIn = h.add(grant(dee, 'member'), bo, base);
      const rule = h.add({ t: 'rule', path: '', by: [bo.id] }, bo, base);
      const p = inOrder(h, [out, letIn, rule]);
      expect(p.role(bo.id)).toBeNull();
      expect(p.role(dee.id)).toBeNull();
      expect(p.rules.size).toBe(0);
      expect(p.clashes).toEqual(refused('notIn', letIn, rule));
      // What came before it in the order stands; Cy, whom Ada put in, as ever.
      const q = inOrder(h, [letIn, rule, out]);
      expect(q.role(bo.id)).toBeNull();
      expect(q.role(dee.id)).toBe('member');
      expect(q.ruleFor('notes.md')?.by).toEqual([bo.id]);
      expect(q.role(cy.id)).toBe('member');
    });

    it('of two taking each other out of a group at once, the first counts; the other, no longer its admin, is refused', () => {
      const { h } = start();
      // Bo (an admin) and Cy (a member) are both admins of the team.
      h.add(grant(bo, 'admin', 'team'), ada);
      h.add(grant(cy, 'admin', 'team'), ada);
      const base = h.now().heads;
      const boOutsCy = h.add({ t: 'revoke', group: 'team', who: cy.id }, bo, base);
      const cyOutsBo = h.add({ t: 'revoke', group: 'team', who: bo.id }, cy, base);
      const p = inOrder(h, [boOutsCy, cyOutsBo]);
      expect(p.role(bo.id, 'team')).toBe('admin');
      expect(p.role(cy.id, 'team')).toBeNull();
      expect(p.clashes).toEqual(refused('notAdmin', cyOutsBo));
      // Cy's first: Bo, an admin of the workspace, may take Cy out all the same.
      const q = inOrder(h, [cyOutsBo, boOutsCy]);
      expect(q.role(bo.id, 'team')).toBeNull();
      expect(q.role(cy.id, 'team')).toBeNull();
      expect(evaluate([...h.entries].reverse(), h.ctx()).groups).toEqual(h.now().groups);
    });

    it('no longer the one that gives less: an admin taking someone out as the owner makes them an admin', () => {
      const { h, base } = start();
      const out = h.add({ t: 'revoke', group: 'workspace', who: cy.id }, bo, base);
      const up = h.add(grant(cy, 'admin'), ada, base);
      // Taken out, then made an admin by the owner: an admin.
      expect(inOrder(h, [out, up]).role(cy.id)).toBe('admin');
      expect(inOrder(h, [out, up]).clashes).toEqual([]);
      // Made an admin first: only the owner takes an admin out (0070), so Bo's is refused.
      const p = inOrder(h, [up, out]);
      expect(p.role(cy.id)).toBe('admin');
      expect(p.clashes).toEqual(refused('ownersOnly', out));
    });

    it('of two handovers of the owner’s role at once (two of the owner’s computers), the first; the other refused: one owner', () => {
      const { h, base } = start();
      h.add(grant(dee, 'member'), ada, base);
      const after = h.now().heads;
      const a = h.add({ t: 'owner', who: bo.id }, ada, after);
      const b = h.add({ t: 'owner', who: dee.id }, ada, after);
      const [first, second] = noBase(a, b);
      const p = h.now();
      expect(p.owner).toBe(first!.op.t === 'owner' ? first!.op.who : null);
      expect(p.clashes).toEqual(refused('ownersOnly', second!));
      expect(p.role(ada.id)).toBe('admin');
    });

    it('rules made at the same time: the later in the order says, none narrowed', () => {
      const { h, base } = start();
      const wide = h.add({ t: 'rule', path: 'notes/', by: [bo.id, cy.id].sort() }, ada, base);
      const narrow = h.add({ t: 'rule', path: 'notes/', by: [cy.id] }, bo, base);
      expect(inOrder(h, [wide, narrow]).ruleFor('notes/a.md')?.by).toEqual([cy.id]);
      expect(inOrder(h, [narrow, wide]).ruleFor('notes/a.md')?.by).toEqual([bo.id, cy.id].sort());
      expect(inOrder(h, [narrow, wide]).clashes).toEqual([]);
      // Who reads a folder, likewise.
      const now = h.now().heads;
      const x = h.add({ t: 'perm', path: 'secret/', read: [bo.id] }, ada, now);
      const y = h.add({ t: 'perm', path: 'secret/', read: [cy.id] }, bo, now);
      expect(inOrder(h, [x, y]).readFor('secret/x.md')?.audience).toEqual([cy.id]);
      expect(inOrder(h, [y, x]).readFor('secret/x.md')?.audience).toEqual([bo.id]);
      const [, last] = noBase(x, y);
      expect(h.now().readFor('secret/x.md')?.audience).toEqual(last!.op.t === 'perm' ? last!.op.read : null);
      // A rule taken away at the same time as one is made: likewise, the later.
      const then = h.now().heads;
      const gone = h.add({ t: 'rule', path: 'notes/', by: [] }, ada, then);
      const made = h.add({ t: 'rule', path: 'notes/', by: [bo.id] }, bo, then);
      expect(inOrder(h, [made, gone]).ruleFor('notes/a.md')).toBeNull();
      expect(inOrder(h, [gone, made]).ruleFor('notes/a.md')?.by).toEqual([bo.id]);
      expect(evaluate([...h.entries].reverse(), h.ctx()).perms).toEqual(h.now().perms);
    });

    it('leaving at the same time as being made an admin: whichever comes later stands', () => {
      const { h, base } = start();
      const leave = h.add({ t: 'revoke', group: 'workspace', who: cy.id }, cy, base);
      const up = h.add(grant(cy, 'admin'), ada, base);
      expect(inOrder(h, [up, leave]).role(cy.id)).toBeNull();
      // Gone first, then put back by the owner.
      expect(inOrder(h, [leave, up]).role(cy.id)).toBe('admin');
    });

    it('giving someone the owner’s role as they leave: one owner, an admin, whichever comes first', () => {
      const { h, base } = start();
      const give = h.add({ t: 'owner', who: bo.id }, ada, base);
      const leave = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, bo, base);
      // Given first: Bo is the owner, who does not leave (he hands the role on first).
      const p = inOrder(h, [give, leave]);
      expect(p.owner).toBe(bo.id);
      expect(p.role(bo.id)).toBe('admin');
      expect(p.clashes).toEqual(refused('theOwner', leave));
      // Gone first: the role is not given to someone out.
      const q = inOrder(h, [leave, give]);
      expect(q.owner).toBe(ada.id);
      expect(q.role(ada.id)).toBe('admin');
      expect(q.role(bo.id)).toBeNull();
      expect(q.clashes).toEqual(refused('notMember', give));
    });

    it('of one person’s own changes at once (two computers), the later in the order', () => {
      const { h, base } = start();
      const up = h.add(grant(cy, 'admin', 'team'), ada, base);
      const down = h.add(grant(cy, 'member', 'team'), ada, base);
      expect(inOrder(h, [up, down]).role(cy.id, 'team')).toBe('member');
      expect(inOrder(h, [down, up]).role(cy.id, 'team')).toBe('admin');
    });

    it('with an owner there is always an admin: every other admin leaving at once leaves the owner', () => {
      const { h, base } = start();
      h.add({ t: 'revoke', group: 'workspace', who: bo.id }, bo, base);
      const adaLeaves = h.add({ t: 'revoke', group: 'workspace', who: ada.id }, ada, base);
      const p = h.now();
      expect(p.people().filter((x) => x.role === 'admin').map((x) => x.id)).toEqual([ada.id]);
      expect(p.owner).toBe(ada.id);
      expect(p.clashes).toEqual(refused('theOwner', adaLeaves));
    });

    it('the owner leaving after a handover its taker left at the same time as: one owner, an admin, in any order', () => {
      const { h, base } = start();
      const handover = h.add({ t: 'owner', who: bo.id }, ada, base);
      const boLeaves = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, bo, base);
      const adaLeaves = h.add({ t: 'revoke', group: 'workspace', who: ada.id }, ada, [handover.id]);
      // Bo gone first: the handover is refused (he is out), so Ada is still the owner, who does not leave.
      const p = inOrder(h, [boLeaves, handover, adaLeaves]);
      expect(p.owner).toBe(ada.id);
      expect(p.role(bo.id)).toBeNull();
      expect(p.clashes).toEqual([...refused('notMember', handover), ...refused('theOwner', adaLeaves)].sort((x, y) => (x.lost < y.lost ? -1 : 1)));
      // The handover first: Bo is the owner, who does not leave; Ada, no longer the owner, may.
      const q = inOrder(h, [handover, boLeaves, adaLeaves]);
      expect(q.owner).toBe(bo.id);
      expect(q.role(ada.id)).toBeNull();
      for (const r of [p, q, h.now()]) expect(r.role(r.owner!)).toBe('admin');
    });

    it('what someone let in does, where whoever let them in was taken out first: refused, as they never came in', () => {
      const { h, base } = start();
      // Bo (an admin) lets Dee in, as Ada (the owner) takes Bo out; Dee then makes a space.
      const made = h.add(grant(dee, 'member'), bo, base);
      const out = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, ada, base);
      const space = h.add({ t: 'space', id: '44'.repeat(16), audience: [dee.id] }, dee, [made.id]);
      const p = inOrder(h, [out, made, space]);
      expect(p.role(bo.id)).toBeNull();
      expect(p.role(dee.id)).toBeNull();
      expect(p.spaces.size).toBe(0);
      expect(p.clashes).toEqual(refused('notIn', made, space));
      // Let in before the removal: it takes back nothing before it; Dee stays, her space too.
      const q = inOrder(h, [made, out, space]);
      expect(q.role(dee.id)).toBe('member');
      expect(q.spaces.size).toBe(1);
    });

    it('keeps a removal’s cutoff: the commits the person had made that still count', () => {
      const { h } = start();
      h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: ['ab'.repeat(20)] }, ada);
      expect(h.now().out.people.get(cy.id)?.commits).toEqual(['ab'.repeat(20)]);
      h.add(grant(cy, 'member'), ada);
      expect(h.now().out.people.has(cy.id)).toBe(false);
    });
  });

  it('has permissions on files and folders: who may change, who reads what is made there; nearest first; private paths by their hash (0069)', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    h.add(grant(cy, 'member'), ada);
    // A member may not; an admin may.
    h.add({ t: 'perm', path: 'plans/', write: [bo.id] }, bo);
    expect(h.now().perms.size).toBe(0);
    h.add({ t: 'perm', path: 'plans/', write: [ada.id], read: [ada.id, bo.id] }, ada);
    // A private file's permission, by its hash.
    const secret = hashedPath(WS, 'plans/party.md');
    h.add({ t: 'perm', path: secret, write: [bo.id] }, ada);
    const p = h.now();
    expect(p.ruleFor('plans/budget.md')).toMatchObject({ path: 'plans/', by: [ada.id] });
    expect(p.ruleFor('plans/party.md')).toMatchObject({ path: 'plans/party.md', by: [bo.id], key: secret });
    expect(p.mayWrite(bo.id, 'plans/party.md')).toBe(true);
    expect(p.mayWrite(bo.id, 'plans/budget.md')).toBe(false);
    // Who reads what is made there: the folder's audience, for its files and folders (and its own).
    expect(p.readFor('plans/new.md')).toMatchObject({ path: 'plans/', audience: [ada.id, bo.id] });
    expect(p.readFor('plans/sub/new.md')?.path).toBe('plans/');
    expect(p.readFor('plans/')?.path).toBe('plans/');
    expect(p.readFor('notes.md')).toBeNull();
    // A rule made as before is the same as a perm's write, keeping what the perm says of reading.
    h.add({ t: 'rule', path: 'plans/', by: [cy.id] }, ada);
    expect(h.now().permAt('plans/')?.perm).toEqual({ write: [cy.id], read: [ada.id, bo.id] });
    h.add({ t: 'perm', path: 'plans/' }, ada);
    expect(h.now().permAt('plans/')).toBeNull();
    expect(pathsAbove('a/b/c.md')).toEqual(['a/b/c.md', 'a/b/', 'a/', '']);
  });

  it('has folders that hold a space of their own: who reads them is that space’s audience, changed in place (0072)', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    const space = '33'.repeat(16);
    h.add({ t: 'space', id: space, audience: [ada.id] }, ada);
    h.add({ t: 'perm', path: 'private/', read: [ada.id], space }, ada);
    expect(h.now().readFor('private/notes.md')).toMatchObject({ path: 'private/', audience: [ada.id], space });
    expect(h.now().isFolderSpace(space)).toBe(true);
    // Bo let read it: the space's audience changes; the folder's permission is the same space.
    h.add({ t: 'space', id: space, audience: [ada.id, bo.id].sort() }, ada);
    expect(h.now().readFor('private/notes.md')).toMatchObject({ audience: [ada.id, bo.id].sort(), space });
    expect(h.now().mayRead(bo.id, space)).toBe(true);
    // A space only with who reads: not on its own.
    expect(readOp({ t: 'perm', path: 'x/', space })).toBeNull();
  });

  it('has an owner above the admins: only the owner makes and unmakes admins, and gives the role away (0070)', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    expect(h.now().owner).toBe(ada.id);
    h.add(grant(bo, 'admin'), ada);
    h.add(grant(cy, 'member'), ada);
    // Bo, an admin, may put people in and take members out, but not make or unmake admins.
    h.add(grant(dee, 'member'), bo);
    expect(h.now().role(dee.id)).toBe('member');
    h.add(grant(cy, 'admin'), bo);
    expect(h.now().role(cy.id)).toBe('member');
    h.add(grant(ada, 'member'), bo);
    h.add({ t: 'revoke', group: 'workspace', who: ada.id }, bo);
    expect(h.now().role(ada.id)).toBe('admin');
    h.add({ t: 'revoke', group: 'workspace', who: dee.id }, bo);
    expect(h.now().role(dee.id)).toBeNull();
    // Nor give the owner's role, which is not his.
    h.add({ t: 'owner', who: bo.id }, bo);
    expect(h.now().owner).toBe(ada.id);
    // Ada makes Cy an admin, and Bo a member.
    h.add(grant(cy, 'admin'), ada);
    h.add(grant(bo, 'member'), ada);
    expect(h.now().role(cy.id)).toBe('admin');
    expect(h.now().role(bo.id)).toBe('member');
    // She gives the role to Bo (a member): he is the owner and an admin; she stays an admin.
    h.add({ t: 'owner', who: bo.id }, ada);
    const p = h.now();
    expect(p.owner).toBe(bo.id);
    expect(p.role(bo.id)).toBe('admin');
    expect(p.role(ada.id)).toBe('admin');
    expect(p.mayAssignAdmins(ada.id)).toBe(false);
    expect(p.mayAssignAdmins(bo.id)).toBe(true);
  });

  });

describe('a document’s own files (0109)', () => {
  it('count their document between their folder and the folder the two are in', () => {
    expect(permissionPaths('ch/report.md.files/bay.jpg')).toEqual(['ch/report.md.files/bay.jpg', 'ch/report.md.files/', 'ch/report.md', 'ch/', '']);
    expect(permissionPaths('report.md.files/raw/a.csv')).toEqual(['report.md.files/raw/a.csv', 'report.md.files/raw/', 'report.md.files/', 'report.md', '']);
    expect(permissionPaths('ch/notes.md')).toEqual(pathsAbove('ch/notes.md'));
  });

  it('are changed by whoever may change their document, its own permission theirs, in the clear or private', () => {
    const h = history();
    h.add({ t: 'genesis', admins: [ada.id], legacy: false }, ada);
    h.add(grant(bo, 'member'), ada);
    h.add(grant(cy, 'member'), ada);
    h.add({ t: 'perm', path: 'ch/', write: [cy.id] }, ada);
    h.add({ t: 'perm', path: 'ch/report.md', write: [bo.id] }, ada);
    h.add({ t: 'perm', path: hashedPath(WS, 'ch/party.md'), write: [ada.id] }, ada);
    const p = h.now();
    expect(p.ruleFor('ch/report.md.files/bay.jpg')).toMatchObject({ path: 'ch/report.md', by: [bo.id] });
    expect(p.mayWrite(bo.id, 'ch/report.md.files/bay.jpg')).toBe(true);
    expect(p.mayWrite(cy.id, 'ch/report.md.files/bay.jpg')).toBe(false);
    expect(p.mayWrite(ada.id, 'ch/party.md.files/cake.png')).toBe(true);
    expect(p.mayWrite(bo.id, 'ch/party.md.files/cake.png')).toBe(false);
    // A document with no permission of its own: its folder's, as before.
    expect(p.mayWrite(cy.id, 'ch/notes.md.files/a.png')).toBe(true);
    expect(p.mayWrite(bo.id, 'ch/notes.md.files/a.png')).toBe(false);
    // Reading is its space's, not a permission's: a file's permission says nothing of it.
    expect(p.readFor('ch/report.md.files/bay.jpg')).toBeNull();
  });
});
