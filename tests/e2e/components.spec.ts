// Settings › Components shows what the host's flags turned on (engines, where code
// runs, formats) and changes none of it (decision 0084: beneath Host, its own section); Settings › You has each person's editing
// behaviour, theirs to turn on and off (decision 0064). Documents cannot put script in the page.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, type RunningHost } from '../../packages/host/src/index.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '../../packages/run-components/src/index.js';
import { E2E } from './env.js';
import { openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';
import { standardTypes } from '../../packages/formats/src/index.js';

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
    staticDir: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
}

/** Settings, at a section. */
async function openSettingsAt(page: Page, section: 'you' | 'host' | 'components'): Promise<void> {
  await openSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId(`settings-tab-${section}`).click();
  await expect(page.getByTestId('settings-scope')).toBeVisible();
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
    // What it lets code do, said (0201): nothing runs here.
    await expect(page.getByTestId('host-allows-run')).toHaveText('Code in documents doesn’t run here.');
    await expect(page.getByTestId('host-allows-network')).toHaveCount(0);
    await expect(page.getByTestId('host-allows-installs')).toBeVisible();
    await expect(page.getByTestId('components')).toBeHidden();
    await page.getByTestId('settings-tab-components').click();
    await expect(page.getByTestId('settings-title')).toHaveText('Components');
    // What more there is to say, behind its (?) (0152), shown on pointing (0160).
    await page.getByTestId('settings-scope').getByTestId('help-tip').hover();
    await expect(page.getByTestId('settings-scope')).toContainText('Whoever runs the host decides which components it has');
    await expect(page.getByTestId('settings-scope')).not.toContainText('--format');
    // The filter (0585, step 3), in place of the tiers' tabs: opened at All, for anyone.
    await expect(page.getByTestId('component-filter')).toContainText('For this workspace');
    await expect(page.getByTestId('show:all')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('component-show-about')).toContainText('Every component this host has');
    // In All, every kind a section (0083), formats listed with no column (0201: every one it has is on), each saying so.
    const all = page.getByTestId('components-show-all');
    for (const kind of ['Document formats', 'Features']) await expect(all).toContainText(kind);
    for (const kind of ['Languages', 'Environments', 'Tools']) await expect(all.locator('h4', { hasText: kind })).toHaveCount(0);
    await expect(page.getByTestId('components-formats').getByTestId('column:editing')).toHaveCount(0);
    await expect(page.getByTestId('status-pandoc-markdown')).toHaveText('On wherever this host has it');
    await expect(page.getByTestId('components-formats')).not.toContainText('R Markdown');
    // What only serves another is listed with it, set in (0585, step 1): Comments and Coding straight after Annotations,
    // Notion import after Import; a feature that only draws in the editor is a row of its own.
    await expect(all.getByTestId('component:feature:comments')).toHaveAttribute('data-part-of', 'annotations');
    await expect(all.getByTestId('component:feature:import-notion')).toHaveAttribute('data-part-of', 'import');
    await expect(all.getByTestId('component:feature:cover')).not.toHaveAttribute('data-part-of', /./);
    const order = await all.locator('[data-testid^="component:feature:"]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-testid')));
    expect(order.indexOf('component:feature:comments')).toBe(order.indexOf('component:feature:annotations') + 1);
    // Grouped by what each does for the writer (0585, step 4), as its manifest's `category` says, a part with the feature
    // it serves; the app's own (Editor, Sidebar, File tree…) last, folded in All until opened.
    const groups = await all.locator('[data-testid^="component-group:"]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-testid')));
    expect(groups.slice(0, 2)).toEqual(['component-group:writing', 'component-group:organising']);
    expect(groups.at(-1)).toBe('component-group:system');
    await expect(all.getByTestId('component-group:research')).toContainText('Research');
    await expect(all.getByTestId('group-toggle:system')).toHaveAttribute('aria-expanded', 'false');
    await expect(all.getByTestId('component:feature:sidebar')).toHaveCount(0);
    await all.getByTestId('group-toggle:system').click();
    await expect(all.getByTestId('component:feature:sidebar')).toBeVisible();
    // Where the workspace decides, every feature it switches, none folded.
    await page.getByTestId('show:workspace').click();
    await expect(page.getByTestId('component:feature:editor')).toBeVisible();
    // The sidebar a person's (0592), not the workspace's to switch.
    await expect(page.getByTestId('component:feature:sidebar')).toHaveCount(0);
    await expect(page.getByTestId('group-toggle:system')).toHaveCount(0);
    await page.getByTestId('show:all').click();
    // Each row says how it stands for you (0585, step 3): a device's feature, on or off for this device, its switch in
    // its row; a workspace's, on or off for it; a person's, on or off for you (0592).
    await expect(page.getByTestId('status-env-podman')).toHaveText(/^(On|Off) for this device$/);
    await expect(page.getByTestId('component:feature:env-podman').getByTestId('feature-this-device-env-podman')).toBeVisible();
    await expect(page.getByTestId('status-details')).toHaveText(/^(On|Off) for “/);
    await expect(page.getByTestId('component:feature:details').getByTestId('feature-details')).toBeVisible();
    await expect(page.getByTestId('status-cover')).toHaveText(/^(On|Off) for you$/);
    await expect(page.getByTestId('component:feature:cover').getByTestId('feature-person-cover')).toBeVisible();
    await expect(page.getByTestId('preferences-components')).toHaveCount(0);
    // What each gives to running code, and its downloads, on its page (0585, step 3), not in the list: R is given
    // (engine-r's), but not on, as the host's flags name no language.
    await expect(all.getByTestId('engine:r')).toHaveCount(0);
    await page.getByTestId('open-component-engine-r').click();
    await expect(page.getByTestId('engine:r')).toHaveText('Runs R code (not on this host).');
    await page.getByTestId('subpanel-back').click();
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
    // Formats: only those the host has, none of them off.
    await expect(page.getByTestId('component:format:rmarkdown')).toHaveCount(0);
    await expect(page.getByTestId('component:format:pandoc-markdown')).toBeVisible();
    for (const name of ['R Markdown', 'Pandoc markdown', 'Text file']) await expect(box(page, name)).toHaveCount(0);
    // Formatting as you type is yours, in For you, a column of its own (0105).
    await page.getByTestId('show:you').click();
    await expect(page.getByTestId('components-formats').getByTestId('column:editing')).toHaveText(/Formatting\s*as you type/);
    // A personal backup is yours (0422), a person's feature whose panel is yours: kept by your own computers, so none
    // added on a host that isn't yours.
    await page.getByTestId('open-component-sync-git').click();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Personal backup');
    await expect(page.getByTestId('feature-you-sync-git')).toContainText('add them in the desktop app');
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

