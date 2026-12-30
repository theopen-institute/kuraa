// EPUBs as files of their own (0460): one in the workspace opens from the file list and is read, a page at a time or
// scrolled, by its contents, its type smaller or larger, never edited; nothing in it runs and nothing it names on the
// web is fetched; a locked book and a damaged one are said to be so.
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { chapterWith, zip } from './epubs.js';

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
  await view.getByTestId('epub-file-flow').click();
  await expect(view.getByTestId('epub-file-flow')).toHaveText('Scroll');

  // The app gone dark while it is open: the book too, its text light as the app's is.
  const lightness = async () => (await chapterWith(page, 'The Homecoming'))?.evaluate(() => Number(/\d+/.exec(getComputedStyle(document.body).color)?.[0]));
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(lightness).toBeLessThan(128);
  await page.emulateMedia({ colorScheme: 'dark' });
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
