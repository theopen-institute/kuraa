// A site connected in Settings › Connections (0873, 1086): a line until Connect… is pressed; given a new workspace of its
// own from there, linked whole and opened; the link in that workspace's own settings, among them; and unlinked, its
// documents deleted with it only where ticked, the person's own beside them kept.
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_KINDS } from '../../../components/sites/src/contract.js';
import { contribute, defineHost } from '../../../contracts/host-kit/src/index.js';
import { SettingsStore, startHub } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openSettings } from './settings.js';

const KEY = 'good-key-1234';
const POST = { id: 'p1', collection: 'posts', version: 'v1', place: ['2024'], name: 'first-light' };
const DRAFT = { id: 'd1', collection: 'posts', version: 'v1', place: ['Drafts'], name: 'half-written', draft: true };

/** A kind of site of the test's own, with one post: as Ghost's component gives Sites its own (0427 §4). */
const testSite = defineHost({
  id: 'test-site',
  credentials: [{
    name: 'key',
    label: 'Key',
    user: { label: 'Its address', address: true },
    async check({ secret }) {
      if (secret !== KEY) throw new Error('The site did not accept this key.');
      return { credential: secret, account: { name: 'The Daily' } };
    },
  }],
  person: (ctx) => {
    const account = async () => {
      const c = await ctx.credential('key');
      return c?.account?.address ? { name: c.account.name, address: c.account.address } : null;
    };
    return {
      contributes: [contribute(SITE_KINDS, {
        id: 'daily',
        label: 'Daily',
        collections: [{ id: 'posts', folder: 'Posts', one: 'post' }],
        siteFolder: 'Site',
        account,
        onAccount: (fn) => ctx.onCredentialsChange(fn),
        open: async () => ((await account()) ? {
          list: async () => [POST, DRAFT],
          read: async (ids) => [{ ...POST, title: 'First light' }, { ...DRAFT, title: 'Half written' }].filter((d) => ids.includes(d.id)).map((d) => ({ ...d, fields: {}, html: '<p>The sun rose.</p>', record: { id: d.id }, image: null, url: null })),
          files: async () => ({ files: [{ name: 'settings.json', text: '{"title":"The Daily"}\n' }], unread: [] }),
          asset: async () => null,
        } : null),
      })],
    };
  },
});
const TEST_SITE = { id: 'test-site', label: 'Daily site', scope: 'person', onByDefault: true, settingsTopic: 'connections', host: './host.js', brings: { features: ['test-site'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.2', 'sites.kinds': '1.0' } };

test('a site connected, given a workspace of its own, and unlinked with its documents (1086)', async ({ page }) => {
  test.setTimeout(90_000);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-sites-'));
  const app = join(base, 'app');
  mkdirSync(app, { recursive: true });
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: [...standardFeatures, testSite], manifests: [...standardManifests, TEST_SITE], timings: { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 } },
  });
  try {
    await hub.hub.create('Notes');
    writeFileSync(join(base, 'workspaces', 'notes', 'mine.md'), '# Mine\n');
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');

    // Nothing connected: nothing of sites in the workspace's settings; in Connections, a line, its fields once asked for.
    await openSettings(page);
    await expect(page.getByTestId('workspace-cards').getByTestId('topic-card-sync-git')).toBeVisible();
    await expect(page.getByTestId('workspace-cards').getByTestId('topic-card-sites')).toBeHidden();
    await page.getByTestId('settings-tab-connections').click();
    const card = page.getByTestId('settings-topic-connections').getByTestId('topic-card-sites');
    const line = card.getByTestId('credential:features.test-site/key');
    await expect(line.getByTestId('credential-state')).toHaveText('Not connected');
    await expect(line.getByTestId('credential-secret')).toHaveCount(0);
    await line.getByTestId('credential-open').click();
    await expect(line.getByTestId('credential-user')).toBeFocused();
    await line.getByTestId('credential-user').fill('https://daily.example.org');
    await line.getByTestId('credential-secret').fill(KEY);
    await line.getByTestId('credential-keep').click();
    await expect(line.getByTestId('credential-state')).toHaveText('The Daily');

    // The workspace has files, so the site may have a folder of it, or a workspace of its own, made and linked in one go.
    await card.getByTestId('sites-own-workspace:daily').click();
    const add = page.getByTestId('add-workspace');
    await expect(add.getByTestId('add-workspace-name')).toHaveValue('The Daily');
    await expect(add.getByTestId('add-workspace-join')).toHaveCount(0);
    await add.getByTestId('add-workspace-submit').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('The Daily');
    await expect(page.getByTestId('settings-window')).toHaveCount(0);
    const dir = join(base, 'workspaces', 'the-daily');
    await expect.poll(() => existsSync(join(dir, 'Posts/2024/first-light.md')), { timeout: 45_000 }).toBe(true);
    expect(readFileSync(join(dir, 'Posts/2024/first-light.md'), 'utf8')).toContain('The sun rose.');
    expect(existsSync(join(base, 'workspaces', 'notes', 'Posts'))).toBe(false);

    // Its link is among that workspace's own settings. Unlinked with its documents, what the person wrote there stays.
    writeFileSync(join(dir, 'plan.md'), '# Plan\n');
    await expect(page.getByTestId('file:plan.md')).toBeVisible();
    await openSettings(page);
    const linked = page.getByTestId('workspace-cards').getByTestId('topic-card-sites');
    await expect(linked.getByTestId('sites-link:')).toContainText('The whole workspace');
    // Its drafts only once asked for (1108).
    const draft = join(dir, 'Posts/Drafts/half-written.md');
    await expect(linked.getByTestId('sites-drafts')).not.toBeChecked();
    expect(existsSync(draft)).toBe(false);
    await linked.getByTestId('sites-drafts').click();
    await expect(linked.getByTestId('sites-drafts')).toBeChecked();
    await linked.getByTestId('sites-keep').click();
    await expect.poll(() => existsSync(draft), { timeout: 30_000 }).toBe(true);
    await linked.getByTestId('sites-unlink').click();
    await expect(linked.getByTestId('sites-unlink-delete')).not.toBeChecked();
    await linked.getByTestId('sites-unlink-delete').check();
    await expect(linked.getByTestId('sites-unlink-confirmed')).toHaveText('Unlink and delete');
    await linked.getByTestId('sites-unlink-confirmed').click();
    await expect(linked.getByTestId('sites-link:')).toHaveCount(0);
    // With a file in it now, only a folder of it may be linked.
    await expect(linked.getByTestId('sites-folder')).toHaveValue('The Daily');
    await expect(linked.getByTestId('sites-whole')).toHaveCount(0);
    expect(existsSync(join(dir, 'Posts/2024/first-light.md'))).toBe(false);
    expect(existsSync(join(dir, 'Site/settings.json'))).toBe(false);
    expect(existsSync(join(dir, 'plan.md'))).toBe(true);

    // From the card, its component's page, which has the same settings (1027).
    await linked.getByTestId('topic-from-sites').click();
    await expect(page.getByTestId('component-page:sites').getByTestId('feature-here-sites').getByTestId('sites-link-form')).toBeVisible();
    // And from Connections, the way to what is each workspace's.
    await page.getByTestId('settings-tab-connections').click();
    await page.getByTestId('topic-workspace').click();
    await expect(page.getByTestId('settings-tab-workspace')).toHaveAttribute('aria-current', 'page');
  } finally {
    await hub.close();
  }
});
