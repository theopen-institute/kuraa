// A delete undone (docs/decisions/0397-undo-for-files.md): what a delete took away held by the host, outside the
// working tree, and put back on undo, committed, where it stood in its folder's order; refused where it is no longer
// held or something is there again.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOrder } from '../src/order.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('a delete undone', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const remove = async (path: string) => {
    const res = await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    return ((await res.json()) as { undo: string | null }).undo;
  };
  const restore = (undo: string | null) => api('/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) });
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');
  const there = (p: string) => existsSync(join(dir, p));

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-undo-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'novel'), { recursive: true });
    mkdirSync(join(dir, 'report.md.files'), { recursive: true });
    for (const f of ['novel/a.md', 'novel/b.md', 'novel/c.md', 'report.md']) writeFileSync(join(dir, f), `# ${f}\n`);
    writeFileSync(join(dir, 'report.md.files/chart.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 0xff]));
    writeFileSync(join(dir, '.gitignore'), '*.log\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    // Never committed: git could not give it back, the hold does.
    writeFileSync(join(dir, 'novel/scratch.log'), 'mine alone\n');
    running = await startHost({ dir, timings: FAST });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('puts a document back with its own files, committed, as it was', async () => {
    const undo = await remove('report.md');
    expect(undo).toMatch(/^[0-9a-f]{16}$/);
    expect(there('report.md') || there('report.md.files')).toBe(false);
    // Nowhere in the working tree: held in the repository's own folder.
    expect(git(dir, 'status', '--porcelain')).toBe('');
    const res = await restore(undo);
    expect(res.status).toBe(200);
    expect(read('report.md')).toBe('# report.md\n');
    expect(readFileSync(join(dir, 'report.md.files/chart.png'))).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 0xff]));
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Restore report.md');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Once: held no longer.
    expect((await restore(undo)).status).toBe(410);
  });

  it('puts a folder back with what git never had, where it stood in its folder’s order', async () => {
    expect((await api('/api/order', { method: 'POST', body: JSON.stringify({ folder: '', names: ['report.md', 'novel'] }) })).status).toBe(200);
    const undo = await remove('novel');
    expect(there('novel')).toBe(false);
    expect(parseOrder(read('.kuraa-order'))).toEqual(['report.md']);
    expect((await restore(undo)).status).toBe(200);
    expect(read('novel/a.md')).toBe('# novel/a.md\n');
    expect(read('novel/scratch.log')).toBe('mine alone\n');
    expect(parseOrder(read('.kuraa-order'))).toEqual(['report.md', 'novel']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('is refused where something is there again, and for what it never held', async () => {
    const undo = await remove('novel/a.md');
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'novel/a.md', content: '# Another\n' }) })).status).toBe(201);
    expect((await restore(undo)).status).toBe(409);
    expect(read('novel/a.md')).toBe('# Another\n');
    // Gone again: it can be.
    await remove('novel/a.md');
    expect((await restore(undo)).status).toBe(200);
    expect(read('novel/a.md')).toBe('# novel/a.md\n');
    expect((await restore('0123456789abcdef')).status).toBe(410);
    expect((await restore('../../etc')).status).toBe(400);
  });

  it('is held no longer once the host opens the workspace again: what it held put away, never deleted (0809)', async () => {
    const undo = await remove('novel');
    await running.close();
    running = await startHost({ dir, timings: FAST });
    expect((await restore(undo)).status).toBe(410);
    expect(there('novel/b.md')).toBe(false);
    // What git never had is not lost: kept by Kuraa a while, where the device gives no Trash.
    const kept = join(dir, '.git', 'kuraa', 'work', 'deleted-kept');
    const [folder] = readdirSync(kept);
    expect(folder).toMatch(/^novel \(deleted \d{4}-\d{2}-\d{2}\)$/);
    expect(readFileSync(join(kept, folder!, 'novel', 'scratch.log'), 'utf8')).toBe('mine alone\n');
  });

  it('puts what it held in the system\'s Trash where the device gives one (0809)', async () => {
    await remove('novel');
    await running.close();
    const trashed: string[] = [];
    running = await startHost({ dir, timings: FAST, trash: () => ({ put: async (p: string) => void trashed.push(p) }) });
    expect(trashed).toHaveLength(1);
    expect(trashed[0]).toMatch(/novel$/);
  });
});
