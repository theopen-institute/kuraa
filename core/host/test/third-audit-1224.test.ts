// The third full audit of 24 December (1013, 1020): a key signed out takes no chain by writing a longer one; a writer
// that began the log again and was signed out splits nothing; anyone's beginnings do not stay on every device; a
// device away across a handover and a beginning is told.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, give, grant, handOver, hex, letIn, meet, revokeBy, role, someone, type Dev } from './policySim.js';
import { Checkpointing } from '../src/peers/checkpointing.js';

afterEach(clean);

const all = async (devices: Dev[]) => { for (let i = 0; i < 3; i++) for (const a of devices) for (const b of devices) await meet(a, b); };
const policies = async (d: Dev) => (await d.id.records()).filter((r) => r.kind === 'policy').length;

describe('the third full audit of 24 December', () => {
  it('A: a key of the owner\u2019s signed out, never the writer, writes a longer chain of its own from the top: the writer\u2019s is read', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    const cys = (await letIn(laptop, cy))!;
    const devices = [laptop, phone, bos, cys];
    await all(devices);
    // The laptop, the writer, signs the phone out and places that.
    await laptop.cp.writeNow();
    await revokeBy(laptop, phone.key);
    await laptop.cp.writeNow();
    await grant(laptop, bo, 'admin');
    await laptop.cp.writeNow();
    // The phone, taken, hears none of it: a first checkpoint of its own, then one after another, more than the laptop's.
    expect(await phone.cp.takeTerm()).toBe(true);
    for (let i = 0; i < 5; i++) {
      await grant(phone, cy, i % 2 ? 'member' : 'admin');
      await phone.cp.writeNow();
    }
    expect((await phone.id.settled()).chain.length).toBeGreaterThan((await laptop.id.settled()).chain.length);
    // Whichever comes first.
    await give(phone, bos);
    await give(laptop, bos);
    await give(laptop, cys);
    await give(phone, cys);
    await give(phone, laptop);
    for (const d of [laptop, bos, cys]) {
      const read = await d.id.settled();
      expect(read.writer, d.label).toBe(hex(laptop.key));
      expect(read.dispute, d.label).toBe(false);
      expect(await role(d, cy), d.label).toBe('member');
      expect(await role(d, bo), d.label).toBe('admin');
    }
  });

  it('B: a writer that began the log again and was then signed out: every device ends under the next writer\u2019s beginning, whichever has the lesser ID', async () => {
    let greater = 0;
    for (let i = 0; i < 12 && !greater; i++) {
      const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
      const laptop = await found(ada);
      await laptop.cp.writeNow();
      const phone = await another(laptop, 'Ada-2');
      const bos = (await letIn(laptop, bo))!;
      const cys = (await letIn(laptop, cy))!;
      await laptop.cp.writeNow();
      await all([laptop, phone, bos, cys]);
      // The laptop tidies; that reaches Cy's alone, and the laptop is lost.
      const x = await laptop.id.beginInPlace(laptop.key as never);
      await meet(laptop, cys);
      expect(await cys.id.pin()).toBe(x);
      // The phone signs it out, goes on as the writer, makes Cy an admin, and tidies.
      await revokeBy(phone, laptop.key);
      expect(await phone.cp.writeNow()).toMatchObject({ appoints: { n: 2 } });
      await grant(phone, cy, 'admin');
      await phone.cp.writeNow();
      const y = await phone.cp.beginAgain();
      await phone.cp.writeNow();
      if (x < y) greater++;
      await all([phone, bos, cys]);
      for (const d of [phone, bos, cys]) {
        expect(await d.id.pin(), `${d.label} ${x < y ? 'x < y' : 'y < x'}`).toBe(y);
        expect(await role(d, cy), d.label).toBe('admin');
        expect((await d.id.settled()).writer, d.label).toBe(hex(phone.key));
      }
      // And it goes on for Cy's device: a later change reaches it.
      await grant(phone, bo, 'admin');
      await phone.cp.writeNow();
      await all([phone, bos, cys]);
      expect(await role(cys, bo)).toBe('admin');
      clean();
    }
    // The case that split the workspace was tried.
    expect(greater).toBe(1);
  }, 120_000);

  it('C: a member\u2019s beginnings, made by the dozen, count toward the tidying and are gone with it', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await laptop.cp.writeNow();
    await all([laptop, bos]);
    const pin = (await laptop.id.pin())!;
    const state = (await bos.id.policy()).state!(pin);
    const making = (bos.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    for (let i = 0; i < 12; i++) await making.makePolicy({ t: 'genesis', state: { ...state, owner: bo.id, at: i.toString(16).padStart(64, '0') } }, bos.key);
    await all([laptop, bos]);
    const held = await policies(laptop);
    expect(held).toBeGreaterThan(12);
    expect(await laptop.id.grown(12)).toBe(true);
    // The laptop's writing, tidying a log of twelve or more: what is held placed, then begun again.
    const cp = new Checkpointing({ identity: laptop.id, self: () => laptop.self, signing: async () => laptop.key as never, mayWrite: () => true, told: async () => undefined, log: () => undefined, tidiedAt: 12 });
    await cp.writeNow();
    await cp.writeNow();
    const genesis = (await laptop.id.pin())!;
    expect(genesis).not.toBe(pin);
    await all([laptop, bos]);
    // The new genesis and the one before: none of Bo's, on either device, though Bo's device passes them on again.
    for (const d of [laptop, bos]) {
      expect(await d.id.pin(), d.label).toBe(genesis);
      expect(await policies(d), d.label).toBe(2);
      expect((await d.id.policy()).owner, d.label).toBe(ada.id);
    }
  });

  // Since 1050 the handover is itself a beginning that carries the owner's identity's word, so the device away can
  // check it with nothing of the old log's end, and the new owner's tidying after it as any other.
  it('D: a device away across a handover and a beginning follows both, by the word the handover’s beginning carries', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    await all([laptop, bos, cys]);
    const pin = await cys.id.pin();
    // Cy's is away: Ada hands over to Bo, Bo's device goes on as the writer and tidies.
    await handOver(laptop, bo);
    await laptop.cp.writeNow();
    await all([laptop, bos]);
    expect(await bos.cp.takeTerm()).toBe(true);
    const x = await bos.cp.beginAgain();
    await bos.cp.writeNow();
    await all([laptop, bos]);
    expect(await laptop.id.pin()).toBe(x);
    await all([laptop, bos, cys]);
    expect(x).not.toBe(pin);
    expect(await cys.id.pin()).toBe(x);
    expect((await cys.id.policy()).owner).toBe(bo.id);
    expect((await cys.cp.settling()).copies).toBeUndefined();
  });
});
