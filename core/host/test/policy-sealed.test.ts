// The sealed marker and sealing on a reader's word (0073, *Decided* 15, step 2b): the owner alone seals a workspace;
// once sealed, an audience changed by someone who does not read its space takes away at once whom it removes, and
// adds whom it names only once a reader agrees, saying it again. Before the marker, as ever.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { firstState, makeOp, spaceIdFor, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { foundedState } from '../src/peers/founding.js';
import { genesisStateOf } from './genesisStateOf.js';
import { minProtocolFor, PROTOCOL, protocolsMeet, SEALED_PROTOCOL } from '../src/peers/link.js';
import { evaluate, handoverOp } from './policyOf.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

function history() {
  const people: { key: Key; id: string; identity: Key }[] = [];
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  // Each person's identity's own key: what a handover is signed with (0979).
  const identityKey = (who: string, k: string) => { const p = people.find((x) => x.id === who); return !!p && hex(p.identity) === k; };
  const now = () => evaluate(entries, { workspace: WS, pin: entries[0]?.id ?? null, personOf, identityKey });
  const add = (op: PolicyOp, key: Key) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : now().heads, key);
    entries.push(e);
    return e;
  };
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), identity: crypto.keyPair() };
    people.push(p);
    return p;
  };
  const O = person();
  add({ t: 'genesis', state: firstState(O.id) }, O.key);
  /** A handover by its giver's identity's own act (0979), made with their signing key. */
  const handover = (by: { key: Key; identity: Key }, to: { id: string }) => handoverOp(WS, entries[0]!.id, by.identity, hex(by.key), to.id);
  /** A space of its maker's (a nonce of its own): its ID. */
  const space = (by: { key: Key; id: string }, audience: string[]) => {
    const nonce = crypto.randomBytes(16).toString('hex');
    const id = spaceIdFor(WS, by.id, nonce);
    add({ t: 'space', id, audience: [...audience].sort(), nonce }, by.key);
    return id;
  };
  const say = (id: string, audience: string[], by: { key: Key }) => add({ t: 'space', id, audience: [...audience].sort() }, by.key);
  /** The clash of the op added last, found by its id: clashes are listed by the id of the op that lost (judging.ts), not in the order they came. */
  const lastClash = () => now().clashes.find((c) => c.lost === entries.at(-1)!.id);
  return { now, add, person, space, say, entries, personOf, O, lastClash, handover };
}

/** Three people besides the owner: Ann an admin, Bo and Cy members. */
function workspace() {
  const h = history();
  const [A, B, C] = [h.person(), h.person(), h.person()];
  h.add({ t: 'grant', group: 'workspace', who: A.id, role: 'admin' }, h.O.key);
  for (const p of [B, C]) h.add({ t: 'grant', group: 'workspace', who: p.id, role: 'member' }, h.O.key);
  return { h, A, B, C };
}

describe('the sealed marker (0073, Decided 15)', () => {
  it('is the owner’s word alone, said once', () => {
    const { h, A } = workspace();
    expect(h.now().sealed).toBe(false);
    h.add({ t: 'sealed' }, A.key);
    expect(h.now().sealed).toBe(false);
    expect(h.lastClash()).toMatchObject({ refused: 'ownersOnly' });
    h.add({ t: 'sealed' }, h.O.key);
    expect(h.now().sealed).toBe(true);
  });

  it('turns away, in a sealed workspace, a device that does not know it: its floor never below the marker’s protocol, nor the floor everywhere', () => {
    const before = { protocol: SEALED_PROTOCOL - 1, min: SEALED_PROTOCOL - 1 };
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true) }, before)).toBe(false);
    expect(minProtocolFor(true)).toBeGreaterThanOrEqual(SEALED_PROTOCOL);
    expect(minProtocolFor(true)).toBeGreaterThanOrEqual(minProtocolFor(false));
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true) }, { protocol: PROTOCOL, min: minProtocolFor(false) })).toBe(true);
  });

  it('before it, an audience changed by whoever may change it reads at once, as ever', () => {
    const { h, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.say(s, [B.id, C.id], h.O);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([B.id, C.id].sort());
    expect(h.now().proposed(s).size).toBe(0);
  });
});

