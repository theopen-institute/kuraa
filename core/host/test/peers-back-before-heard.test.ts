// Someone who left while only one other was there to hear it, and was let back in by someone who had not, stays in as
// their old leaving comes (1144, found by the people sim): between real hosts, by their own syncing.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SLOW, dirs, inviteFrom, joinWorkspace, pair, personFor, start, testnet, until } from './peers-setup.js';
import type { RunningHost } from '../src/index.js';

describe('someone let back in by one who had not heard that they left (1144)', () => {
  it('is given their place again as it is heard, and syncs on', async () => {
    const { a, b, dirA, dirB } = await pair();
    const folder = () => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
      dirs.push(parent);
      return join(parent, 'notes');
    };
    const bootstrap = testnet.bootstrap as never;
    const [first, second] = [folder(), folder()];
    const person = await personFor(first, 'Cy');
    const role = async (h: RunningHost) => (await h.host.peers!.node.policy()).policy.role(person.id);
    await joinWorkspace({ dir: first, invitation: await inviteFrom(a), name: 'cee', person, bootstrap, timeoutMs: 20_000 * SLOW });
    let c = await start(first, { person });
    await until(async () => (await role(a)) === 'member' && (await role(b)) === 'member', 30_000 * SLOW, 'Cy in, on both devices');

    // Cy leaves with Bo's device alone on, and Bo's goes before Ada's is back.
    await a.close();
    await c.host.peers!.leave();
    await until(async () => (await role(b)) === null, 30_000 * SLOW, 'Cy’s leaving heard on Bo’s device');
    await c.close();
    await b.close();
    const again = await start(dirA);
    expect(await role(again)).toBe('member');
    await joinWorkspace({ dir: second, invitation: await inviteFrom(again), name: 'cee', person, bootstrap, timeoutMs: 20_000 * SLOW });
    c = await start(second, { person });
    await until(async () => (await role(again)) === 'member' && (await role(c)) === 'member', 30_000 * SLOW, 'Cy back');

    // Bo's device meets them: the leaving comes, and Cy stays.
    const bo = await start(dirB);
    const entries = () => again.host.peers!.node.identity.policyEntries();
    await until(async () => [...(await entries()).values()].some((e) => e.op.t === 'revoke' && e.op.who === person.id), 30_000 * SLOW, 'the leaving heard on Ada’s device');
    await until(async () => (await Promise.all([again, bo, c].map(role))).every((r) => r === 'member'), 30_000 * SLOW, 'Cy in, on every device');
    writeFileSync(join(dirA, 'after.md'), 'Written since.\n');
    await until(() => existsSync(join(second, 'after.md')), 60_000 * SLOW, 'what Ada wrote since, on Cy’s device');
    // In the workspace, and in the group their link gave, each given once, not at each change.
    const given = [...(await entries()).values()].map((e) => e.op).filter((op) => op.t === 'grant' && op.who === person.id);
    expect(given.map((op) => op.t === 'grant' && op.group)).toEqual(expect.arrayContaining(['workspace', 'can-change']));
    expect(given).toHaveLength(2);
  }, 300_000);
});
