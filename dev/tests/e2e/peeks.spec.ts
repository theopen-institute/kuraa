// Peeks over the page (docs/decisions/0490-peeks-over-the-page.md): a document opened from a file's menu in a side
// peek or a centre peek, the page under it kept; closed by Esc, its × or a click on the page; opened as a page, its
// way back kept; a set whose documents open in a peek, as its file says; never kept in the saved layout; a link's one
// Peek, shown as the last peek was (0596).
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');

/** A file opened in a peek from its menu in the file tree. */
async function peekFromTree(page: Page, path: string, how: 'side' | 'center') {
  await page.getByTestId(`file:${path}`).click({ button: 'right' });
  await page.getByTestId(`context:open-${how}-peek`).click();
}

test('a document in a peek over the page: side and centre, closed by Esc, × or the page, opened as a page', async ({ page }) => {
  const folder = `peeks-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/harbour.md`, 'Harbour', 'Boats at dawn.')).status).toBe(201);
  expect((await doc(`${folder}/light.md`, 'Lighthouse', 'The keeper climbs.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const peek = page.getByTestId('peek');
  const under = page.getByTestId('pane').first();

  await page.getByTestId(`file:${folder}/harbour.md`).click();
  await expect(under.locator('h1.editor-title')).toHaveText('Harbour');

  // A side peek: the page under it as it was, the peek's document the open one, written in.
  await peekFromTree(page, `${folder}/light.md`, 'side');
  await expect(peek).toHaveAttribute('data-how', 'side');
  await expect(peek.locator('h1.editor-title')).toHaveText('Lighthouse');
  await expect(under.locator('h1.editor-title')).toHaveText('Harbour');
  await expect(page).toHaveTitle(/^Lighthouse/);
  // Not kept: the layout saved has the page alone.
  const saved = await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('kuraa:layout:'))?.[1] ?? '{}');
  expect(Object.keys((JSON.parse(saved) as { groups?: object }).groups ?? {})).toHaveLength(1);

  // Esc closes it, though the focus was given back to the tree by its menu.
  await page.keyboard.press('Escape');
  await expect(peek).toBeHidden();
  await expect(page).toHaveTitle(/^Harbour/);

  // A centre peek, over the page dimmed; turned to the side; closed by its ×.
  await peekFromTree(page, `${folder}/light.md`, 'center');
  await expect(peek).toHaveAttribute('data-how', 'center');
  await expect(page.getByTestId('peek-scrim')).toBeVisible();
  await page.getByTestId('peek-how').click();
  await expect(peek).toHaveAttribute('data-how', 'side');
  await expect(page.getByTestId('peek-scrim')).toBeHidden();
  await page.getByTestId('peek-close').click();
  await expect(peek).toBeHidden();

  // Esc with the caret in the peek's text closes it too: the editor has no use for it there.
  await peekFromTree(page, `${folder}/light.md`, 'center');
  await peek.getByText('The keeper climbs.').click();
  await page.keyboard.press('Escape');
  await expect(peek).toBeHidden();

  // A press on the page under a side peek closes it; the page's document the open one again.
  await peekFromTree(page, `${folder}/light.md`, 'side');
  await expect(peek).toBeVisible();
  const box = (await under.boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + box.height - 40);
  await expect(peek).toBeHidden();
  await expect(page).toHaveTitle(/^Harbour/);

  // Opened as a page: in place of what the page showed, Back to it.
  await peekFromTree(page, `${folder}/light.md`, 'center');
  await page.getByTestId('peek-open').click();
  await expect(peek).toBeHidden();
  await expect(under.locator('h1.editor-title')).toHaveText('Lighthouse');
  // Back: the only pane's, in its own top band while it has one tab (0564).
  await under.getByTestId('pane-back').click();
  await expect(under.locator('h1.editor-title')).toHaveText('Harbour');
});

