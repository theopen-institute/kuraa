// The faults two reviews of 27 December showed in what came after 0.38.0 (1043 to 1053), each as it was shown: on the
// policy's simulator (policySim.ts), the app's own code throughout. Record 1057.
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { another, clean, device, found, give, grant, handOver, hex, letIn, meet, removeP, revokeBy, role, says, someone, type Dev, type P } from './policySim.js';
import { move, rotate } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};

const setKey = (p: P, k: { publicKey: Buffer; secretKey: Buffer }) => {
  p.key = k as never;
  Object.assign(p.person, { publicKey: k.publicKey, secretKey: k.secretKey });
};

describe('the reviews of 27 December', () => {
  it('reads the log on where someone’s recovery had not heard of their identity’s move: what a device stated under the moved-to key placed stays placed', async () => {
    const [ada, bo, cy, di] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Di')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await letIn(laptop, cy);
    const dis = (await letIn(laptop, di))!;
    await all([laptop, phone, bos, dis], 2);
    const before = [...bo.events];
    // Bo moves his identity to a new key (another computer of his), and a tablet stated under it removes Cy.
    const k2 = crypto.keyPair();
    bo.events.push(await move(bo.events, edSigner(bo.key as never), edSigner(k2 as never), [hex(bos.key)]));
    setKey(bo, k2);
    await bos.id.publishIdentity(bo.events);
    const tablet = await another(bos, 'Bo-tablet');
    await removeP(tablet, cy);
    await all([laptop, phone, bos, tablet, dis], 2);
    expect(await role(laptop, cy)).toBeNull();
    // That computer lost: Bo recovers from a log without the move.
    const next = crypto.keyPair();
    const events = [...before, rotate(before, bo.recovery as never, next as never, [hex(bos.key)])];
    bo.events.splice(0, bo.events.length, ...events);
    setKey(bo, bo.recovery);
    bo.recovery = next as never;
    await bos.id.publishIdentity(bo.events);
    await says(bos);
    await all([laptop, phone, bos, dis], 3);
    // The log is read to its end on every device, and the owner goes on changing who is in.
    for (const d of [laptop, phone, bos, dis]) expect((await d.id.settled()).waitingFor, d.label).toBeNull();
    await grant(laptop, di, 'admin');
    const ed = someone('Ed');
    const eds = (await letIn(laptop, ed))!;
    await all([laptop, phone, bos, dis, eds], 3);
    for (const d of [laptop, phone, bos, dis]) expect([await role(d, di), await role(d, ed), await role(d, cy), await role(d, bo)], d.label).toEqual(['admin', 'member', null, 'admin']);
  });

  it('keeps in those a device let in, though its key is stated by a second identity after its person was taken out', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await all([laptop, bos], 2);
    const cys = (await letIn(bos, cy))!;
    await all([laptop, bos, cys], 2);
    await removeP(laptop, bo);
    await laptop.cp.writeNow();
    await meet(laptop, cys);
    expect(await role(laptop, cy)).toBe('member');
    // Bo states the same key under a new identity.
    const was = bos.p;
    bos.p = someone('Other');
    await says(bos);
    bos.p = was;
    for (const d of [cys, laptop]) await d.id.takeRecords(JSON.parse(JSON.stringify(await bos.id.records())));
    await all([laptop, cys], 2);
    for (const d of [laptop, cys]) expect(await role(d, cy), d.label).toBe('member');
  });

  it('notes a sign-out though a change in the tail waits for good, so what the signed-out device makes after counts for nothing', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    await all([laptop, bos, cys], 2);
    // A second device of Bo's makes a change; only the change reaches anyone, never the device's statement.
    const b3 = await device(bo, 'Bo-3', (await laptop.id.workspace())!, await laptop.id.pin());
    await give(bos, b3);
    await says(b3);
    await removeP(b3, cy);
    await laptop.id.takeRecords(JSON.parse(JSON.stringify((await b3.id.records()).filter((r) => r.kind === 'policy' && r.by === b3.self))));
    expect((await laptop.id.settled()).tailWaitsFor).toMatch(/^s:/);
    // Ada signs her phone out: noted by the primary device all the same.
    const phone = await another(laptop, 'Ada-2');
    await all([laptop, phone, bos, cys], 2);
    await revokeBy(laptop, phone.key);
    await laptop.cp.writeNow().catch(() => null);
    const read = await laptop.id.settled();
    expect(read.keys.filter((k) => k.startsWith('o:'))).toHaveLength(1);
    expect(read.tailWaitsFor).toMatch(/^s:/);
    // The phone, not having heard, makes Cy an admin: it counts for nothing, before the primary device confirms and after.
    await grant(phone, cy, 'admin');
    await give(phone, laptop);
    expect(await role(laptop, cy)).toBe('member');
    await laptop.cp.writeNow().catch(() => null);
    expect(await role(laptop, cy)).toBe('member');
  });

  it('says no second copy once every device has crossed to one beginning (1048), nor after another tidying', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    await all([laptop, phone, bos, cys], 2);
    // The primary device tidies; the phone, not having heard, signs it out, takes over and (1048) begins again.
    await laptop.cp.beginAgain();
    await meet(laptop, cys);
    await revokeBy(phone, laptop.key);
    expect(await phone.cp.takeTerm()).toBe(true);
    await all([phone, bos, cys]);
    const pin = await phone.id.pin();
    for (const d of [phone, bos, cys]) {
      expect(await d.id.pin()).toBe(pin);
      expect((await d.cp.settling()).copies ?? []).toEqual([]);
      expect([...(await d.id.beginningsBeside())]).toEqual([]);
    }
    await phone.cp.beginAgain();
    await all([phone, bos, cys]);
    for (const d of [phone, bos, cys]) expect((await d.cp.settling()).copies ?? []).toEqual([]);
  });

  it('neither holds nor says a beginning beside its own that carries a handover’s word no owner’s identity signed', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await laptop.cp.writeNow();
    await all([laptop, bos], 2);
    const first = (await laptop.id.pin())!;
    await laptop.cp.beginAgain();
    await all([laptop, bos], 2);
    // Bo's changed app makes a beginning beside it, the workspace his by a word he signed himself.
    const state = (await bos.id.policy()).state!(first);
    const word = { who: bo.id, n: 1, personKey: hex(bo.key), given: 'ab'.repeat(64), signer: hex(bos.key) };
    const forged = await (bos.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making.makePolicy({ t: 'genesis', state: { ...state, owner: bo.id, after: first }, handed: word }, bos.key);
    await all([laptop, bos], 2);
    expect((await laptop.id.records()).some((r) => r.subject === forged)).toBe(false);
    expect(await laptop.id.linesBeside()).toEqual([]);
    expect((await laptop.cp.settling()).copies ?? []).toEqual([]);
  });

  it('knows it passed the confirming on and that the device named has not gone on yet, so the workspace is not taken off it unheard', async () => {
    const ada = someone('Ada');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    await all([laptop, phone], 2);
    expect(await laptop.cp.passTo(hex(phone.key))).toBe(true);
    expect((await laptop.cp.settling()).stoodDown).toBe(true);
    // The phone hears, and goes on: nothing is held back for it any more.
    await meet(laptop, phone);
    await grant(phone, ada, 'admin').catch(() => null);
    const bo = someone('Bo');
    await letIn(phone, bo);
    await phone.cp.writeNow();
    await meet(laptop, phone);
    expect((await laptop.cp.settling()).stoodDown).toBeUndefined();
  });

  it('ends with one owner every device reads, and a primary device, where the workspace is handed on twice and the second giver’s device signed out before the others hear', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    const bo2 = await another(bos, 'Bo-2');
    await all([laptop, phone, bos, cys, bo2], 3);
    // Ada hands the workspace to Bo; Bo's second device becomes its primary device and hands it back; Bo's first
    // device signs that one out before anyone else has heard of the second handover.
    await handOver(laptop, bo);
    await all([laptop, phone, bos, cys, bo2], 1);
    await meet(bos, bo2);
    expect(await bo2.cp.takeTerm()).toBe(true);
    await handOver(bo2, ada);
    await meet(bo2, bos);
    await revokeBy(bos, bo2.key);
    const on = [laptop, phone, bos, cys];
    await all(on, 7);
    for (const d of on) await d.cp.takeTerm().catch(() => false);
    await all(on);
    const pin = await laptop.id.pin();
    for (const d of on) {
      expect((await d.id.policy()).owner, d.label).toBe(ada.id);
      expect(await d.id.pin(), d.label).toBe(pin);
    }
    expect((await laptop.id.settled()).writer).toBeTruthy();
  });

  it('keeps a workspace handed on twice, from two of its owner’s devices, as two copies: each with a primary device of its own, and each said to the other’s people', async () => {
    const [ada, bo, cy, dee] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Dee')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    const cys = (await letIn(laptop, cy))!;
    const dees = (await letIn(laptop, dee))!;
    await laptop.cp.writeNow();
    await all([laptop, phone, bos, cys, dees], 2);
    const bo2 = await another(bos, 'Bo-2');
    await all([laptop, phone, bos, cys, bo2, dees], 2);
    // The laptop hands the workspace to Bo, whose first device alone hears; the phone signs the laptop out and hands
    // it to Bo too, heard by everyone else.
    await handOver(laptop, bo);
    await meet(laptop, bos);
    await revokeBy(phone, laptop.key);
    await phone.cp.takeTerm();
    await meet(phone, cys);
    await handOver(phone, bo);
    await meet(phone, cys);
    await meet(phone, bo2);
    const on = [phone, bos, bo2, cys, dees];
    await all(on);
    await bo2.cp.takeTerm();
    await bos.cp.takeTerm();
    await all(on);
    await grant(bo2, cy, 'admin');
    await all(on);
    // Dee's, which made neither beginning and heard both, goes on under the lesser: either copy's.
    const theirs = [phone, bo2, cys];
    const pin = await bo2.id.pin();
    expect(await bos.id.pin()).not.toBe(pin);
    for (const d of theirs) {
      expect(await d.id.pin(), d.label).toBe(pin);
      // What Bo's second device changed is placed: its copy's primary device is itself, not the other copy's.
      expect((await d.id.settled()).tail, d.label).toHaveLength(0);
      expect(await role(d, cy), d.label).toBe('admin');
      expect((await d.id.linesBeside()).map((l) => l.genesis), d.label).toEqual([await bos.id.pin()]);
    }
    expect((await bo2.cp.settling()).writer).toBe('here');
    expect((await bos.cp.settling()).writer).toBe('here');
    expect((await bos.id.linesBeside()).map((l) => l.genesis)).toEqual([pin]);
    expect([pin, await bos.id.pin()]).toContain(await dees.id.pin());
    expect((await dees.id.settled()).tail).toHaveLength(0);
  });
});
