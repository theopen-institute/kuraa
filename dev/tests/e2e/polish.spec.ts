// Teaching and feedback, and the keyboard (decision 0044): an empty document
// says how to start, ⌘/ lists what can be typed and pressed, losing the
// connection shows a banner with what is not yet sent, the file list is a tree
// for the keyboard, and dialogs keep focus while open and give it back.
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, KEYS } from './env.js';
import { openComponents } from './settings.js';

const MAC = process.platform === 'darwin';
const MOD = MAC ? 'Meta' : 'Control';
const key = (mac: string, other: string) => (MAC ? mac : other);

async function create(path: string, content: string): Promise<void> {
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content }),
  });
  expect(res.status).toBe(201);
}

async function openApp(page: Page, name = 'Polisher'): Promise<void> {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=${name}&email=polish%40example.org`);
  await expect(page.getByRole('button', { name: 'New document', exact: true })).toBeVisible();
}

async function openFile(page: Page, path: string): Promise<void> {
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('status')).toContainText('Connected');
}

/** Where focus is: the path of the tree row that has it, or a test id near it. */
const focusedPath = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.path ?? null);

test('an empty document says how to start; ⌘/ lists the cues and keys, from the menu too', async ({ page, browserName }) => {
  const path = `runs/empty-${Date.now().toString(36)}.md`;
  await create(path, '');
  await openApp(page);

  // Nothing open: a blank document (no file until something is written in it, 0097), the cursor in its text (0303).
  await expect(page.getByTestId('editor')).toBeFocused();

  await openFile(page, path);
  const placeholder = page.getByTestId('editor').locator('.editor-placeholder');
  await expect(placeholder).toHaveAttribute('data-placeholder', 'Start writing…');
  // Drawn, but not text for screen readers and apps that read the screen: the editor's placeholder (0118).
  const editor = page.getByTestId('editor');
  await expect(editor).toHaveAttribute('aria-placeholder', 'Start writing…');
  expect(await placeholder.evaluate((el) => getComputedStyle(el, '::before').content)).toContain('Start writing…');
  // The accessibility tree is read through Chromium's own protocol: WebKit's and Firefox's are not open to the tests.
  if (browserName === 'chromium') {
    const axText = async () => {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      await cdp.detach();
      return nodes.filter((n) => n.role?.value === 'StaticText').map((n) => String(n.name?.value ?? '')).join('\n');
    };
    expect(await axText()).not.toContain('Start writing');
    expect(await axText()).not.toMatch(/^Title$/m);
  }
  await placeholder.click();
  await page.keyboard.type('Now there is text.');
  await expect(placeholder).toHaveCount(0);
  await expect(editor).not.toHaveAttribute('aria-placeholder', /./);

  // ⌘/ (Ctrl+/): the sheet, for this system's keys, from the editor modules' own lists.
  await page.keyboard.press(`${MOD}+Slash`);
  const sheet = page.getByRole('dialog', { name: 'Markdown and shortcuts' });
  await expect(sheet).toBeVisible();
  // One row for a thing: what to type for it and its keys side by side.
  const bold = sheet.getByTestId('help:Text').getByRole('row', { name: /^Bold/ });
  await expect(bold).toContainText('**bold**');
  await expect(bold).toContainText(key('⌘B', 'Ctrl+B'));
  await expect(sheet).toContainText('pick from the bibliography');
  await expect(sheet).toContainText(key('⌥⌘1–3', 'Ctrl+Alt+1–3'));
  await expect(sheet).toContainText(key('⇧⌘F', 'Ctrl+Shift+F'));
  await expect(sheet).toContainText(key('⌥⌘O', 'Ctrl+Alt+O'));
  await expect(sheet.getByTestId('help:Code chunks')).toContainText(key('⇧⌘↩', 'Ctrl+Shift+Enter'));
  await expect(sheet.getByTestId('help:Code chunks')).toContainText('New R chunk');
  // Typing filters it (the filter has focus), by what a line is, its cue or its keys.
  const filter = sheet.getByTestId('help-filter');
  await expect(filter).toBeFocused();
  await page.keyboard.type('table');
  await expect(sheet.getByRole('row', { name: /^Table/ })).toBeVisible();
  await expect(bold).toHaveCount(0);
  await filter.fill('nothing like this');
  await expect(sheet.getByTestId('help-none')).toBeVisible();
  await filter.fill('');
  await expect(bold).toBeVisible();
  // Escape closes it, and focus goes back to the document.
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('editor')).toBeFocused();

  // From the menu.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-help').click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);
});

test('a file shows at once from disk while its room connects, typed in at once (0653), the bar over it; typing goes on in the live editor', async ({ page }) => {
  const path = `runs/preview-${Date.now().toString(36)}.md`;
  await create(path, '# Preview\n\nRead before the room is ready.\n');
  await openApp(page);
  // The host is slow to give the room (busy with other work): held back here until released.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/rooms?**', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByTestId(`file:${path}`).click();
  const previewed = page.getByTestId('editor-preview');
  await expect(previewed).toContainText('Read before the room is ready.');
  await expect(page.getByText('Opening')).toHaveCount(0);
  await expect(page.getByTestId('editor')).toBeHidden();
  // The formatting bar is there with the text, and it can be typed in before the room is.
  await expect(page.getByTestId('format-bar-top')).toBeVisible();
  await page.getByTestId('editor-preview-text').getByText('Read before').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Early.');
  await expect(previewed).toContainText('Read before the room is ready. Early.');
  release();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(previewed).toHaveCount(0);
  // What was typed is in the live editor, its cursor where it was: typing goes on there.
  await expect(page.getByTestId('editor')).toBeFocused();
  await page.keyboard.type(' Typed.');
  await expect(page.getByTestId('editor')).toContainText('Read before the room is ready. Early. Typed.');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toContain('Read before the room is ready. Early. Typed.');
});

// A browser drops what it has asked as its network changes, this computer's own host's too: the document stayed unopened,
// with "Could not open", until the page was loaded again (the people sim's Ana, back from a crash as her network went).
test('a document whose opening the browser dropped as its network changed opens by itself (1125)', async ({ page }) => {
  const path = `dropped-${Date.now().toString(36)}.md`;
  await create(path, 'The tide was out.\n');
  let dropped = 0;
  await page.route((u) => u.pathname.endsWith('/api/rooms') && u.searchParams.get('path') === path, (r) => (dropped++ < 3 ? r.abort('internetdisconnected') : r.continue()));
  await openApp(page);
  await page.getByTestId(`file:${path}`).click();
  await expect.poll(() => dropped).toBeGreaterThan(3);
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('editor')).toContainText('The tide was out.');
  await expect(page.getByText('Could not open')).toHaveCount(0);
  await expect(page.getByTestId('status')).toContainText('Connected');
});

// On an iPhone the page is awake a moment before its host listens again, and what it had asked as both were frozen is lost:
// it said "Cannot reach the host" as its person came back, and took it back seconds later.
test('the page waits for this computer’s host where it does not answer yet, and says nothing (1153)', async ({ page }) => {
  const path = `waited-${Date.now().toString(36)}.md`;
  await create(path, 'The harbour was quiet.\n');
  let listens = false;
  let refused = 0;
  await page.route((u) => /\/api\/(tree|workspace)$/.test(u.pathname), (r) => (listens ? r.continue() : (refused++, r.abort('connectionrefused'))));
  await page.goto(`/?token=${E2E.token}&name=Polisher&email=polish%40example.org`);
  // Asked again and again meanwhile, both of them.
  await expect.poll(() => refused, { timeout: 10_000 }).toBeGreaterThan(5);
  await expect(page.getByTestId('error')).toHaveCount(0);
  listens = true;
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('error')).toHaveCount(0);
});

// Another device's rename arriving just as the page opens the document as it was left: the room it was told of is closed
// before the page is in it, so nobody tells it where the file went. It stayed at "Opening…" (the people sim's Carla).
test('a document renamed elsewhere just as it opens is followed to its new name (1125)', async ({ page }) => {
  const id = Date.now().toString(36);
  const [path, to] = [`leaving-${id}.md`, `gone-to-${id}.md`];
  await create(path, 'The boats were in.\n');
  let renamed = 0;
  await page.route((u) => u.pathname.endsWith('/api/rooms') && u.searchParams.get('path') === path, async (r) => {
    const answer = await r.fetch();
    if (!renamed++) renamed = (await fetch(`${E2E.url}/api/files`, { method: 'PATCH', headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: path, to }) })).status;
    await r.fulfill({ response: answer });
  });
  await openApp(page);
  await page.getByTestId(`file:${path}`).click();
  await expect.poll(() => renamed).toBeGreaterThanOrEqual(200);
  await expect(page.getByTestId('editor')).toContainText('The boats were in.', { timeout: 10_000 });
  await expect(page.locator('[role="treeitem"][aria-current="page"]')).toHaveAttribute('data-path', to);
});

test('switched between its text and its source, a document stays where the person was (1019)', async ({ page }) => {
  const path = `runs/place-${Date.now().toString(36)}.md`;
  await create(path, `# Place\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph number ${i + 1} of many.`).join('\n\n')}\n`);
  await openApp(page);
  await openFile(page, path);
  const toggle = async () => {
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('toggle-source').click();
  };
  await page.getByTestId('editor').getByText('Paragraph number 90 of').click();
  await page.keyboard.press(KEYS.lineEnd);
  await toggle();
  await expect(page.locator('.editor-source')).toContainText('Paragraph number 90 of many.');
  await expect(page.locator('.editor-source .cm-content')).toBeFocused();
  await page.keyboard.type(' Here.');
  await expect(page.locator('.editor-source')).toContainText('Paragraph number 90 of many. Here.');
  // Further on in the source, then back: the cursor there, and in sight.
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press(KEYS.lineEnd);
  await toggle();
  await expect(page.getByTestId('editor').getByText('Paragraph number 92 of many.')).toBeInViewport();
  await expect(page.getByTestId('editor')).toBeFocused();
  await page.keyboard.type(' There.');
  await expect(page.getByTestId('editor')).toContainText('Paragraph number 92 of many. There.');
});