test('editing behaviour is yours alone (Components, under You), and kept', async ({ page }) => {
  const host = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Plain text here.');

    await openSettingsAt(page, 'components');
    // Yours: in For you (0585, step 3).
    await page.getByTestId('show:you').click();
    await box(page, 'Markdown editing').uncheck();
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
    await openSettingsAt(page, 'components');
    await page.getByTestId('show:you').click();
    await expect(box(page, 'Markdown editing')).not.toBeChecked();
    await box(page, 'Markdown editing').check();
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
  await expect(page.getByTestId('settings-tab-components')).toContainText(/\d+ on\b/);
  // No document open: Document says so beneath it, not quieter than the others.
  await expect(page.getByTestId('settings-tab-document')).toContainText('No document open');
  await expect(page.getByTestId('settings-tab-document')).not.toHaveClass(/\bidle\b/);
  await page.getByTestId('show:all').click();
  // What runs code, on its feature's page (0427 §6, 0585 step 3): R on, in Podman; nothing of it to switch here.
  await page.getByTestId('open-component-engine-r').click();
  await expect(page.getByTestId('engine:r')).toHaveText('Runs R code.');
  await page.getByTestId('subpanel-back').click();
  await page.getByTestId('open-component-env-podman').click();
  await expect(page.getByTestId('environment:podman')).toContainText('In a Podman container, in use');
  await page.getByTestId('subpanel-back').click();
  await page.getByTestId('open-component-code').click();
  await expect(page.getByTestId('pref-run')).toHaveCount(0);
  await page.getByTestId('subpanel-back').click();
  await expect(page.getByTestId('component:format:rmarkdown')).toBeVisible();
  // Features: in All, each with its one switch; yours alone in For you (0592).
  await expect(page.getByTestId('components-features').getByTestId('column:you')).toHaveCount(0);
  await page.getByTestId('show:you').click();
  await expect(page.getByTestId('components-features').getByTestId('column:you')).toBeVisible();
  await expect(page.getByTestId('components-features').getByTestId('column:on')).toHaveCount(0);
  // Formatting as you type is yours, wherever the host is.
  await expect(box(page, 'Markdown editing')).toBeEnabled();
});
