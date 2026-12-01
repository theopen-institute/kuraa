// Searching the text of the workspace's PDFs (0212): a PDF is found by its words, each line said by its page, and a
// result opens the PDF with what was found brought into view and marked a moment.
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf } from './pdfs.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string) => fetch(`${E2E.url}${path}`, { headers: { authorization: `Bearer ${E2E.token}` } });

test('search finds words in a PDF and opens it where they are', async ({ page }) => {
  const id = Date.now().toString(36);
  const word = `eelgrass${id}`;
  const path = `runs/search-pdf-${id}/meadows.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  // Six tall pages; the word on the fifth, far below the first.
  const pages = Array.from({ length: 6 }, (_, i) => [`Page ${i + 1} of the survey`, 'Filler line', ...(i === 4 ? [`The ${word} meadow was thick`] : [])]);
  writeFileSync(join(E2E.dir, path), pagesPdf(pages, { height: 700 }));
  // Read by the host in the background: found once it has been.
  await expect.poll(async () => {
    const r = (await (await api(`/api/features/search/search?q=${word}`)).json()) as { files: { path: string }[] };
    return r.files.map((f) => f.path);
  }, { timeout: 30_000 }).toEqual([path]);

  await page.goto(`/?token=${E2E.token}&name=Searcher&email=s%40example.org`);
  await expect(page.getByTestId(`file:${path}`)).toBeAttached({ timeout: 15_000 });
  await page.keyboard.press(`${MOD}+Shift+F`);
  const input = page.getByTestId('search-input');
  await expect(input).toBeFocused();
  await page.keyboard.type(word);
  const panel = page.getByTestId('search-panel');
  await expect(panel.getByTestId('search-summary')).toHaveText('Found in 1 file.');
  const file = panel.getByTestId(`search-file:${path}`);
  await expect(file).toContainText('meadows.pdf');
  await expect(file.getByTestId('search-match')).toContainText(`The ${word} meadow was thick`);
  await expect(file.getByTestId('search-match')).toContainText('p. 5');
  await expect(file.locator('mark')).toHaveText(word);

  // Opened at the match: the PDF shown, its fifth page in view, the words found marked a moment.
  await file.getByTestId('search-match').click();
  const shown = page.getByTestId('shown-file');
  await expect(shown.getByTestId('pdf-pages')).toHaveText('6 pages');
  const mark = shown.getByTestId('pdf-mark:search:match').first();
  await expect(mark).toBeVisible();
  await expect(mark).toBeInViewport();
  await expect(shown.getByTestId('pdf-page:5').locator('.textLayer')).toContainText(word);
  await expect(shown.getByTestId('pdf-page:1')).not.toBeInViewport();
  await expect(mark).toHaveCount(0, { timeout: 5000 });

  // With the PDF open already: brought into view again, by exact text too.
  await shown.getByTestId('pdf-page:1').scrollIntoViewIfNeeded();
  await expect(shown.getByTestId('pdf-page:5')).not.toBeInViewport();
  await panel.getByTestId('search-case').check();
  await expect(panel.getByTestId('search-summary')).toHaveText('1 match in 1 file.');
  await file.getByTestId('search-match').click();
  await expect(shown.getByTestId('pdf-mark:search:match').first()).toBeInViewport();
});
