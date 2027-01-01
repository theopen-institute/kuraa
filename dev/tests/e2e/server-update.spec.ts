// A newer release of a server of yours (0951), said on its row and in its view; its owner updates it from there, and
// restarts it at any time. The hub's servers answered here: the server's own side is core/server's test.
import { expect, test, type Route } from '@playwright/test';
import { E2E } from './env.js';
import { openYourSettings } from './sidebar.js';

const KEY = 'c'.repeat(64);
const ME = { id: 'a'.repeat(64), name: 'Ada Lovelace' };

test('a newer server release said on its row and in its view; updated by its owner, it runs it once back (0951)', async ({ page }) => {
  let updated = false;
  let release: () => void = () => undefined;
  const asked = new Promise<void>((r) => (release = r));
  const settings = {
    name: 'Shelf', accounts: false, accountDomains: [], accountsByInvitation: false, accountsKeepWorkspaces: false, accountsEmailPasskeys: false,
    accountsRecovery: false, mailFrom: null, smtp: null, deviceBackups: true, deviceCredentials: true, deviceMemory: 1024, keepRemovedDays: 7,
    lookForUpdates: true, autoUpdate: false, reports: false, fixed: [], web: false, released: true, pending: [] as string[], canRestart: true, changes: [],
  };
  const about = () => updated
    ? { release: '0.36.0', started: 2, service: true, disk: null, workspaces: [], newer: null, placed: null, canUpdate: true }
    : { release: '0.35.0', started: 1, service: true, disk: null, workspaces: [], newer: '0.36.0', placed: null, canUpdate: true };
  await page.route(/\/hub\/api\/servers(\/|$|\?)/, async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^.*\/hub\/api\/servers/, '');
    const method = route.request().method();
    if (path === '' && method === 'GET') return route.fulfill({ json: { servers: [{ key: KEY, name: 'Shelf', newWorkspaces: false, role: 'owner' }] } });
    if (path === `/${KEY}/status`) return route.fulfill({ json: { reached: true, role: 'owner', release: about().release, ...(updated ? {} : { newer: '0.36.0' }) } });
    if (path === `/${KEY}/people`) return route.fulfill({ json: { owner: ME, admins: [], you: 'owner', me: ME.id } });
    if (path === `/${KEY}/workspaces`) return route.fulfill({ json: { workspaces: [] } });
    if (path === `/${KEY}/settings` && method !== 'GET') {
      Object.assign(settings, (route.request().postDataJSON() as { change: object }).change, { pending: ['lookForUpdates'] });
      return route.fulfill({ json: { settings } });
    }
    if (path === `/${KEY}/settings`) return route.fulfill({ json: { settings } });
    if (path === `/${KEY}/about`) return route.fulfill({ json: { about: about() } });
    if (path === `/${KEY}/update` && method === 'POST') {
      // Held until the spec has seen it said as downloading.
      await asked;
      updated = true;
      return route.fulfill({ json: { version: '0.36.0', restarting: true } });
    }
    return route.fulfill({ status: 404, json: { error: 'not here' } });
  });

  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await openYourSettings(page);
  // On its row: a newer release is out.
  await expect(page.getByTestId(`your-server-newer:${KEY}`)).toHaveText('update available');
  await page.getByTestId(`your-server:${KEY}`).click();

  // In its view, under How it stands: said, with Update… and Restart… for its owner.
  await expect(page.getByTestId('your-server-newer')).toHaveText('Kuraa 0.36.0 is available.');
  await expect(page.getByTestId('your-server-restart-now')).toBeVisible();
  await page.getByTestId('your-server-update').click();
  const ask = page.getByTestId('ask');
  await expect(ask).toContainText('Update Shelf to Kuraa 0.36.0? It restarts');
  await ask.getByRole('button', { name: 'Update' }).click();

  // Downloading, said in the banner at the top; then restarting, until it says it started since, running 0.36.0.
  await expect(page.getByTestId('your-server-updating')).toHaveText('Downloading Kuraa 0.36.0…');
  release();
  await expect(page.getByTestId('your-server-settings-said')).toHaveText('Shelf runs Kuraa 0.36.0.', { timeout: 15_000 });
  await expect(page.getByTestId('your-server-newer')).toHaveCount(0);
  await expect(page.getByTestId('your-server-update')).toHaveCount(0);
  await expect(page.getByTestId(`your-server-release:${KEY}`)).toHaveText('0.36.0');
  await expect(page.getByTestId('your-server-restart-banner')).toHaveCount(0);

  // It no longer looks on its own (1147): nor can it update itself then, and its owner may have it look now.
  await expect(page.getByTestId('your-server-setting-update')).toBeVisible();
  await page.getByTestId('your-server-setting-look').uncheck();
  await expect(page.getByTestId('your-server-restart-banner')).toContainText('looking for updates');
  await expect(page.getByTestId('your-server-setting-update')).toHaveCount(0);
  await page.getByTestId('your-server-update').click();
  await expect(ask).toContainText('Update Shelf to the latest Kuraa?');
});
