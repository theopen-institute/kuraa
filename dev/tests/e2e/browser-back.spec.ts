// The browser's own Back and Forward (docs/decisions/0395-the-browsers-back-through-places-seen.md): through the
// places seen in this window, across tabs, the tabs' own ‹ › agreeing; out of Kuraa only past the first; a place
// whose file is gone passed over.
import { expect, test } from '@playwright/test';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });

test('Back and Forward go through the places seen, across tabs, and leave Kuraa only past the first', async ({ page }) => {
  const folder = `trail-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  expect((await doc(`${folder}/d.md`, 'Dunes', 'Sand to the horizon.')).status).toBe(201);
  // A page before Kuraa's to go back to: a new tab's blank one is not kept in its history by every browser (Firefox).
  await page.goto('/apple-touch-icon.png');
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const title = page.getByTestId('pane').first().locator('h1.editor-title');

  // Arrival, then Boats in its place, Cliffs in a tab of its own, Boats's tab shown again, Dunes in its place.
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(title).toHaveText('Arrival');
  const kuraa = page.url();
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect(title).toHaveText('Boats');
  await page.getByTestId(`file:${folder}/c.md`).click({ modifiers: ['ControlOrMeta'] });
  await expect(title).toHaveText('Cliffs');
  await page.getByTestId(`tab:${folder}/b.md`).click();
  await expect(title).toHaveText('Boats');
  await page.getByTestId(`file:${folder}/d.md`).click();
  await expect(title).toHaveText('Dunes');
  // The address is the same throughout: what is open is not in it.
  expect(page.url()).toBe(kuraa);

  // Back through each, the tab switched as it was.
  await page.goBack();
  await expect(title).toHaveText('Boats');
  await page.goBack();
  await expect(title).toHaveText('Cliffs');
  await page.goBack();
  await expect(title).toHaveText('Boats');
  await page.goBack();
  await expect(title).toHaveText('Arrival');
  // The tab's own way agrees: forward to Boats, then Dunes.
  await expect(page.getByTestId('pane-forward')).toBeEnabled();
  await expect(page.getByTestId('pane-back')).toBeDisabled();

  // Forward again, the same way.
  await page.goForward();
  await expect(title).toHaveText('Boats');
  await page.goForward();
  await expect(title).toHaveText('Cliffs');

  // A place whose file is gone is passed over: Cliffs deleted, Back from Boats goes past it, and past Boats before it,
  // shown already, to Arrival.
  await page.goForward();
  await expect(title).toHaveText('Boats');
  await page.goForward();
  await expect(title).toHaveText('Dunes');
  expect((await api(`/api/files?path=${encodeURIComponent(`${folder}/c.md`)}`, { method: 'DELETE' })).ok).toBe(true);
  await expect(page.getByTestId(`file:${folder}/c.md`)).toHaveCount(0);
  await page.goBack();
  await expect(title).toHaveText('Boats');
  await page.goBack();
  await expect(title).toHaveText('Arrival');
  await expect(page.getByTestId(`tab:${folder}/c.md`)).toHaveCount(0);

  // Past the first place: out of Kuraa, to the page before it.
  await page.goBack();
  await expect(page).toHaveURL(/\/apple-touch-icon\.png$/);
  // And Forward back into it, where it was.
  await page.goForward();
  await expect(title).toHaveText('Arrival');
});

test('Back with Settings open goes out of the page shown in it, then closes it, before it goes to the place seen before (1149)', async ({ page }) => {
  const folder = `trail-set-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  await page.goto('/apple-touch-icon.png');
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const title = page.getByTestId('pane').first().locator('h1.editor-title');
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(title).toHaveText('Arrival');
  await page.getByTestId(`file:${folder}/b.md`).click();
  await expect(title).toHaveText('Boats');

  // A component's page in Settings: back to the list of them, then Settings closed, the document behind as it was.
  const settings = page.getByTestId('settings-window');
  await page.getByTestId('sidebar-settings').click();
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId('open-component-code').click();
  await expect(settings.getByTestId('subpanel-back')).toBeVisible();
  await page.goBack();
  await expect(settings.getByTestId('subpanel-back')).toHaveCount(0);
  await expect(settings).toBeVisible();
  await page.goBack();
  await expect(settings).toHaveCount(0);
  await expect(title).toHaveText('Boats');
  await page.goBack();
  await expect(title).toHaveText('Arrival');
  await page.goForward();
  await expect(title).toHaveText('Boats');

  // Closed by Escape: what was added for it is passed over, and Back goes to the place seen before at once.
  await page.getByTestId('sidebar-settings').click();
  await page.getByTestId('settings-tab-components').click();
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await page.goBack();
  await expect(title).toHaveText('Arrival');
});
