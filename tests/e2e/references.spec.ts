// Reference libraries (decision 0173), yours alone: your key added in the
// source's subpanel under Settings › Components (kept on this computer, never
// shown again), each library it reaches searched unless switched off there, and
// typing @ offering their items below the document's own bibliography; taking
// one copies its entry into references.json, names that file in the header, and
// cites it. A source of the test's own stands in for Zotero, on a host of the
// test's own.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineRunComponent, type ReferenceItem, type ReferenceSource } from '../../packages/run-kit/src/index.js';
import { startHost, type RunningHost } from '../../packages/host/src/index.js';
import { standardFeatures } from '../../packages/features/src/index.js';
import { openComponents } from './settings.js';

const KEY = 'good-key-1234';
const MINE: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALL', citationKey: null, csl: { type: 'article-journal', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'Ann' }], issued: { 'date-parts': [[2017]] }, abstract: 'Not for the workspace.' } },
  { id: 'http://refs.test/items/OKAF', citationKey: 'okafor2020borders', collections: ['C1'], csl: { type: 'book', title: 'Borders', author: [{ family: 'Okafor', given: 'Ngozi' }], issued: { 'date-parts': [[2020]] } } },
];
const GROUP: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALE', citationKey: null, csl: { type: 'book', title: 'Harbours', author: [{ family: 'Hale', given: 'Bo' }], issued: { 'date-parts': [[2019]] } } },
];
const LIBRARIES = [
  { id: 'lib/1', name: 'My Library', read: true, notes: false, write: false },
  { id: 'lib/2', name: 'Refuge group', read: true, notes: false, write: false },
];

