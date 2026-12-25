// One of Kuraa's components at the version here inside a released Kuraa (1034), whichever component it is: run by
// `pnpm component-tests <id> --in <version>` alone, beside the component's own spec.
import { expect, test } from '@playwright/test';
import { E2E, RELEASED } from './env.js';

const ID = process.env.KURAA_E2E_COMPONENT!;
const headers = { authorization: `Bearer ${E2E.token}` };
interface Standing { inUse: { [id: string]: { version: string; carried: string } }; failed: { [id: string]: { [version: string]: string } } }
const standing = async () => ((await (await fetch(`${E2E.url}/hub/api/settings`, { headers })).json()) as { catalogue: Standing }).catalogue;

test('it runs in place of the one the app carries, and the app opens and stays open with it (1034)', async ({ page }) => {
  test.skip(!RELEASED, 'a released app alone');
  const now = await standing();
  expect(now.failed[ID]).toBeUndefined();
  expect(now.inUse[ID]?.version).toBeTruthy();
  // Neither a component's: a file not there, and WebKit's word that the app asked to notify with no click to ask by.
  const NOT_ITS = /Failed to load resource|Notification prompting can only be done from a user gesture/;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !NOT_ITS.test(m.text())) errors.push(m.text());
  });
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('file:notes.md').click();
  await expect(page.getByTestId('editor')).toContainText('The tide was already on the turn');
  // Turned on, if it is one to turn on, and the page loaded again with it.
  const api = (await (await fetch(`${E2E.url}/api/features`, { headers })).json()) as unknown;
  if (JSON.stringify(api).includes(`"${ID}"`)) {
    const r = await fetch(`${E2E.url}/api/features/${ID}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ on: true, by: { name: 'Ada', email: 'ada@example.org' } }) });
    expect([200, 400, 403, 404, 409]).toContain(r.status);
    await page.reload();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await expect(page.getByTestId('editor')).toContainText('The tide was already on the turn');
  }
  expect(errors).toEqual([]);
});
