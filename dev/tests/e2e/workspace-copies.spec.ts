// A workspace's separate copies (1074), in the app: a shared workspace duplicated with everyone's place kept (a fork made
// beside it, 1070), listed in People at both, and gone between; whoever else is in it told that it exists, quietly. Each
// person a hub with a browser on it, on a local DHT, so nothing leaves this machine.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

async function hubOf(name: string, bootstrap: never): Promise<RunningHub> {
  const base = mkdtempSync(join(tmpdir(), `kuraa-e2e-copies-${name.length}-`));
  const personFile = join(base, 'kuraa', 'person.json');
  await createPerson(name, personFile);
  return startHub({ root: join(base, 'workspaces'), personFile, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers: { bootstrap } });
}

async function asked<T>(h: RunningHub, path: string, body: object): Promise<T> {
  const res = await fetch(h.url + path, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
  expect(res.ok, await res.clone().text()).toBe(true);
  return (await res.json()) as T;
}

async function open(browser: Browser, h: RunningHub, name: string): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
  await openSettings(page);
  return page;
}

test('a shared workspace duplicated with everyone’s place kept, listed at both, and gone between (1070, 1074)', async ({ browser }) => {
  test.setTimeout(150_000);
  const testnet = await createTestnet(3);
  const [a, b] = [await hubOf('Ada', testnet.bootstrap as never), await hubOf('Bo', testnet.bootstrap as never)];
  try {
    const { workspace } = await asked<{ workspace: { id: string } }>(a, '/hub/api/workspaces', { kind: 'new', name: 'Field' });
    const { link } = await asked<{ link: string }>(a, `/w/${workspace.id}/api/peers/links`, { hours: 1, once: true });
    await asked(b, '/hub/api/workspaces', { kind: 'join', invitation: link });
    const ada = await open(browser, a, 'Ada');
    await expect(ada.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // Nothing of copies where there are none.
    await expect(ada.getByTestId('copies')).toHaveCount(0);

    await ada.getByTestId('menu-duplicate-workspace').click();
    // Everyone's place kept, or sealed: not both.
    await ada.getByTestId('ask-check').check();
    await expect(ada.getByTestId('ask-check-1')).toBeDisabled();
    await ada.getByTestId('ask').getByRole('button', { name: 'Duplicate' }).click();
    await expect(ada.getByTestId('notice')).toContainText('Made “Field copy”. No one else is in it', { timeout: 30_000 });

    // In the copy: whose it is, and the original, opened from there.
    await openSettings(ada);
    await ada.getByTestId('copies').locator('summary').click({ timeout: 20_000 });
    await expect(ada.getByTestId('copies-this')).toContainText('You started this copy');
    await expect(ada.getByTestId('copy')).toContainText('FieldThe original');
    await expect(ada.getByTestId('copy-people')).toHaveText('In it: you and Bo');
    await ada.getByTestId('copy-open').click();
    await expect(ada.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    await expect(async () => {
      await ada.getByTestId('settings-tab-you').click();
      await ada.getByTestId('settings-tab-workspace').click();
      await expect(ada.getByTestId('copies')).toContainText('Separate copies of this workspace (1)', { timeout: 500 });
    }).toPass({ timeout: 20_000 });

    // Bo hears of it from Ada: in the list, with whom to ask, and nothing over the page.
    await expect.poll(async () => (await fetch(`${b.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${b.token}` } }).then((r) => r.json()) as { workspaces: { id: string }[] }).workspaces.length).toBe(1);
    const [bos] = b.hub.list();
    await expect.poll(async () => (await fetch(`${b.url}/hub/api/workspaces/${bos!.id}/forks`, { headers: { authorization: `Bearer ${b.token}` } }).then((r) => r.json()) as { forks: unknown[] }).forks.length, { timeout: 30_000 }).toBe(1);
    const bo = await open(browser, b, 'Bo');
    await bo.getByTestId('copies').locator('summary').click({ timeout: 20_000 });
    await expect(bo.getByTestId('copy')).toContainText('Started by Ada');
    await expect(bo.getByTestId('copy-open')).toHaveCount(0);
    await expect(bo.getByTestId('window-waiting').filter({ hasText: /Separate copies|Ownership claimed/ })).toHaveCount(0);
  } finally {
    await a.close().catch(() => undefined);
    await b.close().catch(() => undefined);
    await testnet.destroy();
  }
});

test('a claim’s link opened by someone who has a copy: joined beside it, both kept (1075)', async ({ browser }) => {
  test.setTimeout(150_000);
  const testnet = await createTestnet(3);
  const [a, b] = [await hubOf('Ada', testnet.bootstrap as never), await hubOf('Bo', testnet.bootstrap as never)];
  try {
    const { workspace } = await asked<{ workspace: { id: string } }>(a, '/hub/api/workspaces', { kind: 'new', name: 'Field' });
    const { link } = await asked<{ link: string }>(a, `/w/${workspace.id}/api/peers/links`, { hours: 1, once: true });
    const { workspace: bos } = await asked<{ workspace: { id: string } }>(b, '/hub/api/workspaces', { kind: 'join', invitation: link });
    await b.hub.hostOf(bos.id)!.host.fork();
    const claim = await asked<{ link: string }>(b, `/w/${bos.id}/api/peers/links`, { hours: 1, once: true });

    const context = await browser.newContext();
    contexts.push(context);
    const ada = await context.newPage();
    await ada.goto(`${a.url}/?token=${a.token}&name=Ada`);
    // Bo's claim, said by her workspace's host in the device's list (1114): first in the window's mark, as it is of
    // the workspace open; dismissed in the list, out of the mark.
    const mark = ada.getByTestId('window-waiting');
    await expect(mark).toContainText('Ownership claimed', { timeout: 30_000 });
    await mark.click();
    const claimed = ada.getByTestId('notification-row').filter({ hasText: 'Ownership claimed' });
    await expect(claimed).toContainText('Bo claims ownership of this workspace, in place of Ada.');
    await claimed.getByTestId('notification-dismiss').click();
    await ada.keyboard.press('Escape');
    await expect(mark.filter({ hasText: 'Ownership claimed' })).toHaveCount(0);
    // Word of Bo's claim may come as the menu opens, its banner moving the page, which closes the menu: opened again.
    const add = ada.getByTestId('workspace-add');
    await expect(async () => {
      if (!(await add.isVisible())) await ada.getByTestId('workspace-switcher').click();
      await add.click({ timeout: 2_000 });
    }).toPass();
    await ada.getByTestId('add-workspace-join').click();
    await ada.getByTestId('add-workspace-invitation').fill(claim.link);
    await ada.getByTestId('add-workspace-submit').click();
    const ask = ada.getByTestId('ask');
    await expect(ask).toContainText('Or keep both', { timeout: 20_000 });
    await ask.getByRole('button', { name: 'Keep both' }).click();
    await expect(ada.getByTestId('notice')).toContainText('Joined', { timeout: 60_000 });
    expect(a.hub.list()).toHaveLength(2);

    // In Bo's, now open: the one she had is listed, hers still, and opens.
    await openSettings(ada);
    await expect(ada.getByTestId('role:Bo')).toContainText(/owner/i, { timeout: 20_000 });
    await ada.getByTestId('copies').locator('summary').click({ timeout: 20_000 });
    await ada.getByTestId('copy-open').click();
    await expect(ada.getByTestId('role:Ada')).toContainText(/owner/i, { timeout: 20_000 });
  } finally {
    await a.close().catch(() => undefined);
    await b.close().catch(() => undefined);
    await testnet.destroy();
  }
});
