// The main area's panes (docs/decisions/0192-one-page-tabs-and-beside.md, revising 0178 and 0184; 0489): one page, a
// click opening in place of what it shows, Back and Forward to go back; ⌘-click a tab of its own (the strip drawn
// while there are several); ⌥-click or Open beside into the pane beside; ⌘' and ⇧⌘' a split right or down; each pane
// written in, the open document the active pane's; each place as it was left, by Back too; tabs and files dragged to a
// pane's side or an edge of the whole area; a pane moved by its grip or its menu, two swapped; dividers dragged; the
// panes as they were after a reload; a deleted file's tabs gone back from, or closed.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

const MAC = process.platform === 'darwin';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');

/** Each pane, in the order drawn: whether it is the active one, and its tabs (* the one shown). */
const panesNow = (page: Page) => page.getByTestId('pane').evaluateAll((ps) => ps.map((p) => ({
  active: (p as HTMLElement).dataset.active === 'true',
  // Its tabs, in it, or in the window's row where it is the only pane (0514).
  tabs: [...p.querySelectorAll('.tab'), ...document.querySelectorAll(`.window-row .tab-strip[data-group="${(p as HTMLElement).dataset.group}"] .tab`)].map((t) => `${t.querySelector('.tab-title')!.textContent}${t.classList.contains('shown') ? '*' : ''}`),
})));
/** What each pane shows, by its document's title. */
const titles = (page: Page) => page.getByTestId('pane').evaluateAll((ps) => ps.map((p) => p.querySelector('h1.editor-title')?.textContent ?? ''));
/** Each pane's title and room, as shares of the main area to a twentieth, top to bottom, left to right. */
const shape = (page: Page) => page.getByTestId('pane').evaluateAll((ps) => {
  const area = ps[0]!.parentElement!.getBoundingClientRect();
  const f = (v: number) => Math.round(v * 20) / 20;
  return ps.map((p) => {
    const r = p.getBoundingClientRect();
    return { title: p.querySelector('h1.editor-title')?.textContent ?? '', x: f((r.left - area.left) / area.width), y: f((r.top - area.top) / area.height), w: f(r.width / area.width), h: f(r.height / area.height) };
  }).sort((a, b) => a.y - b.y || a.x - b.x);
});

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

