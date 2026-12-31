// Order and Compile over folders (docs/decisions/0093-order-and-compile-over-folders.md):
// a folder arranged in the file tree by hand (Alt+↓, and by dragging between
// rows), kept in its .kuraa-order; a document dragged in from another folder,
// to a place; back to by name. A document left out of Export (faded) and put
// back; Export… on the folder's menu opens its panel. Where Podman runs: the
// folder compiled to HTML, its chapters in order, without what is left out;
// and to EPUB with a book's own settings (0106): its author, a cover, a table
// of contents, chapters numbered, scenes without titles and a separator. A
// dedication as its front matter, and its figures numbered by chapter (1115); its
// top folders as parts, and its chapters' numbers in words on lines of their own
// (1116).
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { podmanWorks } from '../../../components/env-podman/src/index.js';
import { pandocWasm, typstParts } from '../../../components/render-pandoc/src/where.js';
import { ASKED_BY } from '../../../contracts/feature-kit/src/routes.js';
import { E2E } from './env.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
/** Who asks a feature's typed route (0417 §8), in its header. */
const askedBy = (person: { name: string; email: string; color: string }) => ({ [ASKED_BY]: encodeURIComponent(JSON.stringify(person)) });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};
const doc = (path: string, title: string, body = 'Text.') => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: `---\ntitle: ${title}\n---\n\n${body}\n` }) });
/** The folder's order, as its file names it. */
const orderOf = (folder: string) => () => readIn(`${folder}/.kuraa-order`).split('\n').filter((l) => l && !l.startsWith('#')).join(' ');
/** The folder's rows, top to bottom, as the tree shows them. */
const rowsIn = (page: Page, folder: string) => async () =>
  (await page.locator(`.files-tree [role="treeitem"][data-path^="${folder}/"]`).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path!))).map((p) => p.slice(p.lastIndexOf('/') + 1)).join(' ');

