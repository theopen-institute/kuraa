// Office documents (0219): listed with their icon, opened from the file list in the main area by LibreOffice in the
// host. Where LibreOffice is not on this computer, the document offers to download it; where it is (a download
// made, or KURAA_LIBREOFFICE naming a build), its pages are drawn, typed in, and saved back to the same file, in
// its own format, committed: a Word document, an Excel workbook (its sheets, headers and cells), an OpenDocument
// presentation (its slides, drawn small beside the one shown).
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { tinyDocx, tinyOdp, tinyXlsx } from '../../../components/format-office/test/files.js';

const status = async (page: Page) => {
  const r = await page.request.get(`${E2E.url}/api/formats/office/status`, { headers: { authorization: `Bearer ${E2E.token}` } });
  return (await r.json()) as { here: boolean; downloadBytes: number };
};

async function openDocx(page: Page, text: string) {
  return openFile(page, `office/report-${Date.now().toString(36)}.docx`, tinyDocx(text), 5);
}

/** A file written into the workspace and opened from the file list; `strokes`: its icon's. */
async function openFile(page: Page, path: string, bytes: Buffer, strokes: number) {
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), bytes);
  // A document beside it, so that the file list knows of the new file (0198: with none open, it is not told).
  const note = `office/note-${Date.now().toString(36)}.txt`;
  writeFileSync(join(E2E.dir, note), 'A note\n');
  await page.goto(`/?token=${E2E.token}&name=Writer&email=writer%40example.org`);
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row.locator('svg.file-icon path')).toHaveCount(strokes);
  await expect(row).not.toHaveAttribute('title', /does not open/);
  await row.click();
  return path;
}

test('an office document offers to download LibreOffice where it is not on this computer', async ({ page }) => {
  test.skip((await status(page)).here, 'LibreOffice is on this computer');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = await openDocx(page, 'The harbour at low tide');
  const doc = page.getByTestId('shown-file');
  await expect(doc.getByTestId('office-download')).toBeVisible();
  await expect(doc.getByTestId('office-download')).toHaveText(/Download LibreOffice \(about \d+ MB\)/);
  // Shown, not opened as text: no editor; its ⋯ menu a file's (0764).
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toBeVisible();
  expect(readFileSync(join(E2E.dir, path)).equals(tinyDocx('The harbour at low tide'))).toBe(true);
  expect(errors).toEqual([]);
});

