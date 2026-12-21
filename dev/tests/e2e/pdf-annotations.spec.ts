// Highlights and comments on a PDF (0202): a passage selected in a PDF of the workspace, highlighted or commented on
// from its right-click menu (or the ＋ beside the page); each kept in the person's own file beside the PDF as a W3C annotation naming the passage by
// its page, its quote and its place; drawn over the page in their colour, again once the page is loaded anew; a
// comment's thread opened from its mark and replied to; a highlight taken away from its own.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { tinyPdf } from './pdfs.js';
import { menuOnSelection } from './shownMenu.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

type Annotation = { id: string; motivation: string; body?: { value: string }; target: { selector?: { type: string; value?: string; exact?: string }[] } | string };
/** Everyone's annotations beside a file, from their own files. */
const annotations = (path: string): Annotation[] => {
  const folder = join(E2E.dir, `${path}.annotations`);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items as Annotation[]);
};
const kinds = (path: string) => annotations(path).map((a) => a.motivation).sort();

/** Select `words` in the PDF's text, as a person would by dragging over them, and let go. */
async function select(page: Page, words: string) {
  await page.getByTestId('shown-file').locator('.textLayer span', { hasText: words }).first().evaluate((span, w) => {
    const node = span.firstChild!;
    const at = node.textContent!.indexOf(w);
    const r = document.createRange();
    r.setStart(node, at);
    r.setEnd(node, at + w.length);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
    span.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  }, words);
}

/**
 * Click a mark drawn over the page, where it is: once it has a box, as the marks are drawn anew while the annotations
 * come in, and one found a moment before may be gone (drawn again in the same place).
 */
async function clickMark(page: Page, id: string) {
  const mark = page.getByTestId(`pdf-mark:annotations:${id}`).first();
  const seen: { box?: { x: number; y: number; width: number; height: number } | null } = {};
  await expect.poll(async () => (seen.box = await mark.boundingBox())).not.toBeNull();
  const { x, y, width, height } = seen.box!;
  await page.mouse.click(x + width / 2, y + height / 2);
}

test('a PDF’s passages highlighted and commented on, kept beside it in your own file, drawn over its pages', async ({ page }) => {
  const path = `sources/annotated-${Date.now().toString(36)}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), tinyPdf('Tidal flats in winter'));
  expect((await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: true, by: { name: 'Ada', email: 'ada@example.org' } }) })).status).toBe(200);
  const errors: string[] = [];
  // While the page is loaded anew, a fetch it cuts short is not an error of the page's: WebKit logs it to the console as
  // one ("Fetch API cannot load … due to access control checks."), which Playwright reports as a page error, though the
  // page caught it (Sections' and Templates' asking again once the comment was written).
  let reloading = false;
  page.on('pageerror', (e) => {
    if (!(reloading && /due to access control checks\.$/.test(e.message))) errors.push(e.message);
  });
  try {
    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await page.getByTestId(`file:${path}`).click();
    const shown = page.getByTestId('shown-file');
    await expect(shown.locator('.textLayer')).toContainText('Tidal flats in winter');

    // Highlighted: from the right-click menu, the view's own Copy first.
    await select(page, 'flats');
    await menuOnSelection(page);
    await expect(page.getByTestId('pdf-menu-copy')).toBeVisible();
    await page.getByTestId('pdf-highlight').click();
    await expect.poll(() => kinds(path)).toEqual(['highlighting']);
    const [h] = annotations(path);
    const selectors = (h!.target as { selector: { type: string; value?: string; exact?: string }[] }).selector;
    expect(selectors.find((s) => s.type === 'FragmentSelector')?.value).toBe('page=1');
    expect(selectors.find((s) => s.type === 'TextQuoteSelector')?.exact).toBe('flats');
    await expect(shown.getByTestId(`pdf-mark:annotations:${h!.id}`).first()).toBeVisible();
    await expect(page.getByTestId('context-menu')).toHaveCount(0);

    // Commented on: from the ＋ beside the page, in a card below the passage.
    await select(page, 'winter');
    await page.getByTestId('pdf-comment-new').click();
    await page.getByTestId('pdf-comment-box').fill('Which winter?');
    await page.getByTestId('pdf-comment-box').press('Enter');
    await expect.poll(() => kinds(path)).toEqual(['commenting', 'highlighting']);
    const c = annotations(path).find((a) => a.motivation === 'commenting')!;
    expect(c.body?.value).toBe('Which winter?');
    // Drawn from the host's answer: nothing of it still on its way when the page is loaded anew (Firefox fails a fetch
    // the reload cuts short, and the comment's card says it was not kept).
    await expect(shown.getByTestId(`pdf-mark:annotations:${c.id}`).first()).toBeVisible();

    // Loaded anew: both drawn again, from the file.
    reloading = true;
    await page.reload();
    reloading = false;
    await page.getByTestId(`file:${path}`).click();
    await expect(shown.getByTestId(`pdf-mark:annotations:${h!.id}`).first()).toBeVisible();
    await expect(shown.getByTestId(`pdf-mark:annotations:${c.id}`).first()).toBeVisible();

    // The comment's thread, from its mark: replied to.
    await clickMark(page, c.id);
    const thread = page.getByTestId('pdf-thread-card');
    await expect(thread).toContainText('Which winter?');
    await thread.getByTestId('inline-reply-text').fill('2019, she says.');
    await thread.getByTestId('inline-reply-text').press('Enter');
    await expect.poll(() => kinds(path)).toEqual(['commenting', 'highlighting', 'replying']);
    await expect(thread).toContainText('2019, she says.');
    // Neither changed since it was written.
    await expect(thread).not.toContainText('edited');
    await page.keyboard.press('Escape');

    // The highlight, from its mark: taken away.
    await clickMark(page, h!.id);
    await page.getByTestId('pdf-highlight-remove').click();
    await expect.poll(() => kinds(path)).toEqual(['commenting', 'replying']);
    await expect(shown.getByTestId(`pdf-mark:annotations:${h!.id}`)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: false, by: { name: 'Ada', email: 'ada@example.org' } }) });
  }
});
