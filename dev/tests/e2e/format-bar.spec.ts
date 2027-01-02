// The formatting bar over the text, on a computer (0396): shown at first, what the keys and the markdown do a click
// away, a style chosen by name (Normal text, Heading 1, 2, …); the file gets the markdown; hidden from the document's
// menu, and still hidden once the page is opened again. Faded while you type (0525).
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, MAC } from './env.js';

// The text does not move down as the bar comes (1134): its room is there from the start, however late the format's own
// part, which gives the buttons, is.
test('the text stays where it is first drawn as the formatting bar comes', async ({ page }) => {
  const path = `bar-room-${Date.now().toString(36)}.md`;
  expect((await fetch(`${E2E.url}/api/files`, {
    method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: '# Tidewater\n\nRising.\n' }),
  })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Bar%20Room&email=room%40example.org`);
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  // Where the text is in each frame, from the first it is drawn in.
  await page.evaluate(() => {
    const tops = ((window as unknown as { tops: number[] }).tops = []) as number[];
    const see = () => {
      const p = [...document.querySelectorAll('.editor-pane p')].find((x) => x.textContent === 'Rising.' && x.getClientRects().length > 0);
      if (p) tops.push(Math.round(p.getBoundingClientRect().top));
      requestAnimationFrame(see);
    };
    see();
  });
  await page.getByTestId(`file:${path}`).click();
  await expect(page.locator('.ProseMirror[contenteditable="true"][data-testid="editor"], [data-testid="editor"] .ProseMirror[contenteditable="true"]').first()).toBeVisible();
  await expect(page.getByTestId('format-bar-top')).toBeVisible();
  await expect(page.getByTestId('format-bar-coming')).toHaveCount(0);
  expect(await page.evaluate(() => [...new Set((window as unknown as { tops: number[] }).tops)])).toHaveLength(1);
});

test('the formatting bar over the text: bold and a heading level a click away, the markdown kept; hidden from the menu, and stays hidden', async ({ page }) => {
  const path = `format-bar-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: 'Tidewater rising.\n' }),
  });
  expect(res.status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Bar%20Tester&email=bar%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('Tidewater rising.');
  const bar = page.getByTestId('format-bar-top');
  const button = (b: string) => bar.getByTestId(`format-bar:${b}`);
  const style = button('heading');

  // Shown at first, over the text; each button's keys in its tooltip.
  await expect(bar).toBeVisible();
  await expect(button('bold')).toHaveAttribute('title', MAC ? 'Bold (⌘B)' : 'Bold (Ctrl+B)');
  // A computer's bar has no keyboard to put away.
  await expect(bar.getByTestId('format-bar:done')).toHaveCount(0);

  // Faded while you type (0525, on unless turned off): back once the pointer moves; rubbed out, the text as it was.
  await editor.locator('p', { hasText: 'Tidewater' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' x');
  await expect(bar).toHaveClass(/editor-format-bar-faded/);
  await page.mouse.move(10, 300);
  await page.mouse.move(40, 320);
  await expect(bar).not.toHaveClass(/editor-format-bar-faded/);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(editor.locator('p', { hasText: 'Tidewater' })).toHaveText('Tidewater rising.');

  // A word selected, Bold: bold, the button pressed, the text keeps the focus.
  await editor.locator('p', { hasText: 'Tidewater' }).click();
  await page.evaluate(() => {
    const text = [...document.querySelectorAll('[data-testid=editor] p')].find((p) => p.textContent?.startsWith('Tidewater'))!.firstChild!;
    document.getSelection()!.setBaseAndExtent(text, 0, text, 'Tidewater'.length);
  });
  await expect(button('link')).toBeEnabled();
  await button('bold').click();
  await expect(editor.locator('strong')).toHaveText('Tidewater');
  await expect(button('bold')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-testid=editor]') !== null)).toBe(true);

  // The style by name: Normal text here; Heading 2 chosen, a heading of that level, the text focused again.
  await expect(style).toHaveValue('paragraph');
  await style.selectOption('h2');
  await expect(editor.locator('h2')).toContainText('Tidewater rising.');
  await expect(style).toHaveValue('h2');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-testid=editor]') !== null)).toBe(true);

  // The file has the markdown, written by no one.
  const file = join(E2E.dir, path);
  await expect.poll(() => readFileSync(file, 'utf8'), { timeout: 10_000 }).toContain('## **Tidewater** rising.');

  // And back to Normal text.
  await style.selectOption('paragraph');
  await expect(editor.locator('h2')).toHaveCount(0);
  await expect(editor.locator('p', { hasText: 'Tidewater rising.' })).toBeVisible();

  // The style list opened with the pointer and left with nothing chosen: what is typed next goes to the text, not to
  // the list, where H chose Heading 1 and N Normal text, the text changing size at each key (0891).
  // The cursor put after the text by hand (a click here at times selected the whole line in WebKit), and taken: Bold
  // not pressed there.
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('[data-testid=editor] p')].find((p) => p.textContent?.startsWith('Tidewater'))!;
    const text = p.lastChild!.nodeType === Node.TEXT_NODE ? p.lastChild! : p.lastChild!.lastChild!;
    document.getSelection()!.collapse(text, text.textContent!.length);
  });
  await expect(button('bold')).toHaveAttribute('aria-pressed', 'false');
  await style.click();
  await page.keyboard.press('Escape');
  await page.keyboard.type('Hn');
  await expect(editor.locator('p', { hasText: 'Tidewater' })).toHaveText('Tidewater rising.Hn');
  await expect(editor.locator(':is(h1, h2, h3)', { hasText: 'Tidewater' })).toHaveCount(0);
  await expect(style).toHaveValue('paragraph');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');

  // In the Source view, none.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-source').click();
  await expect(bar).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-source').click();
  await expect(bar).toBeVisible();

  // Hidden from the document's menu; still hidden once the page is opened again; shown again.
  await page.getByTestId('document-menu-button').click();
  await expect(page.getByTestId('toggle-format-bar')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('toggle-format-bar').click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await page.getByTestId(`file:${path}`).click();
  await expect(editor).toContainText('Tidewater rising.');
  await expect(bar).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-format-bar').click();
  await expect(bar).toBeVisible();
});

