// Showing a view of the sidebar in the browser tests (0190): Search by the
// magnifier above any view; yours (the Library, Devices) from the header's menu of
// places (0429); the workspace's (the files, the example's) from the menu of the
// shown view's name in the bar (0232; peers, 0276; with ＋'s, 0568), after going back to the open
// workspace from the header's menu where one of yours is shown; back from Search
// first. Settings from the foot of the header's menu (0429).
import { expect, type Page } from '@playwright/test';

/** The person's views (`scope: 'person'`, 0429), in the header's menu; every other is the workspace's. */
const YOURS = new Set(['library:library', 'devices:devices']);

export async function showView(page: Page, key: string): Promise<void> {
  if (key === 'search') {
    if (await page.getByTestId('sidebar-back').isVisible()) await page.getByTestId('sidebar-back').click();
    await page.getByTestId('sidebar-search').click();
    return;
  }
  if (await page.getByTestId('search-input').isVisible()) await page.getByTestId('sidebar-back').click();
  const menu = page.getByTestId('context-menu');
  if (YOURS.has(key)) {
    await page.getByTestId('workspace-switcher').click();
    await menu.getByTestId(`sidebar-view:${key}`).click();
    return;
  }
  // The workspace's: at one of yours, the open workspace chosen in the header's menu first (its view last shown).
  const into = page.getByTestId('sidebar-into-name');
  if (await into.isVisible()) {
    const name = ((await into.textContent()) ?? '').trim();
    await page.getByTestId('workspace-switcher').click();
    await menu.locator('[data-testid^="workspace:"]').filter({ hasText: name }).first().click();
    await menu.waitFor({ state: 'detached' });
  }
  // With the files alone the view's name lists no views (a menu of what ＋ makes, or none: 0568), and the files are shown.
  const views = page.getByTestId('sidebar-views');
  if (!(await views.isVisible())) return;
  await views.click();
  await menu.waitFor();
  const item = menu.getByTestId(`sidebar-view:${key}`);
  if (await item.count()) await item.click();
  else await page.keyboard.press('Escape');
}

/** Settings, at You (0304), from the foot of the header's menu (0429; ⚙ at the sidebar's foot before). */
export async function openYourSettings(page: Page): Promise<void> {
  // The menu opened again until Settings… is clicked: a header drawn again as the page settles (the workspaces
  // listed, say) can close it under the first click, and the item is then waited for until the test's time is up.
  const item = page.getByTestId('context-menu').getByTestId('workspace-settings');
  await expect(async () => {
    if (!(await item.isVisible())) await page.getByTestId('workspace-switcher').click();
    await item.click({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}
