// A document of another workspace of the hub imported into one (0415): a copy as it was at a commit there, in
// .kuraa/imports/<workspace key>/<document id>.<extension>, with its own files, its header saying where it is from;
// imported again, the import there is; changed there after, the import is not.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { standardManifests } from '@kuraa/features';
import { linksFeature } from '@kuraa/links';
import { startHub, type RunningHub } from '../src/index.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHub[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function hub(): Promise<RunningHub> {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-import-'));
  dirs.push(root);
  const h = await startHub({ root, hosts: { manifests: standardManifests, timings: FAST, features: [linksFeature] } });
  running.push(h);
  return h;
}

const call = (h: RunningHub, path: string, body?: unknown) =>
  fetch(h.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

async function workspace(h: RunningHub, name: string): Promise<{ id: string; path: string }> {
  const r = await call(h, '/hub/api/workspaces', { kind: 'new', name });
  expect(r.status).toBe(201);
  return ((await r.json()) as { workspace: { id: string; path: string } }).workspace;
}

async function file(h: RunningHub, id: string, path: string, content: string): Promise<void> {
  const r = await call(h, `/w/${id}/api/files`, { path, content });
  expect(r.status, await r.clone().text()).toBe(201);
}

async function ownFile(h: RunningHub, id: string, folder: string, name: string, text: string): Promise<void> {
  const bytes = Buffer.from(text);
  const r = await fetch(`${h.url}/w/${id}/api/folder-files?folder=${encodeURIComponent(folder)}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/octet-stream' },
    body: Buffer.concat([Buffer.from(`${JSON.stringify({ files: [{ path: name, size: bytes.length }] })}\n`), bytes]),
  });
  expect(r.status, await r.clone().text()).toBe(201);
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

const idOf = (text: string) => /kuraa-document-id: "?([a-z0-9]+)"?/.exec(text)?.[1] ?? null;
const field = (text: string, name: string) => new RegExp(`^${name}: "?([^"\\n]+)"?$`, 'm').exec(text)?.[1] ?? null;

describe('importing from another workspace (0415)', () => {
  it('copies a document, with its own files, as it was at its commit, into the imports folder, and keeps it so', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'Notes/a.md', '---\ntitle: A\n---\n\nThe text of a.\n');
    await ownFile(h, one.id, 'Notes/a.md.files', 'note.txt', 'beside a');
    const id = idOf(readFileSync(join(one.path, 'Notes/a.md'), 'utf8'));
    expect(id).not.toBeNull();
    const commit = git(one.path, 'rev-parse', 'HEAD');
    // The workspace's own ID where it has one, else its first commit's.
    let key: string;
    try {
      key = git(one.path, 'config', '--get', 'kuraa.workspace');
    } catch {
      key = `root-${git(one.path, 'rev-list', '--max-parents=0', 'HEAD').split('\n').sort()[0]!.slice(0, 16)}`;
    }

    const r = await call(h, '/hub/api/import', { from: one.id, path: 'Notes/a.md', to: two.id, by: { name: 'Ana' } });
    expect(r.status, await r.clone().text()).toBe(200);
    const path = `.kuraa/imports/${key}/${id}.md`;
    expect(await r.json()).toEqual({ path, id, already: false });

    // There, committed, with its id, and where it is from.
    const text = readFileSync(join(two.path, path), 'utf8');
    expect(text).toContain('The text of a.');
    expect(idOf(text)).toBe(id);
    expect(field(text, 'kuraa-imported-from')).toBe(key);
    expect(field(text, 'kuraa-imported-workspace')).toBe('One');
    expect(field(text, 'kuraa-imported-path')).toBe('Notes/a.md');
    expect(field(text, 'kuraa-imported-commit')).toBe(commit);
    expect(field(text, 'kuraa-imported-by')).toBe('Ana');
    expect(readFileSync(join(two.path, `${path}.files/note.txt`), 'utf8')).toBe('beside a');
    expect(git(two.path, 'ls-files', '.kuraa/imports').split('\n').sort()).toEqual([path, `${path}.files/note.txt`]);
    expect(git(two.path, 'log', '-1', '--format=%s')).toBe('Import A from One');
    // Nothing changed where it came from.
    expect(git(one.path, 'rev-parse', 'HEAD')).toBe(commit);

    // Changed there, and imported again: the import there is, as it was.
    writeFileSync(join(one.path, 'Notes/a.md'), readFileSync(join(one.path, 'Notes/a.md'), 'utf8').replace('The text of a.', 'Rewritten.'));
    git(one.path, 'commit', '-qam', 'Rewrite a');
    const again = await call(h, '/hub/api/import', { from: one.id, path: 'Notes/a.md', to: two.id, by: { name: 'Ana' } });
    expect(again.status, await again.clone().text()).toBe(200);
    expect(await again.json()).toEqual({ path, id, already: true });
    expect(readFileSync(join(two.path, path), 'utf8')).toContain('The text of a.');
    expect(field(readFileSync(join(two.path, path), 'utf8'), 'kuraa-imported-commit')).toBe(commit);
  });

  it('gives a document with no id one where it is, in a commit there, before importing it', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    writeFileSync(join(one.path, 'old.md'), '---\ntitle: Old\n---\n\nFrom before ids.\n');
    git(one.path, 'add', 'old.md');
    git(one.path, 'commit', '-qm', 'An old document');

    const r = await call(h, '/hub/api/import', { from: one.id, path: 'old.md', to: two.id, by: { name: 'Ana' } });
    expect(r.status, await r.clone().text()).toBe(200);
    const { path, id } = (await r.json()) as { path: string; id: string };
    expect(idOf(readFileSync(join(one.path, 'old.md'), 'utf8'))).toBe(id);
    expect(git(one.path, 'log', '-1', '--format=%s')).toBe('Give old.md an id, to import it into Two');
    expect(git(one.path, 'status', '--porcelain', 'old.md')).toBe('');
    const text = readFileSync(join(two.path, path), 'utf8');
    expect(idOf(text)).toBe(id);
    expect(text).toContain('From before ids.');
    expect(field(text, 'kuraa-imported-commit')).toBe(git(one.path, 'rev-parse', 'HEAD'));
  });

  it('refuses a folder, a file of this workspace, and what is not there, changing nothing', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'Drafts/one.md', '# One\n');
    const head = git(two.path, 'rev-parse', 'HEAD');

    expect((await call(h, '/hub/api/import', { from: one.id, path: 'Drafts', to: two.id })).status).toBe(400);
    expect((await call(h, '/hub/api/import', { from: one.id, path: 'Drafts/one.md', to: one.id })).status).toBe(400);
    expect((await call(h, '/hub/api/import', { from: one.id, path: 'nothing.md', to: two.id })).status).toBe(404);
    expect((await call(h, '/hub/api/import', { from: one.id, path: '.kuraa/workspace.json', to: two.id })).status).toBe(400);
    expect(git(two.path, 'rev-parse', 'HEAD')).toBe(head);
  });
});

