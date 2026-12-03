// A workspace file opened in this computer's own app (0301): only where the host opens files; a file that would run
// when opened is shown in its folder instead. Nothing is opened here: the routes are asked how they would open one.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from '../src/index.js';
import { runsWhenOpened } from '../src/open-files.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('opening a file in its own app (0301)', () => {
  let dir: string;
  let running: RunningHost;
  const call = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, ...(init.headers ?? {}) } });

  async function start(opensFiles: boolean) {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-open-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'Archive.zip'), 'PK');
    writeFileSync(join(dir, 'setup.command'), 'echo hi\n');
    writeFileSync(join(dir, 'tool'), '#!/bin/sh\n');
    chmodSync(join(dir, 'tool'), 0o755);
    symlinkSync('/etc/hosts', join(dir, 'hosts'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, opensFiles });
  }

  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is said by the workspace, and refused where the host opens no files', async () => {
    await start(false);
    expect(((await (await call('/api/workspace')).json()) as { opensFiles: boolean }).opensFiles).toBe(false);
    expect((await call('/api/open-file?path=Archive.zip')).status).toBe(404);
    expect((await call('/api/open-file?path=Archive.zip', { method: 'POST' })).status).toBe(404);
  });

  it('opens a file in its app, and shows one that would run in its folder', async () => {
    await start(true);
    expect(((await (await call('/api/workspace')).json()) as { opensFiles: boolean }).opensFiles).toBe(true);
    const how = async (p: string) => ((await (await call(`/api/open-file?path=${encodeURIComponent(p)}`)).json()) as { how: string }).how;
    expect(await how('Archive.zip')).toBe('app');
    expect(await how('setup.command')).toBe('folder');
    if (process.platform !== 'win32') expect(await how('tool')).toBe('folder');
    // Never through a link, nor outside the workspace or in .git.
    expect((await call('/api/open-file?path=hosts')).status).toBe(403);
    expect((await call('/api/open-file?path=../x')).status).toBe(400);
    expect((await call('/api/open-file?path=.git/config')).status).toBe(400);
    expect((await call('/api/open-file?path=missing.zip')).status).toBe(404);
  });

  it('knows what runs when opened', () => {
    expect(runsWhenOpened('a.EXE', 0o644)).toBe(true);
    expect(runsWhenOpened('dir/x.webloc', 0o644)).toBe(true);
    expect(runsWhenOpened('report.xlsx', 0o644)).toBe(false);
    expect(runsWhenOpened('README', 0o644)).toBe(false);
    if (process.platform !== 'win32') expect(runsWhenOpened('README', 0o755)).toBe(true);
  });
});