test('a set whose documents open in a peek, as its file says', async ({ page }) => {
  const folder = `peek-set-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/moby.md`, 'Moby-Dick', 'Call me Ishmael.')).status).toBe(201);
  expect((await doc(`${folder}/march.md`, 'Middlemarch', 'Miss Brooke.')).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/.kuraa-set.yml`, content: 'properties: []\nviews:\n  - type: list\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const peek = page.getByTestId('peek');

  await page.getByTestId(`mark:set:${folder}`).click();
  await expect(page.getByTestId(`set-row:${folder}/moby.md`)).toBeVisible();
  // As a page, unsaid.
  await expect(page.getByTestId('set-open-as')).toHaveText('Open in · Page');
  await page.getByTestId('set-open-as').click();
  const openMenu = page.getByTestId('context-menu');
  await expect(openMenu.getByTestId('set-open-as:page')).toHaveAttribute('aria-checked', 'true');
  await openMenu.getByTestId('set-open-as:side-peek').click();
  await expect(page.getByTestId('set-open-as')).toHaveText('Open in · Side peek');
  await expect.poll(() => readIn(`${folder}/.kuraa-set.yml`)).toContain('  - type: list\n    open: side-peek\n');

  // A click on its title opens it in a peek (0493), the set still under it; another row's, in the same peek.
  await page.getByTestId(`set-item-title:${folder}/moby.md`).locator('..').click();
  await expect(peek.locator('h1.editor-title')).toHaveText('Moby-Dick');
  await expect(page.getByTestId(`set-row:${folder}/march.md`)).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(peek).toBeHidden();
  // ⌘-click is still a tab of its own.
  await page.getByTestId(`set-item-title:${folder}/march.md`).locator('..').click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
  await expect(peek).toBeHidden();
  await expect(page.getByTestId('tab-strip')).toBeVisible();
});

test("a link's one Peek, shown as the last peek was (0596)", async ({ page }) => {
  const folder = `peek-link-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/light.md`, 'Lighthouse', 'The keeper climbs.')).status).toBe(201);
  const id = /^kuraa-document-id: ([a-z0-9]{8})$/m.exec(await (await api(`/api/files?path=${encodeURIComponent(`${folder}/light.md`)}`)).text())?.[1];
  expect(id).toBeTruthy();
  expect((await doc(`${folder}/harbour.md`, 'Harbour', `Boats at dawn, by [doc:${id}](doc:${id}).`)).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const peek = page.getByTestId('peek');
  const under = page.getByTestId('pane').first();
  const bubble = page.getByTestId('link-bubble');
  await page.getByTestId(`file:${folder}/harbour.md`).click();
  await expect(under.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');

  // One Peek, at the side at first.
  await under.getByTestId('doc-link').click();
  await expect(bubble.getByTestId('link-bubble-peek')).toHaveText('Peek');
  await bubble.getByTestId('link-bubble-peek').click();
  await expect(peek).toHaveAttribute('data-how', 'side');
  await expect(peek.locator('h1.editor-title')).toHaveText('Lighthouse');

  // Turned in its bar: the next one shows in the middle, after a reload too.
  await page.getByTestId('peek-how').click();
  await expect(peek).toHaveAttribute('data-how', 'center');
  await page.getByTestId('peek-close').click();
  await page.reload();
  await page.getByTestId(`file:${folder}/harbour.md`).click();
  await under.getByTestId('doc-link').click();
  await bubble.getByTestId('link-bubble-peek').click();
  await expect(peek).toHaveAttribute('data-how', 'center');
});

test('a document in a window of its own (1016): alone in it, a reload the same, the first window as it was', async ({ page, context }) => {
  const folder = `own-window-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/harbour.md`, 'Harbour', 'Boats at dawn.')).status).toBe(201);
  expect((await doc(`${folder}/light.md`, 'Lighthouse', 'The keeper climbs.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${folder}/harbour.md`).click();
  await expect(page.locator('h1.editor-title')).toHaveText('Harbour');
  const kept = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => /^kuraa:(layout|navigation-hidden|workspace)/.test(k)).sort().map(([k, v]) => `${k}=${v}`).join('\n'));
  const was = await kept();

  const opened = context.waitForEvent('page');
  await page.getByTestId(`file:${folder}/light.md`).click({ button: 'right' });
  await page.getByTestId('context:open-window').click();
  const own = await opened;
  await expect(own.locator('h1.editor-title')).toHaveText('Lighthouse');
  // What it is for is out of its address, and navigation is put away there alone.
  expect(new URL(own.url()).hash).toBe('');
  await expect(own.getByTestId(`file:${folder}/harbour.md`)).toBeHidden();
  await expect(page.getByTestId(`file:${folder}/harbour.md`)).toBeVisible();
  await own.reload();
  await expect(own.locator('h1.editor-title')).toHaveText('Lighthouse');

  // Written in there, it is the same document; the first window's panes are as they were.
  await own.getByText('The keeper climbs.').click();
  await own.keyboard.press('End');
  await own.keyboard.type(' Slowly.');
  await expect.poll(() => readIn(`${folder}/light.md`)).toContain('The keeper climbs. Slowly.');
  await expect(page.locator('h1.editor-title')).toHaveText('Harbour');
  expect(await kept()).toBe(was);
  await own.close();
});

