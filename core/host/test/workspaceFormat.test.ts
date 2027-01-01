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
import { NAME_FILE } from '../src/workspace.js';
import { standardFeatures, standardManifests } from '@kuraa-writer/own-components/node';
import { FORMAT_FILE, formatPause, formatText, mergeFormatFile, NOTES, requiredBy } from '../src/workspaceFormat.js';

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
    expect(formatPause(null, known)).toMatch(/can’t be read/);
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
    expect(((await refused.json()) as { error: string }).error).toMatch(/can’t be read/);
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
    await initWorkspace(join(dir, 'notes'), 'Notes', { kind: NOTES });
    await initWorkspace(join(dir, 'other'), 'Other');
    expect(requiredBy(readFileSync(join(dir, 'notes', FORMAT_FILE), 'utf8'))).toEqual(['kuraa-fields', 'kuraa-notes']);
    expect(requiredBy(readFileSync(join(dir, 'other', FORMAT_FILE), 'utf8'))).toEqual(['kuraa-fields']);
  });

  it('is opened with Markdown alone, saves there, and keeps saying what it is', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { kind: NOTES });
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
  it('names each note by its file, and keeps Search alone of the host halves it is given (0877)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { kind: NOTES });
    writeFileSync(join(dir, 'Harbour plan.md'), '---\ntitle: Not this\n---\n\nTides at the harbour.\n');
    writeFileSync(join(dir, 'Kelp survey.md'), 'The kelp forest was dense.\n');
    running = await startHost({ dir, timings: FAST, features: standardFeatures, manifests: standardManifests });
    // The workspace says it is one, and the list names each note by its file, not its header.
    expect(((await (await api('/api/workspace')).json()) as { parameters: unknown }).parameters).toEqual({ naming: 'file', search: 'built-in', order: 'newest', reads: { '.txt': 'pandoc-markdown' } });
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

  it('reads a .txt note as Markdown, as the notes app does (0888)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { kind: NOTES });
    writeFileSync(join(dir, 'Old ideas.TXT'), 'Kept by the notes app before: *seaweed* and_this.\n');
    running = await startHost({ dir, timings: FAST, features: standardFeatures, manifests: standardManifests });
    // Markdown opens it, the list names it by its file and says so, Search finds it, and it is merged as Markdown.
    expect(running.host.typeFor('Old ideas.TXT')?.id).toBe('pandoc-markdown');
    expect(running.host.typeFor('a.log')).toBeUndefined();
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; type: string | null; title?: string | null }[] };
    expect(tree.files.find((f) => f.path === 'Old ideas.TXT')).toMatchObject({ type: 'pandoc-markdown', title: 'Old ideas' });
    expect(running.host.mergeSignature).toContain('pandoc-markdown@');
    expect(running.host.mergeSignature).toContain('+.txt');
    const found = await until(async () => ((await (await api('/api/features/search/search?q=seaweed')).json()) as { files: { path: string }[] }).files.map((f) => f.path), (paths) => paths.length > 0, 'the note indexed');
    expect(found).toEqual(['Old ideas.TXT']);
  });
});

