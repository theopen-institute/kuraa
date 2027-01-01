// Images as files of their own (0209): one in the workspace opens from the file
// list and is shown (whole, at its own size, zoomed), never edited; images
// dropped on the file list from the computer are asked about (0108) and added to
// the folder they were dropped on, the first opened, as are those chosen by a
// folder's Import… (0571; Add files… before it), other files added as they are (0297); a document's own
// image opens from its bar, and is listed by its Files… (1109); one dragged
// from the file list onto a document's text with ⌥ held is shown there.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { E2E } from './env.js';

/** A PNG of one colour, `width` by `height`. */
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
  head.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x5a)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}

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

/** Files from the computer dragged over a row of the file list and dropped there, as the browser sends them. */
async function dropFiles(row: Locator, files: { name: string; type: string; bytes: number[] }[]) {
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await row.page().evaluate(({ files, at }) => {
    const data = new DataTransfer();
    for (const f of files) data.items.add(new File([new Uint8Array(f.bytes)], f.name, { type: f.type }));
    const target = document.elementFromPoint(at.x, at.y)!;
    const fire = (type: string, on: EventTarget) =>
      on.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, dataTransfer: data }));
    fire('dragenter', target);
    fire('dragover', target);
    fire('dragover', target);
    fire('drop', target);
  }, { files, at });
}

test('an image of the workspace opens from the file list and is shown whole, at its own size and zoomed', async ({ page }) => {
  const tag = Date.now().toString(36);
  const path = `figures-${tag}/Wide coast.png`;
  const bytes = png(3000, 200);
  write(path, bytes);
  // A document beside it, made before the page is (with no document open, the file list is not told of new files).
  const note = `figures-${tag}/note.txt`;
  write(note, 'A note\n');
  const errors = await open(page);

  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  // Its own icon (strokes), not the dot of a file the app does not open.
  await expect(row.locator('svg.file-icon path')).toHaveCount(3);
  await expect(row).not.toHaveAttribute('title', /does not open/);

  await row.click();
  const view = page.getByTestId('shown-file');
  await expect(view.getByTestId('image-file-info')).toHaveText(`3000 × 200 · PNG · ${(bytes.length / 1024).toFixed(1)} KB`);
  // Its bar in the pane's band (0764), as a document's formatting bar is: no name of its own there (its tab says it).
  await expect(view.getByTestId('shown-file-band').getByTestId('image-file-bar')).toBeVisible();
  await expect(view.locator('.format-image-title')).toHaveCount(0);
  const img = view.getByTestId('image-file-img');
  await expect(img).toHaveAttribute('src', /^blob:/);
  // Whole: fitted to the pane, so smaller than its own size, and nothing to scroll.
  await expect(view.getByTestId('image-file-fit')).toHaveAttribute('aria-pressed', 'true');
  const fitted = Number((await view.getByTestId('image-file-zoom').textContent())!.replace('%', ''));
  expect(fitted).toBeGreaterThan(0);
  expect(fitted).toBeLessThan(100);
  const pane = view.getByTestId('image-file-pane');
  const scrolls = () => pane.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(await scrolls()).toBe(false);

  // At its own size: 3000 pixels wide, scrolled to.
  await view.getByTestId('image-file-actual').click();
  await expect(view.getByTestId('image-file-zoom')).toHaveText('100%');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).getBoundingClientRect().width)).toBeCloseTo(3000, 0);
  expect(await scrolls()).toBe(true);
  // A step larger, then by its keys: − back to its own size, 0 whole again.
  await view.getByTestId('image-file-in').click();
  await expect(view.getByTestId('image-file-zoom')).toHaveText('125%');
  await pane.focus();
  await page.keyboard.press('-');
  await expect(view.getByTestId('image-file-zoom')).toHaveText('100%');
  await page.keyboard.press('0');
  await expect(view.getByTestId('image-file-fit')).toHaveAttribute('aria-pressed', 'true');
  await expect(view.getByTestId('image-file-zoom')).toHaveText(`${fitted}%`);

  // Shown, not edited: no editor; its ⋯ menu a file's (0764).
  await expect(page.getByTestId('editor')).toHaveCount(0);
  await expect(page.getByTestId('document-menu-button')).toBeVisible();
  // Its settings, from its menu (0766): its fields, kept beside it in its own files' folder, saved as Settings closes.
  await row.click({ button: 'right' });
  await expect(page.getByTestId('context:rename')).toBeVisible();
  await expect(page.getByTestId('context:permissions')).toHaveCount(0);
  await page.getByTestId('context:document-settings').click();
  const fields = page.getByTestId('settings-document-fields');
  await fields.getByTestId('header-add').click();
  await fields.getByTestId('header-add:status').click();
  await expect(fields.getByTestId('header-field:status').locator('input')).toBeFocused();
  await page.keyboard.type('Checked');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toHaveCount(0);
  const kept = join(E2E.dir, `${path}.files/fields.yml`);
  await expect.poll(() => (existsSync(kept) ? readFileSync(kept, 'utf8') : null)).toBe('status: Checked\n');
  // Undone where no text is typed, and done again (1115).
  await row.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => existsSync(kept)).toBe(false);
  await page.getByTestId('notice-redo').click();
  await expect.poll(() => (existsSync(kept) ? readFileSync(kept, 'utf8') : null)).toBe('status: Checked\n');

  // A document opened in its place, then the image again: drawn again.
  await page.getByTestId(`file:${note}`).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('shown-file')).toHaveCount(0);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('shown-file').getByTestId('image-file-info')).toContainText('3000 × 200');

  expect(readFileSync(join(E2E.dir, path)).equals(bytes)).toBe(true);
  expect(errors).toEqual([]);
});