test('typed in as it opened, then left before its room connected (0653): what was typed is kept', async ({ page }) => {
  const path = `runs/preview-left-${Date.now().toString(36)}.md`;
  const other = `runs/preview-other-${Date.now().toString(36)}.md`;
  await create(path, '# Left\n\nTyped as it opened.\n');
  await create(other, '# Elsewhere\n');
  await openApp(page);
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(`**/api/rooms?path=${encodeURIComponent(path)}*`, async (route) => {
    await held;
    await route.continue();
  });
  await page.getByTestId(`file:${path}`).click();
  await page.getByTestId('editor-preview-text').getByText('Typed as').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Kept.');
  await page.getByTestId(`file:${other}`).click();
  await expect(page.getByTestId('editor')).toContainText('Elsewhere');
  release();
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toContain('Typed as it opened. Kept.');
});

test('typed in as it opened, by someone who may no longer change it: said, not only let go of (1100)', async ({ page }) => {
  const path = `runs/preview-refused-${Date.now().toString(36)}.md`;
  await create(path, '# Refused\n\nSomeone else’s now.\n');
  await openApp(page);
  // The host slow to give the room, and to say who may change it.
  let refuse = () => {};
  const asked = new Promise<void>((r) => (refuse = r));
  await page.route('**/api/rooms?**', () => undefined);
  await page.route('**/api/access**', async (route) => {
    await asked;
    const answer = await route.fetch();
    await route.fulfill({ json: { ...(await answer.json()), canWrite: false } });
  });
  await page.getByTestId(`file:${path}`).click();
  await page.getByTestId('editor-preview-text').getByText('Someone else').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Typed too late.');
  await expect(page.getByTestId('editor-preview')).toContainText('Typed too late.');
  refuse();
  await expect(page.getByTestId('notice')).toContainText('You can no longer change this document, so what you just typed was not kept.');
  await expect(page.getByTestId('editor-preview')).not.toContainText('Typed too late.');
});

