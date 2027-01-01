// Links between documents (docs/decisions/0182-links-between-documents.md): made by typing [[ or with Link to
// document…, written by the id the document carries, shown as its title as it is now, followed by ⌘-click wherever it
// is, listed in Linked from, and in a render the document's title.
import { expect, test, type Page } from '@playwright/test';
import { pandocWasm } from '../../../components/render-pandoc/src/where.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
import { openComponents } from './settings.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const make = async (path: string, content: string) => expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
const text = async (path: string) => (await api(`/api/files?path=${encodeURIComponent(path)}`)).text();
const idOf = async (path: string) => /^kuraa-document-id: ([a-z0-9]{8})$/m.exec(await text(path))?.[1] ?? null;

async function open(page: Page, path: string) {
  await page.goto(`/?token=${E2E.token}&name=Linker&email=l%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  // The editor made again with the components on (Links among them: its [[ list said on the editor), which a selection made
  // before would not survive.
  await expect(page.getByTestId('editor')).toHaveAttribute('data-link-list', '');
}

/** The cursor at the end of the paragraph holding these words (once the document is there, its room joined). */
async function endOf(page: Page, words: string) {
  const p = page.getByTestId('editor').locator('p', { hasText: words });
  await expect(p).toBeVisible();
  await expect(page.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');
  await p.click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
}

test('a document included in another is a box naming it: opened by a click, its line as written while the cursor is in it, and followed as it moves (1157)', async ({ page }) => {
  const folder = `runs/included-${Date.now().toString(36)}`;
  await make(`${folder}/_methods.md`, 'How it was done.\n');
  await make(`${folder}/paper.md`, 'Begins.\n\n{{< include _methods.md >}}\n\nEnds.\n');
  await open(page, `${folder}/paper.md`);
  const box = page.getByTestId('editor').locator('.format-pandoc-include');
  await expect(box.locator('a')).toHaveText('_methods.md');
  await expect(box).not.toHaveClass(/format-pandoc-include-open/);
  // Moved into by the keys: the line as it is written, typed in.
  await endOf(page, 'Begins.');
  await page.keyboard.press('ArrowDown');
  await expect(box).toHaveClass(/format-pandoc-include-open/);
  await endOf(page, 'Ends.');
  // The box closes as the editor learns where the cursor went, by the browser's selectionchange, a few milliseconds later.
  await expect(box).not.toHaveClass(/format-pandoc-include-open/);
  await page.keyboard.press('Enter');
  await page.keyboard.type('{{< include other.md >}}');
  await expect.poll(() => text(`${folder}/paper.md`), { timeout: 10_000 }).toContain('Ends.\n\n{{< include other.md >}}\n');
  // The document it names renamed: named so here.
  expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: `${folder}/_methods.md`, to: `${folder}/method.md` }) })).status).toBe(200);
  await expect(box.first().locator('a')).toHaveText('method.md');
  await box.first().locator('a').click();
  await expect(page.getByTestId('editor')).toContainText('How it was done.');
});

test('[[ links to a document by its id, shown as its title as it is now, followed by ⌘-click, and listed in Linked from', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `runs/links-${stamp}`;
  await make(`${folder}/storm.md`, `---\ntitle: Storm ${stamp}\n---\n\nRain all day.\n`);
  await make(`${folder}/plain.md`, `# Plain ${stamp}\n\nNo header.\n`);
  await make(`${folder}/notes.md`, `---\ntitle: Notes ${stamp}\n---\n\nSee\n`);
  const storm = (await idOf(`${folder}/storm.md`))!;
  expect(storm).toBeTruthy();
  expect(await idOf(`${folder}/plain.md`)).toBeNull();
  await open(page, `${folder}/notes.md`);

  // [[ and a few letters: the documents by title; Enter puts a link there, shown as the title.
  await endOf(page, 'See');
  await page.keyboard.type(` [[Storm ${stamp}`);
  const picker = page.getByTestId('link-picker');
  await expect(picker.getByTestId(`link-option:${folder}/storm.md`)).toBeVisible();
  // Its icon beside it, its type's as it has none of its own (1118).
  await expect(picker.getByTestId(`link-option:${folder}/storm.md`).locator('.links-option-icon svg')).toBeVisible();
  await page.keyboard.press('Enter');
  const links = page.getByTestId('editor').getByTestId('doc-link');
  await expect(links.first()).toHaveText(`Storm ${stamp}`);
  await expect.poll(() => text(`${folder}/notes.md`), { timeout: 10_000 }).toContain(`See [doc:${storm}](doc:${storm})`);

  // One with no id yet is given one, in its own header, as the link is made.
  // A document without a title is listed, and shown, by its filename: found here by its path.
  await page.keyboard.type(` and [[links-${stamp}/plain`);
  await expect(picker.getByTestId(`link-option:${folder}/plain.md`)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(links.nth(1)).toHaveText('plain.md', { timeout: 10_000 });
  await expect.poll(() => idOf(`${folder}/plain.md`), { timeout: 10_000 }).not.toBeNull();
  const plain = (await idOf(`${folder}/plain.md`))!;
  await expect.poll(() => text(`${folder}/notes.md`), { timeout: 10_000 }).toContain(`[doc:${storm}](doc:${storm}) and [doc:${plain}](doc:${plain})`);

  // Retitled: the link shows the title as it is now; nothing in the linking document changes.
  expect((await api('/api/documents/header', { method: 'POST', body: JSON.stringify({ path: `${folder}/storm.md`, fields: { title: `Great storm ${stamp}` }, by: { name: 'Ada', email: 'ada@example.org', color: '#d33' } }) })).status).toBe(200);
  await expect(links.first()).toHaveText(`Great storm ${stamp}`, { timeout: 10_000 });
  expect(await text(`${folder}/notes.md`)).toContain(`See [doc:${storm}](doc:${storm})`);

  // Moved: the same link opens it where it is now.
  expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: `${folder}/storm.md`, to: `${folder}/moved/storm.md` }) })).status).toBe(200);
  const where = async () => ((await (await api('/api/features/links/ids')).json()) as { ids: Record<string, string> }).ids[storm];
  await expect.poll(where, { timeout: 10_000 }).toBe(`${folder}/moved/storm.md`);
  // Followed again where the page has not heard of the move yet: the host knows it first.
  await expect(async () => {
    if (await links.count()) await links.first().click({ modifiers: [MOD], timeout: 1000 });
    await expect(page.getByTestId('editor')).toContainText('Rain all day.', { timeout: 1000 });
  }).toPass({ timeout: 15_000 });

  // Linked from: the notes, opened by a click.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-linked-from').click();
  const from = page.getByTestId('linked-from');
  await expect(from.getByTestId(`linked-from:${folder}/notes.md`)).toContainText(`Notes ${stamp}`);
  await from.getByTestId(`linked-from:${folder}/notes.md`).click();
  await expect(page.getByTestId('editor')).toContainText('See');
  await expect(links.first()).toHaveText(`Great storm ${stamp}`);

  // Its id is Links' own: not among the fields of Document settings, which lists its title.
  await page.getByTestId(`file:${folder}/notes.md`).click({ button: 'right' });
  await page.getByTestId('context:document-settings').click();
  const header = page.getByTestId('header');
  await expect(header.getByTestId('header-field:title')).toBeVisible();
  await expect(header.getByTestId('header-field:kuraa-document-id')).toBeHidden();
});

