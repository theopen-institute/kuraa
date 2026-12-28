// Private files sealed in a workspace not sealed (0938, step 2): the owner's setting seals every space, and each made
// after it, from its servers; the owner still reads them (0110); the workspace's own files stay the servers' to read.
// Off, what was sealed stays so. A genesis founded again says it, and a device that does not know it is not synced with.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { firstState, makeOp, readOp, spaceIdFor, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { foundedState } from '../src/peers/founding.js';
import { genesisStateOf } from './genesisStateOf.js';
import { MIN_PROTOCOL, minProtocolFor, PROTOCOL, protocolsMeet, SPACES_SEALED_PROTOCOL } from '../src/peers/link.js';
import { evaluate } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** The owner, Bo and Cy members, and a server, in a workspace not sealed. */
function workspace() {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const now = () => evaluate(entries, { workspace: WS, pin: entries[0]?.id ?? null, personOf });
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
  const server = hex(crypto.keyPair());
  add({ t: 'genesis', state: { ...firstState(O.id), servers: [server], sealed: false } }, O.key);
  const [B, C] = [person(), person()];
  for (const p of [B, C]) add({ t: 'grant', group: 'workspace', who: p.id, role: 'member' }, O.key);
  const space = (by: { key: Key; id: string }, audience: string[]) => {
    const nonce = crypto.randomBytes(16).toString('hex');
    const id = spaceIdFor(WS, by.id, nonce);
    add({ t: 'space', id, audience: [...audience].sort(), nonce }, by.key);
    return id;
  };
  const lastClash = () => now().clashes.find((c) => c.lost === entries.at(-1)!.id);
  return { now, add, space, personOf, lastClash, O, B, C, server };
}

