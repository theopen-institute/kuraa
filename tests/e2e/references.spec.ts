// Reference libraries (decision 0172): your key added in Settings › You (kept on
// this computer, never shown again), the library the workspace cites from chosen
// in Settings › Workspace, and typing @ offering that library's items below the
// document's own bibliography; taking one copies its entry into references.json,
// names that file in the header, and cites it. A source of the test's own stands
// in for Zotero, on a host of the test's own.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineRunComponent, type ReferenceItem, type ReferenceSource } from '../../packages/run-kit/src/index.js';
import { startHost, type RunningHost } from '../../packages/host/src/index.js';
import { standardFeatures } from '../../packages/features/src/index.js';
import { openSettings } from './settings.js';

const KEY = 'good-key-1234';
const ITEMS: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALL', citationKey: null, csl: { type: 'article-journal', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'Ann' }], issued: { 'date-parts': [[2017]] }, abstract: 'Not for the workspace.' } },
  { id: 'http://refs.test/items/OKAF', citationKey: 'okafor2020borders', csl: { type: 'book', title: 'Borders', author: [{ family: 'Okafor', given: 'Ngozi' }], issued: { 'date-parts': [[2020]] } } },
];

const source: ReferenceSource = {
  id: 'refs',
  label: 'Refs',
  description: 'A library of the test’s own.',
  credential: { label: 'API key', help: 'Any key the test knows.' },
  async connect(credential) {
    if (credential !== KEY) throw new Error('Refs did not accept this key.');
    return { name: 'ana', libraries: [{ id: 'lib/1', name: 'Refuge project', read: true, notes: false, write: false }] };
  },
  open() {
    let updated: string | null = null;
    return {
      async update() { updated = new Date().toISOString(); },
      updated: () => updated,
      size: () => ITEMS.length,
      async search(text, limit) {
        const t = text.toLowerCase();
        return ITEMS.filter((i) => JSON.stringify(i.csl).toLowerCase().includes(t)).slice(0, limit);
      },
      async item(id) { return ITEMS.find((i) => i.id === id) ?? null; },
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

test('a key added, the library chosen, and @ citing from it into the workspace’s bibliography', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();

  // Settings › You: the key, checked, kept, never shown again.
  await openSettings(page);
  await page.getByTestId('settings-tab-you').click();
  const you = page.getByTestId('you-references');
  await you.getByTestId('references-key').fill('wrong-key-0000');
  await you.getByTestId('references-connect').click();
  await expect(you).toContainText('Refs did not accept this key.');
  await you.getByTestId('references-key').fill(KEY);
  await you.getByTestId('references-connect').click();
  await expect(you.getByTestId('references-account')).toContainText('the key of ana');
  await expect(you.getByTestId('references-library:lib/1')).toContainText('Refuge project');
  await expect(page.getByTestId('settings-window')).not.toContainText(KEY);

  // Settings › Workspace: what it cites from, kept in the workspace.
  await page.getByTestId('settings-tab-workspace').click();
  await page.getByTestId('workspace-references').getByTestId('references-cites-from').selectOption({ label: 'Refuge project' });
  const setting = () => {
    try {
      return JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8')) as unknown;
    } catch {
      return null; // not there yet, or being written
    }
  };
  await expect.poll(setting).toMatchObject({ source: 'refs', library: 'lib/1', name: 'Refuge project' });

  // Settings › Components: a tab of its own, saying whose key is here and what the workspace cites from.
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId('kind:references').click();
  await expect(page.getByTestId('component-references:refs')).toContainText('Your key: ana. This workspace cites from Refuge project.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // @ offers the library below the document's own bibliography (it has none yet).
  await page.getByTestId('file:paper.md').click();
  const editor = page.getByTestId('editor');
  await editor.getByText('As shown.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' by @hal');
  const picker = page.getByTestId('citation-picker');
  await expect(picker.getByTestId('citation-library-heading')).toHaveText('From Refs');
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toContainText('Hall (2017) The City as a Refuge');
  await page.keyboard.press('Enter');

  // Cited: a chip naming it, the entry in references.json (without its abstract), the header naming the file.
  await expect(editor.getByTestId('citation')).toHaveText('Hall 2017');
  await expect.poll(() => (existsSync(join(dir, 'references.json')) ? readFileSync(join(dir, 'references.json'), 'utf8') : '')).toContain('"id": "hall2017"');
  const entries = JSON.parse(readFileSync(join(dir, 'references.json'), 'utf8')) as Record<string, unknown>[];
  expect(entries[0]).toMatchObject({ id: 'hall2017', title: 'The City as a Refuge', custom: { refs: 'http://refs.test/items/HALL' } });
  expect(entries[0]).not.toHaveProperty('abstract');
  await expect.poll(() => readFileSync(join(dir, 'paper.md'), 'utf8'), { timeout: 15_000 }).toBe('---\ntitle: Paper\nbibliography: references.json\n---\n\nAs shown. by @hall2017\n');

  // Typed again: now the document's own entry, offered first; the library does not offer it again.
  await page.keyboard.type(' and @hal');
  await expect(picker.getByTestId('citation-option:hall2017')).toBeVisible();
  await expect(picker.getByTestId('citation-library:http://refs.test/items/HALL')).toHaveCount(0);
  await page.keyboard.press('Escape');
});
