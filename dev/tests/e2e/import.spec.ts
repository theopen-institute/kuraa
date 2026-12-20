// Importing (docs/decisions/0116-importing.md): Import… on a folder's menu; files it makes no documents of, several at
// once, and a Word document asked to be kept, added as they are (0571); a Word document chosen and made into a folder of
// chapters, opened; a Scrivener
// project's folder chosen and made into a folder as its binder is.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocRenderer } from '../../../components/render-pandoc/src/index.js';
import { pandocWasm } from '../../../components/render-pandoc/src/where.js';
import { E2E } from './env.js';
import { chooseFiles } from './choose.js';
/** A document's text without the id it was given as it was made (0182), which these checks are not about. */
const withoutId = (text: string) => text.replace(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?\n/m, '');

test.skip(!pandocWasm(), 'pandoc has not been fetched (node dev/scripts/fetch-render-tools.mjs)');

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
const readIn = (p: string) => {
  try {
    return readFileSync(join(E2E.dir, p), 'utf8');
  } catch {
    return '';
  }
};

/** A Word file, made from Markdown by the built-in pandoc. */
async function word(markdown: string): Promise<Buffer> {
  const scratch = mkdtempSync(join(tmpdir(), 'kuraa-docx-'));
  writeFileSync(join(scratch, 'in.md'), markdown);
  const r = await pandocRenderer.render({ scratch: join(scratch, 's'), workspace: scratch, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} }, { input: join(scratch, 'in.md'), format: 'docx' });
  expect(r.ok).toBe(true);
  return readFileSync(join(scratch, 's', r.output!));
}

/**
 * The page opened, and Import… chosen from a menu right-clicked as soon as it is there. Import… is the import
 * component's, which the page knows is on once the host has said which components are: that answer is held back here
 * until the menu is open (a busy computer), and the open menu gains Import… when it comes. A menu opened just as the
 * page opened lacked it for as long as it was open (the test failing on GitHub's runners now and then).
 */
async function openThenImport(page: Page, target: Locator): Promise<void> {
  let answer!: () => void;
  const held = new Promise<void>((ok) => (answer = ok));
  await page.route('**/api/features', async (r) => {
    await held;
    await r.continue();
  });
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await target.click({ button: 'right' });
  await expect(page.getByTestId('context-menu')).toBeVisible();
  await expect(page.getByTestId('context:import')).toHaveCount(0);
  answer();
  await page.getByTestId('context:import').click();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
}