test('a side peek and the inspector are as wide as their edges are dragged, kept on this device (1112)', async ({ page }) => {
  const folder = `widths-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/harbour.md`, 'Harbour', 'Boats at dawn.')).status).toBe(201);
  expect((await doc(`${folder}/light.md`, 'Lighthouse', 'The keeper climbs.')).status).toBe(201);
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${folder}/harbour.md`).click();
  const widthOf = (id: string) => page.getByTestId(id).evaluate((el) => Math.round(el.getBoundingClientRect().width));
  const drag = async (id: string, by: number) => {
    const b = (await page.getByTestId(id).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + by, b.y + b.height / 2, { steps: 5 });
    await page.mouse.up();
  };

  await peekFromTree(page, `${folder}/light.md`, 'side');
  await expect(page.getByTestId('peek')).toBeVisible();
  const peek = await widthOf('peek');
  await drag('peek-divider', 100);
  await expect.poll(() => widthOf('peek')).toBe(peek - 100);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('peek')).toBeHidden();

  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-inspector').click();
  await expect(page.getByTestId('inspector')).toBeVisible();
  const inspector = await widthOf('inspector');
  await drag('inspector-divider', -80);
  await expect.poll(() => widthOf('inspector')).toBe(inspector + 80);

  // Kept as the page is loaded again; a double click, the first width.
  await page.reload();
  await expect.poll(() => widthOf('inspector')).toBe(inspector + 80);
  await page.getByTestId('inspector-divider').dblclick();
  await expect.poll(() => widthOf('inspector')).toBe(inspector);
  await page.getByTestId('feature-panel-inspector-surface:inspector').getByRole('button', { name: /Close/ }).click();
  await expect(page.getByTestId('inspector')).toHaveCount(0);
  await peekFromTree(page, `${folder}/light.md`, 'side');
  await expect.poll(() => widthOf('peek')).toBe(peek - 100);
});

test('a peek from a card, a row of the outline and a search result, by its menu (1115)', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `peekfrom-${id}`;
  expect((await doc(`${folder}/light.md`, 'Lighthouse', `The keeper climbs${id}.`)).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const peek = page.getByTestId('peek');
  const closed = async () => {
    await expect(peek.locator('h1.editor-title')).toHaveText('Lighthouse');
    await page.keyboard.press('Escape');
    await expect(peek).toBeHidden();
  };
  await page.evaluate(() => localStorage.setItem('kuraa:folder-view', 'corkboard:corkboard'));
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId(`card:${folder}/light.md`).click({ button: 'right' });
  await page.getByTestId('context:open-side-peek').click();
  await expect(peek).toHaveAttribute('data-how', 'side');
  await closed();
  await page.getByTestId('cork-view:corkboard:outline').click();
  await page.getByTestId(`row-open:${folder}/light.md`).click({ button: 'right' });
  await page.getByTestId('context:open-center-peek').click();
  await expect(peek).toHaveAttribute('data-how', 'center');
  await closed();

  await page.getByTestId('sidebar-search').click();
  await page.getByTestId('search-input').fill(`climbs${id}`);
  await page.getByTestId(`search-file:${folder}/light.md`).getByTestId('search-match').click({ button: 'right' });
  await page.getByTestId('search-open-side-peek').click();
  await closed();
  // The folder it was opened from is still there, under it.
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
});

test('Space peeks at the document chosen in the file list, as the last peek was shown; Enter opens it (1158)', async ({ page }) => {
  const folder = `peeked-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/harbour.md`, 'Harbour', 'Boats at dawn.')).status).toBe(201);
  expect((await doc(`${folder}/light.md`, 'Lighthouse', 'The keeper climbs.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const peek = page.getByTestId('peek');
  const under = page.getByTestId('pane').first();
  const row = page.locator(`[role="treeitem"][data-path="${folder}/light.md"]`);
  await page.getByTestId(`file:${folder}/harbour.md`).click();
  await expect(under.locator('h1.editor-title')).toHaveText('Harbour');

  await row.focus();
  await page.keyboard.press('Space');
  await expect(peek.locator('h1.editor-title')).toHaveText('Lighthouse');
  await expect(under.locator('h1.editor-title')).toHaveText('Harbour');
  await page.keyboard.press('Escape');
  await expect(peek).toBeHidden();

  await row.focus();
  await page.keyboard.press('Enter');
  await expect(under.locator('h1.editor-title')).toHaveText('Lighthouse');
  await expect(peek).toBeHidden();
});
