// Two devices of one workspace, each with its own host and a browser on it:
// people on the two edit one document live; Workspace settings list the
// devices and the people, and the person who joined last, a member, may not
// remove anyone until the first makes them an admin (0066); then they rename
// their device and remove the first. On a local DHT, so nothing leaves this machine.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { KEYS } from './env.js';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost } from '../../../core/host/test/kuraa-host.js';
import { createPerson, identityKeyOf } from '../../../core/host/src/peers/person.js';
import { keptKey } from '../../../core/host/src/base/keys.js';
import { sign, signRecord, signsMessage, vouchMessage } from '../../../core/host/src/peers/records.js';
import { claimOwnership, openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { workspaceSaid } from '../../../core/host/test/workspaceSaid.js';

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

/**
 * The caret put at the end of the paragraph holding `text`, and seen there: the document's header may still move it
 * down as the page settles, and a click where it was lands in the line above.
 */
async function caretAtEndOf(page: Page, text: string): Promise<void> {
  await expect(async () => {
    await page.getByTestId('editor').getByText(text).click();
    await page.keyboard.press(KEYS.lineEnd);
    const at = await page.evaluate(() => {
      const sel = window.getSelection()!;
      const node = sel.focusNode!;
      const block = (node instanceof Element ? node : node.parentElement)!.closest('p, h1, h2, h3, li');
      return { block: block?.textContent ?? '', end: node.nodeType === Node.TEXT_NODE ? sel.focusOffset === node.textContent!.length : true };
    });
    expect(at.block).toContain(text);
    expect(at.end).toBe(true);
  }).toPass({ timeout: 10_000 });
}

test('people on two devices edit one document; a member made owner renames their device and removes another', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-dev-a-'));
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  writeFileSync(join(dirA, 'sound.bin'), randomBytes(40_000));
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  // Two people, each on a computer of their own: their own identity and signing key.
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-dev-keys-'));
  const adaPerson = await createPerson('Ada', join(keys, 'ada', 'person.json'));
  const boPerson = await createPerson('Bo', join(keys, 'bo', 'person.json'));
  const asAda = { ...peers, person: adaPerson, signing: await keptKey(join(keys, 'ada', 'signing.json')) };
  const asBo = { ...peers, person: boPerson, signing: await keptKey(join(keys, 'bo', 'signing.json')) };
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-dev-b-')), 'notes');
  // Invited as a member (as links do, unless they say admin).
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: boPerson, signing: asBo.signing });
  git(dirB, 'config', 'user.name', 'Bo');
  git(dirB, 'config', 'user.email', 'bo@example.org');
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

    // Typing on one device appears on the other.
    await caretAtEndOf(ada, 'The tide was out.');
    await ada.keyboard.type(' Ada was here.');
    await expect(bo.getByTestId('editor')).toContainText('The tide was out. Ada was here.', { timeout: 20_000 });
    await caretAtEndOf(bo, 'Ada was here.');
    await bo.keyboard.type(' So was Bo.');
    await expect(bo.getByTestId('editor')).toContainText('Ada was here. So was Bo.');
    await expect(ada.getByTestId('editor')).toContainText('Ada was here. So was Bo.', { timeout: 20_000 });
    await expect.poll(() => readFileSync(join(dirA, 'notes.md'), 'utf8'), { timeout: 20_000 }).toContain('Ada was here. So was Bo.');
    await expect.poll(() => git(dirA, 'rev-parse', 'HEAD') === git(dirB, 'rev-parse', 'HEAD') && git(dirB, 'status', '--porcelain') === '', { timeout: 20_000 }).toBe(true);

    // Workspace settings list the people (0111), by kind, each online or not, in plain words: no keys or branches;
    // nothing on the list changes anything. Once this device has settled the order of who is in, a moment after Bo came
    // in: Settings asks how it stands as it is opened, and what it offers below (Tidy…) is the writer's.
    await expect.poll(async () => (await a.host.peers!.node.checkpointing.settling()).writer, { timeout: 15_000 }).toBe('here');
    await openSettings(ada);
    await ada.getByTestId('settings-tab-workspace').click();
    await expect(ada.getByTestId('state-of:Bo')).toHaveText('online', { timeout: 15_000 });
    await expect(ada.getByTestId('devices')).not.toContainText(/[0-9a-f]{8}/);
    await expect(ada.getByTestId('devices').locator('[data-testid^="person:"]')).toHaveText([/^Ada \(you\)owner/, /^Bomember/]);
    await expect(ada.getByTestId('devices').getByRole('button', { name: /Remove|Lost/ })).toHaveCount(0);
    // Tidy the record of changes… (1020): the owner's, on the primary device; asked first.
    await ada.getByTestId('kept-open').click();
    // The files whose versions take the most room in the history (1147).
    await expect(ada.getByTestId('kept-history-files').getByRole('listitem')).toHaveText([/sound\.bin.*1 version/]);
    await ada.getByTestId('begin-again').click();
    await expect(ada.getByText('Who is in, and what they can do, stays exactly as it is now.', { exact: false })).toBeVisible();
    await ada.getByRole('button', { name: 'Cancel' }).click();
    // A device Ada's cannot reach, which the laptop says it is connected to: online, through the laptop.
    // Bo's phone (0072: a device is in as its person is): its own key, which Bo's identity vouches for.
    const phoneDevice = await keptKey(join(keys, 'phone', 'device.json'));
    const phoneKey = await keptKey(join(keys, 'phone', 'signing.json'));
    const phone = phoneDevice.publicKey.toString('hex');
    const hexOf = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
    // As a device (0702: its box key named).
    const box = 'cd'.repeat(32);
    const vouch = vouchMessage(hexOf(phoneKey), boPerson.id, 'Bo', false, box);
    await a.host.peers!.node.identity.takeRecords([
      signRecord({ kind: 'signs', workspace: workspaceSaid(dirA, 'workspace')!, subject: hexOf(phoneKey), proof: sign(signsMessage(phone), phoneKey, 'device'), name: 'phone' }, phoneDevice),
      signRecord({ kind: 'vouch', workspace: workspaceSaid(dirA, 'workspace')!, subject: hexOf(phoneKey), person: boPerson.id, personKey: hexOf(boPerson), name: 'Bo', proof: sign(vouch, identityKeyOf(boPerson), 'identity'), keyProof: sign(vouch, phoneKey, 'device'), box }, phoneDevice),
    ]);
    b.host.peers!.node.links.get(a.host.peers!.node.myKey)!.send({ type: 'present', keys: [phone] });
    // Bo's own view: his computers, each with how it is connected.
    await ada.getByTestId('person:Bo').click();
    await expect(ada.getByTestId('member-title')).toHaveText('Bo');
    await expect(ada.getByTestId('device:laptop')).toContainText('online');
    // And whether it has what was written on Ada's (0551): connected, its branch said, it has.
    await expect(ada.getByTestId('synced:laptop')).toHaveText('synced', { timeout: 15_000 });
    await expect(ada.getByTestId('state:phone')).toHaveText(/^online, through .*laptop$/, { timeout: 10_000 });
    // Ada, the owner, may change Bo's role: a menu, at his role now.
    await expect(ada.getByTestId('member-role')).toHaveValue('member', { timeout: 15_000 });

    // On Bo's device: a member, he may not invite or remove anyone, nor say Ada's computers are lost.
    await openSettings(bo);
    await bo.getByTestId('settings-tab-workspace').click();
    await expect(bo.getByTestId('invite-button')).toHaveCount(0);
    await bo.getByTestId('person:Ada').click();
    await expect(bo.getByTestId('member-remove')).toHaveCount(0);
    await expect(bo.getByTestId('member-devices').getByRole('button')).toHaveCount(0);
    await bo.getByTestId('member-back').click();

    // Ada makes him an admin, then the owner, giving up the role (she stays an admin: 0070), from his role's menu.
    await ada.getByTestId('member-role').selectOption('admin');
    await expect(ada.getByTestId('member-role')).toHaveValue('admin');
    // Handing over the role asks first; said no to, nothing changes.
    await ada.getByTestId('member-role').selectOption('owner');
    await expect(ada.getByTestId('ask')).toContainText('You stay an admin');
    await ada.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
    await expect(ada.getByTestId('member-role')).toHaveValue('admin');
    await ada.getByTestId('member-role').selectOption('owner');
    await ada.getByTestId('ask').getByRole('button', { name: 'Transfer ownership' }).click();
    // Bo's role is no one's to change now but his: said, not offered; and no one removes the owner.
    await expect(ada.getByTestId('member-role')).toHaveText('owner');
    await expect(ada.getByTestId('member-remove')).toHaveCount(0);
    await ada.getByTestId('member-back').click();
    await expect(ada.getByTestId('role:Ada')).toHaveText('admin');
    await ada.keyboard.press('Escape');

    // Bo, the owner now: renames this computer, from his own view.
    await expect(bo.getByTestId('role:Bo')).toHaveText('owner', { timeout: 15_000 });
    await expect(bo.getByTestId('invite-button')).toBeVisible();
    // From here his list is told Ada's computer was last seen over three months ago (1109): read so as the rename is done.
    await bo.route('**/api/peers', async (route) => {
      const answer = await route.fetch();
      const info = await answer.json() as { devices?: object[] };
      await route.fulfill({ response: answer, json: { ...info, devices: info.devices?.map((d) => ({ ...d, online: false, through: [], lastSeen: Date.now() - 100 * 24 * 3600_000 })) } });
    });
    await bo.getByTestId('person:Bo').click();
    await bo.getByTestId('rename-device').click();
    await bo.getByTestId('ask').locator('input').fill('Bo’s laptop');
    await bo.getByTestId('ask').getByRole('button', { name: 'Rename' }).click();
    await expect(bo.getByTestId('device-self')).toContainText('Bo’s laptop');
    await bo.getByTestId('member-back').click();
    // Then takes Ada out (an admin: the owner's to say), from her view. Her computer is not his to remove (1041: a
    // device is removed by its own person, everywhere); she keeps her copy.
    await bo.getByTestId('person:Ada').click();
    const adas = bo.getByTestId('member-devices').locator('li[data-testid^="device:"]');
    // Folded under one line, until that is pressed.
    await expect(bo.getByTestId('unused-devices')).toHaveText('Not used for months (1)');
    await expect(adas).toHaveCount(0);
    await bo.getByTestId('unused-devices').click();
    await expect(adas).toHaveCount(1);
    await bo.unroute('**/api/peers');
    await expect(adas.getByRole('button')).toHaveCount(0);
    await bo.getByTestId('member-remove').click();
    await expect(bo.getByTestId('ask')).toContainText('keep their copy');
    await bo.getByTestId('ask').getByRole('button', { name: 'Remove' }).click();
    await expect(bo.getByTestId('person:Ada')).toHaveCount(0, { timeout: 20_000 });
    // Ada's device learns it, and stops syncing; her files stay as they were.
    await expect.poll(async () => (await a.host.peers!.status()).removed, { timeout: 20_000 }).toBe(true);
    // Her Devices section says so, and offers nothing the others would refuse.
    await openSettings(ada);
    await ada.getByTestId('settings-tab-workspace').click();
    await expect(ada.getByTestId('device-removed')).toContainText('removed from the workspace', { timeout: 10_000 });
    await expect(ada.getByTestId('invite-button')).toHaveCount(0);
    // Out, she may claim ownership from her copy (0138, 0740, 0753), contesting Bo's, its owner now: its
    // dialog's steps, then a workspace of her own, hers.
    await ada.getByTestId('found-alone').click();
    await claimOwnership(ada, 'contest');
    await expect(ada.getByTestId('device-removed')).toHaveCount(0, { timeout: 20_000 });
    await expect(ada.getByTestId('role:Ada')).toHaveText('owner', { timeout: 10_000 });
    await expect(ada.getByTestId('invite-button')).toBeVisible();
    await ada.keyboard.press('Escape');
    expect(readFileSync(join(dirA, 'notes.md'), 'utf8')).toContain('Ada was here. So was Bo.');
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});

