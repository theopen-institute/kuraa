// The log begun again in place (1020): the writer makes a genesis that goes on from the pinned one, carrying the
// policy's state; every device that reads it goes on under it by itself, and the log of before is let go of.
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { another, clean, found, give, grant, hex, letIn, meet, removeP, revokeBy, role, someone, type Dev, type P } from './policySim.js';
import { parentsFirst } from '../src/peers/intake.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOGS_BEFORE, NOT_ALL_PLACED, NOT_THE_WRITER } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';
import { Reacting, type ReactingWork } from '../src/peers/reacting.js';

afterEach(clean);

const kinds = async (d: Dev) => {
  const out: Record<string, number> = {};
  for (const r of await d.id.records()) out[r.kind] = (out[r.kind] ?? 0) + 1;
  return out;
};
/** What a device is to make again, made as the policy next changes (Reacting.makeAgain). */
const makeAgain = (d: Dev) => new Reacting({
  joining: () => false, closing: () => false, log: () => undefined, membersChanged: async () => undefined,
  policy: async () => ({ policy: await d.id.policy(), me: d.p.id }),
  toMakeAgain: () => d.id.toMakeAgain(), madeAgain: (made: number) => d.id.madeAgain(made),
  adminOp: (op: never) => d.id.adminOp(op, d.key as never),
  makeSpace: (op: { id: string; audience: string[]; nonce?: string }) => d.id.makeSpace(op.id, op.audience, d.key as never, op.nonce),
} as unknown as ReactingWork)['makeAgain']();
const roles = async (d: Dev, people: P[]) => Promise.all(people.map((p) => role(d, p)));
const all = async (devices: Dev[]) => { for (let i = 0; i < 3; i++) for (const a of devices) for (const b of devices) await meet(a, b); };

/** Ada's workspace: her laptop (the writer) and phone, Bo an admin, Cy a member, Dee let in and taken out; all settled. */
async function workspace() {
  const [ada, bo, cy, dee] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Dee')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  const dees = (await letIn(laptop, dee))!;
  await removeP(laptop, dee);
  await laptop.cp.writeNow();
  const devices = [laptop, phone, bos, cys];
  await all(devices);
  return { ada, bo, cy, dee, laptop, phone, bos, cys, dees, devices, people: [ada, bo, cy, dee] };
}

