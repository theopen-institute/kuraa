// Coding a PDF (docs/decisions/0511-coding-pdfs.md): a passage selected in a PDF of the workspace, coded from the bar
// above it with the code box (a new code made there and then, then another code on the same passage); each kept in the
// person's own file beside the PDF, naming the passage by its page, quote and place; drawn over the page in its code's
// colour; a coded passage clicked offering every code over it (retrieved in the Retrieve panel beside the PDF, yours
// removed, a Retrieve row opening the PDF at the passage); the PDF coded as a whole from the row at its foot, a chip for
// each code.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf } from './pdfs.js';
import { menuOnSelection } from './shownMenu.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const BY = { name: 'Ada', email: 'ada@example.org' };

type Coding = { id: string; motivation: string; body: { source: string }; target: { selector: { type: string; value?: string; exact?: string }[] } | string };
/** Everyone's codings beside a file, from their own files. */
const codings = (path: string): Coding[] => {
  const folder = join(E2E.dir, `${path}.annotations`);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items as Coding[]).filter((i) => i.motivation === 'classifying');
};
const codebook = () => JSON.parse(readFileSync(join(E2E.dir, '.kuraa/codebook.jsonld'), 'utf8'))['@graph'].filter((n: { type: string }) => n.type === 'Concept') as { id: string; prefLabel: string }[];
const codeNamed = (label: string) => codebook().find((c) => c.prefLabel === label)?.id;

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

/** Code the passage selected (or the PDF as a whole), naming a code in the code box. */
async function code(page: Page, begin: string, name: string) {
  if (begin === 'pdf-code') await menuOnSelection(page);
  await page.getByTestId(begin).click();
  const box = page.getByTestId('codebox');
  await expect(box).toBeVisible();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
}

/** Click a coded passage where it is drawn, once it has a box (the marks are drawn anew as the codings come in). */
async function clickMark(page: Page) {
  const mark = page.getByTestId('shown-file').locator('[data-testid^="pdf-mark:coding:"]').first();
  const seen: { box?: { x: number; y: number; width: number; height: number } | null } = {};
  await expect.poll(async () => (seen.box = await mark.boundingBox())).not.toBeNull();
  const { x, y, width, height } = seen.box!;
  await page.mouse.click(x + width / 2, y + height / 2);
}

test('a PDF coded: passages from the bar above them, the PDF as a whole from its foot, kept beside it, retrieved and removed', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const path = `sources/coded-${stamp}.pdf`;
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([['After the flood the council', 'never came back'], ['Kelp on the tidal flats']]));
  for (const id of ['annotations', 'coding']) expect((await api(`/api/features/${id}`, { method: 'PATCH', body: JSON.stringify({ on: true, by: BY }) })).status).toBe(200);
  const errors: string[] = [];
  // While the page is loaded anew, a fetch it cuts short is not an error of the page's: WebKit logs it to the console as
  // one ("… due to access control checks."), which Playwright reports as a page error, though the page caught it
  // (pdf-annotations.spec too).
  let reloading = false;
  page.on('pageerror', (e) => {
    if (!(reloading && /due to access control checks\.$/.test(e.message))) errors.push(e.message);
  });
  // Codes of their own, so another run's (or spec's) in the codebook are never the ones found.
  const shore = `Shore ${stamp}`;
  const place = `Place ${stamp}`;
  const source = `Source ${stamp}`;
  try {
    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await page.getByTestId(`file:${path}`).click();
    const shown = page.getByTestId('shown-file');
    await expect(shown.getByTestId('pdf-page:2').locator('.textLayer')).toContainText('Kelp on the tidal flats');
    const marks = shown.locator('[data-testid^="pdf-mark:coding:"]');

    // A passage coded with a new code, made there and then: kept beside the PDF, named by its page and quote.
    await select(page, 'tidal flats');
    await code(page, 'pdf-code', shore);
    await expect.poll(() => codings(path).length).toBe(1);
    const [first] = codings(path);
    const selectors = (first!.target as { selector: { type: string; value?: string; exact?: string }[] }).selector;
    expect(selectors.find((s) => s.type === 'FragmentSelector')?.value).toBe('page=2');
    expect(selectors.find((s) => s.type === 'TextQuoteSelector')?.exact).toBe('tidal flats');
    expect(first!.body.source).toBe(codeNamed(shore));
    await expect(marks.first()).toBeVisible();
    await expect(marks.first()).toHaveClass(/format-pdf-mark-coding/);

    // Another code on the same passage; the same code again is not given twice.
    await select(page, 'tidal flats');
    await code(page, 'pdf-code', place);
    await expect.poll(() => codings(path).length).toBe(2);
    await select(page, 'tidal flats');
    await code(page, 'pdf-code', shore);

    // Drawn again once the page is loaded anew, from the files (the same code not given twice meanwhile).
    reloading = true;
    await page.reload();
    reloading = false;
    await page.getByTestId(`file:${path}`).click();
    await expect(marks.first()).toBeVisible();
    expect(codings(path).length).toBe(2);

    // The passage clicked: both codes there; everything coded with one, in the Retrieve panel beside the PDF.
    await clickMark(page);
    const menu = page.getByTestId('code-menu');
    await expect(menu).toContainText('2 codes here');
    await expect(menu).toContainText('“tidal flats”');
    await menu.getByTestId('code-retrieve').filter({ hasText: place }).click();
    const retrieve = page.getByTestId('feature-panel-coding-surface:coding.retrieve');
    await expect(retrieve.getByTestId('retrieve-row')).toHaveCount(1);
    await expect(retrieve.getByTestId('retrieve-row')).toContainText('tidal flats');
    // Its row opens the PDF at the passage, marked a moment as a search match is.
    await retrieve.getByTestId('retrieve-row').click();
    await expect(shown.getByTestId('pdf-mark:search:match').first()).toBeVisible();

    // The PDF coded as a whole, from the row at its foot: a chip for its code.
    await code(page, 'pdf-code-whole', source);
    await expect.poll(() => codings(path).filter((c) => typeof c.target === 'string').length).toBe(1);
    expect(codings(path).find((c) => typeof c.target === 'string')!.target).toBe(`../coded-${stamp}.pdf`);
    await expect(page.getByTestId('pdf-whole-code')).toHaveText(source);

    // Taken away: the whole PDF's code from its chip, then one code of the passage from its menu.
    await page.getByTestId('pdf-whole-code').click();
    await page.getByTestId('code-menu').getByTestId('code-remove').click();
    await expect.poll(() => codings(path).length).toBe(2);
    await expect(page.getByTestId('pdf-whole-code')).toHaveCount(0);
    await clickMark(page);
    await page.getByTestId('code-menu').getByTestId('code-remove').filter({ hasText: shore }).click();
    await expect.poll(() => codings(path).map((c) => c.body.source)).toEqual([codeNamed(place)]);
    expect(errors).toEqual([]);
  } finally {
    for (const id of ['coding', 'annotations']) await api(`/api/features/${id}`, { method: 'PATCH', body: JSON.stringify({ on: false, by: BY }) });
  }
});
