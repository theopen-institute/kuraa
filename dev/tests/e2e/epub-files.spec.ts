// EPUBs as files of their own (0460): one in the workspace opens from the file list and is read, a page at a time or
// scrolled, by its contents, its type smaller or larger, never edited; nothing in it runs and nothing it names on the
// web is fetched; a locked book and a damaged one are said to be so. Its words are found by the workspace's Search, which
// opens it where they are (0213), and by ⌘F in the open book, as in a PDF (0359).
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { epubFile } from '../../../components/format-epub/src/index.js';
import { E2E } from './env.js';
import { chapterWith, foundBook, selectIn, simpleBook, zip } from './epubs.js';
import { rightClickSelection } from './shownMenu.js';

const XHTML = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><title>${title}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;

/** Enough paragraphs that a chapter takes several pages. */
const PROSE = Array.from({ length: 60 }, (_, i) => `<p>Paragraph ${i + 1} of the voyage, where the waves broke and fell and the light came on over the sea.</p>`).join('\n');

/** A book of two chapters with its contents; the first tries to run scripts, and to fetch a picture from the web. */
function book(extra: [string, string][] = []): Buffer {
  return zip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`],
    ...extra,
    ['OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:5b0c4a0e-0460-4f00-9e00-000000000460</dc:identifier><dc:title>The Test Voyage</dc:title><dc:language>en</dc:language>
<meta property="dcterms:modified">2026-12-07T00:00:00Z</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c1" href="c1.xhtml" media-type="application/xhtml+xml" properties="scripted"/><item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/>
<item id="css" href="style.css" media-type="text/css"/><item id="js" href="evil.js" media-type="application/javascript"/></manifest>
<spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`],
    ['OEBPS/nav.xhtml', XHTML('Contents', `<nav epub:type="toc"><ol><li><a href="c1.xhtml">The Outward Passage</a></li><li><a href="c2.xhtml">The Homecoming</a></li></ol></nav>`)],
    ['OEBPS/c1.xhtml', XHTML('One', `<h1>The Outward Passage</h1>
<script>window.top.__epubRan = 'inline';</script><script src="evil.js"></script>
<img src="https://epub-test.invalid/pixel.png" alt=""/><img src="missing.png" alt="" onerror="window.top.__epubRan = 'handler'"/>
<p><a href="javascript:window.top.__epubRan='link'">A link that would run</a></p>${PROSE}`)],
    ['OEBPS/c2.xhtml', XHTML('Two', `<h1>The Homecoming</h1>${PROSE}`)],
    ['OEBPS/style.css', 'body { background: url(https://epub-test.invalid/paper.png); }'],
    ['OEBPS/evil.js', "window.top.__epubRan = 'file';"],
  ]);
}

const write = (path: string, bytes: Buffer | string) => {
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), bytes);
};