test('one page: a click in place of what it shows, Back and Forward; ⌘-click a tab; ⌥-click beside; ⌘\' and ⇧⌘\' split', async ({ page }) => {
  const folder = `panes-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = (i: number) => page.getByTestId('pane').nth(i);

  // A click in the tree: in the page; the next click in its place, no tabs.
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Arrival');
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Boats');
  await expect(page.getByTestId('pane')).toHaveCount(1);
  await expect(page.getByTestId('tab-strip')).toBeHidden();

  // Back and Forward: the buttons (the only pane's, with one tab in its own top band, no row over it: 0564), and the keys.
  const row = page.getByTestId('window-row');
  await expect(row).toHaveCount(0);
  await pane(0).getByTestId('pane-back').click();
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Arrival');
  await expect(pane(0).getByTestId('pane-forward')).toBeEnabled();
  await page.keyboard.press(MAC ? 'Control+Meta+ArrowRight' : 'Alt+ArrowRight');
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Boats');
  await expect(pane(0).getByTestId('pane-forward')).toBeDisabled();
  await page.keyboard.press(MAC ? 'Control+Meta+ArrowLeft' : 'Alt+ArrowLeft');
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Arrival');
  // Something else opened: forward forgotten; the button still there, greyed (0564).
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect(pane(0).getByTestId('pane-forward')).toBeDisabled();
  await expect(pane(0).getByTestId('document-menu-button')).toBeVisible();

  // ⌘-click (Ctrl elsewhere): a tab of its own, after the one shown; the strip drawn, in the window's row (0514), with
  // Back, Forward and the document's ⋯, none in the pane (0564).
  await page.getByTestId(`file:${folder}/c.md`).click({ modifiers: ['ControlOrMeta'] });
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats', 'Cliffs*'] }]);
  await expect(row.getByTestId('tab-strip')).toBeVisible();
  await expect(pane(0).getByTestId('tab-strip')).toHaveCount(0);
  await expect(pane(0).getByTestId('pane-back')).toHaveCount(0);
  await expect(pane(0).getByTestId('document-menu-button')).toHaveCount(0);
  await row.getByTestId('document-menu-button').click();
  await expect(page.getByTestId('document-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  // Its own way back: none yet; the buttons there all the same, greyed (0514).
  await expect(row.getByTestId('pane-back')).toBeDisabled();
  await page.getByTestId(`tab:${folder}/b.md`).click();
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Boats');
  await expect(row.getByTestId('pane-back')).toBeEnabled();

  // ⌥-click: beside, the new pane active; again: into that pane, in place of what it shows.
  await page.getByTestId(`file:${folder}/a.md`).click({ modifiers: ['Alt'] });
  await expect.poll(() => titles(page)).toEqual(['Boats', 'Arrival']);
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*', 'Cliffs'] }, { active: true, tabs: ['Arrival*'] }]);
  await expect(page.getByTestId('pane-divider')).toHaveCount(1);
  await expect(page).toHaveTitle(/^Arrival · /);
  // Tabs only in a pane with several, each pane's own again: the pane beside, with one, has none.
  await expect(row.getByTestId('tab-strip')).toHaveCount(0);
  await expect(pane(0).getByTestId('tab-strip')).toBeVisible();
  await expect(pane(1).getByTestId('tab-strip')).toBeHidden();
  await pane(0).getByText('Little ones in the harbour.').click();
  await page.getByTestId(`file:${folder}/c.md`).click({ modifiers: ['Alt'] });
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*', 'Cliffs'] }, { active: true, tabs: ['Cliffs*'] }]);
  await expect(page.getByTestId('pane')).toHaveCount(2);

  // Each written in, to its own file; a click in a pane makes it the active one.
  await expect(pane(1).locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await pane(1).getByText('High and white.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' At dawn.');
  await expect.poll(() => readIn(`${folder}/c.md`), { timeout: 15_000 }).toContain('High and white. At dawn.');
  await pane(0).getByText('Little ones in the harbour.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Red and blue.');
  await expect(page).toHaveTitle(/^Boats · /);
  await expect.poll(() => readIn(`${folder}/b.md`), { timeout: 15_000 }).toContain('Little ones in the harbour. Red and blue.');

  // The pane beside closed by its ×; ⌘' with one pane: back as it was, the pane worked in still the one (0489).
  await pane(1).hover();
  await pane(1).getByTestId('pane-close').click();
  await expect(page.getByTestId('pane')).toHaveCount(1);
  await expect(page.getByTestId('pane-divider')).toHaveCount(0);
  await pane(0).getByText('Little ones in the harbour.').click();
  await page.keyboard.press("ControlOrMeta+'");
  await expect.poll(() => titles(page)).toEqual(['Boats', 'Cliffs']);
  await expect(page).toHaveTitle(/^Boats · /);
  // ⇧⌘': the pane worked in split down, what it shows again below it; still the one worked in.
  await page.keyboard.press("ControlOrMeta+Shift+'");
  await expect.poll(() => shape(page)).toEqual([
    { title: 'Boats', x: 0, y: 0, w: 0.5, h: 0.5 },
    { title: 'Cliffs', x: 0.5, y: 0, w: 0.5, h: 1 },
    { title: 'Boats', x: 0, y: 0.5, w: 0.5, h: 0.5 },
  ]);
  await expect(page).toHaveTitle(/^Boats · /);
  await expect(page.getByTestId('pane-divider')).toHaveCount(2);
  // Its grip's menu closes it; the ×, the pane beside: one again.
  await pane(2).hover();
  await pane(2).getByTestId('pane-grip').click();
  await page.getByTestId('pane-menu:close').click();
  await expect.poll(() => titles(page)).toEqual(['Boats', 'Cliffs']);
  await pane(1).hover();
  await pane(1).getByTestId('pane-close').click();
  await expect.poll(() => titles(page)).toEqual(['Boats']);

  // Open beside, from a file's menu; then a tab's menu moves a tab to the other side.
  await page.getByTestId(`file:${folder}/a.md`).click({ button: 'right' });
  await page.getByTestId('context:open-to-side').click();
  await expect.poll(() => titles(page)).toEqual(['Boats', 'Arrival']);
  await pane(0).getByTestId(`tab:${folder}/c.md`).click({ button: 'right' });
  await page.getByTestId('tab-menu:move-beside').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*'] }, { active: true, tabs: ['Arrival', 'Cliffs*'] }]);

  // A tab closed: down to one, its strip gone; the pane's × closes it, the other then all of the area.
  await pane(1).locator('.tab.shown [data-testid="tab-close"]').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Boats*'] }, { active: true, tabs: ['Arrival*'] }]);
  await expect(pane(1).getByTestId('tab-strip')).toBeHidden();
  await pane(1).hover();
  await pane(1).getByTestId('pane-close').click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Boats*'] }]);
  await expect(page.getByTestId('tab-strip')).toBeHidden();
  await expect(page.getByTestId('pane-close')).toHaveCount(0);
});

test('each place as it was left: shown again by its tab, by Back, and after a reload', async ({ page }) => {
  const folder = `panes-place-${Date.now().toString(36)}`;
  const long = Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1} of the long one.`).join('\n\n');
  expect((await doc(`${folder}/long.md`, 'Long', long)).status).toBe(201);
  expect((await doc(`${folder}/short.md`, 'Short', 'Only this.')).status).toBe(201);
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  // The live editor's, not the file as read from disk shown while it opens (scrolled, it goes, and the live one is at 0).
  const scroller = () => page.getByTestId('pane').first().locator('.editor-scroll:not(.editor-preview)');
  const scrolled = () => scroller().evaluate((e) => Math.round(e.scrollTop));
  const title = () => page.getByTestId('pane').first().locator('h1.editor-title');

  await page.getByTestId(`file:${folder}/long.md`).click();
  await expect(scroller().getByText('Paragraph 80 of the long one.')).toBeAttached();
  await scroller().evaluate((e) => (e.scrollTop = 900));
  await expect.poll(scrolled).toBe(900);
  // Something else in its place, then Back: where it was.
  await page.getByTestId(`file:${folder}/short.md`).click();
  await expect(title()).toHaveText('Short');
  await page.getByTestId('pane-back').click();
  await expect(title()).toHaveText('Long');
  await expect.poll(scrolled).toBe(900);
  // Another tab shown, then this one again: where it was.
  await page.getByTestId(`file:${folder}/short.md`).click({ modifiers: ['ControlOrMeta'] });
  await expect(title()).toHaveText('Short');
  await page.getByTestId(`tab:${folder}/long.md`).click();
  await expect(title()).toHaveText('Long');
  await expect.poll(scrolled).toBe(900);
  // Reloaded: still.
  await scroller().evaluate((e) => (e.scrollTop = 1200));
  await page.waitForTimeout(800);
  await page.reload();
  await expect(title()).toHaveText('Long');
  await expect.poll(scrolled).toBe(1200);
  // Renamed while shown (Rename…): opened again under its new name, still where it was.
  await page.getByTestId(`file:${folder}/long.md`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await page.getByTestId('rename').getByLabel('Filename').fill('longer.md');
  await page.getByTestId('rename').getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId(`file:${folder}/longer.md`)).toBeVisible();
  await expect(page.getByTestId(`tab:${folder}/longer.md`)).toBeAttached();
  await expect(title()).toHaveText('Long');
  await expect.poll(scrolled).toBe(1200);
});

