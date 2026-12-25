// The log begun again in place (1020): the writer makes a genesis that goes on from the pinned one, carrying the
// policy's state; every device that reads it goes on under it by itself, and the log of before is let go of.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, give, grant, hex, letIn, meet, removeP, role, someone, type Dev, type P } from './policySim.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOGS_BEFORE, NOT_ALL_PLACED, NOT_THE_WRITER } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';

afterEach(clean);

const kinds = async (d: Dev) => {
  const out: Record<string, number> = {};
  for (const r of await d.id.records()) out[r.kind] = (out[r.kind] ?? 0) + 1;
  return out;
};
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
    expect((await kinds(w.laptop)).policy).toBeGreaterThan(8);
    const pin0 = (await w.laptop.id.pin())!;
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    expect(await w.laptop.id.pin()).toBe(genesis);
    // The log of before is kept beside, as signed, in a file of its own: every operation and checkpoint it held.
    const kept = JSON.parse(readFileSync(join((w.laptop.id as unknown as { stateDir: string }).stateDir, LOGS_BEFORE, `${pin0}.json`), 'utf8')) as { genesis: string; goesOn: string; records: { kind: string }[] };
    expect(kept).toMatchObject({ genesis: pin0, goesOn: genesis });
    expect(kept.records.filter((r) => r.kind === 'policy').length).toBeGreaterThan(7);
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

  it('tidied by the writer by itself once the log has grown, with nothing left to place', async () => {
    const w = await workspace();
    const was = (await w.laptop.id.pin())!;
    const before = await roles(w.laptop, w.people);
    // The laptop's writing, tidying a log of eight operations or more.
    const cp = new Checkpointing({ identity: w.laptop.id, self: () => w.laptop.self, signing: async () => w.laptop.key as never, mayWrite: () => true, told: async () => undefined, log: () => undefined, tidiedAt: 8 });
    // Something not placed yet: placed first, the log left as it is; tidied at the next look.
    await removeP(w.bos, w.cy);
    await meet(w.bos, w.laptop);
    expect(await cp.writeNow()).not.toBeNull();
    expect(await w.laptop.id.pin()).toBe(was);
    await cp.writeNow();
    const genesis = (await w.laptop.id.pin())!;
    expect(genesis).not.toBe(was);
    expect((await kinds(w.laptop)).policy).toBe(2);
    // Not again at once: the log is short.
    await cp.writeNow();
    expect(await w.laptop.id.pin()).toBe(genesis);
    await all(w.devices);
    for (const d of [w.laptop, w.phone, w.bos]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await roles(d, w.people), d.label).toEqual([before[0], before[1], null, null]);
    }
  });

  it('a beginning whose state is not what the log makes is followed by no device that holds the log, and said (the audit of 24 December)', async () => {
    const w = await workspace();
    const pin = (await w.laptop.id.pin())!;
    const read = await w.laptop.id.settled();
    const good = (await w.laptop.id.policy()).state!(pin);
    // The writer's changed app says Dee, taken out, is an admin, at the chain's end.
    const groups = good.groups.map(([g, list]) => [g, g === 'workspace' ? [...list, [w.dee.id, 'admin'] as [string, 'admin']].sort((a, b) => (a[0] < b[0] ? -1 : 1)) : list]) as typeof good.groups;
    const making = (w.laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const forged = await making.makePolicy({ t: 'genesis', state: { ...good, groups, at: read.chain.at(-1)!.id } }, w.laptop.key);
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(pin);
      expect(await role(d, w.dee), d.label).toBeNull();
      expect((await d.id.begunSaid()).differs, d.label).toBe(true);
    }
    expect((await w.bos.id.records()).some((r) => r.subject === forged)).toBe(true);
    // The true one beside it (the other placed first, as any operation, and counting for nothing) is followed, and nothing more is said.
    const genesis = await w.laptop.cp.beginAgain();
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect((await d.id.begunSaid()).differs, d.label).toBeUndefined();
    }
  });

  it('a device that was behind at a beginning makes no key of a sealed space for the readers it adds, until a reader says so again', async () => {
    const w = await workspace();
    const space = await w.laptop.id.newSpace([w.ada.id, w.bo.id], w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    expect([...(await w.phone.id.policy()).audienceReaders(space)].sort()).toEqual([w.ada.id, w.bo.id].sort());
    // The phone away: Ada, who made it and reads it, adds Cy on her laptop; the writer confirms it and begins the log again.
    const there = [w.laptop, w.bos, w.cys];
    await w.laptop.id.makeSpace(space, [w.ada.id, w.bo.id, w.cy.id], w.laptop.key as never);
    await all(there);
    await w.laptop.cp.writeNow();
    await all(there);
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    await all(there);
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect((await d.id.policy()).audienceReaders(space).has(w.cy.id), d.label).toBe(true);
    }
    // Those that held the log checked the state: they make keys for Cy. The phone had the writer's word alone.
    for (const d of there) expect((await d.id.withheld()).from.size, d.label).toBe(0);
    const held = await w.phone.id.withheld();
    expect([...held.from.get(space)!]).toEqual([w.cy.id]);
    expect(held.asked.has(space)).toBe(true);
    // Said no to here: no key still, and not asked again.
    await w.phone.id.declineHeld(space);
    expect((await w.phone.id.withheld()).asked.size).toBe(0);
    expect((await w.phone.id.withheld()).from.get(space)?.has(w.cy.id)).toBe(true);
    // Ada, whom the phone knew as a reader, says on her laptop who reads it under the new log: the phone makes keys for them all.
    await w.laptop.id.makeSpace(space, [w.ada.id, w.cy.id], w.laptop.key as never);
    await all(w.devices);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    expect((await w.phone.id.withheld()).from.size).toBe(0);
  });

  it('agreed to on the device itself, it makes the keys', async () => {
    const w = await workspace();
    const space = await w.laptop.id.newSpace([w.ada.id, w.bo.id], w.laptop.key as never);
    await w.laptop.cp.writeNow();
    await all(w.devices);
    const there = [w.laptop, w.bos, w.cys];
    await w.laptop.id.makeSpace(space, [w.ada.id, w.bo.id, w.cy.id], w.laptop.key as never);
    await all(there);
    await w.laptop.cp.writeNow();
    await all(there);
    await w.laptop.id.beginInPlace(w.laptop.key as never);
    await all(there);
    await all(w.devices);
    expect((await w.phone.id.withheld()).from.get(space)?.has(w.cy.id)).toBe(true);
    await w.phone.id.agreeHeld(space);
    expect((await w.phone.id.withheld()).from.size).toBe(0);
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

  it('a reader\u2019s change the writer left unplaced as it began again: whom it took out of a sealed space is given no key by the devices that held it', async () => {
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
      expect([...((await d.id.withheld()).from.get(space) ?? [])], d.label).toEqual([w.cy.id]);
    }
    expect((await w.phone.id.begunSaid()).begun?.mine).toBe(1);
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
    writeFileSync(join((w.laptop.id as unknown as { stateDir: string }).stateDir, 'log-from-before'), '');
    expect(await w.laptop.id.fromBefore()).toBe(true);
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
