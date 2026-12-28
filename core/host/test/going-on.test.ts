// A copy going on in a claim of ownership (0753) is let in by it before it leaves the workspace it is in (1065): one no
// one lets in is in its workspace as it was, and one stopped between the two goes on as it starts again.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { letInAside } from '../src/peers/going-on.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { deviceFor } from '../src/peers/personKeys.js';
import type { RunningHost } from './kuraa-host.js';
import { SLOW, dirs, git, hosts, inviteFrom, joinWorkspace, pair, personFor, signingKeyFor, start, testnet, until } from './peers-setup.js';
import { workspaceSaid } from './workspaceSaid.js';

const roleOn = async (h: RunningHost, person: string) => (await h.host.peers!.node.policy()).policy.role(person);
const config = (dir: string) => (['workspace', 'secret', 'genesis'] as const).map((k) => workspaceSaid(dir, k));
const aside = (dir: string) => join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'device', 'going-on');

/** Ada's workspace, Bo in it, and Cy. */
async function three() {
  const { a, b } = await pair();
  const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
  dirs.push(parent);
  const dirC = join(parent, 'notes');
  await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
  const c = await start(dirC);
  const cy = (await c.host.peers!.node.me())!.id;
  await until(async () => (await roleOn(a, cy)) === 'member' && (await roleOn(b, cy)) === 'member', 15_000, 'Cy in');
  return { a, b, c, dirC, cy };
}

describe('a copy going on in a claim (1065)', () => {
  it('no one there to let it in: it is in its workspace as it was, nothing said; once the claimant is back, the same link takes it', async () => {
    const { a, b, c, dirC, cy } = await three();
    await b.host.fork();
    const link = await b.host.peers!.inviteLink({ hours: 24, once: false });
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const was = config(dirC);
    await expect(c.host.goOnIn(link, { timeoutMs: 3000 })).rejects.toThrow('Could not join');
    expect(config(dirC)).toEqual(was);
    expect(existsSync(aside(dirC))).toBe(false);
    expect(await roleOn(c, cy)).toBe('member');
    // In it still for the others too, and in step with them.
    await until(() => c.host.peers!.node.anyConnected, 20_000, 'Cy connected again');
    expect(await roleOn(a, cy)).toBe('member');
    expect((await a.host.peers!.node.identity.records()).some((r) => r.kind === 'joined')).toBe(false);
    const again = await start(b.host.dir);
    await c.host.goOnIn(link);
    const bo = (await again.host.peers!.node.me())!.id;
    expect((await c.host.peers!.node.policy()).policy.owner).toBe(bo);
    expect(config(dirC)[2]).toBe(workspaceSaid(b.host.dir, 'genesis'));
    expect(existsSync(aside(dirC))).toBe(false);
    await until(async () => (await roleOn(a, cy)) === null, 15_000, 'Ada told that Cy left');
    await until(async () => (await roleOn(again, cy)) === 'member', 15_000, 'Bo has Cy in');
  }, 120_000 * SLOW);

  it('stopped once let in, before it left: it goes on in the claim as it starts again', async () => {
    const { b, c, dirC, cy } = await three();
    await b.host.fork();
    const link = await b.host.peers!.inviteLink({ hours: 24, once: true });
    const { keys } = c.host;
    await c.close();
    hosts.splice(hosts.indexOf(c), 1);
    const at = { git: repositoryAt(dirC), stateDir: join(git(dirC, 'rev-parse', '--absolute-git-dir'), 'kuraa'), personFile: keys.file };
    await letInAside(at, { invitation: link, bootstrap: testnet.bootstrap as never, ...deviceFor({ signing: signingKeyFor(dirC), person: await personFor(dirC) }, keys) });
    expect(existsSync(join(aside(dirC), 'let-in'))).toBe(true);
    expect(config(dirC)[2]).not.toBe(workspaceSaid(b.host.dir, 'genesis'));
    const again = await start(dirC);
    expect(config(dirC)).toEqual(config(b.host.dir));
    expect(existsSync(aside(dirC))).toBe(false);
    await until(async () => (await roleOn(b, cy)) === 'member' && (await roleOn(again, cy)) === 'member', 20_000, 'Cy in the claim');
  }, 120_000 * SLOW);

  it('a link of the same workspace, its record begun again unheard here: gone on in with nothing left; one from before it is said to have ended', async () => {
    const { a, b } = await pair();
    const bo = (await b.host.peers!.node.me())!.id;
    const before = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const dirB = b.host.dir;
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    await a.host.peers!.node.beginAgain();
    const after = await a.host.peers!.inviteLink({ hours: 24, once: false });
    await a.host.peers!.close();
    // Bo's, open while Ada's is not: it has not heard of it.
    const again = await start(dirB);
    const back = await (async () => { const dirA = a.host.dir; await a.close(); hosts.splice(hosts.indexOf(a), 1); return start(dirA); })();
    await again.host.goOnIn(after).catch((e: Error) => { if (!e.message.startsWith('You are already in')) throw e; });
    await until(async () => config(dirB)[2] === config(back.host.dir)[2], 20_000, 'Bo under the new beginning');
    expect(await roleOn(again, bo)).toBe('member');
    expect(await roleOn(back, bo)).toBe('member');
    expect((await back.host.peers!.node.identity.records()).some((r) => r.kind === 'joined')).toBe(false);
    await expect(again.host.goOnIn(before)).rejects.toThrow('This invite link has ended');
    expect(await roleOn(again, bo)).toBe('member');
  }, 120_000 * SLOW);
});
