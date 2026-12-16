// Clicking the editor's empty space puts the cursor somewhere useful: the end of
// the document below the text, the nearest point on the line beside it.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';

async function openNew(page: Page, path: string, content: string): Promise<void> {
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Clicker&email=click%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('peers')).toContainText('Clicker');
  // Its scroll area there before the tests measure it (it can come a moment after the peers, in Firefox).
  await expect(page.locator('.editor-scroll:not(.editor-preview)')).toBeVisible();
}

/** Click the editor's scroll area at a fraction of its width, `fromBottom` px above its bottom edge. */
async function clickBlank(page: Page, xFraction: number, fromBottom: number): Promise<void> {
  const box = (await page.locator('.editor-scroll:not(.editor-preview)').boundingBox())!;
  await page.mouse.click(box.x + box.width * xFraction, box.y + box.height - fromBottom);
}

test('a click below the text puts the cursor at the end; beside a line, on that line', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.md`;
  await openNew(page, path, '# One line\n');
  const editor = page.getByTestId('editor');

  await clickBlank(page, 0.5, 40);
  await page.keyboard.type(' and more');
  await expect(editor.locator('h1:not(.editor-title)')).toHaveText('One line and more');

  // The left margin, level with the heading: the start of that line.
  const h1 = (await editor.locator('h1:not(.editor-title)').boundingBox())!;
  const scroll = (await page.locator('.editor-scroll:not(.editor-preview)').boundingBox())!;
  await page.mouse.click(scroll.x + 8, h1.y + h1.height / 2);
  await page.keyboard.type('Just ');
  await expect(editor.locator('h1:not(.editor-title)')).toHaveText('Just One line and more');

  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe('# Just One line and more\n');
});

test('the same in a source file', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.R`;
  await openNew(page, path, 'x <- 1');
  await clickBlank(page, 0.5, 40);
  await page.keyboard.type(' + 1');
  await expect(page.getByTestId('editor').locator('.line').first()).toHaveText('x <- 1 + 1');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe('x <- 1 + 1');
});

test('below a document that ends with a code block, a click starts a new paragraph', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.md`;
  const start = '# Another\n\n```{something}\ncode here\n```\n';
  await openNew(page, path, start);
  const editor = page.getByTestId('editor');

  await clickBlank(page, 0.5, 40);
  await page.keyboard.type('More text');
  await expect(editor.locator('p')).toHaveText('More text');
  await expect(editor.locator('.editor-code-node')).toContainText('code here');
  await expect(editor.locator('.editor-code-node')).not.toContainText('More text');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${start}\nMore text\n`);
});

test('below a document that ends with a table, a click starts a new paragraph', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.md`;
  const start = '# Another\n\n| a | b |\n|---|---|\n| 1 | 2 |\n';
  await openNew(page, path, start);
  const editor = page.getByTestId('editor');

  await clickBlank(page, 0.5, 40);
  await page.keyboard.type('More text');
  await expect(editor.locator('p:not(td p):not(th p)')).toHaveText('More text');
  await expect(editor.locator('table')).not.toContainText('More text');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${start}\nMore text\n`);
});

test('below a document that ends with a callout, a click starts a new paragraph after it', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.md`;
  const start = '# Another\n\n::: {.callout-tip}\nUse judgment\n:::\n';
  await openNew(page, path, start);
  const editor = page.getByTestId('editor');

  await clickBlank(page, 0.5, 40);
  await page.keyboard.type('More text');
  await expect(editor.locator('.format-pandoc-div')).not.toContainText('More text');
  await expect(editor.locator('.format-pandoc-div')).toContainText('Use judgment');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${start}\nMore text\n`);
});

/** Click halfway down the space between two blocks, a little in from their left edge. */
async function clickBetween(page: Page, above: Locator, below: Locator): Promise<void> {
  const a = (await above.boundingBox())!;
  const b = (await below.boundingBox())!;
  await page.mouse.click(a.x + 8, (a.y + a.height + b.y) / 2);
}

