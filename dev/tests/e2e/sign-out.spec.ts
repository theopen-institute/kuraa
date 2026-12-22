// Several people on one device (0402): signing out from Settings › You, the device then as on a first run for whoever
// uses it next, and signing back in by choosing yourself under Use an identity already on this computer. The device's
// hub is the app's own (DeviceHub), started here as the desktop app starts it.
import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeviceHub, DevicePeople, startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson, readPerson, recoveryLine, severalPeople } from '../../../core/host/src/peers/person.js';
import { youDir } from '../../../core/host/src/youStore.js';
import { standardFeatures } from '../../../core/own-components/src/node.js';
import { openYourSettings } from './sidebar.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('signs out of the device, and back in by choosing yourself', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-people-'));
  const was = process.env.KURAA_PERSON;
  const data = join(base, 'data');
  const people = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
  await createPerson('Ada', people.personFileOf((await people.settle())!));
  let port = 0;
  const device = new DeviceHub({
    people,
    data,
    start: async (p) => {
      const h = await startHub({ root: join(base, `workspaces-${p.folder || 'first'}`), personFile: p.file, registry: join(p.data, 'workspaces.json'), port, token: 'tok', staticDir: STATIC, hosts: { features: standardFeatures, timings: TIMINGS }, ...(p.people ? { people: p.people } : {}) });
      port = Number(new URL(h.url).port);
      return h;
    },
    log: () => undefined,
  });
  try {
    const hub = await device.ensure();
    // Ada given a folder of her own as the device started (0705).
    const adaF = people.signedIn();
    await page.goto(`${hub.url}/?token=tok&name=Ada`);
    await expect(page.getByTestId('no-workspace')).toBeVisible();

    // Settings › You: Sign out…, saying what stays, and that anyone at this computer can open the folders.
    await openYourSettings(page);
    await page.getByTestId('device-sign-out').click();
    const dialog = page.getByTestId('sign-out-dialog');
    await expect(dialog).toContainText('anyone using it can open them');
    await dialog.getByTestId('sign-out-confirm').click();

    // Signed out: the welcome for whoever uses the device next, with no name taken from the link, and Ada to choose.
    const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
    const who = welcome.getByTestId('who-is');
    await expect(welcome.getByLabel('Your name')).toHaveValue('', { timeout: 30_000 });
    // Ada among the ways in for someone who already uses Kuraa (0854).
    await welcome.getByTestId('welcome-existing').click();
    await expect(who).toBeVisible({ timeout: 30_000 });
    expect(people.signedIn()).not.toBe(adaF);

    // Her page kept nothing at this address (the desktop app's hub takes a new port each run, and a browser keeps a
    // page's storage by its address), nor did the link suggest her name: it is the hub's, not asked again.
    await page.evaluate(() => {
      localStorage.removeItem('kuraa:settings');
      const tab = JSON.parse(sessionStorage.getItem('kuraa:connection') ?? '{}') as { defaults?: unknown };
      sessionStorage.setItem('kuraa:connection', JSON.stringify({ ...tab, defaults: {} }));
    });
    await who.getByTestId('who-is:Ada').click();
    await expect(page.getByTestId('no-workspace')).toBeVisible({ timeout: 30_000 });
    await expect(welcome).toHaveCount(0);
    expect(people.signedIn()).toBe(adaF);
    // The folder no one was in let go of: Ada alone is kept.
    expect(people.read().people.map((p) => p.folder)).toEqual([adaF]);
  } finally {
    await device.stop();
    // The process keeps one person again (0479): the worker's next specs start hosts without a person's file.
    severalPeople(false);
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
    rmSync(base, { recursive: true, force: true });
  }
});