test('tasks: a box to tick by a click, "- [ ] " and "[x] " typed, a new one after Enter, kept when pasted', async ({ page }) => {
  const path = `runs/tasks-${Date.now().toString(36)}.md`;
  await create(path, '---\ntitle: Tasks\n---\n\n- [ ] Bread\n- [x] Milk\n');
  await openApp(page);
  await openFile(page, path);
  const saved = () => readFileSync(join(E2E.dir, path), 'utf8');
  const boxes = page.getByTestId('editor').locator('li.format-pandoc-task > input.format-pandoc-task-box');
  await expect(boxes).toHaveCount(2);
  await expect(boxes.nth(0)).not.toBeChecked();
  await expect(boxes.nth(1)).toBeChecked();

  // Clicked: ticked, in the file too.
  await boxes.nth(0).click();
  await expect(boxes.nth(0)).toBeChecked();
  await expect.poll(saved, { timeout: 10_000 }).toContain('- [x] Bread\n- [x] Milk\n');

  // Enter after a task: a new one, not yet done; "[x] " in it ticks it.
  await page.getByTestId('editor').getByText('Milk').click();
  await page.keyboard.press(key('Meta+ArrowRight', 'End'));
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.keyboard.press('Enter');
  await page.keyboard.type('Eggs');
  await expect.poll(saved, { timeout: 10_000 }).toContain('- [x] Milk\n- [ ] Eggs\n');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[x] Jam');
  await expect.poll(saved, { timeout: 10_000 }).toContain('- [ ] Eggs\n- [x] Jam\n');

  // A new list of tasks, typed: "- [ ] ".
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- [ ] Sweep');
  await expect.poll(saved, { timeout: 10_000 }).toMatch(/\n- \[ \] Sweep\n/);

  // Pasted from elsewhere (GitHub's HTML): still tasks.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/html', '<ul><li class="task-list-item"><input type="checkbox" checked disabled> Dust</li><li class="task-list-item"><input type="checkbox" disabled> Mop</li></ul>');
    data.setData('text/plain', '- [x] Dust\n- [ ] Mop');
    // The data set on the event, not given to it: Firefox empties what a page gives a ClipboardEvent it makes.
    document.activeElement!.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
  });
  await expect.poll(saved, { timeout: 10_000 }).toMatch(/- \[x\] Dust\n- \[ \] Mop\n/);
});

