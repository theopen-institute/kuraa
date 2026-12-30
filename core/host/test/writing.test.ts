// What the editor needs while people write: workspace files served as they are
// (never outside the workspace, never through a link), images added beside a
// document, and who made a commit and when.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { startHost, type RunningHost } from './kuraa-host.js';
import { isShownType, type ShownType } from '@kuraa-writer/kernel';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { cleanBy, folderImageName, NO_CLEANER, safeImageName, sniffImage } from '../src/writing.js';
import { writeAtomic, writeAtomicOver } from '../src/base/files.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082', 'hex');
/** The PNG with a chunk added after its header. */
const withChunk = (type: string, data: string) => {
  const body = Buffer.from(type + data, 'latin1');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length - 4);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([PNG.subarray(0, 33), len, body, crc, PNG.subarray(33)]);
};
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>');
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('writing: images and files', () => {
  let dir: string;
  let outside: string;
  let running: RunningHost;
  const call = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, ...(init.headers ?? {}) } });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-writing-'));
    outside = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'chapters'));
    writeFileSync(join(dir, 'chapters', 'one.md'), '# One\n');
    writeFileSync(join(dir, 'plot.png'), PNG);
    writeFileSync(join(dir, 'refs.bib'), '@book{a, title = {A}}\n');
    writeFileSync(join(outside, 'secret.txt'), 'secret');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400 } });
  });

  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('serves a workspace file with its type, and nothing outside the workspace', async () => {
    const png = await call('/api/raw?path=plot.png');
    expect(png.status).toBe(200);
    expect(png.headers.get('content-type')).toBe('image/png');
    expect(png.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await png.arrayBuffer()).equals(PNG)).toBe(true);
    expect((await call('/api/raw?path=refs.bib')).headers.get('content-type')).toBe('application/octet-stream');

    expect((await call('/api/raw?path=../' + encodeURIComponent(outside.split('/').pop()!) + '/secret.txt')).status).toBe(400);
    expect((await call('/api/raw?path=.git/config')).status).toBe(400);
    expect((await call('/api/raw?path=missing.png')).status).toBe(404);
    expect((await call('/api/raw?path=chapters')).status).toBe(404);
    expect((await fetch(`${running.url}/api/raw?path=plot.png`)).status).toBe(401);
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('answers for a file it cannot read, and goes on (1000 B3)', async () => {
    // Not this user's to read: before, the stream's error was heard by nothing, which stops a server.
    writeFileSync(join(dir, 'locked.txt'), 'not yours\n');
    chmodSync(join(dir, 'locked.txt'), 0o000);
    try {
      const res = await call('/api/raw?path=locked.txt');
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('not yours');
      expect((await call('/api/raw?path=refs.bib')).status).toBe(200);
    } finally {
      chmodSync(join(dir, 'locked.txt'), 0o644);
    }
  });

  it('never follows a symbolic link', async () => {
    symlinkSync(join(outside, 'secret.txt'), join(dir, 'link.txt'));
    symlinkSync(outside, join(dir, 'linked'));
    expect((await call('/api/raw?path=link.txt')).status).toBe(403);
    const res = await call('/api/raw?path=linked/secret.txt');
    expect([400, 403]).toContain(res.status);
    expect(await res.text()).not.toContain('secret"');
  });

  it('keeps an image in the document’s own files (0109), with a safe name, committed', async () => {
    const add = (name: string, body: Buffer) => call(`/api/images?doc=chapters/one.md&name=${encodeURIComponent(name)}&by=Ada&email=ada@example.org`, { method: 'POST', body: new Uint8Array(body) });
    const first = await add('My Plot (final).PNG', PNG);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ path: 'chapters/one.md.files/my-plot-final.png', src: 'one.md.files/my-plot-final.png', size: PNG.length, removed: [] });
    expect(readFileSync(join(dir, 'chapters/one.md.files/my-plot-final.png')).equals(PNG)).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toContain('Add image chapters/one.md.files/my-plot-final.png');
    expect(git(dir, 'log', '-1', '--format=%b')).toContain('Co-authored-by: Ada <ada@example.org>');

    // The same image again is the same file; another under that name gets a new one.
    expect(await (await add('My Plot (final).png', PNG)).json()).toMatchObject({ src: 'one.md.files/my-plot-final.png' });
    expect(await (await add('my-plot-final.svg', SVG)).json()).toMatchObject({ src: 'one.md.files/my-plot-final.svg' });
    const png2 = withChunk('pHYs', '\0\0\x0b\x13\0\0\x0b\x13\x01');
    expect(await (await add('my plot final.png', png2)).json()).toMatchObject({ src: 'one.md.files/my-plot-final-2.png' });
    // Another file of the image's size under its name: told apart by its bytes, not its size.
    writeFileSync(join(dir, 'chapters/one.md.files/same-size.png'), Buffer.alloc(PNG.length, 7));
    expect(await (await add('same-size.png', PNG)).json()).toMatchObject({ src: 'one.md.files/same-size-2.png' });
  });

  it('keeps an image without its details (0108): the same picture with them is the same file', async () => {
    const add = (name: string, body: Buffer) => call(`/api/images?doc=chapters/one.md&name=${encodeURIComponent(name)}`, { method: 'POST', body: new Uint8Array(body) });
    const signed = withChunk('tEXt', 'Author\0Ada Lovelace');
    const res = await add('portrait.png', Buffer.concat([signed, Buffer.from('appended')]));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ path: 'chapters/one.md.files/portrait.png', src: 'one.md.files/portrait.png', size: PNG.length, removed: ['author', 'appended'] });
    expect(readFileSync(join(dir, 'chapters/one.md.files/portrait.png')).equals(PNG)).toBe(true);
    expect(await (await add('portrait.png', PNG)).json()).toMatchObject({ src: 'one.md.files/portrait.png', removed: [] });
    // One that cannot be read (cut short) is refused: what it carries could not be found.
    const cut = await add('cut.png', PNG.subarray(0, 40));
    expect(cut.status).toBe(415);
    expect(await cut.text()).toContain('damaged');
  });

  it('keeps an image in a folder as a file of its own (0209): cleaned, named as it came, listed as an image', async () => {
    const add = (folder: string, name: string, body: Buffer) => call(`/api/folder-images?folder=${encodeURIComponent(folder)}&name=${encodeURIComponent(name)}&by=Ada&email=ada@example.org`, { method: 'POST', body: new Uint8Array(body) });
    const signed = withChunk('tEXt', 'Author\0Ada Lovelace');
    const first = await add('chapters', 'Bay at dusk.PNG', signed);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ path: 'chapters/Bay at dusk.png', size: PNG.length, removed: ['author'], existed: false });
    expect(readFileSync(join(dir, 'chapters/Bay at dusk.png')).equals(PNG)).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toContain('Add image chapters/Bay at dusk.png');
    expect(git(dir, 'log', '-1', '--format=%b')).toContain('Co-authored-by: Ada <ada@example.org>');
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // The same picture again is kept once; another under that name is numbered as it is named.
    const again = await add('chapters', 'Bay at dusk.png', PNG);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ path: 'chapters/Bay at dusk.png', existed: true });
    const png2 = withChunk('pHYs', '\0\0\x0b\x13\0\0\x0b\x13\x01');
    expect(await (await add('chapters', 'Bay at dusk.png', png2)).json()).toMatchObject({ path: 'chapters/Bay at dusk 2.png' });
    // At the top, and into a folder not there yet; a name no computer can keep made safe.
    expect(await (await add('', 'logo.svg', SVG)).json()).toMatchObject({ path: 'logo.svg' });
    expect(await (await add('figures/new', 'con.png', PNG)).json()).toMatchObject({ path: 'figures/new/image-con.png' });

    // Listed as images, shown as they are (0198, 0209): never read as text, with no title.
    const tree = (await (await call('/api/tree')).json()) as { files: { path: string; type: string | null; of?: string }[] };
    expect(tree.files.find((f) => f.path === 'chapters/Bay at dusk.png')).toEqual({ path: 'chapters/Bay at dusk.png', type: 'image' });
    // An SVG is text too: Text, a document type, opens it as its code, and a document type wins.
    expect(tree.files.find((f) => f.path === 'logo.svg')).toEqual({ path: 'logo.svg', type: 'text' });

    // Not an image, or outside the workspace: refused, nothing made.
    expect((await add('chapters', 'x.png', Buffer.from('<html><script>alert(1)</script>'))).status).toBe(415);
    expect((await add('../elsewhere', 'x.png', PNG)).status).toBe(400);
    expect((await add('.git', 'x.png', PNG)).status).toBe(400);
  });

  /** Files sent to a folder as the page sends them (0301): a line saying each, then their bytes. */
  const addFiles = (folder: string, files: { path: string; body: Buffer }[]) => {
    const head = Buffer.from(`${JSON.stringify({ files: files.map((f) => ({ path: f.path, size: f.body.length })) })}\n`);
    return call(`/api/folder-files?folder=${encodeURIComponent(folder)}&by=Ada&email=ada@example.org`, { method: 'POST', body: new Uint8Array(Buffer.concat([head, ...files.map((f) => f.body)])) });
  };

  it('keeps a file of any kind in a folder as it is (0297): named as it came, numbered where taken, images cleaned', async () => {
    const add = async (folder: string, name: string, body: Buffer) => addFiles(folder, [{ path: name, body }]);
    const one = async (folder: string, name: string, body: Buffer) => ((await (await add(folder, name, body)).json()) as { added: { path: string; existed: boolean }[]; skipped: { path: string; why: string }[] });
    const sheet = Buffer.from([80, 75, 3, 4, 0, 1, 2, 255, 254]);
    const first = await add('chapters', 'Budget 2026.xlsx', sheet);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ added: [{ from: 'Budget 2026.xlsx', path: 'chapters/Budget 2026.xlsx', size: sheet.length, existed: false }], skipped: [] });
    expect(readFileSync(join(dir, 'chapters/Budget 2026.xlsx')).equals(sheet)).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Add file chapters/Budget 2026.xlsx');
    expect(git(dir, 'log', '-1', '--format=%b')).toContain('Co-authored-by: Ada <ada@example.org>');
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // The same file again is kept once; another under the name numbered as it is named.
    expect((await one('chapters', 'Budget 2026.xlsx', sheet)).added).toEqual([{ from: 'Budget 2026.xlsx', path: 'chapters/Budget 2026.xlsx', size: sheet.length, existed: true }]);
    expect((await one('chapters', 'Budget 2026.xlsx', Buffer.from('other'))).added).toMatchObject([{ path: 'chapters/Budget 2026 2.xlsx', existed: false }]);
    // Another file of its size: told apart by its bytes, not its size.
    expect((await one('chapters', 'Budget 2026.xlsx', Buffer.from([80, 75, 3, 4, 0, 1, 2, 255, 253]))).added).toMatchObject([{ path: 'chapters/Budget 2026 3.xlsx', existed: false }]);
    // A Markdown file kept as it came (no header fields added), and listed as the document it is.
    const notes = '# Notes\n\nAs they came.\n';
    expect((await one('', 'notes.md', Buffer.from(notes))).added).toMatchObject([{ path: 'notes.md' }]);
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe(notes);
    // Names no computer can keep made safe, the extension kept; one with none named as it is.
    expect((await one('', 'con.txt', Buffer.from('x'))).added).toMatchObject([{ path: 'file-con.txt' }]);
    expect((await one('', '.env', Buffer.from('x'))).added).toMatchObject([{ path: 'file.env' }]);
    expect((await one('', 'README', Buffer.from('x'))).added).toMatchObject([{ path: 'README' }]);
    expect((await one('', 'Archive.zip', Buffer.from([80, 75, 5, 6]))).added).toMatchObject([{ path: 'Archive.zip' }]);
    // An image is taken as one: cleaned, or left out and said if it is not one.
    expect((await one('chapters', 'Signed.png', withChunk('tEXt', 'Author\0Ada'))).added).toMatchObject([{ path: 'chapters/Signed.png' }]);
    expect(readFileSync(join(dir, 'chapters/Signed.png')).equals(PNG)).toBe(true);
    expect((await one('chapters', 'x.png', Buffer.from('<html><script>alert(1)</script>'))).skipped).toMatchObject([{ path: 'x.png' }]);

    const tree = (await (await call('/api/tree')).json()) as { files: { path: string; type: string | null }[] };
    expect(tree.files.find((f) => f.path === 'chapters/Budget 2026.xlsx')).toBeDefined();
    expect(tree.files.find((f) => f.path === 'Archive.zip')).toMatchObject({ type: null });
    expect(tree.files.find((f) => f.path === 'notes.md')?.type).toBeTruthy();

    // Too large: left out and said. Outside the workspace, or not said as they are: refused, nothing made.
    expect((await one('', 'big.bin', Buffer.alloc(50 * 1024 * 1024 + 1))).skipped).toMatchObject([{ path: 'big.bin', why: expect.stringContaining('50 MB') }]);
    expect((await add('../elsewhere', 'x.txt', Buffer.from('x'))).status).toBe(400);
    expect((await add('.git', 'x.txt', Buffer.from('x'))).status).toBe(400);
    expect((await addFiles('', [{ path: '../x.txt', body: Buffer.from('x') }])).status).toBe(400);
    const short = Buffer.concat([Buffer.from(`${JSON.stringify({ files: [{ path: 'a.txt', size: 10 }] })}\n`), Buffer.from('abc')]);
    expect((await call('/api/folder-files?folder=', { method: 'POST', body: new Uint8Array(short) })).status).toBe(400);
  });

  it('keeps a dropped folder\'s files where they were in it, in one commit (0301)', async () => {
    const res = await addFiles('chapters', [
      { path: 'Field notes/day one.md', body: Buffer.from('# Day one\n') },
      { path: 'Field notes/photos/Shore.png', body: withChunk('tEXt', 'Author\0Ada') },
      { path: 'Field notes/con/data.csv', body: Buffer.from('a,b\n1,2\n') },
      { path: 'Field notes/DATA.txt', body: Buffer.from('1') },
      { path: 'Field notes/data.TXT', body: Buffer.from('2') },
    ]);
    expect(res.status).toBe(201);
    const done = (await res.json()) as { added: { path: string }[]; skipped: { path: string; why: string }[] };
    expect(done.added.map((f) => f.path)).toEqual(['chapters/Field notes/day one.md', 'chapters/Field notes/photos/Shore.png', 'chapters/Field notes/file-con/data.csv', 'chapters/Field notes/DATA.txt', 'chapters/Field notes/data-2.TXT']);
    // Two names one on a computer that does not tell case apart: the second numbered.
    expect(done.skipped).toEqual([]);
    expect(readFileSync(join(dir, 'chapters/Field notes/photos/Shore.png')).equals(PNG)).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Add 5 files to chapters');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').trim().split('\n')).toHaveLength(5);
    // Merged into the folder there (1110): a name taken numbered, the same file kept once, nothing written over.
    const again = (await (await addFiles('chapters', [
      { path: 'Field notes/day one.md', body: Buffer.from('# Changed\n') },
      { path: 'Field notes/day two.md', body: Buffer.from('# Day two\n') },
      { path: 'Field notes/DATA.txt', body: Buffer.from('1') },
    ])).json()) as { added: { path: string; existed: boolean }[]; skipped: { path: string; why: string }[] };
    expect(again.added.filter((f) => !f.existed).map((f) => f.path)).toEqual(['chapters/Field notes/day one 2.md', 'chapters/Field notes/day two.md']);
    expect(again.added.filter((f) => f.existed).map((f) => f.path)).toEqual(['chapters/Field notes/DATA.txt']);
    expect(again.skipped).toEqual([]);
    expect(readFileSync(join(dir, 'chapters/Field notes/day one.md'), 'utf8')).toBe('# Day one\n');
  });

  it('keeps a file of any kind with a document, as one of its own files (1110)', async () => {
    const keep = (body: string) => call('/api/own-files?doc=chapters/one.md&name=Budget%202026.xlsx&by=Ada&email=ada@example.org', { method: 'POST', body });
    expect(await (await keep('PK\x03\x04 one')).json()).toEqual({ path: 'chapters/one.md.files/Budget 2026.xlsx', src: 'one.md.files/Budget%202026.xlsx' });
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Add file chapters/one.md.files/Budget 2026.xlsx');
    // The same one again is kept once; another of its name is numbered.
    expect(await (await keep('PK\x03\x04 one')).json()).toMatchObject({ path: 'chapters/one.md.files/Budget 2026.xlsx' });
    expect(await (await keep('PK\x03\x04 two')).json()).toMatchObject({ path: 'chapters/one.md.files/Budget 2026 2.xlsx' });
  });

  it('copies files and folders within the workspace: each a document of its own, what is kept with it too (1110)', async () => {
    mkdirSync(join(dir, 'chapters/one.md.files'));
    mkdirSync(join(dir, 'chapters/one.md.annotations'));
    writeFileSync(join(dir, 'chapters/one.md'), '---\ntitle: One\nkuraa-document-id: aaaa1111\n---\n\n![Plot](one.md.files/plot.png) and [two](two.md).\n');
    writeFileSync(join(dir, 'chapters/one.md.files/plot.png'), PNG);
    writeFileSync(join(dir, 'chapters/two.md'), '---\ntitle: Two\n---\n\nSee [one](one.md), and [the references](../refs.bib).\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Two');
    const copy = async (paths: string[], folder: string) => (await call('/api/files/copy', { method: 'POST', body: JSON.stringify({ paths, folder }), headers: { 'content-type': 'application/json' } }));
    const text = (p: string) => readFileSync(join(dir, p), 'utf8');

    // Beside itself: its name numbered, its title with it; its picture its own, an id of its own.
    const one = await copy(['chapters/one.md'], 'chapters');
    expect([one.status, await one.json()]).toEqual([201, { copies: [{ path: 'chapters/one-2.md', folder: false }] }]);
    expect(text('chapters/one-2.md')).toContain('title: One 2');
    expect(text('chapters/one-2.md')).toContain('![Plot](one-2.md.files/plot.png) and [two](two.md).');
    expect(text('chapters/one-2.md')).toMatch(/kuraa-document-id: /);
    expect(text('chapters/one-2.md')).not.toContain('aaaa1111');
    expect(readFileSync(join(dir, 'chapters/one-2.md.files/plot.png')).equals(PNG)).toBe(true);
    expect(text('chapters/one.md')).toContain('title: One\n');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Copy chapters/one.md to chapters/one-2.md');

    // A folder, into another: its documents name each other there, and what is outside it as before.
    mkdirSync(join(dir, 'drafts'));
    expect(await (await copy(['chapters/', 'chapters/two.md'], 'drafts')).json()).toEqual({ copies: [{ path: 'drafts/chapters', folder: true }] });
    expect(text('drafts/chapters/two.md')).toContain('See [one](one.md), and [the references](../../refs.bib).');
    expect(text('drafts/chapters/two.md')).toContain('title: Two\n');
    // And into itself: a copy inside, not one within one.
    expect(await (await copy(['drafts'], 'drafts')).json()).toEqual({ copies: [{ path: 'drafts/drafts', folder: true }] });
    expect(readdirSync(join(dir, 'drafts/drafts'))).toEqual(['chapters']);

    expect((await copy(['missing.md'], '')).status).toBe(404);
    expect((await copy(['chapters/one.md'], '../elsewhere')).status).toBe(400);
    expect((await copy(['.git/config'], '')).status).toBe(400);
  });

  it('makes a dropped folder\'s empty folders, and an empty folder dropped alone, with a .gitkeep, in the same commit', async () => {
    /** Files and empty folders sent together, as the page sends a dropped folder's. */
    const send = (folder: string, files: { path: string; body: Buffer }[], folders: string[]) => {
      const head = Buffer.from(`${JSON.stringify({ files: files.map((f) => ({ path: f.path, size: f.body.length })), folders })}\n`);
      return call(`/api/folder-files?folder=${encodeURIComponent(folder)}&by=Ada&email=ada@example.org`, { method: 'POST', body: new Uint8Array(Buffer.concat([head, ...files.map((f) => f.body)])) });
    };
    type Done = { added: { from: string; path: string }[]; skipped: { path: string; why: string }[] };
    // An empty folder alone: made, its commit saying so.
    const alone = await send('chapters', [], ['Empty']);
    expect(alone.status).toBe(201);
    expect(((await alone.json()) as Done).added).toMatchObject([{ from: 'Empty', path: 'chapters/Empty' }]);
    expect(existsSync(join(dir, 'chapters/Empty/.gitkeep'))).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Create folder chapters/Empty');
    // A folder's files and its empty folders: one commit.
    const both = (await (await send('', [{ path: 'Box/a.txt', body: Buffer.from('a') }], ['Box/drafts', 'Box/old/older'])).json()) as Done;
    expect(both.added.map((f) => f.path)).toEqual(['Box/a.txt', 'Box/drafts', 'Box/old/older']);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Add 1 file and 2 empty folders to the top of the workspace');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').trim().split('\n').sort()).toEqual(['Box/a.txt', 'Box/drafts/.gitkeep', 'Box/old/older/.gitkeep']);
    // The tree has them as folders.
    const tree = (await (await call('/api/tree')).json()) as { files: { path: string }[] };
    expect(tree.files.map((f) => f.path)).toEqual(expect.arrayContaining(['chapters/Empty/.gitkeep', 'Box/drafts/.gitkeep']));
    // One there already: left out, said. Outside the workspace: refused.
    expect(((await (await send('chapters', [], ['Empty'])).json()) as Done).skipped).toMatchObject([{ path: 'Empty', why: expect.stringContaining('there already') }]);
    expect((await send('', [], ['../out'])).status).toBe(400);
    // Neither files nor folders: not said.
    expect((await send('', [], [])).status).toBe(400);
  });

  it('lists a document\'s own image as an image of that document (0109, 0209)', async () => {
    await call('/api/images?doc=chapters/one.md&name=plot.png', { method: 'POST', body: new Uint8Array(PNG) });
    const tree = (await (await call('/api/tree')).json()) as { files: { path: string; type: string | null; of?: string }[] };
    expect(tree.files.find((f) => f.path === 'chapters/one.md.files/plot.png')).toMatchObject({ type: 'image', of: 'chapters/one.md' });
  });

  it('says how much the workspace\'s history takes', async () => {
    const res = await call('/api/storage');
    expect(res.status).toBe(200);
    const { history } = (await res.json()) as { history: number };
    expect(history).toBeGreaterThan(0);
  });

  it('refuses what is not an image, too large, or for a document outside the workspace', async () => {
    const post = (q: string, body: Buffer) => call(`/api/images?${q}`, { method: 'POST', body: new Uint8Array(body) });
    expect((await post('doc=chapters/one.md&name=x.png', Buffer.from('<html><script>alert(1)</script>'))).status).toBe(415);
    expect((await post('doc=chapters/one.md&name=x.png', Buffer.alloc(0))).status).toBe(400);
    expect((await post('doc=chapters/one.md&name=x.png', Buffer.concat([PNG, Buffer.alloc(20 * 1024 * 1024)]))).status).toBe(413);
    expect((await post('doc=../elsewhere/one.md&name=x.png', PNG)).status).toBe(400);
  });

  it('says who made a commit and when', async () => {
    const head = git(dir, 'rev-parse', 'HEAD');
    const res = await call(`/api/commits/${head.slice(0, 7)}`);
    expect(res.status).toBe(200);
    const info = (await res.json()) as { author: string; date: string };
    expect(info.author).toBe('Test Host');
    expect(Number.isNaN(Date.parse(info.date))).toBe(false);
    expect((await call('/api/commits/0000000')).status).toBe(404);
    expect((await call('/api/commits/HEAD')).status).toBe(404);
  });
});

