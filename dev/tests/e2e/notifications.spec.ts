// The mark (1114 §1): what of the device's notifications waits for you, or is new, said in the window in a word, and
// how many more; pressed, it opens the list (1114 §2), the Notifications component's: what needs you with its own
// buttons, what is new under its document, seen as the list opens; a row pressed opens its document. At a phone's
// width, a dot on navigation's button, and the list a sheet. And the one bar (1114 §3): what is urgent, with its own
// buttons, answered by who raised it. The hub's list is answered here, as nothing in the tests' workspace raises one.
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
  about?: { path?: string; anchor?: unknown };
  actions?: { id: string; label: string }[];
  at: number;
  unseen?: true;
  dismissed?: true;
}

/**
 * The hub's list answered with `list.now`, and what the page makes of it done as the hub does: what it says it has
 * seen no longer new, one dismissed gone (an event) or marked (a condition), a button pressed taking what it was
 * about away, unless `refuse` says why not for that button.
 */
async function answer(page: Page, list: { now: Listed[] }, refuse: { [action: string]: string } = {}): Promise<{ seen: string[][]; pressed: { key: string; action: string }[] }> {
  const made = { seen: [] as string[][], pressed: [] as { key: string; action: string }[] };
  await page.route(/\/hub\/api\/notifications(\/(seen|dismiss|act))?$/, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { keys?: string[]; key?: string; action?: string };
      if (body.keys) {
        made.seen.push(body.keys);
        list.now = list.now.map(({ unseen, ...n }) => (body.keys!.includes(n.key) || !unseen ? n : { ...n, unseen }));
      } else if (body.action) {
        made.pressed.push({ key: body.key!, action: body.action });
        if (refuse[body.action]) return route.fulfill({ status: 422, json: { error: refuse[body.action] } });
        list.now = list.now.filter((n) => n.key !== body.key);
      } else list.now = list.now.flatMap((n) => (n.key !== body.key ? [n] : n.nature === 'event' ? [] : [{ ...n, dismissed: true as const }]));
    }
    return route.fulfill({ json: { notifications: list.now } });
  });
  return made;
}

const NOW = Date.now();
const UNPUBLISHED: Listed = { key: 'sites::unpublished', source: 'sites', kind: 'sites', nature: 'condition', importance: 'normal', title: '2 pages not published', body: 'Publish them from Sites', actions: [{ id: 'publish', label: 'Publish…' }], at: NOW - 60_000 };
const row = (page: Page, key: string) => page.locator(`[data-testid="notification-row"][data-key="${key}"]`);

test('something new is in the window’s mark; pressed, the list opens and it is seen; its row opens its document (1114)', async ({ page }) => {
  const path = `runs/notified-${Date.now().toString(36)}.md`;
  const made = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: NOTES }) });
  expect(made.status).toBe(201);
  const list = { now: [{ key: 'comments::c1', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: 'Ana replied to your comment', about: { path, anchor: { line: 7, at: 4, query: 'tide', caseSensitive: true } }, at: NOW - 1000, unseen: true }] as Listed[] };
  const { seen } = await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  const mark = page.getByTestId('window-waiting');
  await expect(mark).toHaveText('1 new');
  await expect(mark).toHaveAttribute('title', 'Ana replied to your comment');
  await mark.click();
  // Opening the list is seeing it: no longer counted in the mark, and under New while the list is open.
  const shown = page.getByTestId('notification-list');
  await expect(shown).toContainText('New');
  await expect(row(page, 'comments::c1')).toContainText('Ana replied to your comment');
  await expect.poll(() => seen).toEqual([['comments::c1']]);
  await expect(mark).toHaveCount(0);
  await expect(row(page, 'comments::c1')).toBeVisible();
  // Its row opens its document, and the list goes.
  await row(page, 'comments::c1').getByRole('button', { name: /Ana replied/ }).click();
  await expect(page.getByTestId('editor')).toContainText('The tide was already on the turn');
  await expect(shown).toHaveCount(0);
  // At its place there, where what raised it gave one: the passage shown, selected.
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe('tide');
});

