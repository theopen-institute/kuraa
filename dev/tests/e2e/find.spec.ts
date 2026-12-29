// Finding your way in a document: ⌘F finds and replaces (replacing is ordinary
// editing, so the other person sees it), ⌥⌘O shows the outline, following the
// document, and a file's conflict count opens it at its first conflict.
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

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

const MAC = process.platform === 'darwin';
const MOD = MAC ? 'Meta' : 'Control';
/** Find's marks: every match, the selected one too. */
const MATCH = '.ProseMirror-search-match, .ProseMirror-active-search-match';

const create = async (path: string, content: string) => {
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  expect(res.status).toBe(201);
};

test('find and replace in the document, seen by everyone', async ({ browser }) => {
  const path = `find-${Date.now().toString(36)}.md`;
  await create(path, '# Tides\n\nThe tide came in. The Tide went out.\n\nNo tide today.\n');
  const open = async (name: string) => {
    const page = await (await ownContext(browser)).newPage();
    page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
    await page.goto(`/?token=${E2E.token}&name=${name}`);
    await page.getByTestId(`file:${path}`).click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    return page;
  };
  const ada = await open('Ada');
  const bo = await open('Bo');
  // The caret at the start, so the first match is the one found first (a click's caret lands where each browser puts it).
  // ProseMirror takes the click's caret from the browser a moment later: ⌘↑ before then would be undone by it.
  await ada.getByTestId('editor').locator('p').first().click();
  await ada.waitForTimeout(100);
  await ada.keyboard.press(KEYS.docStart);
  await ada.waitForTimeout(100);
  await ada.keyboard.press(`${MOD}+f`);
  const bar = ada.getByTestId('find-bar');
  await expect(bar).toBeVisible();
  await ada.getByTestId('find-input').fill('tide');
  await expect(ada.getByTestId('find-count')).toHaveText('1 of 4');
  await expect(ada.getByTestId('editor').locator(MATCH)).toHaveCount(4);
  await ada.getByTestId('find-case').click();
  await expect(ada.getByTestId('find-count')).toHaveText(/of 2$/);
  await ada.getByTestId('find-case').click();
  await ada.keyboard.press('Enter');
  await expect(ada.getByTestId('find-count')).toHaveText('2 of 4');
  await ada.keyboard.press('Shift+Enter');
  await expect(ada.getByTestId('find-count')).toHaveText('1 of 4');

  await ada.getByTestId('find-toggle-replace').click();
  await ada.getByTestId('replace-input').fill('sea');
  await ada.getByTestId('replace-one').click(); // the match the cursor is on
  await expect(ada.getByTestId('find-count')).toHaveText(/of 3$/);
  await ada.getByTestId('replace-all').click();
  await expect(ada.getByTestId('find-count')).toHaveText('None');
  await expect(bo.getByTestId('editor')).toContainText('The sea came in. The sea went out.');
  await expect(bo.getByTestId('editor')).toContainText('No sea today.');
  await ada.keyboard.press('Escape');
  await expect(bar).toBeHidden();
  await expect(ada.getByTestId('editor').locator(MATCH)).toHaveCount(0);

  const file = join(E2E.dir, path);
  await expect.poll(() => readFileSync(file, 'utf8'), { timeout: 10_000 }).toContain('No sea today.');
  expect(readFileSync(file, 'utf8')).toContain('# seas\n');
});

test('replacing changes the words found, after a letter whose lower case is longer; nothing stays marked once the bar is gone (0136)', async ({ page }) => {
  const path = `find-fold-${Date.now().toString(36)}.md`;
  await create(path, 'İstanbul’da İyi: the Tide came in.\n\nNo tide today.\n');
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await editor.locator('p').first().click();
  await page.keyboard.press(`${MOD}+f`);
  await page.getByTestId('find-input').fill('tide');
  await expect(editor.locator(MATCH)).toHaveText(['Tide', 'tide']);

  // Source shown with the bar open (the bar is over the menu's button here: by the keyboard): the bar goes, and what it marked with it.
  await page.getByTestId('document-menu-button').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('toggle-source').click();
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-source').click();
  await expect(editor).toBeVisible();
  await expect(editor.locator(MATCH)).toHaveCount(0);

  await page.keyboard.press(`${MOD}+f`);
  await page.getByTestId('find-input').fill('tide');
  await page.getByTestId('find-toggle-replace').click();
  await page.getByTestId('replace-input').fill('sea');
  await page.getByTestId('replace-all').click();
  await expect(editor.locator('p').first()).toHaveText('İstanbul’da İyi: the sea came in.');
  await expect(editor.locator('p').nth(1)).toHaveText('No sea today.');
});

