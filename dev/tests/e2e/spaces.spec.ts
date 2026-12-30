// Who can read what (0066): someone says only they and another can read a
// document; it stays on both their devices, marked with who reads it, and
// leaves the third person's. On a local DHT, so nothing leaves this machine.
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { keptKey } from '../../../core/host/src/base/keys.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openSettings } from './settings.js';

// Contexts a test opens are closed when it ends: left open, each keeps a page connected to the host for the rest of the run.
const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});
async function ownContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  contexts.push(context);
  return context;
}

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('a document only two people read: on their devices, marked so, and gone from the third person’s', async ({ browser }) => {
  test.setTimeout(150_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-spaces-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  writeFileSync(join(dirA, 'plan.md'), '---\ntitle: The plan\n---\n\nThe surprise party is on Friday.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-spaces-keys-'));
  const as = async (name: string) => ({ ...peers, person: await createPerson(name, join(keys, name, 'person.json')), signing: await keptKey(join(keys, name, 'signing.json')) });
  const asAda = await as('Ada');
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const joined = async (name: string) => {
    const who = await as(name);
    const dir = join(mkdtempSync(join(tmpdir(), `kuraa-e2e-spaces-${name}-`)), 'notes');
    await joinWorkspace({ dir, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: `${name.toLowerCase()}-laptop`, bootstrap: peers.bootstrap, timeoutMs: 20_000, person: who.person, signing: who.signing });
    git(dir, 'config', 'user.name', name);
    git(dir, 'config', 'user.email', `${name.toLowerCase()}@example.org`);
    return { dir, h: await startHost({ features: standardFeatures, manifests: standardManifests, dir, staticDir: STATIC, timings: TIMINGS, peers: who, invites: { peers: who } }) };
  };
  const { h: b } = await joined('Bo');
  const { dir: dirC, h: c } = await joined('Cy');
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await expect(page.getByTestId('file:plan.md')).toBeVisible({ timeout: 20_000 });
      // A document open: news of files changed reaches the page through it.
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    const cy = await open(c, 'Cy');
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 20_000 }).toBe(3);

    // Ada: only she and Bo can read the plan.
    await ada.getByTestId('file:plan.md').click();
    await expect(ada.getByTestId('editor')).toContainText('surprise party');
    await ada.getByTestId('document-menu-button').click();
    await ada.getByTestId('menu-document').click();
    await ada.getByTestId('document-permissions').click();
    const dialog = ada.getByTestId('permissions-dialog');
    await dialog.getByTestId('read-chosen').check();
    await dialog.getByTestId('read-person:Bo').check();
    await dialog.getByTestId('permissions-save').click();
    await expect(dialog).toBeHidden();
    await expect(ada.getByTestId('readers-line')).toContainText('Only you and Bo can read this document.');
    await expect(ada.getByTestId('readers:plan.md')).toBeVisible();

    // Bo still has it, marked with who reads it.
    await expect(bo.getByTestId('readers:plan.md')).toBeVisible({ timeout: 30_000 });
    await bo.getByTestId('file:plan.md').click();
    await expect(bo.getByTestId('editor')).toContainText('surprise party');
    await expect(bo.getByTestId('readers-line')).toContainText('Only you and Ada can read this document.');

    // Cy: gone, from the list and the folder.
    await expect(cy.getByTestId('file:plan.md')).toHaveCount(0, { timeout: 30_000 });
    expect(existsSync(join(dirC, 'plan.md'))).toBe(false);
    await expect(cy.getByTestId('file:notes.md')).toBeVisible();
  } finally {
    await c.close();
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});

