// A tablet's folder linked whole, or its whole library (docs/decisions/0465-a-tablets-folder-linked-whole.md): declared
// in the workspace's folder, what is in the tablet's folder brought in (notebooks as linked documents, a PDF as a
// document naming it), renamed, moved and taken away as the tablet has it, put back where changed here, a document
// unlinked left out, the folder unlinked leaving copies; and a round with nothing changed reading nothing. A tablet of
// the test's own, its library changed by the test, on a host with git.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { DEVICE_KINDS, type DeviceConnection, type LibraryEntry } from '@kuraa-writer/devices/contract';
import { devicesFeature } from '@kuraa-writer/devices';
import { standardManifests } from '@kuraa-writer/features';
import { startHost, type RunningHost } from '../src/index.js';
import { withCode } from './code-features.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const CODE = 'abcdefgh';
const TOKEN = 'folder-tablet-token';
const INK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><path d="M1 1L9 9" fill="none" stroke="#000000"/></svg>';
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** The tablet's library as it is now, what each document is, and how often it was read. */
let LIB: LibraryEntry[] = [];
let FORMATS: Record<string, 'pdf' | 'epub' | 'notebook'> = {};
const READS = { formats: 0, take: 0, pages: 0 };
const startingLibrary = (): LibraryEntry[] => [
  { id: 'notes', name: 'Notes', parent: '', folder: true, modified: null, version: 'f1' },
  { id: 'nb-a', name: 'Monday', parent: 'notes', folder: false, modified: null, version: 'a1' },
  { id: 'pdf-b', name: 'A paper', parent: 'notes', folder: false, modified: null, version: 'b1' },
  { id: 'trips', name: 'Trips', parent: 'notes', folder: true, modified: null, version: 't1' },
  { id: 'nb-c', name: 'Lisbon', parent: 'trips', folder: false, modified: null, version: 'c1' },
  { id: 'nb-out', name: 'Elsewhere', parent: '', folder: false, modified: null, version: 'o1' },
];
/** An item changed on the tablet, as the tablet changes one: a new version. */
const change = (id: string, to: Partial<LibraryEntry>) => {
  LIB = LIB.map((e) => (e.id === id ? { ...e, ...to, version: `${e.version}+` } : e));
};
const capture = (e: LibraryEntry) => ({ id: e.id, version: e.version ?? '', name: e.name, folder: [] as string[] });

function openTablet(credential: string): DeviceConnection {
  if (credential !== TOKEN) throw new Error('not paired');
  return {
    captures: {
      async list() { return []; },
      async find(id) {
        const e = LIB.find((x) => x.id === id && !x.folder);
        return e && FORMATS[id] === 'notebook' ? capture(e) : null;
      },
      async take(c, filesDir) {
        READS.take++;
        return { markdown: `# ${c.name}\n\n![Handwriting](<${filesDir}/page-1.svg>)\n`, files: [{ name: 'page-1.svg', bytes: new TextEncoder().encode(INK), type: 'image/svg+xml' }] };
      },
    },
    library: {
      async list() { return { own: null, entries: LIB.map((e) => ({ ...e })) }; },
      async open() { throw new Error('not opened in these tests'); },
      async formats(ids) {
        READS.formats += ids.length;
        return Object.fromEntries(ids.flatMap((id) => (FORMATS[id] && LIB.some((e) => e.id === id) ? [[id, FORMATS[id]!]] : [])));
      },
    },
    pages: {
      async read(id) {
        READS.pages++;
        const e = LIB.find((x) => x.id === id)!;
        return { name: e.name, format: 'notebook', version: e.version ?? '', dpi: 229, pages: [] };
      },
    },
    close() {},
  };
}

const tabletFeature = defineHost({
  id: 'folder-tablet',
  credentials: [{
    name: 'pairing',
    label: 'One-time code',
    reach: 'Pairing lets Kuraa change everything on the tablet.',
    async check({ secret }) {
      if (secret !== CODE) throw new Error('Tablet did not accept this code.');
      return { credential: TOKEN, account: { name: 'ana@example.org' } };
    },
  }],
  person: (ctx) => ({
    contributes: [contribute(DEVICE_KINDS, {
      id: 'tablet',
      label: 'Tablet',
      account: async () => (await ctx.credential('pairing'))?.account ?? null,
      open: async () => {
        const c = await ctx.credential('pairing');
        return c ? openTablet(c.secret) : null;
      },
      onAccount: (fn) => ctx.onCredentialsChange(fn),
    })],
  }),
});
const tabletManifest = { id: 'folder-tablet', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['folder-tablet'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'devices.kinds': '1.1' } };
const PAIRING = 'features.folder-tablet/pairing';

