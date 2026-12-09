// Scope (0417 §10, step 5a): a device's features switched in Settings › Host, kept by the hub where the page is
// its owner's, else by the browser (one browser's choice not another's); a person's in Settings › Components › You, on
// for you with no workspace open too; neither listed for a workspace to switch.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHost, startHub } from '../../packages/host/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';
import { openSettings } from './settings.js';
import { openYourSettings } from './sidebar.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

async function ownHub(o: { workspace?: boolean } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-scope-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS },
  });
  if (o.workspace !== false) await hub.hub.create('Notes');
  return hub;
}

/** Settings, with a workspace open or none: at the foot of the sidebar's header menu (0429), else the menu drawn where no navigation is. */
async function openSettingsAnyhow(page: Page): Promise<void> {
  const sidebar = page.getByTestId('workspace-switcher');
  const fallback = page.getByTestId('fallback-menu');
  await expect(sidebar.or(fallback).first()).toBeVisible();
  if (await sidebar.isVisible()) await openYourSettings(page);
  else {
    await fallback.click();
    await page.getByTestId('fallback-settings').click();
  }
  await expect(page.getByTestId('settings-window')).toBeVisible();
}

test('Settings › Host: its features this device runs, each with its settings here, kept by the hub; not a workspace’s to switch', async ({ page }) => {
  const hub = await ownHub();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-host').click();
    const device = page.getByTestId('settings-device');
    await expect(device.getByTestId('component:device-feature:notifications')).toBeVisible();
    // What a browser does not offer (the menu bar, the system's menus, touch feedback) is not listed here (0548).
    for (const id of ['menu-bar', 'popup-menus', 'haptics']) await expect(device.getByTestId(`component:device-feature:${id}`)).toHaveCount(0);
    const on = device.getByTestId('device-feature-notifications');
    await expect(on).toBeChecked();
    // Its settings for this device, under its switch.
    await expect(device.getByTestId('feature-device-notifications').getByTestId('notifications-comments')).toBeVisible();

    await on.uncheck();
    await expect(on).not.toBeChecked();
    await expect(device.getByTestId('feature-device-notifications')).toHaveCount(0);
    // Kept by the hub, for its notices too.
    const kept = async () => (await (await fetch(`${hub.url}/hub/api/device-features`, { headers: { authorization: `Bearer ${hub.token}` } })).json()) as { features: Record<string, boolean> };
    await expect.poll(kept).toEqual({ features: { notifications: false } });
    expect(hub.hub.deviceFeatureOn('notifications')).toBe(false);
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-host').click();
    await expect(page.getByTestId('device-feature-notifications')).not.toBeChecked();

    // Not the workspace's to switch: in Components, how it stands said in All, switched under This device too (0585,
    // step 3); not among what the workspace decides.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('show:all').click();
    // Among the app's own (0585, step 4: its manifest's category), folded at the foot of All.
    await page.getByTestId('group-toggle:system').click();
    await expect(page.getByTestId('status-notifications')).toHaveText('Off for this device');
    await page.getByTestId('show:device').click();
    await expect(page.getByTestId('feature-this-device-notifications')).not.toBeChecked();
    await page.getByTestId('show:workspace').click();
    await expect(page.getByTestId('component:feature:sidebar')).toBeVisible();
    await expect(page.getByTestId('component:feature:notifications')).toHaveCount(0);
    await expect(page.getByTestId('component:feature:theme-editor')).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('a device’s feature where no hub keeps them: on in one browser, off in another', async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-scope-host-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const host = await startHost({ features: standardFeatures, manifests: standardManifests, dir, staticDir: STATIC, timings: TIMINGS });
  const one = await browser.newContext();
  const two = await browser.newContext();
  try {
    const open = async (p: Page) => {
      await p.goto(`${host.url}/?token=${host.token}&name=Owner`);
      await p.getByTestId('file:notes.md').waitFor();
      await openSettingsAnyhow(p);
      await p.getByTestId('settings-tab-host').click();
      return p.getByTestId('settings-device');
    };
    const first = await open(await one.newPage());
    // On by default; turned off in the first browser.
    await expect(first.getByTestId('device-feature-notifications')).toBeChecked();
    await first.getByTestId('device-feature-notifications').uncheck();
    await expect(first.getByTestId('device-feature-notifications')).not.toBeChecked();
    const second = await open(await two.newPage());
    await expect(second.getByTestId('device-feature-notifications')).toBeChecked();
    // The first keeps its own.
    const again = await open(await one.newPage());
    await expect(again.getByTestId('device-feature-notifications')).not.toBeChecked();
  } finally {
    await one.close();
    await two.close();
    await host.close();
  }
});

test('a person’s feature with no workspace open: the theme editor offered in Settings › You, switched off for you there', async ({ page }) => {
  const hub = await ownHub({ workspace: false });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('no-workspace')).toBeVisible();
    await openSettingsAnyhow(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByTestId('settings-theme').getByTestId('theme-edit-copy')).toBeVisible();
    await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
    await expect(page.getByTestId('theme-editor')).toBeVisible();
    // A mouse's back button goes back out of it, as its ‹ link does (Playwright's mouse has no back button).
    await page.getByTestId('theme-editor').dispatchEvent('mouseup', { button: 3 });
    await expect(page.getByTestId('theme-editor')).toHaveCount(0);
    await expect(page.getByTestId('settings-theme')).toBeVisible();

    // Off for you, in Components › You decide: no longer offered.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('show:you').click();
    const mine = page.getByTestId('feature-person-theme-editor');
    await expect(mine).toBeChecked();
    await mine.uncheck();
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByTestId('settings-theme')).toBeVisible();
    // A theme is opened from a file alone (0566): no Edit….
    await expect(page.getByTestId('settings-theme').getByTestId('theme-from-file')).toBeVisible();
    await expect(page.getByTestId('settings-theme').getByTestId('theme-edit-copy')).toHaveCount(0);
  } finally {
    await hub.close();
  }
});