describe('image names and types', () => {
  it('makes names safe and knows images by their bytes', () => {
    expect(safeImageName('Café Plot #2.jpeg', 'jpg')).toBe('cafe-plot-2.jpg');
    expect(safeImageName('…', 'png')).toBe('image.png');
    expect(safeImageName('con.png', 'png')).toBe('image-con.png');
    // In a folder (0209): the name it came with, where every computer can keep it.
    expect(folderImageName('Bay at dusk.JPEG', 'jpg')).toBe('Bay at dusk.jpg');
    expect(folderImageName('  Bay   at dusk .png', 'png')).toBe('Bay at dusk.png');
    expect(folderImageName('a:b?.png', 'png')).toBe('a-b.png');
    expect(folderImageName('.hidden.png', 'png')).toBe('hidden.png');
    expect(folderImageName('.png', 'png')).toBe('image.png');
    expect(sniffImage(PNG)).toBe('png');
    expect(sniffImage(SVG)).toBe('svg');
    expect(sniffImage(Buffer.from('GIF89a....'))).toBe('gif');
    expect(sniffImage(Buffer.from('hello'))).toBe(null);
  });
});

describe('a file written whole (0613 L7)', () => {
  it('is made only where nothing is there, asked so (a pasted image), and nothing is left beside it either way', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-atomic-'));
    try {
      await writeAtomic(join(dir, 'image.png'), PNG, { exclusive: true });
      expect(readFileSync(join(dir, 'image.png')).equals(PNG)).toBe(true);
      await expect(writeAtomic(join(dir, 'image.png'), SVG, { exclusive: true })).rejects.toMatchObject({ code: 'EEXIST' });
      expect(readFileSync(join(dir, 'image.png')).equals(PNG)).toBe(true);
      // Not asked so: written over, whole.
      await writeAtomic(join(dir, 'image.png'), SVG);
      expect(readFileSync(join(dir, 'image.png')).equals(SVG)).toBe(true);
      expect(readdirSync(dir)).toEqual(['image.png']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('says what it wrote over, the moment before, for its caller to keep a write made since it read the file (0809)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-atomic-'));
    try {
      const file = join(dir, 'notes.md');
      expect(await writeAtomicOver(file, '# First\n')).toBeNull();
      // Read by the app; then written by another program; then written by the app: what it wrote over is the other's.
      const read = readFileSync(file);
      writeFileSync(file, '# Theirs\n');
      const over = await writeAtomicOver(file, '# Ours\n');
      expect(over?.toString()).toBe('# Theirs\n');
      expect(over!.equals(read)).toBe(false);
      expect(readFileSync(file, 'utf8')).toBe('# Ours\n');
      expect(readdirSync(dir)).toEqual(['notes.md']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('an image cleaned by its format (0630)', () => {
  it('is cleaned by the shown type that cleans its kind; where none here does, it is refused, or left out and said', async () => {
    // The kernel no longer cleans: the image format's `clean` does, and the host asks the type of the file's name.
    const imageFile = standardTypes.find((t): t is ShownType => isShownType(t) && t.id === 'image')!;
    const seen: string[] = [];
    const cleaner: ShownType = { ...imageFile, id: 'image-cleaner', clean: (b) => (seen.push('asked'), imageFile.clean!(b)) };
    expect(cleanBy([cleaner], 'a/b.png', withChunk('tEXt', 'Author\0Ada'))).toMatchObject({ type: 'png', removed: ['author'] });
    expect(seen).toEqual(['asked']);
    expect(cleanBy([{ ...imageFile, clean: undefined }], 'a/b.png', PNG)).toBe('none');
    expect(cleanBy([cleaner], 'a/b.pdf', PNG)).toBe('none');

    // A host with no format that cleans images (no image format): none is kept, as 0108 promises.
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-no-cleaner-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'one.md'), '# One\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    const running = await startHost({ dir, types: standardTypes.filter((t) => t.id !== 'image') });
    try {
      const post = (path: string, body: Buffer) => fetch(running.url + path, { method: 'POST', headers: { authorization: `Bearer ${running.token}` }, body: new Uint8Array(body) });
      const res = await post('/api/images?doc=one.md&name=plot.png', PNG);
      expect(res.status).toBe(415);
      expect(await res.text()).toContain(NO_CLEANER);
      const head = Buffer.from(`${JSON.stringify({ files: [{ path: 'plot.png', size: PNG.length }, { path: 'a.txt', size: 1 }] })}\n`);
      const files = await post('/api/folder-files?folder=', Buffer.concat([head, PNG, Buffer.from('a')]));
      expect(await files.json()).toMatchObject({ added: [{ path: 'a.txt' }], skipped: [{ path: 'plot.png', why: NO_CLEANER }] });
      expect(existsSync(join(dir, 'plot.png'))).toBe(false);
    } finally {
      await running.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
