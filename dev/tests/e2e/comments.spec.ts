// Comments (docs/decisions/0082-annotations.md, step 2 and "Comments where the text is"), in the app:
// turned on for the workspace, a passage selected and commented on in a box beside it, the comment kept
// in the commenter's own file beside the document (a W3C AnnotationPage), never in the document; its
// thread opened from its bubble, replied to and edited there; the panel; a comment on the whole document;
// the workspace's newest; a thread resolved and reopened; comments turned off and on again on their own; taken away again.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocRenderer } from '../../../components/render-pandoc/src/index.js';
import { pandocWasm } from '../../../components/render-pandoc/src/where.js';
import { E2E } from './env.js';
import { openComponents } from './settings.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
/** Everyone's annotations beside a document, from their own files. */
const annotations = (path: string): { motivation: string; body: { value: string }; target: unknown }[] => {
  const folder = join(E2E.dir, `${path}.annotations`);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items);
};

async function annotationsOn(page: Page, on: boolean) {
  await openComponents(page, 'workspace');
  const box = page.getByTestId('feature-annotations');
  // On by default (0780): switched only where it is not as asked.
  if ((await box.isChecked()) !== on) {
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/features/annotations') && r.request().method() === 'PATCH');
    if (on) await box.check();
    else await box.uncheck();
    expect((await saved).status()).toBe(200);
  }
  await page.getByTestId('settings-close').click();
}

test('a comment being typed as its document is renamed elsewhere, its editor made anew, is there to go on with (1125)', async ({ page }) => {
  const id = Date.now().toString(36);
  const [path, to] = [`typing-${id}.md`, `typed-${id}.md`];
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# Interview\n\nAfter the flood, I never trusted the council.\n\nNobody came for us.\n' }) })).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await annotationsOn(page, true);
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'council' }).selectText();
  await page.getByTestId('comment-new').click();
  const text = page.getByTestId('comment-box-text');
  await expect(text).toBeFocused();
  await page.keyboard.type('Which flood was');
  expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: path, to }) })).status).toBe(200);
  await expect(page.getByTestId(`file:${to}`)).toBeVisible();
  await expect(text).toHaveValue('Which flood was');
  await expect(text).toBeFocused();
  await page.waitForTimeout(500);
  await expect(text).toBeFocused();
  await page.keyboard.type(' it?');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('comment-box')).toHaveCount(0);
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);
  await expect(editor.locator('.comments-commented')).toHaveText('After the flood, I never trusted the council.');
});

