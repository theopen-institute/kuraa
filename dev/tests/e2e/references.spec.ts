// Reference libraries (decisions 0177, 0427), yours alone: your key added in its
// provider's page in Settings › Components (kept on this computer, never
// shown again), each library it reaches searched unless switched off in
// References' panel there, and
// typing @ offering their items below the document's own bibliography; taking
// one copies its entry into the workspace's own bibliography (0195:
// .kuraa/references.json, read with every document, named in no header, not in
// the file list), and cites it. A source of the test's own stands in for Zotero (a provider of References, with its
// own key, as Zotero's feature is), on a host of the test's own.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contribute, defineHost, type PersonContext } from '../../../contracts/host-kit/src/index.js';
import { REFERENCE_SOURCES, type ReferenceItem, type ReferenceSource } from '../../../components/references/src/contract.js';
import { pandocMarkdown } from '../../../components/format-pandoc/src/index.js';
import { SettingsStore, startHost, startHub, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { markdownToNote as toNote, noteTitle, noteToMarkdown as toMarkdown, roundTrip as tripOf, type NoteWriting } from '../../../components/references-zotero/src/note.js';
import { KEYS } from './env.js';
import { openTopic } from './settings.js';
import { showView } from './sidebar.js';
import { tinyPdf } from './pdfs.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

const KEY = 'good-key-1234';

const MINE: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALL', citationKey: null, notes: 1, files: [{ key: 'PDF00001', title: 'Full text', type: 'application/pdf', name: 'hall-2017.pdf', kind: 'stored' }, { key: 'LNK00001', title: 'Publisher’s page', type: '', name: null, kind: 'link', url: 'https://example.org/hall' }, { key: 'SNAP0001', title: 'Snapshot', type: 'text/html', name: 'hall.html', kind: 'stored' }], csl: { type: 'article-journal', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'Ann' }], issued: { 'date-parts': [[2017]] }, abstract: 'Not for the workspace.' } },
  { id: 'http://refs.test/items/OKAF', citationKey: 'okafor2020borders', collections: ['C1'], csl: { type: 'book', title: 'Borders', author: [{ family: 'Okafor', given: 'Ngozi' }], issued: { 'date-parts': [[2020]] } } },
];
const GROUP: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALE', citationKey: null, csl: { type: 'book', title: 'Harbours', author: [{ family: 'Hale', given: 'Bo' }], issued: { 'date-parts': [[2019]] } } },
  // More than a page of the list's: 120 more, which no search of the tests' finds.
  ...Array.from({ length: 120 }, (_, i): ReferenceItem => ({
    id: `http://refs.test/items/ZZ${String(i).padStart(3, '0')}`, citationKey: null,
    csl: { type: 'book', title: `Volume ${i}`, author: [{ family: `Zyx${String(i).padStart(3, '0')}`, given: 'Q' }], issued: { 'date-parts': [[1990]] } },
  })),
];
const OWN_ID = 'http://refs.test/items/OWNN';
const NOTE_ID = 'http://refs.test/items/NOTE';
/** The notes Zotero would have been sent. */
const ADDED_NOTES: { parent: string | null; html: string }[] = [];
/** Hall's PDF as it comes (0185): how often it was asked for, and its first half sent, the rest once `rest()` is called. */
const PDF_COMING = { asked: 0, rest: () => undefined as void };
const NOTE_HTML = `<div data-schema-version="9"><h1>Reading notes</h1><p>On <strong>refuge</strong>, as <span class="citation" data-citation="${encodeURIComponent(JSON.stringify({ citationItems: [{ uris: ['http://refs.test/items/OKAF'], locator: '12', label: 'page' }], properties: {} }))}">(Okafor, 2020, p. 12)</span> says.</p></div>`;
/** The note as Zotero has it now, changed by linking or by the test. */
const ZOTERO_NOTE = { html: NOTE_HTML, version: 4 };
/** A note started empty from Hall's page (0239), once it is: as Zotero has it now. */
const BLANK_ID = 'http://refs.test/items/BLANK';
const BLANK_NOTE = { made: false, html: '', version: 1 };
const LIBRARIES = [
  { id: 'lib/1', name: 'My Library', read: true, notes: true, write: true },
  { id: 'lib/2', name: 'Refuge group', read: true, notes: false, write: false },
];

/** Zotero's notes as Pandoc Markdown, through the real conversion, in the Pandoc format's own type (0426 H6). */
const noteToMarkdown = (html: string, keyOf: (uri: string) => string | null) => toMarkdown(pandocMarkdown, html, keyOf);
const markdownToNote = (markdown: string, w: NoteWriting) => toNote(pandocMarkdown, markdown, w);
const roundTrip = (html: string, keyOf: (uri: string) => string | null, w: NoteWriting) => tripOf(pandocMarkdown, html, keyOf, w);

