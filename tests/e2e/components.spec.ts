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
import { standardRunComponents } from '../../packages/run-components/src/index.js';
import { E2E } from './env.js';
import { openSettings } from './settings.js';
import { standardFeatures } from '../../packages/features/src/index.js';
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
  return startHost({ features: standardFeatures,
    dir,
    ...(formats ? { types: standardTypes.filter((t) => formats.includes(t.id)) } : {}),
    run: { engines: [], components: standardRunComponents, dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-components-data-')) },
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
    await expect(page.getByTestId('editor')).toHaveClass(/lines-doc/);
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
    // Each component once, under its kind (0083).
    for (const kind of ['Document formats', 'Languages', 'Environments', 'Syncs']) await expect(page.getByTestId('component-kinds')).toContainText(kind);
    // A tab for each (0104), the first shown; no Host column for formats (0201: every one the host has is on), and
    // formatting as you type is a column of its own (0105).
    await expect(page.getByTestId('kind:formats')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('column:host')).toHaveCount(0);
    await expect(page.getByTestId('column:editing')).toHaveText(/Formatting\s*as you type/);
    await expect(page.getByTestId('components-formats')).not.toContainText('R Markdown');
    await page.getByTestId('kind:environments').click();
    await expect(page.getByTestId('components-environments').getByTestId('environment:podman')).toBeVisible();
    await expect(page.getByTestId('components-formats')).toHaveCount(0);
    await expect(page.getByTestId('preferences-components')).toHaveCount(0);
    await page.getByTestId('kind:engines').click();
    await expect(box(page, 'R')).not.toBeChecked();
    await expect(box(page, 'R')).toBeDisabled();
    // Formats: only those the host has, none of them off.
    await page.getByTestId('kind:formats').click();
    await expect(page.getByTestId('component:format:rmarkdown')).toHaveCount(0);
    await expect(page.getByTestId('component:format:pandoc-markdown')).toBeVisible();
    for (const name of ['R Markdown', 'Pandoc markdown', 'Text file']) await expect(box(page, name)).toHaveCount(0);
    // Where code runs: the environments loaded (here only Podman), none in use while no engine is on.
    await page.getByTestId('kind:environments').click();
    await expect(page.getByTestId('environment:podman')).toContainText('In a Podman container');
    await expect(page.getByTestId('environment:podman')).not.toContainText('not sandboxed');
    await expect(box(page, 'In a Podman container')).not.toBeChecked();
    await expect(box(page, 'In a Podman container')).toBeDisabled();
    // The online copy is a component too (0059), listed with the others; its settings, for the open workspace, a
    // subpanel of its own. On this host, not set up from the app.
    await page.getByTestId('kind:syncs').click();
    await expect(page.getByTestId('component-sync:online')).toContainText('Personal backup');
    await page.getByTestId('sync-settings:online').click();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Personal backup');
    const online = page.getByTestId('subpanel-sync:online').getByTestId('sync:online');
    await expect(online).toContainText('Added and removed on the computer running this host');
    await expect(online.getByTestId('sync-address')).toHaveCount(0);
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
  // Not the host's owner: how many are available to them, at the highest level they switch components at.
  await expect(page.getByTestId('settings-tab-components')).toContainText(/\d+ available · (Workspace|You)/);
  // No document open: Document says so beneath it, not quieter than the others.
  await expect(page.getByTestId('settings-tab-document')).toContainText('No document open');
  await expect(page.getByTestId('settings-tab-document')).not.toHaveClass(/\bidle\b/);
  await page.getByTestId('kind:engines').click();
  await expect(box(page, 'R')).toBeChecked();
  await expect(box(page, 'R')).toBeDisabled();
  await page.getByTestId('kind:environments').click();
  await expect(box(page, 'In a Podman container')).toBeChecked();
  await page.getByTestId('kind:formats').click();
  await expect(page.getByTestId('component:format:rmarkdown')).not.toContainText('Off on this host');
  // Features: Workspace and You, no Host column (0105).
  await page.getByTestId('kind:features').click();
  await expect(page.getByTestId('column:you')).toBeVisible();
  await expect(page.getByTestId('column:host')).toHaveCount(0);
  await page.getByTestId('kind:formats').click();
  // The You column is yours, wherever the host is.
  await expect(box(page, 'Markdown editing')).toBeEnabled();
});