test('comments: on a passage and on the document, replied to, edited, kept beside the document, never in it', async ({ page }) => {
  const path = `comments-${Date.now().toString(36)}.md`;
  const TEXT = '# Interview\n\nAfter the flood, I never trusted the council.\n\nNobody came for us.\n';
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: TEXT }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');

  await annotationsOn(page, true);
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();

  const editor = page.getByTestId('editor');
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

  // A passage selected, then Comment, by the ＋ in the margin at its line (0791): a box just below it, the passage shown
  // meanwhile; Enter saves.
  await editor.locator('p', { hasText: 'council' }).selectText();
  await page.getByTestId('comment-new').click();
  const box = page.getByTestId('comment-box');
  await expect(box).toBeVisible();
  await expect(editor.locator('.annotations-now')).toHaveText('After the flood, I never trusted the council.');
  await page.keyboard.type('Which council: the old one or the new?');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(editor.locator('.comments-commented')).toHaveText('After the flood, I never trusted the council.');
  // Its mark: a speech bubble drawn as line art (0129), in the commenter's colour.
  await expect(page.getByTestId('feature-mark').locator('svg path')).toHaveCount(1);
  await expect(page.getByTestId('feature-mark')).toHaveText('');
  // Kept in the commenter's own file, as a W3C annotation; the document as it was.
  await expect.poll(() => annotations(path).map((a) => a.body.value)).toEqual(['Which council: the old one or the new?']);
  expect(annotations(path)[0]!.motivation).toBe('commenting');
  expect(readFileSync(join(E2E.dir, path), 'utf8')).toBe(TEXT);
  await expect(page.locator(`[data-testid^="file:${path}.annotations/"]`)).toHaveCount(0);

  // Its bubble: the thread, below the passage, to reply to at once; then the comment edited there.
  await page.getByTestId('feature-mark').click();
  const card = page.getByTestId('comment-thread');
  await expect(card.getByTestId('thread-comment')).toContainText('Which council: the old one or the new?');
  await page.keyboard.type('The new one, she said later.');
  await page.keyboard.press('Enter');
  await expect(card.getByTestId('thread-reply')).toContainText('The new one');
  await expect(card.getByTestId('thread-reply-text')).toHaveValue('');
  await card.getByTestId('thread-comment').getByTestId('thread-edit-button').click();
  await card.getByTestId('thread-edit').fill('Which council, exactly?');
  await card.getByTestId('thread-edit').press('Enter');
  await expect(card.getByTestId('thread-comment')).toContainText('Which council, exactly?');
  await expect(card.getByTestId('thread-comment')).toContainText('edited');
  await expect.poll(() => annotations(path).length).toBe(2);
  // Esc closes it.
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  // A comment begun (⌥⌘M) and clicked away from: kept open while something is typed in it; Esc drops it.
  // The keys act on the editor's selection, which it reads from the page's a moment after selectText (selectionchange):
  // a key pressed before then finds the caret where the thread left it, nothing selected. The ＋ in the margin says it
  // has it.
  await editor.locator('p', { hasText: 'Nobody' }).selectText();
  await expect(page.getByTestId('comment-new')).toBeVisible();
  await page.keyboard.press(`${mod}+Alt+m`);
  await expect(box).toBeVisible();
  await page.keyboard.type('Half a thought');
  await editor.locator('h1', { hasText: 'Interview' }).click();
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);

  // The panel (⌥⌘K): the thread, its passage quoted, its reply.
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${mod}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  const thread = panel.getByTestId('annotations-thread');
  await expect(thread).toHaveCount(1);
  await expect(thread.getByTestId('annotations-quote')).toHaveText('“After the flood, I never trusted the council.”');
  await expect(thread.getByTestId('annotations-reply')).toContainText('The new one');

  // On the document as a whole: begun from the panel, and given up by Cancel with nothing typed (0902): nothing of it
  // left, as by Esc.
  await panel.getByTestId('annotations-on-document').click();
  const top = editor.getByTestId('document-annotations');
  await expect(top.getByTestId('document-new')).toBeVisible();
  await top.getByTestId('document-new-text-cancel').click(); // stale-specs: document-new-text-cancel is composer()'s `${testid}-cancel` (commentbox.ts)
  await expect(editor.getByTestId('document-new')).toHaveCount(0);
  await expect(editor.getByTestId('document-thread')).toHaveCount(0);
  // Begun again, written in a thread under its title, above its text.
  await panel.getByTestId('annotations-on-document').click();
  await expect(top.getByTestId('document-new')).toBeVisible();
  await expect(top.getByTestId('document-new-text')).toBeFocused();
  await page.keyboard.type('A short interview: ask for more.');
  await page.keyboard.press('Enter');
  await expect(top.getByTestId('document-new')).toHaveCount(0);
  await expect(top.getByTestId('document-thread')).toContainText('A short interview: ask for more.');
  const [topBox, title, heading] = await Promise.all([top.boundingBox(), editor.locator('h1.editor-title').boundingBox(), editor.locator('h1', { hasText: 'Interview' }).boundingBox()]);
  expect(topBox!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
  expect(topBox!.y + topBox!.height).toBeLessThanOrEqual(heading!.y);
  // Another, from Comment in the row above the title (0530), beside Add icon: shown while the title is pointed at, not
  // in the ⋯ menu; nothing of it under the title.
  const add = editor.getByTestId('offer:annotations:document:comments');
  await expect(top.getByTestId('document-comment-add')).toBeHidden();
  await editor.locator('p', { hasText: 'council' }).hover();
  await expect(editor.locator('.editor-over-title-actions')).toHaveCSS('opacity', '0');
  await editor.locator('h1.editor-title').hover();
  await expect(editor.locator('.editor-over-title-actions')).toHaveCSS('opacity', '1');
  await expect(add).toHaveText('Comment');
  await expect(add).toHaveAttribute('title', 'Comment on the document');
  await add.click();
  await expect(top.getByTestId('document-new-text')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(top.getByTestId('document-new')).toHaveCount(0);
  await expect(panel.getByTestId('annotations-thread')).toHaveCount(2);
  await expect(panel.getByTestId('annotations-thread').first()).toContainText('On the document');
  await expect.poll(() => annotations(path).length).toBe(3);

  // The workspace's newest, from the link at the top of the document's comments; and back.
  await page.getByTestId('annotations-to-recent').click();
  const recent = page.getByTestId('feature-panel-comments-surface:comments.recent');
  await expect(recent.getByTestId('annotations-recent-row').first()).toBeVisible();
  await expect(recent).toContainText('A short interview');
  await recent.getByTestId('annotations-to-comments').click();
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Close Comments' }).click();
  await expect(panel).toHaveCount(0);

  // Comments off on their own (a component on the annotations base, 0299): nothing of them shown.
  await openComponents(page, 'workspace');
  let saved = page.waitForResponse((r) => r.url().endsWith('/api/features/comments') && r.request().method() === 'PATCH');
  await page.getByTestId('feature-comments').uncheck();
  expect((await saved).status()).toBe(200);
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  await expect(editor.locator('.comments-commented')).toHaveCount(0);
  await expect(top.getByTestId('document-thread')).toHaveCount(0);
  await expect(editor.getByTestId('offer:annotations:document:comments')).toHaveCount(0);
  // But not there unseen (0680): how many, said under the title, with the way to Comments' page in Settings.
  const unshown = editor.getByTestId('annotations-unshown:comments');
  await expect(unshown).toHaveText('2 comments not shown. Comments is off in this workspace. Comments settings…');
  await unshown.getByTestId('annotations-unshown-open:comments').click();
  await expect(page.getByTestId('component-page:comments')).toBeVisible();
  await page.getByTestId('settings-close').click();
  await editor.locator('p', { hasText: 'council' }).selectText();
  // Nothing to do with the selection (0791): no ＋ in the margin, nothing of comments' or coding's (off here too) in the
  // text's right-click menu, which has the text's own.
  await expect(page.getByTestId('comment-new')).toHaveCount(0);
  await editor.locator('p', { hasText: 'council' }).click({ button: 'right', position: { x: 12, y: 8 } });
  await expect(page.getByTestId('text-menu:copy')).toBeVisible();
  await expect(page.getByTestId('annotations-comment')).toHaveCount(0);
  await expect(page.getByTestId('annotations-code')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openComponents(page, 'workspace');
  saved = page.waitForResponse((r) => r.url().endsWith('/api/features/comments') && r.request().method() === 'PATCH');
  await page.getByTestId('feature-comments').check();
  expect((await saved).status()).toBe(200);
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);
  await expect(top.getByTestId('document-thread')).toHaveCount(1);
  await expect(unshown).toHaveCount(0);

  // Hidden for you (0680), from the ⋯ menu: none drawn, how many said under the title, with Show; the menu then offers
  // Show comments. Writing one shows them again.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-comments-hide').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  await expect(editor.locator('.comments-commented')).toHaveCount(0);
  await expect(top.getByTestId('document-thread')).toHaveCount(0);
  await expect(top.getByTestId('comments-hidden-note')).toHaveText('2 comments, hidden · Show');
  await top.getByTestId('comments-show').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);
  await expect(top.getByTestId('document-thread')).toHaveCount(1);
  await expect(top.getByTestId('comments-hidden-note')).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-comments-hide').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  await page.getByTestId('document-menu-button').click();
  await expect(page.getByTestId('menu-comments-show')).toBeVisible();
  await page.keyboard.press('Escape');
  // Comment from the text's right-click menu (0791), on the passage selected: the menu leaves it selected.
  await editor.locator('p', { hasText: 'Nobody' }).selectText();
  await editor.locator('p', { hasText: 'Nobody' }).click({ button: 'right', position: { x: 12, y: 8 } });
  await expect(page.getByTestId('text-menu:cut')).toBeVisible();
  await expect(page.getByTestId('text-menu:paste')).toBeVisible();
  await page.getByTestId('annotations-comment').click();
  await expect(page.getByTestId('comment-box')).toBeVisible();
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('comment-box')).toHaveCount(0);

  // The comments again (⌥⌘K), and one taken away: its reply stays, no longer found with it gone.
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${mod}+Alt+k`);
  await expect(panel).toBeVisible();
  await panel.getByTestId('annotations-thread').nth(1).getByTestId('annotations-comment-row').getByTestId('annotations-delete').click();
  await expect(panel.getByTestId('annotations-thread')).toHaveCount(1);
  await expect(panel.getByTestId('annotations-lost')).toContainText('No longer found (1)');
  await expect.poll(() => annotations(path).length).toBe(2);

  // Off for the workspace: nothing of it shown, what was made kept.
  await annotationsOn(page, false);
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  expect(annotations(path)).toHaveLength(2);
  expect(readFileSync(join(E2E.dir, path), 'utf8')).toBe(TEXT);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

// A reply begun in the panel does not take what is typed in the text afterwards (0136): the panel was drawn
// again, its box taking the focus, at whatever the document's annotations told of (a thread opened and closed
// at the text, a passage pointed at, anyone's comment), so someone back in the text typed into the reply.
test('comments: a reply box open in the panel leaves the focus where the person has gone', async ({ page }) => {
  const path = `comments-focus-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'After the flood, I never trusted the council.\n\nNobody came for us.\n' }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await annotationsOn(page, true);
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();
  const editor = page.getByTestId('editor');
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

  await editor.locator('p', { hasText: 'council' }).selectText();
  await page.getByTestId('comment-new').click();
  await page.keyboard.type('Which council?');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);

  // A reply begun in the panel: its box has the focus, as it is opened.
  await page.keyboard.press(`${mod}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  await panel.getByTestId('annotations-reply-button').click();
  const reply = panel.getByTestId('annotations-text-reply');
  await expect(reply).toBeFocused();
  await page.keyboard.type('Half a ');

  // Back in the text, by way of the comment's thread at its passage (opened, then Esc, which the panel is told
  // of): what is typed next is the text's, not the reply's.
  await page.getByTestId('feature-mark').click();
  await expect(page.getByTestId('comment-thread')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('comment-thread')).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.keyboard.type('Well. ');
  await expect(editor).toContainText('Well. ');
  await expect(reply).toHaveValue('Half a ');
  // The reply, gone back to, is as it was left, and keeps the focus while the panel is drawn again around it.
  await reply.click();
  await page.keyboard.type('thought');
  await expect(reply).toHaveValue('Half a thought');
  await expect(reply).toBeFocused();
  await panel.getByTestId('annotations-save').click();
  await expect(panel.getByTestId('annotations-reply')).toContainText('Half a thought');

  await annotationsOn(page, false);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

// A thread resolved: gone from the text, the margin and the panel's list, kept folded in the panel, from which it is
// read and reopened; so too one in the text, and one that someone else began (Ben, whose file is not touched).
test('comments: a thread resolved is folded away for everyone, and reopened', async ({ page }) => {
  const path = `comments-resolved-${Date.now().toString(36)}.md`;
  const BEN = 'b'.repeat(64);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'After the flood, I never trusted the council.\n\nNobody came for us.\n' }) })).status).toBe(201);
  const folder = join(E2E.dir, `${path}.annotations`);
  mkdirSync(folder, { recursive: true });
  const bens = `${JSON.stringify({ '@context': 'http://www.w3.org/ns/anno.jsonld', id: `@${BEN}.jsonld`, type: 'AnnotationPage', items: [
    { id: 'urn:uuid:bbbbbbbb-0000-4000-8000-000000000002', type: 'Annotation', motivation: 'commenting', created: '2026-11-01T10:00:00.000Z', modified: '2026-11-01T10:00:00.000Z', creator: { id: `urn:kuraa:person:${BEN}`, type: 'Person', name: 'Ben' }, body: { type: 'TextualBody', value: 'Which council?', format: 'text/markdown', purpose: 'commenting' }, target: { source: `../${path}`, selector: [{ type: 'TextQuoteSelector', exact: 'the council' }] } },
  ] }, null, 2)}\n`;
  writeFileSync(join(folder, `@${BEN}.jsonld`), bens);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await annotationsOn(page, true);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
  const said = () => annotations(path).filter((a) => a.motivation === 'moderating').map((a) => a.body.value);

  // Ben's, from the card its bubble opens: closed, and nothing of it left in the text or the margin.
  await page.getByTestId('feature-mark').click();
  await page.getByTestId('comment-thread').getByTestId('thread-resolve').click();
  await expect(page.getByTestId('comment-thread')).toHaveCount(0);
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  await expect(editor.locator('.comments-commented')).toHaveCount(0);
  await expect.poll(said).toEqual(['resolved']);
  expect(readFileSync(join(folder, `@${BEN}.jsonld`), 'utf8')).toBe(bens);

  // In the panel, folded; unfolded, read and reopened.
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${mod}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  const resolved = panel.getByTestId('annotations-resolved');
  await expect(resolved.locator('summary')).toHaveText('Resolved (1)');
  await expect(resolved.getByTestId('annotations-thread')).toBeHidden();
  await resolved.locator('summary').click();
  await expect(resolved.getByTestId('annotations-thread')).toContainText('Which council?');
  await resolved.getByTestId('annotations-resolve').click();
  await expect(resolved).toHaveCount(0);
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);
  // One word of yours on it, the last.
  await expect.poll(said).toEqual(['reopened']);

  // Resolved in the panel, then answered there: open again.
  await panel.getByTestId('annotations-resolve').click();
  await expect(page.getByTestId('feature-mark')).toHaveCount(0);
  await resolved.getByTestId('annotations-reply-button').click();
  await resolved.getByTestId('annotations-text-reply').fill('The old one.');
  await resolved.getByTestId('annotations-save').click();
  await expect(resolved).toHaveCount(0);
  await expect(page.getByTestId('feature-mark')).toHaveCount(1);

  // One in the text: its thread gone from it, and there again once reopened.
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${mod}+Alt+Shift+m`);
  await page.keyboard.type('Who is us?');
  await page.keyboard.press('Enter');
  await editor.getByTestId('inline-thread').getByTestId('inline-resolve').click();
  await expect(editor.getByTestId('inline-thread')).toHaveCount(0);
  await resolved.getByTestId('annotations-resolve').click();
  await expect(editor.getByTestId('inline-thread')).toContainText('Who is us?');

  await annotationsOn(page, false);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

