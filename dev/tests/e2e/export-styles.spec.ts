// Export styles chosen and edited in the Export panel (docs/decisions/0471-export-styles.md, step 3): one of Kuraa's
// starting styles chosen, copied into the workspace and named in the document's header, the page rendered in it;
// edited, saved into its file as it changes, the page rendered again; a new style made from it and chosen; none.
// Needs only the programs pnpm install fetches.
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pandocWasm } from '../../../components/render-pandoc/src/where.js';
import { E2E } from './env.js';

test.skip(!pandocWasm(), 'pandoc has not been fetched (node dev/scripts/fetch-render-tools.mjs)');

test('a style chosen, edited and made in the Export panel, the page rendered in it', async ({ page }) => {
  test.setTimeout(120_000);
  const folder = `styles-${Date.now().toString(36)}`;
  const path = `${folder}/tide.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: '---\ntitle: "Tide tables"\n---\n\nThe tide was out.\n' }),
  });
  expect(res.status).toBe(201);
  const file = () => readFileSync(join(E2E.dir, path), 'utf8');
  const styleFile = (id: string) => join(E2E.dir, '.kuraa', 'styles', id, 'style.yml');
  // The styles it makes are the workspace's, not its folder's: a retry starts without the first try's.
  for (const id of ['book', 'tide-book', 'tide-book-2', 'harbour']) rmSync(join(E2E.dir, '.kuraa', 'styles', id), { recursive: true, force: true });

  await page.goto(`/?token=${E2E.token}&name=Styler&email=s%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const panel = page.getByTestId('preview-panel');
  await expect(panel.getByTestId('render-status')).toContainText('Rendered to HTML.', { timeout: 60_000 });
  const root = page.frameLocator('[data-testid="render-frame"]').locator('html');

  // A starting style: copied in, named in the header, the page rendered in it.
  const choice = panel.getByTestId('style-choice');
  await expect(choice).toHaveValue('');
  await choice.selectOption('book');
  await expect.poll(file).toContain('style: book');
  expect(existsSync(styleFile('book'))).toBe(true);
  await expect(panel.getByTestId('render-status')).toContainText('Styled by Book.', { timeout: 60_000 });
  await expect(choice).toHaveValue('book');

  // Edited: saved into its file a moment after the change, the page rendered again in its new size.
  await panel.getByTestId('style-edit').click();
  const editor = panel.getByTestId('style-editor');
  await editor.getByTestId('style-fontsize').fill('15');
  await expect(editor.getByTestId('style-editor-status')).toHaveText('Saved.');
  expect(readFileSync(styleFile('book'), 'utf8')).toMatch(/^fontsize: 15$/m);
  // The frame may be rendered again as it is read (Firefox): read again, not failed at once.
  await expect.poll(() => root.evaluate((e) => getComputedStyle(e).fontSize).catch(() => null), { timeout: 60_000 }).toBe('20px');
  // A setting no style may have is not saved, and says why.
  await editor.getByTestId('style-margin').fill('wide');
  await expect(editor.getByTestId('style-editor-status')).toContainText('Not saved: margin');
  await editor.getByTestId('style-margin').fill('2cm');
  await editor.getByTestId('style-editor-done').click();
  await expect(editor).toBeHidden();

  // A new style from it, named from its name, chosen for the document.
  await panel.getByTestId('style-new').click();
  await panel.getByTestId('style-name').fill('Tide book');
  await expect(panel.getByTestId('style-editor-status')).toHaveText('Saved.');
  await expect.poll(file).toContain('style: tide-book');
  expect(readFileSync(styleFile('tide-book'), 'utf8')).toMatch(/^name: Tide book$/m);
  await panel.getByTestId('style-editor-done').click();
  await expect(choice).toHaveValue('tide-book');

  // Saved as one file (step 4), and added back from it: a style of its own, the document's.
  const saving = page.waitForEvent('download');
  await panel.getByTestId('style-save-file').click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe('tide-book.kuraa-style');
  const saved = readFileSync((await download.path())!);
  expect(saved.toString('utf8')).toMatch(/^name: Tide book$/m);
  await panel.getByTestId('style-file-input').setInputFiles({ name: 'tide-book.kuraa-style', mimeType: 'application/octet-stream', buffer: saved });
  await expect.poll(file).toContain('style: tide-book-2');
  await expect(choice).toHaveValue('tide-book-2');
  await expect(choice.locator('option[value="tide-book-2"]')).toHaveText('Tide book');

  // Dropped on the panel from the computer: added, and the document's.
  await panel.evaluate((el, text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], 'Harbour.kuraa-style', { type: 'application/octet-stream' }));
    const at = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, dataTransfer: data, clientX: at.left + 20, clientY: at.top + 20 };
    for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, o));
  }, 'name: Harbour\nfontsize: 13\n');
  await expect.poll(file).toContain('style: harbour');
  await expect(choice).toHaveValue('harbour');

  // None: pandoc's own look, whatever the default.
  await choice.selectOption('none');
  await expect.poll(file).toContain('style: none');
  await expect(panel.getByTestId('render-status')).not.toContainText('Styled by', { timeout: 60_000 });
});

test('a Quarto document opens as one, and is exported with the document it includes, its code shown (1158)', async ({ page }) => {
  test.setTimeout(120_000);
  const folder = `quarto-${Date.now().toString(36)}`;
  const files = {
    [`${folder}/_methods.md`]: 'We counted crabs at low tide.\n',
    [`${folder}/paper.qmd`]: '---\ntitle: "Crabs"\n---\n\nBefore it.\n\n{{< include _methods.md >}}\n\n```{r}\n#| label: count\nmean(crabs)\n```\n',
  };
  for (const [path, content] of Object.entries(files)) {
    const res = await fetch(`${E2E.url}/api/files`, {
      method: 'POST',
      headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ path, content }),
    });
    expect(res.status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Styler&email=s%40example.org`);
  await page.getByTestId(`file:${folder}/paper.qmd`).click();
  await expect(page.getByTestId('editor')).toContainText('Before it.');
  await expect(page.getByTestId('editor').locator('.format-pandoc-include')).toBeVisible();
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  await expect(page.getByTestId('preview-panel').getByTestId('render-status')).toContainText('Rendered to HTML.', { timeout: 60_000 });
  const body = page.frameLocator('[data-testid="render-frame"]').locator('body');
  await expect(body).toContainText('We counted crabs at low tide.');
  await expect(body.locator('pre')).toHaveText('mean(crabs)');
});
