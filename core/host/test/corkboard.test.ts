// The corkboard and the outline (docs/decisions/0096-corkboard-and-outline.md)
// on a host: what a folder's cards show (documents' details, words and targets;
// folders' documents and words, all through them), and a document's header
// fields set through the core, committed, credited to whoever asked.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { corkboardFeature } from '@kuraa-writer/corkboard';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('the corkboard', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-corkboard-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'novel/coast'), { recursive: true });
    writeFileSync(join(dir, 'novel/a.md'), '---\ntitle: Arrival\nsynopsis: They come.\nlabel: Chapter\nstatus: First draft\ntarget-words: 2000\n---\n\nWe came by sea.\n');
    writeFileSync(join(dir, 'novel/coast/cliffs.md'), 'High ones here.\n');
    writeFileSync(join(dir, 'novel/coast/beach.md'), 'Sand.\n');
    writeFileSync(join(dir, 'novel/map.png'), 'not a picture');
    // Files kept beside documents (their own files, 0109): no cards of their own, and not counted in a folder's (0136).
    mkdirSync(join(dir, 'novel/a.md.files'), { recursive: true });
    writeFileSync(join(dir, 'novel/a.md.files/aside.md'), 'Kept with Arrival, not a chapter.\n');
    mkdirSync(join(dir, 'novel/coast/cliffs.md.files'), { recursive: true });
    writeFileSync(join(dir, 'novel/coast/cliffs.md.files/aside.md'), 'Kept with Cliffs.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [corkboardFeature] });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives a file that is no document the details it was given (0766, 1115)', async () => {
    const card = async () => ((await (await api('/api/features/corkboard/cards?folder=novel')).json()) as { documents: Record<string, unknown> }).documents['novel/map.png'];
    expect(await card()).toBeUndefined();
    expect((await api('/api/fields', { method: 'POST', body: JSON.stringify({ path: 'novel/map.png', text: 'status: Checked\nlabel: Place\n', by: ANA }) })).status).toBe(200);
    expect(await card()).toEqual({ synopsis: null, label: 'Place', status: 'Checked', keywords: [], words: 0, target: null, fields: {} });
  });

  it('gives a folder’s cards: documents with their details, words and targets; folders with theirs, all through them', async () => {
    const r = await api(`/api/features/corkboard/cards?folder=${encodeURIComponent('novel')}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      documents: { 'novel/a.md': { synopsis: 'They come.', label: 'Chapter', status: 'First draft', keywords: [], words: 4, target: 2000, fields: {} } },
      folders: { 'novel/coast': { documents: 2, words: 4 } },
    });
    // The fields of its header asked for (1118: the outline's columns), those it has.
    writeFileSync(join(dir, 'novel/b.md'), '---\nkeywords: [sea, night]\nseen: 2026-12-30\ndrafted: true\n---\n\nBoats.\n');
    const own = (await (await api('/api/features/corkboard/cards?folder=novel&fields=seen,drafted,pov')).json()) as { documents: { [path: string]: object } };
    expect(own.documents['novel/b.md']).toEqual({ synopsis: null, label: null, status: null, keywords: ['sea', 'night'], words: 1, target: null, fields: { seen: expect.stringMatching(/^2026-12-30/) as string, drafted: true } });
  });

  it('gives the cards of files and folders chosen together, wherever they are: a folder’s whole, nothing in it again (1117)', async () => {
    const chosen = async (paths: unknown, fields?: string[]) => {
      const r = await api('/api/features/corkboard/chosen-cards', { method: 'POST', body: JSON.stringify({ paths, fields }) });
      return r.status === 200 ? r.json() : r.status;
    };
    const arrival = { synopsis: 'They come.', label: 'Chapter', status: 'First draft', keywords: [], words: 4, target: 2000, fields: {} };
    expect(await chosen(['novel/a.md', 'novel/coast/beach.md', 'novel/gone.md'])).toEqual({
      documents: { 'novel/a.md': arrival, 'novel/coast/beach.md': { synopsis: null, label: null, status: null, keywords: [], words: 1, target: null, fields: {} } },
      folders: {},
    });
    expect(await chosen(['novel/coast/', 'novel/coast/beach.md', 'novel/a.md'])).toEqual({ documents: { 'novel/a.md': arrival }, folders: { 'novel/coast': { documents: 2, words: 4 } } });
    expect(await chosen(['novel/a.md'], ['title', 'pov'])).toEqual({ documents: { 'novel/a.md': { ...arrival, fields: { title: 'Arrival' } } }, folders: {} });
    expect(await chosen('novel/a.md')).toBe(400);
  });

  it('sets a document’s header fields, committed and credited, and a picture’s beside it (1156); refuses what is not there', async () => {
    const set = (path: string, fields: object) => api('/api/documents/header', { method: 'POST', body: JSON.stringify({ path, fields, by: ANA }) });
    expect((await set('novel/a.md', { synopsis: 'They come by night.', status: 'Done' })).status).toBe(200);
    expect(readFileSync(join(dir, 'novel/a.md'), 'utf8')).toBe('---\ntitle: Arrival\nsynopsis: They come by night.\nlabel: Chapter\nstatus: Done\ntarget-words: 2000\n---\n\nWe came by sea.\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Change synopsis, status of novel\/a\.md[\s\S]*Co-authored-by: Ana Lima/);
    // A header made for a document with none.
    expect((await set('novel/coast/beach.md', { synopsis: 'Sandy.' })).status).toBe(200);
    expect(readFileSync(join(dir, 'novel/coast/beach.md'), 'utf8')).toBe('---\nsynopsis: Sandy.\n---\n\nSand.\n');
    expect((await set('novel/map.png', { synopsis: 'The coast.' })).status).toBe(200);
    expect(readFileSync(join(dir, 'novel/map.png.files/fields.yml'), 'utf8')).toBe('synopsis: The coast.\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Change the fields of novel\/map\.png[\s\S]*Co-authored-by: Ana Lima/);
    expect((await set('novel/gone.png', { synopsis: 'x' })).status).toBe(404);
    expect((await set('novel/gone.md', { synopsis: 'x' })).status).toBe(404);
    expect((await set('novel/a.md', {})).status).toBe(400);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('header changes asked for while others wait their turn are one commit, credited to each who asked (0540)', async () => {
    const host = running.host;
    const before = Number(git(dir, 'rev-list', '--count', 'HEAD'));
    // The host busy meanwhile: three asked for, as boxes ticked one after another, by two people.
    let free!: () => void;
    let started!: () => void;
    const holding = new Promise<void>((resolve) => (started = resolve));
    const busy = host.serial(() => new Promise<void>((resolve) => {
      free = resolve;
      started();
    }));
    await holding;
    const BEN = { name: 'Ben Ode', email: 'ben@example.org', color: '#33d' };
    const asked = [
      host.setHeaderCommitted('novel/a.md', { status: 'Done' }, ANA),
      host.setHeaderCommitted('novel/coast/beach.md', { synopsis: 'Sandy.' }, BEN),
      host.setHeaderCommitted('novel/coast/cliffs.md', { status: 'Done' }, ANA),
    ];
    free();
    await busy;
    const commits = await Promise.all(asked);
    expect(new Set(commits).size).toBe(1);
    expect(commits[0]).toBe(git(dir, 'rev-parse', 'HEAD'));
    expect(Number(git(dir, 'rev-list', '--count', 'HEAD'))).toBe(before + 1);
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['novel/a.md', 'novel/coast/beach.md', 'novel/coast/cliffs.md']);
    const message = git(dir, 'log', '-1', '--format=%B');
    expect(message).toMatch(/^Change status, synopsis of 3 documents/);
    expect(message.match(/Co-authored-by: /g)).toHaveLength(2);
    expect(message).toMatch(/Co-authored-by: Ana Lima[\s\S]*Co-authored-by: Ben Ode/);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // One asked for after that commit: a commit of its own, as ever.
    const next = await host.setHeaderCommitted('novel/a.md', { status: 'Revised' }, BEN);
    expect(next).toBe(git(dir, 'rev-parse', 'HEAD'));
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Change status of novel/a.md');
  });
});
