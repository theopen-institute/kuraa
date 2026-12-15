// A file or folder moved to another workspace of the hub (0393): there, committed, then gone from here; what is kept
// beside a document goes with it; links to it left behind are said; a name taken there changes nothing.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  const root = mkdtempSync(join(tmpdir(), 'kuraa-move-'));
  dirs.push(root);
  const h = await startHub({ root, hosts: { timings: FAST } });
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

/** A document's own file (0109), added as files are added to a folder. */
async function ownFile(h: RunningHub, id: string, folder: string, name: string, text: string): Promise<void> {
  const bytes = Buffer.from(text);
  const r = await fetch(`${h.url}/w/${id}/api/folder-files?folder=${encodeURIComponent(folder)}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/octet-stream' },
    body: Buffer.concat([Buffer.from(`${JSON.stringify({ files: [{ path: name, size: bytes.length }] })}\n`), bytes]),
  });
  expect(r.status, await r.clone().text()).toBe(201);
}

const tracked = (dir: string) => git(dir, 'ls-files').split('\n').filter((p) => p && !p.startsWith('.kuraa'));

describe('moving to another workspace (0393)', () => {
  it('copies a document, with its own files, into the other workspace, then takes it out of this one, and says what linked to it', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'Notes/a.md', '# A\n\nThe text of a.\n');
    await ownFile(h, one.id, 'Notes/a.md.files', 'note.txt', 'beside a');
    await file(h, one.id, 'b.md', '# B\n\nSee [a](Notes/a.md).\n');

    const r = await call(h, '/hub/api/move', { from: one.id, path: 'Notes/a.md', to: two.id, folder: '' });
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toEqual({ path: 'a.md', left: ['b.md'], stayed: [], notes: [] });

    // There, committed, as it was.
    expect(readFileSync(join(two.path, 'a.md'), 'utf8')).toContain('The text of a.');
    expect(readFileSync(join(two.path, 'a.md.files/note.txt'), 'utf8')).toBe('beside a');
    expect(tracked(two.path)).toEqual(expect.arrayContaining(['a.md', 'a.md.files/note.txt']));
    expect(git(two.path, 'log', '-1', '--format=%s')).toBe('Move Notes/a.md here from One');
    // Gone from here, in a commit of its own; the link to it left as it was.
    expect(existsSync(join(one.path, 'Notes/a.md'))).toBe(false);
    expect(existsSync(join(one.path, 'Notes/a.md.files'))).toBe(false);
    expect(tracked(one.path)).toEqual(['b.md']);
    expect(git(one.path, 'log', '-1', '--format=%s')).toBe('Move Notes/a.md to Two');
    expect(readFileSync(join(one.path, 'b.md'), 'utf8')).toContain('(Notes/a.md)');
  });

  it('moves a folder with everything in it, into a folder of the other workspace', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'Drafts/one.md', '# One\n');
    await file(h, one.id, 'Drafts/deeper/two.md', '# Two\n');
    await file(h, two.id, 'Archive/kept.md', '# Kept\n');

    const r = await call(h, '/hub/api/move', { from: one.id, path: 'Drafts', to: two.id, folder: 'Archive' });
    expect(r.status, await r.clone().text()).toBe(200);
    expect(((await r.json()) as { path: string }).path).toBe('Archive/Drafts');
    expect(tracked(two.path).sort()).toEqual(['Archive/Drafts/deeper/two.md', 'Archive/Drafts/one.md', 'Archive/kept.md']);
    expect(tracked(one.path)).toEqual([]);
    expect(existsSync(join(one.path, 'Drafts'))).toBe(false);
  });

  it('changes nothing where the name is taken there, or the workspace is the one it is in', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'a.md', '# Here\n');
    await file(h, two.id, 'a.md', '# There\n');
    const head = git(one.path, 'rev-parse', 'HEAD');

    const taken = await call(h, '/hub/api/move', { from: one.id, path: 'a.md', to: two.id, folder: '' });
    expect(taken.status).toBe(409);
    expect(readFileSync(join(one.path, 'a.md'), 'utf8')).toContain('Here');
    expect(readFileSync(join(two.path, 'a.md'), 'utf8')).toContain('There');
    expect(git(one.path, 'rev-parse', 'HEAD')).toBe(head);

    expect((await call(h, '/hub/api/move', { from: one.id, path: 'a.md', to: one.id, folder: 'x' })).status).toBe(400);
    expect((await call(h, '/hub/api/move', { from: one.id, path: 'nothing.md', to: two.id, folder: '' })).status).toBe(404);
  });

  it('moves several chosen together, a file inside a folder chosen going with it, and says what linked to them', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'Drafts/one.md', '# One\n');
    await file(h, one.id, 'Notes/a.md', '# A\n\nSee [one](../Drafts/one.md).\n');
    await file(h, one.id, 'b.md', '# B\n');
    await file(h, one.id, 'c.md', '# C\n\nSee [b](b.md).\n');

    const r = await call(h, '/hub/api/move', { from: one.id, paths: ['Drafts/', 'Drafts/one.md', 'Notes/a.md', 'b.md'], to: two.id, folder: '' });
    expect(r.status, await r.clone().text()).toBe(200);
    // a.md linked to Drafts/one.md, but went too: only c.md is left linking to what went.
    expect(await r.json()).toEqual({ paths: ['Drafts', 'a.md', 'b.md'], left: ['c.md'], stayed: [], notes: [] });
    expect(tracked(two.path).sort()).toEqual(['Drafts/one.md', 'a.md', 'b.md']);
    expect(tracked(one.path)).toEqual(['c.md']);
  });

  it('moves none of several where one cannot go: a name taken there, or two of one name', async () => {
    const h = await hub();
    const one = await workspace(h, 'One');
    const two = await workspace(h, 'Two');
    await file(h, one.id, 'a.md', '# A\n');
    await file(h, one.id, 'b.md', '# B here\n');
    await file(h, one.id, 'Notes/a.md', '# Another A\n');
    await file(h, two.id, 'b.md', '# B there\n');
    const head = git(one.path, 'rev-parse', 'HEAD');

    expect((await call(h, '/hub/api/move', { from: one.id, paths: ['a.md', 'b.md'], to: two.id, folder: '' })).status).toBe(409);
    expect((await call(h, '/hub/api/move', { from: one.id, paths: ['a.md', 'Notes/a.md'], to: two.id, folder: '' })).status).toBe(409);
    expect(git(one.path, 'rev-parse', 'HEAD')).toBe(head);
    expect(tracked(one.path).sort()).toEqual(['Notes/a.md', 'a.md', 'b.md']);
    expect(tracked(two.path)).toEqual(['b.md']);
  });
});
