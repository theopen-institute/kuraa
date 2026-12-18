// 0745: what Kuraa writes by itself, held to one set of rules: a record saying just what this device's latest of its
// kind says is not made again; past the most of a kind in an hour, nothing is, said once and shown.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Identity } from '../src/peers/identity.js';
import { HeldBack, HeldWrites, MOST_OTHERWISE, WITHIN_MS, WriteCounter, mostOf } from '../src/selfWrites.js';
import { repositoryAt } from '../src/repositoryAt.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-self-writes-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  const logs: string[] = [];
  id.log = (m) => logs.push(m);
  await id.found();
  return { id, logs, count: async (kind: string) => (await id.records()).filter((r) => r.kind === kind).length };
}

describe('writes counted by kind (selfWrites.ts)', () => {
  it('refuses past the most in an hour, says so once, and lets go an hour after the last refused', () => {
    let now = 1_000_000;
    const logs: string[] = [];
    const held = new HeldWrites((m) => logs.push(m), () => now);
    const counter = new WriteCounter(held, 'your settings', () => now);
    for (let i = 0; i < mostOf('workspaces'); i++) counter.count('workspaces');
    expect(() => counter.count('workspaces')).toThrow(HeldBack);
    expect(() => counter.count('workspaces')).toThrow(HeldBack);
    expect(logs).toHaveLength(1);
    expect(held.list()).toEqual([{ kind: 'workspaces', made: MOST_OTHERWISE, since: 1_000_000 }]);
    now += WITHIN_MS + 1;
    expect(held.list()).toEqual([]);
    counter.count('workspaces');
  });
});

describe('a record this device makes (Identity.decide)', () => {
  it('is not made again where it says just what its latest of its kind says', async () => {
    const { id, count } = await workspace();
    const a = await id.decide('revoke-link', 'aa'.repeat(16));
    const again = await id.decide('revoke-link', 'aa'.repeat(16));
    expect(again.sig).toBe(a.sig);
    expect(await count('revoke-link')).toBe(1);
    // Saying something else of it is made.
    await id.decide('revoke-link', 'aa'.repeat(16), { name: 'used' });
    expect(await count('revoke-link')).toBe(2);
  });

  it('is made again where something else was said of it since (the last one counts)', async () => {
    const { id, count } = await workspace();
    const s = 'bb'.repeat(32);
    await id.decide('link', s, { topic: 'dd'.repeat(32) });
    await id.decide('revoke-link', s);
    await id.decide('link', s, { topic: 'dd'.repeat(32) });
    expect(await count('link')).toBe(2);
  });

  it('is refused past the most of its kind in an hour, said once, and shown', async () => {
    const { id, logs, count } = await workspace();
    const most = mostOf('checkpoint');
    const placed = [`p:${'ab'.repeat(32)}`];
    for (let i = 0; i < most; i++) await id.decide('checkpoint', `${i}`.padStart(64, '0'), { placed });
    await expect(id.decide('checkpoint', 'ff'.repeat(32), { placed })).rejects.toThrow(HeldBack);
    await expect(id.decide('checkpoint', 'fe'.repeat(32), { placed })).rejects.toThrow(HeldBack);
    expect(await count('checkpoint')).toBe(most);
    expect(logs.filter((m) => m.includes('0745'))).toHaveLength(1);
    expect(id.writes.list().map((h) => [h.kind, h.made])).toEqual([['checkpoint', most]]);
  });
});
