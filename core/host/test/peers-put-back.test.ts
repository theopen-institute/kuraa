// What someone removed made before their cutoff, refused after the hour's wait for a commit the removal names, is put
// back once that commit comes (1039, the gate's 2): between real hosts, by their own syncing. One thing is set up by
// hand, as no two hosts get there quickly by themselves: work of Bo's that Ada's device holds as it takes him out,
// which Cy's device has only the first commit of.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { signCommitObject } from '../src/signing.js';
import { POLICY_WAIT_MS } from '../src/peers/policyWaiting.js';
import type { Repository } from '../src/repository.js';
import { SLOW, api, dirs, git, head, inviteFrom, joinWorkspace, pair, personFor, signingKeyFor, start, testnet, until } from './peers-setup.js';

describe('a change kept out before a removal’s cutoff had come (1039)', () => {
  it('is put back on every device once the commit the removal names comes', async () => {
    const { a, b, dirA, dirB } = await pair();
    const bo = (await personFor(dirB)).id;
    const boKey = signingKeyFor(dirB);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    let c = await start(dirC);
    const cy = (await personFor(dirC)).id;
    await until(async () => (await a.host.peers!.node.policy()).policy.role(cy) === 'member', 20_000, 'Cy in, on Ada’s device');
    await until(() => head(dirC) === head(dirA), 20_000, 'Cy’s device at Ada’s commit');
    await b.close();
    await c.close();

    // Bo's work, as his device signs it, made in this workspace: two commits, the second on the first. Ada's device
    // holds both, on a branch beside its own; Cy's will have the first alone.
    const ws = a.host.peers!.node.ws.id;
    const made = async (repo: Repository, on: string, path: string, text: string) => {
      const [blob] = await repo.writeBlobs([text]);
      const tree = await repo.writeTree((await repo.treeAt(on))!, new Map([[path, { mode: '100644', oid: blob! }]]));
      return repo.writeCommit({ tree, parents: [on], message: `Add ${path}\n\nKuraa-Workspace: ${ws}\n`, author: { name: 'Bo', email: 'bo@example.org', time: Math.floor(Date.now() / 1000), zone: '+0000' }, sign: (raw) => signCommitObject(raw, boKey), gitSigns: false });
    };
    const first = await made(a.host.git, head(dirA), 'bo.md', 'Bo’s, before he was taken out.\n');
    const last = await made(a.host.git, first, 'bo-last.md', 'Bo’s last.\n');
    const branch = (await a.host.branchName())!;
    git(dirA, 'update-ref', 'refs/heads/bos', last);

    // Ada takes Bo out: what still counts of his is what her device holds, his last commit among it.
    await a.host.peers!.removePerson(bo);
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of; }, 20_000, 'Bo’s removal placed');
    expect((await a.host.peers!.node.policy()).policy.out.people.get(bo)?.commits).toContain(last);
    git(dirA, 'update-ref', '-d', 'refs/heads/bos');

    // Cy's device hears of the removal, and holds Bo's first commit alone.
    c = await start(dirC);
    await until(async () => (await c.host.peers!.node.policy()).policy.role(bo) === null, 30_000 * SLOW, 'Bo out, on Cy’s device');
    git(dirC, 'fetch', '-q', await a.host.git.gitDir(), first);
    expect(await c.host.git.has(last)).toBe(false);
    // It has waited its hour for the commit the removal names (as if asked for that long), and brings Bo's first in:
    // refused by what is here, and the merge says so.
    const sync = (c.host.peers as unknown as { sync: { waited: Map<string, { ms: number; last: number; said: boolean }> } }).sync;
    sync.waited.set(`commit:${last}`, { ms: POLICY_WAIT_MS, last: Date.now(), said: false });
    await c.host.serial((turn) => c.host.bringBranch(turn, branch, first));
    expect(git(dirC, 'log', '-1', '--format=%B')).toContain(`Kuraa-Unsure: ${first} bo.md`);
    expect(existsSync(join(dirC, 'bo.md'))).toBe(false);

    // Ada's device, which holds the commit the removal names, takes that merge from Cy's: to it Bo's first counts, and
    // it puts the file back; Cy's takes that from it.
    await until(() => existsSync(join(dirA, 'bo.md')) && existsSync(join(dirC, 'bo.md')), 90_000 * SLOW, 'Bo’s file back on both devices');
    for (const dir of [dirA, dirC]) expect(readFileSync(join(dir, 'bo.md'), 'utf8')).toBe('Bo’s, before he was taken out.\n');
    await until(() => head(dirC) === head(dirA), 30_000 * SLOW, 'both at one commit');
    expect(git(dirA, 'log', '--format=%B')).toContain(`Kuraa-Restored: ${first} bo.md`);
    // Put back once, by one device.
    expect(git(dirA, 'log', '--format=%s').split('\n').filter((s) => s.startsWith('Put back'))).toHaveLength(1);
  }, 300_000);

  it('is put back in a space too, on every device that reads it', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = (await personFor(dirA)).id;
    const bo = (await personFor(dirB)).id;
    const boKey = signingKeyFor(dirB);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    let c = await start(dirC);
    const cy = (await personFor(dirC)).id;
    await until(async () => (await a.host.peers!.node.policy()).policy.role(cy) === 'member', 20_000, 'Cy in, on Ada’s device');
    // A plan the three of them read, in a space of its own.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nFriday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo, cy] }) })).status).toBe(200);
    const ref = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(ref)![1]!;
    const tipOf = (dir: string) => git(dir, 'for-each-ref', '--format=%(objectname)', ref);
    await until(() => !!tipOf(dirC) && tipOf(dirC) === tipOf(dirA) && tipOf(dirB) === tipOf(dirA), 45_000 * SLOW, 'the space on all three devices');
    await b.close();
    await c.close();

    // Bo's work in the space, as his device signs it: two commits, which Ada's device holds as it takes him out, on a
    // branch of the space beside its own; Cy's will have the first alone.
    const ws = a.host.peers!.node.ws.id;
    const made = async (on: string, text: string) => {
      const [blob] = await a.host.git.writeBlobs([text]);
      const tree = await a.host.git.writeTree((await a.host.git.treeAt(on))!, new Map([['plan.md', { mode: '100644', oid: blob! }]]));
      return a.host.git.writeCommit({ tree, parents: [on], message: `Change plan.md\n\nKuraa-Workspace: ${ws}\n`, author: { name: 'Bo', email: 'bo@example.org', time: Math.floor(Date.now() / 1000), zone: '+0000' }, sign: (raw) => signCommitObject(raw, boKey), gitSigns: false });
    };
    const first = await made(tipOf(dirA), '# Plan\n\nFriday.\n\nBo brings the cake.\n');
    const last = await made(first, '# Plan\n\nFriday.\n\nBo brings the cake.\n\nAnd candles.\n');
    git(dirA, 'update-ref', `refs/spaces/${space}/heads/bos`, last);
    await a.host.peers!.removePerson(bo);
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of; }, 20_000, 'Bo’s removal placed');
    const cut = (await a.host.peers!.node.policy()).policy.out.people.get(bo);
    expect([...(cut?.inSpaces ?? cut?.commits ?? [])]).toContain(last);
    git(dirA, 'update-ref', '-d', `refs/spaces/${space}/heads/bos`);

    // Cy's device hears of the removal, holds Bo's first commit alone, has waited its hour, and brings it into the space.
    c = await start(dirC);
    await until(async () => (await c.host.peers!.node.policy()).policy.role(bo) === null, 30_000 * SLOW, 'Bo out, on Cy’s device');
    git(dirC, 'fetch', '-q', await a.host.git.gitDir(), first);
    expect(await c.host.git.has(last)).toBe(false);
    const sync = (c.host.peers as unknown as { sync: { waited: Map<string, { ms: number; last: number; said: boolean }> } }).sync;
    for (const h of [...(cut?.inSpaces ?? []), ...(cut?.commits ?? [])]) if (!(await c.host.git.has(h))) sync.waited.set(`commit:${h}`, { ms: POLICY_WAIT_MS, last: Date.now(), said: false });
    await c.host.serial((turn) => c.host.bringSpace(turn, space, 'main', first));
    expect(git(dirC, 'log', '-1', '--format=%B', ref)).toContain(`Kuraa-Unsure: ${first} plan.md`);
    expect(readFileSync(join(dirC, 'plan.md'), 'utf8')).not.toContain('Bo brings the cake');

    // Ada's device, which holds the commit the removal names, takes that merge from Cy's, and puts the change back in
    // the space; Cy's takes that from it.
    await until(() => [dirA, dirC].every((dir) => existsSync(join(dir, 'plan.md')) && readFileSync(join(dir, 'plan.md'), 'utf8').includes('Bo brings the cake')), 90_000 * SLOW, 'Bo’s change back in the plan on both devices');
    await until(() => tipOf(dirC) === tipOf(dirA), 30_000 * SLOW, 'the space at one commit on both');
    expect(git(dirA, 'log', '--format=%B', ref)).toContain(`Kuraa-Restored: ${first} plan.md`);
  }, 300_000);
});