test('an EPUB of the workspace opens from the file list and is read by its pages and contents, nothing in it run or fetched', async ({ page }) => {
  const tag = Date.now().toString(36);
  const path = `books-${tag}/The Test Voyage.epub`;
  const bytes = book();
  write(path, bytes);
  const note = `books-${tag}/note.txt`;
  write(note, 'A note\n');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const outside: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('epub-test.invalid')) outside.push(r.url());
  });
  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);

  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  // Its own icon (strokes: an open book), not the dot of a file the app does not open.
  await expect(row.locator('svg.file-icon path')).toHaveCount(3);
  await row.click();

  // The book and its bar, which is in the pane's band (0764): the book's title said by the book itself.
  const view = page.getByTestId('shown-file');
  await expect(view.getByTestId('epub-file-book')).toHaveAttribute('aria-label', 'The Test Voyage', { timeout: 15_000 });
  await expect.poll(() => chapterWith(page, 'The Outward Passage').then(Boolean), { timeout: 15_000 }).toBe(true);
  await expect(view.getByTestId('epub-file-flow')).toHaveText('Pages');
  const contents = view.getByTestId('epub-file-contents');
  await expect(contents.locator('option')).toHaveText(['Contents', 'The Outward Passage', 'The Homecoming']);
  await expect(contents).toHaveValue(/c1\.xhtml$/);

  // A page on: further through it.
  const where = view.getByTestId('epub-file-where');
  await expect(where).toHaveText(/^\d+%$/);
  const before = await where.textContent();
  await view.getByTestId('epub-file-next').click();
  await view.getByTestId('epub-file-next').click();
  await expect(where).not.toHaveText(before!);

  // By its contents, to the second chapter.
  await contents.selectOption({ label: 'The Homecoming' });
  await expect.poll(() => chapterWith(page, 'The Homecoming').then(Boolean)).toBe(true);
  await expect(contents).toHaveValue(/c2\.xhtml$/);

  // The arrow keys turn its pages, the keys the book's again after its contents or a button of its bar were used.
  const percent = async () => Number((await where.textContent())?.replace('%', ''));
  const start = await percent();
  await page.keyboard.press('ArrowRight');
  await expect.poll(percent).toBeGreaterThan(start);
  const right = await percent();
  await view.getByTestId('epub-file-prev').click();
  await expect.poll(percent).toBe(start);
  await page.keyboard.press('ArrowRight');
  await expect.poll(percent).toBe(right);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(percent).toBe(start);

  // Its type larger; then scrolled, not turned.
  const fontSize = async () => (await chapterWith(page, 'The Homecoming'))?.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  const was = parseFloat((await fontSize())!);
  await view.getByTestId('epub-file-larger').click();
  await expect.poll(async () => parseFloat((await fontSize()) ?? '0')).toBeGreaterThan(was);
  // Its font another than the book's, and its lines longer (1152).
  await view.getByTestId('epub-file-font').selectOption('sans');
  await view.getByTestId('epub-file-width').selectOption('wide');
  await expect.poll(async () => (await chapterWith(page, 'The Homecoming'))?.evaluate(() => getComputedStyle(document.querySelector('p')!).fontFamily)).toContain('system-ui');
  await view.getByTestId('epub-file-flow').click();
  await expect(view.getByTestId('epub-file-flow')).toHaveText('Scroll');

  // The app gone dark while it is open: the book too, its text light as the app's is.
  const lightness = async () => (await chapterWith(page, 'The Homecoming'))?.evaluate(() => Number(/\d+/.exec(getComputedStyle(document.body).color)?.[0]));
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(lightness).toBeLessThan(128);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(lightness).toBeGreaterThan(128);

  // In sepia (1154): a light page with dark text, though the app is dark; then the app's colours again.
  await view.getByTestId('epub-file-colours').selectOption('sepia');
  await expect.poll(lightness).toBeLessThan(128);
  await expect(view.getByTestId('epub-file-book')).toHaveCSS('background-color', 'rgb(244, 236, 216)');
  await view.getByTestId('epub-file-colours').selectOption('app');
  await expect.poll(lightness).toBeGreaterThan(128);

  // Nothing in the book ran: neither its script file, nor one inline, nor a handler, nor a javascript: link clicked.
  const first = await (async () => {
    await contents.selectOption({ label: 'The Outward Passage' });
    await expect.poll(() => chapterWith(page, 'The Outward Passage').then(Boolean)).toBe(true);
    return (await chapterWith(page, 'The Outward Passage'))!;
  })();
  expect(await first.evaluate(() => document.querySelectorAll('script').length)).toBe(0);
  await first.getByText('A link that would run').click();
  expect(await page.evaluate(() => (window as { __epubRan?: string }).__epubRan)).toBeUndefined();
  for (const f of page.frames()) expect(await f.evaluate(() => (window as { __epubRan?: string }).__epubRan).catch(() => undefined)).toBeUndefined();
  // Nor was anything on the web fetched.
  expect(outside).toEqual([]);

  // Shown, not edited: no editor; its ⋯ menu a file's (0764).
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toBeVisible();

  // A document opened in its place, then the book again: back where it was left, scrolled, its type as large.
  await page.getByTestId(`file:${note}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId(`file:${path}`).click();
  const again = page.getByTestId('shown-file');
  await expect(again.getByTestId('epub-file-flow')).toHaveText('Scroll', { timeout: 15_000 });
  await expect(again.getByTestId('epub-file-font')).toHaveValue('sans');
  await expect(again.getByTestId('epub-file-width')).toHaveValue('wide');
  await expect(again.getByTestId('epub-file-contents')).toHaveValue(/c1\.xhtml$/);

  expect(readFileSync(join(E2E.dir, path)).equals(bytes)).toBe(true);
  expect(errors).toEqual([]);
});

test('a locked EPUB, and one that is no book, are said to be so', async ({ page }) => {
  const tag = Date.now().toString(36);
  const locked = `books-${tag}/Locked.epub`;
  write(locked, book([['META-INF/encryption.xml', `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><CipherData><CipherReference URI="OEBPS/c1.xhtml"/></CipherData></EncryptedData></encryption>`]]));
  const damaged = `books-${tag}/Damaged.epub`;
  write(damaged, 'not a zip at all');
  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);

  await page.getByTestId(`file:${locked}`).click({ timeout: 15_000 });
  await expect(page.getByTestId('epub-file-unreadable')).toContainText('locked (DRM)', { timeout: 15_000 });
  await page.getByTestId(`file:${damaged}`).click();
  await expect(page.getByTestId('epub-file-unreadable')).toContainText('could not be read', { timeout: 15_000 });
});

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

test('search finds words in a book and opens it where they are, counted as the book’s view counts them', async ({ page }) => {
  const id = Date.now().toString(36);
  const word = `eelgrass${id}`;
  const path = `books-${id}/found.epub`;
  const bytes = foundBook(word);
  write(path, bytes);
  const annotations = (on: boolean) => api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Ada', email: 'ada@example.org' } }) });
  expect((await annotations(true)).status).toBe(200);
  try {
    // Read by the host in the background: found once it has been.
    await expect.poll(async () => {
      const r = (await (await api(`/api/features/search/search?q=${word}`)).json()) as { files: { path: string }[] };
      return r.files.map((f) => f.path);
    }, { timeout: 30_000 }).toEqual([path]);

    await page.goto(`/?token=${E2E.token}&name=Ada&email=ada%40example.org`);
    await expect(page.getByTestId(`file:${path}`)).toBeAttached({ timeout: 15_000 });
    await page.keyboard.press('ControlOrMeta+Shift+F');
    await expect(page.getByTestId('search-input')).toBeFocused();
    await page.keyboard.type(word);
    const file = page.getByTestId('search-panel').getByTestId(`search-file:${path}`);
    await expect(file.locator('mark')).toHaveText(word);
    await file.getByTestId('search-match').click();

    // Its chapter drawn, the word marked in it a moment.
    const view = page.getByTestId('shown-file').getByTestId('epub-file');
    await expect(view).toHaveAttribute('data-marked', /search:match/, { timeout: 15_000 });
    const chapter = (await chapterWith(page, word))!;
    await expect(view).not.toHaveAttribute('data-marked', /search:match/);

    // A passage highlighted there is kept by its place in the book's text: the host's text has it at the same place.
    await selectIn(chapter, 'came back');
    await rightClickSelection(page, chapter);
    await page.getByTestId('pdf-highlight').click();
    const starts = () => {
      const folder = join(E2E.dir, `${path}.annotations`);
      return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) =>
        (JSON.parse(readFileSync(join(folder, n), 'utf8')).items as { target: { selector: { type: string; start?: number }[] } }[])
          .map((a) => a.target.selector.find((s) => s.type === 'TextPositionSelector')?.start));
    };
    // (An annotation counts its place in code points: format.ts.)
    const { text } = await epubFile.text!(new Uint8Array(bytes));
    const at = [...text.slice(0, text.indexOf('came back'))].length;
    await expect.poll(() => {
      try {
        return starts();
      } catch {
        return [];
      }
    }).toEqual([at]);
  } finally {
    await annotations(false);
  }
});

test('⌘F in a book finds in all of it, each match marked, the next and previous gone to', async ({ page }) => {
  const path = `books-${Date.now().toString(36)}/tides.epub`;
  write(path, simpleBook('Tides', [
    ['One', `<h1>One</h1><p>The tide came in over the flats.</p>${PROSE}`],
    ['Two', `<h1>Two</h1>${PROSE}<p>The caf\u00e9 at the\n turn of the TIDE.</p>`],
  ]));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Reader&email=reader%40example.org`);
  await page.getByTestId(`file:${path}`).click({ timeout: 15_000 });
  const view = page.getByTestId('shown-file').getByTestId('epub-file');
  await expect.poll(() => chapterWith(page, 'The tide came in').then(Boolean), { timeout: 15_000 }).toBe(true);
  await expect(page.getByTestId('epub-find')).toBeVisible();

  // ⌘F with the focus in its pages: its own bar, not a document's find nor the browser's.
  await (await chapterWith(page, 'The tide came in'))!.getByText('The tide came in').click();
  await page.keyboard.press('ControlOrMeta+f');
  const bar = view.getByTestId('epub-find-bar');
  const input = bar.getByTestId('epub-find-input');
  await expect(input).toBeFocused();
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
  await page.keyboard.type('tide');
  const count = bar.getByTestId('epub-find-count');
  await expect(count).toHaveText('1 of 2');
  await expect(view).toHaveAttribute('data-marked', 'find:current');

  // ↩ the next, at the end of the second chapter: gone to, the focus left in the field; ⇧↩ back.
  const second = async () => Boolean(await chapterWith(page, 'turn of the TIDE'));
  expect(await second()).toBe(false);
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('2 of 2');
  await expect.poll(second).toBe(true);
  await expect(view).toHaveAttribute('data-marked', 'find:current');
  await expect(page.getByTestId('epub-file-where')).toHaveText('100%');
  await expect(input).toBeFocused();
  await page.keyboard.press('Shift+Enter');
  await expect(count).toHaveText('1 of 2');
  await expect.poll(second).toBe(false);
  // Matching case: the one written so.
  await bar.getByTestId('epub-find-case').click();
  await expect(count).toHaveText('1 of 1');
  await bar.getByTestId('epub-find-case').click();
  // Accents aside, and across a line's end.
  await input.fill('cafe at the turn');
  await expect(count).toHaveText('1 of 1');
  await expect.poll(second).toBe(true);
  await input.fill('nowhere in it');
  await expect(count).toHaveText('None');
  await expect(view).toHaveAttribute('data-marked', '');

  // Esc: the bar closed, nothing left marked, the keys the book's again.
  await input.fill('waves');
  await expect(count).toHaveText(/^\d+ of 120$/);
  await expect(view).toHaveAttribute('data-marked', /find:current/);
  await input.press('Escape');
  await expect(bar).toHaveCount(0);
  await expect(view).toHaveAttribute('data-marked', '');
  await expect(view.getByTestId('epub-file-book')).toBeFocused();
  expect(errors).toEqual([]);
});
