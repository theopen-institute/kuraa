// Templates (docs/decisions/0211-templates.md): a folder made a templates folder
// from its menu and marked; New from template… on another folder's menu, a
// template chosen and a title given, the document made from it there and
// opened; a document saved as a template; the folder's template for new
// documents chosen, and ＋ with the folder shown beginning a document with it,
// its title to type; the templates folder an ordinary one again, its documents
// staying. With shapes (0591): a draft begun from its folder's shape, and a
// document made from a shape by name in New from template….
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};
const doc = (path: string, content: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });

test('a templates folder: new documents from its templates, a document saved as one', async ({ page }) => {
  const id = Date.now().toString(36);
  const kit = `kit-${id}`;
  const book = `book-${id}`;
  expect((await doc(`${kit}/scene.md`, '---\ntitle: Scene\nstatus: To do\n---\n\n## Where\n\n## Who\n')).status).toBe(201);
  expect((await doc(`${book}/one.md`, '---\ntitle: One\n---\n\nIt began at sea.\n')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${kit}`).click({ button: 'right' });
  await page.getByTestId('context:make-templates').click();
  await expect(page.getByTestId(`mark:templates:${kit}`)).toBeVisible();
  await expect.poll(() => readIn(`${kit}/.kuraa-templates.yml`)).toContain('templates: true');

  // From another folder's menu: the template chosen (the only one), a title given, its filename shown as it is typed.
  await page.getByTestId(`folder:${book}`).click({ button: 'right' });
  await page.getByTestId('context:new-from-template').click();
  const dialog = page.getByTestId('new-from-template');
  await expect(dialog.getByTestId(`template:${kit}/scene.md`)).toBeChecked();
  await dialog.getByTestId('template-title').fill('At the harbour');
  await expect(dialog.getByTestId('template-path')).toContainText(`${book}/at-the-harbour.md`);
  await dialog.getByTestId('template-create').click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => readIn(`${book}/at-the-harbour.md`)).toContain('title: At the harbour');
  expect(readIn(`${book}/at-the-harbour.md`)).toContain('status: To do');
  expect(readIn(`${book}/at-the-harbour.md`)).toContain('## Where');
  // Opened.
  await expect(page.locator('.ProseMirror').first()).toContainText('Where');

  // A document saved as a template: copied into the templates folder.
  await page.getByTestId(`file:${book}/one.md`).click({ button: 'right' });
  await page.getByTestId('context:save-as-template').click();
  await expect.poll(() => readIn(`${kit}/one.md`)).toContain('It began at sea.');

  // The folder's template for new documents (step 2): a new document there begins with it, the cursor in its text (0303), its title to type.
  await page.getByTestId(`folder:${book}`).click({ button: 'right' });
  await page.getByTestId('context:template-for-new').click();
  await expect(dialog.getByTestId('template:blank')).toBeChecked();
  await dialog.getByTestId(`template:${kit}/scene.md`).check();
  await dialog.getByTestId('template-create').click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => readIn(`${book}/.kuraa-templates.yml`)).toContain(`new: ${kit}/scene.md`);
  // A folder inside it offers the same first, chosen until it chooses for itself (1111).
  await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${book}/act/two.md`, content: '---\ntitle: Two\n---\n' }) });
  await page.getByTestId(`folder:${book}`).click();
  await page.getByTestId(`folder:${book}/act`).click({ button: 'right' });
  await page.getByTestId('context:template-for-new').click();
  await expect(dialog.getByTestId('template:above')).toBeChecked();
  await expect(dialog).toContainText(`As in ‘${book}’: Scene`);
  await dialog.getByTestId('template:blank').check();
  await dialog.getByTestId('template-create').click();
  await expect.poll(() => readIn(`${book}/act/.kuraa-templates.yml`)).toContain('blank: true');
  await page.getByTestId(`folder:${book}`).click();
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  const title = page.getByTestId('editor').locator('h1.editor-title');
  await expect(page.getByTestId('editor')).toBeFocused();
  await expect(page.getByTestId('editor')).toContainText('Who');
  await title.click();
  await page.keyboard.type(`Cliffs ${id}`);
  const made = page.locator(`[role="treeitem"][aria-current="page"]`);
  await expect(made).toHaveAttribute('data-path', new RegExp(`^${book}/untitled-\\d{8}t\\d{4}z-[a-z0-9]{5}\\.md$`));
  const draftPath = (await made.getAttribute('data-path'))!;
  await expect.poll(() => readIn(draftPath)).toContain(`title: Cliffs ${id}`);
  expect(readIn(draftPath)).toContain('## Where');

  // An ordinary folder again: asked first, its documents staying. A templates folder is offered only that (0608), no
  // other kind of folder.
  await page.getByTestId(`folder:${kit}`).click({ button: 'right' });
  await expect(page.getByTestId('context:make-set')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Nor is a folder inside it, whose documents are templates too (1149), offered any.
  expect((await doc(`${kit}/more/letter.md`, '---\ntitle: Letter\n---\n')).status).toBe(201);
  const inner = page.getByTestId(`folder:${kit}/more`);
  if (!(await inner.isVisible())) await page.getByTestId(`folder:${kit}`).click();
  await inner.click({ button: 'right' });
  await expect(page.getByTestId('context:rename-folder')).toBeVisible();
  for (const kind of ['make-set', 'make-khaani', 'make-templates', 'unmake-templates']) await expect(page.getByTestId(`context:${kind}`)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByTestId(`folder:${kit}`).click({ button: 'right' });
  await page.getByTestId('context:unmake-templates').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Stop using' }).click();
  await expect(page.getByTestId(`mark:templates:${kit}`)).toHaveCount(0);
  await expect.poll(() => existsSync(join(E2E.dir, `${kit}/.kuraa-templates.yml`))).toBe(false);
  expect(existsSync(join(E2E.dir, `${kit}/scene.md`))).toBe(true);
});

