// Someone who lost their identity (0686, 0688, 0738, 0740), in the app: an admin gives a new identity the old one's
// place, or invites it back in that place by a link it joins by; a member founds the workspace again in its owner's
// place, and the owner's copy is told; the owner's new identity founds it again from the old folder. And someone who goes
// on as another identity they have (1010): an admin gives that one their place, by their word. Each host with a
// browser on it, on a local DHT, so nothing leaves this machine.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost, startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson, type Person } from '../../../core/host/src/peers/person.js';
import { PersonKeys } from '../../../core/host/src/peers/personKeys.js';
import { keptKey } from '../../../core/host/src/base/keys.js';
import { claimOwnership, openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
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
  const persons = new Map<string, Person>();
  const as = async (name: string) => {
    const person = await createPerson(name, join(keys, name, 'person.json'));
    persons.set(name, person);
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
  return { hosts, persons, bootstrap: peers.bootstrap, dir: dirA, close: async () => {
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

/** A hub of someone's new identity, with no workspace yet, on the workspace's DHT. */
async function newIdentity(name: string, bootstrap: never) {
  const base = mkdtempSync(join(tmpdir(), `kuraa-e2e-new-${name.length}-`));
  const personFile = join(base, 'kuraa', 'person.json');
  await createPerson(name, personFile);
  return startHub({ root: join(base, 'workspaces'), personFile, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers: { bootstrap } });
}

test('an admin, sure of it, gives a new identity the place of the one it lost (0686)', async ({ browser }) => {
  test.setTimeout(150_000);
  const w = await workspace('place', ['Bo', 'Bea']);
  try {
    const [a, , c] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    const bea = await open(browser, c!, 'Bea');
    await expect(ada.getByTestId('person:Bea')).toBeVisible({ timeout: 20_000 });
    await expect(bea.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // Bea is Bo's new identity: Ada, sure of it, gives her Bo's place, on Bo's page beside the link (0752).
    await ada.getByTestId('person:Bo').click();
    await ada.getByTestId('member-invite-back').locator('summary').click();
    await ada.getByTestId('member-place-next').selectOption({ label: 'Bea' });
    await ada.getByTestId('member-place-give').click();
    await ada.getByTestId('ask').getByRole('button', { name: 'Give them the place' }).click();
    // Bo is out once it is given: his page says so.
    await expect(ada.getByTestId('member-gone')).toBeVisible({ timeout: 20_000 });
    await ada.getByTestId('member-back').click();
    await ada.getByTestId('person:Bea').click({ timeout: 20_000 });
    await expect(ada.getByTestId('member-continues')).toContainText('continues Bo', { timeout: 20_000 });
    await ada.getByTestId('member-back').click();
    await expect(ada.getByTestId('person:Bo')).toHaveCount(0, { timeout: 20_000 });
    await expect(ada.getByTestId('continues:Bea')).toBeVisible();
  } finally {
    await w.close();
  }
});

test('an admin gives the place of someone who says they go on as another identity (1010)', async ({ browser }) => {
  test.setTimeout(150_000);
  const w = await workspace('goes-on', ['Bo']);
  try {
    const [a, b] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    await expect(ada.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // Bo's other identity, in no workspace yet; his word, as Retire this identity… gives it.
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-goes-on-next-')), 'person.json');
    await createPerson('Bo B.', file);
    const bo = w.persons.get('Bo')!;
    const keys = new PersonKeys(file);
    await b!.host.peers!.goOnAs(await keys.successorSaid('His device'), { handover: (ask) => keys.handoverWord(ask, bo), goesOn: (ask) => keys.goesOnWord(ask, bo) });
    await expect(ada.getByTestId('goes-on:Bo')).toBeVisible({ timeout: 20_000 });
    await ada.getByTestId('person:Bo').click();
    await expect(ada.getByTestId('member-goes-on')).toContainText('Bo goes on as Bo B.');
    await expect(ada.getByTestId('member-invite-back')).toHaveCount(0);
    if (process.env.KURAA_SHOTS) await ada.screenshot({ path: join(process.env.KURAA_SHOTS, 'admin.png') });
    await ada.getByTestId('member-goes-on-give').click();
    await ada.getByTestId('ask').getByRole('button', { name: 'Give them the place' }).click();
    // No one is taken out by it: Bo stays until he leaves by himself.
    await expect(ada.getByTestId('member-goes-on')).toHaveCount(0, { timeout: 20_000 });
    await ada.getByTestId('member-back').click();
    await expect(ada.getByTestId('person:Bo B.')).toBeVisible({ timeout: 20_000 });
    await expect(ada.getByTestId('person:Bo')).toBeVisible();
    await b!.host.peers!.leave();
    await expect(ada.getByTestId('person:Bo')).toHaveCount(0, { timeout: 20_000 });
    await expect(ada.getByTestId('continues:Bo B.')).toBeVisible();
  } finally {
    await w.close();
  }
});

test('a member claims ownership, contesting the owner’s; the owner’s copy says who did (0688, 0689, 0753)', async ({ browser }) => {
  test.setTimeout(150_000);
  const w = await workspace('found', ['Bo']);
  try {
    const [a, b] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    const bo = await open(browser, b!, 'Bo');
    await expect(bo.getByTestId('person:Ada')).toBeVisible({ timeout: 20_000 });
    // Anyone but the owner may claim it (0876: Ada, who owns it, is not offered it); Bo says he is not Ada, so the claim contests hers.
    await expect(bo.getByTestId('menu-claim')).toBeVisible();
    await expect(ada.getByTestId('menu-claim')).toHaveCount(0);
    await bo.getByTestId('menu-claim').click();
    await expect(bo.getByTestId('claim-step-what')).toContainText('leaves this workspace for good');
    await expect(bo.getByTestId('claim-owner')).toContainText('Ada owns it');
    await claimOwnership(bo, 'contest');
    await expect(bo.getByTestId('person:Ada')).toHaveCount(0, { timeout: 20_000 });
    await expect(bo.getByTestId('role:Bo')).toContainText(/owner/i);
    // Ada is told of the claim, made in her place; dismissed, it is folded beneath.
    await expect(ada.getByTestId('claim:Bo')).toContainText('Bo claims ownership of this workspace, in place of Ada. No one has moved over yet.', { timeout: 30_000 });
    await ada.getByTestId('claim-dismiss:Bo').click();
    await expect(ada.getByTestId('claims')).toHaveCount(0);
    await expect(ada.getByTestId('claims-folded')).toContainText('Claims of ownership (1)');
  } finally {
    await w.close();
  }
});

test('someone who lost their identity is invited back in their place by a link, which their new one joins by in the app (0738, 0740)', async ({ browser }) => {
  test.setTimeout(180_000);
  const w = await workspace('back', ['Bo']);
  const hub = await newIdentity('Bea', w.bootstrap);
  try {
    const [a] = w.hosts;
    const ada = await open(browser, a!, 'Ada');
    await expect(ada.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // Bo lost theirs and made Bea: Ada, sure it is them, makes the link on Bo's view.
    await ada.getByTestId('person:Bo').click();
    await ada.getByTestId('member-invite-back').locator('summary').click();
    await ada.getByTestId('member-invite-back-make').click();
    await expect(ada.getByTestId('ask')).toContainText('Send it only to Bo');
    await ada.getByTestId('ask').getByRole('button', { name: 'Invite back in their place' }).click();
    const link = await ada.getByTestId('member-invite-back-link').inputValue();
    expect(link).not.toBe('');
    // Back on Bo's view later, the link is said to be waiting.
    await ada.getByTestId('member-back').click();
    await ada.getByTestId('person:Bo').click();
    await expect(ada.getByTestId('member-invited-back')).toContainText('is not used yet', { timeout: 20_000 });
    await ada.getByTestId('member-back').click();

    // Bea, in her own app: Add a workspace › Invite link.
    const bea = await (await browser.newContext()).newPage();
    await bea.goto(`${hub.url}/?token=${hub.token}&name=Bea`);
    await expect(bea.getByTestId('no-workspace')).toBeVisible({ timeout: 30_000 });
    await bea.getByTestId('add-workspace-button').click();
    const add = bea.getByTestId('add-workspace');
    await add.getByTestId('add-workspace-join').click();
    await add.getByTestId('add-workspace-invitation').fill(link);
    await add.getByTestId('add-workspace-submit').click();
    await expect(add).toHaveCount(0, { timeout: 60_000 });

    // As her join counts, she has Bo's place: Bo is gone from Ada's list, Bea said to continue them.
    await expect(ada.getByTestId('person:Bo')).toHaveCount(0, { timeout: 30_000 });
    await expect(ada.getByTestId('continues:Bea')).toBeVisible();
  } finally {
    await hub.close();
    await w.close();
  }
});

test('the owner’s new identity opens the old folder and reclaims the workspace; the others join by its link (0738, 0753)', async ({ browser }) => {
  test.setTimeout(180_000);
  const w = await workspace('refound', ['Bo']);
  try {
    const [a, b] = w.hosts;
    const bo = await open(browser, b!, 'Bo');
    await expect(bo.getByTestId('person:Ada')).toBeVisible({ timeout: 20_000 });
    // Ada loses her identity: her copy's host gone, its folder kept. She makes a new one, signed in on a hub of its own.
    await a!.close();
    const hub = await newIdentity('Ada', w.bootstrap);
    try {
      const page = await (await browser.newContext()).newPage();
      await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
      await expect(page.getByTestId('no-workspace')).toBeVisible({ timeout: 30_000 });
      // Add a workspace › Existing folder: the old one.
      await page.getByTestId('add-workspace-button').click();
      await page.getByTestId('add-workspace-folder').click();
      await page.getByTestId('add-workspace-submit').click();
      const picker = page.getByTestId('folder-picker');
      // Its first place (home) said first: arriving while the path is typed, it would be typed into, not over.
      await expect(picker.getByTestId('folder-picker-path')).not.toHaveValue('');
      await picker.getByTestId('folder-picker-path').fill(w.dir);
      await picker.getByTestId('folder-picker-path').press('Enter');
      await expect(picker.getByTestId('folder-picker-path')).toHaveValue(w.dir);
      await picker.getByTestId('folder-picker-choose').click();
      // A copy of a workspace she is not in: opened to claim ownership of, which she reclaims, its owner before.
      const ask = page.getByTestId('ask');
      await expect(ask).toContainText('which you are not in');
      await ask.getByRole('button', { name: 'Claim ownership…' }).click();
      await expect(ask).toHaveCount(0, { timeout: 60_000 });
      await claimOwnership(page, 'reclaim');
      await openSettings(page);
      await page.getByTestId('settings-tab-workspace').click();
      await expect(page.getByTestId('role:Ada')).toContainText(/owner/i, { timeout: 30_000 });
      // Not in the old workspace, her founding reaches no one there: she sends Bo a link, and he continues there, his
      // place given back.
      await page.getByTestId('invite-button').click();
      const invite = page.getByTestId('invite');
      await invite.getByTestId('invite-create').click();
      const link = await invite.getByTestId('invite-code').inputValue();
      await invite.getByRole('button', { name: 'Done' }).click();
      await b!.host.goOnIn(link);
      // Settings as the dialog left it: open still, or opened again.
      if (!(await page.getByTestId('settings-tab-workspace').isVisible())) await openSettings(page);
      await page.getByTestId('settings-tab-workspace').click();
      await expect(page.getByTestId('role:Bo')).toContainText(/member/i, { timeout: 60_000 });
    } finally {
      await hub.close();
    }
  } finally {
    await w.close();
  }
});
