// Kuraa on a phone's touch screen (0221's step 6, 0309), in WebKit as an iPhone has it (the `phone` project: its
// size, touch, no hover). A long press does what a right-click does; what it opened, the finger lifted neither
// clicks nor chooses. A press is a pointer's events as WebKit sends them for a touch (Playwright's touchscreen only
// taps); a tap is a real one.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { E2E } from './env.js';
import { tinyPdf } from './pdfs.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

/** A finger on `at`, held `ms`, moved `by` pixels on the way, then let go: and the click a platform makes of a press that did not move. */
async function press(page: Page, at: Locator, ms: number, by = 0) {
  // On the screen, as a finger needs it: late in a long run the shared workspace's files put a row below its foot, where
  // the menu it opened closed again. The scroll told of before the press, which one under it would end.
  await at.scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const box = (await at.boundingBox())!;
  const x = box.x + Math.min(box.width / 2, 60);
  const y = box.y + box.height / 2;
  const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y };
  await at.dispatchEvent('pointerdown', touch);
  if (by) {
    await page.waitForTimeout(100);
    await at.dispatchEvent('pointermove', { ...touch, clientX: x + by });
  }
  await page.waitForTimeout(ms);
  await at.dispatchEvent('pointerup', { ...touch, clientX: x + by });
  if (!by) await at.dispatchEvent('click', { clientX: x, clientY: y });
}

test('a long press opens the menu a right-click does; the finger lifted neither opens the file nor chooses; a tap still opens; a press that moves, or one in the text, is not a menu\'s', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `touch-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Palm ${id}\n---\n\nHeld down.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);

  // As a phone: no hover, a coarse pointer, a phone's width (the sidebar a drawer, 0294).
  expect(await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches)).toBe(true);
  await page.getByTestId('show-navigation').tap();
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible();
  const menu = page.getByTestId('context-menu');

  // Held: the file's menu, as a right-click opens it; the file not opened, no item chosen, the drawer still there.
  await press(page, row, 700);
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId('context:rename')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(menu).toBeVisible();
  await expect(page.getByTestId('editor')).not.toContainText('Held down.');
  await expect(row).toBeVisible();
  // Its items a finger's height.
  for (const item of await menu.locator('button').all()) expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Escape: gone, the drawer still there.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Moved before it was held long enough (a scroll, a drag): no menu.
  await press(page, row, 700, 30);
  await page.waitForTimeout(200);
  await expect(menu).toHaveCount(0);

  // A tap: the file opened, as a click opens it.
  await row.tap();
  await expect(page.getByTestId('editor')).toContainText('Held down.');
  await expect(menu).toHaveCount(0);

  // In the text: the system's (iOS selects a word there), no `contextmenu` sent.
  const paragraph = page.getByTestId('editor').locator('p', { hasText: 'Held down.' });
  await page.evaluate(() => {
    (window as unknown as { menus: number }).menus = 0;
    document.addEventListener('contextmenu', () => (window as unknown as { menus: number }).menus++, true);
  });
  await press(page, paragraph, 700);
  expect(await page.evaluate(() => (window as unknown as { menus: number }).menus)).toBe(0);
  await expect(menu).toHaveCount(0);
});

test('Move to… (0312): a file and a folder moved by a folder chosen from a list, as a drag would move them; where it is shown, not offered; a folder not offered inside itself', async ({ page }) => {
  const id = Date.now().toString(36);
  const from = `mv-${id}`;
  const to = `dest-${id}`;
  for (const [path, words] of [[`${from}/a.md`, 'Carried.'], [`${from}/inner-${id}/b.md`, 'Nested.'], [`${to}/c.md`, 'Staying.']]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `${words}\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  const menu = page.getByTestId('context-menu');
  const dialog = page.getByTestId('move-to');

  // A file: its menu (a long press), Move to…; its folder shown, not offered; another folder tapped.
  await press(page, page.getByTestId(`file:${from}/a.md`), 700);
  await menu.getByTestId('context:move-to').tap();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId(`move-to:${from}`)).toBeDisabled();
  await expect(dialog.getByTestId(`move-to:${from}`)).toContainText('already here');
  for (const item of await dialog.locator('.move-to-list button').all()) expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await dialog.getByTestId(`move-to:${to}`).tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId(`file:${to}/a.md`)).toBeVisible();
  await expect(page.getByTestId(`file:${from}/a.md`)).toHaveCount(0);

  // A folder: not offered inside itself; moved to the top level, what is in it with it.
  await press(page, page.getByTestId(`folder:${from}/inner-${id}`), 700);
  await menu.getByTestId('context:move-folder-to').tap();
  await expect(dialog.getByTestId(`move-to:${from}/inner-${id}`)).toHaveCount(0);
  await expect(dialog.getByTestId(`move-to:${from}`)).toBeDisabled();
  await dialog.getByTestId('move-to:').tap();
  await expect(page.getByTestId(`folder:inner-${id}`)).toBeVisible();
  await expect(page.getByTestId(`file:inner-${id}/b.md`)).toBeVisible();
  await expect(page.getByTestId(`folder:${from}/inner-${id}`)).toHaveCount(0);

  // Cancelled: nothing moved.
  await press(page, page.getByTestId(`file:${to}/c.md`), 700);
  await menu.getByTestId('context:move-to').tap();
  await dialog.getByRole('button', { name: 'Cancel' }).tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId(`file:${to}/c.md`)).toBeVisible();
});

