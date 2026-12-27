// A person's devices are theirs to say (1052): what the rules say of a device signed out and what it made, on set
// histories of devices that meet, each with a host's own reading of its records (policySim.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, letIn, meet, recover, removeP, revokeBy, role, someone, type Dev } from './policySim.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 5) => {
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
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  await laptop.cp.writeNow();
  const bo2 = await another(bos, 'Bo-2');
  await all([laptop, phone, bos, bo2, cys], 2);
  return { ada, bo, cy, laptop, phone, bos, bo2, cys };
}
const said = (d: Dev) => d.id.policy().then((p) => (p as unknown as { said(): string }).said());

describe('a person’s devices read from their own records (1052)', () => {
  it('what a device made before the primary device heard it was signed out is confirmed, and stands for everyone after', async () => {
    const { bo, cy, laptop, phone, bos, bo2 } = await base();
    // Bo's second device takes Cy out; the primary device confirms it; then Bo signs that device out.
    await removeP(bo2, cy);
    await meet(bo2, laptop);
    await laptop.cp.writeNow();
    await revokeBy(bos, bo2.key);
    await all([laptop, phone, bos]);
    for (const d of [laptop, phone, bos]) expect(await role(d, cy), d.label).toBeNull();
    expect(new Set(await Promise.all([laptop, phone, bos].map(said))).size).toBe(1);
    expect(await role(laptop, bo)).toBe('admin');
  });

  it('what it made beside its signing out, reaching the primary device before that device has noted the sign-out, counts: nothing is taken from what was made without knowing', async () => {
    const { cy, laptop, phone, bos, bo2, cys } = await base();
    await revokeBy(bos, bo2.key);
    await meet(bos, laptop);
    await removeP(bo2, cy);
    await meet(bo2, phone);
    await all([laptop, phone, bos, cys]);
    for (const d of [laptop, phone, bos]) expect(await role(d, cy), d.label).toBeNull();
    expect(new Set(await Promise.all([laptop, phone, bos].map(said))).size).toBe(1);
    expect((await laptop.id.settled()).keys.some((k) => k.startsWith('o:'))).toBe(true);
  });

  it('what it makes that reaches the primary device after the note is passed over, for everyone, on devices that hold the sign-out and on one that does not', async () => {
    const { ada, cy, laptop, phone, bos, bo2, cys } = await base();
    await revokeBy(bos, bo2.key);
    await meet(bos, laptop);
    expect(await laptop.cp.writeNow()).toMatchObject({ placed: [expect.stringMatching(/^o:/)] });
    // Bo's second device, not knowing, takes Cy out; Ada's phone hears it, and counts it for now.
    await removeP(bo2, cy);
    await meet(bo2, phone);
    expect(await role(phone, cy)).toBeNull();
    await all([laptop, phone, bos, cys]);
    for (const d of [laptop, phone, bos, cys]) expect(await role(d, cy), d.label).toBe('member');
    expect(new Set(await Promise.all([laptop, phone, bos, cys].map(said))).size).toBe(1);
    expect((await laptop.id.settled()).tail).toHaveLength(0);
    expect(await role(laptop, ada)).not.toBeNull();
  });

  it('the primary device signed out: the owner’s one device left takes over by itself, with nothing to place, and everyone follows', async () => {
    const { bo, cy, laptop, phone, bos, cys } = await base();
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.writeNow()).toMatchObject({ appoints: { n: 2 } });
    await grant(phone, cy, 'admin');
    await all([phone, bos, cys]);
    for (const d of [phone, bos, cys]) {
      expect(await role(d, cy), d.label).toBe('admin');
      expect((await d.id.settled()).writer, d.label).toBe(Buffer.from(phone.key.publicKey).toString('hex'));
    }
    expect((await phone.cp.settling()).writer).toBe('here');
    expect(await role(bos, bo)).toBe('admin');
  });

  // As today (1013, a writer made so while behind): the next goes on from the end of what the one before confirmed,
  // once it holds it. What a lost device's owner does not want of it is undone by hand.
  it('what a primary device signed out confirmed, not knowing, stands once the next holds it and goes on from there', async () => {
    const { cy, laptop, phone, bos, cys } = await base();
    await revokeBy(phone, laptop.key);
    // The laptop, not knowing, confirms a change; Cy's device follows it. The phone takes over from where it stood.
    await grant(laptop, cy, 'admin');
    await laptop.cp.writeNow();
    await meet(laptop, cys);
    expect(await role(cys, cy)).toBe('admin');
    await phone.cp.writeNow();
    await all([phone, bos, cys]);
    for (const d of [phone, bos, cys]) expect(await role(d, cy), d.label).toBe('admin');
    expect((await phone.cp.settling()).writer).toBe('here');
    expect(new Set(await Promise.all([phone, bos, cys].map(said))).size).toBe(1);
  });

  it('an owner who recovers their identity on the phone, leaving the primary device behind: the phone takes over and everyone follows', async () => {
    const { bo, cy, laptop, phone, bos, cys } = await base();
    await recover(phone, [phone.key]);
    await phone.cp.writeNow();
    await grant(phone, cy, 'admin');
    await all([phone, bos, cys]);
    for (const d of [phone, bos, cys]) expect(await role(d, cy), d.label).toBe('admin');
    expect((await phone.cp.settling()).writer).toBe('here');
    expect(new Set(await Promise.all([phone, bos, cys].map(said))).size).toBe(1);
    expect(await role(bos, bo)).toBe('admin');
    void laptop;
  });

  // TRANSITION(1052, until 0.41): a log of before places claims on keys, identities' changes and sign-outs.
  it('a log of before, which places something of a device, is read as it is and begun again once by its primary device, holding operations alone', async () => {
    const { bo, cy, laptop, phone, bos, bo2, cys } = await base();
    const everyone = [laptop, phone, bos, bo2, cys];
    expect(await laptop.id.fromBefore()).toBe(false);
    // As 0.38 left it: a checkpoint that places a claim on a key.
    const last = (await laptop.id.settled()).chain.at(-1)!;
    await (laptop.cp as unknown as { sign(said: { previous: string; placed: string[]; state: string }): Promise<string> }).sign({ previous: last.id, placed: [`c:${bo.id}:${'ab'.repeat(32)}`], state: last.state! });
    const read = await laptop.id.settled();
    expect(read.chain.at(-1)!.previous).toBe(last.id);
    expect(read.disagrees).toEqual([]);
    expect(await laptop.id.fromBefore()).toBe(true);
    expect(await role(laptop, bo)).toBe('admin');
    // Begun again once every device in has been met since, by the primary device alone.
    const first = await laptop.id.pin();
    await all(everyone, 1);
    expect(await laptop.id.pin()).toBe(first);
    for (const d of everyone) await laptop.id.metNow(d.self);
    await all(everyone, 3);
    const begun = await laptop.id.pin();
    expect(begun).not.toBe(first);
    for (const d of everyone) {
      expect(await d.id.pin(), d.label).toBe(begun);
      expect(await d.id.fromBefore(), d.label).toBe(false);
      expect(await role(d, bo), d.label).toBe('admin');
      expect(await role(d, cy), d.label).toBe('member');
    }
    expect(new Set(await Promise.all(everyone.map(said))).size).toBe(1);
  });
});