test('a tab clicked shows its document with the focus in it and the text selected as it was left; arrowed to, the focus stays on the tabs', async ({ page }) => {
  const folder = `panes-selection-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = page.getByTestId('pane').first();
  const selected = () => page.evaluate(() => window.getSelection()?.toString() ?? '');
  const tabFocused = () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab');

  await page.getByTestId(`file:${folder}/a.md`).click();
  const para = pane.getByTestId('editor').getByText('We came by sea.');
  await para.click();
  // The paragraph selected whole (the editor follows the page's selection), the same in every engine.
  await para.evaluate((p) => window.getSelection()?.selectAllChildren(p));
  await expect.poll(selected).toBe('We came by sea.');
  await page.getByTestId(`file:${folder}/b.md`).click({ modifiers: ['ControlOrMeta'] });
  await expect(pane.locator('h1.editor-title')).toHaveText('Boats');
  await page.getByTestId(`tab:${folder}/a.md`).click();
  await expect(pane.locator('h1.editor-title')).toHaveText('Arrival');
  await expect.poll(selected).toBe('We came by sea.');
  // Still selected for what is typed next: it takes the selection's place.
  await page.keyboard.type('We flew.');
  await expect(pane.getByTestId('editor')).toContainText('We flew.');
  await expect(pane.getByTestId('editor')).not.toContainText('We came by sea.');

  // Gone through by the keyboard (the tabs' arrows), the focus stays on the tabs.
  await page.getByTestId(`tab:${folder}/a.md`).focus();
  await page.keyboard.press('ArrowRight');
  await expect(pane.locator('h1.editor-title')).toHaveText('Boats');
  await page.keyboard.press('ArrowLeft');
  await expect(pane.locator('h1.editor-title')).toHaveText('Arrival');
  await page.waitForTimeout(500);
  expect(await tabFocused()).toBe(true);
});

test('tabs and files dragged into a pane or to a new pane beside; dividers dragged; all as it was after a reload; a deleted file gone back from', async ({ page }) => {
  const folder = `panes-drag-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = (i: number) => page.getByTestId('pane').nth(i);

  await page.getByTestId(`file:${folder}/a.md`).click();
  await page.getByTestId(`file:${folder}/b.md`).click({ modifiers: ['ControlOrMeta'] });
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival', 'Boats*'] }]);

  // A tab to the pane's right side: a new pane there, with it.
  await drag(page, page.getByTestId(`tab:${folder}/b.md`), pane(0).locator('.pane-body'), 0.95, 0.5);
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Arrival*'] }, { active: true, tabs: ['Boats*'] }]);
  // A file dragged to a pane's middle goes into it, in a tab of its own.
  await drag(page, page.getByTestId(`file:${folder}/c.md`), pane(1).locator('.pane-body'));
  await expect.poll(() => panesNow(page)).toEqual([{ active: false, tabs: ['Arrival*'] }, { active: true, tabs: ['Boats', 'Cliffs*'] }]);
  await expect(page.getByTestId('pane-divider')).toHaveCount(1);
  // A tab into another pane's middle: moved there.
  await drag(page, page.getByTestId(`tab:${folder}/c.md`), pane(0).locator('.pane-body'));
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival', 'Cliffs*'] }, { active: false, tabs: ['Boats*'] }]);

  // One of several chosen in the file list dragged (1118): all of them, as they are shown together, in the pane it is
  // dropped on.
  await page.getByTestId(`file:${folder}/a.md`).click();
  await page.getByTestId(`file:${folder}/c.md`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await expect(pane(0).getByTestId('one-text-title')).toHaveText('2 chosen');
  await drag(page, page.getByTestId(`file:${folder}/c.md`), pane(1).locator('.pane-body'));
  await expect(pane(1).getByTestId('one-text-title')).toHaveText('2 chosen');
  await expect(pane(1).getByTestId('one-text')).toContainText('High and white.');
  await expect(pane(1).locator('.tab')).toHaveCount(2);
  await pane(1).locator('.tab').last().locator('.tab-close').click();
  // A folder: in its view, as it opens elsewhere.
  await drag(page, page.getByTestId(`folder:${folder}`), pane(1).locator('.pane-body'));
  await expect(pane(1).getByTestId('cork-title')).toHaveText(folder);
  await pane(1).locator('.tab').last().locator('.tab-close').click();
  await pane(0).locator('.tab').first().click();
  await page.getByTestId(`file:${folder}/a.md`).click();
  await pane(0).getByTestId(`tab:${folder}/c.md`).click();
  await expect.poll(() => panesNow(page)).toEqual([{ active: true, tabs: ['Arrival', 'Cliffs*'] }, { active: false, tabs: ['Boats*'] }]);

  // The divider dragged: the first pane wider.
  const box = async (i: number) => (await pane(i).boundingBox())!;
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
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Cliffs');
  await expect.poll(() => panesNow(page)).toEqual(was);
  expect(Math.abs((await box(0)).width - wide)).toBeLessThan(4);

  // A file deleted: a tab showing it goes back to what it showed before, where it has that; else it closes, and a
  // pane left with none goes.
  await pane(0).getByTestId(`tab:${folder}/a.md`).click();
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect.poll(() => titles(page)).toEqual(['Boats', 'Boats']);
  expect((await api(`/api/files?path=${encodeURIComponent(`${folder}/b.md`)}`, { method: 'DELETE' })).ok).toBe(true);
  await expect.poll(() => panesNow(page), { timeout: 15_000 }).toEqual([{ active: true, tabs: ['Arrival*', 'Cliffs'] }]);
});

test('panes of any shape (0489): split down and along an edge by dragging; a pane moved by its grip and its menu; two swapped; as it was after a reload', async ({ page }) => {
  const folder = `panes-shape-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const pane = (i: number) => page.getByTestId('pane').nth(i);
  const area = page.getByTestId('panes');
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(pane(0).locator('h1.editor-title')).toHaveText('Arrival');
  // No grip, nor ×, with one pane.
  await expect(page.getByTestId('pane-grip')).toHaveCount(0);

  // A file dragged to the foot of the only pane: a pane below it.
  await drag(page, page.getByTestId(`file:${folder}/b.md`), pane(0).locator('.pane-body'), 0.1, 0.97);
  await expect.poll(() => shape(page)).toEqual([
    { title: 'Arrival', x: 0, y: 0, w: 1, h: 0.5 },
    { title: 'Boats', x: 0, y: 0.5, w: 1, h: 0.5 },
  ]);
  // A file dragged to the right edge of the whole area: a pane all down that side.
  await drag(page, page.getByTestId(`file:${folder}/c.md`), area, 0.995, 0.25);
  await expect.poll(() => shape(page)).toEqual([
    { title: 'Arrival', x: 0, y: 0, w: 0.5, h: 0.5 },
    { title: 'Cliffs', x: 0.5, y: 0, w: 0.5, h: 1 },
    { title: 'Boats', x: 0, y: 0.5, w: 0.5, h: 0.5 },
  ]);

  // Boats, by its grip, to the top edge of the whole area: along all of the top, the others below it.
  await pane(1).hover();
  await drag(page, pane(1).getByTestId('pane-grip'), area, 0.1, 0.01);
  await expect.poll(() => shape(page)).toEqual([
    { title: 'Boats', x: 0, y: 0, w: 1, h: 0.5 },
    { title: 'Arrival', x: 0, y: 0.5, w: 0.5, h: 0.5 },
    { title: 'Cliffs', x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ]);
  // Its editor stayed as it was: written in still.
  await pane(1).getByText('Little ones.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Moored.');
  await expect.poll(() => readIn(`${folder}/b.md`), { timeout: 15_000 }).toContain('Little ones. Moored.');

  // Cliffs, by its grip's menu, to the left of the window.
  await pane(2).hover();
  await pane(2).getByTestId('pane-grip').click();
  await page.getByTestId('pane-menu:edge-left').click();
  await expect.poll(() => shape(page)).toEqual([
    { title: 'Cliffs', x: 0, y: 0, w: 0.5, h: 1 },
    { title: 'Boats', x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { title: 'Arrival', x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ]);

  // Arrival dropped on Cliffs' middle: the two swap places.
  await pane(0).hover();
  await drag(page, pane(0).getByTestId('pane-grip'), pane(2).locator('.pane-body'));
  const swapped = [
    { title: 'Arrival', x: 0, y: 0, w: 0.5, h: 1 },
    { title: 'Boats', x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { title: 'Cliffs', x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ];
  await expect.poll(() => shape(page)).toEqual(swapped);

  // Reloaded: as it was.
  await page.reload();
  await expect(page.locator('h1.editor-title')).toHaveCount(3);
  await expect.poll(() => shape(page)).toEqual(swapped);

  // Boats given a second tab, and Cliffs dropped on its tabs by its grip: its tab among them, shown, its pane gone.
  await pane(1).getByText('Little ones.').click();
  await page.getByTestId(`file:${folder}/a.md`).click({ modifiers: [MAC ? 'Meta' : 'Control'] });
  await expect(pane(1).getByTestId('tab-strip')).toBeVisible();
  await pane(2).hover();
  // On the left of the last tab: before it.
  await pane(2).getByTestId('pane-grip').dragTo(pane(1).getByTestId('tab-strip').locator('.tab').last(), { targetPosition: { x: 6, y: 8 } });
  await expect(page.getByTestId('pane')).toHaveCount(2);
  await expect.poll(async () => (await panesNow(page))[1]!.tabs).toEqual(['Boats', 'Cliffs*', 'Arrival']);
});

test('Back and Forward by their keys from the text, the cursor just after a horizontal rule', async ({ page }) => {
  const folder = `runs/rule-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'At the quay.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Above.\n\n---\n\nBelow the rule.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const title = page.getByTestId('pane').first().locator('h1.editor-title');
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(title).toHaveText('Arrival');
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect(title).toHaveText('Boats');

  // The cursor at the start of the paragraph after the rule: the editor would take the key as a step left, onto the
  // rule; the app's keys are had first.
  const below = page.getByTestId('editor').locator('p', { hasText: 'Below the rule.' });
  await below.click();
  await page.keyboard.press(KEYS.lineStart);
  await page.keyboard.press(MAC ? 'Control+Meta+ArrowLeft' : 'Alt+ArrowLeft');
  await expect(title).toHaveText('Arrival');
  await page.keyboard.press(MAC ? 'Control+Meta+ArrowRight' : 'Alt+ArrowRight');
  await expect(title).toHaveText('Boats');
});
