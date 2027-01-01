// Documents in documents (docs/decisions/0147-documents-in-documents.md) on a
// host: a folder's own text, as every view and Compile are told it (the core's
// folderText); a folder given a text; the new document a split makes, after the
// one split, its commit saying so; the document after another, to merge.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileFeature } from '@kuraa-writer/compile';
import { subdocumentsFeature } from '@kuraa-writer/subdocuments';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** A document's text with the id the core gives it as it is made (0182, 1000 M6) taken out, once seen there. */
const idAside = (text: string): string => {
  expect(text).toMatch(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?$/m);
  return text.replace(/^kuraa-document-id: .*\n/m, '');
};

describe('Documents in documents', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  // Who asks a feature's typed route (0417 §8): in its header, the body as it is.
  const by = { [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) };
  const get = async (route: string) => {
    const r = await api(`/api/features/${route}`);
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const post = async (route: string, body: object) => {
    const r = await api(`/api/features/subdocuments/${route}`, { method: 'POST', headers: by, body: JSON.stringify(body) });
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-subdocuments-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'novel/one'), { recursive: true });
    mkdirSync(join(dir, 'novel/two'), { recursive: true });
    writeFileSync(join(dir, 'novel/one/index.md'), '---\ntitle: Part One\n---\n\nIt began at sea.\n');
    writeFileSync(join(dir, 'novel/one/arrival.md'), '---\ntitle: Arrival\n---\n\nWe came.\n');
    writeFileSync(join(dir, 'novel/one/boats.md'), '---\ntitle: Boats\n---\n\nThey lay on their sides.\n');
    writeFileSync(join(dir, 'novel/two/cliffs.md'), '---\ntitle: Cliffs\n---\n\nHigh.\n');
    writeFileSync(join(dir, 'novel/.kuraa-order'), 'one\ntwo\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [compileFeature, subdocumentsFeature] });
    // Off by default (0371): turned on for the workspace, as a person does in Settings › Components.
    expect((await get('subdocuments/texts')).status).not.toBe(200);
    expect((await api('/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on: true, by: ANA }) })).status).toBe(200);
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('names the folders with text of their own', async () => {
    expect((await get('subdocuments/texts')).body).toEqual({ folders: ['novel/one'] });
  });

  it('gives Compile a folder’s own text: the folder headed by its title, its text first under it', async () => {
    const r = await get('compile/contents?folder=novel');
    const rows = (r.body.items as { kind: string; path: string; title: string; depth: number }[]).map((c) => `${c.depth} ${c.kind} ${c.title}`);
    expect(rows).toEqual(['1 folder Part One', '2 document Part One', '2 document Arrival', '2 document Boats', '1 folder two', '2 document Cliffs']);
    // Off for the workspace: its index is a document like any other, the folder headed by its name.
    await api('/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on: false, by: ANA }) });
    const off = ((await get('compile/contents?folder=novel')).body.items as { kind: string; title: string }[]).map((c) => c.title);
    expect(off.slice(0, 2)).toEqual(['one', 'Arrival']);
  });

  it('gives a folder a text of its own, titled by its name, once', async () => {
    const r = await post('text', { folder: 'novel/two' });
    expect(r).toEqual({ status: 200, body: { path: 'novel/two/index.md' } });
    expect(idAside(read('novel/two/index.md'))).toMatch(/^---\ntitle: two\n---/);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Give novel/two a text of its own');
    expect((await post('text', { folder: 'novel/two' })).status).toBe(409);
    expect((await get('subdocuments/texts')).body).toEqual({ folders: ['novel/one', 'novel/two'] });
  });

  it('makes the new document a split makes, right after the one split, its commit saying so', async () => {
    const r = await post('split', { path: 'novel/one/arrival.md', title: 'At the harbour', text: '---\ntitle: At the harbour\n---\n\nThe tide was out.\n' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ path: 'novel/one/at-the-harbour.md', names: ['arrival.md', 'at-the-harbour.md', 'boats.md'] });
    expect(read('novel/one/at-the-harbour.md')).toContain('The tide was out.');
    expect(git(dir, 'log', '-1', '--format=%B')).toContain('Kuraa-Split: novel/one/arrival.md -> novel/one/at-the-harbour.md');
    expect((await post('split', { path: 'novel/one/missing.png', title: 'X', text: 'x' })).status).toBe(400);
    expect((await post('split', { path: 'novel/one/arrival.md', title: '  ', text: 'x' })).status).toBe(400);
    expect(existsSync(join(dir, 'novel/one/x.md'))).toBe(false);
  });

  it('says the document after another in its folder, in the tree’s order (not its folder’s text), to merge', async () => {
    const n = await get(`subdocuments/neighbours?path=${encodeURIComponent('novel/one/arrival.md')}`);
    expect(n.body).toEqual({ next: { path: 'novel/one/boats.md', title: 'Boats', documents: [{ path: 'novel/one/boats.md', title: 'Boats' }] }, names: ['arrival.md', 'boats.md'] });
    expect((await get(`subdocuments/neighbours?path=${encodeURIComponent('novel/one/boats.md')}`)).body.next).toBeNull();
    // A folder after it is no document to merge.
    expect((await get(`subdocuments/neighbours?path=${encodeURIComponent('novel/one/index.md')}`)).body.next).toBeNull();
  });

  it('copies the pictures a split’s new document uses beside it, those of a document merged beside the other, named from there (1112)', async () => {
    const file = async (path: string, text: string) => expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: text }) })).status).toBe(201);
    const picture = (path: string, bytes: string) => {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), bytes);
    };
    picture('novel/one/arrival.md.files/bay.csv', 'the bay');
    picture('novel/one/arrival.md.files/left.csv', 'not used in what goes');
    const text = '---\ntitle: Harbour\n---\n\n[The bay](arrival.md.files/bay.csv), and [boats](boats.md).\n';
    const made = await post('split', { path: 'novel/one/arrival.md', title: 'Harbour', text });
    expect(made.body.path).toBe('novel/one/harbour.md');
    expect(read('novel/one/harbour.md')).toContain('[The bay](harbour.md.files/bay.csv), and [boats](boats.md).');
    expect(read('novel/one/harbour.md.files/bay.csv')).toBe('the bay');
    expect(existsSync(join(dir, 'novel/one/harbour.md.files/left.csv'))).toBe(false);
    // The one split keeps its own.
    expect(read('novel/one/arrival.md.files/bay.csv')).toBe('the bay');

    // Merged into another, where its name is taken by other bytes: numbered; the same bytes there: used as they are.
    await file('novel/two/shore.md', '---\ntitle: Shore\n---\n\nHere.\n');
    picture('novel/two/shore.md.files/bay.csv', 'another bay');
    const bring = async () => (await post('bring', { path: 'novel/one/harbour.md', into: 'novel/two/shore.md' })).body.text;
    const brought = '[The bay](shore.md.files/bay-2.csv), and [boats](../one/boats.md).';
    expect(await bring()).toContain(brought);
    expect(await bring()).toContain(brought);
    expect(read('novel/two/shore.md.files/bay-2.csv')).toBe('the bay');
    expect(existsSync(join(dir, 'novel/two/shore.md.files/bay-3.csv'))).toBe(false);
    expect((await post('bring', { path: '../etc/passwd', into: 'novel/two/shore.md' })).status).toBe(400);
  });
});
