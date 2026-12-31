// Deletions asked and told (0821, 0822, 0824): many files deleted outside the app are held, the one bar over the page
// (1114 §3) asking whether they go for everyone (Put them back, Delete for everyone), as the workspace's host raises it
// in the device's list (1113 §5); many deleted on another device are in the Trash
// here, said in the list with who deleted them and Put them back for everyone. Each on a host of its own, so that no
// other spec's workspace loses its files.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, startHub } from '../../../core/host/test/kuraa-host.js';
import type { HostNotifications, NotificationAnswer } from '../../../core/host/src/host-ports.js';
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

test('many deleted on another device are in the Trash here, said in the list, and put back for everyone from it (0822, 0824, 1113)', async ({ page }) => {
  const { dir, git } = workspace();
  const trashed: string[] = [];
  // The device's list, standing in for a hub's: what the host raises in it, given to the page as a hub gives it, and
  // its buttons answered by the host.
  let listed: { key: string; id: string; source: string; kind: string; nature: string; importance: string; title: string; body?: string; actions?: { id: string; label: string }[]; at: number; unseen?: true }[] = [];
  const answers: NotificationAnswer[] = [];
  const told = { now: () => undefined as void };
  const notifications: HostNotifications = {
    raise: (source, given) => {
      listed = [...listed.filter((n) => n.key !== `${source}::${given.key}`), { key: `${source}::${given.key}`, id: given.key, source, kind: given.kind, nature: given.nature ?? 'event', importance: given.importance ?? 'normal', title: given.title, ...(given.body ? { body: given.body } : {}), ...(given.actions ? { actions: given.actions } : {}), at: given.at ?? Date.now(), unseen: true }];
      told.now();
    },
    withdraw: (source, key) => {
      listed = listed.filter((n) => n.key !== `${source}::${key}`);
      told.now();
    },
    over: () => undefined,
    onAction: (_source, fn) => {
      answers.push(fn);
      return () => void answers.splice(answers.indexOf(fn), 1);
    },
  };
  const h = await startHost({
    dir, features: standardFeatures, manifests: standardManifests, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { outsideCommitMs: 300 }, trash: () => ({ put: async (p: string) => void trashed.push(p) }), notifications,
  });
  // The list changed: said on the workspace's feed, as a hub says it.
  told.now = () => h.host.changes?.told('notifications');
  await page.route(/\/hub\/api\/notifications(\/(seen|dismiss|act))?$/, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { keys?: string[]; key?: string; action?: string };
      if (body.keys) listed = listed.map(({ unseen, ...n }) => (body.keys!.includes(n.key) || !unseen ? n : { ...n, unseen }));
      else if (body.action) {
        try {
          for (const answer of [...answers]) await answer(body.key!.slice('core::'.length), body.action);
        } catch (e) {
          return route.fulfill({ status: 422, json: { error: (e as Error).message } });
        }
      } else listed = listed.filter((n) => n.key !== body.key);
    }
    return route.fulfill({ json: { notifications: listed } });
  });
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
    // Something new, in the mark; in the list, what happened and where they went, with its button.
    const mark = page.getByTestId('window-waiting');
    await expect(mark).toHaveAttribute('title', 'Bo deleted 11 files', { timeout: 20_000 });
    await mark.click();
    const row = page.locator('[data-testid="notification-row"]').filter({ hasText: 'Bo deleted 11 files' });
    await expect(row).toContainText('in the Trash on this computer');
    await row.getByTestId('notification-act-putback').click();
    await expect(row).toHaveCount(0, { timeout: 15_000 });
    expect(existsSync(join(dir, 'chapters', '5.md'))).toBe(true);
    expect(git('log', '-1', '--format=%s')).toBe('Put back 11 files Bo deleted');
    expect(errors).toEqual([]);
  } finally {
    await h.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(clone, { recursive: true, force: true });
  }
});
