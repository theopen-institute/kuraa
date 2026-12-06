// Navigation is made of components (docs/decisions/0087-navigation-is-made-of-components.md):
// the sidebar (a layout) and the file tree (a view) are features on by default.
// With the sidebar off for a workspace, the core's own menu at the upper left
// still opens files, makes them, and reaches Settings; turned on again, the
// sidebar is back.
import { expect, test } from '@playwright/test';
import { E2E, KEYS } from './env.js';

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
    await expect(page.getByTestId('settings-tab-you')).toHaveAttribute('aria-current', 'page');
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
  const title = page.getByTestId('editor').locator('h1.editor-title');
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

test('the sidebar put away (0168, 0190): by its keys or the button at its foot, gone; the core\'s button where that one was brings it back, as do its keys and Search\'s; kept on reload', async ({ page }) => {
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  const id = Date.now().toString(36);
  const path = `hide-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Quiet ${id}\n---\n\nThe light on the water.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toContainText('The light on the water.');
  const nav = page.getByTestId('sidebar');
  const tree = page.getByTestId(`file:${path}`);
  const hide = page.getByTestId('sidebar-hide');
  const show = page.getByTestId('show-navigation');
  const width = () => nav.evaluate((el) => el.getBoundingClientRect().width);
  const centreWidth = () => page.locator('.pane-centre').evaluate((el) => el.getBoundingClientRect().width);
  const before = await centreWidth();
  // No strip of icons down its left any more.
  await expect(page.getByTestId('sidebar-strip')).toHaveCount(0);

  // The button at the sidebar's foot, at its left: put away, the sidebar gone, the page wider; the core's quiet
  // button in its place, at the window's lower left.
  await expect(hide).toHaveAccessibleName('Hide the sidebar');
  await expect(hide).toHaveAttribute('title', /^Hide the sidebar \(/);
  const at = (await hide.boundingBox())!;
  await hide.click();
  await expect.poll(width).toBeLessThan(2);
  await expect(tree).toBeHidden();
  await expect(show).toBeVisible();
  expect(await centreWidth()).toBeGreaterThan(before + 200);
  const there = (await show.boundingBox())!;
  expect(Math.abs(there.x - at.x)).toBeLessThan(2);
  expect(Math.abs(there.y - at.y)).toBeLessThan(2);
  await show.click();
  await expect.poll(width).toBeGreaterThan(200);
  await expect(tree).toBeVisible();
  await expect(show).toHaveCount(0);

  // ⌘\ (Ctrl+\) from the page: put away, the cursor still in the page.
  await page.getByTestId('editor').locator('p', { hasText: 'The light' }).click();
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeLessThan(2);
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Still here.');
  await expect(page.getByTestId('editor')).toContainText('The light on the water. Still here.');

  // Kept for you on reload; ⌘\ shows it again.
  await page.reload();
  await expect(show).toBeVisible();
  await expect.poll(width).toBeLessThan(2);
  await page.getByTestId('editor').click();
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeGreaterThan(200);

  // Search asked for while it is away (⇧⌘F): the sidebar back, the cursor in the search field.
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeLessThan(2);
  await page.keyboard.press(`${MOD}+Shift+F`);
  await expect.poll(width).toBeGreaterThan(200);
  await expect(page.getByTestId('search-input')).toBeFocused();
});

test('the sidebar\'s views (0190, 0232): the files with a quiet bar, Search from its magnifier, every view from the menu of the shown one\'s name, none in the workspaces\' menu, the workspace still named; no ‹ above a view, peers (0276); kept on reload', async ({ page }) => {
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  const id = Date.now().toString(36);
  const path = `views-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `# Views ${id}\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  const tree = page.getByTestId(`file:${path}`);
  const bar = page.getByTestId('sidebar-bar');
  const magnifier = page.getByTestId('sidebar-search');
  const back = page.getByTestId('sidebar-back');
  const name = page.getByTestId('workspace-name');
  // The files: above them, their name and the magnifier, at the bar's right.
  await expect(tree).toBeVisible();
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Files');
  await expect(magnifier).toHaveAccessibleName('Search');
  await expect(magnifier).toHaveAttribute('title', /^Search \(/);
  const barBox = (await bar.boundingBox())!;
  const magBox = (await magnifier.boundingBox())!;
  expect(barBox.x + barBox.width - (magBox.x + magBox.width)).toBeLessThan(16);
  await expect(back).toHaveCount(0);
  const workspace = await name.textContent();

  // The magnifier: Search in the files' place, the cursor in its field; ‹ back to the files.
  await magnifier.click();
  await expect(page.getByTestId('search-input')).toBeFocused();
  await expect(tree).toBeHidden();
  await back.click();
  await expect(tree).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveCount(0);

  // The workspaces' menu: the workspaces alone, no views (0232).
  const menu = page.getByTestId('context-menu');
  await page.getByTestId('workspace-switcher').click();
  await expect(menu.getByTestId(/^workspace:/).first()).toBeVisible();
  await expect(menu.getByTestId(/^sidebar-view:/)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // The files' name in the bar: a menu of every view, the files first and checked (the Library, 0177; Devices, 0181).
  const views = page.getByTestId('sidebar-views');
  await expect(views).toContainText('Files');
  await views.click();
  const library = menu.getByTestId('sidebar-view:library:library');
  const devices = menu.getByTestId('sidebar-view:devices:devices');
  await expect(library).toHaveText('Library');
  await expect(devices).toHaveText('Devices');
  const items = await menu.locator('[data-testid^="sidebar-view:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid ?? ''));
  expect(items[0]).toBe('sidebar-view:files:files');
  await expect(menu.getByTestId('sidebar-view:files:files')).toContainText('✓');
  await expect(menu.getByText('✓')).toHaveCount(1);
  await library.click();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(tree).toBeHidden();
  // Which view, in the bar; which workspace, still in the header.
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Library');
  await expect(name).toHaveText(workspace!);
  // A peer of the files (0276): no ‹ to them, the magnifier as above them; Search from here, and ‹ back to the Library.
  await expect(back).toHaveCount(0);
  await magnifier.click();
  await expect(page.getByTestId('search-input')).toBeFocused();
  await expect(back).toHaveAttribute('title', /^Back to Library$/);
  await back.click();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveCount(0);

  // Kept for this workspace on reload.
  // The file list slow to come after the reload (a busy computer): ⇧⌘E below, before it comes, still puts the focus in the files.
  await page.route('**/api/tree', async (r) => {
    await new Promise((ok) => setTimeout(ok, 700));
    await r.continue();
  });
  await page.reload();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Library');

  // The files' keys: ⇧⌘E (Ctrl+Shift+E), the focus in them.
  await page.getByTestId('editor').click();
  await page.keyboard.press(`${MOD}+Shift+E`);
  await expect(tree).toBeVisible();
  await expect(page.locator('.sidebar-files [role="treeitem"][tabindex="0"]')).toBeFocused();
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // Devices from the menu; from there, the menu has Devices checked, and the files from it.
  await views.click();
  await page.getByTestId('sidebar-view:devices:devices').click();
  await expect(page.getByTestId('devices-view')).toBeVisible();
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Devices');
  await views.click();
  await expect(menu.getByTestId('sidebar-view:devices:devices')).toContainText('✓');
  await expect(back).toHaveCount(0);
  await menu.getByTestId('sidebar-view:files:files').click();
  await expect(tree).toBeVisible();
});

test('Settings at the sidebar\'s foot, at its right, not in ＋\'s menu (0186, 0190): opened at You (0304)', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.reload();
  const nav = page.getByTestId('sidebar');
  const settings = page.getByTestId('sidebar-settings');
  await expect(settings).toBeVisible();
  await expect(settings).toHaveAccessibleName('Settings');
  // At the foot, to the right of the button that puts the sidebar away.
  const box = (await settings.boundingBox())!;
  const hide = (await page.getByTestId('sidebar-hide').boundingBox())!;
  const navBox = (await nav.boundingBox())!;
  expect(Math.abs(box.y - hide.y)).toBeLessThan(2);
  expect(box.x).toBeGreaterThan(hide.x + 100);
  expect(navBox.x + navBox.width - (box.x + box.width)).toBeLessThan(16);
  expect(navBox.y + navBox.height - (box.y + box.height)).toBeLessThan(16);

  // ＋'s menu is for making: no Settings in it.
  await page.getByTestId('new-menu-more').click();
  await expect(page.getByTestId('context:new-file')).toBeVisible();
  await expect(page.getByTestId('context:settings')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // At You (0304), with a workspace open.
  await settings.click();
  await expect(page.getByTestId('settings-window')).toBeVisible();
  await expect(page.getByTestId('settings-tab-you')).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
});

test('the sidebar\'s edge (0186): dragged wider or narrower, within bounds, by the arrow keys too, kept on reload, a double click its first width again', async ({ page }) => {
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => {
    localStorage.removeItem('kuraa:navigation-hidden');
    localStorage.removeItem('kuraa:navigation-width');
  });
  await page.reload();
  const nav = page.getByTestId('sidebar');
  const edge = page.getByTestId('nav-divider');
  const width = () => nav.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  await expect.poll(width).toBe(280);

  // Dragged: wider, then as narrow as it goes (180px), then as wide (640px).
  const box = (await edge.boundingBox())!;
  const y = box.y + box.height / 2;
  const drag = async (to: number) => {
    const b = (await edge.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(to, y, { steps: 5 });
    await page.mouse.up();
  };
  await drag(400);
  await expect.poll(width).toBeGreaterThan(390);
  expect(await width()).toBeLessThan(410);
  await drag(20);
  await expect.poll(width).toBe(180);
  await drag(1200);
  await expect.poll(width).toBe(640);

  // The arrow keys, 16px a press; Home, as narrow as it goes.
  await edge.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(width).toBe(624);
  await expect(edge).toHaveAttribute('aria-valuenow', '624');
  await page.keyboard.press('Home');
  await expect.poll(width).toBe(180);
  await page.keyboard.press('ArrowRight');
  await expect.poll(width).toBe(196);

  // Kept on reload; put away, no edge, and the narrow strip as before; back, the width chosen.
  await page.reload();
  await expect.poll(width).toBe(196);
  await page.locator('body').click({ position: { x: 900, y: 400 } });
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBeLessThan(50);
  await expect(edge).toHaveCount(0);
  await page.keyboard.press(`${MOD}+Backslash`);
  await expect.poll(width).toBe(196);

  // A double click: its first width again, forgotten.
  await edge.dblclick();
  await expect.poll(width).toBe(280);
  expect(await page.evaluate(() => localStorage.getItem('kuraa:navigation-width'))).toBeNull();
});

test('at a phone\'s width (0294): the sidebar a drawer over the page, closed at first; opened by the button at the lower left, closed by a file opened from it, the page dimmed behind it, Escape, its own button; the choice on a computer left as it was; History a sheet, not hidden', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `drawer-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Pocket ${id}\n---\n\nSmall screens too.\n` }) })).status).toBe(201);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.reload();
  const nav = page.getByTestId('sidebar');
  const tree = page.getByTestId(`file:${path}`);
  const show = page.getByTestId('show-navigation');
  const scrim = page.getByTestId('nav-scrim');
  const centreWidth = () => page.locator('.pane-centre').evaluate((el) => Math.round(el.getBoundingClientRect().width));

  // Closed at first, the page the window's whole width; the button at the lower left, large enough for a finger.
  await expect(show).toBeVisible();
  await expect(tree).toBeHidden();
  expect(await centreWidth()).toBe(390);
  const button = (await show.boundingBox())!;
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.y + button.height).toBeGreaterThan(780);

  // Opened: over the page (which keeps its width), the page dimmed; a file opened from it closes it.
  await show.click();
  await expect(tree).toBeVisible();
  await expect(scrim).toBeVisible();
  await expect(page.getByTestId('nav-divider')).toHaveCount(0);
  expect(await centreWidth()).toBe(390);
  const box = (await nav.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBeLessThan(390);
  await tree.click();
  await expect(page.getByTestId('editor')).toContainText('Small screens too.');
  await expect(tree).toBeHidden();
  await expect(scrim).toHaveCount(0);

  // The dimmed page pressed, beside the drawer: closed.
  await show.click();
  await expect(tree).toBeVisible();
  await scrim.click({ position: { x: 370, y: 400 } });
  await expect(tree).toBeHidden();

  // A menu opened in it, Escape: the menu goes, the drawer stays; Escape again, the drawer goes.
  await show.click();
  await page.getByTestId('workspace-switcher').click();
  await expect(page.getByTestId('context-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('context-menu')).toHaveCount(0);
  await expect(tree).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tree).toBeHidden();

  // Its own button at its foot closes it too; none of this is kept as the sidebar put away on a computer.
  await show.click();
  await page.getByTestId('sidebar-hide').click();
  await expect(tree).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('kuraa:navigation-hidden'))).toBeNull();

  // History: a sheet over the page's lower part, the ⋯ above it still in view.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-history').click();
  const history = page.getByTestId('history');
  await expect(history).toBeVisible();
  const sheet = (await page.locator('.pane-right').boundingBox())!;
  expect(sheet.width).toBe(390);
  expect(sheet.y).toBeGreaterThan(300);
  await expect(page.getByTestId('document-menu-button')).toBeVisible();

  // As wide as a computer's window again: the sidebar a column beside the page, as before.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(tree).toBeVisible();
  await expect(page.getByTestId('nav-divider')).toBeVisible();
  await expect(show).toHaveCount(0);
});
