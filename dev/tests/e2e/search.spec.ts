// Searching every file (⇧⌘F): by words, in any of their forms, the best files first
// (0154), documents by their title, what is being typed found at once, and a result
// opens its file at what was found; Match case for the text exactly as typed. Search
// is a view in the sidebar's strip (0176): its field (0156), and what is found below it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

test('search finds words in every file and opens the file where they are', async ({ page }) => {
  const id = Date.now().toString(36);
  const word = `kelp${id}`;
  const doc = `runs/search-${id}.md`;
  const script = `runs/search-${id}.R`;
  const content = `---\ntitle: Kelp survey ${id}\n---\n\n# Plots\n\n${'Filler paragraph.\n\n'.repeat(40)}The ${word} forest was dense.\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: script, content: `# ${word} counts\nx <- 1\n` }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');
  await expect(input).toBeFocused();
  // Search's view, in the files' place, ‹ beside its field back to them (0190); nothing typed, nothing found, but what a
  // search can be narrowed by (0217). Something typed: what is found.
  await expect(page.getByTestId('sidebar-back')).toBeVisible();
  await expect(page.getByTestId('sidebar-search')).toHaveCount(0);
  await expect(page.getByTestId(`file:${doc}`)).toBeHidden();
  await expect(panel.getByTestId('search-narrow')).toBeVisible();
  await expect(panel.getByTestId('search-results')).toHaveCount(0);
  await page.keyboard.type(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  // The document by its title, the script by its name.
  await expect(panel.getByTestId(`search-file:${doc}`)).toContainText(`Kelp survey ${id}`);
  await expect(panel.getByTestId(`search-file:${script}`)).toContainText(`search-${id}.R`);
  await expect(panel.getByTestId(`search-file:${doc}`).locator('mark')).toHaveText(word);

  // In another form, and with words in any order.
  await input.fill(`forests ${word}`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId(`search-file:${doc}`).locator('mark')).toHaveText([word, 'forest']);

  // Opening a result: the file, with what was found selected (and scrolled to); ↓ from the field goes to the results.
  await input.fill(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  await input.press('ArrowDown');
  await expect(panel.getByTestId('search-file-open').first()).toBeFocused();
  await panel.getByTestId(`search-file:${doc}`).getByTestId('search-match').click();
  await expect(page.getByTestId('editor')).toContainText('dense');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(word);
  await expect(page.getByTestId('editor').locator('p', { hasText: 'dense' })).toBeInViewport();

  // What is typed now is found before it reaches the file.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.type(` Urchins${id} too.`);
  await input.fill(`urchins${id}`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await panel.getByTestId('search-case').check();
  await expect(panel.getByTestId('search-summary')).toHaveText(`Nothing found for “urchins${id}”.`);
  await input.fill(`Urchins${id}`);
  await expect(panel.getByTestId('search-summary')).toHaveText('1 match in 1 file.');

  // Escape: what was typed cleared.
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await expect(panel.getByTestId('search-results')).toHaveCount(0);
  // × clears it too.
  await input.fill(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  await page.getByTestId('search-clear').click();
  await expect(panel.getByTestId('search-results')).toHaveCount(0);
  await expect(input).toBeFocused();

  // The files again by ‹ (0190), as they were; Search again by the magnifier above them, what was typed kept, and what
  // it finds.
  await input.fill(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  await page.getByTestId('sidebar-back').click();
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
  await expect(input).toHaveCount(0);
  await page.getByTestId('sidebar-search').click();
  await expect(input).toHaveValue(word);
  await expect(input).toBeFocused();
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  // Escape twice: what was typed cleared, then back to the files.
  await input.press('Escape');
  await input.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
});

test('search finds a regular expression between slashes, and keeps what it finds up to date as files change (0593)', async ({ page }) => {
  const id = Date.now().toString(36);
  const doc = `runs/reef-${id}.md`;
  const other = `runs/reef-${id}-b.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: `# Reefs\n\nReef-12-${id} was surveyed.\n` }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');
  const summary = panel.getByTestId('search-summary');
  await input.fill(`/reef-\\d+-${id}/`);
  await expect(summary).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId(`search-file:${doc}`).locator('mark')).toHaveText(`Reef-12-${id}`);
  // One that is not a regular expression: said, nothing listed.
  await input.fill(`/reef-(${id}`);
  await expect(panel.getByTestId('search-problem')).toContainText('is not a valid regular expression');
  await expect(panel.locator('li.search-file')).toHaveCount(0);
  await input.fill(`/reef-\\d+-${id}/`);
  await expect(summary).toHaveText('Found in 1 file.');

  // A file added: found with nothing typed in the field.
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: other, content: `Reef-7-${id} too.\n` }) })).status).toBe(201);
  await expect(summary).toHaveText('Found in 2 files.', { timeout: 15_000 });

  // Typed in the open document: found as the room writes it, the field untouched.
  await panel.getByTestId(`search-file:${doc}`).getByTestId('search-match').click();
  await expect(page.getByTestId('editor')).toContainText('surveyed');
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.type(` Reef-30-${id} later.`);
  await expect(panel.getByTestId(`search-file:${doc}`).locator('mark')).toHaveText([`Reef-12-${id}`, `Reef-30-${id}`], { timeout: 15_000 });
  await expect(input).toHaveValue(`/reef-\\d+-${id}/`);
});

