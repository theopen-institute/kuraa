// Coding (docs/decisions/0082-annotations.md, "Coding by #"), in the app: turned on for the workspace under
// Annotations; # typed over a passage, a new code named and made there and then; # at the caret, an existing
// code suggested and applied to that point; each a tag in the margin, its passage highlighted only while
// pointed at; the document never changed; # still typed as text where it is meant as text (Esc, a heading's
// space); a tag's menu removing your coding and retrieving every passage with its code.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { E2E, KEYS } from './env.js';
import { openComponents } from './settings.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });
type Coding = { motivation: string; body: { source: string }; target: { selector: { type: string; exact?: string; start?: number; end?: number }[] } };
const codings = (path: string): Coding[] => {
  const folder = join(E2E.dir, `${path}.annotations`);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items).filter((i: { motivation: string }) => i.motivation === 'classifying');
};
const quoteOf = (c: Coding) => c.target.selector.find((s) => s.type === 'TextQuoteSelector')?.exact;
const codebook = () => (existsSync(join(E2E.dir, '.kuraa/codebook.jsonld')) ? JSON.parse(readFileSync(join(E2E.dir, '.kuraa/codebook.jsonld'), 'utf8'))['@graph'] : []).filter((n: { type: string }) => n.type === 'Concept') as { id: string; prefLabel: string; color?: string }[];

async function settingsSave(page: Page, testid: string, on: boolean, url: string) {
  const box = page.getByTestId(testid);
  // Annotations is on by default (0780): switched, and saved, only where it is not as asked.
  if ((await box.isChecked()) === on) return;
  const saved = page.waitForResponse((r) => r.url().endsWith(url) && r.request().method() === 'PATCH');
  if (on) await box.check();
  else await box.uncheck();
  expect((await saved).status()).toBe(200);
}

