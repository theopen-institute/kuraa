// The parts of the app around the editor: the first run's welcome, settings from
// the menu, saving a named version, and reading a past version as rendered or source.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { E2E, KEYS, NOTES } from './env.js';
import { openYourSettings } from './sidebar.js';

const MAC = process.platform === 'darwin';

async function createNotes(): Promise<string> {
  const path = `runs/app-${Date.now().toString(36)}.md`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: NOTES }),
  });
  expect(res.status).toBe(201);
  return path;
}

async function openFile(page: Page, path: string): Promise<void> {
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('status')).toContainText('Connected');
}

// An error as the page is set up is only logged by a built page, which goes on without what failed; in `pnpm dev` it
// leaves the page blank (1103's, read before what it needed was there).
test('the page starts with no error of its own', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Not the browser's word for an answer that is not a 200, which the page takes as it comes.
  // Nor Firefox's for zod asking whether it may use eval, which the page's policy refuses it, and it does without.
  const passed = (text: string) => text.startsWith('Failed to load resource') || text.includes('blocked a JavaScript eval');
  page.on('console', (m) => m.type() === 'error' && !passed(m.text()) && errors.push(m.text()));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('workspace-name')).toHaveText('kuraa-e2e-workspace');
  expect(errors).toEqual([]);
});

test('the first run welcomes you and asks your name; the menu changes it', async ({ page }) => {
  const path = await createNotes();
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Welcome to Kuraa' })).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeFocused();
  // No link brought the host's address and access code, so they are asked for too.
  await expect(page.getByLabel('Host address')).toHaveValue(E2E.url);
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  // A page not running its host names no device (0332).
  await expect(page.getByLabel('This device’s name')).toHaveCount(0);
  await page.getByLabel('Your name').fill('First Run');
  await page.getByLabel('Access code').fill(E2E.token);
  await page.getByRole('button', { name: 'Start writing' }).click();
  await expect(page.getByTestId('workspace-name')).toHaveText('kuraa-e2e-workspace');

  await openFile(page, path);
  await expect(page.getByTestId('peers')).toHaveText('First Run (you)');

  // A new name, from Settings (⌘,: at You, with a document open too, decision 0483), reaches the others at once (and is kept).
  await page.keyboard.press('ControlOrMeta+,');
  await expect(page.getByTestId('settings-tab-you')).toHaveAttribute('aria-current', 'page');
  const settings = page.getByTestId('settings-window');
  // The host and its access code are there too, with a button of their own.
  await expect(settings.getByTestId('settings-connection').getByLabel('Host address')).toHaveValue(E2E.url);
  await expect(settings.getByTestId('settings-connection').getByLabel('Access code')).toHaveValue(E2E.token);
  await expect(settings.getByTestId('settings-you').getByLabel('Your name')).toHaveValue('First Run');
  // Saved as it is changed: there is no save button, and the window stays open.
  await expect(settings.getByRole('button', { name: 'Save settings' })).toHaveCount(0);
  // Your name asks first (0292): left, it waits for Change name; Cancel puts it back.
  await settings.getByLabel('Your name').fill('Renamed');
  await settings.getByLabel('Your name').press('Tab');
  await expect(settings.getByTestId('name-confirm')).toBeVisible();
  await expect(page.getByTestId('peers')).toHaveText('First Run (you)');
  await settings.getByTestId('cancel-name').click();
  await expect(settings.getByLabel('Your name')).toHaveValue('First Run');
  await expect(settings.getByTestId('name-confirm')).toHaveCount(0);
  await settings.getByLabel('Your name').fill('Renamed');
  await settings.getByTestId('confirm-name').click();
  await expect(page.getByTestId('peers')).toHaveText('Renamed (you)');
  await expect(settings.getByTestId('name-confirm')).toHaveCount(0);
  await expect(settings).toBeVisible();
  // A name emptied goes back to the one saved.
  await settings.getByLabel('Your name').fill('');
  await settings.getByLabel('Your name').press('Tab');
  await expect(settings.getByLabel('Your name')).toHaveValue('Renamed');
  // Enter is Change name.
  await settings.getByLabel('Your name').fill('Renamed Again');
  await settings.getByLabel('Your name').press('Enter');
  await expect(page.getByTestId('peers')).toHaveText('Renamed Again (you)');
  // Still being typed, not confirmed, when the window closes: let go.
  await settings.getByLabel('Your name').fill('Not Confirmed');
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await page.reload();
  await openFile(page, path);
  await expect(page.getByTestId('peers')).toHaveText('Renamed Again (you)');

  // The access code changed, the name changed beside it while Settings was open: the code is taken as the window
  // closes, and the name stays as changed, not put back to what it was as Settings opened (0205).
  await page.keyboard.press('ControlOrMeta+,');
  await page.getByTestId('settings-tab-you').click();
  await settings.getByLabel('Your name').fill('Named Last');
  await settings.getByLabel('Your name').press('Enter');
  await expect(page.getByTestId('peers')).toHaveText('Named Last (you)');
  await settings.getByTestId('settings-connection').getByLabel('Access code').fill('another-code');
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('kuraa:settings') ?? '{}') as { name?: string; tokens?: Record<string, string> });
  expect(kept.name).toBe('Named Last');
  expect(kept.tokens?.[new URL(E2E.url).origin]).toBe('another-code');
});