test('many about one document: the newest two, the rest under their count, still unfolded as one of them is dismissed (1114)', async ({ page }) => {
  const about = { path: 'notes/Field notes.md' };
  const list = { now: [1, 2, 3, 4, 5].map((i): Listed => ({ key: `comments::m${i}`, source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: `Comment ${i}`, about, at: NOW - 10_000 + i * 1000, unseen: true })) };
  await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await page.getByTestId('window-waiting').click();
  await expect(row(page, 'comments::m5')).toBeVisible();
  await expect(row(page, 'comments::m4')).toBeVisible();
  await expect(row(page, 'comments::m3')).toBeHidden();
  const more = page.getByTestId('notification-more');
  await expect(more.locator('summary')).toHaveText('3 more');
  await more.locator('summary').click();
  await expect(row(page, 'comments::m1')).toBeVisible();
  await row(page, 'comments::m1').getByTestId('notification-dismiss').click();
  await expect(row(page, 'comments::m1')).toHaveCount(0);
  await expect(more.locator('summary')).toHaveText('2 more');
  await expect(row(page, 'comments::m2')).toBeVisible();
});

test('the list: what needs you with its own buttons, what is new, what was seen; dismissed, a condition stays and leaves the mark, an event goes (1114)', async ({ page }) => {
  const event = (key: string, title: string, more: Partial<Listed> = {}): Listed => ({ key, source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title, at: NOW - 5000, ...more });
  const list = { now: [UNPUBLISHED, event('comments::c2', 'Ben commented', { unseen: true, about: { path: 'notes/Field notes.md' } }), event('comments::c3', 'Seen before'), event('comments::c4', 'Long ago', { at: NOW - 20 * 24 * 60 * 60 * 1000 })] };
  const { pressed } = await answer(page, list, { publish: 'Nothing to publish while offline' });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  const mark = page.getByTestId('window-waiting');
  await expect(mark).toHaveText('2 pages not published +1');
  await mark.click();
  const shown = page.getByTestId('notification-list');
  await expect(shown.getByRole('heading')).toHaveText(['Needs you', 'New']);
  // What is new, under the document it is about; what was seen, quiet; the old ones folded away.
  await expect(shown).toContainText('Field notes');
  await expect(row(page, 'comments::c3')).toBeVisible();
  await expect(row(page, 'comments::c4')).toBeHidden();
  await page.getByTestId('notification-earlier').locator('summary').click();
  await expect(row(page, 'comments::c4')).toBeVisible();
  // Seen as the list opened: the mark says what waits alone.
  await expect(mark).toHaveText('2 pages not published');
  // Its own button, answered by who raised it; what that refuses is said.
  await row(page, 'sites::unpublished').getByTestId('notification-act-publish').click();
  await expect(page.getByTestId('notice')).toContainText('Nothing to publish while offline');
  expect(pressed).toEqual([{ key: 'sites::unpublished', action: 'publish' }]);
  // A condition dismissed leaves the mark and stays in the list while it is true (1114 §6); an event dismissed goes.
  await row(page, 'sites::unpublished').getByTestId('notification-dismiss').click();
  await expect(mark).toHaveCount(0);
  await expect(row(page, 'sites::unpublished')).toBeVisible();
  await expect(row(page, 'sites::unpublished').getByTestId('notification-dismiss')).toHaveCount(0);
  await row(page, 'comments::c2').getByTestId('notification-dismiss').click();
  await expect(row(page, 'comments::c2')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(shown).toHaveCount(0);
});

test('at a phone’s width, navigation’s button carries a dot while something waits, and the list is a sheet (1114)', async ({ page }) => {
  const list = { now: [UNPUBLISHED] };
  await answer(page, list);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await expect(page.getByTestId('navigation-waiting')).toBeVisible();
  await expect(page.getByTestId('show-navigation')).toHaveAccessibleName('Show navigation: something waits for you');
  // Navigation open, its button aside with the page: the mark is at the drawer's foot, and opens the list.
  await expect(page.getByTestId('window-waiting')).toHaveCount(0);
  await page.getByTestId('show-navigation').click();
  await expect(page.getByTestId('window-waiting')).toHaveText('2 pages not published');
  await page.getByTestId('window-waiting').click();
  await expect(page.getByTestId('notification-list')).toHaveClass(/window-sheet/);
  await expect(row(page, UNPUBLISHED.key)).toBeVisible();
  // Nothing waiting: no dot.
  list.now = [];
  await page.reload();
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await expect(page.getByTestId('navigation-waiting')).toHaveCount(0);
  // The list, from the bar's "and 1 more": a sheet at the window's foot, closed by its handle.
  const urgent = (key: string, title: string): Listed => ({ key, source: 'core', kind: 'needs', nature: 'condition', importance: 'urgent', title, at: NOW - 1000 });
  list.now = [urgent('core::a', 'This device’s history is damaged'), urgent('core::b', 'Deletions are held')];
  await page.reload();
  await page.getByTestId('notification-bar-more').click();
  const shown = page.getByTestId('notification-list');
  await expect(shown).toHaveClass(/window-sheet/);
  await expect(row(page, 'core::b')).toBeVisible();
  // A row swiped away with a finger is dismissed (1114 §6): a short drag is not, nor one up and down.
  const swipe = (key: string, dx: number, dy: number) =>
    row(page, key).evaluate((el, [dx, dy]) => {
      const box = el.getBoundingClientRect();
      const at = (type: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: box.left + 20 + x, clientY: box.top + 10 + y }));
      at('pointerdown', 0, 0);
      at('pointermove', dx! / 2, dy! / 2);
      at('pointermove', dx!, dy!);
      at('pointerup', dx!, dy!);
    }, [dx, dy]);
  await swipe('core::b', 30, 0);
  await swipe('core::b', 20, 200);
  await expect(row(page, 'core::b').getByTestId('notification-dismiss')).toBeVisible();
  await swipe('core::b', 200, 4);
  await expect(row(page, 'core::b').getByTestId('notification-dismiss')).toHaveCount(0);
  await expect(row(page, 'core::a').getByTestId('notification-dismiss')).toBeVisible();
  await page.getByTestId('window-sheet-grab').click();
  await expect(shown).toHaveCount(0);
});

