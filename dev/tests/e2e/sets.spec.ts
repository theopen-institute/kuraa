// Document sets (docs/decisions/0142-document-sets.md): a new set made by name from ＋'s menu (0571); a folder made a
// set from its menu and shown at once as a list, its columns open to choose them; a
// checkbox column added, its default (unchecked) shown but not written; a box
// checked, into the document's header alone; a document added by its title; a
// column added from the fields the documents have;
// a filter and a sort, kept in the set's file; a column taken away, the
// documents' fields left as they were; the folder clicked again, the list; a box
// checked while a list asked for before it is on its way, that list answering after;
// a set left without columns opened again, its columns not opened then (0437: only a set just made);
// a set's columns under its documents' titles, Done checked there (0375); a set whose columns do not fit drawn as a
// list, its values pressed for a sheet of its fields (0546); a set as a board, its cards moved between the values of a
// choice (1116); a set as a calendar, its documents moved between days (1117); the folders in a set's own, gone to
// from its list and back (1118).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};
/** Who made the last change to a file of the workspace committed, by its history: the person a commit is
 * co-authored by (the host commits what people change), else its author. */
const lastBy = (p: string) => {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  const [by, author] = execFileSync('git', ['log', '-1', '--format=%(trailers:key=Co-authored-by,valueonly,separator=%x2C)%x00%an', '--', p], { cwd: E2E.dir, encoding: 'utf8', env }).trim().split('\0');
  return (by?.trim() ? by.replace(/\s*<.*$/, '') : author ?? '').trim();
};
const doc = (path: string, content: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
/** The rows shown, top to bottom, by file name. */
/**
 * The item `testid` chosen from `target`'s menu, the menu opened again until it has it: a menu takes components' items as
 * it opens, so one opened on a page just loaded, before the sets component has given its own, never has them.
 */
const fromMenu = async (page: Page, target: Locator, testid: string) => {
  let tried = false;
  await expect(async () => {
    if (tried) await page.keyboard.press('Escape');
    tried = true;
    await target.click({ button: 'right' });
    await expect(page.getByTestId(testid)).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await page.getByTestId(testid).click();
};

const rowsIn = (page: Page) => async () =>
  (await page.locator('[data-testid^="set-row:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path!))).map((p) => p.slice(p.lastIndexOf('/') + 1)).join(' ');

test('Create document set… on ＋’s menu: a new folder by name, a set, shown as its list; a name taken asked again', async ({ page }) => {
  const folder = `reading-${Date.now().toString(36)}`;
  expect((await doc(`taken-${folder}/a.md`, '# A\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  const create = async (name: string) => {
    await fromMenu(page, plus, 'context:create-set');
    await page.getByTestId('ask').locator('input').fill(name);
    await page.getByTestId('ask').getByRole('button', { name: 'Create' }).click();
  };
  await create(folder);
  await expect(page.getByTestId('set-title')).toHaveText(folder);
  await expect(page.getByTestId(`mark:set:${folder}`)).toBeVisible();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toBe('');
  // Never a folder that is there already (0571): it stays as it was, the name asked again in the dialog.
  await create(`taken-${folder}`);
  await expect(page.getByTestId('ask')).toContainText(`A folder called taken-${folder} exists`);
  await expect(page.getByTestId('ask').locator('input')).toHaveValue(`taken-${folder}`);
  expect(readIn(`taken-${folder}/.kuraa-set.yml`)).toBe('');
  await page.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('ask')).toHaveCount(0);
});

test('a folder as a document set: columns chosen, boxes checked, documents added, a filter and a sort', async ({ page }) => {
  const folder = `todo-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\ndue: 2026-12-02\n---\n\nSemi-skimmed, **two** litres.\n')).status).toBe(201);
  expect((await doc(`${folder}/report.md`, '---\ntitle: Write the report\ndone: true\ndue: 2026-12-01\n---\n\nThe quarterly one.\n')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await fromMenu(page, page.getByTestId(`folder:${folder}`), 'context:make-set');

  // Shown at once as a list, marked in the tree, each document's title and text; no columns yet, so its columns
  // are open to choose them.
  await expect(page.getByTestId('set-title')).toHaveText(folder);
  await expect(page.getByTestId(`mark:set:${folder}`)).toBeVisible();
  // Its list icon in place of the folder's (0149), and never opened in the tree: its documents are in its list.
  await expect(page.getByTestId(`fold:${folder}`)).toHaveCount(0);
  await expect(page.getByTestId(`folder:${folder}`).locator('.files-tree-fold')).toHaveAttribute('data-testid', `mark:set:${folder}`);
  await expect(page.getByTestId(`file:${folder}/milk.md`)).toHaveCount(0);
  await expect(page.locator(`[role="treeitem"][data-path="${folder}"]`)).not.toHaveAttribute('aria-expanded');
  await expect.poll(rowsIn(page)).toBe('milk.md report.md');
  await expect(page.getByTestId(`set-body:${folder}/milk.md`)).toHaveText('Semi-skimmed, two litres.');
  await expect(page.getByTestId('set-columns')).toBeVisible();

  // A checkbox column, Done, unchecked for a document that does not say.
  await page.getByTestId('set-column-new-name').fill('Done');
  await page.getByTestId('set-column-new-type').selectOption('checkbox');
  await page.getByTestId('set-column-add').click();
  await page.getByTestId('set-column-default:done').selectOption('false');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - key: done\n    name: Done\n    type: checkbox\n    default: false\n');
  await expect(page.getByTestId(`set-check:${folder}/report.md:done`)).toBeChecked();
  // Milk has no `done`: the set's default, unchecked, taken and not written.
  await expect(page.getByTestId(`set-check:${folder}/milk.md:done`)).not.toBeChecked();
  expect(readIn(`${folder}/milk.md`)).not.toContain('done');

  // The columns drop down over the list (0535): Escape closes them, the Columns button again for it.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('set-columns')).toHaveCount(0);
  await expect(page.getByTestId('set-columns-toggle')).toHaveAttribute('aria-expanded', 'false');

  // Checked: into its header, the field alone.
  await page.getByTestId(`set-check:${folder}/milk.md:done`).check();
  await expect.poll(() => withoutId(readIn(`${folder}/milk.md`))).toBe('---\ntitle: Buy milk\ndue: 2026-12-02\ndone: true\n---\n\nSemi-skimmed, **two** litres.\n');
  // Set, yet no × over the box to clear it (0164): a checkbox is changed by clicking it.
  await page.getByTestId(`set-check:${folder}/milk.md:done`).hover();
  await expect(page.getByTestId(`set-clear:${folder}/milk.md:done`)).toHaveCount(0);

  // Done said to finish a document (0165): both checked, both faint; hidden from the list's foot, and shown again.
  await expect(page.getByTestId('set-finished')).toHaveCount(0);
  await page.getByTestId('set-columns-toggle').click();
  await expect(page.getByTestId('set-columns-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('set-column-open:done').click();
  await page.getByTestId('set-column-finishes:done').check();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    default: false\n    finishes: true\n');
  // A press on the list outside them closes them.
  await page.getByTestId('set-title').click();
  await expect(page.getByTestId('set-columns')).toHaveCount(0);
  await expect(page.getByTestId(`set-row:${folder}/milk.md`)).toHaveClass(/\bsets-row-finished\b/);
  await expect(page.getByTestId('set-finished')).toContainText('2 finished');
  await page.getByTestId('set-finished-toggle').click();
  await expect.poll(rowsIn(page)).toBe('');
  await expect(page.getByTestId('set-none-shown')).toHaveText('Every document here is finished.');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    hideFinished: true\n');
  await page.getByTestId('set-finished-toggle').click();
  await expect.poll(rowsIn(page)).toBe('milk.md report.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toContain('hideFinished');
  // Not said any more: nothing finished, nothing to hide.
  await page.getByTestId('set-columns-toggle').click();
  await page.getByTestId('set-column-open:done').click();
  await page.getByTestId('set-column-finishes:done').uncheck();
  await expect(page.getByTestId(`set-row:${folder}/milk.md`)).not.toHaveClass(/\bsets-row-finished\b/);
  await expect(page.getByTestId('set-finished')).toHaveCount(0);

  // Innate columns (0166): Modified and Modified by, from each document's history; milk last changed by its box,
  // checked by Writer here. Kept by key alone; taken away again, gone from the set's file.
  // The box's change committed first (a moment after the last edit): until then, milk's history is its making's.
  await expect.poll(() => lastBy(`${folder}/milk.md`), { timeout: 15_000 }).toBe('Writer');
  // The columns box (0437): Done's settings shown since it was added; back to the list, then to adding.
  await page.getByTestId('set-columns-back').click();
  await expect(page.getByTestId('set-column-open:done')).toBeFocused();
  await page.getByTestId('set-column-add-open').click();
  await page.getByTestId('set-innate-add:file.modified').click();
  await page.getByTestId('set-innate-add:file.modified-by').click();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - key: file.modified\n  - key: file.modified-by\n');
  await expect(page.getByTestId(`set-innate:${folder}/milk.md:file.modified-by`)).toContainText('Writer');
  await expect(page.getByTestId(`set-innate:${folder}/milk.md:file.modified`)).not.toBeEmpty();
  await expect(page.getByTestId('set-innate-add:file.modified')).toHaveCount(0);
  // Each taken away from its settings, which a row of the list opens; the box back at the list after.
  await page.getByTestId('set-columns-back').click();
  await page.getByTestId('set-column-open:file.modified').click();
  // Called otherwise first: its heading, and its name in the set's file, until it is Kuraa's own again.
  await page.getByTestId('set-column-name:file.modified').fill('Changed');
  await page.getByTestId('set-column-name:file.modified').press('Enter');
  await expect(page.getByTestId('set-head:file.modified')).toHaveText('Changed');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - key: file.modified\n    name: Changed\n');
  await page.getByTestId('set-column-name:file.modified').fill('');
  await page.getByTestId('set-column-name:file.modified').press('Enter');
  await expect(page.getByTestId('set-column-name:file.modified')).toHaveValue('Modified');
  await page.getByTestId('set-column-remove:file.modified').click();
  await page.getByTestId('set-column-open:file.modified-by').click();
  await page.getByTestId('set-column-remove:file.modified-by').click();
  await expect(page.getByTestId('set-column:file.modified-by')).toHaveCount(0);
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toContain('file.modified');
  await expect(page.getByTestId(`set-innate:${folder}/milk.md:file.modified-by`)).toHaveCount(0);

  // A document added by its title: its title alone in its header, in the list (not in the tree, 0149).
  await page.getByTestId('set-new').fill('Call the plumber');
  await page.getByTestId('set-new').press('Enter');
  await expect(page.getByTestId(`set-row:${folder}/call-the-plumber.md`)).toBeVisible();
  await expect(page.getByTestId(`file:${folder}/call-the-plumber.md`)).toHaveCount(0);
  expect(withoutId(readIn(`${folder}/call-the-plumber.md`))).toBe('---\ntitle: Call the plumber\n---\n\n');
  await expect(page.getByTestId('set-new')).toHaveValue('');

  // A column added from the fields the documents have: Due, a date, its values shown.
  await page.getByTestId('set-column-add-open').click();
  await page.getByTestId('set-found:due').click();
  await expect(page.getByTestId(`set-field:${folder}/milk.md:due`)).toHaveValue('2026-12-02');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - key: due\n    name: Due\n    type: date\n');

  // Done moved before the title (0144), by Alt+↑ on its row: the headings and every row in that order, kept in the
  // set's file. Due dragged by its grip above Done (0437), and back below the title by the keyboard.
  const heads = () => page.locator('[data-testid="set-head"] [data-testid^="set-head:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!.slice(9)).join(' '));
  await page.getByTestId('set-columns-back').click();
  await page.getByTestId('set-column-open:done').press('Alt+ArrowUp');
  await expect.poll(heads).toBe('done title due');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    titleAt: 1\n');
  await page.getByTestId('set-column:due').dragTo(page.getByTestId('set-column:done'), { sourcePosition: { x: 6, y: 6 }, targetPosition: { x: 6, y: 2 } });
  await expect.poll(heads).toBe('due done title');
  await page.getByTestId('set-column-open:due').press('Alt+ArrowDown');
  await page.getByTestId('set-column-open:due').press('Alt+ArrowDown');
  await expect.poll(heads).toBe('done title due');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    titleAt: 1\n');
  // Due hidden by its switch (0437): out of the list, kept in the box and the set's file; shown again. The title's
  // switch is always on.
  await expect(page.getByTestId('set-column-shown:title')).toBeDisabled();
  await page.getByTestId('set-column-shown:due').uncheck();
  await expect.poll(heads).toBe('done title');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    type: date\n    hidden: true\n');
  await expect(page.getByTestId('set-column:due')).toBeVisible();
  await page.getByTestId('set-column-shown:due').check();
  await expect.poll(heads).toBe('done title due');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toContain('hidden');
  // One grid: each column's cells start where its heading does, row after row.
  const lefts = (sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => Math.round(e.closest('[role="columnheader"], [role="cell"]')!.getBoundingClientRect().left)));
  for (const [head, cells] of [['done', 'set-check:'], ['title', 'set-item-title:'], ['due', 'set-field:']] as const) {
    const [at] = await lefts(`[data-testid="set-head:${head}"]`);
    const all = await lefts(`[data-testid^="${cells}${folder}/"]${head === 'due' ? '[data-testid$=":due"]' : ''}`);
    expect(all.length).toBe(3);
    expect(new Set([at, ...all]).size, `${head} lined up`).toBe(1);
  }

  // Only what is not done, soonest first: kept in the set's file. Filter dropped down in the columns' place.
  await page.getByTestId('set-filter-toggle').click();
  await expect(page.getByTestId('set-columns')).toHaveCount(0);
  await page.getByTestId('set-filter-add').click();
  await page.getByTestId('set-filter-op:0').selectOption('unchecked');
  await expect.poll(rowsIn(page)).toBe('call-the-plumber.md');
  await page.getByTestId('set-filter-remove:0').click();
  await expect.poll(rowsIn(page)).toBe('milk.md call-the-plumber.md report.md');
  // Its button again closes it.
  await page.getByTestId('set-filter-toggle').click();
  await expect(page.getByTestId('set-filters')).toHaveCount(0);
  // Dragged, while no sort is chosen (0161): Call the plumber onto the top of Buy milk's row, above it, kept in the
  // folder's order.
  await page.getByTestId(`set-row:${folder}/call-the-plumber.md`).dragTo(page.getByTestId(`set-row:${folder}/milk.md`), { sourcePosition: { x: 2, y: 6 }, targetPosition: { x: 2, y: 2 } });
  await expect.poll(rowsIn(page)).toBe('call-the-plumber.md milk.md report.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l.endsWith('.md')).join(' ')).toBe('call-the-plumber.md milk.md report.md');
  await page.getByTestId('set-head:due').click();
  await expect.poll(rowsIn(page)).toBe('report.md milk.md call-the-plumber.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    sort:\n      key: due\n      order: ascending\n');
  // The same sort in the toolbar's Sort, a menu (0175, 0535): the other way, said as dates read (Call the plumber, with
  // no date, last either way); by the title; then the folder's order again, as arranged.
  const sortMenu = page.getByTestId('context-menu');
  await expect(page.getByTestId('set-sort-toggle')).toHaveText('Sort · Due ▲');
  await page.getByTestId('set-sort-toggle').click();
  await expect(sortMenu.getByTestId('set-sort-key:due')).toHaveAttribute('aria-checked', 'true');
  await expect(sortMenu.getByTestId('set-sort-order:ascending')).toHaveText(/Oldest first/);
  await expect(sortMenu.getByTestId('set-sort-order:descending')).toHaveText(/Newest first/);
  await sortMenu.getByTestId('set-sort-order:descending').click();
  await expect(sortMenu).toHaveCount(0);
  await expect(page.getByTestId('set-sort-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(rowsIn(page)).toBe('milk.md report.md call-the-plumber.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    sort:\n      key: due\n      order: descending\n');
  await page.getByTestId('set-sort-toggle').click();
  await sortMenu.getByTestId('set-sort-key:title').click();
  await expect.poll(rowsIn(page)).toBe('report.md call-the-plumber.md milk.md');
  await page.getByTestId('set-sort-toggle').click();
  await expect(sortMenu.getByTestId('set-sort-order:ascending')).toHaveText(/A → Z/);
  await expect(sortMenu.getByTestId('set-sort-order:descending')).toHaveAttribute('aria-checked', 'true');
  await sortMenu.getByTestId('set-sort-key:').click();
  await expect.poll(rowsIn(page)).toBe('call-the-plumber.md milk.md report.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toContain('sort:');
  await expect(page.getByTestId('set-sort-toggle')).toHaveText('Sort');
  // No sort: no way to choose which way.
  await page.getByTestId('set-sort-toggle').click();
  await expect(sortMenu.getByTestId('set-sort-key:')).toHaveAttribute('aria-checked', 'true');
  await expect(sortMenu.getByTestId('set-sort-order:ascending')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sortMenu).toHaveCount(0);

  // Due taken away: the column gone, every document's field as it was.
  await page.getByTestId('set-columns-toggle').click();
  await page.getByTestId('set-column-open:due').click();
  await page.getByTestId('set-column-remove:due').click();
  await expect(page.getByTestId(`set-field:${folder}/milk.md:due`)).toHaveCount(0);
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).not.toContain('key: due');
  expect(readIn(`${folder}/milk.md`)).toContain('due: 2026-12-02');
  // Done still before the title.
  expect(readIn(`${folder}/.kuraa-set.yml`)).toContain('    titleAt: 1\n');
  // Columns closed by its button again.
  await page.getByTestId('set-columns-toggle').click();
  await expect(page.getByTestId('set-columns')).toHaveCount(0);

  // A document opened from its row; the folder clicked again shows its list, not the corkboard.
  await page.getByTestId(`set-row:${folder}/milk.md`).locator('.sets-item-title').click();
  await expect(page.getByTestId('set-view')).toHaveCount(0);
  // Its set's row marked as the open document is, the document not in the tree.
  await expect(page.locator(`[role="treeitem"][data-path="${folder}"]`)).toHaveAttribute('aria-current', 'page');
  // The way back at its top left (0167): its set, the workspace not with it; clicked, the set's list.
  await expect(page.getByTestId('document-crumbs')).toHaveText(folder);
  // With the sidebar put away (0168): clear of Back and Forward, on their line, at the page's top left (0565).
  await page.getByTestId('editor').locator('p').first().click();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Backslash`);
  const sidebar = page.getByTestId('sidebar');
  await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(2);
  const show = (await page.getByTestId('show-navigation').boundingBox())!;
  const crumbs = (await page.getByTestId('document-crumbs').boundingBox())!;
  const forward = (await page.getByTestId('pane-forward').boundingBox())!;
  expect(show.x).toBeLessThan(40);
  expect(crumbs.x).toBeGreaterThanOrEqual(forward.x + forward.width);
  expect(crumbs.y).toBeLessThan(forward.y + forward.height);
  await page.getByTestId('show-navigation').click();
  await page.getByTestId(`document-crumb:${folder}`).click();
  await expect(page.getByTestId('set-view')).toBeVisible();
  // A set at the top level has no folders above it; the workspace is not one (0167).
  await expect(page.getByTestId('set-title')).toHaveText(folder);
  await expect(page.locator('[data-testid^="set-crumb:"]')).toHaveCount(0);
  // Opened again, and the folder clicked in the tree: its list too.
  await page.getByTestId(`set-row:${folder}/milk.md`).locator('.sets-item-title').click();
  await expect(page.getByTestId('set-view')).toHaveCount(0);
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('set-view')).toBeVisible();
  // Its list alone (0164): no corkboard, outline or text to switch to, so no switch.
  await expect(page.locator('[data-testid^="set-view:"]')).toHaveCount(0);
});

test('a column’s name being typed as the list changes stays as typed, and is kept on Enter', async ({ page }) => {
  const folder = `typed-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await fromMenu(page, page.getByTestId(`folder:${folder}`), 'context:make-set');
  await page.getByTestId('set-column-new-name').fill('Done');
  await page.getByTestId('set-column-add').click();
  const name = page.getByTestId('set-column-name:done');
  await name.fill('Finished');
  // A document made elsewhere: the list answers again, and is drawn again, before the name is kept.
  expect((await doc(`${folder}/bread.md`, '---\ntitle: Buy bread\n---\n\nBrown.\n')).status).toBe(201);
  await expect.poll(rowsIn(page)).toContain('bread.md');
  await expect(name).toHaveValue('Finished');
  await name.press('Enter');
  await expect(page.getByTestId('set-head:done')).toHaveText('Finished');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    name: Finished\n');
});

test('a box checked while a list asked for before it is on its way: the list, answering after, does not uncheck it', async ({ page }) => {
  const folder = `race-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await fromMenu(page, page.getByTestId(`folder:${folder}`), 'context:make-set');
  await page.getByTestId('set-column-new-name').fill('Done');
  await page.getByTestId('set-column-new-type').selectOption('checkbox');
  await page.getByTestId('set-column-add').click();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    type: checkbox\n');
  const box = page.getByTestId(`set-check:${folder}/milk.md:done`);
  await expect(box).not.toBeChecked();

  // Every list of the set the page asks for from here, fetched when asked (so it says what the host had then), and
  // answered only when let go: as a slow network, or a busy host, answers late.
  const lists = '**/api/features/*/set?folder=*';
  const held: (() => Promise<void>)[] = [];
  await page.route(lists, (route) => {
    // Fetched at once, held from the moment it is asked for.
    const response = route.fetch();
    response.catch(() => {});
    // One asked for after the change was told (0204: the change feed), still held when the routes go, has gone on by itself.
    held.push(async () => route.fulfill({ response: await response }).catch(() => undefined));
  });
  const letGo = async () => {
    for (const answer of held.splice(0)) await answer();
  };

  // The column's default chosen (as in the test above, just before its box is checked): the set kept, then its list
  // asked for again, which waits.
  const kept = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/features\/[^/]+\/set$/.test(r.url()) && !!r.request().postData()?.includes('"default":false'));
  await page.getByTestId('set-column-default:done').selectOption('false');
  await kept;
  await expect.poll(() => held.length).toBeGreaterThan(0);
  // Checked while that list is on its way, the box's change itself held on its way to the host (sent on when let go),
  // so every list waiting answers before the host has it, saying the box as it was.
  const header: { send?: () => Promise<void> } = {};
  await page.route('**/api/documents/header', (route) => {
    header.send = () => route.continue();
  });
  // The columns, dropped down over the list (0535), closed first.
  await page.keyboard.press('Escape');
  await box.check();
  await expect.poll(() => !!header.send).toBe(true);
  await letGo();
  await page.waitForTimeout(300);
  await expect(box).toBeChecked();
  // The change sent on, and the lists from here answered as asked.
  await header.send!();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await letGo();
  await expect.poll(() => readIn(`${folder}/milk.md`)).toContain('\ndone: true\n');
  await expect(box).toBeChecked();
});

test('a set’s columns arranged by their headings (0144); a file shown as it is in one, the way back over it (0764)', async ({ page }) => {
  const folder = `headings-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n')).status).toBe(201);
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  writeFileSync(join(E2E.dir, folder, 'map.png'), Buffer.from(pixel, 'base64'));
  writeFileSync(join(E2E.dir, folder, '.kuraa-set.yml'), 'properties:\n  - key: done\n    name: Done\n    type: checkbox\n  - key: due\n    name: Due\n    type: date\nviews:\n  - type: list\n');
  await page.goto(`/?token=${E2E.token}&name=Writer&email=writer%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  const heads = page.getByTestId('set-head').locator('button');
  await expect(heads).toHaveText(['Title', 'Done', 'Due']);
  // A picture in the folder is in its list too, by its name, after its documents: no values, and pressed, it opens (1108).
  const map = page.getByTestId(`set-file:${folder}/map.png`);
  await expect(map).toHaveText('map.png');
  await expect(page.locator('.sets-file')).toHaveCount(1);
  await map.click();
  await expect(page.getByTestId('image-file')).toBeVisible();
  await page.getByTestId(`folder:${folder}`).click();
  await expect(map).toBeVisible();
  await page.getByTestId('set-head:due').dragTo(page.getByTestId('set-head:title'), { targetPosition: { x: 3, y: 8 } });
  await expect(heads).toHaveText(['Due', 'Title', 'Done']);
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toMatch(/key: due[\s\S]*key: done[\s\S]*titleAt: 1/);
  // Pressed, a heading still sorts.
  await page.getByTestId('set-head:due').click();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('key: due\n      order: ascending');

  // The picture, found by its name: its set over it, clear of its bar; clicked, the set's list.
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+KeyP`);
  await page.keyboard.type(`${folder}/map`);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('image-file')).toBeVisible();
  const crumb = page.getByTestId(`document-crumb:${folder}`);
  await expect(crumb).toHaveText(folder);
  const bar = (await page.getByTestId('shown-file-band').locator('> *').first().boundingBox())!;
  const over = (await page.getByTestId('document-crumbs').boundingBox())!;
  expect(over.y + over.height).toBeLessThanOrEqual(bar.y + 1);
  await crumb.click();
  await expect(page.getByTestId('set-view')).toBeVisible();
});

test('a set left without columns opens again as its list, its columns not opened each time', async ({ page }) => {
  const folder = `bare-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await fromMenu(page, page.getByTestId(`folder:${folder}`), 'context:make-set');
  // Just made: its columns open, to choose them; closed with none chosen.
  await expect(page.getByTestId('set-columns')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('set-columns')).toHaveCount(0);

  // The page opened again and the set with it: its list, the columns behind their button.
  await page.reload();
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('set-title')).toHaveText(folder);
  await expect(page.getByTestId(`set-row:${folder}/milk.md`)).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('set-columns')).toHaveCount(0);
  await page.getByTestId('set-columns-toggle').click();
  await expect(page.getByTestId('set-columns')).toBeVisible();
});

test('a document added under filters takes what they set; a default stands as a placeholder; the title takes the room left (0278)', async ({ page, browserName }) => {
  const folder = `filtered-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\nstatus: doing\ndone: true\ntags: [home]\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  expect((await doc(`${folder}/report.md`, '---\ntitle: Write the report\nstatus: todo\n---\n\nThe quarterly one.\n')).status).toBe(201);
  const made = await api('/api/features/sets/set', {
    method: 'POST',
    body: JSON.stringify({
      folder,
      properties: [
        { key: 'status', name: 'Status', type: 'select', options: ['todo', 'doing'] },
        { key: 'done', name: 'Done', type: 'checkbox', default: false },
        { key: 'tags', name: 'Tags', type: 'tags' },
        { key: 'note', name: 'Note', type: 'text', default: 'none' },
      ],
      list: { filters: [{ key: 'status', op: 'is', value: 'doing' }, { key: 'done', op: 'checked' }, { key: 'tags', op: 'contains', value: 'home' }, { key: 'note', op: 'not-empty' }] },
    }),
  });
  expect(made.status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md');

  // Added under the filters: given what they set, so shown where it was added; the note, held by its default, not written.
  await page.getByTestId('set-new').fill('Water the plants');
  await page.getByTestId('set-new').press('Enter');
  await expect.poll(rowsIn(page)).toBe('water-the-plants.md milk.md');
  const added = withoutId(readIn(`${folder}/water-the-plants.md`));
  expect(added).toContain('status: doing\n');
  expect(added).toContain('done: true\n');
  expect(added).toMatch(/tags:\s*(\[\s*home\s*\]|\n\s+- home)/);
  expect(added).not.toContain('note');

  // The note's default a placeholder: the field empty, to type in at once; left empty, nothing written.
  const note = page.getByTestId(`set-field:${folder}/milk.md:note`);
  await expect(note).toHaveValue('');
  await expect(note).toHaveAttribute('placeholder', 'none');
  await note.click();
  await page.keyboard.press('Tab');
  await note.fill('two litres');
  await note.press('Enter');
  await expect.poll(() => readIn(`${folder}/milk.md`)).toContain('note: two litres\n');
  expect(readIn(`${folder}/water-the-plants.md`)).not.toContain('note');
  // The default itself put in the field (as picking it from the list does): chosen, so written.
  const plantsNote = page.getByTestId(`set-field:${folder}/water-the-plants.md:note`);
  await plantsNote.fill('none');
  await plantsNote.press('Enter');
  await expect.poll(() => readIn(`${folder}/water-the-plants.md`)).toContain('note: none\n');

  // The title takes the room the other columns leave, each of them only as wide as it needs.
  const width = (id: string) => page.getByTestId(id).evaluate((e) => e.closest('[role="columnheader"]')!.getBoundingClientRect().width);
  const title = await width('set-head:title');
  for (const key of ['status', 'done', 'tags', 'note']) expect(await width(`set-head:${key}`), key).toBeLessThan(Math.min(160, title / 3));

  // A choice's options offered as it is typed: the one the arrows go to taken by Enter, and kept (no longer doing, so
  // no longer shown). A Mac's WebKit alone (the desktop app's): Chromium's options are a popup of its own, which
  // Playwright's keys never reach, and so are Linux's WebKit's (WebKitGTK, where CI runs WebKit).
  if (browserName !== 'webkit' || process.platform !== 'darwin') return;
  const status = page.getByTestId(`set-field:${folder}/milk.md:status`);
  await status.fill('t');
  await status.press('ArrowDown');
  await status.press('Enter');
  await expect.poll(() => readIn(`${folder}/milk.md`)).toContain('status: todo\n');
  await expect.poll(rowsIn(page)).toBe('water-the-plants.md');
});

test('documents added to a sorted set stay at its top, under the field, newest first, marked, until it is sorted again (0388, 0681)', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `sorted-${id}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n')).status).toBe(201);
  expect((await doc(`${folder}/report.md`, '---\ntitle: Write the report\n---\n')).status).toBe(201);
  const body = { folder, properties: [{ key: 'done', type: 'checkbox', default: false }], list: { sort: { key: 'title', descending: false } } };
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify(body) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md report.md');

  // Two added, the second sorted after the first by its title: shown at the top, newest first, as added, marked, the
  // field kept for the next.
  const field = page.getByTestId('set-new');
  await field.fill('Answer the letter');
  await field.press('Enter');
  await expect.poll(rowsIn(page)).toBe('answer-the-letter.md milk.md report.md');
  await expect(field).toBeFocused();
  // Shown at once as Enter is pressed, the field emptied and kept for the next, while the host is still making it; then
  // the document it is, in the same place.
  let made!: () => void;
  const held = new Promise<void>((r) => (made = r));
  await page.route('**/api/features/sets/item', async (route) => {
    await held;
    await route.continue();
  });
  await field.fill('Ask about the roof');
  await field.press('Enter');
  await expect(page.getByTestId('set-adding:Ask about the roof')).toBeVisible();
  await expect(page.locator('.sets-new + .sets-row')).toHaveAttribute('data-testid', 'set-adding:Ask about the roof');
  await expect(field).toHaveValue('');
  await expect(field).toBeEnabled();
  await expect(field).toBeFocused();
  made();
  await expect.poll(rowsIn(page)).toBe('ask-about-the-roof.md answer-the-letter.md milk.md report.md');
  await expect(page.getByTestId('set-adding:Ask about the roof')).toHaveCount(0);
  await page.unroute('**/api/features/sets/item');
  await expect(page.getByTestId(`set-row:${folder}/ask-about-the-roof.md`)).toHaveClass(/\bsets-fresh\b/);
  await expect(page.getByTestId(`set-row:${folder}/milk.md`)).not.toHaveClass(/\bsets-fresh\b/);
  await expect(field).toBeFocused();

  // ↓ from the empty field: into the row just added, under it, its title, to fill it in.
  await field.press('ArrowDown');
  await expect(page.getByTestId(`set-item-title:${folder}/ask-about-the-roof.md`)).toBeFocused();

  // A title typed and the field left by a click elsewhere, no Enter: added all the same, the field not taking the focus back.
  await field.fill('Mend the fence');
  await page.getByTestId('set-title').click();
  await expect.poll(rowsIn(page)).toBe('mend-the-fence.md ask-about-the-roof.md answer-the-letter.md milk.md report.md');
  await expect(field).toHaveValue('');
  await expect(field).not.toBeFocused();

  // Sorted again (the other way, then back): each in its place, none marked.
  await page.getByTestId('set-head:title').click();
  await expect.poll(rowsIn(page)).toBe('report.md mend-the-fence.md milk.md ask-about-the-roof.md answer-the-letter.md');
  await page.getByTestId('set-head:title').click();
  await expect(page.getByTestId('set-sort-toggle')).toHaveText('Sort');
  await page.getByTestId('set-head:title').click();
  await expect.poll(rowsIn(page)).toBe('answer-the-letter.md ask-about-the-roof.md milk.md mend-the-fence.md report.md');
  await expect(page.locator('.sets-row.sets-fresh')).toHaveCount(0);

  // Return to add one, then Return again, nothing typed (0902): the one just added opened, as a page in place of the
  // set; the second Return pressed at once, while it may still be being made.
  await field.fill('Fix the gate');
  await field.press('Enter');
  await field.press('Enter');
  await expect(page.getByTestId('set-view')).toHaveCount(0);
  await expect(page.locator('h1.editor-title')).toHaveText('Fix the gate');
});

test('Open what you add opens one added by Return at once (1002)', async ({ page }) => {
  const folder = `open-added-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties: [] }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md');

  const field = page.getByTestId('set-new');

  // Open what you add, in Open in's menu: unticked at first, kept in the set's file once ticked.
  await page.getByTestId('set-open-as').click();
  await expect(page.getByTestId('set-open-added')).toContainText('Open what you add');
  await expect(page.getByTestId('set-open-added')).not.toContainText('✓');
  await page.getByTestId('set-open-added').click();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('openAdded: true');

  // One Return: made, and opened as a page in place of the set, as a click on it would.
  await field.fill('Fix the gate');
  await field.press('Enter');
  await expect(page.getByTestId('set-view')).toHaveCount(0);
  await expect(page.locator('h1.editor-title')).toHaveText('Fix the gate');

  // At once (1016): its title in its place while the host is still making it, then the document, the cursor in its text.
  let make = () => {};
  const held = new Promise<void>((r) => (make = r));
  await page.route('**/api/features/sets/item*', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByTestId('pane-back').click();
  await field.fill('Mend the fence');
  await field.press('Enter');
  await expect(page.getByTestId('pane-making').locator('h1')).toHaveText('Mend the fence');
  // Where the document's own will be, and as large: nothing moves as it comes.
  const placed = (at: Locator) => at.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const { x, y, width, height } = r.getBoundingClientRect();
    return { at: [x, y, width, height].map(Math.round), size: getComputedStyle(el).fontSize };
  });
  const making = await placed(page.getByTestId('pane-making').locator('h1'));
  // Typed before it is there (1036): its field has the cursor at once, and the editor takes the words and the cursor.
  await expect(page.getByTestId('pane-making-text')).toBeFocused();
  await page.keyboard.type('By Friday.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Bring nails.');
  make();
  await expect(page.getByTestId('pane-making')).toHaveCount(0);
  await expect(page.locator('h1.editor-title')).toHaveText('Mend the fence');
  await expect.poll(() => placed(page.locator('h1.editor-title'))).toEqual(making);
  await expect.poll(() => page.evaluate(() => {
    const at = document.activeElement;
    return at instanceof HTMLElement && at.isContentEditable && !at.matches('.editor-title');
  })).toBe(true);
  await page.keyboard.type(' Two posts.');
  await expect.poll(() => readIn(`${folder}/mend-the-fence.md`)).toContain('By Friday.\n\nBring nails. Two posts.');

  // Left before it is made: what was typed is in it all the same.
  let later = () => {};
  const heldAgain = new Promise<void>((r) => (later = r));
  await page.unroute('**/api/features/sets/item*');
  await page.route('**/api/features/sets/item*', async (route) => {
    await heldAgain;
    await route.continue();
  });
  await page.getByTestId('pane-back').click();
  await field.fill('Oil the hinge');
  await field.press('Enter');
  await expect(page.getByTestId('pane-making-text')).toBeFocused();
  await page.keyboard.type('The left one.');
  await page.getByTestId('pane-back').click();
  await expect(page.getByTestId('set-view')).toBeVisible();
  later();
  await expect.poll(() => { try { return readIn(`${folder}/oil-the-hinge.md`); } catch { return ''; } }).toContain('The left one.');
  await page.unroute('**/api/features/sets/item*');

  // Not made: back at the set, said, and what was typed in its field again.
  await page.route('**/api/features/sets/item*', (route) => route.fulfill({ status: 500, json: { error: 'No room' } }));
  await field.fill('Paint the door');
  await field.press('Enter');
  await expect(page.getByTestId('set-view')).toBeVisible();
  await expect(field).toHaveValue('Paint the door');
});

test('a title being typed in a set stays as files arrive and how components stand is said again, as a workspace is copied here (0786)', async ({ page }) => {
  const folder = `copying-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties: [] }) })).status).toBe(200);
  // How components stand, said a little otherwise each time it is asked (asked again as the files change): the
  // components in use worked out again, as when one comes on while a workspace is copied here.
  let asked = 0;
  await page.route((url) => url.pathname === '/api/features', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const res = await route.fetch();
    const body = (await res.json()) as { features?: Record<string, unknown>[] };
    if (!Array.isArray(body.features)) return route.fulfill({ response: res, json: body });
    asked++;
    await route.fulfill({ response: res, json: { ...body, features: body.features.map((f, n) => (n ? f : { ...f, asked })) } });
  });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md');
  const field = page.getByTestId('set-new');
  await field.click();
  await field.pressSequentially('Half a ti');
  await field.evaluate((el) => ((el as HTMLInputElement & { marked?: boolean }).marked = true));
  // Files arriving elsewhere in the workspace, as a copy brings them, its settings in `.kuraa/` among them: what makes
  // the page ask how components stand again (0911).
  const from = asked;
  const settings = join(E2E.dir, `.kuraa/arriving-${folder}.json`);
  for (let n = 0; n < 4; n++) expect((await doc(`arriving-${folder}/note-${n}.md`, `# Note ${n}\n`)).status).toBe(201);
  writeFileSync(settings, '{}\n');
  await expect(page.getByTestId(`folder:arriving-${folder}`)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => asked, { timeout: 15_000 }).toBeGreaterThan(from);
  rmSync(settings);
  // The same field, focused still, what was typed in it, nothing added.
  expect(await field.evaluate((el) => !!(el as HTMLInputElement & { marked?: boolean }).marked)).toBe(true);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Half a ti');
  await expect.poll(rowsIn(page)).toBe('milk.md');
});