test('an SVG file opens as its picture, its code a step away, where a search’s line opens it (1116)', async ({ page }) => {
  const tag = Date.now().toString(36);
  const path = `figures-${tag}/Plan.svg`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40">\n  <title>Quay${tag}</title>\n  <rect width="80" height="40"/>\n</svg>\n`;
  write(path, svg);
  const errors = await open(page);
  const row = page.getByTestId(`file:${path}`);
  await expect(row).toBeVisible({ timeout: 15_000 });
  await row.click();
  const picture = page.getByTestId('shown-file').getByTestId('image-file-info');
  await expect(picture).toContainText('80 × 40 · SVG');
  await expect(page.getByTestId('editor')).toHaveCount(0);

  // Its code, to be edited, and its picture again as it is now.
  await page.keyboard.press('ControlOrMeta+Alt+s');
  const code = page.getByTestId('editor');
  await expect(code).toContainText(`<title>Quay${tag}</title>`);
  await expect(picture).toHaveCount(0);
  await code.getByText('<svg xmlns').click();
  await page.keyboard.press('ControlOrMeta+a');
  const wider = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><title>Quay${tag}</title><rect width="120" height="40"/></svg>`;
  await page.keyboard.insertText(wider);
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8').trim()).toBe(wider);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('toggle-source').click();
  await expect(picture).toContainText('120 × 40 · SVG');

  // A line a search found is in its code: shown there.
  await page.keyboard.press('ControlOrMeta+Shift+f');
  await page.getByTestId('search-input').fill(`quay${tag}`);
  await page.getByTestId(`search-file:${path}`).getByTestId('search-match').first().click();
  await expect(code).toContainText(`<title>Quay${tag}</title>`);
  await expect(picture).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('images dropped on a folder of the file list are asked about, added there and opened; other files added as they are', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `drops-${tag}`;
  write(`${folder}/index.txt`, 'Pictures go here\n');
  const errors = await open(page);
  const folderRow = page.getByTestId(`folder:${folder}`);
  await expect(folderRow).toBeVisible({ timeout: 15_000 });

  const picture = [...png(40, 30)];
  const docx = [80, 75, 3, 4, 0, 255];
  // A TIFF of one pixel, saying its camera (SecretCam).
  const scan = [...Buffer.from('SUkqABQAAABTZWNyZXRDYW0AfwAJAAABAwABAAAAAQAAAAEBAwABAAAAAQAAAAIBAwABAAAACAAAAAMBAwABAAAAAQAAAAYBAwABAAAAAQAAAA8BAgAKAAAACAAAABEBBAABAAAAEgAAABUBAwABAAAAAQAAABcBBAABAAAAAQAAAAAAAAA=', 'base64')];
  await dropFiles(folderRow, [
    { name: 'Bay at dusk.png', type: 'image/png', bytes: picture },
    { name: 'Draft.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: docx },
    { name: 'Scan.tif', type: 'image/tiff', bytes: scan },
  ]);
  // What is not an image is added as it is (0297), with nothing to ask, and listed.
  await expect(page.getByTestId(`file:${folder}/Draft.docx`)).toBeVisible();
  expect(readFileSync(join(E2E.dir, `${folder}/Draft.docx`)).equals(Buffer.from(docx))).toBe(true);
  // Nor is a picture the page cannot draw asked about (1147): added, its details removed by the host.
  await expect(page.getByTestId(`file:${folder}/Scan.tif`)).toBeVisible();
  expect(Buffer.from(scan).includes('SecretCam')).toBe(true);
  expect(readFileSync(join(E2E.dir, `${folder}/Scan.tif`)).includes('SecretCam')).toBe(false);
  // The dialog, as for a document's image, without a description: a file of its own keeps none.
  const dialog = page.getByTestId('add-images');
  await expect(dialog.getByTestId('add-image')).toHaveCount(1);
  await expect(dialog.getByTestId('add-image-alt')).toHaveCount(0);
  await expect(dialog.getByTestId('add-images-ok')).toBeEnabled();
  await dialog.getByTestId('add-images-ok').click();
  await expect(dialog).toHaveCount(0);

  // Kept in the folder under the name it came with, committed, listed and opened.
  const path = `${folder}/Bay at dusk.png`;
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('shown-file').getByTestId('image-file-info')).toContainText('40 × 30 · PNG');
  expect(readFileSync(join(E2E.dir, path)).equals(Buffer.from(picture))).toBe(true);
  expect(errors).toEqual([]);
});

test('a document’s own image opens from its bar in a tab, to be seen whole', async ({ page }) => {
  const tag = Date.now().toString(36);
  const doc = `pictured-${tag}/report.md`;
  const picture = png(64, 48);
  write(`pictured-${tag}/report.md.files/chart.png`, picture);
  write(doc, '# Report\n\n![The chart](report.md.files/chart.png)\n');
  const errors = await open(page);

  await page.getByTestId(`file:${doc}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const image = page.getByTestId('editor').getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  await image.locator('img').click();
  await image.getByTestId('image-open').click();

  const view = page.getByTestId('shown-file');
  await expect(view.getByTestId('image-file-info')).toContainText('64 × 48 · PNG');
  // Its bar in the pane's band (0764), as a document's formatting bar is: no name of its own there (its tab says it).
  await expect(view.getByTestId('shown-file-band').getByTestId('image-file-bar')).toBeVisible();
  await expect(view.locator('.format-image-title')).toHaveCount(0);
  // Still the document's: not listed on its own.
  await expect(page.getByTestId(`file:pictured-${tag}/report.md.files/chart.png`)).toHaveCount(0);

  // The document's Files… lists it (1109), opens it, and takes it away, Undo beside putting it back.
  await page.getByTestId(`file:${doc}`).click();
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-own-files').click();
  const kept = page.getByTestId('own-files');
  await expect(kept.locator('li')).toHaveText([/^chart\.png/]);
  await kept.getByTestId('own-file-remove').click();
  await expect(kept.getByText('No files.')).toBeVisible();
  await expect.poll(() => existsSync(join(E2E.dir, `pictured-${tag}/report.md.files/chart.png`))).toBe(false);
  await kept.getByTestId('own-file-undo').click();
  await expect.poll(() => existsSync(join(E2E.dir, `pictured-${tag}/report.md.files/chart.png`))).toBe(true);
  await kept.getByTestId('own-file:chart.png').getByRole('button', { name: 'chart.png', exact: true }).click();
  await expect(kept).toHaveCount(0);
  await expect(view.getByTestId('image-file-info')).toContainText('64 × 48 · PNG');
  expect(errors).toEqual([]);
});

