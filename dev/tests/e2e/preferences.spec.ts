// The browser is the desktop app's equal (decision 0047): on a host listening
// only on this computer, whoever has the access code changes its Preferences and
// opens any folder, through the hub, as the desktop app does.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { componentsTab, openSettings } from './settings.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

/** Your workspaces, as `pnpm host` serves them: settings and list in an app data folder of the test's own. */
async function yourWorkspaces(): Promise<{ hub: RunningHub; app: string }> {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-prefs-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS },
  });
  const w = await hub.hub.create('Notes');
  writeFileSync(join(w.path, 'analysis.Rmd'), '# Chunks\n\n```{r}\n1 + 1\n```\n');
  return { hub, app };
}

test('Settings in the browser: a wrong value refused, no kind of document turned off (0201), applied on closing', async ({ page }) => {
  const { hub, app } = await yourWorkspaces();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    // One window of sections (decision 0064): opened at You; this computer's host is a section of its own.
    await expect(page.getByTestId('settings-you').getByLabel('Your name')).toHaveValue('Owner');
    await page.getByTestId('settings-tab-host').click();
    const prefs = page.getByTestId('preferences');
    await expect(prefs.getByTestId('pref-workspaces')).toHaveValue(/workspaces$/);
    // Its components, a section of their own (0084, 0095), listed by what they are (0585); no format or feature is
    // turned off for the host (0201).
    const switches = page.getByTestId('preferences-components');
    await expect(switches).toBeHidden();
    // Beneath it in the list, how many are on, and how many need attention if any do (0585, step 3).
    await expect(page.getByTestId('settings-tab-components')).toContainText(/\d+ out of \d+ active/);
    await page.getByTestId('settings-tab-components').click();
    await expect(switches.getByTestId('components-formats').getByTestId('component:format:rmarkdown')).toBeVisible();
    // Said at the head of the list as beside its name.
    await expect(switches.getByTestId('components-count')).toHaveText(/^\d+ out of \d+ active\b/);
    // A tab for each level a feature is switched at (0614), the tab saying whose the switches are: yours, shown first;
    // the workspace's.
    await expect(switches.getByTestId('components-tab:you')).toHaveAttribute('aria-selected', 'true');
    await expect(switches.getByTestId('components-you')).toBeVisible();
    await componentsTab(page, 'workspace');
    await expect(switches.getByTestId('components-tab:workspace')).toHaveAttribute('aria-selected', 'true');
    await expect(switches.getByTestId('components-you')).toHaveCount(0);
    await componentsTab(page, 'you');
    // Whether code runs, and where: its owner's, in Running code (1009).
    await page.getByTestId('settings-tab-running-code').click();
    const topic = page.getByTestId('settings-topic-running-code');
    const running = topic.getByTestId('topic-card-code');
    await expect(running.getByTestId('components-run').getByTestId('pref-run')).toBeVisible();
    await expect(page.getByTestId('pref-environments')).not.toBeEmpty();
    // With all that is running code's (1007), none of it left in Host.
    await expect(running.getByTestId('pref-installs')).toBeVisible();
    await expect(running.getByTestId('pref-run-for')).toBeVisible();
    // Whom Pandoc renders for, a card of its own; what is the workspace's, another.
    await expect(topic.getByTestId('topic-card-render-pandoc').getByTestId('pref-render-for')).toBeVisible();
    await expect(topic.getByTestId('topic-card-code:more')).toContainText('For everyone in “Notes”');
    await page.getByTestId('settings-tab-host').click();
    await expect(prefs.getByTestId('pref-network-advanced')).toBeVisible();
    for (const id of ['pref-installs', 'pref-run-for', 'pref-render-for', 'pref-memory']) await expect(prefs.getByTestId(id)).toHaveCount(0);
    // And on its page in Components, the same cards (1027), which say in the topic whose they are.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('open-component-code').click();
    const own = page.getByTestId('component-page:code');
    await expect(own.getByTestId('topic-card-code').getByTestId('pref-run')).toBeVisible();
    await expect(own.getByTestId('topic-card-code:more')).toContainText('For everyone in “Notes”');
    await expect(own.getByTestId('topic-from-code')).toHaveCount(0);
    await page.getByTestId('settings-tab-running-code').click();
    await topic.getByTestId('topic-from-render-pandoc').click();
    await expect(page.getByTestId('component-page:render-pandoc').getByTestId('pref-render-for')).toBeVisible();

    // Connections: the reMarkable's pairing asked for in Tablets' card, a line until its button is pressed (1086), its panel silent on one not paired.
    await page.getByTestId('settings-tab-connections').click();
    await expect(page.getByTestId('topic-card-devices').getByTestId('credential-secret')).toHaveCount(0);
    await page.getByTestId('topic-card-devices').getByTestId('credential-open').click();
    await expect(page.getByTestId('topic-card-devices').getByTestId('credential-secret')).toBeFocused();
    await expect(page.getByTestId('devices:remarkable')).toHaveCount(0);
    await expect(page.getByTestId('devices-pair')).toHaveCount(0);
    await page.getByTestId('settings-tab-running-code').click();

    // No Save button: changes take effect on closing, as said by Done once something is changed.
    await expect(page.getByTestId('pref-save')).toHaveCount(0);
    await expect(page.getByTestId('pref-pending')).toHaveCount(0);
    // A value that is wrong is refused on closing, saying what; the window stays, and nothing is kept.
    await running.getByTestId('pref-run-advanced').locator('summary').click();
    await running.getByTestId('pref-memory').fill('lots');
    await expect(page.getByTestId('pref-pending')).toContainText('Applied when you close Settings');
    // From another section too: said by Done, and the page it is on shown.
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('settings-close').click();
    await expect(page.getByTestId('pref-error')).toContainText('The memory limit should be a size such as 4g or 512m');
    await expect(page.getByTestId('settings-window')).toBeVisible();
    await expect(page.getByTestId('settings-discard')).toBeVisible();
    expect(existsSync(join(app, 'settings.json'))).toBe(false);

    await running.getByTestId('pref-memory').fill('3g');
    await page.getByTestId('settings-tab-host').click();
    // A relay to connect through, named by its key (kuraa relay prints it).
    await prefs.getByTestId('pref-network-advanced').locator('summary').click();
    await prefs.getByTestId('pref-relays').fill('ab'.repeat(32));
    // Done: the hub reopens every workspace with them, then the page reloads.
    const reloaded = page.waitForEvent('load', { timeout: 30_000 });
    await page.getByTestId('settings-close').click();
    await reloaded;
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    const kept = JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as Record<string, unknown>;
    expect(kept).toMatchObject({ memory: '3g', relays: ['ab'.repeat(32)] });
    expect(kept).not.toHaveProperty('formats');

    // Kept: the dialog opens with them, from the keyboard too (⌥⌘, as in the desktop app).
    await page.keyboard.press('ControlOrMeta+Alt+Comma');
    await page.getByTestId('settings-tab-host').click();
    await page.getByTestId('settings-tab-running-code').click();
    await running.getByTestId('pref-run-advanced').locator('summary').click();
    await expect(running.getByTestId('pref-memory')).toHaveValue('3g');
    await page.getByTestId('settings-tab-host').click();
    // Battery and data (0389): as the system asks, until chosen; a choice kept at once, nothing opened again.
    const saving = prefs.getByTestId('pref-battery-data');
    await expect(saving.getByTestId('pref-saveBattery')).toHaveValue('system');
    await expect(saving.getByTestId('pref-saving-now')).toHaveCount(0);
    let reloads = 0;
    page.on('load', () => reloads++);
    await saving.getByTestId('pref-saveData').selectOption('always');
    await expect(saving.getByTestId('pref-saving-now')).toHaveText('Saving data now.');
    await expect.poll(() => (JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as Record<string, unknown>).saveData).toBe('always');
    expect(reloads).toBe(0);
    // Looking for updates (0964) is not offered where nothing looks: a browser's page, on a hub with no Components folder.
    await expect(prefs.getByTestId('pref-update-looks')).toHaveCount(0);
    // A device's component's options (1000 M1): R's images, a card of Running code's; its owner's, kept at once.
    await page.getByTestId('settings-tab-running-code').click();
    const images = topic.getByTestId('topic-card-engine-r').getByTestId('component-option-engine-r.images').locator('textarea');
    await images.fill('docker.io/rocker/r-ver:4.4.2');
    await images.blur();
    await expect.poll(() => (JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as Record<string, unknown>).componentOptions).toEqual({ 'engine-r': { images: ['docker.io/rocker/r-ver:4.4.2'] } });
    // A format's (1109), on its own page: Office's fonts from Google, on until its owner turns it off.
    await page.getByTestId('settings-tab-components').click();
    await switches.getByTestId('open-component-office').click();
    const fonts = page.getByTestId('component-option-office.googleFonts').getByRole('checkbox');
    await expect(fonts).toBeChecked();
    await fonts.uncheck();
    await expect.poll(() => (JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as { componentOptions: Record<string, unknown> }).componentOptions.office).toEqual({ googleFonts: false });
    await page.keyboard.press('Escape');
    await expect(prefs).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('Open a folder… in the browser: chosen in the folder picker, asked before it keeps versions', async ({ page }) => {
  const { hub } = await yourWorkspaces();
  const parent = mkdtempSync(join(tmpdir(), 'kuraa-e2e-open-'));
  const plain = join(parent, 'Field trip');
  mkdirSync(plain);
  mkdirSync(join(parent, '.hidden'));
  writeFileSync(join(plain, 'diary.md'), '# Diary\n\nLow tide at six.\n');
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    // Add a workspace… → Existing folder → Choose a folder…
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace-add').click();
    await page.getByTestId('add-workspace-folder').click();
    // Home's folders slow to come: a path typed meanwhile is not held up by them.
    let homeListed!: () => void;
    const home = new Promise<void>((resolve) => (homeListed = resolve));
    await page.route(/\/hub\/api\/folders/, async (route) => {
      if (!new URL(route.request().url()).searchParams.has('path')) await home;
      await route.continue();
    });
    await page.getByTestId('add-workspace-submit').click();
    const picker = page.getByTestId('folder-picker');
    await expect(picker).toBeVisible();
    // It starts at home; a path goes straight there, home's late answer passed over.
    await picker.getByTestId('folder-picker-path').fill(parent);
    await picker.getByTestId('folder-picker-path').press('Enter');
    await expect(picker.getByTestId('folder:Field trip')).toBeVisible();
    const homeAnswered = page.waitForResponse((r) => r.url().includes('/hub/api/folders') && !new URL(r.url()).searchParams.has('path'));
    homeListed();
    await homeAnswered;
    await expect(picker.getByTestId('folder-picker-path')).toHaveValue(parent);
    await expect(picker.getByTestId('folder:Field trip')).toBeVisible();
    await expect(picker.getByTestId('folder:.hidden')).toHaveCount(0);
    await picker.getByTestId('folder-picker-hidden').check();
    await expect(picker.getByTestId('folder:.hidden')).toBeVisible();
    await picker.getByTestId('folder:Field trip').click();
    await expect(picker.getByTestId('folder-picker-path')).toHaveValue(plain);
    await picker.getByTestId('folder-picker-choose').click();

    // Not yet a repository: asked first, in the desktop app's words.
    const ask = page.getByTestId('ask');
    await expect(ask).toContainText('Use “Field trip” as a workspace?');
    await expect(ask).toContainText('starting with the item already there');
    await ask.getByRole('button', { name: 'Use this folder' }).click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Field trip');
    await page.getByTestId('file:diary.md').click();
    await expect(page.getByTestId('editor')).toContainText('Low tide at six.');
    expect(execFileSync('git', ['log', '--format=%s'], { cwd: plain, encoding: 'utf8' }).trim()).toBe('Initialise workspace');
    expect(basename(plain)).toBe('Field trip');
  } finally {
    await hub.close();
  }
});

test('nothing shown in Settings is moved down by an answer that comes after it (1121)', async ({ page }) => {
  const { hub } = await yourWorkspaces();
  try {
    // Each question answered at a time of its own, so that what is lower is often known first; six asked in turn (your
    // keys') still within the second and a half that anything is held back for.
    await page.route('**/api/**', async (route) => {
      const wait = [...new URL(route.request().url()).pathname].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 150, 7);
      await new Promise((r) => setTimeout(r, wait));
      await route.continue().catch(() => undefined);
    });
    // In the app that runs its host, where Settings has the most in it.
    await page.addInitScript(({ url, token }) => {
      (window as unknown as { kuraa: unknown }).kuraa = {
        config: () => ({ hostUrl: url, token, name: 'Owner', email: '', managesHost: true }),
        openFolder: async () => undefined, leave: async () => undefined, home: async () => undefined,
      };
    }, { url: hub.url, token: hub.token });
    // Where each part of a section is seen, at every frame: more than one place, and it was moved.
    await page.addInitScript(() => {
      const seen = new Map<Element, number[]>();
      const look = () => {
        const content = document.querySelector('.settings-content');
        for (const el of content?.querySelectorAll('.settings-part, .menu-section, .pref-group, .settings-topic') ?? []) {
          if (!el.checkVisibility({ visibilityProperty: true })) continue;
          const at = Math.round(el.getBoundingClientRect().top + content!.scrollTop);
          const places = seen.get(el) ?? [];
          if (!places.some((p) => Math.abs(p - at) <= 1)) seen.set(el, [...places, at]);
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
      (window as unknown as { moved: () => string[] }).moved = () => [...seen].filter(([, p]) => p.length > 1).map(([el, p]) => `${el.getAttribute('data-testid') ?? el.textContent!.trim().slice(0, 40)}: ${p.join(', ')}`);
    });
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    const waiting = page.locator('.settings-content [data-waiting]:visible, .settings-content span[data-waiting]');
    await expect(page.getByTestId('devices')).toBeVisible();
    for (const [tab, shown] of [['you', 'reports'], ['host', 'disk-use'], ['notifications', 'settings-topic-notifications']] as const) {
      await page.getByTestId(`settings-tab-${tab}`).click();
      await expect(page.getByTestId(shown)).toBeVisible();
    }
    await expect(waiting).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { moved: () => string[] }).moved())).toEqual([]);
  } finally {
    await hub.close();
  }
});