test('a row changed in a sorted set stays where it is, its change written, until the mouse leaves the list (0540, 0650)', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `held-${id}`;
  expect((await doc(`${folder}/apple.md`, '---\ntitle: Apple\npoints: 1\n---\n')).status).toBe(201);
  expect((await doc(`${folder}/pear.md`, '---\ntitle: Pear\npoints: 2\n---\n')).status).toBe(201);
  expect((await doc(`${folder}/plum.md`, '---\ntitle: Plum\npoints: 3\n---\n')).status).toBe(201);
  const body = { folder, properties: [{ key: 'points', type: 'number' }], list: { sort: { key: 'points', descending: false } } };
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify(body) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('apple.md pear.md plum.md');

  /** A change made in the list: written, then the list asked for again after it, as it is after every change. */
  const changed = async (change: () => Promise<void>) => {
    const written = page.waitForResponse((r) => r.url().endsWith('/api/documents/header'));
    await change();
    await written;
    await page.waitForResponse((r) => /\/api\/features\/sets\/set\?/.test(r.url()));
  };
  // Apple given the most points, then a title sorting last: kept first, where it was clicked, both written.
  await changed(async () => {
    const points = page.getByTestId(`set-field:${folder}/apple.md:points`);
    await points.click();
    await points.fill('9');
    await points.press('Enter');
  });
  await expect.poll(() => readIn(`${folder}/apple.md`)).toContain('points: 9');
  expect(await rowsIn(page)()).toBe('apple.md pear.md plum.md');
  await page.getByTestId(`set-head:title`).click();
  await expect.poll(rowsIn(page)).toBe('apple.md pear.md plum.md');
  await page.getByTestId(`set-row:${folder}/apple.md`).hover();
  await page.getByTestId(`set-rename:${folder}/apple.md`).click();
  await changed(async () => {
    await page.keyboard.type('Zucchini');
    await page.keyboard.press('Enter');
  });
  await expect.poll(() => readIn(`${folder}/apple.md`)).toContain('title: Zucchini');
  expect(await rowsIn(page)()).toBe('apple.md pear.md plum.md');

  // Done in the list, the mouse gone from it: where its values put it (0650).
  await page.getByTestId(`folder:${folder}`).hover();
  await expect.poll(rowsIn(page)).toBe('pear.md plum.md apple.md');

  // Sorted again (the other way, then back): where its values put it.
  await page.getByTestId('set-head:title').click();
  await expect.poll(rowsIn(page)).toBe('apple.md plum.md pear.md');
  await page.getByTestId('set-head:points').click();
  await expect.poll(rowsIn(page)).toBe('pear.md plum.md apple.md');
});