describe('sealing on a reader’s word (0073, step 2b)', () => {
  it('whom someone who does not read a space adds waits for a reader’s yes, who then reads', () => {
    const { h, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.add({ t: 'sealed' }, h.O.key);
    // The owner, who does not read it, adds herself and Cy: a proposal.
    h.say(s, [B.id, C.id, h.O.id], h.O);
    const p = h.now();
    expect(p.spaces.get(s)?.audience).toEqual([B.id, C.id, h.O.id].sort());
    expect([...p.audienceReaders(s)]).toEqual([B.id]);
    expect([...p.proposed(s)].sort()).toEqual([C.id, h.O.id].sort());
    expect(p.mayRead(C.id, s)).toBe(false);
    // Cy cannot agree for herself: she does not read it, nor made it.
    h.say(s, [B.id, C.id, h.O.id], C);
    expect(h.now().proposed(s).size).toBe(2);
    // Bo, who reads it, agrees: everyone it names reads.
    h.say(s, [B.id, C.id, h.O.id], B);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([B.id, C.id, h.O.id].sort());
    expect(h.now().proposed(s).size).toBe(0);
    expect(h.now().mayRead(C.id, s)).toBe(true);
  });

  it('a reader who did not make a space agrees to its audience, but does not change it', () => {
    const { h, A, B, C } = workspace();
    const s = h.space(B, [B.id, C.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.say(s, [A.id, B.id, C.id], h.O);
    // Cy reads it and did not make it: a new audience of hers is not hers to say.
    h.say(s, [C.id], C);
    expect(h.lastClash()).toMatchObject({ refused: 'notTheirs' });
    h.say(s, [A.id, B.id, C.id], C);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([A.id, B.id, C.id].sort());
  });

  it('whom someone who does not read it takes away goes at once, and put back waits again', () => {
    const { h, B, C } = workspace();
    const s = h.space(B, [B.id, C.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.say(s, [B.id], h.O);
    expect([...h.now().audienceReaders(s)]).toEqual([B.id]);
    h.say(s, [B.id, C.id], h.O);
    expect([...h.now().audienceReaders(s)]).toEqual([B.id]);
    expect([...h.now().proposed(s)]).toEqual([C.id]);
  });

  it('a group widened by its admins is read at once: who is in a group is what they say', () => {
    const { h, A, B, C } = workspace();
    h.add({ t: 'grant', group: 'team', who: B.id, role: 'member' }, A.key);
    const s = h.space(B, ['group:team']);
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'grant', group: 'team', who: C.id, role: 'member' }, A.key);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([B.id, C.id].sort());
  });

  it('a genesis founded again says the marker and what readers agreed to, and is judged the same from it', () => {
    const { h, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.say(s, [B.id, C.id], h.O);
    const state = genesisStateOf(h.now());
    expect(state.sealed).toBe(true);
    expect(state.spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [B.id, C.id].sort(), by: B.id, agreed: [B.id] });
    const genesis = makeOp(WS, { t: 'genesis', state }, [], h.O.key);
    const p = evaluateInOrder(linearOrder([genesis]), { workspace: WS, pin: genesis.id, personOf: h.personOf });
    expect(p.sealed).toBe(true);
    expect([...p.audienceReaders(s)]).toEqual([B.id]);
    expect([...p.proposed(s)]).toEqual([C.id]);
  });

  it('founded again in the lost owner’s place, stays sealed: whom it names there reads once a reader who follows agrees (0740)', () => {
    const { h, A, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.say(s, [h.O.id, B.id, C.id], B);
    h.add({ t: 'sealed' }, h.O.key);
    // The owner lost their identity: Ann founds it again in their place.
    const state = foundedState(h.now(), A.id, h.O.id);
    expect(state.sealed).toBe(true);
    expect(state.spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [A.id, B.id, C.id].sort(), by: A.id, agreed: [B.id, C.id].sort() });
    const genesis = makeOp(WS, { t: 'genesis', state }, [], A.key);
    const p = evaluateInOrder(linearOrder([genesis]), { workspace: WS, pin: genesis.id, personOf: h.personOf });
    expect(p.sealed).toBe(true);
    expect([...p.proposed(s)]).toEqual([A.id]);
    // Founded alone by its owner, nothing waits: as it was.
    expect(foundedState(h.now(), h.O.id, null).spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [h.O.id, B.id, C.id].sort(), by: h.O.id });
  });
});

describe('readers only (0073, step 5)', () => {
  it('the owner reads, in a sealed workspace, only what names them; unsealed, everything, as ever (0110)', () => {
    const { h, B } = workspace();
    const s = h.space(B, [B.id]);
    expect(h.now().mayRead(h.O.id, s)).toBe(true);
    expect(h.now().can(h.O.id, 'readAll')).toBe(true);
    h.add({ t: 'sealed' }, h.O.key);
    expect(h.now().mayRead(h.O.id, s)).toBe(false);
    expect(h.now().can(h.O.id, 'readAll')).toBe(false);
    expect(h.now().mayRead(B.id, s)).toBe(true);
    const named = h.space(B, [B.id, h.O.id]);
    expect(h.now().mayRead(h.O.id, named)).toBe(true);
  });

  it('the owner as an audience (`owner`) is refused before the marker, and holds whoever is the owner after it', () => {
    const { h, A, B } = workspace();
    h.space(B, [B.id, 'owner']);
    expect(h.lastClash()).toMatchObject({ refused: 'other' });
    h.add({ t: 'sealed' }, h.O.key);
    const s = h.space(B, [B.id, 'owner']);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([B.id, h.O.id].sort());
    // The role handed on: the new owner reads it, the one before no longer.
    h.add(h.handover(h.O, A), h.O.key);
    expect([...h.now().audienceReaders(s)].sort()).toEqual([A.id, B.id].sort());
  });

  it('the rule is the owner’s word, in a sealed workspace alone, and only where it changes', () => {
    const unsealed = workspace().h;
    unsealed.add({ t: 'owner-reads', on: true }, unsealed.O.key);
    expect(unsealed.lastClash()).toMatchObject({ refused: 'other' });
    const { h, A } = workspace();
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'owner-reads', on: true }, A.key);
    expect(h.lastClash()).toMatchObject({ refused: 'ownersOnly' });
    expect(h.now().ownerReads).toBe(false);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    expect(h.now().ownerReads).toBe(true);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    expect(h.lastClash()).toMatchObject({ refused: 'alreadyDone' });
  });

  it('on, a space made after it is the owner’s to read at once; one there already is asked of its readers', () => {
    const { h, B, C } = workspace();
    const before = h.space(B, [B.id, C.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    const after = h.space(C, [C.id]);
    expect(h.now().spaces.get(after)?.audience).toEqual([C.id, 'owner'].sort());
    expect(h.now().mayRead(h.O.id, after)).toBe(true);
    // The one before: proposed, until one of its readers says yes.
    expect(h.now().mayRead(h.O.id, before)).toBe(false);
    expect([...h.now().proposed(before)]).toEqual([h.O.id]);
    h.say(before, [B.id, C.id, 'owner'], C);
    expect(h.now().mayRead(h.O.id, before)).toBe(true);
    expect(h.now().proposed(before).size).toBe(0);
  });

  it('a reader says no to what is proposed, saying what was agreed again: no one else may', () => {
    const { h, A, B, C } = workspace();
    const s = h.space(B, [B.id, C.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    // Ann does not read it: her no is not hers to say.
    h.say(s, [B.id, C.id], A);
    expect(h.lastClash()).toMatchObject({ refused: 'notTheirs' });
    h.say(s, [B.id, C.id], C);
    expect(h.now().spaces.get(s)).toEqual({ audience: [B.id, C.id].sort(), by: B.id });
    expect(h.now().proposed(s).size).toBe(0);
    expect(h.now().mayRead(h.O.id, s)).toBe(false);
  });

  it('off, the owner is taken from every space at once, but where they are named, or read it alone', () => {
    const { h, B } = workspace();
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    const ours = h.space(B, [B.id]);
    const named = h.space(B, [B.id, h.O.id]);
    const theirs = h.space(h.O, ['owner']);
    h.add({ t: 'owner-reads', on: false }, h.O.key);
    const p = h.now();
    expect(p.ownerReads).toBe(false);
    expect(p.spaces.get(ours)?.audience).toEqual([B.id]);
    expect(p.mayRead(h.O.id, ours)).toBe(false);
    expect(p.mayRead(h.O.id, named)).toBe(true);
    expect(p.spaces.get(theirs)?.audience).toEqual([h.O.id]);
    expect(p.mayRead(h.O.id, theirs)).toBe(true);
  });

  it('a genesis founded again says the rule; founded again by someone else, the owner as an audience waits for a reader’s yes', () => {
    const { h, A, B } = workspace();
    h.add({ t: 'sealed' }, h.O.key);
    h.add({ t: 'owner-reads', on: true }, h.O.key);
    const s = h.space(B, [B.id]);
    const state = genesisStateOf(h.now());
    expect(state.ownerReads).toBe(true);
    const genesis = makeOp(WS, { t: 'genesis', state }, [], h.O.key);
    const p = evaluateInOrder(linearOrder([genesis]), { workspace: WS, pin: genesis.id, personOf: h.personOf });
    expect(p.ownerReads).toBe(true);
    expect(p.mayRead(h.O.id, s)).toBe(true);
    const again = foundedState(h.now(), A.id, h.O.id);
    expect(again.ownerReads).toBe(true);
    expect(again.spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [B.id, 'owner'].sort(), by: A.id, agreed: [B.id] });
  });
});
