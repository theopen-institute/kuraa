// PDFs in the workspace (0198): listed with their icon, opened from the file
// list in the main area, drawn by pdf.js with their text there to select; never
// edited, so no editor, no ⋯ menu, and the file on disk untouched. With only a
// PDF open, the page still hears of changes (0204, the change feed): a file made
// afterwards is listed, and the PDF rewritten on disk is drawn again.
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf, tinyPdf } from './pdfs.js';
import { menuOnSelection } from './shownMenu.js';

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
  // Its bar in the pane's band (0764), as a document's formatting bar is: its pages, no name of its own (the tab says it).
  await expect(shown.getByTestId('shown-file-band').getByTestId('pdf-bar')).toBeVisible();
  await expect(shown.getByTestId('pdf-pages')).toHaveText('1 page');
  await expect(shown.locator('.format-pdf-title')).toHaveCount(0);
  await expect(pdf.getByTestId('pdf-page:1').locator('canvas')).toBeVisible();
  await expect(pdf.getByTestId('pdf-page:1').locator('.textLayer')).toContainText('Tidal flats in winter');
  // Shown, not edited: no editor, no word of a kind of file it does not know; its ⋯ menu a file's (0764), without a
  // document's Source; with its settings, as every file has (0766: its fields, its permissions).
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByText('Kuraa cannot open')).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  const menu = page.getByTestId('document-menu');
  await expect(menu.getByTestId('menu-help')).toBeVisible();
  await expect(menu.getByTestId('toggle-source')).toHaveCount(0);
  await expect(menu.getByTestId('menu-document')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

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
  await expect(page.getByTestId('shown-file').getByTestId('pdf-pages')).toHaveText('40 pages');
  const first = pdf.getByTestId('pdf-page:1');
  // A page's picture's width: -1 once its canvas is taken away (evaluateAll, as evaluate would wait for one).
  const width = (n: number) =>
    pdf.getByTestId(`pdf-page:${n}`).locator('canvas').evaluateAll((cs) => (cs.length ? (cs[0] as HTMLCanvasElement).width : -1));
  await expect.poll(() => width(1)).toBeGreaterThan(0);

  // Read through to the end: each page drawn as it comes into view; the first page's picture let go once more than the
  // viewer keeps have been drawn since (pdf.js keeps the last ten or so: 0357), its canvas taken away.
  const box = pdf.locator('.format-pdf-pages');
  for (let n = 4; n <= 40; n += 4) {
    await pdf.getByTestId(`pdf-page:${n}`).scrollIntoViewIfNeeded();
    await expect.poll(() => width(n)).toBeGreaterThan(0);
  }
  await expect.poll(() => width(1)).toBeLessThanOrEqual(0);
  // At most a few screens of pictures kept, however much was scrolled through.
  const kept = await pdf.locator('.format-pdf-page canvas').evaluateAll((cs) => cs.filter((c) => (c as HTMLCanvasElement).width > 0).length);
  expect(kept).toBeLessThanOrEqual(15);

  // Back to the start: drawn again.
  await box.evaluate((b) => (b.scrollTop = 0));
  await expect.poll(() => width(1)).toBeGreaterThan(0);
  await expect(first.locator('.textLayer')).toContainText('Page 1 of the long one');
  expect(errors).toEqual([]);
});