test('Import… adds as they are what it makes no documents of, several files at once, and a Word document asked to be kept', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `kept-${id}`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/readme.md`, content: '# Kept\n' }) })).status).toBe(201);
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

  // A file of no kind Import makes documents of: added as it is at once, the dialog closed.
  await openThenImport(page, page.getByTestId(`folder:${folder}`));
  const dialog = page.getByTestId('import-dialog');
  await expect(page.getByTestId('import-kinds')).toContainText('Any other file');
  await chooseFiles(page.getByTestId('import-choose-file'), { name: 'Tide tables.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId(`file:${folder}/Tide tables.pdf`)).toBeVisible({ timeout: 15_000 });
  expect(readFileSync(join(E2E.dir, folder, 'Tide tables.pdf')).equals(pdf)).toBe(true);

  // Several at once, a Word document among them: each added as it is.
  const docx = await word('# Notes\n\nKept as Word.\n');
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:import').click();
  await chooseFiles(page.getByTestId('import-choose-file'), [
    { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('one\n') },
    { name: 'notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx },
  ]);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId(`file:${folder}/a.txt`)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId(`file:${folder}/notes.docx`)).toBeVisible();

  // One Word document, asked to be kept as it is rather than made documents of.
  await page.getByTestId(`folder:${folder}`).click({ button: 'right' });
  await page.getByTestId('context:import').click();
  await chooseFiles(page.getByTestId('import-choose-file'), { name: 'harbour.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
  await expect(page.getByTestId('import-chosen')).toContainText('“harbour”, a document');
  await expect(page.getByTestId('import-how-make')).toBeChecked();
  await page.getByTestId('import-how-keep').check();
  await expect(page.getByTestId('import-split')).toHaveCount(0);
  await expect(page.getByTestId('import-run')).toHaveText('Add');
  await page.getByTestId('import-run').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId(`file:${folder}/harbour.docx`)).toBeVisible({ timeout: 15_000 });
  expect(readdirSync(join(E2E.dir, folder)).filter((n) => !n.startsWith('.')).sort()).toEqual(['Tide tables.pdf', 'a.txt', 'harbour.docx', 'notes.docx', 'readme.md']);
});

test('a Word document imported into a folder: a document for each chapter, in order, opened', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `imports-${id}`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/readme.md`, content: '# Imports\n' }) })).status).toBe(201);
  const docx = await word('---\ntitle: Harbour Book\n---\n\n# Arrival\n\nWe came by sea.\n\n# Departure\n\nWe left at dawn.\n');

  await openThenImport(page, page.getByTestId(`folder:${folder}`));
  const dialog = page.getByTestId('import-dialog');
  await expect(dialog).toContainText(`Import into “${folder}”`);
  await chooseFiles(page.getByTestId('import-choose-file'), { name: 'harbour.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
  await expect(page.getByTestId('import-chosen')).toContainText('“harbour”, a document');
  await expect(page.getByTestId('import-split')).toHaveValue('chapters');
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText('Made “Harbour Book”: 2 documents.', { timeout: 30_000 });
  expect(readIn(`${folder}/Harbour Book/.kuraa-order`)).toMatch(/\narrival\.md\ndeparture\.md\n$/);
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('editor')).toContainText('We came by sea.');
  await expect(page.locator(`.files-tree [role="treeitem"][data-path="${folder}/Harbour Book/departure.md"]`)).toBeVisible();
});

test('a Word document’s comments imported (0199): each on the words it was on, the importing person’s, saying who wrote it in Word', async ({ page }) => {
  const id = Date.now().toString(36);
  const folder = `word-comments-${id}`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/readme.md`, content: '# Comments\n' }) })).status).toBe(201);
  const docx = await word('# Arrival\n\nWe came to [Which one?]{.comment-start id="0" author="Ed Itor"}the old harbour[]{.comment-end id="0"} at dawn.\n');

  await openThenImport(page, page.getByTestId(`folder:${folder}`));
  await chooseFiles(page.getByTestId('import-choose-file'), { name: 'tides.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText('Made “tides”: 1 document, 1 comment.', { timeout: 30_000 });
  expect(withoutId(readIn(`${folder}/tides/arrival.md`))).toBe('---\ntitle: Arrival\n---\n\nWe came to the old harbour at dawn.\n');
  const own = readdirSync(join(E2E.dir, `${folder}/tides/arrival.md.annotations`));
  expect(own).toHaveLength(1);
  const page1 = readIn(`${folder}/tides/arrival.md.annotations/${own[0]}`);
  expect(page1).toContain('"exact":"the old harbour"');
  expect(page1).toContain('"value":"Which one?\\n\\n— Ed Itor, in Word"');
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('editor')).toContainText('We came to the old harbour at dawn.');
});

test('a Scrivener project’s folder imported at the top level: its binder as folders and documents, with their details', async ({ page }) => {
  const id = Date.now().toString(36);
  const project = join(mkdtempSync(join(tmpdir(), 'kuraa-scriv-')), `Tides ${id}.scriv`);
  const rtf = (s: string) => `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Times;}}\\f0 ${s}\\par}`;
  const put = (p: string, s: string | Buffer) => {
    mkdirSync(join(project, p, '..'), { recursive: true });
    writeFileSync(join(project, p), s);
  };
  put(`Tides ${id}.scrivx`, `<?xml version="1.0" encoding="UTF-8"?>
