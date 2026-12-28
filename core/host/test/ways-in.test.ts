// The word that let someone in, carried in their join (1054): no operation of its own, nothing for the join to wait
// for; counted where whoever gave it could have made the link, and used up by the join it lets count.
import { afterEach, describe, expect, it } from 'vitest';
import { clean, device, found, give, grant, hex, letIn, meet, removeP, revokeBy, role, says, someone, type Dev, type P } from './policySim.js';
import { decodeLink } from '../src/peers/invite.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 3) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};
/** A link made on `by`, and a new device of `p` holding the workspace's records, its key said. */
async function invited(by: Dev, p: P, once = true) {
  const l = decodeLink(await by.id.createLink(null, once, undefined, { key: by.key as never }));
  const d = await device(p, `${p.name}'s`, (await by.id.workspace())!, await by.id.pin());
  await give(by, d);
  await says(d);
  return { l, d };
}
const ops = async (d: Dev, t: string) => (await d.id.records()).filter((r) => r.kind === 'policy' && r.op?.t === t);

describe('a join that carries the word of the device that let its maker in', () => {
  it('counts at once and when settled, with no operation of its own said for it and no record of the link as used', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    expect(await role(bos, bo)).toBe('member');
    await all([laptop, bos]);
    for (const d of [laptop, bos]) {
      expect(await role(d, bo), d.label).toBe('member');
      expect(await ops(d, 'admit'), d.label).toEqual([]);
      expect((await d.id.records()).filter((r) => r.kind === 'revoke-link'), d.label).toEqual([]);
      expect((await d.id.settled()).tail, d.label).toEqual([]);
    }
    const [join] = await ops(laptop, 'join');
    expect(join!.op).toMatchObject({ letIn: { by: hex(laptop.key) } });
    // The link, for one person, is used: the policy counts a join by it.
    expect(await laptop.id.usedLinks()).toEqual([(join!.op as { link: string }).link]);
  });

  it('counts for nothing without one, or with one given for another key, or by someone who could not have made the link', async () => {
    const [ada, bo, cy, di] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Di')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await all([laptop, bos]);
    // No word.
    const none = await invited(laptop, cy);
    await none.d.id.joinPolicy(none.l, none.d.key as never);
    await all([laptop, bos, none.d]);
    expect(await role(laptop, cy)).toBeNull();
    // A word given for another device's key.
    const other = await invited(laptop, di);
    await other.d.id.joinPolicy(other.l, other.d.key as never, (await laptop.id.letInWord(other.l.id, hex(none.d.key), laptop.key as never))!);
    await all([laptop, bos, other.d]);
    expect(await role(laptop, di)).toBeNull();
    // A member's word, who may not invite (0711); then an admin's, and the join is made again and counts.
    const members = (await bos.id.letInWord(none.l.id, hex(none.d.key), bos.key as never))!;
    await none.d.id.joinPolicy(none.l, none.d.key as never, members);
    await all([laptop, bos, none.d]);
    expect(await role(laptop, cy)).toBeNull();
    await new Promise((r) => setTimeout(r, 2));
    await none.d.id.joinPolicy(none.l, none.d.key as never, (await laptop.id.letInWord(none.l.id, hex(none.d.key), laptop.key as never))!);
    await all([laptop, bos, none.d]);
    for (const d of [laptop, bos, none.d]) expect(await role(d, cy), d.label).toBe('member');
  });

  it('stands though whoever let them in is made a member only, or taken out, beside it', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await all([laptop, bos]);
    // Bo's device lets Cy in while, unknown to it, the owner takes Bo out.
    const { l, d: cys } = await invited(bos, cy);
    await cys.id.joinPolicy(l, cys.key as never, (await bos.id.letInWord(l.id, hex(cys.key), bos.key as never))!);
    await removeP(laptop, bo);
    await give(cys, laptop);
    await laptop.cp.writeNow();
    await give(laptop, cys);
    for (const d of [laptop, cys]) {
      expect(await role(d, bo), d.label).toBeNull();
      expect(await role(d, cy), d.label).toBe('member');
    }
  });

  it('counts for nothing by the word of a key its person had signed out, noted before it', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await all([laptop, bos]);
    const { l, d: cys } = await invited(bos, cy);
    const word = (await bos.id.letInWord(l.id, hex(cys.key), bos.key as never))!;
    // Bo's key signed out by their identity, and the note of it settled, before the join is made.
    await revokeBy(bos, bos.key);
    await give(bos, laptop);
    await laptop.cp.writeNow();
    await give(laptop, cys);
    await cys.id.joinPolicy(l, cys.key as never, word);
    await give(cys, laptop);
    await laptop.cp.writeNow();
    expect(await role(laptop, cy)).toBeNull();
  });
});
