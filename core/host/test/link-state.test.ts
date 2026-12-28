// One answer to whether a link still lets people in (1064, step 2): linkState, from what shuts links (linksShut).
import { afterEach, describe, expect, it } from 'vitest';
import { linkState } from '../src/peers/inviting.js';
import { decodeLink } from '../src/peers/invite.js';
import { clean, found, grant, letIn, meet, someone } from './policySim.js';

afterEach(clean);

describe('a link’s state (1064)', () => {
  it('is used before revoked, revoked before expired, and active otherwise; never expiring at 0', () => {
    const shut = { used: new Set(['u', 'both']), revoked: new Set(['r', 'both']) };
    expect(linkState({ id: 'u', expires: 5 }, shut, 10)).toBe('used');
    expect(linkState({ id: 'both' }, shut, 10)).toBe('used');
    expect(linkState({ id: 'r', expires: 5 }, shut, 10)).toBe('revoked');
    expect(linkState({ id: 'x', expires: 10 }, shut, 10)).toBe('expired');
    expect(linkState({ id: 'x', expires: 11 }, shut, 10)).toBe('active');
    expect(linkState({ id: 'x', expires: 0 }, shut, 10)).toBe('active');
  });

  it('is read alike on every device: used by a join that counts, revoked by an unlink another admin made', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const mac = await found(ada);
    const bos = (await letIn(mac, bo))!;
    await grant(mac, bo, 'admin');
    await meet(mac, bos); await meet(bos, mac);
    const stateOn = async (d: typeof mac, link: string) => linkState({ id: link }, await d.id.linksShut(), Date.now());
    // The link Bo joined by, for one person: used, on both.
    const joined = (await mac.id.links())[0]!.id;
    expect(await stateOn(mac, joined)).toBe('used');
    expect(await stateOn(bos, joined)).toBe('used');
    // A link Ada made, unlinked by Bo on his device: revoked on Ada's once heard.
    const link = decodeLink(await mac.id.createLink(null, false, undefined, { key: mac.key as never })).id;
    await meet(mac, bos);
    expect(await stateOn(mac, link)).toBe('active');
    await bos.id.revokeLink(link, bos.key as never);
    await meet(bos, mac);
    expect(await stateOn(mac, link)).toBe('revoked');
  });
});
