// A document beside (docs/decisions/0178-a-document-beside.md): a second document in a pane beside the main area,
// written in as the open one is (the core's own editor, `mountEditor`), saved to its own file; put there by Open
// beside on a file's menu or the open document's ⋯ menu, by dragging a row of the file tree onto it, or chosen in it by
// a few letters of its title; swapped with the document open; put away and shown again by ⌥⌘B (Ctrl+Alt+B); beside a
// folder's view too; emptied when its document is deleted.
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');

test('a document beside the one open: written in, swapped, put away and shown again, chosen by its title, dropped from the tree', async ({ page }) => {
  const folder = `beside-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/chapter.md`, 'Chapter one', 'The rain had not stopped.')).status).toBe(201);
  expect((await doc(`${folder}/notes.md`, 'Character notes', 'Mara keeps the lighthouse.')).status).toBe(201);
  expect((await doc(`${folder}/places.md`, 'Places', 'The harbour, the cliffs.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = page.getByTestId('beside-pane');
  const main = page.getByTestId('editor').first();

  // The chapter open; the notes beside it, from the notes' menu in the file tree.
  await page.getByTestId(`file:${folder}/chapter.md`).click();
  await expect(main.locator('h1.doc-title')).toHaveText('Chapter one');
  await page.getByTestId(`file:${folder}/notes.md`).click({ button: 'right' });
  await page.getByTestId('context:open-beside').click();
  await expect(pane).toHaveAttribute('data-shown', `${folder}/notes.md`);
  await expect(page.getByTestId('beside-title')).toHaveText('Character notes');
  await expect(pane.locator('h1.doc-title')).toHaveText('Character notes');
  await expect(page.getByTestId('pane-divider')).toBeVisible();
  // The main area still the chapter's.
  await expect(main.locator('h1.doc-title')).toHaveText('Chapter one');

  // Written in where it is: saved to its own file.
  await expect(pane.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await pane.getByText('Mara keeps the lighthouse.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' She cannot swim.');
  await expect.poll(() => readIn(`${folder}/notes.md`), { timeout: 15_000 }).toContain('Mara keeps the lighthouse. She cannot swim.');
  expect(readIn(`${folder}/chapter.md`)).not.toContain('She cannot swim.');

  // Swapped: the notes open, the chapter beside.
  await page.getByTestId('beside-swap').click();
  await expect(pane).toHaveAttribute('data-shown', `${folder}/chapter.md`);
  await expect(page.getByTestId('editor').first().locator('h1.doc-title')).toHaveText('Character notes');

  // Put away by its keys, and shown again with the same document.
  await page.keyboard.press('ControlOrMeta+Alt+b');
  await expect(pane).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+Alt+b');
  await expect(pane).toHaveAttribute('data-shown', `${folder}/chapter.md`);

  // Another chosen by a few letters of its title.
  await page.getByTestId('beside-title').click();
  await page.getByTestId('beside-field').fill('plac');
  await expect(page.getByTestId(`beside-option:${folder}/places.md`)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(pane).toHaveAttribute('data-shown', `${folder}/places.md`);
  await expect(pane.locator('h1.doc-title')).toHaveText('Places');

  // A row of the file tree dropped on it: shown there, the file left where it was.
  await page.getByTestId(`file:${folder}/chapter.md`).dragTo(page.getByTestId('beside-body'));
  await expect(pane).toHaveAttribute('data-shown', `${folder}/chapter.md`);
  await expect(page.getByTestId(`file:${folder}/chapter.md`)).toBeVisible();

  // The open document beside itself too, from its ⋯ menu.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-open-beside').click();
  await expect(pane).toHaveAttribute('data-shown', `${folder}/notes.md`);
  await expect(page.getByTestId('beside-swap')).toHaveCount(0);

  // Put away by its button.
  await page.getByTestId('beside-close').click();
  await expect(pane).toHaveCount(0);
  await expect(page.getByTestId('pane-divider')).toHaveCount(0);
});

test('a document beside a folder’s view, the divider dragged and kept; deleted, the pane empty', async ({ page }) => {
  const folder = `beside-view-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:beside-share'));
  const pane = page.getByTestId('beside-pane');

  // The folder in the main area, in a view of its own; a document beside it.
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('folder-view')).toBeVisible();
  await page.getByTestId(`file:${folder}/b.md`).click({ button: 'right' });
  await page.getByTestId('context:open-beside').click();
  await expect(pane.locator('h1.doc-title')).toHaveText('Boats');
  await expect(page.getByTestId('folder-view')).toBeVisible();

  // The divider dragged: the pane wider, and kept for next time.
  const before = await page.locator('.feature-beside').evaluate((e) => e.getBoundingClientRect().width);
  const box = (await page.getByTestId('pane-divider').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x - 120, box.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.locator('.feature-beside').evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(before + 80);
  await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('kuraa:beside-share')))).toBeGreaterThan(0.5);

  // Its document deleted: the pane empty, asking for another.
  expect((await api(`/api/files?path=${encodeURIComponent(`${folder}/b.md`)}`, { method: 'DELETE' })).ok).toBe(true);
  await expect(pane).toHaveAttribute('data-shown', '');
  await expect(page.getByTestId('beside-field')).toBeVisible();
  await expect(page.getByTestId('beside-empty')).toBeVisible();
});
