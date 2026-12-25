// What the review of 24 December found in the one log (1013), each shown and mended: a workspace handed on before
// its first checkpoint, histories made by 0.36.4, more waiting than a checkpoint once placed, a writer dropped, and
// the writing moved off a device by its owner.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, handOver, hex, letIn, meet, recover, revokeBy, role, someone } from './policySim.js';
import { makeOp, type PolicyEntry } from '../src/peers/policyOps.js';
import { policyRead, recordOrder } from '../src/peers/policyOrder.js';
import { signRecord, type MemberRecord } from '../src/peers/records.js';

afterEach(clean);

describe('a workspace handed on before its first checkpoint (as an update finds it)', () => {
  // A handover placed that counted ended its writer's term, whoever's: the new owner's only device, having placed it
  // in its own first checkpoint, settled nothing after, and could hand nothing on.
  it('the new owner’s only device places the handover and goes on settling', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy');
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await meet(adas, bos);
    await handOver(adas, bo);
    await meet(adas, bos);
    expect((await bos.id.policy()).owner).toBe(bo.id);
    expect((await bos.cp.writeNow())?.appoints?.n).toBe(1);
    await grant(bos, cy, 'member');
    expect((await bos.cp.writeNow())?.placed.length).toBe(1);
    expect(await bos.cp.settling()).toMatchObject({ writer: 'here', unmovedSince: null });
    expect((await bos.id.settled()).tail).toEqual([]);
  });

  it('nor does a handover and the handover back, in one checkpoint, end the term of the device that is the owner’s again', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy');
    const adas = await found(ada);
    await adas.cp.writeNow();
    const bos = (await letIn(adas, bo))!;
    await meet(adas, bos);
    await handOver(adas, bo);
    await meet(adas, bos);
    await handOver(bos, ada);
    await meet(adas, bos);
    expect(await adas.cp.writeNow()).toBeTruthy();
    await grant(adas, cy, 'member');
    expect((await adas.cp.writeNow())?.placed.length).toBe(1);
    expect(await adas.cp.settling()).toMatchObject({ writer: 'here', unmovedSince: null });
  });
});

describe('histories made and settled by 0.36.4, read from the top as the update reads them', () => {
  // An operation waited for every claim on its key not placed, those restated under a later key of its maker's
  // identity too, and so fell past other people's key cuts: someone who had added a phone, signed their laptop out
  // and moved their identity's key was out after the update (`moved`), with nothing done beside anything.
  const dir = join(import.meta.dirname, 'histories-0.36.4');
  for (const f of readdirSync(dir).sort()) {
    it(`${f}: the same owner and roles`, () => {
      const h = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { ws: { id: string }; pin: string; names: Record<string, string>; owner: string; roles: Record<string, string | null>; records: MemberRecord[] };
      const p = policyRead(recordOrder(h.records.filter((r) => r.kind !== 'checkpoint'), h.ws.id, h.pin), h.ws.id, h.pin);
      expect(h.names[p.owner!]).toBe(h.owner);
      expect(Object.fromEntries(Object.entries(h.names).map(([id, name]) => [name, p.role(id)]))).toEqual(h.roles);
    });
  }
});

describe('a handover long settled, its giver’s identity recovered since, read from the top as the update reads it', () => {
  // A handover goes after everything that cuts a key, so with no checkpoint left it fell after the recovery: the
  // workspace was its giver's again, and what the new owner had done counted for nothing. A device that followed it
  // in the chain of before kept which (0942), and reads it as it was settled.
  it('counts still, with what the new owner did, on a device that had followed it', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy');
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await meet(adas, bos);
    await handOver(adas, bo);
    await adas.cp.writeNow();
    await meet(adas, bos);
    await grant(bos, cy, 'admin');
    await bos.cp.writeNow();
    await meet(adas, bos);
    await recover(adas, [adas.key]);
    await meet(adas, bos);
    expect((await bos.id.policy()).owner).toBe(bo.id);
    const ws = (await bos.id.workspace())!.id, pin = (await bos.id.pin())!;
    const records = (await bos.id.records()).filter((r) => r.kind !== 'checkpoint');
    const handover = records.find((r) => r.op?.t === 'owner')!.subject;
    const p = policyRead(recordOrder(records, ws, pin, undefined, undefined, handover), ws, pin);
    expect(p.owner).toBe(bo.id);
    expect(p.role(cy.id)).toBe('admin');
    // One that had not (it joined since): the giver's, until the first checkpoint reaches it.
    expect(policyRead(recordOrder(records, ws, pin), ws, pin).owner).toBe(ada.id);
  });
});

describe('a claim that reaches the writer before the change of its identity that brings in its key', () => {
  // Placed before it, the claim counted for nothing for good, and so did what its device had made.
  it('waits for it, with what its device made, and counts then', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), dee = someone('Dee');
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await grant(adas, bo, 'admin');
    await adas.cp.writeNow();
    await meet(adas, bos);
    // Bo recovers his identity, and pairs a new device after: its only claim is by the identity's new key.
    await recover(bos, [bos.key]);
    const newer = await another(bos, 'new');
    await grant(newer, dee, 'member');
    const all = JSON.parse(JSON.stringify(await newer.id.records())) as MemberRecord[];
    await adas.id.takeRecords(all.filter((r) => !(r.kind === 'key-event' && r.event?.t === 'rot')));
    await adas.cp.writeNow();
    expect((await adas.id.settled()).tail.some((r) => r.op?.t === 'grant')).toBe(true);
    await adas.id.takeRecords(all);
    await adas.cp.writeNow();
    expect((await adas.id.settled()).tail).toEqual([]);
    expect(await role(adas, dee)).toBe('member');
  });
});

