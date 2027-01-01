// A device removed on one of your devices, and your identity recovered on another that had not heard (1061): the
// recovery keeps it, as the later word, and the removal is undone. It is said: what is known of your keys names it
// (keysOf's `passed`), Your devices shows it, and removing it again takes.
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, hex, meet, recover, revokeBy, someone, type Dev } from './policySim.js';

afterEach(clean);
const all = async (ds: Dev[]) => { for (let i = 0; i < 3; i++) for (const a of ds) for (const b of ds) if (a !== b) await meet(a, b); };

describe('a device removed before a recovery that kept it (1061)', () => {
  it('is named as such once the removal is heard, and no more once it is removed again', async () => {
    const ada = someone('Ada');
    const mac = await found(ada);
    const phone = await another(mac, 'phone');
    const ipad = await another(mac, 'ipad');
    await all([mac, phone, ipad]);
    // Removed on the Mac; recovered on the iPad, which has not heard, keeping all three.
    await revokeBy(mac, phone.key);
    expect((await mac.id.keysOf(ada.id)).passed).toEqual([]);
    await recover(ipad, [ipad.key, phone.key, mac.key]);
    expect((await ipad.id.keysOf(ada.id)).passed).toEqual([]);
    await all([mac, ipad]);
    // Heard now: the phone is in still, and said to have been removed before.
    for (const d of [mac, ipad]) {
      expect((await d.id.devices()).in.has(phone.self), `${d.label}: the phone in`).toBe(true);
      expect((await d.id.keysOf(ada.id)).passed, d.label).toEqual([hex(phone.key)]);
    }
    // Removed again, by the identity's key now: out, and nothing left to say.
    await revokeBy(ipad, phone.key);
    await all([mac, ipad]);
    for (const d of [mac, ipad]) {
      expect((await d.id.devices()).in.has(phone.self), `${d.label}: the phone out`).toBe(false);
      expect((await d.id.keysOf(ada.id)).passed, d.label).toEqual([]);
    }
  });

  it('names no device a recovery was asked to bring back (the removal known, and undone on purpose)', async () => {
    const ada = someone('Ada');
    const mac = await found(ada);
    const phone = await another(mac, 'phone');
    await all([mac, phone]);
    await revokeBy(mac, phone.key);
    await recover(mac, [mac.key]);
    expect((await mac.id.keysOf(ada.id)).passed).toEqual([]);
  });
});

describe('Your devices, as the app shows them (1061)', () => {
  it('says a device removed before the recovery, but one the recovery here took back knowingly', async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { createPerson, personInfo, recoverPerson, recoveryLine } = await import('../src/peers/person.js');
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-removed-before-')), 'person.json');
    const p = await createPerson('Ada', file);
    const [phone, ipad] = ['11'.repeat(32), '22'.repeat(32)];
    const about = { keys: [phone, ipad].map((key) => ({ key, names: [], held: false, stated: true, seen: null })), cut: [], passed: [phone, ipad] };
    const said = async () => (await personInfo([phone, ipad], about, file)).keys.filter((k) => k.removedBefore).map((k) => k.key);
    expect(await said()).toEqual([phone, ipad]);
    // Recovered here, the iPad taken back knowingly: only the phone is said.
    await recoverPerson((await recoveryLine(file))!, [phone], file, [ipad]);
    expect(p.id).toBe((await personInfo([], about, file)).identity!.id);
    expect(await said()).toEqual([phone]);
    // And as your settings say of one kept on another device of yours (1156).
    expect((await personInfo([phone, ipad], about, file, { kept: [phone] })).keys.some((k) => k.removedBefore)).toBe(false);
  });
});