test('a document dragged from the sidebar onto the text with ⌥ held is linked there; the document open stays open', async ({ page, browserName }) => {
  // Firefox's drag events do not say ⌥ is held (as Playwright drives it, at least): the drop is the pane's there.
  test.skip(browserName === 'firefox', 'Firefox gives drag events no ⌥');
  const stamp = Date.now().toString(36);
  const folder = `runs/link-drop-${stamp}`;
  await make(`${folder}/gulls.md`, `---\ntitle: Gulls ${stamp}\n---\n\nLoud.\n`);
  await make(`${folder}/shore.md`, `---\ntitle: Shore ${stamp}\n---\n\nOn the rocks we saw\n`);
  const gulls = (await idOf(`${folder}/gulls.md`))!;
  await open(page, `${folder}/shore.md`);
  const row = page.getByTestId(`file:${folder}/gulls.md`);
  const para = page.getByTestId('editor').locator('p', { hasText: 'On the rocks' });
  await row.scrollIntoViewIfNeeded();
  const a = (await row.boundingBox())!;
  const b = (await para.boundingBox())!;
  await page.keyboard.down('Alt');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
  // Past the end of the line: the link goes at its end.
  await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => text(`${folder}/shore.md`), { timeout: 10_000 }).toContain(`On the rocks we saw[doc:${gulls}](doc:${gulls})`);
  await expect(page.getByTestId('editor').getByTestId('doc-link')).toHaveText(`Gulls ${stamp}`);
  await expect(page.getByTestId('editor')).toContainText('On the rocks');

  // Several chosen, dragged so (1118), beside the document in a pane of its own: a link to each, in their order.
  await make(`${folder}/terns.md`, `---\ntitle: Terns ${stamp}\n---\n\nWhite.\n`);
  const terns = (await idOf(`${folder}/terns.md`))!;
  await page.getByTestId(`file:${folder}/gulls.md`).click({ modifiers: ['Alt'] });
  await page.getByTestId(`file:${folder}/terns.md`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
  await expect(page.getByTestId('one-text-title')).toHaveText('2 chosen');
  const shore = page.getByTestId('pane').first().getByTestId('editor').locator('p', { hasText: 'On the rocks' });
  const from = (await page.getByTestId(`file:${folder}/terns.md`).boundingBox())!;
  const into = (await shore.boundingBox())!;
  await page.keyboard.down('Alt');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 4 });
  await page.mouse.move(into.x + into.width - 4, into.y + into.height - 6, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => text(`${folder}/shore.md`), { timeout: 10_000 }).toContain(`[doc:${gulls}](doc:${gulls}) [doc:${terns}](doc:${terns})`);
});

