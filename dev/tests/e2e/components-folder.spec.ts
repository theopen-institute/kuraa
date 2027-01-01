// Your components in Settings › Components, under its Device tab (decision 0196, step 8; 0614; 0925): the
// Components folder's, one that failed listed with why (the app started without it); one added from a folder by the
// owner, and in use once the page has loaded again; one added from a git repository, its newer commit offered and taken
// to be in use as the app starts again.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openComponents } from './settings.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`../../../core/host/test/fixtures/${name}`, import.meta.url));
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
    // A hub with a Components folder looks for newer components (0944): on unless turned off (0964), kept at once.
    await page.getByTestId('settings-tab-host').click();
    const looks = page.getByTestId('pref-update-looks').getByTestId('pref-look-for-updates');
    await expect(looks).toBeChecked();
    await looks.uncheck();
    // (Its settings file is first written by this.)
    await expect.poll(() => (existsSync(join(app, 'settings.json')) ? (JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as Record<string, unknown>).lookForUpdates : undefined)).toBe(false);
    // Above the projects Kuraa rests on, where its own source is.
    await page.getByTestId('settings-tab-acknowledgments').click();
    await expect(page.getByTestId('settings-acknowledgments').getByTestId('kuraa-source')).toHaveAttribute('href', 'https://github.com/theopen-institute/kuraa');
  } finally {
    await hub.close();
  }
});

/** git in a repository of the test's own, not one a hook's or a bisect's GIT_DIR names. */
function git(cwd: string, ...args: string[]): string {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return execFileSync('git', ['-c', 'user.name=Author', '-c', 'user.email=a@example.org', ...args], { cwd, encoding: 'utf8', env }).trim();
}

test('your components: one added from a git repository, its newer commit offered and taken at a restart', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-git-'));
  const app = join(base, 'app');
  const folder = join(app, 'components');
  mkdirSync(folder, { recursive: true });
  const repo = join(base, 'sepia');
  cpSync(fixture('acme-sepia'), repo, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'Sepia 1.0.0');
  const first = git(repo, 'rev-parse', 'HEAD');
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
    const yours = page.getByTestId('components-elsewhere');
    await yours.getByTestId('component-add-git').click();
    const form = yours.getByTestId('component-git');
    await form.getByTestId('component-git-url').fill(`file://${repo}`);
    const reloaded = page.waitForEvent('load', { timeout: 15_000 });
    await form.getByTestId('component-git-add').click();
    await expect(yours.getByTestId('component-added')).toContainText('@acme/kuraa-sepia added');
    await reloaded;
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes', { timeout: 15_000 });
    await openComponents(page, 'device');
    const sepia = page.getByTestId('component-elsewhere:acme.sepia');
    await expect(sepia.getByTestId('component-source')).toHaveText(`From file://${repo}, branch main, at ${first.slice(0, 7)}`);
    // Asked as the screen opened: nothing newer.
    await expect(sepia.getByTestId('component-up-to-date')).toContainText('Up to date, checked');

    // Its author releases 1.1.0 on the branch: Check for updates offers it; taken, it is in use as the app starts again.
    const file = join(repo, 'package.json');
    const pkg = JSON.parse(readFileSync(file, 'utf8')) as { version: string };
    pkg.version = '1.1.0';
    writeFileSync(file, JSON.stringify(pkg, null, 2));
    git(repo, 'commit', '-q', '-am', 'Sepia 1.1.0');
    await sepia.getByTestId('component-check:acme.sepia').click();
    await sepia.getByTestId('component-update:acme.sepia').click();
    await expect(sepia.getByTestId('component-updated')).toHaveText('Updated to 1.1.0. Restart Kuraa to use it.');
    await expect(sepia.getByTestId('component-update:acme.sepia')).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('a component your server has on for you that is not here is offered, its repository filled in where it is added (1152)', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-set-'));
  const app = join(base, 'app');
  const folder = join(app, 'components');
  mkdirSync(folder, { recursive: true });
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    componentsDir: folder,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS },
  });
  await hub.hub.create('Notes');
  // As the server keeping your identity would set them: two that are not here, one of them off, and one that is.
  const git = { url: 'https://github.com/ada/tides.git', branch: 'built' };
  const components = { 'ada.tides': { on: true, fixed: false, label: 'Tides', git }, 'ada.stars': { on: true, fixed: false }, 'ada.winds': { on: false, fixed: false }, library: { on: true, fixed: false } };
  await page.route('**/hub/api/you', async (r) => {
    const was = await r.fetch();
    const json = (await was.json().catch(() => null)) as object | null;
    await r.fulfill(json && was.ok() ? { response: was, json: { ...json, setBy: { server: 'Harbour', sets: { components } } } } : { response: was });
  });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openComponents(page);
    const card = page.getByTestId('components-server-missing');
    await expect(card).toContainText('Set by Harbour, not in this Kuraa');
    await expect(card.locator('.component-row')).toHaveCount(2);
    await expect(card.getByTestId('component:server-missing:ada.stars')).toContainText('Ask whoever runs the server where to get it.');
    await card.getByTestId('server-missing-add-ada.tides').click();
    // Nothing is added yet: the form as it would be sent, for the person to read and press Add.
    const form = page.getByTestId('components-elsewhere').getByTestId('component-git');
    await expect(form.getByTestId('component-git-url')).toHaveValue(git.url);
    await expect(form.getByTestId('component-git-branch')).toHaveValue('built');
    await expect(form.getByTestId('component-git-url')).toBeInViewport();
  } finally {
    await hub.close();
  }
});
