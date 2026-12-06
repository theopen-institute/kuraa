// The parts of the app around the editor: the first run's welcome, settings from
// the menu, saving a named version, and reading a past version as rendered or source.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { E2E, KEYS, NOTES } from './env.js';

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

test('the first run welcomes you and asks your name; the menu changes it', async ({ page }) => {
  const path = await createNotes();
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Welcome to Kuraa' })).toBeVisible();
  await expect(page.getByText('What should we call you?')).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeFocused();
  // No link brought the host's address and access code, so they are asked for too.
  await expect(page.getByLabel('Host address')).toHaveValue(E2E.url);
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  // A page not running its host names no device (0332).
  await expect(page.getByLabel('This device')).toHaveCount(0);
  await page.getByLabel('Your name').fill('First Run');
  await page.getByLabel('Access code').fill(E2E.token);
  await page.getByRole('button', { name: 'Start writing' }).click();
  await expect(page.getByTestId('workspace-name')).toHaveText('kuraa-e2e-workspace');

  await openFile(page, path);
  await expect(page.getByTestId('peers')).toHaveText('First Run (you)');

  // A new name, from Settings (⌘,: at the open document, decision 0065), reaches the others at once (and is kept).
  await page.keyboard.press('ControlOrMeta+,');
  await expect(page.getByTestId('settings-tab-document')).toHaveAttribute('aria-current', 'page');
  const settings = page.getByTestId('settings-window');
  // The host and its access code are This device's (0433).
  await page.getByTestId('settings-tab-device').click();
  await expect(settings.getByTestId('settings-connection').getByLabel('Host address')).toHaveValue(E2E.url);
  await expect(settings.getByTestId('settings-connection').getByLabel('Access code')).toHaveValue(E2E.token);
  await page.getByTestId('settings-tab-you').click();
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
  await page.getByTestId('settings-tab-device').click();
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
  const device = welcome.getByLabel('This device');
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
  const imported: unknown[] = [];
  const named: unknown[] = [];
  const yours = { name: 'Ada Lovelace', email: 'ada@example.org', color: '#30a46c' };
  await page.route('**/api/person', async (route) => {
    if (route.request().method() === 'POST') {
      created.push(route.request().postDataJSON());
      return route.fulfill({ status: 500, json: { error: 'no identity is made here' } });
    }
    await route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys: [{ key: 'f'.repeat(64), thisComputer: true }] } } });
  });
  await page.route('**/api/person/import', async (route) => {
    const { line } = route.request().postDataJSON() as { line: string };
    imported.push(line);
    if (line !== 'maple guitar sunset') return route.fulfill({ status: 400, json: { error: 'No offer answered those words.' } });
    identity = { name: 'Ada Lovelace', id: 'a'.repeat(64), key: 'b'.repeat(64), recovery: 'saved' };
    await route.fulfill({ json: { person: { signing: 'f'.repeat(64), identity, keys: [] } } });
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
  await page.route('**/hub/api/yours', async (route) => {
    if (!identity) return route.fulfill({ status: 404, json: { error: 'no settings of yours here' } });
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
  await welcome.getByTestId('welcome-other-device').click();
  // In place of the questions: the words, and a way back to them.
  await expect(welcome.getByLabel('Your name')).toHaveCount(0);
  await expect(welcome.getByText('Sign in from your other device')).toBeVisible();
  const line = welcome.getByTestId('welcome-line');
  await expect(line).toBeFocused();
  await welcome.getByTestId('welcome-new').click();
  await expect(welcome.getByLabel('Your name')).toBeVisible();
  await welcome.getByTestId('welcome-other-device').click();

  // Words not answered: said, and tried again.
  await line.fill('maple guitar sunrise');
  await line.press('Enter');
  await expect(welcome.getByTestId('welcome-sign-in-error')).toHaveText('No offer answered those words.');
  await line.fill('maple guitar sunset');
  await welcome.getByTestId('welcome-sign-in-button').click();

  // Signed in: the identity's name, and this device's name suggested from it.
  await expect(welcome.getByTestId('welcome-signed-in')).toHaveText('Signed in as Ada Lovelace');
  const mac = /Macintosh|Mac OS X/.test(await page.evaluate(() => navigator.userAgent));
  await expect(welcome.getByLabel('This device')).toHaveValue(mac ? 'Ada’s Mac' : /^Ada’s (PC|computer)$/);
  // Your workspaces offered, none ticked: each copied only if asked for.
  const offered = welcome.getByTestId('welcome-yours');
  await expect(offered).toContainText('Grant on Ada’s MacBook');
  await expect(offered).toContainText('Novel on Ada’s MacBook and Ada’s iPhone');
  await expect(welcome.getByTestId('welcome-yours:grant')).not.toBeChecked();
  await welcome.getByTestId('welcome-yours:novel').check();
  await welcome.getByTestId('welcome-start').click();
  await expect(welcome).toHaveCount(0);
  await expect.poll(() => copied).toEqual(['novel']);
  await expect(page.getByTestId('notice')).toContainText('“Novel” is on this computer now, and syncs here.');

  // Your name, email and colour are the ones your settings brought; no identity was made here to be replaced.
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('kuraa:settings') ?? '{}') as { name?: string; email?: string; color?: string });
  expect(kept).toMatchObject(yours);
  expect(created).toEqual([]);
  expect(imported).toEqual(['maple guitar sunrise', 'maple guitar sunset']);
  await expect.poll(() => named).toEqual([{ name: mac ? 'Ada’s Mac' : expect.stringMatching(/^Ada’s (PC|computer)$/) }]);
});

