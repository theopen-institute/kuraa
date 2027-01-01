// Files of any kind added to a folder (0297, 0301): a folder dropped on the file list is added with its files where
// they were in it (hidden ones left out), in one commit, one of a name there already merged into it or kept beside it as asked (1111); files and folders pasted, as dropped ones are (0481), and copied within the list (1111); large files are asked about first; and a file of a kind
// Kuraa does not show opens in a pane that is one button, to open it in the computer's own app (never clicked here:
// it would open an app).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { E2E } from './env.js';

const write = (path: string, bytes: Buffer | string) => {
  mkdirSync(dirname(join(E2E.dir, path)), { recursive: true });
  writeFileSync(join(E2E.dir, path), bytes);
};

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Viewer&email=viewer%40example.org`);
  return errors;
}

/** A file dropped: its name and text, or `size` bytes of zeros. */
type Dropped = { name: string; text?: string; size?: number };
/** A folder dropped: its name and what is in it. */
type DroppedFolder = { folder: string; in: (Dropped | DroppedFolder)[] };

/**
 * Files and folders from the computer dropped on a row of the file list, or pasted (0481) on what has the focus (the
 * page, where nothing has it), as the browser sends them. A folder is a file to the DataTransfer, its entry a folder's
 * (as `webkitGetAsEntry` says while the drop or paste goes on); one made by a test cannot carry a real one, so the
 * entry is given here.
 */
async function give(page: Page, items: (Dropped | DroppedFolder)[], how: { drop: { x: number; y: number } } | { paste: true }) {
  await page.evaluate(({ items, how }) => {
    type D = { name: string; text?: string; size?: number };
    type F = { folder: string; in: (D | F)[] };
    const fileOf = (d: D) => new File([d.text ?? new Uint8Array(d.size ?? 0)], d.name);
    const entryOf = (x: D | F): unknown => ('folder' in x
      ? { isDirectory: true, isFile: false, name: x.folder, createReader: () => { let done = false; return { readEntries: (ok: (e: unknown[]) => void) => { ok(done ? [] : x.in.map(entryOf)); done = true; } }; } }
      : { isDirectory: false, isFile: true, name: x.name, file: (ok: (f: File) => void) => ok(fileOf(x)) });
    const data = new DataTransfer();
    const folders = new Map<string, unknown>();
    for (const x of items) {
      if ('folder' in x) folders.set(x.folder, entryOf(x));
      data.items.add('folder' in x ? new File([], x.folder) : fileOf(x));
    }
    const own = DataTransferItem.prototype.webkitGetAsEntry;
    DataTransferItem.prototype.webkitGetAsEntry = function () {
      const f = this.getAsFile();
      return (f && folders.get(f.name)) as FileSystemEntry ?? own.call(this);
    };
    if ('paste' in how) {
      // Given as the event's own: Firefox copies a made event's clipboardData, leaving its files behind.
      const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, composed: true });
      Object.defineProperty(ev, 'clipboardData', { value: data });
      (document.activeElement ?? document.body).dispatchEvent(ev);
    } else {
      const at = how.drop;
      const target = document.elementFromPoint(at.x, at.y)!;
      const fire = (type: string, on: EventTarget) =>
        on.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, dataTransfer: data }));
      fire('dragenter', target);
      fire('dragover', target);
      fire('dragover', target);
      fire('drop', target);
    }
    DataTransferItem.prototype.webkitGetAsEntry = own;
  }, { items, how });
}

/** Dropped on a row of the file list. */
async function drop(row: Locator, items: (Dropped | DroppedFolder)[]) {
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  await give(row.page(), items, { drop: { x: box.x + box.width / 2, y: box.y + box.height / 2 } });
}

/** Pasted (0481) on a row of the file list, given the focus as the keyboard gives it; with none, on the page. */
async function paste(page: Page, row: Locator | null, items: (Dropped | DroppedFolder)[]) {
  if (row) await row.focus();
  else await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await give(page, items, { paste: true });
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: E2E.dir, encoding: 'utf8' }).trim();

test('a folder dropped on the file list is added with its files where they were, hidden ones left out, in one commit', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `trip-${tag}`;
  write(`${folder}/index.txt`, 'Things from the trip\n');
  // A folder of the name there already: the one dropped is numbered.
  write(`${folder}/Field notes/old.txt`, 'from before\n');
  const errors = await open(page);
  const row = page.getByTestId(`folder:${folder}`);
  await expect(row).toBeVisible({ timeout: 15_000 });

  await drop(row, [
    { folder: 'Field notes', in: [
      { name: 'day one.md', text: '# Day one\n\nRain.\n' },
      { name: '.DS_Store', text: 'hidden' },
      { folder: 'tables', in: [{ name: 'counts.csv', text: 'bird,n\ntern,4\n' }] },
      { folder: '.git', in: [{ name: 'HEAD', text: 'ref' }] },
    ] },
    { name: 'list.txt', text: 'one\n' },
  ]);
  await page.getByTestId('ask').getByRole('button', { name: 'Keep both' }).click();

  const into = `${folder}/Field notes 2`;
  await expect(page.getByTestId(`file:${into}/day one.md`)).toBeVisible();
  expect(readFileSync(join(E2E.dir, into, 'tables/counts.csv'), 'utf8')).toBe('bird,n\ntern,4\n');
  expect(readFileSync(join(E2E.dir, folder, 'list.txt'), 'utf8')).toBe('one\n');
  expect(existsSync(join(E2E.dir, into, '.DS_Store'))).toBe(false);
  expect(existsSync(join(E2E.dir, into, '.git'))).toBe(false);
  // One commit for the lot (found by its message: other tests commit to the workspace meanwhile), made just after the
  // files are written, which the file list may show first.
  const committed = () => git('log', '--format=%H', '--fixed-strings', `--grep=Add 3 files to ${folder}`);
  await expect.poll(committed).toMatch(/^[0-9a-f]{40}$/);
  const commit = committed();
  expect(git('show', '--name-only', '--format=', commit).split('\n').filter(Boolean).sort()).toEqual([`${folder}/list.txt`, `${into}/day one.md`, `${into}/tables/counts.csv`].sort());
  // The first of them that the app opens is opened.
  await expect(page.getByTestId('editor')).toContainText('Rain.');
  expect(errors).toEqual([]);
});

test('an empty folder dropped on the file list is added as a folder, and a dropped folder\'s empty folders with it', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `empty-${tag}`;
  write(`${folder}/index.txt`, 'Empty things\n');
  const errors = await open(page);
  const row = page.getByTestId(`folder:${folder}`);
  await expect(row).toBeVisible({ timeout: 15_000 });

  // Empty but for a hidden file, as a folder on a Mac often is.
  await drop(row, [{ folder: 'Ideas', in: [{ name: '.DS_Store', text: 'hidden' }] }]);
  await expect(page.getByTestId(`folder:${folder}/Ideas`)).toBeVisible();
  expect(existsSync(join(E2E.dir, folder, 'Ideas/.gitkeep'))).toBe(true);
  expect(existsSync(join(E2E.dir, folder, 'Ideas/.DS_Store'))).toBe(false);
  await expect.poll(() => git('log', '--format=%s', '--fixed-strings', `--grep=Create folder ${folder}/Ideas`)).not.toBe('');

  // A folder with a file and an empty folder in it: both kept, the name taken numbered.
  await drop(row, [{ folder: 'Ideas', in: [{ name: 'one.txt', text: 'one\n' }, { folder: 'later', in: [] }] }]);
  await page.getByTestId('ask').getByRole('button', { name: 'Keep both' }).click();
  await expect(page.getByTestId(`folder:${folder}/Ideas 2`)).toBeVisible();
  await expect.poll(() => existsSync(join(E2E.dir, folder, 'Ideas 2/later/.gitkeep'))).toBe(true);
  expect(readFileSync(join(E2E.dir, folder, 'Ideas 2/one.txt'), 'utf8')).toBe('one\n');
  expect(errors).toEqual([]);
});

test('a dropped folder merged into one of its name there: nothing written over, a file whose name is taken numbered (1111)', async ({ page }) => {
  const folder = `merge-${Date.now().toString(36)}`;
  write(`${folder}/Field Notes/day one.txt`, 'as it was\n');
  write(`${folder}/Field Notes/Tables/counts.csv`, 'bird,n\n');
  const errors = await open(page);
  const row = page.getByTestId(`folder:${folder}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  const dropped = [{ folder: 'Field notes', in: [
    { name: 'day one.txt', text: 'another\n' },
    { name: 'day two.txt', text: 'the second\n' },
    { folder: 'tables', in: [{ name: 'counts.csv', text: 'bird,n\n' }, { name: 'more.csv', text: 'x\n' }] },
  ] }];
  // Cancelled: nothing.
  await drop(row, dropped);
  await page.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
  await drop(row, dropped);
  await expect(page.getByTestId('ask')).toContainText('folder named “Field notes” here already');
  await page.getByTestId('ask').getByRole('button', { name: 'Merge' }).click();
  await expect(page.getByTestId(`file:${folder}/Field Notes/day two.txt`)).toBeVisible();
  const read = (p: string) => readFileSync(join(E2E.dir, folder, 'Field Notes', p), 'utf8');
  expect(read('day one.txt')).toBe('as it was\n');
  expect(read('day one 2.txt')).toBe('another\n');
  // Into the folder there, by its own capitals; the same file kept once.
  expect(readdirSync(join(E2E.dir, folder, 'Field Notes/Tables')).sort()).toEqual(['counts.csv', 'more.csv']);
  expect(readdirSync(join(E2E.dir, folder))).toEqual(['Field Notes']);
  expect(errors).toEqual([]);
});

