// Documents in documents (docs/decisions/0147-documents-in-documents.md): a
// folder with text of its own is one row in the file tree, its text's title,
// opening its text; New document inside a document; a document dropped onto
// another (the tree's files.rows, 0146); Split at cursor and Merge with next.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const doc = (path: string, title: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
const on = (p: string) => existsSync(join(E2E.dir, p));
const readIn = (p: string) => (on(p) ? readFileSync(join(E2E.dir, p), 'utf8') : '');
const open = (page: Page) => page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);

// Off by default (0371): on for these tests, off again for the specs after them.
const turn = async (on: boolean) =>
  expect((await api('/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on, by: { name: 'Writer', email: 'w@example.org', color: '#3366aa' } }) })).status).toBe(200);
test.beforeAll(() => turn(true));
test.afterAll(() => turn(false));

test('a folder with text of its own is one row, its text’s title; New document inside makes a document one', async ({ page }) => {
  const folder = `subdocs-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/part/index.md`, 'Part One', 'It began at sea.')).status).toBe(201);
  expect((await doc(`${folder}/part/arrival.md`, 'Arrival', 'We came.')).status).toBe(201);
  expect((await doc(`${folder}/scene.md`, 'Scene', 'A scene.')).status).toBe(201);
  await open(page);

  // The folder shows as its text: its title, opening the text; the text is not among what is in it.
  const part = page.getByTestId(`folder-text:${folder}/part`);
  await expect(part).toHaveText('Part One');
  await expect(page.getByTestId(`file:${folder}/part/arrival.md`)).toBeVisible();
  await expect(page.getByTestId(`file:${folder}/part/index.md`)).toHaveCount(0);
  await part.click();
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('Part One');
  await expect(page.getByTestId('editor')).toContainText('It began at sea.');
  await expect(page.locator(`[role="treeitem"][data-path="${folder}/part"]`)).toHaveClass(/\bfiles-selected\b/);

  // New document inside: the scene becomes its folder's text, in its place, and a new document is begun in it.
  await page.getByTestId(`file:${folder}/scene.md`).click({ button: 'right' });
  await page.getByTestId('context:new-inside').click();
  await expect.poll(() => on(`${folder}/scene/index.md`)).toBe(true);
  expect(on(`${folder}/scene.md`)).toBe(false);
  await expect(page.getByTestId(`folder-text:${folder}/scene`)).toHaveText('Scene');
  const title = page.getByTestId('editor').locator('h1.editor-title');
  // The cursor in its text (0303): written first, then the title.
  await expect(page.getByTestId('editor')).toBeFocused();
  await page.keyboard.type('Words inside.');
  await title.click();
  await page.keyboard.type('Inside it');
  // Made in the scene's folder (named from its title once it is left, 0056).
  const inScene = () => readdirSync(join(E2E.dir, folder, 'scene')).filter((n) => n !== 'index.md' && n.endsWith('.md')).map((n) => readIn(`${folder}/scene/${n}`)).join('\n');
  await expect.poll(inScene, { timeout: 15_000 }).toContain('Words inside.');
  await expect.poll(inScene).toContain('title: Inside it');
});

test('a document in a document shows the documents it is in, each opened when clicked (0574)', async ({ page }) => {
  const folder = `subcrumbs-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/book/index.md`, 'The Book', 'All of it.')).status).toBe(201);
  expect((await doc(`${folder}/book/part/index.md`, 'Part One', 'It began at sea.')).status).toBe(201);
  expect((await doc(`${folder}/book/part/scene.md`, 'Scene', 'A scene.')).status).toBe(201);
  expect((await doc(`${folder}/loose.md`, 'Loose', 'In no document.')).status).toBe(201);
  await open(page);
  const title = page.getByTestId('editor').locator('h1.editor-title');
  const crumbs = page.getByTestId('document-crumbs');

  // A document in a plain folder has none, as before (0167).
  await page.getByTestId(`file:${folder}/loose.md`).click();
  await expect(title).toHaveText('Loose');
  await expect(crumbs).toHaveCount(0);

  // Two documents deep: the plain folder above them by its name, the documents by their titles.
  await page.getByTestId(`file:${folder}/book/part/scene.md`).click();
  await expect(title).toHaveText('Scene');
  await expect(crumbs).toHaveText(`${folder}›The Book›Part One`);
  // The Book's icon (0413) beside its name, once it has one.
  expect(readIn(`${folder}/book/index.md`)).toContain('title: The Book');
  writeFileSync(join(E2E.dir, folder, 'book/index.md'), readIn(`${folder}/book/index.md`).replace('title: The Book', 'title: The Book\nicon: 🌊'));
  await expect(crumbs).toHaveText(`${folder}›🌊The Book›Part One`, { timeout: 15_000 });

  // A document's crumb opens it; its own folder is no crumb of its own.
  await page.getByTestId(`document-crumb:${folder}/book/part`).click();
  await expect(title).toHaveText('Part One');
  await expect(page.getByTestId('editor')).toContainText('It began at sea.');
  await expect(crumbs).toHaveText(`${folder}›🌊The Book`);
  await page.getByTestId(`document-crumb:${folder}/book`).click();
  await expect(title).toHaveText('The Book');
  // The outermost document is in no document: the file tree is the way to it.
  await expect(crumbs).toHaveCount(0);

  // From the keyboard, Enter on a document's row opens it, as a click does.
  await page.locator(`[role="treeitem"][data-path="${folder}/book/part"]`).focus();
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Part One');
});