describe('the log begun again in place (1020)', () => {
  it('tidied: every device goes on under the new genesis by itself, everyone as they were, the log of before let go of', async () => {
    const w = await workspace();
    const was = await w.laptop.id.pin();
    const before = await roles(w.laptop, w.people);
    expect(before).toEqual(['admin', 'admin', 'member', null]);
    const secrets = await Promise.all(w.devices.map(async (d) => (await d.id.workspace())!.secret));
    expect((await kinds(w.laptop)).policy).toBeGreaterThan(5);
    const pin0 = (await w.laptop.id.pin())!;
    const listed = { genesis: pin0, records: await w.phone.id.records() };
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    expect(await w.laptop.id.pin()).toBe(genesis);
    // Told as the same workspace's by a device on either side of it (1029: what your list says), never by an id alone.
    expect(await w.laptop.id.sameLog(listed)).toBe(true);
    expect(await w.phone.id.sameLog({ genesis, records: await w.laptop.id.records() })).toBe(true);
    expect(await w.phone.id.sameLog({ genesis: 'ab'.repeat(32), records: [] })).toBe(false);
    // The log of before is kept beside, as signed, in a file of its own: every operation and checkpoint it held.
    const kept = JSON.parse(readFileSync(join((w.laptop.id as unknown as { stateDir: string }).stateDir, 'shared', LOGS_BEFORE, `${pin0}.json`), 'utf8')) as { genesis: string; goesOn: string; records: { kind: string }[] };
    expect(kept).toMatchObject({ genesis: pin0, goesOn: genesis });
    expect(kept.records.filter((r) => r.kind === 'policy').length).toBeGreaterThan(4);
    expect(kept.records.some((r) => r.kind === 'checkpoint')).toBe(true);
    // The laptop holds its genesis and the one before (kept for a device away across several), and no checkpoint of before.
    expect(await kinds(w.laptop)).toMatchObject({ policy: 2 });
    expect((await kinds(w.laptop)).checkpoint).toBeUndefined();
    await w.laptop.cp.writeNow();
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await roles(d, w.people), d.label).toEqual(before);
      expect((await d.id.policy()).owner, d.label).toBe(w.ada.id);
      expect((await kinds(d)).policy, d.label).toBe(2);
      expect((await d.id.workspace())!.secret, d.label).toBe(secrets[w.devices.indexOf(d)]);
      const read = await d.id.settled();
      expect({ writer: read.writer, tail: read.tail.length, waitingFor: read.waitingFor }, d.label).toEqual({ writer: hex(w.laptop.key), tail: 0, waitingFor: null });
    }
    // Whoever was out is out, with what still counts of theirs.
    expect((await w.bos.id.policy()).out.people.has(w.dee.id)).toBe(true);
    expect(genesis).not.toBe(was);
    // And it goes on: a change made after counts on every device.
    await removeP(w.bos, w.cy);
    await all(w.devices);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    for (const d of [w.laptop, w.phone, w.bos]) expect(await role(d, w.cy), d.label).toBeNull();
    // Someone new is let in under it.
    const eve = someone('Eve');
    const eves = (await letIn(w.bos, eve))!;
    await all([...w.devices, eves]);
    expect(await role(w.laptop, eve)).toBe('member');
    expect(await eves.id.pin()).toBe(genesis);
  });

  it('only the writer begins again; a genesis by anyone else that says it goes on is followed by no one', async () => {
    const w = await workspace();
    const pin = await w.laptop.id.pin();
    await expect(w.phone.id.beginInPlace(w.phone.key as never)).rejects.toThrow(NOT_THE_WRITER);
    await expect(w.bos.id.beginInPlace(w.bos.key as never)).rejects.toThrow(NOT_THE_WRITER);
    // Bo's changed app makes one all the same, himself the owner in it.
    const state = (await w.bos.id.policy()).state!(pin!);
    const forged = await (w.bos.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making.makePolicy({ t: 'genesis', state: { ...state, owner: w.bo.id, at: pin } }, w.bos.key);
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(pin);
      expect((await d.id.policy()).owner, d.label).toBe(w.ada.id);
    }
    expect((await w.laptop.id.records()).some((r) => r.subject === forged)).toBe(true);
  });

  it('a device that was away goes on as it comes back; what it made under the genesis of before is not kept, nor taken again', async () => {
    const w = await workspace();
    // Cy's device, away: Bo makes a change it never sees, and Cy's makes one of its own (a space), unsent.
    const online = [w.laptop, w.phone, w.bos];
    await grant(w.laptop, w.cy, 'admin');
    await all(online);
    await w.laptop.cp.writeNow();
    await all(online);
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(online);
    await w.cys.id.makeSpace('ab'.repeat(16), [w.cy.id], w.cys.key as never).catch(() => undefined);
    const stale = (await kinds(w.cys)).policy!;
    await all(w.devices);
    expect(await w.cys.id.pin()).toBe(genesis);
    expect(await role(w.cys, w.cy)).toBe('admin');
    expect((await kinds(w.cys)).policy).toBe(2);
    // Nothing of before came back to those that had gone on, though Cy's device passed all it held.
    expect(stale).toBeGreaterThan(1);
    for (const d of online) expect((await kinds(d)).policy, d.label).toBe(2);
    await give(w.cys, w.laptop);
    expect((await kinds(w.laptop)).policy).toBe(2);
  });

  it('tidied by the owner on the primary device: what was not placed yet is placed first, and nothing begins again by itself after', async () => {
    const w = await workspace();
    const was = (await w.laptop.id.pin())!;
    const before = await roles(w.laptop, w.people);
    const cp = new Checkpointing({ identity: w.laptop.id, self: () => w.laptop.self, signing: async () => w.laptop.key as never, mayWrite: () => true, told: async () => undefined, log: () => undefined });
    // Something not placed yet: placed as the log is tidied.
    await removeP(w.bos, w.cy);
    await meet(w.bos, w.laptop);
    const genesis = await cp.beginAgain();
    expect(genesis).not.toBe(was);
    expect(await w.laptop.id.pin()).toBe(genesis);
    expect((await kinds(w.laptop)).policy).toBe(2);
    // Not again by itself.
    await cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(genesis);
    await all(w.devices);
    for (const d of [w.laptop, w.phone, w.bos]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await roles(d, w.people), d.label).toEqual([before[0], before[1], null, null]);
    }
  });

  it('a beginning whose state is not what this device works out from the log is followed all the same, and said for a week (1059, changing the audit of 24 December)', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    const read = await w.laptop.id.settled();
    const good = (await w.laptop.id.policy()).state!(pin);
    // The owner's device reads the log otherwise (another version, say): Dee, taken out, an admin, at the chain's end.
    const groups = good.groups.map(([g, list]) => [g, g === 'workspace' ? [...list, [w.dee.id, 'admin'] as [string, 'admin']].sort((a, b) => (a[0] < b[0] ? -1 : 1)) : list]) as typeof good.groups;
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const other = await making.makePolicy({ t: 'genesis', state: { ...good, groups, at: read.chain.at(-1)!.id } }, w.laptop.key);
    await all(w.devices);
    // Every device goes on under it, as one: none stays behind, bringing in no one's work.
    for (const d of [w.phone, w.bos, w.cys]) {
      expect(await d.id.pin(), d.label).toBe(other);
      expect(await role(d, w.dee), d.label).toBe('admin');
      const said = await d.id.begunSaid();
      expect(said.disagreed, d.label).toBe(true);
      expect(said.differs, d.label).toBeUndefined();
      expect((await d.id.begunSaid(Date.now() + 8 * 24 * 3600_000)).disagreed, d.label).toBeUndefined();
    }
  });

  it('a device away across two beginnings walks forward through them: each genesis is kept and passed on (the audit of 24 December, 2)', async () => {
    const w = await workspace();
    const first = (await w.laptop.id.pin())!;
    const there = [w.laptop, w.phone, w.bos];
    await w.laptop.id.beginInPlace(w.laptop.key as never);
    await all(there);
    await w.laptop.cp.writeNow();
    await all(there);
    const second = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await all(there);
    await grant(w.laptop, w.cy, 'admin');
    await w.laptop.cp.writeNow();
    await all(there);
    expect(await w.cys.id.pin()).toBe(first);
    // Cy's device meets one that went through both, not the writer.
    for (let i = 0; i < 4; i++) await meet(w.bos, w.cys);
    expect(await w.cys.id.pin()).toBe(second);
    expect(await role(w.cys, w.cy)).toBe('admin');
  });

  it('a genesis that goes on without saying where the state stood is not one; nor is one followed that a key once the owner\u2019s signed (1)', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    const good = (await w.laptop.id.policy()).state!(pin);
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    await making.makePolicy({ t: 'genesis', state: { ...good, owner: w.bo.id } }, w.laptop.key);
    await all(w.devices);
    for (const d of w.devices) expect(await d.id.pin(), d.label).toBe(pin);
  });

  it('a state that stood earlier in the log is not one to begin again from: followed by no device that holds the log', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    await removeP(w.laptop, w.bo);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    const read = await w.laptop.id.settled();
    // The writer's changed app: the state as it stood a checkpoint ago, Bo still in.
    const { stateBegun } = await import('../src/peers/policyOrder.js');
    const then = stateBegun(await w.laptop.id.records(), (await w.laptop.id.workspace())!.id, pin, read, read.chain.length - 1)!;
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    await making.makePolicy({ t: 'genesis', state: { ...then, at: read.chain.at(-2)!.id } }, w.laptop.key);
    await all(w.devices);
    for (const d of [w.phone, w.cys]) {
      expect(await d.id.pin(), d.label).toBe(pin);
      expect(await role(d, w.bo), d.label).toBeNull();
      expect((await d.id.begunSaid()).differs, d.label).toBe(true);
    }
  });

  it('begun again only with all placed; by hand, what is held is placed first (the audit of 24 December, the tail)', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    await removeP(w.bos, w.cy);
    await meet(w.bos, w.laptop);
    await expect(w.laptop.id.beginInPlace(w.laptop.key as never)).rejects.toThrow(NOT_ALL_PLACED);
    expect(await w.laptop.id.pin()).toBe(pin);
    const genesis = await w.laptop.cp.beginAgain();
    await all(w.devices);
    for (const d of [w.laptop, w.phone, w.bos]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await role(d, w.cy), d.label).toBeNull();
    }
    expect((await w.laptop.id.begunSaid()).begun).toBeUndefined();
  });

  it('someone let in on a device the primary device had not heard from as it tidied is in again: the device that let them in makes their place again, and its own changes (1059)', async () => {
    const w = await workspace();
    const eve = someone('Eve');
    // Ada's phone, away from the laptop, lets Eve in by a link and makes Cy an admin; the laptop tidies the record.
    const eves = (await letIn(w.phone, eve))!;
    await grant(w.phone, w.cy, 'admin');
    expect(await role(w.phone, eve)).toBe('member');
    const genesis = await w.laptop.cp.beginAgain();
    await meet(w.laptop, w.phone);
    expect(await w.phone.id.pin()).toBe(genesis);
    expect(await role(w.phone, eve)).toBeNull();
    expect((await w.phone.id.begunSaid()).begun?.mine).toBe(2);
    // What the phone is to make again, as the policy next changes (Reacting.makeAgain): made as an admin's operations.
    const again = await w.phone.id.toMakeAgain();
    expect(again).toEqual([{ t: 'grant', group: 'workspace', who: eve.id, role: 'member' }, { t: 'grant', group: 'workspace', who: w.cy.id, role: 'admin' }]);
    await makeAgain(w.phone);
    expect(await w.phone.id.toMakeAgain()).toEqual([]);
    expect((await w.phone.id.begunSaid()).begun).toBeUndefined();
    await all([...w.devices, eves]);
    await w.laptop.cp.writeNow();
    await all([...w.devices, eves]);
    for (const d of [w.laptop, w.phone, w.bos, eves]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await role(d, eve), d.label).toBe('member');
      expect(await role(d, w.cy), d.label).toBe('admin');
    }
  });

  it('away across two beginnings, a device makes again what it lost at the first, and what it lost at each is said until it has (1065)', async () => {
    const w = await workspace();
    const eve = someone('Eve');
    const eves = (await letIn(w.phone, eve))!;
    await w.laptop.cp.beginAgain();
    const genesis = await w.laptop.cp.beginAgain();
    await meet(w.laptop, w.phone);
    expect(await w.phone.id.pin()).toBe(genesis);
    expect(await role(w.phone, eve)).toBeNull();
    expect((await w.phone.id.begunSaid()).begun?.mine).toBe(1);
    await makeAgain(w.phone);
    expect((await w.phone.id.begunSaid()).begun).toBeUndefined();
    await all([...w.devices, eves]);
    for (const d of [w.laptop, w.phone, w.bos, eves]) expect(await role(d, eve), d.label).toBe('member');
  });

  it('a private folder made while the record was begun again is made again with its readers, before its rule, and its readers as last said (1065)', async () => {
    const w = await workspace();
    const space = await w.bos.id.newSpace([w.bo.id, w.cy.id], w.bos.key as never);
    await w.bos.id.adminOp({ t: 'perm', path: 'diary/', read: [w.bo.id, w.cy.id].sort(), space }, w.bos.key as never);
    await w.bos.id.makeSpace(space, [w.bo.id], w.bos.key as never);
    await w.laptop.cp.beginAgain();
    await meet(w.laptop, w.bos);
    expect((await w.bos.id.policy()).mayRead(w.bo.id, space)).toBe(false);
    await makeAgain(w.bos);
    await all(w.devices);
    for (const d of w.devices) {
      const policy = await d.id.policy();
      expect(policy.mayRead(w.bo.id, space), d.label).toBe(true);
      expect(policy.mayRead(w.cy.id, space), d.label).toBe(false);
      expect(policy.readFor('diary/monday.md')?.space, d.label).toBe(space);
    }
  });

  it('tells a link from before the record was begun again from one of another workspace by its ID (1065)', async () => {
    const w = await workspace();
    const was = (await w.laptop.id.pin())!;
    expect(await w.bos.id.genesisStands(was)).toBe('here');
    const genesis = await w.laptop.cp.beginAgain();
    // Not heard of yet: told apart once let in by it.
    expect(await w.bos.id.genesisStands(genesis)).toBe('other');
    await w.laptop.cp.beginAgain();
    await all(w.devices);
    for (const g of [was, genesis]) expect(await w.bos.id.genesisStands(g)).toBe('ended');
    expect(await w.bos.id.genesisStands('ab'.repeat(32))).toBe('other');
  });

  it('a reader\u2019s change the writer left unplaced as it began again counts for nothing after, and is said on the device that made it', async () => {
    const w = await workspace();
    const space = await w.laptop.id.newSpace([w.ada.id, w.bo.id, w.cy.id], w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    // Ada takes Cy out on her phone; every device holds it, and the laptop, the writer, has not placed it.
    await w.phone.id.makeSpace(space, [w.ada.id, w.bo.id], w.phone.key as never);
    await all(w.devices);
    for (const d of w.devices) expect((await d.id.policy()).audienceReaders(space).has(w.cy.id), d.label).toBe(false);
    // The laptop's changed app begins again all the same: the state at the chain's end, as every device checks it.
    const pin = (await w.laptop.id.pin())!;
    const read = await w.laptop.id.settled();
    expect(read.tail.length).toBeGreaterThan(0);
    const { stateBegun } = await import('../src/peers/policyOrder.js');
    const state = stateBegun(await w.laptop.id.records(), (await w.laptop.id.workspace())!.id, pin, read)!;
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const genesis = await making.makePolicy({ t: 'genesis', state: { ...state, at: read.chain.at(-1)!.id } }, w.laptop.key);
    await all(w.devices);
    for (const d of [w.phone, w.bos]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect((await d.id.policy()).audienceReaders(space).has(w.cy.id), d.label).toBe(true);
    }
    expect((await w.phone.id.begunSaid()).begun?.mine).toBe(1);
  });

  it('a beginning that names a reader of a sealed space is given nothing of it by a device that did not know them to read it, until its person agrees (1039)', async () => {
    const w = await workspace();
    // A space of Bo's and Cy's, which Ada, the owner, does not read.
    const space = await w.bos.id.newSpace([w.bo.id, w.cy.id], w.bos.key as never);
    await all(w.devices);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    for (const d of w.devices) expect((await d.id.policy()).audienceReaders(space).has(w.ada.id), d.label).toBe(false);
    // Cy's device away while the laptop confirms more. Then whoever holds the laptop begins the log again, its state
    // saying Ada reads the space, with nothing left for its readers to agree to.
    const there = [w.laptop, w.phone, w.bos];
    await grant(w.laptop, w.cy, 'admin');
    await w.laptop.cp.writeNow();
    await all(there);
    const pin = (await w.laptop.id.pin())!;
    const read = await w.laptop.id.settled();
    const good = (await w.laptop.id.policy()).state!(pin);
    const spaces = good.spaces.map(([id, x]) => (id === space ? [id, { ...x, audience: [...x.audience, w.ada.id].sort() }] : [id, x])) as typeof good.spaces;
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const forged = await making.makePolicy({ t: 'genesis', state: { ...good, spaces, at: read.chain.at(-1)!.id } }, w.laptop.key);
    const record = (await w.laptop.id.records()).filter((r) => r.subject === forged);
    // Bo's device, which holds the log, follows it and says it reads otherwise (1059). Cy's, behind, has only the
    // writer's word, and follows.
    await w.bos.id.takeRecords(JSON.parse(JSON.stringify(record)));
    expect(await w.bos.id.pin()).toBe(forged);
    expect(pin).not.toBe(forged);
    expect((await w.bos.id.begunSaid()).disagreed).toBe(true);
    await w.cys.id.takeRecords(JSON.parse(JSON.stringify(record)));
    expect(await w.cys.id.pin()).toBe(forged);
    // To its policy Ada reads the space, agreed to. The device gives her nothing of it all the same.
    expect((await w.cys.id.policy()).audienceReaders(space).has(w.ada.id)).toBe(true);
    expect((await w.cys.id.policy()).proposed(space).size).toBe(0);
    expect([...((await w.cys.id.withheldReaders()).get(space) ?? [])]).toEqual([w.ada.id]);
    // So does Bo's, which followed knowing she did not read it.
    expect([...((await w.bos.id.withheldReaders()).get(space) ?? [])]).toEqual([w.ada.id]);
    // Until Cy agrees, on that device.
    await w.cys.id.agree(space, w.cys.key as never);
    expect((await w.cys.id.withheldReaders()).size).toBe(0);
  });

  it('a true beginning withholds from no one on a device that holds the log (1039)', async () => {
    const w = await workspace();
    await w.bos.id.newSpace([w.bo.id, w.cy.id], w.bos.key as never);
    await all(w.devices);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    const genesis = await w.laptop.cp.beginAgain();
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect((await d.id.withheldReaders()).size, d.label).toBe(0);
    }
  });

  it('a beginning less sealed than the policy held is followed by no device, behind or not (the third audit)', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    expect((await w.cys.id.policy()).sealed).toBe(true);
    // Cy's device away while the laptop confirms more; then the writer's changed app says the workspace is not sealed.
    const there = [w.laptop, w.phone, w.bos];
    await grant(w.laptop, w.cy, 'admin');
    await w.laptop.cp.writeNow();
    await all(there);
    const read = await w.laptop.id.settled();
    const { sealed: _sealed, ownerReads: _reads, sealedRefs: _refs, ...open } = (await w.laptop.id.policy()).state!(pin);
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const forged = await making.makePolicy({ t: 'genesis', state: { ...open, at: read.chain.at(-1)!.id } }, w.laptop.key);
    const record = (await w.laptop.id.records()).filter((r) => r.subject === forged);
    await w.cys.id.takeRecords(JSON.parse(JSON.stringify(record)));
    expect(await w.cys.id.pin()).toBe(pin);
    expect((await w.cys.id.policy()).sealed).toBe(true);
    expect((await w.cys.id.begunSaid()).differs).toBe(true);
  });

  it('a log from before protocol 34 is begun again once by its writer, with all of it placed; one founded since is not', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    // Founded since: nothing begins again as the writer looks.
    expect(await w.laptop.id.fromBefore()).toBe(false);
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(pin);
    // As the carry leaves a device that held checkpoints of before (beginLogAgain): its mark.
    writeFileSync(join((w.laptop.id as unknown as { stateDir: string }).stateDir, 'shared', 'log-from-before'), '');
    expect(await w.laptop.id.fromBefore()).toBe(true);
    for (const d of [w.phone, w.bos, w.cys]) await w.laptop.id.metNow(d.self);
    await removeP(w.bos, w.cy);
    await meet(w.bos, w.laptop);
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(pin);
    await w.laptop.cp.writeNow();
    const genesis = (await w.laptop.id.pin())!;
    expect(genesis).not.toBe(pin);
    expect(await w.laptop.id.fromBefore()).toBe(false);
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(genesis);
    await all([w.laptop, w.phone, w.bos]);
    for (const d of [w.phone, w.bos]) expect(await d.id.pin(), d.label).toBe(genesis);
  });
});

