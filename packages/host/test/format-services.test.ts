// Shown types' services (0219): a run component's FormatService answers routes of its own under
// /api/formats/<type>/, JSON or bytes, reads only files of its type, and writes them whole, committed in the host's
// way; its downloads are listed with the tools; it is closed with the host.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ShownType } from '@kuraa-writer/kernel';
import { standardTypes } from '@kuraa-writer/formats';
import { defineRunComponent, type FormatServiceContext, type RendererDownload } from '@kuraa-writer/run-kit';
import { startHost, type RunningHost } from '../src/index.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** A shown type for `.box` files, and a service for it that echoes, reads, writes and draws. */
const boxFile: ShownType = { shown: true, id: 'box', version: 1, label: 'Boxes', match: (p) => /[^/]\.box$/.test(p), mediaType: 'application/octet-stream' };
const opened: FormatServiceContext[] = [];
let closed = 0;
const fetchedDownload: RendererDownload = {
  id: 'boxmaker', label: 'Box maker', description: 'Makes boxes.', version: '1.0', downloadBytes: 1000,
  present: async () => null, fetch: async () => undefined, remove: async () => undefined,
};
const boxes = defineRunComponent({
  name: 'boxes',
  formats: [{
    type: 'box',
    label: 'Boxes',
    downloads: [fetchedDownload],
    open: (ctx) => {
      opened.push(ctx);
      return {
        routes: [
          { method: 'POST', path: 'echo', handle: (r) => ({ json: { body: r.body, person: r.person, q: r.query.get('q') } }) },
          { method: 'GET', path: 'read', handle: async (r) => ({ json: { text: Buffer.from(await ctx.read(r.query.get('path')!)).toString() } }) },
          { method: 'POST', path: 'write', handle: async (r) => {
            const b = r.body as { path: string; text: string };
            await ctx.write(b.path, new TextEncoder().encode(b.text), { message: `Edit ${b.path}`, by: r.person });
            return { json: { ok: true } };
          } },
          { method: 'GET', path: 'png', handle: () => ({ bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), type: 'image/png' }) },
          { method: 'GET', path: 'other', handle: () => ({ bytes: new Uint8Array([1, 2, 3]), type: 'text/html' }) },
          { method: 'GET', path: 'gone', handle: () => { throw Object.assign(new Error('That is not open here any more.'), { status: 410 }); } },
        ],
        close: () => void closed++,
      };
    },
  }],
});

describe('format services (0219)', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const post = (path: string, body: unknown, by?: { name: string; email: string }) => api(path, { method: 'POST', body: JSON.stringify({ body, by }) });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-formats-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'a.box'), 'first');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    opened.length = 0;
    closed = 0;
    running = await startHost({ dir, types: [...standardTypes, boxFile], run: { engines: [], components: [boxes] } });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('opens the service for the workspace when first asked, and answers its routes with JSON', async () => {
    expect(opened).toHaveLength(0);
    const r = await post('/api/formats/box/echo?q=1', { hello: 'there' }, { name: 'Alice', email: 'alice@example.org' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ body: { hello: 'there' }, person: { name: 'Alice', email: 'alice@example.org' }, q: '1' });
    await post('/api/formats/box/echo', null);
    expect(opened).toHaveLength(1);
    expect(opened[0]!.workspace).toBe(running.host.dir);
  });

  it('answers bytes: an image as itself, anything else only as a download', async () => {
    const png = await api('/api/formats/box/png');
    expect(png.headers.get('content-type')).toBe('image/png');
    expect([...new Uint8Array(await png.arrayBuffer())]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    const other = await api('/api/formats/box/other');
    expect(other.headers.get('content-type')).toBe('application/octet-stream');
    expect(other.headers.get('content-disposition')).toBe('attachment');
  });

  it('refuses a route it does not have, a type nothing serves, and passes on a status of its own', async () => {
    expect((await api('/api/formats/box/nothing')).status).toBe(404);
    expect((await api('/api/formats/pdf/read')).status).toBe(404);
    expect((await api('/api/formats/box/echo')).status).toBe(404);
    const gone = await api('/api/formats/box/gone');
    expect(gone.status).toBe(410);
    expect((await gone.json()).error).toBe('That is not open here any more.');
  });

  it('reads only files of its type, never through a link', async () => {
    const ok = await api('/api/formats/box/read?path=a.box');
    expect(await ok.json()).toEqual({ text: 'first' });
    expect((await api('/api/formats/box/read?path=notes.md')).status).toBe(500);
    symlinkSync(join(dir, 'a.box'), join(dir, 'link.box'));
    expect((await api('/api/formats/box/read?path=link.box')).status).toBeGreaterThanOrEqual(400);
    expect((await api('/api/formats/box/read?path=../outside.box')).status).toBeGreaterThanOrEqual(400);
  });

  it('writes a file of its type whole and commits it, credited to who asked', async () => {
    const r = await post('/api/formats/box/write', { path: 'a.box', text: 'second' }, { name: 'Alice', email: 'alice@example.org' });
    expect(r.status).toBe(200);
    expect(readFileSync(join(dir, 'a.box'), 'utf8')).toBe('second');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Edit a.box');
    expect(git(dir, 'log', '-1', '--format=%B')).toContain('Co-authored-by: Alice <alice@example.org>');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Never a file of another kind.
    expect((await post('/api/formats/box/write', { path: 'notes.md', text: 'x' })).status).toBe(500);
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe('# Notes\n');
  });

  it('lists what it downloads with the tools, and is closed with the host', async () => {
    const tools = (await (await api('/api/tools')).json()) as { tools: { id: string; always: boolean }[] };
    expect(tools.tools.find((t) => t.id === 'boxmaker')).toMatchObject({ always: true });
    await post('/api/formats/box/echo', null);
    await running.close();
    expect(closed).toBe(1);
  });
});
