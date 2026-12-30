// The corkboard and the outline (docs/decisions/0096-corkboard-and-outline.md):
// a folder shown in the main area from its menu, as cards in the file tree's
// order; a synopsis written on a card, into the document's header; a card
// dragged before another, the folder's order following; the outline, a status
// changed in its row; a document opened from it, in place of the view; a row moved
// twice quickly, a file list asked for before the second move answering after it;
// a status changed twice quickly, the cards asked for before the second answering after it. And labels and keywords in the
// workspace's colours, a field by the workspace's name for it, the outline's columns chosen and sorted by (1118).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};
const doc = (path: string, header: string, body: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\n${header}\n---\n\n${body}\n` }) });
const orderOf = (folder: string) => () => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l && !l.startsWith('#')).join(' ');
/** The cards, left to right, by file name. */
const cardsIn = (page: Page) => async () =>
  (await page.locator('[data-testid^="card:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!.slice(5)))).map((p) => p.slice(p.lastIndexOf('/') + 1)).join(' ');

test('a folder as a corkboard and as an outline: synopses and statuses edited in place, cards arranged', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `cork-${id}`;
  expect((await doc(`${folder}/a.md`, 'title: Arrival\nlabel: Chapter\nstatus: First draft', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'title: Boats\nsynopsis: Small ones.', 'Little boats in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/coast/c.md`, 'title: Cliffs', 'High.')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  // The folder clicked in the tree: its corkboard, in the main area, in the tree's order (folders first, by name); marked in the tree.
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
  await expect(page.locator(`[role="treeitem"][data-path="${folder}"]`)).toHaveClass(/\bfiles-shown\b/);
  // Its icon opens and closes it, and nothing else.
  await page.getByTestId(`fold:${folder}`).click();
  await expect(page.getByTestId(`file:${folder}/a.md`)).toHaveCount(0);
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
  await page.getByTestId(`fold:${folder}`).click();
  await expect(page.getByTestId(`file:${folder}/a.md`)).toBeVisible();
  // Its row clicked twice opens or closes it too (0858), still shown.
  await page.getByTestId(`folder:${folder}`).dblclick();
  await expect(page.getByTestId(`file:${folder}/a.md`)).toHaveCount(0);
  await page.getByTestId(`folder:${folder}`).dblclick();
  await expect(page.getByTestId(`file:${folder}/a.md`)).toBeVisible();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
  await expect.poll(cardsIn(page)).toBe('coast a.md b.md');
  await expect(page.getByTestId(`card:${folder}/coast`)).toContainText('1 document');
  // A folder's card names what is in it, by title (0908).
  await expect(page.getByTestId(`card-peek:${folder}/coast`)).toHaveText('Cliffs');
  await expect(page.getByTestId(`card-synopsis:${folder}/b.md`)).toHaveText('Small ones.');
  await expect(page.getByTestId(`card:${folder}/a.md`)).toContainText('First draft');
  await expect(page.getByTestId(`card:${folder}/a.md`)).toContainText('4 words');

  // Down into a folder by its card, and up again by the folders above it: to the folder, and to the whole workspace.
  await page.getByTestId(`card-open:${folder}/coast`).click();
  await expect(page.getByTestId('cork-title')).toHaveText('coast');
  await expect(page.getByTestId(`card:${folder}/coast/c.md`)).toBeVisible();
  await page.getByTestId(`cork-crumb:${folder}`).click();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
  await page.getByTestId('cork-crumb:').click();
  await expect(page.getByTestId('cork-title')).toHaveText('kuraa-e2e-workspace');
  await expect(page.getByTestId(`card:${folder}`)).toBeVisible();
  await page.getByTestId(`card-open:${folder}`).click();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);

  // A synopsis written on a card: into the document's header.
  await page.getByTestId(`card-synopsis:${folder}/a.md`).click();
  await page.getByTestId(`card-synopsis-edit:${folder}/a.md`).fill('They arrive at night.');
  await page.getByTestId(`card-synopsis-edit:${folder}/a.md`).press('Enter');
  await expect(page.getByTestId(`card-synopsis:${folder}/a.md`)).toHaveText('They arrive at night.');
  await expect.poll(() => readIn(`${folder}/a.md`)).toContain('synopsis: They arrive at night.\n');

  // Boats dragged before Arrival (onto its left half): the folder's order, and the file tree's.
  const arrival = page.getByTestId(`card:${folder}/a.md`);
  await page.getByTestId(`card:${folder}/b.md`).dragTo(arrival, { targetPosition: { x: 8, y: 40 } });
  await expect.poll(orderOf(folder)).toBe('coast b.md a.md');
  await expect.poll(cardsIn(page)).toBe('coast b.md a.md');

  // Arranged from the keyboard too (0136), as in the file tree: Alt+↓ on a card puts it a place later, Alt+↑ a place
  // earlier; the focus stays with it; at the folder's end, nothing.
  await page.getByTestId(`card-open:${folder}/b.md`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('coast a.md b.md');
  await expect.poll(cardsIn(page)).toBe('coast a.md b.md');
  await expect(page.getByTestId(`card-open:${folder}/b.md`)).toBeFocused();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(orderOf(folder)).toBe('coast b.md a.md');
  await expect.poll(cardsIn(page)).toBe('coast b.md a.md');
  await expect(page.getByTestId(`card-open:${folder}/b.md`)).toBeFocused();

  // The outline: its rows arranged by the same keys (not while typing in a row's field); a status changed in its row.
  await page.getByTestId('cork-view:corkboard:outline').click();
  await expect(page.getByTestId(`row:${folder}/a.md`)).toBeVisible();
  await page.getByTestId(`row-open:${folder}/a.md`).focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(orderOf(folder)).toBe('coast a.md b.md');
  await expect(page.getByTestId(`row-open:${folder}/a.md`)).toBeFocused();
  await page.getByTestId(`row-synopsis:${folder}/a.md`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.getByTestId(`row-open:${folder}/a.md`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('coast b.md a.md');
  await page.getByTestId(`row-status:${folder}/a.md`).fill('Revised draft');
  await page.getByTestId(`row-status:${folder}/a.md`).press('Enter');
  await expect.poll(() => readIn(`${folder}/a.md`)).toContain('status: Revised draft\n');
  await expect(page.getByTestId(`row-words:${folder}/b.md`)).toHaveText('5');

  // A document opened from it: the editor, in place of the view.
  await page.getByTestId(`row-open:${folder}/b.md`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('folder-view')).toHaveCount(0);
  // Its folder no set: no way back drawn over it (0167), navigation is that.
  await expect(page.getByTestId('document-crumbs')).toHaveCount(0);

  // The folder clicked again: in the view last shown, the outline.
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId(`row:${folder}/a.md`)).toBeVisible();
});

