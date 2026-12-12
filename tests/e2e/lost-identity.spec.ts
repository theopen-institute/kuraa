// Someone who lost their identity (0686, 0688, 0689), in the app: a new identity asks for the old one's place and an
// admin gives it; a member founds the workspace again in its owner's place, and the owner's copy is told. Each host
// with a browser on it, on a local DHT, so nothing leaves this machine.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost } from '../../packages/host/test/kuraa-host.js';
import { createPerson } from '../../packages/host/src/peers/person.js';
import { keptKey } from '../../packages/host/src/keys.js';
import { openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';

const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

/** A workspace of Ada's, and whoever else is named joining it, each with a host of their own. */
async function workspace(prefix: string, others: string[]) {
  const testnet = await createTestnet(3);
  const dirA = mkdtempSync(join(tmpdir(), `kuraa-e2e-${prefix}-a-`));
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), `kuraa-e2e-${prefix}-keys-`));
  const as = async (name: string) => {
    const person = await createPerson(name, join(keys, name, 'person.json'));
    return { ...peers, person, signing: await keptKey(join(keys, name, 'signing.json')) };
  };
  const asAda = await as('Ada');
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const hosts = [a];
  for (const name of others) {
    const who = await as(name);
    const dir = join(mkdtempSync(join(tmpdir(), `kuraa-e2e-${prefix}-${name.length}-`)), 'notes');
    await joinWorkspace({ dir, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: `${name}’s laptop`, bootstrap: peers.bootstrap, timeoutMs: 20_000, person: who.person, signing: who.signing });
    hosts.push(await startHost({ features: standardFeatures, manifests: standardManifests, dir, staticDir: STATIC, timings: TIMINGS, peers: who, invites: { peers: who } }));
  }
  return { hosts, close: async () => {
    for (const h of hosts.reverse()) await h.close().catch(() => undefined);
    await testnet.destroy();
  } };
}

async function open(browser: Browser, h: { url: string; token: string }, name: string): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
  await openSettings(page);
  await page.getByTestId('settings-tab-workspace').click();
  return page;
}

test('a new identity asks for the place of the one it lost; an admin, sure of it, gives it (0686, 0689)', async ({ browser }) => {
  test.setTimeout(150_000);
  const w = await workspace('claim', ['Bo', 'Bea']);
  try {
    const [a, , c] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    const bea = await open(browser, c!, 'Bea');
    await expect(ada.getByTestId('person:Bea')).toBeVisible({ timeout: 20_000 });
    await expect(bea.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // Bea, Bo's new identity, says so on her own view.
    await bea.getByTestId('person:Bea').click();
    await bea.getByTestId('member-claim').locator('summary').click();
    await bea.getByTestId('member-claim-lost').selectOption({ label: 'Bo' });
    await bea.getByTestId('member-claim-ask').click();
    await expect(bea.getByTestId('ask')).toContainText('Say that you are Bo');
    await bea.getByTestId('ask').getByRole('button', { name: 'Ask for their place' }).click();
    await expect(bea.getByTestId('device-note')).toContainText('The admins see that you say you are Bo');
    // Ada sees it beside her name, and on her view Bo is chosen already; she gives the place.
    await expect(ada.getByTestId('claims:Bea')).toContainText('says they were Bo', { timeout: 20_000 });
    await ada.getByTestId('person:Bea').click();
    await expect(ada.getByTestId('member-claims')).toContainText('Bea says they are Bo');
    await expect(ada.getByTestId('member-place-lost').locator('option:checked')).toHaveText('Bo');
    await ada.getByTestId('member-place-give').click();
    await ada.getByTestId('ask').getByRole('button', { name: 'Give their place' }).click();
    await expect(ada.getByTestId('member-continues')).toContainText('continues Bo', { timeout: 20_000 });
    await ada.getByTestId('member-back').click();
    await expect(ada.getByTestId('person:Bo')).toHaveCount(0, { timeout: 20_000 });
    await expect(ada.getByTestId('claims:Bea')).toHaveCount(0);
    await expect(ada.getByTestId('continues:Bea')).toBeVisible();
  } finally {
    await w.close();
  }
});

test('a member founds the workspace again in its owner’s place; the owner’s copy says who did (0688, 0689)', async ({ browser }) => {
  test.setTimeout(150_000);
  const w = await workspace('found', ['Bo']);
  try {
    const [a, b] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    const bo = await open(browser, b!, 'Bo');
    await expect(bo.getByTestId('person:Ada')).toBeVisible({ timeout: 20_000 });
    // The owner is not offered it.
    await expect(ada.getByTestId('menu-found-again')).toHaveCount(0);
    await bo.getByTestId('menu-found-again').click();
    await expect(bo.getByTestId('ask')).toContainText('in its owner’s place');
    await bo.getByTestId('ask').getByRole('button', { name: 'Found again' }).click();
    await expect(bo.getByTestId('founded-again')).toBeVisible({ timeout: 30_000 });
    await expect(bo.getByTestId('person:Ada')).toHaveCount(0, { timeout: 20_000 });
    await expect(bo.getByTestId('role:Bo')).toContainText(/owner/i);
    // Ada, as if she had lost her identity, is told who founded it again.
    await expect(ada.getByTestId('founded-elsewhere')).toContainText('Bo founded this workspace again, in the place of Ada', { timeout: 30_000 });
  } finally {
    await w.close();
  }
});
