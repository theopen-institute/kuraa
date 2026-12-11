// Signing in to a server from a browser (0170), in Chromium, whose virtual authenticator (DevTools' WebAuthn) makes
// and uses passkeys as a phone's or laptop's would: someone who only uses a browser joins from an invite link, saves
// their recovery key, works in the app, signs out and in; someone with the Kuraa app approves a browser from it.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { startHost } from '../../packages/host/test/kuraa-host.js';
import { createPerson, readPerson } from '../../packages/host/src/peers/person.js';
import { joinServer, startServer } from '../../packages/server/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';
import { KEYS } from './env.js';
import { openSettings } from './settings.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

const freePort = () => new Promise<number>((done) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address() as { port: number };
    s.close(() => done(port));
  });
});

/** What this browser keeps for the server's page (0173): its local storage's keys, and its databases' names. */
async function kept(page: Page): Promise<{ keys: string[]; databases: string[] }> {
  return page.evaluate(async () => ({
    keys: Object.keys(localStorage),
    databases: (await indexedDB.databases()).map((d) => d.name ?? ''),
  }));
}

/** A browser with a passkey authenticator of its own (a laptop's, unlocking with its owner's touch). */
async function withPasskeys(context: BrowserContext, page: Page): Promise<void> {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  // With PRF (0174, step 2): the secret its passkeys give, which seals their keys.
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } as never });
}