test('the on-screen keyboard (0314): the page fitted to what it leaves seen, its top bar still there, the caret scrolled into view; gone, the page whole again', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `keys-${id}.md`;
  const lines = Array.from({ length: 60 }, (_, i) => `Line ${i} of the tide.`).join('\n\n');
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `${lines}\n\nThe last line.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The last line.');

  // The caret at the end of the text, scrolled to, at the screen's foot.
  const last = editor.locator('p', { hasText: 'The last line.' });
  const height = await page.evaluate(() => innerHeight);
  // (Its foot 100 px above the screen's: brought into view alone, WebKit puts it at the middle, by the keyboard's edge.)
  await last.evaluate((el, foot) => {
    const scroller = el.closest('.editor-scroll')!;
    scroller.scrollTop += el.getBoundingClientRect().bottom - foot;
  }, height - 100);
  await last.tap();
  await page.keyboard.press('End');
  const caret = () => page.evaluate(() => document.getSelection()!.getRangeAt(0).getBoundingClientRect().bottom);

  // A keyboard covering its lower 320 pixels, as iOS has the visual viewport say it: the caret, now, where it will be.
  const covered = 320;
  expect(await caret()).toBeGreaterThan(height - covered);
  await page.evaluate((covered) => {
    const view = window.visualViewport!;
    Object.defineProperty(view, 'height', { configurable: true, get: () => innerHeight - covered });
    view.dispatchEvent(new Event('resize'));
  }, covered);
  await expect(page.locator('html')).toHaveClass(/\bkeyboard\b/);
  await expect.poll(async () => Math.round((await page.locator('#root').boundingBox())!.height)).toBe(height - covered);
  // The top bar still there; the formatting bar (0315) on the keyboard's top; the caret where it can be seen, above it.
  const menuButton = (await page.getByTestId('document-menu-button').boundingBox())!;
  expect(menuButton.y).toBeGreaterThanOrEqual(0);
  const bar = page.getByTestId('format-bar');
  await expect.poll(async () => Math.round(((b) => b.y + b.height)((await bar.boundingBox())!))).toBe(height - covered);
  await expect.poll(caret).toBeLessThanOrEqual(height - covered - 44);

  // Gone: the page whole again.
  await page.evaluate(() => {
    const view = window.visualViewport!;
    delete (view as unknown as { height?: number }).height;
    view.dispatchEvent(new Event('resize'));
  });
  await expect(page.locator('html')).not.toHaveClass(/\bkeyboard\b/);
  await expect.poll(async () => Math.round((await page.locator('#root').boundingBox())!.height)).toBe(height);
});

test('the keyboard where the app says it rests (0717): taken over a visual viewport WebKit left partway, the formatting bar on its top; hidden, the page whole', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `keys-told-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'Harbour lights.\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'Harbour' }).tap();
  const bar = page.getByTestId('format-bar');
  await expect(bar).toBeVisible();
  const height = await page.evaluate(() => innerHeight);
  const barFoot = async () => Math.round(((b) => b.y + b.height)((await bar.boundingBox())!));

  // The visual viewport left as the keyboard was on its way (200 covered), its row of suggestions shown after it: the
  // app says where it came to rest (336 covered), and the bar is on its top, not under it.
  await page.evaluate(() => {
    const view = window.visualViewport!;
    Object.defineProperty(view, 'height', { configurable: true, get: () => innerHeight - 200 });
    view.dispatchEvent(new Event('resize'));
  });
  await expect.poll(barFoot).toBe(height - 200);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('kuraa-keyboard', { detail: { covered: 336 } })));
  await expect.poll(barFoot).toBe(height - 336);
  await expect.poll(async () => Math.round((await page.locator('#root').boundingBox())!.height)).toBe(height - 336);

  // The page scrolled up under the keyboard by the web view (the visual viewport 90 from the top): what the app says is
  // the screen's, the root's foot the page's, so as much less is covered of it, and no gap is left under the bar (0857).
  const keyboardVar = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--keyboard'));
  await page.evaluate(() => {
    const view = window.visualViewport!;
    Object.defineProperty(view, 'offsetTop', { configurable: true, get: () => 90 });
    view.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(keyboardVar).toBe('246px');
  await page.evaluate(() => {
    const view = window.visualViewport!;
    Object.defineProperty(view, 'offsetTop', { configurable: true, get: () => 0 });
    view.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(keyboardVar).toBe('336px');

  // Hidden, as the app says: the page whole again, whatever the visual viewport was left saying.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('kuraa-keyboard', { detail: { covered: 0 } })));
  await expect(page.locator('html')).not.toHaveClass(/\bkeyboard\b/);
  await expect.poll(async () => Math.round((await page.locator('#root').boundingBox())!.height)).toBe(height);
});

test('the formatting bar (0315): on a touch screen while the text is edited, what the keys do a tap away; the keyboard put away, gone; the drawer\'s button there throughout (0994)', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `bar-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'Tidewater rising.\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  const editor = page.getByTestId('editor');
  const bar = page.getByTestId('format-bar');
  const button = (b: string) => bar.getByTestId(`format-bar:${b}`);
  await expect(editor).toContainText('Tidewater rising.');
  // Not edited yet: no bar.
  await expect(bar).toHaveCount(0);

  // The cursor in the text: the bar, its buttons a finger's size; the drawer's button still there, at the page's top
  // left (0994), above the text, not over it.
  await editor.locator('p', { hasText: 'Tidewater' }).tap();
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  const show = (await page.getByTestId('show-navigation').boundingBox())!;
  expect(show.y + show.height).toBeLessThanOrEqual((await editor.boundingBox())!.y + 1);
  for (const b of ['undo', 'bold', 'heading', 'bullets', 'table', 'done']) expect((await button(b).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Nothing selected: Link has nothing to link, and is dimmed.
  await expect(button('link')).toBeDisabled();

  // A word selected, Bold: bold, the button pressed; the text keeps the focus (the keyboard stays up).
  // (Selected as a finger's handles select it: the page's selection, which the editor follows.)
  await page.evaluate(() => {
    const text = [...document.querySelectorAll('[data-testid=editor] p')].find((p) => p.textContent?.startsWith('Tidewater'))!.firstChild!;
    document.getSelection()!.setBaseAndExtent(text, 0, text, 'Tidewater'.length);
  });
  expect(await page.evaluate(() => document.getSelection()!.toString())).toBe('Tidewater');
  await expect(button('link')).toBeEnabled();
  await button('bold').tap();
  await expect(editor.locator('strong')).toHaveText('Tidewater');
  await expect(button('bold')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-testid=editor]') !== null)).toBe(true);

  // A heading, a level smaller at each tap, then a paragraph again.
  await button('heading').tap();
  await expect(editor.locator('h1', { hasText: 'rising' })).toHaveCount(1);
  await button('heading').tap();
  await expect(editor.locator('h2', { hasText: 'rising' })).toHaveCount(1);
  await button('heading').tap();
  await button('heading').tap();
  await expect(editor.locator('h1, h2, h3', { hasText: 'rising' })).toHaveCount(0);
  await expect(button('heading')).toHaveAttribute('aria-pressed', 'false');

  // A bullet list, and off again.
  await button('bullets').tap();
  await expect(editor.locator('ul li')).toContainText('rising');
  // (A moment between, so taking it off is a step of its own to undo: undo takes back what was done close together.)
  await page.waitForTimeout(700);
  await button('bullets').tap();
  await expect(editor.locator('ul')).toHaveCount(0);

  // Undo: the list back.
  await button('undo').tap();
  await expect(editor.locator('ul li')).toContainText('rising');
  await button('bullets').tap();

  // A table; in one, its rows and columns.
  await button('table').tap();
  await expect(editor.locator('table')).toHaveCount(1);
  await editor.locator('table td, table th').first().tap();
  await expect(button('table')).toHaveAttribute('aria-pressed', 'true');
  await button('table').tap();
  await expect(page.getByTestId('table:row-below')).toBeVisible();
  await page.keyboard.press('Escape');

  // The keyboard put away: the text no longer edited, the bar gone, the drawer's button where it was.
  await editor.locator('p', { hasText: 'rising' }).tap();
  await expect(bar).toBeVisible();
  await button('done').tap();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId('show-navigation')).toBeVisible();
});

/**
 * What a finger must hit, on the screen as it is, under 44px either way (0318): each its own target, or its label's
 * (a checkbox in one); a (?) the press reaches from around (14px), and a link in a sentence (12px, 1023). A field drawn inside a box of 44 is 2px short of it.
 */
async function small(page: Page): Promise<string[]> {
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const sel = 'button, a[href], [role=button], [role=menuitem], [role=tab], [role=option], input, select, textarea, summary, .files-tree-row, .files-tree-dir-row';
    const out = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const own = el.getBoundingClientRect();
      if (!own.width || !own.height || own.bottom < 0 || own.top > innerHeight || own.right < 0 || own.left > innerWidth) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0 || el.closest('.ProseMirror, [aria-hidden=true]')) continue;
      // (A label laid out as its parent's grid, `display: contents`, has no box: the field's own.)
      const label = el.closest('label')?.getBoundingClientRect();
      const r = label?.width ? label : own;
      const [across, down] = el.classList.contains('help-tip-button') ? [28, 28] : el.matches('button.link') ? [16, 24] : [0, 0];
      if (r.height + down >= 42 && r.width + across >= 42) continue;
      out.add(`${el.dataset.testid ?? el.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return [...out];
  });
}

test('the formatting bar over the preview (0653, 0717): touched while its room connects, the bar at the foot, typed in at once; the live editor keeps it, not after another touch', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `bar-preview-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'Shoreline ahead.\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  // The host slow to give the room: held back here until released.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/rooms?**', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  const previewed = page.getByTestId('editor-preview');
  const bar = page.getByTestId('format-bar');
  await expect(previewed).toContainText('Shoreline ahead.');
  // Not touched yet: no bar.
  await expect(bar).toHaveCount(0);

  // Touched: the bar at the foot, undo greyed (the room's, not there yet); what is typed goes in the preview.
  await page.getByTestId('editor-preview-text').getByText('Shoreline').tap();
  await expect(bar).toBeVisible();
  await expect(bar.getByTestId('format-bar:undo')).toBeDisabled();
  await page.keyboard.type('Early ');
  await expect(previewed).toContainText('Early');

  // The room there: the live editor takes the typing over, its bar there without another touch.
  release();
  const editor = page.getByTestId('editor');
  await expect(editor).toBeVisible();
  await expect(previewed).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect(bar).toBeVisible();
  await expect(bar.getByTestId('format-bar:undo')).toBeEnabled();
  await page.keyboard.type('Late ');
  await expect(editor).toContainText('Early');
  await expect(editor).toContainText('Late');
});

test('a finger\'s targets (0318): in the drawer, the document\'s menu, the views and search, and Settings, all 44px either way', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `fingers-${id}/note.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'A note.\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);

  await page.getByTestId('show-navigation').tap();
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  expect(await small(page)).toEqual([]);

  // The header's menu of places (0429), and one of yours from it: Into ▾ above it.
  await page.getByTestId('workspace-switcher').tap();
  expect(await small(page)).toEqual([]);
  await page.getByTestId('sidebar-view:library:library').tap();
  await expect(page.getByTestId('sidebar-into')).toBeVisible();
  expect(await small(page)).toEqual([]);
  const open = ((await page.getByTestId('sidebar-into-name').textContent()) ?? '').trim();
  await page.getByTestId('workspace-switcher').tap();
  await page.getByTestId('context-menu').locator('[data-testid^="workspace:"]').filter({ hasText: open }).first().tap();
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await page.getByTestId('sidebar-search').tap();
  expect(await small(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByTestId(`file:${path}`).tap();
  await expect(page.getByTestId('editor')).toContainText('A note.');
  await page.getByTestId('document-menu-button').tap();
  await expect(page.getByTestId('menu-history')).toBeVisible();
  expect(await small(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByTestId('show-navigation').tap();
  // The gear beside the workspace's name (0590; its menu's Settings… before, 0770): on a phone, the list of sections
  // first (0879), a screen of its own, each section a row saying what it is about; no section shown yet.
  await page.getByTestId('sidebar-settings').tap();
  await expect(page.getByTestId('settings-tab-you')).toBeVisible();
  await expect(page.getByTestId('settings-tab-acknowledgments')).toBeVisible();
  await expect(page.getByTestId('settings-tab-you').locator('.settings-tab-about')).toHaveText(/./);
  await expect(page.getByTestId('settings-title')).toBeHidden();
  expect(await small(page)).toEqual([]);
  // A row tapped: its section in the list's place, ‹ Settings at its head; which takes the list back.
  await page.getByTestId('settings-tab-you').tap();
  await expect(page.getByTestId('settings-tab-you')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await expect(page.getByTestId('settings-tab-you')).toBeHidden();
  expect(await small(page)).toEqual([]);
  await page.getByTestId('settings-back').tap();
  await expect(page.getByTestId('settings-tab-you')).toBeVisible();
  await expect(page.getByTestId('settings-title')).toBeHidden();
  // No bar at the foot (1007): Done's is there only while something waits on it.
  await expect(page.getByTestId('settings-close')).toBeHidden();
  // A topic of components' settings (1009).
  await page.getByTestId('settings-tab-editor').tap();
  await expect(page.getByTestId('topic-card-opens-as')).toBeVisible();
  expect(await small(page)).toEqual([]);
  // A finger resting on a menu selects none of its words (1023).
  expect(await page.getByTestId('opens-as-rmarkdown').evaluate((el) => getComputedStyle(el).webkitUserSelect)).toBe('none');
  // A link in a sentence is the words' size, in their line (1023), and pressed from just outside it all the same.
  const link = page.getByTestId('topic-theme');
  await link.scrollIntoViewIfNeeded();
  expect((await link.boundingBox())!.height).toBeLessThan(30);
  expect((await page.locator('.topic-elsewhere').boundingBox())!.height).toBeLessThan(60);
  expect(await link.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top - 8) === el;
  })).toBe(true);
  await page.getByTestId('settings-back').tap();
  // Components' boxes.
  await page.getByTestId('settings-tab-components').tap();
  await expect(page.locator('.component-check').filter({ visible: true }).first()).toBeVisible();
  expect(await small(page)).toEqual([]);
  await page.getByTestId('settings-back').tap();
  await page.getByTestId('settings-tab-host').tap();
  await expect(page.getByTestId('host-settings')).toBeVisible();
  expect(await small(page)).toEqual([]);
  // The × at the top closes it, from a section or the list.
  await page.getByTestId('settings-x').tap();
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
});

/** Whether an event WebKit would send as its own long press begins (`selectstart`, `dragstart`) is turned away, sent on `at` now. */
async function turnedAway(at: Locator, type: 'selectstart' | 'dragstart'): Promise<boolean> {
  return at.evaluate((el, t) => {
    const e = t === 'dragstart' ? new DragEvent(t, { bubbles: true, cancelable: true }) : new Event(t, { bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  }, type);
}

test('the system\'s own menus (1017): a long press\'s once it is no drag, let go or held on; one that moves drags; ⋯ whole, its heading and its foot lines to read', async ({ page }) => {
  // A stand-in for the iPhone's app: each menu asked of it kept, answered with the item whose words are `choose`.
  await page.addInitScript(() => {
    const w = window as unknown as { menus: { items: ({ id: string; label: string } | null)[] }[]; choose: string | null };
    w.menus = [];
    w.choose = null;
    const call = async (service: string, method: string, args: unknown[]) => {
      if (service !== 'popupMenus' || method !== 'show') throw new Error(`Nothing here gives ${service}.${method}.`);
      const menu = args[0] as (typeof w.menus)[number];
      w.menus.push(menu);
      return menu.items.find((i) => i && i.label === w.choose)?.id ?? null;
    };
    Object.defineProperty(window, 'kuraaPlatform', { value: Object.freeze({ report: { popupMenus: '1.4' }, call, on: () => () => undefined }) });
  });
  type Item = { id: string; label: string; line?: string; danger?: boolean; checked?: boolean } | null;
  const menus = () => page.evaluate(() => (window as unknown as { menus: { items: Item[] }[] }).menus.map((m) => m.items));
  const choose = (label: string | null) => page.evaluate((l) => void ((window as unknown as { choose: string | null }).choose = l), label);
  const id = Date.now().toString(36);
  const path = `system-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: System ${id}\n---\n\nBody.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible();
  const box = (await row.boundingBox())!;
  const touch = { pointerType: 'touch', pointerId: 11, isPrimary: true, clientX: box.x + 40, clientY: box.y + box.height / 2 };

  // Let go once it is a menu's: the system's, at once, and the page draws none.
  // (Pressed again until the page has the part that hands them over, which comes after its first screen: its own menu till then.)
  await expect(async () => {
    await row.dispatchEvent('pointerdown', touch);
    await page.waitForTimeout(550);
    const before = (await menus()).length;
    await row.dispatchEvent('pointerup', touch);
    await page.waitForTimeout(100);
    await page.keyboard.press('Escape');
    expect([before, (await menus()).length]).toEqual([0, 1]);
  }).toPass({ timeout: 20_000 });
  await expect(page.getByTestId('context-menu')).toHaveCount(0);
  expect((await menus())[0]!.some((i) => i?.danger)).toBe(true);

  // Held on, still: the system's under the finger, which it then takes (the page's touch cancelled).
  await row.dispatchEvent('pointerdown', touch);
  await expect.poll(async () => (await menus()).length).toBe(2);
  await row.dispatchEvent('pointercancel', touch);

  // Moved once it is a menu's: a drag, and no menu.
  await page.evaluate(() => addEventListener('dragstart', () => document.body.setAttribute('data-dragged', ''), true));
  await row.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(550);
  await row.dispatchEvent('pointermove', { ...touch, clientY: touch.clientY + 24 });
  await expect(page.locator('body')).toHaveAttribute('data-dragged', '');
  await page.waitForTimeout(500);
  expect(await menus()).toHaveLength(2);
  await row.dispatchEvent('pointercancel', touch);

  // ⋯: whole, in its groups; what is chosen done. (The drag put navigation away, for a drop on the page.)
  await page.getByTestId('show-navigation').tap();
  await row.tap();
  await expect(page.locator('h1.editor-title')).toHaveText(`System ${id}`);
  await page.getByTestId('document-menu-button').tap();
  await expect.poll(async () => (await menus()).length).toBe(3);
  await expect(page.getByTestId('document-menu')).toHaveCount(0);
  const whole = (await menus())[2]!;
  expect(whole.find((i) => i?.line === 'heading')?.label).toBe('Show');
  expect(whole.at(-1)).toMatchObject({ line: 'note', label: expect.stringMatching(/^(All changes saved|Saved|Everything|Saving)/) });
  expect(whole.find((i) => i?.danger)?.label).toBe('Delete');
  const settings = whole.find((i) => i && /setting/i.test(i.label))!;
  await choose(settings.label);
  await page.getByTestId('document-menu-button').tap();
  await expect(page.getByTestId('settings-window')).toBeVisible();
});

test('a long press that is a menu\'s is the menu\'s alone (0342): WebKit\'s own (a word selected, a row lifted to drag) turned away, whichever begins first; elsewhere left to it', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `alone-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Alone ${id}\n---\n\nMine to select.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible();
  const menu = page.getByTestId('context-menu');
  const box = (await row.boundingBox())!;
  const touch = { pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: box.x + 40, clientY: box.y + box.height / 2 };

  // Held past the menu's time: the menu; a word selected or the row lifted then, turned away.
  await row.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(600);
  await expect(menu).toBeVisible();
  expect(await turnedAway(row, 'selectstart')).toBe(true);
  expect(await turnedAway(row, 'dragstart')).toBe(true);
  await row.dispatchEvent('pointerup', touch);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // WebKit beginning first (its lift before the menu's time): the menu at once, and the lift turned away.
  await row.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(100);
  expect(await turnedAway(row, 'dragstart')).toBe(true);
  await expect(menu).toBeVisible();
  // No drag begun by the app either (the drawer would be put away, for a drop on the page).
  await expect(row).toBeVisible();
  await row.dispatchEvent('pointerup', touch);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // No press, or one on what has no menu: left to WebKit.
  expect(await turnedAway(row, 'dragstart')).toBe(false);
  await row.tap();
  await page.evaluate(() => {
    const plain = document.createElement('p');
    plain.id = 'plain';
    plain.textContent = 'Words with no menu.';
    plain.style.cssText = 'position: fixed; top: 200px; left: 20px; z-index: 100';
    document.body.append(plain);
  });
  const plain = page.locator('#plain');
  const at = (await plain.boundingBox())!;
  const there = { ...touch, clientX: at.x + 10, clientY: at.y + at.height / 2 };
  await plain.dispatchEvent('pointerdown', there);
  await page.waitForTimeout(100);
  expect(await turnedAway(plain, 'selectstart')).toBe(false);
  await plain.dispatchEvent('pointerup', there);
  await expect(menu).toHaveCount(0);

  // The app's own controls select none of their words and show no callout; what is typed in and the text read do.
  // (The callout is iOS's alone: WebKit here has no -webkit-touch-callout to ask.)
  const style = (l: Locator) => l.evaluate((el) => { const s = getComputedStyle(el); return { select: s.webkitUserSelect || s.userSelect }; });
  expect((await style(page.locator('.tab-strip-tabs').first())).select).toBe('none');
  expect((await style(row)).select).toBe('none');
  expect((await style(page.getByTestId('editor').locator('p', { hasText: 'Mine to select.' }))).select).not.toBe('none');
});

/** A finger drawn on the page from (x0, y0) to (x1, y1), a move a frame, as touch events (Playwright's touchscreen only taps). */
/**
 * A finger drawn from `from` to `to`. `second`: another finger put down beside it halfway, and both lifted at the end;
 * `cancel`: the touch taken by the system at the end (its own gesture), not lifted.
 */
async function swipe(page: Page, from: [number, number], to: [number, number], steps = 8, how: { second?: boolean; cancel?: boolean; held?: number } = {}) {
  await page.evaluate(async ({ from, to, steps, how }) => {
    const target = document.elementFromPoint(from[0], from[1]) ?? document.body;
    const finger = (x: number, y: number, identifier = 3) => ({ identifier, clientX: x, clientY: y, target });
    type Finger = ReturnType<typeof finger>;
    const send = (type: string, touches: Finger[], changed: Finger) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: touches });
      Object.defineProperty(e, 'changedTouches', { value: [changed] });
      target.dispatchEvent(e);
    };
    const frame = () => new Promise((r) => setTimeout(r, 20));
    let second: Finger | null = null;
    const first = finger(from[0], from[1]);
    send('touchstart', [first], first);
    if (how.held) await new Promise((r) => setTimeout(r, how.held));
    for (let i = 1; i <= steps; i++) {
      await frame();
      const at = finger(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
      if (how.second && i === Math.ceil(steps / 2)) {
        second = finger(from[0] + 40, from[1] + 120, 4);
        send('touchstart', [at, second], second);
      }
      send('touchmove', second ? [at, second] : [at], at);
    }
    await frame();
    const last = finger(to[0], to[1]);
    if (how.cancel) send('touchcancel', [], last);
    else send('touchend', second ? [second] : [], last);
    if (second) send('touchend', [], second);
  }, { from, to, steps, how });
}

test('the drawer swiped (0342): drawn out from the left edge, back over it to close; a scroll from the edge, or a short draw, opens nothing', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  const drawer = page.locator('.panes.nav-drawer > .layout-area > *');
  const open = page.locator('.panes.nav-drawer:not(.nav-hidden)');
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await expect(open).toHaveCount(0);
  const { width, height } = page.viewportSize()!;

  // Up the page from the edge: a scroll, not the drawer.
  await swipe(page, [6, height / 2], [10, height / 2 - 200]);
  await expect(open).toHaveCount(0);
  // Drawn a little way and let go: back where it was.
  await swipe(page, [6, height / 2], [70, height / 2], 16);
  await expect(open).toHaveCount(0);
  // Drawn more than half out: open, the page dimmed behind it.
  await swipe(page, [6, height / 2], [width * 0.7, height / 2 + 10]);
  await expect(open).toHaveCount(1);
  await expect(page.getByTestId('nav-scrim')).toBeVisible();
  // The page aside from over it by its width, the drawer itself where it always is (1037).
  const left = (l: Locator) => l.evaluate((el) => Math.round(el.getBoundingClientRect().left));
  const main = page.locator('.pane-centre');
  await expect.poll(async () => (await left(main)) - Math.round((await drawer.boundingBox())!.width)).toBe(0);
  expect(await left(drawer)).toBe(0);

  // Back to the left over it: closed.
  const box = (await drawer.boundingBox())!;
  await swipe(page, [box.x + box.width - 30, height / 2], [10, height / 2]);
  await expect(open).toHaveCount(0);
  await expect(page.getByTestId('show-navigation')).toBeVisible();

  // A swipe given up leaves the drawer as it was, nothing of it left drawn: a second finger put down partway, or the
  // touch taken by the system (its own swipe from the edge) however far it was drawn; open, the same.
  const drawn = async () => (await main.evaluate((el) => el.style.transform + el.style.transition)) + (await drawer.evaluate((el) => el.style.visibility));
  await swipe(page, [6, height / 2], [width * 0.7, height / 2], 8, { second: true });
  await expect(open).toHaveCount(0);
  expect(await drawn()).toBe('');
  await swipe(page, [6, height / 2], [width * 0.7, height / 2], 8, { cancel: true });
  await expect(open).toHaveCount(0);
  expect(await drawn()).toBe('');
  await swipe(page, [6, height / 2], [width * 0.7, height / 2]);
  await expect(open).toHaveCount(1);
  await swipe(page, [box.x + box.width - 30, height / 2], [10, height / 2], 8, { cancel: true });
  await expect(open).toHaveCount(1);
  expect(await drawn()).toBe('');
  await page.getByTestId('nav-scrim').tap({ position: { x: 20, y: height / 2 } });
  await expect(open).toHaveCount(0);

  // The page is under the finger as it is drawn, not only once it is let go of; its text not laid out again.
  const followed = await page.evaluate(async (y) => {
    const on = document.elementFromPoint(6, y)!;
    const main = document.querySelector('.pane-centre')!;
    const send = (type: string, x: number) => {
      const t = { identifier: 5, clientX: x, clientY: y, target: on };
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [t] });
      Object.defineProperty(e, 'changedTouches', { value: [t] });
      on.dispatchEvent(e);
    };
    const at: number[] = [];
    send('touchstart', 6);
    for (const x of [56, 106, 156]) {
      await new Promise((r) => setTimeout(r, 60));
      send('touchmove', x);
      await new Promise((r) => requestAnimationFrame(r));
      at.push(Math.round(main.getBoundingClientRect().left));
    }
    // Held still, then let go of short of half way: back over the drawer.
    await new Promise((r) => setTimeout(r, 60));
    send('touchmove', 107);
    await new Promise((r) => setTimeout(r, 60));
    send('touchmove', 106);
    send('touchend', 106);
    return at;
  }, height / 2);
  expect(followed).toEqual([50, 100, 150]);
  await expect(open).toHaveCount(0);
  await expect.poll(() => left(main)).toBe(0);

  // The grip at the left edge (0994), half way down, saying the drawer is there: pressed, it opens it; gone while it is
  // open, back as it closes. The button that opens it is at the page's top left, level with ⋯ at its top right.
  const grip = page.getByTestId('nav-grip');
  const at = (await grip.boundingBox())!;
  expect(at.x).toBeLessThan(2);
  expect(Math.abs(at.y + at.height / 2 - height / 2)).toBeLessThan(height / 4);
  await grip.tap();
  await expect(open).toHaveCount(1);
  await expect(grip).toBeHidden();
  await page.getByTestId('nav-scrim').tap({ position: { x: 20, y: height / 2 } });
  await expect(open).toHaveCount(0);
  await expect(grip).toBeVisible();
  const show = (await page.getByTestId('show-navigation').boundingBox())!;
  const menu = (await page.getByTestId('document-menu-button').boundingBox())!;
  expect(show.x).toBeLessThan(20);
  expect(Math.abs(show.y - menu.y)).toBeLessThan(2);
  await page.getByTestId('show-navigation').tap();
  await expect(open).toHaveCount(1);
});

