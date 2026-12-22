// A document's id (0182) given by the core (1000 M6), whatever components are on: a document made here is given one as
// it is made, in its first version; one that comes with an id keeps it, unless another document here has it already (a
// copy, made in the app, as the host starts, or outside the app), when it is given one of its own. A workspace whose
// documents are named by their files (0878: a notes workspace) gives none.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { standardManifests } from '@kuraa-writer/own-components';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const ID_LINE = /^kuraa-document-id: ["']?([a-z0-9]{8})["']?$/m;
const STORM = '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n';

async function until<T>(get: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('document ids, the core’s (1000 M6)', () => {
  let dir: string;
  let running: RunningHost | null = null;
  const clients: HeadlessClient[] = [];
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
  const make = async (path: string, content: string) => {
    const r = await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
    expect(r.status, await r.clone().text()).toBe(201);
  };
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');
  /** A draft (New file, 0097) opened, and its text as the room has it from the start. */
  const draft = async (path: string) => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent(path)}&draft=1`)).json()) as { room: string };
    const c = connectHeadless({ url: running!.url.replace(/^http/, 'ws') + '/collab', room, token: running!.token, user: ANA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    return pandocMarkdown.serialize(c.read());
  };

  /** A workspace with storm.md (its id k7f3q2ab), its name file setting `parameters` where given; a host on it, Links not among its features. */
  async function start(parameters?: Record<string, string>): Promise<void> {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-ids-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'storm.md'), STORM);
    if (parameters) {
      mkdirSync(join(dir, '.kuraa'), { recursive: true });
      writeFileSync(join(dir, '.kuraa/workspace.json'), `${JSON.stringify({ name: 'Ids', parameters })}\n`);
    }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [] });
  }

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running?.close().catch(() => undefined);
    running = null;
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives a document made here its id as it is made, Links off, in the commit that adds it; a draft from the start', async () => {
    await start();
    await make('new.md', '---\ntitle: New\n---\n');
    const id = ID_LINE.exec(read('new.md'))?.[1];
    expect(id).toBeTruthy();
    expect(git(dir, 'log', '--format=%s', '--', 'new.md')).toBe('Create new.md');
    expect(git(dir, 'show', 'HEAD:new.md')).toContain(`kuraa-document-id: ${id}`);
    // A component's new files too, through the core's making of files; a plain Markdown file (a README) never.
    await running!.host.createFiles([{ path: 'imported/one.md', text: '---\ntitle: One\n---\n\nText.\n' }, { path: 'README.md', text: '# Read me\n' }], { message: 'Import' });
    expect(read('imported/one.md')).toMatch(ID_LINE);
    expect(read('README.md')).toBe('# Read me\n');
    // A draft begins with one, before anything is typed.
    expect(await draft('drafts/harbour.md')).toMatch(ID_LINE);
  });

  it('keeps the id a document comes with, unless another has it already: a copy made in the app, or with it, is given its own', async () => {
    await start();
    await make('moved-in.md', '---\ntitle: From elsewhere\nkuraa-document-id: zz99yy88\n---\n');
    expect(read('moved-in.md')).toContain('kuraa-document-id: zz99yy88');
    await make('copy.md', STORM);
    const copied = ID_LINE.exec(read('copy.md'))?.[1];
    expect(copied).toBeTruthy();
    expect(copied).not.toBe('k7f3q2ab');
    expect(read('copy.md')).toBe(STORM.replace('k7f3q2ab', copied!));
    // Two made together with one id: the first keeps it, the second is given its own.
    await running!.host.createFiles([{ path: 'a.md', text: '---\ntitle: A\nkuraa-document-id: twin0000\n---\n' }, { path: 'b.md', text: '---\ntitle: B\nkuraa-document-id: twin0000\n---\n' }], { message: 'Twins' });
    expect(ID_LINE.exec(read('a.md'))?.[1]).toBe('twin0000');
    expect(ID_LINE.exec(read('b.md'))?.[1]).not.toBe('twin0000');
  });

  it('gives a copy its own id though it is made as the host starts, nothing of the workspace read before', async () => {
    await start();
    await make('copy.md', STORM);
    expect(ID_LINE.exec(read('copy.md'))?.[1]).not.toBe('k7f3q2ab');
    expect(read('storm.md')).toBe(STORM);
  });

  it('gives a copy made outside the app an id of its own, committed so, the original keeping its; a move or an edit gives none', async () => {
    await start();
    copyFileSync(join(dir, 'storm.md'), join(dir, 'storm-copy.md'));
    const copy = await until(async () => read('storm-copy.md'), (t) => ID_LINE.exec(t)?.[1] !== 'k7f3q2ab', 'the copy given an id of its own');
    expect(copy).toMatch(/^---\ntitle: The Storm\nkuraa-document-id: ["']?[a-z0-9]{8}["']?\n---\n\nRain\.\n$/);
    expect(read('storm.md')).toBe(STORM);
    await until(async () => git(dir, 'log', '--format=%s'), (s) => s.includes('Give storm-copy.md an id of its own: it was a copy of storm.md'), 'its commit');

    // Changed outside the app, and moved: the same document, its id as it was.
    writeFileSync(join(dir, 'storm.md'), STORM.replace('Rain.', 'More rain.'));
    mkdirSync(join(dir, 'part'));
    renameSync(join(dir, 'storm.md'), join(dir, 'part/storm.md'));
    await until(async () => git(dir, 'status', '--porcelain'), (s) => s === '', 'the move committed');
    await new Promise((r) => setTimeout(r, 300));
    expect(read('part/storm.md')).toBe(STORM.replace('Rain.', 'More rain.'));
    expect(git(dir, 'log', '--format=%s').split('\n').filter((s) => s.startsWith('Give '))).toHaveLength(1);
  });

  it('gives none in a workspace whose documents are named by their files (a notes workspace)', async () => {
    await start({ naming: 'file' });
    await make('note.md', '---\ntitle: A note\n---\n\nText.\n');
    expect(read('note.md')).toBe('---\ntitle: A note\n---\n\nText.\n');
    expect(await draft('drafts/day.md')).not.toMatch(ID_LINE);
    // A copy made outside the app keeps what it carries.
    copyFileSync(join(dir, 'storm.md'), join(dir, 'storm-copy.md'));
    await until(async () => git(dir, 'status', '--porcelain'), (s) => s === '', 'the copy committed');
    await new Promise((r) => setTimeout(r, 300));
    expect(read('storm-copy.md')).toBe(STORM);
    expect(existsSync(join(dir, 'storm-copy.md'))).toBe(true);
  });
});
