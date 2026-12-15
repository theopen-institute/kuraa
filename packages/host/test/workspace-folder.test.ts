// Whether a workspace's folder is still the one it opened (0821): gone, or in its place an empty folder on another
// disk (the mount point a disk taken away leaves on Linux), it is not; back, or mounted again with its history's
// pointer in it, it is. Another disk stood for by /dev (devfs on macOS, devtmpfs on Linux): a link to it in the
// folder's place, which stat follows.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorkspaceFolder } from '../src/workspace-folder.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe.skipIf(process.platform === 'win32')('a workspace folder taken away (0821)', () => {
  it('is not the workspace’s while gone, or while a folder on another disk is in its place; is again once back', async () => {
    const top = mkdtempSync(join(tmpdir(), 'kuraa-folder-'));
    dirs.push(top);
    const dir = join(top, 'workspace');
    mkdirSync(dir);
    writeFileSync(join(dir, '.git'), 'gitdir: /somewhere\n');
    const folder = new WorkspaceFolder(dir);
    expect(await folder.here()).toBe(true);
    // Gone.
    renameSync(dir, join(top, 'away'));
    expect(await folder.here()).toBe(false);
    // Another disk's folder, with no history's pointer, in its place: the mount point left empty.
    symlinkSync('/dev', dir);
    expect(await folder.here()).toBe(false);
    // Back.
    unlinkSync(dir);
    renameSync(join(top, 'away'), dir);
    expect(await folder.here()).toBe(true);
  });
});