// The words a template fills in: typed in the template's editor, they reach its file as typed, and a document made from
// it has the day, the writer and the folder in their place; so has a draft in a folder whose template it is.
test('a template fills in the date, the name and the folder', async ({ page }) => {
  const id = Date.now().toString(36);
  const kit = `fills-${id}`;
  const book = `log-${id}`;
  expect((await doc(`${kit}/.kuraa-templates.yml`, 'templates: true\n')).status).toBe(201);
  expect((await doc(`${kit}/log.md`, '---\ntitle: Log {{date}}\n---\n\nWritten\n')).status).toBe(201);
  expect((await doc(`${book}/one.md`, '---\ntitle: One\n---\n\nIt began at sea.\n')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const day = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  await page.getByTestId(`folder:${kit}`).click();
  await page.getByTestId(`file:${kit}/log.md`).click();
  await page.getByTestId('editor').getByText('Written').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' {{date}} by {{name}} in {{folder}}');
  await expect.poll(() => readIn(`${kit}/log.md`)).toContain('Written {{date}} by {{name}} in {{folder}}\n');

  await page.getByTestId(`folder:${book}`).click({ button: 'right' });
  await page.getByTestId('context:new-from-template').click();
  const dialog = page.getByTestId('new-from-template');
  await dialog.getByTestId(`template:${kit}/log.md`).check();
  // Its title begins as the template's, filled in.
  await expect(dialog.getByTestId('template-title')).toHaveValue(`Log ${day}`);
  await dialog.getByTestId('template-create').click();
  await expect(dialog).toHaveCount(0);
  const made = `${book}/log-${day}.md`;
  await expect.poll(() => readIn(made)).toContain(`Written ${day} by Writer in ${book}\n`);
  expect(readIn(made)).toContain(`title: Log ${day}`);

  await page.getByTestId(`folder:${book}`).click({ button: 'right' });
  await page.getByTestId('context:template-for-new').click();
  await dialog.getByTestId(`template:${kit}/log.md`).check();
  await dialog.getByTestId('template-create').click();
  await expect(dialog).toHaveCount(0);
  await page.getByTestId(`folder:${book}`).click();
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByTestId('editor')).toContainText(`Written ${day} by Writer in ${book}`);
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText(`Log ${day}`);
});

