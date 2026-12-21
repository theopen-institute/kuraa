// Reference libraries on a host (docs/decisions/0177-reference-libraries.md):
// a person's key kept on this computer and never shown, every library it reaches
// searched unless they switch it off (theirs, never the workspace's), and citing
// putting the entry (only what citing needs) in the workspace's bibliography,
// committed and credited, its key never changing once written. A source of the
// tests' own stands in for Zotero: a provider of References (0427), with its own
// key, as Zotero's feature is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { contribute, defineHost, type PersonContext } from '@kuraa-writer/host-kit';
import { REFERENCE_SOURCES, type CslItem, type ReferenceItem, type ReferenceSource } from '@kuraa-writer/references/contract';
import referencesFeature from '@kuraa-writer/references';
import referencesPackage from '@kuraa-writer/references/package.json' with { type: 'json' };
import { startHost, type HostTimings, type RunningHost } from './kuraa-host.js';
import { libraryFeature } from '@kuraa-writer/library';
import { fileFeature } from '@kuraa-writer/references-file';
import filePackage from '@kuraa-writer/references-file/package.json' with { type: 'json' };
import { createPerson, personFile } from '../src/peers/person.js';
import { standardManifests } from '@kuraa-writer/own-components';
import { ASKED_BY } from '@kuraa-writer/feature-kit';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const KEY = 'good-key-1234';
/** A picture a note holds: one pixel, a whole PNG (an image added to the workspace is checked to be one: 0116). */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

const article = (family: string, year: number, title: string, more: CslItem = {}): CslItem => ({
  type: 'article-journal', title, author: [{ family, given: 'A.' }], issued: { 'date-parts': [[year]] }, ...more,
});
const item = (id: string, csl: CslItem, citationKey: string | null = null): ReferenceItem => ({ id: `http://refs.test/items/${id}`, citationKey, csl });

const ITEMS = [
  { ...item('HALL', article('Hall', 2017, 'The City as a Refuge', { abstract: 'Private reading notes.', note: 'tex.x: y', 'citation-key': 'hall2017city', 'container-title': 'Urban Studies' }), 'hall2017city'), collections: ['C1'], files: [{ key: 'PDF00001', title: 'Full text', type: 'application/pdf', name: 'hall 2017.pdf', kind: 'stored' as const }, { key: 'DATA0001', title: 'Data', type: 'text/csv', name: 'data.csv', kind: 'stored' as const }] },
  item('OKAF', article('Okafor', 2020, 'Borders')),
];
// Its own address each run: what a run before kept on this computer for it (a draft, a link) is not this run's.
const NOTE = `http://refs.test/items/NOTE-${process.pid}-${Date.now()}`;
/** The note as Zotero has it now: its text where changed (else made from the workspace's keys), its version, what was sent to it. */
const NOTE_NOW: { text: string | null; version: number; sent: string[]; image?: boolean } = { text: null, version: 9, sent: [] };
/** What the test source was asked to add as notes. */
const ADDED: { library: string; parent: string | null; markdown: string; okafor: string | null; data: unknown }[] = [];
/** The group's: one item. */
const GROUP = [item('HALE', article('Hale', 2019, 'Harbours'))];
const LIBRARIES = [
  { id: 'lib/1', name: 'My Library', read: true, notes: true, write: true },
  { id: 'lib/2', name: 'Refuge group', read: true, notes: false, write: false },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean | Promise<boolean>, what: string, ms = 15_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** The document with `text` typed before `anchor`, as a client types it. */
function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  if (pos < 0) throw new Error(`anchor not found: ${anchor}`);
  return new Transform(doc).insert(pos, pandocMarkdown.schema.text(text)).doc;
}

/** A reference source of the tests' own, as its provider's person part contributes it: one key, two libraries. */
function testSource(ctx: PersonContext): ReferenceSource {
  const key = async () => (await ctx.credential('key'))?.secret ?? null;
  return {
    id: 'refs',
    label: 'Refs',
    account: async () => ((await key()) === KEY ? { name: 'ana', libraries: LIBRARIES } : null),
    onAccount: (fn) => ctx.onCredentialsChange(fn),
    async open(library) {
      if ((await key()) !== KEY || !LIBRARIES.some((l) => l.id === library)) return null;
      const items = library === 'lib/1' ? ITEMS : GROUP;
      let updated: string | null = null;
      return {
        async update() {
          updated = new Date().toISOString();
        },
        updated: () => updated,
        size: () => (updated ? items.length : 0),
        async search(text, limit) {
          return items.filter((i) => JSON.stringify(i.csl).toLowerCase().includes(text.toLowerCase())).slice(0, limit);
        },
        async item(id) {
          return items.find((i) => i.id === id) ?? null;
        },
        async collections() {
          return library === 'lib/1' ? [{ id: 'C1', name: 'Refuge', parent: null, size: 1 }] : [];
        },
        async items(q) {
          const found = items.filter((i) => (!q.collection || i.collections?.includes(q.collection)) && JSON.stringify(i.csl).toLowerCase().includes((q.text ?? '').toLowerCase()));
          return { total: found.length, items: found.slice(q.start, q.start + q.limit) };
        },
        // HALL's one note, which cites OKAF.
        async notes(item) {
          return library === 'lib/1' && item === ITEMS[0]!.id ? [{ id: NOTE, parent: item, title: 'Reading notes', version: 9 }] : [];
        },
        async note(id, keyOf, o) {
          if (library !== 'lib/1' || id !== NOTE) return null;
          const key = keyOf(ITEMS[1]!.id);
          // With its image, where the test gives it one: shown from where the host says.
          const image = NOTE_NOW.image ? `\n\n![the river](${o?.imageSrc?.('IMG00001') ?? 'attachment:IMG00001'}){data-attachment-key="IMG00001"}` : '';
          const markdown = NOTE_NOW.text ?? `# Reading notes\n\nAs argued ${key ? `[@${key}]` : '(Okafor, 2020)'}.${image}\n`;
          return { note: { id, parent: ITEMS[0]!.id, title: 'Reading notes', version: NOTE_NOW.version }, markdown, shown: '<h1>Reading notes</h1>', cites: [ITEMS[1]!.id], lost: [], why: [], images: NOTE_NOW.image ? ['IMG00001'] : [] };
        },
        async image(id, key) {
          return id === NOTE && key === 'IMG00001' && NOTE_NOW.image ? { bytes: new Uint8Array(PIXEL), type: 'image/png' } : null;
        },
        // HALL's files kept at the library: a PDF, and data of a type the page does not show.
        async file(item, key) {
          if (item !== ITEMS[0]!.id) return null;
          if (key === 'PDF00001') return { bytes: new Uint8Array([37, 80, 68, 70]), type: 'application/pdf', name: 'hall 2017.pdf' };
          if (key === 'DATA0001') return { bytes: new Uint8Array([97, 44, 98]), type: 'text/csv', name: 'data.csv' };
          return null;
        },
        // A note changed, as Zotero does: only if it is still at the version said.
        async updateNote(id, markdown, version) {
          if (id !== NOTE) throw new Error('no such note');
          if (markdown.includes('[^')) return { cannot: ['a footnote'] };
          if (version !== NOTE_NOW.version) return { changed: true };
          NOTE_NOW.text = markdown;
          NOTE_NOW.version++;
          NOTE_NOW.sent.push(markdown);
          return { version: NOTE_NOW.version };
        },
        // A new note: what it was asked to add, and how its citations were named; refused where a note cannot hold it.
        async addNote(parent, markdown, w) {
          if (markdown.includes('[^')) return { cannot: ['a footnote'] };
          ADDED.push({ library, parent, markdown, okafor: w.uriOf('okafor2020'), data: w.itemData?.(ITEMS[1]!.id)?.title });
          return { note: { id: 'http://refs.test/items/NEW1', parent, title: 'Paper', version: 10 } };
        },
        close() {},
      };
    },
  };
}

