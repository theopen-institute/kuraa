// The hooks features have (0087, 0091), through the example feature (marks): a
// command with keys, bound by the core in the editor and listed on the shortcuts
// sheet; a menu item that names a command; a navigation view, with an item in
// ＋; and a layout of its own, which gives no navigation (the core's menu at the
// upper left stays).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';
import { componentsTab, openComponents } from './settings.js';
import { openYourSettings, showView } from './sidebar.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function marksOn(page: Page, on: boolean) {
  await openComponents(page, 'workspace');
  const box = page.getByTestId('feature-marks');
  await expect(box).toBeVisible();
  // Switched only where it is not as asked: a test stopped while it was on (and its retry) leaves no PATCH to wait for.
  if ((await box.isChecked()) !== on) {
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/features/marks') && r.request().method() === 'PATCH');
    if (on) await box.check();
    else await box.uncheck();
    expect((await saved).status()).toBe(200);
  }
  await page.getByTestId('settings-close').click();
}

test('a feature’s commands, view, item in ＋ and layout', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `hooks-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Hooks ${id}\n---\n\nThe tide came in.\n` }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await marksOn(page, true);
  await expect(page.locator('.editor-scroll[data-features~="marks"]')).toBeVisible();

  // A command done in the document, by its keys (the core binds them in the editor).
  await page.getByTestId('editor').locator('p', { hasText: 'tide' }).selectText();
  await page.keyboard.press(`${MOD}+Alt+KeyY`);
  await expect(page.getByTestId('editor').locator('.marks-mark')).toHaveText('The tide came in.');

  // On the sheet, under the feature's heading: the command's keys and the panel's.
  await page.keyboard.press(`${MOD}+Slash`);
  const sheet = page.getByTestId('help:Marks (example)');
  await expect(sheet).toContainText('Mark the selected text');
  await expect(sheet).toContainText('Show the marks in this document');
  await page.keyboard.press('Escape');

  // A menu item that names a command: its label and keys are the command's.
  await page.getByTestId('document-menu-button').click();
  await expect(page.getByTestId('menu-example-marks')).toContainText('Marks');
  await page.getByTestId('menu-example-marks').click();
  await expect(page.getByTestId('feature-panel-marks-surface:marks')).toBeVisible();

  // A navigation view, in the sidebar beside the file tree; its item in ＋, a command done anywhere.
  await showView(page, 'marks:marked');
  await expect(page.getByTestId(`example-view:${path}`)).toHaveText(`Hooks ${id}`);
  // ＋ makes a document at once (0097); its menu, with what views add, is at the view's name (0568; ▾ beside ＋ before,
  // 0156), after the views, as ＋ right-clicked below.
  await expect(page.getByTestId('sidebar-views')).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('sidebar-views').click();
  await expect(page.getByTestId('sidebar-views')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('context-menu').getByTestId('sidebar-view:marks:marked')).toContainText('✓');
  await page.getByTestId('context:example-hello').click();
  await expect(page.getByTestId('notice')).toContainText('Hello from Marks (example).');

  // Its navigation surface, chosen for this device (0417 §7: the navigation region a slot, in Settings › Components' Device tab):
  // not the workspace's navigation, so the core's menu at the upper left; kept on the device, after a reload too.
  const chooseNavigation = async (which: { label: string } | { index: number }) => {
    // Settings: at the foot of the sidebar's header menu (0429), else (the bar in its place) the core's menu at the upper left.
    if (await page.getByTestId('workspace-switcher').isVisible()) await openYourSettings(page);
    else {
      await page.getByTestId('fallback-menu').click();
      await page.getByTestId('fallback-settings').click();
    }
    await page.getByTestId('settings-tab-components').click();
    await componentsTab(page, 'device');
    await page.getByTestId('components-device').getByTestId('slot-navigation').selectOption(which);
    await page.getByTestId('settings-close').click();
  };
  await chooseNavigation({ label: 'Bar (example)' });
  await expect(page.getByTestId('example-layout')).toBeVisible();
  await expect(page.getByTestId('fallback-menu')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('example-layout')).toBeVisible();
  await page.getByTestId('example-layout-view:marks:marked').click();
  await expect(page.getByTestId(`example-view:${path}`)).toBeVisible();
  // Kuraa's own again: the first offered.
  await chooseNavigation({ index: 0 });
  await expect(page.getByTestId('example-layout')).toHaveCount(0);
  await expect(page.getByTestId('fallback-menu')).toHaveCount(0);

  await marksOn(page, false);
});