test('images chosen by a folder’s Import… are asked about, added there as they are and opened', async ({ page }) => {
  const tag = Date.now().toString(36);
  const folder = `chosen-${tag}`;
  write(`${folder}/index.txt`, 'Pictures go here\n');
  const errors = await open(page);
  const folderRow = page.getByTestId(`folder:${folder}`);
  await expect(folderRow).toBeVisible({ timeout: 15_000 });

  // Import… adds what it makes no documents of as it is (0571): in place of the core's Add files….
  await folderRow.click({ button: 'right' });
  await expect(page.getByTestId('context:import')).toBeVisible();
  await expect(page.getByTestId('context:add-files')).toHaveCount(0);
  await page.getByTestId('context:import').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('import-choose-file').click();
  const picture = png(36, 24);
  await (await chooser).setFiles([{ name: 'Harbour wall.png', mimeType: 'image/png', buffer: picture }]);
  const dialog = page.getByTestId('add-images');
  await expect(dialog.getByTestId('add-image')).toHaveCount(1);
  await expect(dialog.getByTestId('add-image-alt')).toHaveCount(0);
  await expect(page.getByTestId('import-dialog')).toHaveCount(0);
  await dialog.getByTestId('add-images-ok').click();
  await expect(dialog).toHaveCount(0);

  const path = `${folder}/Harbour wall.png`;
  await expect(page.getByTestId(`file:${path}`)).toBeVisible();
  await expect(page.getByTestId('shown-file').getByTestId('image-file-info')).toContainText('36 × 24 · PNG');
  expect(readFileSync(join(E2E.dir, path)).equals(picture)).toBe(true);
  expect(errors).toEqual([]);
});

