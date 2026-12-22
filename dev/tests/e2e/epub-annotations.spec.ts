// Highlights and comments on an EPUB (0693), as on a PDF (0202): a passage selected in a chapter, highlighted from the bar
// above it; kept in the person's own file beside the book as a W3C annotation naming the passage by its chapter (an EPUB
// CFI), its quote and its place; drawn over the chapter, and again once the book is opened anew.
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pageErrors } from './pageErrors.js';
import { chapterWith, selectIn, simpleBook } from './epubs.js';
import { rightClickSelection } from './shownMenu.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

type Annotation = { id: string; motivation: string; target: { selector?: { type: string; conformsTo?: string; value?: string; exact?: string; start?: number }[] } };
const annotations = (path: string): Annotation[] => {
  const folder = join(E2E.dir, `${path}.annotations`);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items as Annotation[]);
};

test('an EPUB’s passage highlighted, kept beside it in your own file by its chapter and quote, drawn over the chapter', async ({ page }) => {
  const path = `books/annotated-${Date.now().toString(36)}.epub`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(
    join(E2E.dir, path),
    simpleBook('Tidal Flats', [
      ['Winter', '<h1>Winter</h1><p>Tidal   flats in winter, <em>grey</em> and wide.</p>'],
      ['Spring', '<h1>Spring</h1><p>The birds come back.</p>'],
    ]),
  );
  expect((await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: true, by: { name: 'Ada', email: 'ada@example.org' } }) })).status).toBe(200);
  const { errors, reload } = pageErrors(page);
  try {
    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await page.getByTestId(`file:${path}`).click();
    const view = page.getByTestId('shown-file').getByTestId('epub-file');
    await expect.poll(() => chapterWith(page, 'grey and wide').then(Boolean), { timeout: 15_000 }).toBe(true);
    const chapter = (await chapterWith(page, 'grey and wide'))!;

    // Highlighted: from its right-click menu, once the book's places are offered.
    await expect
      .poll(async () => {
        await selectIn(chapter, 'winter');
        await rightClickSelection(page, chapter);
        return page.getByTestId('pdf-highlight').isVisible();
      })
      .toBe(true);
    await page.getByTestId('pdf-highlight').click();
    await expect.poll(() => annotations(path).map((a) => a.motivation)).toEqual(['highlighting']);
    const [h] = annotations(path);
    const selectors = h!.target.selector!;
    const fragment = selectors.find((s) => s.type === 'FragmentSelector')!;
    expect(fragment.conformsTo).toBe('http://www.idpf.org/epub/linking/cfi/epub-cfi.html');
    expect(fragment.value).toMatch(/^epubcfi\(\/6\/\d+/);
    expect(selectors.find((s) => s.type === 'TextQuoteSelector')?.exact).toBe('winter');
    // Its place in the book's text: the white space as drawn, the first chapter's heading before it.
    expect(selectors.find((s) => s.type === 'TextPositionSelector')?.start).toBe('Winter\nTidal flats in '.length);
    await expect(view).toHaveAttribute('data-marked', new RegExp(`annotations:${h!.id}`));

    // Opened anew: drawn again.
    await reload();
    await page.getByTestId(`file:${path}`).click();
    await expect(page.getByTestId('shown-file').getByTestId('epub-file')).toHaveAttribute('data-marked', new RegExp(`annotations:${h!.id}`), { timeout: 15_000 });
    expect(errors).toEqual([]);
  } finally {
    await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: false, by: { name: 'Ada', email: 'ada@example.org' } }) });
  }
});