test('a set moved into another folder is still a set', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `todo-${id}`;
  // Named to sort just after the set, so that both rows are on screen together, however many folders earlier specs
  // left: a drag that has to scroll the tree on its way is not one Playwright's drag survives.
  const home = `${folder}-home`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  expect((await doc(`${home}/note.md`, '---\ntitle: A note\n---\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties: [{ key: 'done', type: 'checkbox', default: false }] }) })).status).toBe(200);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('set-title')).toHaveText(folder);

  // Dragged onto the other folder in the tree, in steps, the pointer kept over it a moment, and dragged again while the
  // set has not moved: WebKit on Linux, let go before a dragover has said where, drops nowhere, and shows no drop target
  // to wait for first (as the row dragged out of a set, below). A drop that landed nowhere moved nothing, so a second try
  // is safe; the set moved is what the test waits on.
  // The rows in the middle of the tree first: near its edge the tree scrolls itself while something is dragged
  // (pageDrags' auto-scroll), moving the folder out from under the pointer, as one 27px above the window's foot did.
  const moved = () => page.getByTestId(`folder:${home}/${folder}`).count();
  await expect.poll(async () => {
    if (await moved()) return true;
    await page.getByTestId(`folder:${home}`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const grip = (await page.getByTestId(`folder:${folder}`).boundingBox())!;
    const into = (await page.getByTestId(`folder:${home}`).boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(into.x + into.width / 2, into.y + into.height / 2, { steps: 8 });
    await page.mouse.move(into.x + into.width / 2 + 2, into.y + into.height / 2);
    await page.mouse.up();
    return (await moved()) > 0 || (await page.waitForTimeout(500), (await moved()) > 0);
  }, { timeout: 20_000, intervals: [0] }).toBe(true);
  await expect(page.getByTestId(`folder:${folder}`)).toHaveCount(0);
  await expect(page.getByTestId(`folder:${home}/${folder}`)).toBeVisible();
  await expect(page.getByTestId(`mark:set:${home}/${folder}`)).toBeVisible();
  await page.getByTestId(`folder:${home}/${folder}`).click();
  await expect(page.getByTestId('set-title')).toHaveText(folder);
  await expect(page.getByTestId(`set-row:${home}/${folder}/milk.md`)).toBeVisible();
});

test('a folder is not dropped into a set; a document is dragged out of one by its title, which opens it, and typed in from ✎', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `out-${id}`;
  // Named to sort just after the set, so that both rows are on screen together (as above).
  const home = `${folder}-home`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  expect((await doc(`${folder}/report.md`, '---\ntitle: Write the report\n---\n\nThe quarterly one.\n')).status).toBe(201);
  expect((await doc(`${home}/note.md`, '---\ntitle: A note\n---\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties: [] }) })).status).toBe(200);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md report.md');

  // A folder dropped onto the set's row: not taken (a set's list shows its documents alone, so it would be out of sight),
  // and it stays where it is: the list below does not take it to the top level's end (1118).
  const order = readIn('.kuraa-order');
  await page.getByTestId(`folder:${home}`).dragTo(page.getByTestId(`folder:${folder}`));
  await page.waitForTimeout(300);
  await expect(page.getByTestId(`folder:${home}`)).toBeVisible();
  expect(readIn(`${home}/note.md`)).toContain('title: A note');
  expect(readIn(`${folder}/${home}/note.md`)).toBe('');
  expect(readIn('.kuraa-order')).toBe(order);

  // A row's ✎ (shown as the pointer is over its title): typed in, its text selected to type over; Esc puts it back.
  const titleCell = (p: string) => page.getByTestId(`set-item-title:${p}`).locator('..');
  const report = page.getByTestId(`set-item-title:${folder}/report.md`);
  await titleCell(`${folder}/report.md`).hover();
  await page.getByTestId(`set-rename:${folder}/report.md`).click();
  await expect(report).toBeFocused();
  expect(await report.evaluate((e) => [(e as HTMLInputElement).selectionStart, (e as HTMLInputElement).selectionEnd])).toEqual([0, 'Write the report'.length]);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type(' now');
  await page.keyboard.press('Enter');
  await expect.poll(() => readIn(`${folder}/report.md`)).toContain('title: Write the report now\n');
  await expect(report).not.toBeFocused();

  // A row dragged by its title onto a folder in the tree: out of the set, into that folder.
  // The folder in view first: earlier specs' folders may fill the tree above it, and a drop off the screen lands nowhere.
  await page.getByTestId(`folder:${home}`).scrollIntoViewIfNeeded();
  // Moved there in steps, the pointer kept over it a moment: WebKit on Linux, given one move, drops before a dragover
  // has said where, and the drop lands nowhere.
  const grip = (await titleCell(`${folder}/milk.md`).boundingBox())!;
  const into = (await page.getByTestId(`folder:${home}`).boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(into.x + into.width / 2, into.y + into.height / 2, { steps: 8 });
  await page.mouse.move(into.x + into.width / 2 + 2, into.y + into.height / 2);
  await page.mouse.up();
  await expect.poll(() => readIn(`${home}/milk.md`)).toContain('title: Buy milk');
  expect(readIn(`${folder}/milk.md`)).toBe('');
  await expect.poll(rowsIn(page)).toBe('report.md');

  // A row's title clicked (0493): the document opened, as a page by default, in place of the set.
  // The pointer moved first, as a person's would: after a drop, Pragmatic drag and drop leaves a "honey pot" where the
  // drag began (Buy milk's title, where Write the report now has moved up to) until the next pointermove, and
  // Playwright looks at what is under the point before it moves there (Firefox: the click lands on the honey pot).
  await page.mouse.move(into.x + into.width / 2, into.y + into.height / 2 + 4);
  await titleCell(`${folder}/report.md`).click();
  await expect(page.getByTestId('set-view')).toHaveCount(0);
  await expect(page.locator('h1.editor-title')).toHaveText('Write the report now');
});

test('the folders in a set’s own are above its documents, each to go to, with the way back; hidden ones and a document’s own files not among them (1118)', async ({ page }) => {
  const folder = `within-${Date.now().toString(36)}`;
  for (const [path, title] of [['milk.md', 'Buy milk'], ['report.md', 'Write the report'], ['Old ones/2025/roof.md', 'The roof'], ['Old ones/gate.md', 'The gate'], ['Kept/shed.md', 'The shed']] as const) {
    expect((await doc(`${folder}/${path}`, `---\ntitle: ${title}\ndue: 2026-12-30\n---\n\nText of it.\n`)).status).toBe(201);
  }
  for (const path of ['.hidden', 'milk.md.files']) {
    mkdirSync(join(E2E.dir, folder, path));
    writeFileSync(join(E2E.dir, folder, path, 'notes.md'), 'Notes.\n');
  }
  const properties = [{ key: 'due', name: 'Due', type: 'date' }, { key: 'state', name: 'State', type: 'select', options: ['Doing', 'Done'] }];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties, list: { sort: { key: 'title', descending: false }, filters: [{ key: 'title', op: 'contains', value: 'milk' }] } }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  // Whatever the filter and the sort: they are of its documents, and the count too.
  await expect.poll(rowsIn(page)).toBe('milk.md');
  await expect(page.getByTestId('set-summary')).toHaveText('1 of 2 documents');
  const folders = page.getByTestId('set-folders').getByRole('button');
  await expect(folders).toHaveText(['Kept', 'Old ones']);
  // The tree lists nothing in the set.
  await expect(page.getByTestId(`folder:${folder}/Kept`)).toHaveCount(0);

  // On the board and the calendar too.
  for (const as of ['board:state', 'calendar:due', 'list']) {
    await page.getByTestId('set-view-as').click();
    await page.getByTestId(`set-view-as:${as}`).click();
    await expect(page.getByTestId('set-view-as')).toHaveText(as === 'list' ? /List/ : as.startsWith('board') ? /Board/ : /Calendar/);
    await expect(folders).toHaveText(['Kept', 'Old ones']);
  }

  // Opened, from the keyboard, in its own view, its set still marked in the tree; the folder in it the same way.
  await folders.filter({ hasText: 'Old ones' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cork-title')).toHaveText('Old ones');
  await expect(page.locator(`[role="treeitem"][data-path="${folder}"]`)).toHaveClass(/files-shown/);
  await page.getByTestId(`card-open:${folder}/Old ones/2025`).click();
  await expect(page.getByTestId('cork-title')).toHaveText('2025');
  // A document there says where it is, and leads back up, to the set's list.
  await page.getByTestId(`card-open:${folder}/Old ones/2025/roof.md`).click();
  await expect(page.locator('h1.editor-title')).toHaveText('The roof');
  await page.getByTestId(`document-crumb:${folder}/Old ones`).click();
  await expect(page.getByTestId('cork-title')).toHaveText('Old ones');
  await page.getByTestId(`cork-crumb:${folder}`).click();
  await expect(page.getByTestId('set-title')).toHaveText(folder);

  // Its menu is a folder's: renamed there, it has its new name.
  await folders.filter({ hasText: 'Kept' }).click({ button: 'right' });
  await page.getByTestId('context:rename-folder').click();
  await page.getByTestId('ask').getByRole('textbox').fill(`${folder}/Put by`);
  await page.getByTestId('ask').getByRole('button', { name: 'Rename' }).click();
  await expect(folders).toHaveText(['Old ones', 'Put by']);
  expect(readIn(`${folder}/Put by/shed.md`)).toContain('The shed');
  // At a phone's width too, the page no wider than it.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(folders).toHaveText(['Old ones', 'Put by']);
  expect(await page.getByTestId('set-view').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  // ⌘-click: in a tab of its own.
  await folders.filter({ hasText: 'Put by' }).click({ modifiers: ['ControlOrMeta'] });
  await expect(page.getByTestId('cork-title')).toHaveText('Put by');
});

test('a set’s columns under its documents’ titles, changed there: Done checked from the document (0375)', async ({ page }) => {
  const folder = `requests-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/dark.md`, '---\ntitle: Dark mode\npriority: high\n---\n\nInvert pages.\n')).status).toBe(201);
  expect((await doc(`plain-${folder}.md`, '---\ntitle: Plain\n---\n\nIn no set.\n')).status).toBe(201);
  const properties = [
    { key: 'done', name: 'Done', type: 'checkbox', default: false, finishes: true, page: true },
    { key: 'priority', name: 'Priority', type: 'select', options: ['low', 'high'], page: true },
    { key: 'notes', name: 'Notes', type: 'text' },
  ];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties }) })).status).toBe(200);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId(`set-row:${folder}/dark.md`).locator('.sets-item-title').click();
  await expect(page.locator('.editor-title')).toHaveText('Dark mode');

  // Under the title: the columns the set puts there, as the document has them; Notes not.
  await expect(page.locator('.editor-title-block [data-testid="set-page"]')).toBeVisible();
  const done = page.getByTestId('set-page-input-done').locator('input');
  await expect(done).not.toBeChecked();
  await expect(page.getByTestId('set-page-input-priority').locator('select')).toHaveValue('high');
  await expect(page.getByTestId('set-page-field-notes')).toHaveCount(0);

  // The arrow keys between the title, the line and the text (1153), nothing in it changed on the way.
  await page.locator('.editor-title').click();
  await page.keyboard.press('ArrowDown');
  await expect(done).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.editor-title')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('Now: ');
  await expect(page.locator('.ProseMirror > p').first()).toHaveText('Now: Invert pages.');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.ProseMirror > p').first()).toHaveText('Invert pages.');
  await page.keyboard.press('ArrowUp');
  await expect(done).toBeFocused();

  // Checked there: into the header, as the list would write it.
  await done.check();
  await expect.poll(() => withoutId(readIn(`${folder}/dark.md`))).toBe('---\ntitle: Dark mode\npriority: high\ndone: true\n---\n\nInvert pages.\n');
  // The list says so: finished.
  await page.getByTestId(`document-crumb:${folder}`).click();
  await expect(page.getByTestId(`set-row:${folder}/dark.md`)).toHaveClass(/\bsets-row-finished\b/);

  // A document in no set: no line under its title.
  await page.getByTestId(`file:plain-${folder}.md`).click();
  await expect(page.locator('.editor-title')).toHaveText('Plain');
  await expect(page.locator('.editor-title-block > .editor-under-title')).toBeHidden();
});

