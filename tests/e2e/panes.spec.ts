// The main area's panes (docs/decisions/0178-panes-and-tabs.md): tabs along each pane's top while there are several (0184), a click in the file tree
// opening a preview the next click takes the place of, kept once written in or double-clicked; a pane split (⌘', its
// button), a file opened to the side; tabs dragged to another pane or to a new pane at a side of one, and files from
// the file tree too; each pane written in, the open document the active pane's; dividers dragged; the panes as they
// were after a reload; a pane closed with its last tab; a deleted file's tabs closed.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');

/** Each pane, in the order drawn: whether it is the active one, and its tabs (~ a preview, * the one shown). */
const panesNow = (page: Page) => page.getByTestId('pane').evaluateAll((ps) => ps.map((p) => ({
  active: (p as HTMLElement).dataset.active === 'true',
  tabs: [...p.querySelectorAll('.tab')].map((t) => `${t.classList.contains('preview') ? '~' : ''}${t.querySelector('.tab-title')!.textContent}${t.classList.contains('shown') ? '*' : ''}`),
})));

/** A drag with the mouse, from the middle of one element to a point of another (shares of its box). */
async function drag(page: Page, from: ReturnType<Page['locator']>, to: ReturnType<Page['locator']>, fx = 0.5, fy = 0.5) {
  // In sight first, as a person would scroll to them: a file's row can be below the sidebar's fold when the shared
  // workspace holds what earlier tests left (0188).
  await from.scrollIntoViewIfNeeded();
  await to.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
  await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy, { steps: 12 });
  await expect(page.getByTestId('drop-zone')).toBeVisible();
  await page.mouse.up();
}

test('tabs: a preview from the file tree, kept once written in; a pane split, written in, its own; the active pane’s the open document', async ({ page }) => {
  const folder = `panes-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = (i: number) => page.getByTestId('pane').nth(i);

  // A click in the tree: a preview; the next click takes its place.
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(pane(0).locator('h1.doc-title')).toHaveText('Arrival');
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['~Arrival*'] }]);
  // One tab alone: no strip, the pane all of the main area.
  await expect(page.getByTestId('tab-strip')).toBeHidden();
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['~Boats*'] }]);
  // Written in: kept. The next click opens a tab of its own.
  await expect(pane(0).locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await pane(0).getByText('Little ones in the harbour.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Red and blue.');
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats*'] }]);
  await page.getByTestId(`file:${folder}/c.md`).click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats', '~Cliffs*'] }]);
  // Two tabs: the strip drawn.
  await expect(page.getByTestId('tab-strip')).toBeVisible();
  // Double-clicked: kept.
  await page.getByTestId(`tab:${folder}/c.md`).dblclick();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats', 'Cliffs*'] }]);
  // A tab clicked: shown.
  await page.getByTestId(`tab:${folder}/b.md`).click();
  await expect(pane(0).locator('h1.doc-title')).toHaveText('Boats');

  // Split (⌘'): the same, again, to the right, the new pane active; a click in the tree opens there.
  await page.keyboard.press("ControlOrMeta+'");
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*', 'Cliffs'] }, { active: true, tabs: ['Boats*'] }]);
  await expect(page.getByTestId('pane-divider')).toHaveCount(1);
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*', 'Cliffs'] }, { active: true, tabs: ['Boats', '~Arrival*'] }]);
  await expect(page).toHaveTitle(/^Arrival · /);

  // Each written in, to its own file; a click in a pane makes it the active one.
  await expect(pane(1).locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await pane(1).getByText('We came by sea.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' At dawn.');
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toContain('We came by sea. At dawn.');
  await pane(0).getByText('Little ones in the harbour.').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats*', 'Cliffs'] }, { active: false, tabs: ['Boats', 'Arrival*'] }]);
  await expect(page).toHaveTitle(/^Boats · /);
  await expect.poll(() => readIn(`${folder}/b.md`), { timeout: 15_000 }).toContain('Little ones in the harbour. Red and blue.');

  // Open to the side, from a file's menu: in the pane after the active one.
  await page.getByTestId(`file:${folder}/c.md`).click({ button: 'right' });
  await page.getByTestId('context:open-to-side').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*', 'Cliffs'] }, { active: true, tabs: ['Boats', 'Arrival', 'Cliffs*'] }]);

  // Closing a pane's tabs: its last one closes the pane.
  for (let i = 0; i < 3; i++) await pane(1).locator('.tab.shown [data-testid="tab-close"]').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats*', 'Cliffs'] }]);
  await expect(page.getByTestId('pane-divider')).toHaveCount(0);
  // Down to one tab: the strip gone again.
  await expect(page.getByTestId('tab-strip')).toBeVisible();
  await pane(0).locator('.tab:not(.shown) [data-testid="tab-close"]').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats*'] }]);
  await expect(page.getByTestId('tab-strip')).toBeHidden();
});

test('each tab where it was left: scrolled as it was when shown again, and after a reload', async ({ page }) => {
  const folder = `panes-place-${Date.now().toString(36)}`;
  const long = Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1} of the long one.`).join('\n\n');
  expect((await doc(`${folder}/long.md`, 'Long', long)).status).toBe(201);
  expect((await doc(`${folder}/short.md`, 'Short', 'Only this.')).status).toBe(201);
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  // The live editor's, not the file as read from disk shown while it opens (scrolled, it goes, and the live one is at 0).
  const scroller = () => page.getByTestId('pane').first().locator('.editor-scroll:not(.editor-preview)');
  const scrolled = () => scroller().evaluate((e) => Math.round(e.scrollTop));

  await page.getByTestId(`file:${folder}/long.md`).click();
  // Kept by writing in it (a tab alone has no strip to double-click).
  await scroller().getByText('Paragraph 1 of the long one.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Kept.');
  await expect(scroller().getByText('Paragraph 80 of the long one.')).toBeAttached();
  await expect(scroller()).toBeVisible();
  await scroller().evaluate((e) => (e.scrollTop = 900));
  await expect.poll(scrolled).toBe(900);
  // Another tab shown, then this one again: where it was.
  await page.getByTestId(`file:${folder}/short.md`).click();
  await expect(page.getByTestId('pane').first().locator('h1.doc-title')).toHaveText('Short');
  await page.getByTestId(`tab:${folder}/long.md`).click();
  await expect(page.getByTestId('pane').first().locator('h1.doc-title')).toHaveText('Long');
  await expect.poll(scrolled).toBe(900);
  // Reloaded: still.
  await scroller().evaluate((e) => (e.scrollTop = 1200));
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('pane').first().locator('h1.doc-title')).toHaveText('Long');
  await expect.poll(scrolled).toBe(1200);
});

