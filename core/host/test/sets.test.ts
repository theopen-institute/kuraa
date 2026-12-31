// Document sets (docs/decisions/0142-document-sets.md) on a host: a folder
// made a set (its file, committed), its documents with their header fields and
// the start of their text, a document added by its title (the title alone in
// its header), a field set through the core only when asked, a set moved into
// another folder still a set, every page told so with no document open (0305),
// and a set made an ordinary folder again, every document's fields as they were.
import WebSocket from 'ws';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setsFeature } from '@kuraa-writer/sets';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
/** A column whose default is unchecked: what a document without the field is taken to have. */
const DONE = { key: 'done', name: 'Done', type: 'checkbox', default: false };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** A document's text with the id the core gives it as it is made (0182, 1000 M6) taken out, once seen there. */
const idAside = (text: string): string => {
  expect(text).toMatch(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?$/m);
  return text.replace(/^kuraa-document-id: .*\n/m, '');
};

describe('document sets', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  // Who asks a feature's typed route (0417 §8): in its header, the body as it is.
  const by = { [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) };
  const post = (path: string, body: object) => api(`/api/features/sets/${path}`, { method: 'POST', headers: by, body: JSON.stringify(body) });
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-sets-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'todo/later'), { recursive: true });
    writeFileSync(join(dir, 'todo/milk.md'), '---\ntitle: Buy milk\ndone: true\n# kept\npriority: high\n---\n\nSemi-skimmed, **two** litres.\n');
    writeFileSync(join(dir, 'todo/report.md'), 'The quarterly one.\n');
    writeFileSync(join(dir, 'todo/later/far.md'), '---\ntitle: Far off\n---\n');
    writeFileSync(join(dir, 'todo/list.csv'), 'a,b\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [setsFeature] });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('makes a folder a set, with a column, and gives its documents: fields and text, nothing written to them', async () => {
    expect(await (await api('/api/features/sets/set?folder=todo')).json()).toEqual({ set: null, items: [] });
    const made = await post('set', { folder: 'todo', properties: [DONE] });
    expect(made.status).toBe(200);
    expect(read('todo/.kuraa-set.yml')).toContain('  - key: done\n    name: Done\n    type: checkbox\n    default: false\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^Make todo a document set[\s\S]*Co-authored-by: Ana Lima/);
    expect(await (await api('/api/features/sets/sets')).json()).toEqual({ sets: ['todo'] });

    const r = (await (await api('/api/features/sets/set?folder=todo')).json()) as { set: { properties: { key: string }[] }; items: unknown[] };
    expect(r.set.properties.map((p) => p.key)).toEqual(['done']);
    // Only the documents directly in it: not a folder's, not a file without header fields.
    expect(r.items).toEqual([
      { path: 'todo/milk.md', title: 'Buy milk', fields: { title: 'Buy milk', done: true, priority: 'high' }, body: 'Semi-skimmed, two litres.' },
      { path: 'todo/report.md', title: null, fields: {}, body: 'The quarterly one.' },
    ]);
    // Defaults are the set's to take, not the documents' to have.
    expect(read('todo/report.md')).toBe('The quarterly one.\n');
  });

  it('gives a document as it is once its file is changed by another program, those beside it as they were', async () => {
    await post('set', { folder: 'todo', properties: [DONE] });
    const items = async () => ((await (await api('/api/features/sets/set?folder=todo')).json()) as { items: { path: string; body: string }[] }).items.map((i) => i.body);
    expect(await items()).toEqual(['Semi-skimmed, two litres.', 'The quarterly one.']);
    writeFileSync(join(dir, 'todo/report.md'), 'The yearly one!!!!\n');
    expect(await items()).toEqual(['Semi-skimmed, two litres.', 'The yearly one!!!!']);
    expect(await items()).toEqual(['Semi-skimmed, two litres.', 'The yearly one!!!!']);
  });

  it('keeps a set’s columns and list, and refuses a new set where a folder is', async () => {
    await post('set', { folder: 'todo', properties: [DONE] });
    const r = await post('set', {
      folder: 'todo',
      properties: [{ key: 'done', name: 'Done', type: 'checkbox', default: false }, { key: 'priority', type: 'select', options: ['low', 'high'] }, { key: 'title' }],
      list: { filters: [{ key: 'done', op: 'unchecked' }], sort: { key: 'priority', descending: true }, body: false },
    });
    expect(r.status).toBe(200);
    const text = read('todo/.kuraa-set.yml');
    expect(text).toContain('  - key: priority\n    type: select\n    options:\n      - low\n      - high\n');
    expect(text).not.toContain('key: title');
    expect(text).toContain('    body: false\n    filter:\n      - key: done\n        op: unchecked\n    sort:\n      key: priority\n      order: descending\n');
    expect((await post('set', { folder: 'todo', new: true })).status).toBe(409);
    expect((await post('set', { folder: '../out' })).status).toBe(400);
    // A new one by name: its folder made with it.
    expect((await post('set', { folder: 'Groceries', new: true })).status).toBe(200);
    expect(existsSync(join(dir, 'Groceries/.kuraa-set.yml'))).toBe(true);
  });

  it('adds a document by its title, its header the title alone; sets a field only when asked', async () => {
    await post('set', { folder: 'todo', properties: [DONE] });
    const r = await post('item', { folder: 'todo', title: 'Call Ana: about Tuesday' });
    expect(r.status).toBe(200);
    const { path } = (await r.json()) as { path: string };
    expect(path).toBe('todo/call-ana-about-tuesday.md');
    expect(idAside(read(path))).toBe('---\ntitle: "Call Ana: about Tuesday"\n---\n\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^Add Call Ana: about Tuesday to todo[\s\S]*Co-authored-by: Ana Lima/);
    expect((await post('item', { folder: 'todo/later', title: 'x' })).status).toBe(404);
    expect((await post('item', { folder: 'todo', title: '  ' })).status).toBe(400);

    // Checked in the list: the core's header service writes the one field, the rest (a comment too) as it was.
    const set = (p: string, fields: object) => api('/api/documents/header', { method: 'POST', body: JSON.stringify({ path: p, fields, by: ANA }) });
    expect((await set(path, { done: true })).status).toBe(200);
    expect(idAside(read(path))).toBe('---\ntitle: "Call Ana: about Tuesday"\ndone: true\n---\n\n');
    expect((await set('todo/milk.md', { done: false })).status).toBe(200);
    expect(read('todo/milk.md')).toBe('---\ntitle: Buy milk\ndone: false\n# kept\npriority: high\n---\n\nSemi-skimmed, **two** litres.\n');
    // Cleared: the field gone, the set's default taken again.
    expect((await set('todo/milk.md', { done: null })).status).toBe(200);
    expect(read('todo/milk.md')).toBe('---\ntitle: Buy milk\n# kept\npriority: high\n---\n\nSemi-skimmed, **two** litres.\n');
  });

  it('stays a set when its folder moves into another, every page told so with no document open (0305)', async () => {
    await post('set', { folder: 'todo', properties: [DONE] });
    mkdirSync(join(dir, 'home'));
    // A page following the change feed, with no room: a set's list shown, nothing else.
    const page = new WebSocket(`${running.url.replace(/^http/, 'ws')}/changes`);
    const said: { type: string; feature?: string; message?: unknown }[] = [];
    page.on('open', () => page.send(JSON.stringify({ token: running.token })));
    page.on('message', (data) => said.push(JSON.parse(String(data)) as (typeof said)[number]));
    await expect.poll(() => said.some((m) => m.type === 'ready')).toBe(true);
    const moved = await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'todo', to: 'home/todo' }) });
    expect(moved.status).toBe(200);
    expect(existsSync(join(dir, 'home/todo/.kuraa-set.yml'))).toBe(true);
    expect(await (await api('/api/features/sets/sets')).json()).toEqual({ sets: ['home/todo'] });
    const r = (await (await api('/api/features/sets/set?folder=home%2Ftodo')).json()) as { set: { properties: { key: string }[] } | null; items: { path: string }[] };
    expect(r.set?.properties.map((p) => p.key)).toEqual(['done']);
    expect(r.items.map((i) => i.path)).toEqual(['home/todo/milk.md', 'home/todo/report.md']);
    // Told, so its client half asks which folders are sets again and marks the moved one.
    await expect.poll(() => said.some((m) => m.type === 'feature' && m.feature === 'sets')).toBe(true);
    page.terminate();
  });

  it('makes a set an ordinary folder again, its documents’ fields as they were', async () => {
    await post('set', { folder: 'todo', properties: [DONE] });
    const before = read('todo/milk.md');
    const r = await api('/api/features/sets/set?folder=todo', { method: 'DELETE' });
    expect(r.status).toBe(200);
    expect(existsSync(join(dir, 'todo/.kuraa-set.yml'))).toBe(false);
    expect(read('todo/milk.md')).toBe(before);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('todo no longer a document set');
    expect((await api('/api/features/sets/set?folder=todo', { method: 'DELETE' })).status).toBe(404);
  });
});
