// Which reference a PDF of the workspace is (0215: Quote): as linked in .kuraa/sources.json, else by its name where the
// workspace's bibliography has that key; a link set, written one to a line, and following the PDF as it moves.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bibliographyEntries, keyOfName, libraryFeature, readSources, writeSources, SOURCES } from '@kuraa-writer/library';
import { startHost, type RunningHost } from './kuraa-host.js';
import { standardManifests } from '@kuraa-writer/own-components';
import { ASKED_BY } from '@kuraa-writer/feature-kit';

const ANA = { name: 'Ana Lima', email: 'ana@example.org' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const BIB = [
  { id: 'smith2020', type: 'article-journal', title: 'Tidal Flats in Winter', author: [{ family: 'Smith', given: 'Ann' }], issued: { 'date-parts': [[2020]] } },
  { id: 'okafor2021', type: 'book', title: 'Borders', author: [{ family: 'Okafor' }], issued: { 'date-parts': [[2021]] } },
];

describe('the links, as written', () => {
  it('read and written one to a line, in order; a file that is not one read as none to change', () => {
    const text = writeSources({ 'b.pdf': { key: 'okafor2021' }, 'a.pdf': { id: 'http://zotero.org/users/1/items/AB' } })!;
    expect(text).toBe('{\n  "a.pdf": {"id":"http://zotero.org/users/1/items/AB"},\n  "b.pdf": {"key":"okafor2021"}\n}\n');
    expect(readSources(text)).toEqual({ 'a.pdf': { id: 'http://zotero.org/users/1/items/AB' }, 'b.pdf': { key: 'okafor2021' } });
    expect(readSources(null)).toEqual({});
    expect(readSources('{ oops')).toBeNull();
    expect(writeSources({})).toBeNull();
  });

  it('a name says a key; the bibliography’s entries as a picker lists them', () => {
    expect(keyOfName('sources/smith2020.pdf')).toBe('smith2020');
    expect(keyOfName('notes.md')).toBeNull();
    expect(bibliographyEntries(JSON.stringify(BIB))).toEqual([
      { key: 'smith2020', title: 'Tidal Flats in Winter', authors: ['Smith'], year: '2020' },
      { key: 'okafor2021', title: 'Borders', authors: ['Okafor'], year: '2021' },
    ]);
    expect(bibliographyEntries('not json')).toEqual([]);
  });
});

describe('the Library’s routes', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const route = (name: string, body?: object) =>
    fetch(`${running.url}/api/features/library/${name}`, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) } });
  const source = async (path: string) => (await (await route('source', { path })).json()) as { link: unknown; by: string | null };

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-library-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    mkdirSync(join(dir, 'sources'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/references.json'), JSON.stringify(BIB, null, 2));
    for (const f of ['sources/smith2020.pdf', 'sources/scan-0042.pdf']) writeFileSync(join(dir, f), '%PDF-1.4\n%%EOF\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ manifests: standardManifests, dir, features: [libraryFeature] });
  });
  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('a PDF named for a key is that reference; another is none until linked, then kept, committed, and followed as it moves', async () => {
    expect(await source('sources/smith2020.pdf')).toEqual({ link: { key: 'smith2020' }, by: 'named' });
    expect(await source('sources/scan-0042.pdf')).toEqual({ link: null, by: null });
    expect(((await (await route('entries')).json()) as { key: string }[]).map((e) => e.key)).toEqual(['smith2020', 'okafor2021']);

    expect((await route('link', { path: 'sources/scan-0042.pdf', key: 'okafor2021' })).status).toBe(200);
    expect(await source('sources/scan-0042.pdf')).toEqual({ link: { key: 'okafor2021' }, by: 'linked' });
    expect(readFileSync(join(dir, SOURCES), 'utf8')).toBe('{\n  "sources/scan-0042.pdf": {"key":"okafor2021"}\n}\n');
    expect(git(dir, 'status', '--porcelain', '--', SOURCES)).toBe('');

    // Renamed: its link with it.
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'sources/scan-0042.pdf', to: 'sources/okafor-borders.pdf' }) })).status).toBe(200);
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline && !readFileSync(join(dir, SOURCES), 'utf8').includes('okafor-borders')) await new Promise((r) => setTimeout(r, 50));
    expect(await source('sources/okafor-borders.pdf')).toEqual({ link: { key: 'okafor2021' }, by: 'linked' });

    // Taken away: the file with it, where it was the last.
    expect((await route('link', { path: 'sources/okafor-borders.pdf' })).status).toBe(200);
    expect(existsSync(join(dir, SOURCES))).toBe(false);
    // A file not here: refused.
    expect((await route('link', { path: 'sources/gone.pdf', key: 'smith2020' })).status).toBe(404);
  });
});
