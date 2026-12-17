// What a Kuraa must know to change a workspace (docs/decisions/0208-what-a-kuraa-must-know.md):
// `.kuraa/format.json` names what was written that an older Kuraa would misread. A host
// writes the names it may write as it opens a workspace; one that finds a name it does
// not know pauses saving until it is updated, or the file is mended.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initWorkspace, startHost, type RunningHost } from './kuraa-host.js';
import { standardFeatures, standardManifests } from '@kuraa-writer/own-components/node';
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

describe('a notes workspace (0601 §2)', () => {
  let dir: string;
  let running: RunningHost | null = null;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
  const make = (path: string, content = '# A\n') => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
  const format = () => readFileSync(join(dir, FORMAT_FILE), 'utf8');

  afterEach(async () => {
    await running?.close().catch(() => undefined);
    running = null;
    rmSync(dir, { recursive: true, force: true });
  });

  it('is made so by whoever makes it, and no other workspace is', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    for (const d of ['notes', 'other']) mkdirSync(join(dir, d));
    await initWorkspace(join(dir, 'notes'), 'Notes', { notes: true });
    await initWorkspace(join(dir, 'other'), 'Other');
    expect(requiredBy(readFileSync(join(dir, 'notes', FORMAT_FILE), 'utf8'))).toEqual(['kuraa-fields', 'kuraa-notes']);
    expect(requiredBy(readFileSync(join(dir, 'other', FORMAT_FILE), 'utf8'))).toEqual(['kuraa-fields']);
  });

  it('is opened with Markdown alone, saves there, and keeps saying what it is', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { notes: true });
    running = await startHost({ dir, timings: FAST });
    expect(running.host.registry.all().map((t) => t.id)).toEqual(['pandoc-markdown']);
    expect(running.host.shown).toEqual([]);
    expect((await make('a.md')).status).toBe(201);
    // Not a document here, whatever a Kuraa reads it as elsewhere: merged by lines, as the notes app merges it.
    expect(running.host.typeFor('b.Rmd')).toBeUndefined();
    expect(requiredBy(format())).toEqual(['kuraa-fields', 'kuraa-notes']);
  });

  it('pauses saving in a workspace opened as any other once it says it is one, until opened again', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes');
    running = await startHost({ dir, timings: FAST });
    expect((await make('a.md')).status).toBe(201);
    writeFileSync(join(dir, FORMAT_FILE), '{ "requires": ["kuraa-fields", "kuraa-notes"] }\n');
    await until(async () => (await make('b.md')).status, (s) => s === 409, 'saving paused');
    await running.close();
    running = await startHost({ dir, timings: FAST });
    await until(async () => (await make('c.md')).status, (s) => s === 201, 'saving as a notes workspace');
  });
  it('names each note by its file, and keeps Search alone of the host halves it is given (0876)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { notes: true });
    writeFileSync(join(dir, 'Harbour plan.md'), '---\ntitle: Not this\n---\n\nTides at the harbour.\n');
    writeFileSync(join(dir, 'Kelp survey.md'), 'The kelp forest was dense.\n');
    running = await startHost({ dir, timings: FAST, features: standardFeatures, manifests: standardManifests });
    // The workspace says it is one, and the list names each note by its file, not its header.
    expect(((await (await api('/api/workspace')).json()) as { notes?: true }).notes).toBe(true);
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; title?: string | null }[] };
    expect(tree.files.filter((f) => f.path.endsWith('.md')).map((f) => [f.path, f.title])).toEqual([['Harbour plan.md', 'Harbour plan'], ['Kelp survey.md', 'Kelp survey']]);
    // Of the features' host halves, Search's alone; features with a page half alone (the file tree) as before.
    const features = ((await (await api('/api/features')).json()) as { features: { id: string; on: boolean }[] }).features;
    expect(features.find((f) => f.id === 'search')?.on).toBe(true);
    expect(features.some((f) => f.id === 'files')).toBe(true);
    expect(features.some((f) => f.id === 'quickopen' || f.id === 'annotations' || f.id === 'sets')).toBe(false);
    // And it searches the notes, each found by its name or its words.
    const found = await until(async () => ((await (await api('/api/features/search/search?q=kelp')).json()) as { files: { path: string }[] }).files.map((f) => f.path), (paths) => paths.length > 0, 'the notes indexed');
    expect(found).toEqual(['Kelp survey.md']);
  });
});