test('pasted from Google Docs: bold only where it was, not the whole of it (0858)', async ({ page }) => {
  const path = `runs/docs-paste-${Date.now().toString(36)}.md`;
  await create(path, '---\ntitle: Pasted\n---\n\nStart.\n');
  await openApp(page);
  await openFile(page, path);
  const saved = () => readFileSync(join(E2E.dir, path), 'utf8');
  await page.getByTestId('editor').getByText('Start.').click();
  await page.keyboard.press(key('Meta+ArrowRight', 'End'));
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.keyboard.press('Enter');
  // As Google Docs copies it: all in a <b> of normal weight, its bold words in spans of 700.
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/html', '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-weight:700;">Argentina</span></p><p dir="ltr"><span style="font-weight:400;">The coup of 1976.</span></p></b>');
    data.setData('text/plain', 'Argentina\nThe coup of 1976.');
    document.activeElement!.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
  });
  await expect.poll(saved, { timeout: 10_000 }).toMatch(/\*\*Argentina\*\*\n\nThe coup of 1976\.\n/);
  expect(saved()).not.toContain('**The coup');
});

test('bullets inside a numbered item: Enter, Tab, "- "; ⌘⇧7 makes them numbers', async ({ page }) => {
  const path = `runs/lists-${Date.now().toString(36)}.md`;
  await create(path, '---\ntitle: Lists\n---\n\n1. First\n2. Second\n');
  await openApp(page);
  await openFile(page, path);
  await page.getByTestId('editor').getByText('First').click();
  await page.keyboard.press(key('Meta+ArrowRight', 'End'));
  // The editor takes the moved cursor from the page's selectionchange, a moment later.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('- a');
  await page.keyboard.press('Enter');
  await page.keyboard.type('b');
  const saved = () => readFileSync(join(E2E.dir, path), 'utf8');
  await expect.poll(saved, { timeout: 10_000 }).toContain('1. First\n   - a\n   - b\n2. Second\n');
  await page.keyboard.press(`${MOD}+Shift+7`);
  await expect.poll(saved, { timeout: 10_000 }).toContain('1. First\n   1. a\n   2. b\n2. Second\n');
});

