// Opening Settings in the browser tests: Settings… at the foot of the sidebar's header menu (0429; ⚙ at
// the sidebar's foot before), which opens at You (0304); then at the workspace, which these tests are mostly about.
// Components (0095): Settings, at Components, where every component is switched, at the tab of
// the tier that decides about a kind (0201, step 1b): Features, the workspace's, unless said.
import type { Page } from '@playwright/test';
import { openYourSettings } from './sidebar.js';

type Tier = 'host' | 'workspace' | 'you';
/** The tier that decides about a kind: the workspace turns features on and syncs; you have devices. */
const TIER_OF: Record<string, Tier> = { features: 'workspace', syncs: 'workspace', devices: 'you', formats: 'host', engines: 'host', environments: 'host', tools: 'host' };

export async function openSettings(page: Page): Promise<void> {
  await openYourSettings(page);
  await page.getByTestId('settings-tab-workspace').click();
}

export async function openComponents(page: Page, kind = 'features', tier: Tier = TIER_OF[kind] ?? 'host'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId(`tier:${tier}`).click();
}