test('the first run in the app running its host asks what to call this device too, suggested from your name (0332)', async ({ page }) => {
  await page.addInitScript(({ url, token }) => {
    (window as unknown as { kuraa: unknown }).kuraa = {
      config: () => ({ hostUrl: url, token, name: '', email: '', managesHost: true }),
      openFolder: async () => undefined,
      join: async () => null,
      leave: async () => undefined,
      home: async () => undefined,
    };
  }, { url: E2E.url, token: E2E.token });
  // The name given is the hub's to keep: caught here, so the shared test host keeps its own.
  const given: unknown[] = [];
  await page.route('**/hub/api/device', async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const body = route.request().postDataJSON() as { name: string };
    given.push(body);
    await route.fulfill({ json: { name: body.name, chosen: true } });
  });
  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
  await expect(welcome).toBeVisible();
  // The host is the app's: not asked.
  await expect(welcome.getByLabel('Host address')).toHaveCount(0);
  const device = welcome.getByLabel('This device’s name');
  // The kind from the browser's user agent, as the page tells it (deviceName.ts): Playwright's WebKit says Macintosh on
  // any computer, so not from the one the test runs on.
  const mac = /Macintosh|Mac OS X/.test(await page.evaluate(() => navigator.userAgent));
  await expect(device).toHaveValue(mac ? 'Mac' : /^(PC|computer)$/);
  // The suggestion follows your name as it is typed, until it is changed.
  await welcome.getByLabel('Your name').fill('Ada Lovelace');
  await expect(device).toHaveValue(mac ? 'Ada’s Mac' : /^Ada’s (PC|computer)$/);
  await device.fill('Ada’s laptop');
  await welcome.getByLabel('Your name').fill('Ada L.');
  await expect(device).toHaveValue('Ada’s laptop');
  await welcome.getByRole('button', { name: 'Start writing' }).click();
  await expect(welcome).toHaveCount(0);
  await expect.poll(() => given).toEqual([{ name: 'Ada’s laptop' }]);
});

