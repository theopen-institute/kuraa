// New files: an untitled document, its title typed in the page and its filename
// made from that. Renaming a document changes its title and its filename, and
// any file's kind. The sidebar: folders, moving by dragging, several chosen at once (1118), renaming folders.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

async function openApp(page: Page): Promise<void> {
  await page.goto(`/?token=${E2E.token}&name=Maker&email=make%40example.org`);
  await expect(page.getByRole('button', { name: 'New document', exact: true })).toBeVisible();
}

const dialog = (page: Page) => page.getByTestId('ask');
/** The last commit on a path: other specs commit to the same workspace meanwhile, so the workspace's last may be theirs. */
const lastCommitOn = (path: string) => execFileSync('git', ['log', '-1', '--format=%s', '--', path], { cwd: E2E.dir, encoding: 'utf8' }).trim();

test('New file makes an untitled document at once: its title is typed in the page, and its filename follows; Rename changes its kind', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const other = `runs/other-${stamp}.md`;
  expect((await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: other, content: '# Other\n' }),
  })).status).toBe(201);
  await openApp(page);

  // ＋, no menu: an untitled Markdown document, open, with the cursor in its text (0303); no file yet (0097), but its
  // row in the tree at once, where it will be made (0378): at the top, nothing being open.
  // Counted once the sidebar has its files: before then it has none, and untitled files other tests left would be counted late.
  const untitledRows = page.locator('[role="treeitem"][data-path^="untitled-"]');
  await expect(page.getByTestId(`file:${other}`)).toBeVisible();
  const before = await untitledRows.count();
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  await expect(plus).toHaveAttribute('title', /^New document \(/);
  await plus.click();
  const current = page.locator('[role="treeitem"][aria-current="page"]');
  const title = page.getByTestId('editor').locator('h1.editor-title');
  await expect(page.getByTestId('editor')).toBeFocused();
  await expect(current).toHaveAttribute('data-path', /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  await expect(untitledRows).toHaveCount(before + 1);
  const untitled = (await current.getAttribute('data-path'))!;
  expect(existsSync(join(E2E.dir, untitled))).toBe(false);

  // The title, clicked and typed in the page: now the file is made, the header has it, and the sidebar shows it.
  await title.click();
  await page.keyboard.type(`Tidal notes: Café ${stamp}`);
  await expect(current).toHaveAttribute('data-path', untitled);
  await expect(page.getByTestId(`file:${untitled}`)).toContainText(`Tidal notes: Café ${stamp}`);
  await expect.poll(() => readFileSync(join(E2E.dir, untitled), 'utf8')).toContain(`title: "Tidal notes: Café ${stamp}"`);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Body.');
  await expect.poll(() => readFileSync(join(E2E.dir, untitled), 'utf8')).toContain('Body.');

  // Left for another file: its filename is made from its title.
  await page.getByTestId(`file:${other}`).click();
  const named = `tidal-notes-café-${stamp}.md`;
  await expect(page.getByTestId(`file:${named}`)).toContainText(`Tidal notes: Café ${stamp}`);
  expect(existsSync(join(E2E.dir, untitled))).toBe(false);
  expect(withoutId(readFileSync(join(E2E.dir, named), 'utf8'))).toBe(`---\ntitle: "Tidal notes: Café ${stamp}"\n---\n\nBody.\n`);

  // A document open in a folder: ＋ makes the next one where you are, in that folder (0378), and says so; its row there
  // at once. Given its title, then the app closed and opened again (it forgets what it made): still named after its title
  // when left. This one by its keys, ⌥⌘N (Ctrl+Alt+N), as ＋ (0156).
  await expect(plus).toHaveAttribute('title', /^New document in runs \(/);
  await page.keyboard.press('ControlOrMeta+Alt+n');
  await expect(page.getByTestId('editor')).toBeFocused();
  await expect(current).toHaveAttribute('data-path', /^runs\/untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  await title.click();
  await page.keyboard.type(`Ebb tables ${stamp}`);
  const second = (await current.getAttribute('data-path'))!;
  await expect.poll(() => (existsSync(join(E2E.dir, second)) ? readFileSync(join(E2E.dir, second), 'utf8') : '')).toContain(`title: Ebb tables ${stamp}`);
  await page.reload();
  await expect(current).toHaveAttribute('data-path', second);
  await page.getByTestId(`file:${other}`).click();
  await expect(page.getByTestId(`file:runs/ebb-tables-${stamp}.md`)).toContainText(`Ebb tables ${stamp}`);
  expect(existsSync(join(E2E.dir, second))).toBe(false);

  // Rename… has the file's kind: another kind changes the extension.
  const rename = page.getByTestId('rename');
  const type = rename.getByLabel('File type');
  const filename = rename.getByLabel('Filename');
  await page.getByTestId(`file:${named}`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await expect(type).toHaveValue('pandoc-markdown');
  await expect(type.locator('optgroup')).toHaveCount(2);
  await expect(type.locator('option')).toHaveText(['Pandoc markdown (.md)', 'R Markdown (.Rmd)', 'Text file (.txt)']);
  await type.selectOption('rmarkdown');
  await expect(filename).toHaveValue(`tidal-notes-café-${stamp}.Rmd`);
  await rename.getByRole('button', { name: 'Rename' }).click();
  const rmd = `tidal-notes-café-${stamp}.Rmd`;
  await expect(page.getByTestId(`file:${rmd}`)).toContainText(`Tidal notes: Café ${stamp}`);

  // A text file has no title: only its name.
  await page.getByTestId(`file:${rmd}`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await type.selectOption('text');
  await expect(rename.getByLabel('Title')).toHaveCount(0);
  await expect(filename).toHaveValue(`tidal-notes-café-${stamp}.txt`);
  await rename.getByRole('button', { name: 'Rename' }).click();
  const txt = `tidal-notes-café-${stamp}.txt`;
  await expect(page.getByTestId(`file:${txt}`)).toContainText(txt);

  // And back to a document, given a title: the header (kept in the text, as text) gets it, its quoting as it was.
  await page.getByTestId(`file:${txt}`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await type.selectOption('pandoc-markdown');
  await rename.getByLabel('Title').fill(`Tides again ${stamp}`);
  await filename.fill(`tides-${stamp}.md`);
  await expect(type).toHaveValue('pandoc-markdown');
  await rename.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId(`file:tides-${stamp}.md`)).toContainText(`Tides again ${stamp}`);
  expect(withoutId(readFileSync(join(E2E.dir, `tides-${stamp}.md`), 'utf8'))).toBe(`---\ntitle: "Tides again ${stamp}"\n---\n\nBody.\n`);
});

test('a new document without a title is called by when it was made, in the page and the sidebar, above the folders and the titled ones (0270, 0273)', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  const title = page.getByTestId('editor').locator('h1.editor-title');
  await expect(page.getByTestId('editor')).toBeFocused();
  // 'Today, 4:23pm' (0273): the placeholder, while the title is empty.
  const spoken = /^Today, \d{1,2}(:\d{2})?(am|pm)$/;
  await expect(title).toHaveAttribute('data-placeholder', spoken);
  await expect(title).toHaveAccessibleName('Title');
  const when = (await title.getAttribute('data-placeholder'))!;

  // Written in, with no title: the sidebar calls it so too, among the untitled at the top, above every folder and titled one.
  await page.keyboard.type('Words before a title.');
  const current = page.locator('[role="treeitem"][aria-current="page"]');
  await expect(current).toHaveAttribute('data-path', /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  await expect(current).toHaveText(when);
  const path = (await current.getAttribute('data-path'))!;
  // Drafts (0273): untitled and dated in their name by New file. Other untitled documents (other tests', named otherwise)
  // stay where 0270 put them, among the files.
  const rows = await page.locator('[role="treeitem"][aria-level="1"]').evaluateAll((els) =>
    els.map((e) => ({ path: e.getAttribute('data-path'), draft: e.classList.contains('files-tree-file') && e.classList.contains('files-untitled') && /^untitled-\d{8}t\d{4}z-/.test(e.getAttribute('data-path') ?? '') })),
  );
  const ours = rows.findIndex((r) => r.path === path);
  const other = rows.findIndex((r) => !r.draft);
  expect(ours).toBeGreaterThanOrEqual(0);
  if (other !== -1) {
    expect(ours).toBeLessThan(other);
    expect(rows.slice(other).every((r) => !r.draft)).toBe(true);
  }
});

test('renaming a document changes its title, and its filename with it or apart', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const call = (method: string, body: object) => fetch(`${E2E.url}/api/files`, {
    method,
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const from = `runs/name-${stamp}.md`;
  expect((await call('POST', { path: from, content: `---\ntitle: Old name ${stamp}\nauthor: Ada\n---\n\nBody.\n` })).status).toBe(201);
  await openApp(page);
  await expect(page.getByTestId(`file:${from}`)).toContainText(`Old name ${stamp}`);
  const rename = page.getByTestId('rename');
  const filename = rename.getByLabel('Filename');

  // A filename not made from the title stays as it is, unless asked to match.
  await page.getByTestId(`file:${from}`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await expect(rename.getByLabel('Title')).toHaveValue(`Old name ${stamp}`);
  await expect(filename).toHaveValue(`name-${stamp}.md`);
  await rename.getByLabel('Title').fill(`New name ${stamp}`);
  await expect(filename).toHaveValue(`name-${stamp}.md`);
  await rename.getByTestId('rename-match').click();
  await expect(filename).toHaveValue(`new-name-${stamp}.md`);
  // Now it follows the title.
  await rename.getByLabel('Title').fill(`Newer name ${stamp}`);
  await expect(filename).toHaveValue(`newer-name-${stamp}.md`);
  await rename.getByRole('button', { name: 'Rename' }).click();

  const to = `runs/newer-name-${stamp}.md`;
  await expect(page.getByTestId(`file:${to}`)).toContainText(`Newer name ${stamp}`);
  expect(withoutId(readFileSync(join(E2E.dir, to), 'utf8'))).toBe(`---\ntitle: Newer name ${stamp}\nauthor: Ada\n---\n\nBody.\n`);
  expect(existsSync(join(E2E.dir, from))).toBe(false);
  expect(lastCommitOn(to)).toBe(`Rename ${from} to ${to}`);

  // Only the title: the filename typed stays.
  await page.getByTestId(`file:${to}`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await filename.fill(`kept-${stamp}.md`);
  await rename.getByLabel('Title').fill(`Final ${stamp}`);
  await expect(filename).toHaveValue(`kept-${stamp}.md`);
  await rename.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId(`file:runs/kept-${stamp}.md`)).toContainText(`Final ${stamp}`);

  // Its extension typed away (0895): the document keeps its kind's, still the document it was.
  await page.getByTestId(`file:runs/kept-${stamp}.md`).click({ button: 'right' });
  await page.getByTestId('context:rename').click();
  await filename.fill(`bare-${stamp}`);
  await rename.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId(`file:runs/bare-${stamp}.md`)).toContainText(`Final ${stamp}`);
  expect(existsSync(join(E2E.dir, `runs/bare-${stamp}`))).toBe(false);
});

test('a double-click names a file in its row: a document its title, its filename following where it followed; another file its name (0310)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const make = async (path: string, content: string) => expect((await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  })).status).toBe(201);
  const follows = `runs/quick-${stamp}.md`;
  const apart = `runs/apart-${stamp}.md`;
  const plain = `runs/plain-${stamp}.txt`;
  await make(follows, `---\ntitle: Quick ${stamp}\n---\n\nBody.\n`);
  await make(apart, `---\ntitle: Elsewhere ${stamp}\n---\n\nBody.\n`);
  await make(plain, 'plain\n');
  await openApp(page);
  const field = page.getByTestId('tree-naming');

  // Its title, all of it selected; Escape lets it go.
  await page.getByTestId(`file:${follows}`).dblclick();
  await expect(field).toHaveValue(`Quick ${stamp}`);
  await expect(field).toBeFocused();
  await page.keyboard.type('Nothing');
  await page.keyboard.press('Escape');
  await expect(field).toHaveCount(0);
  await expect(page.getByTestId(`file:${follows}`)).toContainText(`Quick ${stamp}`);

  // No title: said, and the field stays open. A title: the filename made from the old one follows it.
  await page.getByTestId(`file:${follows}`).dblclick();
  await field.fill('');
  await field.press('Enter');
  await expect(page.getByText('A document needs a title.')).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill(`Quicker ${stamp}`);
  await field.press('Enter');
  const to = `runs/quicker-${stamp}.md`;
  await expect(page.getByTestId(`file:${to}`)).toContainText(`Quicker ${stamp}`);
  await expect(page.locator(`[role="treeitem"][data-path="${to}"]`)).toBeFocused();
  expect(withoutId(readFileSync(join(E2E.dir, to), 'utf8'))).toBe(`---\ntitle: Quicker ${stamp}\n---\n\nBody.\n`);

  // A filename apart from its title stays; leaving the field keeps what was typed.
  await page.getByTestId(`file:${apart}`).dblclick();
  await field.fill(`Here ${stamp}`);
  await page.getByTestId(`file:${to}`).click();
  await expect(page.getByTestId(`file:${apart}`)).toContainText(`Here ${stamp}`);

  // Another file: its name, in its folder.
  await page.getByTestId(`file:${plain}`).dblclick();
  await expect(field).toHaveValue(`plain-${stamp}.txt`);
  await field.fill(`kept-${stamp}.txt`);
  await field.press('Enter');
  await expect(page.getByTestId(`file:runs/kept-${stamp}.txt`)).toBeVisible();
  expect(existsSync(join(E2E.dir, plain))).toBe(false);
});

test('the sidebar shows the workspace name, makes folders, and opens the menu', async ({ page, browserName }) => {
  await openApp(page);
  await expect(page.getByTestId('workspace-name')).toHaveText('kuraa-e2e-workspace');
  await expect(page.locator('footer.status')).toHaveCount(0);

  // A new folder: committed (with a placeholder git keeps), shown, and a place for new files.
  const folder = `runs/folder-${Date.now().toString(36)}`;
  // ＋ in the header makes a document at once (0097); its menu, right-clicked (or ▾ beside it, 0156): a new file or a
  // new folder, at the top level. Escape closes it.
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  const menu = page.getByTestId('context-menu');
  await plus.click({ button: 'right' });
  // With what features add for the top level (0116): a new document set (0571) and section (0685), under a divider, then Import… (which adds
  // any file, in place of Add files…) and Export… of the whole workspace. Settings is not in it (0186: the strip's ⚙).
  await expect(menu.getByRole('menuitem')).toHaveText(['New file…', 'New folder…', 'Create document set…', 'Create section…', 'Import…', 'Export…']);
  // Each item spans the menu, so the pointer anywhere on its row takes it, not only on its words.
  const widths = await menu.getByRole('menuitem').evaluateAll((items) => items.map((b) => b.getBoundingClientRect().width));
  expect(new Set(widths).size).toBe(1);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  // The space below the files has the same menu, by right-click, but Settings.
  const space = page.getByTestId('tree-space');
  await space.scrollIntoViewIfNeeded();
  await space.click({ button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText(['New file…', 'New folder…', 'Create document set…', 'Create section…', 'Import…', 'Export…']);
  await page.keyboard.press('Escape');
  await plus.click({ button: 'right' });
  await page.getByTestId('context:new-folder').click();
  await expect(page.getByTestId('ask').locator('input')).toHaveValue('new-folder');
  await page.getByTestId('ask').locator('input').fill(folder);
  await page.getByTestId('ask').getByRole('button', { name: 'Create' }).click();
  const row = page.locator('.files-tree-dir-row', { hasText: folder.split('/')[1]! });
  await expect(row).toBeVisible();
  expect(existsSync(join(E2E.dir, folder, '.gitkeep'))).toBe(true);
  await expect(page.locator('[data-testid$="/.gitkeep"]')).toHaveCount(0);
  // No buttons on a folder's row for a new file or folder: its menu has them.
  await row.hover();
  await expect(row.getByRole('button')).toHaveCount(0);
  await row.click({ button: 'right' });
  await expect(page.getByTestId('context:new-file')).toHaveText(`New file in ${folder.split('/')[1]}…`);
  await page.getByTestId('context:new-file').click();
  const dialog = page.getByTestId('new-file');
  await dialog.locator('input[name="title"]').fill('Field day');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('[role="treeitem"][aria-current="page"]')).toHaveAttribute('data-path', `${folder}/field-day.md`);

  // ⌘, (Ctrl+, elsewhere) opens Settings, at You though a document is open (decision 0483); Escape closes it. Safari
  // keeps ⌘, for its own Settings (0526), where the page has ⌥⌘, for them.
  const mac = process.platform === 'darwin';
  await page.keyboard.press(mac ? (browserName === 'webkit' ? 'Meta+Alt+Comma' : 'Meta+Comma') : 'Control+Comma');
  await expect(page.getByTestId('settings-tab-you')).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
});


test('New file… from ＋’s menu asks its kind: a document by its title, a text file by its name; made at once', async ({ page }) => {
  const stamp = Date.now().toString(36);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  await plus.click({ button: 'right' });
  await page.getByTestId('context:new-file').click();
  const dialog = page.getByTestId('new-file');
  await expect(dialog.locator('select[name="type"]')).toHaveValue('pandoc-markdown');
  // A document: its title, its filename made from it, shown as it is typed.
  await dialog.locator('input[name="title"]').fill(`Harbour notes ${stamp}`);
  await expect(page.getByTestId('new-file-path')).toContainText(`harbour-notes-${stamp}.md`);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[role="treeitem"][aria-current="page"]')).toHaveAttribute('data-path', `harbour-notes-${stamp}.md`);
  await expect.poll(() => readFileSync(join(E2E.dir, `harbour-notes-${stamp}.md`), 'utf8')).toContain(`title: Harbour notes ${stamp}`);
  // A text file: its name, the extension following the kind.
  await plus.click({ button: 'right' });
  await page.getByTestId('context:new-file').click();
  await dialog.locator('select[name="type"]').selectOption({ label: 'Text file (.txt)' });
  await dialog.locator('input[name="path"]').fill(`list-${stamp}.txt`);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator(`[role="treeitem"][data-path="list-${stamp}.txt"]`)).toBeVisible();
  expect(existsSync(join(E2E.dir, `list-${stamp}.txt`))).toBe(true);
  // Cancelled: nothing made.
  await plus.click({ button: 'right' });
  await page.getByTestId('context:new-file').click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('dragging moves files into folders, and folders to the top level', async ({ page }) => {
  const stamp = Date.now().toString(36);
  // In a folder of their own, side by side: in runs/, among what other tests leave there, the drag would scroll the
  // tree between them, and the drop would miss.
  const file = `drag-${stamp}/drag-${stamp}.md`;
  const folder = `drag-${stamp}/drag-${stamp}-dir`;
  const call = (path: string, body: object) => fetch(`${E2E.url}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect((await call('/api/files', { path: file, content: '# Dragged\n' })).status).toBe(201);
  expect((await call('/api/folders', { path: folder })).status).toBe(201);
  await openApp(page);
  await page.getByTestId(`file:${file}`).click();
  await expect(page.getByTestId('editor')).toContainText('Dragged');

  // The open file, into the folder: moved on disk, committed as a move, still open.
  await page.getByTestId(`file:${file}`).dragTo(page.getByTestId(`folder:${folder}`));
  const moved = `${folder}/drag-${stamp}.md`;
  await expect(page.getByTestId(`file:${moved}`)).toBeVisible();
  await expect(page.getByTestId(`file:${file}`)).toHaveCount(0);
  expect(existsSync(join(E2E.dir, moved))).toBe(true);
  await expect.poll(() => lastCommitOn(moved)).toBe(`Move ${file} to ${folder}/`);
  await expect(page.locator('.files-tree-file.files-selected')).toContainText(`drag-${stamp}.md`);
  await expect(page.getByTestId('editor')).toContainText('Dragged');

  // A drag that did not begin in this page (from another window of the app, 0136) names a path of the workspace
  // it came from: dropped on the workspace's name here, it moves nothing (the file stays in its folder, below).
  const taken = await page.getByTestId('workspace-name').evaluate((el, path) => {
    const data = new DataTransfer();
    data.setData('application/x-kuraa-path', path);
    const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data });
    el.dispatchEvent(over);
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
    return over.defaultPrevented;
  }, moved);
  expect(taken).toBe(false);

  // The folder, onto the workspace name: to the top level, with what is in it.
  await page.getByTestId(`folder:${folder}`).dragTo(page.getByTestId('workspace-name'));
  const top = `drag-${stamp}-dir/drag-${stamp}.md`;
  await expect(page.getByTestId(`file:${top}`)).toBeVisible();
  expect(existsSync(join(E2E.dir, top))).toBe(true);
  expect(existsSync(join(E2E.dir, folder))).toBe(false);
});

test('several chosen are dragged together: into a folder, between rows and to the top level, in their order, undone as one; a row not among them alone (1118)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const base = `several-${stamp}`;
  const name = (n: string) => `${n}-${stamp}.md`;
  const inside = (p: string) => existsSync(join(E2E.dir, base, p));
  const orderIn = (folder: string) => () => {
    const file = join(E2E.dir, base, folder, '.kuraa-order');
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).join(' ') : '';
  };
  for (const path of [name('a'), name('b'), name('c'), `in/${name('x')}`, `in/${name('y')}`, `other/${name('z')}`]) {
    const res = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path: `${base}/${path}`, content: `Text of ${path[0]}.\n` }) });
    expect(res.status).toBe(201);
  }
  // What each drag's image says, as the browser is given it.
  await page.addInitScript(() => {
    const said: string[] = [];
    (window as unknown as { dragSaid: string[] }).dragSaid = said;
    const set = DataTransfer.prototype.setDragImage;
    DataTransfer.prototype.setDragImage = function (this: DataTransfer, image: Element, x: number, y: number) {
      said.push(image.textContent ?? '');
      set.call(this, image, x, y);
    };
  });
  const said = () => page.evaluate(() => (window as unknown as { dragSaid: string[] }).dragSaid.splice(0));
  await openApp(page);
  const file = (p: string) => page.getByTestId(`file:${base}/${p}`);
  const folder = (p: string) => page.getByTestId(`folder:${base}/${p}`);
  const chosen = () => page.locator('.files-chosen').evaluateAll((els, b) => els.map((e) => (e as HTMLElement).dataset.path!.slice(b.length + 1)).join(' '), base);
  const more = { modifiers: ['ControlOrMeta' as const, 'Shift' as const] };
  /** ⌘Z, on the tree, at once after what is undone (which may still be being done): what was undone, said. */
  const undo = async (what: RegExp) => {
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByTestId('notice')).toContainText(what);
  };

  // Two chosen, one of them dragged onto a folder: both go, and stay chosen and shown together.
  await file(name('a')).click();
  await file(name('c')).click(more);
  await expect(page.getByTestId('one-text-title')).toHaveText('2 chosen');
  await file(name('c')).dragTo(folder('other'));
  await expect(file(`other/${name('a')}`)).toBeVisible();
  await expect(file(`other/${name('c')}`)).toBeVisible();
  await expect.poll(() => inside(`other/${name('a')}`) && inside(`other/${name('c')}`) && !inside(name('a')) && inside(name('b'))).toBe(true);
  expect(await said()).toEqual(['2 items']);
  await expect.poll(chosen).toBe(`other/${name('a')} other/${name('c')}`);
  await expect(page.getByTestId('one-text')).toContainText('Text of a.');
  await undo(/Undone: move 2 items/);
  await expect(file(name('a'))).toBeVisible();
  await expect.poll(() => inside(name('a')) && inside(name('c')) && !inside(`other/${name('a')}`)).toBe(true);

  // A folder, a file in it (which goes with it, counted once) and another: dropped above a row, they are before it in
  // the order they had.
  await file(name('b')).click();
  await folder('in').click(more);
  await file(`in/${name('x')}`).click(more);
  await expect.poll(chosen).toBe(`in in/${name('x')} ${name('b')}`);
  await file(name('b')).dragTo(file(`other/${name('z')}`), { targetPosition: { x: 20, y: 2 } });
  await expect.poll(orderIn('other')).toBe(`in ${name('b')} ${name('z')}`);
  expect(await said()).toEqual(['2 items']);
  await expect.poll(() => inside(`other/in/${name('x')}`) && inside(`other/in/${name('y')}`) && inside(`other/${name('b')}`) && !inside('in')).toBe(true);
  // At once undone, all of it, the order too; and done again.
  await undo(/Undone: move 2 items/);
  await expect.poll(orderIn('other')).toBe('');
  await expect.poll(() => inside(`in/${name('x')}`) && inside(name('b')) && !inside('other/in')).toBe(true);
  await expect(file(`in/${name('x')}`)).toBeVisible();
  // (Not taken while the undo is still under way.)
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(page.getByTestId('notice')).toContainText(/Redone: move 2 items/, { timeout: 1500 });
  }).toPass();
  await expect.poll(orderIn('other')).toBe(`in ${name('b')} ${name('z')}`);
  await expect.poll(() => inside(`other/in/${name('x')}`) && inside(`other/${name('b')}`)).toBe(true);

  // Those chosen in one folder moved a place by the keys, together.
  await file(name('a')).click();
  await file(`other/${name('b')}`).click();
  await folder('other/in').click(more);
  await expect.poll(chosen).toBe(`other/in other/${name('b')}`);
  await page.locator(`[role="treeitem"][data-path="${base}/other/${name('b')}"]`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderIn('other')).toBe(`${name('z')} in ${name('b')}`);

  // A row that is not among them goes alone, and they stay chosen.
  await file(name('a')).dragTo(folder('other'));
  await expect.poll(orderIn('other')).toBe(`${name('a')} ${name('z')} in ${name('b')}`);
  expect(await said()).toEqual([]);
  await expect.poll(chosen).toBe(`other/in other/${name('b')}`);

  // Dropped where it was picked up, or on another of those chosen: nothing moves.
  for (const on of [`other/${name('b')}`, `other/in`]) {
    const from = (await file(`other/${name('b')}`).boundingBox())!;
    const to = (await page.locator(`[data-testid="file:${base}/${on}"], [data-testid="folder:${base}/${on}"]`).boundingBox())!;
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 50, from.y + from.height / 2 + 14, { steps: 4 });
    await page.mouse.move(to.x + 40, to.y + to.height / 2, { steps: 4 });
    await page.mouse.up();
  }
  expect((await said()).length).toBe(2);
  await expect.poll(orderIn('other')).toBe(`${name('a')} ${name('z')} in ${name('b')}`);
  expect(inside(`other/${name('b')}`) && inside('other/in')).toBe(true);

  // Onto the workspace's name: to the top level, both.
  await file(name('c')).click();
  await file(`other/${name('b')}`).click(more);
  await file(name('c')).dragTo(page.getByTestId('workspace-name'));
  await expect.poll(() => existsSync(join(E2E.dir, name('b'))) && existsSync(join(E2E.dir, name('c')))).toBe(true);
  await undo(/Undone: move 2 items/);
  await expect.poll(() => inside(name('c')) && inside(`other/${name('b')}`) && !existsSync(join(E2E.dir, name('b')))).toBe(true);
  await expect.poll(orderIn('other')).toBe(`${name('a')} ${name('z')} in ${name('b')}`);
});

test('a closed folder held over in a drag opens, and shuts again once the drag has gone on and dropped elsewhere (0905)', async ({ page }) => {
  const base = `spring-${Date.now().toString(36)}`;
  const [passed, target, file] = [`${base}/passed`, `${base}/target`, `${base}/moved.md`];
  for (const [path, content] of [[file, '# Moved\n'], [`${passed}/inside.md`, '# In passed\n'], [`${target}/inside.md`, '# In target\n']]) {
    const res = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content }) });
    expect(res.status).toBe(201);
  }
  await openApp(page);
  await expect(page.getByTestId(`file:${file}`)).toBeVisible();
  for (const folder of [passed, target]) {
    if (await page.getByTestId(`file:${folder}/inside.md`).isVisible()) await page.getByTestId(`fold:${folder}`).click();
    await expect(page.getByTestId(`file:${folder}/inside.md`)).toBeHidden();
  }
  const middle = async (testid: string) => {
    const box = (await page.getByTestId(testid).locator('.files-tree-row').first().or(page.getByTestId(testid)).first().boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  // Picked up, and held over the first folder's middle: it opens after a moment.
  const from = await middle(`file:${file}`);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 6, { steps: 3 });
  const over = await middle(`folder:${passed}`);
  await page.mouse.move(over.x, over.y, { steps: 6 });
  await expect(page.getByTestId(`file:${passed}/inside.md`)).toBeVisible();

  // On to the other, dropped into it at once: moved there, and the folder only passed through shut again.
  const into = await middle(`folder:${target}`);
  await page.mouse.move(into.x, into.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId(`file:${target}/moved.md`)).toBeVisible();
  await expect(page.getByTestId(`file:${passed}/inside.md`)).toBeHidden();
});

test('right-clicking a folder renames it, with what is in it', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `ren-${stamp}`;
  const file = `${folder}/inside.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: file, content: '# Inside\n' }),
  });
  expect(res.status).toBe(201);
  await openApp(page);
  await page.getByTestId(`file:${file}`).click();
  await expect(page.getByTestId('editor')).toContainText('Inside');

  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:rename-folder').click();
  await dialog(page).getByRole('textbox').fill(`${folder}-renamed`);
  await dialog(page).getByRole('button', { name: 'Rename' }).click();

  // Renamed on disk and committed; the open file follows.
  const moved = `${folder}-renamed/inside.md`;
  await expect(page.getByTestId(`file:${moved}`)).toBeVisible();
  await expect(page.getByTestId(`folder:${folder}`)).toHaveCount(0);
  expect(existsSync(join(E2E.dir, moved))).toBe(true);
  expect(existsSync(join(E2E.dir, folder))).toBe(false);
  // The open file's room is closed as the rename starts, so the app may show the new names a moment before its commit is made.
  await expect.poll(() => lastCommitOn(`${folder}-renamed`)).toBe(`Rename ${folder} to ${folder}-renamed`);
  await expect(page.locator('.files-tree-file.files-selected')).toContainText('inside.md');
  await expect(page.getByTestId('editor')).toContainText('Inside');
});

test('right-clicking a folder deletes it, with what is in it; the open file in it closes', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `del-${stamp}`;
  for (const name of ['one.md', 'two.md']) {
    const res = await fetch(`${E2E.url}/api/files`, {
      method: 'POST',
      headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ path: `${folder}/${name}`, content: `# ${name}\n` }),
    });
    expect(res.status).toBe(201);
  }
  await openApp(page);
  await page.getByTestId(`file:${folder}/one.md`).click();
  await expect(page.getByTestId('editor')).toContainText('one.md');

  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:delete-folder').click();
  await expect(dialog(page)).toContainText(`Delete the folder “${folder}” and 2 files in it?`);
  await dialog(page).getByRole('button', { name: 'Delete' }).click();

  await expect(page.getByTestId(`folder:${folder}`)).toHaveCount(0);
  expect(existsSync(join(E2E.dir, folder))).toBe(false);
  await expect.poll(() => lastCommitOn(folder)).toBe(`Delete ${folder}`);
  await expect(page.locator('[role="treeitem"][aria-current="page"]')).toHaveCount(0);
});