test('someone with only a browser joins from a link, and someone with the app approves a browser from it', async ({ browser }) => {
  test.setTimeout(180_000);
  const testnet = await createTestnet(3);
  const peers = { bootstrap: testnet.bootstrap as never };
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  // Ada's workspace, on her computer: her identity is this computer's (KURAA_PERSON, the tests' own).
  const ada = (await readPerson()) ?? (await createPerson('Ada'));
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-signin-'));
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'plan.md'), '---\ntitle: Survey plan\n---\n\nWalk the transect.\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initial');
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir, staticDir: STATIC, timings: TIMINGS, managePerson: true, invites: {}, peers: { ...peers, person: ada } });
  await a.host.peersForInvites();
  const port = await freePort();
  const server = await startServer({
    data: mkdtempSync(join(tmpdir(), 'kuraa-e2e-server-')), port: 0, peerPort: 0, dhtPort: 0, ...peers,
    web: { domain: 'localhost', behindProxy: true, port, staticDir: STATIC, name: 'Field server', seatTimings: TIMINGS },
  });
  const origin = server.web!.origin;
  try {
    await joinServer(await a.host.peers!.inviteLink({ hours: 1, once: true, role: 'server' }), server.data);

    // Bo, with only a browser: the server's address leads to signing in; he joins from Ada's link.
    const bo = await browser.newContext();
    const page = await bo.newPage();
    await withPasskeys(bo, page);
    await page.goto(origin);
    await expect(page).toHaveURL(`${origin}/auth/`);
    await expect(page.getByRole('heading', { name: 'Sign in to Field server' })).toBeVisible();
    // What an earlier release kept here for no one in particular (0173) is gone once the sign-in page loads.
    await page.evaluate(() => new Promise<void>((done) => {
      localStorage.setItem('kuraa:settings', '{"name":"Someone before"}');
      const r = indexedDB.open('shared|main|plan.md|old-room');
      r.onsuccess = () => {
        r.result.close();
        done();
      };
    }));
    await page.reload();
    await expect.poll(async () => {
      const left = await kept(page);
      return [...left.keys, ...left.databases];
    }).toEqual([]);
    await page.getByTestId('auth-join').click();
    await page.getByTestId('auth-invitation').fill(await a.host.peers!.inviteLink({ hours: 1, once: true }));
    await page.getByTestId('auth-name').fill('Bo');
    await page.getByTestId('auth-join-continue').click();
    // His recovery key, shown once: made in his browser, and shown first (0473 M5), while his keys are in the page alone.
    await expect(page.getByTestId('auth-recovery-key')).toContainText('kuraa-recovery:', { timeout: 60_000 });
    await expect(page.getByTestId('auth-open')).toBeDisabled();
    await page.getByTestId('auth-saved').check();
    await page.getByTestId('auth-open').click();
    // His identity and keys made in his browser (0174, step 2), sealed with his passkey for the server to keep unread.
    await page.getByTestId('auth-lock-keys').click({ timeout: 60_000 });
    // His settings kept on his seat, the same in every browser of his (0384): founded by his browser's key as the page
    // first asks for them, once he confirms with his passkey.
    await expect(page.getByTestId('present-sign-what')).toHaveText('Keep your settings on this server, the same in every browser you sign in from', { timeout: 60_000 });
    await page.getByTestId('present-sign-confirm').click();
    await expect(page.getByTestId('present-sign')).toHaveCount(0, { timeout: 30_000 });
    // The app, as on a computer of his own: the workspace, its plan, edited live (its room, through the server), his
    // change reaching Ada's computer as any computer's does.
    await expect(page.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('file:plan.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Walk the transect.');
    await editor.getByText('Walk the transect.').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' Bo counts birds.');
    await expect.poll(() => readFileSync(join(dir, 'plan.md'), 'utf8'), { timeout: 60_000 }).toContain('Bo counts birds.');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByTestId('settings-signed-in')).toContainText('Signed in to Field server as Bo');
    // No host address or access code to change: the server keeps them.
    await expect(page.getByTestId('settings-connection')).toHaveCount(0);
    // What the app keeps in his browser is his seat's (0173): every key and the plan's room, by its id.
    const seat = JSON.parse((await page.locator('meta[name="kuraa-signed-in"]').getAttribute('content'))!).seat as string;
    expect(seat).toMatch(/^[0-9a-f]{16}$/);
    const his = await kept(page);
    expect(his.keys).toContain(`kuraa@${seat}/kuraa:databases`);
    expect(his.keys.filter((k) => k.startsWith('kuraa') && !k.startsWith(`kuraa@${seat}/`))).toEqual([]);
    expect(his.databases.some((d) => d.startsWith(`kuraa@${seat}/`))).toBe(true);
    // Signing out forgets it all, then in again with his passkey.
    await page.getByTestId('sign-out').click();
    await expect(page).toHaveURL(`${origin}/auth/`);
    await expect.poll(async () => {
      const left = await kept(page);
      return [...left.keys, ...left.databases].filter((k) => k.startsWith('kuraa@'));
    }).toEqual([]);
    await page.getByTestId('auth-passkey').click();
    await expect(page.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    // His settings were kept on his seat, not in the browser that forgot them: there still, and not asked for again.
    expect(await page.evaluate(async () => (await fetch('/hub/api/you')).status)).toBe(200);
    await expect(page.getByTestId('present-sign')).toHaveCount(0);

    // Once the workspace is judged by rules 14 (Ada's computer says so), a change to who reads what, from his seat, is
    // signed by his present key here: he confirms it with his passkey, which opens his keys (0174, step 2).
    await expect.poll(() => page.evaluate(async () => {
      const { workspaces } = (await (await fetch('/hub/api/workspaces')).json()) as { workspaces: { id: string }[] };
      return ((await (await fetch(`/w/${workspaces[0]!.id}/api/rules`)).json()) as { present?: boolean }).present === true;
    }), { timeout: 30_000 }).toBe(true);
    await page.getByTestId('file:plan.md').click();
    await expect(page.getByTestId('editor')).toContainText('Bo counts birds.');
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-document').click();
    await page.getByTestId('document-permissions').click();
    const permissions = page.getByTestId('permissions-dialog');
    await permissions.getByTestId('read-chosen').check();
    await permissions.getByTestId('read-person:Ada').check();
    await permissions.getByTestId('permissions-save').click();
    const confirm = page.getByTestId('present-sign');
    await expect(confirm.getByTestId('present-sign-what')).toHaveText('Change who reads a file or folder');
    await confirm.getByTestId('present-sign-confirm').click();
    await expect(confirm).toBeHidden();
    await expect(permissions).toBeHidden();
    await expect(page.getByTestId('readers-line')).toContainText('Only you and Ada can read this document.');
    // His key opened a moment ago, the next change is signed without asking: no "Confirm with passkey" that would ask
    // for no passkey. Read by everyone (no key's word), then by Ada and him again (his key's), and no dialog.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-document').click();
    await page.getByTestId('document-permissions').click();
    await permissions.getByTestId('read-everyone').check();
    await permissions.getByTestId('permissions-save').click();
    await expect(permissions).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('readers-line')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-document').click();
    await page.getByTestId('document-permissions').click();
    await permissions.getByTestId('read-chosen').check();
    await permissions.getByTestId('read-person:Ada').check();
    await permissions.getByTestId('permissions-save').click();
    await expect(permissions).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('readers-line')).toContainText('Only you and Ada can read this document.', { timeout: 30_000 });
    await expect(confirm).toHaveCount(0);

    // A second browser of Bo's, approved from his first (0473 M6): his identity there vouches for the new browser's own
    // key and is sealed for it; his first browser's key is never given, so his seat has two keys, one each.
    const boLaptop = await browser.newContext();
    const laptop = await boLaptop.newPage();
    await withPasskeys(boLaptop, laptop);
    await laptop.goto(`${origin}/auth/`);
    await laptop.getByTestId('auth-pair').click();
    const boCode = (await laptop.getByTestId('auth-code').textContent())!.trim();
    await page.goto(`${origin}/auth/account`);
    const boConfirm = page.getByTestId('auth-confirm');
    await expect(page.getByTestId('auth-approve').or(boConfirm)).toBeVisible();
    if (await boConfirm.isVisible()) await boConfirm.click();
    await page.getByTestId('auth-approve-code').fill(boCode);
    await page.getByTestId('auth-approve').click();
    // Which browser asks, said first (0473 W4).
    await expect(page.getByTestId('auth-approve-asking')).toContainText('asks to be signed in as you');
    await page.getByTestId('auth-approve-yes').click();
    await expect(page.getByText('Approved, with a key of its own')).toBeVisible({ timeout: 30_000 });
    await laptop.getByTestId('auth-make-passkey').click();
    await laptop.getByTestId('auth-lock-keys').click();
    await expect(laptop.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    const presentKeys = () => laptop.evaluate(async () => ((await (await fetch('/auth/api/vault')).json()) as { present: string[] }).present);
    await expect.poll(async () => (await presentKeys()).length, { timeout: 30_000 }).toBe(2);
    // The laptop changes who reads what by its own key, confirmed with its own passkey: read by everyone (a file moved
    // out of its space, which needs no key), then by Ada and him again (a space made: his key's word).
    await laptop.getByTestId('file:plan.md').click();
    const laptopPermissions = laptop.getByTestId('permissions-dialog');
    await laptop.getByTestId('document-menu-button').click();
    await laptop.getByTestId('menu-document').click();
    await laptop.getByTestId('document-permissions').click();
    await laptopPermissions.getByTestId('read-everyone').check();
    await laptopPermissions.getByTestId('permissions-save').click();
    await expect(laptopPermissions).toBeHidden({ timeout: 30_000 });
    await expect(laptop.getByTestId('readers-line')).toHaveCount(0, { timeout: 30_000 });
    await laptop.getByTestId('document-menu-button').click();
    await laptop.getByTestId('menu-document').click();
    await laptop.getByTestId('document-permissions').click();
    await laptopPermissions.getByTestId('read-chosen').check();
    await laptopPermissions.getByTestId('read-person:Ada').check();
    await laptopPermissions.getByTestId('permissions-save').click();
    const laptopConfirm = laptop.getByTestId('present-sign');
    await expect(laptopConfirm.getByTestId('present-sign-what')).toHaveText('Change who reads a file or folder', { timeout: 30_000 });
    await laptopConfirm.getByTestId('present-sign-confirm').click();
    await expect(laptopPermissions).toBeHidden({ timeout: 30_000 });
    await expect(laptop.getByTestId('readers-line')).toContainText('Only you and Ada can read this document.', { timeout: 30_000 });
    await boLaptop.close();
    await page.goto(origin);
    await expect(page.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });

    // Ada, at a browser of her own: the page shows a code, which her app approves (Settings › You › Sign in on a server).
    const adaWeb = await browser.newContext();
    const web = await adaWeb.newPage();
    await withPasskeys(adaWeb, web);
    await web.goto(`${origin}/auth/`);
    await web.getByTestId('auth-pair').click();
    const code = (await web.getByTestId('auth-code').textContent())!.trim();
    expect(code).toMatch(/^[a-z]+( [a-z]+){3}$/);
    const app = await (await browser.newContext()).newPage();
    await app.goto(`${a.url}/?token=${a.token}&name=Ada`);
    await openSettings(app);
    await app.getByTestId('settings-tab-you').click();
    await app.getByTestId('open-add-device').click();
    await app.getByTestId('add-kind-browser').check();
    await app.getByTestId('server-address').fill(origin);
    await app.getByTestId('server-code').fill(code);
    await app.getByTestId('server-continue').click();
    await expect(app.getByTestId('server-confirm')).toContainText(`Field server (localhost) asks to sign you in there as ${ada.name}`);
    // Which browser is waiting, so no one approves a code someone else's browser shows.
    await expect(app.getByTestId('server-browser')).toContainText('The browser waiting: Chrome on');
    await app.getByTestId('server-approve').click();
    await expect(app.getByTestId('server-approved')).toBeVisible();
    // Her browser makes its passkey, and its own key for changes to the workspace (0174, step 3: made as it asked, her
    // app vouching for it as it approved), sealed with the passkey; and is in: the plan, from her seat.
    await web.getByTestId('auth-make-passkey').click();
    await web.getByTestId('auth-lock-keys').click();
    await expect(web.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    // As anyone signed in, whatever they first signed in with: a change to the workspace from her browser, confirmed
    // with her passkey there. Only she may change the plan from now on.
    await expect.poll(() => web.evaluate(async () => {
      const { workspaces } = (await (await fetch('/hub/api/workspaces')).json()) as { workspaces: { id: string }[] };
      return ((await (await fetch(`/w/${workspaces[0]!.id}/api/rules`)).json()) as { present?: boolean }).present === true;
    }), { timeout: 30_000 }).toBe(true);
    // Her browser's own key among her devices in the app, by what it is (0454), once a workspace knows it: within the
    // server's row, not a row of its own (0533), so one sign-in is one device.
    await expect.poll(async () => {
      await app.reload();
      await openSettings(app);
      await app.getByTestId('settings-tab-you').click();
      return app.getByTestId('device-row:On Field server').textContent();
    }, { timeout: 30_000 }).toMatch(/browser on a server · Chrome on [^·,]+/);
    await expect(app.getByTestId('your-devices').getByText(/, on Field server/)).toHaveCount(0);
    await web.getByTestId('file:plan.md').click();
    await expect(web.getByTestId('editor')).toContainText('Bo counts birds.');
    await web.getByTestId('document-menu-button').click();
    await web.getByTestId('menu-document').click();
    await web.getByTestId('document-permissions').click();
    const herPermissions = web.getByTestId('permissions-dialog');
    await herPermissions.getByTestId('write-me').check();
    await herPermissions.getByTestId('permissions-save').click();
    // plan.md is private (Bo said who reads it): named in the policy by its hash, so in the words too.
    await expect(web.getByTestId('present-sign-what')).toHaveText('Change who reads and changes a private file or folder');
    await web.getByTestId('present-sign-confirm').click();
    await expect(herPermissions).toBeHidden();
    await expect.poll(async () => ((await (await fetch(`${a.url}/api/rules`, { headers: { authorization: `Bearer ${a.token}` } })).json()) as { rules: { path: string; by: string[] }[] }).rules, { timeout: 30_000 }).toEqual([{ path: 'plan.md', by: [ada.id] }]);

    // Ada at a library's computer (0173), with no passkey of hers on it: signing in as on a shared computer, approved
    // from her app, she is in at once, and nothing of hers is kept in that browser.
    const library = await (await browser.newContext()).newPage();
    await library.goto(`${origin}/auth/`);
    await library.getByTestId('auth-shared').check();
    await library.getByTestId('auth-pair').click();
    const libraryCode = (await library.getByTestId('auth-code').textContent())!.trim();
    await app.reload();
    await openSettings(app);
    await app.getByTestId('settings-tab-you').click();
    await app.getByTestId('open-add-device').click();
    await app.getByTestId('add-kind-browser').check();
    await app.getByTestId('server-address').fill(origin);
    await app.getByTestId('server-code').fill(libraryCode);
    await app.getByTestId('server-continue').click();
    await app.getByTestId('server-approve').click();
    await expect(app.getByTestId('server-approved')).toBeVisible();
    await expect(library.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    await library.getByTestId('file:plan.md').click();
    await expect(library.getByTestId('editor')).toContainText('Bo counts birds.');
    await openSettings(library);
    await library.getByTestId('settings-tab-you').click();
    await expect(library.getByTestId('signed-in-shared')).toBeVisible();
    const shared = await kept(library);
    expect([...shared.keys, ...shared.databases].filter((k) => k.startsWith('kuraa@') || k.startsWith('kuraa:'))).toEqual([]);
    // Her sign-in there (Your sign-in…) offers no passkey added and no browser approved: the next person at that
    // computer could make either theirs (the server refuses them there too).
    await library.goto(`${origin}/auth/account`);
    await expect(library.getByText('Signed in as on a shared computer: add or remove passkeys')).toBeVisible();
    await expect(library.getByTestId('auth-add-passkey')).toHaveCount(0);
    await expect(library.getByTestId('auth-approve')).toHaveCount(0);
    // At her own browser, both, once her passkey is used again if some minutes have passed since she signed in there.
    await web.goto(`${origin}/auth/account`);
    const confirmIt = web.getByTestId('auth-confirm');
    const add = web.getByTestId('auth-add-passkey');
    await expect(add.or(confirmIt)).toBeVisible();
    if (await confirmIt.isVisible()) await confirmIt.click();
    await expect(add).toBeVisible();
    await expect(web.getByTestId('auth-approve')).toBeVisible();
  } finally {
    // With its pages still open (a room among them): the server closes at once all the same (it took minutes, its
    // web side waiting for the browsers' connections to end).
    const closing = Date.now();
    await server.close();
    expect(Date.now() - closing).toBeLessThan(10_000);
    await a.close();
    await testnet.destroy();
  }
});
