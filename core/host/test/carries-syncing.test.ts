// The carries of a place's peer layer run where that layer starts (0754; 1000 R8): a workspace's by its host as syncing
// starts, whoever opened it and whenever syncing starts; your settings' store's as its own. Not where nothing syncs.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import crypto from 'hypercore-crypto';
import { join } from 'node:path';
import { startHost } from './kuraa-host.js';
import { signRecord } from '../src/peers/records.js';
import { FAST, deviceKeysFor, git, hosts, personFor, repo, signingKeyFor, testnet } from './peers-setup.js';

/** A checkpoint as a version before 1013 left it in a repository's records: saying no state, read by no device. Its file. */
function checkpointLeft(dir: string): string {
  const state = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa');
  mkdirSync(join(state, 'shared'), { recursive: true });
  const file = join(state, 'shared', 'records.json');
  const held = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as unknown[]) : [];
  writeFileSync(file, JSON.stringify([...held, signRecord({ kind: 'checkpoint', workspace: 'ab'.repeat(16), subject: 'a1'.repeat(32), placed: [`p:${'cd'.repeat(32)}`] }, crypto.keyPair())]));
  return file;
}
const checkpointsIn = (file: string) => (JSON.parse(readFileSync(file, 'utf8')) as { kind: string }[]).filter((r) => r.kind === 'checkpoint').length;

const peersOf = async (dir: string) => ({ bootstrap: testnet.bootstrap as never, signing: signingKeyFor(dir), person: await personFor(dir) });

describe('carries where a place’s peer layer starts (1000 R8)', () => {
  it('a workspace not syncing carries nothing; once syncing starts, its carries run there, and again each time it starts', async () => {
    const dir = repo();
    const left = checkpointLeft(dir);
    const h = await startHost({ dir, keys: deviceKeysFor(dir), timings: FAST });
    hosts.push(h);
    // Nothing of a peer layer to carry: not tried, so not said "still needed" in its Health.
    expect(await h.host.carried).toEqual([]);
    expect(checkpointsIn(left)).toBe(1);
    // Syncing started later (an invitation made, a workspace shared): carried as it starts, where no hub opened it.
    await h.host.startPeers(await peersOf(dir));
    expect(await h.host.carried).toMatchObject([{ id: 'log-begun-again', carried: true }]);
    expect(checkpointsIn(left)).toBe(0);
  });

  it('your settings’ store takes its own carries, not a workspace’s', async () => {
    const dir = repo();
    checkpointLeft(dir);
    const h = await startHost({ dir, keys: deviceKeysFor(dir), timings: FAST, carries: 'settings', peers: await peersOf(dir) });
    hosts.push(h);
    expect(await h.host.carried).toMatchObject([{ id: 'settings-log-begun-again', carried: true }]);
  });
});