test('the drawer swiped out from anywhere on the page (1024): not up or down it, held first, in text being edited or selected, or on what scrolls sideways', async ({ page }) => {
  const path = `swiped-${Date.now().toString(36)}.md`;
  const wide = Array.from({ length: 14 }, (_, i) => `Column number ${i + 1}`);
  const content = `The heron came back.\n\n| ${wide.join(' | ')} |\n|${wide.map(() => '---').join('|')}|\n| ${wide.join(' | ')} |\n\n| a | b |\n|---|---|\n| Narrow | table |\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  const open = page.locator('.panes.nav-drawer:not(.nav-hidden)');
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The heron came back.');
  await expect(open).toHaveCount(0);
  const { width, height } = page.viewportSize()!;
  const middle = async (l: Locator) => {
    const b = (await l.boundingBox())!;
    return [Math.min(b.x + b.width / 2, width / 3), b.y + b.height / 2] as [number, number];
  };
  const shut = async () => {
    await page.getByTestId('nav-scrim').tap({ position: { x: 20, y: height / 2 } });
    await expect(open).toHaveCount(0);
  };

  // On the page's words, not being edited: the drawer, once drawn far enough.
  const words = await middle(editor.getByText('The heron came back.'));
  await swipe(page, words, [words[0] + 60, words[1]], 16);
  await expect(open).toHaveCount(0);
  await swipe(page, words, [width - 5, words[1] + 10]);
  await expect(open).toHaveCount(1);
  await shut();
  // Slanting, more down than a swipe is; or to the left: nothing.
  await swipe(page, words, [words[0] + 200, words[1] + 150]);
  await swipe(page, [width - 20, words[1]], [20, words[1]]);
  await expect(open).toHaveCount(0);
  // Held first: a selection's, or a menu's.
  await swipe(page, words, [width - 5, words[1]], 8, { held: 400 });
  await expect(open).toHaveCount(0);

  // What scrolls sideways, scrolled to its start or not; a table that fits is the page's.
  const tables = editor.locator('table');
  expect(await tables.first().evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(true);
  const table = await middle(tables.first());
  await swipe(page, table, [width - 5, table[1]]);
  await expect(open).toHaveCount(0);
  const narrow = await middle(tables.nth(1).getByText('Narrow'));
  await swipe(page, narrow, [width - 5, narrow[1]]);
  await expect(open).toHaveCount(1);
  await shut();

  // Typed in, the keyboard up (as the iPhone app says it is): a finger there moves the cursor. From the edge, the
  // drawer all the same.
  await editor.getByText('The heron came back.').tap();
  await expect(editor).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('kuraa-keyboard', { detail: { covered: 300 } })));
  await expect(page.locator('html.keyboard')).toHaveCount(1);
  await swipe(page, words, [width - 5, words[1]]);
  await expect(open).toHaveCount(0);
  await swipe(page, [6, words[1]], [width * 0.7, words[1]]);
  await expect(open).toHaveCount(1);
});

test('how the workspace is kept, in Settings (1026): its lists within the part\'s width, a long path cut short, each count beneath its name', async ({ page }) => {
  const folder = `kept-${Date.now().toString(36)}`;
  const name = `${'a-picture-pasted-into-a-document-with-a-long-title-'.repeat(3)}1.png`;
  mkdirSync(join(E2E.dir, folder), { recursive: true });
  writeFileSync(join(E2E.dir, folder, name), png(600, 4000));
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId('sidebar-settings').tap();
  await page.getByTestId('settings-tab-workspace').tap();
  const kept = page.getByTestId('workspace-kept');
  await kept.getByTestId('kept-open').tap();
  const row = kept.locator('.kept-list li', { hasText: '.png' }).filter({ hasText: folder });
  await expect(row).toBeVisible();
  const part = (await kept.boundingBox())!;
  for (const el of await kept.locator('.kept-list li, .kept-list li > *').all()) {
    const b = (await el.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(part.x + part.width);
  }
  const [path, count] = await Promise.all([row.locator('.kept-path').boundingBox(), row.locator('.kept-count').boundingBox()]);
  expect(count!.y).toBeGreaterThanOrEqual(path!.y + path!.height - 1);
  await kept.getByTestId('kept-files').scrollIntoViewIfNeeded();
});

test('a (?) on a phone (1108): a sheet at the window\'s foot, closed by its handle or beside it, Settings still open behind', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId('sidebar-settings').tap();
  await page.getByTestId('settings-tab-components').tap();
  const tip = page.getByTestId('settings-window').getByTestId('help-tip').filter({ visible: true }).first();
  await tip.scrollIntoViewIfNeeded();
  await tip.tap();
  const sheet = page.getByTestId('help-tip-sheet');
  await expect(sheet).toContainText(/\w+/);
  const [box, size] = [(await sheet.boundingBox())!, page.viewportSize()!];
  expect(Math.round(box.width)).toBe(size.width);
  expect(Math.round(box.y + box.height)).toBe(size.height);
  await expect(page.getByTestId('help-tip-text')).toHaveCount(0);
  await sheet.locator('.window-sheet-grab').tap();
  await expect(sheet).toHaveCount(0);
  await tip.tap();
  await expect(sheet).toBeVisible();
  await page.touchscreen.tap(size.width / 2, 20);
  await expect(sheet).toHaveCount(0);
  await expect(tip).toBeVisible();
});

test('the browser\'s Back in Settings on a phone (1149): a section back to the list of them, then Settings closed', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId('sidebar-settings').tap();
  const list = page.getByTestId('settings-tab-you');
  await list.tap();
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await page.goBack();
  await expect(list).toBeVisible();
  await expect(page.getByTestId('settings-title')).toBeHidden();
  // In and out again: as many steps back as pages gone into.
  await list.tap();
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await page.goBack();
  await expect(list).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
});

test('back in Settings by a swipe (0992): drawn in from the left edge, a section back to the list and a component\'s page back to its section; a short draw or a scroll does nothing, and the drawer behind is left as it was', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  const drawerOpen = page.locator('.panes.nav-drawer:not(.nav-hidden)');
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId('sidebar-settings').tap();
  // The drawer behind as Settings left it: a swipe in Settings neither opens nor closes it.
  const behind = await drawerOpen.count();
  const { width, height } = page.viewportSize()!;
  const list = page.getByTestId('settings-tab-you');

  // The list of sections: no ‹ to go back by, so a swipe from the edge does nothing (nor opens the drawer behind).
  await expect(list).toBeVisible();
  await swipe(page, [6, height / 2], [width * 0.7, height / 2]);
  await expect(list).toBeVisible();
  await expect(drawerOpen).toHaveCount(behind);

  // A section: a short draw puts it back, a scroll from the edge is a scroll; drawn far in, the list again.
  await list.tap();
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await swipe(page, [6, height / 2], [40, height / 2], 16);
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await swipe(page, [6, height / 2], [10, height / 2 - 200]);
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  // A second finger put down partway: given up, the page slid back where it was.
  await swipe(page, [6, height / 2], [width * 0.6, height / 2], 8, { second: true });
  await expect(page.getByTestId('settings-title')).toHaveText('You');
  await expect.poll(() => page.locator('dialog.modal-backdrop[open] > *').first().evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
  await swipe(page, [6, height / 2], [width * 0.6, height / 2]);
  await expect(list).toBeVisible();
  await expect(page.getByTestId('settings-title')).toBeHidden();
  await expect(drawerOpen).toHaveCount(behind);

  // A component's page, a level further in: back to Components, then to the list.
  await page.getByTestId('settings-tab-components').tap();
  await page.locator('[data-testid^="open-component-"]').filter({ visible: true }).first().tap();
  await expect(page.getByTestId('subpanel-back')).toBeVisible();
  await swipe(page, [6, height / 2], [width * 0.6, height / 2]);
  await expect(page.getByTestId('subpanel-back')).toHaveCount(0);
  await expect(page.getByTestId('settings-back')).toBeVisible();
  await swipe(page, [6, height / 2], [width * 0.6, height / 2]);
  await expect(list).toBeVisible();
  await expect(drawerOpen).toHaveCount(behind);
});

test('the formatting bar in a folder\'s documents as one text (0342): at the pane\'s foot, not the document\'s, and for the one edited', async ({ page }) => {
  const folder = `bar-onetext-${Date.now().toString(36)}`;
  for (const [f, title, body] of [['a', 'Arrival', 'We came by sea.'], ['b', 'Boats', 'Little ones in the harbour.']] as const) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/${f}.md`, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`folder:${folder}`).tap();
  await page.getByTestId('cork-view:onetext:text').tap();
  const a = page.getByTestId(`one-text:${folder}/a.md`);
  const b = page.getByTestId(`one-text:${folder}/b.md`);
  await expect(b).toContainText('Little ones in the harbour.');
  const bar = page.getByTestId('format-bar');
  await expect(bar).toHaveCount(0);

  // The cursor in the second's text: the bar, at the foot of the pane, not inside the document.
  await b.locator('p', { hasText: 'Little ones' }).tap();
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => el.parentElement?.classList.contains('pane-body') && !el.closest('[data-onetext]'))).toBe(true);
  const pane = (await page.locator('.pane-body', { has: bar }).boundingBox())!;
  const at = (await bar.boundingBox())!;
  expect(Math.abs(at.y + at.height - (pane.y + pane.height))).toBeLessThan(2);
  await expect(page.getByTestId('show-navigation')).toBeVisible();

  // Its buttons act on the document edited: a word made bold there, the other untouched.
  await page.evaluate((path) => {
    const p = [...document.querySelectorAll(`[data-path="${path}"] .ProseMirror p`)].find((x) => x.textContent?.startsWith('Little'))!.firstChild!;
    document.getSelection()!.setBaseAndExtent(p, 0, p, 'Little'.length);
  }, `${folder}/b.md`);
  await bar.getByTestId('format-bar:bold').tap();
  await expect(b.locator('strong')).toHaveText('Little');
  await expect(a.locator('strong')).toHaveCount(0);

  // Done: gone.
  await bar.getByTestId('format-bar:done').tap();
  await expect(bar).toHaveCount(0);
});