test('a folder arranged by hand in the file tree; a document left out of Export and put back', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `book-${id}`;
  for (const [name, title] of [['a.md', 'Arrival'], ['b.md', 'Boats\nstatus: Final draft'], ['c.md', 'Coast']] as const) expect((await doc(`${folder}/${name}`, title)).status).toBe(201);
  // Beside the book in the tree (book-<id>-loose sorts after book-<id>): both in view, a drag between them never scrolls.
  expect((await doc(`${folder}-loose/tide.md`, 'Tide')).status).toBe(201);
  const row = (path: string) => page.getByTestId(`file:${path}`);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  // By name at first.
  await expect.poll(rowsIn(page, folder)).toBe('a.md b.md c.md');

  // Alt+↓: Arrival after Boats, kept in the folder's order.
  // The row holding the focus before the key: given it while the page still settles (the blank document opening late,
  // the tree drawn again), it can lose it, and the key then went nowhere (no order written, on WebKit).
  const arrival = page.locator(`[role="treeitem"][data-path="${folder}/a.md"]`);
  await expect(async () => {
    await arrival.focus();
    await expect(arrival).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(orderOf(folder)).toBe('b.md a.md c.md');
  await expect.poll(rowsIn(page, folder)).toBe('b.md a.md c.md');

  // Dragged onto the upper half of Boats: Coast first.
  const target = row(`${folder}/b.md`);
  const box = (await target.boundingBox())!;
  await row(`${folder}/c.md`).dragTo(target, { targetPosition: { x: 20, y: 2 } });
  await expect.poll(orderOf(folder)).toBe('c.md b.md a.md');
  // The tree drawn in that order before the next drag: dragged onto rows still moving, it lands elsewhere.
  await expect.poll(rowsIn(page, folder)).toBe('c.md b.md a.md');

  // From another folder, onto the lower half of Coast: moved there, after it.
  await row(`${folder}-loose/tide.md`).dragTo(row(`${folder}/c.md`), { targetPosition: { x: 20, y: Math.round(box.height * 0.85) } });
  await expect.poll(orderOf(folder)).toBe('c.md tide.md b.md a.md');
  await expect(row(`${folder}/tide.md`)).toBeVisible();

  // Export… on the folder's menu: its panel, for it, with its outline in the tree's order.
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await expect(page.getByTestId('compile-folder')).toHaveText(`Export “${folder}”`);
  await expect(page.getByTestId('compile-title')).toHaveValue(folder);
  const outline = page.getByTestId('compile-outline');
  await expect(outline.locator('.compile-name')).toHaveText(['Coast', 'Tide', 'Boats', 'Arrival']);

  // Left out from the outline: unticked, faded in the file tree too; put back.
  await page.getByTestId(`compile-include:${folder}/tide.md`).uncheck();
  await expect(page.getByTestId(`mark:left-out:${folder}/tide.md`)).toBeAttached();
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('exclude:\n  - tide.md\n');
  await expect(page.getByTestId(`compile-row:${folder}/tide.md`)).toHaveClass(/\bcompile-row-out\b/);
  await page.getByTestId(`compile-include:${folder}/tide.md`).check();
  await expect(page.getByTestId(`mark:left-out:${folder}/tide.md`)).toHaveCount(0);

  // Only what is of a status (1134): the rest fades, and the folder keeps it.
  await page.getByTestId('compile-status:Final draft').check();
  await expect(outline.locator('.compile-row:not(.compile-row-out) .compile-name')).toHaveText(['Boats']);
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('statuses:\n  - Final draft\n');
  await page.getByTestId('compile-status:Final draft').uncheck();
  await expect(outline.locator('.compile-row-out')).toHaveCount(0);
  // A dialog over the page (0816): closed, the file tree to hand again.
  await page.getByTestId('compile-close').click();
  await expect(page.getByTestId('compile-panel')).toHaveCount(0);

  // Back to by name, from the folder's menu.
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:sort-by-name').click();
  await expect.poll(rowsIn(page, folder)).toBe('a.md b.md c.md tide.md');
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await expect(page.getByTestId('compile-title')).toHaveValue(folder);

  // Someone else sets the book's title while this dialog is open (0136): shown here; and Compile, which keeps the
  // format compiled to, does not put back the title this panel had (it sends a title only where it was changed here).
  const elsewhere = { name: 'Editor', email: 'e@example.org', color: '#654321' };
  expect((await api('/api/features/compile/settings', { method: 'POST', headers: askedBy(elsewhere), body: JSON.stringify({ folder, title: 'Set elsewhere' }) })).status).toBe(200);
  await expect(page.getByTestId('compile-title')).toHaveValue('Set elsewhere');
  const kept = page.waitForRequest((r) => r.url().includes('/api/features/compile/settings') && r.method() === 'POST');
  await page.getByTestId('compile-button').click();
  expect(JSON.parse((await kept).postData()!)).toEqual({ folder, format: 'docx' });
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('format: docx\n');
  expect(readIn(`${folder}/.kuraa-compile.yml`)).toContain('title: Set elsewhere\n');
});

test('a folder compiled to HTML: in the tree’s order, how deep each is its heading’s level, without what is left out', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched');
  test.setTimeout(600_000);
  const id = Date.now().toString(36);
  const folder = `compiled-${id}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.\n\n# The quay\n\nBoats.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Small ones.')).status).toBe(201);
  expect((await doc(`${folder}/notes.md`, 'Notes', 'NOT IN THE BOOK.')).status).toBe(201);
  expect((await doc(`${folder}/North/c.md`, 'Cliffs', 'High ones.')).status).toBe(201);
  expect((await doc(`${folder}/drafts/d.md`, 'Dunes', 'Sandy ones.')).status).toBe(201);
  expect((await api('/api/order', { method: 'POST', body: JSON.stringify({ folder, names: ['b.md', 'North', 'a.md', 'drafts'] }) })).status).toBe(200);
  expect((await api('/api/features/compile/include', { method: 'POST', headers: askedBy({ name: 'Writer', email: 'w@example.org', color: '#123456' }), body: JSON.stringify({ path: `${folder}/notes.md`, include: false }) })).status).toBe(200);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  // The outline: each row at its heading's level; drafts given no heading there (Dunes up a level), marked so in the tree.
  const level = (path: string) => page.getByTestId(`compile-row:${folder}/${path}`).locator('.compile-level');
  await expect(level('North/c.md')).toHaveText('##');
  await expect(level('drafts/d.md')).toHaveText('##');
  await page.getByTestId(`compile-heading:${folder}/drafts`).uncheck();
  await expect(level('drafts/d.md')).toHaveText('#');
  await expect(level('drafts')).toHaveText('–');
  await expect(page.getByTestId(`mark:no-heading:${folder}/drafts`)).toBeAttached();
  await page.getByTestId('compile-title').fill('The Coast');
  await page.getByTestId('compile-format:html').check();
  const download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${folder}.html`);
  const html = readFileSync((await file.path())!, 'utf8');
  expect(html).toContain('The Coast');
  // Boats, North (Cliffs in it, a level down), Arrival (its own section below it), Dunes (drafts has no heading): the folder's order; Notes left out.
  const at = (text: string) => html.indexOf(text);
  expect(at('Small ones.')).toBeGreaterThan(-1);
  expect([at('Small ones.'), at('High ones.'), at('We came by sea.'), at('Sandy ones.')]).toEqual([...[at('Small ones.'), at('High ones.'), at('We came by sea.'), at('Sandy ones.')]].sort((a, b) => a - b));
  expect(html).toMatch(/<h1[^>]*>Boats<\/h1>/);
  expect(html).toMatch(/<h1[^>]*>North<\/h1>/);
  expect(html).toMatch(/<h2[^>]*>Cliffs<\/h2>/);
  expect(html).toMatch(/<h2[^>]*>The quay<\/h2>/);
  expect(html).toMatch(/<h1[^>]*>Dunes<\/h1>/);
  expect(html).not.toMatch(/<h\d[^>]*>drafts<\/h\d>/);
  expect(html).not.toContain('NOT IN THE BOOK');
  await expect(page.getByTestId('compile-saved')).toBeVisible();
  // Its title and format kept for the folder: a book by its name.
  await expect(page.getByTestId(`mark:compiled:${folder}`)).toBeAttached();
});

