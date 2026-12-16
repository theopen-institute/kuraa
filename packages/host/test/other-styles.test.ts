// The export styles of the person's other workspaces on this computer (0471, step 4): each workspace's .kuraa/styles/ as
// it last committed it, read only, a style's version its folder's tree; given by the hub to each of its workspaces'
// hosts but for itself. And a folder's files replaced in one commit (WorkspaceContext.replaceFolder).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { standardManifests } from '@kuraa-writer/own-components';
import { startHub, type RunningHub } from './kuraa-host.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHub[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function hub(): Promise<RunningHub> {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-styles-'));
  dirs.push(root);
  const h = await startHub({ root, hosts: { manifests: standardManifests, timings: FAST } });
  running.push(h);
  return h;
}

async function workspace(h: RunningHub, name: string): Promise<{ id: string; path: string }> {
  const r = await fetch(`${h.url}/hub/api/workspaces`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }) });
  expect(r.status).toBe(201);
  return ((await r.json()) as { workspace: { id: string; path: string } }).workspace;
}

/** Everything on the disk committed, by this test or by the host (which commits what other programs change, 0373). */
async function settled(dir: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'Changed on the disk');
    } catch {
      // Nothing left to commit, or the host committing it now.
    }
    if (!git(dir, 'status', '--porcelain')) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${dir} never settled`);
}

describe('the export styles of your other workspaces', () => {
  it('are read as each workspace last committed them, by every other workspace of the hub but itself', async () => {
    const h = await hub();
    const thesis = await workspace(h, 'Thesis');
    const notes = await workspace(h, 'Notes');
    mkdirSync(join(thesis.path, '.kuraa/styles/memo/fonts'), { recursive: true });
    writeFileSync(join(thesis.path, '.kuraa/styles/memo/style.yml'), 'name: Memo\nfontsize: 11\n');
    writeFileSync(join(thesis.path, '.kuraa/styles/memo/fonts/Memo.ttf'), Buffer.from([0, 1, 0, 0]));
    await settled(thesis.path);

    const fromNotes = h.hub.hostOf(notes.id)!.host.options.otherStyles!;
    const listed = await fromNotes.styles();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ name: 'Thesis', id: 'memo', yml: 'name: Memo\nfontsize: 11\n' });
    const files = (await fromNotes.styleFiles(listed[0]!.workspace, 'memo'))!;
    expect(files.version).toBe(listed[0]!.version);
    expect(files.files.map((f) => f.name).sort()).toEqual(['fonts/Memo.ttf', 'style.yml']);
    expect([...files.files.find((f) => f.name === 'fonts/Memo.ttf')!.bytes]).toEqual([0, 1, 0, 0]);
    // A workspace's own are not among its others'.
    expect(await h.hub.hostOf(thesis.id)!.host.options.otherStyles!.styles()).toEqual([]);

    // A change not yet committed is not seen; committed, the version is another.
    writeFileSync(join(thesis.path, '.kuraa/styles/memo/style.yml'), 'name: Memo\nfontsize: 12\n');
    expect((await fromNotes.styles())[0]!.version).toBe(listed[0]!.version);
    await settled(thesis.path);
    const changed = (await fromNotes.styles())[0]!;
    expect(changed.version).not.toBe(listed[0]!.version);
    expect(changed.yml).toContain('fontsize: 12');
    expect(await fromNotes.styleFiles(changed.workspace, 'nowhere')).toBeNull();
    expect(await fromNotes.styleFiles('not-a-workspace', 'memo')).toBeNull();
  }, 60_000);

  it('replaces a folder’s files in one commit, those it has no more taken away', async () => {
    const h = await hub();
    const w = await workspace(h, 'Notes');
    const host = h.hub.hostOf(w.id)!.host;
    await host.createFiles([{ path: '.kuraa/styles/memo/style.yml', text: 'name: Memo\n' }, { path: '.kuraa/styles/memo/fonts/Old.ttf', bytes: new Uint8Array([1]) }], { message: 'Add Memo' });
    const before = Number(git(w.path, 'rev-list', '--count', 'HEAD'));
    await host.replaceFolder('.kuraa/styles/memo', [{ path: '.kuraa/styles/memo/style.yml', text: 'name: Memo\nfontsize: 12\n' }, { path: '.kuraa/styles/memo/fonts/New.ttf', bytes: new Uint8Array([2]) }], { message: 'Update Memo', by: null });
    expect(Number(git(w.path, 'rev-list', '--count', 'HEAD'))).toBe(before + 1);
    expect(git(w.path, 'log', '-1', '--format=%s')).toBe('Update Memo');
    expect(readFileSync(join(w.path, '.kuraa/styles/memo/style.yml'), 'utf8')).toBe('name: Memo\nfontsize: 12\n');
    expect(existsSync(join(w.path, '.kuraa/styles/memo/fonts/Old.ttf'))).toBe(false);
    expect([...readFileSync(join(w.path, '.kuraa/styles/memo/fonts/New.ttf'))]).toEqual([2]);
    expect(git(w.path, 'status', '--porcelain')).toBe('');
    await expect(host.replaceFolder('.kuraa/styles/memo', [{ path: 'elsewhere/a.txt', text: 'x' }], { message: 'No', by: null })).rejects.toThrow(/not in \.kuraa\/styles\/memo/);
  }, 60_000);
});