test('the first run signs you in from another device of yours instead, with no identity made here, and offers your workspaces (0386, 0387)', async ({ page }) => {
  await page.addInitScript(({ url, token }) => {
    (window as unknown as { kuraa: unknown }).kuraa = {
      config: () => ({ hostUrl: url, token, name: '', email: '', managesHost: true }),
      openFolder: async () => undefined,
      join: async () => null,
      leave: async () => undefined,
      home: async () => undefined,
    };
  }, { url: E2E.url, token: E2E.token });
  // You on this computer, and your settings, as a host with no identity yet answers, then one whose identity arrived
  // from another computer: answered here, so the shared test host keeps its own.
  let identity: { name: string; id: string; key: string; recovery: 'saved' } | null = null;
  const created: unknown[] = [];
  const named: unknown[] = [];
  const yours = { name: 'Ada Lovelace', email: 'ada@example.org', color: '#30a46c' };
  await page.route('**/api/person', async (route) => {
    if (route.request().method() === 'POST') {
      created.push(route.request().postDataJSON());
      return route.fulfill({ status: 500, json: { error: 'no identity is made here' } });
    }
    await route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys: [{ key: 'f'.repeat(64), thisComputer: true }] } } });
  });
  // This device's words (0454), typed on the device holding Ada's identity: paired once `typed` says so.
  let typed = false;
  const asked: unknown[] = [];
  await page.route('**/api/pair', async (route) => {
    asked.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { id: 'p'.repeat(22), code: 'maple guitar sunset', expires: Date.now() + 600_000 } });
  });
  await page.route(`**/api/pair/${'p'.repeat(22)}`, async (route) => {
    if (route.request().method() === 'DELETE') return route.fulfill({ json: { ok: true } });
    if (typed) identity = { name: 'Ada Lovelace', id: 'a'.repeat(64), key: 'b'.repeat(64), recovery: 'saved' };
    await route.fulfill({ json: { state: typed ? 'paired' : 'waiting' } });
  });
  // Your settings: kept by the hub only once the identity is here (0205), taken from the other device.
  await page.route('**/hub/api/you', async (route) => {
    if (!identity) return route.fulfill({ status: 404, json: { error: 'no settings of yours here' } });
    await route.fulfill({ json: { settings: yours } });
  });
  await page.route('**/hub/api/device', async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const body = route.request().postDataJSON() as { name: string };
    named.push(body);
    await route.fulfill({ json: { name: body.name, chosen: true } });
  });
  // Your workspaces on your other devices (0376), listed in the same store; one copied here, as asked (0387).
  const copied: string[] = [];
  // The key to the list comes a moment after your name has (1128): none at first, then all of it.
  let askedYours = 0;
  await page.route('**/hub/api/yours', async (route) => {
    if (!identity) return route.fulfill({ status: 404, json: { error: 'no settings of yours here' } });
    if (!askedYours++) return route.fulfill({ json: { workspaces: [] } });
    await route.fulfill({ json: { workspaces: [{ id: 'grant', name: 'Grant', on: ['Ada’s MacBook'] }, { id: 'novel', name: 'Novel', on: ['Ada’s MacBook', 'Ada’s iPhone'] }] } });
  });
  await page.route('**/hub/api/yours/*', async (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!);
    copied.push(id);
    await route.fulfill({ json: { workspace: { id: `here-${id}`, name: id === 'novel' ? 'Novel' : 'Grant', peers: true } } });
  });

  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
  await expect(welcome.getByLabel('Your name')).toBeVisible();
  // The ways in for someone who already uses Kuraa, a part of their own beneath Start writing (0854).
  await welcome.getByTestId('welcome-existing').click();
  await expect(welcome.getByLabel('Your name')).toHaveCount(0);
  await welcome.getByTestId('welcome-other-device').click();
  // In place of the questions: the words, and a way back to them.
  await expect(welcome.getByLabel('Your name')).toHaveCount(0);
  await expect(welcome.getByText('Sign in from another device')).toBeVisible();
  // This device's words shown, asking to be vouched for: not typed here.
  await expect(welcome.getByTestId('pairing-code')).toHaveText('maple guitar sunset');
  expect(asked).toEqual([{ kind: 'device' }]);
  await welcome.getByTestId('welcome-back').click();
  await welcome.getByTestId('welcome-new').click();
  await expect(welcome.getByLabel('Your name')).toBeVisible();
  await welcome.getByTestId('welcome-existing').click();
  await welcome.getByTestId('welcome-other-device').click();

  // No line to paste (0702: the identity's key is never copied).
  await expect(welcome.getByTestId('welcome-paste')).toHaveCount(0);

  // Typed on the device holding Ada's identity: paired, and signed in here.
  typed = true;

  // Signed in: the identity's name, and this device's name suggested from it.
  await expect(welcome.getByTestId('welcome-signed-in')).toHaveText('Signed in as Ada Lovelace');
  const mac = /Macintosh|Mac OS X/.test(await page.evaluate(() => navigator.userAgent));
  await expect(welcome.getByLabel('This device’s name')).toHaveValue(mac ? 'Ada’s Mac' : /^Ada’s (PC|computer)$/);
  // Your workspaces offered, none ticked: each copied only if asked for.
  const offered = welcome.getByTestId('welcome-yours');
  await expect(offered).toContainText('Grant from Ada’s MacBook');
  await expect(offered).toContainText('Novel from Ada’s MacBook or Ada’s iPhone');
  await expect(welcome.getByTestId('welcome-yours:grant')).not.toBeChecked();
  await welcome.getByTestId('welcome-yours:novel').check();
  await welcome.getByTestId('welcome-start').click();
  await expect(welcome).toHaveCount(0);
  await expect.poll(() => copied).toEqual(['novel']);
  await expect(page.getByTestId('notice')).toContainText('“Novel” is on this device now.');

  // Your name, email and colour are the ones your settings brought; no identity was made here to be replaced.
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('kuraa:settings') ?? '{}') as { name?: string; email?: string; color?: string });
  expect(kept).toMatchObject(yours);
  expect(created).toEqual([]);
  await expect.poll(() => named).toEqual([{ name: mac ? 'Ada’s Mac' : expect.stringMatching(/^Ada’s (PC|computer)$/) }]);
});

