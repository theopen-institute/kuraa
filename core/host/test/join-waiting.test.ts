// A join welcomed and not made yet, as the device had not said whose it is (1064, step 3): kept on disk, so a restart
// makes it once it has. In memory alone, the device had the workspace and was in no one's People, for good.
import { afterEach, describe, expect, it } from 'vitest';
import { decodeLink } from '../src/peers/invite.js';
import { NOT_SAID_YET } from '../src/peers/policyMaking.js';
import { Welcomes, type WelcomesContext } from '../src/peers/welcomes.js';
import { clean, device, found, give, hex, says, someone, type Dev } from './policySim.js';

afterEach(clean);

/** The part of a node a waiting join is made again with: started anew, it holds nothing in memory. */
const started = (d: Dev) => new Welcomes({ identity: d.id, signingKeyNow: async () => d.key } as unknown as WelcomesContext);

describe('a join that waits for its device to say whose it is (1064)', () => {
  it('is made after a restart, once the device has said so', async () => {
    const ada = someone('Ada');
    const mac = await found(ada);
    const text = await mac.id.createLink(null, true, undefined, { key: mac.key as never });
    const l = decodeLink(text);
    const bos = await device(someone('Bo'), 'Bo’s', (await mac.id.workspace())!, await mac.id.pin());
    const word = (await mac.id.letInWord(l.id, hex(bos.key), mac.key as never))!;
    await give(mac, bos);
    // Welcomed before it has said whose it is: the join cannot be made, and waits.
    await expect(bos.id.joinPolicy(l, bos.key as never, word)).rejects.toThrow(NOT_SAID_YET);
    await bos.id.setJoinWaiting({ link: text, letIn: word });
    // A restart, still not said: it waits still.
    expect(await started(bos).joinAgain()).toBe(false);
    expect(await bos.id.joinWaiting()).toEqual({ link: text, letIn: word });
    // Said; the key store not answering just then (1065): it waits still.
    await says(bos);
    const locked = new Welcomes({ identity: bos.id, signingKeyNow: async () => { throw new Error('The key store did not answer'); }, log: () => undefined } as unknown as WelcomesContext);
    expect(await locked.joinAgain()).toBe(false);
    expect(await bos.id.joinWaiting()).toEqual({ link: text, letIn: word });
    // Another restart: the join is made, and nothing waits.
    expect(await started(bos).joinAgain()).toBe(true);
    expect(await bos.id.joinWaiting()).toBeNull();
    await give(bos, mac);
    expect((await mac.id.devices()).in.has(bos.self)).toBe(true);
    // One whose link is no link can never be made: let go of.
    await bos.id.setJoinWaiting({ link: 'kuraa-invite:nothing' });
    expect(await new Welcomes({ identity: bos.id, signingKeyNow: async () => bos.key, log: () => undefined } as unknown as WelcomesContext).joinAgain()).toBe(false);
    expect(await bos.id.joinWaiting()).toBeNull();
  });
});