test('⌘C on a row of the file list and ⌘V on a folder make a copy there, undone with ⌘Z (1111)', async ({ page, browserName }) => {
  // With a window it keeps them (tried on 1.65's Firefox 159).
  test.skip(browserName === 'firefox' && process.platform === 'linux', 'Firefox without a window, on Linux, keeps only text and HTML on its clipboard');
  const folder = `copied-${Date.now().toString(36)}`;
  write(`${folder}/notes.md`, '---\ntitle: Notes\n---\n\nThe tide was out.\n');
  write(`${folder}/later/index.txt`, 'Later\n');
  const errors = await open(page);
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId(`file:${folder}/notes.md`)).toBeVisible({ timeout: 15_000 });
  const focus = (path: string) => page.locator(`[role="treeitem"][data-path="${path}"]`).focus();
  await focus(`${folder}/notes.md`);
  await page.keyboard.press('ControlOrMeta+c');
  await focus(`${folder}/later`);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByTestId(`file:${folder}/later/notes.md`)).toBeVisible();
  // On the row copied itself: beside it, its title numbered.
  await focus(`${folder}/notes.md`);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByTestId(`file:${folder}/notes-2.md`)).toContainText('Notes 2');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId(`file:${folder}/notes-2.md`)).toHaveCount(0);
  expect(existsSync(join(E2E.dir, folder, 'later/notes.md'))).toBe(true);
  // A folder on its own row: beside it too, not inside itself.
  await focus(`${folder}/later`);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByTestId(`folder:${folder}/later-2`)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a file that is not a picture, pasted in a document’s text, is kept with the document and linked (1111)', async ({ page }) => {
  const doc = `linked-${Date.now().toString(36)}.md`;
  write(doc, '---\ntitle: Linked\n---\n\nThe budget: \n');
  const errors = await open(page);
  await page.getByTestId(`file:${doc}`).click({ timeout: 15_000 });
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The budget:');
  await editor.locator('p', { hasText: 'The budget:' }).click();
  await page.keyboard.press('End');
  await give(page, [{ name: 'Budget 2026.csv', text: 'item,cost\n' }], { paste: true });
  await expect(editor.locator('a', { hasText: 'Budget 2026.csv' })).toBeVisible();
  await expect.poll(() => readFileSync(join(E2E.dir, doc), 'utf8')).toContain(`[Budget 2026.csv](${doc}.files/Budget%202026.csv)`);
  expect(readFileSync(join(E2E.dir, `${doc}.files/Budget 2026.csv`), 'utf8')).toBe('item,cost\n');
  expect(errors).toEqual([]);
});

