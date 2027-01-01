// A document's icon (0413) and its header art (0414), each first by chance (0419): chosen above the title, kept in its header, the icon drawn in
// the sidebar, its tab and Quick Open as it is chosen; a cover set by chance, changed to one uploaded through the dialog for images, and removed;
// the Unsplash key a credential of Header art's (0417), entered in Settings with the person's other keys.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const PNG = '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082';

/**
 * Unsplash answering Add cover with a photo by chance (0419), as it does where the person has a key: its routes
 * answered from the page's side, the picture a PNG of the test's own, so nothing reaches Unsplash.
 */
async function unsplashAnswers(page: Page) {
  const photo = { id: 'p1', alt: 'A field', color: null, width: 2400, height: 1600, thumb: 'https://images.unsplash.com/photo-p1?w=400', image: 'https://images.unsplash.com/photo-p1?w=2400', by: 'Ada', byLink: 'https://unsplash.com/@ada', downloadLocation: 'https://api.unsplash.com/photos/p1/download' };
  await page.route('**/api/features/cover/unsplash/random', (route) => route.fulfill({ json: photo }));
  await page.route('**/api/features/cover/unsplash/used', (route) => route.fulfill({ json: { ok: true } }));
  await page.route('**/api/features/cover/image?*', (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG, 'hex') }));
}

async function ownHost(o: { managePerson?: boolean } = {}): Promise<{ host: RunningHost; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-icons-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'trip.md'), '---\ntitle: The trip\n---\n\nThe text.\n');
  writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\n---\n\nMore.\n');
  mkdirSync(join(dir, 'pictures'));
  writeFileSync(join(dir, 'pictures', 'sky.png'), Buffer.from(PNG, 'hex'));
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const host = await startHost({ features: standardFeatures, manifests: standardManifests,
    dir,
    ...(o.managePerson ? { managePerson: true } : {}),
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 200, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
  return { host, dir };
}

const onDisk = (dir: string) => () => readFileSync(join(dir, 'trip.md'), 'utf8');

test('an icon is chosen above the title, kept in the header and drawn in the sidebar', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:trip.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('The trip');

    // Add icon sets one by chance (0419), an emoji; the icon, clicked, opens the picker for one chosen.
    await editor.locator('h1.editor-title').hover();
    await page.getByTestId('add-icon').click();
    await expect(page.getByTestId('icon-picker')).toHaveCount(0);
    await expect.poll(onDisk(dir)).toMatch(/icon: \S/);
    await page.getByTestId('doc-icon').click();
    // Its search fields take a click and what is typed (the editor behind the dialog once took the press away).
    const emojiSearch = page.getByTestId('icon-picker').locator('emoji-picker input[type=search]');
    await emojiSearch.click();
    await page.keyboard.type('rocket');
    await expect(emojiSearch).toHaveValue('rocket');
    await page.getByTestId('icon-tab-icons').click();
    await page.getByTestId('icon-search').click();
    // By its meaning too (1155): "healthy" is no icon's name.
    await page.keyboard.type('healthy');
    await expect(page.getByTestId('icon:apple')).toBeVisible();
    await page.getByTestId('icon-search').fill('');
    await page.keyboard.type('book open');
    await page.getByTestId('icon:book-open').click();
    await expect(page.getByTestId('icon-picker')).toBeHidden();
    await expect.poll(onDisk(dir)).toContain('icon: book-open');
    // Above the title, and in the sidebar in place of the type's icon, before the host lists it.
    await expect(page.getByTestId('doc-icon').locator('svg.doc-icon-named')).toBeVisible();
    await expect(page.getByTestId('file:trip.md').locator('svg.doc-icon-named')).toBeVisible();
    // In its tab (shown once there are two: Notes in one of its own), and in Quick Open.
    await page.getByTestId('file:notes.md').click({ modifiers: ['ControlOrMeta'] });
    await expect(editor.locator('h1.editor-title')).toHaveText('Notes');
    await expect(page.getByTestId('tab:trip.md').locator('svg.doc-icon-named')).toBeVisible();
    await page.keyboard.press('ControlOrMeta+p');
    await expect(page.getByTestId('quick-open-item:trip.md').locator('svg.doc-icon-named')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('tab:trip.md').click();
    await expect(editor.locator('h1.editor-title')).toHaveText('The trip');

    // Taken away again: the type's icon is back.
    await page.getByTestId('doc-icon').click();
    await page.getByTestId('icon-remove').click();
    await expect.poll(onDisk(dir)).not.toContain('icon:');
    await expect(page.getByTestId('file:trip.md').locator('.doc-icon-named')).toHaveCount(0);
    await expect(page.getByTestId('add-icon')).toBeAttached();
  } finally {
    await host.close();
  }
});

