// Components from elsewhere in Settings › Components, under its Device tab (decision 0196, step 8; 0614): the
// Components folder's, one that failed listed with why (the app started without it); one added from a folder by the
// owner, and in use once the page has loaded again.
import { expect, test } from '@playwright/test';
import { cpSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub } from '../../packages/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '../../packages/run-components/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';
import { openComponents } from './settings.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`../../packages/host/test/fixtures/${name}`, import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('components from elsewhere: one that failed listed with why, one added from a folder', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-'));
  const app = join(base, 'app');
  const folder = join(app, 'components');
  mkdirSync(folder, { recursive: true });
  cpSync(fixture('acme-wrong'), join(folder, 'acme-wrong'), { recursive: true });
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    componentsDir: folder,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS },
  });
  await hub.hub.create('Notes');
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openComponents(page, 'device');
    const elsewhere = page.getByTestId('components-elsewhere');
    await expect(elsewhere.getByTestId('components-folder')).toContainText(folder);
    // The one that failed: listed, saying why; the app started without it.
    const wrong = elsewhere.getByTestId('component-elsewhere:acme.wrong');
    await expect(wrong.getByTestId('component-problem')).toContainText('Not in use: The component');
    await expect(wrong.getByTestId('component-problem')).toContainText(`ids that are not its publisher's: "search"`);

    // Added from a folder, chosen in the page's own picker.
    await elsewhere.getByTestId('component-add').click();
    const picker = page.getByTestId('folder-picker');
    // Its first place (home) said first: arriving while the path is typed, it would be typed into, not over.
    await expect(picker.getByTestId('folder-picker-path')).not.toHaveValue('');
    await picker.getByTestId('folder-picker-path').fill(fixture('acme-sepia'));
    await picker.getByTestId('folder-picker-path').press('Enter');
    await expect(picker.getByTestId('folder-picker-path')).toHaveValue(fixture('acme-sepia'));
    // The page loads again a moment after it is said (ComponentsElsewhere): waited for, as Settings, open still till
    // then, is closed by it (the helper opens Settings only where its You tab is not shown, 0770).
    const reloaded = page.waitForEvent('load', { timeout: 15_000 });
    await picker.getByTestId('folder-picker-choose').click();
    await expect(elsewhere.getByTestId('component-added')).toContainText('@acme/kuraa-sepia added');
    await reloaded;
    // The theme is the host's, to choose in Settings › You.
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes', { timeout: 15_000 });
    await openComponents(page, 'device');
    await expect(page.getByTestId('component-elsewhere:acme.sepia')).toBeVisible();
    await expect(page.getByTestId('component-elsewhere:acme.sepia').getByTestId('component-problem')).toHaveCount(0);
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByTestId('theme-choice').locator('option', { hasText: 'Sepia' })).toHaveCount(1);
  } finally {
    await hub.close();
  }
});
