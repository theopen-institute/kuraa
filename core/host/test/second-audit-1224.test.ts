// The second full audit of 24 December, the rules: a join uses up the word that let it in (R3).
import { afterEach, describe, expect, it } from 'vitest';
import { clean, found, hex, letIn, meet, someone, type Dev } from './policySim.js';
import { decodeLink } from '../src/peers/invite.js';

afterEach(clean);

const all = async (devices: Dev[]) => { for (let i = 0; i < 3; i++) for (const a of devices) for (const b of devices) await meet(a, b); };
const inGroup = async (d: Dev, group: string, who: string) => !!(await d.id.policy()).groups.get(group)?.has(who);

describe('the second full audit of 24 December: the rules', () => {
  it('R3: someone let into a group by a link for anyone and taken out of it is not back by making the same join again; let in again, they are', async () => {
    const [ada, cy] = [someone('Ada'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const cys = (await letIn(laptop, cy))!;
    await laptop.id.adminOp({ t: 'grant', group: 'team', who: ada.id, role: 'admin' } as never, laptop.key as never);
    // A link for anyone into the group: Cy's device let in by it, its join made.
    const l = decodeLink(await laptop.id.createLink(null, false, undefined, { key: laptop.key as never, group: 'team' }));
    await laptop.id.admit(l.id, hex(cys.key), laptop.key as never);
    await all([laptop, cys]);
    await cys.id.joinPolicy(l, cys.key as never);
    await all([laptop, cys]);
    await laptop.cp.writeNow();
    await all([laptop, cys]);
    expect(await inGroup(laptop, 'team', cy.id)).toBe(true);
    // Taken out of the group.
    await laptop.id.adminOp({ t: 'revoke', group: 'team', who: cy.id } as never, laptop.key as never);
    await laptop.cp.writeNow();
    await all([laptop, cys]);
    expect(await inGroup(laptop, 'team', cy.id)).toBe(false);
    // The same join made again, after it all.
    const join = (await cys.id.records()).find((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.link === l.id)!.op;
    await cys.id.makePolicy(join as never, cys.key as never);
    await all([laptop, cys]);
    await laptop.cp.writeNow();
    await all([laptop, cys]);
    for (const d of [laptop, cys]) expect(await inGroup(d, 'team', cy.id), d.label).toBe(false);
    // Let in by it again (a device that may says so anew), the join counts.
    expect(await laptop.id.letInBy(l.id, hex(cys.key))).toBe(false);
    await laptop.id.admit(l.id, hex(cys.key), laptop.key as never);
    await all([laptop, cys]);
    await cys.id.makePolicy(join as never, cys.key as never);
    await all([laptop, cys]);
    await laptop.cp.writeNow();
    await all([laptop, cys]);
    for (const d of [laptop, cys]) expect(await inGroup(d, 'team', cy.id), d.label).toBe(true);
  });
});
