// Shown types' services (0219): a format's service (its host half's member, 0428 §6) answers routes of its own under
// /api/formats/<type>/, JSON or bytes, reads only files of its type, and writes them whole, committed in the host's
// way; its downloads are listed with the tools; it is closed with the host.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ShownType } from '@kuraa-writer/kernel';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import type { FormatDownload, FormatService, FormatServiceContext } from '@kuraa-writer/format-kit/host';
import { startHost, type RunningHost } from './kuraa-host.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** A shown type for `.box` files, and a service for it that echoes, reads, writes and draws. */
const boxFile: ShownType = { shown: true, id: 'box', version: 1, label: 'Boxes', match: (p) => /[^/]\.box$/.test(p), mediaType: 'application/octet-stream' };
const opened: FormatServiceContext[] = [];
let closed = 0;
/** What the service was told is about to be used by another program (1152), and why it could not write it. */
const handed: [string, boolean][] = [];
let cannotWrite: string | null = null;
const fetchedDownload: FormatDownload = {
  id: 'boxmaker', label: 'Box maker', description: 'Makes boxes.', version: '1.0', downloadBytes: 1000,
  present: async () => null, fetch: async () => undefined, remove: async () => undefined,
};
const boxes: FormatService = {
  label: 'Boxes',
  downloads: [fetchedDownload],
  open: (ctx) => {
    opened.push(ctx);
    return {
      routes: [
        { method: 'POST', path: 'echo', handle: (r) => ({ json: { body: r.body, person: r.person, q: r.query.get('q') } }) },
        { method: 'GET', path: 'read', handle: async (r) => ({ json: { text: Buffer.from(await ctx.read(r.query.get('path')!)).toString() } }) },
        { method: 'GET', path: 'read-at', handle: async (r) => ({ json: { text: Buffer.from(await ctx.readAt({ commit: r.query.get('commit')!, path: r.query.get('path')! })).toString() } }) },
        { method: 'POST', path: 'write', handle: async (r) => {
          const b = r.body as { path: string; text: string };
          await ctx.write(b.path, new TextEncoder().encode(b.text), { message: `Edit ${b.path}`, by: r.person });
          return { json: { ok: true } };
        } },
        { method: 'GET', path: 'png', handle: () => ({ bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), type: 'image/png' }) },
        { method: 'GET', path: 'other', handle: () => ({ bytes: new Uint8Array([1, 2, 3]), type: 'text/html' }) },
        { method: 'GET', path: 'gone', handle: () => { throw Object.assign(new Error('That is not open here any more.'), { status: 410 }); } },
      ],
      handOver: async (path, o) => {
        handed.push([path, o.close]);
        if (cannotWrite) throw new Error(cannotWrite);
      },
      close: () => void closed++,
    };
  },
};

/** The manifest of the component bringing the boxes' format: what its service may do is what it says (1000 K4). */
const boxesManifest = (may: string[]) => ({ id: 'boxes', host: './host.js', brings: { formats: ['box'] }, requires: { 'kuraa.format': '4.0' }, may });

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
    handed.length = 0;
    cannotWrite = null;
    running = await startHost({ dir, types: [...standardTypes, boxFile], formatServices: [['box', boxes]], manifests: [boxesManifest(['workspace.edit', 'network'])] });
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

  it('hands a file over to another program (1152): written first, let go of where it may be changed there, refused where it could not be written', async () => {
    // Nothing is opened to be handed over.
    await running.host.writeOpen('a.box', { close: true });
    expect(opened).toHaveLength(0);
    await post('/api/formats/box/echo', null);
    await running.host.writeOpen('a.box', { close: true });
    await running.host.writeOpen('');
    expect(handed).toEqual([['a.box', true], ['', false]]);
    cannotWrite = 'the disk is full';
    await expect(running.host.writeOpen('a.box', { close: true })).rejects.toThrow('the disk is full');
    await running.host.writeOpen('a.box');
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

  it('reads a past version, and a file shown as it is made what it was in one (1160)', async () => {
    const first = git(dir, 'rev-parse', 'HEAD');
    await post('/api/formats/box/write', { path: 'a.box', text: 'second' });
    const at = (commit: string, path: string) => api(`/api/formats/box/read-at?commit=${commit}&path=${path}`);
    expect(await (await at(first, 'a.box')).json()).toEqual({ text: 'first' });
    // Only of its type, where it was there.
    expect((await at(first, 'notes.md')).status).toBe(500);
    expect((await at(first, 'b.box')).status).toBe(500);
    expect((await at('HEAD', 'a.box')).status).toBe(500);
    handed.length = 0;
    const restore = (commit: string, body: object) => api(`/api/history/${commit}/restore`, { method: 'POST', body: JSON.stringify(body) });
    const r = await restore(first, { path: 'a.box', was: 'a.box', by: { name: 'Alice', email: 'alice@example.org' } });
    expect(r.status).toBe(200);
    // What is open of it let go of first, so that it is not written over what was restored.
    expect(handed).toEqual([['a.box', true]]);
    expect(readFileSync(join(dir, 'a.box'), 'utf8')).toBe('first');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Restore an earlier version of a.box');
    expect(git(dir, 'log', '-1', '--format=%B')).toContain('Co-authored-by: Alice <alice@example.org>');
    // A document's text is its room's; a version it was not in has nothing to give.
    expect((await restore(first, { path: 'notes.md', was: 'notes.md' })).status).toBe(409);
    expect((await restore(first, { path: 'a.box', was: 'b.box' })).status).toBe(404);
    // Where what was typed in it could not be written, nothing is restored over it.
    cannotWrite = 'the disk is full';
    expect((await restore(first, { path: 'a.box', was: 'a.box' })).ok).toBe(false);
  });

  it('does only what its component’s manifest says it may: writes with workspace.edit, downloads with network (1000 K4)', async () => {
    await running.close();
    const logged: string[] = [];
    running = await startHost({ dir, types: [...standardTypes, boxFile], formatServices: [['box', boxes]], manifests: [boxesManifest([])], log: (m) => void logged.push(m) });
    // Its write refused, saying so, nothing written; and it is told it may not, before it tries.
    const r = await post('/api/formats/box/write', { path: 'a.box', text: 'second' }, { name: 'Alice', email: 'alice@example.org' });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toMatch(/^Boxes writes a\.box without its manifest saying it may \("may": \["workspace\.edit"\]\)\.$/);
    expect(readFileSync(join(dir, 'a.box'), 'utf8')).toBe('first');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(await opened.at(-1)!.canWrite('a.box')).toBe(false);
    // Reading is no one's to grant: as before.
    expect(await (await api('/api/formats/box/read?path=a.box')).json()).toEqual({ text: 'first' });
    // Its downloads not listed, as it may not reach the network; said once.
    const tools = (await (await api('/api/tools')).json()) as { tools: { id: string }[] };
    expect(tools.tools.find((t) => t.id === 'boxmaker')).toBeUndefined();
    await api('/api/tools');
    expect(logged.filter((m) => m.includes('"may": ["network"]'))).toHaveLength(1);
  });

  it('lists what it downloads with the tools, and is closed with the host', async () => {
    const tools = (await (await api('/api/tools')).json()) as { tools: { id: string; always: boolean }[] };
    expect(tools.tools.find((t) => t.id === 'boxmaker')).toMatchObject({ always: true });
    await post('/api/formats/box/echo', null);
    await running.close();
    expect(closed).toBe(1);
  });
});