test('between two tables, a click puts the cursor in the space between them, and typing there starts a paragraph', async ({ page }) => {
  const path = `runs/click-${Date.now().toString(36)}.md`;
  const one = '| a | b |\n|---|---|\n| 1 | 2 |\n';
  const two = '| c | d |\n|---|---|\n| 3 | 4 |\n';
  await openNew(page, path, `${one}\n${two}`);
  const editor = page.getByTestId('editor');
  const tables = editor.locator('table');
  await expect(tables).toHaveCount(2);

  await clickBetween(page, tables.nth(0), tables.nth(1));
  await expect(editor.locator('.ProseMirror-gapcursor')).toHaveCount(1);
  await page.keyboard.type('Between');
  await expect(tables).toHaveCount(2);
  await expect(tables.nth(0)).not.toContainText('Between');
  await expect(tables.nth(1)).not.toContainText('Between');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${one}\nBetween\n\n${two}`);
});

test('the arrows stop between two tables, and Enter there starts a paragraph', async ({ page }) => {
  const path = `runs/arrows-${Date.now().toString(36)}.md`;
  const one = '| a | b |\n|---|---|\n| 1 | 2 |\n';
  const two = '| c | d |\n|---|---|\n| 3 | 4 |\n';
  await openNew(page, path, `${one}\n${two}`);
  const editor = page.getByTestId('editor');
  // The cursor in the first table's last cell, at its end: a letter typed there and taken out again, as the editor has
  // the place a first click in it puts the cursor only a moment later.
  const cell = editor.locator('table').first().locator('td').last();
  await cell.click();
  await page.keyboard.press('End');
  await page.keyboard.type('5');
  await expect(cell).toHaveText('25');
  await page.keyboard.press('Backspace');
  await expect(cell).toHaveText('2');
  await page.keyboard.press('ArrowDown');
  await expect(editor.locator('.ProseMirror-gapcursor')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Between');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${one}\nBetween\n\n${two}`);
});

