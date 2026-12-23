// Settings › Components shows what the host's flags turned on (engines, where code
// runs, formats) and changes none of it (decision 0084: beneath Host, its own section); Settings › You has each person's editing
// behaviour, theirs to turn on and off (decision 0064). Documents cannot put script in the page.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests, standardTypes } from '../../../core/own-components/src/node.js';
import { E2E } from './env.js';
import { componentsTab, openComponentPage, openSettings, openTopic } from './settings.js';

const RMD = '# Chunks\n\n```{r}\n1 + 1\n```\n';

/** A host of the test's own, started with flags of its own: with only the formats named, if any (what it has). */
async function ownHost(formats?: string[]): Promise<RunningHost> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'analysis.Rmd'), RMD);
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nPlain text here. [A web link](https://example.org/) and [a script](javascript:document.title="pwned").\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  return startHost({ features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests],
    dir,
    ...(formats ? { types: standardTypes.filter((t) => formats.includes(t.id)) } : {}),
    run: { engines: [], dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-data-')) },
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
}

/** Settings, at a section. */
async function openSettingsAt(page: Page, section: 'you' | 'host' | 'components'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId(`settings-tab-${section}`).click();
  await expect(page.getByTestId('settings-title')).toHaveText({ you: 'You', host: 'Host', components: 'Components' }[section]);
}

const box = (page: Page, name: string) => page.getByTestId('settings-window').getByRole('checkbox', { name, exact: true });

test('the host’s flags decide; the panel only shows them', async ({ page }) => {
  const host = await ownHost(['pandoc-markdown', 'text']);
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    // This host has no R Markdown: the file opens as a Text file.
    await page.getByTestId('file:analysis.Rmd').click();
    await expect(page.getByTestId('editor')).toHaveClass(/editor-lines/);
    await expect(page.getByTestId('editor')).toContainText('```{r}');

    // Host: how the host itself works, not this page's to change; its components a section of their own (0084, 0095).
    await openSettingsAt(page, 'host');
    await expect(page.getByTestId('host-settings').getByTestId('settings-owner-off')).toBeVisible();
    // Nothing of a component's (1007): what it lets code do is on Running code's page.
    await expect(page.getByTestId('host-settings').getByTestId('host-allows')).toHaveCount(0);
    await expect(page.getByTestId('components')).toBeHidden();
    await page.getByTestId('settings-tab-components').click();
    await expect(page.getByTestId('settings-title')).toHaveText('Components');
    // The list's three groups (1009): the core's own; what components bring, by topic, then all; and, last, what Kuraa is
    // built on. Running code is listed once the host has said what could run code: R, though none runs here.
    const listed = async (group: string) => page.getByTestId(`settings-group-${group}`).locator('.settings-tab-label').allTextContents();
    expect(await listed('core')).toEqual(['You', 'Document', 'Workspace', 'Host']);
    await expect.poll(() => listed('components')).toEqual(['Editor', 'Notifications', 'Connections', 'Running code', 'Components']);
    expect(await listed('about')).toEqual(['Acknowledgments']);
    // A tab for each level a feature is switched at (0614, after 0592's parts), the filter gone: You, where it opens;
    // Workspace, how the workspace is organised; Device, this device's. Only the tab shown is in the page.
    const tabs = await page.getByTestId('component-tabs').locator('[data-testid^="components-tab:"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(tabs).toEqual(['components-tab:you', 'components-tab:workspace', 'components-tab:device']);
    await expect(page.getByTestId('components-tab:you')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('component-filter')).toHaveCount(0);
    const yours = page.getByTestId('components-you');
    const organised = page.getByTestId('components-workspace');
    const device = page.getByTestId('components-device');
    await expect(yours).toBeVisible();
    await expect(organised).toHaveCount(0);
    await expect(device).toHaveCount(0);
    for (const kind of ['Languages', 'Environments', 'Tools']) await expect(page.getByTestId('components').locator('h4', { hasText: kind })).toHaveCount(0);
    // The document formats under You; formatting as you type is Editor's (1009).
    await expect(yours.getByTestId('components-formats')).toContainText('Pandoc markdown');
    await expect(yours.getByTestId('components-formats').getByRole('checkbox')).toHaveCount(0);
    await expect(yours.getByTestId('components-formats')).not.toContainText('R Markdown');
    // What only serves another is listed with it, set in (0585, step 1): Notion import after Import (yours); a feature
    // that only draws in the editor is a row of its own.
    await expect(yours.getByTestId('component:feature:import-notion')).toHaveAttribute('data-part-of', 'import');
    await expect(yours.getByTestId('component:feature:cover')).not.toHaveAttribute('data-part-of', /./);
    // You grouped by what each does for the writer (0585, step 4), as its manifest's `category` says, a part with
    // the feature it serves; the formats after them; the app's own (Sidebar, File tree…) last; every one folds, open until folded (1007).
    const groups = await yours.locator('[data-testid^="component-group:"]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-testid')));
    expect(groups.slice(0, 2)).toEqual(['component-group:writing', 'component-group:organising']);
    expect(groups.at(-1)).toBe('component-group:system');
    const cards = await yours.locator('[data-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(cards.at(-1)).toBe('component-group:system');
    expect(cards).toContain('components-formats');
    await expect(yours.getByTestId('component-group:in-and-out')).toContainText('Bringing in and sending out');
    await expect(yours.getByTestId('group-toggle:system')).toHaveAttribute('aria-expanded', 'true');
    await expect(yours.getByTestId('component:feature:sidebar')).toBeVisible();
    // The formats fold too, and stay as they were left, Settings closed and opened again.
    await yours.getByTestId('group-toggle:formats').click();
    await expect(yours.getByTestId('component:format:pandoc-markdown')).toHaveCount(0);
    await page.getByTestId('settings-close').click();
    await openSettingsAt(page, 'components');
    await expect(yours.getByTestId('group-toggle:formats')).toHaveAttribute('aria-expanded', 'false');
    await expect(yours.getByTestId('group-toggle:system')).toHaveAttribute('aria-expanded', 'true');
    await yours.getByTestId('group-toggle:formats').click();
    // What the host lets code do, said in Running code (0201, 1009), its page having the way there: nothing runs here.
    await openComponentPage(page, 'code');
    await page.getByTestId('open-topic-running-code').click();
    await expect(page.getByTestId('host-allows-run')).toHaveText('Code in documents doesn’t run here.');
    await expect(page.getByTestId('host-allows-network')).toHaveCount(0);
    await expect(page.getByTestId('host-allows-installs')).toBeVisible();
    // An engine's options are its owner's: none here.
    await expect(page.getByTestId('topic-card-engine-r')).toHaveCount(0);
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('subpanel-back').click();
    // Each group a card of its own, the formats too (0610).
    for (const card of ['component-group:writing', 'components-formats']) await expect(yours.getByTestId(card)).toHaveClass(/settings-part/);
    // Each row's one switch, the tab saying whose it is (0614): a person's, for you.
    await expect(yours.getByTestId('component:feature:cover').getByTestId('feature-person-cover')).toBeVisible();
    await expect(page.getByTestId('preferences-components')).toHaveCount(0);
    // Formats: only those the host has, none of them off.
    await expect(page.getByTestId('component:format:rmarkdown')).toHaveCount(0);
    await expect(page.getByTestId('component:format:pandoc-markdown')).toBeVisible();
    for (const name of ['R Markdown', 'Pandoc markdown', 'Text file']) await expect(box(page, name)).toHaveCount(0);

    // Workspace: how the workspace is organised, every feature it switches, for everyone in it.
    await componentsTab(page, 'workspace');
    await expect(yours).toHaveCount(0);
    // Whose each tab's switches are, behind the (?) at the list's head (0657).
    await page.getByTestId('components').locator('.components-count').getByTestId('help-tip').hover();
    await expect(page.getByTestId('components-about-workspace')).toHaveText(/^Workspace: on or off for everyone in “.+”/);
    await page.keyboard.press('Escape');
    // Comments and Coding straight after Annotations, which they serve (0585, step 1).
    await expect(organised.getByTestId('component:feature:comments')).toHaveAttribute('data-part-of', 'annotations');
    const order = await organised.locator('[data-testid^="component:feature:"]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-testid')));
    expect(order.indexOf('component:feature:comments')).toBe(order.indexOf('component:feature:annotations') + 1);
    // Grouped too but none folded (0610), the Editor among them (its room); the sidebar a person's (0592), not the
    // workspace's to switch.
    await expect(organised.getByTestId('component:feature:editor')).toBeVisible();
    await expect(organised.getByTestId('component:feature:sidebar')).toHaveCount(0);
    await expect(organised.getByTestId('group-toggle:system')).toHaveAttribute('aria-expanded', 'true');
    // A workspace's switch, for it.
    await expect(organised.getByTestId('component:feature:details').getByTestId('feature-details')).toBeVisible();

    // Device: a device's switch, for this device.
    await componentsTab(page, 'device');
    await expect(device.getByTestId('component:feature:env-podman').getByTestId('feature-this-device-env-podman')).toBeVisible();
    // What a browser does not offer (the app's menu bar, 0679): out of their groups, together in the tab's last card,
    // folded until opened, each saying what it needs.
    const deviceCards = await device.locator('[data-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(deviceCards.at(-1)).toBe('component-group:lacking');
    await expect(device.getByTestId('group-toggle:lacking')).toHaveAttribute('aria-expanded', 'false');
    await device.getByTestId('group-toggle:lacking').click();
    await expect(device.getByTestId('component-group:lacking').locator('[data-testid^="feature-lacks-"]').first()).toContainText('which this device doesn’t have');
    await expect(device.locator('[data-testid^="component-group:"]:not([data-testid="component-group:lacking"]) [data-testid^="feature-lacks-"]')).toHaveCount(0);
    // What each gives to running code, and its downloads, on its page (0585, step 3), not in the list: R is given
    // (engine-r's), but not on, as the host's flags name no language.
    await expect(page.getByTestId('components').getByTestId('engine:r')).toHaveCount(0);
    await page.getByTestId('open-component-engine-r').click();
    await expect(page.getByTestId('engine:r')).toHaveText('Runs R code (not on this host).');
    // Back, at the tab it was opened from.
    await page.getByTestId('subpanel-back').click();
    await expect(page.getByTestId('components-tab:device')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('open-component-render-pandoc').click();
    await expect(page.getByTestId('renderer:pandoc')).toBeVisible();
    await page.getByTestId('subpanel-back').click();
    await page.getByTestId('open-component-tool-tinytex').click();
    await expect(page.getByTestId('component-tools').getByTestId('tool:tinytex')).toBeVisible();
    await page.getByTestId('subpanel-back').click();
    // Where code runs: the environments loaded (here only Podman), none in use while no engine is on.
    await page.getByTestId('open-component-env-podman').click();
    await expect(page.getByTestId('environment:podman')).toContainText('In a Podman container');
    await expect(page.getByTestId('environment:podman')).not.toContainText('not sandboxed');
    await expect(page.getByTestId('environment:podman')).not.toContainText('in use');
    // Not the host's owner: whether code runs is not theirs to switch, on Running code's page or any.
    await expect(page.getByTestId('pref-run')).toHaveCount(0);
    await page.getByTestId('subpanel-back').click();
    // A personal backup is yours (0422), a person's feature whose panel is yours: kept by your own computers, so none
    // added on a host that isn't yours.
    await page.getByTestId('settings-tab-connections').click();
    await expect(page.getByTestId('feature-you-sync-git')).toContainText('Add backups in the desktop app');
    await expect(page.getByTestId('sync-address')).toHaveCount(0);
  } finally {
    await host.close();
  }
});

