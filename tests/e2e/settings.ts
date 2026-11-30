// Opening Settings in the browser tests: Settings… at the foot of ＋'s menu (▾
// beside ＋, 0156), at the workspace.
// Components (0095): Settings, at Components, where every component is switched,
// at the tab of a kind (0104): Features unless said.
import type { Page } from '@playwright/test';

export async function openSettings(page: Page): Promise<void> {
  await page.getByTestId('new-menu-more').click();
  await page.getByTestId('context:settings').click();
}

export async function openComponents(page: Page, kind = 'features'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId(`kind:${kind}`).click();
}
