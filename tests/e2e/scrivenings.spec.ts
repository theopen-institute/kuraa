// Scrivenings (docs/decisions/0148-scrivenings.md): a folder's documents, all
// through it, as one text in the main area, each written in where it stands (the
// core's own editor, `mountEditor`), saved to its own file; ↓ at the end of one
// goes on into the next one's title, ↑ from a title back to the end of the one
// before; a document opened on its own from it.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');
/** The document the focus is in, among the Scrivenings' sections, and whether it is in its title. */
const focusIn = (page: Page) => page.evaluate(() => {
  const a = document.activeElement as HTMLElement | null;
  return { path: a?.closest<HTMLElement>('[data-scriv]')?.dataset.path ?? null, title: !!a?.closest('.doc-title') };
});

test('a folder’s Scrivenings: its documents as one text, each written in where it stands; the arrows go on from one into the next', async ({ page }) => {
  const folder = `scriv-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/coast/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));

  // The folder shown, and its Scrivenings chosen among its views.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('cork-view:scrivenings:text').click();
  const scriv = page.getByTestId('scrivenings');
  await expect(scriv).toBeVisible();
  await expect(page.getByTestId('scriv-title')).toHaveText(folder);
  await expect(page.getByTestId('scriv-summary')).toHaveText('3 documents');
  // In the tree's order: the folder by a heading, its document after; then the folder's own, by title.
  const sections = await scriv.locator('[data-testid^="scrivening:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!.slice('scrivening:'.length)));
  expect(sections).toEqual([`${folder}/coast`, `${folder}/coast/c.md`, `${folder}/a.md`, `${folder}/b.md`]);
  const a = page.getByTestId(`scrivening:${folder}/a.md`);
  const b = page.getByTestId(`scrivening:${folder}/b.md`);
  await expect(a.locator('h1.doc-title')).toHaveText('Arrival');
  await expect(a).toContainText('We came by sea.');
  await expect(b).toContainText('Little ones in the harbour.');

  // Written in where it stands: saved to its own file.
  await b.getByText('Little ones in the harbour.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Blue and red.');
  await expect.poll(() => readIn(`${folder}/b.md`), { timeout: 15_000 }).toContain('Little ones in the harbour. Blue and red.');
  expect(readIn(`${folder}/a.md`)).not.toContain('Blue and red.');

  // ↓ at the end of one: into the next one's title. ↑ from a title: to the end of the one before.
  await a.getByText('We came by sea.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focusIn(page)).toEqual({ path: `${folder}/b.md`, title: true });
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => focusIn(page)).toEqual({ path: `${folder}/a.md`, title: false });
  await page.keyboard.type(' At dawn.');
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toContain('We came by sea. At dawn.');

  // A document opened on its own, from its section.
  await b.hover();
  await page.getByTestId(`scriv-open:${folder}/b.md`).click();
  await expect(scriv).toHaveCount(0);
  await expect(page.getByTestId('editor').locator('h1.doc-title')).toHaveText('Boats');
});