test('a folder compiled to EPUB with its own settings: author, cover, contents, chapters, scenes run on with a separator (0106)', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched');
  test.setTimeout(600_000);
  const id = Date.now().toString(36);
  const folder = `epub-${id}`;
  expect((await doc(`${folder}/Arrival/a.md`, 'Boat', 'The boat came in.')).status).toBe(201);
  expect((await doc(`${folder}/Arrival/b.md`, 'Quay', 'The quay was empty.')).status).toBe(201);
  expect((await doc(`${folder}/Departure/c.md`, 'Tide', 'The tide went out.')).status).toBe(201);
  // A cover: an image in the workspace (a pixel).
  mkdirSync(join(E2E.dir, folder, 'art'), { recursive: true });
  writeFileSync(join(E2E.dir, folder, 'art', 'cover.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await page.getByTestId('compile-title').fill('The Coast');
  await page.getByTestId('compile-subtitle').fill('A novel');
  await page.getByTestId('compile-author').fill('Ada Byron');
  await page.getByTestId('compile-author').press('Tab');
  await page.getByTestId('compile-format:epub').check();
  // The Word template is for Word only; the cover, for EPUB.
  await expect(page.getByTestId('compile-template')).toHaveCount(0);
  await page.getByTestId('compile-cover').selectOption(`${folder}/art/cover.png`);
  await page.getByTestId('compile-toc').check();
  await page.getByTestId('compile-numbering').selectOption('chapters');
  await page.getByTestId('compile-separator').fill('#');
  await page.getByTestId('compile-separator').press('Tab');
  // Arrival's scenes without titles: no heading of their own in the outline.
  const level = (path: string) => page.getByTestId(`compile-row:${folder}/${path}`).locator('.compile-level');
  await expect(level('Arrival/a.md')).toHaveText('##');
  await page.getByTestId(`compile-titles:${folder}/Arrival`).uncheck();
  await expect(level('Arrival/a.md')).toHaveText('–');
  await expect(level('Departure/c.md')).toHaveText('##');
  // All kept in the folder's Compile file, as each was changed.
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('author: Ada Byron');
  const kept = readIn(`${folder}/.kuraa-compile.yml`);
  for (const line of ['subtitle: A novel', 'toc: true', 'numbering: chapters', 'separator: "#"', `cover-image: ${folder}/art/cover.png`]) expect(kept).toContain(line);
  await expect.poll(() => readIn(`${folder}/Arrival/.kuraa-compile.yml`)).toContain('titles: false');

  const download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${folder}.epub`);
  const epub = (await file.path())!;
  const entries = execFileSync('unzip', ['-Z1', epub], { encoding: 'utf8' }).split('\n').filter(Boolean);
  expect(entries).toContain('mimetype');
  // The cover: its page, and the image (pandoc names it).
  expect(entries.some((e) => /cover\.xhtml$/.test(e))).toBe(true);
  expect(entries.some((e) => /^EPUB\/media\/.*\.png$/.test(e))).toBe(true);
  const read = (pattern: RegExp) => entries.filter((e) => pattern.test(e)).map((e) => execFileSync('unzip', ['-p', epub, e], { encoding: 'utf8' })).join('\n');
  expect(read(/\.opf$/)).toContain('Ada Byron');
  const text = read(/\.xhtml$/);
  expect(text).toContain('Chapter 1: Arrival');
  expect(text).toContain('Chapter 2: Departure');
  // The scenes run on under their chapter, the separator between them; Tide keeps its title.
  expect(text).not.toMatch(/<h\d[^>]*>Boat<\/h\d>/);
  expect(text).toMatch(/The boat came in\.[\s\S]*class="scene-break"[\s\S]*#[\s\S]*The quay was empty\./);
  expect(text).toMatch(/<h2[^>]*>Tide<\/h2>/);
  await expect(page.getByTestId('compile-saved')).toBeVisible();
});

test('a folder compiled to Word with a template from the workspace, and to PDF with contents and every heading numbered (0106)', async ({ page }) => {
  test.skip(!pandocWasm() || !typstParts(), 'pandoc and Typst have not been fetched');
  test.setTimeout(600_000);
  const id = Date.now().toString(36);
  const folder = `word-${id}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', 'We came by sea.')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', 'Small ones.')).status).toBe(201);
  const renderLog = async (format: string) => ((await (await api(`/api/renders?path=${encodeURIComponent(`${folder}/`)}`)).json()) as { renders: { format: string; log: string }[] }).renders.find((r) => r.format === format)?.log ?? '';

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await page.getByTestId('compile-numbering').selectOption('chapters');
  // Word, first without a template: what it makes becomes one, in the workspace.
  await page.getByTestId('compile-format:docx').check();
  let download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  const first = await download;
  expect(first.suggestedFilename()).toBe(`${folder}.docx`);
  const docx = (await first.path())!;
  expect(execFileSync('unzip', ['-p', docx, 'word/document.xml'], { encoding: 'utf8' })).toContain('Chapter 1: Arrival');
  mkdirSync(join(E2E.dir, folder, 'templates'), { recursive: true });
  writeFileSync(join(E2E.dir, folder, 'templates', 'house.docx'), readFileSync(docx));

  // Export… again: the template to choose, kept for the folder, given to pandoc.
  await page.getByTestId('compile-close').click();
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await page.getByTestId('compile-template').selectOption(`${folder}/templates/house.docx`);
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain(`reference-doc: ${folder}/templates/house.docx`);
  download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  await download;
  expect(await renderLog('docx')).toMatch(/--reference-doc=\S*reference\.docx/);

  // PDF: a table of contents, every heading numbered.
  await page.getByTestId('compile-format:pdf').check();
  await expect(page.getByTestId('compile-template')).toHaveCount(0);
  await page.getByTestId('compile-toc').check();
  await page.getByTestId('compile-numbering').selectOption('sections');
  download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  const pdf = await download;
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe('%PDF-');
  expect(await renderLog('pdf')).toMatch(/--toc --number-sections/);
});

