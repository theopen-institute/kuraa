// Someone who goes on as a new identity (0686, 0689): the spaces still naming the lost one, proposed to whoever may
// change them, never carried over by themselves (0702, H5).
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import type { MemberRecord } from '../src/peers/records.js';
import { spacesToCarry } from '../src/peers/continuity.js';
import { evaluate, startAfter } from './policyOf.js';

const WS = 'ab'.repeat(16);
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') });
const [ada, bo, cy, dee] = [person(), person(), person(), person()];
const people = [ada, bo, cy, dee];
const hex = (p: { key: { publicKey: Buffer } }) => p.key.publicKey.toString('hex');
const personOf = (k: string) => people.find((p) => hex(p) === k)?.id ?? null;

describe('spaces of someone who goes on as a new identity (0702, H5)', () => {
  const entries: PolicyEntry[] = [];
  const ctx = () => ({ workspace: WS, pin: entries[1]?.id ?? null, personOf });
  const add = (op: PolicyOp, by: { key: ReturnType<typeof crypto.keyPair> }) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, by.key);
    entries.push(e);
    return e;
  };
  entries.push(startAfter(WS, add({ t: 'genesis', admins: [ada.id], legacy: false }, ada), ada.key));
  for (const p of [bo, cy, dee]) add({ t: 'grant', group: 'workspace', who: p.id, role: 'member' }, ada);
  const SPACE = '12'.repeat(16);
  add({ t: 'space', id: SPACE, audience: [bo.id, dee.id].sort() }, dee);
  // Bo lost his identity; Ada, an admin, says Cy goes on as him.
  const removal = add({ t: 'revoke', group: 'workspace', who: bo.id }, ada);
  const continues = { kind: 'continues', workspace: WS, subject: removal.id, person: cy.id, signer: hex(ada), at: 1 } as unknown as MemberRecord;
  const work = (me: { id: string }) => ({
    policy: async () => ({ policy: evaluate(entries, ctx()), me: me.id }),
    entries: async () => new Map(entries.map((e) => [e.id, e])),
    personOfKey: async (k: string) => personOf(k),
    records: async () => [continues],
  });

  it('are proposed to their maker, Cy in Bo’s place; to no one else who may not change them', async () => {
    expect(await spacesToCarry(work(dee))).toEqual([{ id: SPACE, audience: [cy.id, dee.id].sort() }]);
    expect(await spacesToCarry(work(cy))).toEqual([]);
  });
});