test('a link in a document reaches the page only if it is a web or mail address', async ({ page }) => {
  const host = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('a', { hasText: 'A web link' })).toHaveAttribute('href', 'https://example.org/');
    const script = editor.locator('a', { hasText: 'a script' });
    await expect(script).toBeVisible();
    await expect(script).not.toHaveAttribute('href');
  } finally {
    await host.close();
  }
});

test('editing behaviour is yours alone (Settings › Editor), and kept', async ({ page }) => {
  const host = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Plain text here.');

    await openTopic(page, 'editor');
    // Yours: formatting as you type, a box for each kind of document (1009).
    await box(page, 'Pandoc markdown').uncheck();
    await page.keyboard.press('Escape');
    await editor.locator('p', { hasText: 'Plain text here.' }).click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
    await page.waitForTimeout(100);
    await page.keyboard.type(' **as typed** ');
    await expect(editor).toContainText('**as typed**');
    await expect(editor.locator('strong')).toHaveCount(0);

    // Kept in this browser; turned back on, typing formats again.
    await page.reload();
    await page.getByTestId('file:notes.md').click();
    await openTopic(page, 'editor');
    await expect(box(page, 'Pandoc markdown')).not.toBeChecked();
    await box(page, 'Pandoc markdown').check();
    await page.keyboard.press('Escape');
    await editor.locator('p', { hasText: 'Plain text here.' }).click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
    await page.waitForTimeout(100);
    await page.keyboard.type(' **bold** ');
    await expect(editor.locator('strong')).toHaveText('bold');
  } finally {
    await host.close();
  }
});

