// The mark (1114 §1): what of the device's notifications waits for you, or is new, said in the window in a word, and
// how many more; pressed, the first is opened, and seen. At a phone's width, a dot on navigation's button. The hub's
// list is answered here, as nothing in the tests' workspace raises one.
import { expect, test, type Page } from '@playwright/test';
import { E2E, NOTES } from './env.js';

interface Listed {
  key: string;
  source: string;
  kind: string;
  nature: 'event' | 'condition';
  importance: 'normal' | 'urgent';
  title: string;
  body?: string;
  about?: { path?: string };
  at: number;
  unseen?: true;
  dismissed?: true;
}

/** The hub's list answered with `listed()`, and what the page says it has seen kept and taken off what is new. */
async function answer(page: Page, list: { now: Listed[] }): Promise<string[][]> {
  const seen: string[][] = [];
  await page.route(/\/hub\/api\/notifications(\/seen)?$/, async (route) => {
    if (route.request().method() === 'POST') {
      const { keys } = route.request().postDataJSON() as { keys: string[] };
      seen.push(keys);
      list.now = list.now.map(({ unseen, ...n }) => (keys.includes(n.key) || !unseen ? n : { ...n, unseen }));
    }
    return route.fulfill({ json: { notifications: list.now } });
  });
  return seen;
}

const UNPUBLISHED: Listed = { key: 'sites::unpublished', source: 'sites', kind: 'sites', nature: 'condition', importance: 'normal', title: '2 pages not published', body: 'Publish them from Sites', at: 1 };

test('something new is in the window’s mark; pressed, it is opened and seen, and the mark goes (1114)', async ({ page }) => {
  const path = `runs/notified-${Date.now().toString(36)}.md`;
  const made = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: NOTES }) });
  expect(made.status).toBe(201);
  const list = { now: [{ key: 'comments::c1', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: 'Ana replied to your comment', about: { path }, at: 2, unseen: true }] as Listed[] };
  const seen = await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  const mark = page.getByTestId('window-waiting');
  await expect(mark).toHaveText('1 new');
  await expect(mark).toHaveAttribute('title', 'Ana replied to your comment');
  await mark.click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('editor')).toContainText('The tide was already on the turn');
  expect(seen).toEqual([['comments::c1']]);
  await expect(mark).toHaveCount(0);
});

test('what waits is said first, and how many more; pressed, with no document of its own, it is said again (1114)', async ({ page }) => {
  const list = { now: [UNPUBLISHED, { key: 'comments::c2', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: 'Ben commented', at: 3, unseen: true }, { key: 'comments::c3', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: 'Seen before', at: 2 }] as Listed[] };
  await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  const mark = page.getByTestId('window-waiting');
  await expect(mark).toHaveText('2 pages not published +1');
  await mark.click();
  await expect(page.getByTestId('notice')).toContainText('2 pages not published. Publish them from Sites');
  // Dismissed while it is true (1114 §6), it leaves the mark: what is new is all it says.
  list.now = [{ ...UNPUBLISHED, dismissed: true }, ...list.now.slice(1)];
  await page.reload();
  await expect(mark).toHaveText('1 new');
});

test('at a phone’s width, navigation’s button carries a dot while something waits (1114)', async ({ page }) => {
  const list = { now: [UNPUBLISHED] };
  await answer(page, list);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await expect(page.getByTestId('navigation-waiting')).toBeVisible();
  await expect(page.getByTestId('show-navigation')).toHaveAccessibleName('Show navigation: something waits for you');
  // Nothing waiting: no dot.
  list.now = [];
  await page.reload();
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await expect(page.getByTestId('navigation-waiting')).toHaveCount(0);
});
