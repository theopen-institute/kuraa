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

test('an observation with no date shows none, and takes one from another field, alone or with the rest (0602)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-dates-${run}`;
  const gate = `${folder}/Observations/gate.md`;
  const tea = `${folder}/Observations/tea.md`;
  for (const [p, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [gate, '---\ntitle: At the gate\nkhaani-type: observation\ncreated-time: 2025-12-13\nlast-edited-time: 2026-01-02\n---\n\nThe stalls go up.\n'],
    [tea, '---\ntitle: Tea at the stall\nkhaani-type: observation\ncreated-time: 2025-12-14\n---\n\nSweet.\n'],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const text = async (p: string) => (await api(`/api/files?path=${encodeURIComponent(p)}`)).text();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page);
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();

  // A next step on the Field page (0606), from the field most have, a creation's before an edit's.
  await page.getByTestId('khaani-show-line:field').click();
  await expect(page.getByTestId('khaani-step:dates:created-time')).toBeVisible();
  await page.getByTestId('khaani-show-kind:observation').click();
  await expect(page.getByTestId('khaani-dates')).toContainText('2 observations have no date.');
  await expect(page.getByTestId('khaani-dates-field')).toHaveValue('created-time');

  // One opened: its date empty (not today's, faint), offered from its fields.
  await page.getByTestId('khaani-kind-table').getByRole('button', { name: 'At the gate' }).click();
  const date = page.getByTestId('shape-field-khaani-date');
  await expect(date.locator('input[type="date"]')).toHaveValue('');
  await expect(date.locator('.field-input-date-placeholder')).toHaveText('—');
  await page.getByTestId('shape-take-date-khaani-date').click();
  await page.getByTestId('shape-date-from-created-time').click();
  await expect(date.locator('input[type="date"]')).toHaveValue('2025-12-13');
  await expect.poll(() => text(gate), { timeout: 10_000 }).toContain('khaani-date: 2025-12-13');

  // The rest, from the Observations page, in one.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:field').click();
  await page.getByTestId('khaani-show-kind:observation').click();
  await expect(page.getByTestId('khaani-dates')).toContainText('1 observation has no date.');
  await page.getByTestId('khaani-dates-go').click();
  await expect.poll(() => text(tea), { timeout: 10_000 }).toContain('khaani-date: 2025-12-14');
  await expect(page.getByTestId('khaani-dates')).toHaveCount(0);
  expect(await text(gate)).toContain('khaani-date: 2025-12-13');

  await openComponents(page);
  await settingsSave(page, 'feature-khaani', false, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  for (const p of [gate, tea, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});