test('a note said again is shown again; one that is not about the open document stays when another is opened (0136)', async ({ page }) => {
  const id = Date.now().toString(36);
  const [one, two] = [`said-one-${id}.md`, `said-two-${id}.md`];
  for (const p of [one, two]) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: 'The tide went out.\n' }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${one}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await marksOn(page, true);
  try {
    const hello = async () => {
      await page.getByTestId('new-menu').click({ button: 'right' });
      await page.getByTestId('context:example-hello').click();
    };
    const notice = page.getByTestId('notice');
    await hello();
    await expect(notice).toContainText('Hello from Marks (example).');
    await notice.locator('.notice-dismiss').click();
    await expect(notice).toHaveCount(0);
    // The same words, said again.
    await hello();
    await expect(notice).toContainText('Hello from Marks (example).');
    // Another document opened: it was not about the one left.
    await page.getByTestId(`file:${two}`).click();
    await expect(page.getByTestId('editor')).toContainText('The tide went out.');
    await expect(page.getByTestId('status')).toContainText('Connected');
    await expect(notice).toContainText('Hello from Marks (example).');

    // A version of this document saved is about it: gone with it.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('document-menu').getByRole('menuitem', { name: 'Save version…' }).click();
    await page.getByTestId('ask').locator('input').fill(`Said ${id}`);
    await page.getByTestId('ask').getByRole('button', { name: 'Save version' }).click();
    await expect(notice).toContainText(`Saved version “Said ${id}”.`);
    await page.getByTestId(`file:${one}`).click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await expect(notice).toHaveCount(0);
  } finally {
    await marksOn(page, false);
  }
});