describe('a primary device left behind by its own device signing in again (1044)', () => {
  it('say so to the owner\u2019s other device, with the key to sign out; signed out, that device takes its place and settles what waited', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    const phone = await another(laptop, 'Ada-2');
    await all([laptop, phone]);
    // The phone is the primary device, as it opened first.
    expect(await phone.cp.takeTerm()).toBe(true);
    await all([laptop, phone]);
    // Away, it is waited for, and nothing more is said: its device signs with that key still.
    expect(await laptop.cp.settling()).toMatchObject({ writer: 'elsewhere', ownersOther: true });
    expect(await laptop.cp.settling()).not.toHaveProperty('writerGone');
    // It signs in again: a new key vouched for, the one before never signed out (as a join that failed left it).
    const before = hex(phone.key);
    const again = crypto.keyPair();
    await phone.id.signsWith(again as never);
    await phone.id.vouch(ada.person, again as never, { box: 'cd'.repeat(32) });
    const bos = (await letIn(laptop, bo))!;
    await all([laptop, phone, bos]);
    // Nothing settles, and no rule ends the term: the key is Ada's still. Her laptop is told which it is; Bo's not.
    const waiting = await laptop.cp.settling();
    expect(waiting).toMatchObject({ writer: 'elsewhere', ownersOther: true, writerGone: before });
    expect(waiting).not.toHaveProperty('canTake');
    expect(waiting.unmovedSince).not.toBeNull();
    expect(await laptop.cp.takeTerm()).toBe(false);
    expect(await bos.cp.settling()).not.toHaveProperty('writerGone');
    // Signed out by her identity, the term is vacant: the laptop takes it where she says, and what waited is placed.
    await revokeBy(laptop, { publicKey: Buffer.from(before, 'hex') } as never);
    expect(await laptop.cp.settling()).toMatchObject({ canTake: true });
    expect(await laptop.cp.settling()).not.toHaveProperty('writerGone');
    expect(await laptop.cp.takeTerm()).toBe(true);
    const settled = await laptop.cp.settling();
    expect(settled).toMatchObject({ writer: 'here', unmovedSince: null });
    await all([laptop, phone, bos]);
    expect(await role(bos, bo)).toBe('member');
  });
});

