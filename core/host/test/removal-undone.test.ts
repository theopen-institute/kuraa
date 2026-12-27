// A removal settled under one beginning of the log, and undone as a device leaves that beginning for another (1047):
// the device says who is in again, until they are taken out again.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, letIn, meet, removeP, revokeBy, role, someone, type Dev } from './policySim.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};

describe('a removal undone by a beginning of the log', () => {
  it('is said on a device that knew the person removed, until they are taken out again', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    await all([laptop, phone, bos, cys], 2);
    // The laptop, the writer, begins the log again; all but the phone follow. Then Ada takes Bo out there, settled.
    await laptop.cp.beginAgain();
    await all([laptop, bos, cys]);
    await removeP(laptop, bo);
    await laptop.cp.writeNow();
    await all([laptop, cys]);
    expect(await role(cys, bo)).toBeNull();
    expect((await cys.id.begunSaid()).back).toBeUndefined();
    // The phone, away all that time, signs the laptop out, takes the term and begins the log again from what it holds.
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.takeTerm()).toBe(true);
    await phone.cp.beginAgain();
    await all([phone, cys, bos]);
    expect(await cys.id.pin()).toBe(await phone.id.pin());
    // Bo is in again, an admin: nothing of the removal followed from the phone's beginning. Cy's device says so.
    expect(await role(cys, bo)).toBe('admin');
    expect((await cys.id.begunSaid()).back).toEqual([bo.id]);
    // The phone never knew Bo out, and says nothing.
    expect((await phone.id.begunSaid()).back).toBeUndefined();
    // Ada takes Bo out again: said no more.
    await removeP(phone, bo);
    await all([phone, cys]);
    expect(await role(cys, bo)).toBeNull();
    expect((await cys.id.begunSaid()).back).toBeUndefined();
  });

  it('is said too where no key was put out: a term taken up twice apart, and the log begun again by one', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    await all([laptop, phone, bos, cys], 2);
    // The laptop ends its term. The phone takes it up, and Ada takes Cy out there, settled; Bo's device hears.
    await laptop.cp.endTerm();
    await all([laptop, phone, bos, cys], 1);
    expect(await phone.cp.takeTerm()).toBe(true);
    await removeP(phone, cy);
    await phone.cp.writeNow();
    await meet(phone, bos);
    expect(await role(bos, cy)).toBeNull();
    // The laptop, not having heard, takes the term up too, and begins the log again. All meet.
    expect(await laptop.cp.takeTerm()).toBe(true);
    await laptop.cp.beginAgain();
    await all([laptop, phone, bos, cys]);
    const devices = [laptop, phone, bos];
    expect(new Set(await Promise.all(devices.map((d) => d.id.pin()))).size).toBe(1);
    // Where Cy is in again, each device that knew them out says so.
    for (const d of [phone, bos]) if (await role(d, cy)) expect((await d.id.begunSaid()).back, d.label).toEqual([cy.id]);
    expect(await role(phone, cy), 'the case no longer undoes the removal: write it anew').not.toBeNull();
  });
});