<ScrivenerProject Version="2.0"><Binder>
  <BinderItem UUID="D" Type="DraftFolder"><Title>Draft</Title><Children>
    <BinderItem UUID="T1" Type="Text"><Title>High water</Title><MetaData><StatusID>2</StatusID></MetaData></BinderItem>
    <BinderItem UUID="T2" Type="Text"><Title>Low water</Title></BinderItem>
  </Children></BinderItem>
</Binder>
<StatusSettings><StatusItems><Status ID="2">First Draft</Status></StatusItems></StatusSettings>
<ProjectProperties><ProjectTitle>Tides ${id}</ProjectTitle></ProjectProperties></ScrivenerProject>`);
  put('Files/Data/T1/content.rtf', rtf('The sea {\\field{\\*\\fldinst{HYPERLINK "scrivcmt://C1"}}{\\fldrslt came in}} at {\\field{\\*\\fldinst{HYPERLINK "scrivcmt://F1"}}{\\fldrslt dawn}}.'));
  put('Files/Data/T1/content.comments', `<?xml version="1.0" encoding="UTF-8"?><Comments><Comment ID="C1" Footnote="No"><![CDATA[${rtf('How fast?')}]]></Comment><Comment ID="F1" Footnote="Yes"><![CDATA[${rtf('The log.')}]]></Comment></Comments>`);
  put('Files/Data/T1/synopsis.txt', 'In it comes.');
  put('Files/Data/T2/content.rtf', rtf('The sea went out.'));
  put('Files/search.indexes', 'not sent');
  put('Snapshots/T1.snapshots/x.rtf', rtf('An old version.'));

  // The top level's menu: ＋, right-clicked.
  await openThenImport(page, page.getByTestId('new-menu'));
  await expect(page.getByTestId('import-dialog')).toContainText('Import');
  await chooseFiles(page.getByTestId('import-choose-project'), project);
  await expect(page.getByTestId('import-chosen')).toContainText(`“Tides ${id}”, a Scrivener project (5 files to send)`);
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText(`Made “Tides ${id}”: 2 documents, 1 folder in it, 1 comment.`, { timeout: 30_000 });
  await expect(page.getByTestId('import-left')).toContainText('snapshots');
  expect(withoutId(readIn(`Tides ${id}/Draft/high-water.md`))).toBe('---\ntitle: High water\nsynopsis: In it comes.\nstatus: First Draft\n---\n\nThe sea came in at dawn[^s1].\n\n[^s1]: The log.\n');
  // Its comment: the importing person's, on the words it was on.
  const own = readdirSync(join(E2E.dir, `Tides ${id}/Draft/high-water.md.annotations`));
  expect(own).toHaveLength(1);
  expect(readIn(`Tides ${id}/Draft/high-water.md.annotations/${own[0]}`)).toMatch(/"exact":"came in"[\s\S]*"value":"How fast\?"|"value":"How fast\?"[\s\S]*"exact":"came in"/);
  expect(readIn(`Tides ${id}/Draft/.kuraa-order`)).toMatch(/\nhigh-water\.md\nlow-water\.md\n$/);
});

test('a Notion export’s folder imported (0194): its pages, a page’s pages in its folder, its database a document set, links kept', async ({ page }) => {
  const id = Date.now().toString(36);
  const hex = (n: number) => `${n}`.padStart(32, 'c');
  const [H, Q, L, M] = [hex(1), hex(2), hex(3), hex(4)];
  const exported = join(mkdtempSync(join(tmpdir(), 'kuraa-notion-')), 'Export-0b5c1a2e-1111-2222-3333-444455556666');
  const html = (title: string, body: string, props = '') =>
    `<html><head><meta charset="utf-8"/><title>${title}</title></head><body><article class="page sans"><header><h1 class="page-title">${title}</h1>${props ? `<table class="properties"><tbody>${props}</tbody></table>` : ''}</header><div class="page-body">${body}</div></article></body></html>`;
  const put = (p: string, s: string) => {
    mkdirSync(join(exported, p, '..'), { recursive: true });
    writeFileSync(join(exported, p), s);
  };
  const top = `Harbour ${id} ${H}`;
  const enc = (s: string) => encodeURIComponent(s).replace(/%2F/g, '/');
  put(`${top}.html`, html(`Harbour ${id}`, `<p class="">We walk to <a href="${enc(`${top}/Quay ${Q}.html`)}">the quay</a>.</p><ul class="bulleted-list"><li>Nets</li></ul><ul class="bulleted-list"><li>Oars</li></ul>`));
  put(`${top}/Quay ${Q}.html`, html('Quay', '<p>Boats.</p>'));
  put(`${top}/Log ${L}.html`, html('Log', `<table class="collection-content"><tbody><tr><td class="cell-title"><a href="${enc(`Log ${L}/Monday ${M}.html`)}">Monday</a></td></tr></tbody></table>`));
  put(`${top}/Log ${L}/Monday ${M}.html`, html('Monday', '<p>Calm.</p>', '<tr class="property-row property-row-status"><th>Status</th><td><span class="selected-value">Done</span></td></tr><tr class="property-row property-row-checkbox"><th>Rough</th><td><div class="checkbox checkbox-on"></div></td></tr>'));
  put('index.html', '<html><body>the workspace</body></html>');

  await openThenImport(page, page.getByTestId('new-menu'));
  await expect(page.getByTestId('import-dialog')).toContainText('An export, as HTML or Markdown & CSV');
  await chooseFiles(page.getByTestId('import-choose-project'), exported);
  await expect(page.getByTestId('import-chosen')).toContainText(`“Harbour ${id}”, a Notion export (4 files to send)`);
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText(`Made “Harbour ${id}”: 3 documents, 1 folder in it.`, { timeout: 30_000 });
  const root = `Harbour ${id}`;
  const quayId = /^kuraa-document-id: (\S+)$/m.exec(readIn(`${root}/quay.md`))?.[1];
  expect(quayId).toBeTruthy();
  expect(readIn(`${root}/index.md`)).toContain(`We walk to [the quay](doc:${quayId}).\n\n- Nets\n- Oars\n`);
  expect(readIn(`${root}/Log/.kuraa-set.yml`)).toMatch(/key: status\n\s+name: Status\n\s+type: select[\s\S]*key: rough\n\s+name: Rough\n\s+type: checkbox/);
  expect(readIn(`${root}/Log/monday.md`)).toMatch(/^status: Done\nrough: true\n---\n\nCalm\.\n$/m);
  // Opened: the page's own text, its link shown as the page's title (0182).
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('editor')).toContainText('We walk to the quay.');
});

test('a Notion export as Markdown & CSV imported (0200): its pages, its database a set from its CSV, its columns’ kinds guessed, its dates’ order asked (0957), links kept', async ({ page }) => {
  const id = Date.now().toString(36);
  const hex = (n: number) => `${n}`.padStart(32, 'd');
  const [H, Q, L, M] = [hex(1), hex(2), hex(3), hex(4)];
  const exported = join(mkdtempSync(join(tmpdir(), 'kuraa-notion-md-')), 'Export-0b5c1a2e-1111-2222-3333-444455556666');
  const put = (p: string, s: string) => {
    mkdirSync(join(exported, p, '..'), { recursive: true });
    writeFileSync(join(exported, p), s);
  };
  const top = `Harbour ${id} ${H}`;
  const enc = (s: string) => encodeURIComponent(s).replace(/%2F/g, '/');
  put(`${top}.md`, `# Harbour ${id}\n\nWe walk to [the quay](${enc(`${top}/Quay ${Q}.md`)}).\n\n[Log](${enc(`${top}/Log ${L}.csv`)})\n`);
  put(`${top}/Quay ${Q}.md`, '# Quay\n\nBoats.\n');
  put(`${top}/Log ${L}.csv`, 'Name,Status,Rough,Due\nMonday,Done,Yes,05/01/2024\nTuesday,Done,No,06/01/2024\n');
  put(`${top}/Log ${L}/Monday ${M}.md`, '# Monday\n\nStatus: Done\nRough: Yes\nDue: 05/01/2024\n\nCalm.\n');

  await openThenImport(page, page.getByTestId('new-menu'));
  await chooseFiles(page.getByTestId('import-choose-project'), exported);
  await expect(page.getByTestId('import-chosen')).toContainText(`“Harbour ${id}”, a Notion export (4 files to send)`);
  await page.getByTestId('import-run').click();
  // Its dates could be either: asked, and made in the order chosen.
  await expect(page.getByTestId('import-question')).toContainText('Dates like 05/01/2024: day or month first?', { timeout: 30_000 });
  await page.getByTestId('import-answer-dmy').check();
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText(`Made “Harbour ${id}”: 4 documents, 1 folder in it.`, { timeout: 30_000 });
  const root = `Harbour ${id}`;
  const quayId = /^kuraa-document-id: (\S+)$/m.exec(readIn(`${root}/quay.md`))?.[1];
  expect(readIn(`${root}/index.md`)).toContain(`We walk to [the quay](doc:${quayId}).\n\nLog\n`);
  expect(readIn(`${root}/Log/.kuraa-set.yml`)).toMatch(/key: status\n\s+name: Status\n\s+type: select[\s\S]*key: rough\n\s+name: Rough\n\s+type: checkbox[\s\S]*key: due\n\s+name: Due\n\s+type: date/);
  expect(readIn(`${root}/Log/monday.md`)).toMatch(/^status: Done\nrough: true\ndue: 2024-01-05\n---\n\nCalm\.\n$/m);
  expect(readIn(`${root}/Log/tuesday.md`)).toMatch(/^title: Tuesday\n[\s\S]*^status: Done\ndue: 2024-01-06\n---\n$/m);
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('editor')).toContainText('We walk to the quay.');
});

