// The widths the app behaves otherwise at (1000 S8, core/client/src/widths.ts): at 650px everything is a phone's
// (navigation a drawer, Settings a list and then a section), at 800px nothing is, though one pane is seen at a time;
// no mix of the two between them.
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function open(page: import('@playwright/test').Page, width: number): Promise<string> {
  const path = `widths-${width}-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'Some words.\n' }) })).status).toBe(201);
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await expect(page.getByTestId('sidebar')).toBeAttached();
  return path;
}

test('at 650px, a phone\'s width: the sidebar a drawer, and Settings a list, the whole window, then a section in its place', async ({ page }) => {
  const path = await open(page, 650);
  await expect(page.getByTestId(`file:${path}`)).toBeHidden();
  await page.getByTestId('show-navigation').click();
  await expect(page.getByTestId('nav-scrim')).toBeVisible();
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();

  await page.getByTestId('sidebar-settings').click();
  const settings = page.getByTestId('settings-window');
  await expect(page.getByTestId('settings-tab-you')).toBeVisible();
  await expect(page.getByTestId('settings-title')).toBeHidden();
  expect(await settings.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(650);
  await page.getByTestId('settings-tab-you').click();
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await expect(page.getByTestId('settings-tab-you')).toBeHidden();
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('settings-tab-you')).toBeVisible();
});

test('at 800px: the sidebar a column, one pane seen, and Settings its list beside the section', async ({ page }) => {
  const path = await open(page, 800);
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('nav-scrim')).toHaveCount(0);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.locator('.ProseMirror').first()).toContainText('Some words.');
  await expect(page.locator('.pane-group').filter({ visible: true })).toHaveCount(1);

  await page.getByTestId('sidebar-settings').click();
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await expect(page.getByTestId('settings-tab-you')).toBeVisible();
  await expect(page.getByTestId('settings-back')).toBeHidden();
});

test('at a phone\'s width: the sidebar opened before the blank page of an empty tab has come stays open as it comes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?token=${E2E.token}&name=Navigator&email=n%40example.org`);
  await expect(page.locator('.ProseMirror').first()).toBeVisible();
  // The blank page waits for the host to say whether the workspace is shared, and whether you may make a file: until the
  // drawer is open.
  let answer = () => undefined as void;
  const pressed = new Promise<void>((done) => (answer = done));
  for (const asked of ['**/api/peers', '**/api/access/make*']) {
    await page.route(asked, async (route) => {
      await pressed;
      await route.continue();
    });
  }
  await page.reload();
  await page.getByTestId('show-navigation').click();
  await expect(page.getByTestId('nav-scrim')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toHaveCount(0);
  answer();
  await expect(page.locator('.ProseMirror').first()).toBeAttached();
  await expect(page.getByTestId('nav-scrim')).toBeVisible();
  await expect(page.getByTestId('sidebar')).toBeVisible();
});