test('a set whose columns do not fit is a list of its documents: the first checkbox before each title, the values pressed for a sheet of its fields (0546)', async ({ page }) => {
  const folder = `narrow-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/dark.md`, '---\ntitle: Dark mode for the editor\npriority: high\ntags: [ui, theme]\ndue: 2026-12-12\nowner: Mira\n---\n\nInvert pages.\n')).status).toBe(201);
  expect((await doc(`${folder}/spell.md`, '---\ntitle: Spell check\ndone: true\n---\n\nIn German.\n')).status).toBe(201);
  const properties = [
    { key: 'priority', name: 'Priority', type: 'select', options: ['low', 'high'] },
    { key: 'done', name: 'Done', type: 'checkbox', default: false, finishes: true },
    { key: 'tags', name: 'Tags', type: 'tags' },
    { key: 'due', name: 'Due', type: 'date' },
    { key: 'estimate', name: 'Estimate', type: 'number' },
    { key: 'owner', name: 'Owner', type: 'text' },
    { key: 'blocked', name: 'Blocked', type: 'checkbox', default: false },
  ];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties }) })).status).toBe(200);
  // A set of a title and a checkbox alone, which fits where many columns do not.
  const small = `${folder}-small`;
  expect((await doc(`${small}/milk.md`, '---\ntitle: Buy milk\n---\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder: small, properties: [{ key: 'done', name: 'Done', type: 'checkbox', default: false }] }) })).status).toBe(200);

  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  // Room for every column: the table, its headings.
  await expect(page.getByTestId('set-head')).toBeVisible();
  await expect(page.getByTestId(`set-card-title:${folder}/dark.md`)).toHaveCount(0);

  // A phone's width: a list, no headings; Done (the first checkbox, though not the first column) before each title.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByTestId('set-head')).toHaveCount(0);
  const row = page.getByTestId(`set-row:${folder}/dark.md`);
  await expect(row.getByTestId(`set-card-title:${folder}/dark.md`)).toHaveText('Dark mode for the editor');
  expect(await row.locator('.sets-card-check, .sets-card-title').evaluateAll((els) => els.map((e) => e.className.split(' ')[0]))).toEqual(['sets-card-check', 'sets-item-title']);
  await expect(page.getByTestId(`set-check:${folder}/spell.md:done`)).toBeChecked();
  // Its values as they read, those empty left out (Blocked unchecked, no Estimate); nothing scrolls across.
  const values = page.getByTestId(`set-card-values:${folder}/dark.md`);
  for (const [key, text] of [['priority', 'high'], ['tags', 'ui'], ['owner', 'OwnerMira']]) await expect(values.locator(`[data-key="${key}"]`).first()).toHaveText(text!);
  await expect(values.locator('[data-key="due"]')).toContainText('Due');
  await expect(values.locator('[data-key="blocked"], [data-key="estimate"]')).toHaveCount(0);
  expect(await page.getByTestId('set-view').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  // One being made stands where it will be (1023): its box and its title in line with the others'.
  let made!: () => void;
  const held = new Promise<void>((r) => (made = r));
  await page.route('**/api/features/sets/item', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByTestId('set-new').fill('Fold the map');
  await page.getByTestId('set-new').press('Enter');
  const leftOf = async (title: Locator) => Math.round((await title.boundingBox())!.x);
  expect(await leftOf(page.getByTestId('set-adding:Fold the map').locator('.sets-card-title-text'))).toBe(await leftOf(page.getByTestId(`set-card-title:${folder}/dark.md`)));
  made();
  await expect(page.getByTestId(`set-card-title:${folder}/fold-the-map.md`)).toBeVisible();
  await page.unroute('**/api/features/sets/item');

  // A value pressed: the document's fields in a sheet, that one marked; one typed in, kept as a press outside closes it.
  await values.locator('[data-key="due"]').click();
  const sheet = page.getByTestId('set-fields-drop');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId('set-fields-field:due')).toHaveClass(/sets-fields-pressed/);
  await sheet.getByTestId('set-fields-input:estimate').locator('input').fill('5');
  await page.getByTestId('set-title').click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => readIn(`${folder}/dark.md`)).toContain('estimate: 5\n');
  await expect(values.locator('[data-key="estimate"]')).toHaveText('Estimate5');
  // The first checkbox, ticked in place.
  await page.getByTestId(`set-check:${folder}/dark.md:done`).click();
  await expect.poll(() => readIn(`${folder}/dark.md`)).toContain('done: true\n');

  // Its title typed in from ✎, in place of its text until it is left.
  await page.getByTestId(`set-card-title:${folder}/dark.md`).hover();
  await page.getByTestId(`set-rename:${folder}/dark.md`).click();
  await page.getByTestId(`set-item-title:${folder}/dark.md`).fill('Dark mode');
  await page.getByTestId(`set-item-title:${folder}/dark.md`).press('Enter');
  await expect(page.getByTestId(`set-card-title:${folder}/dark.md`)).toHaveText('Dark mode');
  await expect.poll(() => readIn(`${folder}/dark.md`)).toContain('title: Dark mode\n');

  // Wide again: the table.
  await page.setViewportSize({ width: 1400, height: 800 });
  await expect(page.getByTestId('set-head')).toBeVisible();

  // A small tablet's width: the set of many columns a list there, the small set still a table.
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.getByTestId('set-head')).toHaveCount(0);
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.getByTestId(`folder:${small}`).click();
  await expect(page.getByTestId('set-title')).toHaveText(small);
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.getByTestId(`set-row:${small}/milk.md`)).toBeVisible();
  await expect(page.getByTestId('set-head')).toBeVisible();
});

