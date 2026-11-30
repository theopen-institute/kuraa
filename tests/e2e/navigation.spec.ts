// Navigation is made of components (docs/decisions/0087-navigation-is-made-of-components.md):
// the sidebar (a layout) and the file tree (a view) are features on by default.
// With the sidebar off for a workspace, the core's own menu at the upper left
// still opens files, makes them, and reaches Settings; turned on again, the
// sidebar is back.
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const turn = (id: string, on: boolean) => api(`/api/features/${id}`, { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Navigator', email: 'n@example.org', color: '#123456' } }) });

test('with the sidebar off, the menu at the upper left opens files, makes them and reaches Settings', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `nav-${id}/tide-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Tide ${id}\n---\n\nLow water.\n` }) })).status).toBe(201);

  // On by default: the sidebar, with the file tree in it.
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('fallback-menu')).toHaveCount(0);

  try {
    expect((await turn('sidebar', false)).status).toBe(200);
    await page.reload();
    await expect(page.getByTestId('fallback-menu')).toBeVisible();
    await expect(page.getByTestId('workspace-switcher')).toHaveCount(0);
    await expect(page.getByTestId(`file:${path}`)).toHaveCount(0);

    // Files…: a plain list, filtered by name, opening the file chosen.
    await page.getByTestId('fallback-menu').click();
    await page.getByTestId('fallback-files').click();
    const list = page.getByTestId('files-list');
    await expect(list).toBeVisible();
    await list.getByTestId('files-filter').fill(`tide ${id}`);
    await expect(list.getByTestId(`files-list:${path}`)).toContainText(`Tide ${id}`);
    await expect(list.getByTestId(`files-list:${path}`)).toContainText(`nav-${id}`);
    await page.keyboard.press('Enter');
    await expect(list).toHaveCount(0);
    await expect(page.getByTestId('editor')).toContainText('Low water.');

    // The workspaces are in it, and Settings.
    await page.getByTestId('fallback-menu').click();
    await expect(page.getByTestId('context-menu').getByRole('menuitemcheckbox', { name: /kuraa-e2e-workspace/ })).toBeVisible();
    await page.getByTestId('fallback-settings').click();
    await expect(page.getByTestId('settings-window')).toBeVisible();
  } finally {
    expect((await turn('sidebar', true)).status).toBe(200);
  }
  await page.reload();
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('fallback-menu')).toHaveCount(0);
});

test('a file this tab remembers that is no longer there: a blank document, not an empty page (0136)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `nav-gone-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Gone ${id}\n---\n\nHigh water.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toContainText('High water.');
  // The tab remembers the open file; reloaded, it is open again.
  await page.reload();
  await expect(page.getByTestId('editor')).toContainText('High water.');

  // Deleted while the tab was away (on another page, or its computer asleep).
  await page.goto('about:blank');
  expect((await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' })).status).toBe(200);
  await page.goBack();
  await expect(page.getByRole('button', { name: 'New document', exact: true })).toBeVisible();
  await expect(page.getByTestId(`file:${path}`)).toHaveCount(0);
  const title = page.getByTestId('editor').locator('h1.doc-title');
  await expect(title).toBeVisible();
  await expect(title).toHaveText('');
  await expect(page.getByTestId('editor')).not.toContainText('High water.');
});

test('a document left with the cursor in it, for a folder’s view: no error from the editor taken down', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `left-${id}`;
  for (const n of ['one', 'two']) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/${n}.md`, content: `---\ntitle: ${n}\n---\n\nThe ${n} tide.\n` }) })).status).toBe(201);
  }
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.getByTestId(`file:${folder}/one.md`).click();
  await expect(page.getByTestId('editor')).toContainText('The one tide.');
  // The cursor in the document, then its folder's view: the editor goes as it loses the focus.
  await page.getByTestId('editor').locator('p', { hasText: 'The one tide.' }).click();
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('folder-view')).toBeVisible();
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test('the sidebar put away (0168, 0180, 0183): by its keys or its icon, the strip alone left, the workspace\'s tile above it, faint until pointed at, kept on reload; the tile makes a new document; an icon or search brings it back', async ({ page }) => {
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  const id = Date.now().toString(36);
  const path = `hide-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Quiet ${id}\n---\n\nThe light on the water.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toContainText('The light on the water.');
  const nav = page.getByTestId('sidebar');
  const strip = page.getByTestId('sidebar-strip');
  const files = strip.getByTestId('sidebar-view:files:files');
  const search = strip.getByTestId('sidebar-view:search');
  const tree = page.getByTestId(`file:${path}`);
  const width = () => nav.evaluate((el) => el.getBoundingClientRect().width);
  const opacity = () => nav.evaluate((el) => Number(getComputedStyle(el).opacity));
  const centreWidth = () => page.locator('.pane-centre').evaluate((el) => el.getBoundingClientRect().width);
  const before = await centreWidth();

  // ⌘\ (Ctrl+\) from the page: the sidebar narrow, its strip and the workspace's tile alone (0183), the page wider; no
  // button of the core's in its place; the cursor still in the page.
  await page.getByTestId('editor').locator('p', { hasText: 'The light' }).click();
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeLessThan(50);
  await expect(tree).toBeHidden();
  await expect(page.getByTestId('workspace-name')).toHaveCount(0);
  await expect(page.getByTestId('new-menu')).toHaveCount(0);
  const tile = page.getByTestId('workspace-tile');
  await expect(tile).toBeVisible();
  await expect(tile.locator('.workspace-tile-initial')).toHaveText(/^\S$/u);
  await expect(files).toBeVisible();
  await expect(page.getByTestId('show-navigation')).toHaveCount(0);
  expect(await centreWidth()).toBeGreaterThan(before + 200);
  await page.keyboard.press('End');
  await page.keyboard.type(' Still here.');
  await expect(page.getByTestId('editor')).toContainText('The light on the water. Still here.');
  // Faint until pointed at.
  await page.mouse.move(600, 300);
  await expect.poll(opacity).toBeLessThan(0.5);
  await files.hover();
  await expect.poll(opacity).toBe(1);
  // The workspace's tile (0183): its initial, ＋ when pointed at; the light on its corner unseen while connected.
  await expect(tile.locator('.workspace-tile-plus')).toBeHidden();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await expect(tile.locator('.dot')).toBeHidden();
  await tile.hover();
  await expect(tile.locator('.workspace-tile-plus')).toBeVisible();
  await expect(tile.locator('.workspace-tile-initial')).toBeHidden();
  // Clicked: a new document, the cursor in its title, the sidebar still away.
  await tile.click();
  await expect(page.getByTestId('editor').locator('h1.doc-title')).toBeFocused();
  await expect(page.getByTestId('editor')).not.toContainText('The light on the water.');
  expect(await width()).toBeLessThan(50);

  // Kept for you on reload; an icon clicked shows it again, at its view.
  await page.reload();
  await expect(tile).toBeVisible();
  await expect.poll(width).toBeLessThan(50);
  await search.click();
  await expect.poll(width).toBeGreaterThan(200);
  await expect(search).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('search-input')).toBeVisible();
  await expect(page.getByTestId('workspace-name')).toBeVisible();

  // The icon of the view shown, clicked, puts it away (0176); the files' icon, clicked then, shows it at the files.
  await search.click();
  await expect.poll(width).toBeLessThan(50);
  await files.click();
  await expect.poll(width).toBeGreaterThan(200);
  await expect(tree).toBeVisible();

  // Search asked for while it is away (⇧⌘F): the sidebar back, the cursor in the search field.
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeLessThan(50);
  await page.keyboard.press(`${MOD}+Shift+F`);
  await expect.poll(width).toBeGreaterThan(200);
  await expect(page.getByTestId('search-input')).toBeFocused();
});