test('the colour and alignment menus by their keys, and a word marked for the index, which lists it (1159)', async ({ page }) => {
  const path = `bar-keys-${Date.now().toString(36)}.md`;
  const file = () => readFileSync(join(E2E.dir, path), 'utf8');
  expect((await fetch(`${E2E.url}/api/files`, {
    method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: 'Tidewater rising.\n\n::: index\n\n:::\n' }),
  })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Bar%20Keys&email=keys%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const editor = page.getByTestId('editor');
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  const word = editor.locator('p', { hasText: 'Tidewater' });
  await expect(editor.getByTestId('made:index')).toContainText('No terms marked yet');

  // The word at its start, taken by double click; the keys once the editor knows it, as the bar's Link shows.
  await word.dblclick({ position: { x: 12, y: 10 } });
  await expect(page.getByTestId('format-bar-top').getByTestId('format-bar:link')).toBeEnabled();
  await page.keyboard.press('ControlOrMeta+Alt+Shift+x');
  await expect(editor.getByTestId('made:index').locator('[data-pos]')).toHaveText(['Tidewater']);
  await expect.poll(file, { timeout: 10_000 }).toContain('[Tidewater]{.index} rising.');

  await page.keyboard.press('ControlOrMeta+Alt+Shift+c');
  await page.getByTestId('colour:text:red').click();
  await expect.poll(file, { timeout: 10_000 }).toMatch(/\[Tidewater\]\{[^}]*\.red[^}]*\} rising\./);
  await page.keyboard.press('ControlOrMeta+Alt+Shift+a');
  await expect(page.getByTestId('align-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('align-menu')).toHaveCount(0);
});