test('a PDF’s links are followed: to a page of it, brought into view; outside it, opened as every outside link is (0357)', async ({ page }) => {
  const path = `sources/linked-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([['The project site', 'See the appendix'], ['Methods'], ['Appendix: the interview guide']], {
    height: 700,
    links: [{ page: 1, line: 0, uri: 'https://example.org/kuraa-pdf-link' }, { page: 1, line: 1, toPage: 3 }],
  }));
  // Outside links open where window.open sends them (the system's browser, in the desktop app): noted here instead.
  await page.addInitScript(() => {
    const w = window as unknown as { opened: string[] };
    w.opened = [];
    window.open = ((url?: string | URL) => {
      w.opened.push(String(url));
      return null;
    }) as typeof window.open;
  });

  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);
  await page.getByTestId(`file:${path}`).click({ timeout: 15_000 });
  const pdf = page.getByTestId('shown-file').getByTestId('pdf-view');
  await expect(page.getByTestId('shown-file').getByTestId('pdf-pages')).toHaveText('3 pages');
  const links = pdf.getByTestId('pdf-page:1').locator('.annotationLayer a');
  await expect(links).toHaveCount(2);

  await links.nth(0).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual(['https://example.org/kuraa-pdf-link']);
  // The app stays where it was.
  await expect(pdf).toBeVisible();

  await expect(pdf.getByTestId('pdf-page:3')).not.toBeInViewport();
  await links.nth(1).click();
  await expect(pdf.getByTestId('pdf-page:3')).toBeInViewport();
});

test('found in a PDF (0359): ⌘F with the focus in it, each match highlighted, the next and previous gone to; a passage still selected and highlighted where it is, among the matches', async ({ page }) => {
  const path = `sources/found-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([['The tide came in over the flats'], ['Nothing on this page'], ['Then the TIDE went out']], { height: 700 }));
  const api = (p: string, body: unknown) =>
    fetch(`${E2E.url}${p}`, { method: 'PATCH', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  expect((await api('/api/features/annotations', { on: true, by: { name: 'Ada', email: 'ada@example.org' } })).status).toBe(200);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await page.getByTestId(`file:${path}`).click({ timeout: 15_000 });
    const pdf = page.getByTestId('shown-file').getByTestId('pdf-view');
    const first = pdf.getByTestId('pdf-page:1');
    await expect(first.locator('.textLayer')).toContainText('The tide came in');

    // ⌘F with the focus in its pages: its own bar, not a document's find nor the browser's.
    await first.click();
    await page.keyboard.press('ControlOrMeta+f');
    const bar = pdf.getByTestId('pdf-find-bar');
    await expect(bar.getByTestId('pdf-find-input')).toBeFocused();
    await expect(page.getByTestId('find-bar')).toHaveCount(0);
    await page.keyboard.type('tide');
    const count = bar.getByTestId('pdf-find-count');
    await expect(count).toHaveText('1 of 2');
    await expect(first.locator('.textLayer .highlight.selected')).toHaveText('tide');

    // ↩ the next, on the third page, brought into view; ⇧↩ back.
    const third = pdf.getByTestId('pdf-page:3');
    await expect(third).not.toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(count).toHaveText('2 of 2');
    await expect(third).toBeInViewport();
    await expect(third.locator('.textLayer .highlight.selected')).toHaveText('TIDE');
    await page.keyboard.press('Shift+Enter');
    await expect(count).toHaveText('1 of 2');
    // Matching case: the one written so.
    await bar.getByTestId('pdf-find-case').click();
    await expect(count).toHaveText('1 of 1');

    // A passage selected across a match's highlight: said by where it is in the text, and highlighted there.
    await first.locator('.textLayer span[data-o]', { hasText: 'The tide came' }).evaluate((span) => {
      const texts: Text[] = [];
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) texts.push(t as Text);
      const point = (k: number): [Text, number] => {
        let n = 0;
        for (const t of texts) {
          if (k <= n + t.data.length) return [t, k - n];
          n += t.data.length;
        }
        throw new Error('past the end');
      };
      const from = texts.map((t) => t.data).join('').indexOf('tide came');
      const r = document.createRange();
      r.setStart(...point(from));
      r.setEnd(...point(from + 'tide came'.length));
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
      span.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    await menuOnSelection(page);
    await page.getByTestId('pdf-highlight').click();
    const quotes = () => {
      const folder = join(E2E.dir, `${path}.annotations`);
      return readdirSync(folder).filter((n) => n.endsWith('.jsonld')).flatMap((n) =>
        (JSON.parse(readFileSync(join(folder, n), 'utf8')).items as { target: { selector: { type: string; exact?: string }[] } }[])
          .map((a) => a.target.selector.find((s) => s.type === 'TextQuoteSelector')?.exact));
    };
    await expect.poll(() => {
      try {
        return quotes();
      } catch {
        return [];
      }
    }).toEqual(['tide came']);
    await expect(first.locator('.format-pdf-mark')).not.toHaveCount(0);

    // Esc: the bar closed, nothing left highlighted, the focus back in the pages.
    await bar.getByTestId('pdf-find-input').press('Escape');
    await expect(bar).toHaveCount(0);
    await expect(pdf.locator('.textLayer .highlight')).toHaveCount(0);
    await expect(pdf.locator('.format-pdf-pages')).toBeFocused();
    expect(errors).toEqual([]);
  } finally {
    await api('/api/features/annotations', { on: false, by: { name: 'Ada', email: 'ada@example.org' } });
  }
});