/** The test's source, as its provider's person part contributes it (0427): its libraries reached with its own key. */
const sourceOf = (ctx: PersonContext): ReferenceSource => ({
  id: 'refs',
  label: 'Refs',
  description: 'A library of the test’s own.',
  account: async () => ((await ctx.credential('key'))?.secret === KEY ? { name: 'ana', libraries: LIBRARIES } : null),
  onAccount: (fn) => ctx.onCredentialsChange(fn),
  async open(library) {
    if ((await ctx.credential('key'))?.secret !== KEY) return null;
    const items = library === 'lib/1' ? MINE : GROUP;
    let updated: string | null = null;
    return {
      async update() { updated = new Date().toISOString(); },
      updated: () => updated,
      size: () => items.length,
      async search(text, limit) {
        const t = text.toLowerCase();
        return items.filter((i) => JSON.stringify(i.csl).toLowerCase().includes(t)).slice(0, limit);
      },
      async item(id) { return items.find((i) => i.id === id) ?? null; },
      // Hall's PDF, a real one of one page (0179).
      async file(item, key) { return item === MINE[0]!.id && key === 'PDF00001' ? { bytes: tinyPdf('Hello from the PDF'), type: 'application/pdf', name: 'hall-2017.pdf' } : null; },
      async fileStream(item, key) {
        // A page kept as it was (1155).
        if (key === 'SNAP0001') {
          const page = new TextEncoder().encode('<!doctype html><title>Hall</title><h1>Refuge, as it was</h1><script>document.body.textContent = "ran"</script>');
          return { type: 'text/html', name: 'hall.html', size: page.length, body: (async function* () { yield page; })() };
        }
        if (item !== MINE[0]!.id || key !== 'PDF00001') return null;
        PDF_COMING.asked++;
        const bytes = tinyPdf('Hello from the PDF');
        const rest = new Promise<void>((r) => (PDF_COMING.rest = r));
        const half = Math.floor(bytes.length / 2);
        return {
          type: 'application/pdf', name: 'hall-2017.pdf', size: bytes.length,
          body: (async function* () {
            yield bytes.slice(0, half);
            await rest;
            yield bytes.slice(half);
          })(),
        };
      },
      // What is marked on it there (1118): its first word highlighted, with a comment, and a note beside.
      async annotations(key) {
        return key !== 'PDF00001' ? [] : [
          { id: 'MARK0001', version: 1, kind: 'highlight' as const, page: 0, colour: '#5fb236', comment: 'Said twice.', text: 'Hello', rects: [[40, 95, 100, 120]] as [number, number, number, number][] },
          { id: 'MARK0002', version: 1, kind: 'note' as const, page: 0, colour: '#ffd400', comment: 'Compare with Okafor.', rects: [[300, 150, 320, 170]] as [number, number, number, number][] },
        ];
      },
      async collections() { return library === 'lib/1' ? [{ id: 'C1', name: 'Borderlands', parent: null, size: 1 }] : []; },
      async items(q) {
        const t = (q.text ?? '').toLowerCase();
        const found = items.filter((i) => (!q.collection || i.collections?.includes(q.collection)) && JSON.stringify(i.csl).toLowerCase().includes(t));
        return { total: found.length, items: found.slice(q.start, q.start + q.limit) };
      },
      // Hall's one note, read through the real conversion from Zotero's HTML.
      async notes(item) {
        // The group's one note, no item's (1155).
        if (library === 'lib/2' && item === null) return [{ id: OWN_ID, parent: null, title: 'On method', version: 1 }];
        if (library !== 'lib/1' || item !== MINE[0]!.id) return [];
        return [{ id: NOTE_ID, parent: item, title: 'Reading notes', version: 4 }, ...(BLANK_NOTE.made ? [{ id: BLANK_ID, parent: item, title: noteTitle(BLANK_NOTE.html), version: BLANK_NOTE.version }] : [])];
      },
      async note(id, keyOf) {
        if (library === 'lib/1' && id === BLANK_ID && BLANK_NOTE.made) {
          const read = noteToMarkdown(BLANK_NOTE.html, keyOf);
          return { note: { id, parent: MINE[0]!.id, title: noteTitle(BLANK_NOTE.html), version: BLANK_NOTE.version }, markdown: read.markdown, shown: read.shown, cites: read.cites, lost: read.lost, why: [] };
        }
        if (library === 'lib/2' && id === OWN_ID) {
          const read = noteToMarkdown('<div data-schema-version="9"><h1>On method</h1><p>Walk first.</p></div>', keyOf);
          return { note: { id, parent: null, title: 'On method', version: 1 }, markdown: read.markdown, shown: read.shown, cites: read.cites, lost: read.lost, why: [] };
        }
        if (library !== 'lib/1' || id !== NOTE_ID) return null;
        const read = noteToMarkdown(ZOTERO_NOTE.html, keyOf);
        const byKey = new Map(read.cites.map((u) => [keyOf(u), u] as const).filter((e): e is [string, string] => !!e[0]));
        const trip = roundTrip(ZOTERO_NOTE.html, keyOf, { uriOf: (k) => byKey.get(k) ?? null });
        return { note: { id, parent: MINE[0]!.id, title: 'Reading notes', version: ZOTERO_NOTE.version }, markdown: read.markdown, shown: read.shown, cites: read.cites, lost: read.lost, why: trip.why };
      },
      // A note changed, as Zotero does: only from the version it is at, through the real conversion.
      async updateNote(id, markdown, version, w) {
        const written = markdownToNote(markdown, w);
        if (written.cannot.length) return { cannot: written.cannot };
        if (id === BLANK_ID) {
          if (version !== BLANK_NOTE.version) return { changed: true };
          BLANK_NOTE.html = written.html;
          return { version: ++BLANK_NOTE.version };
        }
        if (version !== ZOTERO_NOTE.version) return { changed: true };
        ZOTERO_NOTE.html = written.html;
        ZOTERO_NOTE.version++;
        return { version: ZOTERO_NOTE.version };
      },
      // A new note, written through the real conversion: what Zotero would have been sent.
      async addNote(parent, markdown, w) {
        const written = markdownToNote(markdown, w);
        if (written.cannot.length) return { cannot: written.cannot };
        ADDED_NOTES.push({ parent, html: written.html });
        if (!markdown) {
          Object.assign(BLANK_NOTE, { made: true, html: '', version: 1 });
          return { note: { id: BLANK_ID, parent, title: '', version: 1 } };
        }
        return { note: { id: 'http://refs.test/items/NEW1', parent, title: 'Reading notes', version: 5 } };
      },
      close() {},
    };
  },
});

/** Its provider: a person's feature with its own key, contributing the source to References (0427 §3). */
const testRefs = defineHost({
  id: 'test-refs',
  credentials: [{
    name: 'key',
    label: 'API key',
    help: 'Any key the test knows.',
    async check({ secret }) {
      if (secret !== KEY) throw new Error('Refs did not accept this key.');
      return { credential: secret, account: { name: 'ana' } };
    },
  }],
  person: (ctx) => ({ contributes: [contribute(REFERENCE_SOURCES, sourceOf(ctx))] }),
});
const TEST_REFS = { id: 'test-refs', label: 'Refs', description: 'A library of the test’s own.', scope: 'person', settingsTopic: 'connections', onByDefault: true, host: './host.js', brings: { features: ['test-refs'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'references.sources': '1.0' } };
/** The key's name, as the core keeps it: its provider's credential. */
const KEY_NAME = 'features.test-refs/key';
const authorized = () => ({ authorization: `Bearer ${host.token}`, 'content-type': 'application/json' });
/** One library's choice changed, as References' panel changes it (0427): what the person chose, whole, given back changed. */
async function choose(source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }) {
  const { choices } = (await (await fetch(`${host.url}/api/features/references/sources`, { headers: authorized() })).json()) as { choices: Record<string, Record<string, object>> };
  const next = { ...choices, [source]: { ...choices[source], [library]: { ...choices[source]?.[library], ...change } } };
  await fetch(`${host.url}/api/features/references/choices`, { method: 'POST', headers: authorized(), body: JSON.stringify({ libraries: next }) });
}

let host: RunningHost;
let dir: string;

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-references-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nAs shown.\n');
  writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\n---\n\nOn borders.\n');
  writeFileSync(join(dir, 'memo.md'), '---\ntitle: Memo\n---\n\nTo be a note.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  host = await startHost({
    dir,
    managePerson: true,
    features: [...standardFeatures, testRefs], manifests: [...standardManifests, TEST_REFS],
    run: { engines: [], dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-references-data-')) },
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
});

test.afterAll(async () => {
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE', headers: { authorization: `Bearer ${host.token}` } }).catch(() => undefined);
  await host?.close();
});