test('tabs and files dragged into a pane or to a new pane at its side; dividers dragged; all as it was after a reload; a deleted file’s tabs closed', async ({ page }) => {
  const folder = `panes-drag-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = (i: number) => page.getByTestId('pane').nth(i);

  await page.getByTestId(`file:${folder}/a.md`).click();
  // Kept by writing in it (a tab alone has no strip to double-click).
  await expect(pane(0).locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await pane(0).getByText('We came by sea.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Kept.');
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival*'] }]);
  await page.getByTestId(`file:${folder}/b.md`).click();
  await page.getByTestId(`tab:${folder}/b.md`).dblclick();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival', 'Boats*'] }]);

  // A tab to the pane's right side: a new pane there, with it.
  await drag(page, page.getByTestId(`tab:${folder}/b.md`), pane(0).locator('.pane-body'), 0.95, 0.5);
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Arrival*'] }, { active: true, tabs: ['Boats*'] }]);
  // A file from the tree to the second pane's foot: a new pane below it.
  await drag(page, page.getByTestId(`file:${folder}/c.md`), pane(1).locator('.pane-body'), 0.5, 0.95);
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Arrival*'] }, { active: false, tabs: ['Boats*'] }, { active: true, tabs: ['Cliffs*'] }]);
  const box = async (i: number) => (await pane(i).boundingBox())!;
  expect(Math.round((await box(2)).x)).toBe(Math.round((await box(1)).x));
  expect((await box(2)).y).toBeGreaterThan((await box(1)).y + 50);
  await expect(page.getByTestId('pane-divider')).toHaveCount(2);
  // A tab into another pane's middle: moved there; the pane it left, gone.
  await drag(page, page.getByTestId(`tab:${folder}/c.md`), pane(0).locator('.pane-body'));
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival', 'Cliffs*'] }, { active: false, tabs: ['Boats*'] }]);

  // The divider dragged: the first pane wider.
  const before = (await box(0)).width;
  const d = (await page.getByTestId('pane-divider').boundingBox())!;
  await page.mouse.move(d.x + d.width / 2, d.y + 300);
  await page.mouse.down();
  await page.mouse.move(d.x + 120, d.y + 300, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await box(0)).width).toBeGreaterThan(before + 80);
  const wide = (await box(0)).width;

  // Reloaded: as it was.
  const was = await panesNow(page);
  await page.reload();
  await expect(pane(0).locator('h1.doc-title')).toHaveText('Cliffs');
  await expect.poll(() => panesNow(page)).toEqual(was);
  expect(Math.abs((await box(0)).width - wide)).toBeLessThan(4);

  // A file deleted: its tabs close, here as in the pane not shown; a pane left with none goes.
  expect((await api(`/api/files?path=${encodeURIComponent(`${folder}/b.md`)}`, { method: 'DELETE' })).ok).toBe(true);
  await expect.poll(() => panesNow(page), { timeout: 15_000 }).toEqual([{ active: true, tabs: ['Arrival', 'Cliffs*'] }]);
});