test('a document dropped onto another goes inside it (the tree’s rows, 0146)', async ({ page }) => {
  const folder = `subdrop-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/boats.md`, 'Boats', 'Little ones.')).status).toBe(201);
  expect((await doc(`${folder}/coast.md`, 'Coast', 'The shore.')).status).toBe(201);
  await open(page);
  const target = page.getByTestId(`file:${folder}/coast.md`);
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  await page.getByTestId(`file:${folder}/boats.md`).dragTo(target, { targetPosition: { x: 20, y: Math.round(box.height / 2) } });
  await expect.poll(() => on(`${folder}/coast/boats.md`)).toBe(true);
  expect(on(`${folder}/coast/index.md`)).toBe(true);
  await expect(page.getByTestId(`folder-text:${folder}/coast`)).toHaveText('Coast');
  await expect(page.getByTestId(`file:${folder}/coast/boats.md`)).toBeVisible();
});

test('Split at cursor (its keys) makes what follows a new document after this one; Merge with next (the tree’s menu) puts it back', async ({ page }) => {
  const folder = `subsplit-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/long.md`, 'Long', 'The first part.\n\n## The second\n\nMore of it.')).status).toBe(201);
  expect((await doc(`${folder}/zz.md`, 'Zz last', 'At the end.')).status).toBe(201);
  await open(page);
  await page.getByTestId(`file:${folder}/long.md`).click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('More of it.');

  // The cursor at the start of the heading: what follows goes, titled by the heading (in the live editor, once it is
  // there: not the file as read from disk, shown while it opens).
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  // The caret there, as the keys are pressed: put by one click at the heading's left edge, and ProseMirror's own selection
  // there, as the formatting bar's style shows it. ProseMirror reads the page's selection a moment after it moves (as
  // the browser says it moved): keys pressed before then found the cursor where the document opened, at the start of
  // its text, and the split was refused (`Put the cursor in the text…`).
  const heading = editor.getByText('The second');
  await expect(async () => {
    await heading.click({ position: { x: 1, y: Math.round((await heading.boundingBox())!.height / 2) } });
    expect(await page.evaluate(() => [getSelection()?.anchorNode?.textContent, getSelection()?.anchorOffset])).toEqual(['The second', 0]);
    await expect(page.getByTestId('format-bar-top').getByTestId('format-bar:heading')).toHaveValue('h2', { timeout: 1000 });
  }).toPass();
  // Not in the ⋯ menu (0192): at the cursor, by its keys.
  await expect(page.getByTestId('menu-split')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+Alt+Shift+k');
  await expect.poll(() => readIn(`${folder}/the-second.md`)).toContain('More of it.');
  expect(withoutId(readIn(`${folder}/the-second.md`))).toMatch(/^---\ntitle: The second\n---/);
  await expect(editor).not.toContainText('More of it.');
  await expect.poll(() => readIn(`${folder}/long.md`), { timeout: 15_000 }).not.toContain('More of it.');
  // Right after the one split, in the folder's order.
  await expect.poll(() => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l && !l.startsWith('#')).join(' ')).toBe('long.md the-second.md zz.md');

  // Merge with next, from the document's menu in the tree (0192): asked, then the next document's text is added here
  // under its title, and it is deleted.
  await page.getByTestId(`file:${folder}/long.md`).click({ button: 'right' });
  await page.getByTestId('context:merge').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Merge' }).click();
  await expect(editor).toContainText('More of it.');
  await expect.poll(() => on(`${folder}/the-second.md`)).toBe(false);
  await expect.poll(() => readIn(`${folder}/long.md`), { timeout: 15_000 }).toMatch(/# The second\n\nMore of it\./);

  // One Undo takes the text out again and puts the document back, in its place; Redo joins them again (1109).
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor).not.toContainText('More of it.');
  await expect.poll(() => on(`${folder}/the-second.md`)).toBe(true);
  expect(readIn(`${folder}/the-second.md`)).toContain('More of it.');
  await expect.poll(() => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l && !l.startsWith('#')).join(' ')).toBe('long.md the-second.md zz.md');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(editor).toContainText('More of it.');
  await expect.poll(() => on(`${folder}/the-second.md`)).toBe(false);

  // On the text's right-click menu too (1134): not past the text's end, where nothing follows; on a word selected, split
  // there, the new document titled by it.
  const last = editor.getByText('More of it.');
  await last.click({ button: 'right', position: { x: (await last.boundingBox())!.width - 5, y: 8 } });
  await expect(page.getByTestId('text-menu:paste')).toBeVisible();
  await expect(page.getByTestId('text-menu:split')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await last.dblclick({ position: { x: 12, y: 8 } });
  await expect.poll(() => page.evaluate(() => getSelection()?.toString().trim())).toBe('More');
  await last.click({ button: 'right', position: { x: 12, y: 8 } });
  await page.getByTestId('text-menu:split').click();
  await expect.poll(() => readIn(`${folder}/more.md`)).toContain('More of it.');
  await expect(editor).not.toContainText('More of it.');
});

