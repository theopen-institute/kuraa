// Showing a view of the sidebar in the browser tests (0190): the files by ‹ in
// the bar above another view, Search by the magnifier above the files, any other
// view (the Library, Devices, the example's) from the workspaces' menu, below
// the workspaces.
import type { Page } from '@playwright/test';

export async function showView(page: Page, key: string): Promise<void> {
  if (key === 'files:files') {
    await page.getByTestId('sidebar-back').click();
    return;
  }
  if (key === 'search') {
    if (await page.getByTestId('sidebar-back').isVisible()) await page.getByTestId('sidebar-back').click();
    await page.getByTestId('sidebar-search').click();
    return;
  }
  await page.getByTestId('workspace-switcher').click();
  await page.getByTestId(`sidebar-view:${key}`).click();
}