test('a feature turned on while someone is writing leaves them where they were (0136)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `where-${id}.md`;
  const filler = Array.from({ length: 60 }, (_, i) => `Line ${i} of the notes.`).join('\n\n');
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Where ${id}\n---\n\n${filler}\n\nSecond line here.\n` }) })).status).toBe(201);
  // Turned on or off from elsewhere. The page asks which features are on when it hears the files changed:
  // someone else, in a page of their own, makes a document.
  const bo = await page.context().newPage();
  await bo.goto(`/?token=${E2E.token}&name=Bo`);
  await expect(bo.getByRole('button', { name: 'New document', exact: true })).toBeVisible();
  const turn = async (on: boolean) => {
    const res = await api('/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Bo', email: 'bo@example.org', color: '#123456' } }) });
    await bo.getByRole('button', { name: 'New document', exact: true }).click();
    await expect(bo.getByTestId('editor')).toBeFocused();
    await bo.getByTestId('editor').locator('h1.editor-title').click();
    await bo.keyboard.type(`Elsewhere ${id}`);
    return res;
  };
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  const last = editor.locator('p', { hasText: 'Second' });
  await last.click();
  await page.waitForTimeout(100);
  await page.keyboard.press(KEYS.lineStart);
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.type(' typed');
  await expect(last).toHaveText('Second typed line here.');
  const scrolled = await page.locator('.editor-scroll').evaluate((el) => el.scrollTop);
  expect(scrolled).toBeGreaterThan(100);
  try {
    // Turned on by someone else in the workspace: the document is opened again with it, under the person writing.
    expect((await turn(true)).status).toBe(200);
    await expect(page.locator('.editor-scroll[data-features~="marks"]')).toBeVisible({ timeout: 15_000 });
    await expect(editor).toBeFocused();
    expect(await page.locator('.editor-scroll').evaluate((el) => el.scrollTop)).toBe(scrolled);
    await page.keyboard.type(' again');
    await expect(last).toHaveText('Second typed again line here.');

    // In the title too: the caret where it was in it.
    const title = editor.locator('h1.editor-title');
    await title.click();
    await page.keyboard.press(KEYS.lineStart);
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    expect((await turn(false)).status).toBe(200);
    await expect(page.locator('.editor-scroll[data-features~="marks"]')).toHaveCount(0, { timeout: 15_000 });
    await expect(title).toBeFocused();
    await page.keyboard.type('abouts');
    await expect(title).toHaveText(`Whereabouts ${id}`);
  } finally {
    await turn(false);
    // Bo leaves the last document made, so it is named after its title: no untitled file left for other tests to count.
    // Left once the sidebar has its title (it is named from the title the sidebar last saw).
    await expect(bo.locator('[role="treeitem"][aria-current="page"]')).toHaveAttribute('data-path', /^untitled-/);
    await expect(bo.locator('[role="treeitem"][aria-current="page"]')).toContainText(`Elsewhere ${id}`);
    await bo.getByTestId(`file:${path}`).click();
    await expect(bo.locator('[role="treeitem"][data-path^="untitled-"]', { hasText: `Elsewhere ${id}` })).toHaveCount(0);
  }
});

test('what is typed while the document is opened again goes into it, in the text and in the title (0307)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `runs/held-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Held ${id}\n---\n\nFirst words.\n` }) })).status).toBe(201);
  // Turned on or off from elsewhere; the page asks which features are on when it hears the files changed.
  let n = 0;
  const turn = async (on: boolean) => {
    const res = await api('/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Bo', email: 'bo@example.org', color: '#123456' } }) });
    expect(res.status).toBe(200);
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `runs/held-${id}-${++n}.md`, content: '# Elsewhere\n' }) })).status).toBe(201);
  };
  // The room asked for again as the document opens again: held back a moment, so the keys come while there is no editor.
  let holding = false;
  let asked = () => {};
  await page.route(/\/api\/rooms\?/, async (route) => {
    if (holding) {
      asked();
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    await route.fallback();
  });
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  const first = editor.locator('p', { hasText: 'First words.' });
  const typedWhileOpening = async (on: boolean, ...keys: string[]) => {
    holding = true;
    const reopening = new Promise<void>((resolve) => (asked = resolve));
    await turn(on);
    await reopening;
    // Text typed, or a key pressed (Backspace).
    for (const k of keys) await (k === 'Backspace' ? page.keyboard.press(k) : page.keyboard.type(k));
    holding = false;
    await expect(page.locator('.editor-scroll[data-features~="marks"]')).toHaveCount(on ? 1 : 0, { timeout: 15_000 });
  };
  try {
    // In the text.
    await first.click();
    await page.keyboard.press(KEYS.lineEnd);
    // A Backspace inside a line, among the keys: done too, not lost while the letters around it are typed.
    await typedWhileOpening(true, ' Mora', 'Backspace', 'e.');
    await expect(first).toHaveText('First words. More.');
    // In the title.
    const title = editor.locator('h1.editor-title');
    await title.click();
    await page.keyboard.press(KEYS.lineEnd);
    await typedWhileOpening(false, ' again');
    await expect(title).toHaveText(`Held ${id} again`);
    await expect(title).toBeFocused();
    await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 15_000 }).toContain(`title: Held ${id} again`);
  } finally {
    await api('/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: false, by: { name: 'Bo', email: 'bo@example.org', color: '#123456' } }) });
  }
});

// Running code is a component (0092): the code session's lines in the document's menu, and its
// Packages dialog, opened from Settings › Workspace over the Settings window, which stays beneath it.
test('Running code: the session in the document’s menu, and Packages over Settings', async ({ page }) => {
  const path = `runs/code-${Date.now().toString(36)}.Rmd`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# Code\n\n```{r}\n1 + 1\n```\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  // A chunk's run controls are the component's too (0322): its Run beside Copy, not to press where code cannot run here.
  await expect(page.locator('.editor-code-node .code-chunk-actions .code-chunk-button.code-chunk-run')).toHaveText('▶ Run');

  await page.getByTestId('document-menu-button').click();
  await expect(page.getByTestId('r-state')).toContainText('R ');
  await expect(page.getByTestId('menu-run-all')).toBeVisible();
  await expect(page.getByTestId('menu-packages')).toHaveText('Packages…');
  await page.keyboard.press('Escape');

  await openComponents(page);
  // On Running code's page (0585): its settings for the workspace.
  await page.getByTestId('open-component-code').click();
  await page.getByTestId('settings-packages').click();
  const dialog = page.getByTestId('packages');
  // Its title (a section below it is headed too once the workspace has packages).
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('R packages');
  await expect(page.getByTestId('settings-window')).toBeVisible();
  // Escape closes the dialog, not the window beneath it.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('settings-window')).toBeVisible();
  await page.getByTestId('settings-close').click();
});