test('a device lost or stolen is blocked and your identity recovered at once, your other devices kept unless unticked (0435)', async ({ page }) => {
  // You on this computer, as a host answers: your identity here, its recovery key saved elsewhere, and three other
  // devices of yours. Answered here, so the shared test host keeps its own.
  const id = 'a'.repeat(64);
  const IPHONE = '1'.repeat(64), IPAD = '2'.repeat(64), LAPTOP = '3'.repeat(64);
  let identity: { name: string; id: string; key: string; recovery: 'here' | 'saved' } = { name: 'Ada Lovelace', id, key: 'b'.repeat(64), recovery: 'saved' };
  const keys = [
    { key: 'f'.repeat(64), thisComputer: true },
    { key: IPHONE, thisComputer: false, names: ['Ada’s iPhone'], seen: Date.now() - 3 * 86_400_000 },
    { key: IPAD, thisComputer: false, names: ['Ada’s iPad'] },
    // Added before 0.29 (0727): vouched for before statements, said so in its row.
    { key: LAPTOP, thisComputer: false, names: ['Old laptop'], stated: false },
  ];
  const calls: { path: string; body: unknown }[] = [];
  await page.route(/\/api\/person(\/|$|\?)/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/person/, '');
    const body = route.request().method() === 'POST' && route.request().postData() ? route.request().postDataJSON() as { line?: string } : null;
    const person = () => ({ person: { signing: 'f'.repeat(64), identity, keys } });
    if (path === '') return route.fulfill({ json: person() });
    // What the dialog does (its POSTs), not what the page reads besides (your credentials, refreshed with your identity).
    if (route.request().method() === 'POST') calls.push({ path, body });
    if (path === '/recover/preview') return route.fulfill({ json: body?.line === 'kuraa-recovery:ada' ? { id, name: 'Ada Lovelace', keys: keys.map((k) => k.key) } : { id: 'c'.repeat(64), name: 'Someone', keys: [] } });
    if (path === '/revoke') return route.fulfill({ json: {} });
    if (path === '/recover') {
      identity = { ...identity, key: 'd'.repeat(64), recovery: 'here' };
      return route.fulfill({ json: person() });
    }
    if (path === '/recovery/saved') {
      identity = { ...identity, recovery: 'saved' };
      return route.fulfill({ json: person() });
    }
    return route.fallback();
  });

  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await openYourSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId('device:Ada’s iPhone').click();
  await page.getByTestId('remove-device:Ada’s iPhone').click();
  const dialog = page.getByTestId('remove-device-dialog');
  const confirm = dialog.getByTestId('remove-device-confirm');
  await expect(confirm).toHaveText('Remove Ada’s iPhone');

  // Lost or stolen: the recovery key asked for, and without it, said plainly that it blocks alone.
  await dialog.getByTestId('remove-device-elsewhere').check();
  await expect(dialog.getByTestId('remove-device-no-key')).toContainText('Ada’s iPhone is blocked only until whoever has it signs in as you again');
  await expect(confirm).toHaveText('Block Ada’s iPhone only');
  // Another identity's recovery key: refused before anything is done.
  await dialog.getByTestId('remove-device-key').fill('kuraa-recovery:someone');
  await expect(confirm).toHaveText('Block Ada’s iPhone and recover my identity key');
  await confirm.click();
  await expect(dialog.getByTestId('remove-device-error')).toHaveText('That recovery key is someone else’s.');
  expect(calls.map((c) => c.path)).toEqual(['/recover/preview']);

  // Hers: the other devices listed, kept; the old laptop unticked.
  await dialog.getByTestId('remove-device-key').fill('kuraa-recovery:ada');
  await expect(dialog.getByTestId('remove-device-keep:Ada’s iPad').locator('input')).toBeChecked();
  await dialog.getByTestId('remove-device-keep:Old laptop').locator('input').uncheck();
  await confirm.click();

  // Blocked with new secrets, then recovered keeping only the iPad's key, the one left ticked (0708).
  const done = page.getByTestId('remove-device-recovered');
  await expect(done).toContainText('Ada’s iPhone is blocked, and your identity key recovered');
  expect(calls.slice(1)).toEqual([
    { path: '/recover/preview', body: { line: 'kuraa-recovery:ada' } },
    { path: '/revoke', body: { key: IPHONE, elsewhere: true } },
    { path: '/recover', body: { line: 'kuraa-recovery:ada', keep: [IPAD], undo: [] } },
  ]);
  await expect(done.getByTestId('remove-device-others')).toContainText('Ada’s iPad keeps syncing');
  // The new recovery key saved, and removed from this computer.
  await done.getByTestId('remove-device-recovery-saved').click();
  await expect(done.getByTestId('remove-device-recovery-removed')).toBeVisible();
  await done.getByTestId('remove-device-done').click();
  await expect(done).toHaveCount(0);
  await expect(page.getByTestId('person-status')).toHaveText('Ada’s iPhone is blocked, and your identity key recovered.');
});

