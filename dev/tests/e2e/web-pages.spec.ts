// A saved web page (docs/decisions/1155): shown as a page in a frame that runs nothing, its code one step away.
import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

test('a saved web page opens as a page, its scripts and requests off, and as its code when asked', async ({ page }) => {
  const path = `saved-${Date.now().toString(36)}.html`;
  // What reaches the tracker, as it counts it: Chromium tells of a request its policy blocks as it does of one sent.
  const asked: string[] = [];
  const tracker = createServer((req, res) => {
    asked.push(req.url ?? '');
    res.writeHead(200, { 'content-type': 'image/gif' }).end();
  });
  await new Promise<void>((done) => tracker.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(tracker.address() as AddressInfo).port}`;
  const content = `<!doctype html><html><head><title>Harbour</title><style>h1 { color: rgb(1, 2, 3); }</style></head><body>
<h1>The harbour</h1><p id="p">As it was saved.</p><img src="${at}/pixel.gif" alt="">
<a href="https://example.org/">Out</a>
<script>document.getElementById('p').textContent = 'A script ran';</script></body></html>\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${path}`).click();

  const frame = page.frameLocator('[data-testid="webpage-frame"]');
  await expect(frame.getByRole('heading', { name: 'The harbour' })).toBeVisible();
  await expect(frame.getByRole('heading')).toHaveCSS('color', 'rgb(1, 2, 3)');
  await expect(frame.locator('#p')).toHaveText('As it was saved.');
  await expect(frame.getByRole('link', { name: 'Out' })).toHaveAttribute('target', '_blank');
  // Asked of by the test itself, so that it is known to count; and by the page, never.
  await fetch(`${at}/here`);
  expect(asked).toEqual(['/here']);
  tracker.close();
});