test('the desktop menu’s Open Folder waits while a dialog is open: no other workspace beneath it', async ({ page }) => {
  // The desktop app's bridge (window.kuraa), as its preload gives it: its menu's Open Folder told to the page here.
  await page.addInitScript(({ url, token }) => {
    const w = window as unknown as { kuraa: unknown; openFolderMenu?: () => void };
    w.kuraa = {
      config: () => ({ hostUrl: url, token, name: 'Desk', email: '', managesHost: false }),
      openFolder: async () => undefined,
      join: async () => null,
      leave: async () => undefined,
      home: async () => undefined,
      onOpenFolder: (show: () => void) => {
        w.openFolderMenu = show;
      },
    };
  }, { url: E2E.url, token: E2E.token });
  await page.goto('/');
  await expect(page.getByTestId('workspace-name')).toBeVisible();
  const openFolderMenu = () => page.evaluate(() => (window as unknown as { openFolderMenu: () => void }).openFolderMenu());
  const opening = page.getByTestId('notice').or(page.getByTestId('folder-picker'));
  await page.keyboard.press('ControlOrMeta+,');
  const settings = page.getByTestId('settings-window');
  await expect(settings).toBeVisible();
  await openFolderMenu();
  await page.waitForTimeout(500);
  await expect(opening).toHaveCount(0);
  await expect(settings).toBeVisible();
  // Settings closed: the menu's Open Folder is taken (a folder to choose, or, on a host of one workspace, said not to be).
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await openFolderMenu();
  await expect(opening).toBeVisible();
});

test('a named version is committed; a past version reads as rendered or source', async ({ page }) => {
  const path = await createNotes();
  await page.goto(`/?token=${E2E.token}&name=Versions&email=v%40example.org`);
  await openFile(page, path);
  await page.getByTestId('editor').locator('p', { hasText: 'Light rain' }).click();
  await page.keyboard.press(MAC ? 'Meta+ArrowRight' : 'End');
  await page.waitForTimeout(100);
  await page.keyboard.type(' Clearer by noon.');

  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('document-menu').getByRole('menuitem', { name: 'Save version…' }).click();
  await page.getByTestId('ask').locator('input').fill('Checkpoint');
  await page.getByTestId('ask').getByRole('button', { name: 'Save version' }).click();
  await expect(page.getByTestId('notice')).toContainText('Saved version “Checkpoint”.');
  expect(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: E2E.dir, encoding: 'utf8' }).trim()).toBe('Checkpoint');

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