test('a card opens by a click where nothing on it is edited; its synopsis is still written in place, and a click that ends that opens nothing', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `click-${id}`;
  expect((await doc(`${folder}/a.md`, 'title: Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/coast/c.md`, 'title: Cliffs', 'High.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  const card = page.getByTestId(`card:${folder}/a.md`);
  /** The middle of the card, under its synopsis's words. */
  const middle = async () => {
    const box = (await card.boundingBox())!;
    return { x: box.width / 2, y: box.height * 0.65 };
  };
  await expect(card).toContainText('4 words');

  // The synopsis being written: a click elsewhere on the card keeps it, and stays here.
  await page.getByTestId(`card-synopsis:${folder}/a.md`).click();
  await page.getByTestId(`card-synopsis-edit:${folder}/a.md`).fill('At night.');
  await page.getByTestId(`card:${folder}/coast`).click({ position: { x: 20, y: 100 } });
  await expect(page.getByTestId(`card-synopsis:${folder}/a.md`)).toHaveText('At night.');
  await expect(page.getByTestId('cork-title')).toHaveText(folder);

  // A folder's card, among the names of what is in it: that folder; and back.
  await page.getByTestId(`card-peek:${folder}/coast`).click();
  await expect(page.getByTestId('cork-title')).toHaveText('coast');
  await page.getByTestId(`cork-crumb:${folder}`).click();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);

  await card.click({ position: await middle() });
  await expect(page.getByTestId('editor')).toContainText('We came by sea.');
});

test('a folder moved into another, and one arranged, undone: each back in its place in its folder’s order', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `undone-${id}`;
  for (const p of ['a.md', 'b.md', 'sub/c.md', 'other/d.md']) expect((await doc(`${folder}/${p}`, `title: T${p[0]}`, 'Words.')).status).toBe(201);
  expect((await api('/api/order', { method: 'POST', body: JSON.stringify({ folder, names: ['a.md', 'sub', 'b.md', 'other'] }) })).ok).toBe(true);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  await expect.poll(cardsIn(page)).toBe('a.md sub b.md other');
  /** Undone, and said so: asked again until then, as there is nothing to undo until the host has answered what was done. */
  const undo = async (said: RegExp) => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect(async () => {
      await page.keyboard.press('ControlOrMeta+z');
      await expect(page.getByTestId('notice')).toContainText(said, { timeout: 1000 });
    }).toPass();
  };

  // Into the other folder, in the file tree.
  await page.getByTestId(`folder:${folder}/sub`).dragTo(page.getByTestId(`folder:${folder}/other`));
  await expect.poll(() => readIn(`${folder}/other/sub/c.md`)).toContain('Words.');
  await expect.poll(orderOf(folder)).toBe('a.md b.md other');
  await expect.poll(cardsIn(page)).toBe('a.md b.md other');
  await undo(/Undone: move/);
  await expect.poll(() => readIn(`${folder}/sub/c.md`)).toContain('Words.');
  await expect.poll(orderOf(folder)).toBe('a.md sub b.md other');
  await expect.poll(cardsIn(page)).toBe('a.md sub b.md other');

  // Arranged within its folder, by its card.
  await page.getByTestId(`card-open:${folder}/sub`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('a.md b.md sub other');
  await undo(/Undone: arrange/);
  await expect.poll(orderOf(folder)).toBe('a.md sub b.md other');
  await expect.poll(cardsIn(page)).toBe('a.md sub b.md other');
});