test('a menu on a touch screen (0343): a finger put down elsewhere closes it and does nothing more there; a long press elsewhere opens what is there\'s', async ({ page }) => {
  const id = Date.now().toString(36);
  const [a, b] = [`menu-a-${id}.md`, `menu-b-${id}.md`];
  for (const [p, title] of [[a, 'Ash'], [b, 'Birch']] as const) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: `---\ntitle: ${title} ${id}\n---\n\nThe ${title} text.\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  const rowA = page.getByTestId(`file:${a}`);
  const rowB = page.getByTestId(`file:${b}`);
  await expect(rowB).toBeVisible();
  const menu = page.getByTestId('context-menu');

  // A tap elsewhere: the menu gone at once, and the file tapped not opened (the drawer still there).
  await press(page, rowA, 700);
  await expect(menu).toBeVisible();
  await press(page, rowB, 60);
  await expect(menu).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.getByTestId(`tab:${b}`)).toHaveCount(0);
  await expect(rowB).toBeVisible();

  // A long press elsewhere: the first menu gone, the other's open, where the finger is.
  await press(page, rowA, 700);
  await expect(menu).toBeVisible();
  await press(page, rowB, 700);
  await expect(menu).toHaveCount(1);
  await expect(menu).toBeVisible();
  const row = (await rowB.boundingBox())!;
  // (Below the finger, or above it where there is no room below.)
  const box = (await menu.boundingBox())!;
  const finger = row.y + row.height / 2;
  expect(Math.min(Math.abs(box.y - finger), Math.abs(box.y + box.height - finger))).toBeLessThan(24);

  // Closed by a tap, the next tap is a tap again: the file opened.
  await press(page, rowA, 60);
  await expect(menu).toHaveCount(0);
  await rowB.tap();
  await expect(page.getByTestId('editor')).toContainText('The Birch text.');
});

test('tabs where one pane is seen at a time (0343, 0406): none with one, as on a computer; a file\'s menu offers a new tab and nothing beside; then ＋ a new document in a new tab, held a file chosen for one (0352); two panes joined into one (0443)', async ({ page }) => {
  const id = Date.now().toString(36);
  const [a, b, c, d] = [`tabs-a-${id}.md`, `tabs-b-${id}.md`, `tabs-c-${id}.md`, `tabs-d-${id}.md`];
  for (const [p, title] of [[a, 'Alder'], [b, 'Beech'], [c, 'Cedar'], [d, 'Dogwood']] as const) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: `---\ntitle: ${title} ${id}\n---\n\nThe ${title} text.\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${a}`).tap();
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The Alder text.');

  // One tab: no strip (0406).
  const strip = page.locator('.pane-group.active .tab-strip');
  const tabs = page.locator('.pane-group.active [role="tab"]');
  await expect(strip).toBeHidden();

  // A file's menu: a new tab, nothing beside; the strip shown then, a finger's height, ＋ at its right.
  const menu = page.getByTestId('context-menu');
  await page.getByTestId('show-navigation').tap();
  await press(page, page.getByTestId(`file:${b}`), 700);
  await expect(menu.getByTestId('context:open-in-tab')).toBeVisible();
  await expect(menu.getByTestId('context:open-to-side')).toHaveCount(0);
  await menu.getByTestId('context:open-in-tab').tap();
  await expect(strip).toBeVisible();
  await expect(tabs).toHaveCount(2);
  await expect(page.getByTestId(`tab:${b}`)).toHaveAttribute('aria-selected', 'true');
  expect((await strip.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // ＋ (0352): a new document, blank, in a tab of its own, shown; no list to choose from.
  const plus = page.locator('.pane-group.active').getByTestId('tab-new');
  await plus.tap();
  await expect(tabs).toHaveCount(3);
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('files-list')).toHaveCount(0);
  await expect(editor).not.toContainText('The Beech text.');
  await expect(page.getByTestId(`tab:${b}`)).toHaveAttribute('aria-selected', 'false');

  // ＋ held: a file chosen, in a tab of its own, shown.
  await press(page, plus, 700);
  await page.getByTestId(`files-list:${c}`).tap();
  await expect(page.getByTestId(`tab:${c}`)).toHaveAttribute('aria-selected', 'true');
  await expect(editor).toContainText('The Cedar text.');
  const open = await tabs.count();
  expect(open).toBeGreaterThanOrEqual(3);

  // A file's menu for one already open: its tab shown.
  await page.getByTestId('show-navigation').tap();
  await press(page, page.getByTestId(`file:${a}`), 700);
  await menu.getByTestId('context:open-in-tab').tap();
  await expect(page.getByTestId(`tab:${a}`)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs).toHaveCount(open);

  // A tab's menu: nothing beside either.
  await press(page, page.getByTestId(`tab:${b}`), 700);
  await expect(menu.getByTestId('tab-menu:close')).toBeVisible();
  await expect(menu.getByTestId('tab-menu:split-right')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Two panes, opened where there was room (0443): narrow again, one, the other's tabs among its own, what was shown
  // still shown; room again, two again.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1200, height: 800 });
  // With room, the only pane's tabs move into the window's row (0514): held once there, not while they move.
  await expect(page.getByTestId('window-row').getByTestId(`tab:${b}`)).toBeVisible();
  await press(page, page.getByTestId(`tab:${b}`), 700);
  await menu.getByTestId('tab-menu:split-right').tap();
  await expect(page.getByTestId('pane')).toHaveCount(2);
  // The pane beside made the one worked in (it opens keeping the first so), and Dogwood opened there.
  const besidePane = page.getByTestId('pane').nth(1);
  await besidePane.getByTestId('editor').tap();
  await expect(besidePane).toHaveAttribute('data-active', 'true');
  await page.getByTestId(`file:${d}`).tap();
  await expect(page.locator('.pane-group.active').getByTestId('editor')).toContainText('The Dogwood text.');
  await page.getByTestId(`tab:${a}`).tap();
  await page.setViewportSize(size);
  await expect(page.getByTestId('pane')).toHaveCount(1);
  await expect(tabs).toHaveCount(open + 1);
  await expect(page.getByTestId(`tab:${a}`)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('pane-close')).toHaveCount(0);
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.getByTestId('pane')).toHaveCount(2);
  await expect(page.locator('.pane-group:not(.active)').getByTestId('editor')).toContainText('The Dogwood text.');
});

test('the sidebar opened over a document stays as someone renames that document elsewhere (1125)', async ({ page }) => {
  const id = Date.now().toString(36);
  const [path, to, other] = [`stays-${id}.md`, `stayed-${id}.md`, `stay-other-${id}.md`];
  for (const p of [path, other]) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: `---\ntitle: ${p}\n---\n\nThe tide was out, says ${p}.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  await expect(page.getByTestId('editor')).toContainText(`says ${path}`);
  await page.getByTestId('show-navigation').tap();
  // (The grip at the edge is there only while the sidebar is not.)
  const grip = page.getByTestId('nav-grip');
  await expect(grip).toBeHidden();
  expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: path, to }) })).status).toBe(200);
  // Followed in the list, and the list still there to choose from.
  await expect(page.getByTestId(`file:${to}`)).toBeVisible();
  await page.waitForTimeout(600);
  await expect(grip).toBeHidden();
  // Another chosen from it: it goes, as ever.
  await page.getByTestId(`file:${other}`).tap();
  await expect(page.getByTestId('editor')).toContainText(`says ${other}`);
  await expect(grip).toBeVisible();
});