test('an office document is drawn by LibreOffice, typed in, and saved back as Word, committed', async ({ page }) => {
  test.skip(!(await status(page)).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const path = await openDocx(page, 'The harbour at low tide');
  const doc = page.getByTestId('shown-file');
  // Its pages, in tiles painted by LibreOffice.
  await expect(doc.locator('img.format-office-tile[src^="blob:"]').first()).toBeVisible({ timeout: 60_000 });
  await expect(doc.getByTestId('office-status')).toHaveText('Saved');

  // Typed at the start, then saved at once.
  await doc.locator('.format-office-sizer').click({ position: { x: 120, y: 100 } });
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

const save = (page: Page) => page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
const lastCommit = (path: string) => execFileSync('git', ['log', '-1', '--format=%s', '--', path], { cwd: E2E.dir, encoding: 'utf8' }).trim();

test('a spreadsheet: its headers, sheets and cells; a cell typed in and saved back as Excel, committed', async ({ page }) => {
  test.skip(!(await status(page)).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sheets = [{ name: 'Tides', rows: [['Harbour', 3], ['Pier', 5]] }, { name: 'Notes', rows: [['Low tide']] }];
  const path = await openFile(page, `office/tides-${Date.now().toString(36)}.xlsx`, tinyXlsx(sheets), 5);
  const doc = page.getByTestId('shown-file');
  await expect(doc.locator('img.format-office-tile[src^="blob:"]').first()).toBeVisible({ timeout: 60_000 });

  // Its columns and rows named beside the grid, its sheets as tabs, the cell and what is in it above.
  await expect(doc.locator('.format-office-cols .format-office-head').first()).toHaveText('A');
  await expect(doc.locator('.format-office-rows .format-office-head').first()).toHaveText('1');
  await expect(doc.getByTestId('office-sheets').getByRole('button')).toHaveText(['Tides', 'Notes']);
  await expect(doc.getByTestId('office-cell')).toHaveText('A1');
  await expect(doc.getByTestId('office-formula')).toHaveValue('Harbour');
  await expect(doc.locator('.format-office-cell-cursor')).toHaveCount(1);

  // Down to A3, typed in; then B3 from the bar above.
  await doc.getByTestId('office-input').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(doc.getByTestId('office-cell')).toHaveText('A3');
  await page.keyboard.type('Breakwater');
  await page.keyboard.press('Tab');
  await expect(doc.getByTestId('office-cell')).toHaveText('B3');
  await doc.getByTestId('office-formula').fill('8');
  await doc.getByTestId('office-formula').press('Enter');
  await expect(doc.getByTestId('office-status')).toHaveText('Edited', { timeout: 15_000 });

  // Another sheet shown: what is in its first cell.
  await doc.getByTestId('office-sheet-1').click();
  await expect(doc.getByTestId('office-sheet-1')).toHaveAttribute('aria-current', 'true');
  await expect(doc.getByTestId('office-formula')).toHaveValue('Low tide');

  // Its sheets (1167): one added after the one shown, named in its tab, moved left, and another taken away.
  const tabs = doc.getByTestId('office-sheets').getByRole('button');
  await doc.getByTestId('office-new-sheet').click();
  await expect(tabs).toHaveText(['Tides', 'Notes', 'Sheet3']);
  await expect(doc.getByTestId('office-sheet-2')).toHaveAttribute('aria-current', 'true');
  await doc.getByTestId('office-rename-sheet').click();
  await doc.getByTestId('office-sheet-name').fill('Moorings');
  await doc.getByTestId('office-sheet-name').press('Enter');
  await expect(tabs).toHaveText(['Tides', 'Notes', 'Moorings']);
  await doc.getByTestId('office-sheet-left').click();
  await expect(tabs).toHaveText(['Tides', 'Moorings', 'Notes']);
  await doc.getByTestId('office-sheet-2').click();
  await expect(doc.getByTestId('office-sheet-2')).toHaveAttribute('aria-current', 'true');
  await doc.getByTestId('office-delete-sheet').click();
  await expect(tabs).toHaveText(['Tides', 'Moorings']);

  // Saved at once: still Excel's (a zip), with what was typed, committed.
  await doc.getByTestId('office-input').focus();
  await save(page);
  await expect(doc.getByTestId('office-status')).toHaveText('Saved', { timeout: 30_000 });
  const bytes = readFileSync(join(E2E.dir, path));
  expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
  const sheet = execFileSync('unzip', ['-p', join(E2E.dir, path), 'xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml'], { encoding: 'utf8' });
  expect(sheet).toContain('Breakwater');
  expect(sheet).toMatch(/<v>8<\/v>/);
  const book = execFileSync('unzip', ['-p', join(E2E.dir, path), 'xl/workbook.xml'], { encoding: 'utf8' });
  expect([...book.matchAll(/<sheet [^>]*?name="([^"]*)"/g)].map((m) => m[1])).toEqual(['Tides', 'Moorings']);
  expect(lastCommit(path)).toBe(`Edit ${path.slice(path.lastIndexOf('/') + 1)}`);
  expect(errors).toEqual([]);
});

test('a presentation: its slides drawn small beside the one shown; a slide added and saved back, committed', async ({ page }) => {
  test.skip(!(await status(page)).here, 'LibreOffice is not on this computer (Settings › Components › Tools, or KURAA_LIBREOFFICE)');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const slides = [{ name: 'Harbour', text: 'The harbour at low tide' }, { name: 'Boats', text: 'Boats on the mud' }];
  const path = await openFile(page, `office/talk-${Date.now().toString(36)}.odp`, tinyOdp(slides), 5);
  const doc = page.getByTestId('shown-file');
  await expect(doc.locator('img.format-office-tile[src^="blob:"]').first()).toBeVisible({ timeout: 60_000 });

  // Each slide drawn small; the first the one shown.
  const list = doc.getByTestId('office-slides');
  await expect(list.locator('img[src^="blob:"]')).toHaveCount(2, { timeout: 30_000 });
  await expect(doc.getByTestId('office-slide-0')).toHaveAttribute('aria-current', 'true');
  await expect(doc.getByTestId('office-slide-1')).toHaveAttribute('title', 'Slide 2: Boats');

  // The second shown, then a slide added after it, shown in its turn.
  await doc.getByTestId('office-slide-1').click();
  await expect(doc.getByTestId('office-slide-1')).toHaveAttribute('aria-current', 'true');
  await doc.getByTestId('office-new-slide').click();
  await expect(list.getByRole('button')).toHaveCount(3, { timeout: 15_000 });
  await expect(doc.getByTestId('office-slide-2')).toHaveAttribute('aria-current', 'true');
  await expect(list.locator('img[src^="blob:"]')).toHaveCount(3, { timeout: 30_000 });
  await expect(doc.getByTestId('office-status')).toHaveText('Edited', { timeout: 15_000 });
  // The boats moved before the harbour (1167).
  await doc.getByTestId('office-slide-1').click();
  await expect(doc.getByTestId('office-slide-1')).toHaveAttribute('aria-current', 'true');
  await doc.getByTestId('office-slide-up').click();
  await expect(doc.getByTestId('office-slide-0')).toHaveAttribute('title', 'Slide 1: Boats');

  // Saved at once: still OpenDocument's, with three slides, committed.
  await doc.getByTestId('office-input').focus();
  await save(page);
  await expect(doc.getByTestId('office-status')).toHaveText('Saved', { timeout: 30_000 });
  const content = execFileSync('unzip', ['-p', join(E2E.dir, path), 'content.xml'], { encoding: 'utf8' });
  expect(content.match(/<draw:page /g)).toHaveLength(3);
  expect(content.indexOf('Boats on the mud')).toBeLessThan(content.indexOf('The harbour at low tide'));
  expect(lastCommit(path)).toBe(`Edit ${path.slice(path.lastIndexOf('/') + 1)}`);
  expect(errors).toEqual([]);
});
