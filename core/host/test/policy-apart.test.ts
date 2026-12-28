// Things done apart, with the writer away, on real identities, invite links and checkpointing (1013; found by the
// review of 24 December).
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, device, found, give, grant, letIn, meet, removeP, role, says, someone, type Dev, type P } from './policySim.js';
import { decodeLink } from '../src/peers/invite.js';

afterEach(clean);

describe('someone taken out while, apart, they let others in', () => {
  // Removing a person voided what they did beside it, where cutting their key did not: a newcomer's identity and
  // join fell after the removal in what is not placed.
  it('nothing is taken away from what they did beside it: those they let in stay in', async () => {
    const ada = someone('Ada'), bo = someone('Bo');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await meet(laptop, bos);
    await meet(laptop, phone);
    await laptop.cp.writeNow();
    await meet(laptop, bos);
    await meet(laptop, phone);
    // Ada's phone takes Bo out. Bo's device has not heard, and lets two people in.
    await removeP(phone, bo);
    const people: P[] = [someone('Cy'), someone('Dee')];
    const devs: Dev[] = [];
    for (const p of people) devs.push((await letIn(bos, p))!);
    for (const d of devs) await meet(bos, d);
    await meet(phone, devs[0]!);
    // Before the writer places anything, and after.
    expect(await Promise.all(people.map((p) => role(devs[0]!, p)))).toEqual(['member', 'member']);
    expect(await role(devs[0]!, bo)).toBeNull();
    await meet(laptop, devs[0]!);
    await laptop.cp.writeNow();
    expect((await laptop.id.settled()).tail).toEqual([]);
    expect(await Promise.all(people.map((p) => role(laptop, p)))).toEqual(['member', 'member']);
    expect(await role(laptop, bo)).toBeNull();
  });
});

describe('someone taken out who, apart, makes rules of their own (1058, changing 1039’s finding 2)', () => {
  it('what they made beside their removal keeps its place, as anyone’s made not knowing of it: it stands until an admin undoes it', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    const bos = (await letIn(laptop, bo))!;
    const cys = (await letIn(laptop, cy))!;
    await grant(laptop, bo, 'admin');
    for (const d of [bos, cys, phone]) await meet(laptop, d);
    await laptop.cp.writeNow();
    for (const d of [bos, cys, phone]) await meet(laptop, d);
    // Ada's phone, not the writer, takes Bo out; Cy's device hears. Bo's, without it, says only Bo may change any file.
    await removeP(phone, bo);
    await meet(phone, cys);
    await bos.id.adminOp({ t: 'perm', path: '', write: [bo.id] } as never, bos.key as never);
    await give(bos, cys);
    const may = async (d: Dev, p: P) => (await d.id.policy()).mayWrite(p.id, 'notes.md');
    // The writer hears both and places them: Bo is out, and the rule stands, on every device alike.
    await give(cys, laptop);
    await laptop.cp.writeNow();
    expect((await laptop.id.settled()).tail).toEqual([]);
    await give(laptop, cys);
    for (const d of [laptop, cys]) {
      expect(await role(d, bo)).toBeNull();
      expect(await may(d, cy)).toBe(false);
    }
    // Ada undoes it.
    await laptop.id.adminOp({ t: 'perm', path: '', write: [ada.id, cy.id].sort() } as never, laptop.key as never);
    await laptop.cp.writeNow();
    await meet(laptop, cys);
    expect([await may(cys, cy), await may(laptop, cy)]).toEqual([true, true]);
  });
});

describe('a join that reaches the writer before its maker’s statement for their key', () => {
  it('is not placed until the statement is here, and counts then', async () => {
    const ada = someone('Ada'), dee = someone('Dee');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const l = decodeLink(await laptop.id.createLink(null, true, undefined, { key: laptop.key as never }));
    const d = await device(dee, 'Dee', await laptop.id.workspace(), await laptop.id.pin());
    const word = (await laptop.id.letInWord(l.id, d.key.publicKey.toString('hex'), laptop.key as never))!;
    await d.id.takeRecords(JSON.parse(JSON.stringify(await laptop.id.records())));
    await says(d);
    await d.id.joinPolicy(l, d.key as never, word);
    const all = JSON.parse(JSON.stringify(await d.id.records())) as { kind: string }[];
    // The operations first; a checkpoint written; then the rest.
    await laptop.id.takeRecords(all.filter((r) => r.kind === 'policy'));
    await laptop.cp.writeNow();
    expect((await laptop.id.settled()).tail.some((r) => r.op?.t === 'join')).toBe(true);
    await laptop.id.takeRecords(all);
    await laptop.cp.writeNow();
    expect((await laptop.id.settled()).tail).toEqual([]);
    expect(await role(laptop, dee)).toBe('member');
  });
});

describe('a change that names one no device holds', () => {
  it('is not said to wait: nothing can place it', async () => {
    const ada = someone('Ada'), bo = someone('Bo');
    const laptop = await found(ada);
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await meet(laptop, bos);
    const had = new Set((await bos.id.records()).map((r) => r.sig));
    await grant(bos, someone('X'), 'member');
    const lost = (await bos.id.records()).find((r) => r.kind === 'policy' && !had.has(r.sig))!;
    await grant(bos, someone('Y'), 'member');
    await laptop.id.takeRecords(JSON.parse(JSON.stringify((await bos.id.records()).filter((r) => r !== lost))));
    await laptop.cp.writeNow();
    const s = await laptop.cp.settling();
    expect((await laptop.id.settled()).tail).toHaveLength(1);
    expect(s.unmovedSince).toBeNull();
    expect(s.waitingFor).toBe(lost.subject);
  });
});
