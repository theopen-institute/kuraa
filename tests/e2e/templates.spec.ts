// Templates (docs/decisions/0211-templates.md): a folder made a templates folder
// from its menu and marked; New from template… on another folder's menu, a
// template chosen and a title given, the document made from it there and
// opened; a document saved as a template; the folder's template for new
// documents chosen, and ＋ with the folder shown beginning a document with it,
// its title to type; the templates folder an ordinary one again, its documents
// staying.
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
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

  // An ordinary folder again: asked first, its documents staying.
  await page.getByTestId(`folder:${kit}`).click({ button: 'right' });
  await page.getByTestId('context:unmake-templates').click();
  await page.getByTestId('ask').getByRole('button', { name: 'Stop using' }).click();
  await expect(page.getByTestId(`mark:templates:${kit}`)).toHaveCount(0);
  await expect.poll(() => existsSync(join(E2E.dir, `${kit}/.kuraa-templates.yml`))).toBe(false);
  expect(existsSync(join(E2E.dir, `${kit}/scene.md`))).toBe(true);
});
