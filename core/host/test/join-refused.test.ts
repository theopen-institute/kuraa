// A join refused after the welcome (1061): a link for one person, its maker's word given to two devices before either
// join was heard. The second in the order is refused; its device is told so (joinRefusedHere), not left neither in nor out.
import { afterEach, describe, expect, it } from 'vitest';
import { decodeLink } from '../src/peers/invite.js';
import { clean, device, found, give, hex, meet, says, someone, type Dev } from './policySim.js';

afterEach(clean);

describe('a join refused after the welcome (1061)', () => {
  it('is said on the device whose join it was, and on no device that is in', async () => {
    const ada = someone('Ada');
    const mac = await found(ada);
    const text = await mac.id.createLink(null, true, undefined, { key: mac.key as never });
    const l = decodeLink(text);
    const ws = (await mac.id.workspace())!;
    const joined: Dev[] = [];
    for (const name of ['Bo', 'Cy']) {
      const p = someone(name);
      const d = await device(p, `${name}'s`, ws, await mac.id.pin());
      const word = (await mac.id.letInWord(l.id, hex(d.key), mac.key as never))!;
      expect(word, `${name}: the word`).toBeTruthy();
      await give(mac, d);
      await says(d);
      await d.id.joinPolicy(l, d.key as never, word);
      joined.push(d);
    }
    for (let i = 0; i < 3; i++) for (const d of joined) { await meet(d, mac); }
    const said = await Promise.all(joined.map((d) => d.id.joinRefusedHere()));
    const inNow = await Promise.all(joined.map(async (d) => (await mac.id.devices()).in.has(d.self)));
    expect(inNow.filter(Boolean)).toHaveLength(1);
    expect(said[inNow.indexOf(true)]).toBeNull();
    expect(said[inNow.indexOf(false)]).toBe('linkUsed');
    expect(await mac.id.joinRefusedHere()).toBeNull();
  });
});
