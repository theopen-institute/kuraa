// Past versions of files shown as they are (1160): a PDF's and a Word file's in History, from the ⋯ menu; one shown in
// the file's place, read only; back to the file as it is; and one restored, the version it took the place of kept.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { tinyPdf } from './pdfs.js';
import { tinyDocx } from '../../../components/format-office/test/files.js';

/** A file written and committed twice, as another program would. */
function twice(path: string, first: Uint8Array, second: Uint8Array) {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: E2E.dir });
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  for (const [bytes, said] of [[first, 'first'], [second, 'second']] as const) {
    writeFileSync(join(E2E.dir, path), bytes);
    git('add', '--', path);
    git('commit', '-q', '-m', `The ${said} ${path}`, '--', path);
  }
}

async function open(page: Page, path: string) {
  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-history').click();
  await expect(page.getByTestId('history').getByText(`The first ${path}`)).toBeVisible();
}

test('a PDF’s past version is shown in its place, and restored', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = `sources/versions-${Date.now().toString(36)}.pdf`;
  const first = tinyPdf('Spring tides');
  twice(path, first, tinyPdf('Neap tides'));
  await open(page, path);
  const text = page.getByTestId('pdf-view').locator('.textLayer').first();
  await expect(text).toContainText('Neap tides');

  const history = page.getByTestId('history');
  await history.getByText(`The first ${path}`).click();
  const bar = page.getByTestId('shown-version');
  await expect(bar.getByTestId('past-date')).toBeVisible();
  await expect(text).toContainText('Spring tides');
  // History stays, and back is the file as it is.
  await expect(history).toBeVisible();
  await bar.getByTestId('version-back').click();
  await expect(bar).toHaveCount(0);
  await expect(text).toContainText('Neap tides');

  await history.getByText(`The first ${path}`).click();
  await bar.getByTestId('restore-version').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Restore' }).click();
  await expect(bar).toHaveCount(0);
  await expect(text).toContainText('Spring tides');
  expect(Buffer.from(first).equals(readFileSync(join(E2E.dir, path)))).toBe(true);
  // The one it took the place of is in the history still, the restoring over it.
  await expect(history.getByText('Restore an earlier version of')).toBeVisible();
  await expect(history.getByText(`The second ${path}`)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a Word file’s past version is opened by LibreOffice to read, and restored', async ({ page }) => {
  const r = await page.request.get(`${E2E.url}/api/formats/office/status`, { headers: { authorization: `Bearer ${E2E.token}` } });
  test.skip(!((await r.json()) as { here: boolean }).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = `office/versions-${Date.now().toString(36)}.docx`;
  const first = tinyDocx('Spring tides');
  twice(path, first, tinyDocx('Neap tides'));
  await open(page, path);
  const doc = page.getByTestId('shown-file');
  const tile = doc.locator('img.format-office-tile[src^="blob:"]').first();
  await expect(tile).toBeVisible({ timeout: 60_000 });

  await page.getByTestId('history').getByText(`The first ${path}`).click();
  await expect(doc.getByTestId('office-status')).toHaveText('A past version', { timeout: 60_000 });
  await expect(tile).toBeVisible({ timeout: 60_000 });
  // Only read: what is typed in it goes nowhere.
  await expect(doc.getByTestId('office-bold')).toBeDisabled();
  await page.getByTestId('restore-version').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByTestId('shown-version')).toHaveCount(0);
  await expect.poll(() => first.equals(readFileSync(join(E2E.dir, path)))).toBe(true);
  // The file as it is now, to be edited again.
  await expect(doc.getByTestId('office-status')).toHaveText('Saved', { timeout: 60_000 });
  await expect(tile).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});
