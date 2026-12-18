// A notes workspace (0601) shown as the notes app shows it (0877): each note called by its file's name, with no title
// line in the note; Search built in above the files, the notes holding every word typed in the files' place; ＋ asking
// for the title and naming the file after it as typed; a name typed in a row renaming the file the same way.
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initWorkspace, startHost } from '../../../core/host/test/kuraa-host.js';
import { NOTES } from '../../../core/host/src/workspaceFormat.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

test('a notes workspace: titles from file names, search built in, notes made and renamed by title', async ({ page }) => {
  test.setTimeout(90_000);
  const dir = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-notes-')), 'Notes');
  mkdirSync(dir);
  await initWorkspace(dir, 'Notes', { kind: NOTES });
  writeFileSync(join(dir, 'Harbour plan.md'), 'Tides at the harbour wall.\n');
  writeFileSync(join(dir, 'Kelp survey.md'), 'The kelp forest was dense.\n');
  const host = await startHost({ dir, features: standardFeatures, manifests: standardManifests, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)) });
  try {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${host.url}/?token=${host.token}&name=Writer&email=writer%40example.org`);

    // Each note by its file's name, without its extension, and not dimmed as a document without a title is.
    const harbour = page.getByTestId('file:Harbour plan.md');
    await expect(harbour).toHaveText('Harbour plan', { timeout: 15_000 });
    await expect(page.getByTestId('file:Kelp survey.md')).toHaveText('Kelp survey');
    await expect(page.locator('.files-tree-file.files-untitled')).toHaveCount(0);

    // Search's field built in, on its own line above the files: no magnifier, no ‹.
    const input = page.getByTestId('sidebar-search-line').getByTestId('search-input');
    await expect(input).toBeVisible();
    await expect(page.getByTestId('sidebar-search')).toHaveCount(0);
    await expect(page.getByTestId('sidebar-back')).toHaveCount(0);

    // A note opened: its tab by the same name, and no title line in it.
    await harbour.click();
    await expect(page.getByTestId('tab:Harbour plan.md')).toContainText('Harbour plan');
    await expect(page.locator('.editor-prose')).toContainText('Tides at the harbour wall.');
    await expect(page.locator('.editor-title-block')).toBeHidden();

    // Typed, the notes holding the word in the files' place, by their names; cleared, the files again.
    await input.fill('kelp');
    const panel = page.getByTestId('search-panel');
    await expect(panel.getByTestId('search-file:Kelp survey.md')).toContainText('Kelp survey', { timeout: 15_000 });
    await expect(panel.getByTestId('search-file:Harbour plan.md')).toHaveCount(0);
    await expect(harbour).toBeHidden();
    await page.getByTestId('search-clear').click();
    await expect(harbour).toBeVisible();
    await expect(input).toBeFocused();

    // ＋: the title asked for, the file named after it as typed (/ and : made -), nothing written in it for the title.
    await page.getByTestId('new-menu').click();
    const dialog = page.getByTestId('new-file');
    await dialog.getByLabel('Title').fill('Café: plans');
    await expect(dialog.getByTestId('new-file-path')).toContainText('Café- plans.md');
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByTestId('file:Café- plans.md')).toHaveText('Café- plans');
    await expect.poll(() => (existsSync(join(dir, 'Café- plans.md')) ? readFileSync(join(dir, 'Café- plans.md'), 'utf8') : null)).toBe('');

    // A name typed in a row: the file renamed to it, as typed.
    await harbour.dblclick();
    const naming = page.getByTestId('tree-naming');
    await expect(naming).toHaveValue('Harbour plan');
    await naming.fill('Harbour map');
    await naming.press('Enter');
    await expect(page.getByTestId('file:Harbour map.md')).toHaveText('Harbour map');
    await expect(harbour).toHaveCount(0);
    await expect.poll(() => existsSync(join(dir, 'Harbour map.md')) && !existsSync(join(dir, 'Harbour plan.md'))).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await host.close();
    rmSync(join(dir, '..'), { recursive: true, force: true });
  }
});