describe('the full audit of 24 December (1020)', () => {
  /** Ada's laptop and phone and Bo's device, no checkpoint written yet: as devices stand after the update to protocol 34. */
  async function apart() {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await all([laptop, phone, bos]);
    return { ada, bo, laptop, phone, bos, devices: [laptop, phone, bos] };
  }

  it('1: of several devices of the owner\u2019s only the one that made the genesis becomes the writer by itself; another where its person says; an owner\u2019s one device by itself', async () => {
    const w = await apart();
    expect(await w.phone.cp.writeNow()).toBeNull();
    expect(await w.phone.cp.settling()).toMatchObject({ writer: 'none', canTake: true });
    expect(await w.bos.cp.settling()).not.toHaveProperty('canTake');
    expect(await w.phone.cp.takeTerm()).toBe(true);
    await all(w.devices);
    expect(await w.laptop.cp.settling()).toMatchObject({ writer: 'elsewhere' });
    expect(await w.laptop.cp.settling()).not.toHaveProperty('canTake');
    expect(await w.laptop.cp.takeTerm()).toBe(false);
    // The device that founded it goes on by itself, the phone beside it or not.
    const v = await apart();
    expect(await v.laptop.cp.writeNow()).not.toBeNull();
    await all(v.devices);
    expect(await v.phone.cp.settling()).not.toHaveProperty('canTake');
    // The writer signed out: the one device left is the writer by itself.
    await revokeBy(v.phone, v.laptop.key);
    expect(await v.phone.cp.writeNow()).toMatchObject({ appoints: { n: 2 } });
  });

  it('1: two of the owner\u2019s devices each began a chain apart; a beginning by one is followed by the other, and by a device that reads the other\u2019s chain', async () => {
    const w = await apart();
    // Each said to, apart.
    await w.laptop.cp.takeTerm();
    await w.phone.cp.takeTerm();
    expect((await w.phone.id.settled()).writer).toBe(hex(w.phone.key));
    // Bo's reads the phone's chain as the chain.
    await meet(w.phone, w.bos);
    expect((await w.bos.id.settled()).writer).toBe(hex(w.phone.key));
    const genesis = await w.laptop.cp.beginAgain();
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await d.id.begunSaid(), d.label).toEqual({});
      expect(await role(d, w.bo), d.label).toBe('member');
    }
  });

  it('1: each began the log again apart: every device ends under the one with the lesser ID, and the workspace goes on', async () => {
    const w = await apart();
    // Each said to, apart.
    await w.laptop.cp.takeTerm();
    await w.phone.cp.takeTerm();
    const a = await w.laptop.cp.beginAgain();
    await meet(w.laptop, w.bos);
    const b = await w.phone.cp.beginAgain();
    expect(a).not.toBe(b);
    const least = a < b ? a : b;
    // What the device that ends under the other's had made under its own is said as not kept, placed or not.
    const [loser, under] = a < b ? [w.phone, b] : [w.laptop, a];
    expect(await loser.id.pin()).toBe(under);
    await letIn(loser, someone('Fay'));
    await loser.cp.writeNow();
    await all(w.devices);
    for (const d of w.devices) expect(await d.id.pin(), d.label).toBe(least);
    expect((await loser.id.begunSaid()).begun?.mine).toBeGreaterThan(0);
    const eve = someone('Eve');
    const eves = (await letIn(w.laptop, eve))!;
    await w.laptop.cp.writeNow();
    await w.phone.cp.writeNow();
    await all([...w.devices, eves]);
    await w.laptop.cp.writeNow();
    await w.phone.cp.writeNow();
    await all([...w.devices, eves]);
    for (const d of [...w.devices, eves]) {
      expect(await role(d, eve), d.label).toBe('member');
      const read = await d.id.settled();
      expect({ tail: read.tail.length, waitingFor: read.waitingFor }, d.label).toEqual({ tail: 0, waitingFor: null });
    }
  });

  it('2: a log from before protocol 34 is not begun again by itself until every device in has been met since; by hand it is', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    writeFileSync(join((w.laptop.id as unknown as { stateDir: string }).stateDir, 'shared', 'log-from-before'), '');
    await w.laptop.id.metNow(w.phone.self);
    await w.laptop.id.metNow(w.bos.self);
    expect(await w.laptop.id.metAll()).toBe(false);
    await w.laptop.cp.writeNow();
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(pin);
    await w.laptop.id.metNow(w.cys.self);
    expect(await w.laptop.id.metAll()).toBe(true);
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.pin()).not.toBe(pin);
    // By hand, whoever has been met.
    const v = await workspace();
    writeFileSync(join((v.laptop.id as unknown as { stateDir: string }).stateDir, 'shared', 'log-from-before'), '');
    const was = await v.laptop.id.pin();
    expect(await v.laptop.cp.beginAgain()).not.toBe(was);
  });

  it('3: an operation that can never be placed (a parent no one holds) does not stop the log beginning again', async () => {
    const w = await workspace();
    const before = new Set((await w.phone.id.records()).map((r) => r.sig));
    await grant(w.phone, w.cy, 'admin');
    const first = new Set((await w.phone.id.records()).map((r) => r.sig));
    await grant(w.phone, w.cy, 'member');
    // The laptop is sent the second and never the first.
    await w.laptop.id.takeRecords(JSON.parse(JSON.stringify((await w.phone.id.records()).filter((r) => before.has(r.sig) || !first.has(r.sig)))));
    const read = await w.laptop.id.settled();
    expect({ tail: read.tail.length, settles: read.settles }).toEqual({ tail: 1, settles: 0 });
    const pin = await w.laptop.id.pin();
    await w.laptop.cp.writeNow();
    expect(await w.laptop.id.beginInPlace(w.laptop.key as never)).not.toBe(pin);
  });

  it('4: a device that holds the chain\u2019s end and not yet all it places cannot check, and follows', async () => {
    const w = await workspace();
    const held = new Set((await w.laptop.id.records()).map((r) => r.sig));
    await grant(w.laptop, w.cy, 'admin');
    await w.laptop.cp.writeNow();
    // Bo's is sent the checkpoint and not the operation it places.
    await w.bos.id.takeRecords(JSON.parse(JSON.stringify((await w.laptop.id.records()).filter((r) => held.has(r.sig) || r.kind === 'checkpoint'))));
    expect((await w.bos.id.settled()).waitingFor).not.toBeNull();
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await give(w.laptop, w.bos);
    expect(await w.bos.id.pin()).toBe(genesis);
    expect(await role(w.bos, w.cy)).toBe('admin');
  });

  it('5: a move under a beginning that was cut short is finished as the device starts', async () => {
    const w = await workspace();
    const pin = (await w.phone.id.pin())!;
    const before = JSON.parse(JSON.stringify(await w.phone.id.records())) as { sig: string }[];
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await give(w.laptop, w.phone);
    expect(await w.phone.id.pin()).toBe(genesis);
    const after = await kinds(w.phone);
    // As a device stopped with the pin moved and the log of before still held.
    const store = (w.phone.id as unknown as { store: { writeRecords(list: unknown[]): Promise<void> } }).store;
    const held = new Set((await w.phone.id.records()).map((r) => r.sig));
    await store.writeRecords([...(await w.phone.id.records()), ...before.filter((r) => !held.has(r.sig))]);
    expect((await kinds(w.phone)).policy).toBeGreaterThan(after.policy!);
    await w.phone.id.goOnIfBegun();
    expect(await w.phone.id.pin()).toBe(genesis);
    expect(await kinds(w.phone)).toEqual(after);
    expect(await roles(w.phone, w.people)).toEqual(['admin', 'admin', 'member', null]);
    const kept = JSON.parse(readFileSync(join((w.phone.id as unknown as { stateDir: string }).stateDir, 'shared', LOGS_BEFORE, `${pin}.json`), 'utf8')) as { records: { sig: string }[] };
    expect(kept.records.length).toBeGreaterThan(8);
    // Kept once each, though let go of twice.
    expect(new Set(kept.records.map((r) => r.sig)).size).toBe(kept.records.length);
  });

  it('the logs kept beside go as the device lets go of the workspace', async () => {
    const w = await workspace();
    await w.laptop.id.beginInPlace(w.laptop.key as never);
    await give(w.laptop, w.phone);
    const dir = join((w.phone.id as unknown as { stateDir: string }).stateDir, 'shared', LOGS_BEFORE);
    expect(existsSync(dir)).toBe(true);
    await w.phone.id.leaveFor('ab'.repeat(32));
    expect(existsSync(dir)).toBe(false);
  });

  it('6: a beginning by a key of the owner\u2019s that this device holds the removal of is not followed, and said', async () => {
    const w = await apart();
    await w.laptop.cp.takeTerm();
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await meet(w.laptop, w.phone);
    expect(await w.phone.id.pin()).toBe(genesis);
    await revokeBy(w.phone, w.laptop.key);
    await give(w.phone, w.bos);
    expect(await w.bos.id.pin()).not.toBe(genesis);
    expect(await w.bos.id.begunSaid()).toEqual({ missed: true });
  });

  it('7: a batch is judged parents first', () => {
    const r = (kind: string, subject: string, extra: object = {}) => ({ kind, subject, ...extra }) as never;
    const list = [r('policy', 'c', { parents: ['b'] }), r('checkpoint', 'y', { previous: 'x' }), r('signs', 's'), r('policy', 'b', { parents: ['a'] }), r('checkpoint', 'x'), r('policy', 'a', { parents: ['zz'] })];
    expect(parentsFirst(list).map((x) => (x as { subject: string }).subject)).toEqual(['a', 'b', 'c', 'x', 'y', 's']);
  });
});