test('a device removed only where it can be: where another device has your identity key, that one named, no button that fails (1095)', async ({ page }) => {
  const id = 'a'.repeat(64);
  const MAC = '1'.repeat(64), OLD = '2'.repeat(64);
  const keys = [
    { key: 'f'.repeat(64), thisComputer: true },
    { key: MAC, thisComputer: false, names: ['Ada’s MacBook'], seen: Date.now() - 86_400_000 },
    { key: OLD, thisComputer: false, names: ['Old phone'] },
  ];
  await page.route(/\/api\/person(\/|$|\?)/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/person/, '');
    if (path === '') return route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity: { name: 'Ada Lovelace', id, key: 'b'.repeat(64), recovery: 'saved', keyHere: null }, keys } } });
    return route.fallback();
  });
  // Your settings name the device that has the key.
  await page.route('**/hub/api/you', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await route.fulfill({ json: { settings: { name: 'Ada Lovelace', email: 'ada@example.org', identityHolder: MAC } } });
  });

  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await openYourSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId('device:Old phone').click();
  await expect(page.getByTestId('remove-elsewhere')).toHaveText('Remove it from Ada’s MacBook.');
  await expect(page.getByTestId('remove-device:Old phone')).toHaveCount(0);

  // The one that has it: nothing to press until it is said to be lost and the recovery key is given.
  await page.getByTestId('subpanel-back').click();
  await page.getByTestId('device:Ada’s MacBook').click();
  await page.getByTestId('remove-device:Ada’s MacBook').click();
  const dialog = page.getByTestId('remove-device-dialog');
  await expect(dialog.getByTestId('remove-device-not-here')).toContainText('It has your identity key');
  await expect(dialog.getByTestId('remove-device-confirm')).toHaveCount(0);
  await dialog.getByTestId('remove-device-elsewhere').check();
  await expect(dialog.getByTestId('remove-device-confirm')).toHaveCount(0);
  await dialog.getByTestId('remove-device-key').fill('kuraa-recovery:ada');
  await expect(dialog.getByTestId('remove-device-confirm')).toHaveText('Block Ada’s MacBook and recover my identity key');
});

