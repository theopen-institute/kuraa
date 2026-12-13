// The sealed marker and sealing on a reader's word (0073, *Decided* 15, step 2b): the owner alone seals a workspace;
// once sealed, an audience changed by someone who does not read its space takes away at once whom it removes, and
// adds whom it names only once a reader agrees, saying it again. Before the marker, as ever.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, spaceIdFor, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { foundedState, startStateOf } from '../src/peers/start.js';
import { minProtocolFor, PROTOCOL, protocolsMeet } from '../src/peers/link.js';
import { evaluate, startAfter } from './policyOf.js';

const WS = 'ab'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

function history() {
  const people: { key: Key; id: string }[] = [];
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
  const now = () => evaluate(entries, { workspace: WS, pin: entries[1]?.id ?? null, personOf });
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
  entries.push(startAfter(WS, add({ t: 'genesis', admins: [O.id], legacy: false }, O.key), O.key));
  /** A space of its maker's (a nonce of its own): its ID. */
  const space = (by: { key: Key; id: string }, audience: string[]) => {
    const nonce = crypto.randomBytes(16).toString('hex');
    const id = spaceIdFor(WS, by.id, nonce);
    add({ t: 'space', id, audience: [...audience].sort(), nonce }, by.key);
    return id;
  };
  const say = (id: string, audience: string[], by: { key: Key }) => add({ t: 'space', id, audience: [...audience].sort() }, by.key);
  return { now, add, person, space, say, entries, personOf, O };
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
    expect(h.now().clashes.at(-1)).toMatchObject({ why: 'refused', refused: 'ownersOnly' });
    h.add({ t: 'sealed' }, h.O.key);
    expect(h.now().sealed).toBe(true);
  });

  it('turns away, in a sealed workspace alone, a device that does not know it', () => {
    const before = { protocol: 24, min: 24 };
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(false) }, before)).toBe(true);
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true) }, before)).toBe(false);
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
    expect(h.now().clashes.at(-1)).toMatchObject({ refused: 'notTheirs' });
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

  it('a fresh start says the marker and what readers agreed to, and is judged the same from it', () => {
    const { h, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.add({ t: 'sealed' }, h.O.key);
    h.say(s, [B.id, C.id], h.O);
    const state = startStateOf(h.now());
    expect(state.sealed).toBe(true);
    expect(state.spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [B.id, C.id].sort(), by: B.id, agreed: [B.id] });
    const start = makeOp(WS, { t: 'start', from: h.entries[0]!.id, state }, [h.entries[0]!.id], h.O.key);
    const p = evaluateInOrder(linearOrder([h.entries[0]!, start]), { workspace: WS, pin: start.id, personOf: h.personOf });
    expect(p.sealed).toBe(true);
    expect([...p.audienceReaders(s)]).toEqual([B.id]);
    expect([...p.proposed(s)]).toEqual([C.id]);
  });

  it('founded again in the lost owner’s place, stays sealed: whom it names there reads once a reader who follows agrees (0739)', () => {
    const { h, A, B, C } = workspace();
    const s = h.space(B, [B.id]);
    h.say(s, [h.O.id, B.id, C.id], B);
    h.add({ t: 'sealed' }, h.O.key);
    // The owner lost their identity: Ann founds it again in their place.
    const state = foundedState(h.now(), A.id, h.O.id);
    expect(state.sealed).toBe(true);
    expect(state.spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [A.id, B.id, C.id].sort(), by: A.id, agreed: [B.id, C.id].sort() });
    const genesis = makeOp(WS, { t: 'genesis', admins: [A.id], legacy: false }, [], A.key);
    const start = makeOp(WS, { t: 'start', from: genesis.id, state }, [genesis.id], A.key);
    const p = evaluateInOrder(linearOrder([genesis, start]), { workspace: WS, pin: start.id, personOf: h.personOf });
    expect(p.sealed).toBe(true);
    expect([...p.proposed(s)]).toEqual([A.id]);
    // Founded alone by its owner, nothing waits: as it was.
    expect(foundedState(h.now(), h.O.id, null).spaces.find(([id]) => id === s)?.[1]).toEqual({ audience: [h.O.id, B.id, C.id].sort(), by: h.O.id });
  });
});