test('at a phone’s width (0679): Open in offers what differs there, a sheet closes by its handle, a picture pasted for a new document is put in it', async ({ page }) => {
  const folder = `phone-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/dark.md`, '---\ntitle: Dark mode for the editor\npriority: high\ndue: 2026-12-12\nowner: Mira\n---\n\nInvert pages.\n')).status).toBe(201);
  // Columns that do not fit a phone's width: a list, each document's values pressed for its sheet (0546).
  const properties = [
    { key: 'priority', name: 'Priority', type: 'select', options: ['low', 'high'] },
    { key: 'tags', name: 'Tags', type: 'tags' },
    { key: 'due', name: 'Due', type: 'date' },
    { key: 'estimate', name: 'Estimate', type: 'number' },
    { key: 'owner', name: 'Owner', type: 'text' },
  ];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties, list: { open: 'center-peek' } }) })).status).toBe(200);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId('show-navigation').click();
  await page.getByTestId(`folder:${folder}`).click();

  // A peek the window's width: one Peek, which the set's Centre peek is shown as; no new pane, as a pane is a tab here.
  await expect(page.getByTestId('set-open-as')).toHaveText('Open in · Peek');
  await page.getByTestId('set-open-as').click();
  await expect(page.locator('[data-testid^="set-open-as:"]')).toHaveText(['Page', 'New tab', '✓Peek']);
  await page.keyboard.press('Escape');
  expect(readIn(`${folder}/.kuraa-set.yml`)).toContain('center-peek');

  // A value pressed: its sheet, with a handle at its head that closes it.
  await page.getByTestId(`set-card-values:${folder}/dark.md`).click();
  const sheet = page.getByTestId('set-fields-drop');
  await expect(sheet).toBeVisible();
  await sheet.getByTestId('window-sheet-grab').click();
  await expect(sheet).toHaveCount(0);

  // A picture pasted where a new document's title is typed: a document of that title, the picture kept beside it, in its text.
  const field = page.getByTestId('set-new');
  await field.fill('Screenshot');
  await field.evaluate((el) => {
    const data = new DataTransfer();
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    data.items.add(new File([png], 'image.png', { type: 'image/png' }));
    // Its data set on the event itself: Firefox gives a paste made by a page an empty clipboard of its own, whatever it is
    // made with (a person's paste carries the picture).
    const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: data });
    el.dispatchEvent(paste);
  });
  await expect(page.getByTestId(`set-row:${folder}/screenshot.md`)).toBeVisible();
  const date = new Date().toISOString().slice(0, 10);
  await expect.poll(() => readIn(`${folder}/screenshot.md`)).toContain(`![](screenshot.md.files/pasted-${date}.png)\n`);
  expect(readIn(`${folder}/screenshot.md.files/pasted-${date}.png`)).not.toBe('');
  await expect(field).toHaveValue('');
});

