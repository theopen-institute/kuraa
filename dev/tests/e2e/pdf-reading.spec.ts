// Reading a PDF (0214): where you were in it, its page and zoom, kept with its tab: put back when you come back to it
// in the tab, and when the page is loaded anew; and its comments and highlights in the Comments panel, opened from the
// button at its foot, each taking you to its passage with its thread open.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf } from './pdfs.js';
import { menuOnSelection } from './shownMenu.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const ADA = { name: 'Ada', email: 'ada@example.org' };

function pdfIn(path: string) {
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([['Page one: the estuary'], ['Page two: the saltmarsh'], ['Page three: tidal flats in winter']], { size: 24, width: 612, height: 792 }));
}

/** The page at the top of the PDF's view. */
const topPage = (page: Page) => page.getByTestId('shown-file').locator('.format-pdf-pages').evaluate((box) => {
  const top = box.getBoundingClientRect().top;
  const slots = [...box.querySelectorAll<HTMLElement>('.format-pdf-page')];
  return Number(slots.filter((s) => s.getBoundingClientRect().top <= top + 2).pop()?.dataset.page ?? 1);
});

/** Scroll the PDF's view so that a page's top is at the view's top. */
const scrollTo = (page: Page, n: number) => page.getByTestId('shown-file').locator('.format-pdf-pages').evaluate((box, p) => {
  const slot = box.querySelector<HTMLElement>(`[data-page="${p}"]`)!;
  box.scrollTop += slot.getBoundingClientRect().top - box.getBoundingClientRect().top;
}, n);

