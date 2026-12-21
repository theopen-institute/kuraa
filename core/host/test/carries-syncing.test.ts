// The carries of a place's peer layer run where that layer starts (0754; 1000 R8): a workspace's by its host as syncing
// starts, whoever opened it and whenever syncing starts; your settings' store's as its own. Not where nothing syncs.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startHost } from './kuraa-host.js';
import { FAST, deviceKeysFor, git, hosts, personFor, repo, signingKeyFor, testnet } from './peers-setup.js';

/** The base's store and its order as a version before 0903 left them in a repository (nothing in the order to place). */
function baseLeft(dir: string): { store: string; order: string } {
  const state = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa');
  mkdirSync(join(state, 'base'), { recursive: true });
  writeFileSync(join(state, 'base', 'db'), 'x');
  writeFileSync(join(state, 'base-order.json'), JSON.stringify({ base: 'b'.repeat(64), settled: 0, records: [] }));
  return { store: join(state, 'base'), order: join(state, 'base-order.json') };
}

const peersOf = async (dir: string) => ({ bootstrap: testnet.bootstrap as never, signing: signingKeyFor(dir), person: await personFor(dir) });

describe('carries where a place’s peer layer starts (1000 R8)', () => {
  it('a workspace not syncing carries nothing; once syncing starts, its carries run there, and again each time it starts', async () => {
    const dir = repo();
    const left = baseLeft(dir);
    const h = await startHost({ dir, keys: deviceKeysFor(dir), timings: FAST });
    hosts.push(h);
    // Nothing of a peer layer to carry: not tried, so not said "still needed" in its Health.
    expect(await h.host.carried).toEqual([]);
    expect(existsSync(left.store)).toBe(true);
    // Syncing started later (an invitation made, a workspace shared): carried as it starts, where no hub opened it.
    await h.host.startPeers(await peersOf(dir));
    expect(await h.host.carried).toMatchObject([{ id: 'checkpoint-from-base', carried: true }]);
    expect(existsSync(left.store)).toBe(false);
    expect(existsSync(left.order)).toBe(false);
  });

  it('your settings’ store takes its own carries, not a workspace’s', async () => {
    const dir = repo();
    baseLeft(dir);
    const h = await startHost({ dir, keys: deviceKeysFor(dir), timings: FAST, carries: 'settings', peers: await peersOf(dir) });
    hosts.push(h);
    expect(await h.host.carried).toMatchObject([{ id: 'settings-checkpoint-from-base', carried: true }]);
  });
});
