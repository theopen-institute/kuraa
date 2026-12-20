// Your shortcuts (decision 0526): the shortcuts sheet changes them. A key given to an editor module's key (Bold's) does
// what it did in the editor, and its own key no longer; keys something has are offered to take from it; your changes
// are kept on reload; and they are all put back.
import { expect, test, type Page } from '@playwright/test';
import { E2E, KEYS } from './env.js';

const MAC = process.platform === 'darwin';
const MOD = MAC ? 'Meta' : 'Control';
/** The keys given Bold here, as pressed and as shown. */
const NEW_BOLD = `${MOD}+Alt+Shift+B`;
const NEW_BOLD_LABEL = MAC ? '⌥⇧⌘B' : 'Ctrl+Alt+Shift+B';

async function create(path: string, content: string): Promise<void> {
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  expect(res.status).toBe(201);
}

/** The sheet, open to change shortcuts. */
async function changing(page: Page) {
  await page.keyboard.press(`${MOD}+Slash`);
  const sheet = page.getByTestId('help');
  await expect(sheet).toBeVisible();
  await sheet.getByTestId('help-change').click();
  await expect(sheet.getByTestId('help-change')).toHaveAttribute('aria-pressed', 'true');
  return sheet;
}

/** Every shortcut put back, from the sheet (asked twice), if any was changed. */
async function putBack(page: Page) {
  const sheet = await changing(page);
  const all = sheet.getByTestId('help-reset-all');
  if (await all.count()) {
    await all.click();
    await all.click();
    await expect(all).toHaveCount(0);
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
}

test('shortcuts are changed on the sheet, the editor’s among them, taken from another, kept, and put back', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const path = `runs/shortcuts-${Date.now().toString(36)}.md`;
  await create(path, '# Keys\n\nalpha\n');
  await page.goto(`/?token=${E2E.token}&name=Keyholder&email=keys%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('alpha');
  await expect(page.getByTestId('status')).toContainText('Connected');
  await editor.locator('p', { hasText: 'alpha' }).click();
  await putBack(page);
  const bold = (word: string) => editor.locator('strong', { hasText: word });

  /**
   * On a line of its own after the text (where no bold goes on from the word before): the keys pressed, a word typed,
   * the keys again. Bold, where they are Bold's.
   */
  async function typeWith(keys: string, word: string) {
    await editor.locator('p').last().click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.press('Enter');
    await page.keyboard.press(keys);
    await page.keyboard.type(word);
    await page.keyboard.press(keys);
    await expect(editor).toContainText(word);
  }

  // As at first: ⌘B (Ctrl+B) makes bold.
  await typeWith(`${MOD}+B`, 'one');
  await expect(bold('one')).toHaveCount(1);

  try {
    // Bold given other keys: its button waits for them, then shows them, marked as yours.
    let sheet = await changing(page);
    const boldLine = sheet.getByTestId('help-line:Bold');
    await boldLine.getByTestId('help-slot').click();
    await expect(boldLine.getByTestId('help-slot')).toHaveText('Press keys…');
    // Not a shortcut: refused, saying why, still waiting.
    await page.keyboard.press('Shift+B');
    await expect(sheet.getByTestId('help-said')).toContainText('Hold ');
    await page.keyboard.press(NEW_BOLD);
    await expect(boldLine.getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);
    await expect(boldLine.getByTestId('help-reset')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // In the editor: the new keys make bold; ⌘B (Ctrl+B) no longer does, nor the browser's own bold.
    await typeWith(NEW_BOLD, 'two');
    await expect(bold('two')).toHaveCount(1);
    await typeWith(`${MOD}+B`, 'three');
    await expect(bold('three')).toHaveCount(0);
    await expect(editor.locator('b', { hasText: 'three' })).toHaveCount(0);

    // Kept on reload.
    await page.reload();
    await expect(editor).toContainText('alpha');
    await expect(page.getByTestId('status')).toContainText('Connected');
    sheet = await changing(page);
    await expect(sheet.getByTestId('help-line:Bold').getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);

    // Bold's keys asked for by Hide or show navigation: offered to take, taken; Bold has none.
    const nav = sheet.getByTestId('help-line:Hide or show navigation');
    await nav.getByTestId('help-slot').click();
    await page.keyboard.press(NEW_BOLD);
    await expect(sheet.getByTestId('help-said')).toContainText('is “Bold”. Use it for “Hide or show navigation” instead?');
    await sheet.getByTestId('help-take').click();
    await expect(nav.getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);
    await expect(sheet.getByTestId('help-line:Bold').getByTestId('help-slot')).toHaveText('None');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // Pressed in the editor, they are navigation's now: it goes away and comes back, and nothing turns bold.
    const sidebar = page.getByTestId('sidebar');
    await editor.locator('p').last().click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.press('Enter');
    await page.keyboard.press(NEW_BOLD);
    await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(2);
    await page.keyboard.press(NEW_BOLD);
    await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(200);
    await page.keyboard.type('four');
    await expect(editor).toContainText('four');
    await expect(bold('four')).toHaveCount(0);
  } finally {
    await page.keyboard.press('Escape');
    await putBack(page);
  }

  // Put back: ⌘B is Bold's again.
  await typeWith(`${MOD}+B`, 'five');
  await expect(bold('five')).toHaveCount(1);
});