test('three comments on one paragraph each open where they are tapped (1125): their marks are as far apart as they are tall', async ({ page }) => {
  const by = { name: 'Toucher', email: 't@example.org', color: '#3366aa' };
  expect((await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
  try {
    const path = `three-${Date.now().toString(36)}.md`;
    const content = '---\ntitle: Three comments\n---\n\nAlpha came first, bravo after it, and charlie last.\n\nThe end.\n';
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
    await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
    await page.getByTestId('show-navigation').tap();
    await page.getByTestId(`file:${path}`).tap();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('The end.');
    const marks = page.getByTestId('feature-mark');
    const words = ['Alpha', 'bravo', 'charlie'];
    for (const [i, word] of words.entries()) {
      await editor.locator('p', { hasText: 'The end.' }).tap();
      await editor.locator('p', { hasText: word }).evaluate((p, w) => {
        const texts = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        let text = texts.nextNode()!;
        while (!text.textContent!.includes(w)) text = texts.nextNode()!;
        const from = text.textContent!.indexOf(w);
        document.getSelection()!.setBaseAndExtent(text, from, text, from + w.length);
      }, word);
      await page.getByTestId('format-bar').getByTestId('annotations-comment').tap();
      await expect(page.getByTestId('comment-box')).toBeVisible();
      await page.keyboard.type(`About ${word}`);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('comment-box')).toHaveCount(0);
      await expect(marks).toHaveCount(i + 1);
    }
    // None over another: what is at a mark's middle, and near its foot, is that mark.
    const boxes = await marks.evaluateAll((all) => all.map((m) => {
      const r = m.getBoundingClientRect();
      const at = (y: number) => m.contains(document.elementFromPoint(r.left + r.width / 2, y));
      return { height: r.height, middle: at(r.top + r.height / 2), foot: at(r.bottom - 4), top: at(r.top + 4) };
    }));
    expect(boxes).toEqual(words.map(() => ({ height: 44, middle: true, foot: true, top: true })));
  } finally {
    await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on: false, by }) });
  }
});