/** Its provider (0427 §3): a person's feature with its own key, contributing the source to References. */
const testRefs = defineHost({
  id: 'test-refs',
  credentials: [{
    name: 'key',
    label: 'API key',
    async check({ secret }) {
      if (secret !== KEY) throw new Error('Refs did not accept this key.');
      return { credential: secret, account: { name: 'ana' } };
    },
  }],
  person: (ctx) => ({ contributes: [contribute(REFERENCE_SOURCES, testSource(ctx))] }),
});
const TEST_REFS = { id: 'test-refs', label: 'Refs', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-refs'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'references.sources': '1.0' } };
/** What a host is given for the person's libraries: References, its providers, the Library. */
const libraryHost = (...providers: { feature: ReturnType<typeof defineHost>; manifest: { id: string } }[]) => ({
  features: [referencesFeature, ...providers.map((p) => p.feature), libraryFeature],
  manifests: [...standardManifests, referencesPackage.kuraa, ...providers.map((p) => p.manifest)],
});
/** The key's name, as the core keeps it (the provider's feature's credential). */
const KEY_NAME = 'features.test-refs/key';
/**
 * What the person chose of their libraries forgotten: kept on this computer apart from the key since 0427 (References'
 * `kept('choices')`), and the tests' person is one for the whole file, so each test starts with none.
 */
const forgetChoices = () => rmSync(join(dirname(personFile()), 'features', 'references'), { recursive: true, force: true });

/** A document's text with the id the core gives it as it is made (0182, 1000 M6) taken out, once seen there. */
const idAside = (text: string): string => {
  expect(text).toMatch(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?$/m);
  return text.replace(/^kuraa-document-id: .*\n/m, '');
};

describe('reference libraries on a host', () => {
  let dir: string;
  let running: RunningHost;
  // What the Library does with the person's libraries is its own routes' now (0196, step 10): those paths go there, a
  // body as a typed route takes one (0417 §8: the body as it is, who asks in a header).
  const moved = (path: string) => {
    if (path === '/api/references') return '/api/features/library/sources';
    const m = /^\/api\/references\/(search|cite|collections|items|item|file|cited\/update|cited|notes|links\/sync|links\/take-over|links\/unlink|links|note\/link-document|note\/link|note\/edit|note\/save|note\/key|note\/new|note\/start|note\/copy|note)(?=\?|$)(.*)$/.exec(path);
    return m ? `/api/features/library/${m[1]}${m[2]}` : null;
  };
  const api = (path: string, init: RequestInit = {}, by?: unknown) =>
    fetch(running.url + (moved(path) ?? path), { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(by ? { [ASKED_BY]: encodeURIComponent(JSON.stringify(by)) } : {}) } });
  const post = (path: string, b: object) => {
    const { by, ...rest } = b as { by?: unknown };
    return moved(path) ? api(path, { method: 'POST', body: JSON.stringify(rest) }, by) : api(path, { method: 'POST', body: JSON.stringify(b) });
  };
  const start = async (o: { managePerson?: boolean; timings?: Partial<HostTimings> } = { managePerson: true }) => {
    running = await startHost({ dir, timings: o.timings ?? FAST, managePerson: o.managePerson, ...libraryHost({ feature: testRefs, manifest: TEST_REFS }), run: { engines: [] } });
  };
  /** One library's choice changed in References' panel (0427): what the person chose, whole, given back changed. */
  const choose = async (source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }) => {
    const r = await api('/api/features/references/sources');
    if (!r.ok) return r;
    const { choices } = (await r.json()) as { choices: Record<string, Record<string, object>> };
    const next = { ...choices, [source]: { ...choices[source], [library]: { ...choices[source]?.[library], ...change } } };
    return api('/api/features/references/choices', { method: 'POST', body: JSON.stringify({ libraries: next }) });
  };
  const clients: HeadlessClient[] = [];
  /** A document opened in a room, as the app opens it: a client typing in it. */
  const connect = async (path: string) => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent(path)}`)).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ANA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    return c;
  };
  type Found = { label: string; items: { id: string; key: string | null; authors: string[]; year: string; title: string; library?: string }[]; reason?: string };
  const search = async (q: string, file = '') => (await api(`/api/references/search?q=${q}${file ? `&file=${file}` : ''}`)).json() as Promise<Found>;

  beforeEach(async () => {
    Object.assign(NOTE_NOW, { text: null, version: 9, sent: [], image: false });
    forgetChoices();
    dir = mkdtempSync(join(tmpdir(), 'kuraa-references-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nAs shown.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await api(`/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE' }).catch(() => undefined);
    await running?.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a key on this computer only, readable by its owner, and never shows it', async () => {
    await start();
    expect((await post('/api/credentials', { name: KEY_NAME, secret: 'wrong' })).status).toBe(422);
    const r = await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    expect(r.status).toBe(200);
    const status = await (await api('/api/references')).json() as { sources: { id: string; account: { name: string; libraries: { id: string; on: boolean }[] } | null }[] };
    expect(status.sources[0]!.account!.name).toBe('ana');
    // Every library it reaches is on to begin with.
    expect(status.sources[0]!.account!.libraries.map((l) => [l.id, l.on])).toEqual([['lib/1', true], ['lib/2', true]]);
    expect(JSON.stringify(status)).not.toContain(KEY);
    const file = join(dirname(personFile()), 'features.test-refs', 'key.json');
    expect(readFileSync(file, 'utf8')).toContain(KEY);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    // Nothing of it in the workspace.
    expect(git(dir, 'log', '-p', '--all')).not.toContain(KEY);

    expect((await api(`/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(file)).toBe(false);
  }, 30_000);

  it('searches every library the key reaches, says which each match is in, and leaves out one switched off', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const both = await search('hal');
    expect(both.label).toBe('Refs');
    // In turns: each library's best first.
    expect(both.items.map((i) => [i.id, i.library])).toEqual([
      ['http://refs.test/items/HALL', 'My Library'],
      ['http://refs.test/items/HALE', 'Refuge group'],
    ]);
    // One library named (0600: a Khaani project's group): that one alone; one the key does not reach, none, saying why.
    const inGroup = async (library: string) => (await api(`/api/references/search?q=hal&source=refs&library=${encodeURIComponent(library)}`)).json() as Promise<{ items: { id: string }[]; reason?: string }>;
    expect((await inGroup('lib/2')).items.map((i) => i.id)).toEqual(['http://refs.test/items/HALE']);
    expect(await inGroup('lib/9')).toEqual({ items: [], reason: expect.stringMatching(/does not reach/) });

    expect((await choose('refs', 'lib/2', { on: false })).status).toBe(200);
    // The group named, switched off: none of the others instead, and why.
    expect(await inGroup('lib/2')).toEqual({ items: [], reason: expect.stringMatching(/“Refuge group” is switched off/) });
    const one = await search('hal');
    // One library: no library named.
    expect(one.items).toEqual([{ id: 'http://refs.test/items/HALL', key: 'hall2017city', authors: ['Hall'], year: '2017', title: 'The City as a Refuge' }]);
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/HALE', by: ANA })).status).toBe(404);
    // Kept with the key: still off once a key is added again; nothing of it in the workspace.
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    expect((await search('hal')).items).toHaveLength(1);
    expect(readdirSync(join(dir, '.kuraa'))).toEqual(['format.json']);

    await choose('refs', 'lib/1', { on: false });
    expect((await search('hal')).reason).toMatch(/All your libraries are off/);
  }, 30_000);

  it('cites into the workspace’s own bibliography, .kuraa/references.json (0195): the entry committed and credited, its key kept, no header named', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });

    const cite = async (id: string) => (await post('/api/references/cite', { item: `http://refs.test/items/${id}`, by: ANA })).json() as Promise<{ key: string; file: string }>;
    const commits = () => Number(git(dir, 'rev-list', '--count', 'HEAD'));
    const before = commits();
    const first = await cite('HALL');
    expect(first).toMatchObject({ key: 'hall2017city', file: '.kuraa/references.json' });
    expect(commits()).toBe(before + 1);
    const entries = JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[];
    expect(entries).toEqual([{
      id: 'hall2017city', type: 'article-journal', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'A.' }],
      issued: { 'date-parts': [[2017]] }, 'container-title': 'Urban Studies', custom: { refs: 'http://refs.test/items/HALL' },
    }]);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Cite hall2017city from Refs[\s\S]*Co-authored-by: Ana Lima/);

    // Cited again: the same key, nothing written.
    expect(await cite('HALL')).toMatchObject({ key: 'hall2017city' });
    expect(commits()).toBe(before + 1);
    // Another, from the group: a key made for it, the file kept sorted.
    expect((await cite('HALE')).key).toBe('hale2019');
    expect((await cite('OKAF')).key).toBe('okafor2020');
    expect((JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['hale2019', 'hall2017city', 'okafor2020']);
    // What the bibliography holds is not offered again from the libraries.
    expect((await search('a', '.kuraa/references.json')).items).toEqual([]);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  /** What .kuraa/references.json held before it was the workspace's bibliography: the library the workspace cited from. */
  const FORMER_CHOICE = '{\n  "source": "refs",\n  "library": "lib/1",\n  "name": "My Library",\n  "file": "references.json"\n}\n';

  it('cites over what .kuraa/references.json held before it was the bibliography: the library the workspace cited from', async () => {
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/references.json'), FORMER_CHOICE);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Cite from Refs: My Library');
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const r = await post('/api/references/cite', { item: 'http://refs.test/items/HALL', by: ANA });
    expect(r.status).toBe(200);
    expect((JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['hall2017city']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('gives an item’s files with it, and one kept at the library as the workspace’s are given: a PDF shown, nothing run, another saved (0179)', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const one = await (await api(`/api/references/item?id=${encodeURIComponent(ITEMS[0]!.id)}`)).json() as { files: { key: string }[] };
    expect(one.files.map((f) => f.key)).toEqual(['PDF00001', 'DATA0001']);
    const file = (key: string) => api(`/api/references/file?item=${encodeURIComponent(ITEMS[0]!.id)}&key=${key}`);
    const pdf = await file('PDF00001');
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('x-content-type-options')).toBe('nosniff');
    expect(pdf.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(pdf.headers.get('content-disposition')).toBeNull();
    expect(new Uint8Array(await pdf.arrayBuffer())).toEqual(new Uint8Array([37, 80, 68, 70]));
    // A type the page does not show: only a download, by its name.
    const data = await file('DATA0001');
    expect(data.headers.get('content-type')).toBe('application/octet-stream');
    expect(data.headers.get('content-disposition')).toBe('attachment; filename=data.csv');
    expect((await file('NOPE0001')).status).toBe(404);
  }, 30_000);

  it('browses a library: its collections, a page of items marked where cited, an item whole and where it is cited (step 2)', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const cols = await (await api('/api/references/collections?source=refs&library=lib/1')).json() as { collections: unknown[] };
    expect(cols.collections).toEqual([{ id: 'C1', name: 'Refuge', parent: null, size: 1 }]);
    expect((await api('/api/references/collections?source=refs&library=lib/9')).status).toBe(404);

    await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', by: ANA });
    const page = await (await api('/api/references/items?source=refs&library=lib/1&start=0&limit=1')).json() as { total: number; items: { id: string; cited: string | null }[] };
    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(1);
    const all = await (await api('/api/references/items?source=refs&library=lib/1&start=0&limit=10')).json() as { items: { id: string; cited: string | null }[] };
    expect(all.items.map((i) => [i.id.slice(-4), i.cited])).toEqual([['HALL', null], ['OKAF', 'okafor2020']]);
    const inCollection = await (await api('/api/references/items?source=refs&library=lib/1&collection=C1&start=0&limit=10')).json() as { items: { id: string }[] };
    expect(inCollection.items.map((i) => i.id.slice(-4))).toEqual(['HALL']);

    const one = await (await api(`/api/references/item?id=${encodeURIComponent('http://refs.test/items/HALL')}`)).json() as { library: { name: string }; csl: { abstract?: string }; collections: string[]; cited: unknown[] };
    // Your own library, to you: the abstract too.
    expect(one).toMatchObject({ library: { name: 'My Library' }, csl: { abstract: 'Private reading notes.' }, collections: ['Refuge'], cited: [] });
    const okaf = await (await api(`/api/references/item?id=${encodeURIComponent('http://refs.test/items/OKAF')}`)).json() as { cited: unknown[] };
    expect(okaf.cited).toEqual([{ file: '.kuraa/references.json', key: 'okafor2020', changed: false }]);
  }, 30_000);

  it('says which cited entries differ from the library now, and updates them only when asked, keys kept', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', by: ANA });
    const cited = async () => ((await (await api('/api/references/cited')).json()) as { cited: { key: string; changed: boolean | null }[] }).cited;
    expect(await cited()).toEqual([expect.objectContaining({ file: '.kuraa/references.json', key: 'okafor2020', id: 'http://refs.test/items/OKAF', title: 'Borders', changed: false })]);

    // Changed in the library: said, not written.
    const okaf = ITEMS[1]!;
    const was = okaf.csl;
    okaf.csl = { ...was, title: 'Borders, Revised' };
    try {
      expect((await cited())[0]!.changed).toBe(true);
      expect(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')).not.toContain('Revised');
      const r = await (await post('/api/references/cited/update', { by: ANA })).json() as { updated: number };
      expect(r.updated).toBe(1);
      const entries = JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[];
      expect(entries).toEqual([expect.objectContaining({ id: 'okafor2020', title: 'Borders, Revised', custom: { refs: 'http://refs.test/items/OKAF' } })]);
      expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Update an entry from Refs[\s\S]*Co-authored-by: Ana Lima/);
      expect((await cited())[0]!.changed).toBe(false);
      // Nothing to update: nothing written.
      expect(((await (await post('/api/references/cited/update', { by: ANA })).json()) as { updated: number }).updated).toBe(0);
    } finally {
      okaf.csl = was;
    }
  }, 30_000);

  it('reads an item’s notes, their citations by the keys the workspace has, and copies one into the workspace (step 3)', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const list = await (await api(`/api/references/notes?item=${encodeURIComponent(ITEMS[0]!.id)}`)).json() as { notes: { id: string; title: string }[] };
    expect(list.notes).toEqual([{ id: NOTE, parent: ITEMS[0]!.id, title: 'Reading notes', version: 9 }]);
    // Not cited here, and no key of its own: the citation as the text Zotero shows.
    const read = async () => (await (await api(`/api/references/note?id=${encodeURIComponent(NOTE)}`)).json()) as { markdown: string; library: { name: string } };
    expect((await read()).markdown).toContain('As argued (Okafor, 2020).');
    expect((await read()).library.name).toBe('My Library');

    // Copied: what it cites put in the bibliography first, its citation then the workspace's own; the title in its header,
    // which names no bibliography: the workspace's own is read with every document (0195).
    const r = await (await post('/api/references/note/copy', { id: NOTE, folder: 'notes', by: ANA })).json() as { path: string; lost: string[] };
    expect(r).toEqual({ path: 'notes/reading-notes.md', lost: [] });
    expect(idAside(readFileSync(join(dir, 'notes/reading-notes.md'), 'utf8'))).toBe('---\ntitle: "Reading notes"\n---\n\nAs argued [@okafor2020].\n');
    expect((JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['okafor2020']);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Copy a note from Refs: Reading notes[\s\S]*Co-authored-by: Ana Lima/);
    // What it cites put in the bibliography first, then the note copied: a commit each (0196, step 10: the Library's).
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD')).toBe('notes/reading-notes.md');
    expect(git(dir, 'log', '-1', '--format=%s', 'HEAD~1')).toBe('Cite what a note from Refs cites');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD~1')).toBe('.kuraa/references.json');
    // Read again: now by the key the workspace has.
    expect((await read()).markdown).toContain('As argued [@okafor2020].');
    // Copied again: a document of its own beside the first.
    expect(((await (await post('/api/references/note/copy', { id: NOTE, folder: 'notes', by: ANA })).json()) as { path: string }).path).toBe('notes/reading-notes-2.md');
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // With an image: its file beside the document, in its own folder, and shown from there.
    NOTE_NOW.image = true;
    const withImage = await (await post('/api/references/note/copy', { id: NOTE, folder: 'notes', by: ANA })).json() as { path: string };
    expect(withImage.path).toBe('notes/reading-notes-3.md');
    expect(readFileSync(join(dir, 'notes/reading-notes-3.md.files/IMG00001.png'))).toEqual(PIXEL);
    expect(readFileSync(join(dir, 'notes/reading-notes-3.md'), 'utf8')).toContain('![the river](reading-notes-3.md.files/IMG00001.png){data-attachment-key="IMG00001"}');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('links a document to a note and keeps the two in step both ways: merged, sent only from the version last in step, never what a note cannot hold', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const links = async () => ((await (await post('/api/references/links/sync', {})).json()) as { links: { path: string; state: string; why?: string[] }[] }).links;
    const doc = () => readFileSync(join(dir, 'reading-notes.md'), 'utf8');
    const commit = (text: string) => {
      writeFileSync(join(dir, 'reading-notes.md'), text);
      git(dir, 'commit', '-q', '-am', 'Edited');
    };

    // Linked: the note's text the document's, what it cites cited, its address in the header.
    const r = await (await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA })).json() as { path: string };
    expect(r.path).toBe('reading-notes.md');
    // Who linked it named (0191): by name, and by identity where this computer has one (another test may have made it).
    expect(idAside(doc()).replace(/kuraa-linked-by-id: .*\n/, '')).toBe(`---\ntitle: "Reading notes"\nkuraa-reference-note: ${NOTE}\nkuraa-linked-by: "Ana Lima"\n---\n\nAs argued [@okafor2020].\n`);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Link a note from Refs: Reading notes');
    // Linked again: the document it is linked to, not another.
    expect(((await (await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA })).json()) as { path: string; already?: boolean })).toEqual({ path: 'reading-notes.md', already: true });
    expect(await links()).toEqual([expect.objectContaining({ path: 'reading-notes.md', state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual([]);

    // Changed in Zotero: merged into the document, committed as from it, credited to who linked it.
    Object.assign(NOTE_NOW, { text: '# Reading notes\n\nAs argued [@okafor2020].\n\nAdded in Zotero.\n', version: 10 });
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(doc()).toContain('As argued [@okafor2020].\n\nAdded in Zotero.\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/From Refs: Reading notes[\s\S]*Co-authored-by: Ana Lima/);
    expect(NOTE_NOW.sent).toEqual([]);

    // Changed in the document, once committed: sent, from the version last in step.
    commit(doc().replace('Added in Zotero.', 'Added in Zotero.\n\nAdded in Kuraa.'));
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual(['# Reading notes\n\nAs argued [@okafor2020].\n\nAdded in Zotero.\n\nAdded in Kuraa.\n']);
    expect(NOTE_NOW.version).toBe(11);

    // Both changed, in different places: merged, the document written, the merge sent.
    NOTE_NOW.text = '# Reading notes\n\nAs argued [@okafor2020], at length.\n\nAdded in Zotero.\n\nAdded in Kuraa.\n';
    NOTE_NOW.version = 12;
    commit(doc().replace('Added in Kuraa.', 'Added in Kuraa, again.'));
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(doc()).toContain('As argued [@okafor2020], at length.\n\nAdded in Zotero.\n\nAdded in Kuraa, again.\n');
    expect(NOTE_NOW.text).toBe('# Reading notes\n\nAs argued [@okafor2020], at length.\n\nAdded in Zotero.\n\nAdded in Kuraa, again.\n');

    // What a note cannot hold: not sent, and why; the note as it was.
    const before = NOTE_NOW.text;
    commit(`${doc()}\nA footnote.[^1]\n\n[^1]: Here.\n`);
    expect(await links()).toEqual([expect.objectContaining({ state: 'not-sent', why: ['It holds a footnote, which a note cannot.'] })]);
    expect(NOTE_NOW.text).toBe(before);

    // Unlinked: the fields gone from the header; both stay.
    expect((await post('/api/references/links/unlink', { path: 'reading-notes.md', by: ANA })).status).toBe(200);
    expect(doc()).not.toMatch(/reference-note|zotero-note/);
    expect(doc()).not.toContain('linked-by');
    expect(await links()).toEqual([]);
  }, 60_000);

  it('merges a change in the note into what is being typed in the document’s open room, not into its last commit: nothing typed is lost', async () => {
    // The room commits only when told: what is typed stays uncommitted for the test.
    await start({ managePerson: true, timings: { ...FAST, idleCommitMs: 600_000, maxCommitMs: 600_000 } });
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const links = async () => ((await (await post('/api/references/links/sync', {})).json()) as { links: { path: string; state: string }[] }).links;
    const doc = () => readFileSync(join(dir, 'reading-notes.md'), 'utf8');
    await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA });

    // Typed in its room, not yet committed.
    const room = await connect('reading-notes.md');
    room.write(insertAt(room.read(), 'As argued', 'Typed first. '));
    await until(() => doc().includes('Typed first. As argued'), 'what is typed on disk');
    expect(git(dir, 'show', 'HEAD:reading-notes.md')).not.toContain('Typed first.');

    // Changed in Zotero meanwhile: merged into the room's text, what is typed kept, and committed with it.
    Object.assign(NOTE_NOW, { text: '# Reading notes\n\nAs argued [@okafor2020].\n\nAdded in Zotero.\n', version: 10 });
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    await until(() => room.read().textContent.includes('Added in Zotero.'), 'the note’s change in the room');
    expect(room.read().textContent).toContain('Typed first. As argued');
    expect(doc()).toContain('Typed first. As argued [@okafor2020].\n\nAdded in Zotero.\n');
    expect(git(dir, 'show', 'HEAD:reading-notes.md')).toContain('Typed first. As argued [@okafor2020].\n\nAdded in Zotero.');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('From Refs: Reading notes');
    // Nothing sent from the text last committed before it: it held nothing the note had not.
    expect(NOTE_NOW.sent).toEqual([]);

    // The next round: what was typed, committed now, sent; the note's change not merged in again.
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual(['# Reading notes\n\nTyped first. As argued [@okafor2020].\n\nAdded in Zotero.\n']);
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(NOTE_NOW.sent).toHaveLength(1);
    expect(doc().split('Added in Zotero.')).toHaveLength(2);
  }, 60_000);

  it('sends what is typed in a linked document once its room commits it, unasked, and the banner links to the note’s item (0236)', async () => {
    const started = Date.now();
    await start({ managePerson: true, timings: FAST });
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA });
    const link = async () => ((await (await api('/api/outside-links?path=reading-notes.md')).json()) as { link: { shownAt?: unknown } | null }).link;
    expect((await link())?.shownAt).toEqual({ feature: 'library', page: 'item', arg: { id: ITEMS[0]!.id, title: 'The City as a Refuge' }, label: 'The City as a Refuge' });

    // Past the round a moment after the host starts, and long before the next minute's: only the commit can send it.
    const room = await connect('reading-notes.md');
    await sleep(Math.max(0, started + 7000 - Date.now()));
    expect(NOTE_NOW.sent).toEqual([]);
    room.write(insertAt(room.read(), 'As argued', 'Typed. '));
    await until(() => NOTE_NOW.sent.length > 0, 'what is typed sent once committed', 8000);
    expect(NOTE_NOW.sent).toEqual(['# Reading notes\n\nTyped. As argued [@okafor2020].\n']);
  }, 60_000);

  it('keeps one document in step with a note where a copy of it names the note too, and says so of the copy', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const links = async () => ((await (await post('/api/references/links/sync', {})).json()) as { links: { path: string; state: string; why?: string[] }[] }).links;
    await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA });
    // Copied (in Finder, say), and changed there.
    writeFileSync(join(dir, 'a-copy.md'), readFileSync(join(dir, 'reading-notes.md'), 'utf8').replace('As argued', 'In the copy, as argued'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A copy');
    // Found once the host hears of the new file, as its file list is (0411).
    const listed = async () => ((await (await api('/api/outside-links')).json()) as { links: { path: string }[] }).links.map((l) => l.path);
    await until(async () => (await listed()).includes('a-copy.md'), 'the copy heard of');
    const both = await links();
    expect(both).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'reading-notes.md', state: 'in-step' }),
      expect.objectContaining({ path: 'a-copy.md', state: 'problem', why: [expect.stringMatching(/^reading-notes\.md is linked to the same note/)] }),
    ]));
    // Neither sent in turn into the note.
    await links();
    expect(NOTE_NOW.sent).toEqual([]);
    // The copy unlinked: the document it is a copy of still kept in step.
    expect((await post('/api/references/links/unlink', { path: 'a-copy.md', by: ANA })).status).toBe(200);
    expect(await links()).toEqual([expect.objectContaining({ path: 'reading-notes.md', state: 'in-step' })]);
  }, 60_000);

  it('lists the workspace once for a round of keeping links in step, not again for each document it reads and sends (0411)', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const links = async () => ((await (await post('/api/references/links/sync', {})).json()) as { links: { path: string; state: string }[] }).links;
    await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA });
    expect(await links()).toEqual([expect.objectContaining({ path: 'reading-notes.md', state: 'in-step' })]);

    // Changed in the document and committed: the round reads the note (what it cites) and sends the document (the
    // citations' items), each once asking what the workspace's bibliographies cite.
    const file = join(dir, 'reading-notes.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace('As argued', 'Now, as argued'));
    git(dir, 'commit', '-q', '-am', 'Edited');
    // The listings not finding linked documents (which keeps its own list until files change, listed through the host's
    // files port: linked-documents.ts, not counted here).
    let listings = 0;
    const listFiles = running.host.listFiles.bind(running.host);
    vi.spyOn(running.host, 'listFiles').mockImplementation(() => {
      listings++;
      return listFiles();
    });
    expect(await links()).toEqual([expect.objectContaining({ path: 'reading-notes.md', state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual([expect.stringContaining('Now, as argued [@okafor2020].')]);
    expect(listings).toBe(1);
  }, 60_000);

  it('links a document being typed in to a note: what was typed committed first, in its history, before the note’s text is written over it', async () => {
    await start({ managePerson: true, timings: { ...FAST, idleCommitMs: 600_000, maxCommitMs: 600_000 } });
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    const room = await connect('paper.md');
    room.write(insertAt(room.read(), 'As shown', 'Typed first. '));
    await until(() => readFileSync(join(dir, 'paper.md'), 'utf8').includes('Typed first.'), 'what is typed on disk');
    expect((await post('/api/references/note/link-document', { id: NOTE, path: 'paper.md', by: ANA })).status).toBe(200);
    expect(readFileSync(join(dir, 'paper.md'), 'utf8')).toContain('As argued [@okafor2020].');
    expect(git(dir, 'show', 'HEAD~1:paper.md')).toContain('Typed first. As shown.');
    expect(git(dir, 'log', '-2', '--format=%s')).toBe('Link paper.md to a note in Refs\nLink paper.md to a note in Refs');
  }, 60_000);

  it('edits a note in place: citations keyed without touching the workspace, sent from the version read at, merged, a conflict never sent, what is typed kept until taken', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    type Editing = { note: { version: number }; markdown: string; why: string[]; draft: { text: string; base: string; version: number } | null };
    type Saved = { state: string; text: string; base: string; version: number; why?: string[] };
    const open = async () => (await api(`/api/references/note/edit?id=${encodeURIComponent(NOTE)}`)).json() as Promise<Editing>;
    const save = async (text: string, base: string, version: number) => (await post('/api/references/note/save', { id: NOTE, text, base, version })).json() as Promise<Saved>;

    // Not until the person says Kuraa may change the library's notes (0191): why, and nothing sent.
    const off = await open();
    expect(off.why).toEqual([expect.stringMatching(/Editing My Library’s notes is off/)]);
    expect(await save('# Reading notes\n\nChanged.\n', off.markdown, off.note.version)).toMatchObject({ state: 'not-sent' });
    expect(NOTE_NOW.sent).toEqual([]);
    const libs = async () => ((await (await api('/api/references')).json()) as { sources: { account: { libraries: { id: string; edits: boolean }[] } }[] }).sources[0]!.account.libraries;
    expect((await libs()).map((l) => l.edits)).toEqual([false, false]);
    expect((await choose('refs', 'lib/1', { edits: true })).status).toBe(200);
    expect((await libs()).map((l) => [l.id, l.edits])).toEqual([['lib/1', true], ['lib/2', false]]);
    // Said again for the draft kept from the try above: taken as typed from here on.
    await post('/api/references/note/save', { id: NOTE, text: off.markdown, base: off.markdown, version: off.note.version });

    // Its citation given a key for the editor (the item's own, or one made), nothing written into the workspace.
    const e = await open();
    expect(e).toMatchObject({ markdown: '# Reading notes\n\nAs argued [@okafor2020].\n', why: [], draft: null });
    expect(existsSync(join(dir, '.kuraa/references.json'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // Typed and saved: sent from the version read at.
    const r1 = await save('# Reading notes\n\nAs argued [@okafor2020], plainly.\n', e.markdown, e.note.version);
    expect(r1).toMatchObject({ state: 'saved', version: 10 });
    expect(NOTE_NOW.sent).toEqual(['# Reading notes\n\nAs argued [@okafor2020], plainly.\n']);
    expect((await open()).draft).toBeNull();

    // Changed in Zotero meanwhile, elsewhere in it: merged, and the merge sent.
    NOTE_NOW.text = '# Reading notes\n\nAs argued [@okafor2020], plainly.\n\nFrom Zotero.\n';
    NOTE_NOW.version = 11;
    const r2 = await save('# Reading notes\n\nIn Kuraa.\n\nAs argued [@okafor2020], plainly.\n', r1.base, r1.version);
    expect(r2).toMatchObject({ state: 'saved', text: '# Reading notes\n\nIn Kuraa.\n\nAs argued [@okafor2020], plainly.\n\nFrom Zotero.\n', version: 12 });

    // Changed on both sides in the same place: a conflict to resolve here, nothing sent, what is typed kept.
    NOTE_NOW.text = '# Reading notes\n\nIn Zotero instead.\n\nAs argued [@okafor2020], plainly.\n\nFrom Zotero.\n';
    NOTE_NOW.version = 13;
    const sent = NOTE_NOW.sent.length;
    const r3 = await save('# Reading notes\n\nIn Kuraa, changed.\n\nAs argued [@okafor2020], plainly.\n\nFrom Zotero.\n', r2.base, r2.version);
    expect(r3.state).toBe('conflict');
    expect(r3.text).toContain('In Kuraa, changed.');
    expect(r3.text).toContain('In Zotero instead.');
    expect(NOTE_NOW.sent).toHaveLength(sent);
    expect((await open()).draft).toMatchObject({ version: 13 });
    // Sent again with the conflict still in it: still not sent.
    expect((await save(r3.text, r3.base, r3.version)).state).toBe('conflict');
    // Resolved: sent.
    expect(await save('# Reading notes\n\nIn Kuraa, and in Zotero.\n\nAs argued [@okafor2020], plainly.\n\nFrom Zotero.\n', r3.base, r3.version)).toMatchObject({ state: 'saved', version: 14 });
    expect((await open()).draft).toBeNull();
    // What a note cannot hold: not sent, and why; kept.
    expect(await save('A footnote.[^1]\n\n[^1]: Here.\n', NOTE_NOW.text!, 14)).toMatchObject({ state: 'not-sent', why: ['It holds a footnote, which a note cannot.'] });
    expect((await open()).draft).toMatchObject({ text: 'A footnote.[^1]\n\n[^1]: Here.\n' });
    // Nothing of it in the workspace.
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 60_000);

  it('takes over a link kept in step from another computer, only where the document and the note are the same now', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    await post('/api/references/cite', { item: ITEMS[1]!.id, by: ANA });
    // Linked on another computer, by a Kuraa from before 0207: its header names the note by the field's name then
    // (`zotero-note`), and nothing of it is kept here.
    writeFileSync(join(dir, 'paper.md'), `---\ntitle: "Reading notes"\nzotero-note: ${NOTE}\nbibliography: references.json\n---\n\nAs argued [@okafor2020], here.\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'From the other computer');
    type Links = { links: { path: string; state: string }[] };
    const links = async () => ((await (await post('/api/references/links/sync', {})).json()) as Links).links;
    expect(await links()).toEqual([expect.objectContaining({ path: 'paper.md', state: 'elsewhere' })]);
    // Not the same as the note: nothing tells which changed, so not taken over (from the Library's page, and from the
    // banner above the document, which asks every feature's links: 0298).
    const differs = await post('/api/references/links/take-over', { path: 'paper.md', by: ANA });
    expect(differs.status).toBe(409);
    expect(((await differs.json()) as { error: { message: string } }).error.message).toMatch(/differ/);
    const fromBanner = await post('/api/outside-links/take-over', { path: 'paper.md', by: ANA });
    expect(fromBanner.status).toBe(409);
    expect(((await fromBanner.json()) as { error: string }).error).toMatch(/differ/);
    expect((await post('/api/outside-links/take-over', { path: 'references.json', by: ANA })).status).toBe(404);
    // The same: kept in step here from now on.
    writeFileSync(join(dir, 'paper.md'), `---\ntitle: "Reading notes"\nzotero-note: ${NOTE}\nbibliography: references.json\n---\n\nAs argued [@okafor2020].\n`);
    git(dir, 'commit', '-q', '-am', 'The same');
    expect((await post('/api/outside-links/take-over', { path: 'paper.md', by: ANA })).status).toBe(200);
    expect(await links()).toEqual([expect.objectContaining({ path: 'paper.md', state: 'in-step' })]);
    // Taken over already: the Library's route says so too.
    const r = await post('/api/references/links/take-over', { path: 'paper.md', by: ANA });
    expect(r.status).toBe(200);
    expect(((await r.json()) as Links).links).toEqual([expect.objectContaining({ path: 'paper.md', state: 'in-step' })]);
    // And so: a change here goes to the note.
    writeFileSync(join(dir, 'paper.md'), `---\ntitle: "Reading notes"\nzotero-note: ${NOTE}\nbibliography: references.json\n---\n\nAs argued [@okafor2020], now from here.\n`);
    git(dir, 'commit', '-q', '-am', 'Changed here');
    expect(await links()).toEqual([expect.objectContaining({ state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual(['# Reading notes\n\nAs argued [@okafor2020], now from here.\n']);
  }, 30_000);

  it('names who linked a document, and only their Kuraa keeps it in step (0191)', async () => {
    const was = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-references-person-')), 'person.json');
    try {
      const me = await createPerson('Ana Lima');
      await start();
      await post('/api/credentials', { name: KEY_NAME, secret: KEY });
      const doc = () => readFileSync(join(dir, 'reading-notes.md'), 'utf8');
      type View = { path: string; source: string; what: string; name: string | null; both: boolean; by: { name: string; you: boolean } | null; keptHere: boolean; state: string; why?: string[] };
      const link = async () => ((await (await api('/api/outside-links?path=reading-notes.md')).json()) as { link: View | null }).link;

      // Linked: its header names the note and who linked it, by name and identity.
      await post('/api/references/note/link', { id: NOTE, folder: '', by: ANA });
      expect(doc()).toContain(`kuraa-reference-note: ${NOTE}\nkuraa-linked-by: "Ana Lima"\nkuraa-linked-by-id: "${me.id}"\n`);
      expect(await link()).toMatchObject({ source: 'Refs', label: 'Linked to Refs', about: 'A note in Refs (My Library)', name: null, both: true, by: { name: 'Ana Lima', you: true }, keptHere: true, state: 'in-step' });
      expect(((await (await api('/api/outside-links')).json()) as { links: View[] }).links.map((l) => l.path)).toEqual(['reading-notes.md']);
      expect(await (await api('/api/outside-links?path=paper.md')).json()).toEqual({ link: null });

      // Another person's link (as one synced from their computer, by a Kuraa from before 0207: who linked it by the
      // fields' names then): theirs to keep in step, not this one's.
      writeFileSync(join(dir, 'reading-notes.md'), doc().replace(`kuraa-linked-by: "Ana Lima"\nkuraa-linked-by-id: "${me.id}"`, 'linked-by: "Bo Chen"\nlinked-by-id: "Eother"'));
      git(dir, 'commit', '-q', '-am', 'From Bo');
      Object.assign(NOTE_NOW, { text: '# Reading notes\n\nAs argued [@okafor2020].\n\nIn Zotero.\n', version: 10 });
      await post('/api/outside-links/sync', {});
      expect(await link()).toMatchObject({ by: { name: 'Bo Chen', you: false }, keptHere: false, state: 'elsewhere', why: [expect.stringMatching(/Synced by Bo Chen’s Kuraa/)] });
      expect(doc()).not.toContain('In Zotero.');
      expect(NOTE_NOW.sent).toEqual([]);
      const taken = await post('/api/references/links/take-over', { path: 'reading-notes.md', by: ANA });
      expect(taken.status).toBe(403);
      expect(((await taken.json()) as { error: { message: string } }).error.message).toMatch(/Only Bo Chen, who linked it/);
      const banner = await post('/api/outside-links/take-over', { path: 'reading-notes.md', by: ANA });
      expect(banner.status).toBe(409);
      expect(((await banner.json()) as { error: string }).error).toMatch(/Only Bo Chen, who linked it/);

      // Unlinked by anyone who may change it: what it is linked to, and who linked it, gone; both stay.
      expect((await post('/api/outside-links/unlink', { path: 'reading-notes.md', by: ANA })).status).toBe(200);
      expect(doc()).not.toMatch(/reference-note|zotero-note|linked-by/);
      expect(await link()).toBeNull();
      expect((await post('/api/outside-links/unlink', { path: 'reading-notes.md', by: ANA })).status).toBe(404);
    } finally {
      await api(`/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE' }).catch(() => undefined);
      if (was === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = was;
    }
  }, 60_000);

  it('links a document of the workspace to a note there is already: the note’s text the document’s, the note unchanged', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nMy own text.\n');
    git(dir, 'commit', '-q', '-am', 'Mine');
    const r = await post('/api/references/note/link-document', { id: NOTE, path: 'paper.md', by: ANA });
    expect(r.status).toBe(200);
    const text = readFileSync(join(dir, 'paper.md'), 'utf8');
    expect(text).toContain(`kuraa-reference-note: ${NOTE}`);
    expect(text).toContain('As argued [@okafor2020].');
    expect(text).toMatch(/title: "?Reading notes"?/);
    expect(git(dir, 'log', '-2', '--format=%s')).toContain('Link paper.md to a note in Refs');
    // Its own text in its history; nothing sent to the note.
    expect(git(dir, 'show', 'HEAD~1:paper.md')).toContain('My own text.');
    expect(NOTE_NOW.sent).toEqual([]);
    const links = ((await (await post('/api/references/links/sync', {})).json()) as { links: { path: string; state: string }[] }).links;
    expect(links).toEqual([expect.objectContaining({ path: 'paper.md', state: 'in-step' })]);
    expect(NOTE_NOW.sent).toEqual([]);
  }, 30_000);

  it('adds a new note on an item from a document (it only adds), its title first, its citations by address; refused where it cannot be', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    await post('/api/references/cite', { item: ITEMS[1]!.id, by: ANA });
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\nbibliography: references.json\n---\n\nAs shown [@okafor2020].\n');
    ADDED.length = 0;
    const r = await post('/api/references/note/new', { item: ITEMS[0]!.id, file: 'paper.md', by: ANA });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { note: { title: string } }).note.title).toBe('Paper');
    expect(ADDED).toEqual([{ library: 'lib/1', parent: ITEMS[0]!.id, markdown: '# Paper\n\nAs shown [@okafor2020].\n', okafor: ITEMS[1]!.id, data: 'Borders' }]);

    // A group the key may not write in: refused, saying how to allow it.
    const group = await post('/api/references/note/new', { item: GROUP[0]!.id, file: 'paper.md', by: ANA });
    expect(group.status).toBe(403);
    expect(((await group.json()) as { error: { message: string } }).error.message).toMatch(/can’t add notes to Refuge group/);
    // What a note cannot hold: nothing sent, and why.
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nA footnote.[^1]\n\n[^1]: Here.\n');
    const cannot = await post('/api/references/note/new', { item: ITEMS[0]!.id, file: 'paper.md', by: ANA });
    expect(cannot.status).toBe(422);
    expect(((await cannot.json()) as { error: { message: string } }).error.message).toMatch(/Not sent to Refs: the document holds what a note cannot: a footnote/);
    // A document of nothing: nothing sent (an empty note is started from the item, 0239).
    writeFileSync(join(dir, 'paper.md'), '---\nbibliography: references.json\n---\n\n');
    const empty = await post('/api/references/note/new', { item: ITEMS[0]!.id, file: 'paper.md', by: ANA });
    expect(empty.status).toBe(422);
    expect(((await empty.json()) as { error: { message: string } }).error.message).toBe('Not sent to Refs: the document has no text.');
    expect(ADDED).toHaveLength(1);
  }, 30_000);

  it('starts an empty note on an item (0239), only where what is typed in it may go to the library', async () => {
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    ADDED.length = 0;
    // Editing My Library's notes from Kuraa off: refused, saying how to switch it on.
    const off = await post('/api/references/note/start', { item: ITEMS[0]!.id });
    expect(off.status).toBe(409);
    expect(((await off.json()) as { error: { message: string } }).error.message).toMatch(/Editing My Library’s notes is off/);
    // A group the key may not write in.
    const group = await post('/api/references/note/start', { item: GROUP[0]!.id });
    expect(group.status).toBe(403);
    expect(ADDED).toEqual([]);

    expect((await choose('refs', 'lib/1', { edits: true })).status).toBe(200);
    const r = await post('/api/references/note/start', { item: ITEMS[0]!.id });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { note: { id: string } }).note.id).toBe('http://refs.test/items/NEW1');
    expect(ADDED).toEqual([expect.objectContaining({ library: 'lib/1', parent: ITEMS[0]!.id, markdown: '' })]);
    // Nothing in the workspace.
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('adds to the bibliography a document names, and refuses one that is not a CSL JSON list', async () => {
    writeFileSync(join(dir, 'refs.json'), '[{"id": "smith1999", "type": "book", "title": "Old"}]\n');
    writeFileSync(join(dir, 'broken.json'), '{"not": "a list"}');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bibliographies');
    await start();
    await post('/api/credentials', { name: KEY_NAME, secret: KEY });
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'refs.json', by: ANA })).status).toBe(200);
    expect((JSON.parse(readFileSync(join(dir, 'refs.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['okafor2020', 'smith1999']);
    const bad = await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'broken.json', by: ANA });
    expect(bad.status).toBe(409);
    expect(readFileSync(join(dir, 'broken.json'), 'utf8')).toBe('{"not": "a list"}');
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: '.kuraa/x.json', by: ANA })).status).toBe(400);
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'paper.md', by: ANA })).status).toBe(400);
  }, 30_000);

  it('says why it cannot cite: no key here', async () => {
    await start();
    const r = await search('hall');
    expect(r.items).toEqual([]);
    expect(r.reason).toMatch(/Add your Refs key in Settings › Components › Library/);
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/HALL', by: ANA })).status).toBe(409);
  }, 30_000);

  it('uses nobody’s key on a host open to the network', async () => {
    await start({ managePerson: false });
    expect((await post('/api/credentials', { name: KEY_NAME, secret: KEY })).status).toBe(404);
    expect((await choose('refs', 'lib/1', { on: true })).status).toBe(404);
    // The person's libraries are not here at all (the Library's part for the person is not started on such a host).
    expect((await api('/api/references')).status).toBe(404);
    expect((await search('hall')).reason).toMatch(/open only on the computer running Kuraa/);
  }, 30_000);
});