test('a row moved twice in quick succession: a file list asked for before the second move does not put the first’s order back', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `race-${id}`;
  expect((await doc(`${folder}/a.md`, 'title: Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'title: Boats', 'Little boats.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.setItem('kuraa:folder-view', 'corkboard:outline'));
  await page.getByTestId(`folder:${folder}`).click();
  const rowsIn = async () => (await page.locator('[data-testid^="row:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid!))).map((t) => t.slice(t.lastIndexOf('/') + 1)).join(' ');
  await expect.poll(rowsIn).toBe('a.md b.md');

  // Every file list the page asks for from here, fetched when asked (so it says what the host had then), and answered
  // only when let go: as a slow network, or a busy host, answers late.
  const held: { asked: number; answer: () => Promise<void> }[] = [];
  let asked = 0;
  await page.route('**/api/tree', async (route) => {
    const n = ++asked;
    const response = await route.fetch();
    held.push({ asked: n, answer: () => route.fulfill({ response }) });
  });
  const letGo = async (upTo = Infinity) => {
    for (const h of held.filter((x) => x.asked <= upTo)) await h.answer();
    held.splice(0, held.length, ...held.filter((x) => x.asked > upTo));
  };

  // Down, then up again before the first move's file lists have answered.
  await page.getByTestId(`row-open:${folder}/a.md`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('b.md a.md');
  await expect.poll(rowsIn).toBe('b.md a.md');
  await page.getByTestId(`row-open:${folder}/a.md`).focus();
  const before = asked;
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(orderOf(folder)).toBe('a.md b.md');
  // The lists asked for before the second move answer now, saying the order the first made.
  await letGo(before);
  await page.waitForTimeout(300);
  await expect.poll(rowsIn).toBe('a.md b.md');
  // So a third move works from the order shown, not from the one those lists said.
  await page.getByTestId(`row-open:${folder}/a.md`).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('b.md a.md');
  await letGo();
  // A list still being fetched as the test ends is no failure (its fetch, outliving the test, was an error of its own).
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await expect.poll(rowsIn).toBe('b.md a.md');
});

test('a status changed while the cards asked for before it are on their way: they, answering after, do not put the old one back', async ({ page }) => {
  const folder = `status-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/a.md`, 'title: Arrival\nstatus: First draft', 'We came by sea.')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.evaluate(() => localStorage.setItem('kuraa:folder-view', 'corkboard:outline'));
  await page.getByTestId(`folder:${folder}`).click();
  const status = page.getByTestId(`row-status:${folder}/a.md`);
  await expect(status).toHaveValue('First draft');

  // Every answer of the cards the page asks for from here, fetched when asked (so it says what the host had then), and
  // answered only when let go: as a slow network, or a busy host, answers late.
  const held: (() => Promise<void>)[] = [];
  await page.route('**/api/features/*/cards?folder=*', (route) => {
    // Fetched at once, held from the moment they are asked for.
    const response = route.fetch();
    response.catch(() => {});
    // One asked for after the change was told (0204: the change feed), still held when the routes go, has gone on by itself.
    held.push(async () => route.fulfill({ response: await response }).catch(() => undefined));
  });
  const letGo = async () => {
    for (const answer of held.splice(0)) await answer();
  };

  // Changed once: written, then the cards asked for again, which wait.
  const written = page.waitForResponse((r) => r.url().endsWith('/api/documents/header'));
  await status.fill('Second draft');
  await status.press('Enter');
  await written;
  expect(readIn(`${folder}/a.md`)).toContain('status: Second draft\n');
  await expect.poll(() => held.length).toBeGreaterThan(0);
  // Changed again, the change itself held on its way to the host (sent on when let go), so every answer waiting comes
  // before the host has it, saying the status the first change made.
  const header: { send?: () => Promise<void> } = {};
  await page.route('**/api/documents/header', (route) => {
    header.send = () => route.continue();
  });
  await status.fill('Revised draft');
  await status.press('Enter');
  await expect.poll(() => !!header.send).toBe(true);
  await letGo();
  await page.waitForTimeout(300);
  await expect(status).toHaveValue('Revised draft');
  // The change sent on, and the cards from here answered as asked.
  await header.send!();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await letGo();
  await expect.poll(() => readIn(`${folder}/a.md`)).toContain('status: Revised draft\n');
  await expect(status).toHaveValue('Revised draft');
});

test('labels and keywords in the workspace’s colours, the label by its own name; the outline’s columns chosen, and sorted by', async ({ page }) => {
  const folder = `columns-${Date.now().toString(36)}`;
  const by = { name: 'Writer', email: 'w@example.org', color: '#336699' };
  const detailsSettings = (settings: unknown) => api('/api/features/details', { method: 'PATCH', body: JSON.stringify({ settings, by }) });
  expect((await doc(`${folder}/a.md`, 'title: Arrival\nlabel: Tomas\nkeywords: [harbour, night]', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'title: Boats\nlabel: Mara\ntone: calm', 'Little boats in the harbour.')).status).toBe(201);
  expect((await doc(`${folder}/c.md`, 'title: Cliffs', 'High.')).status).toBe(201);
  expect((await doc(`${folder}/coast/d.md`, 'title: Dunes', 'Low and wide.')).status).toBe(201);
  expect((await detailsSettings({
    names: { label: 'POV' },
    labelColours: { Tomas: '#27ae60' },
    keywordColours: { harbour: '#8e44ad' },
    fields: [{ key: 'tone', name: 'Tone', type: 'select', options: ['calm', 'tense'] }],
  })).ok).toBe(true);
  const rows = async () => (await page.locator('[data-testid^="row:"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path!))).map((p) => p.slice(p.lastIndexOf('/') + 1)).join(' ');

  try {
    await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
    await page.evaluate(() => {
      localStorage.removeItem('kuraa:folder-view');
      localStorage.removeItem('kuraa:outline');
    });
    await page.getByTestId(`folder:${folder}`).click();

    // The cards: the label's edge and the keywords' dots as the workspace chose; the keywords only shown.
    await expect(page.getByTestId(`card:${folder}/a.md`)).toHaveCSS('border-top-color', 'rgb(39, 174, 96)');
    const shown = page.getByTestId(`card-keywords:${folder}/a.md`);
    await expect(page.getByTestId(`card-keywords:${folder}/a.md-tag`)).toHaveText(['harbour', 'night']);
    await expect(shown.locator('.field-input-tag-dot').first()).toHaveCSS('background-color', 'rgb(142, 68, 173)');
    await expect(shown.locator('button, input')).toHaveCount(0);
    await expect(page.getByTestId(`card-keywords:${folder}/c.md`)).toHaveCount(0);

    // The outline: the label's column by its name here; the keywords edited in their row, into the header.
    await page.getByTestId('cork-view:corkboard:outline').click();
    await expect(page.getByTestId('cork-head:label')).toHaveText('POV');
    await expect(page.getByTestId(`row-label:${folder}/b.md`)).toHaveAccessibleName('POV');
    await expect(page.getByTestId(`row-field:keywords:${folder}/a.md`).locator('.field-input-tag-dot').first()).toHaveCSS('background-color', 'rgb(142, 68, 173)');
    const keywords = page.getByTestId(`row-field:keywords:${folder}/c.md`).locator('input');
    await keywords.fill('storm, wind');
    await keywords.press('Enter');
    await expect.poll(() => readIn(`${folder}/c.md`)).toMatch(/keywords:\s*(\[storm, wind\]|- storm\s+- wind)\n/);
    await expect(page.getByTestId(`row-field:keywords:${folder}/c.md-tag`)).toHaveText(['storm×', 'wind×']);

    // Sorted by a heading: up, down, back to the folder's order; those without a value last.
    await expect.poll(rows).toBe('coast a.md b.md c.md');
    await page.getByTestId('cork-head:label').click();
    await expect.poll(rows).toBe('b.md a.md coast c.md');
    await expect(page.getByRole('columnheader', { name: 'POV' })).toHaveAttribute('aria-sort', 'ascending');
    // Not arranged by hand meanwhile: neither the keys nor a drag say an order.
    await page.getByTestId(`row-open:${folder}/b.md`).focus();
    await page.keyboard.press('Alt+ArrowDown');
    await page.getByTestId(`row:${folder}/a.md`).dragTo(page.getByTestId(`row:${folder}/b.md`), { sourcePosition: { x: 4, y: 4 }, targetPosition: { x: 4, y: 4 } });
    await expect.poll(rows).toBe('b.md a.md coast c.md');
    // A row changed stays where it is while you are in the rows, and takes its place after.
    await page.getByTestId(`row-label:${folder}/b.md`).fill('Zeno');
    await page.getByTestId(`row-label:${folder}/b.md`).press('Enter');
    await expect.poll(() => readIn(`${folder}/b.md`)).toContain('label: Zeno\n');
    expect(await rows()).toBe('b.md a.md coast c.md');
    await page.getByTestId('cork-title').click();
    await expect.poll(rows).toBe('a.md b.md coast c.md');
    await page.getByTestId('cork-head:label').click();
    await expect.poll(rows).toBe('b.md a.md coast c.md');
    await page.getByTestId('cork-head:label').click();
    await expect.poll(rows).toBe('coast a.md b.md c.md');
    expect(orderOf(folder)()).toBe('');

    // Columns chosen: the status hidden, the workspace's own field shown and set; kept after a reload, with the sort.
    await page.getByTestId('cork-columns').click();
    await page.getByTestId('cork-column:status').click();
    await expect(page.getByTestId('cork-head:status')).toHaveCount(0);
    await page.getByTestId('cork-columns').click();
    await page.getByTestId('cork-column:tone').click();
    await expect(page.getByTestId('cork-head:tone')).toHaveText('Tone');
    await expect(page.getByTestId(`row-field:tone:${folder}/b.md`).locator('select')).toHaveValue('calm');
    await page.getByTestId(`row-field:tone:${folder}/a.md`).locator('select').selectOption('tense');
    await expect.poll(() => readIn(`${folder}/a.md`)).toContain('tone: tense\n');
    await page.getByTestId('cork-head:file.words').click();
    await page.getByTestId('cork-head:file.words').click();
    // (A folder by its words, among the documents.)
    await expect.poll(rows).toBe('b.md a.md coast c.md');
    await page.reload();
    await page.getByTestId(`folder:${folder}`).click();
    await expect(page.getByTestId('cork-head:tone')).toBeVisible();
    await expect(page.getByTestId('cork-head:status')).toHaveCount(0);
    await expect.poll(rows).toBe('b.md a.md coast c.md');
  } finally {
    await detailsSettings({});
  }
});