test('the open document deleted from its ⋯ menu at once, and it closes (0374); Undo, then ⌘Z where no text is typed, bring it back (0397)', async ({ page }) => {
  const file = `doomed-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: file, content: '---\ntitle: Doomed\n---\n\nGoing.\n' }),
  });
  expect(res.status).toBe(201);
  await openApp(page);
  await page.getByTestId(`file:${file}`).click();
  await expect(page.getByTestId('editor')).toContainText('Going.');

  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-delete').click();

  await expect(page.getByTestId(`file:${file}`)).toHaveCount(0);
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(false);
  await expect(page.locator('[role="treeitem"][aria-current="page"]')).toHaveCount(0);

  // Not asked first: said, with Undo, which puts it back, open again.
  await expect(page.getByTestId('notice')).toContainText('Deleted “Doomed”.');
  await page.getByTestId('notice-undo').click();
  await expect(page.getByTestId(`file:${file}`)).toBeVisible();
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(true);
  await expect(page.getByTestId('editor')).toContainText('Going.');
  await expect.poll(() => lastCommitOn(file)).toBe(`Restore ${file}`);

  // ⇧⌘Z where no text is typed deletes it again, ⌘Z brings it back again; in the text, ⌘Z is the text's.
  await page.locator(`[role="treeitem"][data-path="${file}"]`).focus();
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.getByTestId(`file:${file}`)).toHaveCount(0);
  await expect(page.getByTestId('notice')).toContainText('Redone: delete “Doomed”.');
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(false);
  // ⌘Z where no text is typed is the files': the new document shown in its place may take the cursor at any moment
  // (WebKit on CI, 0.39.6), so out of it first, and again where it was the text's.
  await expect(async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByTestId(`file:${file}`)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(true);
  // Its step done (said once it is): another asked for while one is under way is not taken (fileUndo.ts).
  await expect(page.getByTestId('notice')).toContainText('Undone:');
  // Open again: once its text is shown (where it may put the cursor, 0641), so the commands below leave the text and
  // the document opening late takes no focus back from them.
  await expect(page.getByTestId('editor')).toContainText('Going.');

  // Redo and Undo as commands too (0398: Edit › Undo's, in Go to file's list): done where the focus is once the list
  // has closed, outside the text, so the files'.
  const command = async (id: string, words: string) => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('ControlOrMeta+P');
    await page.keyboard.type(`>${words}`);
    await page.getByTestId(`quick-open-command:${id}`).click();
  };
  await command('core:redo', 'redo');
  await expect(page.getByTestId(`file:${file}`)).toHaveCount(0);
  // Deleted on disk, and the step done, before Undo asks for it back (WebKit undid a deletion still under way; on a
  // busy machine the file was gone but the step not yet done, and the Undo asked for meanwhile was not taken).
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(false);
  await expect(page.getByTestId('notice')).toContainText('Redone:');
  // Nothing open now: the blank document, which takes the cursor as it opens where nothing has the focus (0303, 0139).
  // Once it is open (its view, with its empty title, there; the cursor taken, if at all, a tick on), so that it does not
  // take it as Undo is chosen, which would then be the blank text's (WebKit on CI, v0.34.1's candidate).
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('');
  await command('core:undo', 'undo');
  await expect(page.getByTestId(`file:${file}`)).toBeVisible();
  await expect.poll(() => existsSync(join(E2E.dir, file))).toBe(true);
});

test('nothing open is a blank document: untouched, never written; written in, a file; the space below the files, a blank one again', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const untitledRows = page.locator('[role="treeitem"][data-path^="untitled-"]');
  await openApp(page);
  // Counted once the sidebar has its files (it has none before them).
  await expect(page.locator('[role="treeitem"]').first()).toBeVisible();
  const before = await untitledRows.count();
  const title = page.getByTestId('editor').locator('h1.editor-title');
  const current = page.locator('[role="treeitem"][aria-current="page"]');

  // Nothing open: a blank document, the cursor in its text (0303); no file, nothing in the tree.
  await expect(page.getByTestId('editor')).toBeFocused();
  await expect(current).toHaveCount(0);

  // Written in: its file made, in the tree, open.
  await title.click();
  await page.keyboard.type(`Blank page ${stamp}`);
  await expect(current).toHaveAttribute('data-path', /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  const made = (await current.getAttribute('data-path'))!;
  await expect.poll(() => (existsSync(join(E2E.dir, made)) ? readFileSync(join(E2E.dir, made), 'utf8') : '')).toContain(`Blank page ${stamp}`);
  await expect(untitledRows).toHaveCount(before + 1);

  // The space below the files clicked: nothing open, a blank document again; left untouched, nothing written.
  // The one written in, left, is named after its title: the host's answer held until the page has gone, as when it is
  // reloaded (or closed) just after.
  let renamed!: () => void;
  const done = new Promise<void>((resolve) => (renamed = resolve));
  let gone!: () => void;
  const reloaded = new Promise<void>((resolve) => (gone = resolve));
  await page.route(/\/api\/files$/, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const response = await route.fetch();
    renamed();
    await reloaded;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await page.getByTestId('tree-space').click();
  await expect(current).toHaveCount(0);
  await expect(title).toHaveText('');
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByTestId('editor')).toBeFocused();
  await done;
  // What the page kept of its panes, said with the test's results: what a reload finds, if it does not find the tab.
  const kept = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.includes('kuraa:layout'))));
  await test.info().attach('panes kept before the reload', { body: JSON.stringify(kept, null, 2), contentType: 'application/json' });
  await page.reload();
  gone();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  // Its tab kept, under its new name: open again, as it was left; the untouched ones, nowhere.
  await expect(current).toHaveAttribute('data-path', `blank-page-${stamp}.md`);
  await expect(title).toHaveText(`Blank page ${stamp}`);
  await expect(untitledRows).toHaveCount(before);
});

test('a new document written in and emptied again is taken away when it is left (0682)', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('[role="treeitem"]').first()).toBeVisible();
  const current = page.locator('[role="treeitem"][aria-current="page"]');
  const editor = page.getByTestId('editor');

  // ＋: the cursor in its text. A letter typed makes its file; taken away again, nothing is written in it.
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type('x');
  await expect(current).toHaveAttribute('data-path', /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  const made = (await current.getAttribute('data-path'))!;
  await expect.poll(() => existsSync(join(E2E.dir, made))).toBe(true);
  await page.keyboard.press('Backspace');
  await expect.poll(() => (existsSync(join(E2E.dir, made)) ? withoutId(readFileSync(join(E2E.dir, made), 'utf8')) : 'x')).not.toContain('x');

  // Left: taken away, the deletion committed, no row left for it.
  await page.getByTestId('tree-space').click();
  await expect.poll(() => existsSync(join(E2E.dir, made))).toBe(false);
  // The file goes first, its commit a moment after (Firefox and WebKit read it between).
  await expect.poll(() => lastCommitOn(made)).toBe(`Delete ${made} (nothing written in it)`);
  await expect(page.locator(`[role="treeitem"][data-path="${made}"]`)).toHaveCount(0);
});

test('a blank document that opens late leaves the cursor where the person has gone meanwhile (0139)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  // The live editing held back: the blank document opens only once it is let through.
  let letThrough!: () => void;
  const through = new Promise<void>((resolve) => (letThrough = resolve));
  await page.routeWebSocket(/\/collab/, async (ws) => {
    await through;
    ws.connectToServer();
  });
  await page.goto(`/?token=${E2E.token}&name=Late&email=late%40example.org`);
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  await plus.click({ button: 'right' });
  await page.getByTestId('context:new-file').click();
  const dialog = page.getByTestId('new-file');
  const title = dialog.locator('input[name="title"]');
  await title.fill(`Late notes ${stamp}`);

  // The blank document opens: its title does not take the cursor from the dialog.
  letThrough();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('');
  await expect(title).toBeFocused();
  await page.keyboard.type(' again');
  await expect(title).toHaveValue(`Late notes ${stamp} again`);
  await expect(page.getByTestId('new-file-path')).toContainText(`late-notes-${stamp}-again.md`);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a new document still shown beside the one worked in is not left: named after its title once no pane shows it (0192)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const other = `runs/beside-other-${stamp}.md`;
  expect((await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: other, content: '---\ntitle: Other\n---\n\nIts text.\n' }),
  })).status).toBe(201);
  await openApp(page);
  await expect(page.getByTestId(`file:${other}`)).toBeVisible();
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByTestId('editor')).toBeFocused();
  await page.getByTestId('editor').locator('h1.editor-title').click();
  await page.keyboard.type(`Beside notes ${stamp}`);
  const current = page.locator('[role="treeitem"][aria-current="page"]');
  await expect(current).toHaveAttribute('data-path', /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}(-\d+)?\.md$/);
  const untitled = (await current.getAttribute('data-path'))!;
  await expect.poll(() => readFileSync(join(E2E.dir, untitled), 'utf8')).toContain(`title: Beside notes ${stamp}`);

  // Another file in a pane beside it (⌥-click), and worked in: the new document is still shown, so not left.
  await page.getByTestId(`file:${other}`).click({ modifiers: ['Alt'] });
  await expect(page.getByTestId('pane')).toHaveCount(2);
  const paneOf = (text: string) => page.getByTestId('pane').filter({ has: page.locator('h1.editor-title', { hasText: text }) });
  await paneOf('Other').getByTestId('editor').getByText('Its text.').click();
  await expect(paneOf('Other')).toHaveAttribute('data-active', 'true');
  await page.waitForTimeout(1500);
  expect(existsSync(join(E2E.dir, untitled))).toBe(true);
  await expect(paneOf(`Beside notes ${stamp}`)).toHaveCount(1);
  // Its own pane given another file: shown nowhere, it is left, and named after its title.
  await paneOf(`Beside notes ${stamp}`).locator('h1.editor-title').click();
  await expect(paneOf(`Beside notes ${stamp}`)).toHaveAttribute('data-active', 'true');
  await page.getByTestId(`file:${other}`).click();
  await expect(page.getByTestId(`file:beside-notes-${stamp}.md`)).toContainText(`Beside notes ${stamp}`);
  expect(existsSync(join(E2E.dir, untitled))).toBe(false);
});

test('New document after… makes one right below in the folder’s order (1115)', async ({ page }) => {
  const folder = `after-${Date.now().toString(36)}`;
  for (const name of ['a', 'b']) {
    expect((await fetch(`${E2E.url}/api/files`, {
      method: 'POST',
      headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ path: `${folder}/${name}.md`, content: `# ${name}\n` }),
    })).status).toBe(201);
  }
  await openApp(page);
  await page.getByTestId(`file:${folder}/a.md`).click({ button: 'right' });
  await page.getByTestId('context:new-after').click();
  await page.keyboard.type('Zebra');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(`file:${folder}/zebra.md`)).toBeVisible();
  const names = () => page.locator(`[role="treeitem"][data-path^="${folder}/"]`).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path!.split('/').pop()));
  await expect.poll(names).toEqual(['a.md', 'zebra.md', 'b.md']);
});