test('a dedication as front matter, before the contents and without its title, and figures numbered by chapter (1115)', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched');
  test.setTimeout(600_000);
  const folder = `front-${Date.now().toString(36)}`;
  const figure = (name: string) => `![${name}](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==){#fig-${name.toLowerCase()}}`;
  expect((await doc(`${folder}/a.md`, 'Arrival', figure('Quay'))).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats', `${figure('Boat')}\n\nSee @fig-boat.`)).status).toBe(201);
  expect((await doc(`${folder}/d.md`, 'Dedication', 'For M.')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await page.getByTestId('compile-format:html').check();
  await page.getByTestId('compile-toc').check();
  // Offered once its chapters are numbered.
  await expect(page.getByTestId('compile-figures-by-chapter')).toHaveCount(0);
  await page.getByTestId('compile-numbering').selectOption('chapters');
  await page.getByTestId('compile-figures-by-chapter').check();
  const level = page.getByTestId(`compile-row:${folder}/d.md`).locator('.compile-level');
  await expect(level).toHaveText('#');
  await page.getByTestId(`compile-front:${folder}/d.md`).check();
  await expect(level).toHaveText('–');
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('front-matter:\n  - d.md\n');
  await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain('figures-by-chapter: true\n');

  const download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  // (pandoc breaks its lines where they are long.)
  const html = readFileSync((await (await download).path())!, 'utf8').replace(/\s+/g, ' ');
  expect(html).toMatch(/For M\.[\s\S]*<nav id="TOC"[\s\S]*Chapter 1: Arrival[\s\S]*Chapter 2: Boats[\s\S]*<\/nav>/);
  expect(html).not.toContain('Dedication');
  expect(html).toContain('<strong>Figure 1.1:</strong> Quay');
  expect(html).toContain('<strong>Figure 2.1:</strong> Boat');
  expect(html).toContain('<a href="#fig-boat">Figure 2.1</a>');
});

test('top folders as parts, and chapter numbers in words on a line of their own, kept for the folder (1116)', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched');
  test.setTimeout(600_000);
  const folder = `parts-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/shore/a.md`, 'Arrival', 'We came.')).status).toBe(201);
  expect((await doc(`${folder}/sea/b.md`, 'Departure', 'We left.')).status).toBe(201);
  expect((await doc(`${folder}/z.md`, 'Epilogue', 'Home.')).status).toBe(201);

  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:compile').click();
  await page.getByTestId('compile-format:html').check();
  await page.getByTestId('compile-toc').check();
  const level = (path: string) => page.getByTestId(`compile-row:${folder}/${path}`).locator('.compile-level');
  await expect(level('shore')).toHaveText('#');
  await expect(level('shore/a.md')).toHaveText('##');
  await page.getByTestId('compile-parts').check();
  await expect(level('shore')).toHaveText('Part');
  await expect(level('shore/a.md')).toHaveText('#');
  await expect(level('z.md')).toHaveText('#');
  // Offered where its chapters are numbered.
  await page.getByTestId('compile-numbering').selectOption('sections');
  await expect(page.getByTestId('compile-chapter-words')).toHaveCount(0);
  await page.getByTestId('compile-numbering').selectOption('chapters');
  await page.getByTestId('compile-chapter-words').check();
  await page.getByTestId('compile-chapter-line').check();
  for (const said of ['parts: true\n', 'chapter-words: true\n', 'chapter-line: true\n']) await expect.poll(() => readIn(`${folder}/.kuraa-compile.yml`)).toContain(said);

  const download = page.waitForEvent('download', { timeout: 590_000 });
  await page.getByTestId('compile-button').click();
  const html = readFileSync((await (await download).path())!, 'utf8').replace(/\s+/g, ' ');
  expect(/<nav id="TOC"[\s\S]*?<\/nav>/.exec(html)![0].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
    .toBe('Part I: sea Chapter One: Departure Part II: shore Chapter Two: Arrival Chapter Three: Epilogue');
  expect(html).toContain('Part I<br />sea</h1>');
  expect(html).toContain('Chapter Three<br />Epilogue</h1>');
});