test('between two code blocks, a click or the arrows put the cursor between them', async ({ page }) => {
  const path = `runs/arrows-${Date.now().toString(36)}.md`;
  const one = '```r\nx <- 1\n```\n';
  const two = '```r\ny <- 2\n```\n';
  const three = '```r\nz <- 3\n```\n';
  await openNew(page, path, `${one}\n${two}\n${three}`);
  const editor = page.getByTestId('editor');
  const blocks = editor.locator('.editor-code-node');
  await expect(blocks).toHaveCount(3);

  // From the end of the first block's code, down: between the blocks, not in the second.
  await blocks.first().locator('.cm-line').first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await expect(editor.locator('.ProseMirror-gapcursor')).toHaveCount(1);
  await page.keyboard.type('Between');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${one}\nBetween\n\n${two}\n${three}`);

  // The space between the second and the third clicked.
  await clickBetween(page, blocks.nth(1), blocks.nth(2));
  await expect(editor.locator('.ProseMirror-gapcursor')).toHaveCount(1);
  await page.keyboard.type('Clicked');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe(`${one}\nBetween\n\n${two}\nClicked\n\n${three}`);
});

test('Copy in a code block’s header puts all of its code on the clipboard', async ({ page }) => {
  // The clipboard stood in for, alike in every engine: what is written to it kept to read back.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t: string) => void ((window as unknown as { copied: string }).copied = t) },
    });
  });
  const path = `runs/copy-${Date.now().toString(36)}.Rmd`;
  await openNew(page, path, '# Copy\n\n```{r setup}\nx <- 1\ny <- x + 1\n```\n');
  const copy = page.getByTestId('editor').locator('.editor-code-node').getByTestId('code-copy');
  await copy.click();
  await expect(copy).toHaveText('Copied');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe('x <- 1\ny <- x + 1');
  await expect(copy).toHaveText('Copy');
});

test('a code block’s header selects the block: Delete takes it out, typing replaces it; Backspace takes out an empty one', async ({ page }) => {
  const path = `runs/delete-${Date.now().toString(36)}.Rmd`;
  await openNew(page, path, '# Delete\n\n```{r setup}\nx <- 1\n```\n\nAfter\n\n```r\ny <- 2\n```\n\n```{r}\n```\n');
  const editor = page.getByTestId('editor');
  const blocks = editor.locator('.editor-code-node');
  await expect(blocks).toHaveCount(3);
  // Its header clicked (not its language): the whole block selected, then Delete.
  await blocks.first().getByTestId('code-header').click({ position: { x: 300, y: 8 } });
  await expect(blocks.first()).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.press('Delete');
  await expect(blocks).toHaveCount(2);
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).not.toContain('x <- 1');

  // Selected, then typed over: what is typed in its place.
  await blocks.first().getByTestId('code-header').click({ position: { x: 300, y: 8 } });
  await expect(blocks.first()).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.type('Instead');
  await expect(blocks).toHaveCount(1);
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toContain('After\n\nInstead\n');

  // The empty one left: Backspace in it leaves a paragraph to type in.
  await editor.locator('.editor-code-node .cm-content').click();
  await page.keyboard.press('Backspace');
  await expect(editor.locator('.editor-code-node')).toHaveCount(0);
  await page.keyboard.type('Typed');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe('# Delete\n\nAfter\n\nInstead\n\nTyped\n');
});

test('arrow keys leave a code block that ends or starts the document', async ({ page }) => {
  const path = `runs/arrows-${Date.now().toString(36)}.md`;
  await openNew(page, path, '```r\nx <- 1\n```\n');
  const editor = page.getByTestId('editor');
  await editor.locator('.cm-line').first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('After');
  await editor.locator('.cm-line').first().click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('Before');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe('Before\n\n```r\nx <- 1\n```\n\nAfter\n');
});

test('below the footnotes, a click goes to the end of the last note and adds nothing', async ({ page }) => {
  const path = `runs/click-notes-${Date.now().toString(36)}.md`;
  const start = 'Main text.[^a]\n\n[^a]: The note.\n';
  await openNew(page, path, start);
  const editor = page.getByTestId('editor');

  await clickBlank(page, 0.5, 40);
  await clickBlank(page, 0.5, 40);
  await clickBlank(page, 0.5, 40);
  await page.keyboard.type(' More.');
  await expect(editor.locator('aside.format-pandoc-note .format-pandoc-note-body')).toHaveText('The note. More.');
  await expect(editor.locator('p')).toHaveCount(2); // the main paragraph and the note's
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toBe('Main text.[^a]\n\n[^a]: The note. More.\n');
});

test('a drag that starts in the empty space selects, as in the text; so does Shift-click there', async ({ page }) => {
  const path = `runs/drag-${Date.now().toString(36)}.md`;
  await openNew(page, path, 'First line.\n\nSecond line.\n\nThird line.\n');
  const editor = page.getByTestId('editor');
  const scroll = (await page.locator('.editor-scroll:not(.editor-preview)').boundingBox())!;
  const first = (await editor.locator('p').nth(0).boundingBox())!;
  const second = (await editor.locator('p').nth(1).boundingBox())!;

  // From the left margin level with the first line, to the right margin level with the second.
  await page.mouse.move(scroll.x + 8, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(scroll.x + scroll.width - 8, second.y + second.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString().replace(/\s+/g, ' ').trim())).toBe('First line. Second line.');

  // Shift-click below the text: from the cursor to the end.
  await editor.locator('p').nth(1).click();
  await page.keyboard.press(KEYS.lineStart);
  await page.keyboard.down('Shift');
  await page.mouse.click(scroll.x + scroll.width / 2, scroll.y + scroll.height - 40);
  await page.keyboard.up('Shift');
  expect(await page.evaluate(() => window.getSelection()?.toString().replace(/\s+/g, ' ').trim())).toBe('Second line. Third line.');
});