test('a result opens its file with the match marked in the middle of the page, from one match to the next (0595)', async ({ page }) => {
  const id = Date.now().toString(36);
  const word = `lagoon${id}`;
  const doc = `runs/centre-${id}.md`;
  const filler = (n: number) => 'A filler paragraph about the shore and the tide coming in.\n\n'.repeat(n);
  const other = `runs/centre-other-${id}.md`;
  const content = `---\ntitle: Lagoon ${id}\n---\n\n${filler(30)}The first ${word} was shallow.\n\n${filler(30)}The second ${word} was deep.\n\n${filler(30)}`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: other, content: 'Something else.\n' }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const panel = page.getByTestId('search-panel');
  await page.getByTestId('search-input').fill(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId(`search-file:${doc}`).getByTestId('search-match')).toHaveCount(2);
  const marked = page.getByTestId('editor').locator('.editor-match-shown');
  /** Where the marked match's middle is, as a share of the height of what the page shows (0.5: its middle). */
  const where = () => marked.evaluate((m) => {
    let s = m.parentElement;
    while (s && !['auto', 'scroll'].includes(getComputedStyle(s).overflowY)) s = s.parentElement;
    const box = s!.getBoundingClientRect();
    const r = m.getBoundingClientRect();
    return Math.round(((r.top + r.bottom) / 2 - box.top) / box.height * 100) / 100;
  });
  const lines = panel.getByTestId(`search-file:${doc}`).getByTestId('search-match');

  // Opened at the first: marked, selected, in the middle.
  await lines.nth(0).click();
  await expect(marked).toHaveText(word);
  await expect(page.getByTestId('editor').locator('p', { hasText: 'shallow' }).locator('.editor-match-shown')).toHaveCount(1);
  await expect.poll(where).toBeGreaterThan(0.4);
  expect(await where()).toBeLessThan(0.6);
  // The document already open: the second, far below, the first no longer marked.
  await lines.nth(1).click();
  await expect(page.getByTestId('editor').locator('p', { hasText: 'deep' }).locator('.editor-match-shown')).toHaveCount(1);
  await expect(marked).toHaveCount(1);
  await expect.poll(where).toBeGreaterThan(0.4);
  expect(await where()).toBeLessThan(0.6);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(word);
  // Another file opened, then the first match: the place the document was left at is put back as it opens again, and
  // the match is shown over it.
  await page.getByTestId('sidebar-back').click();
  await page.getByTestId(`file:${other}`).click();
  await expect(page.getByTestId('editor')).toContainText('Something else.');
  await page.keyboard.press(`${MOD}+Shift+F`);
  await lines.nth(0).click();
  await expect(page.getByTestId('editor').locator('p', { hasText: 'shallow' }).locator('.editor-match-shown')).toHaveCount(1);
  await expect.poll(where).toBeGreaterThan(0.4);
  expect(await where()).toBeLessThan(0.6);
  // A click in the text: the mark goes.
  await page.getByTestId('editor').locator('p', { hasText: 'shallow' }).click();
  await expect(marked).toHaveCount(0);
});

