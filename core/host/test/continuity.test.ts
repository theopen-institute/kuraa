// Someone who goes on as a new identity (0686, 0689): the spaces still naming the lost one, proposed to whoever may
// change them, never carried over by themselves (0702, H5).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { continuesMessage, goesOnMessage, readRecord, sign, signRecord, type MemberRecord } from '../src/peers/records.js';
import { saidKey, saidLater } from '../src/peers/recordIndex.js';
import { continuing, goingOn, spacesToCarry } from '../src/peers/continuity.js';
import { evaluate, newSpace } from './policyOf.js';

const WS = 'ab'.repeat(16);
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') });
const [ada, bo, cy, dee] = [person(), person(), person(), person()];
const people = [ada, bo, cy, dee];
const hex = (p: { key: { publicKey: Buffer } }) => p.key.publicKey.toString('hex');
const personOf = (k: string) => people.find((p) => hex(p) === k)?.id ?? null;

describe('spaces of someone who goes on as a new identity (0702, H5)', () => {
  const entries: PolicyEntry[] = [];
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  const add = (op: PolicyOp, by: { key: ReturnType<typeof crypto.keyPair> }) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, by.key);
    entries.push(e);
    return e;
  };
  add({ t: 'genesis', state: firstState(ada.id) }, ada);
  for (const p of [bo, cy, dee]) add({ t: 'grant', group: 'workspace', who: p.id, role: 'member' }, ada);
  const made = newSpace(WS, dee.id, [bo.id, dee.id].sort());
  const SPACE = made.id;
  add(made, dee);
  // Bo lost his identity; Ada, an admin, says Cy goes on as him.
  const removal = add({ t: 'revoke', group: 'workspace', who: bo.id }, ada);
  const continues = { kind: 'continues', workspace: WS, subject: removal.id, person: cy.id, signer: hex(ada), at: 1 } as unknown as MemberRecord;
  const work = (me: { id: string }) => ({
    policy: async () => ({ policy: evaluate(entries, ctx()), me: me.id }),
    entries: async () => new Map(entries.map((e) => [e.id, e])),
    personOfKey: async (k: string) => personOf(k),
    records: async () => [continues],
    identityKey: async (id: string) => id,
  });

  it('are proposed to their maker, Cy in Bo’s place; to no one else who may not change them', async () => {
    expect(await spacesToCarry(work(dee))).toEqual([{ id: SPACE, audience: [cy.id, dee.id].sort() }]);
    expect(await spacesToCarry(work(cy))).toEqual([]);
  });
});

describe('an identity that says it goes on as another (1010)', () => {
  const pub = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
  const [ada, next, thief] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const device = crypto.keyPair();
  const [id, to, other] = [pub(ada), pub(next), 'ef'.repeat(32)];
  const said = (as: string, n: number, by = ada) =>
    signRecord({ kind: 'goes-on', workspace: WS, subject: id, person: as, personKey: pub(by), n, proof: sign(goesOnMessage(WS, id, as, n), by, 'identity') }, device);
  const work = (records: MemberRecord[]) => ({
    policy: async () => ({ policy: { role: (p: string) => (p === id ? 'member' : null) } as never, me: id }),
    records: async () => records, identityKey: async () => pub(ada),
  });

  it('by the word it signed last with the key it has now; as itself, not after all', async () => {
    expect(await goingOn(work([said(to, 2), said(other, 1)]))).toEqual(new Map([[id, to]]));
    expect(await goingOn(work([said(to, 2), said(other, 3, thief)]))).toEqual(new Map([[id, to]]));
    expect(await goingOn(work([said(to, 2), said(id, 3)]))).toEqual(new Map());
  });

  it('is continued by the other once it has left: by its own device’s word, or by its word and an admin’s', async () => {
    const continues = (as: string, by: { publicKey: Buffer; secretKey: Buffer }) =>
      signRecord({ kind: 'continues', workspace: WS, subject: id, person: as, signer: pub(by), proof: sign(continuesMessage(WS, id, as), by, 'device') }, by);
    const [adas, admins, members] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const persons = new Map([[pub(adas), id], [pub(admins), 'admin'], [pub(members), 'member']]);
    const left = (records: MemberRecord[]) => ({
      policy: async () => ({ policy: { role: (p: string) => (p === to || p === other ? 'member' : null), isAdmin: (p: string) => p === 'admin', isOwner: () => false, geneses: new Set(), counted: new Set() } as never, me: to }),
      entries: async () => new Map(), personOfKey: async (k: string) => persons.get(k) ?? null, records: async () => records, identityKey: async () => pub(ada),
    });
    const theirs = new Map([[to, id]]);
    expect(await continuing(left([continues(to, adas)]))).toEqual(theirs);
    expect(await continuing(left([said(to, 1), continues(to, admins)]))).toEqual(theirs);
    // An admin's word alone, of someone it said nothing of; a word signed with another key; and a member's.
    expect(await continuing(left([said(to, 1), continues(other, admins)]))).toEqual(new Map());
    expect(await continuing(left([said(to, 1, thief), continues(to, admins)]))).toEqual(new Map());
    expect(await continuing(left([said(to, 1), continues(to, members)]))).toEqual(new Map());
  });

  it('is read only as its key signed it, and one word of each identity’s is kept, the later', () => {
    const [first, second] = [said(to, 1), said(other, 2)];
    expect(readRecord(JSON.parse(JSON.stringify(first)))).toEqual(first);
    const { sig: _, by: _b, v: _v, ...body } = first;
    expect(readRecord(signRecord({ ...body, person: other }, device))).toBeNull();
    expect([saidKey(first) === saidKey(second), saidKey(first) === saidKey(said(to, 1, thief)), saidLater(second, first)]).toEqual([true, false, true]);
  });
});