test('coding by #: a passage and a point, tags in the margin, highlighted when pointed at, # still text where meant', async ({ page }) => {
  const path = `coding-${Date.now().toString(36)}.md`;
  const TEXT = '# Interview\n\nAfter the flood, I never trusted the council.\n\nNobody came for us.\n';
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: TEXT }) })).status).toBe(201);
  const other = `coding-other-${Date.now().toString(36)}.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: other, content: 'Another.\n' }) })).status).toBe(201);
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');

  // Annotations on, comments with it (on unless turned off), and coding, a component on the base of its own (0299).
  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-annotations', true, '/api/features/annotations');
  await expect(page.getByTestId('feature-comments')).toBeChecked();
  await settingsSave(page, 'feature-coding', true, '/api/features/coding');
  await page.getByTestId('settings-close').click();
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();

  // A passage selected, then #: the code box, a new code's name, Enter.
  await editor.locator('p', { hasText: 'council' }).selectText();
  await page.keyboard.type('#');
  const box = page.getByTestId('codebox');
  await expect(box).toBeVisible();
  await page.keyboard.type('Distrust of institutions');
  await expect(box.getByTestId('codebox-new')).toContainText('New code “Distrust of institutions”');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  const tags = page.getByTestId('feature-tag');
  await expect(tags).toHaveCount(1);
  await expect(tags.first()).toHaveText('Distrust of institutions');
  await expect.poll(() => codings(path).length).toBe(1);
  expect(quoteOf(codings(path)[0]!)).toBe('After the flood, I never trusted the council.');
  const distrust = codebook().find((c) => c.prefLabel === 'Distrust of institutions')!;
  expect(codings(path)[0]!.body.source).toBe(distrust.id);
  expect(distrust.color).toMatch(/^#[0-9a-f]{6}$/);

  // Highlighted only while pointed at: its tag, or the passage itself.
  await expect(editor.locator('.coding-coded-hover')).toHaveCount(0);
  await tags.first().hover();
  await expect(editor.locator('.coding-coded-hover')).toHaveText('After the flood, I never trusted the council.');
  await page.mouse.move(2, 2);
  await expect(editor.locator('.coding-coded-hover')).toHaveCount(0);
  await editor.locator('p', { hasText: 'council' }).hover({ position: { x: 30, y: 8 } });
  await expect(editor.locator('.coding-coded-hover')).toHaveCount(1);
  await expect(tags.first()).toHaveClass(/active/);
  await page.mouse.move(2, 2);

  // # at the caret: the code there is suggested; Tab completes its name, Enter applies it to that point.
  await editor.locator('p', { hasText: 'Nobody' }).click({ position: { x: 4, y: 8 } });
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type('#');
  await expect(box).toBeVisible();
  await page.keyboard.type('distr');
  await expect(box.getByTestId('codebox-code')).toHaveText(/Distrust of institutions/);
  await page.keyboard.press('Tab');
  await expect(box.getByTestId('codebox-input')).toHaveValue('Distrust of institutions');
  await page.keyboard.press('Enter');
  await expect(tags).toHaveCount(2);
  await expect.poll(() => codings(path).length).toBe(2);
  const point = codings(path).find((c) => quoteOf(c) === '')!;
  const place = point.target.selector.find((s) => s.type === 'TextPositionSelector')!;
  expect(place.start).toBe(place.end);
  expect(place.start).toBe(TEXT.indexOf('for us.') + 'for us.'.length);
  expect(codebook().filter((c) => c.prefLabel === 'Distrust of institutions')).toHaveLength(1);
  // Its pin, while its tag is pointed at.
  await tags.nth(1).hover();
  await expect(editor.locator('.coding-point')).toHaveCount(1);
  await page.mouse.move(2, 2);
  // Nothing of it in the document.
  await expect.poll(() => readFileSync(join(E2E.dir, path), 'utf8')).toBe(TEXT);

  // The point's tag: your coding removed.
  await tags.nth(1).click();
  await expect(page.getByTestId('code-menu')).toContainText('At a point in the text');
  await page.getByTestId('code-remove').click();
  await expect(tags).toHaveCount(1);
  await expect.poll(() => codings(path).length).toBe(1);

  // A tag's menu does not outlast its document (0136): another opened, it is gone. (Opened with no press of the
  // mouse, as a link or a key opens one: a press anywhere else closes the menu itself.)
  await tags.first().click();
  await expect(page.getByTestId('code-menu')).toBeVisible();
  await page.getByTestId(`file:${other}`).dispatchEvent('click');
  await expect(editor.locator('p', { hasText: 'Another.' })).toBeVisible();
  await expect(page.getByTestId('code-menu')).toHaveCount(0);
  await page.getByTestId(`file:${path}`).click();
  await expect(tags).toHaveCount(1);

  // The passage's tag: every passage with its code.
  await tags.first().click();
  await page.getByTestId('code-retrieve').click();
  const retrieve = page.getByTestId('feature-panel-coding-surface:coding.retrieve');
  await expect(retrieve.getByTestId('retrieve-row')).toHaveCount(1);
  await expect(retrieve.getByTestId('retrieve-row')).toContainText('I never trusted the council');

  // The document as a whole (0082, revision), from Code in the row above its title (0530), shown while the title is
  // pointed at: the code box; the code a chip under the title, above its text, not a tag in the margin; its coding's
  // target the document alone; Retrieve listing it, first.
  const top = editor.getByTestId('document-annotations');
  const add = editor.getByTestId('offer:annotations:document:coding');
  await expect(add).toHaveText('Code');
  await editor.locator('h1.editor-title').hover();
  await add.click();
  await expect(box).toBeVisible();
  await page.keyboard.type('Distrust of institutions');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  const chip = top.getByTestId('document-code');
  await expect(chip).toHaveText('Distrust of institutions');
  await expect(tags).toHaveCount(1);
  const [chipBox, title, heading] = await Promise.all([chip.boundingBox(), editor.locator('h1.editor-title').boundingBox(), editor.locator('h1', { hasText: 'Interview' }).boundingBox()]);
  expect(chipBox!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
  expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(heading!.y);
  await expect.poll(() => codings(path).length).toBe(2);
  expect(codings(path).map((c) => c.target).filter((t) => typeof t === 'string')).toEqual([`../${path}`]);
  // The same code again: not given twice.
  await editor.locator('h1.editor-title').hover();
  await add.click();
  await expect(box).toBeVisible();
  await page.keyboard.type('Distrust of institutions');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(chip).toHaveCount(1);
  expect(codings(path)).toHaveLength(2);
  await tags.first().click();
  await page.getByTestId('code-retrieve').click();
  await expect(retrieve.getByTestId('retrieve-count')).toHaveText('1 passage, 1 whole document');
  await expect(retrieve.getByTestId('retrieve-row').first()).toContainText('The document as a whole');
  // Its chip's menu: removed, and the top of the document empty again.
  await chip.click();
  await expect(page.getByTestId('code-menu')).toContainText('The document as a whole');
  await page.getByTestId('code-remove').click();
  await expect(chip).toHaveCount(0);
  await expect.poll(() => codings(path).length).toBe(1);

  // # meant as text: Esc types it, with what followed; at a new line's start, # and a space make a heading.
  await editor.locator('p', { hasText: 'Nobody' }).click({ position: { x: 4, y: 8 } });
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type('#');
  await page.keyboard.type('1');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(editor.locator('p', { hasText: 'Nobody' })).toHaveText('Nobody came for us.#1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('#');
  await page.keyboard.press(' ');
  await page.keyboard.type('Later');
  await expect(editor.locator('h1', { hasText: 'Later' })).toHaveCount(1);
  await expect(tags).toHaveCount(1);
  // A deeper heading's cue (0136): the second # closes the box, both typed as text, and no code named "# …" is made.
  await page.keyboard.press('Enter');
  await page.keyboard.type('#');
  await expect(box).toBeVisible();
  await page.keyboard.type('#');
  await expect(box).toHaveCount(0);
  await page.keyboard.type('# Much later');
  await page.keyboard.press('Enter');
  await expect(editor.locator('h3', { hasText: 'Much later' })).toHaveCount(1);
  await expect(tags).toHaveCount(1);
  expect(codebook().map((c) => c.prefLabel)).toEqual(['Distrust of institutions']);

  // Coding off, then annotations: nothing of them shown; the codebook kept.
  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-coding', false, '/api/features/coding');
  await settingsSave(page, 'feature-annotations', false, '/api/features/annotations');
  await page.getByTestId('settings-close').click();
  await expect(tags).toHaveCount(0);
  expect(existsSync(join(E2E.dir, '.kuraa/codebook.jsonld'))).toBe(true);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
  await api(`/api/files?path=${encodeURIComponent(other)}`, { method: 'DELETE' });
});

test('a #tag written in the text made a code when clicked: of the document as a whole, or of the paragraph above (0584)', async ({ page }) => {
  const run = Date.now().toString(36);
  const path = `tagged-${run}.md`;
  // Tags of names this run alone has: one already a code, written otherwise (Self-Care-…, #self_care_…).
  const TEXT = `# Visit\n\nShe smiled when I came.\n\n#longing_${run}\n\nShe spoke of her grandson.\n\n#self_care_${run} #Rahar Presence ${run}\n`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: TEXT }) })).status).toBe(201);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-annotations').isChecked())) await settingsSave(page, 'feature-annotations', true, '/api/features/annotations');
  if (!(await page.getByTestId('feature-coding').isChecked())) await settingsSave(page, 'feature-coding', true, '/api/features/coding');
  await page.getByTestId('settings-close').click();
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();
  expect((await api('/api/features/coding/codebook', { method: 'POST', body: JSON.stringify({ op: 'add', label: `Self-Care-${run}` }) })).status).toBe(200);
  const read = () => readFileSync(join(E2E.dir, path), 'utf8');

  // Recognised, and nothing changed: each tag marked where it is, nothing said over the text.
  const marks = editor.locator('.coding-hashtag');
  await expect(marks).toHaveText([`#longing_${run}`, `#self_care_${run}`, `#Rahar Presence ${run}`]);
  await expect(editor.getByTestId('document-annotations')).toBeHidden();
  expect(read()).toBe(TEXT);
  expect(codings(path)).toHaveLength(0);
  const before = codebook().length;

  // A tag clicked: the code box, its name given, the document as a whole chosen; Enter makes it a code of the document,
  // and the tag's line goes from the text.
  const box = page.getByTestId('codebox');
  await marks.first().click();
  await expect(box).toBeVisible();
  await expect(box.getByTestId('codebox-input')).toHaveValue(`longing ${run}`);
  await expect(box.getByTestId('codebox-place:document')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  const chips = editor.getByTestId('document-annotations').getByTestId('document-code');
  await expect(chips).toHaveText([`longing ${run}`]);
  await expect(marks).toHaveCount(2);
  await expect.poll(() => codings(path).length).toBe(1);
  expect(codings(path)[0]!.target as unknown).toBe(`../${path}`);
  await expect.poll(read).not.toContain('#longing');
  expect(codebook().length).toBe(before + 1);

  // The next: the code already there, written otherwise, offered first; the paragraph above chosen, shown, and coded;
  // the tag alone taken out of its line.
  await marks.first().click();
  await expect(box.getByTestId('codebox-input')).toHaveValue(`self care ${run}`);
  await expect(box.getByTestId('codebox-code').first()).toContainText(`Self-Care-${run}`);
  await box.getByTestId('codebox-place:passage').click();
  await expect(box.getByTestId('codebox-place:passage')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.locator('.annotations-now', { hasText: 'She spoke of her grandson.' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId('feature-tag')).toHaveText([`Self-Care-${run}`]);
  await expect(chips).toHaveCount(1);
  await expect(marks).toHaveText([`#Rahar Presence ${run}`]);
  await expect.poll(() => codings(path).length).toBe(2);
  expect(codings(path).filter((c) => typeof c.target === 'object').map(quoteOf)).toEqual(['She spoke of her grandson.']);
  expect(codebook().length).toBe(before + 1);
  await expect.poll(read).toContain(`\n#Rahar Presence ${run}\n`);

  // The last: the place last chosen offered again, changed with ⌥↑; Esc, and nothing is changed.
  await marks.first().click();
  await expect(box.getByTestId('codebox-place:passage')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(box.getByTestId('codebox-place:document')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(marks).toHaveCount(1);
  expect(codings(path)).toHaveLength(2);

  // Undo puts the last tag taken out back in its line; its code stays given.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(marks).toHaveText([`#self_care_${run}`, `#Rahar Presence ${run}`]);
  expect(codings(path)).toHaveLength(2);

  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-coding', false, '/api/features/coding');
  await settingsSave(page, 'feature-annotations', false, '/api/features/annotations');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

test('a link to a Khaani concept map made a code when its # is clicked: of the paragraph above a line of links, or of the paragraph it is in (0589)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-${run}`;
  const mapPath = `${folder}/dignity.md`;
  const path = `${folder}/visit.md`;
  const id = `map${run}`;
  const MAP = `---\ntitle: dignity ${run}\nkuraa-document-id: ${id}\nkhaani-type: concept-map\n---\n\n## Observations\n`;
  const TEXT = `She smiled when I came. [dignity ${run}](doc:${id}) Then she spoke.\n\nShe spoke of her grandson.\n\n[dignity ${run}](doc:${id})\n\nA [link elsewhere](https://example.org).\n`;
  for (const [p, content] of [[`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'], [mapPath, MAP], [path, TEXT]]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  for (const f of ['annotations', 'coding', 'khaani']) if (!(await page.getByTestId(`feature-${f}`).isChecked())) await settingsSave(page, `feature-${f}`, true, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();
  // A project's folder is its dashboard (0570), where its documents are opened: one of no kind under *To tidy* (0606).
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-tidy').locator('summary').click();
  await page.getByRole('button', { name: 'visit', exact: true }).click();
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();
  const editor = page.getByTestId('editor');
  const read = () => readFileSync(join(E2E.dir, path), 'utf8');

  // Recognised, and nothing changed: a # after each link to the concept map, none after another link.
  const marks = editor.getByTestId('link-code');
  await expect(marks).toHaveCount(2);
  expect(read()).toBe(TEXT);
  expect(codings(path)).toHaveLength(0);
  const before = codebook().length;

  // The line of one link: its #, the code box with the map's title; the paragraph above chosen, shown, coded; the line
  // taken out of the text, and the map told the code it explains.
  const box = page.getByTestId('codebox');
  await marks.last().click();
  await expect(box).toBeVisible();
  await expect(box.getByTestId('codebox-input')).toHaveValue(`dignity ${run}`);
  await box.getByTestId('codebox-place:passage').click();
  await expect(box.getByTestId('codebox-place:passage')).toHaveText('The paragraph above');
  await expect(editor.locator('.annotations-now', { hasText: 'She spoke of her grandson.' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(marks).toHaveCount(1);
  await expect.poll(() => codings(path).length).toBe(1);
  expect(codings(path).map(quoteOf)).toEqual(['She spoke of her grandson.']);
  await expect.poll(read).not.toContain(`\n[dignity ${run}](doc:${id})\n`);
  expect(codebook().length).toBe(before + 1);
  const code = codebook().find((c) => c.prefLabel === `dignity ${run}`)!;
  await expect.poll(() => readFileSync(join(E2E.dir, mapPath), 'utf8')).toContain(`code: ${code.id}`);

  // The link in a paragraph's text: the map's code offered first; the paragraph it is in, without it, coded; the link
  // taken out with the space before it.
  await marks.first().click();
  await expect(box.getByTestId('codebox-input')).toHaveValue(`dignity ${run}`);
  await expect(box.getByTestId('codebox-code').first()).toContainText(`dignity ${run}`);
  await expect(box.getByTestId('codebox-place:passage')).toHaveText('The paragraph');
  await expect(box.getByTestId('codebox-place:passage')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(marks).toHaveCount(0);
  await expect.poll(() => codings(path).length).toBe(2);
  expect(codings(path).map(quoteOf).sort()).toEqual(['She smiled when I came. Then she spoke.', 'She spoke of her grandson.']);
  await expect.poll(read).toContain('She smiled when I came. Then she spoke.\n');
  expect(read()).toContain('[link elsewhere](https://example.org)');
  expect(codebook().length).toBe(before + 1);

  // Undo puts the link back, its # with it; its code stays given.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(marks).toHaveCount(1);
  expect(codings(path)).toHaveLength(2);

  await openComponents(page, 'workspace');
  for (const f of ['khaani', 'coding', 'annotations']) await settingsSave(page, `feature-${f}`, false, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  for (const p of [path, mapPath, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('a code the codebook does not hold: said so, and named from its tag, every coding of it with it again (0798)', async ({ page }) => {
  const path = `coding-missing-${Date.now().toString(36)}.md`;
  const lost = `urn:uuid:${crypto.randomUUID()}`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content: '# Visits\n\nThe office was closed again.\n' }) })).status).toBe(201);
  // Someone's coding, moved here from a workspace whose codebook this device does not hold: its code is in none here.
  const someone = '3'.repeat(64);
  mkdirSync(join(E2E.dir, `${path}.annotations`), { recursive: true });
  writeFileSync(join(E2E.dir, `${path}.annotations/@${someone}.jsonld`), `${JSON.stringify({
    '@context': 'http://www.w3.org/ns/anno.jsonld', type: 'AnnotationPage', items: [{
      id: `urn:uuid:${crypto.randomUUID()}`, type: 'Annotation', motivation: 'classifying', created: '2026-12-15T10:00:00Z',
      creator: { id: `urn:kuraa:person:${someone}`, type: 'Person', name: 'Bo' },
      body: { type: 'SpecificResource', source: lost, purpose: 'classifying' },
      target: { source: `../${path}`, selector: { type: 'TextQuoteSelector', exact: 'closed again' } },
    }],
  }, null, 2)}\n`);
  const errors: string[] = [];
  // WebKit's notice that a ResizeObserver's callback was put off to the next frame is no error of the page's.
  page.on('pageerror', (e) => { if (!/ResizeObserver loop/.test(e.message)) errors.push(e.message); });
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-annotations', true, '/api/features/annotations');
  await settingsSave(page, 'feature-coding', true, '/api/features/coding');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');

  // Not taken for a code deleted: said to be in no codebook here, and offered a name.
  const tag = page.getByTestId('feature-tag');
  await expect(tag).toHaveText('A code not in this codebook');
  await tag.click();
  await expect(page.getByTestId('code-menu')).toContainText('Not in a codebook here');
  await page.getByTestId('code-name').click();
  const box = page.getByTestId('codebox');
  await expect(box).toBeVisible();
  await page.keyboard.type('Closed doors');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
  // The code made by the id the coding names: the tag says its name, the coding unchanged.
  await expect(tag).toHaveText('Closed doors');
  await expect.poll(() => codebook().find((c) => c.id === lost)?.prefLabel).toBe('Closed doors');
  expect(codings(path).map((c) => c.body.source)).toEqual([lost]);

  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-coding', false, '/api/features/coding');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
});

test('a code of your coding held by another workspace of yours is added to this codebook by itself, said; someone else’s is only offered (1124)', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-codes-'));
  const was = process.env.KURAA_PERSON;
  process.env.KURAA_PERSON = join(base, 'person.json');
  const app = join(base, 'app');
  mkdirSync(app, { recursive: true });
  const me = (await createPerson('Ada')).id;
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    hosts: { features: standardFeatures, manifests: standardManifests, timings: { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 } },
  });
  try {
    const call = async (path: string, body: unknown, method = 'POST') => {
      const r = await fetch(hub.url + path, { method, headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      expect(r.ok, `${path}: ${r.status}`).toBe(true);
      return (await r.json()) as { id: string };
    };
    const made = async (name: string) => {
      const w = await hub.hub.create(name);
      for (const f of ['annotations', 'coding']) await call(`/w/${w.id}/api/features/${f}`, { on: true, by: { name: 'Ada' } }, 'PATCH');
      return w;
    };
    const khaani = await made('Khaani');
    const discussion = (await call(`/w/${khaani.id}/api/features/coding/codebook`, { op: 'add', label: 'discussion' })).id;
    const gossip = (await call(`/w/${khaani.id}/api/features/coding/codebook`, { op: 'add', label: 'gossip' })).id;
    // Copied here by hand, not moved: the codings with it, their codes not.
    const notes = await made('Field notes');
    const coded = (person: string, code: string, exact: string) => writeFileSync(join(notes.path, `visit.md.annotations/@${person}.jsonld`), `${JSON.stringify({
      '@context': 'http://www.w3.org/ns/anno.jsonld', type: 'AnnotationPage', items: [{
        id: `urn:uuid:${crypto.randomUUID()}`, type: 'Annotation', motivation: 'classifying', created: '2026-12-31T10:00:00Z',
        creator: { id: `urn:kuraa:person:${person}`, type: 'Person', name: person === me ? 'Ada' : 'Bo' },
        body: { type: 'SpecificResource', source: code, purpose: 'classifying' },
        target: { source: '../visit.md', selector: { type: 'TextQuoteSelector', exact } },
      }],
    }, null, 2)}\n`);
    mkdirSync(join(notes.path, 'visit.md.annotations'));
    writeFileSync(join(notes.path, 'visit.md'), '# Visit\n\nTalking fast, smiling.\n\nShe orders a coffee.\n');
    coded(me, discussion, 'Talking');
    coded('3'.repeat(64), gossip, 'coffee');

    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada&w=${notes.id}`);
    await page.getByTestId('file:visit.md').click();
    const tags = page.getByTestId('feature-tag');
    await expect(tags).toHaveText(['discussion', 'gossip (from Khaani)']);
    await expect(page.getByTestId('notice')).toContainText('The code “discussion” was added to the codebook from Khaani.');
    // In the workspace's own codebook, so on its every device; the other left out of it.
    const book = () => readFileSync(join(notes.path, '.kuraa/codebook.jsonld'), 'utf8');
    expect(book()).toContain(discussion);
    expect(book()).toMatch(/broughtFrom":\s*"Khaani"/);
    expect(book()).not.toContain(gossip);
  } finally {
    await hub.close();
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
  }
});