test('search lists the best files first, and more of them when asked', async ({ page }) => {
  const id = Date.now().toString(36);
  const word = `limpet${id}`;
  for (let i = 0; i < 32; i++) {
    const path = `runs/limpets-${id}/n${String(i).padStart(2, '0')}.txt`;
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `${`${word} `.repeat(i + 1)}\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  // Its keys once the page has them (the workspace open, Search's magnifier above the files, 0190).
  await expect(page.getByTestId('sidebar-search')).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const panel = page.getByTestId('search-panel');
  await page.getByTestId('search-input').fill(word);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 32 files.');
  const files = panel.locator('[data-testid^="search-file:"]');
  await expect(files).toHaveCount(30);
  // The file with the word most often first.
  await expect(files.first()).toHaveAttribute('data-testid', `search-file:runs/limpets-${id}/n31.txt`);
  await panel.getByTestId('search-more-files').click();
  await expect(files).toHaveCount(32);
  await expect(panel.getByTestId('search-more-files')).toHaveCount(0);
});

test('search narrows by properties, showing the conditions as read and each file’s values (0203)', async ({ page }) => {
  const id = Date.now().toString(36);
  const key = `stage${id}`;
  const a = `runs/props-a-${id}.md`;
  const b = `runs/props-b-${id}.md`;
  for (const [path, title, stage, body] of [[a, 'A', 'First draft', 'Seals on the rocks.'], [b, 'B', 'Final draft', 'Seals and terns on the long grey rocks.']] as const) {
    const content = `---\ntitle: Props ${title} ${id}\n${key}: ${stage}\nkeywords: [coast${id}]\n---\n\n${body}\n`;
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  }

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${a}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');

  await input.fill(`tag:coast${id}`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');
  await expect(panel.getByTestId('search-condition')).toHaveText([`tag: coast${id}`]);

  await input.fill(`seals tag:coast${id} ${key}:final words:>5`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId('search-condition')).toHaveText([`tag: coast${id}`, `${key}: final`, 'words > 5']);
  await expect(panel.getByTestId(`search-file:${b}`).getByTestId('search-values').locator(':scope > span')).toHaveText([`tag coast${id}`, `${key} Final draft`, 'words 8']);
  await expect(panel.getByTestId(`search-file:${b}`).locator('mark')).toHaveText(['Seals']);

  // Turned round; and a key with no value yet asks for one.
  await input.fill(`tag:coast${id} -${key}:final`);
  await expect(panel.getByTestId(`search-file:${a}`)).toBeVisible();
  await expect(panel.getByTestId(`search-file:${b}`)).toHaveCount(0);
  await expect(panel.getByTestId('search-condition').nth(1)).toHaveText(`not ${key}: final`);
  await input.fill(`${key}:`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Type a value after the colon.');
});

test('search shows a set’s property by its name, found by its words, its key typed (0538)', async ({ page }) => {
  const id = Date.now().toString(36);
  const key = `importance-to-mateo-${id}`;
  const folder = `runs/named-${id}`;
  const set = `properties:\n  - key: ${key}\n    name: Importance to Mateo ${id}\n    type: text\nviews:\n  - type: list\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/.kuraa-set.yml`, content: set }) })).status).toBe(201);
  const a = `${folder}/a.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: a, content: `---\ntitle: Named ${id}\n${key}: High\n---\n\nGulls.\n` }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`folder:${folder}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');

  // Suggested by a word of its name, the key put in the field.
  const suggested = panel.getByTestId('search-suggestions').getByTestId('search-suggestion');
  await input.fill('mateo');
  await expect(suggested.filter({ hasText: `Importance to Mateo ${id}:` })).toHaveCount(1);
  await suggested.filter({ hasText: `Importance to Mateo ${id}:` }).click();
  await expect(input).toHaveValue(`${key}:`);

  // The condition and the file's value, by its name.
  await input.fill(`${key}:high`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId('search-condition')).toHaveText([`Importance to Mateo ${id}: high`]);
  await expect(panel.getByTestId(`search-file:${a}`).getByTestId('search-values')).toHaveText(`Importance to Mateo ${id} High`);
});

test('search suggests keys and the values in use, taken from the keyboard or by a click (0217)', async ({ page }) => {
  const id = Date.now().toString(36);
  const key = `phase${id}`;
  const a = `runs/suggest-a-${id}.md`;
  const b = `runs/suggest-b-${id}.md`;
  for (const [path, phase] of [[a, 'First draft'], [b, 'Final draft']] as const) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Suggest ${phase} ${id}\n${key}: ${phase}\n---\n\nOtters${id} swim.\n` }) })).status).toBe(201);
  }

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${a}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');
  // Nothing typed: what a search can be narrowed by, the built-ins first.
  const narrow = panel.getByTestId('search-narrow').getByTestId('search-suggestion');
  await expect(narrow.first()).toContainText('words:');
  // A field by its key in plain words, no count (0900); found here as hasText is not case-sensitive.
  await expect(narrow.filter({ hasText: `${key}:` })).toBeVisible();
  await expect(narrow.filter({ hasText: `${key}:` })).not.toContainText('files');

  // A key as it is typed: ↓ to it, Enter, and the field has it with its colon, the cursor after it.
  const suggested = panel.getByTestId('search-suggestions').getByTestId('search-suggestion');
  await input.fill(`otters${id} ${key.slice(0, -1)}`);
  await expect(suggested).toHaveText([`${key}: 2 files`]);
  await input.press('ArrowDown');
  await expect(suggested.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input).toHaveValue(`otters${id} ${key}:`);
  await expect(input).toBeFocused();
  // Its values, then: typed on from where the cursor is, one clicked.
  // Each in one file: in the order of the alphabet.
  await expect(suggested).toHaveText(['Final draft 1 file', 'First draft 1 file']);
  await page.keyboard.type('fin');
  await expect(suggested).toHaveText(['Final draft 1 file']);
  await suggested.click();
  await expect(input).toHaveValue(`otters${id} ${key}:"Final draft" `);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  await expect(panel.getByTestId(`search-file:${b}`)).toBeVisible();
  await expect(panel.getByTestId('search-suggestions')).toHaveCount(0);
});

