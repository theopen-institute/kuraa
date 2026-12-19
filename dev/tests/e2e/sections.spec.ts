// Sections (docs/decisions/0685-sections.md): a folder made a section from its menu, marked, and drawn by the file tree
// as a heading, what is in it at the heading's own indent; the heading clicked folds it and unfolds it; an ordinary
// folder again, what is in it indented under it once more. Create section… on ＋'s menu: a new folder by name, a
// section at once; a name taken refused.
import { expect, test, type Page } from '@playwright/test';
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
const doc = (path: string, content: string) => api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
/** Where a row of the tree is drawn from: its indent, in pixels (a file's test id is on its row, a folder's around it). */
const indentOf = (page: Page, testid: string) => async () =>
  // As drawn: the row's own style is a calc() from where the rows start (0780).
  parseFloat(await page.getByTestId(testid).evaluate((e) => getComputedStyle((e.matches('.files-tree-row') ? e : e.querySelector('.files-tree-row')) as HTMLElement).paddingLeft));

test('a folder made a section: a heading, what is in it at its indent, folded by a click; an ordinary folder again', async ({ page }) => {
  const id = Date.now().toString(36);
  const soc = `soc-${id}`;
  expect((await doc(`${soc}/9699/one.md`, '---\ntitle: One\n---\n\nFirst.\n')).status).toBe(201);
  expect((await doc(`${soc}/papers/two.md`, '---\ntitle: Two\n---\n\nSecond.\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);

  const heading = page.locator(`[role="treeitem"][data-path="${soc}"]`);
  await expect(page.getByTestId(`folder:${soc}/9699`)).toBeVisible();
  // A folder: what is in it one step further in.
  expect(await indentOf(page, `folder:${soc}/9699`)()).toBeGreaterThan(await indentOf(page, `folder:${soc}`)());

  await page.getByTestId(`folder:${soc}`).click({ button: 'right' });
  await page.getByTestId('context:make-section').click();
  await expect(page.getByTestId(`mark:section:${soc}`)).toBeVisible();
  await expect.poll(() => readIn(`${soc}/.kuraa-section.yml`)).toContain('section: true');
  await expect(heading).toHaveClass(/files-section/);
  // A heading: what is in it at its own indent, as though beside it; a file two folders down, one step in.
  await expect.poll(indentOf(page, `folder:${soc}/9699`)).toBe(await indentOf(page, `folder:${soc}`)());
  await expect(page.getByTestId(`file:${soc}/9699/one.md`)).toBeVisible();
  expect(await indentOf(page, `file:${soc}/9699/one.md`)()).toBeGreaterThan(await indentOf(page, `folder:${soc}`)());
  // Drawn as a heading: its name in capitals.
  await expect(page.getByTestId(`folder:${soc}`).locator('.files-tree-folder')).toHaveCSS('text-transform', 'uppercase');

  // The heading clicked: folded, and unfolded.
  await page.getByTestId(`folder:${soc}`).click();
  await expect(page.getByTestId(`folder:${soc}/9699`)).toHaveCount(0);
  await expect(heading).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId(`folder:${soc}`).click();
  await expect(page.getByTestId(`folder:${soc}/papers`)).toBeVisible();

  // An ordinary folder again (offered only that way back, 0608): its file gone, what is in it indented under it again.
  await page.getByTestId(`folder:${soc}`).click({ button: 'right' });
  await expect(page.getByTestId('context:make-section')).toHaveCount(0);
  await page.getByTestId('context:unmake-section').click();
  await expect(page.getByTestId(`mark:section:${soc}`)).toHaveCount(0);
  await expect.poll(() => readIn(`${soc}/.kuraa-section.yml`)).toBe('');
  await expect(heading).not.toHaveClass(/files-section/);
  await expect.poll(indentOf(page, `folder:${soc}/9699`)).toBeGreaterThan(await indentOf(page, `folder:${soc}`)());
  expect(readIn(`${soc}/9699/one.md`)).toContain('First.');
});

test('Create section… on ＋’s menu: a new folder by name, a section at once; a name taken asked again', async ({ page }) => {
  const folder = `geo-${Date.now().toString(36)}`;
  expect((await doc(`taken-${folder}/a.md`, '# A\n')).status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const plus = page.getByRole('button', { name: 'New document', exact: true });
  const create = async (name: string) => {
    await plus.click({ button: 'right' });
    await page.getByTestId('context:create-section').click();
    await page.getByTestId('ask').locator('input').fill(name);
    await page.getByTestId('ask').getByRole('button', { name: 'Create' }).click();
  };
  await create(folder);
  await expect(page.getByTestId(`mark:section:${folder}`)).toBeVisible();
  await expect.poll(() => readIn(`${folder}/.kuraa-section.yml`)).toContain('section: true');
  // A name taken asked again in the dialog, the name kept (a tester: the warning stayed after the dialog had gone).
  await create(`taken-${folder}`);
  await expect(page.getByTestId('ask')).toContainText(`There is a folder called taken-${folder} already`);
  await expect(page.getByTestId('ask').locator('input')).toHaveValue(`taken-${folder}`);
  await expect(page.getByTestId('notice')).toHaveCount(0);
  expect(readIn(`taken-${folder}/.kuraa-section.yml`)).toBe('');
  await page.getByTestId('ask').locator('input').fill(`${folder}-2`);
  await page.getByTestId('ask').getByRole('button', { name: 'Create' }).click();
  await expect(page.getByTestId(`mark:section:${folder}-2`)).toBeVisible();
});

test('a section renamed keeps its place among those beside it', async ({ page }) => {
  // A tester's report (0904): "When you rename a section for some reason it moves to the top."
  const id = Date.now().toString(36);
  const parent = `courses-${id}`;
  for (const f of ['physics', 'socio', 'geo']) expect((await doc(`${parent}/${f}/notes.md`, `# ${f}\n`)).status).toBe(201);
  // Arranged by hand, not by name: physics, socio, geo.
  expect((await api('/api/order', { method: 'POST', body: JSON.stringify({ folder: parent, names: ['physics', 'socio', 'geo'] }) })).status).toBe(200);
  await page.goto(`/?token=${E2E.token}&name=Writer&email=w%40example.org`);
  const shown = () => page.locator('[role="treeitem"][data-path]').evaluateAll((rows, p) =>
    rows.map((r) => (r as HTMLElement).dataset.path!).filter((x) => x.startsWith(`${p}/`) && !x.slice(p.length + 1).includes('/')), parent);
  await expect.poll(shown).toEqual([`${parent}/physics`, `${parent}/socio`, `${parent}/geo`]);

  await page.getByTestId(`folder:${parent}/socio`).click({ button: 'right' });
  await page.getByTestId('context:make-section').click();
  await expect(page.getByTestId(`mark:section:${parent}/socio`)).toBeVisible();

  // Renamed to a name that by name alone would come first.
  await page.getByTestId(`folder:${parent}/socio`).click({ button: 'right' });
  await page.getByTestId('context:rename-folder').click();
  await page.getByTestId('ask').getByRole('textbox').fill(`${parent}/a-sociology`);
  await page.getByTestId('ask').getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByTestId(`mark:section:${parent}/a-sociology`)).toBeVisible();
  await expect.poll(shown).toEqual([`${parent}/physics`, `${parent}/a-sociology`, `${parent}/geo`]);
  await expect.poll(() => readIn(`${parent}/.kuraa-order`)).toContain('physics\na-sociology\ngeo\n');
});
