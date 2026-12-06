// Past versions: labelled by date and people (the commit behind Details),
// compared with the document now, and restored as an edit that everyone sees
// and that can be undone.
import { expect, test, type Browser, type Page, type BrowserContext } from '@playwright/test';
import { E2E } from './env.js';

// Contexts a test opens are closed when it ends: left open, each keeps a page connected to the host for the rest of the run.
const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});
async function ownContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  contexts.push(context);
  return context;
}

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function open(browser: Browser, name: string, path: string): Promise<Page> {
  const page = await (await ownContext(browser)).newPage();
  await page.goto(`/?token=${E2E.token}&name=${name}&email=${name.toLowerCase()}%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  return page;
}

test('a past version is compared with now, and restored as an edit everyone sees and can undo', async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const path = `runs/versions-${stamp}.md`;
  // A text of its own, like no other here: git follows a new file's history into any file much like it (--follow finds
  // copies), and this one's history is to be its own. As it was made (with the id it was given, 0182), to restore.
  const text = `---\ntitle: Versions ${stamp}\n---\n\n# Harbour wall ${stamp}\n\nGulls on the breakwater ${stamp}.\n\nLight rain all morning.\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: text }) })).status).toBe(201);
  const made = await (await api(`/api/files?path=${encodeURIComponent(path)}`)).text();
  const ada = await open(browser, 'Ada', path);
  const bo = await open(browser, 'Bo', path);

  // An edit, committed after a moment without typing.
  await ada.getByTestId('editor').locator('p', { hasText: 'Light rain' }).click();
  await ada.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await ada.keyboard.type(' Clearer by noon.');
  await expect(ada.getByTestId('editor')).toContainText('Clearer by noon.');
  await expect.poll(async () => (await (await api(`/api/history?path=${encodeURIComponent(path)}`)).json() as { commits: unknown[] }).commits.length, { timeout: 15_000 }).toBe(2);

  await ada.getByTestId('document-menu-button').click();
  await ada.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' }).click();
  const entries = ada.getByTestId('history').locator('li');
  await expect(entries).toHaveCount(2);
  // People and times, not commit ids.
  await expect(entries.first()).toContainText('Ada');
  await expect(ada.getByTestId('history')).not.toContainText(/\b[0-9a-f]{7}\b/);
  await entries.last().click();
  const past = ada.getByTestId('past-version');
  await expect(past).toContainText('Light rain all morning.');
  await expect(past.getByTestId('past-hash')).toBeHidden();
  await past.getByText('Details').click();
  await expect(past.getByTestId('past-hash')).toBeVisible();
  await past.getByText('Details').click();

  // Compared with now: the paragraph that changed, with the words added marked.
  await past.getByTestId('compare-now').click();
  const changed = past.getByTestId('compare-changed');
  await expect(changed).toHaveCount(1);
  await expect(changed.locator('ins')).toContainText('Clearer by noon');
  await expect(changed).toContainText('Light rain all morning.');
  await past.getByTestId('compare-now').click();
  await expect(past.getByTestId('compare')).toHaveCount(0);

  // Restored, after saying what it does; Bo sees it.
  await past.getByTestId('restore-version').click();
  await expect(ada.getByTestId('ask')).toContainText('Everyone editing it will see the change');
  await ada.getByTestId('ask').getByRole('button', { name: 'Restore' }).click();
  await expect(past).toHaveCount(0);
  await expect(ada.getByTestId('notice')).toContainText('Restored the version of');
  await expect(ada.getByTestId('editor')).not.toContainText('Clearer by noon.');
  await expect(bo.getByTestId('editor')).not.toContainText('Clearer by noon.');
  await expect.poll(async () => (await api(`/api/files?path=${encodeURIComponent(path)}`)).text(), { timeout: 10_000 }).toBe(made);

  // An edit like any other: undo brings the newer text back.
  await ada.getByTestId('editor').locator('h1:not(.editor-title)').click();
  await ada.keyboard.press(`${MOD}+z`);
  await expect(ada.getByTestId('editor')).toContainText('Clearer by noon.');
  await expect(bo.getByTestId('editor')).toContainText('Clearer by noon.');
});

test('a link clicked in a past version does not take the page away from the app', async ({ browser }) => {
  const path = `runs/versions-link-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# Linked\n\nSee the [minutes](minutes.md) of the day.\n' }) })).status).toBe(201);
  const ada = await open(browser, 'Ada', path);
  await ada.getByTestId('document-menu-button').click();
  await ada.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' }).click();
  await ada.getByTestId('history').locator('li').first().click();
  const past = ada.getByTestId('past-version');
  await expect(past).toContainText('of the day.');
  const before = ada.url();
  await past.locator('a', { hasText: 'minutes' }).click();
  // Still the app, at the same address, the version still shown: the browser did not follow the link.
  await ada.waitForTimeout(500);
  expect(ada.url()).toBe(before);
  await expect(past).toContainText('of the day.');
  await expect(ada.getByTestId('status')).toContainText('Connected');
});

test('a version restored from before the document had its id keeps the id it has now, which links name it by (0182)', async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const path = `runs/versions-id-${stamp}.md`;
  const id = `v${stamp}`.slice(0, 8);
  // Made without a header (so with no id), then given one, as a link to it would: its first version has none.
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `# Breakwater ${stamp}\n\nCold at dawn.\n` }) })).status).toBe(201);
  const given = await api('/api/documents/header', { method: 'POST', body: JSON.stringify({ path, fields: { 'kuraa-document-id': id }, by: { name: 'Ada', email: 'ada@example.org', color: '#d33' } }) });
  expect(given.status).toBe(200);
  const ada = await open(browser, 'Ada', path);
  await ada.getByTestId('document-menu-button').click();
  await ada.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' }).click();
  const entries = ada.getByTestId('history').locator('li');
  await expect(entries).toHaveCount(2);
  await entries.last().click();
  const past = ada.getByTestId('past-version');
  await expect(past).toContainText('Cold at dawn.');
  await past.getByTestId('restore-version').click();
  await ada.getByTestId('ask').getByRole('button', { name: 'Restore' }).click();
  await expect(past).toHaveCount(0);
  // The version as it was, the id kept.
  await expect.poll(async () => (await api(`/api/files?path=${encodeURIComponent(path)}`)).text(), { timeout: 10_000 }).toBe(`---\nkuraa-document-id: ${id}\n---\n\n# Breakwater ${stamp}\n\nCold at dawn.\n`);
});