describe('a workspace\'s parameters (0878)', () => {
  let dir: string;
  let running: RunningHost | null = null;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });

  afterEach(async () => {
    await running?.close().catch(() => undefined);
    running = null;
    rmSync(dir, { recursive: true, force: true });
  });

  it('are the defaults in an ordinary workspace, and what its own file sets, kept through a rename', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Plain');
    writeFileSync(join(dir, 'Harbour plan.md'), '---\ntitle: The plan\n---\n\nTides.\n');
    running = await startHost({ dir, timings: FAST });
    const info = () => api('/api/workspace').then((r) => r.json()) as Promise<{ name: string; parameters: unknown }>;
    const titles = () => api('/api/tree').then((r) => r.json()).then((t) => (t as { files: { path: string; title?: string | null }[] }).files.filter((f) => f.path.endsWith('.md')).map((f) => f.title));
    expect((await info()).parameters).toEqual({ naming: 'title', search: 'view', order: 'title', reads: {} });
    expect(await titles()).toEqual(['The plan']);
    await running.close();
    // Its file sets a parameter (of no kind: no name in format.json is needed for it, an older Kuraa passing it over).
    writeFileSync(join(dir, NAME_FILE), `${JSON.stringify({ name: 'Plain', parameters: { naming: 'file', other: 'ignored' } })}\n`);
    running = await startHost({ dir, timings: FAST });
    expect((await info()).parameters).toEqual({ naming: 'file', search: 'view', order: 'title', reads: {} });
    expect(await titles()).toEqual(['Harbour plan']);
    // Renamed, the file keeps what it set.
    expect((await api('/api/workspace/name', { method: 'PATCH', body: JSON.stringify({ name: 'Plainer', by: { name: 'Bo', email: 'bo@example.org' } }) })).status).toBe(200);
    expect(await info()).toEqual(expect.objectContaining({ name: 'Plainer', parameters: { naming: 'file', search: 'view', order: 'title', reads: {} } }));
    expect(readFileSync(join(dir, NAME_FILE), 'utf8')).toBe('{"name":"Plainer","parameters":{"naming":"file"}}\n');
  });

  it('are changed for everyone as its name is: what is given alone, committed; its files read otherwise once it opens again (1153)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Plain');
    writeFileSync(join(dir, NAME_FILE), `${JSON.stringify({ name: 'Plain', parameters: { order: 'newest', reads: { '.log': 'pandoc-markdown' } } })}\n`);
    let reopen = 0;
    running = await startHost({ dir, timings: FAST, onReads: () => void reopen++ });
    const change = async (set: object) => {
      const r = await api('/api/workspace/parameters', { method: 'PATCH', body: JSON.stringify({ set, by: { name: 'Bo', email: 'bo@example.org' } }) });
      return { status: r.status, ...((await r.json()) as { parameters?: unknown }) };
    };
    const kept = () => JSON.parse(readFileSync(join(dir, NAME_FILE), 'utf8')) as unknown;
    expect(await change({ naming: 'file', search: 'nowhere', colour: 'red' })).toEqual({ status: 200, parameters: { naming: 'file', search: 'view', order: 'newest', reads: { '.log': 'pandoc-markdown' } } });
    expect(kept()).toEqual({ name: 'Plain', parameters: { order: 'newest', naming: 'file', reads: { '.log': 'pandoc-markdown' } } });
    const head = (await running.host.git.commits([(await running.host.git.head())!]))[0]!;
    expect(head.message).toMatch(/^Change how the workspace works\n[\s\S]*Co-authored-by: Bo <bo@example\.org>/);
    expect(reopen).toBe(0);
    // .txt with the rest as it was; then away again. The hub opens it again for each.
    await change({ reads: { '.txt': 'pandoc-markdown' } });
    expect(kept()).toMatchObject({ parameters: { reads: { '.log': 'pandoc-markdown', '.txt': 'pandoc-markdown' } } });
    expect(running.host.parameters().reads).toEqual({ '.log': 'pandoc-markdown' });
    await change({ reads: { '.txt': null } });
    expect(kept()).toMatchObject({ parameters: { reads: { '.log': 'pandoc-markdown' } } });
    expect(reopen).toBe(2);
  });

  it('read files by the type the workspace names for their extension, as it opens, a type not here passed over (0888)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Plain');
    running = await startHost({ dir, timings: FAST });
    const plain = running.host.mergeSignature;
    expect(running.host.typeFor('drafts/one.txt')?.id).toBe('text');
    await running.close();
    // Its file has .txt read as Markdown (over the text type, which claims it too), .MD as text (over Markdown's own
    // claim), and .cards by a type this device lacks; an extension of two parts, and a type's id unlike one, passed over.
    const reads = { '.TXT': 'pandoc-markdown', '.md': 'text', '.cards': 'acme.cards:deck', '.tar.gz': 'text', '.x': 'Not An Id' };
    writeFileSync(join(dir, NAME_FILE), `${JSON.stringify({ name: 'Plain', parameters: { reads } })}\n`);
    running = await startHost({ dir, timings: FAST });
    expect(running.host.typeFor('drafts/one.txt')?.id).toBe('pandoc-markdown');
    expect(running.host.typeFor('Notes.MD')?.id).toBe('text');
    expect(running.host.typeFor('a.cards')).toBeUndefined();
    expect(running.host.typeFor('a.markdown')?.id).toBe('pandoc-markdown');
    expect(running.host.parameters().reads).toEqual({ '.txt': 'pandoc-markdown', '.md': 'text' });
    expect(running.host.mergeSignature).not.toBe(plain);
    // A file changed while it is open: taken as it opens again, so that how it merges is what it says.
    writeFileSync(join(dir, NAME_FILE), `${JSON.stringify({ name: 'Plain', parameters: { reads: {} } })}\n`);
    await running.host.refreshName();
    expect(running.host.typeFor('drafts/one.txt')?.id).toBe('pandoc-markdown');
    await running.close();
    running = await startHost({ dir, timings: FAST });
    expect(running.host.typeFor('drafts/one.txt')?.id).toBe('text');
    expect(running.host.mergeSignature).toBe(plain);
  });

  it('a notes workspace\'s file may take its kind\'s .txt away (0888)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-format-'));
    await initWorkspace(dir, 'Notes', { kind: NOTES, parameters: { reads: {} } });
    running = await startHost({ dir, timings: FAST });
    expect(running.host.typeFor('a.txt')).toBeUndefined();
    expect(running.host.mergeSignature).not.toContain('+.txt');
  });
});
