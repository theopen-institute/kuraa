// Quote (0215): a passage selected in a PDF of the workspace put in the document last written in, at its cursor, with
// its citation and page. A PDF named for a key in the workspace's bibliography cites it as it is; another asks which
// reference it is, once, and keeps the answer (.kuraa/sources.json). The document, closed as the PDF took its place,
// opens beside it to take the quotation; a long passage is a block quote of its own.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { E2E } from './env.js';
import { pagesPdf } from './pdfs.js';
import { menuOnSelection } from './shownMenu.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const read = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');

/** Entries added to the workspace's bibliography, beside any it has. */
function inBibliography(...entries: { id: string; title: string; family: string; year: number }[]) {
  const path = join(E2E.dir, '.kuraa/references.json');
  mkdirSync(dirname(path), { recursive: true });
  const had = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as { id: string }[]) : [];
  const ids = new Set(entries.map((e) => e.id));
  const items = entries.map((e) => ({ id: e.id, type: 'article-journal', title: e.title, author: [{ family: e.family, given: 'A.' }], issued: { 'date-parts': [[e.year]] } }));
  writeFileSync(path, JSON.stringify([...had.filter((h) => !ids.has(h.id)), ...items], null, 2));
}

function pdfAt(path: string, lines: string[]) {
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), pagesPdf([lines], { size: 14, width: 612 }));
}

/** Select text in the PDF shown: from `first` to `last` (spans' texts), whole, as dragging over them would. */
const select = (page: Page, first: string, last = first) => page.getByTestId('shown-file').locator('.textLayer').first().evaluate((layer, [a, b]) => {
  const spans = [...layer.querySelectorAll('span')];
  const start = spans.find((s) => s.textContent!.includes(a!))!;
  const end = [...spans].reverse().find((s) => s.textContent!.includes(b!))!;
  const r = document.createRange();
  r.setStart(start.firstChild!, start.textContent!.indexOf(a!));
  r.setEnd(end.firstChild!, end.textContent!.indexOf(b!) + b!.length);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(r);
  end.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
}, [first, last]);

/** The cursor at the end of a line of the open document's text. */
async function cursorAtEndOf(page: Page, words: string) {
  await page.getByTestId('editor').getByText(words).first().click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.waitForTimeout(150);
}

test('a passage of a PDF named for its key quoted in the document last written in, opened beside it', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const key = `flats${stamp}`;
  const pdf = `sources/${key}.pdf`;
  const doc = `quote-${stamp}.md`;
  inBibliography({ id: key, title: 'Tidal Flats in Winter', family: 'Smith', year: 2020 });
  pdfAt(pdf, ['Tidal flats in winter are cold']);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: '# Notes\n\nShe wrote of\n' }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${doc}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await cursorAtEndOf(page, 'She wrote of');

  // The PDF in its place: the document closed, where its cursor was kept.
  await page.getByTestId(`file:${pdf}`).click();
  await expect(page.getByTestId('shown-file').locator('.textLayer').first()).toContainText('Tidal flats in winter');
  await select(page, 'flats in winter');
  await menuOnSelection(page);
  await expect(page.getByTestId('pdf-quote')).toBeVisible();
  await page.getByTestId('pdf-quote').click();

  // Opened beside the PDF, the quotation where the cursor was, cited by the key its name says, at its page.
  await expect(page.getByTestId('pane')).toHaveCount(2);
  await expect.poll(() => read(doc), { timeout: 15_000 }).toContain(`She wrote of “flats in winter” [@${key}, p. 1]`);
  await expect(page.getByTestId('shown-file')).toBeVisible();
});

test('a PDF not named for a key: which reference asked, once, and kept; a long passage a block quote', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const key = `marsh${stamp}`;
  const pdf = `sources/scan-${stamp}.pdf`;
  const doc = `quote-long-${stamp}.md`;
  inBibliography({ id: key, title: `Saltmarsh ${stamp}`, family: 'Okafor', year: 2021 });
  const lines = [
    'The saltmarsh is flooded twice a day by the tide,',
    'and the plants that live there have learned to hold',
    'their breath, closing their pores against the salt water',
    'and opening them again as the water drains away from',
    'the creeks and the mud is bare once more under the sky.',
  ];
  pdfAt(pdf, lines);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: doc, content: '# Notes\n\nOn the marsh:\n' }) })).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${doc}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await cursorAtEndOf(page, 'On the marsh:');
  // The PDF beside the document: both open.
  await page.getByTestId(`file:${pdf}`).click({ modifiers: ['Alt'] });
  await expect(page.getByTestId('shown-file').locator('.textLayer').first()).toContainText('saltmarsh');

  await select(page, 'The saltmarsh', 'under the sky.');
  await menuOnSelection(page);
  await page.getByTestId('pdf-quote').click();
  // Which reference: chosen from the workspace's bibliography, and kept.
  const dialog = page.getByTestId('choose-reference');
  await dialog.getByTestId('choose-reference-text').fill(`Saltmarsh ${stamp}`);
  await dialog.getByTestId(`choose-reference:${key}`).click();
  await expect.poll(() => read('.kuraa/sources.json')).toContain(`"${pdf}": {"key":"${key}"}`);

  // A block quote of its own after the paragraph, its lines joined, its citation at its end.
  await expect.poll(() => read(doc), { timeout: 15_000 }).toContain(`On the marsh:\n\n> The saltmarsh is flooded twice a day by the tide, and the plants that live there have learned to hold their breath`);
  expect(read(doc)).toContain(`under the sky. [@${key}, p. 1]`);

  // Quoted again: not asked again.
  await select(page, 'The saltmarsh', 'by the tide,');
  await menuOnSelection(page);
  await page.getByTestId('pdf-quote').click();
  await expect.poll(() => read(doc), { timeout: 15_000 }).toContain(`“The saltmarsh is flooded twice a day by the tide,” [@${key}, p. 1]`);
  await expect(page.getByTestId('choose-reference')).toHaveCount(0);
});
