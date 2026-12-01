// Templates (docs/decisions/0200-templates.md) on a host: the templates folders
// and their templates in order; a new document from a template, in a folder,
// with its title and the template's other fields, and an id of its own; a
// folder made a templates folder and an ordinary one again; a document saved as
// a template, a templates folder made where there is none.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { linksFeature } from '@kuraa/links';
import { templatesFeature } from '@kuraa/templates';
import { startHost, type RunningHost } from '../src/index.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('Templates', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const get = async (route: string) => {
    const r = await api(`/api/features/templates/${route}`);
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const send = async (method: string, route: string, body?: object) => {
    const r = await api(`/api/features/templates/${route}`, { method, body: JSON.stringify({ body, by: ANA }) });
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-templates-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'Templates/people'), { recursive: true });
    mkdirSync(join(dir, 'novel'), { recursive: true });
    writeFileSync(join(dir, 'Templates/.kuraa-templates.yml'), 'templates: true\n');
    writeFileSync(join(dir, 'Templates/scene.md'), '---\ntitle: Scene\nstatus: To do\ndocument-id: tmpl01\n---\n\n## Where\n\n## Who\n');
    writeFileSync(join(dir, 'Templates/chapter.md'), '---\ntitle: Chapter\n---\n\nOpening line.\n');
    writeFileSync(join(dir, 'Templates/.kuraa-order'), 'scene.md\nchapter.md\n');
    writeFileSync(join(dir, 'Templates/people/hero.md'), '---\ntitle: Hero\nlabel: Person\n---\n\n## Wants\n');
    writeFileSync(join(dir, 'novel/one.md'), '---\ntitle: One\nstatus: Draft\n---\n\nIt began at sea.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, features: [linksFeature, templatesFeature] });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists the templates folders and their templates, each folder in its order', async () => {
    const r = await get('templates');
    expect(r.body.folders).toEqual(['Templates']);
    expect(r.body.templates).toEqual([
      { path: 'Templates/scene.md', title: 'Scene', folder: 'Templates' },
      { path: 'Templates/chapter.md', title: 'Chapter', folder: 'Templates' },
      { path: 'Templates/people/hero.md', title: 'Hero', folder: 'Templates/people' },
    ]);
  });

  it('makes a new document from a template, in a folder, with its title, the template’s fields and an id of its own', async () => {
    const r = await send('POST', 'new', { template: 'Templates/scene.md', folder: 'novel', title: 'At the harbour' });
    expect(r).toEqual({ status: 200, body: { path: 'novel/at-the-harbour.md' } });
    const text = read('novel/at-the-harbour.md');
    expect(text).toContain('title: At the harbour');
    expect(text).toContain('status: To do');
    expect(text).toContain('## Where\n\n## Who');
    // Links gives a document made with another's id one of its own (0182).
    expect(text).toMatch(/document-id: (?!tmpl01)\S+/);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^New novel\/at-the-harbour\.md from template Templates\/scene\.md[\s\S]*Co-authored-by: Ana Lima/);
    // At the top level too; a name taken gets a number.
    expect((await send('POST', 'new', { template: 'Templates/chapter.md', folder: '', title: 'One' })).body).toEqual({ path: 'one.md' });
    expect((await send('POST', 'new', { template: 'Templates/chapter.md', folder: 'novel', title: 'One' })).body).toEqual({ path: 'novel/one-2.md' });
  });

  it('refuses what is not a template, no title, and folders above the workspace', async () => {
    expect((await send('POST', 'new', { template: 'novel/one.md', folder: 'novel', title: 'X' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/scene.md', folder: 'novel', title: '  ' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/scene.md', folder: '../out', title: 'X' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/.kuraa-templates.yml', folder: 'novel', title: 'X' })).status).toBe(400);
  });

  it('makes a folder a templates folder, and an ordinary one again, its documents staying', async () => {
    expect((await send('POST', 'folder', { folder: 'novel' })).status).toBe(200);
    expect(existsSync(join(dir, 'novel/.kuraa-templates.yml'))).toBe(true);
    expect((await get('templates')).body.folders).toEqual(['novel', 'Templates']);
    expect((await send('POST', 'folder', { folder: 'novel' })).status).toBe(409);
    expect((await send('POST', 'folder', { folder: '' })).status).toBe(400);
    expect((await send('DELETE', `folder?folder=novel`)).status).toBe(200);
    expect(existsSync(join(dir, 'novel/.kuraa-templates.yml'))).toBe(false);
    expect(existsSync(join(dir, 'novel/one.md'))).toBe(true);
    expect((await get('templates')).body.folders).toEqual(['Templates']);
  });

  it('saves a document as a template, in the templates folder', async () => {
    const r = await send('POST', 'save', { path: 'novel/one.md' });
    expect(r.body).toEqual({ path: 'Templates/one.md', folder: 'Templates', title: 'One' });
    expect(read('Templates/one.md')).toContain('It began at sea.');
    expect((await send('POST', 'save', { path: 'Templates/one.md' })).status).toBe(409);
  });

  it('makes a Templates folder where there is none, with the first template saved', async () => {
    await send('DELETE', 'folder?folder=Templates');
    const r = await send('POST', 'save', { path: 'novel/one.md' });
    expect(r.body).toMatchObject({ path: 'Templates/one.md', folder: 'Templates' });
    expect(existsSync(join(dir, 'Templates/.kuraa-templates.yml'))).toBe(true);
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['Templates/.kuraa-templates.yml', 'Templates/one.md']);
  });
});
