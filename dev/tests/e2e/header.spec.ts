// The header: not in the page, edited in its own dialog (right-click the file),
// shown as text in the Source view.
import { expect, test, type Page } from '@playwright/test';
import { KEYS } from './env.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const PAPER = '---\n# Set by the journal\ntitle: Old title\nauthor: Ada Lovelace\n---\n\n# Introduction\n\nThe text.\n';
const LONG = `---\ntitle: Long\n---\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1} of a document longer than the window.`).join('\n\n')}\n`;
const ANALYSIS = '---\ntitle: Analysis\n---\n\n# Data\n\n```{r}\nx <- 1\n```\n';

async function ownHost(): Promise<{ host: RunningHost; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-header-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'paper.md'), PAPER);
  writeFileSync(join(dir, 'plain.md'), '# Plain\n\nNo header.\n');
  writeFileSync(join(dir, 'long.md'), LONG);
  writeFileSync(join(dir, 'analysis.Rmd'), ANALYSIS);
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const host = await startHost({ features: standardFeatures, manifests: standardManifests,
    dir,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 200, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
  return { host, dir };
}

const onDisk = (dir: string, file: string) => () => readFileSync(join(dir, file), 'utf8');

async function openHeader(page: Page, file: string) {
  await page.getByTestId(`file:${file}`).click({ button: 'right' });
  await page.getByTestId('context:document-settings').click();
  await expect(page.getByTestId('header')).toBeVisible();
}

test('Document settings gives Pandoc’s options for rendering by hand, where the workspace has a bibliography (1157)', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/references.json'), '[]\n');
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await openHeader(page, 'paper.md');
    await expect(page.getByTestId('settings-by-hand').locator('code')).toHaveText(/--citeproc .*\.kuraa\/references\.json/);
  } finally {
    await host.close();
  }
});

test('the header is edited in Document settings; the page shows only its title', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:paper.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Introduction');
    // The title is the page's top heading; the rest of the header is not in the page.
    await expect(editor.locator('h1.editor-title')).toHaveText('Old title');
    await expect(editor).not.toContainText('Ada Lovelace');

    // Typing at the very start of the text goes into the text, not the header.
    // stale-specs: Introduction is a heading of the test's own document
    await editor.getByText('Introduction').click();
    await page.keyboard.press(KEYS.docStart);
    await page.keyboard.press(KEYS.lineStart);
    await page.keyboard.type('An ');
    await expect.poll(onDisk(dir, 'paper.md')).toContain('# An Introduction');
    expect(onDisk(dir, 'paper.md')()).toContain('---\n# Set by the journal\ntitle: Old title\nauthor: Ada Lovelace\n---');

    await openHeader(page, 'paper.md');
    const dialog = page.getByTestId('header');
    await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Old title');
    await expect(dialog.getByRole('textbox', { name: 'Authors 1', exact: true })).toHaveValue('Ada Lovelace');
    await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill('A better title: with a colon');
    // A second author: Enter starts the next one.
    await dialog.getByRole('textbox', { name: 'Authors 1', exact: true }).press(KEYS.lineEnd);
    await dialog.getByRole('textbox', { name: 'Authors 1', exact: true }).press('Enter');
    await page.keyboard.type('Grace Hopper');
    // Pandoc's fields are offered by name.
    await dialog.getByTestId('header-add').click();
    await dialog.getByLabel('Search fields', { exact: true }).fill('bibliog');
    await dialog.getByTestId('header-add:bibliography').click();
    await page.keyboard.type('refs.bib');
    await dialog.getByTestId('header-add').click();
    await dialog.getByTestId('header-add:link-citations').click();
    await expect(dialog.getByTestId('header-field:link-citations').getByRole('checkbox')).toBeChecked();
    // No Save button: written when Settings closes, as it says.
    await expect(dialog.getByTestId('header-save')).toHaveCount(0);
    await expect(dialog.getByTestId('header-pending')).toHaveText('Saved when you close Settings');
    await page.getByTestId('settings-close').click();
    await expect(dialog).toBeHidden();

    await expect.poll(onDisk(dir, 'paper.md')).toBe(
      '---\n# Set by the journal\ntitle: "A better title: with a colon"\nauthor:\n  - Ada Lovelace\n  - Grace Hopper\nbibliography:\n  - refs.bib\nlink-citations: true\n---\n\n# An Introduction\n\nThe text.\n',
    );
    await expect(editor.locator('h1.editor-title')).toHaveText('A better title: with a colon');
    // The sidebar shows the document by its new title.
    await expect(page.getByTestId('file:paper.md')).toContainText('A better title: with a colon');

    // The Source view shows it as text.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('toggle-source').click();
    await expect(page.locator('.editor-source')).toContainText('title: "A better title: with a colon"');
  } finally {
    await host.close();
  }
});

test('an R Markdown document’s header form and Source view are Pandoc’s, with its own fields', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:analysis.Rmd').click();
    await expect(page.getByTestId('editor').locator('h1.editor-title')).toHaveText('Analysis');
    // Its form is drawn by format-pandoc's page service (0426 step 6), its own fields offered after Pandoc's.
    await openHeader(page, 'analysis.Rmd');
    const dialog = page.getByTestId('header');
    await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Analysis');
    await dialog.getByTestId('header-add').click();
    await dialog.getByLabel('Search fields', { exact: true }).fill('allow');
    await dialog.getByTestId('header-add:always_allow_html').click();
    await expect(dialog.getByTestId('header-field:always_allow_html').getByRole('checkbox')).toBeChecked();
    await page.getByTestId('settings-close').click();
    await expect.poll(onDisk(dir, 'analysis.Rmd')).toContain('always_allow_html: true\n');
    // Its Source view has Markdown's look, the same service's: a heading's # hung in the margin.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('toggle-source').click();
    await expect(page.locator('.editor-source')).toContainText('x <- 1');
    await expect(page.locator('.editor-source .format-pandoc-hung')).toHaveCount(1);
  } finally {
    await host.close();
  }
});

test('Settings › Document with none open: one opened lately chosen there, opened behind it, its settings in the window (1023)', async ({ page, browser }) => {
  const { host } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    // Nothing opened yet: nothing to choose.
    await page.getByTestId('sidebar-settings').click();
    await page.getByTestId('settings-tab-document').click();
    await expect(page.getByTestId('settings-document-none')).toBeVisible();
    await expect(page.getByTestId('settings-open-document')).toHaveCount(0);
    await page.getByTestId('settings-close').click();

    await page.getByTestId('file:plain.md').click();
    await expect(page.getByTestId('editor')).toContainText('No header.');
    await page.getByTestId('file:paper.md').click();
    await expect(page.getByTestId('editor')).toContainText('The text.');
    // Another window, with nothing open, on the same device: what was opened lately there too.
    const lately = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('kuraa.recent:')));
    expect(lately).toHaveLength(1);
    const context = await browser.newContext();
    await context.addInitScript((kept) => kept.forEach(([k, v]) => localStorage.setItem(k, v)), lately);
    const other = await context.newPage();
    await other.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await expect(other.getByTestId('file:paper.md')).toBeVisible();
    await other.getByTestId('sidebar-settings').click();
    await other.getByTestId('settings-tab-document').click();
    const choose = other.getByTestId('settings-open-document');
    // The last first, by their titles.
    await expect(choose.locator('option')).toHaveText(['Open a recent document…', 'Old title', /./]);
    await choose.selectOption('paper.md');
    await expect(other.getByTestId('header').getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Old title');
    await expect(other.getByTestId('settings-window')).toBeVisible();
    await expect(choose).toHaveCount(0);
    await context.close();
  } finally {
    await host.close();
  }
});

test('what is changed in the header is kept when the document is shown as source under it', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:paper.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('Old title');
    await openHeader(page, 'paper.md');
    const dialog = page.getByTestId('header');
    await dialog.getByRole('textbox', { name: 'Title', exact: true }).fill('Kept title');
    // Documents to open as source, chosen while Settings is open: the open one is at once (1019), Settings keeping the focus.
    await page.getByTestId('settings-tab-editor').click();
    await page.getByTestId('opens-as-pandoc-markdown').selectOption('source');
    await expect(page.getByTestId('source-editor')).toContainText('Introduction');
    await expect(page.getByTestId('source-editor')).not.toBeFocused();
    // What was typed in the header is still there, and written as Settings closes.
    await page.getByTestId('settings-tab-document').click();
    await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Kept title');
    await page.getByTestId('settings-close').click();
    await expect(page.getByTestId('settings-window')).toBeHidden();
    await expect.poll(onDisk(dir, 'paper.md')).toContain('title: Kept title\n');
  } finally {
    await host.close();
  }
});

test('a document needs a title; YAML that does not parse cannot be saved', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:plain.md').click();
    await expect(page.getByTestId('editor')).toContainText('No header.');

    await openHeader(page, 'plain.md');
    const dialog = page.getByTestId('header');
    // Every document has a title: asked for first, and needed to save.
    await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('');
    await expect(dialog.getByTestId('header-required')).toHaveText('A document needs a title.');
    await expect(dialog.getByRole('button', { name: 'Remove Title' })).toHaveCount(0);

    await dialog.getByTestId('header-yaml-tab').click();
    const yaml = dialog.getByTestId('header-yaml');
    await yaml.fill('title: [unclosed');
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog.getByTestId('header-pending')).toHaveText('Fix this to keep your changes');
    // Closing now asks whether to discard the changes; staying keeps them, to fix.
    await page.getByTestId('settings-close').click();
    await expect(page.getByTestId('ask')).toContainText('can’t be saved. Discard them?');
    await page.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeVisible();
    await yaml.fill('lang: fr');
    await expect(dialog.getByRole('alert')).toHaveText('A document needs a title.');
    await expect(dialog.getByTestId('header-pending')).toHaveText('Fix this to keep your changes');
    await yaml.fill('title: Fresh\nlang: fr');
    await expect(dialog.getByTestId('header-pending')).toHaveText('Saved when you close Settings');
    // Back to the fields: they are read from the YAML.
    await dialog.getByTestId('header-fields-tab').click();
    await expect(dialog.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Fresh');
    await expect(dialog.getByRole('combobox', { name: 'Language', exact: true })).toHaveValue('fr');
    await page.getByTestId('settings-close').click();
    await expect.poll(onDisk(dir, 'plain.md')).toBe('---\ntitle: Fresh\nlang: fr\n---\n\n# Plain\n\nNo header.\n');
    // The sidebar shows the new title.
    await expect(page.getByTestId('file:plain.md')).toContainText('Fresh');

    // Other fields can be removed; the title stays.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-document').click();
    await dialog.getByRole('button', { name: 'Remove Language' }).click();
    // Escape closes it too, keeping the change.
    await page.keyboard.press('Escape');
    await expect.poll(onDisk(dir, 'plain.md')).toBe('---\ntitle: Fresh\n---\n\n# Plain\n\nNo header.\n');
  } finally {
    await host.close();
  }
});

test('the title is typed in the page: only the header’s title changes', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:paper.md').click();
    const editor = page.getByTestId('editor');
    const title = editor.locator('h1.editor-title');
    await expect(title).toHaveText('Old title');

    // ↑ at the start of the text goes up into the title; what is typed there is the header's title.
    await editor.getByText('Introduction').click();
    await page.keyboard.press(KEYS.docStart);
    await page.keyboard.press('ArrowUp');
    await expect(title).toBeFocused();
    await page.keyboard.type(': revised');
    await expect.poll(onDisk(dir, 'paper.md')).toBe('---\n# Set by the journal\ntitle: "Old title: revised"\nauthor: Ada Lovelace\n---\n\n# Introduction\n\nThe text.\n');
    await expect(page.getByTestId('file:paper.md')).toContainText('Old title: revised');
    // Enter goes down to the text.
    await page.keyboard.press('Enter');
    await page.keyboard.type('Now ');
    await expect.poll(onDisk(dir, 'paper.md')).toContain('# Now Introduction');
    // A paragraph up (Ctrl+↑, ⌥↑ on the Mac) from the first block: to the start of the text; again, into the title.
    await page.keyboard.press(KEYS.paragraphUp);
    await page.keyboard.type('So ');
    await expect.poll(onDisk(dir, 'paper.md')).toContain('# So Now Introduction');
    await page.keyboard.press(KEYS.paragraphUp);
    await page.keyboard.press(KEYS.paragraphUp);
    await expect(title).toBeFocused();
    await page.keyboard.type('!');
    await expect.poll(onDisk(dir, 'paper.md')).toContain('title: "Old title: revised!"');
    // Quotation marks typed in the title made the text's, opening and closing (0902): it closed one with a straight mark.
    await page.keyboard.type(' "zero words"');
    await expect(title).toHaveText('Old title: revised! “zero words”');

    // Select all, in the title, is the title (1121): what is typed takes its place, and none of it goes in the text.
    const body = readFileSync(join(dir, 'paper.md'), 'utf8').split('\n---\n')[1];
    await page.keyboard.press(KEYS.selectAll);
    await expect(title).toBeFocused();
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('Old title: revised! “zero words”');
    // Chosen from the Edit menu, no key pressed (1155): the title alone too.
    await page.keyboard.press(KEYS.lineEnd);
    await page.evaluate(() => document.execCommand('selectAll'));
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('Old title: revised! “zero words”');
    await page.keyboard.type('Anew');
    await expect(title).toHaveText('Anew');
    await expect.poll(() => onDisk(dir, 'paper.md')().split('\n---\n')).toEqual([expect.stringMatching(/title: "?Anew"?\n/), body]);

    // A document with no header: an empty title to type in, which makes the header.
    await page.getByTestId('file:plain.md').click();
    const empty = editor.locator('h1.editor-title');
    await expect(empty).toHaveText('');
    await expect(empty).toHaveAttribute('data-placeholder', 'Title');
    await empty.click();
    await page.keyboard.type('Plain words');
    await expect.poll(onDisk(dir, 'plain.md')).toBe('---\ntitle: Plain words\n---\n\n# Plain\n\nNo header.\n');
    await expect(editor.locator('h1.editor-title')).toBeFocused();
    await expect(editor.locator('h1.editor-title')).toHaveText('Plain words');
  } finally {
    await host.close();
  }
});

test('a document opened has the cursor at the end of its text, the page shown from its top, whether it has a title or not (0641, 0905)', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    const editor = page.getByTestId('editor');
    const title = editor.locator('h1.editor-title');
    // A title: what is typed at once goes at the end of the text, the header left as it was.
    await page.getByTestId('file:paper.md').click();
    await expect(title).toHaveText('Old title');
    await expect(editor).toBeFocused();
    await page.keyboard.type(' End');
    await expect.poll(onDisk(dir, 'paper.md')).toBe(PAPER.replace('The text.', 'The text. End'));

    // None: still the end of the text, not the title.
    await page.getByTestId('file:plain.md').click();
    await expect(editor).toContainText('No header.');
    await expect(title).toHaveText('');
    await expect(title).not.toBeFocused();
    await page.keyboard.type(' End');
    await expect.poll(onDisk(dir, 'plain.md')).toContain('# Plain\n\nNo header. End\n');
    await expect(title).toHaveText('');

    // Longer than the window: shown from its top, its title in view, though the cursor is at its end.
    await page.getByTestId('file:long.md').click();
    await expect(title).toHaveText('Long');
    await expect(editor).toBeFocused();
    await page.waitForTimeout(300);
    expect(await page.locator('.editor-scroll').first().evaluate((e) => e.scrollTop)).toBe(0);
    await expect(title).toBeInViewport();
    await page.keyboard.type(' End');
    await expect.poll(onDisk(dir, 'long.md')).toContain('Paragraph 120 of a document longer than the window. End\n');
  } finally {
    await host.close();
  }
});

test('the title is copied as plain text: pasted into the text, it is a paragraph, not a heading', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:paper.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('Old title');

    // Its whole text selected and copied: only text/plain on the clipboard, no <h1>.
    const copied = await page.evaluate(() => {
      const h1 = document.querySelector<HTMLElement>('[data-testid=editor] h1.editor-title')!;
      h1.focus();
      const range = document.createRange();
      range.selectNodeContents(h1);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      const data = new DataTransfer();
      // The data set on the event, not given to it: Firefox empties what a page gives a ClipboardEvent it makes.
      h1.dispatchEvent(Object.defineProperty(new ClipboardEvent('copy', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
      return Object.fromEntries(data.types.map((t) => [t, data.getData(t)]));
    });
    expect(copied).toEqual({ 'text/plain': 'Old title' });

    // Pasted into an empty paragraph, where a heading on the clipboard would turn the paragraph into one.
    // The keys once the editor has the click's caret: it reads it as the browser says the selection changed, a moment
    // after the click; keys sent sooner went where it was before, the title, whose Enter goes to the text's start.
    const moved = await page.evaluateHandle(() => ({ done: new Promise<void>((r) => document.addEventListener('selectionchange', () => setTimeout(r), { once: true })) }));
    await editor.getByText('The text.').click();
    await page.evaluate((m) => m.done, moved);
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      document.querySelector('[data-testid=editor]')!.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
    }, copied['text/plain'] ?? '');
    await expect.poll(onDisk(dir, 'paper.md')).toContain('The text.\n\nOld title\n');
    expect(onDisk(dir, 'paper.md')()).not.toContain('# Old title');
  } finally {
    await host.close();
  }
});