test('a set as a board: a column for each value of a choice, a card moved to another by dragging or the keyboard, which writes it (1116)', async ({ page }) => {
  const folder = `board-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/milk.md`, '---\ntitle: Buy milk\nowner: Mira\n---\n\nSemi-skimmed.\n')).status).toBe(201);
  expect((await doc(`${folder}/report.md`, '---\ntitle: Write the report\nstatus: Doing\npriority: high\n---\n\nThe quarterly one.\n')).status).toBe(201);
  expect((await doc(`${folder}/roof.md`, '---\ntitle: Mend the roof\nstatus: Waiting\n---\n')).status).toBe(201);
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  writeFileSync(join(E2E.dir, folder, 'map.png'), Buffer.from(pixel, 'base64'));
  const properties = [
    { key: 'status', name: 'Status', type: 'select', options: ['To do', 'Doing', 'Done'] },
    { key: 'priority', name: 'Priority', type: 'select', options: ['low', 'high'], default: 'low' },
    { key: 'owner', name: 'Owner', type: 'text' },
  ];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties }) })).status).toBe(200);
  await page.setViewportSize({ width: 1500, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('milk.md map.png roof.md report.md');

  // Shown as a board from the toolbar's menu, a board by each choice there is, and so for everyone, in the set's file.
  const view = page.getByTestId('set-view-as');
  await expect(view).toHaveText('View · List');
  await view.click();
  await expect(page.locator('[data-testid^="set-view-as:"]')).toHaveText([/List/, /Board by Status/, /Board by Priority/]);
  await page.getByTestId('set-view-as:board:status').click();
  await expect(view).toHaveText('View · Board');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('views:\n  - type: board\n    group: status\n    shown: true\n  - type: list\n');

  // The columns: the options, a value in use, and those without one; each with its cards.
  const column = (value: string) => page.getByTestId(`set-board-column:${value}`);
  const card = (name: string) => page.getByTestId(`set-board-card:${folder}/${name}`);
  const board = () => page.locator('[data-testid^="set-board-column:"]').evaluateAll((els) => els.map((el) =>
    `${(el as HTMLElement).dataset.testid!.slice('set-board-column:'.length)}: ${[...el.querySelectorAll<HTMLElement>('[data-path]')].map((c) => c.dataset.path!.replace(/^.*\//, '')).join(' ')}`.trim()));
  await expect.poll(board).toEqual(['To do:', 'Doing: report.md', 'Done:', 'Waiting: roof.md', ': milk.md map.png']);
  await expect(column('').getByRole('heading')).toHaveText('No Status'); // stale-specs: No Status is the board's column of those without one, by its choice's name
  // A card's other values, its column's left out; nothing written by looking.
  await expect(card('report.md')).toContainText('high');
  await expect(card('report.md')).not.toContainText('Doing');
  expect(readIn(`${folder}/milk.md`)).not.toContain('status');

  // Dragged to another column: its document's value.
  await card('milk.md').dragTo(column('Doing').locator('.sets-board-head'));
  await expect.poll(board).toEqual(['To do:', 'Doing: milk.md report.md', 'Done:', 'Waiting: roof.md', ': map.png']);
  await expect.poll(() => withoutId(readIn(`${folder}/milk.md`))).toBe('---\ntitle: Buy milk\nowner: Mira\nstatus: Doing\n---\n\nSemi-skimmed.\n');
  // A picture's fields are its settings' to change: it stays where it is, and is not opened beside the set.
  await card('map.png').dragTo(column('Done').locator('.sets-board-head'));
  await expect.poll(board).toEqual(['To do:', 'Doing: milk.md report.md', 'Done:', 'Waiting: roof.md', ': map.png']);
  await expect(page.getByTestId(`document-crumb:${folder}`)).toHaveCount(0);
  // Within its column, the folder's order, as in the list.
  await card('report.md').dragTo(card('milk.md'), { targetPosition: { x: 60, y: 3 } });
  await expect.poll(board).toEqual(['To do:', 'Doing: report.md milk.md', 'Done:', 'Waiting: roof.md', ': map.png']);
  await expect.poll(() => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l.endsWith('.md')).join(' ')).toBe('report.md milk.md roof.md');

  // From the keyboard: the next column, the focus staying with the card; and up in its own.
  const title = card('report.md').getByRole('button', { name: 'Write the report', exact: true });
  await title.press('Alt+Shift+ArrowRight');
  await expect.poll(board).toEqual(['To do:', 'Doing: milk.md', 'Done: report.md', 'Waiting: roof.md', ': map.png']);
  await expect(title).toBeFocused();
  await expect.poll(() => readIn(`${folder}/report.md`)).toContain('status: Done\n');
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  await expect.poll(board).toEqual(['To do:', 'Doing: report.md milk.md', 'Done:', 'Waiting: roof.md', ': map.png']);
  await expect(title).toBeFocused();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(board).toEqual(['To do:', 'Doing: milk.md report.md', 'Done:', 'Waiting: roof.md', ': map.png']);
  await expect(title).toBeFocused();
  // To the column of those without one: its field taken away.
  await card('report.md').dragTo(column('').locator('.sets-board-head'));
  await expect.poll(() => readIn(`${folder}/report.md`)).not.toContain('status');

  // Added in a column: with its value, the field kept for the next, gone as it is left.
  await page.getByTestId('set-board-add:Done').click();
  await expect(column('Done').getByTestId('set-new')).toBeFocused();
  await page.keyboard.type('Call the plumber');
  await page.keyboard.press('Enter');
  await expect(column('Done').getByTestId(`set-board-card:${folder}/call-the-plumber.md`)).toBeVisible();
  expect(readIn(`${folder}/call-the-plumber.md`)).toContain('status: Done\n');
  await expect(page.getByTestId('set-new')).toBeFocused();
  await page.getByTestId('set-title').click();
  await expect(page.getByTestId('set-new')).toHaveCount(0);

  // A card's fields in a sheet, its column's among them: how it is moved without dragging.
  await card('roof.md').hover();
  await page.getByTestId(`set-board-fields:${folder}/roof.md`).click();
  await page.getByTestId('set-fields-input:status').locator('select').selectOption('To do');
  await expect.poll(board).toEqual(['To do: roof.md', 'Doing: milk.md', 'Done: call-the-plumber.md', ': report.md map.png']);
  await page.keyboard.press('Escape');

  // At a phone's width the board is scrolled across, never the page.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(() => page.getByTestId('set-board').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.getByTestId('set-view').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1500, height: 800 });

  // By the other choice, whose default those without a value have: in its column, none for those without.
  await view.click();
  await page.getByTestId('set-view-as:board:priority').click();
  await expect.poll(async () => (await board()).map((c) => c.split(':')[0])).toEqual(['low', 'high', '']);
  await expect(column('low').getByTestId(`set-board-card:${folder}/milk.md`)).toBeVisible();
  await expect(page.getByTestId('set-board-add:')).toHaveCount(0);
  expect(readIn(`${folder}/milk.md`)).not.toContain('priority');

  // A card clicked: its document. The set's list again, as it was, the board kept in its file.
  await card('milk.md').click();
  await expect(page.locator('h1.editor-title')).toHaveText('Buy milk');
  await page.getByTestId(`document-crumb:${folder}`).click();
  await view.click();
  await page.getByTestId('set-view-as:list').click();
  await expect(page.getByTestId('set-head')).toBeVisible();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - type: board\n    group: priority\n  - type: list\n');
});

