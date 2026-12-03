// Opening Settings in the browser tests: ⚙ at the foot of the sidebar, at its right
// (0186, 0190), which opens at You (0304); then at the workspace, which these tests are mostly about.
// Components (0095): Settings, at Components, where every component is switched, at the tab of
// the tier that decides about a kind (0201, step 1b): Features, the workspace's, unless said.
import type { Page } from '@playwright/test';

type Tier = 'host' | 'workspace' | 'you';
/** The tier that decides about a kind: the workspace turns features on and syncs; you have references and devices. */
const TIER_OF: Record<string, Tier> = { features: 'workspace', syncs: 'workspace', references: 'you', devices: 'you', voices: 'you', formats: 'host', engines: 'host', environments: 'host', tools: 'host' };

export async function openSettings(page: Page): Promise<void> {
  await page.getByTestId('sidebar-settings').click();
  await page.getByTestId('settings-tab-workspace').click();
}

export async function openComponents(page: Page, kind = 'features', tier: Tier = TIER_OF[kind] ?? 'host'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId(`tier:${tier}`).click();
}