test('an Obsidian vault’s folder imported (0197): its folders and notes as they are, [[links]] by id, an embedded image among its note’s files', async ({ page }) => {
  const id = Date.now().toString(36);
  const vault = join(mkdtempSync(join(tmpdir(), 'kuraa-vault-')), `Garden ${id}`);
  const put = (p: string, s: string | Buffer) => {
    mkdirSync(join(vault, p, '..'), { recursive: true });
    writeFileSync(join(vault, p), s);
  };
  put('.obsidian/app.json', '{}');
  put('Seeds.md', 'Plant [[Beans|the beans]] early. ![[sprout.png|200]]\n\n> [!tip] Water\n> Daily.\n');
  put('Beds/Beans.md', '---\ntags: [veg]\n---\nThey climb.\n');
  put('att/sprout.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

  await openThenImport(page, page.getByTestId('new-menu'));
  await expect(page.getByTestId('import-dialog')).toContainText('A vault, or any folder of Markdown notes');
  await chooseFiles(page.getByTestId('import-choose-project'), vault);
  await expect(page.getByTestId('import-chosen')).toContainText(`“Garden ${id}”, an Obsidian vault (3 files to send)`);
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-made')).toContainText(`Made “Garden ${id}”: 2 documents, 1 folder in it, 1 image.`, { timeout: 30_000 });
  const root = `Garden ${id}`;
  const beans = readIn(`${root}/Beds/beans.md`);
  const beansId = /^kuraa-document-id: (\S+)$/m.exec(beans)?.[1];
  expect(beans).toMatch(/^title: Beans\n[\s\S]*^tags:\n {2}- veg\n---\n\nThey climb\.\n$/m);
  expect(readIn(`${root}/seeds.md`)).toContain(`Plant [the beans](doc:${beansId}) early. ![](seeds.md.files/sprout.png){width=200px}\n\n::: {.callout-tip title="Water"}\nDaily.\n:::\n`);
  expect(readdirSync(join(E2E.dir, `${root}/seeds.md.files`))).toEqual(['sprout.png']);
  expect(readdirSync(join(E2E.dir, root)).filter((n) => !n.startsWith('.')).sort()).toEqual(['Beds', 'seeds.md', 'seeds.md.files']);
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('editor')).toContainText('They climb.');
});