test('a document on a phone never scrolls sideways (0343): a wide table scrolls on its own, a comment\'s mark is inside the page, what is done with a selection is in the formatting bar; a folder\'s text has a narrow page\'s margins', async ({ page }) => {
  const by = { name: 'Toucher', email: 't@example.org', color: '#3366aa' };
  const turn = async (on: boolean) => {
    for (const f of ['annotations', 'coding']) expect((await api(`/api/features/${f}`, { method: 'PATCH', body: JSON.stringify({ on, by }) })).status).toBe(200);
  };
  await turn(true);
  try {
    const id = Date.now().toString(36);
    const folder = `wide-${id}`;
    const body = `---\ntitle: Wide ${id}\n---\n\nAfter the flood, I never trusted the council. Nobody came for us, not that week, nor the one after it.\n\n| One | Two | Three | Four | Five | Six |\n|---|---|---|---|---|---|\n| alpha beta | gamma delta | epsilon zeta | eta theta | iota kappa | lambda mu |\n\nThe end.\n`;
    for (const p of [`${folder}.md`, `${folder}/a.md`, `${folder}/b.md`]) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content: body }) })).status).toBe(201);
    await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
    await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
    await page.getByTestId('show-navigation').tap();
    await page.getByTestId(`file:${folder}.md`).tap();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('The end.');

    // A passage selected while the text is edited: Comment and Code in the bar, nothing over the text.
    await editor.locator('p', { hasText: 'The end.' }).tap();
    await editor.locator('p', { hasText: 'council' }).evaluate((p) => document.getSelection()!.setBaseAndExtent(p.firstChild!, 0, p.firstChild!, 'After the flood'.length));
    const bar = page.getByTestId('format-bar');
    await expect(bar.getByTestId('annotations-comment')).toBeVisible();
    await bar.getByTestId('annotations-comment').tap();
    await expect(page.getByTestId('comment-box')).toBeVisible();
    await page.keyboard.type('Which flood?');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('comment-box')).toHaveCount(0);
    const mark = page.getByTestId('feature-mark');
    await expect(mark).toBeVisible();

    // Nothing reaches past the page's edge: its mark inside, the table scrolling on its own.
    const scroller = editor.locator('xpath=ancestor::div[contains(@class, "editor-scroll")][1]');
    const fits = await scroller.evaluate((s) => {
      const right = s.getBoundingClientRect().right;
      const past = [...s.querySelectorAll<HTMLElement>('*')].filter((e) => !e.closest('table') && e.getBoundingClientRect().right > right + 0.5);
      return { right, past: past.map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${Math.round(e.getBoundingClientRect().right)}`), overflow: getComputedStyle(s).overflowX };
    });
    expect(fits.past).toEqual([]);
    expect(fits.overflow).toBe('hidden');
    const m = (await mark.boundingBox())!;
    expect(m.x + m.width).toBeLessThanOrEqual(fits.right);
    const table = await editor.locator('table').evaluate((t) => ({ client: t.clientWidth, scroll: t.scrollWidth, right: t.getBoundingClientRect().right, overflow: getComputedStyle(t).overflowX }));
    expect(table.scroll).toBeGreaterThan(table.client);
    expect(table.overflow).toBe('auto');
    expect(table.right).toBeLessThanOrEqual(fits.right);

    // The folder as one text: its documents' margins a narrow page's, not a wide one's.
    await page.getByTestId('show-navigation').tap();
    await page.getByTestId(`folder:${folder}`).tap();
    await page.getByTestId('cork-view:onetext:text').tap();
    const doc = page.getByTestId(`one-text:${folder}/b.md`);
    await expect(doc).toContainText('The end.');
    // The live editor, not the preview drawn while it opens (which has the text too, and a mount of its own).
    await expect(doc.getByTestId('editor-preview')).toHaveCount(0);
    expect(await doc.locator('.editor-mount').evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('18px');
  } finally {
    await turn(false);
  }
});

test('on a phone, a selection leaves the margin as it is, and codes work as comments do (0987): no ＋ beside it, no line wrapped again; a coded passage tinted, a # at it opening a card that names its code and removes it, with the comments there (1150); tinted in a wide window too', async ({ page }) => {
  const by = { name: 'Toucher', email: 't@example.org', color: '#3366aa' };
  const turn = async (on: boolean) => {
    for (const f of ['annotations', 'coding']) expect((await api(`/api/features/${f}`, { method: 'PATCH', body: JSON.stringify({ on, by }) })).status).toBe(200);
  };
  await turn(true);
  try {
    const id = Date.now().toString(36);
    const file = `codes-${id}.md`;
    const body = `---\ntitle: Codes ${id}\n---\n\nAfter the flood, I never trusted the council again. Nobody came for us, not that week, nor the one after it, nor any week of that long wet winter.\n\nThe end.\n`;
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: file, content: body }) })).status).toBe(201);
    await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
    await page.getByTestId('show-navigation').tap();
    await page.getByTestId(`file:${file}`).tap();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('The end.');
    const para = editor.locator('p', { hasText: 'council' });
    const mount = editor.locator('xpath=ancestor-or-self::div[contains(@class, "editor-mount")][1]');
    const before = { padding: await mount.evaluate((e) => getComputedStyle(e).paddingRight), height: (await para.boundingBox())!.height };

    // A passage selected while the text is edited: Comment and Code in the bar; nothing in the margin, the lines as they were.
    await editor.locator('p', { hasText: 'The end.' }).tap();
    await para.evaluate((p) => document.getSelection()!.setBaseAndExtent(p.firstChild!, 0, p.firstChild!, 'After the flood'.length));
    const bar = page.getByTestId('format-bar');
    await expect(bar.getByTestId('annotations-code')).toBeVisible();
    await expect(page.getByTestId('comment-new')).toHaveCount(0);
    expect(await mount.evaluate((e) => getComputedStyle(e).paddingRight)).toBe(before.padding);
    expect((await para.boundingBox())!.height).toBe(before.height);

    // Coded: the passage tinted in its code's colour, a # at it in the margin, no tag squeezed there.
    const code = `Distrust ${id}`;
    await bar.getByTestId('annotations-code').tap();
    const box = page.getByTestId('codebox');
    await expect(box).toBeVisible();
    await page.keyboard.type(code);
    await page.keyboard.press('Enter');
    await expect(box).toHaveCount(0);
    const mark = page.getByTestId('coded-mark');
    await expect(mark).toHaveText('#');
    await expect(page.getByTestId('feature-tag')).toHaveCount(0);
    await expect(editor.locator('.coding-coded', { hasText: 'After the flood' })).toHaveCount(1);

    // The mark tapped: a card naming the code and who coded it; Remove takes the coding away, the card and the mark with it.
    await mark.tap();
    const card = page.getByTestId('code-card');
    await expect(card).toBeVisible();
    await expect(card.getByTestId('code-card-code')).toContainText(code);
    await expect(card).toContainText('Coded by you');
    await expect(editor.locator('.coding-coded-hover', { hasText: 'After the flood' })).toHaveCount(1);
    await expect(card.getByTestId('comments-beside')).toHaveCount(0);
    await mark.tap();
    await expect(card).toHaveCount(0);

    // A comment on part of the passage: the codes' card has it, a way to answer it there; its own card has the codes.
    await editor.locator('p', { hasText: 'The end.' }).tap();
    await para.evaluate((p) => {
      const words = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const first = words.nextNode()!;
      document.getSelection()!.setBaseAndExtent(first, 0, first, 'After'.length);
    });
    await bar.getByTestId('annotations-comment').tap();
    await page.getByTestId('comment-box-text').fill('Which flood?');
    await page.getByTestId('comment-box-text').press('Enter');
    await expect(page.getByTestId('comment-box')).toHaveCount(0);
    await mark.tap();
    await expect(card.getByTestId('comments-beside')).toContainText('Which flood?');
    await card.getByTestId('comments-beside-open').tap();
    await expect(card).toHaveCount(0);
    const thread = page.getByTestId('comment-thread');
    await expect(thread.getByTestId('thread-comment')).toContainText('Which flood?');
    await expect(thread.getByTestId('codes-beside')).toContainText(code);
    await page.keyboard.press('Escape');
    await expect(thread).toHaveCount(0);

    // As wide as a tablet (1150): the code by its name in the margin, the passage still tinted, as nothing is pointed at.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect(page.getByTestId('feature-tag')).toContainText(code);
    await expect(editor.locator('.coding-coded', { hasText: 'After' }).first()).toBeVisible();
    await page.setViewportSize(size);

    await mark.tap();
    await card.getByTestId('code-remove').tap();
    await expect(card).toHaveCount(0);
    await expect(mark).toHaveCount(0);
    await expect(editor.locator('.coding-coded')).toHaveCount(0);
  } finally {
    await turn(false);
  }
});

/** A PNG of one colour, `width` by `height` (as image-files.spec.ts makes them). */
function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x5a)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}

/** Two fingers on `at`'s middle, `from` pixels apart, drawn to `to` apart (a pinch out, or in), across: as WebKit sends them. */
async function pinch(at: Locator, from: number, to: number, steps = 8) {
  await at.evaluate(async (el, { from, to, steps }) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const target = document.elementFromPoint(cx, cy) ?? el;
    const fingers = (d: number) => [
      { identifier: 11, clientX: cx - d / 2, clientY: cy, target },
      { identifier: 12, clientX: cx + d / 2, clientY: cy, target },
    ];
    const send = (type: string, d: number, ended = false) => {
      const t = fingers(d);
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: ended ? [] : t });
      Object.defineProperty(e, 'targetTouches', { value: ended ? [] : t });
      Object.defineProperty(e, 'changedTouches', { value: t });
      target.dispatchEvent(e);
    };
    const frame = () => new Promise((r) => setTimeout(r, 20));
    send('touchstart', from);
    for (let i = 1; i <= steps; i++) {
      await frame();
      send('touchmove', from + ((to - from) * i) / steps);
    }
    await frame();
    send('touchend', to, true);
  }, { from, to, steps });
}

test('a sheet drawn down by its head closes (0345); a short draw puts it back; a dialog is above the keyboard', async ({ page }) => {
  const id = Date.now().toString(36);
  const path = `sheet-${id}.md`;
  const other = `sheet-other-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Sheet ${id}\n---\n\nUnder the sheet.\n` }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: other, content: `---\ntitle: Other ${id}\n---\n\nBeside the sheet.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  await expect(page.getByTestId('editor')).toContainText('Under the sheet.');

  // History, a side panel: a sheet at a phone's width.
  const open = async () => {
    await page.getByTestId('document-menu-button').tap();
    await page.getByTestId('menu-history').tap();
  };
  await open();
  const sheet = page.getByTestId('feature-panel-history-surface:history');
  await expect(sheet).toBeVisible();
  const head = (await sheet.getByTestId('panel-head').boundingBox())!;
  const x = head.x + head.width / 3;
  const y = head.y + head.height / 2;

  // Drawn down a little: back where it was.
  await swipe(page, [x, y], [x, y + 40]);
  await page.waitForTimeout(400);
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.style.transform)).toBe('');

  // Drawn down past a third of it: closed.
  const tall = (await sheet.boundingBox())!.height;
  await swipe(page, [x, y], [x, y + tall * 0.6]);
  await expect(sheet).toHaveCount(0);

  // A dialog with the keyboard up: in what the keyboard leaves seen (the tabs' ＋ held, 0352). The tabs, and their ＋,
  // are shown once there are two (0406): a second from a file's menu.
  await page.getByTestId('show-navigation').tap();
  await press(page, page.getByTestId(`file:${other}`), 700);
  await page.getByTestId('context-menu').getByTestId('context:open-in-tab').tap();
  await expect(page.locator('.pane-group.active [role="tab"]')).toHaveCount(2);
  await press(page, page.locator('.pane-group.active').getByTestId('tab-new'), 700);
  const dialog = page.getByTestId('files-list');
  await expect(dialog).toBeVisible();
  const height = await page.evaluate(() => innerHeight);
  const covered = 360;
  await page.evaluate((covered) => {
    const view = window.visualViewport!;
    Object.defineProperty(view, 'height', { configurable: true, get: () => innerHeight - covered });
    view.dispatchEvent(new Event('resize'));
  }, covered);
  await expect(page.locator('html')).toHaveClass(/\bkeyboard\b/);
  await expect.poll(async () => ((b) => b.y + b.height)((await dialog.boundingBox())!)).toBeLessThanOrEqual(height - covered);
  await page.evaluate(() => {
    const view = window.visualViewport!;
    delete (view as unknown as { height?: number }).height;
    view.dispatchEvent(new Event('resize'));
  });
});

