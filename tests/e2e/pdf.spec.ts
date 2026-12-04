// PDFs in the workspace (0198): listed with their icon, opened from the file
// list in the main area, drawn by pdf.js with their text there to select; never
// edited, so no editor, no ⋯ menu, and the file on disk untouched. With only a
// PDF open, the page still hears of changes (0204, the change feed): a file made
// afterwards is listed, and the PDF rewritten on disk is drawn again.
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf, tinyPdf } from './pdfs.js';

test('a PDF of the workspace opens from the file list and is shown, not edited', async ({ page }) => {
  const path = `sources/smith-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), tinyPdf('Tidal flats in winter'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  // Its own icon (strokes), not the dot of a file the app does not open; and nothing says it cannot be opened.
  await expect(row.locator('svg.file-icon path')).toHaveCount(4);
  await expect(row).not.toHaveAttribute('title', /does not open/);

  await row.click();
  const shown = page.getByTestId('shown-file');
  const pdf = shown.getByTestId('pdf-view');
  await expect(pdf.getByTestId('pdf-pages')).toHaveText('1 page');
  await expect(pdf.locator('.pdf-title')).toHaveText(path.slice(path.lastIndexOf('/') + 1));
  await expect(pdf.getByTestId('pdf-page:1').locator('canvas')).toBeVisible();
  await expect(pdf.getByTestId('pdf-page:1').locator('.textLayer')).toContainText('Tidal flats in winter');
  // Shown, not edited: no editor, no document menu, no word of a kind of file it does not know.
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toHaveCount(0);
  await expect(page.getByText('Kuraa cannot open')).toHaveCount(0);

  // A document made beside it on disk, with only the PDF open (no room to hear of it through): listed.
  const note = `sources/note-${Date.now().toString(36)}.txt`;
  writeFileSync(join(E2E.dir, note), 'A note\n');
  await expect(page.getByTestId(`file:${note}`)).toBeVisible({ timeout: 15_000 });
  // The PDF written again outside the app: drawn again, with what it says now.
  const bytes = tinyPdf('Salt marsh in spring');
  writeFileSync(join(E2E.dir, path), bytes);
  await expect(page.getByTestId('shown-file').getByTestId('pdf-page:1').locator('.textLayer')).toContainText('Salt marsh in spring', { timeout: 15_000 });

  // A document opened in its place, then the PDF again: drawn again.
  await page.getByTestId(`file:${note}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('shown-file')).toHaveCount(0);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('shown-file').getByTestId('pdf-pages')).toHaveText('1 page');

  expect(Buffer.from(readFileSync(join(E2E.dir, path))).equals(Buffer.from(bytes))).toBe(true);
  expect(errors).toEqual([]);
});

test('a long PDF lets go of the pictures of pages far out of view, and draws them again as they come back (0330)', async ({ page }) => {
  const path = `sources/long-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf(Array.from({ length: 40 }, (_, i) => [`Page ${i + 1} of the long one`])));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);
  await page.getByTestId(`file:${path}`).click({ timeout: 15_000 });
  const pdf = page.getByTestId('shown-file').getByTestId('pdf-view');
  await expect(pdf.getByTestId('pdf-pages')).toHaveText('40 pages');
  const first = pdf.getByTestId('pdf-page:1');
  const width = (n: number) => pdf.getByTestId(`pdf-page:${n}`).locator('canvas').evaluate((c: HTMLCanvasElement) => c.width).catch(() => -1);
  await expect.poll(() => width(1)).toBeGreaterThan(0);

  // Scrolled to the end: the last page drawn, the first page's picture let go, its text still there.
  const box = pdf.locator('.pdf-pages');
  await box.evaluate((b) => (b.scrollTop = b.scrollHeight));
  await expect.poll(() => width(40)).toBeGreaterThan(0);
  await expect.poll(() => width(1)).toBe(0);
  await expect(first.locator('.textLayer')).toContainText('Page 1 of the long one');
  // At most a few screens of pictures kept, whatever was scrolled past.
  const kept = await pdf.locator('.pdf-page canvas').evaluateAll((cs) => cs.filter((c) => (c as HTMLCanvasElement).width > 0).length);
  expect(kept).toBeLessThan(40);

  // Back to the start: drawn again.
  await box.evaluate((b) => (b.scrollTop = 0));
  await expect.poll(() => width(1)).toBeGreaterThan(0);
  await expect.poll(() => width(40)).toBe(0);
  expect(errors).toEqual([]);
});