test('Link to document… makes the selected words a link to a document', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `runs/link-words-${stamp}`;
  await make(`${folder}/quay.md`, `---\ntitle: Quay ${stamp}\n---\n\nBoats.\n`);
  await make(`${folder}/day.md`, `---\ntitle: Day ${stamp}\n---\n\nWe walked to the harbour\n`);
  const quay = (await idOf(`${folder}/quay.md`))!;
  await open(page, `${folder}/day.md`);
  // The last word selected, and still so a moment later: the room's first edits, arriving as the whole document put in
  // again, may take a selection made as it opened back to the start; then it is made again, as a person would.
  await expect(async () => {
    await endOf(page, 'We walked');
    for (let i = 0; i < 'harbour'.length; i++) await page.keyboard.press('Shift+ArrowLeft');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => getSelection()?.toString())).toBe('harbour');
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press(`${MOD}+Shift+L`);
  const field = page.getByTestId('link-chooser-field');
  await expect(field).toBeFocused();
  await field.fill(`Quay ${stamp}`);
  await expect(page.getByTestId('link-chooser').getByTestId(`link-option:${folder}/quay.md`)).toBeVisible();
  await field.press('Enter');
  await expect(page.getByTestId('link-chooser')).toHaveCount(0);
  await expect.poll(() => text(`${folder}/day.md`), { timeout: 10_000 }).toContain(`We walked to the [harbour](doc:${quay})`);
  await expect(page.getByTestId('editor').locator('a', { hasText: 'harbour' })).toHaveAttribute('href', `doc:${quay}`);
});

