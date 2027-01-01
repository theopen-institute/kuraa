// A workspace file opened in this computer's own app (0301): only where the host opens files; a file that would run
// when opened is shown in its folder instead. Nothing is opened here: the routes are asked how they would open one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { startHost, type RunningHost } from './kuraa-host.js';
import { runsWhenOpened } from '../src/open-files.js';
import { gioApps, opensGiven, tidy } from '../src/open-with.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('opening a file in its own app (0301)', () => {
  let dir: string;
  let running: RunningHost;
  const call = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, ...(init.headers ?? {}) } });

  async function start(opensFiles: boolean) {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-open-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'Archive.zip'), 'PK');
    writeFileSync(join(dir, 'setup.command'), 'echo hi\n');
    writeFileSync(join(dir, 'tool'), '#!/bin/sh\n');
    chmodSync(join(dir, 'tool'), 0o755);
    symlinkSync('/etc/hosts', join(dir, 'hosts'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, opensFiles });
  }

  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is said by the workspace, and refused where the host opens no files', async () => {
    await start(false);
    expect(((await (await call('/api/workspace')).json()) as { opensFiles: boolean }).opensFiles).toBe(false);
    expect((await call('/api/open-file?path=Archive.zip')).status).toBe(404);
    expect((await call('/api/open-file?path=Archive.zip', { method: 'POST' })).status).toBe(404);
  });

  it('opens a file in its app, and shows one that would run in its folder', async () => {
    await start(true);
    expect(((await (await call('/api/workspace')).json()) as { opensFiles: boolean }).opensFiles).toBe(true);
    const how = async (p: string) => ((await (await call(`/api/open-file?path=${encodeURIComponent(p)}`)).json()) as { how: string }).how;
    expect(await how('Archive.zip')).toBe('app');
    expect(await how('setup.command')).toBe('folder');
    if (process.platform !== 'win32') expect(await how('tool')).toBe('folder');
    // Never through a link, nor outside the workspace or in .git.
    expect((await call('/api/open-file?path=hosts')).status).toBe(403);
    expect((await call('/api/open-file?path=../x')).status).toBe(400);
    expect((await call('/api/open-file?path=.git/config')).status).toBe(400);
    expect((await call('/api/open-file?path=missing.zip')).status).toBe(404);
  });

  it('keeps a copy of a file that is not the workspace’s, read only, to be opened as one of its own is (1152)', async () => {
    await start(true);
    const before = process.env.KURAA_CACHE;
    const cache = mkdtempSync(join(tmpdir(), 'kuraa-open-cache-'));
    process.env.KURAA_CACHE = cache;
    try {
      const copied = await call(`/api/open-copy?name=${encodeURIComponent('../Haraway: 1988.pdf')}`, { method: 'POST', body: new Uint8Array([37, 80, 68, 70]), headers: { 'content-type': 'application/octet-stream' } });
      expect(copied.status).toBe(200);
      const { copy } = (await copied.json()) as { copy: string };
      expect(copy).toMatch(/^[0-9a-f]{16}\/[^/\\:]+\.pdf$/);
      const abs = join(cache, 'opened', ...copy.split('/'));
      expect(readFileSync(abs, 'latin1')).toBe('%PDF');
      if (process.platform !== 'win32') expect(statSync(abs).mode & 0o222).toBe(0);
      const how = async (c: string) => call(`/api/open-file?copy=${encodeURIComponent(c)}`);
      expect(await (await how(copy)).json()).toMatchObject({ how: 'app' });
      // Only one of these copies, by its own name for it.
      for (const c of ['../../etc/hosts', `${copy.slice(0, 16)}/../x`, `${'0'.repeat(16)}/x.pdf`, '/etc/hosts']) expect((await how(c)).status).toBe(404);
    } finally {
      if (before === undefined) delete process.env.KURAA_CACHE;
      else process.env.KURAA_CACHE = before;
      rmSync(cache, { recursive: true, force: true });
    }
  });

  it('lists the apps that open a file, and opens it only in one listed (0527)', async () => {
    await start(true);
    const listed = (await (await call('/api/open-file?path=Archive.zip&apps=1')).json()) as { how: string; apps: { id: string; name: string; default: boolean }[]; chooser: boolean };
    expect(listed.how).toBe('app');
    // What this computer has is its own: only the list's shape is known, and at most one default, at the top.
    expect(Array.isArray(listed.apps)).toBe(true);
    expect(listed.apps.filter((a) => a.default).length).toBeLessThanOrEqual(1);
    if (listed.apps.some((a) => a.default)) expect(listed.apps[0]!.default).toBe(true);
    expect(listed.chooser).toBe(process.platform === 'win32');
    // Every app installed (1131), for one not listed for the kind: the same shape, none the default.
    const all = (await (await call('/api/open-file?path=Archive.zip&apps=all')).json()) as { how: string; apps: { id: string; name: string; default: boolean }[] };
    expect(all.how).toBe('app');
    expect(all.apps.some((a) => a.default)).toBe(false);
    if (process.platform === 'darwin') expect(all.apps.map((a) => a.name)).toContain('TextEdit');
    // One that would run: never with its apps, only its folder.
    expect(await (await call('/api/open-file?path=setup.command&apps=1')).json()).toEqual({ how: 'folder' });
    // An app the page names that the list did not: refused, nothing run.
    expect((await call(`/api/open-file?path=Archive.zip&app=${encodeURIComponent('/bin/sh')}`, { method: 'POST' })).status).toBe(400);
  });

  it('tidies a list of apps: one of each name, the default first, without .app', () => {
    expect(tidy([
      { id: '/Applications/Zed.app', name: 'Zed.app', default: false },
      { id: '/Applications/Byword.app', name: 'Byword.app', default: false },
      { id: '/Applications/Texts.app', name: 'Texts.app', default: true },
      { id: '/Other/Byword.app', name: 'Byword.app', default: false },
    ])).toEqual([
      { id: '/Applications/Texts.app', name: 'Texts', default: true },
      { id: '/Applications/Byword.app', name: 'Byword', default: false },
      { id: '/Applications/Zed.app', name: 'Zed', default: false },
    ]);
  });

  it('reads gio mime’s apps and its default', () => {
    const out = 'Default application for “text/markdown”: org.gnome.TextEditor.desktop\nRegistered applications:\n\torg.gnome.TextEditor.desktop\n\tcode.desktop\nRecommended applications:\n\tcode.desktop\n\tghostwriter.desktop\n';
    expect(gioApps(out)).toEqual({ first: 'org.gnome.TextEditor.desktop', ids: ['org.gnome.TextEditor.desktop', 'code.desktop', 'ghostwriter.desktop'] });
    expect(gioApps('No default applications for “x/y”\nNo registered applications\nNo recommended applications\n')).toEqual({ first: null, ids: [] });
  });

  it('offers a desktop entry that is given files, and is not hidden (1131)', () => {
    const entry = 'Type=Application\nName=Files\nExec=files %U\n';
    expect(opensGiven(entry)).toBe(true);
    expect(opensGiven(`${entry}NoDisplay=true\n`)).toBe(false);
    expect(opensGiven('Type=Application\nName=Settings\nExec=settings\n')).toBe(false);
    expect(opensGiven('Type=Link\nName=Kuraa\nExec=x %f\n')).toBe(false);
  });

  it('knows what runs when opened', () => {
    expect(runsWhenOpened('a.EXE', 0o644)).toBe(true);
    expect(runsWhenOpened('dir/x.webloc', 0o644)).toBe(true);
    // Kinds Windows runs through a handler installed beside (security audit of 2026-12-20, F-5).
    for (const kind of ['pyz', 'pyzw', 'pyc', 'jnlp', 'scf', 'wsc', 'xbap', 'ps1xml', 'psc1', 'XLL']) expect(runsWhenOpened(`a.${kind}`, 0o644)).toBe(true);
    expect(runsWhenOpened('report.xlsx', 0o644)).toBe(false);
    expect(runsWhenOpened('README', 0o644)).toBe(false);
    if (process.platform !== 'win32') expect(runsWhenOpened('README', 0o755)).toBe(true);
  });
});

