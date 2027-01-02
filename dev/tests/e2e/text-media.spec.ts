// What is not a picture in a document's text (1160): sound dropped on it, kept with the document and played there; a PDF
// in a box that opens it; and a link to a PDF's page, copied from the page and pasted in the text, which opens it there.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';
import { pagesPdf } from './pdfs.js';

/** A second of a quiet tone: a WAV, which every engine plays. */
function tone(): Buffer {
  const rate = 8000;
  const head = Buffer.from(`RIFF0000WAVEfmt ${'\0'.repeat(20)}data0000`, 'latin1');
  head.writeUInt32LE(36 + rate, 4);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.writeUInt32LE(rate, 40);
  return Buffer.concat([head, Buffer.from(Array.from({ length: rate }, (_, i) => 128 + Math.round(8 * Math.sin(i / 3))))]);
}

async function open(page: Page, dir: string, text: string) {
  mkdirSync(join(E2E.dir, dir), { recursive: true });
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: `${dir}/report.md`, content: text }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Media%20Tester&email=media%40example.org`);
  await page.getByTestId(`file:${dir}/report.md`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
}
const report = (dir: string) => readFileSync(join(E2E.dir, dir, 'report.md'), 'utf8');

test('sound dropped on the text is kept with the document and played there; a PDF opens from its box', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const dir = `media-${Date.now().toString(36)}`;
  mkdirSync(join(E2E.dir, dir));
  writeFileSync(join(E2E.dir, dir, 'chart.pdf'), pagesPdf([['The chart']]));
  await open(page, dir, '# Report\n\nThe tide:\n\n![The chart of it](chart.pdf)\n');
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'The tide:' }).evaluate((el, bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'low tide.wav', { type: 'audio/wav' }));
    const at = el.getBoundingClientRect();
    el.dispatchEvent(Object.defineProperty(new DragEvent('drop', { bubbles: true, cancelable: true, clientX: at.right - 2, clientY: at.top + at.height / 2 }), 'dataTransfer', { value: data }));
  }, tone().toString('base64'));
  const sound = editor.getByTestId('media').filter({ hasText: 'low tide' });
  await expect(sound).toBeVisible();
  await expect.poll(() => report(dir)).toMatch(/!\[low tide\]\(<?report\.md\.files\/low[^)]*\.wav>?\)/);

  // Nothing is fetched until it is pressed; then it plays in its place.
  await expect(editor.locator('audio')).toHaveCount(0);
  await sound.getByRole('button').click();
  await expect.poll(() => editor.locator('audio').evaluate((a: HTMLAudioElement) => a.duration)).toBeCloseTo(1, 1);

  await editor.getByTestId('media').getByRole('button', { name: 'The chart of it' }).click();
  await expect(page.getByTestId('shown-file').getByTestId('pdf-page:1').locator('.textLayer')).toContainText('The chart', { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('a link to a PDF’s page is copied from it, pasted in a document, and opens it at that page', async ({ page }) => {
  // The clipboard stood in for, alike in every engine: what is written to it kept, to paste.
  await page.addInitScript(() => {
    const w = window as unknown as { copied?: Promise<string> };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: async ([item]: ClipboardItem[]) => void (w.copied = item!.getType('text/html').then((b) => b.text())) },
    });
  });
  const dir = `pages-${Date.now().toString(36)}`;
  mkdirSync(join(E2E.dir, dir, 'sources'), { recursive: true });
  const lines = (n: number) => Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of page ${n}`);
  writeFileSync(join(E2E.dir, dir, 'sources', 'tides 2020.pdf'), pagesPdf([1, 2, 3, 4, 5].map(lines)));
  await open(page, dir, '# Report\n\nAs said in\n');
  await page.getByTestId(`file:${dir}/sources/tides 2020.pdf`).click();
  const pdf = page.getByTestId('shown-file');
  await expect(pdf.getByTestId('pdf-page:1').locator('.textLayer')).toContainText('Line 1 of page 1', { timeout: 15_000 });
  const fourth = pdf.getByTestId('pdf-page:4');
  await fourth.scrollIntoViewIfNeeded();
  await fourth.click({ button: 'right' });
  await page.getByTestId('pdf-menu-copy-link').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { copied?: Promise<string> }).copied)).toContain('page=4');

  await page.getByTestId(`file:${dir}/report.md`).click();
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'As said in' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await editor.evaluate(async (el) => {
    const data = new DataTransfer();
    data.setData('text/html', (await (window as unknown as { copied: Promise<string> }).copied));
    el.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
  });
  await expect.poll(() => report(dir)).toContain('[tides 2020.pdf, page 4](');
  expect(report(dir)).toMatch(/\]\(<?sources\/tides(?:%20| )2020\.pdf#page=4>?\)/);

  // Opened, at its page.
  await editor.getByText('tides 2020.pdf, page 4').click({ modifiers: ['ControlOrMeta'] });
  await expect(fourth).toBeInViewport({ timeout: 15_000 });
  await expect(pdf.getByTestId('pdf-page:1')).not.toBeInViewport();
});