// A second reference source beside the first (0196, step 10): a CSL JSON file on this computer. Searching, citing and
// the workspace's bibliography are the Library's, written against a source, not against Zotero: both are searched,
// each item cited from its own, each entry saying where it came from, and both listed as what the workspace cites.
describe('two reference sources, side by side', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const library = (path: string, b?: object) =>
    fetch(`${running.url}/api/features/library/${path}`, { ...(b ? { method: 'POST', body: JSON.stringify(b) } : {}), headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) } });

  beforeEach(async () => {
    forgetChoices();
    dir = mkdtempSync(join(tmpdir(), 'kuraa-two-sources-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nAs shown.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, managePerson: true, ...libraryHost({ feature: testRefs, manifest: TEST_REFS }, { feature: fileFeature, manifest: filePackage.kuraa }), run: { engines: [] } });
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('searches both, cites from each into one bibliography, and lists both as cited', async () => {
    // The file: an export of the person's own, outside the workspace.
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-csl-file-')), 'library.json');
    writeFileSync(file, JSON.stringify([
      { id: 'ngozi2021', type: 'book', title: 'Harbours of the Delta', author: [{ family: 'Ngozi', given: 'A.' }], issued: { 'date-parts': [[2021]] } },
      { id: 'hall1999', type: 'book', title: 'Older Harbours', author: [{ family: 'Hall', given: 'B.' }], issued: { 'date-parts': [[1999]] } },
    ]));
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: KEY_NAME, secret: KEY }) })).status).toBe(200);
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.references-file/file', secret: file }) })).status).toBe(200);
    // A path that is no CSL JSON file is refused, saying why.
    const bad = await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.references-file/file', secret: join(dir, 'paper.md') }) });
    expect(bad.status).toBe(422);

    // Searched together: each library's matches, the sources named.
    const found = await (await library('search?q=hall')).json() as { label: string; items: { id: string; key: string | null; library?: string }[] };
    expect(found.label).toBe('Refs, CSL JSON file');
    expect(found.items.map((i) => i.key)).toEqual(expect.arrayContaining(['hall2017city', 'hall1999']));

    // Cited from each: one bibliography, each entry saying where it came from.
    const fromFile = found.items.find((i) => i.key === 'hall1999')!;
    expect(await (await library('cite', { item: fromFile.id })).json()).toMatchObject({ key: 'hall1999', file: '.kuraa/references.json' });
    expect(await (await library('cite', { item: ITEMS[0]!.id })).json()).toMatchObject({ key: 'hall2017city' });
    const entries = JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as CslItem[];
    expect(entries.map((e) => [e.id, e.custom])).toEqual([
      ['hall1999', { 'csl-file': fromFile.id }],
      ['hall2017city', { refs: ITEMS[0]!.id }],
    ]);
    // Listed as cited, each from its own source, neither changed since.
    const cited = await (await library('cited')).json() as { cited: { key: string; source: string; changed: boolean | null }[] };
    expect(cited.cited.map((c) => [c.key, c.source, c.changed]).sort()).toEqual([['hall1999', 'csl-file', false], ['hall2017city', 'refs', false]]);
  }, 30_000);
});