test('a folder after a document is merged into it whole, its own text first; one Undo puts it back (1155)', async ({ page }) => {
  const folder = `subfolder-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Before', 'At first.')).status).toBe(201);
  expect((await doc(`${folder}/b/index.md`, 'Part', 'The part begins.')).status).toBe(201);
  expect((await doc(`${folder}/b/one.md`, 'One', 'Its first.')).status).toBe(201);
  writeFileSync(join(E2E.dir, folder, '.kuraa-order'), 'a.md\nb\n');
  await open(page);
  await page.getByTestId(`file:${folder}/a.md`).click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('At first.');
  await page.getByTestId(`file:${folder}/a.md`).click({ button: 'right' });
  await page.getByTestId('context:merge').click();
  await expect(page.getByTestId('ask')).toContainText('2');
  await page.getByTestId('ask').getByRole('button', { name: 'Merge' }).click();
  await expect(editor).toContainText('Its first.');
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toMatch(/At first\.\n\n# Part\n\nThe part begins\.\n\n# One\n\nIts first\./);
  await expect.poll(() => on(`${folder}/b/index.md`) || on(`${folder}/b/one.md`)).toBe(false);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => readIn(`${folder}/b/one.md`)).toContain('Its first.');
  await expect.poll(() => readIn(`${folder}/b/index.md`)).toContain('The part begins.');
  await expect(editor).not.toContainText('Its first.');
});

test('several documents chosen in the tree are merged into the first, in the list’s order; one Undo puts them back (1112)', async ({ page }) => {
  const folder = `submerge-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'Alpha', 'First.[^1]\n\n[^1]: The first’s.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Beta', 'Second.[^1]\n\n[^1]: The second’s.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'Gamma', 'Third.')).status).toBe(201);
  await open(page);
  const row = (n: string) => page.getByTestId(`file:${folder}/${n}.md`);
  await row('a').click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('First.');
  await row('c').click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await row('b').click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await row('b').click({ button: 'right' });
  await expect(page.getByTestId('context:merge')).toHaveText('Merge 3 documents');
  await expect(page.getByTestId('context:new-inside')).toHaveCount(0);
  await page.getByTestId('context:merge').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Merge' }).click();
  // Those chosen are shown together, each in its editor; then the first alone is there.
  await expect(editor).toHaveCount(1);
  await expect(editor).toContainText('Third.');
  await expect.poll(() => on(`${folder}/b.md`) || on(`${folder}/c.md`)).toBe(false);
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).toMatch(/First\.\[\^1\][\s\S]*# Beta\n\nSecond\.\[\^1-2\][\s\S]*# Gamma\n\nThird\./);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => on(`${folder}/b.md`) && on(`${folder}/c.md`)).toBe(true);
  await expect.poll(() => readIn(`${folder}/a.md`), { timeout: 15_000 }).not.toMatch(/Second|Third/);
});

test('a comment goes with the text a split takes to a new document (1159)', async ({ page }) => {
  const folder = `splitcomment-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/long.md`, 'Long', 'The first part.\n\n## Later\n\nThe second part.')).status).toBe(201);
  await open(page);
  await page.getByTestId(`file:${folder}/long.md`).click();
  const editor = page.getByTestId('editor');
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  const second = editor.locator('p', { hasText: 'The second part.' });
  await second.selectText();
  await page.getByTestId('comment-new').click();
  await expect(page.getByTestId('comment-box-text')).toBeFocused();
  await page.keyboard.type('Move this?');
  await page.keyboard.press('Enter');
  await expect(editor.locator('.comments-commented')).toHaveText('The second part.');

  // The cursor at the heading's start, the keys once the editor knows it, as the bar's style shows.
  await editor.locator('h2', { hasText: 'Later' }).click({ position: { x: 1, y: 12 } });
  await expect(page.getByTestId('format-bar-top').getByTestId('format-bar:heading')).toHaveValue('h2');
  await page.keyboard.press('ControlOrMeta+Alt+Shift+k');
  await expect(editor).not.toContainText('The second part.');
  const mine = (name: string) => {
    const at = join(E2E.dir, folder, `${name}.annotations`);
    return existsSync(at) ? readdirSync(at).map((n) => readFileSync(join(at, n), 'utf8')).join('') : '';
  };
  await expect.poll(() => mine('later.md'), { timeout: 20_000 }).toContain('Move this?');
  await expect.poll(() => mine('long.md'), { timeout: 20_000 }).not.toContain('Move this?');
  await page.getByTestId(`file:${folder}/later.md`).click();
  await expect(editor.locator('.comments-commented')).toHaveText('The second part.');
});