test('a pinch zooms an image and a PDF, each its own (0345); the page itself is not zoomed by one', async ({ page }) => {
  const id = Date.now().toString(36);
  const image = `pinch-${id}.png`;
  const pdf = `pinch-${id}.pdf`;
  writeFileSync(join(E2E.dir, image), png(800, 600));
  writeFileSync(join(E2E.dir, pdf), tinyPdf('Pinched in winter'));
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe('pan-x pan-y');

  // The image: fitted, then drawn apart to twice as far, about twice as large.
  await page.getByTestId('show-navigation').tap();
  await expect(page.getByTestId(`file:${image}`)).toBeVisible({ timeout: 15_000 });
  await page.getByTestId(`file:${image}`).tap();
  const zoom = page.getByTestId('image-file-zoom');
  // Fitted once its pane is measured: till then its zoom reads 100% (fitZoom's 1 for a box of no size), and an
  // 800-pixel image in a phone's pane is fitted smaller than that.
  await expect.poll(async () => parseInt((await zoom.textContent()) ?? '', 10)).toBeLessThan(100);
  const fitted = parseInt((await zoom.textContent())!, 10);
  await pinch(page.getByTestId('image-file-pane'), 80, 160);
  await expect.poll(async () => parseInt((await zoom.textContent())!, 10)).toBeGreaterThan(fitted * 1.6);
  await expect(page.getByTestId('image-file-fit')).toHaveAttribute('aria-pressed', 'false');

  // The PDF: to the width, then drawn apart: larger, drawn again, no longer to the width.
  await page.getByTestId('show-navigation').tap();
  await expect(page.getByTestId(`file:${pdf}`)).toBeVisible({ timeout: 15_000 });
  await page.getByTestId(`file:${pdf}`).tap();
  const view = page.getByTestId('pdf-view');
  const fit = page.getByTestId('shown-file').getByRole('button', { name: 'Fit width' });
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  const canvas = view.locator('.format-pdf-page canvas').first();
  await expect(canvas).toBeVisible();
  const before = (await canvas.boundingBox())!.width;
  await pinch(view.locator('.format-pdf-pages'), 80, 160);
  await expect(fit).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await view.locator('.format-pdf-page canvas').first().boundingBox())?.width ?? 0).toBeGreaterThan(before * 1.6);
  // Its pages no longer scaled for the pinch, but drawn again.
  expect(await view.locator('.format-pdf-pages').evaluate((el) => el.style.transform)).toBe('');
});

/** A finger held on `from` till its menu opens, drawn to (x, y) in `steps` moves, and let go there (or the touch cancelled). */
async function holdAndDraw(page: Page, from: Locator, x: number, y: number, how: { steps?: number; cancel?: boolean } = {}) {
  const box = (await from.boundingBox())!;
  const start = { x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2 };
  const touch = { pointerType: 'touch', pointerId: 11, isPrimary: true, clientX: start.x, clientY: start.y };
  await from.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(600);
  await expect(page.getByTestId('context-menu')).toBeVisible();
  const steps = how.steps ?? 8;
  for (let i = 1; i <= steps; i++) {
    await from.dispatchEvent('pointermove', { ...touch, clientX: start.x + ((x - start.x) * i) / steps, clientY: start.y + ((y - start.y) * i) / steps });
    await page.waitForTimeout(30);
  }
  await from.dispatchEvent(how.cancel ? 'pointercancel' : 'pointerup', { ...touch, clientX: x, clientY: y });
}

test('held and then moved, a row is dragged (0347): its menu gone, a copy following the finger, dropped where let go; the drawer still there, nothing opened; cancelled, nothing moved', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `ord-${id}`;
  for (const name of ['a', 'b', 'c']) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/${name}.md`, content: `---\ntitle: Row ${name}\n---\n\nRow ${name}'s words.\n` }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  const row = (name: string) => page.getByTestId(`file:${folder}/${name}.md`);
  await expect(row('c')).toBeVisible();
  // In the screen: earlier specs' folders may fill the drawer above this one, and a point below the screen is no row's.
  await row('c').scrollIntoViewIfNeeded();
  const order = () => page.locator(`li[data-path^="${folder}/"]`).evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.path!.split('/').pop()));
  expect(await order()).toEqual(['a.md', 'b.md', 'c.md']);
  const menu = page.getByTestId('context-menu');
  const ghost = page.locator('.touch-drag-ghost');

  // Held on a, its menu open; drawn down to c's lower edge: the menu gone, a copy of the row under the finger.
  const c = (await row('c').boundingBox())!;
  const box = (await row('a').boundingBox())!;
  const touch = { pointerType: 'touch', pointerId: 12, isPrimary: true, clientX: box.x + 40, clientY: box.y + box.height / 2 };
  const end = c.y + c.height - 3;
  await row('a').dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(600);
  await expect(menu).toBeVisible();
  for (let i = 1; i <= 6; i++) {
    await row('a').dispatchEvent('pointermove', { ...touch, clientY: touch.clientY + ((end - touch.clientY) * i) / 6 });
    await page.waitForTimeout(30);
  }
  await expect(menu).toHaveCount(0);
  await expect(ghost).toHaveCount(1);
  const g = (await ghost.boundingBox())!;
  expect(Math.abs(g.y + g.height / 2 - end)).toBeLessThan(box.height);
  // Let go there: after c, and kept so; the copy gone; nothing opened, the drawer still there.
  await row('a').dispatchEvent('pointerup', { ...touch, clientY: end });
  await row('a').dispatchEvent('click', { clientX: touch.clientX, clientY: end });
  await expect.poll(order).toEqual(['b.md', 'c.md', 'a.md']);
  await expect(ghost).toHaveCount(0);
  await expect(page.locator('.touch-dragged')).toHaveCount(0);
  await expect(menu).toHaveCount(0);
  await expect(row('a')).toBeVisible();
  await expect(page.getByTestId('editor')).not.toContainText("Row a's words.");

  // Drawn up above b and the touch cancelled (the system took it): nothing moved.
  const b = (await row('b').boundingBox())!;
  await holdAndDraw(page, row('c'), b.x + 40, b.y + 3, { cancel: true });
  await expect(ghost).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await order()).toEqual(['b.md', 'c.md', 'a.md']);

  // Moved only a little after the menu opened: no drag, the menu still there.
  const a = (await row('a').boundingBox())!;
  await holdAndDraw(page, row('a'), a.x + Math.min(a.width / 2, 60) + 4, a.y + a.height / 2, { steps: 1 });
  await expect(menu).toBeVisible();
  await expect(ghost).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Drawn up to b's top edge and let go: above it.
  await holdAndDraw(page, row('a'), b.x + 40, b.y + 3);
  await expect.poll(order).toEqual(['a.md', 'b.md', 'c.md']);
});