test('a member leaves the workspace from its settings: taken out, everyone told; the owner hands the role on first (0111)', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-leave-a-'));
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-leave-keys-'));
  const adaPerson = await createPerson('Ada', join(keys, 'ada', 'person.json'));
  const boPerson = await createPerson('Bo', join(keys, 'bo', 'person.json'));
  const asAda = { ...peers, person: adaPerson, signing: await keptKey(join(keys, 'ada', 'signing.json')) };
  const asBo = { ...peers, person: boPerson, signing: await keptKey(join(keys, 'bo', 'signing.json')) };
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-leave-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: boPerson, signing: asBo.signing });
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await openSettings(page);
      await page.getByTestId('settings-tab-workspace').click();
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    await expect(ada.getByTestId('person:Bo')).toBeVisible({ timeout: 20_000 });
    // The owner may not leave: asked to, she is told to hand the role on first, and stays (0484).
    await ada.getByTestId('menu-leave-workspace').click();
    await expect(ada.getByTestId('ask')).toContainText('Transfer ownership to someone else first');
    await expect(ada.getByTestId('ask').getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await ada.getByTestId('ask').getByRole('button', { name: 'OK' }).click();
    await expect(ada.getByTestId('ask')).toHaveCount(0);
    await expect(ada.getByTestId('menu-leave-workspace')).toBeVisible();
    // Bo leaves: asked first, then taken out; his device says so, and Ada's list no longer has him.
    await bo.getByTestId('menu-leave-workspace').click();
    await expect(bo.getByTestId('ask')).toContainText('Everyone in it is told');
    await bo.getByTestId('ask').getByRole('button', { name: 'Leave' }).click();
    await expect(bo.getByTestId('device-removed')).toBeVisible({ timeout: 20_000 });
    await expect(bo.getByTestId('menu-leave-workspace')).toHaveCount(0);
    await expect(ada.getByTestId('person:Bo')).toHaveCount(0, { timeout: 20_000 });
    await ada.getByTestId('removals-details').locator('summary').click();
    await expect(ada.getByTestId('removals')).toContainText('Bo removed by Bo');
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});