test('the strip down the sidebar\'s left (0176): the views and Search, one at a time, by click or arrow keys, kept on reload', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `strip-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `# Strip ${id}\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  const strip = page.getByTestId('sidebar-strip');
  const files = strip.getByTestId('sidebar-view:files:files');
  const search = strip.getByTestId('sidebar-view:search');
  // The file tree first, Search after it; the file tree shown.
  // Then the other components' views: the Library (0177), on by default.
  await expect(strip.getByRole('tab')).toHaveCount(3);
  await expect(strip.getByRole('tab').nth(0)).toHaveAccessibleName('Files');
  await expect(strip.getByRole('tab').nth(1)).toHaveAccessibleName('Search');
  await expect(strip.getByRole('tab').nth(2)).toHaveAccessibleName('Library');
  await expect(files).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveCount(0);

  // A click: Search, its field in the files' place.
  await search.click();
  await expect(search).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('search-input')).toBeVisible();
  await expect(page.getByTestId(`file:${path}`)).toBeHidden();
  // ↑ and ↓ go from one to the next, showing it.
  await search.focus();
  await page.keyboard.press('ArrowUp');
  await expect(files).toHaveAttribute('aria-selected', 'true');
  await expect(files).toBeFocused();
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(search).toBeFocused();
  await expect(page.getByTestId('search-input')).toBeVisible();

  // Kept for this workspace on reload.
  // The file list slow to come after the reload (a busy computer): ⇧⌘E below, before it comes, still puts the focus in the files.
  await page.route('**/api/tree', async (r) => {
    await new Promise((ok) => setTimeout(ok, 700));
    await r.continue();
  });
  await page.reload();
  await expect(page.getByTestId('sidebar-view:search')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('search-input')).toBeVisible();

  // Its keys: ⇧⌘E (Ctrl+Shift+E) the files, the focus in them; named in the icon's tooltip.
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await expect(files).toHaveAttribute('title', /^Files \(/);
  await page.getByTestId('editor').click();
  await page.keyboard.press(`${MOD}+Shift+E`);
  await expect(files).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.locator('.sidebar-files [role="treeitem"][tabindex="0"]')).toBeFocused();
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // The icon of the view shown, clicked: the sidebar put away (0168), narrow (0180); its keys show it again, at that view.
  const nav = page.getByTestId('sidebar');
  await files.click();
  await expect(nav).toHaveClass(/\bnarrow\b/);
  await expect(page.getByTestId(`file:${path}`)).toBeHidden();
  await page.keyboard.press(`${MOD}+Shift+E`);
  await expect(nav).not.toHaveClass(/\bnarrow\b/);
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  // As ⇧⌘F does Search's.
  await page.getByTestId('sidebar-view:search').click();
  await page.getByTestId('sidebar-view:search').click();
  await expect(nav).toHaveClass(/\bnarrow\b/);
  await page.keyboard.press(`${MOD}+Shift+F`);
  await expect(nav).not.toHaveClass(/\bnarrow\b/);
  await expect(page.getByTestId('search-input')).toBeFocused();
});