test('the page alone left on a touch screen (0349): Done at its upper right, where the ⋯ was; a sheet leaves the sidebar\'s button at the top (0994); the shortcuts\' help no wider than the screen', async ({ page }) => {
  const id = Date.now().toString(36);
  // An Android phone, whose keys are said in words (Ctrl+Alt+Shift+C): wider than a Mac's, whatever this runs on.
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'Linux armv81' }));
  const path = `alone-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Alone ${id}\n---\n\nJust the page.\n` }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  await page.getByTestId('show-navigation').tap();
  await page.getByTestId(`file:${path}`).tap();
  await expect(page.getByTestId('editor')).toContainText('Just the page.');

  // Composition mode: the page alone; Done in place of the ⋯ (shown on a hover alone), no keys in the menu.
  await page.getByTestId('document-menu-button').tap();
  await expect(page.locator('.document-menu .menu-keys').first()).toBeAttached();
  await expect(page.locator('.document-menu .menu-keys').first()).toBeHidden();
  await page.getByTestId('menu-composition').tap();
  await expect(page.locator('.app')).toHaveClass(/\bpage-alone\b/);
  const done = page.getByTestId('page-alone-leave');
  await expect(done).toBeVisible();
  await expect(page.getByTestId('document-menu-button')).toBeHidden();
  const box = (await done.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(box.height).toBeGreaterThanOrEqual(44);
  // Done: everything again.
  await done.tap();
  await expect(page.locator('.app')).not.toHaveClass(/\bpage-alone\b/);
  await expect(done).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toBeVisible();

  // A sheet open (the history): the sidebar's button, at the page's top left (0994), above it and still there.
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  await page.getByTestId('document-menu-button').tap();
  await page.locator('.document-menu [role^="menuitem"]', { hasText: 'History' }).tap();
  await expect(page.locator('.pane-right')).toBeVisible();
  await expect(page.getByTestId('show-navigation')).toBeVisible();
  const show = (await page.getByTestId('show-navigation').boundingBox())!;
  expect(show.y + show.height).toBeLessThanOrEqual((await page.locator('.pane-right').boundingBox())!.y);
  await page.locator('.pane-right .pane-header button').last().tap();
  await expect(page.locator('.pane-right')).toHaveCount(0);
  await expect(page.getByTestId('show-navigation')).toBeVisible();

  // The Markdown and shortcuts help: nothing in it past the screen's edge.
  await page.getByTestId('document-menu-button').tap();
  await page.getByTestId('menu-help').tap();
  const sheet = page.locator('.modal.help-sheet');
  await expect(sheet).toBeVisible();
  const past = () => sheet.evaluate((el) => {
    const right = el.getBoundingClientRect().right;
    return [...el.querySelectorAll('.help-row > *')].filter((c) => c.getBoundingClientRect().right > right + 1).map((c) => c.textContent);
  });
  await expect(sheet.locator('kbd', { hasText: 'Ctrl+Alt+Shift+C' })).toBeVisible();
  expect(await past()).toEqual([]);
  // Nor as they are changed.
  await page.getByTestId('help-change').tap();
  await expect(sheet.getByTestId('help-slot').first()).toBeVisible();
  expect(await past()).toEqual([]);
});

test('a document in a peek on a phone (1006): its bar\'s × under a finger, no way back drawn in it, and its top kept as its pictures come; in the file tree, a folder\'s name starts where a file\'s does', async ({ page }) => {
  const folder = `peek-phone-${Date.now().toString(36)}`;
  const make = async (path: string, content: string) => expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  // A tall picture, a grey PNG, put beside the document before it is made.
  mkdirSync(join(E2E.dir, folder, 'a.md.files'), { recursive: true });
  writeFileSync(join(E2E.dir, folder, 'a.md.files', 'tall.png'), png(600, 2600));
  await make(`${folder}/a.md`, '---\ntitle: Alpha\n---\n\nSome text.\n\n![](a.md.files/tall.png)\n');
  await make(`${folder}/.kuraa-set.yml`, 'properties: []\nviews:\n  - type: list\n    open: center-peek\n');
  await make(`${folder}.md`, '---\ntitle: Beside\n---\n\nx\n');
  // Its picture comes after its text is drawn, as it does over a slow line.
  let send = () => {};
  const held = new Promise<void>((r) => (send = r));
  await page.route(/tall\.png/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
  // As under an iPhone's clock and battery, which Playwright's phone has no room for.
  await page.addStyleTag({ content: '@media (max-width: 700px) { .app { --reach-up: 59px !important; padding-top: 59px !important; } }' });
  await page.getByTestId('show-navigation').tap();
  const nameAt = async (row: string) => (await page.getByTestId(row).locator('.files-tree-name').boundingBox())!.x;
  await expect(page.getByTestId(`file:${folder}.md`)).toBeVisible();
  expect(Math.abs((await nameAt(`folder:${folder}`)) - (await nameAt(`file:${folder}.md`)))).toBeLessThanOrEqual(1);

  await page.getByTestId(`folder:${folder}`).tap();
  await page.getByTestId(`set-item-title:${folder}/a.md`).locator('..').tap();
  const peek = page.getByTestId('peek');
  await expect(peek.locator('h1.editor-title')).toHaveText('Alpha');
  await expect(peek.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');
  // The caret at the end of its text, as a document opens (0905), before its picture is there.
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-testid="peek"] [data-testid="editor"]'))).toBe(true);
  send();
  const scroller = peek.locator('.editor-scroll');
  await expect.poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(400);
  // Two frames, for what the page does as it is laid out anew.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);

  await expect(peek.getByTestId('document-crumbs')).toHaveCount(0);
  await page.getByTestId('peek-close').tap();
  await expect(peek).toBeHidden();

  // One peek on a phone (1016), a sheet below the button that opens navigation, with nothing to turn it; the set, whose
  // choice is a centre peek, says Peek.
  await expect(page.getByTestId('set-open-as')).toHaveText('Open in · Peek');
  await page.getByTestId(`set-item-title:${folder}/a.md`).locator('..').tap();
  await expect(peek).toHaveClass(/\bsheet\b/);
  await expect(page.getByTestId('peek-how')).toHaveCount(0);
  const nav = (await page.getByTestId('show-navigation').boundingBox())!;
  const sheet = async () => (await peek.boundingBox())!;
  await expect.poll(async () => (await sheet()).y).toBeGreaterThanOrEqual(nav.y + nav.height);
  // One line at its top (1026): the document's ⋯, then the peek's own two, none over another, and ⋯ opens its menu.
  const line = await Promise.all(['document-menu-button', 'peek-open', 'peek-close'].map(async (id) => (await peek.getByTestId(id).boundingBox())!));
  for (const [i, b] of line.entries()) {
    expect(Math.abs(b.y + b.height / 2 - (line[0]!.y + line[0]!.height / 2))).toBeLessThanOrEqual(3);
    if (i) expect(b.x).toBeGreaterThanOrEqual(line[i - 1]!.x + line[i - 1]!.width);
  }
  expect(line[2]!.y + line[2]!.height - (await sheet()).y).toBeLessThanOrEqual(72);
  await peek.getByTestId('document-menu-button').tap();
  await expect(page.getByTestId('menu-help')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-help')).toBeHidden();
  // Drawn down by its head a little, it goes back; well down, it closes.
  const draw = async (by: number) => {
    const at = (await page.locator('.peek-bar').boundingBox())!;
    const [x, y] = [at.x + at.width / 2, at.y + 10];
    await swipe(page, [x, y], [x, y + by], 16);
  };
  const top = (await sheet()).y;
  await draw(60);
  await expect.poll(async () => Math.round((await sheet()).y - top)).toBe(0);
  await draw(420);
  await expect(peek).toBeHidden();
});

test('the margin\'s room is there from the first while Annotations is on (1121): the preview, the live editor and a document with no mark are as wide; off, the room is the text\'s', async ({ page }) => {
  const by = { name: 'Toucher', email: 't@example.org', color: '#3366aa' };
  const turn = async (on: boolean) => expect((await api('/api/features/annotations', { method: 'PATCH', body: JSON.stringify({ on, by }) })).status).toBe(200);
  const id = Date.now().toString(36);
  const path = `room-${id}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: Room ${id}\n---\n\nAfter the flood, I never trusted the council again.\n` }) })).status).toBe(201);
  const room = (mount: Locator) => mount.evaluate((e) => getComputedStyle(e).paddingRight);
  const live = page.locator('.editor-scroll:not(.editor-preview) > .editor-mount');
  await turn(true);
  try {
    // The host slow to give the room: held back here until released, the preview shown meanwhile.
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/api/rooms?**', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`/?token=${E2E.token}&name=Toucher&email=t%40example.org`);
    await page.getByTestId('show-navigation').tap();
    await page.getByTestId(`file:${path}`).tap();
    const previewed = page.getByTestId('editor-preview');
    await expect(previewed).toContainText('After the flood');
    const before = await room(previewed.locator('.editor-mount'));
    expect(parseFloat(before)).toBeGreaterThan(30);
    release();
    await expect(previewed).toHaveCount(0);
    await expect(page.getByTestId('feature-mark')).toHaveCount(0);
    expect(await room(live)).toBe(before);
    await turn(false);
    await expect.poll(async () => parseFloat(await room(live))).toBeLessThan(30);
  } finally {
    await turn(false);
  }
});
