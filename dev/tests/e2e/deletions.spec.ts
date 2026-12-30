// Deletions asked and told (0821, 0822, 0824): many files deleted outside the app are held, the one bar over the page
// (1114 §3) asking whether they go for everyone (Put them back, Delete for everyone), as the workspace's host raises it
// in the device's list (1113 §5); many deleted on another device are in the Trash
// here, a bar saying who deleted them, with Put them back for everyone. Each on a host of its own, so that no other
// spec's workspace loses its files.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, startHub } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const CHAPTERS = 12;

/** A workspace of its own: twelve chapters and a note, committed. */
function workspace(): { dir: string; git: (...a: string[]) => string } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-deletions-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test Host');
  git('config', 'user.email', 'host@example.org');
  mkdirSync(join(dir, 'chapters'));
  for (let i = 1; i <= CHAPTERS; i++) writeFileSync(join(dir, 'chapters', `${i}.md`), `# Chapter ${i}\n`);
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  return { dir, git };
}

async function open(page: Page, url: string, token: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?token=${token}&name=Viewer&email=viewer%40example.org`);
  await expect(page.getByTestId('file:notes.md')).toBeVisible({ timeout: 15_000 });
  return errors;
}

const host = (dir: string, trash?: () => { put: (p: string) => Promise<void> }) => startHost({
  dir, features: standardFeatures, manifests: standardManifests, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
  timings: { outsideCommitMs: 300 }, ...(trash ? { trash } : {}),
});

test('many files deleted outside the app are asked first, in the one bar: put back, then deleted for everyone (0821, 1113)', async ({ page }) => {
  // On a hub, as the app runs: what is held is in the device's list, raised by the workspace's host (1113 §5).
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-deletions-hub-'));
  const h = await startHub({ root, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)), hosts: { features: standardFeatures, manifests: standardManifests, timings: { outsideCommitMs: 300 } } });
  const ask = async <T>(path: string, body: object): Promise<T> => {
    const res = await fetch(h.url + path, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    expect(res.ok, await res.clone().text()).toBe(true);
    return (await res.json()) as T;
  };
  try {
    const { workspace } = await ask<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'new', name: 'Field' });
    for (let i = 1; i <= CHAPTERS; i++) await ask(`/w/${workspace.id}/api/files`, { path: `chapters/${i}.md`, content: `# Chapter ${i}\n` });
    await ask(`/w/${workspace.id}/api/files`, { path: 'notes.md', content: '# Notes\n' });
    const host = h.hub.hostOf(workspace.id)!.host;
    const kept = async () => (await host.git.list('HEAD', { recursive: true, mayFail: true })).some((e) => e.path === 'chapters/5.md');
    await expect.poll(kept, { timeout: 15_000 }).toBe(true);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${h.url}/?token=${h.token}&name=Viewer&workspace=${workspace.id}`);
    await expect(page.getByTestId('file:notes.md')).toBeVisible({ timeout: 20_000 });
    for (let i = 1; i <= 11; i++) unlinkSync(join(host.dir, 'chapters', `${i}.md`));
    const bar = page.getByTestId('notification-bar');
    await expect(bar).toContainText('11 files deleted outside Kuraa', { timeout: 20_000 });
    await expect(bar).toContainText('Others still have them');
    expect(await kept()).toBe(true);
    await page.getByTestId('notification-bar-restore').click();
    await expect(bar).toBeHidden({ timeout: 15_000 });
    expect(existsSync(join(host.dir, 'chapters', '5.md'))).toBe(true);
    // Again, and this time they go.
    for (let i = 1; i <= 11; i++) unlinkSync(join(host.dir, 'chapters', `${i}.md`));
    await expect(bar).toContainText('11 files deleted outside Kuraa', { timeout: 20_000 });
    await page.getByTestId('notification-bar-delete').click();
    await expect(bar).toBeHidden({ timeout: 15_000 });
    await expect.poll(kept, { timeout: 15_000 }).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await h.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('many deleted on another device are in the Trash here, said once, and put back for everyone (0822, 0824)', async ({ page }) => {
  const { dir, git } = workspace();
  const trashed: string[] = [];
  const h = await host(dir, () => ({ put: async (p: string) => void trashed.push(p) }));
  const clone = mkdtempSync(join(tmpdir(), 'kuraa-e2e-deletions-bo-'));
  try {
    const errors = await open(page, h.url, h.token);
    // Bo's device deletes eleven chapters; its work comes in here, as a device's does.
    execFileSync('git', ['clone', '-q', dir, '.'], { cwd: clone });
    const bo = (...a: string[]) => execFileSync('git', a, { cwd: clone, encoding: 'utf8' });
    bo('config', 'user.name', 'Bo');
    bo('config', 'user.email', 'bo@example.org');
    for (let i = 1; i <= 11; i++) unlinkSync(join(clone, 'chapters', `${i}.md`));
    bo('add', '-A');
    bo('commit', '-q', '-m', 'Tidy');
    git('fetch', '-q', clone, '+HEAD:refs/remotes/bo/main');
    await h.host.serial((turn) => h.host.bringBranch(turn, 'main', 'refs/remotes/bo/main'));
    expect(existsSync(join(dir, 'chapters', '5.md'))).toBe(false);
    expect(trashed).toHaveLength(1);
    const bar = page.getByTestId('deleted-elsewhere-banner');
    await expect(bar).toContainText('Bo deleted 11 files.', { timeout: 20_000 });
    await expect(bar).toContainText('in the Trash on this computer');
    await bar.getByTestId('deleted-elsewhere-put-back').click();
    await expect(bar).toBeHidden({ timeout: 15_000 });
    expect(existsSync(join(dir, 'chapters', '5.md'))).toBe(true);
    expect(git('log', '-1', '--format=%s')).toBe('Put back 11 files Bo deleted');
    expect(errors).toEqual([]);
  } finally {
    await h.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(clone, { recursive: true, force: true });
  }
});
