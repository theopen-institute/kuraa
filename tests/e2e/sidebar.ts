// Showing a view of the sidebar in the browser tests (0190): Search by the
// magnifier above any view, every view (the files, the Library, Devices, the
// example's) from the menu of the shown view's name in the bar (0232; peers, 0276),
// back from Search first.
import type { Page } from '@playwright/test';

export async function showView(page: Page, key: string): Promise<void> {
  if (key === 'search') {
    if (await page.getByTestId('sidebar-back').isVisible()) await page.getByTestId('sidebar-back').click();
    await page.getByTestId('sidebar-search').click();
    return;
  }
  if (await page.getByTestId('search-input').isVisible()) await page.getByTestId('sidebar-back').click();
  await page.getByTestId('sidebar-views').click();
  await page.getByTestId(`sidebar-view:${key}`).click();
}
