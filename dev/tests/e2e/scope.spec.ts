// Scope (0417 §10, step 5a): a device's features switched in Settings › Components, kept by the hub where the page is
// its owner's, else by the browser (one browser's choice not another's); a person's in Settings › Components, on
// for you with no workspace open too; neither listed for a workspace to switch.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHost, startHub } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { manifestOf } from '../../../core/host/test/manifest-of.js';
import { defineHost } from '../../../contracts/host-kit/src/index.js';
import { componentsTab, openComponentPage, openComponents, openSettings, openTopic, unfoldAppsOwn } from './settings.js';
import { openYourSettings } from './sidebar.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };
/** A device's feature any device runs (the app's own are the app's alone: a browser lists none of them, 0548). */
const LAMP = 'lamp';
const features = [...standardFeatures, defineHost({ id: LAMP })];
const manifests = [...standardManifests, manifestOf(LAMP, { scope: 'device', onByDefault: true, label: 'Lamp' })];

/** `you`: the hub keeps your settings (0205), as the desktop app's does, so what follows you is offered (0669). */
async function ownHub(o: { workspace?: boolean; you?: boolean } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-scope-'));
  const app = join(base, 'app');
  // Where the desktop app keeps its data, there before the hub starts: your settings' store (`you`) locks beside it.
  mkdirSync(app, { recursive: true });
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features, manifests, timings: TIMINGS },
    ...(o.you ? { you: { dir: join(app, 'you') } } : {}),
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

