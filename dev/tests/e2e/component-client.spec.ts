// A component's page part loaded by the page (decision 0196, step 6): a package named to the hub, its page module
// served from this origin under /components/, imported by the page, the contracts and ProseMirror it imports by name
// the page's own (its import map). Its plugin, made with prosemirror-state as the page has it, is in the editor. And one
// that adds a kind of callout at format-pandoc's point (0906), drawn by the editor as Quarto's are.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { KEYS } from './env.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const HELLO = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-hello', import.meta.url));
const CALLOUTS = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-callouts', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

async function withHello(component = HELLO, text = '# Notes\n\nThe tide came in.\n'): Promise<RunningHub & { dir: string; workspace: string }> {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-client-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS, run: { components: [component] } },
  });
  const w = await hub.hub.create('Notes');
  writeFileSync(join(w.path, 'notes.md'), text);
  return Object.assign(hub, { dir: w.path, workspace: w.id });
}

test('a component’s page part from a package: loaded by the page, sharing its ProseMirror', async ({ page }) => {
  const hub = await withHello();
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') problems.push(m.text());
  });
  // Where the page loads its half from: its version and a stamp of what is served (1000 K8).
  let loaded = '';
  page.on('request', (r) => {
    const { pathname } = new URL(r.url());
    if (/^\/components\/acme\.hello\/[^/]+\/client\.mjs$/.test(pathname)) loaded = pathname;
  });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await page.getByTestId('file:notes.md').click();
    await expect(page.getByTestId('editor')).toContainText('The tide came in.');
    // Its plugin in the editor: the page's ProseMirror, not a copy of its own.
    await expect(page.locator('[data-acme-hello="yes"]')).toHaveCount(1);
    // Its line at the foot of the document's ⋯ menu.
    await page.getByTestId('document-menu-button').click();
    await expect(page.getByTestId('acme-hello')).toHaveText('Hello from a package');
    // Not a font's ("downloadable font: … used as component in glyph …", Firefox's sanitizer on a bundled face, 0561).
    expect(problems.filter((p) => /acme\.hello|component/i.test(p) && !/downloadable font/i.test(p))).toEqual([]);

    // Served only from its own folder, and kept for good (what is served changed is another address, 1000 K8).
    expect(loaded).toContain('/components/acme.hello/1.2.3');
    const at = loaded.slice(0, -'/client.mjs'.length);
    const ok = await page.request.get(`${hub.url}${loaded}`);
    expect(ok.status()).toBe(200);
    expect(ok.headers()['content-type']).toMatch(/^text\/javascript/);
    expect(ok.headers()['cache-control']).toContain('immutable');
    for (const path of [`${at}/host.mjs`, `${at}/../host.mjs`, `${at}/%2E%2E/host.mjs`, '/components/acme.hello/9.9.9/client.mjs', loaded.replace('acme.hello', 'acme.other')]) {
      // Not served: 404 within a component's folder; a `..` the request resolves leaves it, and is asked its access code
      // there as any other address is (0792 A5).
      expect([401, 404], path).toContain((await page.request.get(`${hub.url}${path}`)).status());
    }
  } finally {
    await hub.close();
  }
});

test('a component’s kind of callout (0906): drawn in its colour and named, made by its name; one no component adds kept as a box of its own', async ({ page }) => {
  const start = '# Notes\n\n::: {.callout-claude}\nIt said so.\n:::\n\n::: {.callout-mystery}\nKept all the same.\n:::\n\nAfter.\n';
  const hub = await withHello(CALLOUTS, start);
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('After.');
    // The component's: its label in the head, its colour, its icon; not taken for one no component adds.
    const claude = editor.getByTestId('callout:claude');
    await expect(claude.locator('.format-pandoc-box-title')).toHaveText('Claude');
    await expect(claude).toHaveCSS('border-left-color', 'rgb(193, 95, 60)');
    await expect(claude.locator('.format-pandoc-box-head circle')).toHaveCount(1);
    await expect(claude).not.toHaveAttribute('data-unknown');
    // One no component here adds: a box all the same, named by its class, its text kept.
    const mystery = editor.getByTestId('callout:mystery');
    await expect(mystery.locator('.format-pandoc-box-title')).toHaveText('Mystery');
    await expect(mystery).toHaveAttribute('data-unknown', '');
    await expect(mystery).toContainText('Kept all the same.');
    // `::: claude` and Enter makes one, as `::: note` does Quarto's.
    // Typed into once its room is connected (until then, the text is the file's, put in place as it connects).
    await expect(page.getByTestId('status')).toContainText('Connected');
    await editor.locator('p', { hasText: 'After.' }).click();
    await page.keyboard.press(KEYS.lineEnd);
    // ProseMirror picks up a caret moved by a key from the browser's selectionchange, a few milliseconds later.
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.keyboard.type('::: claude');
    await expect(editor.locator('p', { hasText: '::: claude' })).toHaveCount(1);
    await page.keyboard.press('Enter');
    await page.keyboard.type('Asked again.');
    await expect(editor.getByTestId('callout:claude')).toHaveCount(2);
    // The file keeps every div as written, the new one as Quarto writes a callout.
    await expect.poll(() => readFileSync(join(hub.dir, 'notes.md'), 'utf8'), { timeout: 10_000 }).toBe(`${start}\n::: {.callout-claude}\nAsked again.\n:::\n`);
    // Turned off and on with the document open (1157): its boxes as one no component adds, and as its own again.
    const turned = async (on: boolean) => expect((await page.request.patch(`${hub.url}/w/${hub.workspace}/api/features/acme.callouts`, { headers: { authorization: `Bearer ${hub.token}` }, data: { on, by: { name: 'Ada', email: 'ada@example.org' } } })).status()).toBe(200);
    await turned(false);
    await expect(editor.locator('[data-testid="callout:claude"][data-unknown]')).toHaveCount(2);
    await turned(true);
    await expect(editor.locator('[data-testid="callout:claude"][data-unknown]')).toHaveCount(0);
    await expect(editor.getByTestId('callout:claude')).toHaveCount(2);
  } finally {
    await hub.close();
  }
});