test('a PDF opens where you left it in its tab: its page, and its zoom', async ({ page }) => {
  const path = `sources/reading-${Date.now().toString(36)}.pdf`;
  const note = `sources/reading-note-${Date.now().toString(36)}.txt`;
  pdfIn(path);
  writeFileSync(join(E2E.dir, note), 'A note\n');
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  const shown = page.getByTestId('shown-file');
  await expect(shown.getByTestId('pdf-pages')).toHaveText('3 pages');

  // Larger, and on to page three.
  await shown.getByRole('button', { name: 'Larger' }).click();
  await expect(shown.getByRole('button', { name: 'Fit width' })).toHaveAttribute('aria-pressed', 'false');
  await scrollTo(page, 3);
  await expect.poll(() => topPage(page)).toBe(3);

  // Another file in its place at once (where it was is said as it goes), then back: where it was.
  await page.getByTestId(`file:${note}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('pane-back').click();
  await expect(shown.getByTestId('pdf-pages')).toHaveText('3 pages');
  await expect.poll(() => topPage(page)).toBe(3);
  await expect(shown.getByRole('button', { name: 'Fit width' })).toHaveAttribute('aria-pressed', 'false');

  // Zoomed again: still on page three.
  await shown.getByRole('button', { name: 'Fit width' }).click();
  await expect.poll(() => topPage(page)).toBe(3);

  // Loaded anew at once: there still, at the width.
  await page.reload();
  await expect(page.getByTestId('shown-file').getByTestId('pdf-pages')).toHaveText('3 pages');
  await expect.poll(() => topPage(page)).toBe(3);
  await expect(page.getByTestId('shown-file').getByRole('button', { name: 'Fit width' })).toHaveAttribute('aria-pressed', 'true');
});

test('a PDF’s comments and highlights in the Comments panel, each opened at its passage', async ({ page }) => {
  const path = `sources/listed-${Date.now().toString(36)}.pdf`;
  pdfIn(path);
  expect((await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
  try {
    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await page.getByTestId(`file:${path}`).click();
    const shown = page.getByTestId('shown-file');
    await expect(shown.getByTestId('pdf-pages')).toHaveText('3 pages');

    // A comment on page three, and a highlight on page one.
    await scrollTo(page, 3);
    await expect(shown.getByTestId('pdf-page:3').locator('.textLayer')).toContainText('tidal flats in winter');
    const select = (words: string) => shown.locator('.textLayer span', { hasText: words }).first().evaluate((span, w) => {
      const node = span.firstChild!;
      const at = node.textContent!.indexOf(w);
      const r = document.createRange();
      r.setStart(node, at);
      r.setEnd(node, at + w.length);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(r);
      span.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    }, words);
    await select('tidal flats');
    await menuOnSelection(page);
    await page.getByTestId('pdf-comment').click();
    await page.getByTestId('pdf-comment-box').fill('Which winter?');
    await page.getByTestId('pdf-comment-box').press('Enter');
    await expect(page.getByTestId('pdf-comments-open')).toHaveText('1');
    await scrollTo(page, 1);
    await expect(shown.getByTestId('pdf-page:1').locator('.textLayer')).toContainText('estuary');
    await select('estuary');
    await menuOnSelection(page);
    await page.getByTestId('pdf-highlight').click();
    // The highlight kept and drawn before the panel is opened (Firefox on CI once clicked the button while it was
    // being saved, and no panel came: candidate 0.24.1).
    await expect(shown.getByTestId('pdf-page:1').locator('.format-pdf-mark')).toHaveCount(1);

    // The panel, from the button at the PDF's foot: both, the comment's text with its passage.
    // Pressed again until the panel is there: Firefox on CI once lost the click as the selection's bar went
    // (v0.31.1's candidate), the button left with no panel.
    const panel = page.getByTestId('pdf-comments-panel');
    await expect(async () => {
      if (!(await panel.isVisible())) await page.getByTestId('pdf-comments-open').click();
      await expect(panel).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 10_000 });
    await expect(panel).toContainText('1 comment');
    await expect(panel).toContainText('1 highlight');
    await expect(panel).toContainText('Which winter?');
    await expect(panel).toContainText('tidal flats');

    // The newest first, and in the file's order again (1155): kept in this browser.
    await panel.getByTestId('pdf-comments-order').click();
    await expect(panel.getByTestId('pdf-comments-order')).toHaveText('In the file’s order');
    expect(await page.evaluate(() => localStorage.getItem('kuraa:comments-newest'))).toBe('1');
    await panel.getByTestId('pdf-comments-order').click();
    await expect(panel.getByTestId('pdf-comments-order')).toHaveText('Newest first');

    // Opened from the panel: the PDF at its passage, its thread open.
    const mark = shown.locator('.format-pdf-mark-comment').first();
    await expect(mark).not.toBeInViewport();
    await panel.locator('.annotations-quote', { hasText: 'tidal flats' }).click();
    await expect(page.getByTestId('pdf-thread-card')).toContainText('Which winter?');
    await expect(mark).toBeInViewport();

    // Replied to in the panel (1152).
    await panel.getByTestId('pdf-comments-reply-begin').click();
    const box = panel.getByTestId('pdf-comments-reply-text');
    await expect(box).toBeFocused();
    await box.fill('The winter of 2019.');
    await box.press('Enter');
    await expect(panel.getByTestId('pdf-comments-reply')).toContainText('The winter of 2019.');
    await expect(box).toHaveCount(0);
  } finally {
    await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: false, by: ADA }) });
  }
});

test('a PDF’s own bookmarks are its contents: one chosen shows its page; a PDF with none has no list (1112)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `sources/contents-${id}.pdf`;
  const plain = `sources/plain-${id}.pdf`;
  mkdirSync(join(E2E.dir, 'sources'), { recursive: true });
  const pages = [['Page one: the estuary'], ['Page two: the saltmarsh'], ['Page three: tidal flats in winter']];
  writeFileSync(join(E2E.dir, path), pagesPdf(pages, { size: 24, width: 612, height: 792, outline: [{ title: 'The estuary', toPage: 1 }, { title: 'Tidal flats', toPage: 3 }] }));
  pdfIn(plain);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  const contents = page.getByTestId('pdf-contents');
  await expect(contents.locator('option')).toContainText(['The estuary', 'Tidal flats']);
  await contents.selectOption({ label: 'Tidal flats' });
  await expect.poll(() => topPage(page)).toBe(3);

  await page.getByTestId(`file:${plain}`).click();
  await expect(page.getByTestId('pdf-pages')).toHaveText('3 pages');
  await expect(contents).toHaveCount(0);
});

test('a PDF given a title in its fields is listed and shown by it, and found by it (1112)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `sources/smith-${id}.pdf`;
  pdfIn(path);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toContainText(`smith-${id}.pdf`);
  expect((await api('/api/fields', { method: 'POST', body: JSON.stringify({ path, text: `title: Keepers of the tide ${id}\n`, by: ADA }) })).status).toBe(200);
  await expect(row).toContainText(`Keepers of the tide ${id}`);
  await row.click();
  await expect(page).toHaveTitle(new RegExp(`^Keepers of the tide ${id}`));
});