test('on the shared host too, only your editing behaviour can change', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Guest`);
  await expect(page.getByTestId('workspace-name')).toBeVisible();
  await openSettingsAt(page, 'components');
  // Not the host's owner: how many are on for them (0585, step 3).
  await expect(page.getByTestId('settings-tab-components')).toContainText(/\d+ out of \d+ active/);
  // No document open: Document says so beneath it, not quieter than the others.
  await expect(page.getByTestId('settings-tab-document')).toContainText('No document open');
  await expect(page.getByTestId('settings-tab-document')).not.toHaveClass(/\bidle\b/);
  // Features: a tab for each level, the tab saying whose the switches are (0614): it opens at You; no column of every
  // level's switch but under Needs attention.
  await expect(page.getByTestId('components-tab:you')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('components-you')).toBeVisible();
  await expect(page.getByTestId('column:on')).toHaveCount(0);
  // What runs code, on its feature's page (0427 §6, 0585 step 3), each the device's: R on, in Podman; nothing of it
  // to switch here.
  await componentsTab(page, 'device');
  await expect(page.getByTestId('components-you')).toHaveCount(0);
  await page.getByTestId('open-component-engine-r').click();
  await expect(page.getByTestId('engine:r')).toHaveText('Runs R code.');
  await page.getByTestId('subpanel-back').click();
  await page.getByTestId('open-component-env-podman').click();
  await expect(page.getByTestId('environment:podman')).toContainText('In a Podman container, in use');
  await page.getByTestId('subpanel-back').click();
  // Running code yours, under You, with the document formats.
  await componentsTab(page, 'you');
  await page.getByTestId('open-component-code').click();
  await expect(page.getByTestId('pref-run')).toHaveCount(0);
  await page.getByTestId('subpanel-back').click();
  await expect(page.getByTestId('component:format:rmarkdown')).toBeVisible();
  // The workspace's under its tab.
  await componentsTab(page, 'workspace');
  await expect(page.getByTestId('components-workspace')).toBeVisible();
  await expect(page.getByTestId('column:on')).toHaveCount(0);
  // Formatting as you type is yours, wherever the host is.
  await page.getByTestId('settings-tab-editor').click();
  await expect(box(page, 'Pandoc markdown')).toBeEnabled();
});