test('a folder’s icon is chosen from its menu, kept in the folder and drawn in the sidebar; an emoji found by its name in the page’s language (1131)', async ({ page }) => {
  const { host, dir } = await ownHost();
  const icon = () => { try { return readFileSync(join(dir, 'pictures', '.kuraa-icon'), 'utf8'); } catch { return ''; } };
  try {
    await page.addInitScript(() => localStorage.setItem('kuraa:language', JSON.stringify({ locale: 'de', packs: [] })));
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    const folder = page.getByTestId('folder:pictures');
    await folder.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Icon…' }).click();
    const picker = page.getByTestId('icon-picker');
    await picker.locator('emoji-picker input[type=search]').fill('Rakete');
    await picker.locator('emoji-picker').getByRole('option', { name: /Rakete/ }).first().click();
    await expect(picker).toHaveCount(0);
    await expect.poll(icon).toBe('🚀\n');
    await expect(folder.locator('.doc-icon-text')).toHaveText('🚀');
    // Removed: a folder's own icon again.
    await folder.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Icon…' }).click();
    await page.getByTestId('icon-remove').click();
    await expect.poll(icon).toBe('');
    await expect(folder.locator('.doc-icon')).toHaveCount(0);
  } finally {
    await host.close();
  }
});

test('header art without an Unsplash key is chosen in the picker, changed to one uploaded through the dialog for images, and removed', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:trip.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('The trip');

    // Add cover without an Unsplash key (0671): the picker, never one of the workspace's pictures by chance; one of
    // them chosen there.
    await editor.locator('h1.editor-title').hover();
    await page.getByTestId('offer:cover:art').click();
    await expect(page.getByTestId('cover-picker')).toBeVisible();
    expect(onDisk(dir)()).not.toContain('cover:');
    await page.getByTestId('cover-tab-workspace').click();
    await page.getByTestId('cover-image:pictures/sky.png').click();
    await expect.poll(onDisk(dir)).toMatch(/cover: pictures\/sky\.png/);
    await expect(page.getByTestId('cover-picker')).toHaveCount(0);
    await expect(page.getByTestId('cover-image')).toBeVisible();
    // Add cover is offered no longer: the band has Change, Reposition and Remove.
    await expect(page.getByTestId('offer:cover:art')).toHaveCount(0);

    // Changed for one chosen: uploaded through the dialog for images.
    await page.getByTestId('cover-band').hover();
    await page.getByTestId('cover-change').click();
    await expect(page.getByTestId('cover-picker')).toBeVisible();
    await page.getByTestId('cover-file').setInputFiles({ name: 'sea.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'hex') });
    const dialog = page.getByTestId('add-images');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('add-images-ok').click();
    await expect.poll(onDisk(dir)).toMatch(/cover: trip\.md\.files\/sea\.png/);
    await expect(page.getByTestId('cover-image')).toBeVisible();

    await page.getByTestId('cover-band').hover();
    await page.getByTestId('cover-remove').click();
    await expect.poll(onDisk(dir)).not.toContain('cover:');
    await expect(page.getByTestId('cover-band')).toHaveCount(0);
  } finally {
    await host.close();
  }
});

