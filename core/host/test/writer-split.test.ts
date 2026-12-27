// Found by random histories of the writer's rules: the writer begins the log again, and another of the owner's
// devices, which has not heard of it, signs the writer out and is made the writer. The devices that had gone on
// under that beginning stayed there, two workspaces for good. Mended (1048): the writer here begins the log again,
// and they cross to it: by itself where it holds nothing settled under the other beginning, else as the owner asks.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, letIn, meet, revokeBy, role, someone, type Dev } from './policySim.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 4) => {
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

describe('the log begun again by a writer signed out beside it', () => {
  it('leaves every device in under one beginning once all have met, with nothing settled under the other', async () => {
    const { laptop, phone, bos, cys, first } = await base();
    // The laptop, the writer, begins the log again; Cy's device hears of it.
    const begun = await laptop.cp.beginAgain();
    expect(begun).not.toBe(first);
    await meet(laptop, cys);
    expect(await cys.id.pin()).toBe(begun);
    // The phone has not: Ada signs the laptop out there, and has the phone confirm changes.
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.takeTerm()).toBe(true);
    expect(await phone.id.pin()).toBe(first);
    // Everyone meets until nothing more passes: the phone, holding that beginning, begins the log again by itself.
    await all([phone, bos, cys]);
    const pins = new Map<string, string | null>();
    for (const d of [phone, bos, cys]) pins.set(d.label, await d.id.pin());
    expect(new Set(pins.values()).size, JSON.stringify([...pins])).toBe(1);
    expect(pins.get(phone.label)).not.toBe(first);
    expect(pins.get(phone.label)).not.toBe(begun);
    expect((await phone.cp.settling()).besideBegun).toBeUndefined();
  });

  it('asks the owner where something was settled under the other beginning, and goes on as they tidy', async () => {
    const { dee, laptop, phone, bos, cys, first } = await base();
    const begun = await laptop.cp.beginAgain();
    await meet(laptop, cys);
    // Under its beginning the laptop lets Dee in, settled; Cy's device hears.
    const dees = (await letIn(laptop, dee))!;
    await laptop.cp.writeNow();
    await all([laptop, cys, dees], 2);
    expect(await role(cys, dee)).toBe('member');
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.takeTerm()).toBe(true);
    await all([phone, bos, cys]);
    // Not by itself: that would undo what was settled there. The phone, the writer, says how much; no other device.
    expect(await phone.id.pin()).toBe(first);
    expect(await cys.id.pin()).toBe(begun);
    expect((await phone.cp.settling()).besideBegun).toBeGreaterThan(0);
    expect((await bos.cp.settling()).besideBegun).toBeUndefined();
    // The owner tidies the record on the phone: every device crosses to that.
    const tidied = await phone.cp.beginAgain();
    await all([phone, bos, cys]);
    for (const d of [phone, bos, cys]) expect(await d.id.pin(), d.label).toBe(tidied);
    expect((await phone.cp.settling()).besideBegun).toBeUndefined();
    expect(await role(cys, dee)).toBeNull();
  });

  it('does not begin again where the beginning not followed is by a key that is the owner’s still', async () => {
    const { laptop, phone, bos, cys } = await base();
    // An ordinary tidying: every device follows, and none begins another.
    const begun = await laptop.cp.beginAgain();
    await all([laptop, phone, bos, cys]);
    for (const d of [laptop, phone, bos, cys]) expect(await d.id.pin(), d.label).toBe(begun);
    expect(await phone.id.begunBeside()).toBeNull();
  });
});