test('an image dragged from the file list onto a document’s text with ⌥ held is shown there, written where it is', async ({ page, browserName }) => {
  // Firefox's drag events do not say ⌥ is held (as Playwright drives it, at least): the drop is the pane's there.
  test.skip(browserName === 'firefox', 'Firefox gives drag events no ⌥');
  const tag = Date.now().toString(36);
  const doc = `shared-${tag}/chapters/one.md`;
  const image = `shared-${tag}/figures/Bay at night.png`;
  write(image, png(48, 32));
  write(doc, `---\ntitle: One ${tag}\n---\n\nThe bay at night\n`);
  const errors = await open(page);

  await page.getByTestId(`file:${doc}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const row = page.getByTestId(`file:${image}`);
  const para = page.getByTestId('editor').locator('p', { hasText: 'The bay at night' });
  await row.scrollIntoViewIfNeeded();
  const a = (await row.boundingBox())!;
  const b = (await para.boundingBox())!;
  await page.keyboard.down('Alt');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
  // Past the end of the line: the image goes at its end.
  await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Alt');

  // Shown in the document, which stays open (not the image opened in its place), and written relative to it.
  const shown = page.getByTestId('editor').getByTestId('image');
  await expect(shown.locator('img')).toHaveAttribute('src', /^blob:/);
  await expect(shown.locator('img')).toHaveAttribute('alt', 'Bay at night');
  await expect(page.getByTestId('shown-file')).toHaveCount(0);
  await expect.poll(() => readFileSync(join(E2E.dir, doc), 'utf8'), { timeout: 10_000 }).toContain('The bay at night![Bay at night](<../figures/Bay at night.png>)');
  expect(errors).toEqual([]);
});

test('a picture in a document set shows the fields it was given (1115)', async ({ page }) => {
  const folder = `shelf-${Date.now().toString(36)}`;
  write(`${folder}/.kuraa-set.yml`, 'properties:\n  - key: status\n    name: Status\n    type: select\n    default: New\n');
  write(`${folder}/map.png`, png(30, 20));
  write(`${folder}/map.png.files/fields.yml`, 'status: Checked\ntitle: The bay\n');
  write(`${folder}/note.md`, '---\ntitle: A note\n---\n\nWords.\n');
  await open(page);
  await page.getByTestId(`folder:${folder}`).click({ timeout: 15_000 });
  await expect(page.getByTestId(`set-file:${folder}/map.png`)).toHaveText('The bay');
  await expect(page.getByTestId(`set-file-field:${folder}/map.png:status`)).toHaveText('Checked');
});

/** Annotations (comments among them) on or off for the workspace, as Settings has them. */
async function annotations(on: boolean, feature = 'annotations') {
  const r = await fetch(`${E2E.url}/api/features/${feature}`, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ on, by: { name: 'Viewer', email: 'viewer@example.org' } }),
  });
  expect(r.status).toBe(200);
}

test('a picture is commented on, at a spot and on an area of it, and its comments are in the panel (1152)', async ({ page }) => {
  const path = `figures-${Date.now().toString(36)}/Map.png`;
  write(path, png(400, 200));
  const kept = () => {
    const folder = join(E2E.dir, `${path}.annotations`);
    return existsSync(folder) ? readdirSync(folder).flatMap((n) => (JSON.parse(readFileSync(join(folder, n), 'utf8')) as { items: { motivation: string; target: { selector?: { value: string }[] } }[] }).items) : [];
  };
  // Other specs leave them off.
  await annotations(true);
  try {
    const errors = await open(page);
    await page.getByTestId(`file:${path}`).click();
    const view = page.getByTestId('shown-file');
    const img = view.getByTestId('image-file-img');
    await expect(img).toBeVisible();
    await expect(page.getByTestId('pdf-comments-open')).toBeVisible();

    // A spot: a click, then the ＋ beside it.
    await img.click({ position: { x: 100, y: 50 } });
    await expect(view.getByTestId('image-file-chosen')).toBeVisible();
    await page.getByTestId('pdf-comment-new').click();
    await page.getByTestId('pdf-comment-box').fill('The old ferry.');
    await page.getByTestId('pdf-comment-box').press('Enter');
    const marks = view.getByTestId('image-file-mark');
    await expect(marks).toHaveCount(1);
    await expect(view.getByTestId('image-file-chosen')).toHaveCount(0);
    await expect.poll(() => kept().map((a) => a.target.selector?.[0]?.value)).toEqual(['xywh=percent:25,25,0,0']);

    // An area: dragged over.
    const box = (await img.boundingBox())!;
    await page.mouse.move(box.x + 200, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 250, box.y + 130, { steps: 4 });
    await page.mouse.move(box.x + 300, box.y + 150, { steps: 4 });
    await page.mouse.up();
    await page.getByTestId('pdf-comment-new').click();
    await page.getByTestId('pdf-comment-box').fill('Who lived here?');
    await page.getByTestId('pdf-comment-box').press('Enter');
    await expect(marks).toHaveCount(2);
    await expect.poll(() => kept().map((a) => a.target.selector?.[0]?.value).sort()).toEqual(['xywh=percent:25,25,0,0', 'xywh=percent:50,50,25,25']);

    // By keys alone (1156): Enter for a spot in the middle, the arrows to move it, Enter to comment there.
    await view.getByTestId('image-file-pane').focus();
    await page.keyboard.press('Enter');
    for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
    await expect(page.getByTestId('pdf-comment-new')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('pdf-comment-box')).toBeFocused();
    await page.keyboard.type('And this?');
    await page.keyboard.press('Enter');
    await expect(marks).toHaveCount(3);
    await expect.poll(() => kept().map((a) => a.target.selector?.[0]?.value)).toContain('xywh=percent:48,49,0,0');
    await view.locator('[data-testid="image-file-mark"][style*="left: 48%"]').click();
    await expect(page.getByTestId('pdf-thread-card')).toContainText('And this?');
    await page.getByTestId('pdf-thread-card').getByTestId('inline-delete').click();
    await expect(marks).toHaveCount(2);

    // In the panel, down the picture; one opened there shows its thread at its mark, replied to there.
    await page.getByTestId('pdf-comments-open').click();
    const panel = page.getByTestId('pdf-comments-panel');
    await expect(panel.locator('.comments-shown-text')).toHaveText(['The old ferry.', 'Who lived here?']);
    await panel.locator('.annotations-quote').nth(1).click();
    const thread = page.getByTestId('pdf-thread-card');
    await expect(thread).toContainText('Who lived here?');
    await thread.getByTestId('inline-reply-text').fill('The pilot.');
    await thread.getByTestId('inline-reply-text').press('Enter');
    await expect(panel.getByTestId('pdf-comments-reply')).toContainText('The pilot.');
    await page.keyboard.press('Escape');
    await expect(thread).toHaveCount(0);

    // Its thread from its mark, which is larger with the picture.
    await view.getByTestId('image-file-in').click();
    await view.getByRole('button', { name: 'The old ferry.' }).click();
    await expect(thread).toContainText('The old ferry.');
    expect(errors).toEqual([]);
  } finally {
    await annotations(false);
  }
});

test('a place in a picture is coded, and so is the picture as a whole; each found by its code (1157)', async ({ page }) => {
  const tag = Date.now().toString(36);
  const path = `figures-${tag}/Map.png`;
  write(path, png(400, 200));
  await annotations(true);
  await annotations(true, 'coding');
  try {
    const errors = await open(page);
    await page.getByTestId(`file:${path}`).click();
    const view = page.getByTestId('shown-file');
    const img = view.getByTestId('image-file-img');
    await expect(img).toBeVisible();
    await expect(page.getByTestId('pdf-code-whole')).toHaveText('#Code the picture');
    await img.click({ position: { x: 100, y: 50 } });
    await page.getByTestId('picture-code-new').click();
    await page.getByTestId('codebox-input').fill(`Ferry ${tag}`);
    await page.getByTestId('codebox-input').press('Enter');
    const mark = view.getByTestId('image-file-mark');
    await expect(mark).toHaveCount(1);
    await expect(view.getByTestId('image-file-chosen')).toHaveCount(0);
    await page.getByTestId('pdf-code-whole').click();
    await page.getByTestId('codebox-input').fill(`Ferry ${tag}`);
    await page.getByTestId('codebox-input').press('Enter');
    await expect(page.getByTestId('pdf-whole-code')).toHaveText(`Ferry ${tag}`);
    await mark.click();
    await expect(page.getByTestId('code-remove')).toBeVisible();
    await page.getByTestId('code-retrieve').click();
    await expect(page.getByTestId('retrieve-row')).toContainText(['The document as a whole', 'A place in the picture']);
    // From another document, the place's row opens the picture with its area chosen (1158).
    await page.getByTestId('file:notes.md').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await page.getByTestId('retrieve-row').filter({ hasText: 'A place in the picture' }).click();
    await expect(view.getByTestId('image-file-chosen')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await mark.click();
    await page.getByTestId('code-remove').click();
    await expect(mark).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await annotations(false, 'coding');
    await annotations(false);
  }
});

test('a picture and a linked file not here yet are said to be on their way while other devices’ work comes in, and shown as they come (1156)', async ({ page }) => {
  const folder = `arriving-${Date.now().toString(36)}`;
  write(`${folder}/notes.md`, '# Arrivals\n\nSee ![the bay](bay.png) and [the report](report.pdf).\n');
  let arriving = true;
  await page.route('**/api/arriving', (r) => r.fulfill({ json: { arriving } }));
  await page.goto(`/?token=${E2E.token}&name=Viewer&email=v%40example.org`);
  await page.getByTestId(`file:${folder}/notes.md`).click();
  const image = page.getByTestId('editor').getByTestId('image');
  await expect(image.getByTestId('image-coming')).toHaveText('On its way: bay.png');
  await page.getByTestId('editor').getByText('the report').click({ modifiers: ['ControlOrMeta'] });
  await expect(page.getByTestId('notice').getByText('On its way: report.pdf')).toBeVisible();
  // Here: shown. And with nothing coming in, a file that is not here is said not to be.
  arriving = false;
  write(`${folder}/bay.png`, png(40, 30));
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/, { timeout: 15_000 });
  await page.getByTestId('editor').getByText('the report').click({ modifiers: ['ControlOrMeta'] });
  await expect(page.getByTestId('notice').getByText('On its way: report.pdf')).toBeHidden();
});
