// Opening Settings in the browser tests: the gear beside the workspace's name (0590; Settings… at the foot of its menu
// before, 0770), then You (0304); then at the workspace, which these tests are mostly about.
// Components (0095): Settings, at Components, where every component is listed under a tab for the level it is switched
// at (0614): You (yours, the document formats, the blocks, the app's own), Workspace (how the open workspace is
// organised), Device (this device's, the host's other downloads). Only the tab shown is in the page; it opens at You.
import type { Page } from '@playwright/test';
import { openYourSettings } from './sidebar.js';

export type ComponentsTab = 'you' | 'workspace' | 'device';

export async function openSettings(page: Page): Promise<void> {
  await openYourSettings(page);
  await page.getByTestId('settings-tab-workspace').click();
}

/** Settings › Components, at one of its tabs (0614): You, where it opens, unless told. */
export async function openComponents(page: Page, tab: ComponentsTab = 'you'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId('components').waitFor();
  if (tab !== 'you') await page.getByTestId(`components-tab:${tab}`).click();
  await page.getByTestId(`components-${tab}`).waitFor();
}

/** A topic of Settings (1009): components' settings by what they are about, in the list beside the core's sections. */
export async function openTopic(page: Page, topic: 'editor' | 'notifications' | 'connections' | 'running-code'): Promise<void> {
  await openSettings(page);
  await page.getByTestId(`settings-tab-${topic}`).click();
  await page.getByTestId(`settings-topic-${topic}`).waitFor();
}

/** A tab of Settings › Components shown (0614), for a test going between them: only its switches are in the page. */
export async function componentsTab(page: Page, tab: ComponentsTab): Promise<void> {
  await page.getByTestId(`components-tab:${tab}`).click();
  await page.getByTestId(`components-${tab}`).waitFor();
}

/** The app's own features in the You tab (Sidebar, File tree…), open unless folded (1007): unfolded. */
export async function unfoldAppsOwn(page: Page): Promise<void> {
  await componentsTab(page, 'you');
  const toggle = page.getByTestId('components-you').getByTestId('group-toggle:system');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

/** A component's page in Settings › Components (0585, step 2), from its name in the list shown. */
export async function openComponentPage(page: Page, id: string): Promise<void> {
  await page.getByTestId(`open-component-${id}`).click();
  await page.getByTestId(`component-page:${id}`).waitFor();
}

/**
 * Claim ownership (0753), its dialog open: through its steps, reclaiming or contesting where it asks who you are, the
 * workspace's name typed (as the dialog names it), until the claim is made; the dialog closed after.
 */
export async function claimOwnership(page: Page, as?: 'reclaim' | 'contest'): Promise<void> {
  await page.getByTestId('claim-step-what').waitFor();
  await page.getByTestId('claim-next').click();
  if (as) {
    await page.getByTestId(as === 'reclaim' ? 'claim-reclaim' : 'claim-contest').check();
    await page.getByTestId('claim-next').click();
  }
  await page.getByTestId('claim-step-comes').waitFor();
  await page.getByTestId('claim-next').click();
  const name = page.getByTestId('claim-name');
  await name.fill((await name.getAttribute('data-name'))!);
  await page.getByTestId('claim-confirm').click();
  await page.getByTestId('claim-done').waitFor({ timeout: 30_000 });
  await page.getByTestId('claim-close').click();
}