const source: ReferenceSource = {
  id: 'refs',
  label: 'Refs',
  description: 'A library of the test’s own.',
  credential: { label: 'API key', help: 'Any key the test knows.' },
  async connect(credential) {
    if (credential !== KEY) throw new Error('Refs did not accept this key.');
    return { name: 'ana', libraries: LIBRARIES };
  },
  open(_credential, library) {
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
      async collections() { return library === 'lib/1' ? [{ id: 'C1', name: 'Borderlands', parent: null, size: 1 }] : []; },
      async items(q) {
        const t = (q.text ?? '').toLowerCase();
        const found = items.filter((i) => (!q.collection || i.collections?.includes(q.collection)) && JSON.stringify(i.csl).toLowerCase().includes(t));
        return { total: found.length, items: found.slice(q.start, q.start + q.limit) };
      },
      close() {},
    };
  },
};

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
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  host = await startHost({
    dir,
    managePerson: true,
    features: standardFeatures,
    run: { engines: [], components: [defineRunComponent({ name: 'test-refs', references: [source] })], dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-references-data-')) },
    staticDir: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
});

test.afterAll(async () => {
  await fetch(`${host.url}/api/references/key?source=refs`, { method: 'DELETE', headers: { authorization: `Bearer ${host.token}` } }).catch(() => undefined);
  await host?.close();
});

test('a key added and its libraries switched under Components, and @ citing from them into the workspace’s bibliography', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();

  // Settings › Components › Reference libraries: a row of its own, its settings in a subpanel.
  await openComponents(page, 'references');
  await expect(page.getByTestId('component-references:refs')).toContainText('Your key: not added.');
  await page.getByTestId('references-settings:refs').click();
  const panel = page.getByTestId('subpanel-references:refs');
  await panel.getByTestId('references-key').fill('wrong-key-0000');
  await panel.getByTestId('references-connect').click();
  await expect(panel).toContainText('Refs did not accept this key.');
  await panel.getByTestId('references-key').fill(KEY);
  await panel.getByTestId('references-connect').click();
  await expect(panel.getByTestId('references-account')).toContainText('the key of ana');
  await expect(page.getByTestId('settings-window')).not.toContainText(KEY);

  // Every library it reaches on, its copy made on this computer.
  await expect(panel.getByTestId('references-on:lib/1')).toBeChecked();
  await expect(panel.getByTestId('references-on:lib/2')).toBeChecked();
  await expect(panel.getByTestId('references-library:lib/2')).toContainText('Refuge group');
  await expect(panel.getByTestId('references-library:lib/2')).toContainText('1 item on this computer');
  await page.getByTestId('subpanel-back').click();
  await expect(page.getByTestId('component-references:refs')).toContainText('Your key: ana; 2 of 2 libraries searched.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // @ offers both libraries below the document's own bibliography (it has none yet), each match saying which it is in.
  await page.getByTestId('file:paper.md').click();
  const editor = page.getByTestId('editor');
  await editor.getByText('As shown.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' by @hal');
  const picker = page.getByTestId('citation-picker');
  await expect(picker.getByTestId('citation-library-heading')).toHaveText('From Refs');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toContainText('Hall (2017) The City as a Refuge');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toContainText('My Library');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toContainText('Refuge group');
  await page.keyboard.press('Enter');

  // Cited: a chip naming it, the entry in references.json (without its abstract), the header naming the file.
  await expect(editor.getByTestId('citation')).toHaveText('Hall 2017');
  await expect.poll(() => (existsSync(join(dir, 'references.json')) ? readFileSync(join(dir, 'references.json'), 'utf8') : '')).toContain('"id": "hall2017"');
  const entries = JSON.parse(readFileSync(join(dir, 'references.json'), 'utf8')) as Record<string, unknown>[];
  expect(entries[0]).toMatchObject({ id: 'hall2017', title: 'The City as a Refuge', custom: { refs: 'http://refs.test/items/HALL' } });
  expect(entries[0]).not.toHaveProperty('abstract');
  await expect.poll(() => readFileSync(join(dir, 'paper.md'), 'utf8'), { timeout: 15_000 }).toBe('---\ntitle: Paper\nbibliography: references.json\n---\n\nAs shown. by @hall2017\n');
  // Nothing of the libraries in the workspace's settings.
  expect(existsSync(join(dir, '.kuraa/references.json'))).toBe(false);

  // Typed again: now the document's own entry, offered first; the library does not offer it again.
  await page.keyboard.type(' and @hal');
  await expect(picker.getByTestId('citation-option:hall2017')).toBeVisible();
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toHaveCount(0);
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toBeVisible();
  await page.keyboard.press('Escape');

  // The group switched off: no longer offered.
  await openComponents(page, 'references');
  await page.getByTestId('references-settings:refs').click();
  await page.getByTestId('references-on:lib/2').uncheck();
  await expect(page.getByTestId('references-on:lib/2')).not.toBeChecked();
  await page.getByTestId('subpanel-back').click();
  await expect(page.getByTestId('component-references:refs')).toContainText('1 of 2 libraries searched.');
  await page.keyboard.press('Escape');
  await editor.getByText('As shown.', { exact: false }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' @hale');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALE')).toHaveCount(0);
  await page.waitForTimeout(400); // past the wait before the library is asked
  await expect(picker.getByTestId('citation-library-heading')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('the Library in the sidebar: a collection chosen, an item’s details, Cite at the cursor, and entries changed in Zotero updated when asked (step 2)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const call = (path: string, body: object) => fetch(`${host.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await call('/api/references/key', { source: 'refs', key: KEY });
  await call('/api/references/library', { source: 'refs', library: 'lib/2', on: true });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await page.getByTestId('file:notes.md').click();
  const editor = page.getByTestId('editor');
  await editor.getByText('On borders.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' See ');

  // The Library: one library at a time, its collections, its items.
  await page.getByTestId('sidebar-view:library:library').click();
  const library = page.getByTestId('library-view');
  await library.getByTestId('library-choose').selectOption({ label: 'My Library' });
  await expect(library.getByTestId('library-total')).toHaveText('2 items');
  await library.getByTestId('library-collections-toggle').click();
  await library.getByTestId('library-collection:C1').click();
  await expect(library.getByTestId('library-total')).toHaveText('1 item');
  const okafor = library.getByTestId('library-item:http://refs.test/items/OKAF');
  await expect(okafor).toContainText('Okafor (2020)');
  await okafor.getByRole('button', { name: /Okafor/ }).click();
  const details = okafor.getByTestId('library-details');
  await expect(details).toContainText('Ngozi Okafor');
  await expect(details).toContainText('In Borderlands');

  // Cite: in the document last written in, where its cursor was; the entry copied, the header naming the file.
  await details.getByTestId('library-cite').click();
  await expect.poll(() => readFileSync(join(dir, 'notes.md'), 'utf8'), { timeout: 15_000 }).toMatch(/^---\ntitle: Notes\nbibliography: references.json\n---\n\nOn borders\. See \[@okafor2020borders\] ?\n$/);
  await expect(editor.getByTestId('citation').last()).toHaveText('(Okafor 2020)');
  await expect(okafor.getByTestId('library-cited')).toHaveText('@okafor2020borders');
  await expect(details.getByTestId('library-cited-in')).toContainText('Cited as @okafor2020borders in references.json');

  // Changed in Zotero: said at the foot, written only when asked, its key kept.
  const was = MINE[1]!.csl;
  MINE[1]!.csl = { ...was, title: 'Borders, Revised' };
  try {
    await page.getByTestId('sidebar-view:files:files').click();
    await page.getByTestId('sidebar-view:library:library').click();
    await expect(library.getByTestId('library-changed')).toContainText('A cited entry differs from Refs now.');
    expect(readFileSync(join(dir, 'references.json'), 'utf8')).not.toContain('Revised');
    await library.getByTestId('library-update').click();
    await expect.poll(() => readFileSync(join(dir, 'references.json'), 'utf8')).toContain('"title": "Borders, Revised"');
    expect(readFileSync(join(dir, 'references.json'), 'utf8')).toContain('"id": "okafor2020borders"');
    await expect(library.getByTestId('library-changed')).toHaveCount(0);
  } finally {
    MINE[1]!.csl = was;
  }

  // Dragged into the document: cited where it lands, the key the workspace already has for it kept.
  await library.getByTestId('library-collections-toggle').click();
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
