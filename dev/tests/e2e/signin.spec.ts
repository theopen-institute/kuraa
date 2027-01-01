// Signing in to a server from a browser (0170), in Chromium, whose virtual authenticator (DevTools' WebAuthn) makes
// and uses passkeys as a phone's or laptop's would: someone with the Kuraa app makes the server one of their devices
// (0702), signs in there by the link it gives, works in the app, signs out and in again with their passkey.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { startHost } from '../../../core/host/test/kuraa-host.js';
import { createPerson, readPerson } from '../../../core/host/src/peers/person.js';
import { joinServer, startServer, type Mail } from '../../../core/server/src/index.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { KEYS } from './env.js';
import { openSettings } from './settings.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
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

/** Ada's workspace on her computer, and a server with a web side holding it (`origin`). */
async function fieldServer() {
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
    web: { domain: 'localhost', behindProxy: true, port, staticDir: STATIC, name: 'Field server', serverDeviceTimings: TIMINGS },
  });
  const origin = server.web!.origin;
  await joinServer(await a.host.peers!.inviteLink({ hours: 1, once: true, role: 'server' }), server.data);
  const close = async () => {
    // With its pages still open (a room among them): the server closes at once all the same (it took minutes, its
    // web side waiting for the browsers' connections to end).
    const closing = Date.now();
    await server.close();
    expect(Date.now() - closing).toBeLessThan(10_000);
    await a.close();
    await testnet.destroy();
  };
  return { a, ada, dir, server, origin, close };
}

test('someone with the app makes the server one of her devices, and signs in there by its link', async ({ browser }) => {
  test.setTimeout(180_000);
  const { a, ada, dir, origin, close } = await fieldServer();
  try {
    // Her browser: the server's address leads to signing in.
    const adaWeb = await browser.newContext();
    const web = await adaWeb.newPage();
    await withPasskeys(adaWeb, web);
    await web.goto(origin);
    await expect(web).toHaveURL(`${origin}/auth/`);
    await expect(web.getByRole('heading', { name: 'Sign in to Field server' })).toBeVisible();
    // What an earlier release kept here for no one in particular (0173) is gone once the sign-in page loads.
    await web.evaluate(() => new Promise<void>((done) => {
      localStorage.setItem('kuraa:settings', '{"name":"Someone before"}');
      const r = indexedDB.open('shared|main|plan.md|old-room');
      r.onsuccess = () => {
        r.result.close();
        done();
      };
    }));
    await web.reload();
    await expect.poll(async () => {
      const left = await kept(web);
      return [...left.keys, ...left.databases];
    }).toEqual([]);

    // Ada, with the Kuraa app (0702): her app makes the server one of her devices (Settings › You › Add a device… › A
    // browser, on a server) and gives a link, opened in her browser, where a passkey made for it signs her in.
    const app = await (await browser.newContext()).newPage();
    await app.goto(`${a.url}/?token=${a.token}&name=Ada`);
    await openSettings(app);
    await app.getByTestId('settings-tab-you').click();
    await app.getByTestId('open-add-device').click();
    await app.getByTestId('add-kind-browser').check();
    await app.getByTestId('server-address').fill(origin);
    await app.getByTestId('server-continue').click();
    await expect(app.getByTestId('server-confirm')).toBeVisible();
    await app.getByTestId('server-make-device').click();
    await expect(app.getByTestId('server-device-link')).toBeVisible({ timeout: 60_000 });
    const link = await app.getByTestId('server-device-link').inputValue();
    expect(link).toMatch(new RegExp(`^${origin}/auth/device#`));
    await web.goto(link);
    await web.getByTestId('auth-device-passkey').click();
    await expect(web.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    // The link is not kept in the address bar (nor its history).
    expect(web.url()).not.toContain('#');
    // The app, as on a computer of her own: the plan, edited live (its room, through the server), her change reaching
    // her computer as any device's does.
    await web.getByTestId('file:plan.md').click();
    const editor = web.getByTestId('editor');
    await expect(editor).toContainText('Walk the transect.');
    await editor.getByText('Walk the transect.').click();
    await web.keyboard.press(KEYS.lineEnd);
    await web.keyboard.type(' Ada counts birds.');
    await expect.poll(() => readFileSync(join(dir, 'plan.md'), 'utf8'), { timeout: 60_000 }).toContain('Ada counts birds.');
    await openSettings(web);
    await web.getByTestId('settings-tab-you').click();
    await expect(web.getByTestId('settings-signed-in')).toContainText(`Signed in to Field server as ${ada.name}`);
    // No host address or access code to change: the server keeps them.
    await expect(web.getByTestId('settings-connection')).toHaveCount(0);
    await web.keyboard.press('Escape');
    // What the app keeps in her browser is her server device's (0173): every key and the plan's room, by its id.
    const serverDevice = JSON.parse((await web.locator('meta[name="kuraa-signed-in"]').getAttribute('content'))!).serverDevice as string;
    expect(serverDevice).toMatch(/^[0-9a-f]{16}$/);
    const hers = await kept(web);
    expect(hers.keys).toContain(`kuraa@${serverDevice}/kuraa:databases`);
    expect(hers.keys.filter((k) => k.startsWith('kuraa') && !k.startsWith(`kuraa@${serverDevice}/`))).toEqual([]);
    expect(hers.databases.some((d) => d.startsWith(`kuraa@${serverDevice}/`))).toBe(true);
    // As on any device of hers: a change to the workspace from her browser, signed by the server's key of hers, no
    // passkey asked. Only she may change the plan from now on.
    await web.getByTestId('document-menu-button').click();
    await web.getByTestId('menu-document').click();
    await web.getByTestId('document-permissions').click();
    const herPermissions = web.getByTestId('permissions-dialog');
    await herPermissions.getByTestId('write-me').check();
    await herPermissions.getByTestId('permissions-save').click();
    await expect(herPermissions).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => ((await (await fetch(`${a.url}/api/rules`, { headers: { authorization: `Bearer ${a.token}` } })).json()) as { rules: { path: string; by: string[] }[] }).rules, { timeout: 30_000 }).toEqual([{ path: 'plan.md', by: [ada.id] }]);
    // Signing out forgets it all, then in again with her passkey.
    await openSettings(web);
    await web.getByTestId('settings-tab-you').click();
    await web.getByTestId('sign-out').click();
    await expect(web).toHaveURL(`${origin}/auth/`);
    await expect.poll(async () => {
      const left = await kept(web);
      return [...left.keys, ...left.databases].filter((k) => k.startsWith('kuraa@'));
    }).toEqual([]);
    await web.getByTestId('auth-passkey').click();
    await expect(web.getByTestId('file:plan.md')).toBeVisible({ timeout: 60_000 });
    // Her sign-in there (Your sign-in…): a passkey added, once her passkey is used again if some minutes have passed.
    await web.goto(`${origin}/auth/account`);
    const confirmIt = web.getByTestId('auth-confirm');
    const add = web.getByTestId('auth-add-passkey');
    await expect(add.or(confirmIt)).toBeVisible();
    if (await confirmIt.isVisible()) await confirmIt.click();
    await expect(add).toBeVisible();
  } finally {
    await close();
  }
});

