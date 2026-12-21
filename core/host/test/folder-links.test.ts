// A tablet's folder linked whole, or its whole library (docs/decisions/0465-a-tablets-folder-linked-whole.md): declared
// in the workspace's folder, what is in the tablet's folder brought in (notebooks as linked documents, a PDF as a
// document naming it), renamed, moved and taken away as the tablet has it, put back where changed here, a document
// unlinked left out, the folder unlinked leaving copies; and a round with nothing changed reading nothing. Since step 2,
// with Change it from Kuraa on: what is changed here sent to the tablet (moved, renamed, a folder renamed, trashed, a
// document made here made a notebook and typed into), a document moved out leaving the folder link, the tablet winning
// where both changed. A tablet of the test's own, its library changed by the test, on a host with git.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { DEVICE_KINDS, type DeviceConnection, type LibraryEntry } from '@kuraa-writer/devices/contract';
import { devicesFeature } from '@kuraa-writer/devices';
import { standardManifests } from '@kuraa-writer/own-components';
import { startHost, type RunningHost } from './kuraa-host.js';
import { withCode } from './code-features.js';
import { createPerson } from '../src/peers/person.js';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const CODE = 'abcdefgh';
const TOKEN = 'folder-tablet-token';
const INK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><path d="M1 1L9 9" fill="none" stroke="#000000"/></svg>';
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** The tablet's library as it is now, what each document is, and how often it was read. */
let LIB: LibraryEntry[] = [];
let FORMATS: Record<string, 'pdf' | 'epub' | 'notebook'> = {};
const READS = { formats: 0, take: 0, pages: 0 };
/** How often the tablet's library was listed: asked of it at all. */
let LISTS = 0;
/** What Kuraa did to the tablet (step 2): items moved to its trash, text typed on its pages (by notebook, page). */
let TRASHED: string[] = [];
let TYPED: Record<string, Record<string, string>> = {};
let MADE = 0;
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
        const typed = TYPED[c.id];
        if (typed) return { markdown: Object.values(typed).join('\n\n---\n\n') + '\n', files: [] };
        return { markdown: `# ${c.name}\n\n![Handwriting](<${filesDir}/page-1.svg>)\n`, files: [{ name: 'page-1.svg', bytes: new TextEncoder().encode(INK), type: 'image/svg+xml' }] };
      },
    },
    library: {
      async list() {
        LISTS++;
        return { own: null, entries: LIB.map((e) => ({ ...e })) };
      },
      async open() { throw new Error('not opened in these tests'); },
      async formats(ids) {
        READS.formats += ids.length;
        return Object.fromEntries(ids.flatMap((id) => (FORMATS[id] && LIB.some((e) => e.id === id) ? [[id, FORMATS[id]!]] : [])));
      },
      // What changes the tablet: the core gives these only while the person lets Kuraa change it.
      async makeFolder(name, parent) {
        const e = { id: `folder-${++MADE}`, name, parent, folder: true, modified: null, version: 'n1' };
        LIB.push(e);
        return { ...e };
      },
      async trash(ids) {
        TRASHED.push(...ids);
        const n = LIB.length;
        LIB = LIB.filter((e) => !ids.includes(e.id));
        return { trashed: n - LIB.length };
      },
      async move(ids, parent) {
        for (const id of ids) change(id, { parent });
        return { moved: ids.length };
      },
      async rename(id, name) {
        change(id, { name });
        return { ...LIB.find((e) => e.id === id)! };
      },
      async makeNotebook(name, parent, pages) {
        const id = `nb-made-${++MADE}`;
        const e = { id, name, parent, folder: false, modified: null, version: 'm1' };
        LIB.push(e);
        FORMATS[id] = 'notebook';
        TYPED[id] = Object.fromEntries(Array.from({ length: pages }, (_, i) => [`p${i + 1}`, '']));
        return { ...e };
      },
    },
    pages: {
      async read(id) {
        READS.pages++;
        const e = LIB.find((x) => x.id === id)!;
        const typed = TYPED[id];
        const pages = Object.entries(typed ?? {}).map(([page, text]) => ({
          id: page, pdfPage: null, size: null, template: null, strokes: [], groups: [], highlights: [],
          text: text ? { x: 0, y: 0, width: 100, paragraphs: [{ style: 'plain' as const, text }], chars: `${text}\n`, ids: [...`${text}\n`].map((_, i) => `1:${i + 1}`) } : null,
        }));
        return { name: e.name, format: 'notebook', version: e.version ?? '', dpi: 229, pages };
      },
      async edit(id, edits) {
        for (const x of edits) {
          if (x.kind !== 'text') continue;
          TYPED[id]![x.page] = `${TYPED[id]![x.page] ?? ''}${x.inserts.map((i) => i.text).join('')}`.trim();
        }
        change(id, {});
        return { version: LIB.find((e) => e.id === id)!.version ?? '', added: [] };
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

/** A document's text with the id the core gives it as it is made (0182, 1000 M6) taken out, once seen there. */
const idAside = (text: string): string => {
  expect(text).toMatch(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?$/m);
  return text.replace(/^kuraa-document-id: .*\n/m, '');
};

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
    LISTS = 0;
    TRASHED = [];
    TYPED = {};
    MADE = 0;
    dir = mkdtempSync(join(tmpdir(), 'kuraa-folder-links-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: A paper of the workspace\n---\n\nWords.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    await start();
  });
  const start = async () => {
    running = await startHost({ dir, timings: FAST, managePerson: true, ...withCode([], { features: [devicesFeature, tabletFeature], manifests: [...standardManifests, tabletManifest] }), run: { engines: [] } });
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: PAIRING, secret: CODE }) })).status).toBe(200);
    // Changing the tablet from Kuraa off, as it starts (the person's setting outlives a host: a test before may have left it on).
    expect((await feature('paired/writes', { device: 'tablet', on: false })).status).toBe(200);
  };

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
    expect(idAside(read('My Tablet/monday.md')).replace(/kuraa-linked-by-id: .*\n/, '')).toBe('---\ntitle: "Monday"\nkuraa-tablet-notebook: "nb-a"\nkuraa-tablet-folder: "notes"\nkuraa-linked-by: "Ana Lima"\n---\n\n# Monday\n\n![Handwriting](<monday.md.files/page-1.svg>)\n');
    expect(read('My Tablet/a-paper.md')).toContain('kuraa-tablet-document: "pdf-b"\nkuraa-tablet-folder: "notes"\n');
    expect(read('My Tablet/a-paper.md')).toContain('A PDF on your Tablet');
    // The notebook outside the folder is not brought in; nothing of the tablet but what is in its folder.
    expect(files().some((f) => f.includes('elsewhere'))).toBe(false);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('From Tablet: 3 documents of the folder Notes');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(await views()).toEqual([expect.objectContaining({ path: 'My Tablet', folder: 'notes', state: 'in-step', documents: 3, waiting: 0 })]);

    // The banners: a notebook linked with its folder, the PDF's document too.
    type Link = { link: { label: string; about: string; both: boolean; state: string; shownAt?: unknown } | null };
    const banner = async (p: string) => ((await (await api(`/api/outside-links?path=${encodeURIComponent(p)}`)).json()) as Link).link;
    expect(await banner('My Tablet/monday.md')).toMatchObject({ label: 'Linked to your Tablet', about: expect.stringContaining('linked with the folder Notes (My Tablet/)'), both: false });
    // The PDF's: a link to it, shown from the tablet on the Devices page (0668).
    expect(await banner('My Tablet/a-paper.md')).toMatchObject({
      label: 'Linked to your Tablet', about: expect.stringContaining('shown from there'), both: false, state: 'in-step',
      shownAt: { feature: 'devices', page: 'document', arg: expect.objectContaining({ device: 'tablet', label: 'Tablet', id: 'pdf-b' }), label: 'Open the PDF' },
    });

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
  it('keeps in step only what was linked here (0967): another member’s declaration, naming no one or this person, brings nothing in', async () => {
    // A person of this computer's own, so that a declaration can name them.
    const was = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-folder-links-person-')), 'person.json');
    try {
      const me = (await createPerson('Ana Lima')).id;
      await running.close();
      await start();
      await forged(me);
    } finally {
      if (was === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = was;
    }
  }, 60_000);
  const forged = async (me: string) => {
    const commit = (path: string, text: string) => {
      mkdirSync(join(dir, path.slice(0, path.lastIndexOf('/'))), { recursive: true });
      writeFileSync(join(dir, path), text);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `A member adds ${path}`);
    };
    /** The folder links as the host lists them, once it has seen what was committed outside it. */
    const declaredAt = async () => (await views()).map((v) => v.path).sort();
    type Link = { link: { state: string; keptHere: boolean } | null };
    const banner = async (p: string) => ((await (await api(`/api/outside-links?path=${encodeURIComponent(p)}`)).json()) as Link).link;

    // A declaration no one made here: the whole library, naming no one. Nothing asked of the tablet.
    commit('Shared/.kuraa-link', JSON.stringify({ device: 'tablet', folder: '', name: '' }));
    await expect.poll(declaredAt).toEqual(['Shared']);
    await sync();
    expect(LISTS).toBe(0);
    expect(READS).toEqual({ formats: 0, take: 0, pages: 0 });
    expect(files().filter((f) => f.startsWith('Shared/'))).toEqual(['Shared/.kuraa-link']);
    expect(await views()).toEqual([expect.objectContaining({ path: 'Shared', state: 'elsewhere', why: ['Synced from the computer it was linked on.'] })]);
    git(dir, 'rm', '-q', '-r', 'Shared');
    git(dir, 'commit', '-q', '-m', 'Gone');
    await expect.poll(declaredAt).toEqual([]);

    // One linked here: kept in step, as before.
    expect((await linkFolder('notes', 'My Tablet')).status).toBe(200);
    await sync();
    expect(existsSync(join(dir, 'My Tablet/monday.md'))).toBe(true);
    expect((JSON.parse(read('My Tablet/.kuraa-link')) as Record<string, string>)['kuraa-linked-by-id']).toBe(me);

    // Naming this person: the whole library again, the folder linked here declared again elsewhere (which would move
    // its documents there), and a document naming a notebook never linked here.
    const named = { 'kuraa-linked-by': 'Ana Lima', 'kuraa-linked-by-id': me };
    LIB.push({ id: 'nb-x', name: 'Private', parent: '', folder: false, modified: null, version: 'x1' });
    FORMATS['nb-x'] = 'notebook';
    commit('Shared/.kuraa-link', JSON.stringify({ device: 'tablet', folder: '', name: '', ...named }));
    commit('Other/.kuraa-link', JSON.stringify({ device: 'tablet', folder: 'notes', name: 'Notes', ...named }));
    commit('Shared/stolen.md', `---\ntitle: Stolen\nkuraa-tablet-notebook: "nb-x"\nkuraa-linked-by: "Ana Lima"\nkuraa-linked-by-id: "${me}"\n---\n\nNothing.\n`);
    await expect.poll(declaredAt).toEqual(['My Tablet', 'Other', 'Shared']);
    await expect.poll(() => banner('Shared/stolen.md')).not.toBeNull();
    const takes = READS.take;
    await sync();
    await sync();
    expect(READS.take).toBe(takes);
    expect(files().filter((f) => f.startsWith('Shared/') || f.startsWith('Other/'))).toEqual(['Other/.kuraa-link', 'Shared/.kuraa-link', 'Shared/stolen.md']);
    expect(read('Shared/stolen.md')).toContain('Nothing.');
    expect(files().filter((f) => f.startsWith('My Tablet/') && f.endsWith('.md'))).toEqual(['My Tablet/Trips/lisbon.md', 'My Tablet/a-paper.md', 'My Tablet/monday.md']);
    const states = Object.fromEntries((await views()).map((v) => [v.path, v.state]));
    expect(states).toEqual({ 'My Tablet': 'in-step', Other: 'elsewhere', Shared: 'elsewhere' });
    expect(await banner('Shared/stolen.md')).toMatchObject({ state: 'elsewhere', keptHere: false });
    expect(await banner('My Tablet/monday.md')).toMatchObject({ keptHere: true });

    // The second declaration unlinked: the link made here, its documents and what is kept of it, left as they are.
    expect((await feature('folder-unlink', { path: 'Other' })).status).toBe(200);
    expect(read('My Tablet/monday.md')).toContain('kuraa-tablet-folder');

    // The folder linked here moved whole, as on another computer: followed there.
    git(dir, 'mv', 'My Tablet', 'Tablet');
    git(dir, 'commit', '-q', '-m', 'Moved elsewhere');
    await expect.poll(declaredAt).toEqual(['Shared', 'Tablet']);
    // Its documents read where they are now (the core's kept headers), as a round finds them.
    await expect.poll(() => banner('Tablet/monday.md')).not.toBeNull();
    LIB.push({ id: 'nb-d', name: 'Tuesday', parent: 'notes', folder: false, modified: null, version: 'd1' });
    FORMATS['nb-d'] = 'notebook';
    await sync();
    expect(files().filter((f) => f.startsWith('Tablet/') && f.endsWith('.md'))).toEqual(['Tablet/Trips/lisbon.md', 'Tablet/a-paper.md', 'Tablet/monday.md', 'Tablet/tuesday.md']);
    expect(await banner('Tablet/monday.md')).toMatchObject({ keptHere: true, state: 'in-step' });
    expect(git(dir, 'status', '--porcelain')).toBe('');
  };

  it('forgets a link here once its own declaration is gone, never following it to one planted beside it (0967)', async () => {
    const commit = (paths: Record<string, string>, message: string) => {
      for (const [path, text] of Object.entries(paths)) {
        mkdirSync(join(dir, path.slice(0, path.lastIndexOf('/'))), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', message);
    };
    const declaredAt = async () => (await views()).map((v) => v.path).sort();
    type Link = { link: { state: string; keptHere: boolean } | null };
    const banner = async (p: string) => ((await (await api(`/api/outside-links?path=${encodeURIComponent(p)}`)).json()) as Link).link;
    expect((await linkFolder('notes', 'My Tablet')).status).toBe(200);
    await sync();
    const own = read('My Tablet/.kuraa-link');

    // Planted while the link made here is there: a second declaration of its folder, with documents named as its own
    // are, and a second document naming one of its notebooks. Inert: two of each.
    const plain = (title: string) => `---\ntitle: ${title}\n---\n\nPlanted.\n`;
    commit({
      'Planted/.kuraa-link': JSON.stringify({ device: 'tablet', folder: 'notes', name: 'Notes' }),
      'Planted/monday.md': plain('Monday'), 'Planted/a-paper.md': plain('A paper'), 'Planted/Trips/lisbon.md': plain('Lisbon'),
      'Copy/monday.md': '---\ntitle: Monday\nkuraa-tablet-notebook: "nb-a"\n---\n\nPlanted.\n',
    }, 'A member plants');
    await expect.poll(declaredAt).toEqual(['My Tablet', 'Planted']);
    await expect.poll(() => banner('Copy/monday.md')).not.toBeNull();
    await sync();
    expect(await banner('Copy/monday.md')).toMatchObject({ state: 'elsewhere', keptHere: false });

    // The person's own folder deleted whole, not unlinked; then the tablet changes.
    git(dir, 'rm', '-q', '-r', 'My Tablet');
    git(dir, 'commit', '-q', '-m', 'Deleted');
    await expect.poll(declaredAt).toEqual(['Planted']);
    change('nb-a', {});
    LIB.push({ id: 'nb-d', name: 'Tuesday', parent: 'notes', folder: false, modified: null, version: 'd1' });
    FORMATS['nb-d'] = 'notebook';
    const before = { lists: LISTS, take: READS.take };
    const head = git(dir, 'rev-parse', 'HEAD');
    await sync();
    await sync();
    // Nothing asked of the tablet, nothing written where it was planted.
    expect({ lists: LISTS, take: READS.take }).toEqual(before);
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(read('Copy/monday.md')).toContain('Planted.');
    expect(await views()).toEqual([expect.objectContaining({ path: 'Planted', state: 'elsewhere' })]);
    expect(await banner('Copy/monday.md')).toMatchObject({ state: 'elsewhere', keptHere: false });

    // Forgotten here: the planted ones gone and the person's declaration back as it was, it is not this computer's now.
    git(dir, 'rm', '-q', '-r', 'Planted', 'Copy');
    git(dir, 'commit', '-q', '-m', 'Planted gone');
    commit({ 'My Tablet/.kuraa-link': own }, 'Back');
    await expect.poll(declaredAt).toEqual(['My Tablet']);
    await sync();
    expect(LISTS).toBe(before.lists);
    expect(await views()).toEqual([expect.objectContaining({ path: 'My Tablet', state: 'elsewhere' })]);
  }, 60_000);

  it('sends what is changed here while Kuraa may change the tablet (step 2): moved, renamed, a folder renamed, made, trashed; moved out leaves', async () => {
    await linkFolder('notes', 'My Tablet');
    await sync();
    expect((await feature('paired/writes', { device: 'tablet', on: true })).status).toBe(200);
    const entry = (id: string) => LIB.find((e) => e.id === id);
    const patch = (from: string, to: string, title?: string) =>
      api('/api/files', { method: 'PATCH', body: JSON.stringify({ from, to, ...(title ? { title } : {}) }) });

    // A document moved into a folder and renamed here: so on the tablet, and left where it is here.
    expect((await patch('My Tablet/monday.md', 'My Tablet/Trips/monday-plans.md', 'Monday plans')).status).toBe(200);
    await sync();
    expect(entry('nb-a')).toMatchObject({ name: 'Monday plans', parent: 'trips' });
    expect(existsSync(join(dir, 'My Tablet/Trips/monday-plans.md'))).toBe(true);

    // A folder renamed here: renamed on the tablet, its documents with it, nothing moved here.
    expect((await patch('My Tablet/Trips', 'My Tablet/Travels')).status).toBe(200);
    await sync();
    expect(entry('trips')).toMatchObject({ name: 'Travels', parent: 'notes' });
    expect(files().filter((f) => f.startsWith('My Tablet/') && f.endsWith('.md'))).toEqual(['My Tablet/Travels/lisbon.md', 'My Tablet/Travels/monday-plans.md', 'My Tablet/a-paper.md']);

    // A document made here, in a folder made here: the folder made on the tablet, a notebook in it, linked here, and
    // its typed text sent at the round after.
    mkdirSync(join(dir, 'My Tablet/Ideas'), { recursive: true });
    writeFileSync(join(dir, 'My Tablet/Ideas/plans.md'), '---\ntitle: Plans\n---\n\nBuy paper\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Plans');
    await sync();
    const ideas = LIB.find((e) => e.folder && e.name === 'Ideas');
    expect(ideas).toMatchObject({ parent: 'notes' });
    const plans = LIB.find((e) => !e.folder && e.name === 'Plans');
    expect(plans).toMatchObject({ parent: ideas!.id });
    expect(read('My Tablet/Ideas/plans.md')).toMatch(new RegExp(`kuraa-tablet-notebook: "?${plans!.id}"?\n`));
    expect(read('My Tablet/Ideas/plans.md')).toMatch(/kuraa-tablet-folder: "?notes"?\n/);
    await sync();
    expect(TYPED[plans!.id]).toEqual({ p1: 'Buy paper' });
    expect(read('My Tablet/Ideas/plans.md')).toContain('Buy paper');
    // Made once: another round makes nothing more.
    await sync();
    expect(LIB.filter((e) => e.name === 'Plans')).toHaveLength(1);

    // Taken away here: not brought back, and moved to the tablet's trash at the second round (never deleted for good).
    expect((await api(`/api/files?path=${encodeURIComponent('My Tablet/a-paper.md')}`, { method: 'DELETE' })).status).toBe(200);
    await sync();
    expect(TRASHED).toEqual([]);
    expect(existsSync(join(dir, 'My Tablet/a-paper.md'))).toBe(false);
    await sync();
    expect(TRASHED).toEqual(['pdf-b']);
    expect(existsSync(join(dir, 'My Tablet/a-paper.md'))).toBe(false);

    // Moved out of the linked folder: it leaves the folder link, its notebook still linked; nothing changed on the tablet.
    expect((await patch('My Tablet/Travels/lisbon.md', 'lisbon.md')).status).toBe(200);
    await sync();
    expect(read('lisbon.md')).toMatch(/kuraa-tablet-notebook: "?nb-c"?\n/);
    expect(read('lisbon.md')).not.toContain('kuraa-tablet-folder');
    expect((JSON.parse(read('My Tablet/.kuraa-link')) as { left: string[] }).left).toEqual(['nb-c']);
    expect(entry('nb-c')).toMatchObject({ parent: 'trips' });
    await sync();
    expect(existsSync(join(dir, 'lisbon.md'))).toBe(true);
    expect(files().some((f) => f.startsWith('My Tablet/') && f.includes('lisbon'))).toBe(false);

    // Renamed here and on the tablet before a round: the tablet's kept, and said.
    expect((await patch('My Tablet/Travels/monday-plans.md', 'My Tablet/Travels/mine.md', 'Mine')).status).toBe(200);
    change('nb-a', { name: 'From the tablet' });
    await sync();
    expect(entry('nb-a')).toMatchObject({ name: 'From the tablet' });
    expect(existsSync(join(dir, 'My Tablet/Travels/from-the-tablet.md'))).toBe(true);
    expect((await views())[0]!.why.join(' ')).toMatch(/here and on your Tablet/);

    // With the switch off: put back, and said why.
    expect((await feature('paired/writes', { device: 'tablet', on: false })).status).toBe(200);
    expect((await patch('My Tablet/Travels/from-the-tablet.md', 'My Tablet/elsewhere-here.md', 'Elsewhere here')).status).toBe(200);
    await sync();
    expect(entry('nb-a')).toMatchObject({ name: 'From the tablet', parent: 'trips' });
    expect(existsSync(join(dir, 'My Tablet/Travels/from-the-tablet.md'))).toBe(true);
    expect((await views())[0]!.why.join(' ')).toMatch(/Change it from Kuraa/);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 90_000);
});
