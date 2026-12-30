// Going to a file by a few letters of its title, name or path (⌘P, 0157): the best first, ↑ and ↓ to choose,
// Enter or a click to open, Escape to close.
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

test('quick open finds a file by letters of its title or path, and opens it', async ({ page }) => {
  const id = Date.now().toString(36);
  const doc = `runs/quick-${id}/survey.md`;
  const other = `runs/quick-${id}/model.R`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: `---\ntitle: Seagrass census ${id}\n---\n\nCounted in June.\n` }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: other, content: '# model\n' }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Opener&email=o%40example.org`);
  await expect(page.getByTestId(`file:${doc}`)).toBeVisible();
  await page.keyboard.press(`${MOD}+P`);
  const dialog = page.getByTestId('quick-open');
  await expect(dialog.getByTestId('quick-open-input')).toBeFocused();

  // Letters of the title, in order: the document by its title, the letters marked.
  await page.keyboard.type(`sgcens ${id}`);
  const item = dialog.getByTestId(`quick-open-item:${doc}`);
  await expect(item).toContainText(`Seagrass census ${id}`);
  await expect(item).toHaveAttribute('aria-selected', 'true');
  await expect(item.locator('mark').first()).toHaveText('S');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('editor')).toContainText('Counted in June.');

  // By its folder and name; ↓ and ↑ go through the list; a click opens.
  await page.keyboard.press(`${MOD}+P`);
  await dialog.getByTestId('quick-open-input').fill(`quick${id}`);
  const items = dialog.locator('[data-testid^="quick-open-item:"]');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(0)).toHaveAttribute('aria-selected', 'true');
  await dialog.getByTestId('quick-open-input').fill(`quick${id} model`);
  await expect(dialog.locator('[data-testid^="quick-open-item:"]').first()).toHaveAttribute('data-testid', `quick-open-item:${other}`);
  await dialog.getByTestId(`quick-open-item:${other}`).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('# model');

  // Nothing typed: the files opened lately first, the one shown left out (0955), so Enter goes back to the one before.
  await page.keyboard.press(`${MOD}+P`);
  const first = dialog.locator('[data-testid^="quick-open-item:"]').first();
  await expect(first).toHaveAttribute('data-testid', `quick-open-item:${doc}`);
  await expect(first).toHaveAttribute('data-recent', '');
  // The list stops at 50 files, so the one shown may not be in it at all: only that it is not among the recent ones.
  await expect(dialog.locator(`[data-testid="quick-open-item:${other}"][data-recent]`)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('editor')).toContainText('Counted in June.');

  // Nothing matching says so; Escape closes it.
  await page.keyboard.press(`${MOD}+P`);
  await dialog.getByTestId('quick-open-input').fill('zzqqxx');
  await expect(dialog.getByTestId('quick-open-empty')).toHaveText('No file matches “zzqqxx”.');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('after >, or by ⇧⌘P: the commands there are now, by name, with their keys; Enter does one (0192)', async ({ page }) => {
  const id = Date.now().toString(36);
  const doc = `runs/commands-${id}/one.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: `---\ntitle: One ${id}\n---\n\nThe first.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Opener&email=o%40example.org`);
  await page.getByTestId(`file:${doc}`).click();
  await expect(page.getByTestId('editor')).toContainText('The first.');

  // ⇧⌘P: `>` typed, the commands listed; what is typed after it is a command's name.
  await page.keyboard.press(`${MOD}+Shift+P`);
  const dialog = page.getByTestId('quick-open');
  await expect(dialog.getByTestId('quick-open-input')).toHaveValue('> ');
  await expect(dialog.getByTestId('quick-open-command:history:save-version')).toBeVisible();
  await page.keyboard.type('split right');
  const beside = dialog.getByTestId('quick-open-command:core:beside');
  await expect(beside).toHaveAttribute('aria-selected', 'true');
  await expect(beside).toContainText(/⌘'|Ctrl\+'/);
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('pane')).toHaveCount(2);

  // ⌘P, then `>`: the same; a component's command among them (the Outline's panel).
  await page.keyboard.press(`${MOD}+P`);
  await page.keyboard.type('>outline');
  await expect(dialog.locator('[data-testid^="quick-open-command:"]').first()).toContainText('Outline');
  await page.keyboard.press('Escape');
});

test('after #: the headings of the open document, by their words; Enter goes to one (1112)', async ({ page }) => {
  const doc = `runs/headings-${Date.now().toString(36)}.md`;
  const filler = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1} of it.`).join('\n\n');
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: `# Site\n\n${filler}\n\n## Season\n\nWinter.\n\n${filler}\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Opener&email=o%40example.org`);
  await page.getByTestId(`file:${doc}`).click();
  const heading = page.getByTestId('editor').getByRole('heading', { name: 'Season' });
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toContainText('Winter.');
  await expect(heading).not.toBeInViewport();
  await page.keyboard.press(`${MOD}+P`);
  const dialog = page.getByTestId('quick-open');
  await dialog.getByTestId('quick-open-input').fill('#');
  await expect(dialog.locator('[data-testid^="quick-open-heading:"]')).toHaveCount(2);
  await dialog.getByTestId('quick-open-input').fill('#sea');
  await expect(dialog.getByTestId('quick-open-heading:Season')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(heading).toBeInViewport();
  // The cursor is at the heading's end: what is typed goes there.
  await page.keyboard.type('s');
  await expect(page.getByTestId('editor').getByRole('heading', { name: 'Seasons' })).toBeVisible();
});