test('a single document rendered to EPUB too, Markdown and R Markdown (0106)', async () => {
  test.skip(!podmanWorks(), 'Podman is not installed and running');
  test.setTimeout(600_000);
  const id = Date.now().toString(36);
  expect((await doc(`single-${id}/a.md`, 'Harbour', 'Gulls.')).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `single-${id}/b.Rmd`, content: '---\ntitle: Tides\n---\n\n```{r}\n1 + 1\n```\n' }) })).status).toBe(201);
  const by = { name: 'Writer', email: 'w@example.org', color: '#123456' };
  for (const [path, words] of [[`single-${id}/a.md`, 'Gulls.'], [`single-${id}/b.Rmd`, '## [1] 2']] as const) {
    const started = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path, format: 'epub', by }) });
    expect(started.status).toBe(202);
    await expect.poll(async () => ((await (await api(`/api/renders?path=${encodeURIComponent(path)}`)).json()) as { renders: { format: string; state: string; message: string }[] }).renders.find((r) => r.format === 'epub')?.state, { timeout: 590_000, intervals: [1000] }).toBe('done');
    const out = await api(`/api/renders/file?path=${encodeURIComponent(path)}&format=epub`);
    expect(out.headers.get('content-type')).toBe('application/epub+zip');
    const at = join(E2E.dir, '..', `single-${id}-${path.endsWith('md') ? 'md' : 'rmd'}.epub`);
    writeFileSync(at, Buffer.from(await out.arrayBuffer()));
    const text = execFileSync('unzip', ['-p', at, 'EPUB/text/*.xhtml'], { encoding: 'utf8' });
    expect(text).toContain(words);
  }
});

