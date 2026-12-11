// The render page (0300): a hub that hands its renders' programs to the page, as an iPhone's does, and the page itself
// (render.html) opened as the app opens it, hidden, with the access code. It is served pandoc and Typst by the hub,
// compiles them, and runs each job in a worker under its own policy: HTML, Word and a PDF rendered, an image in each.
// It runs OPAQUE's steps for pairing words too (0171), which an iPhone's host cannot. Skipped where the programs have
// not been fetched (scripts/fetch-render-tools.mjs).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../packages/host/test/kuraa-host.js';
import { localOpaque } from '../../packages/host/src/peers/pairing.js';
import { pandocWasm, typstParts } from '../../packages/render-pandoc/src/index.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '../../packages/run-components/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test.skip(!pandocWasm() || !typstParts(), 'pandoc and Typst are not fetched here');

let hub: RunningHub;
let api: (path: string, init?: RequestInit) => Promise<Response>;

test.beforeAll(async () => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-render-page-'));
  const app = join(base, 'app');
  hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    renderPage: true,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS },
  });
  const w = await hub.hub.create('Renders');
  mkdirSync(join(w.path, 'art'));
  writeFileSync(join(w.path, 'art', 'pixel.png'), PIXEL);
  writeFileSync(join(w.path, 'coast.md'), '---\ntitle: The Coast\n---\n\n# Arrival\n\nThe boat came in.\n\n![A pixel](art/pixel.png)\n');
  api = (path, init = {}) => fetch(`${hub.url}/w/${w.id}${path}`, { ...init, headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json', ...init.headers } });
});
test.afterAll(async () => {
  await hub?.close();
});

/** The page opened as the app opens it; what it said against its policy, kept. */
async function openRenderPage(page: Page, token = hub.token): Promise<string[]> {
  const refused: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) refused.push(m.text());
  });
  await page.goto(`${hub.url}/render.html#token=${token}`);
  return refused;
}

/** A render made, as the app's Export asks for one: its state once it is done or failed, and its output. */
async function rendered(format: string): Promise<{ state: string; message: string; bytes: Buffer | null }> {
  const started = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'coast.md', format, by: { name: 'Ada', email: 'ada@example.org' } }) });
  expect(started.status, await started.clone().text()).toBe(202);
  let r: { state: string; message: string } | undefined;
  await expect.poll(async () => {
    r = ((await (await api(`/api/renders?path=coast.md`)).json()) as { renders: { format: string; state: string; message: string }[] }).renders.find((x) => x.format === format);
    return r?.state;
  }, { timeout: 120_000, intervals: [500] }).toMatch(/done|failed/);
  const out = r!.state === 'done' ? await api(`/api/renders/file?path=coast.md&format=${format}`) : null;
  return { state: r!.state, message: r!.message, bytes: out?.ok ? Buffer.from(await out.arrayBuffer()) : null };
}

test('the render page runs the renders’ programs: HTML, Word and a PDF, under its own policy', async ({ page }) => {
  test.setTimeout(300_000);
  const refused = await openRenderPage(page);
  await expect(page).toHaveTitle('Kuraa renders: ready: pandoc, typst', { timeout: 30_000 });
  expect(hub.hub.renderPage?.connected).toBe(true);

  const html = await rendered('html');
  expect(html.state, html.message).toBe('done');
  expect(html.bytes!.toString()).toContain('The boat came in.');
  expect(html.bytes!.toString()).toContain('data:image/png;base64');

  const word = await rendered('docx');
  expect(word.state, word.message).toBe('done');
  expect(word.bytes!.subarray(0, 2).toString()).toBe('PK');

  const pdf = await rendered('pdf');
  expect(pdf.state, pdf.message).toBe('done');
  expect(pdf.bytes!.subarray(0, 5).toString()).toBe('%PDF-');

  // Its policy let in all it needed: nothing refused.
  expect(refused).toEqual([]);
  // The hub sends the page and its worker with the page's policy.
  const served = await fetch(`${hub.url}/render.html`);
  expect(served.headers.get('content-security-policy')).toContain("script-src 'self' 'wasm-unsafe-eval'");
});

test('the render page runs OPAQUE’s steps for pairing words: a login against this host’s, and wrong words', async ({ page }) => {
  test.setTimeout(120_000);
  const refused = await openRenderPage(page);
  await expect(page).toHaveTitle(/Kuraa renders: ready/, { timeout: 30_000 });
  const inPage = hub.hub.renderPage!;
  type Strings = Record<string, string>;
  const password = 'kuraa-pair/1\0maple\0guitar sunset';
  const stretch = 'memory-constrained';
  // The offering side's record, made in the page; the joining side's login here, then in the page.
  const serverSetup = (await inPage.opaque('server.createSetup', undefined)) as string;
  const reg = (await localOpaque('client.startRegistration', { password })) as Strings;
  const { registrationResponse } = (await inPage.opaque('server.createRegistrationResponse', { serverSetup, userIdentifier: 'u', registrationRequest: reg.registrationRequest })) as Strings;
  const { registrationRecord } = (await localOpaque('client.finishRegistration', { password, registrationResponse, clientRegistrationState: reg.clientRegistrationState, keyStretching: stretch })) as Strings;
  const login = async (typed: string) => {
    const start = (await inPage.opaque('client.startLogin', { password: typed })) as Strings;
    const server = (await localOpaque('server.startLogin', { serverSetup, registrationRecord, startLoginRequest: start.startLoginRequest, userIdentifier: 'u' })) as Strings;
    const finish = (await inPage.opaque('client.finishLogin', { clientLoginState: start.clientLoginState, loginResponse: server.loginResponse, password: typed, keyStretching: stretch })) as Strings | undefined;
    return { server, finish };
  };
  const right = await login(password);
  const { sessionKey } = (await localOpaque('server.finishLogin', { serverLoginState: right.server.serverLoginState, finishLoginRequest: right.finish!.finishLoginRequest })) as Strings;
  expect(right.finish!.sessionKey).toBe(sessionKey);
  // Wrong words: the page's finish gives nothing.
  expect((await login('kuraa-pair/1\0maple\0guitar sunrise')).finish).toBeUndefined();
  await expect(inPage.opaque('server.notAStep' as 'server.startLogin', {})).rejects.toThrow(/no OPAQUE step/);
  expect(refused).toEqual([]);
});

test('the render page is refused without the access code, and a render fails once it has gone', async ({ page }) => {
  test.setTimeout(120_000);
  await openRenderPage(page, 'not-the-code');
  await expect(page).toHaveTitle(/refused: the access code is not this host’s/);
  expect(hub.hub.renderPage?.connected).toBe(false);

  // A render while it is not there waits a while for it, then fails, saying so.
  const html = await rendered('html');
  expect(html.state).toBe('failed');
  expect(html.message).toMatch(/render page is not open/);
});
