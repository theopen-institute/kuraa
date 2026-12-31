// Folders' orders (docs/decisions/0093-order-and-compile-over-folders.md):
// a `.kuraa-order` file in each folder arranged by hand, read with the tree,
// written and committed when someone arranges it, and following renames,
// moves and deletions of what it names.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatOrder, ordersAfterCreate, ordersAfterDelete, ordersAfterRename, ordersAfterRestore, orderedFolder, parseOrder } from '../src/order.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('an order file', () => {
  it('is a name a line, comments and blank lines passed over, each name once', () => {
    expect(parseOrder('# about\nb.md\n\n  a  \nb.md\nx/y.md\n')).toEqual(['b.md', 'a']);
    expect(parseOrder(formatOrder(['c.md', 'part one'])!)).toEqual(['c.md', 'part one']);
    expect(formatOrder([])).toBeNull();
    expect(orderedFolder('.kuraa-order')).toBe('');
    expect(orderedFolder('novel/parts/.kuraa-order')).toBe('novel/parts');
    expect(orderedFolder('novel/a.md')).toBeNull();
  });

  it('follows a rename in place, a move out of one folder and to the start of another (0306), and a deletion', () => {
    const orders = new Map([['novel', ['b.md', 'a.md']], ['drafts', ['x.md']], ['', ['novel', 'drafts']]]);
    expect(ordersAfterRename(orders, 'novel/a.md', 'novel/arrival.md')).toEqual(new Map([['novel', ['b.md', 'arrival.md']]]));
    expect(ordersAfterRename(orders, 'novel/a.md', 'drafts/a.md')).toEqual(new Map([['novel', ['b.md']], ['drafts', ['a.md', 'x.md']]]));
    // Into a folder arranged by name: it stays so.
    expect(ordersAfterRename(orders, 'novel/a.md', 'notes/a.md')).toEqual(new Map([['novel', ['b.md']]]));
    expect(ordersAfterRename(orders, 'novel', 'story')).toEqual(new Map([['', ['story', 'drafts']]]));
    expect(ordersAfterRename(orders, 'other/z.md', 'other/y.md')).toEqual(new Map());
    expect(ordersAfterDelete(orders, 'drafts/x.md')).toEqual(new Map([['drafts', []]]));
    expect(ordersAfterDelete(orders, 'drafts/nothing.md')).toEqual(new Map());
  });

  it('takes back a deleted name where it stood, at the start where its neighbour has gone, never twice (0397)', () => {
    const orders = new Map([['novel', ['b.md', 'c.md']], ['', ['novel']]]);
    expect(ordersAfterRestore(orders, 'novel', 'a.md', 'b.md')).toEqual(new Map([['novel', ['b.md', 'a.md', 'c.md']]]));
    expect(ordersAfterRestore(orders, 'novel', 'a.md', null)).toEqual(new Map([['novel', ['a.md', 'b.md', 'c.md']]]));
    expect(ordersAfterRestore(orders, 'novel', 'a.md', 'gone.md')).toEqual(new Map([['novel', ['a.md', 'b.md', 'c.md']]]));
    expect(ordersAfterRestore(orders, 'novel', 'b.md', null)).toEqual(new Map());
    // Its folder arranged by name since: so it stays.
    expect(ordersAfterRestore(orders, 'drafts', 'x.md', null)).toEqual(new Map());
  });
});

describe('what is made in an arranged folder (0306)', () => {
  const orders = new Map([['novel', ['b.md', 'a.md']], ['', ['novel', 'loose.md']]]);

  it('is named at the start of its folder’s order, the last made first; in a folder arranged by name, nowhere', () => {
    expect(ordersAfterCreate(orders, ['novel/c.md'])).toEqual(new Map([['novel', ['c.md', 'b.md', 'a.md']]]));
    expect(ordersAfterCreate(orders, ['novel/c.md', 'novel/d.md'])).toEqual(new Map([['novel', ['d.md', 'c.md', 'b.md', 'a.md']]]));
    expect(ordersAfterCreate(orders, ['notes/c.md'])).toEqual(new Map());
    // Named already: where it is.
    expect(ordersAfterCreate(orders, ['novel/a.md'])).toEqual(new Map());
  });

  it('names a folder made with it in the folder above, but not one that was there before', () => {
    const isNewFolder = (f: string) => f === 'part two' || f === 'part two/scenes';
    expect(ordersAfterCreate(orders, ['part two/scenes/x.md', 'part two/.kuraa-order'], { isNewFolder })).toEqual(new Map([['', ['part two', 'novel', 'loose.md']]]));
    // Made in a folder there before: that folder stays where it is.
    expect(ordersAfterCreate(orders, ['old/x.md'], { isNewFolder })).toEqual(new Map());
    // A new folder: its name, not its .gitkeep.
    expect(ordersAfterCreate(orders, ['novel/part three'])).toEqual(new Map([['novel', ['part three', 'b.md', 'a.md']]]));
  });

  it('passes over what the file tree does not show', () => {
    expect(ordersAfterCreate(orders, ['novel/.kuraa-compile.yml', '.kuraa/x.json', 'novel/a.md.files/img.png'], { isNewFolder: () => true, hidden: (p) => p.includes('.files/') })).toEqual(new Map());
  });
});

