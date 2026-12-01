// What a Kuraa must know to change a workspace (docs/decisions/0208-what-a-kuraa-must-know.md):
// `.kuraa/format.json` names what was written that an older Kuraa would misread. A host
// writes the names it may write as it opens a workspace; one that finds a name it does
// not know pauses saving until it is updated, or the file is mended.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineFeature } from '@kuraa/feature-kit/host';
import { startHost, type RunningHost } from '../src/index.js';
import { checkFeatures } from '../src/features.js';
import { FORMAT_FILE, formatPause, formatText, mergeFormatFile, requiredBy } from '../src/workspaceFormat.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

async function until<T>(get: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('the file', () => {
  it('is read as the names it requires: none where it is empty or says none, null where it cannot be read', () => {
    expect(requiredBy('')).toEqual([]);
    expect(requiredBy('{}')).toEqual([]);
    expect(requiredBy('{ "requires": ["b", "a", "a"] }')).toEqual(['a', 'b']);
    for (const t of ['not json', '[]', '{ "requires": "a" }', '{ "requires": [1] }', '<<<<<<< HEAD\n{}']) expect(requiredBy(t)).toBeNull();
  });

  it('is written the same by every device, keeping what else it says', () => {
    expect(formatText(['kuraa-fields', 'b:x', 'kuraa-fields'])).toBe('{\n  "requires": [\n    "b:x",\n    "kuraa-fields"\n  ]\n}\n');
    expect(JSON.parse(formatText(['a'], '{ "note": "kept", "requires": ["z"] }'))).toEqual({ note: 'kept', requires: ['a'] });
  });

  it('pauses saving for a name this Kuraa does not know, or a file it cannot read', () => {
    const known = (n: string) => n === 'kuraa-fields';
    expect(formatPause([], known)).toBeNull();
    expect(formatPause(['kuraa-fields'], known)).toBeNull();
    expect(formatPause(['kuraa-fields', 'kuraa-later'], known)).toMatch(/newer Kuraa.*\(kuraa-later\).*saved once Kuraa is updated/);
    expect(formatPause(null, known)).toMatch(/cannot be read/);
  });

  it('is merged as every name either side requires', () => {
    const m = mergeFormatFile('{ "requires": ["a"] }', '{ "requires": ["a", "c"] }', '{ "requires": ["a", "b"] }');
    expect(m).toEqual({ text: formatText(['a', 'b', 'c']), conflicts: 0 });
    expect(mergeFormatFile('', 'not json', '{}')).toBeNull();
  });
});

describe('a feature’s names', () => {
  it('begin with its id', () => {
    const f = (workspaceFormat: string[]) => defineFeature({ id: 'cards', label: 'Cards', workspaceFormat });
    expect(checkFeatures([f(['cards:decks'])])).toHaveLength(1);
    for (const bad of [['decks'], ['other:decks'], ['cards:Decks'], ['kuraa-fields']]) expect(() => checkFeatures([f(bad)])).toThrow(/workspaceFormat/);
  });
});

describe('on a host', () => {
  let dir: string;
  let running: RunningHost | null = null;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
  const make = (path: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# A\n' }) });
  const format = () => readFileSync(join(dir, FORMAT_FILE), 'utf8');

  const repo = (files: Record<string, string> = {}) => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    for (const [p, t] of Object.entries(files)) {
      mkdirSync(join(dir, p, '..'), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  };

  afterEach(async () => {
    await running?.close().catch(() => undefined);
    running = null;
    rmSync(dir, { recursive: true, force: true });
  });

  it('says what a Kuraa must know as it opens a workspace, in a commit of its own, once', async () => {
    repo();
    running = await startHost({ dir, timings: FAST });
    expect(requiredBy(format())).toEqual(['kuraa-fields']);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Say what a Kuraa must know to change this workspace: kuraa-fields');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    const commits = git(dir, 'rev-list', '--count', 'HEAD');
    await running.close();
    running = await startHost({ dir, timings: FAST });
    expect(git(dir, 'rev-list', '--count', 'HEAD')).toBe(commits);
  });

  it('adds the names of the features on, keeping those it finds', async () => {
    repo({ [FORMAT_FILE]: '{ "requires": ["kuraa-fields"] }\n' });
    const cards = defineFeature({ id: 'cards', label: 'Cards', onByDefault: true, workspaceFormat: ['cards:decks'] });
    const off = defineFeature({ id: 'tiles', label: 'Tiles', workspaceFormat: ['tiles:grid'] });
    running = await startHost({ dir, timings: FAST, features: [cards, off] });
    expect(requiredBy(format())).toEqual(['cards:decks', 'kuraa-fields']);
    // Turned on: its names too.
    const r = await api('/api/features/tiles', { method: 'PATCH', body: JSON.stringify({ on: true, by: { name: 'Ana', email: 'ana@example.org', color: '#d33' } }) });
    expect(r.status).toBe(200);
    expect(requiredBy(format())).toEqual(['cards:decks', 'kuraa-fields', 'tiles:grid']);
  });

  it('knows the names of a feature it has, on or off: saving goes on', async () => {
    repo({ [FORMAT_FILE]: '{ "requires": ["kuraa-fields", "tiles:grid"] }\n' });
    const off = defineFeature({ id: 'tiles', label: 'Tiles', workspaceFormat: ['tiles:grid'] });
    running = await startHost({ dir, timings: FAST, features: [off] });
    expect((await make('a.md')).status).toBe(201);
  });

  it('pauses saving where the workspace requires what it does not know, and saves again once that is mended', async () => {
    repo({ [FORMAT_FILE]: '{ "requires": ["kuraa-fields", "kuraa-later"] }\n' });
    running = await startHost({ dir, timings: FAST });
    const refused = await make('a.md');
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toMatch(/newer Kuraa.*kuraa-later/);
    // Never written over: the newer Kuraa's names are kept.
    expect(requiredBy(format())).toEqual(['kuraa-fields', 'kuraa-later']);
    // Mended (here, on the disk): saving again.
    writeFileSync(join(dir, FORMAT_FILE), '{ "requires": ["kuraa-fields"] }\n');
    await until(async () => (await make('b.md')).status, (s) => s === 201, 'saving again');
  });

  it('pauses saving where the file cannot be read, and never writes over it', async () => {
    repo({ [FORMAT_FILE]: '<<<<<<< HEAD\n{ "requires": ["a"] }\n=======\n{ "requires": ["b"] }\n>>>>>>> theirs\n' });
    running = await startHost({ dir, timings: FAST });
    const refused = await make('a.md');
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toMatch(/cannot be read/);
    expect(format()).toContain('<<<<<<< HEAD');
  });
});