test('Settings › Notifications: the Notifications component, yours (1114), its settings for this device and the kinds; a device’s feature kept by the hub, not a workspace’s to switch', async ({ page }) => {
  const hub = await ownHub();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-components').click();
    await unfoldAppsOwn(page);
    await expect(page.getByTestId('components-you').getByTestId('feature-person-notifications')).toBeChecked();
    // Its settings for this device, on its page and in Notifications, the same card (1027).
    await openComponentPage(page, 'notifications');
    await expect(page.getByTestId('feature-device-notifications').getByTestId('notifications-here')).toBeVisible();
    await page.getByTestId('settings-tab-notifications').click();
    await expect(page.getByTestId('feature-device-notifications').getByTestId('notifications-here')).toBeVisible();
    // The kinds of notification, yours, a switch each (1114): the core's part of the topic, kept with your settings.
    const comments = page.getByTestId('notice-kinds').getByTestId('notice-kind:comments');
    await expect(comments).toBeChecked();
    await comments.uncheck();
    await expect(comments).not.toBeChecked();
    // One setting, shown twice: on the component's own page too.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('subpanel-back').click();
    await componentsTab(page, 'workspace');
    await openComponentPage(page, 'comments');
    await expect(page.getByTestId('component-notice-kinds').getByTestId('notice-kind:comments')).not.toBeChecked();
    await page.getByTestId('settings-tab-notifications').click();
    // There, whose card it is, and the way to its page.
    await expect(page.getByTestId('topic-from-notifications')).toHaveText('Notifications');
    await page.getByTestId('topic-from-notifications').click();
    await expect(page.getByTestId('component-page:notifications')).toBeVisible();
    // Yours to switch, on its page: off, Notifications has one line of it, and its switch; on again, its settings there.
    const switched = page.getByTestId('page-level-you').getByRole('checkbox');
    await switched.uncheck();
    await expect(switched).not.toBeChecked();
    await page.getByTestId('settings-tab-notifications').click();
    const card = page.getByTestId('topic-card-notifications');
    await expect(card).toContainText('Notifications');
    await expect(page.getByTestId('feature-device-notifications')).toHaveCount(0);
    await card.getByTestId('topic-turn-on-notifications').click();
    await expect(page.getByTestId('feature-device-notifications').getByTestId('notifications-here')).toBeVisible();
    // A device's feature (0417 §10): switched under the Device tab, kept by the hub.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('subpanel-back').click();
    await componentsTab(page, 'device');
    const pandoc = page.getByTestId('components-device').getByTestId('feature-this-device-lamp');
    await expect(pandoc).toBeChecked();
    await pandoc.uncheck();
    const kept = async () => (await (await fetch(`${hub.url}/hub/api/device-features`, { headers: { authorization: `Bearer ${hub.token}` } })).json()) as { features: Record<string, boolean> };
    await expect.poll(kept).toEqual({ features: { lamp: false } });
    expect(hub.hub.device.deviceFeatureOn(LAMP)).toBe(false);
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    // Not the workspace's to switch: in Components, switched under the Device tab (0592, step 3; 0614); not under
    // the Workspace tab, how the workspace is organised.
    await page.getByTestId('settings-tab-components').click();
    await componentsTab(page, 'device');
    await expect(page.getByTestId('components-device').getByTestId('feature-this-device-lamp')).not.toBeChecked();
    await componentsTab(page, 'workspace');
    const organised = page.getByTestId('components-workspace');
    await expect(organised.getByTestId('component:feature:editor')).toBeVisible();
    await expect(organised.getByTestId('component:feature:lamp')).toHaveCount(0);
    await expect(organised.getByTestId('component:feature:theme-editor')).toHaveCount(0);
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
  const host = await startHost({ features, manifests, dir, staticDir: STATIC, timings: TIMINGS });
  const one = await browser.newContext();
  const two = await browser.newContext();
  try {
    const open = async (p: Page) => {
      await p.goto(`${host.url}/?token=${host.token}&name=Owner`);
      await p.getByTestId('file:notes.md').waitFor();
      await openSettingsAnyhow(p);
      await p.getByTestId('settings-tab-components').click();
      await componentsTab(p, 'device');
      return p.getByTestId('components-device');
    };
    const first = await open(await one.newPage());
    // On by default; turned off in the first browser.
    await expect(first.getByTestId('feature-this-device-lamp')).toBeChecked();
    await first.getByTestId('feature-this-device-lamp').uncheck();
    await expect(first.getByTestId('feature-this-device-lamp')).not.toBeChecked();
    const second = await open(await two.newPage());
    await expect(second.getByTestId('feature-this-device-lamp')).toBeChecked();
    // The first keeps its own.
    const again = await open(await one.newPage());
    await expect(again.getByTestId('feature-this-device-lamp')).not.toBeChecked();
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
    // A mouse's back button closes its window, as Done does (Playwright's mouse has no back button).
    await page.getByTestId('theme-editor').dispatchEvent('mouseup', { button: 3 });
    await expect(page.getByTestId('theme-editor')).toHaveCount(0);
    await expect(page.getByTestId('settings-theme')).toBeVisible();

    // Off for you, in Components, under the You tab, among the app's own: no longer offered.
    await page.getByTestId('settings-tab-components').click();
    await unfoldAppsOwn(page);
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

test('a person’s feature set otherwise for one workspace or on this device, on its page; the list’s switch sets it everywhere again (0657)', async ({ page }) => {
  const hub = await ownHub();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openComponents(page);
    const list = page.getByTestId('feature-person-composition');
    await expect(list).toBeChecked();
    // On its page, its exceptions under your default: off in Notes.
    await page.getByTestId('open-component-composition').click();
    const composition = page.getByTestId('component-page:composition');
    const inNotes = composition.getByTestId('exception-in-composition').locator('select');
    await inNotes.selectOption('off');
    await expect(composition.getByTestId('page-level-you').locator('input')).toHaveJSProperty('indeterminate', true);
    // Not in use here, so Editor (1009) has a line of it, the way to where it is on, set place by place: its page.
    await page.getByTestId('settings-tab-editor').click();
    await expect(page.getByTestId('topic-card-composition')).toContainText('Off');
    await expect(page.getByTestId('feature-you-composition')).toHaveCount(0);
    await expect(page.getByTestId('topic-turn-on-composition')).toHaveCount(0);
    await page.getByTestId('topic-where-on-composition').click();
    // In the list, your default still on, mixed.
    await page.getByTestId('subpanel-back').click();
    await expect(list).toBeChecked();
    await expect(list).toHaveJSProperty('indeterminate', true);

    // Kept with your settings: so after a reload.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openComponents(page);
    await expect(list).toHaveJSProperty('indeterminate', true);
    await page.getByTestId('open-component-composition').click();
    await expect(inNotes).toHaveValue('off');

    // The list's switch sets it the same everywhere: the exception given up.
    await page.getByTestId('subpanel-back').click();
    await list.uncheck();
    await list.check();
    await expect(list).toHaveJSProperty('indeterminate', false);
    await page.getByTestId('open-component-composition').click();
    await expect(inNotes).toHaveValue('default');
    const inUse = async (on: boolean) => {
      await page.getByTestId('settings-tab-editor').click();
      await expect(page.getByTestId('settings-topic-editor').getByTestId('feature-you-composition')).toHaveCount(on ? 1 : 0);
      await page.getByTestId('settings-tab-components').click();
    };
    await inUse(true);

    // Off on this device: this device's choice, before the workspace's.
    const here = composition.getByTestId('exception-here-composition').locator('select');
    await inNotes.selectOption('on');
    await here.selectOption('off');
    await inUse(false);
    await here.selectOption('default');
    await inUse(true);
  } finally {
    await hub.close();
  }
});

test('how documents open set otherwise for one workspace or on this device, in Settings › Editor; your default’s choice sets it everywhere again (0662, 1019)', async ({ page }) => {
  const hub = await ownHub({ workspace: false });
  try {
    const w = await hub.hub.create('Notes');
    writeFileSync(join(w.path!, 'notes.md'), 'Plain text here.\n');
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Plain text here.');
    const source = page.getByTestId('source-editor');

    // As source in Notes, for which the card is drawn, the open document at once; your default, Everywhere's, neither.
    await openTopic(page, 'editor');
    const place = page.getByTestId('panel-place-opens-as');
    const reset = page.getByTestId('panel-place-reset-opens-as');
    const opens = page.getByTestId('opens-as-pandoc-markdown');
    await expect(place).toHaveValue('yours');
    await expect(opens).toHaveValue('text');
    await place.selectOption({ label: 'In “Notes”' });
    await opens.selectOption('source');
    await expect(place.locator('option:checked')).toHaveText('In “Notes” (set differently)');
    await place.selectOption('yours');
    await expect(opens.locator('option:checked')).toHaveText('Different in some places');
    await page.keyboard.press('Escape');
    await expect(source).toContainText('Plain text here.');

    // Your default's choice sets it the same everywhere, chosen as it was too: the exception given up.
    await openTopic(page, 'editor');
    await opens.selectOption('text');
    await expect(opens).toHaveValue('text');
    await expect(source).toHaveCount(0);
    await place.selectOption({ label: 'In “Notes”' });
    await expect(reset).toHaveCount(0);

    // As source on this device: before the workspace's.
    await place.selectOption('here');
    await opens.selectOption('source');
    await page.keyboard.press('Escape');
    await expect(source).toContainText('Plain text here.');
    // Back to the default here: formatted text again.
    await openTopic(page, 'editor');
    await place.selectOption('here');
    await expect(opens).toHaveValue('source');
    await reset.click();
    await expect(opens).toHaveValue('text');
    // On the format's page too, for it alone (1027).
    await page.getByTestId('settings-tab-components').click();
    await openComponentPage(page, 'pandoc-markdown');
    await expect(page.locator('[data-testid^="opens-as-"]')).toHaveCount(1);
    await opens.selectOption('source');
    await page.getByTestId('settings-tab-editor').click();
    await expect(opens).toHaveValue('source');
    await opens.selectOption('text');
    await page.keyboard.press('Escape');
    await expect(source).toHaveCount(0);
    await expect(editor).toBeVisible();
  } finally {
    await hub.close();
  }
});

test('a component’s settings for you set otherwise in one workspace, in its topic; given up again (0669, 1009)', async ({ page }) => {
  const hub = await ownHub({ workspace: false, you: true });
  try {
    const w = await hub.hub.create('Notes');
    writeFileSync(join(w.path!, 'notes.md'), 'Plain text here.\n');
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Plain text here.');
    const typeAtEnd = async (text: string) => {
      await editor.locator('p', { hasText: 'Plain text here.' }).click();
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
      await page.keyboard.type(text);
    };

    // Smart punctuation off in Notes alone: For, In “Notes”, its switch unticked there; Everywhere still ticked.
    await openTopic(page, 'editor');
    const place = page.getByTestId('panel-place-editor');
    await expect(place).toHaveValue('yours');
    await place.selectOption({ label: 'In “Notes”' });
    await page.getByTestId('smart-punctuation').uncheck();
    await expect(place.locator('option:checked')).toHaveText('In “Notes” (set differently)');
    await place.selectOption('yours');
    await expect(page.getByTestId('smart-punctuation')).toBeChecked();
    await page.keyboard.press('Escape');
    await typeAtEnd(' "as typed"');
    await expect(editor).toContainText('"as typed"');

    // Given up in Notes: your default there again, smart punctuation with it.
    await openTopic(page, 'editor');
    await place.selectOption({ label: 'In “Notes” (set differently)' });
    await expect(page.getByTestId('smart-punctuation')).not.toBeChecked();
    await page.getByTestId('panel-place-reset-editor').click();
    await expect(page.getByTestId('smart-punctuation')).toBeChecked();
    await expect(page.getByTestId('panel-place-reset-editor')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await typeAtEnd(' "curled"');
    await expect(editor).toContainText('“curled”');
  } finally {
    await hub.close();
  }
});

test('Settings › Notifications, refused by the system (1123): its button opens the system’s settings, and what was said there is read on coming back', async ({ page }) => {
  const hub = await ownHub();
  try {
    // An app whose person has said no to its notifications, and then says yes in the system's settings.
    await page.addInitScript(() => {
      const w = window as unknown as { kuraaPlatform: unknown; opened: number; allowed: boolean };
      w.opened = 0;
      w.allowed = false;
      w.kuraaPlatform = {
        report: { notify: '1.5' },
        call: async (service: string, method: string) => {
          if (service !== 'notify') return null;
          if (method === 'openSettings') return (w.opened += 1) > 0;
          return method === 'allow' ? w.allowed : null;
        },
        on: () => () => undefined,
      };
    });
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-notifications').click();
    const allow = page.getByTestId('notifications-allow');
    await expect(allow).toHaveText('Allow notifications…');
    await allow.click();
    await expect(allow).toHaveText('Open the system’s settings…');
    await allow.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { opened: number }).opened)).toBe(1);
    await page.evaluate(() => {
      (window as unknown as { allowed: boolean }).allowed = true;
      window.dispatchEvent(new Event('focus'));
    });
    await expect(allow).toBeHidden();
    await expect(page.getByTestId('settings-window')).toContainText('Notifications are allowed.');
  } finally {
    await hub.close();
  }
});