test('going to a match brings it into sight', async ({ page }) => {
  const path = `find-far-${Date.now().toString(36)}.md`;
  await create(path, `# Far\n\nA heron here.\n\n${'Words and more words. '.repeat(900)}\n\nA heron there.\n`);
  await page.goto(`/?token=${E2E.token}&name=Finder`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await editor.locator('p').first().click();
  await page.waitForTimeout(100);
  await page.keyboard.press(KEYS.docStart);
  await page.waitForTimeout(100);
  await page.keyboard.press(`${MOD}+f`);
  await page.getByTestId('find-input').fill('heron');
  await expect(page.getByTestId('find-count')).toHaveText('1 of 2');
  const active = editor.locator('.ProseMirror-active-search-match');
  // The cursor is in the bar's field, where ProseMirror's own scrolling to the selection does nothing (1078).
  await page.getByTestId('find-next').click();
  await expect(page.getByTestId('find-count')).toHaveText('2 of 2');
  await expect(active).toBeInViewport();
  await page.keyboard.press('Shift+Enter');
  await expect(page.getByTestId('find-count')).toHaveText('1 of 2');
  await expect(active).toBeInViewport();
});

test('the outline lists the headings, follows the document and goes to them', async ({ page }) => {
  const path = `outline-${Date.now().toString(36)}.md`;
  await create(path, `# Introduction\n\n${'Words. '.repeat(400)}\n\n## Methods\n\n${'More words. '.repeat(400)}\n\n## Results\n\nSome.\n`);
  await page.goto(`/?token=${E2E.token}&name=Outliner`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await editor.locator('h1:not(.editor-title)').click();
  await page.keyboard.press(`${MOD}+Alt+o`);
  const outline = page.getByTestId('outline');
  // stale-specs: Introduction is a heading of the test's own document
  await expect(outline.locator('button.outline-entry')).toHaveText(['Introduction', 'Methods', 'Results']);
  await outline.getByTestId('outline:Results').click();
  await expect(editor.locator('h2', { hasText: 'Results' })).toBeInViewport();
  await page.keyboard.type(' and discussion');
  await expect(outline.getByTestId('outline:Results and discussion')).toHaveClass(/current/);
  await page.keyboard.press(`${MOD}+Alt+o`);
  await expect(outline).toBeHidden();

  // From the menu too.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-outline').click();
  await expect(outline).toBeVisible();
});

test('a file’s conflict count opens it at the first conflict, labelled by who and when', async ({ page }) => {
  const head = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: E2E.dir, encoding: 'utf8' }).trim();
  const version = (by: string, text: string) => `::: {.version by="${by}" commit="${head}"}\n${text}\n:::`;
  const conflict = (a: string, b: string) => `:::: {.conflict}\n${version('Ada', a)}\n\n${version('Bo', b)}\n::::`;
  const path = `conflicted-${Date.now().toString(36)}.md`;
  await create(path, `# Notes\n\n${'Filler. '.repeat(500)}\n\n${conflict('First A.', 'First B.')}\n\n${'Filler. '.repeat(500)}\n\n${conflict('Second A.', 'Second B.')}\n`);
  await page.goto(`/?token=${E2E.token}&name=Navigator`);
  await page.getByTestId(`conflicts:${path}`).click();
  const editor = page.getByTestId('editor');
  await expect(page.getByTestId('status')).toContainText('Connected');
  const conflicts = editor.getByTestId('conflict');
  await expect(conflicts.first()).toBeInViewport();
  await expect(conflicts.first().getByTestId('conflict-by').first()).toHaveText(/^Ada, .+ at .+/);
  // The next one, and round to the first again (F8; it was ⌥⌘N before 0156).
  await page.keyboard.press('F8');
  await expect(conflicts.nth(1)).toBeInViewport();
  await page.keyboard.press('F8');
  await expect(conflicts.first()).toBeInViewport();
});
