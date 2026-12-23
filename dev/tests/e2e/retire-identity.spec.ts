// An identity retired into another of the same person's on the device (1010), from Settings › You: which one stays, what
// becomes of each workspace said first, and the page then the other's, with the workspace.
import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeviceHub, DevicePeople, startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson, severalPeople } from '../../../core/host/src/peers/person.js';
import { youDir } from '../../../core/host/src/youStore.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openYourSettings } from './sidebar.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('retires an identity into another signed in on the device', async ({ page }) => {
  // Not offered in 0.37 (SettingsWindow.vue, RETIRE_OFFERED): run again when it is.
  test.skip(true, 'Retire this identity… is not offered in 0.37 (1010)');
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-retire-'));
  const data = join(base, 'data');
  const people = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
  await createPerson('Ada', people.personFileOf((await people.settle())!));
  let port = 0;
  const device = new DeviceHub({
    people, data,
    registryOf: (d) => join(d, 'workspaces.json'),
    start: async (p) => {
      const h = await startHub({ root: join(base, `workspaces-${p.folder}`), personFile: p.file, registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: 'tok', staticDir: STATIC, you: { dir: youDir(p.file) }, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, ...(p.people ? { people: p.people } : {}) });
      if (!p.alongside) port = Number(new URL(h.url).port);
      return h;
    },
    log: () => undefined,
  });
  try {
    const hub = await device.ensure();
    const adaF = people.signedIn();
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await post(`${hub.url}/hub/api/workspaces`, { kind: 'new', name: 'Field notes' })).ok).toBe(true);
    const grace = await device.signInNew();
    expect((await post(`${grace.hub.url}/api/person`, { name: 'Grace' })).ok).toBe(true);

    await page.goto(`${hub.url}/?token=tok&name=Ada`);
    await openYourSettings(page);
    await page.getByTestId('device-retire').click();
    const dialog = page.getByTestId('retire-dialog');
    await expect(dialog.getByTestId('retire-into:Grace')).toBeChecked();
    await expect(dialog.getByTestId('retire-next')).toBeFocused();
    if (process.env.KURAA_SHOTS) await page.screenshot({ path: join(process.env.KURAA_SHOTS, 'which.png') });
    await dialog.getByTestId('retire-next').click();
    // Said first, workspace by workspace.
    const plan = page.getByTestId('retire-plan');
    await expect(plan.getByTestId('retire-passes:Field notes')).toContainText('Grace joins as the owner');
    await expect(plan.getByTestId('retire-staying')).toHaveCount(0);
    if (process.env.KURAA_SHOTS) await page.screenshot({ path: join(process.env.KURAA_SHOTS, 'plan.png') });
    await plan.getByTestId('retire-go').click();

    // The page goes to Grace's, by itself, with the workspace.
    await expect.poll(() => people.signedIn(), { timeout: 40_000 }).toBe(grace.folder);
    await expect(page.locator('meta[name="kuraa-person"]')).toHaveAttribute('content', grace.folder, { timeout: 30_000 });
    await expect(page.getByText('Field notes').first()).toBeVisible({ timeout: 30_000 });
    await openYourSettings(page);
    await expect(page.getByTestId('taken-over:Ada')).toBeVisible({ timeout: 20_000 });
    if (process.env.KURAA_SHOTS) await page.screenshot({ path: join(process.env.KURAA_SHOTS, 'after.png') });
    expect((await people.list()).find((p) => p.folder === adaF)).toMatchObject({ keys: false });
  } finally {
    await device.stop();
    severalPeople(false);
    rmSync(base, { recursive: true, force: true });
  }
});
