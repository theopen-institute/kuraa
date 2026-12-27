// A change of owner is a new beginning of the log (1050): the writer that places a handover begins the log again from
// it, the beginning carrying the owner's identity's word; a device that missed it follows; one that went on by itself
// stays, with what it settled, and each side is told of the other; where the giver's device never began it, the
// taker's does; and no beginning names a new owner without that word, by the device it names or the taker's.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, give, grant, handOver, letIn, meet, revokeBy, role, someone, type Dev } from './policySim.js';
import { policyEntry } from '../src/peers/records.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 5) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};

async function base() {
  const [ada, bo, cy, dee] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Dee')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  await laptop.cp.writeNow();
  await all([laptop, phone, bos, cys], 2);
  return { ada, bo, cy, dee, laptop, phone, bos, cys, first: (await phone.id.pin())! };
}
const owner = async (d: Dev) => (await d.id.policy()).owner;
const genesisOf = async (d: Dev) => {
  const pin = await d.id.pin();
  const op = policyEntry((await d.id.records()).find((r) => r.kind === 'policy' && r.subject === pin)!).op;
  if (op.t !== 'genesis') throw new Error('no genesis');
  return op;
};

describe('a change of owner begins the log again', () => {
  it('in the step that places the handover, the beginning carrying the owner’s word; every device follows, and the new owner’s writes', async () => {
    const { bo, dee, laptop, phone, bos, cys, first } = await base();
    await handOver(laptop, bo);
    await laptop.cp.writeNow();
    const begun = await laptop.id.pin();
    expect(begun).not.toBe(first);
    const op = await genesisOf(laptop);
    expect(op.state.owner).toBe(bo.id);
    expect(op.handed?.who).toBe(bo.id);
    expect(op.state.after).toBe(first);
    // The phone was off; it comes back to the same.
    await all([laptop, bos, cys]);
    await all([laptop, phone, bos, cys]);
    for (const d of [laptop, phone, bos, cys]) {
      expect(await d.id.pin(), d.label).toBe(begun);
      expect(await owner(d), d.label).toBe(bo.id);
      expect((await d.cp.settling()).copies, d.label).toBeUndefined();
    }
    const dees = (await letIn(bos, dee))!;
    await all([laptop, phone, bos, cys, dees]);
    expect((await bos.cp.settling()).writer).toBe('here');
    expect(await role(phone, dee)).toBe('member');
  });

  it('leaves a device that went on by itself where it is, with what it settled, and tells each side of the other', async () => {
    const { ada, bo, dee, laptop, phone, bos, cys, first } = await base();
    await handOver(laptop, bo);
    await laptop.cp.writeNow();
    await all([laptop, bos]);
    const begun = await bos.id.pin();
    // The phone has not heard: Ada signs the laptop out there, has the phone confirm changes, and lets Dee in.
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.takeTerm()).toBe(true);
    await meet(phone, cys);
    const dees = (await letIn(phone, dee))!;
    await all([phone, cys, dees], 2);
    await all([phone, bos, cys, dees]);
    // Two lines, each whole: nothing of either undone.
    for (const d of [phone, cys, dees]) {
      expect(await d.id.pin(), d.label).toBe(first);
      expect(await owner(d), d.label).toBe(ada.id);
      expect(await role(d, dee), d.label).toBe('member');
    }
    expect(await bos.id.pin()).toBe(begun);
    expect(await owner(bos)).toBe(bo.id);
    // Said on the side that stayed: whose the other is, and that it was handed on there.
    expect((await phone.cp.settling()).copies).toEqual([{ owner: bo.id, handed: true }]);
    expect((await cys.cp.settling()).copies).toEqual([{ owner: bo.id, handed: true }]);
    // And on the side that went on: the log of before is written still.
    expect((await bos.cp.settling()).copies).toEqual([{ owner: ada.id, before: true }]);
  });

  it('is made by a device of whoever takes the workspace where the giver’s never made it', async () => {
    const { bo, laptop, phone, bos, cys, first } = await base();
    // The laptop places the handover and is closed before it begins the log again.
    const begin = laptop.id.beginInPlace.bind(laptop.id);
    laptop.id.beginInPlace = () => Promise.reject(new Error('closed'));
    await handOver(laptop, bo);
    await laptop.cp.writeNow().catch(() => null);
    laptop.id.beginInPlace = begin;
    expect(await laptop.id.pin()).toBe(first);
    await give(laptop, bos);
    await give(laptop, phone);
    // Bo's one device begins it by itself; the others, the giver's phone too, follow.
    await all([phone, bos, cys]);
    const begun = await bos.id.pin();
    expect(begun).not.toBe(first);
    const op = await genesisOf(bos);
    expect(op.handed?.who).toBe(bo.id);
    for (const d of [phone, bos, cys]) {
      expect(await d.id.pin(), d.label).toBe(begun);
      expect(await owner(d), d.label).toBe(bo.id);
    }
    expect((await bos.cp.settling()).writer).toBe('here');
    // The laptop, back: the same, though it never made one.
    await all([laptop, phone, bos, cys]);
    expect(await laptop.id.pin()).toBe(begun);
  });

  it('follows no beginning that names a new owner without the owner’s word, nor one with the word made by anyone else', async () => {
    const { bo, cy, laptop, phone, bos, cys, first } = await base();
    const making = (d: Dev) => (d.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const state = { ...(await genesisOf(laptop)).state };
    const stood = await (laptop.id as unknown as { settled(): Promise<{ chain: { id: string }[] }> }).settled();
    // A tidying by the writer that names Cy the owner: no device follows it.
    const forged = await making(laptop).makePolicy({ t: 'genesis', state: { ...state, owner: cy.id, after: first, at: stood.chain.at(-1)!.id } }, laptop.key).catch(() => null);
    await all([laptop, phone, bos, cys], 2);
    for (const d of [phone, bos, cys]) expect(await d.id.pin(), d.label).toBe(first);
    expect(forged === null || (await phone.id.pin()) !== forged).toBe(true);
    // The handover made, its word public: Cy's device makes a beginning of its own with it. Not followed by the phone, which was off.
    await handOver(laptop, bo);
    await laptop.cp.writeNow();
    const word = (await genesisOf(laptop)).handed!;
    const real = await laptop.id.pin();
    const cys2 = await making(cys).makePolicy({ t: 'genesis', state: { ...(await genesisOf(laptop)).state, admins: [cy.id] }, handed: word }, cys.key).catch(() => null);
    await give(cys, phone);
    expect(await phone.id.pin()).not.toBe(cys2 ?? 'none');
    await all([laptop, phone, bos, cys]);
    for (const d of [laptop, phone, bos]) expect(await d.id.pin(), d.label).toBe(real);
  });
});
