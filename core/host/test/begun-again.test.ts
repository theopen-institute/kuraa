// The log begun again in place (1020): the writer makes a genesis that goes on from the pinned one, carrying the
// policy's state; every device that reads it goes on under it by itself, and the log of before is let go of.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, give, grant, hex, letIn, meet, removeP, role, someone, type Dev, type P } from './policySim.js';
import { NOT_THE_WRITER } from '../src/peers/identity.js';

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
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never);
    expect(await w.laptop.id.pin()).toBe(genesis);
    // The laptop holds its genesis alone of the policy, and no checkpoint of before.
    expect(await kinds(w.laptop)).toMatchObject({ policy: 1 });
    expect((await kinds(w.laptop)).checkpoint).toBeUndefined();
    await w.laptop.cp.writeNow();
    await all(w.devices);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await roles(d, w.people), d.label).toEqual(before);
      expect((await d.id.policy()).owner, d.label).toBe(w.ada.id);
      expect((await kinds(d)).policy, d.label).toBe(1);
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

  it('rewound: begun again from an earlier checkpoint, what was settled after counts for nothing', async () => {
    const w = await workspace();
    const chain = (await w.laptop.id.settled()).chain.length;
    // What is to be undone: Bo lets Eve in, and takes Cy out.
    const eve = someone('Eve');
    const eves = (await letIn(w.bos, eve))!;
    await removeP(w.bos, w.cy);
    await all([...w.devices, eves]);
    await w.laptop.cp.writeNow();
    await all([...w.devices, eves]);
    expect(await roles(w.laptop, [eve, w.cy])).toEqual(['member', null]);
    expect((await w.laptop.id.settled()).chain.length).toBeGreaterThan(chain);
    const genesis = await w.laptop.id.beginInPlace(w.laptop.key as never, chain);
    await w.laptop.cp.writeNow();
    await all([...w.devices, eves]);
    for (const d of w.devices) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await roles(d, w.people), d.label).toEqual(['admin', 'admin', 'member', null]);
      expect(await role(d, eve), d.label).toBeNull();
    }
  });

  it('only the writer begins again; a genesis by anyone else that says it goes on is followed by no one', async () => {
    const w = await workspace();
    const pin = await w.laptop.id.pin();
    await expect(w.phone.id.beginInPlace(w.phone.key as never)).rejects.toThrow(NOT_THE_WRITER);
    await expect(w.bos.id.beginInPlace(w.bos.key as never)).rejects.toThrow(NOT_THE_WRITER);
    // Bo's changed app makes one all the same, himself the owner in it.
    const state = (await w.bos.id.policy()).state!(pin!);
    const forged = await (w.bos.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making.makePolicy({ t: 'genesis', state: { ...state, owner: w.bo.id } }, w.bos.key);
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
    expect((await kinds(w.cys)).policy).toBe(1);
    // Nothing of before came back to those that had gone on, though Cy's device passed all it held.
    expect(stale).toBeGreaterThan(1);
    for (const d of online) expect((await kinds(d)).policy, d.label).toBe(1);
    await give(w.cys, w.laptop);
    expect((await kinds(w.laptop)).policy).toBe(1);
  });
});