test('offline: a banner says what is kept and not yet sent, and Try again reconnects', async ({ page }) => {
  const path = `runs/offline-${Date.now().toString(36)}.md`;
  await create(path, '# Offline\n\nBefore the outage.\n');
  // The connection to the host's live editing, cut and restored at will.
  let offline = false;
  const sockets = new Set<{ close(): Promise<void> }>();
  await page.routeWebSocket(/\/collab/, (ws) => {
    if (offline) {
      void ws.close();
      return;
    }
    ws.connectToServer();
    sockets.add(ws);
  });
  // The page's timers, to be held still while Try again is clicked (below); until then time runs as ever.
  await page.clock.install();
  await openApp(page);
  await openFile(page, path);
  await expect(page.getByTestId('offline-banner')).toHaveCount(0);

  offline = true;
  for (const ws of sockets) await ws.close();
  sockets.clear();
  const banner = page.getByTestId('offline-banner');
  await expect(banner).toBeVisible({ timeout: 10_000 });
  await expect(banner).toContainText('Your changes are kept.');
  await expect(page.getByTestId('status')).toHaveText('Offline');

  // What is typed meanwhile is counted as not yet sent.
  await page.getByTestId('editor').locator('p', { hasText: 'Before the outage.' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Typed while offline.');
  await expect(page.getByTestId('offline-unsent')).toContainText(/to send/);

  // The app tries again by itself, every second or few: an attempt made as the connection is back, before Try again
  // is clicked, reconnects, and the banner goes with Try again in it (as it should). So the page's timers are held
  // still (a second on, any attempt made meanwhile refused, as offline): it is the click that reconnects.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  offline = false;
  await banner.getByRole('button', { name: 'Try again now' }).click();
  await expect(banner).toHaveCount(0, { timeout: 15_000 });
  await page.clock.resume();
  await expect(page.getByTestId('status')).toHaveText('Connected');
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toContain('Typed while offline.');
});

test('offline: what was typed is sent when the page is loaded again, though the host has let go of the room meanwhile', async ({ page }) => {
  const path = `runs/offline-reload-${Date.now().toString(36)}.md`;
  await create(path, '# Offline\n\nBefore the outage.\n\nAnother paragraph.\n');
  let offline = false;
  const sockets = new Set<{ close(): Promise<void> }>();
  await page.routeWebSocket(/\/collab/, (ws) => {
    if (offline) {
      void ws.close();
      return;
    }
    ws.connectToServer();
    sockets.add(ws);
  });
  await openApp(page);
  await openFile(page, path);
  const room = async () => ((await (await page.request.get(`${E2E.url}/api/rooms?path=${encodeURIComponent(path)}`, { headers: { authorization: `Bearer ${E2E.token}` } })).json()) as { room: string }).room;
  const first = await room();

  offline = true;
  for (const ws of sockets) await ws.close();
  sockets.clear();
  await expect(page.getByTestId('offline-banner')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('editor').locator('p', { hasText: 'Before the outage.' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' Typed while offline.');
  await expect(page.getByTestId('offline-unsent')).toContainText(/to send/);
  // Nobody in it, the host lets go of the room (the tests' host after a second): the next is another, from the file.
  // (Not asked meanwhile: asking for a room keeps it.)
  await page.waitForTimeout(3000);
  expect(await room()).not.toBe(first);
  expect(readFileSync(join(E2E.dir, path), 'utf8')).not.toContain('Typed while offline.');

  // The connection back, and the page loaded again (or closed, and opened the next day). What the page keeps of its rooms
  // (IndexedDB, the index of each file's room) told before and after, should it fail: once in 107 runs, in WebKit, the
  // text was not carried over, not seen here since.
  const kept = () => page.evaluate(async () => ({
    databases: (await indexedDB.databases()).map((d) => d.name),
    index: Object.entries(localStorage).filter(([k]) => k.includes('room-cache')),
  }));
  const before = await kept();
  offline = false;
  await page.reload();
  try {
    await expect(page.getByTestId('editor')).toContainText('Typed while offline.', { timeout: 15_000 });
  } catch (e) {
    await test.info().attach('what the page kept of its rooms', { body: JSON.stringify({ before, after: await kept().catch(String), first, now: await room() }, null, 2), contentType: 'application/json' });
    throw e;
  }
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8'), { timeout: 10_000 }).toContain('Before the outage. Typed while offline.');
});

test('a file renamed under someone typing: what the host did not yet have of theirs goes with them to its new name', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const from = `runs/renamed-under-${stamp}.md`;
  const to = `runs/renamed-over-${stamp}.md`;
  await create(from, '# Renamed\n\nBefore the rename.\n\nAnother paragraph.\n');
  // What the page sends the host, held back at will: typed, and not yet with the host (a slow line, a moment's gap).
  let held = false;
  let keptBack = 0;
  await page.routeWebSocket(/\/collab/, (ws) => {
    const server = ws.connectToServer();
    // Only of the rooms open when the holding starts: the room the page moves to is heard at once.
    const later = held;
    ws.onMessage((m) => {
      if (later || !held) server.send(m);
      else keptBack++;
    });
  });
  await openApp(page);
  await openFile(page, from);
  await page.getByTestId('editor').locator('p', { hasText: 'Before the rename.' }).click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' The host has this.');
  await expect.poll(() => readFileSync(join(E2E.dir, from), 'utf8'), { timeout: 10_000 }).toContain('The host has this.');
  held = true;
  await page.keyboard.type(' Typed as it was renamed.');
  // What was typed is held back from the host (not read from the new file as the rename answers: told of the move
  // while it is still being made, the page may already have taken what it typed to the new name, as it should).
  await expect.poll(() => keptBack).toBeGreaterThan(0);
  // Renamed elsewhere (another window, another person): the room closes, and the page is told where the file went.
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to }),
  });
  expect(res.status).toBe(200);
  await expect(page.getByTestId('editor')).toContainText('The host has this. Typed as it was renamed.', { timeout: 15_000 });
  await expect.poll(() => readFileSync(join(E2E.dir, to), 'utf8'), { timeout: 10_000 }).toContain('Before the rename. The host has this. Typed as it was renamed.');
});

