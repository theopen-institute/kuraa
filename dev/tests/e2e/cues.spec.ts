// Formatting comes from typing markdown too (beside the formatting bar, 0396). Each cue turns
// into the construct it stands for, and the file on disk gets that markdown back
// (a cue that did nothing would be written escaped, as \*\*bold\*\*).
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';

const MAC = process.platform === 'darwin';

test('typing markdown formats the text, and the file keeps that markdown', async ({ page }) => {
  const path = `runs/cues-${Date.now().toString(36)}.Rmd`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: '# Cues\n\nStart here.\n' }),
  });
  expect(res.status).toBe(201);

  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Cue%20Tester&email=cues%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const editor = page.getByTestId('editor');
  await expect(page.getByTestId('status')).toContainText('Connected');
  await expect(page.getByTestId('peers')).toContainText('Cue Tester');

  // History closed.
  await expect(page.getByTestId('history')).toHaveCount(0);

  await editor.locator('p', { hasText: 'Start here.' }).click();
  await page.keyboard.press(MAC ? 'Meta+ArrowRight' : 'End');
  // ProseMirror picks up a caret moved by click or arrow key from the browser's
  // selectionchange event, a few milliseconds later; Enter is a command on that caret.
  await page.waitForTimeout(100);
  const type = (text: string) => page.keyboard.type(text, { delay: 15 });

  await page.keyboard.press('Enter');
  await type('Plain **bold** and *it* and `code` and ~~gone~~ and H~2~O and [site](https://example.org) and $x$ done.');
  await expect(editor.locator('strong')).toHaveText('bold');
  await expect(editor.locator('em')).toHaveText('it');
  await expect(editor.locator('code')).toHaveText('code');
  await expect(editor.locator('s')).toHaveText('gone');
  await expect(editor.locator('sub')).toHaveText('2');
  await expect(editor.locator('a[href="https://example.org"]')).toHaveText('site');
  await expect(editor.locator('.format-pandoc-math-inline')).toHaveCount(1);
  // Typeset in KaTeX's look, its stylesheet scoped as the page was built (0523), and its font found where the build put it.
  const katex = editor.locator('.editor-typeset .katex').first();
  await expect(katex).toBeVisible();
  await expect.poll(() => katex.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('KaTeX_Main');
  await expect.poll(() => page.evaluate(async () => (await document.fonts.load('1em KaTeX_Main')).length), { timeout: 10_000 }).toBeGreaterThan(0);
  expect(await page.evaluate(() => {
    const selectors: string[] = [];
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
      for (const rule of sheet.cssRules) if (rule instanceof CSSStyleRule) selectors.push(rule.selectorText);
    }
    return { scoped: selectors.some((s) => s.startsWith('.editor-typeset .katex .mfrac')), bare: selectors.some((s) => s.startsWith('.katex .mfrac')) };
  })).toEqual({ scoped: true, bare: false });

  // Backspace straight after a cue undoes it, leaving the typed markdown.
  await type(' **raw**');
  await page.keyboard.press('Backspace');
  await expect(editor).toContainText('done. **raw**');

  await page.keyboard.press('Enter');
  await type('## ');
  await type('Heading');
  await expect(editor.locator('h2')).toHaveText('Heading');

  // A fence and Enter starts a chunk; a closing fence and Enter ends it.
  await page.keyboard.press('Enter');
  await type('```{r setup}');
  await page.keyboard.press('Enter');
  await type('x <- 1');
  await page.keyboard.press('Enter');
  await type('```');
  await page.keyboard.press('Enter');
  await type('---');
  await type('- item');
  await expect(editor.locator('hr')).toHaveCount(1);
  await expect(editor.locator('ul li')).toHaveText('item');

  const file = join(E2E.dir, path);
  await expect.poll(() => readFileSync(file, 'utf8'), { timeout: 10_000 }).toContain('- item');
  const text = readFileSync(file, 'utf8');
  expect(text).toContain('Plain **bold** and *it* and `code` and ~~gone~~ and H~2~O and [site](https://example.org) and $x$ done. \\*\\*raw\\*\\*');
  expect(text).toContain('## Heading');
  expect(text).toMatch(/```\{r setup\}\nx <- 1\n```/);
  expect(text).toMatch(/\n(?:---|\* \* \*|-{3,})\n/);
});

test('a formula in the line is changed in its place, drawn below as it is typed (1117)', async ({ page }) => {
  const path = `runs/formula-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'The tide is $h$ metres, and the wind $w$ knots, so $x$ is gone.\n' }),
  });
  expect(res.status).toBe(201);
  const onDisk = () => readFileSync(join(E2E.dir, path), 'utf8').replace(/^---[\s\S]*?---\n+/, '').trim();
  await page.goto(`/?token=${E2E.token}&name=Cue%20Tester&email=cues%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const editor = page.getByTestId('editor');
  const formulas = editor.locator('.format-pandoc-math-inline');
  /** A formula as it is drawn: what a click lands on. */
  const ink = (n: number) => formulas.nth(n).locator('.katex-html .mord').first(); // stale-specs: mord is KaTeX's
  const field = editor.locator('.editor-atom-field');
  const drawn = editor.locator('.editor-atom-drawn');
  await expect(formulas.first().locator('.katex').first()).toBeVisible();

  // Clicked: its TeX, all of it selected; drawn below as it is typed, or why it cannot be.
  await ink(0).click();
  await expect(field).toBeFocused();
  await page.keyboard.type('\\frac{h');
  await expect(drawn).toHaveClass(/editor-atom-why/);
  await page.keyboard.type('}{2}');
  await expect(drawn.locator('.mfrac').first()).toBeVisible();
  // Kept by Enter, the cursor after it.
  await page.keyboard.press('Enter');
  await expect(field).toHaveCount(0);
  await expect(formulas.first().locator('.mfrac').first()).toBeVisible();
  await page.keyboard.type(' or so');
  await expect.poll(onDisk).toBe('The tide is $\\frac{h}{2}$ or so metres, and the wind $w$ knots, so $x$ is gone.');

  // Escape leaves it as it was; a click elsewhere keeps what is typed.
  await ink(1).click();
  await page.keyboard.type('q');
  await page.keyboard.press('Escape');
  await expect(field).toHaveCount(0);
  await ink(1).click();
  await page.keyboard.type('w_{10}');
  await editor.getByText('The tide is').click({ position: { x: 5, y: 5 } });
  await expect.poll(onDisk).toContain('the wind $w_{10}$ knots');

  // Selected from the keyboard, Enter shows it; emptied, it is taken away; one Undo brings it back.
  await ink(2).click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(field).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(formulas.nth(2)).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await expect.poll(onDisk).toContain('knots, so  is gone.');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(onDisk).toContain('knots, so $x$ is gone.');
});