test('a link to a document reads as its title in Preview', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched (node dev/scripts/fetch-render-tools.mjs)');
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const folder = `runs/links-render-${stamp}`;
  await make(`${folder}/cliffs.md`, `---\ntitle: Cliffs ${stamp}\n---\n\nHigh.\n`);
  const cliffs = (await idOf(`${folder}/cliffs.md`))!;
  await make(`${folder}/walk.md`, `---\ntitle: Walk ${stamp}\n---\n\nUp to [doc:${cliffs}](doc:${cliffs}) at noon, as <doc:${cliffs}> was written before.\n`);
  await open(page, `${folder}/walk.md`);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const panel = page.getByTestId('preview-panel');
  await expect(panel.getByTestId('render-status')).toContainText('Rendered to HTML.', { timeout: 60_000 });
  const body = page.frameLocator('[data-testid="render-frame"]').locator('body');
  await expect(body).toContainText(`Up to Cliffs ${stamp} at noon, as Cliffs ${stamp} was written before.`);
  await expect(body).not.toContainText('doc:');
});

test('[[ and # link to a heading, shown after its document’s title, still found once the heading is reworded', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `runs/link-heading-${stamp}`;
  await make(`${folder}/harbour.md`, `---\ntitle: Harbour ${stamp}\n---\n\n# Arrival\n\nWe came.\n\n# The Quay\n\nBoats.\n`);
  await make(`${folder}/log.md`, `---\ntitle: Log ${stamp}\n---\n\nSee\n`);
  const harbour = (await idOf(`${folder}/harbour.md`))!;
  await open(page, `${folder}/log.md`);
  await endOf(page, 'See');
  await page.keyboard.type(` [[Harbour ${stamp}#qua`);
  const option = page.getByTestId('link-picker').getByTestId(`link-option:${folder}/harbour.md#the-quay`);
  await expect(option).toBeVisible();
  await page.keyboard.press('Enter');
  const link = page.getByTestId('editor').getByTestId('doc-link');
  await expect(link).toHaveText(`Harbour ${stamp} › The Quay`);
  await expect.poll(() => text(`${folder}/log.md`), { timeout: 10_000 }).toContain(`See [doc:${harbour}#the-quay](doc:${harbour}#the-quay)`);

  // Reworded outside the app: the link, as it was written, still finds it.
  writeFileSync(join(E2E.dir, folder, 'harbour.md'), (await text(`${folder}/harbour.md`)).replace('# The Quay', '# The Old Quay'));
  await expect(link).toHaveText(`Harbour ${stamp} › The Old Quay`, { timeout: 10_000 });
  expect(await text(`${folder}/log.md`)).toContain(`[doc:${harbour}#the-quay](doc:${harbour}#the-quay)`);

  // Followed: the document, at the heading.
  await link.click({ modifiers: [MOD] });
  await expect(page.getByTestId('editor')).toContainText('Boats.');
});