test('a set as a calendar: each document on its day, moved to another by dragging or the keyboard, which writes it, its time kept (1117)', async ({ page }) => {
  const folder = `calendar-${Date.now().toString(36)}`;
  // Days of the month it is now, in the middle of it, so that each is in the month shown and none is today's neighbour month's.
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [d9, d10, d11, d17, d18] = [9, 10, 11, 17, 18].map((d) => `${month}-${String(d).padStart(2, '0')}`) as [string, string, string, string, string];
  const earlier = new Date(now.getFullYear(), now.getMonth() - 1, 12);
  const dOld = `${earlier.getFullYear()}-${String(earlier.getMonth() + 1).padStart(2, '0')}-12`;
  expect((await doc(`${folder}/rent.md`, `---\ntitle: Pay the rent\ndue: ${dOld}\n---\n`)).status).toBe(201);
  expect((await doc(`${folder}/call.md`, `---\ntitle: Call the bank\ndue: ${d10} 14:30\n---\n`)).status).toBe(201);
  expect((await doc(`${folder}/report.md`, `---\ntitle: Write the report\ndue: ${d10}\nstatus: Doing\n---\n\nThe quarterly one.\n`)).status).toBe(201);
  expect((await doc(`${folder}/roof.md`, '---\ntitle: Mend the roof\n---\n')).status).toBe(201);
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  writeFileSync(join(E2E.dir, folder, 'map.png'), Buffer.from(pixel, 'base64'));
  const properties = [
    { key: 'due', name: 'Due', type: 'date' },
    { key: 'status', name: 'Status', type: 'select', options: ['To do', 'Doing', 'Done'] },
  ];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties }) })).status).toBe(200);
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toContain('map.png');

  // Shown as a calendar from the toolbar's menu, beside the board, and so for everyone, in the set's file.
  const view = page.getByTestId('set-view-as');
  await view.click();
  await expect(page.locator('[data-testid^="set-view-as:"]')).toHaveText([/List/, /Board by Status/, /Calendar by Due/]);
  await page.getByTestId('set-view-as:calendar:due').click();
  await expect(view).toHaveText('View · Calendar');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('views:\n  - type: calendar\n    date: due\n    shown: true\n  - type: list\n');

  // Each on its day, one with a time of day after the others; those without a date apart.
  const day = (d: string) => page.getByTestId(`set-day:${d}`);
  const entry = (name: string) => page.getByTestId(`set-entry:${folder}/${name}`);
  const named = (at: Locator) => async () => (await at.locator('[data-path]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path!.replace(/^.*\//, '')))).join(' ');
  const undated = page.getByTestId('set-undated');
  await expect.poll(named(day(d10))).toBe('report.md call.md');
  await expect(entry('call.md')).toContainText('14:30');
  await expect(undated.getByRole('heading')).toHaveText('No Due');
  await expect.poll(async () => (await named(undated)()).split(' ').sort().join(' ')).toBe('map.png roof.md');

  // Dragged to another day: its date, the time after it kept. One without a date onto a day; a picture stays where it is.
  await entry('call.md').dragTo(day(d17));
  await expect.poll(named(day(d17))).toBe('call.md');
  await expect.poll(() => readIn(`${folder}/call.md`)).toContain(`due: ${d17} 14:30\n`);
  await entry('roof.md').dragTo(day(d17));
  await expect.poll(named(day(d17))).toBe('roof.md call.md');
  await expect.poll(() => withoutId(readIn(`${folder}/roof.md`))).toBe(`---\ntitle: Mend the roof\ndue: ${d17}\n---\n`);
  await entry('map.png').dragTo(day(d17));
  await expect.poll(named(undated)).toBe('map.png');
  await expect.poll(named(day(d17))).toBe('roof.md call.md');
  await expect(page.getByTestId(`document-crumb:${folder}`)).toHaveCount(0);

  // From the keyboard: the arrows from day to day, Tab into a day's documents, and one moved a day or a week.
  await day(d9).focus();
  await page.keyboard.press('ArrowRight');
  await expect(day(d10)).toBeFocused();
  const title = entry('report.md').getByRole('button', { name: 'Write the report', exact: true });
  await title.focus();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect.poll(named(day(d11))).toBe('report.md');
  await expect(title).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect.poll(named(day(d18))).toBe('report.md');
  await expect(title).toBeFocused();
  await expect.poll(() => readIn(`${folder}/report.md`)).toContain(`due: ${d18}\n`);
  await page.keyboard.press('ArrowLeft');
  await expect(day(d17)).toBeFocused();

  // Its day changed in the sheet of its fields: the time kept there too.
  await entry('call.md').hover();
  await page.getByTestId(`set-entry-fields:${folder}/call.md`).click();
  const date = page.getByTestId('set-fields-input:due').locator('input');
  await date.fill(d18);
  await date.press('Enter');
  await expect.poll(() => readIn(`${folder}/call.md`)).toContain(`due: ${d18} 14:30\n`);
  await page.keyboard.press('Escape');
  await expect.poll(named(day(d18))).toBe('report.md call.md');

  // Added on a day: with that date, the field kept for the next, gone as it is left.
  await day(d10).hover();
  await page.getByTestId(`set-day-add:${d10}`).click();
  await expect(day(d10).getByTestId('set-new')).toBeFocused();
  await page.keyboard.type('Call the plumber');
  await page.keyboard.press('Enter');
  await expect(day(d10).getByTestId(`set-entry:${folder}/call-the-plumber.md`)).toBeVisible();
  expect(readIn(`${folder}/call-the-plumber.md`)).toMatch(new RegExp(`due: ["']?${d10}["']?\\n`));
  await page.getByTestId('set-title').click();
  await expect(page.getByTestId('set-new')).toHaveCount(0);

  // The month after and back to today's; a document opened from another month, that month again as it is left.
  const label = page.getByTestId('set-calendar-label');
  const here = await label.innerText();
  await page.getByTestId('set-calendar-on').click();
  await expect(label).not.toHaveText(here);
  await page.getByTestId('set-calendar-today').click();
  await expect(label).toHaveText(here);
  await page.getByTestId('set-calendar-back').click();
  const before = await label.innerText();
  await expect.poll(named(day(dOld))).toBe('rent.md');
  await entry('rent.md').click();
  await expect(page.locator('h1.editor-title')).toHaveText('Pay the rent');
  await page.getByTestId(`document-crumb:${folder}`).click();
  await expect(label).toHaveText(before);
  await page.getByTestId('set-calendar-today').click();

  // At a phone's width: how many a day has, and the chosen day's documents under the month; nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByTestId('set-day-list')).toBeVisible();
  await day(d18).click();
  await expect.poll(named(page.getByTestId('set-day-list'))).toBe('report.md call.md');
  await expect(day(d18).locator('.sets-day-count i')).toHaveCount(2);
  await expect(page.getByTestId('set-day-list')).toContainText('Doing');
  expect(await page.getByTestId('set-view').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1500, height: 1000 });

  // One clicked: its document. The set's list again, the calendar kept in its file.
  await entry('report.md').click();
  await expect(page.locator('h1.editor-title')).toHaveText('Write the report');
  await page.getByTestId(`document-crumb:${folder}`).click();
  await view.click();
  await page.getByTestId('set-view-as:list').click();
  await expect(page.getByTestId('set-head')).toBeVisible();
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - type: calendar\n    date: due\n  - type: list\n');
});

