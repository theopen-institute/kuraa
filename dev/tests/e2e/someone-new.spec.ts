// Someone new signed in beside the others (0479, step 5), in a window of their own whose welcome makes them; and a name
// that page's browser kept from before, someone else's, never taken for theirs (0637). The device's hub is the app's own
// (DeviceHub), started here as the desktop app starts it; the page is given the app's bridge, as the desktop's window is.
import { expect, test } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeviceHub, DevicePeople, startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson, readPerson, severalPeople } from '../../../core/host/src/peers/person.js';
import { standardFeatures } from '../../../core/own-components/src/node.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('someone new is asked who they are, never taking a name their window’s browser kept from before', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-new-'));
  const was = process.env.KURAA_PERSON;
  const data = join(base, 'data');
  const people = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
  await createPerson('Ada', people.personFileOf((await people.settle())!));
  let port = 0;
  const device = new DeviceHub({
    people,
    data,
    start: async (p) => {
      const h = await startHub({ root: join(base, `workspaces-${p.folder || 'first'}`), personFile: p.file, registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? 'tok-new' : 'tok', staticDir: STATIC, hosts: { features: standardFeatures, timings: TIMINGS }, ...(p.people ? { people: p.people } : {}) });
      if (!p.alongside) port = Number(new URL(h.url).port);
      return h;
    },
    log: () => undefined,
  });
  try {
    await device.ensure();
    // Ada in a folder of her own, given as the device first started (0705).
    const adaF = people.signedIn();
    // Accounts › New Window As › Someone New: a folder of their own, their hub started for its welcome.
    const { folder, hub } = await device.signInNew();
    expect(folder).not.toBe(adaF);
    expect(existsSync(people.personFileOf(folder))).toBe(false);

    // Their window, as the desktop app opens it: the app's bridge, giving the hub's address and code, no name. And what
    // the browser kept at that address for that folder from before (someone new who left, as before 0637 a folder was
    // given to the next): a name, an email and a colour, with the hub's code, enough for the page to skip its welcome.
    await page.addInitScript(({ url, token, folder }) => {
      (window as unknown as { kuraa: unknown }).kuraa = {
        config: () => ({ hostUrl: url, token, name: '', email: '', managesHost: true }),
        openFolder: async () => undefined,
        join: async () => null,
        leave: async () => undefined,
        home: async () => undefined,
      };
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const kept = { name: 'Chester Pendelton', email: 'chester@example.org', color: '#123456', hostUrl: url, tokens: { [new URL(url).origin]: token } };
      localStorage.setItem(`kuraa@${folder}/kuraa:settings`, JSON.stringify(kept));
    }, { url: hub.url, token: hub.token, folder });
    await page.goto(`${hub.url}/`);

    // Asked who they are, with nothing of the name kept: no identity made by it.
    const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
    await expect(welcome).toBeVisible({ timeout: 30_000 });
    await expect(welcome.getByLabel('Your name')).toHaveValue('');
    await expect(welcome.getByLabel(/^Email/)).toHaveValue('');
    expect(await readPerson(people.personFileOf(folder))).toBeNull();
    // The name kept is let go of, so a reload asks again rather than taking it.
    expect(await page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { name?: string }).name, `kuraa@${folder}/kuraa:settings`)).toBe('');
    // Everyone kept here is signed in already, each in a window of their own: no one to choose instead.
    await expect(welcome.getByTestId('who-is')).toHaveCount(0);

    // They say who they are: made, by the name they gave, their device named by them.
    await welcome.getByLabel('Your name').fill('Grace Hopper');
    await welcome.getByLabel('This device’s name').fill('Grace’s laptop');
    await welcome.getByRole('button', { name: 'Start writing' }).click();
    await expect(welcome).toHaveCount(0);
    await expect.poll(async () => (await readPerson(people.personFileOf(folder)))?.name ?? null, { timeout: 30_000 }).toBe('Grace Hopper');
    // Signed in beside Ada, in their own folder; Ada's identity untouched.
    expect(people.alsoSignedIn()).toEqual([folder]);
    expect((await readPerson(people.personFileOf(adaF)))?.name).toBe('Ada');

    // Loaded again: theirs, with no welcome.
    await page.reload();
    await expect(page.getByTestId('no-workspace')).toBeVisible({ timeout: 30_000 });
    await expect(welcome).toHaveCount(0);
  } finally {
    await device.stop();
    // The process keeps one person again (0479): the worker's next specs start hosts without a person's file.
    severalPeople(false);
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
    rmSync(base, { recursive: true, force: true });
  }
});