test('the last row in a folder, dragged left of its indent, lands after the folder (0161)', async ({ page }) => {
  const folder = `out-${Date.now().toString(36)}`;
  expect((await doc(`${folder}/inner/x.md`, 'Ex')).status).toBe(201);
  expect((await doc(`${folder}/inner/y.md`, 'Why')).status).toBe(201);
  expect((await doc(`${folder}/z.md`, 'Zed')).status).toBe(201);
  expect((await doc(`${folder}-loose/tide.md`, 'Tide')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const row = (path: string) => page.getByTestId(`file:${path}`);
  await expect.poll(rowsIn(page, folder)).toBe('inner x.md y.md z.md');
  // Why is the last row in inner, two levels in: its lower half, a level left of where its text starts (one indent
  // in), is after inner, in the folder above.
  const box = (await row(`${folder}/inner/y.md`).boundingBox())!;
  await row(`${folder}-loose/tide.md`).dragTo(row(`${folder}/inner/y.md`), { targetPosition: { x: 18, y: Math.round(box.height * 0.85) } });
  await expect.poll(orderOf(folder)).toBe('inner tide.md z.md');
  await expect(row(`${folder}/tide.md`)).toBeVisible();
  // Over its text, it is below Why, in inner.
  await row(`${folder}/z.md`).dragTo(row(`${folder}/inner/y.md`), { targetPosition: { x: 60, y: Math.round(box.height * 0.85) } });
  await expect.poll(orderOf(`${folder}/inner`)).toBe('x.md y.md z.md');
});

test('what is new in an arranged folder goes at its top and stays there, given a title or not (0306)', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `new-top-${id}`;
  expect((await doc(`${folder}/a.md`, 'Arrival')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats')).status).toBe(201);
  expect((await api('/api/order', { method: 'POST', body: JSON.stringify({ folder, names: ['b.md', 'a.md'] }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await expect.poll(rowsIn(page, folder)).toBe('b.md a.md');

  // New file… on the folder's menu, by its title (last by name): at the top, named there at once.
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:new-file').click();
  const dialog = page.getByTestId('new-file');
  await dialog.locator('input[name="title"]').fill('Zebra');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(orderOf(folder)).toBe('zebra.md b.md a.md');
  await expect.poll(rowsIn(page, folder)).toBe('zebra.md b.md a.md');

  // A new document in the folder shown (its corkboard): at the top while a draft, and there still once it has a title
  // and, left, is named after it.
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('cork-title')).toHaveText(folder);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  // The cursor in its text (0303): written first, which makes the draft; its title typed once it is made.
  await expect(page.getByTestId('editor')).toBeFocused();
  await page.keyboard.type('In the middle of it.');
  await expect.poll(orderOf(folder)).toMatch(/^untitled-\S+ zebra\.md b\.md a\.md$/);
  await expect.poll(rowsIn(page, folder)).toMatch(/^untitled-\S+ zebra\.md b\.md a\.md$/);
  await page.getByTestId('editor').locator('h1.editor-title').click();
  await page.keyboard.type('Middle');
  await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('Middle');
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect.poll(orderOf(folder)).toBe('middle.md zebra.md b.md a.md');
  await expect.poll(rowsIn(page, folder)).toBe('middle.md zebra.md b.md a.md');
});

test('a move is shown at once, before the host has made it; one the host refuses goes back', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `at-once-${id}`;
  expect((await doc(`${folder}/a.md`, 'Arrival')).status).toBe(201);
  expect((await doc(`${folder}/b.md`, 'Boats')).status).toBe(201);
  expect((await doc(`${folder}-from/tide.md`, 'Tide')).status).toBe(201);
  expect((await doc(`${folder}-from/a.md`, 'Another arrival')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await expect.poll(rowsIn(page, folder)).toBe('a.md b.md');

  // The host slow to move it: the file is in its new place in the tree long before.
  await page.route('**/api/files', async (route) => {
    if (route.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 2000));
    await route.continue();
  });
  const row = (path: string) => page.getByTestId(`file:${path}`);
  const box = (await row(`${folder}/a.md`).boundingBox())!;
  await row(`${folder}-from/tide.md`).dragTo(row(`${folder}/a.md`), { targetPosition: { x: 20, y: Math.round(box.height * 0.85) } });
  await expect.poll(rowsIn(page, folder), { timeout: 1000 }).toBe('a.md tide.md b.md');
  await expect.poll(() => readIn(`${folder}/tide.md`), { timeout: 10_000 }).toContain('Tide');
  await expect.poll(orderOf(folder), { timeout: 10_000 }).toBe('a.md tide.md b.md');

  // Onto a name the folder has already, which the host refuses: never shown there, where two rows would have one path
  // (1118), and said why. (The bar that says so pushes the rows down: closed before the next drag.)
  const said = page.getByTestId('error');
  await row(`${folder}-from/a.md`).dragTo(row(`${folder}/b.md`), { targetPosition: { x: 20, y: Math.round(box.height * 0.85) } });
  expect(await rowsIn(page, folder)()).toBe('a.md tide.md b.md');
  await expect(said).toContainText('exists', { timeout: 10_000 });
  await expect(row(`${folder}-from/a.md`)).toHaveCount(1);
  await expect.poll(rowsIn(page, folder)).toBe('a.md tide.md b.md');
  await said.getByRole('button', { name: 'Dismiss' }).click();
  await expect(said).toHaveCount(0);

  // Refused for another reason: shown there at once, then back where it was, saying why.
  await page.unroute('**/api/files');
  await page.route('**/api/files', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    await new Promise((r) => setTimeout(r, 2000));
    await route.fulfill({ status: 403, json: { error: 'Not in this folder' } });
  });
  await row(`${folder}/b.md`).dragTo(page.getByTestId(`folder:${folder}-from`));
  await expect(row(`${folder}/b.md`)).toHaveCount(0, { timeout: 1000 });
  await expect(row(`${folder}/b.md`)).toBeVisible({ timeout: 10_000 });
  await expect(said).toContainText('Not in this folder');
  await expect.poll(rowsIn(page, folder)).toBe('a.md tide.md b.md');
});