describe('private files sealed (0938, step 2)', () => {
  it('is the owner’s word alone, in a workspace not sealed, and only where it changes', () => {
    const w = workspace();
    w.add({ t: 'private-sealed', on: true }, w.B.key);
    expect(w.lastClash()).toMatchObject({ refused: 'ownersOnly' });
    expect(w.now().privateSealed).toBe(false);
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    expect(w.now().privateSealed).toBe(true);
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    expect(w.lastClash()).toMatchObject({ refused: 'alreadyDone' });
    const sealed = workspace();
    sealed.add({ t: 'sealed' }, sealed.O.key);
    sealed.add({ t: 'private-sealed', on: true }, sealed.O.key);
    expect(sealed.lastClash()).toMatchObject({ refused: 'other' });
  });

  it('before it, as ever: the servers and the owner read every space (0110)', () => {
    const w = workspace();
    const s = w.space(w.B, [w.B.id]);
    const p = w.now();
    expect(p.spaceSealed(s)).toBe(false);
    expect(p.someSealed).toBe(false);
    expect(p.mayRead(w.server, s)).toBe(true);
    expect(p.can(w.server, 'readAll')).toBe(true);
  });

  it('on, every space is sealed from the servers, the one there already and each made after; the owner still reads them', () => {
    const w = workspace();
    const before = w.space(w.B, [w.B.id]);
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    const after = w.space(w.C, [w.B.id, w.C.id]);
    const p = w.now();
    expect(p.someSealed).toBe(true);
    for (const s of [before, after]) {
      expect(p.spaceSealed(s)).toBe(true);
      expect(p.mayRead(w.server, s)).toBe(false);
      expect(p.mayRead(w.O.id, s)).toBe(true);
    }
    // Sealed for its readers, and for the owner, who reads it: never for a server.
    expect([...p.audienceReaders(before)].sort()).toEqual([w.O.id, w.B.id].sort());
    expect([...p.audienceReaders(after)].sort()).toEqual([w.O.id, w.B.id, w.C.id].sort());
    expect(p.mayRead(w.C.id, before)).toBe(false);
    // The workspace's own files are still the servers' to read; a server no longer reads everything.
    expect(p.spaceSealed(null)).toBe(false);
    expect(p.mayRead(w.server, null)).toBe(true);
    expect(p.can(w.server, 'readAll')).toBe(false);
    expect(p.can(w.O.id, 'readAll')).toBe(true);
  });

  it('off, the spaces sealed stay so, and a space made after it is not', () => {
    const w = workspace();
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    const sealed = w.space(w.B, [w.B.id]);
    w.add({ t: 'private-sealed', on: false }, w.O.key);
    const plain = w.space(w.B, [w.B.id]);
    const p = w.now();
    expect(p.privateSealed).toBe(false);
    expect(p.spaceSealed(sealed)).toBe(true);
    expect(p.spaceSealed(plain)).toBe(false);
    expect(p.mayRead(w.server, plain)).toBe(true);
    expect(p.someSealed).toBe(true);
    // Its audience changed, a space sealed stays sealed.
    w.add({ t: 'space', id: sealed, audience: [w.B.id, w.C.id].sort() }, w.B.key);
    expect(w.now().spaceSealed(sealed)).toBe(true);
  });

  it('the workspace sealed after it: every space sealed as the workspace’s, the setting said no more', () => {
    const w = workspace();
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    const s = w.space(w.B, [w.B.id]);
    w.add({ t: 'sealed' }, w.O.key);
    const p = w.now();
    expect(p.sealed).toBe(true);
    expect(p.privateSealed).toBe(false);
    expect(p.spaces.get(s)?.sealed).toBeUndefined();
    expect(p.spaceSealed(s)).toBe(true);
    // Readers only (0073, step 5): the owner no longer reads what does not name them.
    expect(p.mayRead(w.O.id, s)).toBe(false);
  });

  it('a genesis founded again says the setting and the spaces sealed, and is judged the same from it', () => {
    const w = workspace();
    const sealed = w.space(w.B, [w.B.id]);
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    w.add({ t: 'private-sealed', on: false }, w.O.key);
    const plain = w.space(w.C, [w.C.id]);
    w.add({ t: 'private-sealed', on: true }, w.O.key);
    const state = genesisStateOf(w.now());
    expect(state.privateSealed).toBe(true);
    expect(state.spaces.find(([id]) => id === sealed)?.[1]).toEqual({ audience: [w.B.id], by: w.B.id, sealed: true });
    const genesis = makeOp(WS, { t: 'genesis', state }, [], w.O.key);
    const p = evaluateInOrder(linearOrder([genesis]), { workspace: WS, pin: genesis.id, personOf: w.personOf });
    expect(p.privateSealed).toBe(true);
    expect(p.spaceSealed(sealed)).toBe(true);
    expect(p.spaceSealed(plain)).toBe(true);
    expect(p.mayRead(w.server, sealed)).toBe(false);
    // Founded again by its owner (0688): as it was.
    const again = foundedState(w.now(), w.O.id, null);
    expect(again.privateSealed).toBe(true);
    expect(again.spaces.every(([, x]) => x.sealed === true)).toBe(true);
  });

  it('a genesis that says the setting, or a space sealed on its own, in a sealed workspace is not read', () => {
    const w = workspace();
    const s = spaceIdFor(WS, w.B.id, 'ef'.repeat(16));
    expect(readOp({ t: 'genesis', state: { ...firstState(w.O.id), privateSealed: true } })).not.toBeNull();
    expect(readOp({ t: 'genesis', state: { ...firstState(w.O.id), sealed: true, privateSealed: true } })).toBeNull();
    expect(readOp({ t: 'genesis', state: { ...firstState(w.O.id), sealed: true, spaces: [[s, { audience: [w.B.id], by: w.B.id, sealed: true }]] } })).toBeNull();
    expect(readOp({ t: 'private-sealed', on: true })).toEqual({ t: 'private-sealed', on: true });
  });

  it('a device that does not know it is not synced with where anything is sealed; elsewhere as before', () => {
    const before = { protocol: SPACES_SEALED_PROTOCOL - 1, min: SPACES_SEALED_PROTOCOL - 1 };
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(false, false, true) }, before)).toBe(false);
    expect(minProtocolFor(false, false, true)).toBeGreaterThanOrEqual(SPACES_SEALED_PROTOCOL);
    expect(minProtocolFor(false, false, true)).toBeGreaterThanOrEqual(minProtocolFor(false));
    // Where nothing is sealed, the floor everywhere alone.
    expect(minProtocolFor(false, false, false)).toBe(MIN_PROTOCOL);
  });
});