describe('a file dragged out of the page into another app (0469)', () => {
  let dir: string;
  let running: RunningHost;
  const clients: HeadlessClient[] = [];
  const call = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, ...(init.headers ?? {}) } });
  const dragOut = (p: string) => call(`/api/drag-out?path=${encodeURIComponent(p)}`, { method: 'POST' });
  const one = () => readFileSync(join(dir, 'Chapters', 'one.md'), 'utf8');

  async function start(opensFiles: boolean) {
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-drag-')));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'Chapters'));
    writeFileSync(join(dir, 'Chapters', 'one.md'), '# One\n\nLight rain.\n');
    symlinkSync('/etc/hosts', join(dir, 'hosts'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    // An open text written of itself only after a minute: within the test, only when dragged out.
    running = await startHost({ dir, opensFiles, timings: { flushMs: 60_000, idleCommitMs: 120_000, maxCommitMs: 300_000 } });
  }

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is refused where the host opens no files', async () => {
    await start(false);
    expect((await dragOut('Chapters/one.md')).status).toBe(404);
  });

  it('says where a file or a folder is, never the workspace, a link, or what is outside it', async () => {
    await start(true);
    const where = async (p: string) => ((await (await dragOut(p)).json()) as { path: string }).path;
    expect(await where('Chapters/one.md')).toBe(join(dir, 'Chapters', 'one.md'));
    expect(await where('Chapters')).toBe(join(dir, 'Chapters'));
    expect(await where('Chapters/')).toBe(join(dir, 'Chapters'));
    expect((await dragOut('')).status).toBe(400);
    expect((await dragOut('hosts')).status).toBe(403);
    expect((await dragOut('../x')).status).toBe(400);
    expect((await dragOut('.git')).status).toBe(400);
    expect((await dragOut('missing.md')).status).toBe(404);
    // Asked, not looked up: a POST alone.
    expect((await call('/api/drag-out?path=Chapters/one.md')).status).toBe(404);
  });

  // Shown in the Finder (0768): refused before anything is run. One shown would open a window of the file manager on the
  // computer running the test, so none is.
  it('shows in the Finder only where the host opens files, and never a link or what is outside the workspace', async () => {
    const reveal = (p: string) => call(`/api/reveal?path=${encodeURIComponent(p)}`, { method: 'POST' });
    await start(false);
    expect((await reveal('Chapters/one.md')).status).toBe(404);
    expect((await reveal('')).status).toBe(404);
    await running.close();
    rmSync(dir, { recursive: true, force: true });
    await start(true);
    expect((await reveal('hosts')).status).toBe(403);
    expect((await reveal('../x')).status).toBe(400);
    expect((await reveal('..')).status).toBe(400);
    expect((await reveal('.git')).status).toBe(400);
    expect((await reveal('Chapters/.git/config')).status).toBe(400);
    expect((await reveal('missing.md')).status).toBe(404);
    expect((await call('/api/reveal', { method: 'POST' })).status).toBe(400);
  });

  it('writes an open text to its file first, so the copy is as it is now', async () => {
    await start(true);
    const { room } = (await (await call('/api/rooms?path=Chapters%2Fone.md')).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: { name: 'Alice', email: 'alice@example.org', color: '#c33' }, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const doc = c.read();
    let at = -1;
    doc.descendants((node, p) => {
      if (at < 0 && node.isTextblock && node.textContent.includes('Light rain')) at = p + 1;
      return at < 0;
    });
    c.write(new Transform(doc).insert(at, pandocMarkdown.schema.text('Typed: ')).doc);
    expect(one()).not.toContain('Typed: ');
    // Its folder dragged out (as soon as the host has heard the edit): the text written then, not a minute later.
    await vi.waitFor(
      async () => {
        expect((await dragOut('Chapters')).status).toBe(200);
        expect(one()).toContain('Typed: Light rain.');
      },
      { timeout: 10_000, interval: 100 },
    );
  });

  it('writes an open text to its file before another app is given it, where the host opens no files too (0527)', async () => {
    await start(false);
    const { room } = (await (await call('/api/rooms?path=Chapters%2Fone.md')).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: { name: 'Alice', email: 'alice@example.org', color: '#c33' }, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const doc = c.read();
    let at = -1;
    doc.descendants((node, p) => {
      if (at < 0 && node.isTextblock && node.textContent.includes('Light rain')) at = p + 1;
      return at < 0;
    });
    c.write(new Transform(doc).insert(at, pandocMarkdown.schema.text('Typed: ')).doc);
    expect(one()).not.toContain('Typed: ');
    await vi.waitFor(
      async () => {
        expect((await call('/api/write-open?path=Chapters%2Fone.md', { method: 'POST' })).status).toBe(204);
        expect(one()).toContain('Typed: Light rain.');
      },
      { timeout: 10_000, interval: 100 },
    );
    // A file only: not a folder, a link, or outside the workspace.
    expect((await call('/api/write-open?path=Chapters', { method: 'POST' })).status).toBe(404);
    expect((await call('/api/write-open?path=hosts', { method: 'POST' })).status).toBe(403);
    expect((await call('/api/write-open?path=../x', { method: 'POST' })).status).toBe(400);
  });
});
