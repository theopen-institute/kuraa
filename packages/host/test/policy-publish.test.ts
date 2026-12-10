// Pages published (0268, rules 16): whoever may say who reads a file publishes it, updates its page and unpublishes
// it; an ID unpublished is gone for good; a publication outlives its publisher's place in the workspace.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { hashedPath } from '../src/peers/policy.js';
import { makeOp, readOp, spaceIdFor, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluate } from './policyOf.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const C1 = '1'.repeat(40);
const C2 = '2'.repeat(40);
const ID = 'c'.repeat(32);

function history(rules: number) {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const now = () => evaluate(entries, { workspace: WS, pin: entries[0]?.id ?? null, personOf });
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
  const O = person();
  add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
  add({ t: 'rules', v: rules }, O.key);
  return { now, add, person, O };
}

const publish = (path: string, version = C1, o: { space?: string; id?: string } = {}): PolicyOp => ({ t: 'publish', id: o.id ?? ID, path, version, kind: 'document', ...(o.space ? { space: o.space } : {}) });

describe('pages published (0268)', () => {
  it('an admin publishes the workspace’s own files, updates and unpublishes their pages; a member may not', () => {
    const h = history(16);
    const A = h.person();
    const M = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: M.id, role: 'member' }, h.O.key);
    h.add(publish('notes.md', C1, { id: 'd'.repeat(32) }), M.key);
    expect(h.now().publications.size).toBe(0);
    expect(h.now().mayPublish(M.id, null)).toBe(false);
    h.add(publish('notes.md'), A.key);
    expect(h.now().publications.get(ID)).toMatchObject({ path: 'notes.md', space: null, version: C1, by: A.id });
    expect(h.now().mayPublish(A.id, null)).toBe(true);
    h.add(publish('notes.md', C2), h.O.key);
    expect(h.now().publications.get(ID)).toMatchObject({ version: C2, by: h.O.id });
    h.add({ t: 'unpublish', id: ID }, M.key);
    expect(h.now().publications.has(ID)).toBe(true);
    h.add({ t: 'unpublish', id: ID }, A.key);
    expect(h.now().publications.has(ID)).toBe(false);
  });

  it('an update names the same file; an ID unpublished is not published again', () => {
    const h = history(16);
    h.add(publish('a.md'), h.O.key);
    h.add(publish('b.md', C2), h.O.key);
    expect(h.now().publications.get(ID)).toMatchObject({ path: 'a.md', version: C1 });
    h.add({ t: 'unpublish', id: ID }, h.O.key);
    h.add(publish('a.md', C2), h.O.key);
    expect(h.now().publications.has(ID)).toBe(false);
  });

  it('unpublished at the same time as an update: unpublished', () => {
    const h = history(16);
    h.add(publish('a.md'), h.O.key);
    const heads = h.now().heads;
    h.add(publish('a.md', C2), h.O.key, heads);
    h.add({ t: 'unpublish', id: ID }, h.O.key, heads);
    expect(h.now().publications.has(ID)).toBe(false);
  });

  it('a file in a space: by its hash, published by the space’s maker or the owner, not an admin who does not read it', () => {
    const h = history(16);
    const A = h.person();
    const S = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add({ t: 'grant', group: 'workspace', who: S.id, role: 'member' }, h.O.key);
    const nonce = 'e'.repeat(32);
    const space = spaceIdFor(WS, S.id, nonce);
    h.add({ t: 'space', id: space, audience: [S.id], nonce }, S.key);
    const path = hashedPath(WS, 'private/plan.md');
    h.add(publish(path, C1, { space }), A.key);
    expect(h.now().publications.size).toBe(0);
    h.add(publish(path, C1, { space }), S.key);
    expect(h.now().publications.get(ID)).toMatchObject({ path, space });
    h.add(publish(path, C2, { space }), h.O.key);
    expect(h.now().publications.get(ID)?.version).toBe(C2);
    // A name in the clear, with a space, or a hash without one: not the shape of a publication.
    expect(readOp(publish('private/plan.md', C1, { space }))).toBeNull();
    expect(readOp(publish(path))).toBeNull();
  });

  it('outlives its publisher’s place in the workspace', () => {
    const h = history(16);
    const A = h.person();
    h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
    h.add(publish('a.md'), A.key);
    h.add({ t: 'revoke', group: 'workspace', who: A.id }, h.O.key);
    expect(h.now().role(A.id)).toBeNull();
    expect(h.now().publications.get(ID)?.by).toBe(A.id);
  });

  it('counts for nothing under rules before 16', () => {
    const h = history(14);
    h.add(publish('a.md'), h.O.key);
    expect(h.now().publications.size).toBe(0);
    expect(h.now().mayPublish(h.O.id, null)).toBe(false);
    h.add({ t: 'rules', v: 16 }, h.O.key);
    // Rules apply from where they fall in the order (0504; with no base too, 0616): the one made before still counts
    // for nothing; one made after counts.
    expect(h.now().publications.size).toBe(0);
    h.add(publish('b.md'), h.O.key);
    expect(h.now().publications.size).toBe(1);
  });
});
