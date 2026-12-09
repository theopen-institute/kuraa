// Opening Settings in the browser tests: Settings… at the foot of the sidebar's header menu (0429; ⚙ at
// the sidebar's foot before), which opens at You (0304); then at the workspace, which these tests are mostly about.
// Components (0095): Settings, at Components, where every component is listed, with the filter (0585, step 3) at what
// the workspace decides for its features, unless said; at All for any other kind.
import type { Page } from '@playwright/test';
import { openYourSettings } from './sidebar.js';

type Show = 'all' | 'attention' | 'workspace' | 'you' | 'device';
/** The filter a kind is switched in: the workspace turns features on and syncs; the rest are listed in All. */
const SHOW_OF: Record<string, Show> = { features: 'workspace', syncs: 'workspace' };

export async function openSettings(page: Page): Promise<void> {
  await openYourSettings(page);
  await page.getByTestId('settings-tab-workspace').click();
}

export async function openComponents(page: Page, kind = 'features', show: Show = SHOW_OF[kind] ?? 'all'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-components').click();
  await page.getByTestId(`show:${show}`).click();
}

/** A component's page in Settings › Components (0585, step 2), from its name in the list shown. */
export async function openComponentPage(page: Page, id: string): Promise<void> {
  await page.getByTestId(`open-component-${id}`).click();
  await page.getByTestId(`component-page:${id}`).waitFor();
}