test('what is urgent takes one bar over the page, with its own buttons, and is not said in the mark too (1114)', async ({ page }) => {
  const held: Listed = { key: 'trash::held', source: 'trash', kind: 'trash', nature: 'condition', importance: 'urgent', title: '40 files deleted on another device', body: 'They are kept here until you say.', actions: [{ id: 'restore', label: 'Restore' }, { id: 'delete', label: 'Delete' }], at: NOW - 3000 };
  const damaged: Listed = { key: 'core::history', source: 'core', kind: 'needs', nature: 'condition', importance: 'urgent', title: 'This device’s history is damaged', at: NOW - 2000 };
  const list = { now: [held, damaged, UNPUBLISHED] };
  // The buttons, as the hub answers them: the first refused by who raised it, then done, its fact over.
  const { pressed } = await answer(page, list, { delete: 'They cannot be deleted while offline' });
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  const bar = page.getByTestId('notification-bar');
  await expect(bar).toContainText('40 files deleted on another device They are kept here until you say.');
  await expect(page.getByTestId('notification-bar-more')).toHaveText('and 1 more');
  // The mark says what is not urgent only.
  await expect(page.getByTestId('window-waiting')).toHaveText('2 pages not published');
  await page.getByTestId('notification-bar-delete').click();
  await expect(page.getByTestId('notice')).toContainText('They cannot be deleted while offline');
  await expect(bar).toContainText('40 files deleted');
  await page.getByTestId('notification-bar-restore').click();
  expect(pressed).toEqual([{ key: 'trash::held', action: 'delete' }, { key: 'trash::held', action: 'restore' }]);
  // The next urgent one, with no buttons of its own; dismissed, it leaves the bar (1114 §6).
  await expect(bar).toContainText('This device’s history is damaged');
  await expect(page.getByTestId('notification-bar-more')).toHaveCount(0);
  await page.getByTestId('notification-bar-dismiss').click();
  await expect(bar).toHaveCount(0);
});