describe('the second full audit of 24 December (1020)', () => {
  it('B1: a device still under the log of before gives all it holds first: nothing of before is taken again, this device\u2019s own neither', async () => {
    const w = await workspace();
    const online = [w.laptop, w.phone, w.bos];
    // Links and their revocations, and acknowledgements, under the log of before.
    await w.laptop.id.createLink(null, true, undefined, { key: w.laptop.key as never });
    await w.laptop.id.acknowledge();
    await all(w.devices);
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(online);
    const tidy = await kinds(w.laptop);
    expect(tidy.policy).toBe(2);
    expect(tidy.link ?? 0).toBe(0);
    // Cy's device, still under the log of before, gives what it holds, many times over, before it takes anything.
    for (let i = 0; i < 3; i++) for (const d of online) await give(w.cys, d);
    for (const d of online) expect(await kinds(d), d.label).toEqual(tidy);
    expect((await w.laptop.id.settled()).tail.length).toBe(0);
    await all(w.devices);
    expect(await w.cys.id.pin()).toBe(genesis);
    for (const d of w.devices) expect((await kinds(d)).policy, d.label).toBe(2);
  });

  it('B1: what is made under the new genesis is taken: a link, its revocation, an acknowledgement', async () => {
    const w = await workspace();
    await w.laptop.id.beginInPlace(w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    await w.laptop.id.createLink(null, true, undefined, { key: w.laptop.key as never });
    await w.laptop.id.acknowledge();
    await all(w.devices);
    for (const d of w.devices) {
      expect((await kinds(d)).link, d.label).toBe(1);
      expect((await kinds(d)).ack ?? 0, d.label).toBeGreaterThan(0);
    }
  });

  it('B4: going on under one genesis twice changes nothing the second time', async () => {
    const w = await workspace();
    const pin = (await w.phone.id.pin())!;
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await give(w.laptop, w.phone);
    const went = w.phone.id as unknown as { goOnUnder(genesis: string, from: string): Promise<boolean>; beginnings: { get(): Promise<unknown[]> } };
    const noted = (await went.beginnings.get()).length;
    const held = await kinds(w.phone);
    expect(await went.goOnUnder(genesis, pin)).toBe(false);
    expect(await went.goOnUnder(genesis, genesis)).toBe(false);
    expect((await went.beginnings.get()).length).toBe(noted);
    expect(await kinds(w.phone)).toEqual(held);
    expect(existsSync(join((w.phone.id as unknown as { stateDir: string }).stateDir, 'shared', LOGS_BEFORE, `${genesis}.json`))).toBe(false);
  });

  it('B6: a device that joined after a beginning takes the genesis of before, so one still behind that meets it alone walks forward', async () => {
    const w = await workspace();
    const first = (await w.laptop.id.pin())!;
    const online = [w.laptop, w.phone, w.bos];
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(online);
    const eve = someone('Eve');
    const eves = (await letIn(w.laptop, eve))!;
    await w.laptop.cp.writeNow();
    await all([...online, eves]);
    expect((await eves.id.records()).some((r) => r.kind === 'policy' && r.subject === first)).toBe(true);
    // Cy's device meets Eve's alone.
    await meet(eves, w.cys);
    await meet(eves, w.cys);
    expect(await w.cys.id.pin()).toBe(genesis);
  });
});