test('deletes your keys as you sign out, warned, and signs you back in only as yourself', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-keys-'));
  const was = process.env.KURAA_PERSON;
  const data = join(base, 'data');
  const people = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
  const ada = await createPerson('Ada', people.personFileOf((await people.settle())!));
  let port = 0;
  const device = new DeviceHub({
    people,
    data,
    registryOf: (d) => join(d, 'workspaces.json'),
    start: async (p) => {
      const h = await startHub({ root: join(base, `workspaces-${p.folder || 'first'}`), personFile: p.file, registry: join(p.data, 'workspaces.json'), port, token: 'tok', staticDir: STATIC, hosts: { features: standardFeatures, timings: TIMINGS }, ...(p.people ? { people: p.people } : {}) });
      port = Number(new URL(h.url).port);
      return h;
    },
    log: () => undefined,
  });
  try {
    const hub = await device.ensure();
    // Ada given a folder of her own as the device started (0705).
    const adaF = people.signedIn();
    await page.goto(`${hub.url}/?token=tok&name=Ada`);
    await expect(page.getByTestId('no-workspace')).toBeVisible();

    // Deleting her keys: warned in place that this is the last copy, her recovery key offered, and asked once more.
    await openYourSettings(page);
    await page.getByTestId('device-sign-out').click();
    const dialog = page.getByTestId('sign-out-dialog');
    await dialog.getByTestId('sign-out-delete-keys').check();
    const warning = dialog.getByTestId('sign-out-keys-warning');
    await expect(warning).toContainText('another device of yours, or your recovery key');
    await expect(warning).toContainText('Only this device has your identity key');
    await warning.getByTestId('sign-out-show-recovery').click();
    await expect(warning.getByTestId('sign-out-recovery-line')).toHaveValue(/^kuraa-recovery:/);
    const recovery = await warning.getByTestId('sign-out-recovery-line').inputValue();
    await dialog.getByTestId('sign-out-confirm').click();
    await expect(dialog.getByTestId('sign-out-last-copy')).toBeVisible();
    await dialog.getByTestId('sign-out-delete-anyway').click();

    // Signed out, her keys gone: her name still offered, to sign in again.
    const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
    await welcome.getByTestId('welcome-existing').click({ timeout: 30_000 });
    const her = welcome.getByTestId('who-is:Ada');
    await expect(her).toContainText('signs in again', { timeout: 30_000 });
    expect(await readPerson(people.personFileOf(adaF))).toBeNull();
    await her.click();

    // Her folder asks for her recovery key: nothing else is taken (0702: no line of her identity's), another's key is
    // refused, hers signs her in.
    const away = page.getByTestId('away-sign-in');
    await expect(away).toContainText('Sign in as Ada', { timeout: 30_000 });
    await away.getByTestId('away-line').fill(`kuraa-id:${Buffer.from('{"name":"Ada"}').toString('base64url')}`);
    await away.getByTestId('away-check').click();
    await expect(away.getByTestId('away-error')).toContainText('no longer taken');
    const boFile = join(base, 'bo', 'person.json');
    await createPerson('Bo', boFile);
    await away.getByTestId('away-line').fill((await recoveryLine(boFile))!);
    await away.getByTestId('away-check').click();
    await expect(away.getByTestId('away-error')).toContainText('not Ada’s');
    // Hers: the keys to keep shown first, as at every door that recovers (0753), then signed in.
    await away.getByTestId('away-line').fill(recovery);
    await away.getByTestId('away-check').click();
    await expect(away.getByTestId('away-confirm')).toBeVisible();
    await away.getByTestId('away-go').click();
    await expect(page.getByTestId('no-workspace')).toBeVisible({ timeout: 30_000 });
    await expect(away).toHaveCount(0);
    expect((await readPerson(people.personFileOf(adaF)))?.id).toBe(ada.id);
    expect(people.awayOf(adaF)).toBeNull();
  } finally {
    await device.stop();
    // The process keeps one person again (0479): the worker's next specs start hosts without a person's file.
    severalPeople(false);
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
    rmSync(base, { recursive: true, force: true });
  }
});

// 0752: lost for good, a new identity made in the place of the old one, on a device that still has it: the old one kept,
// what is the person's own (here a credential) carried over to the new one, and You saying whose place it took.
test('makes a new identity in the place of one lost for good, which takes your credentials from it', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-succeed-'));
  const was = process.env.KURAA_PERSON;
  const data = join(base, 'data');
  const people = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
  await createPerson('Ada', people.personFileOf((await people.settle())!));
  let port = 0;
  const device = new DeviceHub({
    people,
    data,
    registryOf: (d) => join(d, 'workspaces.json'),
    start: async (p) => {
      // Your settings kept where the app keeps them, in the person's folder (deviceEntry).
      const h = await startHub({ root: join(base, `workspaces-${p.folder || 'first'}`), personFile: p.file, registry: join(p.data, 'workspaces.json'), you: { dir: youDir(p.file) }, port, token: 'tok', staticDir: STATIC, hosts: { features: standardFeatures, timings: TIMINGS }, ...(p.people ? { people: p.people } : {}) });
      port = Number(new URL(h.url).port);
      return h;
    },
    log: () => undefined,
  });
  try {
    const hub = await device.ensure();
    const adaF = people.signedIn();
    // A credential of Ada's kept on this device (a reference library's key), kept to it.
    mkdirSync(join(people.folderOf(adaF), 'features.references-zotero'), { recursive: true });
    writeFileSync(join(people.folderOf(adaF), 'features.references-zotero', 'key.json'), JSON.stringify({ credential: 'zk-1', account: { name: 'ada@example.org' } }));
    await page.goto(`${hub.url}/?token=tok&name=Ada`);
    await expect(page.getByTestId('no-workspace')).toBeVisible();

    // Settings › You: something wrong with your identity, asked in a dialog (0753, 0759): lost for good.
    await openYourSettings(page);
    await page.getByTestId('account-lost').click();
    const trouble = page.getByTestId('trouble-dialog');
    await trouble.getByTestId('trouble-lost').check();
    await trouble.getByTestId('trouble-next').click();
    await expect(trouble.getByTestId('account-lost-for-good')).toBeVisible();
    await trouble.getByTestId('make-new-in-place').click();

    // The welcome, for the new identity; Ada kept.
    const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
    await expect(welcome).toBeVisible({ timeout: 30_000 });
    const folder = people.signedIn();
    expect(folder).not.toBe(adaF);
    await page.evaluate(() => localStorage.removeItem('kuraa:settings'));
    await welcome.getByLabel('Your name').fill('Ada Lovelace');
    await welcome.getByRole('button', { name: 'Start writing' }).click();
    await expect(welcome).toHaveCount(0);
    await expect.poll(async () => (await readPerson(people.personFileOf(folder)))?.name ?? null, { timeout: 30_000 }).toBe('Ada Lovelace');
    expect((await readPerson(people.personFileOf(adaF)))?.name).toBe('Ada');

    // You says whose place it took, and that her credential came with it.
    await openYourSettings(page);
    const succeeds = page.getByTestId('account-succeeds');
    await expect(succeeds).toContainText('In the place of Ada', { timeout: 30_000 });
    await expect(succeeds.getByTestId('account-carried')).toContainText('1 credential', { timeout: 30_000 });
  } finally {
    await device.stop();
    severalPeople(false);
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
    rmSync(base, { recursive: true, force: true });
  }
});
