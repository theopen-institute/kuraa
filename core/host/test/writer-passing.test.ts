// The writing passed on by the writer itself (checkpoints.ts, `passes`; checkpointing.ts, passTo): one device confirms
// the changes before and one after, with no term open between, on devices that meet (policySim.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, hex, letIn, meet, revokeBy, role, someone, type Dev } from './policySim.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};
async function base() {
  const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const tablet = await another(laptop, 'Ada-3');
  const bos = (await letIn(laptop, bo))!;
  await laptop.cp.writeNow();
  await all([laptop, phone, tablet, bos], 2);
  return { ada, bo, cy, laptop, phone, tablet, bos };
}
const writer = async (d: Dev) => (await d.cp.settling()).writer;
const said = (d: Dev) => d.id.policy().then((p) => (p as unknown as { said(): string }).said());

describe('the writing passed on by the writer', () => {
  it('names the devices it can go to, and goes to the one chosen: that device confirms from there, the first no more', async () => {
    const { bo, cy, laptop, phone, tablet, bos } = await base();
    const everyone = [laptop, phone, tablet, bos];
    expect(((await laptop.cp.settling()).moveTo ?? []).map((o) => o.key).sort()).toEqual([hex(phone.key), hex(tablet.key)].sort());
    expect((await phone.cp.settling()).moveTo).toBeUndefined();
    const before = (await laptop.id.settled()).appointed;
    expect(await laptop.cp.passTo(hex(phone.key))).toBe(true);
    expect(await writer(laptop)).toBe('elsewhere');
    await all(everyone, 1);
    expect(await writer(phone)).toBe('here');
    expect(await writer(tablet)).toBe('elsewhere');
    expect((await phone.id.settled()).appointed).toBe(before + 1);
    // A change made on the first is confirmed by the second, and by no checkpoint of the first's.
    await grant(laptop, bo, 'admin');
    expect(await laptop.cp.writeNow()).toBeNull();
    await all(everyone);
    for (const d of everyone) {
      expect((await d.id.settled()).tail, d.label).toEqual([]);
      expect((await d.id.settled()).writer, d.label).toBe(hex(phone.key));
      expect(await role(d, bo), d.label).toBe('admin');
    }
    expect(new Set(await Promise.all(everyone.map(said))).size).toBe(1);
    // And it is passed on again from there, back too.
    expect(await phone.cp.passTo(hex(laptop.key))).toBe(true);
    await all(everyone, 1);
    expect(await writer(laptop)).toBe('here');
    expect((await laptop.id.settled()).appointed).toBe(before + 2);
    void cy;
  });

  it('leaves no term open: while the device named is away the changes wait for it, and no other of the owner’s takes the writing up', async () => {
    const { bo, laptop, phone, tablet, bos } = await base();
    expect(await laptop.cp.passTo(hex(phone.key))).toBe(true);
    // The phone has not heard yet. The tablet has, and may not take it, asked or not.
    await meet(laptop, tablet);
    await meet(laptop, bos);
    expect((await tablet.cp.settling()).canTake).toBeUndefined();
    expect(await tablet.cp.takeTerm()).toBe(false);
    expect(await laptop.cp.takeTerm()).toBe(false);
    await grant(bos, bo, 'member').catch(() => null);
    await grant(laptop, bo, 'admin');
    await all([laptop, tablet, bos], 2);
    expect((await tablet.id.settled()).tail.length).toBeGreaterThan(0);
    // The change counts all the same meanwhile.
    expect(await role(tablet, bo)).toBe('admin');
    // The phone comes: it is the writer by the checkpoint it now holds, and confirms what waited.
    await all([laptop, phone, tablet, bos]);
    for (const d of [laptop, phone, tablet, bos]) {
      expect((await d.id.settled()).tail, d.label).toEqual([]);
      expect((await d.id.settled()).writer, d.label).toBe(hex(phone.key));
    }
  });

  it('is refused to a key that is not a device of the owner’s here, to itself, and on a device that is not the writer', async () => {
    const { laptop, phone, tablet, bos } = await base();
    expect(await laptop.cp.passTo(hex(bos.key))).toBe(false);
    expect(await laptop.cp.passTo(hex(laptop.key))).toBe(false);
    expect(await phone.cp.passTo(hex(tablet.key))).toBe(false);
    // To one signed out: no device to choose.
    await revokeBy(laptop, tablet.key);
    expect(await laptop.cp.passTo(hex(tablet.key))).toBe(false);
    expect(((await laptop.cp.settling()).moveTo ?? []).map((o) => o.key)).toEqual([hex(phone.key)]);
    expect(await writer(laptop)).toBe('here');
  });

  it('a device named and lost before it took the writing up is signed out, and another of the owner’s goes on where asked', async () => {
    const { bo, laptop, phone, tablet, bos } = await base();
    expect(await laptop.cp.passTo(hex(phone.key))).toBe(true);
    await all([laptop, tablet, bos], 1);
    // The phone never comes back. Its owner signs it out on the tablet, which then takes the writing where asked.
    await revokeBy(tablet, phone.key);
    expect((await tablet.cp.settling()).canTake).toBe(true);
    expect(await tablet.cp.takeTerm()).toBe(true);
    await grant(tablet, bo, 'admin');
    await all([laptop, tablet, bos]);
    for (const d of [laptop, tablet, bos]) {
      expect((await d.id.settled()).tail, d.label).toEqual([]);
      expect((await d.id.settled()).writer, d.label).toBe(hex(tablet.key));
      expect(await role(d, bo), d.label).toBe('admin');
    }
  });

  it('what the writer of before writes after it passed the writing on counts for nothing, on every device', async () => {
    const { bo, laptop, phone, tablet, bos } = await base();
    const everyone = [laptop, phone, tablet, bos];
    const last = (await laptop.id.settled()).chain.at(-1)!;
    expect(await laptop.cp.passTo(hex(phone.key))).toBe(true);
    const passed = (await laptop.id.settled()).chain.at(-1)!;
    // Its own checkpoint, by hand, after the one that passed the writing on and beside it.
    await grant(laptop, bo, 'admin');
    const op = (await laptop.id.settled()).tail.at(-1)!.subject;
    const sign = (laptop.cp as unknown as { sign(said: { previous: string; placed: string[]; state: string }): Promise<string> }).sign.bind(laptop.cp);
    const after = await sign({ previous: passed.id, placed: [`p:${op}`], state: passed.state! });
    const beside = await sign({ previous: last.id, placed: [`p:${op}`], state: passed.state! });
    await all(everyone);
    for (const d of everyone) {
      const chain = (await d.id.settled()).chain.map((c) => c.id);
      expect(chain, d.label).toContain(passed.id);
      expect(chain, d.label).not.toContain(after);
      expect(chain, d.label).not.toContain(beside);
      expect((await d.id.settled()).writer, d.label).toBe(hex(phone.key));
      expect((await d.id.settled()).tail, d.label).toEqual([]);
      expect(await role(d, bo), d.label).toBe('admin');
    }
  });

  it('goes to the owner’s one other device when the workspace is taken off the primary device, and with several the term is ended for the owner to choose', async () => {
    const ada = someone('Ada');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    await all([laptop, phone], 2);
    expect(await laptop.cp.moveOff()).toBe(true);
    await all([laptop, phone], 1);
    expect(await writer(phone)).toBe('here');
    expect((await phone.id.settled()).open).toBeFalsy();
    // With two others, none is chosen for the owner.
    const tablet = await another(phone, 'Ada-3');
    await all([laptop, phone, tablet], 2);
    expect(await phone.cp.moveOff()).toBe(true);
    await all([laptop, phone, tablet], 1);
    expect(await writer(tablet)).not.toBe('here');
    expect((await tablet.cp.settling()).canTake).toBe(true);
    expect(await phone.cp.moveOff(hex(tablet.key))).toBe(false);
  });
});
