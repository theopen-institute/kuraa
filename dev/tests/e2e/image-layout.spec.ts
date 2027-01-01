// Images sized and placed, and columns (0130): an image's handles drag it
// narrower (`{width=…%}`), its bar places it on its line (`fig-align`); an image
// dragged to the edge of a paragraph puts the two in columns, whose gap is
// dragged to share the line otherwise; each as Pandoc writes it in the file.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { E2E } from './env.js';

/** A plain blue PNG of a size. */
function png(w: number, h: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [40, 110, 200]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function open(page: Page, content: string): Promise<{ file: string; dir: string }> {
  const dir = `layout-${Date.now().toString(36)}`;
  mkdirSync(join(E2E.dir, dir, 'report.md.files'), { recursive: true });
  writeFileSync(join(E2E.dir, dir, 'report.md.files', 'blue.png'), png(400, 200));
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: `${dir}/report.md`, content }),
  });
  expect(res.status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Layout%20Tester&email=layout%40example.org`);
  await page.getByTestId(`file:${dir}/report.md`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  return { file: join(E2E.dir, dir, 'report.md'), dir };
}

const saved = (file: string) => () => readFileSync(file, 'utf8');

test('an image dragged narrower by its handle, and placed by its bar', async ({ page }) => {
  const { file } = await open(page, '# Report\n\nAbove the picture.\n\n![The coast](report.md.files/blue.png)\n\nBelow it.\n');
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  // Alone on its line: centred, as it says nothing.
  await expect(editor.locator('p.format-pandoc-image-alone')).toHaveAttribute('data-align', 'center');

  await image.locator('img').click();
  const bar = image.getByTestId('image-bar');
  await expect(bar).toBeVisible();
  await expect(bar.getByTestId('image-align-center')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar.getByTestId('image-own-size')).toHaveCount(0);

  // The right handle dragged in: centred, both sides move, so the image loses twice the distance.
  const handle = image.getByTestId('image-handle-right');
  await expect(handle).toBeVisible();
  const line = (await editor.locator('p.format-pandoc-image-alone').evaluate((p) => {
    const s = getComputedStyle(p);
    return p.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  }));
  const before = (await image.boundingBox())!;
  const h = (await handle.boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 - 60, h.y + h.height / 2, { steps: 6 });
  await page.mouse.up();
  const expected = Math.round(((before.width - 120) / line) * 100);
  await expect.poll(saved(file), { timeout: 10_000 }).toMatch(/!\[The coast\]\(report\.md\.files\/blue\.png\)\{width=\d+%\}/);
  const width = Number(/\{width=(\d+)%\}/.exec(saved(file)())![1]);
  expect(Math.abs(width - expected)).toBeLessThanOrEqual(1);
  await expect.poll(async () => Math.round(((await image.boundingBox())!.width / line) * 100)).toBe(width);

  // Placed right, then its own size again.
  await expect(bar).toBeVisible();
  await bar.getByTestId('image-align-right').click();
  await expect.poll(saved(file)).toContain(`{width=${width}% fig-align=right}`);
  await expect(editor.locator('p.format-pandoc-image-alone')).toHaveAttribute('data-align', 'right');
  await bar.getByTestId('image-own-size').click();
  await expect.poll(saved(file)).toContain('![The coast](report.md.files/blue.png){fig-align=right}');
});

test('pictures one under another in a paragraph kept a little apart, so that they do not read as one (0902)', async ({ page }) => {
  await open(page, '# Report\n\n![One](report.md.files/blue.png)\n![Two](report.md.files/blue.png)\n\nBelow them.\n');
  const editor = page.getByTestId('editor');
  const images = editor.getByTestId('image');
  await expect(images).toHaveCount(2);
  await expect(images.first().locator('img')).toHaveAttribute('src', /^blob:/);
  await expect(editor.locator('p.format-pandoc-images')).toHaveCount(1);
  // The second wholly under the first (the column too narrow for both), with room between them.
  const [one, two] = [await images.nth(0).locator('img').boundingBox(), await images.nth(1).locator('img').boundingBox()];
  expect(two!.y - (one!.y + one!.height)).toBeGreaterThanOrEqual(8);
});

test('an image dragged to the edge of a paragraph: the two in columns; their gap dragged to share the line', async ({ page }) => {
  const { file } = await open(page, '# Report\n\nThe words that will sit beside the picture, a line or two of them to see them wrap in their column.\n\n![The coast](report.md.files/blue.png)\n\nAfter.\n');
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  await image.locator('img').click();

  // Dragged (as the browser drags: dragstart, dragover, drop) to the right edge of the paragraph above.
  const target = editor.locator('p', { hasText: 'The words that will sit' });
  const box = (await target.boundingBox())!;
  const at = { x: box.x + box.width - 8, y: box.y + box.height / 2 };
  const middle = { x: box.x + box.width / 2, y: box.y + 6 };
  const dragOver = (to: { x: number; y: number }) => page.evaluate((to) => {
    document.elementFromPoint(to.x, to.y)!.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer(), clientX: to.x, clientY: to.y }));
  }, to);
  await image.locator('img').evaluate((img) => {
    img.closest('.format-pandoc-image')!.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
  });
  // Over the middle of its line first: the editor's marker of where it would land (0521), a caret in the theme's accent.
  await dragOver(middle);
  const marker = page.locator('.editor-drop-cursor');
  await expect(marker).toBeVisible();
  await expect(marker).toHaveClass(/prosemirror-dropcursor-inline/);
  expect(await marker.evaluate((el) => {
    const probe = el.parentElement!.appendChild(document.createElement('div'));
    probe.style.background = 'var(--accent)';
    const accent = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return getComputedStyle(el).backgroundColor === accent;
  })).toBe(true);
  // Then to its edge: the columns' line alone, not the marker too.
  await dragOver(at);
  await expect(page.getByTestId('column-drop')).toBeVisible();
  await expect(marker).toHaveCount(0);
  await page.evaluate((at) => {
    const over = document.elementFromPoint(at.x, at.y)!;
    const data = new DataTransfer();
    over.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data, clientX: at.x, clientY: at.y }));
  }, at);
  await expect(page.getByTestId('column-drop')).toHaveCount(0);
  const columns = editor.getByTestId('columns');
  await expect(columns.getByTestId('column')).toHaveCount(2);
  await expect(columns.getByTestId('column').nth(1).getByTestId('image')).toHaveCount(1);
  await expect.poll(saved(file), { timeout: 10_000 }).toContain(
    ':::: columns\n::: {.column width=50%}\nThe words that will sit beside the picture, a line or two of them to see them wrap in their column.\n:::\n\n'
    + '::: {.column width=50%}\n![The coast](report.md.files/blue.png)\n:::\n::::\n\nAfter.\n',
  );
  // Side by side on the page.
  const [a, b] = [(await columns.getByTestId('column').nth(0).boundingBox())!, (await columns.getByTestId('column').nth(1).boundingBox())!];
  expect(b.x).toBeGreaterThan(a.x + a.width);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);

  // The gap between them dragged left: the first narrower, the second wider, adding up to the line.
  const gutter = columns.getByTestId('column').nth(1).getByTestId('column-gutter');
  const g = (await gutter.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + 20);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 - (a.width + b.width) * 0.2, g.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(saved(file)).toMatch(/::: \{\.column width=(2[89]|3[01])%\}\nThe words[\s\S]*::: \{\.column width=(69|7[012])%\}\n!\[The coast\]/);
  const [w1, w2] = [...saved(file)().matchAll(/\{\.column width=(\d+)%\}/g)].map((m) => Number(m[1]));
  expect(w1! + w2!).toBe(100);
});

// 0448: an image cropped from its bar, the picture kept whole: its edges dragged, Enter keeps the crop, Esc leaves it
// as it was, Reset shows all of it again.
test('an image cropped by dragging its edges, the file kept whole', async ({ page }) => {
  const { file } = await open(page, '# Report\n\n![The coast](report.md.files/blue.png){width=50%}\n\nBelow it.\n');
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  await image.locator('img').click();
  const bar = image.getByTestId('image-bar');
  await bar.getByTestId('image-crop').click();
  await expect(image.getByTestId('image-crop-box')).toBeVisible();
  await expect(image.getByTestId('image-crop-size')).toHaveText('400 × 200');
  await expect(bar.getByTestId('image-crop-done')).toBeVisible();

  // The right edge dragged in a quarter of the picture, the top down half of it.
  const frame = image.locator('.format-pandoc-image-frame');
  const whole = (await frame.boundingBox())!;
  const drag = async (grip: string, dx: number, dy: number) => {
    // Pressed only once the grip is what the pointer takes there: read as the crop began, its box could still be where
    // the picture was laid out before, the press landing on the text beside it, which takes the image's selection and
    // so ends the crop (Chromium, here and on CI).
    let h = (await image.getByTestId(`image-crop-${grip}`).boundingBox())!;
    await expect.poll(async () => {
      h = (await image.getByTestId(`image-crop-${grip}`).boundingBox())!;
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
      return page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.dataset.testid, [h.x + h.width / 2, h.y + h.height / 2]);
    }).toBe(`image-crop-${grip}`);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2 + dx, h.y + h.height / 2 + dy, { steps: 6 });
    await page.mouse.up();
  };
  await drag('e', -whole.width / 4, 0);
  await drag('n', 0, whole.height / 2);
  await expect(image.getByTestId('image-crop-size')).toHaveText(/^(29\d|30\d) × (9\d|10\d)$/);
  await page.keyboard.press('Enter');
  await expect.poll(saved(file)).toMatch(/!\[The coast\]\(report\.md\.files\/blue\.png\)\{width=50% crop="(4[89]|5[01])(\.\d)?% (2[456])(\.\d)?% 0% 0%"\}/);
  await expect(image.getByTestId('image-crop-box')).toHaveCount(0);
  // As wide as before, as tall as what is left: 300 by 100 of the picture.
  await expect.poll(async () => {
    const b = (await frame.boundingBox())!;
    return Math.round((b.width / b.height) * 10) / 10;
  }).toBeGreaterThanOrEqual(2.8);
  expect(Math.abs((await frame.boundingBox())!.width - whole.width)).toBeLessThanOrEqual(2);
  // Its size handles back, one on each side of what shows.
  const f = (await frame.boundingBox())!;
  const right = (await image.getByTestId('image-handle-right').boundingBox())!;
  const left = (await image.getByTestId('image-handle-left').boundingBox())!;
  expect(Math.abs(right.x + right.width / 2 - (f.x + f.width))).toBeLessThanOrEqual(3);
  expect(Math.abs(left.x + left.width / 2 - f.x)).toBeLessThanOrEqual(3);
  // The picture itself as it was.
  expect(readFileSync(file.replace(/report\.md$/, 'report.md.files/blue.png'))).toEqual(png(400, 200));

  // Cropped again and Esc: as it was.
  const cropped = saved(file)();
  await expect(bar).toBeVisible();
  await bar.getByTestId('image-crop').click();
  await expect(image.getByTestId('image-crop-box')).toBeVisible();
  await drag('w', whole.width / 10, 0);
  await page.keyboard.press('Escape');
  await expect(image.getByTestId('image-crop-box')).toHaveCount(0);
  expect(saved(file)()).toBe(cropped);

  // Reset, then Done: the crop taken away.
  await bar.getByTestId('image-crop').click();
  await bar.getByTestId('image-crop-reset').click();
  await expect(image.getByTestId('image-crop-size')).toHaveText('400 × 200');
  await bar.getByTestId('image-crop-done').click();
  await expect.poll(saved(file)).toContain('![The coast](report.md.files/blue.png){width=50%}\n');
});

// 0449: an image turned a quarter at a time from its bar, the picture kept as it is; cropped as it is shown, turned,
// its crop going round with it.
test('an image turned a quarter at a time, its crop turned with it', async ({ page }) => {
  const { file } = await open(page, '# Report\n\n![The coast](report.md.files/blue.png){width=25%}\n\nBelow it.\n');
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  await image.locator('img').click();
  const bar = image.getByTestId('image-bar');
  const frame = image.locator('.format-pandoc-image-frame');
  const before = (await frame.boundingBox())!;
  const shape = async () => {
    const b = (await frame.boundingBox())!;
    return Math.round((b.height / b.width) * 100) / 100;
  };
  expect(await shape()).toBeCloseTo(0.5, 1);

  // A quarter turn: as wide as it was, twice as tall as wide.
  await bar.getByTestId('image-rotate').click();
  await expect.poll(saved(file)).toContain('![The coast](report.md.files/blue.png){width=25% rotate=90}\n');
  await expect.poll(shape).toBeCloseTo(2, 1);
  expect(Math.abs((await frame.boundingBox())!.width - before.width)).toBeLessThanOrEqual(2);
  expect(await image.locator('img').evaluate((img) => img.style.transform)).toContain('rotate(90deg)');

  // Cropped as it is shown, turned: its top half cut, a square.
  await expect(bar).toBeVisible();
  await bar.getByTestId('image-crop').click();
  await expect(image.getByTestId('image-crop-size')).toHaveText('200 × 400');
  const whole = (await frame.boundingBox())!;
  const h = (await image.getByTestId('image-crop-n').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + whole.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Enter');
  await expect.poll(saved(file)).toMatch(/\{width=25% rotate=90 crop="(49|50|51)(\.\d)?% 0% 0% 0%"\}/);
  await expect.poll(shape).toBeCloseTo(1, 1);

  // Turned on round: the crop goes with it, the same part of the picture showing; back where it began, no turn said.
  await bar.getByTestId('image-rotate').click();
  await expect.poll(saved(file)).toMatch(/\{width=25% rotate=180 crop="0% (49|50|51)(\.\d)?% 0% 0%"\}/);
  await bar.getByTestId('image-rotate').click();
  await expect.poll(saved(file)).toMatch(/\{width=25% rotate=270 crop="0% 0% (49|50|51)(\.\d)?% 0%"\}/);
  await bar.getByTestId('image-rotate').click();
  await expect.poll(saved(file)).toMatch(/\{width=25% crop="0% 0% 0% (49|50|51)(\.\d)?%"\}/);
  await expect.poll(shape).toBeCloseTo(1, 1);
  expect(readFileSync(file.replace(/report\.md$/, 'report.md.files/blue.png'))).toEqual(png(400, 200));
});

test('an image copied gives other apps its picture as shown; pasted into this workspace it is the same file, else a copy (0543)', async ({ page }) => {
  const { dir } = await open(page, '# Report\n\nAbove.\n\n![The coast](report.md.files/blue.png){width=50% rotate=90 crop="0% 50% 0% 0%"}\n\nBelow.\n');
  const other = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: `${dir}/later/other.md`, content: '# Other\n\nHere:\n' }),
  });
  expect(other.status).toBe(201);
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);

  // The clipboard stood in for, alike in every engine: what is written to it kept, to read back.
  await page.evaluate(() => {
    const w = window as unknown as { written: Promise<Record<string, Blob>> | null };
    w.written = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: (items: ClipboardItem[]) => {
          const item = items[0]!;
          w.written = Promise.all(item.types.map(async (t) => [t, await item.getType(t)] as const)).then(Object.fromEntries);
          return w.written.then(() => undefined);
        },
      },
    });
  });
  await image.locator('img').click();
  const now = await editor.evaluate((el) => {
    const data = new DataTransfer();
    // The data set on the event, not given to it: Firefox empties what a page gives a ClipboardEvent it makes.
    el.dispatchEvent(Object.defineProperty(new ClipboardEvent('copy', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
    return { html: data.getData('text/html'), text: data.getData('text/plain') };
  });
  // At once: what Kuraa reads back, and its Markdown as text.
  expect(now.html).toContain('data-kuraa-image');
  expect(now.text).toBe('![The coast](report.md.files/blue.png)');
  // Then its picture: a PNG, turned and cropped as shown (400 × 200 turned is 200 × 400; half its width cut), in the HTML too.
  const written = await page.evaluate(async () => {
    const got = await (window as unknown as { written: Promise<Record<string, Blob>> }).written;
    const bitmap = await createImageBitmap(got['image/png']!);
    return { types: Object.keys(got).sort(), png: got['image/png']!.type, size: [bitmap.width, bitmap.height], html: await got['text/html']!.text() };
  });
  expect(written.types).toEqual(['image/png', 'text/html', 'text/plain']);
  expect(written.png).toBe('image/png');
  expect(written.size).toEqual([100, 400]);
  expect(written.html).toMatch(/^<img src="data:image\/png;base64,/);
  expect(written.html).toContain('&quot;print&quot;:&quot;');

  // Pasted into a document in another folder of this workspace: the same file, placed as it was; no dialog, no copy.
  await page.getByTestId(`file:${dir}/later/other.md`).click();
  // After its text (the line is wider than it), once the editor has that caret: it reads it as the browser says the
  // selection changed, a moment after the click; a paste sooner went where the caret was, the start. A document opens
  // with its caret there already (0905), where the click changes nothing and no change is said: that counts too.
  const moved = await page.evaluateHandle(() => ({
    done: new Promise<void>((r) => {
      const changed = () => {
        if (window.getSelection()?.anchorNode?.textContent !== 'Here:') return false;
        document.removeEventListener('selectionchange', changed);
        setTimeout(r);
        return true;
      };
      if (!changed()) document.addEventListener('selectionchange', changed);
    }),
  }));
  await editor.locator('p', { hasText: 'Here:' }).click();
  await page.evaluate((m) => m.done, moved);
  const paste = (html: string) => editor.evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData('text/html', html);
    el.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
  }, html);
  await paste(written.html);
  const otherFile = join(E2E.dir, dir, 'later', 'other.md');
  await expect.poll(saved(otherFile)).toContain('Here:![The coast](../report.md.files/blue.png){width=50% rotate=90 crop="0% 50% 0% 0%"}');
  await expect(editor.getByTestId('image').locator('img')).toHaveAttribute('src', /^blob:/);
  await expect(page.getByTestId('add-images')).toHaveCount(0);

  // From another workspace (its file's bytes not this one's): its picture, as shown, added as any pasted image is.
  await paste(written.html.replace(/&quot;print&quot;:&quot;[^&]*&quot;/, '&quot;print&quot;:&quot;0:0&quot;'));
  const dialog = page.getByTestId('add-images');
  await expect(dialog.getByTestId('add-image-alt')).toHaveValue('The coast');
  // Enter adds it once its picture is read (the button enabled then): before, it does nothing.
  await expect(dialog.getByTestId('add-images-ok')).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect.poll(saved(otherFile)).toMatch(/!\[The coast\]\(other\.md\.files\/blue\.png\)\{width=50%\}/);
});

test('an image is copied from its menu; copied with text around it, it is kept where it is pasted (1112)', async ({ page }) => {
  const { dir } = await open(page, '# Report\n\nAbove.\n\n![The coast](report.md.files/blue.png){width=50%}\n\nBelow.\n');
  const other = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path: `${dir}/later/other.md`, content: '# Other\n\nHere:\n' }),
  });
  expect(other.status).toBe(201);
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  await image.locator('img').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Copy image' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The clipboard stood in for, alike in every engine: what is written to it kept, to read back.
  await page.evaluate(() => {
    const w = window as unknown as { written: Promise<string> | null };
    w.written = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: (items: ClipboardItem[]) => (w.written = items[0]!.getType('text/html').then((b) => b.text())).then(() => undefined) },
    });
  });
  // (Not the paragraph above it, which the image's bar is over.)
  await editor.locator('p', { hasText: 'Below.' }).click({ timeout: 10_000 });
  await page.keyboard.press('ControlOrMeta+a');
  await editor.evaluate((el) => {
    el.dispatchEvent(Object.defineProperty(new ClipboardEvent('copy', { bubbles: true, cancelable: true }), 'clipboardData', { value: new DataTransfer() }));
  });
  await expect.poll(() => page.evaluate(async () => (window as unknown as { written: Promise<string> | null }).written)).toContain('data:image/png;base64,');
  const html = (await page.evaluate(async () => (window as unknown as { written: Promise<string> }).written))!;
  expect(html).toContain('Below.');

  await page.getByTestId(`file:${dir}/later/other.md`).click();
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toContainText('Here:');
  await editor.locator('p', { hasText: 'Here:' }).click();
  await editor.evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData('text/html', html);
    el.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
  }, html);
  // In this workspace: the same file, named from here, as wide as it was; the text around it with it.
  await expect.poll(saved(join(E2E.dir, dir, 'later', 'other.md'))).toMatch(/Above\.[\s\S]*!\[The coast\]\(\.\.\/report\.md\.files\/blue\.png\)\{width=50%\}[\s\S]*Below\./);
});

test('a picture dragged says the file it is of, for the app to give another app (1150): selected or not', async ({ page }) => {
  const { dir } = await open(page, '# Report\n\nAbove the picture.\n\n![The coast](report.md.files/blue.png)\n\nBelow it.\n');
  const editor = page.getByTestId('editor');
  const image = editor.getByTestId('image');
  await expect(image.locator('img')).toHaveAttribute('src', /^blob:/);
  // What a drag starts from, as the page's own listener is told of it (dragOut.ts).
  await page.evaluate(() => {
    const w = window as unknown as { dragged: (string | null)[] };
    w.dragged = [];
    window.addEventListener('dragstart', (e) => w.dragged.push((e.target as Element).closest?.('[data-dragged-file]')?.getAttribute('data-dragged-file') ?? null));
  });
  const dragged = () => page.evaluate(() => (window as unknown as { dragged: (string | null)[] }).dragged);
  const drag = async () => {
    const box = (await image.locator('img').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 6 });
    await page.mouse.up();
  };
  await drag();
  await expect.poll(dragged).toEqual([`${dir}/report.md.files/blue.png`]);
  // Selected by a click away from where the drag begins: pressed again in the same place, it would be a double click.
  await image.locator('img').click({ position: { x: 20, y: 120 } });
  await expect(image.getByTestId('image-bar')).toBeVisible();
  await drag();
  await expect.poll(dragged).toEqual([`${dir}/report.md.files/blue.png`, `${dir}/report.md.files/blue.png`]);
});
