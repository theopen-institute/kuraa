// What a device wrote before it was signed in again, put back (1005): its own work alone, of what its old key signed.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { STATE_FOLDERS } from '../src/base/stateFolder.js';
import { ReturnedWork } from '../src/peers/returned.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { commitSigner, signCommitObject } from '../src/signing.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function device(o: { person?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-returned-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  for (const f of STATE_FOLDERS) mkdirSync(join(dir, '.git', f));
  execFileSync('git', ['config', 'user.name', 't'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 't@x'], { cwd: dir });
  const git = repositoryAt(dir);
  const old = crypto.keyPair();
  let key = old;
  const commit = async (parents: string[], files: Record<string, string>, by: typeof old, message = 'A change', ref?: string) => (await git.commitFiles({
    base: parents[0] ?? null, parents, changes: Object.entries(files).map(([path, content]) => ({ path, content })), message: `${message}\n`,
    sign: (raw) => signCommitObject(raw, by), always: true, ...(ref ? { ref } : {}),
  }))!.commit;
  const shared = await commit([], { 'a.md': 'a\n' }, old, 'Shared', 'refs/heads/main');
  const brought: string[] = [];
  const work = () => new ReturnedWork({
    git, stateDir: join(dir, '.git'),
    signingKeyNow: async () => key,
    me: async () => 'ada',
    cutKeys: async () => new Map([[old.publicKey.toString('hex'), { person: o.person ?? 'ada', commits: [shared], ops: null, why: 'revoked' as const }]]),
    made: async () => ({ policy: [], workspace: 'ws' }),
    bring: async (_at, c) => void brought.push(c),
    closed: () => false,
    log: () => undefined,
  });
  return { git, old, commit, shared, brought, work, signInAgain: () => void (key = crypto.keyPair()), keyNow: () => key };
}

describe('what a device wrote before it was signed in again (1005)', () => {
  it('is put back by its new key once a merge leaves it out; never what its old key signed elsewhere, nor twice', async () => {
    const d = await device();
    await d.work().note();
    const mine = await d.commit([d.shared], { 'mine.md': 'mine\n' }, d.old, 'Mine', 'refs/heads/main');
    d.signInAgain();
    const w = d.work();
    await w.note();
    await w.putBack();
    expect(d.brought).toEqual([]);
    // A merge that leaves out its own work, and work the old key signed on some other device (a copy of the key).
    const thief = await d.commit([d.shared], { 'thief.md': 'thief\n' }, d.old, 'Not this device’s');
    const other = await d.commit([thief], { 'b.md': 'b\n' }, crypto.keyPair());
    const left = `Kuraa-Refused: ${mine} mine.md\nKuraa-Refused: ${thief} thief.md`;
    await d.git.commitFiles({ base: d.shared, parents: [mine, other], changes: [{ path: 'b.md', content: 'b\n' }], message: `Merge\n\n${left}\n`, ref: 'refs/heads/main', always: true });
    // By another run of the app, too: noted in its state.
    const later = d.work();
    await later.note();
    await later.putBack();
    expect(d.brought).toHaveLength(1);
    expect((await d.git.list(d.brought[0]!, { recursive: true })).map((e) => e.path)).toEqual(['a.md', 'mine.md']);
    expect(await commitSigner(d.git, d.brought[0]!)).toBe(d.keyNow().publicKey.toString('hex'));
    await later.putBack();
    const last = d.work();
    await last.note();
    await last.putBack();
    expect(d.brought).toHaveLength(1);
  });

  it('is not put back where the old key was another person’s', async () => {
    const d = await device({ person: 'bo' });
    await d.work().note();
    const theirs = await d.commit([d.shared], { 'theirs.md': 'x\n' }, d.old, 'Theirs', 'refs/heads/main');
    d.signInAgain();
    const w = d.work();
    await w.note();
    await d.git.commitFiles({ base: d.shared, parents: [theirs, await d.commit([d.shared], { 'b.md': 'b\n' }, crypto.keyPair())], changes: [], message: `Merge\n\nKuraa-Refused: ${theirs} theirs.md\n`, ref: 'refs/heads/main', always: true });
    await w.putBack();
    expect(d.brought).toEqual([]);
  });
});