// Who a comment is by is whose own file it is in (0136): the name written inside it is the writer's app's to fill,
// and is shown only where nobody by the file's ID is known (here, a workspace not synced: Ben).
test('comments: shown as by whose own file they are in, not by the name they give', async ({ page }) => {
  const path = `comments-who-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: 'After the flood, I never trusted the council.\n\nNobody came for us.\n' }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await annotationsOn(page, true);
  // You: this host's person, whose own files are @<your ID>.
  let me = '';
  await expect.poll(async () => {
    const r = (await (await api('/api/features')).json()) as { features: { id: string; me: string | null }[] };
    me = r.features.find((f) => f.id === 'annotations')?.me ?? '';
    return me;
  }).toMatch(/^[0-9a-f]{64}$/);
  const BEN = 'b'.repeat(64);
  const folder = join(E2E.dir, `${path}.annotations`);
  mkdirSync(folder, { recursive: true });
  /** A person's own file, of one comment on a passage, naming its writer as it likes. */
  const fileOf = (person: string, name: string, value: string, exact: string) => `${JSON.stringify({ '@context': 'http://www.w3.org/ns/anno.jsonld', id: `@${person}.jsonld`, type: 'AnnotationPage', items: [
    { id: `urn:uuid:${person.slice(0, 8)}-0000-4000-8000-000000000001`, type: 'Annotation', motivation: 'commenting', created: '2026-11-01T10:00:00.000Z', modified: '2026-11-01T10:00:00.000Z', creator: { id: `urn:kuraa:person:${person}`, type: 'Person', name }, body: { type: 'TextualBody', value, format: 'text/markdown', purpose: 'commenting' }, target: { source: `../${path}`, selector: [{ type: 'TextQuoteSelector', exact }] } },
  ] }, null, 2)}\n`;
  // In your own file, a comment that says it is Mallory's; in Ben's, one that says it is his.
  writeFileSync(join(folder, `@${me}.jsonld`), fileOf(me, 'Mallory', 'Which council?', 'the council'));
  writeFileSync(join(folder, `@${BEN}.jsonld`), fileOf(BEN, 'Ben', 'Nobody at all?', 'Nobody came'));
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();
  const editor = page.getByTestId('editor');
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

  // Its bubble names you, by your name here; Ben's, Ben (nobody by his ID is known: his name as he gave it).
  await expect(page.getByTestId('feature-mark')).toHaveCount(2);
  expect((await page.getByTestId('feature-mark').evaluateAll((ms) => ms.map((m) => m.getAttribute('title')))).sort()).toEqual(['Ada: Which council?', 'Ben: Nobody at all?']);

  // In the panel, and in the thread at the text: yours by you, never Mallory; Ben's as he gave it.
  await editor.locator('p', { hasText: 'council' }).click();
  await page.keyboard.press(`${mod}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  const rows = panel.getByTestId('annotations-comment-row');
  await expect(rows).toHaveCount(2);
  const yours = rows.filter({ hasText: 'Which council?' }).locator('.annotations-meta');
  await expect(yours).toHaveText(/^Ada · /);
  await expect(rows.filter({ hasText: 'Nobody at all?' }).locator('.annotations-meta')).toHaveText(/^Ben · /);
  await page.getByTestId('feature-mark').and(page.locator('[title^="Ada"]')).click();
  await expect(page.getByTestId('comment-thread').getByTestId('thread-comment')).toContainText('You ·');
  await expect(page.getByTestId('comment-thread')).not.toContainText('Mallory');
  await page.keyboard.press('Escape');

  // The workspace's newest, from the host: the same.
  await panel.getByTestId('annotations-to-recent').click();
  const recent = page.getByTestId('annotations-recent-row').filter({ hasText: path });
  await expect(recent).toHaveCount(2);
  await expect(recent.filter({ hasText: 'Which council?' })).toContainText(`${path} · Ada ·`);
  await expect(recent.filter({ hasText: 'Nobody at all?' })).toContainText(`${path} · Ben ·`);

  await annotationsOn(page, false);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

test('comments exported to Word (0216): the document as Word, each comment Word’s own on its words, saved', async ({ page }) => {
  test.skip(!pandocWasm(), 'pandoc has not been fetched (node dev/scripts/fetch-render-tools.mjs)');
  const path = `word-out-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# Tides\n\nThe sea came in at dawn.\n\nNobody watched.\n' }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await annotationsOn(page, true);
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'dawn' }).selectText();
  await page.getByTestId('comment-new').click();
  await page.keyboard.type('Which dawn?');
  await page.keyboard.press('Enter');
  await expect(editor.locator('.comments-commented')).toHaveText('The sea came in at dawn.');

  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  // Resolved: folded in the panel, and marked so in Word.
  await panel.getByTestId('annotations-resolve').click();
  await expect(panel.getByTestId('annotations-resolved')).toBeVisible();
  const saving = page.waitForEvent('download', { timeout: 60_000 });
  await panel.getByTestId('annotations-export-word').click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe(path.replace(/\.md$/, '.docx'));
  await expect(panel.getByTestId('annotations-export-status')).toContainText(`Saved ${path.replace(/\.md$/, '.docx')}. With 1 comment.`);

  // Read back as Word's import reads it (0199): the comment on its words, by Ada.
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-word-out-'));
  await download.saveAs(join(dir, 'in.docx'));
  const back = await pandocRenderer.convert!({ scratch: dir, workspace: dir, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} } as never, { input: join(dir, 'in.docx'), comments: true });
  expect(back.markdown).toContain('⟦c:0⟧The sea came in at dawn.⟦/c:0⟧');
  expect(back.comments).toEqual([expect.objectContaining({ author: 'Ada', body: 'Which dawn?', resolved: true })]);
  // The same from Export (1118), whose chosen there: yours are Ada's own; none, as before.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const dialog = page.getByTestId('preview-panel');
  await expect(dialog.getByTestId('export-comments')).toHaveValue('none');
  await dialog.getByTestId('export-comments').selectOption('mine');
  const again = page.waitForEvent('download', { timeout: 60_000 });
  await dialog.getByTestId('save-docx').click();
  await again;
  await expect(dialog.getByTestId('render-status')).toContainText('With 1 comment.');
  await dialog.getByTestId('preview-close').click();
  // The document itself as it was.
  expect(readFileSync(join(E2E.dir, path), 'utf8')).toBe('# Tides\n\nThe sea came in at dawn.\n\nNobody watched.\n');

  await annotationsOn(page, false);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});
