// A personal backup added from its panel (0422): the Personal backup feature's, in Settings › Components,
// drawn through the page's `kuraa.backups` service. Kept in the person's settings (here in memory, as a computer of
// theirs keeps them), and copied to by the core: a plain git repository each save is pushed to.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { giveWorkspaceId, memoryBackups } from '../../../core/host/test/backupStore.js';
import { readBackups } from '../../../core/host/src/you.js';
import { openSettings } from './settings.js';

test('a backup added from its panel is kept in your settings, pushed to, and removed there; one refusing a sign-in asks for a token', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-backup-'));
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Owner', '-c', 'user.email=owner@example.org', 'commit', '-q', '-m', 'Initial');
  const id = giveWorkspaceId(dir);
  const bare = mkdtempSync(join(tmpdir(), 'kuraa-e2e-backup-there-'));
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  const yours = memoryBackups();
  const host = await startHost({
    features: standardFeatures, manifests: standardManifests, dir, manageOnline: true, managePerson: true, yourBackups: () => yours,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000, onlineMs: 300 },
  });
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await expect(page.getByTestId('file:notes.md')).toBeVisible();
    await openSettings(page);
    await page.getByTestId('settings-tab-components').click();
    // A person's feature (0417 §10), its panel opened from its row.
    await page.getByTestId('open-component-sync-git').click();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Personal backup');
    const panel = page.getByTestId('feature-you-sync-git');
    await expect(panel).toContainText('Each of your computers copies to them');
    const kind = panel.getByTestId('sync:sync-git.git');
    await kind.getByTestId('sync-address').fill(bare);
    await kind.getByTestId('sync-add').click();
    await expect(kind.getByTestId('sync-address')).toBeHidden();
    // Kept in your settings, for this workspace by its id; pushed to.
    expect(readBackups(yours.text())).toEqual([expect.objectContaining({ workspace: id, kind: 'sync-git.git', url: bare })]);
    await expect(kind).toContainText('up to date', { timeout: 15_000 });
    expect(git(bare, 'log', '--format=%s', 'main')).toContain('Initial');
    // Removed: from your settings; the form is back, and what is there stays.
    const { name } = readBackups(yours.text())[0]!;
    await kind.getByTestId(`sync-target:${name}`).getByRole('button', { name: 'Remove' }).click();
    await expect(kind.getByTestId('sync-address')).toBeVisible();
    expect(readBackups(yours.text())).toEqual([]);
    expect(git(bare, 'log', '--format=%s', 'main')).toContain('Initial');
    // One at an https address whose site asks for a sign-in (this host's own /git, which asks for its access code),
    // with no token kept for it: said in plain words, git's own under Details, and the row to give a token under it
    // (once hidden everywhere, a backup's kind and its token's feature compared).
    await kind.getByTestId('sync-address').fill(`${host.url}/git`);
    await kind.getByTestId('sync-add').click();
    const said = kind.getByTestId('error');
    await expect(said).toContainText('asks for a sign-in, and this computer has no token for it', { timeout: 15_000 });
    await expect(said).not.toContainText('Something went wrong');
    await expect(said.locator('details')).toBeAttached();
    await expect(kind.getByTestId('credential-secret')).toBeVisible();
  } finally {
    await host.close();
  }
});

test('removing a backup whose repository Kuraa made asks first, its repository kept unless ticked (0544)', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-backup-made-'));
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Owner', '-c', 'user.email=owner@example.org', 'commit', '-q', '-m', 'Initial');
  const id = giveWorkspaceId(dir);
  const bare = mkdtempSync(join(tmpdir(), 'kuraa-e2e-backup-made-there-'));
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  // Kept as one Kuraa made on github.com (its id there); here at a folder, so that nothing reaches GitHub.
  const yours = memoryBackups();
  await yours.changeBackups([{ workspace: id, name: 'online-made', backup: { kind: 'sync-git.git', url: bare, made: { site: 'github.com', id: '1' } } }]);
  const host = await startHost({
    features: standardFeatures, manifests: standardManifests, dir, manageOnline: true, managePerson: true, yourBackups: () => yours,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000, onlineMs: 300 },
  });
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await expect(page.getByTestId('file:notes.md')).toBeVisible();
    await openSettings(page);
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('open-component-sync-git').click();
    const kind = page.getByTestId('feature-you-sync-git').getByTestId('sync:sync-git.git');
    const row = kind.getByTestId('sync-target:online-made');
    const confirm = kind.getByTestId('sync-remove-confirm');
    const tick = confirm.getByTestId('sync-delete-repository');
    await expect(row).toBeVisible();
    await expect(confirm).toBeHidden();
    // Asked first, the box unticked; still asked once the backups are read again: a file saved meanwhile is pushed to
    // the backup, and the change feed says they changed (0622; the page reads them only as it says, not every few seconds).
    await row.getByTestId('sync-remove').click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('Also delete its repository on github.com');
    await expect(tick).not.toBeChecked();
    const readAgain = page.waitForResponse((r) => r.url().endsWith('/api/backups') && r.request().method() === 'GET');
    writeFileSync(join(dir, 'more.md'), '# More\n');
    await readAgain;
    await expect.poll(() => git(bare, 'ls-tree', '--name-only', 'main'), { timeout: 15_000 }).toContain('more.md');
    await expect(confirm).toBeVisible();
    await expect(tick).not.toBeChecked();
    // Cancelled: kept.
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    await expect(row).toBeVisible();
    // Ticked, the button says so; unticked, the backup alone removed, and nothing deleted.
    await row.getByTestId('sync-remove').click();
    await tick.check();
    await expect(confirm.getByTestId('sync-remove-confirmed')).toHaveText('Remove and delete');
    await tick.uncheck();
    await expect(confirm.getByTestId('sync-remove-confirmed')).toHaveText('Remove');
    await confirm.getByTestId('sync-remove-confirmed').click();
    await expect(row).toBeHidden();
    await expect(confirm).toBeHidden();
    expect(readBackups(yours.text())).toEqual([]);
  } finally {
    await host.close();
  }
});
