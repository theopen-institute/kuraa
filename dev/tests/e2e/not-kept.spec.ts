// Your changes that were not kept, said over the page (1084): how many files, a list of them, one that is here opened,
// one that is not saved as a copy, and said no more once seen. Which there are is the host's to say (peers-forks.test.ts):
// here its answer is given.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const LONG = 'Old Files/6-respecting-network-and-battery.md';

test('changes of yours not kept are said over the page: the file here opened, the other saved as a copy (1084)', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-not-kept-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test Host');
  git('config', 'user.email', 'host@example.org');
  mkdirSync(join(dir, 'Old Files'));
  writeFileSync(join(dir, LONG), '# Notes\n');
  writeFileSync(join(dir, 'gone.md'), '# Gone\n\nWritten away.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const commit = git('rev-parse', 'HEAD');
  git('rm', '-q', 'gone.md');
  git('commit', '-q', '-m', 'Gone');
  const h = await startHost({ dir, features: standardFeatures, manifests: standardManifests, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)) });
  try {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const file = (path: string, here: boolean, commits: string[]) => ({ path, file: path, commits, date: '2026-12-21T09:00:00Z', here });
    await page.route('**/api/not-kept', (r) => r.fulfill({ json: { files: [file('gone.md', false, [commit]), file(LONG, true, ['b'.repeat(40)])] } }));
    await page.goto(`${h.url}/?token=${h.token}&name=Viewer&email=viewer%40example.org`);
    const bar = page.getByTestId('notification-bar');
    await expect(bar).toContainText('Your changes to 2 files were not kept.', { timeout: 15_000 });
    await page.getByTestId('notification-bar-see').click();
    await expect(page.getByTestId('not-kept-file')).toHaveCount(2);
    // At a phone's width, each name whole and its date under it, the button beside them (1098).
    const wide = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 800 });
    for (const row of await page.getByTestId('not-kept-file').all()) {
      const [name, date, button] = await Promise.all([row.locator('.not-kept-name'), row.locator('.not-kept-date'), row.getByRole('button')].map(async (l) => (await l.boundingBox())!));
      expect(date!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
      expect(button!.x).toBeGreaterThanOrEqual(name!.x + name!.width);
    }
    if (process.env.KURAA_SHOT) await page.screenshot({ path: process.env.KURAA_SHOT });
    await page.setViewportSize(wide);
    // Closed with nothing done, they are said still.
    await page.getByTestId('not-kept-close').click();
    await expect(bar).toContainText('2 files');
    await page.getByTestId('notification-bar-see').click();
    const saving = page.waitForEvent('download');
    await page.getByTestId('not-kept-save').click();
    const saved = await saving;
    expect(saved.suggestedFilename()).toBe('gone.md');
    expect(readFileSync(await saved.path(), 'utf8')).toBe('# Gone\n\nWritten away.\n');
    await page.getByTestId('not-kept-open').click();
    await expect(page.getByTestId('not-kept')).toHaveCount(0);
    await expect(page.getByTestId('editor')).toContainText('Notes');
    // The one open is said above it, by its own bar; the one saved has been seen.
    await expect(bar).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await h.close();
  }
});