test('the file list is a tree for the keyboard: arrows, Enter, F2 and Shift+F10', async ({ page }) => {
  const dir = `kb-${Date.now().toString(36)}`;
  await create(`${dir}/a.md`, '---\ntitle: Alpha\n---\n\nAlpha body.\n');
  await create(`${dir}/b.md`, '---\ntitle: Beta\n---\n\nBeta body.\n');
  await create(`${dir}/inner/c.md`, '---\ntitle: Gamma\n---\n\nGamma body.\n');
  await create(`${dir}/zz.unknownkind`, 'not a document kuraa opens\n');
  await openApp(page);

  const tree = page.getByRole('tree');
  await expect(tree).toBeVisible();
  const row = (p: string) => tree.locator(`[role="treeitem"][data-path="${p}"]`);
  // One row is in the Tab order; the open file is marked as current.
  await openFile(page, `${dir}/a.md`);
  await expect(row(`${dir}/a.md`)).toHaveAttribute('aria-current', 'page');
  await row(`${dir}/a.md`).focus();
  await expect(row(`${dir}/a.md`)).toHaveAttribute('tabindex', '0');

  // Folders first (inner, open, with Gamma), then files by title: Alpha, Beta, then the file of no kind.
  await page.keyboard.press('ArrowDown');
  expect(await focusedPath(page)).toBe(`${dir}/b.md`);
  await page.keyboard.press('ArrowDown');
  expect(await focusedPath(page)).toBe(`${dir}/zz.unknownkind`);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await focusedPath(page)).toBe(`${dir}/inner/c.md`);
  // ← goes up to the folder; ← again closes it, → opens it.
  await page.keyboard.press('ArrowLeft');
  expect(await focusedPath(page)).toBe(`${dir}/inner`);
  await page.keyboard.press('ArrowLeft');
  await expect(row(`${dir}/inner`)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(`${dir}/inner/c.md`)).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(row(`${dir}/inner`)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(`${dir}/inner/c.md`)).toBeVisible();

  // Enter opens a file.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await focusedPath(page)).toBe(`${dir}/b.md`);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('editor')).toContainText('Beta body.');
  await expect(row(`${dir}/b.md`)).toHaveAttribute('aria-current', 'page');

  // F2 renames; Escape gives focus back to the row.
  await row(`${dir}/b.md`).focus();
  await page.keyboard.press('F2');
  await expect(page.getByRole('dialog', { name: 'Rename' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row(`${dir}/b.md`)).toBeFocused();

  // A file no kind of document opens is in the tree too, and can be renamed.
  await page.keyboard.press('ArrowDown');
  expect(await focusedPath(page)).toBe(`${dir}/zz.unknownkind`);
  await page.keyboard.press('F2');
  await expect(page.getByTestId('ask')).toContainText('Rename to');
  await page.keyboard.press('Escape');
  await expect(row(`${dir}/zz.unknownkind`)).toBeFocused();

  // Shift+F10 is the right-click menu. A file's has what is done to the file:
  // its settings, renaming and deleting (new files go in folders); then the components' (documents in documents, 0147,
  // is off by default, 0371) and, first, opening it in a new tab (0343) or to the side of the one open (0178).
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+F10');
  const menu = page.getByTestId('context-menu');
  await expect(menu).toBeVisible();
  // Open in… as well where the browser hands files to other apps (Safari's engine on a Mac).
  await expect(menu.getByRole('menuitem').filter({ hasNotText: 'Open in…' })).toHaveText(['Open in a new tab', 'Open beside', 'Open in a new window', 'Open in a side peek', 'Open in a centre peek', 'New document after…', 'Save as template', 'Rename…', 'Move to…', 'Delete', 'Document settings…']);
  for (let i = 0; i < 12 && !(await menu.getByTestId('context:document-settings').evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  // Settings, at the document's section, with its header (decision 0064).
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByTestId('settings-window')).toBeVisible();
  await expect(page.getByTestId('settings-tab-document')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('header').getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Beta');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();
  // A folder's menu has what goes in it.
  await row(`${dir}/inner`).focus();
  await page.keyboard.press('Shift+F10');
  // stale-specs: New file in inner… is S.tree.newFileMenu(S.tree.inFolder('inner')), made from parts
  await expect(menu.getByRole('menuitem')).toHaveText(['New file in inner…', 'New folder in inner…', 'Rename…', 'Move to…', 'Delete…', 'Make a document set', 'Make a section', 'Use as templates folder', 'Create section…', 'Icon…', 'Import…', 'Export…']);
  await page.keyboard.press('Escape');
});

test('folders stay open or closed as they were left, after the app is opened again (0128)', async ({ page }) => {
  const dir = `fold-${Date.now().toString(36)}`;
  await create(`${dir}/shut/a.md`, '---\ntitle: Alpha\n---\n\nAlpha body.\n');
  await create(`${dir}/open/b.md`, '---\ntitle: Beta\n---\n\nBeta body.\n');
  await create(`${dir}/held/c.md`, '---\ntitle: Gamma\n---\n\nGamma body.\n');
  await openApp(page);
  const tree = page.getByRole('tree');
  const row = (p: string) => tree.locator(`[role="treeitem"][data-path="${p}"]`);
  const close = async (p: string) => {
    await row(p).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(row(p)).toHaveAttribute('aria-expanded', 'false');
  };
  // The open document's folder, closed too: it stays closed.
  await openFile(page, `${dir}/held/c.md`);
  await close(`${dir}/shut`);
  await close(`${dir}/held`);
  await close(dir);

  await page.reload();
  await expect(page.getByTestId('editor')).toContainText('Gamma body.');
  await expect(row(dir)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(`${dir}/open`)).toHaveCount(0);
  await row(dir).focus();
  await page.keyboard.press('ArrowRight');
  await expect(row(`${dir}/shut`)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(`${dir}/held`)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(`${dir}/open`)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(`${dir}/open/b.md`)).toBeVisible();

  // Opened again, it stays open.
  await row(`${dir}/shut`).focus();
  await page.keyboard.press('ArrowRight');
  await page.reload();
  await expect(row(`${dir}/shut`)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(`${dir}/shut/a.md`)).toBeVisible();
  await expect(row(`${dir}/held`)).toHaveAttribute('aria-expanded', 'false');
});

test('dialogs keep focus while open, close on Escape, and give focus back; the menu takes focus', async ({ page, browserName }) => {
  const path = `runs/dialogs-${Date.now().toString(36)}.md`;
  await create(path, '# Dialogs\n\nThe text behind.\n');
  await openApp(page);
  await openFile(page, path);
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'The text behind.' }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.press(KEYS.lineEnd);
  await page.waitForTimeout(100);

  // ⌘, opens Settings with focus inside it: typing does not reach the document behind. Safari keeps ⌘, for its own
  // Settings (0526), where the page has ⌥⌘, for them.
  await page.keyboard.press(MAC && browserName === 'webkit' ? `${MOD}+Alt+Comma` : `${MOD}+Comma`);
  const menu = page.getByRole('dialog', { name: 'Settings' });
  await expect(menu).toBeVisible();
  // A native modal dialog (0160): in the top layer, the page behind it inert.
  expect(await menu.evaluate((el) => el.matches('dialog:modal'))).toBe(true);
  expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.type('zzz');
  await expect(editor).not.toContainText('zzz');
  // Tab goes round inside it.
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
  expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Tab');
  expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  // A (?) focused shows its text, and Escape closes that alone (0152): Settings opens at You (0483), where the walk
  // may end on one.
  if (await menu.locator('[data-testid="help-tip"]:focus').count()) {
    await expect(page.getByTestId('help-tip-text')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('help-tip-text')).toHaveCount(0);
    await expect(menu).toBeVisible();
  }
  // Escape closes it, and the document has focus again, with the caret where it was (Firefox put it at the top).
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.keyboard.type('!');
  await expect(editor.locator('p')).toHaveText('The text behind.!');

  // A dialog from the sidebar gives focus back to what opened it.
  const row = page.locator(`[role="treeitem"][data-path="${path}"]`);
  await row.focus();
  await page.keyboard.press('F2');
  const dialog = page.getByRole('dialog', { name: 'Rename' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Title')).toBeFocused();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeFocused();

  // A question (ask.ts) is a dialog on the same stack: Escape closes it.
  await page.getByTestId('document-menu-button').click();
  const theMenu = page.getByRole('menu', { name: /^Document/ });
  await expect(theMenu).toBeVisible();
  await theMenu.getByRole('menuitem', { name: 'Save version…' }).click();
  const ask = page.getByRole('dialog', { name: 'Name this version' });
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
});

test('a (?) in Settings shows its text on pointing, keeps it on a click, and Escape closes it alone (0152, 0160)', async ({ page }) => {
  await openApp(page);
  await openComponents(page);
  const settings = page.getByTestId('settings-window');
  // The (?) beside Components' tabs (the section's own beside its name went with 0772; those of other sections, hidden).
  const tip = settings.getByTestId('components').getByTestId('help-tip').first();
  const text = page.getByTestId('help-tip-text');
  // Pointing shows it, beside the (?), within the window; pointing away hides it.
  await tip.hover();
  await expect(text).toBeVisible();
  const [box, view] = [await text.boundingBox(), page.viewportSize()];
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(view!.width);
  await page.mouse.move(2, 2);
  await expect(text).toBeHidden();
  // A click keeps it, with the pointer away; Escape closes it, and Settings stays open.
  await tip.click();
  await page.mouse.move(2, 2);
  await expect(text).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(text).toBeHidden();
  await expect(settings).toBeVisible();
  // A second click on it closes it too.
  await tip.click();
  await expect(text).toBeVisible();
  await tip.click();
  await expect(text).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
});

test('a banner in a Mac\'s window is clear of the window\'s buttons, and on their line (1121)', async ({ page }) => {
  // The app's window, its title bar over the page: its buttons 16px in, 60px wide, on the row's 44px. On another's host:
  // its own is given longer before it is said to be lost (1015).
  await page.addInitScript(({ url, token }) => {
    // A screen larger than the window: Playwright's is the window's size, so full screen, where a Mac draws no buttons.
    Object.defineProperty(screen, 'height', { get: () => window.outerHeight + 200 });
    (window as unknown as { kuraa: unknown }).kuraa = {
      config: () => ({ hostUrl: url, token, name: 'Ada', email: '', managesHost: false }),
      openFolder: async () => undefined, leave: async () => undefined, home: async () => undefined,
      frame: 'overlay',
    };
  }, { url: E2E.url, token: E2E.token });
  let offline = false;
  const sockets = new Set<WebSocketRoute>();
  await page.routeWebSocket(/\/collab/, (ws) => {
    if (offline) return void ws.close();
    ws.connectToServer();
    sockets.add(ws);
  });
  await page.goto('/');
  await page.getByTestId('file:notes.md').click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  offline = true;
  for (const ws of sockets) await ws.close();
  const banner = page.getByTestId('offline-banner');
  await expect(banner).toBeVisible({ timeout: 10_000 });
  const words = await banner.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return { left: Math.min(...[...range.getClientRects()].filter((r) => r.width).map((r) => r.left)), top: el.getBoundingClientRect().top, height: el.getBoundingClientRect().height };
  });
  expect(words.top).toBe(0);
  expect(words.left).toBeGreaterThanOrEqual(16 + 60);
  expect(words.height).toBeGreaterThanOrEqual(44);
});

test('a page left open while its host was updated says so once the host is heard again, and loads again when asked (1158)', async ({ page }) => {
  // The page's feed from its host, once the host has said its first word on it.
  let feed: WebSocketRoute | null = null;
  await page.routeWebSocket(/\/changes$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      ws.send(m);
      if (String(m).includes('"ready"')) feed = ws;
    });
  });
  await openApp(page);
  const again = async () => {
    await expect.poll(() => feed !== null).toBe(true);
    const asked = page.waitForResponse(/\/index\.html$/);
    const was = feed!;
    feed = null;
    await was.close();
    await asked;
  };
  // The same page: nothing is said.
  await again();
  await expect(page.getByTestId('newer-page')).toHaveCount(0);
  await page.route(/\/index\.html$/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace(/main-[^".]+\.js/, 'main-newer.js') });
  });
  await again();
  await expect(page.getByTestId('newer-page')).toBeVisible();
  const loaded = page.waitForEvent('load');
  await page.getByTestId('newer-page-reload').click();
  await loaded;
  await expect(page.getByTestId('newer-page')).toHaveCount(0);
});