describe('updating an import by hand (0415, step 2)', () => {
  const standing = async (h: RunningHub, workspace: string, path: string) => {
    const r = await call(h, `/hub/api/import?workspace=${workspace}&path=${encodeURIComponent(path)}`);
    expect(r.status, await r.clone().text()).toBe(200);
    return ((await r.json()) as { standing: { path: string; commit: string; newer: boolean; mayUpdate: boolean; workspace: { id: string; name: string } } | null }).standing;
  };

  it('says when the document changed there, follows it when moved, and takes it again with its own files', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'a.md', '---\ntitle: A\n---\n\nThe first text.\n');
    await ownFile(h, one.id, 'a.md.files', 'old.txt', 'old');
    const r = await call(h, '/hub/api/import', { from: one.id, path: 'a.md', to: two.id, by: { name: 'Ana' } });
    expect(r.status, await r.clone().text()).toBe(200);
    const { path } = (await r.json()) as { path: string };

    // Nothing changed there: as it was.
    expect(await standing(h, two.id, path)).toMatchObject({ path: 'a.md', newer: false, mayUpdate: true, workspace: { id: one.id, name: 'One' } });
    // Another commit there that leaves it alone: still as it was.
    await file(h, one.id, 'b.md', '---\ntitle: B\n---\n');
    expect((await standing(h, two.id, path))!.newer).toBe(false);

    // Changed there, moved, and its own files changed: said, and followed.
    // On the disk, as another program would: the host may commit some of it itself (0373), the rest committed here.
    const text0 = readFileSync(join(one.path, 'a.md'), 'utf8').replace('The first text.', 'The second text.');
    mkdirSync(join(one.path, 'moved.md.files'));
    writeFileSync(join(one.path, 'moved.md.files/new.txt'), 'new');
    writeFileSync(join(one.path, 'moved.md'), text0);
    rmSync(join(one.path, 'a.md.files'), { recursive: true });
    rmSync(join(one.path, 'a.md'));
    await settled(one.path);
    const commit = git(one.path, 'rev-parse', 'HEAD');
    expect(await standing(h, two.id, path)).toMatchObject({ path: 'moved.md', commit, newer: true });

    const u = await call(h, '/hub/api/import/update', { workspace: two.id, path, by: { name: 'Bo' } });
    expect(u.status, await u.clone().text()).toBe(200);
    expect(await u.json()).toEqual({ commit, changed: true });
    const text = readFileSync(join(two.path, path), 'utf8');
    expect(text).toContain('The second text.');
    expect(field(text, 'kuraa-imported-commit')).toBe(commit);
    expect(field(text, 'kuraa-imported-path')).toBe('moved.md');
    expect(field(text, 'kuraa-imported-by')).toBe('Bo');
    expect(git(two.path, 'ls-files', `${path}.files`).split('\n')).toEqual([`${path}.files/new.txt`]);
    expect(git(two.path, 'log', '-1', '--format=%s')).toBe('Update A from One');
    expect(git(two.path, 'status', '--porcelain')).toBe('');
    expect((await standing(h, two.id, path))!.newer).toBe(false);
  });

  it('says nothing of a document not imported, and of one whose workspace is not here', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, two.id, 'own.md', '---\ntitle: Own\n---\n');
    expect((await call(h, `/hub/api/import?workspace=${two.id}&path=own.md`)).status).toBe(404);
    // An import naming a workspace this device does not hold.
    writeFileSync(join(two.path, 'x.md'), '---\ntitle: X\nkuraa-document-id: abc12345\n---\n');
    const elsewhere = '.kuraa/imports/0123456789abcdef0123456789abcdef/abc12345.md';
    await file(h, two.id, elsewhere, '---\ntitle: X\nkuraa-document-id: abc12345\nkuraa-imported-from: 0123456789abcdef0123456789abcdef\nkuraa-imported-commit: abcdef1111111111111111111111111111111111\n---\n');
    expect(await standing(h, two.id, elsewhere)).toBeNull();
    expect((await call(h, '/hub/api/import/update', { workspace: two.id, path: elsewhere })).status).toBe(404);
    void one;
  });
});
