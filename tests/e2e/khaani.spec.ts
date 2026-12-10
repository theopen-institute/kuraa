// Kuraa Khaani's dashboard (0570), in the app: a new observation from its Quick start, its title typed and Enter, opened
// with the cursor in its text, as a new document is (0303), to be written at once.
import { expect, test, type Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
import { openComponents } from './settings.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function settingsSave(page: Page, testid: string, on: boolean, url: string) {
  const saved = page.waitForResponse((r) => r.url().endsWith(url) && r.request().method() === 'PATCH');
  const box = page.getByTestId(testid);
  if (on) await box.check();
  else await box.uncheck();
  expect((await saved).status()).toBe(200);
}

test('a new observation from the Quick start opens with the cursor in its text (0570)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-${run}`;
  // A document in it too, as a folder with only its project file in it is not listed.
  for (const [p, content] of [[`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'], [`${folder}/aims.md`, '# Aims\n']]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page);
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();

  const quick = page.getByTestId('khaani-quick-observation');
  await quick.fill(`At the market ${run}`);
  await quick.press('Enter');
  const editor = page.getByTestId('editor');
  await expect(editor.locator('.editor-title')).toHaveText(`At the market ${run}`);
  // The caret in the text below the title, not left in the Quick start or put in the title: what is typed is its text.
  await expect(editor).toBeFocused();
  await page.keyboard.type('Stalls of fish.');
  await expect(editor).toContainText('Stalls of fish.');
  await expect(editor.locator('.editor-title')).toHaveText(`At the market ${run}`);

  await openComponents(page);
  await settingsSave(page, 'feature-khaani', false, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  const made = readdirSync(join(E2E.dir, folder), { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.md'));
  for (const p of [...made.map((m) => `${folder}/${m}`), `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});