test('while you are looking: something new is a note in the corner, with Open; about the document open in front of you, it is seen and nothing is said (1114)', async ({ page }) => {
  const path = `runs/looking-${Date.now().toString(36)}.md`;
  const made = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: NOTES }) });
  expect(made.status).toBe(201);
  const urgent = (key: string, title: string): Listed => ({ key, source: 'core', kind: 'needs', nature: 'condition', importance: 'urgent', title, at: NOW - 1000 });
  const comment = (key: string, title: string): Listed => ({ key, source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title, body: 'Check the tide tables first.', about: { path }, at: Date.now(), unseen: true });
  const list = { now: [urgent('core::a', 'First held'), urgent('core::b', 'Second held'), UNPUBLISHED] };
  const { seen } = await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await page.bringToFront();
  const bar = page.getByTestId('notification-bar');
  await expect(bar).toContainText('First held');
  // Something new reaches the list: the hub's feed would say so; here it comes with the answer to a dismissal.
  list.now = [...list.now, comment('comments::n1', 'Ana replied to your comment')];
  await page.getByTestId('notification-bar-dismiss').click();
  await expect(page.getByTestId('notice')).toContainText('Ana replied to your comment');
  // With its own words beneath, and over the window's mark, not on it.
  await expect(page.getByTestId('notice-detail')).toHaveText('Check the tide tables first.');
  const note = (await page.getByTestId('notice').boundingBox())!;
  const sign = (await page.getByTestId('window-waiting').boundingBox())!;
  expect(note.y + note.height).toBeLessThanOrEqual(sign.y);
  await page.getByTestId('notification-open').click();
  await expect(page.getByTestId('editor')).toContainText('The tide was already on the turn');
  await expect.poll(() => seen).toEqual([['comments::n1']]);
  // Another, about the document now open in front of you: seen, and nothing said of it.
  await expect(bar).toContainText('Second held');
  list.now = [...list.now, comment('comments::n2', 'Ben commented')];
  await page.getByTestId('notification-bar-dismiss').click();
  await expect.poll(() => seen).toEqual([['comments::n1'], ['comments::n2']]);
  await expect(page.getByText('Ben commented')).toHaveCount(0);
  await expect(page.getByTestId('window-waiting')).toHaveText('2 pages not published');
});

test('a dot in the file list beside a document something new is about, until it is seen (1114)', async ({ page }) => {
  const path = `dotted-${Date.now().toString(36)}.md`;
  const made = await fetch(`${E2E.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: NOTES }) });
  expect(made.status).toBe(201);
  const list = { now: [{ key: 'comments::d1', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: 'Ana commented', about: { path }, at: NOW - 1000, unseen: true }] as Listed[] };
  const { seen } = await answer(page, list);
  await page.goto(`/?token=${E2E.token}&name=Ada%20Lovelace`);
  await page.bringToFront();
  const dot = page.getByTestId(`new:${path}`);
  await expect(dot).toHaveCount(1);
  // Its document opened in front of you: looked at, so seen, and the dot goes.
  await page.getByTestId(`file:${path}`).click();
  await expect.poll(() => seen).toEqual([['comments::d1']]);
  await expect(dot).toHaveCount(0);
});