test('a folder’s permissions, from its right-click menu: only she reads it, and its files leave the other’s device', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-folder-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  mkdirSync(join(dirA, 'plans'));
  writeFileSync(join(dirA, 'plans', 'party.md'), '---\ntitle: The party\n---\n\nOn Friday.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-folder-keys-'));
  const as = async (name: string) => ({ ...peers, person: await createPerson(name, join(keys, name, 'person.json')), signing: await keptKey(join(keys, name, 'signing.json')) });
  const asAda = await as('Ada');
  // Founded unsealed (0778): the owner reads everything, as the unsealed way has it (0110).
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: { ...asAda, unsealed: true }, invites: { peers: { ...asAda, unsealed: true } } });
  const asBo = await as('Bo');
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-folder-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bo-laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: asBo.person, signing: asBo.signing });
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    await expect(bo.getByTestId('file:plans/party.md')).toBeVisible();
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 20_000 }).toBe(2);

    // Ada: plans/ is for the admins (she alone is one) to read, from its right-click menu. The owner reads
    // everything (0110), as the dialog says.
    await ada.getByTestId('folder:plans').click({ button: 'right' });
    await ada.getByTestId('context:folder-permissions').click();
    const dialog = ada.getByTestId('permissions-dialog');
    await expect(dialog).toContainText('Permissions for the folder plans');
    await expect(dialog.getByTestId('permissions-read').getByRole('radio', { name: 'Only you', exact: true })).toBeVisible();
    await dialog.getByTestId('read-chosen').check();
    // The app's own group, of who may change the workspace, is not offered while everyone may (0508, 0729).
    await expect(dialog.getByTestId('read-person:Bo')).toBeVisible();
    await expect(dialog.getByTestId('permissions-read')).not.toContainText('can-change');
    await expect(dialog.getByTestId('reads-everything')).toContainText('As owner, you can read everything.');
    await dialog.getByTestId('read-group:The workspace’s admins').check();
    await dialog.getByTestId('permissions-save').click();
    await expect(dialog).toBeHidden();
    // Marked in her file list, the folder and its file.
    await expect(ada.getByTestId('readers:plans/')).toBeVisible({ timeout: 15_000 });
    await expect(ada.getByTestId('readers:plans/party.md')).toBeVisible();

    // Bo: the folder's file is gone from his list and his folder.
    await expect(bo.getByTestId('file:plans/party.md')).toHaveCount(0, { timeout: 30_000 });
    expect(existsSync(join(dirB, 'plans', 'party.md'))).toBe(false);
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});

test('a new private file (0687): Bo’s alone, told once that the owner can open it, left out of the owner’s list but opened from her Settings', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-private-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-private-keys-'));
  const as = async (name: string) => ({ ...peers, person: await createPerson(name, join(keys, name, 'person.json')), signing: await keptKey(join(keys, name, 'signing.json')) });
  const asAda = await as('Ada');
  // Founded unsealed (0778): the owner reads everything, as the unsealed way has it (0110).
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: { ...asAda, unsealed: true }, invites: { peers: { ...asAda, unsealed: true } } });
  const asBo = await as('Bo');
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-private-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bo-laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: asBo.person, signing: asBo.signing });
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 20_000 }).toBe(2);

    // Bo: New private file, from ＋'s menu. Told first that the owner can still open it; asked not to be again.
    const newPrivate = async () => {
      await bo.getByTestId('new-menu').click({ button: 'right' });
      await bo.getByTestId('context:new-private-file').click();
    };
    // A private folder (1111) is an admin's to make: in Ada's menu, not in his.
    await bo.getByTestId('new-menu').click({ button: 'right' });
    await expect(bo.getByTestId('context:new-private-file')).toBeVisible();
    await expect(bo.getByTestId('context:new-private-folder')).toHaveCount(0);
    await bo.keyboard.press('Escape');
    await ada.getByTestId('new-menu').click({ button: 'right' });
    await expect(ada.getByTestId('context:new-private-folder')).toBeVisible();
    await ada.keyboard.press('Escape');
    await newPrivate();
    const ask = bo.getByTestId('ask');
    await expect(ask).toContainText('The owner and the servers can still read it.');
    await ask.getByTestId('ask-check').check();
    await ask.getByRole('button', { name: 'Create' }).click();
    await expect(bo.getByTestId('readers-line')).toContainText('Only you and the owner can read this document.', { timeout: 15_000 });
    await bo.getByTestId('editor').click();
    await bo.keyboard.type('Only mine.');
    const row = bo.locator('[data-testid^="file:untitled"]');
    await expect(row).toHaveCount(1);
    const path = (await row.getAttribute('data-testid'))!.slice('file:'.length);
    // Never on the workspace's own branch: not even its name.
    expect(git(dirB, 'log', '--format=%H', 'main', '--', path)).toBe('');

    // A second: not told again. The first, left, is named after its title (its first line), in its space still.
    await newPrivate();
    await expect(bo.locator('[data-testid^="file:untitled"]')).toHaveCount(1, { timeout: 15_000 });
    await expect(bo.getByTestId('file:only-mine.md')).toBeVisible({ timeout: 15_000 });
    await expect(ask).toHaveCount(0);
    expect(git(dirB, 'log', '--format=%H', 'main', '--', 'only-mine.md')).toBe('');

    // Ada, the owner: she holds it (0110), but her list leaves it out; Settings › Workspace lists it, and opens it.
    await expect.poll(() => existsSync(join(dirA, 'only-mine.md')), { timeout: 30_000 }).toBe(true);
    await expect(ada.getByTestId('file:only-mine.md')).toHaveCount(0);
    await openSettings(ada);
    await expect(ada.getByTestId('not-listed:only-mine.md')).toContainText('Bo');

    // Private files end-to-end encrypted (0938): her box in Privacy, asked about first. Said no to, it stays off.
    const privacy = ada.getByTestId('privacy');
    const box = privacy.getByTestId('private-sealed').getByRole('checkbox');
    await expect(privacy.getByTestId('reading-line')).toContainText('The servers can read everything.');
    await box.click();
    await ada.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
    await expect(box).not.toBeChecked();
    await box.click();
    await ada.getByTestId('ask').getByRole('button', { name: 'Encrypt' }).click();
    await expect(box).toBeChecked();
    await expect(privacy.getByTestId('reading-line')).toContainText('Only private files are end-to-end encrypted.');
    // On Bo's: said to him, not his to change; and a file everyone reads, narrowed, says what stays behind.
    await expect.poll(async () => (await b.host.peers!.people()).privateSealed?.on, { timeout: 20_000 }).toBe(true);
    await openSettings(bo);
    await expect(bo.getByTestId('privacy').getByTestId('reading-line')).toContainText('Only private files are end-to-end encrypted.');
    await expect(bo.getByTestId('private-sealed')).toHaveCount(0);
    await bo.keyboard.press('Escape');
    await bo.getByTestId('file:notes.md').click();
    await bo.getByTestId('document-menu-button').click();
    await bo.getByTestId('menu-document').click();
    await bo.getByTestId('document-permissions').click();
    const dialog = bo.getByTestId('permissions-dialog');
    await expect(dialog.getByTestId('read-narrowed')).toHaveCount(0);
    await dialog.getByTestId('read-me').check();
    await expect(dialog.getByTestId('read-narrowed')).toContainText('can still read its name and earlier versions');
    await bo.keyboard.press('Escape');
    await ada.getByTestId('open:only-mine.md').click();
    await expect(ada.getByTestId('editor')).toContainText('Only mine.', { timeout: 30_000 });
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});

