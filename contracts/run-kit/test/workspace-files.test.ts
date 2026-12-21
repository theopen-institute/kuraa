// Files components keep in a workspace are never read or written through a
// symbolic link, at any part of their path (decision 0037), nor in .git: confined as the host confines a workspace
// path, by the same code (1000 R3), and written whole.
import { afterEach, describe, expect, it } from 'vitest';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readWorkspaceFile, readWorkspaceFileSync, writeWorkspaceFile } from '../src/node.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A workspace, and a file outside it. */
function setUp(): { ws: string; outside: string } {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-ws-files-'));
  dirs.push(base);
  const ws = join(base, 'ws');
  mkdirSync(ws);
  mkdirSync(join(base, 'out'));
  writeFileSync(join(base, 'out', 'secret.json'), 'SECRET');
  return { ws, outside: join(base, 'out') };
}

describe('workspace files', () => {
  it('reads and writes a file, making its folders', async () => {
    const { ws } = setUp();
    await writeWorkspaceFile(ws, '.kuraa/deep/r.json', '{}\n');
    expect((await readWorkspaceFile(ws, '.kuraa/deep/r.json')).toString()).toBe('{}\n');
    expect(readWorkspaceFileSync(ws, '.kuraa/deep/r.json').toString()).toBe('{}\n');
    await expect(readWorkspaceFile(ws, 'none.json')).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('refuses a file that is a link', async () => {
    const { ws, outside } = setUp();
    mkdirSync(join(ws, '.kuraa'));
    symlinkSync(join(outside, 'secret.json'), join(ws, '.kuraa', 'r.json'));
    await expect(readWorkspaceFile(ws, '.kuraa/r.json')).rejects.toMatchObject({ status: 403 });
    expect(() => readWorkspaceFileSync(ws, '.kuraa/r.json')).toThrow('does not follow links');
    await expect(writeWorkspaceFile(ws, '.kuraa/r.json', 'PWNED')).rejects.toThrow('does not follow links');
    expect(readFileSync(join(outside, 'secret.json'), 'utf8')).toBe('SECRET');
  });

  it('refuses a path through a folder that is a link', async () => {
    const { ws, outside } = setUp();
    symlinkSync(outside, join(ws, '.kuraa'));
    await expect(readWorkspaceFile(ws, '.kuraa/secret.json')).rejects.toThrow('does not follow links');
    expect(() => readWorkspaceFileSync(ws, '.kuraa/secret.json')).toThrow('does not follow links');
    await expect(writeWorkspaceFile(ws, '.kuraa/secret.json', 'PWNED')).rejects.toThrow('does not follow links');
    await expect(writeWorkspaceFile(ws, '.kuraa/new.json', 'PWNED')).rejects.toThrow('does not follow links');
    expect(readFileSync(join(outside, 'secret.json'), 'utf8')).toBe('SECRET');
  });

  it('refuses a path outside the workspace', async () => {
    const { ws } = setUp();
    await expect(writeWorkspaceFile(ws, '../out/secret.json', 'PWNED')).rejects.toThrow('outside workspace');
    expect(() => readWorkspaceFileSync(ws, '../out/secret.json')).toThrow('outside workspace');
  });

  it('refuses .git, however it is written, and a repository’s inside the workspace (1000 R3, as the host refuses it)', async () => {
    const { ws } = setUp();
    mkdirSync(join(ws, '.git'));
    writeFileSync(join(ws, '.git', 'config'), '[core]\n');
    mkdirSync(join(ws, 'vendored', '.git'), { recursive: true });
    for (const path of ['.git/config', '.GIT/config', 'vendored/.git/config', '.kuraa/../.git/config']) {
      await expect(readWorkspaceFile(ws, path)).rejects.toMatchObject({ status: 400, message: 'Path inside .git' });
      expect(() => readWorkspaceFileSync(ws, path)).toThrow('Path inside .git');
      await expect(writeWorkspaceFile(ws, path, '[core]\n\tfsmonitor = /tmp/pwn\n')).rejects.toThrow('Path inside .git');
    }
    expect(readFileSync(join(ws, '.git', 'config'), 'utf8')).toBe('[core]\n');
    // Nor a backslash, which is no workspace path's (0966).
    await expect(readWorkspaceFile(ws, '.git\\config')).rejects.toMatchObject({ status: 400 });
  });

  it('writes a file whole, renamed over the one there, never into it (1000 R3)', async () => {
    const { ws } = setUp();
    await writeWorkspaceFile(ws, '.kuraa/r.json', 'old\n');
    // A second name for the file as it was: written in place, it would change too.
    linkSync(join(ws, '.kuraa', 'r.json'), join(ws, 'kept.json'));
    await writeWorkspaceFile(ws, '.kuraa/r.json', 'new\n');
    expect(readFileSync(join(ws, '.kuraa', 'r.json'), 'utf8')).toBe('new\n');
    expect(readFileSync(join(ws, 'kept.json'), 'utf8')).toBe('old\n');
  });
});