test('a file linked by someone else, followed before it has come, is said to be on its way (1149)', async ({ page, browser }) => {
  const doc = `coming-${Date.now().toString(36)}.md`;
  write(doc, '---\ntitle: Coming\n---\n\nThe budget: \n');
  await open(page);
  await page.getByTestId(`file:${doc}`).click({ timeout: 15_000 });
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The budget:');

  // Bob's is a device the file has not reached: its host lists none of the document's own files.
  const context = await browser.newContext();
  try {
    const bob = await context.newPage();
    const without = (v: unknown): unknown => Array.isArray(v) ? v.filter((x) => !String((x as { path?: unknown } | null)?.path ?? x).startsWith(`${doc}.files`)).map(without)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, without(x)])) : v;
    await bob.route((url) => (url.pathname === '/api/files' || url.pathname === '/api/tree') && !url.searchParams.has('path'), async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const r = await route.fetch();
      await route.fulfill({ response: r, json: without(await r.json()) });
    });
    await bob.goto(`/?token=${E2E.token}&name=Bob&email=bob%40example.org`);
    await bob.getByTestId(`file:${doc}`).click({ timeout: 15_000 });
    await expect(bob.getByTestId('status')).toContainText('Connected');

    await editor.locator('p', { hasText: 'The budget:' }).click();
    await page.keyboard.press('End');
    await give(page, [{ name: 'Budget.csv', text: 'item,cost\n' }], { paste: true });
    const link = bob.getByTestId('editor').locator('a', { hasText: 'Budget.csv' });
    await expect(link).toBeVisible({ timeout: 15_000 });
    await link.click({ modifiers: ['ControlOrMeta'] });
    await expect(bob.getByTestId('notice').getByText('On its way: Budget.csv')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('files dropped on a folder\'s corkboard, below its cards, are added to the folder, and counted there; how far it has come said', async ({ page }) => {
  // 0853: the corkboard took only its own cards, and said "0 documents · 0 words" of a folder of other files.
  const tag = Date.now().toString(36);
  const folder = `board-${tag}`;
  write(`${folder}/notes.md`, '# Notes\n\nA few words.\n');
  const errors = await open(page);
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId(`folder:${folder}`).click();
  const board = page.getByTestId('corkboard');
  await expect(page.getByTestId('cork-title')).toHaveText(folder, { timeout: 15_000 });
  // As tall as the pane: its empty room below the one card takes the drop.
  const box = (await board.boundingBox())!;
  expect(box.height).toBeGreaterThan(400);

  // Twenty or more: how far it has come is said, and then that they were added. Of a kind the app does not open, so
  // none is opened in place of the board.
  const names = Array.from({ length: 24 }, (_, i) => `reading ${String(i + 1).padStart(2, '0')}.dat`);
  await give(page, names.map((name) => ({ name, text: `${name}\n` })), { drop: { x: box.x + box.width / 2, y: box.y + box.height - 30 } });
  await expect(page.getByTestId('notice')).toContainText('Added 24 files.');
  expect(readFileSync(join(E2E.dir, folder, 'reading 24.dat'), 'utf8')).toBe('reading 24.dat\n');
  await expect(page.getByTestId('cork-summary')).toContainText('1 document');
  await expect(page.getByTestId('cork-summary')).toContainText('24 files');
  expect(errors).toEqual([]);
});

test('files and a folder pasted on a folder\'s row are added to it; pasted outside the text, where ＋ makes a document', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `pasted-${tag}`;
  const elsewhere = `elsewhere-${tag}`;
  write(`${folder}/index.txt`, 'Things pasted\n');
  write(`${elsewhere}/first.md`, '# First\n\nHere.\n');
  const errors = await open(page);
  const row = page.getByTestId(`folder:${folder}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  // The blank document nothing open is, opened with its cursor in it (0641): before the row is focused, else, opening
  // late, it takes the focus and the paste is its.
  await expect(page.getByTestId('editor')).toBeFocused();

  // On the folder's row (its tree item, as the keyboard focuses it): into the folder, a folder with its files.
  await paste(page, page.locator(`[role="treeitem"][data-path="${folder}"]`), [
    { folder: 'Letters', in: [{ name: 'to Ada.md', text: '# To Ada\n\nDear Ada.\n' }, { name: '.DS_Store', text: 'hidden' }] },
    { name: 'budget.csv', text: 'item,cost\ntent,90\n' },
  ]);
  await expect(page.getByTestId(`file:${folder}/Letters/to Ada.md`)).toBeVisible();
  expect(readFileSync(join(E2E.dir, folder, 'budget.csv'), 'utf8')).toBe('item,cost\ntent,90\n');
  expect(existsSync(join(E2E.dir, folder, 'Letters/.DS_Store'))).toBe(false);
  await expect(page.getByTestId('editor')).toContainText('Dear Ada.');

  // A document open in another folder and nothing focused: pasted where ＋ would make a new document (0378).
  await page.getByTestId(`folder:${elsewhere}`).click();
  await page.getByTestId(`file:${elsewhere}/first.md`).click();
  await expect(page.getByTestId('editor')).toContainText('Here.');
  await paste(page, null, [{ name: 'notes.txt', text: 'pasted on the page\n' }]);
  await expect(page.getByTestId(`file:${elsewhere}/notes.txt`)).toBeVisible();
  expect(readFileSync(join(E2E.dir, elsewhere, 'notes.txt'), 'utf8')).toBe('pasted on the page\n');
  expect(errors).toEqual([]);
});

test('large files are asked about first: cancelled, nothing is added', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `large-${tag}`;
  write(`${folder}/index.txt`, 'Large things\n');
  const errors = await open(page);
  const row = page.getByTestId(`folder:${folder}`);
  await expect(row).toBeVisible({ timeout: 15_000 });

  const big = { name: 'Recording.wav', size: 11 * 1024 * 1024 };
  await drop(row, [big, { name: 'notes.txt', text: 'small\n' }]);
  const dialog = page.getByTestId('add-files');
  await expect(dialog.getByTestId('add-file')).toHaveCount(2);
  await expect(dialog.getByTestId('add-file').first()).toContainText('Recording.wav');
  await expect(dialog.getByTestId('add-files-total')).toContainText('Adds 11 MB');
  await expect(dialog.getByTestId('add-files-total')).toContainText('stays in the history for good');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(existsSync(join(E2E.dir, folder, 'Recording.wav'))).toBe(false);
  expect(existsSync(join(E2E.dir, folder, 'notes.txt'))).toBe(false);

  await drop(row, [big]);
  await expect(dialog.getByTestId('add-file')).toHaveCount(1);
  await dialog.getByTestId('add-files-ok').click();
  await expect(page.getByTestId(`file:${folder}/Recording.wav`)).toBeVisible();
  expect(readFileSync(join(E2E.dir, folder, 'Recording.wav')).length).toBe(big.size);
  expect(errors).toEqual([]);
});

test('a file of a kind Kuraa does not show opens in a pane with one button: a download, from a host elsewhere', async ({ page }) => {
  const tag = Date.now().toString(36);
  write(`other-${tag}/Archive.zip`, 'PK\x05\x06');
  const errors = await open(page);
  const zip = page.getByTestId(`file:other-${tag}/Archive.zip`);
  await expect(zip).toBeVisible({ timeout: 15_000 });

  await zip.click();
  const pane = page.getByTestId('open-elsewhere');
  const button = pane.getByTestId('open-elsewhere-button');
  // The shared test host opens no files on its computer (it is not a hub there): the file is downloaded.
  await expect(button).toHaveAttribute('data-how', 'download');
  await expect(pane.getByRole('button')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await button.click();
  expect((await download).suggestedFilename()).toBe('Archive.zip');
  // Nor is it shown in the Finder from the list's menu (0768): the folder is not on this computer.
  await zip.click({ button: 'right' });
  await expect(page.getByTestId('context:rename')).toBeVisible();
  await expect(page.getByTestId('context:reveal')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('on a host on this computer, the button opens it in its own app; one that would run is shown where it is', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-open-files-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test Host');
  git('config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'Archive.zip'), 'PK\x05\x06');
  writeFileSync(join(dir, 'setup.command'), 'echo hi\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const host = await startHost({ dir, opensFiles: true, features: standardFeatures, manifests: standardManifests, staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)) });
  try {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${host.url}/?token=${host.token}&name=Viewer&email=viewer%40example.org`);
    await page.getByTestId('file:Archive.zip').click({ timeout: 15_000 });
    const button = page.getByTestId('open-elsewhere').getByTestId('open-elsewhere-button');
    // Never clicked here: it would open an app.
    await expect(button).toHaveAttribute('data-how', 'app');
    await expect(button).toHaveText('Open');
    await page.getByTestId('file:setup.command').click();
    await expect(button).toHaveAttribute('data-how', 'folder');
    await expect(button).toHaveText(/^Show in /);
    // The list's menu shows a file, and the workspace, where it is on this computer (0768). Never clicked here: it would
    // open the Finder.
    await page.getByTestId('file:Archive.zip').click({ button: 'right' });
    await expect(page.getByTestId('context:reveal')).toHaveText(/^Show in /);
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  } finally {
    await host.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
