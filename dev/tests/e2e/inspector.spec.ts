// The inspector (docs/decisions/0210-the-inspector.md): a column of its own beside
// the document, opened from the ⋯ menu, open as other documents are opened and
// after a reload, until it is closed; its sections from the components: the
// workspace's own fields (a choice, a checkbox's default shown, not written) into
// the header; notes, a document of their own in the document's own files, edited
// there; a bookmark to another document by its id, opened from there; when the
// document was made; and the workspace's notes.
import { expect, test } from '@playwright/test';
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
const by = { name: 'Writer', email: 'w@example.org', color: '#336699' };
const detailsSettings = (settings: unknown) => api('/api/features/details', { method: 'PATCH', body: JSON.stringify({ settings, by }) });

test('a keyword dragged from the inspector onto documents in the tree and on the corkboard is given to them (1131)', async ({ page }) => {
  const folder = `keywords-${Date.now().toString(36)}`;
  const make = (name: string, header = '') => api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/${name}.md`, content: `---\ntitle: ${name}\n${header}---\n\nText.\n` }) });
  expect((await make('a', 'keywords: [storm, sea]\n')).status).toBe(201);
  expect((await make('b', 'keywords: [boats]\n')).status).toBe(201);
  expect((await make('c')).status).toBe(201);
  expect((await make('d')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  await page.getByTestId(`file:${folder}/a.md`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-inspector').click();
  const storm = page.getByTestId('details-keywords-tag').filter({ hasText: 'storm' });
  // After those it has; one that has none.
  await storm.dragTo(page.getByTestId(`file:${folder}/b.md`));
  await expect.poll(() => readIn(`${folder}/b.md`)).toMatch(/keywords:\s*(\[boats, storm\]|- boats\s+- storm)\n/);
  // On the corkboard in the pane beside, several cards chosen together: all of them, but for one that has it.
  await page.getByTestId(`folder:${folder}`).click({ modifiers: ['Alt'] });
  const card = (name: string) => page.getByTestId(`card:${folder}/${name}.md`);
  await card('b').click({ modifiers: ['Shift'] });
  await card('d').click({ modifiers: ['Shift'] });
  // The document's pane the one in use again, for its inspector.
  await page.getByTestId('editor').getByText('Text.').click();
  await storm.dragTo(card('d'));
  await expect.poll(() => readIn(`${folder}/c.md`)).toContain('storm');
  await expect.poll(() => readIn(`${folder}/d.md`)).toContain('storm');
  expect(readIn(`${folder}/b.md`).match(/storm/g)).toHaveLength(1);
});

test('the inspector beside the document: fields, notes, a bookmark, its history, the workspace’s notes; open until closed', async ({ page }) => {
  const folder = `inspector-${Date.now().toString(36)}`;
  const a = `${folder}/a.md`;
  const b = `${folder}/b.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: a, content: '---\ntitle: Arrival\n---\n\nThey come by sea.\n' }) })).status).toBe(201);
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: b, content: '---\ntitle: Boats\nicon: anchor\n---\n\nSmall ones.\n\n## The old quay\n\nStone.\n' }) })).status).toBe(201);
  // The workspace's own fields (Settings › Components › Document details): a choice, and a checkbox unchecked by default.
  expect((await detailsSettings({
    fields: [
      { key: 'pov', name: 'Point of view', type: 'select', options: ['Mara', 'Tomas'] },
      { key: 'drafted', name: 'Drafted', type: 'checkbox', default: false },
    ],
  })).ok).toBe(true);

  try {
    await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
    await page.getByTestId(`file:${a}`).click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-inspector').click();
    const inspector = page.getByTestId('inspector');
    await expect(inspector).toBeVisible();
    // Each component's sections, in order; the history and the workspace's notes start shut.
    await expect(inspector.locator('.inspector-heading')).toHaveText(['Synopsis', 'Details', 'Fields', 'Notes', 'Words', 'Bookmarks', 'Local graph', 'History', 'Project notes', 'Project bookmarks']);
    await expect(page.getByTestId('words-section-count')).toHaveText('4');

    // Fields: a choice set, into the header; the checkbox's default shown faint, then checked.
    await page.getByTestId('details-field-input-pov').locator('select').selectOption('Mara');
    await expect(page.getByTestId('details-field-input-drafted')).toHaveClass(/field-input-imputed/);
    await page.getByTestId('details-field-input-drafted').locator('input').check();
    await expect.poll(() => readIn(a), { timeout: 10_000 }).toMatch(/pov: Mara\n[\s\S]*drafted: true\n/);

    // Notes: made at a click, a document of their own in the document's own files, typed in there.
    await page.getByTestId('inspector-notes-new').click();
    const notes = page.getByTestId('inspector-notes').getByTestId('editor');
    await expect(notes).toBeVisible();
    await notes.click();
    await page.keyboard.type('Check the tide tables.');
    await expect.poll(() => readIn(`${a}.files/notes.md`), { timeout: 15_000 }).toContain('Check the tide tables.');
    expect(readIn(a)).not.toContain('tide');

    // A bookmark to another document, found by its path (other specs have a Boats too): kept in the header by the document's id (given it now), opened from there.
    await page.getByTestId('bookmarks-add').fill(b);
    await page.getByTestId(`bookmarks-option:${b}`).click();
    await expect(page.getByTestId('bookmarks').getByTestId('bookmark')).toHaveText(['Boats×']);
    await expect.poll(() => readIn(a), { timeout: 10_000 }).toMatch(/kuraa-bookmarks:\n {2}- doc:[a-z0-9]{8}\n/);
    // Taken away, and made again by dragging the document onto the bookmarks from the file tree.
    await page.getByTestId('bookmarks').getByTestId('bookmark').hover();
    await page.getByTestId('bookmarks').getByTestId('bookmark').locator('.links-bookmarks-remove').click();
    await expect(page.getByTestId('bookmarks').getByTestId('bookmark')).toHaveCount(0);
    await page.getByTestId(`file:${b}`).dragTo(page.getByTestId('bookmarks'));
    await expect(page.getByTestId('bookmarks').getByTestId('bookmark')).toHaveText(['Boats×']);
    // A heading in it, after a # (1118): kept by its id and the heading's, and opened there.
    // Named by its path, as other specs' documents may have its title.
    await page.getByTestId('bookmarks-add').fill(`${b}#quay`);
    await page.getByTestId(`bookmarks-option:${b}#the-old-quay`).click();
    await expect(page.getByTestId('bookmarks').getByTestId('bookmark')).toHaveText(['Boats×', 'Boats › The old quay×']);
    await expect.poll(() => readIn(a), { timeout: 10_000 }).toMatch(/kuraa-bookmarks:\n {2}- doc:[a-z0-9]{8}\n {2}- doc:[a-z0-9]{8}#the-old-quay\n/);
    await page.getByTestId('bookmarks').getByTestId('bookmark').nth(1).locator('.links-bookmarks-open').click();
    await expect(page.getByTestId('editor').first()).toContainText('Small ones.');
    // Open as another document is: its own details now.
    await expect(inspector).toBeVisible();
    await expect(page.getByTestId('details-field-input-pov').locator('select')).toHaveValue('');
    await expect(page.getByTestId('inspector-notes-new')).toBeVisible();

    // After a reload, still open; the first document's notes as they were; when it was made.
    await page.reload();
    await page.getByTestId(`file:${a}`).click();
    await expect(inspector).toBeVisible();
    await expect(page.getByTestId('inspector-notes')).toContainText('Check the tide tables.');
    await page.getByTestId('inspector-heading-inspector:history').click();
    await expect(page.getByTestId('inspector-made')).toContainText('by');

    // Several chosen, one of them dragged onto the workspace's bookmarks (1118): each of them there.
    const several = ['Dunes', 'Eddies'].map((t) => `${t} ${folder}`);
    for (const t of several) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `${folder}/${t[0]}.md`, content: `---\ntitle: ${t}\n---\n\nWords.\n` }) })).status).toBe(201);
    await page.getByTestId('inspector-heading-links:project-bookmarks').click();
    await expect(page.getByTestId('project-bookmarks-add')).toBeVisible();
    await page.getByTestId(`file:${folder}/D.md`).click();
    await page.getByTestId(`file:${folder}/E.md`).click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await expect(page.getByTestId('one-text-title')).toHaveText('2 chosen');
    await page.getByTestId(`file:${folder}/E.md`).dragTo(page.getByTestId('project-bookmarks'));
    await expect(page.getByTestId('project-bookmarks').getByTestId('bookmark').filter({ hasText: folder })).toHaveText(several.map((t) => `${t}×`));
    await page.getByTestId(`file:${a}`).click();
    await expect(page.getByTestId('bookmarks')).toBeVisible();

    // The workspace's notes, at its top.
    await page.getByTestId('inspector-heading-inspector:project-notes').click();
    // Made at a click where there are none yet (another spec may have written some): once the section has asked.
    const fresh = page.getByTestId('inspector-project-notes-new');
    const projectNotes = page.getByTestId('inspector-project-notes').getByTestId('editor');
    await expect(fresh.or(projectNotes)).toBeVisible();
    if (await fresh.isVisible()) await fresh.click();
    await projectNotes.click();
    await page.keyboard.type(`Style: British spelling ${folder}.`);
    await expect.poll(() => readIn('.kuraa-notes.md'), { timeout: 15_000 }).toContain(`Style: British spelling ${folder}.`);

    // Closed, it stays closed.
    await page.getByTestId('feature-panel-inspector-surface:inspector').getByRole('button', { name: /Close/ }).click();
    await expect(inspector).toHaveCount(0);
    await page.reload();
    await page.getByTestId(`file:${a}`).click();
    await expect(page.getByTestId('editor').first()).toContainText('They come by sea.');
    await expect(inspector).toHaveCount(0);
  } finally {
    await detailsSettings({});
  }
});