test('a set sorted by one field, then by another (1122): chosen from Sort, said on it, kept in its file', async ({ page }) => {
  const folder = `then-${Date.now().toString(36)}`;
  for (const [name, doing, points] of [['apple', true, 1], ['pear', false, 3], ['plum', true, 2], ['fig', false, 4]] as const) {
    expect((await doc(`${folder}/${name}.md`, `---\ntitle: ${name}\ndoing: ${doing}\npoints: ${points}\n---\n`)).status).toBe(201);
  }
  const properties = [{ key: 'doing', name: 'Doing', type: 'checkbox' }, { key: 'points', name: 'Points', type: 'number' }];
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder, properties, list: { sort: { key: 'doing', descending: true } } }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(rowsIn(page)).toBe('apple.md plum.md fig.md pear.md');
  const sort = page.getByTestId('set-sort-toggle');
  const menu = page.getByTestId('context-menu');
  await sort.click();
  await menu.getByTestId('set-sort-then').click();
  // Nothing yet; the sort's own field is not offered again.
  await expect(menu.getByTestId('set-then-key:')).toHaveAttribute('aria-checked', 'true');
  await expect(menu.getByTestId('set-then-key:doing')).toHaveCount(0);
  await menu.getByTestId('set-then-key:points').click();
  await expect(sort).toHaveText('Sort · Doing ▼, Points ▲');
  await expect.poll(rowsIn(page)).toBe('apple.md plum.md pear.md fig.md');
  await sort.click();
  await menu.getByTestId('set-sort-then').click();
  await menu.getByTestId('set-then-order:descending').click();
  await expect.poll(rowsIn(page)).toBe('plum.md apple.md fig.md pear.md');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('    sort:\n      key: doing\n      order: descending\n      then:\n        key: points\n        order: descending\n');
  // Its heading pressed, the other way: what comes after stays.
  await page.getByTestId('set-sort-toggle').click();
  await menu.getByTestId('set-sort-order:ascending').click();
  await expect.poll(rowsIn(page)).toBe('fig.md pear.md plum.md apple.md');
});

test('a set seen before is one row in the sidebar from the first, however late the host says which folders are sets (1122)', async ({ page }) => {
  const folder = `aaa-whole-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/inside.md`, '# Inside\n')).status).toBe(201);
  expect((await api('/api/features/sets/set', { method: 'POST', body: JSON.stringify({ folder }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await expect(page.getByTestId(`mark:set:${folder}`)).toBeVisible();
  // Kept with your settings, a moment after.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kuraa:you-feature:files') ?? '')).toContain(folder);

  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/features/sets/sets**', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByTestId(`folder:${folder}`)).toBeVisible();
  await expect(page.getByTestId(`mark:set:${folder}`)).toHaveCount(0);
  await expect(page.getByTestId(`file:${folder}/inside.md`)).toHaveCount(0);
  release();
  await expect(page.getByTestId(`mark:set:${folder}`)).toBeVisible();
  await expect(page.getByTestId(`file:${folder}/inside.md`)).toHaveCount(0);
});
