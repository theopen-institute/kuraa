// Opening Settings in the browser tests: Settings… at the foot of the sidebar's header menu (0429; ⚙ at
// the sidebar's foot before), which opens at You (0304); then at the workspace, which these tests are mostly about.
// Components (0095): Settings, at Components, where every component is listed in parts by whom it is for (0592, step
// 3): For you, how the workspace is organised, this device, the document formats.
import type { Page } from '@playwright/test';
import { openYourSettings } from './sidebar.js';

export async function openSettings(page: Page): Promise<void> {
  await openYourSettings(page);
  await page.getByTestId('settings-tab-workspace').click();
}

export async function openComponents(page: Page): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId('components').waitFor();
}

/** The app's own features under For you (Sidebar, File tree…), folded at first (0585, step 4): unfolded. */
export async function unfoldAppsOwn(page: Page): Promise<void> {
  const toggle = page.getByTestId('components-you').getByTestId('group-toggle:system');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

/** A component's page in Settings › Components (0585, step 2), from its name in the list shown. */
export async function openComponentPage(page: Page, id: string): Promise<void> {
  await page.getByTestId(`open-component-${id}`).click();
  await page.getByTestId(`component-page:${id}`).waitFor();
}
