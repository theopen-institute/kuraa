// A copy of a workspace that is backed up (1077): its own backup asked for over the page, as an address holds one
// workspace; the original's refused, a new one taken.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const bare = () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-copy-backup-there-'));
  execFileSync('git', ['init', '-q', '--bare'], { cwd: dir });
  return dir;
};

test('a duplicate of a workspace that is backed up asks for an address of its own', async ({ page }) => {
  test.setTimeout(90_000);
  const testnet = await createTestnet(3);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-copy-backup-'));
  const personFile = join(base, 'kuraa', 'person.json');
  await createPerson('Ada', personFile);
  const h = await startHub({
    root: join(base, 'workspaces'), personFile, you: { dir: join(base, 'you') }, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: standardFeatures, manifests: standardManifests, timings: { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000, onlineMs: 300 } }, peers: { bootstrap: testnet.bootstrap as never },
  });
  const ask = async <T>(path: string, body?: object): Promise<T> => {
    const res = await fetch(h.url + path, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    expect(res.ok, await res.clone().text()).toBe(true);
    return (await res.json()) as T;
  };
  try {
    const { workspace } = await ask<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'new', name: 'Field' });
    await expect.poll(async () => (await ask<{ canManage: boolean }>(`/w/${workspace.id}/api/backups`)).canManage, { timeout: 20_000 }).toBe(true);
    const [first, second] = [bare(), bare()];
    await ask(`/w/${workspace.id}/api/backups`, { target: first });
    const copy = (await ask<{ workspace: { id: string } }>(`/hub/api/workspaces/${workspace.id}/duplicate`, {})).workspace;

    // Said of the copy, on the device: counted in the original's window, and first in the copy's, wherever you are in it.
    await page.goto(`${h.url}/?token=${h.token}&name=Ada&workspace=${workspace.id}`);
    await expect(page.getByTestId('workspace-switcher')).toBeVisible({ timeout: 20_000 });
    // Among what waits in the window's mark (1114), with your recovery key (the hub's, after the window's own): one more in the copy.
    const mark = page.getByTestId('window-waiting');
    const row = page.getByTestId('notification-row').filter({ hasText: 'No backup' });
    await expect(mark).toHaveText('Save recovery key +1', { timeout: 20_000 });
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId(`workspace:${copy.id}`).click();
    await expect(mark).toHaveText('No backup +1', { timeout: 20_000 });
    await mark.click();
    await expect(row).toContainText('This copy has no backup');
    await page.screenshot({ path: test.info().outputPath('mark.png') });

    // The original's refused, saying why in the box, which asks again.
    await row.getByTestId('notification-act-add').click();
    const box = page.getByTestId('ask');
    const give = async (address: string) => {
      await box.getByRole('textbox').fill(address);
      await box.getByRole('button', { name: 'Add' }).click();
    };
    await give(first);
    await expect(box).toContainText('Another workspace of yours is backed up at');
    await expect(box.getByRole('textbox')).toHaveValue(first);
    await page.screenshot({ path: test.info().outputPath('refused.png') });
    await give(second);
    await expect(mark).toHaveText('Save recovery key', { timeout: 20_000 });
    await expect.poll(() => execFileSync('git', ['for-each-ref', 'refs/heads/'], { cwd: second, encoding: 'utf8' }).trim(), { timeout: 20_000 }).not.toBe('');
  } finally {
    await h.close().catch(() => undefined);
    await testnet.destroy();
  }
});
