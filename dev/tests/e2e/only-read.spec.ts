// People who only read (0508): an invite link says Only read; whoever joins by
// it reads everything, told above each document which admin to ask, and sees a
// set's board but moves nothing in it (1116); the admin sees them unticked under Settings › Workspace › Permissions' Who can change
// things, and ticking them lets them change it. On a local DHT.
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { keptKey } from '../../../core/host/src/base/keys.js';
import { openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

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

test('someone invited to only read is told so, ticked by an admin to change things', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-read-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  mkdirSync(join(dirA, 'drafts'));
  writeFileSync(join(dirA, 'drafts', 'shore.md'), 'Low water.\n');
  mkdirSync(join(dirA, 'tasks'));
  writeFileSync(join(dirA, 'tasks', 'tide.md'), '---\ntitle: Read the tide\nstatus: Doing\n---\n');
  writeFileSync(join(dirA, 'tasks', '.kuraa-set.yml'), 'properties:\n  - key: status\n    name: Status\n    type: select\n    options: [Doing, Done]\nviews:\n  - type: board\n    group: status\n    shown: true\n  - type: list\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-read-keys-'));
  const asAda = { ...peers, person: await createPerson('Ada', join(keys, 'ada', 'person.json')), signing: await keptKey(join(keys, 'ada', 'signing.json')) };
  const boPerson = await createPerson('Bo', join(keys, 'bo', 'person.json'));
  const asBo = { ...peers, person: boPerson, signing: await keptKey(join(keys, 'bo', 'signing.json')) };
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-read-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true, changes: false }), name: 'laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: boPerson, signing: asBo.signing });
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

    // Bo reads only: told so, and whom to ask.
    await expect(bo.getByTestId('read-only')).toContainText('You can read and comment here, but not make changes. Ask Ada to change that.', { timeout: 20_000 });
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'false');
    // Nor offered ＋: nothing he made would be kept. Ada is.
    await expect(bo.getByTestId('new-menu')).toHaveCount(0, { timeout: 20_000 });
    await expect(ada.getByTestId('new-menu')).toBeVisible();
    // Nor, in a folder's menu, New file, New folder or Add files…: what is done to the folder is.
    const folderMenu = async (page: typeof bo) => {
      await page.keyboard.press('Escape');
      await page.locator('.files-tree-dir-row', { hasText: 'drafts' }).click({ button: 'right' });
      await expect(page.getByTestId('context:rename-folder')).toBeVisible();
    };
    await folderMenu(bo);
    await expect(bo.getByTestId('context:new-file')).toHaveCount(0);
    await expect(bo.getByTestId('context:new-folder')).toHaveCount(0);
    await expect(bo.getByTestId('context:add-files')).toHaveCount(0);
    await folderMenu(ada);
    await expect(ada.getByTestId('context:new-file')).toBeVisible();
    await ada.keyboard.press('Escape');

    // A set's board (1116): seen, its cards not moved, nor any added; Ada's are.
    const board = async (page: typeof bo) => {
      await page.keyboard.press('Escape');
      await page.getByTestId('folder:tasks').click();
      await expect(page.getByTestId('set-board-column:Doing').getByTestId('set-board-card:tasks/tide.md')).toBeVisible();
    };
    await board(ada);
    await expect(ada.getByTestId('set-board-add:Done')).toBeVisible();
    await board(bo);
    await expect(bo.getByTestId('set-board-add:Done')).toHaveCount(0);
    await expect(bo.getByTestId('set-board-fields:tasks/tide.md')).toHaveCount(0);
    await bo.getByTestId('set-board-card:tasks/tide.md').getByRole('button').press('Alt+Shift+ArrowRight');
    await bo.getByTestId('set-board-card:tasks/tide.md').dragTo(bo.getByTestId('set-board-column:Done'));
    await expect(bo.getByTestId('set-board-column:Done').locator('[data-path]')).toHaveCount(0);
    for (const page of [ada, bo]) await page.getByTestId('file:notes.md').click();

    // Ada: the people chosen, Bo unticked, she ticked and fixed (an admin).
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 15_000 }).toBe(2);
    await openSettings(ada);
    const changers = ada.getByTestId('changers');
    await expect(changers.getByTestId('changers-chosen')).toHaveAttribute('aria-pressed', 'true');
    await expect(changers.getByTestId('changes:Bo')).not.toBeChecked();
    await expect(changers.getByTestId('changes:Ada')).toBeChecked();
    await expect(changers.getByTestId('changes:Ada')).toBeDisabled();
    // The group behind it is not among the groups, nor the whole workspace's permission among the permissions.
    await expect(ada.getByTestId('groups')).not.toContainText('can-change');
    await expect(ada.getByTestId('rules').getByTestId('permission-list')).toHaveCount(0);

    // Ticked: Bo may change it.
    await changers.getByTestId('changes:Bo').check();
    await expect(changers.getByTestId('changes:Bo')).toBeChecked();
    await expect(bo.getByTestId('read-only')).toHaveCount(0, { timeout: 20_000 });
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');
    await expect(bo.getByTestId('new-menu')).toBeVisible({ timeout: 20_000 });
    await folderMenu(bo);
    await expect(bo.getByTestId('context:new-file')).toBeVisible();
    await bo.keyboard.press('Escape');

    // An invite link says what whoever joins by it can do; an admin's only with Read and change.
    await ada.keyboard.press('Escape');
    await openSettings(ada);
    await ada.getByTestId('invite-button').first().click();
    const invite = ada.getByTestId('invite');
    await expect(invite.getByTestId('invite-can-change')).toHaveAttribute('aria-pressed', 'true');
    await expect(invite.getByTestId('invite-admin')).toBeVisible();
    await invite.getByTestId('invite-only-read').click();
    await expect(invite.getByTestId('invite-admin')).toHaveCount(0);
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});