test('header art and the icon are there with the text as a document opens, and stay as its editor comes: nothing moves (1036)', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    writeFileSync(join(dir, 'art.md'), '---\ntitle: Art\nicon: "🚀"\ncover: pictures/sky.png\n---\n\nThe text.\n');
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/api/rooms?**', async (route) => {
      await held;
      await route.continue();
    });
    await page.getByTestId('file:art.md').click();
    const previewed = page.getByTestId('editor-preview');
    await expect(previewed.getByTestId('cover-image')).toBeVisible();
    await expect(previewed.getByTestId('doc-icon')).toBeVisible();
    const top = (at: string) => page.locator(at).evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const title = await top('.editor-preview h1.editor-title');
    const text = await top('.editor-preview .editor-prose > p');
    // The same picture, moved into the live editor, not drawn again.
    await previewed.getByTestId('cover-image').evaluate((el) => ((el as HTMLElement).dataset.same = 'yes'));
    release();
    await expect(previewed).toHaveCount(0);
    await expect(page.getByTestId('cover-image')).toHaveAttribute('data-same', 'yes');
    expect(await top('h1.editor-title')).toBe(title);
    expect(await top('.editor-prose > p')).toBe(text);
    // What the live editor offers is about the live document.
    await page.getByTestId('cover-band').hover();
    await page.getByTestId('cover-remove').click();
    await expect.poll(() => readFileSync(join(dir, 'art.md'), 'utf8')).not.toContain('cover:');
  } finally {
    await host.close();
  }
});

test('Add cover pressed while an image is added: each is a step of its own for ⌘Z (0537)', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    // A screenshot in the document already; an image pasted below it.
    mkdirSync(join(dir, 'trip.md.files'));
    writeFileSync(join(dir, 'trip.md.files', 'shot.png'), Buffer.from(PNG, 'hex'));
    writeFileSync(join(dir, 'trip.md'), '---\ntitle: The trip\n---\n\n![Shot](trip.md.files/shot.png)\n');
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-q', '-m', 'Shot'], { cwd: dir });
    // Add cover sets one at once, as where the person has an Unsplash key.
    await unsplashAnswers(page);
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:trip.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('The trip');
    const images = editor.getByTestId('image');
    await expect(images).toHaveCount(1);
    await images.click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await editor.evaluate((el, hex) => {
      const bytes = new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
      const data = new DataTransfer();
      data.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
      el.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
    }, PNG);
    // Add cover pressed as the image is added: the two land within a moment of each other, which the session's undo
    // took back together, as it does typing.
    await page.getByTestId('add-images').getByTestId('add-images-ok').click();
    await page.getByTestId('offer:cover:art').dispatchEvent('click');
    await expect.poll(onDisk(dir)).toMatch(/cover: /);
    await expect.poll(onDisk(dir)).toContain('trip.md.files/pasted-');
    await expect(images).toHaveCount(2);
    await expect(page.getByTestId('cover-image')).toBeVisible();

    // ⌘Z, the focus back in the text after Add cover: one of the two taken back, whichever landed last, and not the
    // other with it; ⌘Z again, the other.
    const cover = () => (/^cover: /m.test(onDisk(dir)()) ? 1 : 0);
    const pasted = () => (onDisk(dir)().includes('trip.md.files/pasted-') ? 1 : 0);
    await page.keyboard.press('ControlOrMeta+z');
    // (Taken back together, both go in one write: never one left.)
    await expect.poll(() => cover() + pasted()).toBe(1);
    await expect(page.getByTestId('cover-band')).toHaveCount(cover());
    await expect(images).toHaveCount(1 + pasted());
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => cover() + pasted()).toBe(0);
    await expect(page.getByTestId('cover-band')).toHaveCount(0);
    await expect(images).toHaveCount(1);
  } finally {
    await host.close();
  }
});

test('header art’s Unsplash key is entered in Settings, where the picker sends you, and checked as it is entered (0417)', async ({ page }) => {
  const { host } = await ownHost({ managePerson: true });
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
    await page.getByTestId('file:trip.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor.locator('h1.editor-title')).toHaveText('The trip');
    await editor.locator('h1.editor-title').hover();
    await page.getByTestId('offer:cover:art').click();

    // No key yet: Add cover opens the picker (0671), whose Unsplash tab asks for none itself, but sends you to where your keys are.
    await expect(page.getByTestId('cover-picker')).toBeVisible();
    await page.getByTestId('cover-tab-unsplash').click();
    await page.getByTestId('unsplash-enter-key').click();
    const panel = page.getByTestId('credential:features.cover/unsplash');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Header art');
    // Checked as it is entered, by Header art's declaration, before Unsplash is asked.
    await panel.getByTestId('credential-secret').fill('nope');
    await panel.getByTestId('credential-keep').click();
    await expect(panel).toContainText('That is not an Unsplash access key');
    // Back: the You tab, at Header art's row.
    await page.getByTestId('subpanel-back').click();
    await expect(page.getByTestId('open-component-cover')).toBeVisible();
  } finally {
    await host.close();
  }
});