describe('a tablet’s folder linked whole (0465)', () => {
  let dir: string;
  let running: RunningHost;
  const by = { name: 'Ana Lima', email: 'ana@example.org' };
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  const feature = (route: string, body: object) =>
    api(`/api/features/devices/${route}`, { method: 'POST', body: JSON.stringify(body), headers: { [ASKED_BY]: encodeURIComponent(JSON.stringify(by)) } });
  const sync = () => api('/api/outside-links/sync', { method: 'POST', body: '{}' });
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');
  const files = () => git(dir, 'ls-files').split('\n').filter((f) => f && !f.startsWith('.kuraa/')).sort();
  const linkFolder = async (folder: string, path: string) => feature('folder-link', { device: 'tablet', folder, path });
  type Views = { links: { path: string; folder: string; name: string; state: string; documents: number; waiting: number; why: string[] }[] };
  const views = async () => ((await (await api('/api/features/devices/folder-links')).json()) as Views).links;

  beforeEach(async () => {
    LIB = startingLibrary();
    FORMATS = { 'nb-a': 'notebook', 'pdf-b': 'pdf', 'nb-c': 'notebook', 'nb-out': 'notebook' };
    Object.assign(READS, { formats: 0, take: 0, pages: 0 });
    dir = mkdtempSync(join(tmpdir(), 'kuraa-folder-links-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: A paper of the workspace\n---\n\nWords.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, managePerson: true, ...withCode([], { features: [devicesFeature, tabletFeature], manifests: [...standardManifests, tabletManifest] }), run: { engines: [] } });
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: PAIRING, secret: CODE }) })).status).toBe(200);
  });

  afterEach(async () => {
    await api(`/api/credentials?name=${encodeURIComponent(PAIRING)}`, { method: 'DELETE' }).catch(() => undefined);
    await running?.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('brings a folder in whole: notebooks linked, a PDF as a document naming it, its folders as folders; then reads nothing unchanged', async () => {
    const r = await linkFolder('notes', 'My Tablet');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ path: 'My Tablet' });
    const declared = JSON.parse(read('My Tablet/.kuraa-link')) as Record<string, unknown>;
    expect(declared).toMatchObject({ device: 'tablet', folder: 'notes', name: 'Notes', 'kuraa-linked-by': 'Ana Lima', left: [] });
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Link the folder Notes on Tablet to My Tablet/');

    expect((await sync()).status).toBe(200);
    expect(files()).toEqual([
      'My Tablet/.kuraa-link',
      'My Tablet/Trips/lisbon.md',
      'My Tablet/Trips/lisbon.md.files/page-1.svg',
      'My Tablet/a-paper.md',
      'My Tablet/monday.md',
      'My Tablet/monday.md.files/page-1.svg',
      'paper.md',
    ]);
    expect(read('My Tablet/monday.md').replace(/kuraa-linked-by-id: .*\n/, '')).toBe('---\ntitle: "Monday"\nkuraa-tablet-notebook: "nb-a"\nkuraa-tablet-folder: "notes"\nkuraa-linked-by: "Ana Lima"\n---\n\n# Monday\n\n![Handwriting](<monday.md.files/page-1.svg>)\n');
    expect(read('My Tablet/a-paper.md')).toContain('kuraa-tablet-document: "pdf-b"\nkuraa-tablet-folder: "notes"\n');
    expect(read('My Tablet/a-paper.md')).toContain('A PDF on your Tablet');
    // The notebook outside the folder is not brought in; nothing of the tablet but what is in its folder.
    expect(files().some((f) => f.includes('elsewhere'))).toBe(false);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('From Tablet: 3 documents of the folder Notes');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(await views()).toEqual([expect.objectContaining({ path: 'My Tablet', folder: 'notes', state: 'in-step', documents: 3, waiting: 0 })]);

    // The banners: a notebook linked with its folder, the PDF's document too.
    type Link = { link: { label: string; about: string; both: boolean; state: string } | null };
    const banner = async (p: string) => ((await (await api(`/api/outside-links?path=${encodeURIComponent(p)}`)).json()) as Link).link;
    expect(await banner('My Tablet/monday.md')).toMatchObject({ label: 'Linked to your Tablet', about: expect.stringContaining('linked with the folder Notes (My Tablet/)'), both: false });
    expect(await banner('My Tablet/a-paper.md')).toMatchObject({ label: 'Linked to your Tablet', about: expect.stringContaining('open it from Devices'), both: false, state: 'in-step' });

    // Nothing changed on the tablet: nothing committed, and nothing read of it but its list.
    await sync();
    const head = git(dir, 'rev-parse', 'HEAD');
    const before = { ...READS };
    await sync();
    await sync();
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(READS).toEqual(before);
  }, 60_000);

  it('follows the tablet: renamed, moved, a folder renamed, trashed, added; and puts back what is changed here', async () => {
    await linkFolder('notes', 'My Tablet');
    await sync();
    change('nb-a', { name: 'Monday notes' });
    change('pdf-b', { parent: 'trips' });
    change('trips', { name: 'Travels' });
    LIB = LIB.filter((e) => e.id !== 'nb-c');
    LIB.push({ id: 'nb-d', name: 'Tuesday', parent: 'notes', folder: false, modified: null, version: 'd1' });
    FORMATS['nb-d'] = 'notebook';
    await sync();
    // Gone from the tablet's list once: kept, in case that listing left it out; gone twice: taken away.
    expect(existsSync(join(dir, 'My Tablet/Trips/lisbon.md'))).toBe(true);
    await sync();
    expect(files().filter((f) => f.startsWith('My Tablet/'))).toEqual([
      'My Tablet/.kuraa-link',
      'My Tablet/Travels/a-paper.md',
      'My Tablet/monday-notes.md',
      'My Tablet/monday-notes.md.files/page-1.svg',
      'My Tablet/tuesday.md',
      'My Tablet/tuesday.md.files/page-1.svg',
    ]);
    expect(read('My Tablet/monday-notes.md')).toContain('title: "Monday notes"');
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // Deleted here, and renamed here: put back as the tablet has it, at the next round.
    expect((await api(`/api/files?path=${encodeURIComponent('My Tablet/tuesday.md')}`, { method: 'DELETE' })).status).toBe(200);
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'My Tablet/monday-notes.md', to: 'My Tablet/mine.md' }) })).status).toBe(200);
    // Made here: the workspace's own, left alone.
    writeFileSync(join(dir, 'My Tablet/my-own.md'), '---\ntitle: Mine\n---\n\nHere.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Mine');
    await sync();
    expect(existsSync(join(dir, 'My Tablet/tuesday.md'))).toBe(true);
    expect(existsSync(join(dir, 'My Tablet/monday-notes.md'))).toBe(true);
    expect(existsSync(join(dir, 'My Tablet/mine.md'))).toBe(false);
    expect(existsSync(join(dir, 'My Tablet/my-own.md'))).toBe(true);
  }, 60_000);

  it('leaves out a document unlinked, and leaves copies when the folder is unlinked', async () => {
    await linkFolder('notes', 'My Tablet');
    await sync();
    expect((await api('/api/outside-links/unlink', { method: 'POST', body: JSON.stringify({ path: 'My Tablet/monday.md', by }) })).status).toBe(200);
    expect(read('My Tablet/monday.md')).not.toMatch(/tablet-notebook|tablet-folder|linked-by/);
    expect((JSON.parse(read('My Tablet/.kuraa-link')) as { left: string[] }).left).toEqual(['nb-a']);
    await sync();
    // Not brought in again, nor taken away.
    expect(files().filter((f) => f.startsWith('My Tablet/') && f.endsWith('.md'))).toEqual(['My Tablet/Trips/lisbon.md', 'My Tablet/a-paper.md', 'My Tablet/monday.md']);

    expect((await feature('folder-unlink', { path: 'My Tablet' })).status).toBe(200);
    expect(existsSync(join(dir, 'My Tablet/.kuraa-link'))).toBe(false);
    expect(read('My Tablet/Trips/lisbon.md')).not.toMatch(/tablet-notebook|tablet-folder|linked-by/);
    expect(read('My Tablet/a-paper.md')).not.toMatch(/tablet-document|tablet-folder/);
    expect(await views()).toEqual([]);
    // The tablet changed: nothing here follows it now.
    change('nb-c', { name: 'Porto' });
    LIB = LIB.filter((e) => e.id !== 'pdf-b');
    await sync();
    await sync();
    expect(existsSync(join(dir, 'My Tablet/a-paper.md'))).toBe(true);
    expect(existsSync(join(dir, 'My Tablet/Trips/lisbon.md'))).toBe(true);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 60_000);

  it('links the whole library; refuses a link inside or around another, or at the top; leaves all as it is while its folder is gone', async () => {
    expect((await linkFolder('', '')).status).toBe(400);
    expect((await linkFolder('notes', 'Notes')).status).toBe(200);
    // The whole library holds the folder linked already; another folder of the workspace inside the first.
    const around = await linkFolder('', 'All');
    expect(around.status).toBe(422);
    expect(((await around.json()) as { error: { message: string } }).error.message).toMatch(/linked already/);
    expect((await linkFolder('trips', 'Notes/Trips')).status).toBe(422);
    await sync();
    const head = files();

    // Its folder gone from the tablet (into the trash): said, nothing here removed.
    LIB = LIB.filter((e) => e.id !== 'notes');
    await sync();
    expect(files()).toEqual(head);
    expect(await views()).toEqual([expect.objectContaining({ path: 'Notes', state: 'gone' })]);

    // Unlinked, and the whole library linked instead: everything, the notebook outside any folder too.
    LIB = startingLibrary();
    expect((await feature('folder-unlink', { path: 'Notes' })).status).toBe(200);
    expect((await linkFolder('', 'All of it')).status).toBe(200);
    await sync();
    // The copies the first link left are the workspace's own: all of it comes in, beside them.
    expect(files().filter((f) => f.startsWith('All of it/') && f.endsWith('.md'))).toEqual(['All of it/Notes/Trips/lisbon.md', 'All of it/Notes/a-paper.md', 'All of it/Notes/monday.md', 'All of it/elsewhere.md']);
  }, 60_000);
});
