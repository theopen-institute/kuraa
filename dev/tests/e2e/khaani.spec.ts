// Kuraa Khaani's dashboard (0570), in the app: a new observation from its Quick start, its title typed and Enter, opened
// with the cursor in its text, as a new document is (0303), to be written at once.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E } from './env.js';
import { openComponents } from './settings.js';

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${E2E.url}${path}`, { ...init, headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' } });

async function settingsSave(page: Page, testid: string, on: boolean, url: string) {
  const saved = page.waitForResponse((r) => r.url().endsWith(url) && r.request().method() === 'PATCH');
  const box = page.getByTestId(testid);
  if (on) await box.check();
  else await box.uncheck();
  expect((await saved).status()).toBe(200);
}

// Each test turns Khaani and what it needs on, and off again at its end; one that fails before then must not leave them on
// for the specs after it (the sidebar's menu, the file list), so they are turned off here too.
test.afterEach(async () => {
  for (const f of ['khaani', 'coding', 'annotations']) {
    await api(`/api/features/${f}`, { method: 'PATCH', body: JSON.stringify({ on: false, by: { name: 'Ada', email: 'ada@example.org' } }) });
  }
});

test('a new observation from the Quick start opens with the cursor in its text (0570)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-${run}`;
  // A document in it too, as a folder with only its project file in it is not listed.
  for (const [p, content] of [[`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'], [`${folder}/aims.md`, '# Aims\n\nWhat the market does.\n']]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();

  // Its words pressed: how many were written each day, to today, a day pointed at said (1149).
  const words = page.getByTestId('khaani-words-over-time');
  await expect(words).toHaveText('5');
  await words.click();
  const line = page.getByTestId('khaani-words-line');
  await expect(line).toContainText('– Today: 5 words');
  await page.getByTestId('khaani-words').getByRole('listitem').last().hover();
  await expect(line).toHaveText('Today: 5 words');
  await expect(page.getByTestId('khaani-words-back')).toBeDisabled();
  await words.click();
  await expect(page.getByTestId('khaani-words')).toHaveCount(0);

  const quick = page.getByTestId('khaani-quick-observation');
  await quick.fill(`At the market ${run}`);
  await quick.press('Enter');
  const editor = page.getByTestId('editor');
  await expect(editor.locator('.editor-title')).toHaveText(`At the market ${run}`);
  // The caret in the text below the title, not left in the Quick start or put in the title: what is typed is its text.
  await expect(editor).toBeFocused();
  await page.keyboard.type('Stalls of fish.');
  await expect(editor).toContainText('Stalls of fish.');
  await expect(editor.locator('.editor-title')).toHaveText(`At the market ${run}`);

  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-khaani', false, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  const made = readdirSync(join(E2E.dir, folder), { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.md'));
  for (const p of [...made.map((m) => `${folder}/${m}`), `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('an observation with no date shows none, and takes one from another field, alone or with the rest (0602)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-dates-${run}`;
  const gate = `${folder}/Observations/gate.md`;
  const tea = `${folder}/Observations/tea.md`;
  for (const [p, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [gate, '---\ntitle: At the gate\nkhaani-type: observation\ncreated-time: 2025-12-13\nlast-edited-time: 2026-01-02\n---\n\nThe stalls go up.\n'],
    [tea, '---\ntitle: Tea at the stall\nkhaani-type: observation\ncreated-time: 2025-12-14\n---\n\nSweet.\n'],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const text = async (p: string) => (await api(`/api/files?path=${encodeURIComponent(p)}`)).text();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();

  // A next step on the Field page (0606), from the field most have, a creation's before an edit's.
  await page.getByTestId('khaani-show-line:field').click();
  await expect(page.getByTestId('khaani-step:dates:created-time')).toBeVisible();
  await page.getByTestId('khaani-show-kind:observation').click();
  await expect(page.getByTestId('khaani-dates')).toContainText('2 observations have no date.');
  await expect(page.getByTestId('khaani-dates-field')).toHaveValue('created-time');

  // One opened: its date empty (not today's, faint), offered from its fields.
  await page.getByTestId('khaani-kind-table').getByRole('button', { name: 'At the gate' }).click();
  const date = page.getByTestId('shape-field-khaani-date');
  await expect(date.locator('input[type="date"]')).toHaveValue('');
  await expect(date.locator('.field-input-date-placeholder')).toHaveText('—');
  await page.getByTestId('shape-take-date-khaani-date').click();
  await page.getByTestId('shape-date-from-created-time').click();
  await expect(date.locator('input[type="date"]')).toHaveValue('2025-12-13');
  await expect.poll(() => text(gate), { timeout: 10_000 }).toContain('khaani-date: 2025-12-13');
  // From its kind, under its title, to the page of shapes (1009).
  await page.getByTestId('shape-kind').click();
  await page.getByTestId('shape-show-page').click();
  await expect(page.getByTestId('shapes-page')).toBeVisible();

  // The rest, from the Observations page, in one.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:field').click();
  await page.getByTestId('khaani-show-kind:observation').click();
  await expect(page.getByTestId('khaani-dates')).toContainText('1 observation has no date.');
  await page.getByTestId('khaani-dates-go').click();
  await expect.poll(() => text(tea), { timeout: 10_000 }).toContain('khaani-date: 2025-12-14');
  await expect(page.getByTestId('khaani-dates')).toHaveCount(0);
  expect(await text(gate)).toContain('khaani-date: 2025-12-13');

  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-khaani', false, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  for (const p of [gate, tea, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('＋ on a day of the calendar makes an observation dated that day, its title asked (1108); a month or a week, no list', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-day-${run}`;
  for (const [p, content] of [[`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'], [`${folder}/aims.md`, '# Aims\n']]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:field').click();

  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-15`;
  await page.locator(`[data-day="${day}"]`).hover();
  await page.getByTestId(`khaani-calendar-add:${day}`).click();
  await page.getByTestId('ask').locator('input').fill(`At the ferry ${run}`);
  await page.getByTestId('ask').locator('input').press('Enter');
  await expect(page.getByTestId('editor').locator('.editor-title')).toHaveText(`At the ferry ${run}`);
  const made = () => readdirSync(join(E2E.dir, folder), { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.md') && !p.endsWith('aims.md'));
  await expect.poll(() => made().map((p) => readFileSync(join(E2E.dir, folder, p), 'utf8')).join('')).toMatch(new RegExp(`khaani-date: ['"]?${day}`));

  // A field memo written from it, on the same day, under it (1134).
  const memo = `${folder}/told.md`;
  expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: memo, content: `---\ntitle: Told again\nkhaani-type: field-memo\nfrom: ${folder}/${made()[0]}\n---\n\nThe ferry, told.\n` }) })).status).toBe(201);
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:field').click();
  await expect(page.locator(`[data-day="${day}"]`).getByTestId(`khaani-calendar-memo:${memo}`)).toHaveText('Told again');

  await openComponents(page, 'workspace');
  await settingsSave(page, 'feature-khaani', false, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  for (const p of [...made().map((m) => `${folder}/${m}`), `${folder}/aims.md`, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('a document starred is first in each of its lists, for everyone, and is not changed by it (1033)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-stars-${run}`;
  const gate = `${folder}/Observations/gate.md`;
  const tea = `${folder}/Observations/tea.md`;
  for (const [p, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [gate, '---\ntitle: At the gate\nkhaani-type: observation\nkhaani-date: 2025-12-13\n---\n\nThe stalls go up.\n'],
    [tea, '---\ntitle: Tea at the stall\nkhaani-type: observation\nkhaani-date: 2025-12-14\n---\n\nSweet.\n'],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }
  const text = async (p: string) => (await api(`/api/files?path=${encodeURIComponent(p)}`)).text();
  const before = await text(gate);
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('khaani-journal-favorites')).toHaveCount(0);

  await page.getByTestId('khaani-show-line:field').click();
  await page.getByTestId('khaani-show-kind:observation').click();
  const titles = page.getByTestId('khaani-kind-table').locator('.khaani-card-title');
  await page.getByTestId('khaani-order').selectOption('title');
  await expect(titles).toHaveText(['At the gate', 'Tea at the stall']);
  const star = page.getByTestId(`khaani-favorite:${tea}`);
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect(titles).toHaveText(['Tea at the stall', 'At the gate']);
  await star.click();
  await expect(titles).toHaveText(['At the gate', 'Tea at the stall']);
  await page.getByTestId(`khaani-favorite:${gate}`).click();
  await expect.poll(() => text(`${folder}/.kuraa-khaani-favorites`), { timeout: 10_000 }).toBe('Observations/gate.md\n');

  // On the dashboard, above the days, opened anew; and the document as it was.
  await page.reload();
  // Known for a project, so opened as its dashboard: before, a folder like any other (WebKit on CI, 0.39.6).
  await expect(page.getByTestId(`mark:khaani:${folder}`)).toBeVisible();
  await page.getByTestId(`folder:${folder}`).click();
  await expect(page.getByTestId('khaani-journal-favorites').locator('.khaani-item-title')).toHaveText(['At the gate']);
  await expect(page.getByTestId('khaani-journal').locator('.khaani-item-title')).toHaveText(['At the gate', 'Tea at the stall']);
  if (process.env.KURAA_SHOT) await page.screenshot({ path: process.env.KURAA_SHOT });
  // Open: its star under its title (1111), taken off there and given again.
  await page.getByTestId('khaani-journal-favorites').locator('.khaani-item-title').click();
  const under = page.getByTestId('khaani-under-title').getByTestId(`khaani-favorite:${gate}`);
  await expect(under).toHaveAttribute('aria-pressed', 'true');
  await under.click();
  await expect(under).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => text(`${folder}/.kuraa-khaani-favorites`)).toContain('No such file');
  await under.click();
  await expect.poll(() => text(`${folder}/.kuraa-khaani-favorites`)).toBe('Observations/gate.md\n');
  expect(await text(gate)).toBe(before);

  for (const p of [gate, tea, `${folder}/.kuraa-khaani-favorites`, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('a project’s codes managed: one renamed with its concept map, one merged as a synonym with its map folded in, one split and a passage sorted (0609)', async ({ page }) => {
  // Three components turned on and off, a passage coded, three pages and four changes made: longer than one minute on a busy machine.
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const folder = `khaani-codes-${run}`;
  const maps = `${folder}/Concept maps`;
  const obs = `${folder}/Observations`;
  const read = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : null);
  const concepts = () => JSON.parse(read('.kuraa/codebook.jsonld') ?? '{"@graph":[]}')['@graph'].filter((n: { type: string }) => n.type === 'Concept') as { id: string; prefLabel: string; broader?: string; isReplacedBy?: string }[];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  for (const f of ['annotations', 'coding', 'khaani']) if (!(await page.getByTestId(`feature-${f}`).isChecked())) await settingsSave(page, `feature-${f}`, true, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();

  // The project's code, and three under it, each explained by a concept map.
  const add = async (label: string, broader?: string) => ((await (await api('/api/features/coding/codebook', { method: 'POST', body: JSON.stringify({ op: 'add', label, ...(broader ? { broader } : {}) }) })).json()) as { id: string }).id;
  const root = await add(`Codes ${run}`);
  const [care, respect, dignity] = [await add(`Care ${run}`, root), await add(`Respect ${run}`, root), await add(`Dignity ${run}`, root)];
  const map = (title: string, id: string, code: string, body: string) => `---\ntitle: ${title}\nkuraa-document-id: ${id}\nkhaani-type: concept-map\ncode: ${code}\n---\n\n${body}`;
  const visit = `${obs}/visit.md`;
  const talk = `${obs}/talk.md`;
  const later = `${obs}/later.md`;
  for (const [p, content] of [
    [`${folder}/.kuraa-khaani.yml`, `# Kuraa Khaani project\ncode: ${root}\n`],
    [`${maps}/care-${run}.md`, map(`Care ${run}`, `care${run}`, care, '## Observations\n\n## Arguments\n\n## Next steps\n')],
    [`${maps}/respect-${run}.md`, map(`Respect ${run}`, `resp${run}`, respect, `## Observations\n\n- [visit](doc:visit${run})\n\n## Arguments\n\n- Respect is earned\n`)],
    [`${maps}/dignity-${run}.md`, map(`Dignity ${run}`, `dig${run}`, dignity, '## Observations\n\n## Arguments\n\n- Dignity is owed\n\n## Next steps\n')],
    [visit, `---\nkuraa-document-id: visit${run}\nkhaani-type: observation\n---\n\nHer son visits. [respect](doc:resp${run})\n`],
    [talk, '---\nkhaani-type: observation\n---\n\nShe spoke of her daughter.\n'],
    [later, '---\nkhaani-type: observation\n---\n\nHer sister helps.\n'],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: p, content }) })).status).toBe(201);
  }

  // A passage of one observation coded Care in its editor: yours, in your own file beside it, which names you.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByRole('button', { name: 'talk', exact: true }).click();
  await expect(page.locator('.editor-scroll[data-features~="annotations"]')).toBeVisible();
  await page.getByTestId('editor').locator('p', { hasText: 'daughter' }).selectText();
  await page.keyboard.type('#');
  await page.keyboard.type(`Care ${run}`);
  await page.keyboard.press('Enter');
  const own = () => (existsSync(join(E2E.dir, `${talk}.annotations`)) ? readdirSync(join(E2E.dir, `${talk}.annotations`)).find((n) => /^@[0-9a-f]{64}\.jsonld$/.test(n)) : undefined);
  await expect.poll(own).toBeTruthy();
  // Another, of an observation never opened here, written to your file beside it: one a split may move.
  const page2 = JSON.parse(read(`${talk}.annotations/${own()}`)!) as { items: { target: { source: string; selector: unknown[] } }[] };
  const item = { ...page2.items[0]!, id: 'urn:uuid:00000000-0000-4000-8000-0000000000aa', target: { source: 'later.md', selector: [{ type: 'TextQuoteSelector', exact: 'Her sister helps.' }] } };
  mkdirSync(join(E2E.dir, `${later}.annotations`), { recursive: true });
  writeFileSync(join(E2E.dir, `${later}.annotations/${own()}`), `${JSON.stringify({ ...page2, items: [item] }, null, 2)}\n`);

  // The project's codes' page, from the Concepts page: each code beside its concept map.
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:concepts').click();
  await page.getByTestId('khaani-manage-codes').click();
  const row = (label: string) => page.getByTestId(`khaani-code-row:${label}`);
  for (const l of ['Care', 'Respect', 'Dignity']) await expect(row(`${l} ${run}`).getByTestId('khaani-code-map')).toHaveText(`${l} ${run}`);

  // Renamed in its row: the code, and its map with it (its title, its filename, which followed the title).
  await row(`Care ${run}`).locator('.khaani-code-label').dblclick();
  await page.getByTestId('khaani-code-rename').fill(`Caring ${run}`);
  await page.getByTestId('khaani-code-rename').press('Enter');
  await expect.poll(() => concepts().find((c) => c.id === care)?.prefLabel).toBe(`Caring ${run}`);
  await expect.poll(() => read(`${maps}/caring-${run}.md`)).toContain(`title: Caring ${run}`);
  expect(read(`${maps}/care-${run}.md`)).toBeNull();
  await expect(row(`Caring ${run}`).getByTestId('khaani-code-map')).toHaveText(`Caring ${run}`);

  // Respect merged into Dignity: its synonym, its map folded into Dignity's (its location and argument added there), the
  // link to it pointed at Dignity's, and it deleted.
  await row(`Respect ${run}`).getByTestId('khaani-code-actions').click();
  await page.getByTestId('khaani-code-merge').click();
  await page.getByRole('menuitem', { name: `Dignity ${run}` }).click();
  await expect(page.getByTestId('khaani-merge-map')).toContainText('folded into');
  await page.getByTestId('khaani-merge-ok').click();
  await expect.poll(() => concepts().find((c) => c.id === respect)?.isReplacedBy).toBe(dignity);
  await expect.poll(() => read(`${maps}/respect-${run}.md`)).toBeNull();
  const folded = read(`${maps}/dignity-${run}.md`)!;
  expect(folded).toContain(`- Dignity is owed\n- Respect is earned`);
  expect(folded).toContain(`### Respect ${run}\n\n- [visit](doc:visit${run})`);
  await expect.poll(() => read(visit)).toContain(`[respect](doc:dig${run})`);
  await expect(row(`Respect ${run}`)).toHaveCount(0);
  await expect(row(`Dignity ${run}`)).toContainText(`= Respect ${run}`);

  // Caring split into two codes under it; its passages listed, one of yours sent to Kin, which is coded so now.
  await row(`Caring ${run}`).getByTestId('khaani-code-actions').click();
  await page.getByRole('menuitem', { name: 'Split…' }).click();
  const split = page.getByTestId('khaani-code-split');
  await split.locator('input.khaani-new').nth(0).fill(`Kin ${run}`);
  await split.locator('input.khaani-new').nth(1).fill(`Paid ${run}`);
  await split.getByRole('button', { name: 'Make them, then sort its passages' }).click();
  await expect.poll(() => concepts().filter((c) => c.broader === care).map((c) => c.prefLabel).sort()).toEqual([`Kin ${run}`, `Paid ${run}`]);
  const kin = concepts().find((c) => c.prefLabel === `Kin ${run}`)!.id;
  const passage = page.getByTestId('khaani-sort-passage').filter({ hasText: 'Her sister helps.' });
  await passage.getByTestId(`khaani-sort-to:Kin ${run}`).click();
  await expect(passage).toContainText(`→ Kin ${run}`);
  await expect.poll(() => JSON.parse(read(`${later}.annotations/${own()}`)!).items[0].body.source).toBe(kin);
  await expect(row(`Kin ${run}`)).toBeVisible();
  // The rename held: never followed back and forth between the code and its map, by this view or another.
  expect(concepts().find((c) => c.id === care)?.prefLabel).toBe(`Caring ${run}`);
  expect(read(`${maps}/caring-${run}.md`)).toContain(`title: Caring ${run}`);
  await expect(row(`Caring ${run}`)).toBeVisible();

  await openComponents(page, 'workspace');
  for (const f of ['khaani', 'coding', 'annotations']) await settingsSave(page, `feature-${f}`, false, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
});

test('a project’s codes arranged: dragged under another and undone, moved by the keyboard, grouped, merged only once asked and separated again (0843)', async ({ page }) => {
  test.setTimeout(120_000);
  const run = Date.now().toString(36);
  const folder = `khaani-arrange-${run}`;
  const read = (p: string) => (existsSync(join(E2E.dir, p)) ? readFileSync(join(E2E.dir, p), 'utf8') : null);
  const concept = (id: string) => (JSON.parse(read('.kuraa/codebook.jsonld') ?? '{"@graph":[]}')['@graph'] as { id: string; prefLabel: string; broader?: string; isReplacedBy?: string }[]).find((c) => c.id === id);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  for (const f of ['annotations', 'coding', 'khaani']) if (!(await page.getByTestId(`feature-${f}`).isChecked())) await settingsSave(page, `feature-${f}`, true, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();

  // The project's code; Gender with Men under it, and Women, Age and Elders beside it.
  const add = async (label: string, broader?: string) => ((await (await api('/api/features/coding/codebook', { method: 'POST', body: JSON.stringify({ op: 'add', label, ...(broader ? { broader } : {}) }) })).json()) as { id: string }).id;
  const root = await add(`Study ${run}`);
  const gender = await add(`Gender ${run}`, root);
  await add(`Men ${run}`, gender);
  const women = await add(`Women ${run}`, root);
  const age = await add(`Age ${run}`, root);
  const elders = await add(`Elders ${run}`, root);
  const map = `${folder}/Concept maps/gender-${run}.md`;
  for (const [path, content] of [
    [`${folder}/.kuraa-khaani.yml`, `# Kuraa Khaani project\ncode: ${root}\n`],
    [map, `---\ntitle: Gender ${run}\nkhaani-type: concept-map\ncode: ${gender}\n---\n\n## Observations\n\n## Arguments\n\n## Next steps\n`],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  }

  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:concepts').click();
  await page.getByTestId('khaani-manage-codes').click();
  const row = (label: string) => page.getByTestId(`khaani-code-row:${label} ${run}`);
  await expect(row('Women')).toBeVisible();

  // Dragged onto Gender: under it at once, nothing asked; Undo puts it back.
  await row('Women').dragTo(row('Gender'));
  await expect.poll(() => concept(women)?.broader).toBe(gender);
  await expect(page.getByTestId('khaani-undo-bar')).toContainText(`“Women ${run}” put under “Gender ${run}”`);
  await page.getByTestId('khaani-undo').click();
  await expect.poll(() => concept(women)?.broader).toBe(root);

  // From the keyboard: ⌘] under the code above it (Gender), ⌘Z back. Once the page has the undo (Women beside Gender
  // again, not only in the file) and the row the click chose: ⌘] sooner moved nothing, in WebKit.
  await expect(row('Women')).toHaveAttribute('aria-level', (await row('Gender').getAttribute('aria-level'))!);
  await row('Women').click({ position: { x: 300, y: 8 } });
  await expect(row('Women')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+BracketRight');
  await expect.poll(() => concept(women)?.broader).toBe(gender);
  // Undoable once the page has it to undo: the move is written before it is offered, and ⌘Z before then does nothing.
  await expect(page.getByTestId('khaani-undo-bar')).toContainText(`“Women ${run}” put under “Gender ${run}”`);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => concept(women)?.broader).toBe(root);

  // Age and Elders chosen together, grouped under a new code made where they were.
  await row('Age').click({ position: { x: 300, y: 8 } });
  await row('Elders').click({ position: { x: 300, y: 8 }, modifiers: ['ControlOrMeta'] });
  await expect(page.getByTestId('khaani-codes-chosen')).toContainText('2 codes chosen');
  await page.getByTestId('khaani-chosen-group').click();
  await page.getByTestId('khaani-group-name').fill(`Life stage ${run}`);
  await page.getByTestId('khaani-group-name').press('Enter');
  await expect.poll(() => concept(age)?.broader).not.toBe(root);
  const stage = concept(age)!.broader!;
  expect(concept(stage)).toMatchObject({ prefLabel: `Life stage ${run}`, broader: root });
  await expect.poll(() => concept(elders)?.broader).toBe(stage);

  // A merge is asked first, with the way that changes nothing beside it: taken, Women is only put under Gender.
  await row('Women').getByTestId('khaani-code-actions').click();
  await page.getByTestId('khaani-code-merge').click();
  await page.getByRole('menuitem', { name: `Gender ${run}` }).click();
  await expect(page.getByTestId('khaani-merge-ask')).toContainText(`Merge “Women ${run}” into “Gender ${run}”?`);
  await page.getByTestId('khaani-merge-under').click();
  await expect.poll(() => concept(women)?.broader).toBe(gender);
  expect(concept(women)?.isReplacedBy).toBeUndefined();

  // Merged when Merge is pressed: a synonym of Gender; separated again from its synonym, a code of its own again.
  await row('Women').getByTestId('khaani-code-actions').click();
  await page.getByTestId('khaani-code-merge').click();
  await page.getByRole('menuitem', { name: `Gender ${run}` }).click();
  await page.getByTestId('khaani-merge-ok').click();
  await expect.poll(() => concept(women)?.isReplacedBy).toBe(gender);
  await expect(row('Gender').getByTestId('khaani-code-synonyms')).toHaveText(`= Women ${run}`);
  await row('Gender').getByTestId('khaani-code-synonyms').click();
  await page.getByTestId(`khaani-separate:Women ${run}`).click();
  await page.getByTestId('ask').getByRole('button', { name: 'Separate' }).click();
  await expect.poll(() => concept(women)?.isReplacedBy).toBeUndefined();
  await expect(row('Women')).toBeVisible();
  expect(concept(women)?.broader).toBe(gender);

  await openComponents(page, 'workspace');
  for (const f of ['khaani', 'coding', 'annotations']) await settingsSave(page, `feature-${f}`, false, `/api/features/${f}`);
  await page.getByTestId('settings-close').click();
  expect(errors).toEqual([]);
  for (const p of [map, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('an item of a concept map moved by keys, past its category’s end into the next, and back (1137); a category dragged (1143)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-keys-${run}`;
  const map = `${folder}/Concept maps/care-${run}.md`;
  for (const [path, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [map, `---\ntitle: Care ${run}\nkhaani-type: concept-map\n---\n\n## Observations\n\n## Arguments\n\n### Home\n\n- Care is work\n- Care is shared\n\n### Away\n\n- Care is paid\n\n## Next steps\n`],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  }
  const text = () => readFileSync(join(E2E.dir, map), 'utf8');
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();
  await page.getByRole('button', { name: `care-${run}`, exact: true }).or(page.getByRole('button', { name: `Care ${run}`, exact: true })).first().click();

  const editor = page.getByTestId('editor');
  await editor.getByText('Care is work', { exact: true }).click();
  // The item's handle shows that the shape is read, and so that the keys have an item to move.
  await expect(editor.getByRole('listitem').filter({ hasText: 'Care is work' }).getByTestId('shape-item-handle')).toBeAttached();
  const down = await page.evaluate(() => (/Mac/.test(navigator.platform) ? 'Control+Meta+ArrowDown' : 'Alt+Shift+ArrowDown'));
  await page.keyboard.press(down);
  await expect.poll(text).toContain('- Care is shared\n- Care is work\n\n### Away');
  await page.keyboard.press(down);
  await expect.poll(text).toContain('- Care is shared\n\n### Away\n\n- Care is work\n- Care is paid');
  // The cursor went with it: what is typed is in it.
  await page.keyboard.press('End');
  await page.keyboard.type(' too');
  await expect.poll(text).toContain('- Care is work too\n- Care is paid');
  await page.keyboard.press(down.replace('Down', 'Up'));
  await expect.poll(text).toContain('- Care is shared\n- Care is work too\n\n### Away\n\n- Care is paid');
  // A category dragged before the other, its items with it.
  const heading = (name: string) => editor.locator('h3').filter({ hasText: name });
  // Both in view first: a page scrolled between the press and the move begins no drag.
  await heading('Home').evaluate((h) => h.scrollIntoView({ block: 'center' }));
  await heading('Away').hover();
  await heading('Away').getByTestId('shape-group-handle').hover();
  await page.mouse.down();
  await heading('Home').hover({ position: { x: 40, y: 6 } });
  await heading('Home').hover({ position: { x: 40, y: 2 } });
  await expect(editor.locator('.shapes-drop')).toBeAttached();
  await page.mouse.up();
  await expect(editor.locator('.shapes-drop')).toHaveCount(0);
  await expect.poll(text).toContain('## Arguments\n\n### Away\n\n- Care is paid\n\n### Home\n\n- Care is shared\n- Care is work too\n\n## Next steps');
  for (const p of [map, `${folder}/.kuraa-khaani.yml`]) await api(`/api/files?path=${encodeURIComponent(p)}`, { method: 'DELETE' });
});

test('a document of no kind is given one under its title; the Concepts page lists a map’s categories (1147)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-kinds-${run}`;
  const seen = `seen-${run}.md`;
  for (const [path, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [`${folder}/plain-${run}.md`, `---\ntitle: Plain ${run}\n---\n\nThe stalls go up.\n`],
    [`${folder}/Observations/${seen}`, `---\ntitle: Seen ${run}\nkhaani-type: observation\nkhaani-date: 2026-12-09\n---\n\nRain.\n`],
    [`${folder}/Concept maps/care-${run}.md`, `---\ntitle: Care ${run}\nkhaani-type: concept-map\n---\n\n## Observations\n\n### At home\n\n- [Seen ${run}](../Observations/${seen}): rain\n\n## Arguments\n\n- Care is work\n\n## Next steps\n`],
  ]) {
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
  }
  const kindOf = async (title: string) => {
    const p = (await (await api(`/api/features/khaani/project?folder=${encodeURIComponent(folder)}`)).json()) as { documents: { title: string; kind: string | null }[] };
    return p.documents.find((d) => d.title === title)?.kind;
  };
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  await page.getByTestId(`folder:${folder}`).click();

  await page.getByTestId('khaani-tidy').locator('summary').click();
  await page.getByTestId('khaani-unkinded').getByRole('button', { name: `Plain ${run}` }).click();
  await page.getByTestId('khaani-choose-kind').selectOption('field-memo');
  await expect.poll(() => kindOf(`Plain ${run}`)).toBe('field-memo');
  await expect(page.getByTestId('khaani-choose-kind')).toHaveCount(0);
  await expect(page.getByTestId('khaani-under-title')).toHaveAttribute('data-kind', 'field-memo');

  await page.getByTestId(`folder:${folder}`).click();
  await page.getByTestId('khaani-show-line:concepts').click();
  await expect(page.locator('.khaani-categories')).toHaveText(/At home\s*1/);
  for (const p of readdirSync(join(E2E.dir, folder), { recursive: true, encoding: 'utf8' }).filter((n) => /\.(md|yml)$/.test(n))) await api(`/api/files?path=${encodeURIComponent(`${folder}/${p}`)}`, { method: 'DELETE' });
});

test('an item dragged by its handle from one concept map to another, in the pane beside (1155)', async ({ page }) => {
  const run = Date.now().toString(36);
  const folder = `khaani-drag-${run}`;
  const text = async (p: string) => (await api(`/api/files?path=${encodeURIComponent(p)}`)).text();
  await page.goto(`/?token=${E2E.token}&name=Ada`);
  await expect(page.getByTestId('status')).toContainText('Connected');
  await openComponents(page, 'workspace');
  if (!(await page.getByTestId('feature-khaani').isChecked())) await settingsSave(page, 'feature-khaani', true, '/api/features/khaani');
  await page.getByTestId('settings-close').click();
  const map = (title: string, items: string) => `---\ntitle: ${title}\nkhaani-type: concept-map\n---\n\n## Observations\n\n## Arguments\n\n${items}\n\n## Next steps\n`;
  for (const [path, content] of [
    [`${folder}/.kuraa-khaani.yml`, '# Kuraa Khaani project\n'],
    [`${folder}/Concept maps/trust.md`, map(`Trust ${run}`, '- Trust is slow\n- Trust is owed')],
    [`${folder}/Concept maps/care.md`, map(`Care ${run}`, '- Care is work')],
  ]) expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);

  await page.getByTestId(`folder:${folder}`).click();
  // From the project's page: one beside it, then the other in its place.
  await page.getByRole('button', { name: `Care ${run}`, exact: true }).first().click({ modifiers: ['Alt'] });
  await expect(page.locator('.ProseMirror', { hasText: 'Care is work' })).toBeVisible();
  await page.getByRole('button', { name: `Trust ${run}`, exact: true }).first().click();
  const trust = page.locator('.ProseMirror', { hasText: 'Trust is owed' });
  const care = page.locator('.ProseMirror', { hasText: 'Care is work' });
  await expect(trust.getByTestId('shape-item-handle')).toHaveCount(2);
  await expect(care.getByTestId('shape-item-handle')).toHaveCount(1);
  await trust.locator('li', { hasText: 'Trust is slow' }).hover();
  await trust.locator('li', { hasText: 'Trust is slow' }).getByTestId('shape-item-handle').dragTo(care.locator('li', { hasText: 'Care is work' }), { targetPosition: { x: 40, y: 4 } });

  await expect(care.locator('li')).toHaveCount(2);
  await expect(care).toContainText('Trust is slow');
  await expect(trust.locator('li')).toHaveCount(1);
  await expect.poll(() => text(`${folder}/Concept maps/trust.md`), { timeout: 15_000 }).not.toContain('Trust is slow');
  await expect.poll(() => text(`${folder}/Concept maps/care.md`), { timeout: 15_000 }).toContain('- Trust is slow');
});