test('the label called POV and coloured in Settings: said so in the inspector, the file tree and Search, the header’s key as it is', async ({ page }) => {
  const folder = `names-${Date.now().toString(36)}`;
  const a = `${folder}/a.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: a, content: '---\ntitle: Arrival\nlabel: Mara\n---\n\nThey come by sea.\n' }) })).status).toBe(201);
  try {
    await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
    await page.getByTestId(`file:${a}`).click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-inspector').click();
    const field = page.locator('.details-section-field', { has: page.getByTestId('details-label') });
    await expect(field).toContainText('Label');

    // Its settings, by the Fields section's way there.
    await page.getByTestId('details-fields-settings').click();
    await page.getByTestId('details-name-label').fill('POV');
    await page.getByTestId('details-name-label').press('Enter');
    await expect(page.getByTestId('details-labels-setting')).toContainText('POV colours');
    await page.getByTestId('details-labels-setting').getByLabel('Colour of Mara').selectOption('#8e44ad');
    await page.keyboard.press('Escape');
    await expect(field).toContainText('POV');
    const mark = page.getByTestId(`mark:label:${a}`);
    await expect(mark.locator('.files-tree-mark-dot')).toHaveCSS('background-color', 'rgb(142, 68, 173)');
    await expect(page.getByTestId(`file:${a}`)).toHaveAttribute('title', /POV: Mara/);
    const named = async () => ((await (await api('/api/features/search/properties')).json()) as { fields: { key: string; name?: string }[] }).fields.find((f) => f.key === 'label')?.name;
    await expect.poll(named).toBe('POV');
    expect(readIn(a)).toContain('label: Mara\n');

    // An empty name is its own again.
    await page.getByTestId('details-fields-settings').click();
    await page.getByTestId('details-name-label').fill('');
    await page.getByTestId('details-name-label').press('Enter');
    await expect(page.getByTestId('details-labels-setting')).toContainText('Label colours');
    await page.keyboard.press('Escape');
    await expect(field).toContainText('Label');
  } finally {
    await detailsSettings({});
  }
});
