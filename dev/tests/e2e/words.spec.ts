// Word counts and document details (docs/decisions/0094-word-counts-and-document-details.md):
// the open document's words in its ⋯ menu, counted as it opens, and the
// day's; a target for it set in the Words panel, kept in its header; its
// details set in the inspector (0210), kept in its header, its label's colour by
// it in the file tree; its folder's words in Export, against a book target.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';

const MAC = process.platform === 'darwin';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};

test('words counted as typed, a document’s target and details kept in its header, a folder’s words in Export', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `words-${id}`;
  const path = `${folder}/a.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '---\ntitle: Arrival\n---\n\nOne two three four five.\n' }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/b.md`, content: '---\ntitle: Boats\n---\n\nSmall ones.\n' }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Counter&email=c%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');

  // At the foot of the ⋯ menu, below when it was saved: its words (not its header's), counted as it opens, and the total today.
  const menuWords = async () => {
    await page.getByTestId('document-menu-button').click();
    const text = await page.getByTestId('words-footer').innerText();
    await page.keyboard.press('Escape');
    return text;
  };
  await expect.poll(menuWords).toBe('Word count: 5 (Total today: 0)');
  await page.getByTestId('editor').locator('p', { hasText: 'One two' }).click();
  await page.keyboard.press(MAC ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.type(' Six seven.');
  // Today, from the history and what is not committed yet: net and added, said apart.
  await expect.poll(menuWords, { timeout: 15_000 }).toBe('Word count: 7 (Total today: +2)');

  // A target for it, from the Words panel (the word count at the menu's foot, clicked): kept in its header.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('words-footer').click();
  await expect(page.getByTestId('words-panel')).toBeVisible();
  await expect(page.getByTestId('words-panel-net')).toHaveText('+2 net');
  await expect(page.getByTestId('words-panel-added')).toHaveText('2 added');
  await page.getByTestId('words-document-target').fill('1,000');
  await page.getByTestId('words-document-target').press('Enter');
  await expect(page.getByTestId('words-panel-count')).toHaveText('7 words');
  await expect.poll(() => readIn(path), { timeout: 10_000 }).toContain('target-words: 1000\n');

  // Its details, in the inspector (the ⋯ menu, 0210): kept in its header; its label's colour by it in the tree.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-inspector').click();
  await expect(page.getByTestId('inspector')).toBeVisible();
  await page.getByTestId('details-synopsis').fill('They come by sea.');
  await page.getByTestId('details-label').click();
  await page.getByTestId('details-label').fill('Chapter');
  await page.getByTestId('details-label').press('Enter');
  await page.getByTestId('details-status').selectOption('First draft');
  // Keywords are tags: added on Enter (several, with commas between), each a chip.
  await page.getByTestId('details-keywords').locator('input').fill('sea, arrival');
  await page.getByTestId('details-keywords').locator('input').press('Enter');
  await expect(page.getByTestId('details-keywords-tag')).toHaveText(['sea×', 'arrival×']);
  await expect(page.getByTestId(`mark:label:${path}`)).toBeAttached();
  await expect.poll(() => readIn(path), { timeout: 10_000 }).toMatch(/synopsis: They come by sea\.\n[\s\S]*label: Chapter\n[\s\S]*status: First draft\n[\s\S]*keywords:\n {2}- sea\n {2}- arrival\n/);
  // A synopsis typed and the inspector closed with Esc, the field never left (0136): kept all the same.
  await page.getByTestId('details-synopsis').fill('They come by sea, at night.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('inspector')).toHaveCount(0);
  await expect.poll(() => readIn(path), { timeout: 10_000 }).toContain('synopsis: They come by sea, at night.\n');
  // And typed, then another document opened with the field never left (opened with no press of the mouse, which
  // would leave it): kept in the document it was typed for, not the one now open.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-inspector').click();
  await expect(page.getByTestId('details-synopsis')).toHaveValue('They come by sea, at night.');
  await page.getByTestId('details-synopsis').fill('They come by sea.');
  await page.getByTestId(`file:${folder}/b.md`).dispatchEvent('click');
  await expect(page.getByTestId('editor')).toContainText('Small ones.');
  await expect.poll(() => readIn(path), { timeout: 10_000 }).toContain('synopsis: They come by sea.\n');
  expect(readIn(`${folder}/b.md`)).not.toContain('synopsis');
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toContainText('One two three');
  // Still the document's words: details are in its header, not its text.
  await expect.poll(menuWords).toBe('Word count: 7 (Total today: +2)');

  // Its folder's words in Export: each document's, and the book's against a target.
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await expect(page.getByTestId(`compile-words:${path}`)).toHaveText('7');
  await expect(page.getByTestId('compile-total')).toHaveText('9 words');
  await page.getByTestId('compile-target').fill('50000');
  await page.getByTestId('compile-target').press('Enter');
  await expect(page.getByTestId('compile-total')).toHaveText('9 / 50,000 words');
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('target-words: 50000\n');
  // A day to reach it by (1159): what is left, over the days there are, today with them.
  const day = new Date();
  day.setDate(day.getDate() + 9);
  const by = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  await page.getByTestId('compile-target-date').fill(by);
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain(`target-date: ${by}\n`);
  await expect(page.getByTestId('compile-total')).toContainText('5,000 words a day');
});

test('the details of documents chosen together, set for all of them at once (1159)', async ({ page }) => {
  const folder = `several-${Date.now().toString(36)}`;
  const paths = ['a', 'b'].map((n) => `${folder}/${n}.md`);
  for (const [i, p] of paths.entries()) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: `---\ntitle: T${i}\nkeywords: [sea${i ? ', harbour' : ''}]\n---\n\nText.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Counter&email=c%40example.org`);
  await page.getByTestId(`file:${paths[0]}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId(`file:${paths[1]}`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await page.getByTestId(`file:${paths[1]}`).click({ button: 'right' });
  await page.getByTestId('context:details').click();
  const dialog = page.getByTestId('details-several');
  await expect(dialog).toBeVisible();
  // What they have in common; a keyword added to both, one's own kept.
  await expect(dialog.getByTestId('details-several-keywords-tag')).toHaveText(['sea×']);
  await dialog.getByTestId('details-several-keywords').locator('input').fill('night');
  await dialog.getByTestId('details-several-keywords').locator('input').press('Enter');
  await dialog.getByTestId('details-several-status').selectOption('First draft');
  for (const p of paths) await expect.poll(() => readIn(p), { timeout: 10_000 }).toMatch(/status: First draft/);
  await expect.poll(() => readIn(paths[1]!)).toMatch(/keywords:[\s\S]*sea[\s\S]*harbour[\s\S]*night/);
  await expect.poll(() => readIn(paths[0]!)).toMatch(/keywords:[\s\S]*sea[\s\S]*night/);
  expect(readIn(paths[0]!)).not.toContain('harbour');
  await dialog.getByTestId('details-several-done').click();
  await expect(dialog).toHaveCount(0);
});