test('a key added and its libraries switched under Components, and @ citing from them into the workspace’s bibliography', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();

  // Settings › Connections, the Library's card (1009): the source's key asked for there, References' panel beneath it saying
  // nothing of a source that has none.
  await openTopic(page, 'connections');
  const panel = page.getByTestId('feature-you-references');
  // The key, the provider's own, in the same card (the broker never holds it).
  const key = page.getByTestId('topic-card-library').getByTestId(`credential:${KEY_NAME}`);
  await key.getByTestId('credential-open').click();
  await expect(panel.getByTestId('references:refs')).toHaveCount(0);
  await key.getByTestId('credential-secret').fill('wrong-key-0000');
  await key.getByTestId('credential-keep').click();
  await expect(key).toContainText('Refs did not accept this key.');
  await key.getByTestId('credential-secret').fill(KEY);
  await key.getByTestId('credential-keep').click();
  await expect(key.getByTestId('credential-state')).toHaveText('ana');
  await expect(page.getByTestId('settings-window')).not.toContainText(KEY);

  // In the panel beneath it: every library it reaches on, its copy made on this computer.
  await expect(panel.getByTestId('references-on:lib/1')).toBeChecked();
  await expect(panel.getByTestId('references-on:lib/2')).toBeChecked();
  // Editing a library's notes from Kuraa: off until the person says (0191); only where the key may write notes.
  await expect(panel.getByTestId('references-edits:lib/1')).not.toBeChecked();
  await expect(panel.getByTestId('references-library:lib/2')).toContainText('Refuge group');
  await expect(panel.getByTestId('references-library:lib/2')).toContainText('121 items, updated');
  // The Library's page, in Components, has the same card (1027), the source's key in it.
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId('open-component-library').click();
  await expect(panel.getByTestId('references-on:lib/1')).toBeChecked();
  await expect(key.getByTestId('credential-state')).toHaveText('ana');
  await expect(page.getByTestId('component-keys')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // @ offers both libraries below the document's own bibliography (it has none yet), each match saying which it is in.
  await page.getByTestId('file:paper.md').click();
  const editor = page.getByTestId('editor');
  await editor.getByText('As shown.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' by @hal');
  const picker = page.getByTestId('citation-picker');
  await expect(picker.getByTestId('citation-library-heading')).toHaveText('From Refs');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toContainText('Hall (2017) The City as a Refuge');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toContainText('My Library');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toContainText('Refuge group');
  await page.keyboard.press('Enter');

  // Cited: a chip naming it, the entry in .kuraa/references.json (without its abstract), the header as it was.
  await expect(editor.getByTestId('citation')).toHaveText('Hall 2017');
  await expect.poll(() => (existsSync(join(dir, '.kuraa/references.json')) ? readFileSync(join(dir, '.kuraa/references.json'), 'utf8') : '')).toContain('"id": "hall2017"');
  const entries = JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as Record<string, unknown>[];
  expect(entries[0]).toMatchObject({ id: 'hall2017', title: 'The City as a Refuge', custom: { refs: 'http://refs.test/items/HALL' } });
  expect(entries[0]).not.toHaveProperty('abstract');
  await expect.poll(() => readFileSync(join(dir, 'paper.md'), 'utf8'), { timeout: 15_000 }).toBe('---\ntitle: Paper\n---\n\nAs shown. by @hall2017\n');
  // Nothing of the libraries in the workspace's settings.
  expect(existsSync(join(dir, 'references.json'))).toBe(false);
  // Not among the files.
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await expect(page.getByTestId('file:.kuraa/references.json')).toHaveCount(0);

  // Typed again: now the document's own entry, offered first; the library does not offer it again.
  await page.keyboard.type(' and @hal');
  await expect(picker.getByTestId('citation-option:hall2017')).toBeVisible();
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toHaveCount(0);
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toBeVisible();
  await page.keyboard.press('Escape');

  // The group switched off: no longer offered.
  await openTopic(page, 'connections');
  await page.getByTestId('references-on:lib/2').uncheck();
  await expect(page.getByTestId('references-on:lib/2')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await editor.getByText('As shown.', { exact: false }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' @hale');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toHaveCount(0);
  await page.waitForTimeout(400); // past the wait before the library is asked
  await expect(picker.getByTestId('citation-library-heading')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('the Library in the sidebar: a collection chosen, an item’s details, Cite at the cursor, and entries changed in Zotero updated when asked (step 2)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const call = (path: string, body: object) => fetch(`${host.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await call('/api/credentials', { name: KEY_NAME, secret: KEY });
  await choose('refs', 'lib/2', { on: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await page.getByTestId('file:notes.md').click();
  const editor = page.getByTestId('editor');
  await editor.getByText('On borders.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' See ');

  // The Library: one library at a time, its collections, its items.
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  await expect(library.getByTestId('library-total')).toHaveText('2 items');
  await library.getByTestId('library-collections-toggle').click();
  await library.getByTestId('library-collection:C1').click();
  await expect(library.getByTestId('library-total')).toHaveText('1 item');
  const okafor = library.getByTestId('library-item:http://refs.test/items/OKAF');
  await expect(okafor).toContainText('Okafor (2020)');
  // Its row clicked: the item, whole, in the main area (0179).
  await okafor.getByRole('button', { name: /Okafor/ }).click();
  const itemPage = page.getByTestId('item-page');
  await expect(itemPage.getByTestId('item-fields')).toContainText('Ngozi Okafor');
  await expect(itemPage.getByTestId('item-fields')).toContainText('Borderlands');
  await expect(okafor.getByRole('button', { name: /Okafor/ })).toHaveAttribute('aria-current', 'page');

  // Cite: back in the document last open, where its cursor was; the entry copied, the header as it was.
  await itemPage.getByTestId('item-cite').click();
  await expect.poll(() => readFileSync(join(dir, 'notes.md'), 'utf8'), { timeout: 15_000 }).toMatch(/^---\ntitle: Notes\n---\n\nOn borders\. See \[@okafor2020borders\] ?\n$/);
  await expect(editor.getByTestId('citation').last()).toHaveText('(Okafor 2020)');
  await expect(okafor.getByTestId('library-cited')).toHaveText('@okafor2020borders');
  await okafor.getByRole('button', { name: /Okafor/ }).click();
  // Where it is cited, the workspace by its name (0429): what the Library does goes into the open one.
  await expect(okafor.getByTestId('library-cited')).toHaveAttribute('title', `Cited as @okafor2020borders in ${(await page.getByTestId('sidebar-into-name').textContent())?.trim()}`);
  await expect(itemPage.getByTestId('item-cited-in')).toContainText(/Cited as @okafor2020borders in \S.*’s bibliography/);
  await expect(itemPage.getByTestId('item-cited-in')).not.toContainText('the workspace’s');

  // Changed in Zotero: said at the foot, written only when asked, its key kept.
  const was = MINE[1]!.csl;
  MINE[1]!.csl = { ...was, title: 'Borders, Revised' };
  try {
    await showView(page, 'files:files');
    await showView(page, 'library:library');
    await expect(library.getByTestId('library-changed')).toContainText('A cited entry has changed in Refs.');
    expect(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')).not.toContain('Revised');
    await library.getByTestId('library-update').click();
    await expect.poll(() => readFileSync(join(dir, '.kuraa/references.json'), 'utf8')).toContain('"title": "Borders, Revised"');
    expect(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')).toContain('"id": "okafor2020borders"');
    await expect(library.getByTestId('library-changed')).toHaveCount(0);
  } finally {
    MINE[1]!.csl = was;
  }

  // Dragged into the document (open again): cited where it lands, the key the workspace already has for it kept.
  await showView(page, 'files:files');
  await page.getByTestId('file:notes.md').click();
  await expect(editor).toContainText('On borders.');
  await showView(page, 'library:library');
  // As it was left (0429): the collections' tree open, the collection chosen there still chosen.
  await expect(library.getByTestId('library-collections-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(library.getByTestId('library-total')).toHaveText('1 item');
  await library.getByTestId('library-all').click();
  const hall = library.getByTestId('library-item:http://refs.test/items/HALL');
  await expect(hall).toBeVisible();
  const dt = await page.evaluateHandle(() => new DataTransfer());
  await hall.getByRole('button', { name: /Hall/ }).dispatchEvent('dragstart', { dataTransfer: dt });
  expect(await dt.evaluate((d) => d.getData('application/x-kuraa-reference'))).toBe('http://refs.test/items/HALL');
  const target = editor.locator('p', { hasText: 'On borders.' });
  const box = (await target.boundingBox())!;
  await target.dispatchEvent('drop', { dataTransfer: dt, clientX: box.x + 1, clientY: box.y + box.height / 2 });
  await expect.poll(() => readFileSync(join(dir, 'notes.md'), 'utf8'), { timeout: 15_000 }).toContain('[@hall2017]');
  expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toMatch(/\n\n.*\[@hall2017\].*\[@okafor2020borders\]/);
});

test('an item’s note listed in the Library, and opened in the workspace as a document of its own (step 3)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  const hall = library.getByTestId('library-item:http://refs.test/items/HALL');
  await hall.getByRole('button', { name: /Hall/ }).click();
  // Its notes, on its page: a row each, its title and what can be done with it (0239).
  const note = page.getByTestId('item-page').getByTestId('library-note:http://refs.test/items/NOTE');
  await expect(note).toContainText('Reading notes');
  await expect(note.getByRole('button')).toHaveText(['Edit', 'Link', 'Copy']);

  // Opened in the workspace: a copy, its citation by the key the workspace has, its title in its header.
  await note.getByTestId('library-note-copy').click();
  await expect(page.getByTestId('editor')).toContainText('refuge');
  await expect.poll(() => (existsSync(join(dir, 'reading-notes.md')) ? withoutId(readFileSync(join(dir, 'reading-notes.md'), 'utf8')) : ''))
    .toBe('---\ntitle: "Reading notes"\n---\n\nOn **refuge**, as [@okafor2020borders, p. 12] says.\n');

  // The document last open made a new note on the item, from its page (it only adds): as Zotero's editor saves
  // notes, its citation by address.
  await hall.getByRole('button', { name: /Hall/ }).click();
  await page.getByTestId('item-page').getByTestId('item-new-note').click();
  await expect.poll(() => ADDED_NOTES.length).toBe(1);
  expect(ADDED_NOTES[0]!.parent).toBe('http://refs.test/items/HALL');
  expect(ADDED_NOTES[0]!.html).toMatch(/^<div data-schema-version="8"[^>]*>\n<h1>Reading notes<\/h1>\n<p>On <strong>refuge<\/strong>, as <span class="citation" data-citation="/);
  expect(decodeURIComponent(/data-citation="([^"]+)"/.exec(ADDED_NOTES[0]!.html)![1]!)).toContain('"uris":["http://refs.test/items/OKAF"],"locator":"12","label":"page"');
});

test('a note linked into the workspace, kept in step both ways: a change in Zotero comes in, one typed here goes back (step 3)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  const hall = library.getByTestId('library-item:http://refs.test/items/HALL');
  const itemPage = page.getByTestId('item-page');
  const note = itemPage.getByTestId('library-note:http://refs.test/items/NOTE');
  const openNote = async () => {
    await hall.getByRole('button', { name: /Hall/ }).click();
  };
  await openNote();

  // Linked: a document of its own (beside the copy made before), its header naming the note; opened.
  await note.getByTestId('library-note-link').click();
  const file = join(dir, 'reading-notes-2.md');
  await expect.poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : '')).toContain(`kuraa-reference-note: ${NOTE_ID}`);
  await expect(page.getByTestId('editor')).toContainText('refuge');
  // Said above it, briefly (0191, 0236): what it is linked to, the rest on hovering; its item, a link to its page;
  // nothing to sync by hand, and no one else's to say.
  const banner = page.getByTestId('outside-link');
  await expect(banner.getByTestId('outside-link-to')).toHaveText('Linked to Refs');
  await expect(banner.getByTestId('outside-link-to')).toHaveAttribute('title', /^A note in Refs \(My Library\)\. Kept in sync with/);
  await expect(banner.getByTestId('outside-link-by')).toHaveCount(0);
  await expect(banner.getByTestId('outside-link-sync')).toHaveCount(0);
  await banner.getByTestId('outside-link-shown-at').click();
  await expect(itemPage).toBeVisible();
  await expect(note.getByRole('button')).toHaveText(['Edit', 'Open', 'Sync', 'Unlink']);
  await expect(note.getByTestId('library-linked')).toContainText('Linked to reading-notes-2.md:');
  await expect(note.getByTestId('library-link-state')).toHaveText('synced');

  // Changed in Zotero: in the document once kept in step.
  ZOTERO_NOTE.html = ZOTERO_NOTE.html.replace('</div>', '<p>Added in Zotero.</p></div>');
  ZOTERO_NOTE.version++;
  await note.getByTestId('library-sync').click();
  await expect.poll(() => readFileSync(file, 'utf8')).toContain('Added in Zotero.');

  // Typed here, back in the document (Back, 0192: the item's page was opened in its place): sent to Zotero once committed.
  await page.getByTestId('pane-back').click();
  await expect(page.getByTestId('editor')).toContainText('Added in Zotero.');
  const added = page.getByTestId('editor').locator('p', { hasText: 'Added in Zotero.' });
  await added.click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' And in Kuraa.');
  await expect(added).toHaveText('Added in Zotero. And in Kuraa.');
  await expect.poll(async () => {
    await fetch(`${host.url}/api/features/library/links/sync`, { method: 'POST', headers: { authorization: `Bearer ${host.token}` } });
    return ZOTERO_NOTE.html;
  }, { timeout: 20_000 }).toContain('<p>Added in Zotero. And in Kuraa.</p>');
  await openNote();
  await expect(note.getByTestId('library-link-state')).toHaveText('synced');
});

test('a note edited in place, in a window over the page: what is typed reaches Zotero, nothing in the workspace (step 3)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  // Editing My Library's notes from Kuraa switched on (0191).
  await choose('refs', 'lib/1', { edits: true });
  const filesBefore = execFileSync('git', ['ls-files'], { cwd: dir, encoding: 'utf8' });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  const hall = library.getByTestId('library-item:http://refs.test/items/HALL');
  await hall.getByRole('button', { name: /Hall/ }).click();
  const note = page.getByTestId('item-page').getByTestId('library-note:http://refs.test/items/NOTE');
  await note.getByTestId('library-note-edit').click();

  // The note in the core's editor, in Zotero only.
  const win = page.getByTestId('note-window');
  await expect(win.getByRole('heading', { name: 'Reading notes', level: 2 })).toBeVisible();
  await expect(win.getByTestId('note-state')).toHaveText('In Zotero');
  const editor = win.getByTestId('text-editor');
  await expect(editor).toContainText('refuge');
  await editor.locator('p').last().click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Typed in place.');
  await expect(win.getByTestId('note-state')).toHaveText('Not yet in Zotero');
  // Saved once typing rests: in Zotero.
  await expect.poll(() => ZOTERO_NOTE.html, { timeout: 15_000 }).toContain('Typed in place.');
  await expect(win.getByTestId('note-state')).toHaveText('In Zotero');
  // Nothing of it in the workspace.
  expect(execFileSync('git', ['ls-files'], { cwd: dir, encoding: 'utf8' })).toBe(filesBefore);
  await win.getByTestId('note-close').click();
  await expect(win).toBeHidden();
});

test('a note that is no item’s opens as a page of its own, and a saved web page as a page (1155)', async ({ page }) => {
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await choose('refs', 'lib/2', { on: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'Refuge group' });
  await library.getByTestId('library-collections-toggle').click();
  await library.getByTestId('library-own-notes').click();
  await library.getByTestId(`library-note:${OWN_ID}`).getByTestId('library-note-open').click();
  const own = page.getByTestId('note-page');
  await expect(own.getByRole('heading', { name: 'On method', level: 2 })).toBeVisible();
  await expect(own.getByTestId('text-editor')).toContainText('Walk first.');

  // An item's snapshot, from its page: drawn, nothing in it run.
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  await library.getByTestId('library-item:http://refs.test/items/HALL').getByRole('button', { name: /Hall/ }).click();
  await page.getByTestId('item-page').getByTestId('item-show:SNAP0001').click();
  await expect(page.frameLocator('[data-testid="webpage-frame"]').getByRole('heading')).toHaveText('Refuge, as it was');
});

test('a new note started from an item’s page (0239): empty in Zotero, opened in place, what is typed reaching it, then its title in the list', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await choose('refs', 'lib/1', { edits: true });
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await showView(page, 'library:library');
    const library = page.getByTestId('library-view');
    await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
    await library.getByTestId('library-item:http://refs.test/items/HALL').getByRole('button', { name: /Hall/ }).click();
    const item = page.getByTestId('item-page');
    const before = ADDED_NOTES.length;
    await item.getByTestId('item-start-note').click();

    // Added empty, as Zotero's own New Note makes one, and opened to be written, nothing said against it.
    await expect.poll(() => ADDED_NOTES.length).toBe(before + 1);
    expect(ADDED_NOTES.at(-1)).toEqual({ parent: 'http://refs.test/items/HALL', html: '' });
    const win = page.getByTestId('note-window');
    await expect(win.getByRole('heading', { name: 'Untitled note', level: 2 })).toBeVisible();
    await expect(win.getByTestId('note-state')).toHaveText('In Zotero');
    await expect(win.getByTestId('note-why')).toHaveCount(0);
    await expect(win.getByTestId('note-rewritten')).toHaveCount(0);
    const editor = win.getByTestId('text-editor');
    await expect(editor).toHaveAttribute('contenteditable', 'true');
    // No title line: a note has no header to write one to; its first line is its title, as Zotero names it.
    await expect(win.locator('.editor-title-block')).toBeHidden();
    await page.keyboard.type('Fleeting thoughts');
    await expect(win.getByRole('heading', { level: 2 })).toHaveText('Fleeting thoughts');
    // ↑ from the first line goes nowhere hidden: what is typed next is in the note, at its start. Where on the line ↑
    // leaves the caret is the engine's: Chromium, in a paragraph made empty with dir=auto (0274) and typed into, takes
    // the line's start for its end (Linux's ↑ there, a Mac's ⌘← again), so to the document's start, which is the note's.
    await page.keyboard.press(KEYS.lineStart);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press(KEYS.docStart);
    await page.keyboard.type('Two ');
    await expect(win.getByRole('heading', { level: 2 })).toHaveText('Two Fleeting thoughts');
    await expect.poll(() => BLANK_NOTE.html, { timeout: 15_000 }).toContain('<p>Two Fleeting thoughts</p>');
    await expect(win.getByTestId('note-state')).toHaveText('In Zotero');

    // Closed: in the list by the title it was given, a row like the other.
    await win.getByTestId('note-close').click();
    const row = item.getByTestId(`library-note:${BLANK_ID}`);
    await expect(row).toContainText('Two Fleeting thoughts');
    await expect(row.getByRole('button')).toHaveText(['Edit', 'Link', 'Copy']);
  } finally {
    Object.assign(BLANK_NOTE, { made: false, html: '', version: 1 });
  }
});

test('an item, whole, in the main area: its details, abstract, notes and files, nothing fetched; its PDF in its place, or a tab of its own, how far it has come shown as it comes (0179, 0185, 0192)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  const hall = library.getByTestId('library-item:http://refs.test/items/HALL');
  await hall.getByRole('button', { name: /Hall/ }).click();

  const item = page.getByTestId('item-page');
  await expect(item.getByRole('heading', { name: 'The City as a Refuge', level: 1 })).toBeVisible();
  await expect(item.getByTestId('item-fields')).toContainText('Ann Hall');
  await expect(item.getByTestId('item-fields')).toContainText('2017');
  await expect(item.getByTestId('item-abstract')).toHaveText('Not for the workspace.');
  await expect(item.getByTestId('library-note:http://refs.test/items/NOTE')).toBeVisible();
  // Its files: the PDF kept at the library, and a web page.
  await expect(item.getByTestId('item-file:PDF00001')).toContainText('Full text');
  await expect(item.getByTestId('item-file:LNK00001').getByRole('link', { name: 'Open' })).toHaveAttribute('href', 'https://example.org/hall');
  // Open in… (1152) is only where the host, or the device, opens files: this one does not.
  await expect(item.getByTestId('item-save:PDF00001')).toBeVisible();
  await expect(item.getByTestId('item-open-in:PDF00001')).toHaveCount(0);
  // Its PDF neither shown nor fetched until asked for.
  await expect(page.getByTestId('pdf-view')).toHaveCount(0);
  const asked = PDF_COMING.asked;

  // Asked for: in the item's place (0192), how far it has come shown as it comes, then drawn by pdf.js.
  await item.getByTestId('item-open-pdf').click();
  const file = page.getByTestId('file-page');
  await expect(file.getByTestId('file-progress-text')).toContainText('Fetching from Refs…');
  await expect(file.getByTestId('file-progress-text')).toContainText(/ of [\d.]+ (B|KB)\s*\((49|50)%\)/);
  expect(PDF_COMING.asked).toBe(asked + 1);
  PDF_COMING.rest();
  const pdf = file.getByTestId('pdf-view');
  await expect(pdf.getByTestId('pdf-pages')).toHaveText('1 page');
  await expect(pdf.getByTestId('pdf-page:1').locator('canvas')).toBeVisible();
  await expect(pdf.getByTestId('pdf-page:1').locator('.textLayer')).toContainText('Hello from the PDF');
  await expect(page.getByTestId('tab-strip')).toBeHidden();
  // What is marked on it at its library, over it (1118): the highlight on its word, a comment opened by its button.
  const mark = pdf.getByTestId('file-mark:MARK0001');
  await expect(mark).toBeVisible();
  const [onPage, box] = [(await pdf.getByTestId('pdf-page:1').locator('canvas').boundingBox())!, (await mark.boundingBox())!];
  expect((box.x - onPage.x) / onPage.width).toBeCloseTo(0.1, 1);
  expect((box.y - onPage.y) / onPage.height).toBeCloseTo(0.4, 1);
  await expect(pdf.getByTestId('file-mark:MARK0002')).toHaveCount(0);
  await pdf.getByTestId('file-mark-comment:MARK0002').click();
  await expect(page.getByTestId('file-mark-said')).toHaveText('Compare with Okafor.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('file-mark-said')).toHaveCount(0);

  // Back: the item again.
  await page.getByTestId('pane-back').click();
  await expect(item.getByRole('heading', { name: 'The City as a Refuge', level: 1 })).toBeVisible();
  await expect(file).toHaveCount(0);

  // From its row in the list too (1131), offered only where there is one; the row marked while it is shown.
  await expect(library.getByTestId('library-pdf')).toHaveCount(1);
  await hall.getByTestId('library-pdf').click();
  await expect(file).toBeVisible();
  await expect(hall).toHaveClass(/library-item-open/);
  await page.getByTestId('pane-back').click();
  await expect(item.getByRole('heading', { name: 'The City as a Refuge', level: 1 })).toBeVisible();

  // ⌘-click (Ctrl elsewhere): the PDF in a tab of its own; the item's tab still there.
  await item.getByTestId('item-open-pdf').click({ modifiers: ['ControlOrMeta'] });
  await expect(page.getByTestId('tab:hall-2017.pdf · A file of your library')).toBeVisible();
  await page.getByTestId('tab:The City as a Refuge · An item of your library').click();
  await expect(item.getByRole('heading', { name: 'The City as a Refuge', level: 1 })).toBeVisible();

  // A document opened: in the item's place; the PDF's tab stays.
  await showView(page, 'files:files');
  await page.getByTestId('file:memo.md').click();
  await expect(item).toHaveCount(0);
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('tab:hall-2017.pdf · A file of your library')).toBeVisible();

  // A passage of it quoted (1117), its reference known: put where the cursor was, cited into the bibliography.
  await page.getByTestId('editor').getByText('To be a note.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.getByTestId('tab:hall-2017.pdf · A file of your library').click();
  const words = page.getByTestId('file-page').getByTestId('pdf-page:1').locator('.textLayer span', { hasText: 'Hello from the PDF' }).first();
  // The rest of it sent, where it is asked for again.
  await expect(async () => {
    PDF_COMING.rest();
    await expect(words).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await words.evaluate((span) => {
    const r = document.createRange();
    r.setStart(span.firstChild!, 0);
    r.setEnd(span.firstChild!, 'Hello from'.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r);
    span.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await words.click({ button: 'right', position: { x: 6, y: 6 } });
  await page.getByTestId('pdf-quote').click();
  await expect.poll(() => readFileSync(join(dir, 'memo.md'), 'utf8'), { timeout: 15_000 }).toMatch(/To be a note\. “Hello from” \[@\S+, p\. 1\]/);
});

test('a library item’s PDF opened in another app, where the host opens files: a copy of it, by its own name (1152)', async ({ page }) => {
  // As a host on this computer answers: what is kept to open, and the apps. Nothing is opened here.
  const kept: (string | null)[] = [];
  const opened: string[] = [];
  const COPY = `${'ab'.repeat(8)}/hall-2017.pdf`;
  await page.route('**/api/workspace', async (r) => {
    const was = await r.fetch();
    await r.fulfill({ response: was, json: { ...(await was.json()), opensFiles: true } });
  });
  await page.route('**/api/open-copy*', async (r) => {
    kept.push(new URL(r.request().url()).searchParams.get('name'));
    await r.fulfill({ json: { copy: COPY } });
  });
  // What is sent is read in the page: in WebKit, Playwright does not see a Blob sent (the host does).
  await page.addInitScript(() => {
    const sends = window.fetch.bind(window);
    window.fetch = async (to, o) => {
      if (String(to instanceof Request ? to.url : to).includes('/api/open-copy')) sessionStorage.setItem('sent', (await new Response(o?.body).text()).slice(0, 5));
      return sends(to, o);
    };
  });
  await page.route('**/api/open-file*', async (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (r.request().method() === 'POST') opened.push(`${q.get('copy')} in ${q.get('app')}`);
    await r.fulfill({ json: { how: 'app', apps: [{ id: '/Reader.app', name: 'Reader', default: true }], chooser: false, others: false } });
  });
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  await library.getByTestId('library-item:http://refs.test/items/HALL').getByRole('button', { name: /Hall/ }).click();
  await page.getByTestId('item-page').getByTestId('item-open-in:PDF00001').click();
  const dialog = page.getByTestId('open-in-dialog');
  // The rest of it sent, where the library still has it coming.
  await expect(async () => {
    PDF_COMING.rest();
    await expect(dialog.getByRole('heading')).toHaveText('Open “hall-2017.pdf” in', { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await dialog.getByTestId('open-in-app:Reader').click();
  await expect(dialog).toHaveCount(0);
  expect(kept).toEqual(['hall-2017.pdf']);
  expect(await page.evaluate(() => sessionStorage.getItem('sent'))).toBe('%PDF-');
  expect(opened).toEqual([`${COPY} in /Reader.app`]);
});

test('an item read beside the Library goes along when another workspace is chosen from Into ▾, and stays in the one left; chosen from the header’s menu, it does not (0605)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-references-into-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: [...standardFeatures, testRefs], manifests: [...standardManifests, TEST_REFS], timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 } },
  });
  try {
    const thesis = await hub.hub.create('Thesis');
    const field = await hub.hub.create('Field');
    const spare = await hub.hub.create('Spare');
    const added = await fetch(`${hub.url}/w/${thesis.id}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
    expect(added.ok).toBe(true);
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ana%20Lima&email=ana%40example.org`);
    const name = page.getByTestId('workspace-name');
    const menu = page.getByTestId('context-menu');
    await page.getByTestId('workspace-switcher').click();
    await menu.getByTestId(`workspace:${thesis.id}`).click();
    await expect(name).toHaveText('Thesis');

    // Hall's item, whole, in the main area, read beside the Library.
    await showView(page, 'library:library');
    const library = page.getByTestId('library-view');
    await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
    await library.getByTestId('library-item:http://refs.test/items/HALL').getByRole('button', { name: /Hall/ }).click();
    const item = page.getByTestId('item-page');
    const heading = item.getByRole('heading', { name: 'The City as a Refuge', level: 1 });
    await expect(heading).toBeVisible();

    // Into ▾ Field: Field's panes, the item still in front of you, the Library still shown.
    await page.getByTestId('sidebar-into-switcher').click();
    await menu.getByTestId(`workspace:${field.id}`).click();
    await expect(page.getByTestId('sidebar-into-name')).toHaveText('Field');
    await expect(name).toHaveText('Library');
    await expect(heading).toBeVisible();

    // Into ▾ Thesis again: kept in the one left too.
    await page.getByTestId('sidebar-into-switcher').click();
    await menu.getByTestId(`workspace:${thesis.id}`).click();
    await expect(page.getByTestId('sidebar-into-name')).toHaveText('Thesis');
    await expect(heading).toBeVisible();

    // The header's menu: a change of workspace, its panes as they were (none open in Spare), nothing carried.
    await page.getByTestId('workspace-switcher').click();
    await menu.getByTestId(`workspace:${spare.id}`).click();
    await expect(name).toHaveText('Spare');
    await expect(page.getByTestId('library-view')).toHaveCount(0);
    await expect(item).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('the Library’s list goes on as it is scrolled: the next page asked for as its end comes near (0179)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const call = (path: string, body: object) => fetch(`${host.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await call('/api/credentials', { name: KEY_NAME, secret: KEY });
  await choose('refs', 'lib/2', { on: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'Refuge group' });
  await expect(library.getByTestId('library-total')).toHaveText('121 items');
  const rows = library.locator('[data-testid^="library-item:"]');
  await expect(rows).toHaveCount(50);
  // Scrolled to its end: the next page, and the one after, with no button pressed.
  const list = library.getByTestId('library-items');
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(rows).toHaveCount(100);
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(rows).toHaveCount(121);
  await expect(library.getByTestId('library-end')).toHaveCount(0);
});

test('the Library is yours (0429): the library, how far down and what is typed, as they were when it is drawn again (another view shown, as a workspace switched does) and after a reload', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const call = (path: string, body: object) => fetch(`${host.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await call('/api/credentials', { name: KEY_NAME, secret: KEY });
  await choose('refs', 'lib/2', { on: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'Refuge group' });
  const rows = library.locator('[data-testid^="library-item:"]');
  const list = library.getByTestId('library-items');
  await expect(rows).toHaveCount(50);
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(rows).toHaveCount(100);
  const at = await list.evaluate((el) => {
    el.scrollTop = 1200;
    return el.scrollTop;
  });
  expect(at).toBeGreaterThan(0);

  // Another view, and back: the view taken down and drawn again, as it was, all hundred rows there and as far down.
  // (Its pages are the page's cache's, 0524, asked again as it is drawn: the first for as many as were shown, so the
  // rest of the library may come after them.)
  await showView(page, 'files:files');
  await expect(library).toHaveCount(0);
  await showView(page, 'library:library');
  await expect(library.getByTestId('library-choose').locator('option:checked')).toHaveText('Refuge group');
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(100);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(at);

  // What is typed: kept, after a reload too, with the library.
  await library.getByTestId('library-search').fill('Zyx01');
  await expect(rows).toHaveCount(10);
  await page.reload();
  await expect(library.getByTestId('library-search')).toHaveValue('Zyx01');
  await expect(library.getByTestId('library-choose').locator('option:checked')).toHaveText('Refuge group');
  await expect(rows).toHaveCount(10);
});

test('the Library without a key, or with every library off, links to where that is set: Settings › Connections, References’ panel in the Library’s card (0183, 0427, 1009)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE', headers: { authorization: `Bearer ${host.token}` } });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await expect(library.getByTestId('library-empty')).toHaveText('Add your Refs key in Settings › Connections.');

  // The link: Settings at Connections, the Library's card, where Refs' key is asked for.
  await library.getByTestId('library-open-settings').click();
  const panel = page.getByTestId('feature-you-references');
  await expect(page.getByTestId('settings-tab-connections')).toHaveAttribute('aria-current', 'page');
  const key = page.getByTestId('topic-card-library').getByTestId(`credential:${KEY_NAME}`);
  await key.getByTestId('credential-open').click();
  await key.getByTestId('credential-secret').fill(KEY);
  await key.getByTestId('credential-keep').click();
  await expect(key.getByTestId('credential-state')).toHaveText('ana');

  // Every library switched off there: the Library says so, its link going back to the same place.
  await panel.getByTestId('references-on:lib/1').uncheck();
  await panel.getByTestId('references-on:lib/2').uncheck();
  await expect(panel.getByTestId('references-on:lib/2')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
  await expect(library.getByTestId('library-empty')).toHaveText('All your libraries are off in Settings › Connections.');
  await library.getByTestId('library-open-settings').click();
  await panel.getByTestId('references-on:lib/1').check();
  await panel.getByTestId('references-on:lib/2').check();
  await expect(panel.getByTestId('references-on:lib/2')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(library.getByTestId('library-choose')).toBeVisible();
});

/** The note (as the test's Zotero has it now) opened in place, in its window. */
async function editInPlace(page: Page) {
  await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: KEY_NAME, secret: KEY }) });
  await choose('refs', 'lib/1', { edits: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  await library.getByTestId('library-item:http://refs.test/items/HALL').getByRole('button', { name: /Hall/ }).click();
  const note = page.getByTestId('item-page').getByTestId('library-note:http://refs.test/items/NOTE');
  await note.getByTestId('library-note-edit').click();
  const win = page.getByTestId('note-window');
  return { win, editor: win.getByTestId('text-editor') };
}

test('a note from an older editor of Zotero’s, edited in place: saying its form goes, saved as Zotero writes notes now, its bold kept (0234)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const was = { ...ZOTERO_NOTE };
  // As Zotero 5 kept a note brought in from Evernote: no schema version, divs for paragraphs, bold by its style.
  ZOTERO_NOTE.html = '<div class="zotero-note znv1"><div><strong>Reading notes</strong></div><div> </div><div><span style="font-weight: bold;">## 1 - Everything</span></div><div>Writing does not begin with a blank page.</div></div>';
  try {
    const { win, editor } = await editInPlace(page);
    await expect(editor).toContainText('blank page');
    await expect(win.getByTestId('note-why')).toHaveCount(0);
    await expect(win.getByTestId('note-rewritten')).toHaveText('A note written by an older editor of Zotero’s: saving may change its layout, as editing it in Refs does.');
    await expect(editor).toHaveAttribute('contenteditable', 'true');
    await editor.getByText('blank page').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' Typed in place.');
    await expect(win.getByTestId('note-state')).toHaveText('Not yet in Zotero');
    await expect.poll(() => ZOTERO_NOTE.html, { timeout: 15_000 }).toContain('Typed in place.');
    await expect(win.getByTestId('note-state')).toHaveText('In Zotero');
    expect(ZOTERO_NOTE.html).toMatch(/^<div data-schema-version="\d+">/);
    expect(ZOTERO_NOTE.html).toContain('<p><strong>## 1 - Everything</strong></p>');
    expect(ZOTERO_NOTE.html).toContain('<p>Writing does not begin with a blank page. Typed in place.</p>');
  } finally {
    Object.assign(ZOTERO_NOTE, was);
  }
});

test('a note opened in place read-only, saying why; Backspace in it never takes the window back a page (the desktop app went back to its starting page)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const was = { ...ZOTERO_NOTE };
  // Saved by a Zotero later than Kuraa knows: read-only.
  ZOTERO_NOTE.html = '<div data-schema-version="11"><p><strong>Reading notes</strong></p><p>Writing does not begin with a blank page.</p></div>';
  try {
    const { win, editor } = await editInPlace(page);
    await expect(editor).toContainText('blank page');
    await expect(win.getByTestId('note-why')).toContainText('a version of Zotero’s editor this does not know (11)');
    await expect(win.getByTestId('note-rewritten')).toHaveCount(0);
    await expect(editor).toHaveAttribute('contenteditable', 'false');

    // What became of each Backspace once the whole page had it: prevented, so WebKit does not go back.
    await page.evaluate(() => {
      const seen: boolean[] = ((window as unknown as { backspaces: boolean[] }).backspaces = []);
      window.addEventListener('keydown', (e) => void (e.key === 'Backspace' && seen.push(e.defaultPrevented)));
    });
    await editor.getByText('blank page').click();
    await page.keyboard.press('Backspace');
    await expect.poll(() => page.evaluate(() => (window as unknown as { backspaces: boolean[] }).backspaces)).toEqual([true]);
    await expect(editor).toContainText('blank page.');
    await expect(win).toBeVisible();
  } finally {
    Object.assign(ZOTERO_NOTE, was);
  }
});

test('a Khaani project tied to a group (0600): New reading response finds and links its items alone, the group named beside its label and chosen in Settings', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const api = (path: string, init: RequestInit = {}) => fetch(`${host.url}${path}`, { ...init, headers: authorized() });
  expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: KEY_NAME, secret: KEY }) })).status).toBe(200);
  await choose('refs', 'lib/1', { on: true });
  await choose('refs', 'lib/2', { on: true });
  const by = { name: 'Ana Lima', email: 'ana@example.org', color: '#123456' };
  expect((await api('/api/features/khaani', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
  const file = join(dir, 'study', '.kuraa-khaani.yml');
  for (const [path, content] of [['study/.kuraa-khaani.yml', '# Kuraa Khaani project\nlibrary:\n  source: refs\n  id: lib/2\n  name: Refuge group\n'], ['study/aims.md', '# Aims\n']]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  }
  // Named by its title's slug, as New file names one (0270): lower case, which a Mac's disk would not tell apart.
  const made = join(dir, 'study', 'Reading responses', 'harbours.md');
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await page.getByTestId('folder:study').click();
    const field = page.getByTestId('khaani-quick-reading');
    const library = page.getByTestId('khaani-quick-reading-library');
    await expect(library).toHaveText('Refuge group');

    // The group's items alone: Hale's, not Hall's in My Library.
    await field.fill('ha');
    await expect(page.getByTestId('khaani-quick-reading-match:0')).toContainText('Harbours');
    await expect(page.getByTestId('khaani-quick-reading-match:1')).toHaveCount(0);

    // Its name opens Settings at Kuraa Khaani, where each project's library is chosen: every library first, then the
    // writer's own, then the rest by name. Untied: every library; tied again, the project's file saying so.
    await library.click();
    await expect(page.getByTestId('component-page:khaani')).toBeVisible();
    const chooser = page.getByTestId('khaani-library:study');
    await expect(chooser).toHaveValue('refs:lib/2');
    await expect(chooser.locator('option')).toHaveText(['Every library of yours', 'My Library', 'Refuge group']);
    await chooser.selectOption('*');
    await expect.poll(() => readFileSync(file, 'utf8')).not.toContain('library:');
    await page.getByTestId('settings-close').click();
    await expect(library).toHaveText('Every library of yours');
    await field.fill('hal');
    await expect(page.getByTestId('khaani-quick-reading-match:1')).toBeVisible();
    await library.click();
    await chooser.selectOption({ label: 'Refuge group' });
    await expect.poll(() => readFileSync(file, 'utf8')).toContain('id: lib/2');
    await page.getByTestId('settings-close').click();
    await expect(library).toHaveText('Refuge group');

    // Switched off here: none of the others instead, and why.
    await choose('refs', 'lib/2', { on: false });
    await field.fill('');
    await field.fill('hal');
    await expect(page.getByTestId('khaani-quick-reading-reason')).toContainText('“Refuge group” is switched off');
    await expect(page.getByTestId('khaani-quick-reading-match:0')).toHaveCount(0);
    await choose('refs', 'lib/2', { on: true });

    // Chosen: the reading response reads the group's item.
    await field.fill('');
    await field.fill('harb');
    await page.getByTestId('khaani-quick-reading-match:0').click();
    await expect(page.getByTestId('editor').locator('.editor-title')).toHaveText('Harbours');
    await expect.poll(() => (existsSync(made) ? readFileSync(made, 'utf8') : '')).toContain('source: http://refs.test/items/HALE');
  } finally {
    await api('/api/features/khaani', { method: 'PATCH', body: JSON.stringify({ on: false, by }) });
    await choose('refs', 'lib/2', { on: true });
  }
});
