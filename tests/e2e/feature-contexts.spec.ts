// A feature's panel stays drawn while how features stand changes (another
// feature turned on for the workspace, a feature's settings saved): it is told,
// not taken down and drawn again, so what was typed in it is kept.
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';
import { openComponents } from './settings.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function marksOn(page: import('@playwright/test').Page, on: boolean) {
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

test('the search keeps what was typed, and what it found, when another feature is turned on', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `stable-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `# Stable\n\nKelp ${id}.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');

  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  const results = page.getByTestId('search-panel');
  await expect(input).toBeFocused();
  await input.fill(`kelp ${id}`);
  await expect(results.getByTestId(`search-file:${path}`)).toBeVisible();
  // Marked, so a field or results drawn again are told apart from the same ones (0156: the sidebar's field, the results in the files' place).
  await input.evaluate((el) => el.setAttribute('data-drawn', 'first'));
  await results.evaluate((el) => el.setAttribute('data-drawn', 'first'));

  await marksOn(page, true);
  await expect(page.locator('.editor-scroll[data-features~="marks"]')).toBeVisible();
  await expect(input).toHaveValue(`kelp ${id}`);
  await expect(input).toHaveAttribute('data-drawn', 'first');
  await expect(results).toHaveAttribute('data-drawn', 'first');

  await marksOn(page, false);
  await expect(input).toHaveAttribute('data-drawn', 'first');
  await expect(results).toHaveAttribute('data-drawn', 'first');
});