// Templates and shapes joined (0591): a shape applying to a folder begins New document there; a shape of the
// workspace's chosen by a field's value is offered in New from template…, and begins the document made from it.
test('shapes beside templates: a draft begun from its folder’s shape, a document made from a shape by name', async ({ page }) => {
  const id = Date.now().toString(36);
  const visits = `visits-${id}`;
  mkdirSync(join(E2E.dir, '.kuraa/shapes'), { recursive: true });
  writeFileSync(join(E2E.dir, `.kuraa/shapes/visit-${id}.yml`), `id: visit-${id}\nname: Visit\napplies: { folder: ${visits} }\nbody: section(notes) any*\nparts:\n  notes: { heading: { words: [Notes], id: notes }, content: "any*" }\n`);
  writeFileSync(join(E2E.dir, `.kuraa/shapes/talk-${id}.yml`), `id: talk-${id}\nname: Talk ${id}\napplies: { field: shape, is: talk-${id} }\nbody: section(questions) any*\nparts:\n  questions: { heading: { words: [Questions], id: questions }, content: "any*" }\n`);
  expect((await doc(`${visits}/first.md`, '---\ntitle: First\n---\n\nAt dawn.\n')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  // New document in the folder the visit shape applies to: begun with its section, its title to type.
  await page.getByTestId(`folder:${visits}`).click();
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByTestId('editor')).toContainText('Notes');
  await page.getByTestId('editor').locator('h1.editor-title').click();
  await page.keyboard.type(`Second ${id}`);
  const made = page.locator(`[role="treeitem"][aria-current="page"]`);
  await expect(made).toHaveAttribute('data-path', new RegExp(`^${visits}/`));
  const draftPath = (await made.getAttribute('data-path'))!;
  await expect.poll(() => readIn(draftPath)).toContain(`title: Second ${id}`);
  expect(readIn(draftPath)).toContain('## Notes {#notes}');

  // New from template…: the talk shape offered after the templates, and a document made from it.
  await page.getByTestId(`folder:${visits}`).click({ button: 'right' });
  await page.getByTestId('context:new-from-template').click();
  const dialog = page.getByTestId('new-from-template');
  await dialog.getByTestId(`template-shape:talk-${id}`).check();
  await dialog.getByTestId('template-title').fill('With the keeper');
  await expect(dialog.getByTestId('template-path')).toContainText(`${visits}/with-the-keeper.md`);
  await dialog.getByTestId('template-create').click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => readIn(`${visits}/with-the-keeper.md`)).toContain('title: With the keeper');
  expect(readIn(`${visits}/with-the-keeper.md`)).toContain(`shape: talk-${id}`);
  expect(readIn(`${visits}/with-the-keeper.md`)).toContain('## Questions {#questions}');
});

// A template of another kind, with a picture (1143): a new document in its folder is an R Markdown one, shows the picture
// before anything is written, and has it for its own once something is.
test('a new document has its template’s kind and its pictures', async ({ page }) => {
  const id = Date.now().toString(36);
  const kit = `kinds-${id}`;
  const book = `lab-${id}`;
  expect((await doc(`${kit}/.kuraa-templates.yml`, 'templates: true\n')).status).toBe(201);
  expect((await doc(`${kit}/run.Rmd`, '---\ntitle: Run\n---\n\nWhat was seen\n\n![The bench](run.Rmd.files/bench.png)\n')).status).toBe(201);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082', 'hex');
  expect((await fetch(`${E2E.url}/api/images?doc=${encodeURIComponent(`${kit}/run.Rmd`)}&name=bench.png`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'image/png' }, body: new Uint8Array(png) })).status).toBe(201);
  expect((await doc(`${book}/.kuraa-templates.yml`, `new: ${kit}/run.Rmd\n`)).status).toBe(201);
  expect((await doc(`${book}/one.md`, '---\ntitle: One\n---\n\nIt began.\n')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${book}`).click();
  await page.getByTestId(`file:${book}/one.md`).click();
  await expect(page.getByTestId('editor')).toContainText('It began.');
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('What was seen');
  await expect.poll(() => editor.getByRole('img', { name: 'The bench' }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1);
  await editor.getByText('What was seen').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' today');
  const made = page.locator('[role="treeitem"][aria-current="page"]');
  await expect(made).toHaveAttribute('data-path', new RegExp(`^${book}/untitled-[^/]+\\.Rmd$`));
  const path = (await made.getAttribute('data-path'))!;
  await expect.poll(() => readIn(path)).toContain('What was seen today');
  await expect.poll(() => existsSync(join(E2E.dir, `${path}.files/bench.png`))).toBe(true);
});
