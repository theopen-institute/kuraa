// One text (docs/decisions/0148-a-folder-as-one-text.md): a folder's documents, all
// through it, as one text in the main area, each written in where it stands (the
// core's own editor, `mountEditor`), saved to its own file; ↓ at the end of one
// goes on into the next one's title, ↑ from a title back to the end of the one
// before; a document opened on its own from it.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHub } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { E2E, KEYS } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const readIn = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : '');
/** The document the focus is in, among the sections, and whether it is in its title. */
const focusIn = (page: Page) => page.evaluate(() => {
  const a = document.activeElement as HTMLElement | null;
  return { path: a?.closest<HTMLElement>('[data-onetext]')?.dataset.path ?? null, title: !!a?.closest('.editor-title') };
});

test('a folder as one text: its documents as one text, each written in where it stands; the arrows go on from one into the next', async ({ page }) => {
  const folder = `onetext-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/coast/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));

  // The folder shown, and its Text view chosen among its views.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('cork-view:onetext:text').click();
  const view = page.getByTestId('one-text');
  await expect(view).toBeVisible();
  await expect(page.getByTestId('one-text-title')).toHaveText(folder);
  await expect(page.getByTestId('one-text-summary')).toHaveText('3 documents');
  // In the tree's order: the folder by a heading, its document after; then the folder's own, by title.
  const sections = await view.locator('[data-testid^="one-text:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!.slice('one-text:'.length)));
  expect(sections).toEqual([`${folder}/coast`, `${folder}/coast/c.md`, `${folder}/a.md`, `${folder}/b.md`]);
  const a = page.getByTestId(`one-text:${folder}/a.md`);
  const b = page.getByTestId(`one-text:${folder}/b.md`);
  await expect(a.locator('h1.editor-title')).toHaveText('Arrival');
  await expect(a).toContainText('We came by sea.');
  await expect(b).toContainText('Little ones in the harbour.');

  // Written in where it stands: saved to its own file (once it may be typed in).
  await expect(b.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await b.getByText('Little ones in the harbour.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Blue and red.');
  await expect.poll(() => readIn(`${folder}/b.md`), { timeout: 15_000 }).toContain('Little ones in the harbour. Blue and red.');
  expect(readIn(`${folder}/a.md`)).not.toContain('Blue and red.');

  // The window's ⋯ menu, its word count with it, is about the document written in (1155), then the next one.
  const menuWords = async () => {
    await page.getByTestId('document-menu-button').click();
    const text = await page.getByTestId('words-footer').innerText();
    await page.keyboard.press('Escape');
    return text;
  };
  await expect.poll(menuWords).toMatch(/^Word count: 8 /);
  await expect(a.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await a.getByText('We came by sea.').click();
  await expect.poll(menuWords).toMatch(/^Word count: 4 /);

  // ↓ at the end of one: into the next one's title. ↑ from a title: to the end of the one before.
  await expect(a.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await a.getByText('We came by sea.').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focusIn(page)).toEqual({ path: `${folder}/b.md`, title: true });
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => focusIn(page)).toEqual({ path: `${folder}/a.md`, title: false });
  await page.keyboard.type(' At dawn.');
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toContain('We came by sea. At dawn.');

  // The page alone (1131): ⌥⌘P from the text, the line being written kept at one height, the text still written in; Escape leaves.
  await page.keyboard.press('ControlOrMeta+Alt+p');
  await expect(page.locator('.app')).toHaveClass(/\bpage-alone\b/);
  await expect(view).toBeVisible();
  await page.keyboard.type(' Slowly.');
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toContain('At dawn. Slowly.');
  await page.keyboard.press('Escape');
  await expect(page.locator('.app')).not.toHaveClass(/\bpage-alone\b/);
  await expect(view).toBeVisible();

  // A document opened on its own, from its section.
  await b.hover();
  await page.getByTestId(`one-text-open:${folder}/b.md`).click();
  await expect(view).toHaveCount(0);
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('Boats');
});

test('shown again before the host has said which components are on, a folder as one text has its editors once it has (1097)', async ({ page }) => {
  // On a hub, as the app has: it says which components of yours are on, One text among them, before the workspace's host does.
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-onetext-'));
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(base, 'app', 'workspaces.json'),
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: standardFeatures, manifests: standardManifests, timings: { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 } },
  });
  try {
    const { id } = await hub.hub.create('Notes');
    const made = await fetch(`${hub.url}/w/${id}/api/files`, {
      method: 'POST',
      headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ path: 'trip/a.md', content: '---\ntitle: Arrival\n---\n\nWe came by sea.\n' }),
    });
    expect(made.status).toBe(201);
    await page.goto(`${hub.url}/?token=${hub.token}&name=Writer`);
    await page.getByTestId('folder:trip').click();
    await page.getByTestId('cork-view:onetext:text').click();
    const a = page.getByTestId('one-text:trip/a.md');
    await expect(a).toContainText('We came by sea.');

    // The page loaded again with nothing kept of how it was left (1100: as a server's page is, or one first loaded), the
    // host's answer held back: the view, yours, is drawn, the workspace's text editor not yet on.
    await page.addInitScript(() => {
      for (const key of Object.keys(localStorage)) if (key.includes('kuraa:last-answers')) localStorage.removeItem(key);
    });
    let answer = () => {};
    const held = new Promise<void>((r) => (answer = r));
    await page.route((url) => url.pathname === `/w/${id}/api/features`, async (route) => {
      await held;
      await route.continue();
    });
    await page.reload();
    await expect(a).toContainText('Arrival');
    await expect(a.locator('.ProseMirror')).toHaveCount(0);
    answer();
    await expect(a).toContainText('We came by sea.');
    await expect(a.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  } finally {
    await hub.close();
    rmSync(base, { recursive: true, force: true });
  }
});

test('files chosen in the tree with ⇧⌘ (Shift+Ctrl) and Shift, and from the keyboard, are one text together (0150, 0192)', async ({ page }) => {
  const folder = `chosen-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', 'High and white.')).status).toBe(201);
  expect((await doc(`${folder}/sub/d.md`, 'Dunes', 'Sand.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const row = (p: string) => page.getByTestId(`file:${p}`);
  const shown = () => page.locator('[data-testid^="one-text:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!.slice('one-text:'.length)));
  const chosenRows = () => page.locator('.files-tree .files-chosen').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path));

  // One open; ⇧⌘-click (Shift+Ctrl elsewhere) another: both, as one text, the rows marked.
  await row(`${folder}/a.md`).click();
  await row(`${folder}/c.md`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await expect(page.getByTestId('one-text-title')).toHaveText('2 chosen');
  // Shown as one text, the first of the views that take files chosen together (writing's, before the graph's, 0572).
  await expect(page.locator('[data-testid^="one-text-view:"]').first()).toHaveAttribute('data-testid', 'one-text-view:onetext:text');
  await expect(page.getByTestId('one-text-view:onetext:text')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(shown).toEqual([`${folder}/a.md`, `${folder}/c.md`]);
  await expect(page.getByTestId(`one-text:${folder}/c.md`)).toContainText('High and white.');
  await expect.poll(chosenRows).toEqual([`${folder}/a.md`, `${folder}/c.md`]);

  // Shift-click: the range from the row last chosen, in the tree's order.
  await row(`${folder}/a.md`).click({ modifiers: ['Shift'] });
  await expect.poll(shown).toEqual([`${folder}/a.md`, `${folder}/b.md`, `${folder}/c.md`]);
  // A folder chosen too: with all that is in it, under its heading.
  await page.getByTestId(`folder:${folder}/sub`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await expect.poll(shown).toEqual([`${folder}/sub`, `${folder}/sub/d.md`, `${folder}/a.md`, `${folder}/b.md`, `${folder}/c.md`]);
  await expect(page.getByTestId('one-text-title')).toHaveText('4 chosen');

  // A plain click: that one alone, opened; none chosen.
  await row(`${folder}/b.md`).click();
  await expect(page.getByTestId('one-text')).toHaveCount(0);
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('Boats');
  await expect.poll(chosenRows).toEqual([]);

  // From the keyboard: Shift+↓ takes the range on to the row below.
  await page.locator(`[role="treeitem"][data-path="${folder}/b.md"]`).focus();
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(shown).toEqual([`${folder}/b.md`, `${folder}/c.md`]);
});

test('found and replaced in all the documents shown, by one bar, those far down given their editors as they are gone to (1115)', async ({ page }) => {
  const folder = `found-${Date.now().toString(36)}`;
  const filler = 'Words and more words. '.repeat(900);
  expect((await doc(`${folder}/a.md`, 'Arrival', `A heron here.\n\n${filler}`)).status).toBe(201);
  // Enough between them that those after are not near the screen while no editor is made: each is its title's height then.
  for (let i = 10; i < 22; i++) expect((await doc(`${folder}/b${i}.md`, `Boats ${i}`, filler)).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Cliffs', `Two herons there.\n\n${filler}`)).status).toBe(201);
  expect((await doc(`${folder}/d.md`, 'Dunes', 'One heron more.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('cork-view:onetext:text').click();
  const at = (name: string) => page.getByTestId(`one-text:${folder}/${name}.md`);
  await expect(at('a').locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  // Before anything in it is clicked (1116): ⌘F opens the bar all the same.
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByTestId('find-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
  await at('a').getByText('A heron here.').click();
  await page.keyboard.press(KEYS.lineStart);
  await page.keyboard.press('ControlOrMeta+f');
  await page.getByTestId('find-input').fill('heron');
  // Counted over them all, the ones far down by their text: no editor is made for them.
  const count = page.getByTestId('find-count');
  await expect(count).toHaveText('1 of 3');
  await expect(at('c').locator('.ProseMirror')).toHaveCount(0);

  // On into the next document with one, its editor made, the match in sight and the bar still there; and round.
  const active = page.locator('.ProseMirror-active-search-match');
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('2 of 3');
  // Still, once the documents before it are drawn, each far taller than its title.
  await expect(at('b21').locator('.ProseMirror')).toContainText('Words');
  await expect(at('c').locator('.ProseMirror-active-search-match')).toBeInViewport();
  await expect(active).toHaveCount(1);
  await expect(page.getByTestId('find-bar')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('3 of 3');
  await expect(at('d').locator('.ProseMirror-active-search-match')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('1 of 3');
  await expect(at('a').locator('.ProseMirror-active-search-match')).toBeInViewport();

  // ⌘F in another of them: the same bar, found on from there.
  await page.keyboard.press('Shift+Enter');
  await expect(count).toHaveText('3 of 3');
  await at('d').getByText('One heron more.').click();
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByTestId('find-bar')).toHaveCount(1);
  await expect(page.getByTestId('find-input')).toBeFocused();

  // All replaced, asked first; each document's own undo takes its own back, and no other's.
  await page.getByTestId('find-toggle-replace').click();
  await page.getByTestId('replace-input').fill('gull');
  await page.getByTestId('replace-all').click();
  await expect(page.getByTestId('ask')).toContainText('Replace 3 matches in 3 documents?');
  await page.getByTestId('ask').getByRole('button', { name: 'Replace all' }).click();
  await expect(count).toHaveText('None');
  await expect.poll(() => ['a', 'c', 'd'].map((n) => /[a-z]+ gulls? [a-z]+/i.exec(readIn(`${folder}/${n}.md`))?.[0]), { timeout: 15_000 }).toEqual(['A gull here', 'Two gulls there', 'One gull more']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
  await at('d').getByText('One gull more.').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(at('d')).toContainText('One heron more.');
  await expect.poll(() => readIn(`${folder}/d.md`), { timeout: 15_000 }).toContain('One heron more.');
  expect(readIn(`${folder}/c.md`)).toContain('Two gulls there.');
});

test('a seam between two documents: Join makes them one, the one below added to the one above (0192)', async ({ page }) => {
  // Join is Documents in documents' (subdocuments), off by default (0371): on for this test, off again after it.
  const turn = async (on: boolean) =>
    expect((await api('/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Writer', email: 'w@example.org', color: '#3366aa' } }) })).status).toBe(200);
  await turn(true);
  try {
    await seamJoined(page);
  } finally {
    await turn(false);
  }
});

async function seamJoined(page: Page) {
  const folder = `seam-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Little ones in the harbour.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('cork-view:onetext:text').click();
  const a = page.getByTestId(`one-text:${folder}/a.md`);
  const b = page.getByTestId(`one-text:${folder}/b.md`);
  await expect(a.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await expect(b).toContainText('Little ones in the harbour.');
  // None above the first; above the second, Join, as the seam is pointed at.
  await expect(page.getByTestId(`one-text-seam:${folder}/a.md`)).toHaveCount(0);
  await b.hover();
  await page.getByTestId(`seam-join:${folder}/b.md`).click();
  await page.getByTestId('ask').getByRole('button', { name: 'Merge' }).click();
  await expect.poll(() => existsSync(join(E2E.dir, `${folder}/b.md`))).toBe(false);
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toMatch(/We came by sea\.\n\n# Boats\n\nLittle ones in the harbour\./);
  await expect(b).toHaveCount(0);
  await expect(a).toContainText('Little ones in the harbour.');
}

test('the formatting bar over the documents is the one’s written in; those far down the folder let go of their editors, and have them again where they were (1156)', async ({ page }) => {
  const folder = `barred-${Date.now().toString(36)}`;
  const filler = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} of many words, and many more words after them.`).join('\n\n');
  for (let i = 10; i < 20; i++) expect((await doc(`${folder}/b${i}.md`, `Boats ${i}`, filler)).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('cork-view:onetext:text').click();
  const at = (n: number) => page.getByTestId(`one-text:${folder}/b${n}.md`);
  const bar = page.getByTestId('one-text').getByTestId('format-bar-top');
  await expect(at(10).locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await expect(bar).toBeVisible();
  // The second written in, its words made bold by the bar: the bar is its own now, and one alone.
  await at(11).getByText('Paragraph 0 of').dblclick();
  await expect(bar).toHaveCount(1);
  await bar.getByTestId('format-bar:bold').click();
  await expect.poll(() => readIn(`${folder}/b11.md`), { timeout: 15_000 }).toContain('**');
  expect(readIn(`${folder}/b10.md`)).not.toContain('**');
  // To the end a part at a time: the first, only read, is let go of, its room kept; the one written in is not.
  const last = at(19);
  for (let n = 12; n < 20; n++) {
    await at(n).scrollIntoViewIfNeeded();
    await expect(at(n).locator('.ProseMirror')).toBeVisible();
  }
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await expect(at(10).locator('.ProseMirror')).toHaveCount(0);
  await expect(at(11).locator('.ProseMirror')).toHaveCount(1);
  expect((await at(10).boundingBox())!.height).toBeGreaterThan(800);
  await expect(bar).toBeInViewport();
  // Back: it has its editor again, and nothing has moved.
  await at(10).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await expect(at(10).locator('.ProseMirror[contenteditable="true"]')).toContainText('Paragraph 39 of');
});