test('someone with only a browser makes an account from the sign-in page (0913)', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const mails: Mail[] = [];
  const data = mkdtempSync(join(tmpdir(), 'kuraa-e2e-server-'));
  const server = await startServer({
    data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never,
    web: {
      domain: 'localhost', behindProxy: true, port: await freePort(), staticDir: STATIC, name: 'Field server', source: 'https://example.org/our-kuraa', serverDeviceTimings: TIMINGS,
      accounts: { mailer: async (m) => void mails.push(m), keyFile: join(data, '..', `${basename(data)}-accounts.key`) },
    },
  });
  try {
    const origin = server.web!.origin;
    const context = await browser.newContext();
    const web = await context.newPage();
    await withPasskeys(context, web);
    await web.goto(`${origin}/auth/`);
    // Beneath the page, where Kuraa's source is (0964): a changed Kuraa's own, as this server says (1153).
    await expect(web.getByTestId('kuraa-source')).toHaveAttribute('href', 'https://example.org/our-kuraa');
    await expect(web.getByTestId('kuraa-source')).toBeVisible();
    // First time here, with no app and no invitation: an account, by an address proved and a passkey made.
    await web.getByTestId('auth-new-account').click();
    await expect(web.getByRole('heading', { name: 'Make an account on Field server' })).toBeVisible();
    await web.getByTestId('auth-email').fill('bea@example.org');
    await web.getByTestId('auth-send-passcode').click();
    await expect.poll(() => mails.length).toBe(1);
    const code = /\b(\d{3}) ?(\d{3})\b/.exec(mails[0]!.text)!;
    await web.getByTestId('auth-passcode').fill(`${code[1]}${code[2]}`);
    await web.getByTestId('auth-passcode-go').click();
    await web.getByTestId('auth-name').fill('Bea');
    await web.getByTestId('auth-make-account').click();
    // Its recovery key, made in this browser, saved before anything else.
    await web.getByTestId('auth-saved').check();
    await web.getByTestId('auth-recovery-continue').click();
    // Then as an invitation goes on: Kuraa got, and opened to sign in; no link here to come back by.
    await expect(web.getByRole('heading', { name: 'Welcome, Bea' })).toBeVisible();
    await expect(web.getByTestId('auth-open-in-kuraa')).toBeVisible();
    await expect(web.getByText('This link keeps working')).toHaveCount(0);
    const kept = JSON.parse(readFileSync(join(data, 'accounts.json'), 'utf8')) as { accounts: Record<string, { name: string; passkeys?: unknown[] }> };
    expect(Object.keys(kept.accounts)).toEqual(['bea@example.org']);
    expect(kept.accounts['bea@example.org']).toMatchObject({ name: 'Bea', passkeys: [expect.anything()] });
  } finally {
    await server.close();
    await testnet.destroy();
  }
});
