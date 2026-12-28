// A device whose records are gone (damaged and set aside), still pinned to its workspace's genesis (1012): it knows it has
// a policy it cannot read, where it took the workspace for one with none, whose files anyone may change; and what the
// others write comes in once they have given it the policy again.
import { expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAST, git, pair, start, until } from './peers-setup.js';

it('a device whose records were damaged takes nothing by "no policy", and catches up once they come', async () => {
  const { a, b, dirB } = await pair();
  await until(async () => (await b.host.peers!.node.identity.policy()).founded, undefined, 'the policy at b');
  await b.close();
  const records = join(git(dirB, 'rev-parse', '--absolute-git-dir'), 'kuraa/shared/records.json');
  expect(existsSync(records)).toBe(true);
  writeFileSync(records, '{ not whole');
  // No one to reach at first: what it says of itself while it has none.
  const alone = await start(dirB, { timings: FAST, bootstrap: [] });
  const id = alone.host.peers!.node.identity;
  const policy = await id.policy();
  expect([policy.founded, policy.awaits]).toEqual([false, await id.pin()]);
  expect(await id.mayManage('ab'.repeat(32))).toBe(false);
  await alone.close();
  writeFileSync(join(a.host.dir, 'after.md'), 'Written while b had no records.\n');
  const again = await start(dirB);
  await until(async () => (await again.host.peers!.node.identity.policy()).founded, 30_000, 'the policy again');
  await until(() => existsSync(join(dirB, 'after.md')), 30_000, 'a’s file at b');
  expect(readFileSync(join(dirB, 'after.md'), 'utf8')).toContain('no records');
});