describe('more waiting than a checkpoint once placed (500)', () => {
  // The checkpoint that appoints must place what lets it (the cut of the lost writer's key, which comes late in the
  // order): past 500 entries it could not, and nothing settled again.
  it('a lost writer signed out with 520 changes waiting: the owner’s other device places them all and goes on', async () => {
    const ada = someone('Ada'), bo = someone('Bo');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await laptop.cp.writeNow();
    await meet(laptop, phone);
    await meet(laptop, bos);
    const ws = (await bos.id.workspace())!, deviceKey = await bos.id.deviceKey(), by = await bos.id.makerStatement(hex(bos.key));
    let parents = (await bos.id.policy()).heads;
    const made: MemberRecord[] = [];
    for (let i = 0; i < 520; i++) {
      const e: PolicyEntry = makeOp(ws.id, { t: 'perm', path: `f${i}/`, write: ['admins'] } as never, parents, bos.key as never, by);
      parents = [e.id];
      made.push(signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, person: by!.person, n: by!.n } as never, deviceKey as never));
    }
    await phone.id.takeRecords(made);
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.writeNow()).toMatchObject({ appoints: { n: 2 } });
    expect((await phone.id.settled()).tail).toEqual([]);
    expect(await phone.cp.settling()).toMatchObject({ writer: 'here', unmovedSince: null });
  }, 60_000);
});

describe('the writer’s key dropped by the policy, not revoked by its identity', () => {
  // Any key of the owner's can drop another of theirs, a key signed out too, from before its own cut was placed: a
  // drop alone makes no one the writer over one whose term stands (the second full audit, R1). The identity's word does.
  it('another device of the owner’s goes on once their identity revokes the writer’s key, not by the drop alone', async () => {
    const ada = someone('Ada'), bo = someone('Bo');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    await laptop.cp.writeNow();
    await meet(laptop, phone);
    expect(await phone.cp.settling()).toMatchObject({ writer: 'elsewhere', ownersOther: true });
    await phone.id.dropKey(hex(laptop.key), [], phone.key as never);
    await grant(phone, bo, 'member');
    expect(await phone.cp.writeNow(true)).toBeNull();
    expect(await phone.cp.settling()).toMatchObject({ writer: 'elsewhere' });
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.writeNow()).toMatchObject({ appoints: { n: 2 } });
    expect(await phone.cp.settling()).toMatchObject({ writer: 'here', unmovedSince: null });
  });
});

describe('the writing moved off a device by its owner', () => {
  // The writer was whichever of the owner's devices opened first after the update, a phone perhaps, and the only way
  // on from it was to sign it out.
  it('the writer ends its term; another of the owner’s goes on where its person says so, and the first likewise', async () => {
    const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy');
    const phone = await found(ada);
    await phone.cp.writeNow();
    // Alone, it has nowhere to move it.
    expect((await phone.cp.settling()).canMove).toBeUndefined();
    const laptop = await another(phone, 'laptop');
    expect(await phone.cp.settling()).toMatchObject({ writer: 'here', canMove: true });
    // Not the writer: nothing to end.
    expect(await laptop.cp.endTerm()).toBe(false);
    expect(await phone.cp.endTerm()).toBe(true);
    expect(await phone.cp.settling()).toMatchObject({ writer: 'none', stoodDown: true });
    // The phone takes no term by itself now, whatever waits.
    await grant(phone, bo, 'member');
    expect(await phone.cp.writeNow()).toBeNull();
    await meet(phone, laptop);
    // Nor the laptop: it is the writer once its person says so there.
    expect(await laptop.cp.writeNow()).toBeNull();
    expect(await laptop.cp.settling()).toMatchObject({ writer: 'none', canTake: true });
    expect(await laptop.cp.writeNow(true)).toMatchObject({ appoints: { n: 2 } });
    await meet(phone, laptop);
    expect(await laptop.cp.settling()).toMatchObject({ writer: 'here', unmovedSince: null });
    expect(await phone.cp.settling()).toMatchObject({ writer: 'elsewhere', ownersOther: true });
    expect(await role(phone, bo)).toBe('member');
    // The laptop ends its term too; asked, the phone is the writer again.
    expect(await laptop.cp.endTerm()).toBe(true);
    await meet(phone, laptop);
    expect(await laptop.cp.settling()).toMatchObject({ writer: 'none', stoodDown: true });
    expect(await phone.cp.takeTerm()).toBe(true);
    await grant(phone, cy, 'member');
    expect((await phone.cp.writeNow())?.placed.length).toBe(1);
    await meet(phone, laptop);
    expect(await laptop.cp.settling()).toMatchObject({ writer: 'elsewhere' });
    expect((await laptop.cp.settling()).stoodDown).toBeUndefined();
  });
});
