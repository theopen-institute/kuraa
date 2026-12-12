// Send a copy… (docs/decisions/0699-send-a-copy.md): a workspace's files as everyone in it has them, and its settings,
// as a zip under a folder of its name; what is open committed first; not its history, nor a space's files (excluded
// from its branches, as spaces.ts keeps them), nor anything of .git.
import { afterAll, describe, expect, it } from 'vitest';
import { appendFileSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { startHub, type RunningHub } from './kuraa-host.js';
import { copyName } from '../src/http.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const running: RunningHub[] = [];
const dirs: string[] = [];

afterAll(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

describe('a copy to send (0699)', () => {
  it('holds its files and settings under its name, and nothing of its history, its spaces or .git', async () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-copy-')));
    dirs.push(base);
    const h = await startHub({ root: join(base, 'Workspaces'), registry: join(base, 'data', 'workspaces.json'), repositories: join(base, '.kuraa', 'repositories'), token: 'tok', hosts: { timings: FAST } });
    running.push(h);
    const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Novel: a draft' }) })).json()) as { workspace: { id: string; path: string } };
    const { id, path: dir } = made.workspace;
    await call(h, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'chapter.md', content: '# One\n' }) });
    // A space's file, as spaces.ts keeps one: in the folder, excluded from the workspace's branches.
    writeFileSync(join(dir, 'private.md'), '# Mine alone\n');
    const exclude = join(execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: dir, encoding: 'utf8' }).trim(), 'info', 'exclude');
    appendFileSync(exclude, '/private.md\n');

    const res = await call(h, `/w/${id}/api/workspace/copy`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toContain('Novel- a draft.zip');
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const names = Object.keys(files).sort();
    expect(names.every((n) => n.startsWith('Novel- a draft/'))).toBe(true);
    expect(strFromU8(files['Novel- a draft/chapter.md']!)).toBe('# One\n');
    expect(names).toContain('Novel- a draft/.kuraa/workspace.json');
    expect(names.some((n) => n.includes('private.md') || n.includes('/.git'))).toBe(false);
  }, 60_000);

  it('names it as any system takes a name', () => {
    expect(copyName('Novel: a/b')).toBe('Novel- a-b');
    expect(copyName('  .hidden. ')).toBe('hidden');
    expect(copyName('...')).toBe('Workspace');
  });
});