test('search saves a search under a name, offers it while nothing is typed, and shows it as a list (0220)', async ({ page }) => {
  const id = Date.now().toString(36);
  const key = `mood${id}`;
  const path = (n: string) => `runs/saved-${n}-${id}.md`;
  for (const [n, mood] of [['a', 'calm'], ['b', 'stormy'], ['c', 'calm']] as const) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: path(n), content: `---\ntitle: Saved ${n} ${id}\n${key}: ${mood}\n---\n\nGulls${id} cry.\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${path('a')}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');
  const query = `gulls${id} ${key}:calm`;
  await input.fill(query);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');

  // Saved under a name: said so.
  await panel.getByTestId('search-save').click();
  const name = panel.getByTestId('search-save-name');
  await expect(name).toBeFocused();
  await name.fill(`Calm ${id}`);
  await name.press('Enter');
  await expect(panel.getByTestId('search-saved-as')).toHaveText(`Saved as “Calm ${id}”`);

  // Nothing typed: offered first; chosen, its query in the field and searched for.
  await input.fill('');
  const item = panel.getByTestId(`search-saved:Calm ${id}`);
  await expect(item).toBeVisible();
  await item.getByTestId('search-saved-run').click();
  await expect(input).toHaveValue(query);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 2 files.');

  // As a list: every file found, its value for the condition, sorted by a heading; a row opens its file.
  await input.fill('');
  await item.hover();
  await item.getByTestId('search-saved-list').click();
  const list = page.getByTestId('saved-page');
  await expect(list.getByTestId('saved-name')).toHaveText(`Calm ${id}`);
  const rows = list.locator('[data-testid^="saved-row:"]');
  await expect(rows).toHaveCount(2);
  await expect(list.getByTestId(`saved-row:${path('a')}`).getByTestId(`saved-value:${key}`)).toHaveText('calm');
  await list.getByTestId('saved-sort:title').click();
  await expect(rows.first()).toHaveAttribute('data-testid', `saved-row:${path('a')}`);
  await list.getByTestId('saved-sort:title').click();
  await expect(rows.first()).toHaveAttribute('data-testid', `saved-row:${path('c')}`);
  await list.getByTestId(`saved-row:${path('a')}`).getByTestId('saved-open').click();
  await expect(page.getByTestId('editor')).toContainText(`Gulls${id} cry.`);

  // A value changed where it is listed (1117): the row stays while the list is worked in, and goes once it is left.
  await item.hover();
  await item.getByTestId('search-saved-list').click();
  const c = list.getByTestId(`saved-row:${path('c')}`).getByTestId(`saved-value:${key}`);
  await c.getByTestId('saved-change').click();
  const box = c.getByTestId('saved-input').locator('input');
  await expect(box).toBeFocused();
  await box.fill('stormy');
  await box.press('Enter');
  await expect.poll(() => readFileSync(join(E2E.dir, path('c')), 'utf8'), { timeout: 10_000 }).toContain(`${key}: stormy`);
  await expect(rows).toHaveCount(2);
  await list.getByTestId('saved-refresh').click();
  await expect(rows).toHaveCount(1);
  writeFileSync(join(E2E.dir, path('c')), `---\ntitle: Saved c ${id}\n${key}: calm\n---\n\nGulls${id} cry.\n`);

  // Every document found, as one text (1116), in the file list's order: from the results, and from the list.
  const texts = page.locator('[data-testid^="one-text:"]');
  await input.fill(`gulls${id}`);
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 3 files.');
  await panel.getByTestId('search-together').click();
  await expect(texts).toHaveCount(3);
  await expect(page.getByTestId(`one-text:${path('b')}`)).toContainText(`Gulls${id} cry.`);
  await input.fill('');
  await item.hover();
  await item.getByTestId('search-saved-list').click();
  await list.getByTestId('saved-together').click();
  await expect(texts).toHaveCount(2);

  // Taken away.
  await expect(item).toBeVisible();
  await item.hover();
  await item.getByTestId('search-saved-remove').click();
  await expect(item).toHaveCount(0);
});

test('search saves a search for its person alone, who may let go of it (1117)', async ({ page }) => {
  const id = Date.now().toString(36);
  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  // Its files listed: the app hears its keys.
  const listed = page.locator('[data-testid^="file:"]').first();
  await expect(listed).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const panel = page.getByTestId('search-panel');
  await input.fill('in:runs');
  await panel.getByTestId('search-save').click();
  await panel.getByTestId('search-save-name').fill(`Mine ${id}`);
  await panel.getByTestId('search-save-mine').check();
  await panel.getByTestId('search-save-ok').click();
  await expect(panel.getByTestId('search-saved-as')).toHaveText(`Saved as “Mine ${id}”`);
  // Not in the workspace's file; there again as the page opens again.
  expect(await (await api('/api/features/search/searches')).text()).not.toContain(`Mine ${id}`);
  await page.reload();
  await expect(page.getByTestId('search-input').or(listed).first()).toBeVisible();
  await page.keyboard.press(`${MOD}+Shift+F`);
  const item = panel.getByTestId(`search-own:Mine ${id}`);
  await expect(item).toContainText('yours');
  await item.hover();
  await item.getByTestId('search-saved-remove').click();
  await expect(item).toHaveCount(0);
});