test('a sealed workspace (0073, step 5; 0778): sealed from its start, Bo’s private file is his alone, until she reads everything by its rule and he says yes', async ({ browser }) => {
  test.setTimeout(150_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-sealed-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-sealed-keys-'));
  const as = async (name: string) => ({ ...peers, person: await createPerson(name, join(keys, name, 'person.json')), signing: await keptKey(join(keys, name, 'signing.json')) });
  const asAda = await as('Ada');
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const asBo = await as('Bo');
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-sealed-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bo-laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: asBo.person, signing: asBo.signing });
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 20_000 }).toBe(2);

    // Sealed from its start (0778): Settings › Workspace › Permissions offers the owner's box, and no line saying it is not yet sealed (0876).
    await openSettings(ada);
    await expect(ada.getByTestId('owner-reads')).toBeVisible();
    await expect(ada.getByTestId('reading-line')).toHaveCount(0);
    expect((await b.host.peers!.node.identity.policy()).sealed).toBe(true);

    // Bo's new private file: his alone, so nothing is said first, and the owner's device is sent nothing of it.
    const bo = await open(b, 'Bo');
    await bo.getByTestId('new-menu').click({ button: 'right' });
    await bo.getByTestId('context:new-private-file').click();
    await expect(bo.getByTestId('readers-line')).toContainText('Only you can read this document.', { timeout: 15_000 });
    await expect(bo.getByTestId('ask')).toHaveCount(0);
    await bo.getByTestId('editor').click();
    await bo.keyboard.type('Only mine.');
    const row = bo.locator('[data-testid^="file:untitled"]');
    await expect(row).toHaveCount(1);
    const path = (await row.getAttribute('data-testid'))!.slice('file:'.length);
    await expect.poll(async () => (await a.host.peers!.node.identity.policy()).spaces.size, { timeout: 30_000 }).toBe(1);
    await new Promise((r) => setTimeout(r, 3000));
    expect(existsSync(join(dirA, path))).toBe(false);

    // Ada reads everything, as the workspace's rule; Bo is asked about his file, in his Settings, and says yes.
    await ada.getByTestId('owner-reads').locator('input').check();
    await expect.poll(async () => (await b.host.peers!.node.identity.policy()).ownerReads, { timeout: 30_000 }).toBe(true);
    await openSettings(bo);
    await expect(bo.getByTestId('owner-reads-line')).toContainText('The owner can read everything');
    const asked = bo.locator('[data-testid^="asked:"]');
    await expect(asked).toHaveCount(1);
    await expect(asked).toContainText('The owner would read it too. Now: Only you.');
    const askedPath = (await asked.getAttribute('data-testid'))!.slice('asked:'.length);
    await bo.getByTestId(`asked-yes:${askedPath}`).click();
    await expect(bo.getByTestId('asked')).toHaveCount(0);
    // Its words, waited for themselves: the file may be there a moment before what is in it.
    await expect.poll(() => (existsSync(join(dirA, askedPath)) ? readFileSync(join(dirA, askedPath), 'utf8') : ''), { timeout: 45_000 }).toContain('Only mine.');
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});
