// Navigation is made of components (docs/decisions/0087-navigation-is-made-of-components.md):
// the sidebar (a layout) and the file tree (a view) are features on by default.
// With the sidebar off for you (a person's feature, 0592), the core's own menu
// at the upper left still opens files, makes them, and reaches Settings; turned
// on again, the sidebar is back.
import { expect, test, type Page } from '@playwright/test';
import { E2E, KEYS } from './env.js';
import { openYourSettings } from './sidebar.js';
import { unfoldAppsOwn } from './settings.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

/** The sidebar switched for you, in Settings › Components under the You tab (0614): from the sidebar's menu, or the menu drawn where there is none. */
async function sidebarForYou(page: Page, on: boolean): Promise<void> {
  const fallback = page.getByTestId('fallback-menu');
  await expect(page.getByTestId('workspace-switcher').or(fallback).first()).toBeVisible();
  if (await fallback.isVisible()) {
    await fallback.click();
    await page.getByTestId('fallback-settings').click();
  } else await openYourSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await unfoldAppsOwn(page);
  const mine = page.getByTestId('feature-person-sidebar');
  if (on) await mine.check();
  else await mine.uncheck();
  await page.getByTestId('settings-close').click();
}

test('with the sidebar off, the menu at the upper left opens files, makes them and reaches Settings', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `nav-${id}/tide-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Tide ${id}\n---\n\nLow water.\n` }) })).status).toBe(201);

  // On by default: the sidebar, with the file tree in it.
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('fallback-menu')).toHaveCount(0);

  try {
    await sidebarForYou(page, false);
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
    await page.getByTestId('settings-close').click();
    // Off for you, it stays off as the page is opened again.
    await page.reload();
    await expect(page.getByTestId('fallback-menu')).toBeVisible();
  } finally {
    await sidebarForYou(page, true);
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

test('the sidebar put away (0168, 0565): by its keys or the button at its foot\'s right, gone; the core\'s button at the window\'s lower left brings it back, as do its keys and Search\'s; kept on reload', async ({ page }) => {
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

  // In a browser, with no window's buttons, no row over the page while it has one tab (0564): the sidebar runs to the
  // window's top, its own button at its foot's right (0565), none in its header; the page's Back and Forward in its top
  // band, on the line of the workspace's name. Put away, the sidebar gone, the page wider; the button that shows it again
  // at the window's lower left (0190).
  await expect(page.getByTestId('window-row')).toHaveCount(0);
  await expect(page.getByTestId('hide-navigation')).toHaveCount(0);
  await expect(hide).toHaveAccessibleName('Hide the sidebar');
  await expect(hide).toHaveAttribute('title', /^Hide the sidebar \(/);
  const at = (await hide.boundingBox())!;
  const side = (await nav.boundingBox())!;
  const back = page.getByTestId('pane-back');
  await expect(back).toBeDisabled();
  const backAt = (await back.boundingBox())!;
  const nameAt = (await page.getByTestId('workspace-switcher').boundingBox())!;
  expect(at.y + at.height).toBeGreaterThan(side.y + side.height - 44);
  expect(at.x + at.width).toBeLessThanOrEqual(side.x + side.width);
  expect(at.x + at.width).toBeGreaterThan(side.x + side.width - 40);
  expect(Math.abs(nameAt.y + nameAt.height / 2 - (backAt.y + backAt.height / 2))).toBeLessThan(3);
  await hide.click();
  await expect.poll(width).toBeLessThan(2);
  await expect(tree).toBeHidden();
  await expect(show).toBeVisible();
  await expect(show).toHaveAccessibleName('Show navigation');
  expect(await centreWidth()).toBeGreaterThan(before + 200);
  const there = (await show.boundingBox())!;
  expect(there.x).toBeLessThan(40);
  expect(there.y + there.height).toBeGreaterThan(side.y + side.height - 44);
  await show.click();
  await expect.poll(width).toBeGreaterThan(200);
  await expect(tree).toBeVisible();
  // Hidden, not taken out, while the sidebar is drawn (0994).
  await expect(show).toBeHidden();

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

test('the sidebar\'s places (0429): the header names the place, its menu the workspaces and yours apart below them, one ✓, Settings at its foot; at one of yours, Into ▾ (the workspaces alone) with the workspace\'s light, a workspace chosen there staying; one chosen in the header\'s menu leaving yours; Search over either (0276); kept on reload', async ({ page }) => {
  const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  const id = Date.now().toString(36);
  const path = `views-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `# Views ${id}\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => {
    localStorage.removeItem('kuraa:navigation-hidden');
    localStorage.removeItem('kuraa:sidebar-yours');
  });
  await page.reload();
  const tree = page.getByTestId(`file:${path}`);
  const bar = page.getByTestId('sidebar-bar');
  const magnifier = page.getByTestId('sidebar-search');
  const back = page.getByTestId('sidebar-back');
  const name = page.getByTestId('workspace-name');
  const menu = page.getByTestId('context-menu');
  const light = page.getByTestId('connection-light');
  // The files: above them (0565), the workspace's light and their name, 14px at least, a menu with its ▾ (0568: ▾
  // beside ＋ before); at the bar's right the magnifier, then ＋, last; the header above, the workspace's name alone.
  await expect(tree).toBeVisible();
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Files');
  await expect(bar.getByTestId('connection-light')).toHaveCount(1);
  await expect(bar.getByTestId('new-menu')).toBeVisible();
  await expect(magnifier).toHaveAccessibleName('Search');
  await expect(magnifier).toHaveAttribute('title', /^Search \(/);
  const barBox = (await bar.boundingBox())!;
  const magBox = (await magnifier.boundingBox())!;
  const plusBox = (await bar.getByTestId('new-menu').boundingBox())!;
  const viewsBox = (await bar.getByTestId('sidebar-views').boundingBox())!;
  const lightBox = (await bar.getByTestId('connection-light').boundingBox())!;
  const titleBox = (await page.getByTestId('sidebar-bar-title').boundingBox())!;
  await expect(bar.getByTestId('new-menu-more')).toHaveCount(0);
  expect(await page.getByTestId('sidebar-bar-title').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(14);
  expect(lightBox.x + lightBox.width).toBeLessThanOrEqual(titleBox.x);
  expect(titleBox.x).toBeGreaterThanOrEqual(viewsBox.x);
  expect(viewsBox.x + viewsBox.width).toBeLessThanOrEqual(magBox.x);
  expect(magBox.x + magBox.width).toBeLessThanOrEqual(plusBox.x);
  expect(barBox.x + barBox.width - (plusBox.x + plusBox.width)).toBeLessThan(16);
  await expect(back).toHaveCount(0);
  const workspace = ((await name.textContent()) ?? '').trim();
  const openWorkspace = menu.locator('[data-testid^="workspace:"]').filter({ hasText: workspace }).first();

  // The magnifier: Search in the files' place, the cursor in its field; ‹ back to the files.
  await magnifier.click();
  await expect(page.getByTestId('search-input')).toBeFocused();
  await expect(tree).toBeHidden();
  await back.click();
  await expect(tree).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveCount(0);

  // The header's menu: the workspaces, the open one checked; yours apart below them (the Library, 0177; Devices,
  // 0181), not the files; no Settings at its foot, the gear beside it being that (0770).
  await page.getByTestId('workspace-switcher').click();
  const library = menu.getByTestId('sidebar-view:library:library');
  const devices = menu.getByTestId('sidebar-view:devices:devices');
  await expect(library).toHaveText('Library');
  await expect(devices).toHaveText('Tablets');
  await expect(menu.getByTestId('sidebar-view:files:files')).toHaveCount(0);
  const ids = await menu.locator('[role^="menuitem"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid ?? ''));
  const lastWorkspace = ids.map((t) => t.startsWith('workspace:')).lastIndexOf(true);
  expect(lastWorkspace).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf('sidebar-view:library:library')).toBeGreaterThan(lastWorkspace);
  expect(ids).not.toContain('workspace-settings');
  await expect(openWorkspace).toContainText('✓');
  await expect(menu.getByText('✓')).toHaveCount(1);
  await library.click();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(tree).toBeHidden();

  // The header names it; the bar says where what is done there goes: Into, the workspace's light and name.
  await expect(name).toHaveText('Library');
  await expect(page.getByTestId('sidebar-into-name')).toHaveText(workspace);
  await expect(light).toHaveCount(1);
  await expect(page.getByTestId('sidebar-into').getByTestId('connection-light')).toHaveCount(1);
  await expect(page.getByTestId('sidebar-views')).toHaveCount(0);
  await expect(back).toHaveCount(0);
  // In the header's menu, the Library checked, not the workspace.
  await page.getByTestId('workspace-switcher').click();
  await expect(library).toContainText('✓');
  await expect(menu.getByText('✓')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  // Into ▾: the workspaces alone, not yours, nothing to add, no Settings; the open one chosen there, the Library stays.
  await page.getByTestId('sidebar-into-switcher').click();
  await expect(openWorkspace).toBeVisible();
  await expect(menu.getByTestId(/^sidebar-view:/)).toHaveCount(0);
  await expect(menu.getByTestId('workspace-add')).toHaveCount(0);
  await expect(menu.getByTestId('workspace-settings')).toHaveCount(0);
  await expect(openWorkspace).toContainText('✓');
  await openWorkspace.click();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(name).toHaveText('Library');

  // Search from here, and ‹ back to the Library; the light in the bar meanwhile (0565).
  await magnifier.click();
  await expect(page.getByTestId('search-input')).toBeFocused();
  await expect(back).toHaveAttribute('title', /^Back to Library$/);
  await expect(light).toHaveCount(1);
  await back.click();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveCount(0);

  // Kept on reload.
  // The file list slow to come after the reload (a busy computer): ⇧⌘E below, before it comes, still puts the focus in the files.
  await page.route('**/api/tree', async (r) => {
    await new Promise((ok) => setTimeout(ok, 700));
    await r.continue();
  });
  await page.reload();
  await expect(page.getByTestId('library-view')).toBeVisible();
  await expect(name).toHaveText('Library');

  // The files' keys: ⇧⌘E (Ctrl+Shift+E), the focus in them, leaving yours.
  await page.getByTestId('editor').click();
  await page.keyboard.press(`${MOD}+Shift+E`);
  await expect(tree).toBeVisible();
  await expect(page.locator('.sidebar-files [role="treeitem"][tabindex="0"]')).toBeFocused();
  await expect(name).toHaveText(workspace);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // Devices from the header's menu, checked there; the open workspace chosen there leaves it for the files.
  await page.getByTestId('workspace-switcher').click();
  await devices.click();
  await expect(page.getByTestId('devices-view')).toBeVisible();
  await expect(name).toHaveText('Tablets');
  await page.getByTestId('workspace-switcher').click();
  await expect(devices).toContainText('✓');
  await openWorkspace.click();
  await expect(tree).toBeVisible();
  await expect(name).toHaveText(workspace);
  await expect(page.getByTestId('sidebar-bar-title')).toHaveText('Files');
});

test('Settings from a gear beside the workspace\'s name (0590), not in its menu (0770; at its foot since 0429, at the sidebar\'s foot before, 0186) nor ＋\'s: opened at You (0304); the sidebar put away from its foot (0565)', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.reload();
  await expect(page.getByTestId('sidebar-hide')).toBeVisible();
  // Not at the sidebar's foot: a quiet gear on its top line, beside the workspace's name (0590).
  await expect(page.getByTestId('sidebar-settings')).toHaveAccessibleName('Settings');

  // ＋'s menu, at the view's name (0568), is for making: no Settings in it.
  await page.getByTestId('sidebar-views').click();
  await expect(page.getByTestId('context:new-file')).toBeVisible();
  await expect(page.getByTestId('context:settings')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Not in the name's menu (0770): the gear beside it is that.
  await page.getByTestId('workspace-switcher').click();
  await expect(page.getByTestId('context-menu').getByTestId(/^workspace:/).first()).toBeVisible();
  await expect(page.getByTestId('context-menu').getByTestId('workspace-settings')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The gear: at You (0304), as the menu's Settings… opened it.
  await page.getByTestId('sidebar-settings').click();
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
  await drag(120);
  await expect.poll(width).toBe(180);
  // Dragged nearly shut it is put away (1116), and comes back as wide as it was.
  await drag(400);
  await drag(30);
  await expect(edge).toHaveCount(0);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Backslash' : 'Control+Backslash');
  await expect.poll(width).toBeGreaterThan(390);
  expect(await width()).toBeLessThan(410);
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

test('at a phone\'s width (0294): the sidebar a drawer beneath the page (1037), closed at first; opened by the button at the page\'s top left (0994), closed by a file opened from it, the page aside and dimmed, Escape, its own button; a dialog (Export) over it, left as it was; the choice on a computer left as it was; History a sheet, not hidden', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `drawer-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Pocket ${id}\n---\n\nSmall screens too.\n` }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `drawer-${id}/inside.md`, content: 'In a folder.\n' }) })).status).toBe(201);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:navigation-hidden'));
  await page.reload();
  const nav = page.getByTestId('sidebar');
  const tree = page.getByTestId(`file:${path}`);
  const show = page.getByTestId('show-navigation');
  const scrim = page.getByTestId('nav-scrim');
  const centreWidth = () => page.locator('.pane-centre').evaluate((el) => Math.round(el.getBoundingClientRect().width));

  // Closed at first, the page the window's whole width; the button at the page's top left (0994), large enough for a finger.
  await expect(show).toBeVisible();
  await expect(tree).toBeHidden();
  expect(await centreWidth()).toBe(390);
  const button = (await show.boundingBox())!;
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.x).toBeLessThan(40);
  expect(button.y).toBeLessThan(80);

  // Opened: the page aside from over it (keeping its width), dimmed; a file opened from it closes it.
  await show.click();
  await expect(tree).toBeVisible();
  await expect(scrim).toBeVisible();
  await expect(page.getByTestId('nav-divider')).toHaveCount(0);
  expect(await centreWidth()).toBe(390);
  const box = (await nav.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBeLessThan(390);
  // The page stands beside it, whole, with the button at its top left, neither covering the other (1037).
  const pageLeft = () => page.locator('.pane-centre').evaluate((el) => Math.round(el.getBoundingClientRect().left));
  await expect.poll(pageLeft).toBe(Math.round(box.width));
  await expect.poll(async () => Math.round((await show.boundingBox())!.x - box.width)).toBe(Math.round(button.x));
  await tree.click();
  await expect(page.getByTestId('editor')).toContainText('Small screens too.');
  await expect(tree).toBeHidden();
  await expect(scrim).toBeHidden();
  await expect.poll(pageLeft).toBe(0);

  // The dimmed page pressed, beside the drawer: closed.
  await show.click();
  await expect(tree).toBeVisible();
  await scrim.click({ position: { x: 30, y: 400 } });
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

  // A dialog opened from it (Export… on a folder's menu, 0816): over it, the whole window at this width; closed by its
  // ×, the drawer as it was, where it was opened from, as after the other dialogs (Import…). Escape closes the drawer.
  await show.click();
  await page.getByTestId(`folder:drawer-${id}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await expect(page.getByTestId('compile-panel')).toBeVisible();
  await page.getByTestId('compile-close').click();
  await expect(page.getByTestId('compile-panel')).toHaveCount(0);
  await expect(tree).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tree).toBeHidden();
  await expect(scrim).toBeHidden();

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
  await expect(show).toBeHidden();
});
