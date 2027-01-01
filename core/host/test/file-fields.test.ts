// A file's fields wherever it keeps them (0766): beside it in its own files' folder (a PDF's, a text file's), in it (an
// Office file's custom properties), or in its header (a document's: its format's form, not these routes).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchFeature } from '@kuraa-writer/search';
import { setsFeature } from '@kuraa-writer/sets';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const DOCX = zipSync({
  '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
  '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'),
  'word/document.xml': strToU8('<w:document/>'),
});

describe('a file’s fields (0766)', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const read = async (path: string) => {
    const r = await api(`/api/fields?path=${encodeURIComponent(path)}`);
    return { status: r.status, body: r.status === 200 ? await r.json() : null };
  };
  const write = (path: string, text: string | null) => api('/api/fields', { method: 'POST', body: JSON.stringify({ path, text, by: ANA }) });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-fields-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'smith.pdf'), Buffer.concat([Buffer.from('%PDF-1.4\n%'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3]), Buffer.from('\n%%EOF\n')]));
    writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\n---\n\nHello.\n');
    writeFileSync(join(dir, 'report.docx'), DOCX);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, manifests: standardManifests });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives a PDF an id as a document is given one, its fields and their comments as they were, and a copy of it none (1156)', async () => {
    await write('smith.pdf', '# Read for chapter 2\nstatus: Read\n');
    const set = (path: string) => api('/api/documents/header', { method: 'POST', body: JSON.stringify({ path, fields: { 'kuraa-document-id': 'k7f3q2' }, by: ANA }) });
    expect((await set('smith.pdf')).status).toBe(200);
    expect(readFileSync(join(dir, 'smith.pdf.files/fields.yml'), 'utf8')).toBe('# Read for chapter 2\nstatus: Read\nkuraa-document-id: k7f3q2\n');
    writeFileSync(join(dir, 'jones.pdf'), '%PDF-1.4\n');
    expect((await set('jones.pdf')).status).toBe(200);
    expect(readFileSync(join(dir, 'jones.pdf.files/fields.yml'), 'utf8')).toBe('kuraa-document-id: k7f3q2\n');
    // An Office file's own properties are not looked through for ids: refused, and the link made by its path.
    expect((await set('report.docx')).status).toBe(400);
    const r = await api('/api/files/copy', { method: 'POST', body: JSON.stringify({ paths: ['smith.pdf'], folder: '', by: ANA }) });
    expect(r.status).toBe(201);
    expect((await read('smith-2.pdf')).body.fields).toEqual({ status: 'Read' });
  });

  it('keeps a PDF’s beside it, as typed, committed and credited; none takes the file away', async () => {
    expect(await read('smith.pdf')).toEqual({ status: 200, body: { place: 'beside', where: 'in smith.pdf.files/fields.yml', fields: {}, text: null } });
    const yaml = '# Read for chapter 2\nstatus: Read\nauthor:\n  - Smith\n  - Jones\n';
    expect((await write('smith.pdf', yaml)).status).toBe(200);
    expect(readFileSync(join(dir, 'smith.pdf.files/fields.yml'), 'utf8')).toBe(yaml);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Change the fields of smith\.pdf[\s\S]*Co-authored-by: Ana Lima/);
    expect((await read('smith.pdf')).body).toEqual({ place: 'beside', where: 'in smith.pdf.files/fields.yml', fields: { status: 'Read', author: ['Smith', 'Jones'] }, text: yaml });
    // The same again: nothing changed, no commit.
    const head = git(dir, 'rev-parse', 'HEAD');
    expect(await (await write('smith.pdf', yaml)).json()).toEqual({ path: 'smith.pdf', changed: false });
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    // They move with it, as its own files do.
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'smith.pdf', to: 'sources/smith.pdf' }) })).status).toBe(200);
    expect((await read('sources/smith.pdf')).body.fields).toEqual({ status: 'Read', author: ['Smith', 'Jones'] });
    // None: taken away.
    expect((await write('sources/smith.pdf', '')).status).toBe(200);
    expect(existsSync(join(dir, 'sources/smith.pdf.files/fields.yml'))).toBe(false);
    expect((await read('sources/smith.pdf')).body.fields).toEqual({});
  });

  it('lists a PDF by the title its fields give it, as they are now (1112)', async () => {
    const listed = async () => ((await (await api('/api/tree')).json()) as { files: { path: string; title?: string; called?: string }[] }).files.find((f) => f.path === 'smith.pdf')!;
    expect(await listed()).not.toHaveProperty('called');
    expect((await write('smith.pdf', 'title: " Tides and their keepers "\n')).status).toBe(200);
    // Not its `title`, which is a document's own, written in it.
    expect(await listed()).toMatchObject({ called: 'Tides and their keepers' });
    expect(await listed()).not.toHaveProperty('title');
    expect((await write('smith.pdf', 'title: Smith, on tides\n')).status).toBe(200);
    expect(await listed()).toMatchObject({ called: 'Smith, on tides' });
    expect((await write('smith.pdf', 'title:\n  - a list\n')).status).toBe(200);
    expect(await listed()).not.toHaveProperty('called');
    expect((await write('smith.pdf', '')).status).toBe(200);
    expect(await listed()).not.toHaveProperty('called');
  });

  it('refuses what is not fields, a document’s header, and a file not there', async () => {
    expect((await write('smith.pdf', '- a\n- b\n')).status).toBe(400);
    expect((await write('smith.pdf', 'a: [\n')).status).toBe(400);
    expect((await write('notes.md', 'status: Draft\n')).status).toBe(400);
    expect((await read('notes.md')).body).toEqual({ place: 'header', where: null, fields: { title: 'Notes' }, text: null });
    expect((await read('gone.pdf')).status).toBe(404);
    expect((await write('gone.pdf', 'a: b\n')).status).toBe(404);
  });

  it('keeps an Office file’s in it, as its custom properties, refusing a list', async () => {
    expect((await read('report.docx')).body).toEqual({ place: 'properties', where: 'in the file, as its properties', fields: {}, text: null });
    expect((await write('report.docx', 'status: Draft\npages: 3\n')).status).toBe(200);
    expect(strFromU8(unzipSync(new Uint8Array(readFileSync(join(dir, 'report.docx'))))['docProps/custom.xml']!)).toContain('name="status"><vt:lpwstr>Draft</vt:lpwstr></property><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="3" name="pages"><vt:i4>3</vt:i4>');
    expect(existsSync(join(dir, 'report.docx.files'))).toBe(false);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Change the fields of report.docx');
    expect((await read('report.docx')).body).toEqual({ place: 'properties', where: 'in the file, as its properties', fields: { status: 'Draft', pages: 3 }, text: 'status: Draft\npages: 3\n' });
    const r = await write('report.docx', 'authors:\n  - Ada\n  - Grace\n');
    expect(r.status).toBe(400);
    expect(JSON.stringify(await r.json())).toContain('“authors” has more than one value');
  });

  it('has them in a set and Search, as they are now (1115)', async () => {
    await running.close();
    writeFileSync(join(dir, '.kuraa-set.yml'), 'properties:\n  - key: status\n    type: select\n    default: New\n');
    running = await startHost({ dir, manifests: standardManifests, features: [searchFeature, setsFeature] });
    const json = async (path: string) => (await (await api(path)).json()) as never;
    const inSet = async () => ((await json('/api/features/sets/set?folder=')) as { files?: Record<string, unknown> }).files;
    const found = async (q: string) => {
      for (let i = 0; i < 400; i++) {
        const r = (await json(`/api/features/search/search?q=${encodeURIComponent(q)}`)) as { reading?: number; files: { path: string }[] };
        if (!r.reading) return r.files.map((f) => f.path).sort();
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error('still reading');
    };
    expect(await inSet()).toBeUndefined();
    // None of the set's default, which is a document's.
    expect(await found('status:New')).toEqual(['notes.md']);

    expect((await write('smith.pdf', 'status: Read\nkeywords: [tides, kelp]\ntitle: On tides\n')).status).toBe(200);
    expect((await write('report.docx', 'status: Read\n')).status).toBe(200);
    expect(await inSet()).toEqual({ 'smith.pdf': { status: 'Read', keywords: ['tides', 'kelp'], title: 'On tides' }, 'report.docx': { status: 'Read' } });
    await vi.waitFor(async () => expect(await found('status:Read')).toEqual(['report.docx', 'smith.pdf']), { timeout: 10_000, interval: 100 });
    expect(await found('tag:kelp')).toEqual(['smith.pdf']);

    expect((await write('smith.pdf', 'status: Cited\n')).status).toBe(200);
    expect(await inSet()).toMatchObject({ 'smith.pdf': { status: 'Cited' } });
    await vi.waitFor(async () => expect(await found('status:Read')).toEqual(['report.docx']), { timeout: 10_000, interval: 100 });
    expect(await found('status:Cited')).toEqual(['smith.pdf']);
  });
});
