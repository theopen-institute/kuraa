// Office documents (0200): listed with their icon, opened from the file list in the main area by LibreOffice in the
// host. Where LibreOffice is not on this computer, the document offers to download it; where it is (a download
// made, or KURAA_LIBREOFFICE naming a build), its pages are drawn, typed in, and saved back to the same file, in
// Word's format, committed.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { tinyDocx } from './docx.js';

const status = async (page: Page) => {
  const r = await page.request.get(`${E2E.url}/api/formats/office/status`, { headers: { authorization: `Bearer ${E2E.token}` } });
  return (await r.json()) as { here: boolean; downloadBytes: number };
};

async function openDocx(page: Page, text: string) {
  const path = `office/report-${Date.now().toString(36)}.docx`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), tinyDocx(text));
  // A document beside it, so that the file list knows of the new file (0198: with none open, it is not told).
  const note = `office/note-${Date.now().toString(36)}.txt`;
  writeFileSync(join(E2E.dir, note), 'A note\n');
  await page.goto(`/?token=${E2E.token}&name=Writer&email=writer%40example.org`);
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row.locator('svg.file-icon path')).toHaveCount(5);
  await expect(row).not.toHaveAttribute('title', /does not open/);
  await row.click();
  return path;
}

test('an office document offers to download LibreOffice where it is not on this computer', async ({ page }) => {
  test.skip((await status(page)).here, 'LibreOffice is on this computer');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = await openDocx(page, 'The harbour at low tide');
  const doc = page.getByTestId('shown-file').getByTestId('office-document');
  await expect(doc.getByTestId('office-download')).toBeVisible();
  await expect(doc.getByTestId('office-download')).toHaveText(/Download LibreOffice \(about \d+ MB\)/);
  // Shown, not opened as text: no editor, no document menu.
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toHaveCount(0);
  expect(readFileSync(join(E2E.dir, path)).equals(tinyDocx('The harbour at low tide'))).toBe(true);
  expect(errors).toEqual([]);
});

test('an office document is drawn by LibreOffice, typed in, and saved back as Word, committed', async ({ page }) => {
  test.skip(!(await status(page)).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = await openDocx(page, 'The harbour at low tide');
  const doc = page.getByTestId('shown-file').getByTestId('office-document');
  // Its pages, in tiles painted by LibreOffice.
  await expect(doc.locator('img.office-tile[src^="blob:"]').first()).toBeVisible({ timeout: 60_000 });
  await expect(doc.getByTestId('office-status')).toHaveText('Saved');

  // Typed at the start, then saved at once.
  await doc.locator('.office-sizer').click({ position: { x: 120, y: 100 } });
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home');
  await page.keyboard.type('Field notes: ');
  await expect(doc.getByTestId('office-status')).toHaveText('Edited', { timeout: 15_000 });
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect(doc.getByTestId('office-status')).toHaveText('Saved', { timeout: 30_000 });

  // The same file, still Word's (a zip), with what was typed; committed.
  const bytes = readFileSync(join(E2E.dir, path));
  expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
  expect(bytes.equals(tinyDocx('The harbour at low tide'))).toBe(false);
  const log = execFileSync('git', ['log', '-1', '--format=%s', '--', path], { cwd: E2E.dir, encoding: 'utf8' }).trim();
  expect(log).toBe(`Edit ${path.slice(path.lastIndexOf('/') + 1)}`);
  expect(errors).toEqual([]);
});
