// Your shortcuts (decision 0521): the shortcuts sheet changes them. A key given to an editor module's key (Bold's) does
// what it did in the editor, and its own key no longer; keys something has are offered to take from it; your changes
// are kept on reload; and they are all put back.
import { expect, test, type Page } from '@playwright/test';
import { E2E } from './env.js';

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

/** Select a word of the document's, by its text. */
async function selectWord(page: Page, word: string) {
  await page.getByTestId('editor').locator('p', { hasText: word }).click();
  await page.evaluate((w) => {
    const p = [...document.querySelectorAll('[data-testid="editor"] p')].find((el) => el.textContent?.includes(w))!;
    const text = p.firstChild!;
    const at = text.textContent!.indexOf(w);
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + w.length);
    const sel = getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  }, word);
}

test('shortcuts are changed on the sheet, the editor’s among them, taken from another, kept, and put back', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const path = `runs/shortcuts-${Date.now().toString(36)}.md`;
  await create(path, '# Keys\n\nalpha beta gamma delta\n');
  await page.goto(`/?token=${E2E.token}&name=Keyholder&email=keys%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toContainText('alpha beta');
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('editor').locator('p', { hasText: 'alpha' }).click();
  await putBack(page);

  try {
    // Bold given other keys: its button waits for them, then shows them, marked as yours.
    let sheet = await changing(page);
    const bold = sheet.getByTestId('help-line:Bold');
    await bold.getByTestId('help-slot').click();
    await expect(bold.getByTestId('help-slot')).toHaveText('Press keys…');
    // Not a shortcut: refused, saying why, still waiting.
    await page.keyboard.press('Shift+B');
    await expect(sheet.getByTestId('help-said')).toContainText('can’t be a shortcut');
    await page.keyboard.press(NEW_BOLD);
    await expect(bold.getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);
    await expect(bold.getByTestId('help-reset')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // In the editor: the new keys make bold; ⌘B (Ctrl+B) no longer does.
    await selectWord(page, 'beta');
    await page.keyboard.press(NEW_BOLD);
    await expect(page.getByTestId('editor').locator('strong')).toHaveText('beta');
    await selectWord(page, 'delta');
    await page.keyboard.press(`${MOD}+B`);
    await expect(page.getByTestId('editor').locator('strong')).toHaveCount(1);

    // Kept on reload.
    await page.reload();
    await expect(page.getByTestId('editor')).toContainText('alpha');
    await expect(page.getByTestId('status')).toContainText('Connected');
    sheet = await changing(page);
    await expect(sheet.getByTestId('help-line:Bold').getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);

    // Bold's keys asked for by Hide or show navigation: offered to take, taken; Bold has none.
    const nav = sheet.getByTestId('help-line:Hide or show navigation');
    await nav.getByTestId('help-slot').click();
    await page.keyboard.press(NEW_BOLD);
    await expect(sheet.getByTestId('help-said')).toContainText('already for “Bold”');
    await sheet.getByTestId('help-take').click();
    await expect(nav.getByTestId('help-slot')).toHaveText(NEW_BOLD_LABEL);
    await expect(sheet.getByTestId('help-line:Bold').getByTestId('help-slot')).toHaveText('None');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // Pressed in the editor, they are navigation's now: it goes away, and the text is as it was.
    const sidebar = page.getByTestId('sidebar');
    await page.getByTestId('editor').locator('p', { hasText: 'gamma' }).click();
    await page.keyboard.press(NEW_BOLD);
    await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(2);
    await expect(page.getByTestId('editor').locator('strong')).toHaveCount(1);
    await page.keyboard.press(NEW_BOLD);
    await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(200);
  } finally {
    await page.keyboard.press('Escape');
    await putBack(page);
  }

  // Put back: ⌘B is Bold's again.
  await selectWord(page, 'delta');
  await page.keyboard.press(`${MOD}+B`);
  await expect(page.getByTestId('editor').locator('strong')).toHaveCount(2);
});