test('a device lost or stolen, its recovery key still on this device: used without asking (0435)', async ({ page }) => {
  const id = 'a'.repeat(64);
  const IPHONE = '1'.repeat(64);
  const identity = { name: 'Ada Lovelace', id, key: 'b'.repeat(64), recovery: 'here' };
  const keys = [{ key: 'f'.repeat(64), thisComputer: true }, { key: IPHONE, thisComputer: false, names: ['Ada’s iPhone'] }];
  const calls: { path: string; body: unknown }[] = [];
  await page.route(/\/api\/person(\/|$|\?)/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/person/, '');
    const body = route.request().method() === 'POST' && route.request().postData() ? route.request().postDataJSON() as unknown : null;
    if (path === '') return route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys } } });
    // What the dialog does (its POSTs), not what it and the page read (the recovery key here, your credentials).
    if (route.request().method() === 'POST') calls.push({ path, body });
    if (path === '/recovery') return route.fulfill({ json: { line: 'kuraa-recovery:here' } });
    if (path === '/recover/preview') return route.fulfill({ json: { id, name: 'Ada Lovelace', keys: keys.map((k) => k.key) } });
    return route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys } } });
  });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await openYourSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId('device:Ada’s iPhone').click();
  await page.getByTestId('remove-device:Ada’s iPhone').click();
  const dialog = page.getByTestId('remove-device-dialog');
  await dialog.getByTestId('remove-device-elsewhere').check();
  await expect(dialog.getByTestId('remove-device-key-here')).toBeVisible();
  await expect(dialog.getByTestId('remove-device-key')).toHaveCount(0);
  await dialog.getByTestId('remove-device-confirm').click();
  await expect(page.getByTestId('remove-device-recovered')).toBeVisible();
  expect(calls).toEqual([
    { path: '/recover/preview', body: { line: 'kuraa-recovery:here' } },
    { path: '/revoke', body: { key: IPHONE, elsewhere: true } },
    { path: '/recover', body: { line: 'kuraa-recovery:here', keep: [], undo: [] } },
  ]);
});

test('a recovery key on this device only waits in the window, said by the hub: its Save it… opens; saved, it goes (0949; 1113 §5)', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-recovery-'));
  const personFile = join(base, 'kuraa', 'person.json');
  await createPerson('Ada Lovelace', personFile);
  const h = await startHub({
    root: join(base, 'workspaces'), personFile, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: standardFeatures, manifests: standardManifests, timings: { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 } },
  });
  try {
    await h.hub.create('Notes');
    await page.goto(`${h.url}/?token=${h.token}&name=Ada%20Lovelace`);
    const sign = page.getByTestId('window-waiting');
    await expect(sign).toHaveText('Save recovery key');
    await sign.click();
    await page.getByTestId('notification-list').getByTestId('notification-act-save').click();
    await expect(page.getByTestId('person-recovery')).toBeVisible();
    await page.getByTestId('recovery-saved').click();
    await expect(page.getByTestId('person-recovery')).toHaveCount(0);
    await page.getByTestId('settings-close').click();
    await expect(sign).toHaveCount(0);
  } finally {
    await h.close();
  }
});

test('a device lost or stolen that never held your identity: removed, with no recovery (0473, W2)', async ({ page }) => {
  const id = 'a'.repeat(64);
  const IPHONE = '1'.repeat(64);
  // Kept on this device alone (0454): the iPhone held only its own key.
  const identity = { name: 'Ada Lovelace', id, key: 'b'.repeat(64), recovery: 'here', keyHere: 'store' };
  const keys = [{ key: 'f'.repeat(64), thisComputer: true }, { key: IPHONE, thisComputer: false, names: ['Ada’s iPhone'] }];
  const calls: { path: string; body: unknown }[] = [];
  await page.route(/\/api\/person(\/|$|\?)/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/person/, '');
    const body = route.request().method() === 'POST' && route.request().postData() ? route.request().postDataJSON() as unknown : null;
    if (path === '') return route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys } } });
    if (route.request().method() === 'POST') calls.push({ path, body });
    if (path === '/recovery') return route.fulfill({ json: { line: 'kuraa-recovery:here' } });
    return route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys } } });
  });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await openYourSettings(page);
  await page.getByTestId('settings-tab-you').click();
  await page.getByTestId('device:Ada’s iPhone').click();
  await page.getByTestId('remove-device:Ada’s iPhone').click();
  const dialog = page.getByTestId('remove-device-dialog');
  await dialog.getByTestId('remove-device-elsewhere').check();
  await expect(dialog.getByTestId('remove-device-key-only')).toContainText('Ada’s iPhone never had your identity key');
  await expect(dialog.getByTestId('remove-device-recover')).toHaveCount(0);
  await expect(dialog.getByTestId('remove-device-confirm')).toHaveText('Remove Ada’s iPhone');
  await dialog.getByTestId('remove-device-confirm').click();
  await expect(dialog).toHaveCount(0);
  expect(calls).toEqual([{ path: '/revoke', body: { key: IPHONE, elsewhere: true } }]);
});