test('a plain click in a link puts the cursor there and shows where it goes beside it, with Open and Edit (0250)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `runs/link-bubble-${stamp}`;
  await make(`${folder}/storm.md`, `---\ntitle: Storm ${stamp}\n---\n\nRain all day.\n`);
  const storm = (await idOf(`${folder}/storm.md`))!;
  const filler = Array.from({ length: 40 }, (_, i) => `Line ${i} of the crossing.`).join('\n\n');
  await make(
    `${folder}/notes.md`,
    `---\ntitle: Notes ${stamp}\n---\n\nRead [the web page](https://example.org/page) and [doc:${storm}](doc:${storm}), then [the quay](#the-quay).\n\n${filler}\n\n# The Quay\n\nBoats.\n`,
  );
  await open(page, `${folder}/notes.md`);
  const editor = page.getByTestId('editor');
  const bubble = page.getByTestId('link-bubble');
  await expect(editor).toHaveAttribute('contenteditable', 'true');

  // A web address: shown, Edit as ⌘K, Open beside the app.
  await editor.locator('a', { hasText: 'the web page' }).click();
  await expect(bubble.getByTestId('link-bubble-to')).toHaveText('https://example.org/page');
  await bubble.getByTestId('link-bubble-edit').click();
  const ask = page.getByTestId('ask');
  await expect(ask.locator('input')).toHaveValue('https://example.org/page');
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  const popup = page.waitForEvent('popup');
  await editor.locator('a', { hasText: 'the web page' }).click();
  await bubble.getByTestId('link-bubble-open').click();
  await (await popup).close();
  // The cursor out of the link: nothing beside it.
  await editor.locator('p', { hasText: 'Line 3 of' }).click();
  await expect(bubble).toBeHidden();

  // A heading of this document: scrolled to it.
  await editor.locator('a', { hasText: 'the quay' }).click();
  await bubble.getByTestId('link-bubble-open').click();
  await expect(editor.locator('h1', { hasText: 'The Quay' })).toBeInViewport();

  // A document's link (one piece, selected whole): its title, no Edit; Open opens it.
  await editor.getByTestId('doc-link').click();
  await expect(bubble.getByTestId('link-bubble-to')).toHaveText(`‘Storm ${stamp}’`);
  await expect(bubble.getByTestId('link-bubble-edit')).toBeHidden();
  await bubble.getByTestId('link-bubble-open').click();
  await expect(editor).toContainText('Rain all day.');
});

test('Settings › Components saves a file for Pandoc and Quarto, for rendering outside Kuraa', async ({ page }) => {
  await page.goto(`/?token=${E2E.token}&name=Linker&email=l%40example.org`);
  await openComponents(page, 'workspace');
  // On Links' page (0585): its settings for the workspace.
  await page.getByTestId('open-component-links').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('links-save-filter').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('kuraa-links.lua');
  const lua = readFileSync((await file.path())!, 'utf8');
  expect(lua).toContain('function Link(el)');
  expect(lua).toContain("document%-id");
});

test('a PDF is linked to by an id of its own, kept beside it, and found by it once it is moved (1156)', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const folder = `runs/links-pdf-${stamp}`;
  await make(`${folder}/notes.md`, `---\ntitle: Notes ${stamp}\n---\n\nSee\n`);
  writeFileSync(join(E2E.dir, folder, `smith-${stamp}.pdf`), '%PDF-1.4\n%%EOF\n');
  await open(page, `${folder}/notes.md`);
  await expect(page.getByTestId(`file:${folder}/smith-${stamp}.pdf`)).toBeVisible();
  await endOf(page, 'See');
  await page.keyboard.type(` [[smith-${stamp}`);
  await expect(page.getByTestId('link-picker').getByTestId(`link-option:${folder}/smith-${stamp}.pdf`)).toBeVisible();
  await page.keyboard.press('Enter');
  const link = page.getByTestId('editor').getByTestId('doc-link');
  await expect(link).toHaveText(`smith-${stamp}.pdf`, { timeout: 10_000 });
  const id = /^kuraa-document-id: ([a-z0-9]{8})$/m.exec(readFileSync(join(E2E.dir, folder, `smith-${stamp}.pdf.files/fields.yml`), 'utf8'))?.[1];
  expect(id).toBeTruthy();
  await expect.poll(() => text(`${folder}/notes.md`), { timeout: 10_000 }).toContain(`See [doc:${id}](doc:${id})`);
  // Moved: the link names it still, shows where it is now, and opens it.
  expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: `${folder}/smith-${stamp}.pdf`, to: `${folder}/read/paper-${stamp}.pdf` }) })).status).toBe(200);
  await expect(link).toHaveText(`paper-${stamp}.pdf`, { timeout: 10_000 });
  await link.click({ modifiers: [MOD] });
  await expect(page.getByTestId('shown-file')).toBeVisible();
  expect(await text(`${folder}/notes.md`)).toContain(`See [doc:${id}](doc:${id})`);
});