describe('orders on a host', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const order = async (folder: string, names: string[]) => api('/api/order', { method: 'POST', body: JSON.stringify({ folder, names }) });
  it('keeps a folder’s icon in it, committed, with the tree, and moved with it (1131)', async () => {
    const icon = async (folder: string, i: string | null) => (await api('/api/folder-icon', { method: 'POST', body: JSON.stringify({ folder, icon: i }) })).status;
    const icons = async () => ((await (await api('/api/tree')).json()) as { folderIcons: Record<string, string> }).folderIcons;
    expect(await icon('novel/coast', 'book-open')).toBe(200);
    expect(read('novel/coast/.kuraa-icon')).toBe('book-open\n');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Icon of novel/coast/');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'novel/coast', to: 'coast' }) })).status).toBe(200);
    expect(await icons()).toEqual({ coast: 'book-open' });
    // Two chosen apart: the first of what git keeps of both.
    writeFileSync(join(dir, 'coast/.kuraa-icon'), '<<<<<<< a\n🌊\n=======\nanchor\n>>>>>>> b\n');
    expect(await icons()).toEqual({ coast: '🌊' });
    expect(await icon('coast', null)).toBe(200);
    expect(existsSync(join(dir, 'coast/.kuraa-icon'))).toBe(false);
    expect(await icons()).toEqual({});
    expect(await icon('nowhere', '🌊')).toBe(404);
    expect(await icon('', '🌊')).toBe(400);
  });

  const tree = async () => ((await (await api('/api/tree')).json()) as { orders: Record<string, string[]> }).orders;
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-order-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'novel/coast'), { recursive: true });
    for (const f of ['novel/a.md', 'novel/b.md', 'novel/c.md', 'novel/coast/d.md', 'loose.md']) writeFileSync(join(dir, f), `# ${f}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a folder’s order in it, committed, and gives it with the tree', async () => {
    expect(await tree()).toEqual({});
    const r = await order('novel', ['c.md', 'coast', 'a.md', 'gone.md', 'c.md']);
    expect(r.status).toBe(200);
    // Only what is there, each once.
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['c.md', 'coast', 'a.md']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Order novel/');
    expect(await tree()).toEqual({ novel: ['c.md', 'coast', 'a.md'] });
    // The top level's, at the top.
    expect((await order('', ['loose.md', 'novel'])).status).toBe(200);
    expect(existsSync(join(dir, '.kuraa-order'))).toBe(true);
    // None: by name again, the file gone.
    expect((await order('novel', [])).status).toBe(200);
    expect(existsSync(join(dir, 'novel/.kuraa-order'))).toBe(false);
    expect((await order('nowhere', ['a.md'])).status).toBe(404);
    expect((await order('novel', ['../loose.md'])).status).toBe(400);
  });

  it('reads an order file that is a link, made outside, as no order: the tree still given (0632)', async () => {
    writeFileSync(join(dir, 'elsewhere.txt'), 'c.md\na.md\n');
    symlinkSync(join(dir, 'elsewhere.txt'), join(dir, 'novel/.kuraa-order'));
    const r = await api('/api/tree');
    expect(r.status).toBe(200);
    expect(((await r.json()) as { orders: Record<string, string[]> }).orders).toEqual({});
  });

  it('follows renames, moves and deletions', async () => {
    await order('novel', ['c.md', 'a.md', 'coast']);
    await order('', ['novel', 'loose.md']);
    const rename = (from: string, to: string) => api('/api/files', { method: 'PATCH', body: JSON.stringify({ from, to }) });
    expect((await rename('novel/a.md', 'novel/arrival.md')).status).toBe(200);
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['c.md', 'arrival.md', 'coast']);
    // Moved to the top level: out of novel's, at the start of the top's (0306).
    expect((await rename('novel/c.md', 'c.md')).status).toBe(200);
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['arrival.md', 'coast']);
    expect(parseOrder(read('.kuraa-order'))).toEqual(['c.md', 'novel', 'loose.md']);
    // A folder renamed: its order goes with it, and its name changes in its folder's.
    expect((await rename('novel', 'story')).status).toBe(200);
    expect(parseOrder(read('story/.kuraa-order'))).toEqual(['arrival.md', 'coast']);
    expect(parseOrder(read('.kuraa-order'))).toEqual(['c.md', 'story', 'loose.md']);
    expect((await api(`/api/files?path=${encodeURIComponent('story/coast')}`, { method: 'DELETE' })).status).toBe(200);
    expect(parseOrder(read('story/.kuraa-order'))).toEqual(['arrival.md']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('names what is made in an arranged folder at its start, at once, and keeps it there when it is renamed (0306)', async () => {
    await order('novel', ['c.md', 'a.md']);
    const create = (path: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '' }) });
    expect((await create('novel/new.md')).status).toBe(201);
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['new.md', 'c.md', 'a.md']);
    expect((await api('/api/folders', { method: 'POST', body: JSON.stringify({ path: 'novel/part two' }) })).status).toBe(201);
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['part two', 'new.md', 'c.md', 'a.md']);
    // Given a name of its own (as a title gives one): where it was.
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'novel/new.md', to: 'novel/harbour.md' }) })).status).toBe(200);
    expect(parseOrder(read('novel/.kuraa-order'))).toEqual(['part two', 'harbour.md', 'c.md', 'a.md']);
    // In a folder arranged by name: no order made for it.
    expect((await create('notes.md')).status).toBe(201);
    expect(existsSync(join(dir, '.kuraa-order'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });
});