test('a named version is committed; a past version reads as rendered or source', async ({ page }) => {
  const path = await createNotes();
  await page.goto(`/?token=${E2E.token}&name=Versions&email=v%40example.org`);
  await openFile(page, path);
  await page.getByTestId('editor').locator('p', { hasText: 'Light rain' }).click();
  await page.keyboard.press(MAC ? 'Meta+ArrowRight' : 'End');
  await page.waitForTimeout(100);
  await page.keyboard.type(' Clearer by noon.');
  // Named once the autosave has taken the edit, as it had on CI's WebKit when this failed: the version an empty commit
  // (0922), which History shows all the same, by its name, above that save.
  await expect.poll(() => execFileSync('git', ['show', `HEAD:${path}`], { cwd: E2E.dir, encoding: 'utf8' }), { timeout: 15_000 }).toContain('Clearer by noon.');

  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('document-menu').getByRole('menuitem', { name: 'Save version…' }).click();
  await page.getByTestId('ask').locator('input').fill('Checkpoint');
  await page.getByTestId('ask').getByRole('button', { name: 'Save version' }).click();
  await expect(page.getByTestId('notice')).toContainText('Saved version “Checkpoint”.');
  // Read until it is there: the notice can come before git says it (WebKit on CI read the edit's commit before it).
  await expect.poll(() => execFileSync('git', ['log', '-1', '--format=%s'], { cwd: E2E.dir, encoding: 'utf8' }).trim()).toBe('Checkpoint');

  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('document-menu').getByRole('menuitemcheckbox', { name: 'History' }).click();
  const history = page.getByTestId('history').locator('li');
  await expect(history.first()).toContainText('Checkpoint');
  await history.last().click();
  const past = page.getByTestId('past-version');
  await expect(past).toContainText('refractometer');
  await expect(past).not.toContainText('Clearer by noon.');
  await expect(past).not.toContainText('*refractometer*');
  await past.getByRole('button', { name: 'Source' }).click();
  await expect(past).toContainText('*refractometer*');
  await past.getByRole('button', { name: 'Rendered' }).click();
  await expect(past).not.toContainText('*refractometer*');
  await past.getByRole('button', { name: 'Back to live' }).click();
  await expect(past).toHaveCount(0);
  await expect(page.getByTestId('editor')).toContainText('Clearer by noon.');
});

test('Backspace never takes the window back a page where no text is typed, and still deletes where it is', async ({ page }) => {
  const path = await createNotes();
  await page.goto(`/?token=${E2E.token}&name=Keys`);
  await openFile(page, path);
  // What became of each Backspace once the whole page had it: prevented, so the desktop app's WebKit does not go back.
  await page.evaluate(() => {
    const seen: boolean[] = ((window as unknown as { backspaces: boolean[] }).backspaces = []);
    window.addEventListener('keydown', (e) => void (e.key === 'Backspace' && seen.push(e.defaultPrevented)));
  });
  const seen = () => page.evaluate(() => (window as unknown as { backspaces: boolean[] }).backspaces);
  const url = page.url();
  // On a button (nothing to delete, and nothing else takes the key): prevented, ⇧ too.
  await page.getByRole('button', { name: 'New document', exact: true }).focus();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Shift+Backspace');
  await expect.poll(seen).toEqual([true, true]);
  // In a field of a dialog: left to the field, which deletes.
  await page.keyboard.press('ControlOrMeta+,');
  await page.getByTestId('settings-tab-you').click();
  const name = page.getByTestId('settings-window').getByTestId('settings-you').getByLabel('Your name');
  await name.click();
  await name.press(KEYS.lineEnd);
  await name.press('Backspace');
  await expect.poll(seen).toEqual([true, true, false]);
  await expect(name).toHaveValue('Key');
  expect(page.url()).toBe(url);
});
