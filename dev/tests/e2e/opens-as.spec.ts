// How a format's documents open (1019): as formatted text, or in the Source view, chosen in Settings › Editor. Opened as
// source, a document is worked in as text is: the cursor in it, a tab's place kept, a search's result shown, a new one
// written from its start; Source in its ⋯ menu shows it as formatted text while it is open.
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { openTopic } from './settings.js';

const LONG = `# Long\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1} of the tide tables.`).join('\n\n')}\n\nA cormorant at the last mark.\n`;

async function ownHost() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-opens-as-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'notes.md'), 'Plain text here.\n');
  writeFileSync(join(dir, 'long.md'), LONG);
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  const host = await startHost({
    dir,
    features: standardFeatures,
    manifests: standardManifests,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 200, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
  return { host, dir };
}

const source = (page: Page) => page.getByTestId('source-editor');

/** The page, its Markdown documents set to open as source. */
async function openAsSource(page: Page, host: { url: string; token: string }): Promise<void> {
  await page.goto(`${host.url}/?token=${host.token}&name=Owner`);
  await expect(page.getByTestId('file:notes.md')).toBeVisible();
  await openTopic(page, 'editor');
  await page.getByTestId('opens-as-pandoc-markdown').selectOption('source');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();
}

test('a document opens as source, the cursor in it; markdown typed is markdown, formatted text a switch away, and it is kept', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await openAsSource(page, host);
    await page.getByTestId('file:notes.md').click();
    await expect(source(page)).toContainText('Plain text here.');
    await expect(source(page)).toBeFocused();
    await page.keyboard.type('\n\n# Hello\n\nAnd **bold**.');
    await expect.poll(() => readFileSync(join(dir, 'notes.md'), 'utf8')).toBe('Plain text here.\n\n# Hello\n\nAnd **bold**.\n');

    // Formatted while it is open, by its ⋯ menu; as source again in another tab's turn.
    const editor = page.getByTestId('editor');
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('toggle-source').click();
    await expect(source(page)).toHaveCount(0);
    await expect(editor.locator('h1', { hasText: 'Hello' })).toBeVisible();
    await expect(editor.locator('strong')).toHaveText('bold');
    await page.getByTestId('file:long.md').click();
    await expect(source(page)).toContainText('Paragraph 1 of');

    // Kept: opened so from the start.
    await page.reload();
    await page.getByTestId('file:notes.md').click();
    await expect(source(page)).toContainText('# Hello');
  } finally {
    await host.close();
  }
});

test('opened as source, a tab keeps its place and a search’s result is shown', async ({ page }) => {
  const { host } = await ownHost();
  try {
    await openAsSource(page, host);
    await page.getByTestId('file:notes.md').click();
    await expect(source(page)).toContainText('Plain text here.');

    // A search's result, far down: selected, in sight.
    await page.keyboard.press('ControlOrMeta+Shift+F');
    await page.getByTestId('search-input').fill('cormorant');
    await page.getByTestId('search-file:long.md').getByTestId('search-match').click();
    const line = source(page).locator('.cm-line', { hasText: 'A cormorant at' });
    await expect(line).toBeInViewport();
    await expect(source(page)).toBeFocused();
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe('cormorant');

    // Another tab, and back: where it was, and what is typed goes there.
    await page.getByTestId('sidebar-back').click();
    await page.getByTestId('file:notes.md').click({ modifiers: ['ControlOrMeta'] });
    await page.getByTestId('tab:notes.md').click();
    await expect(source(page)).toContainText('Plain text here.');
    await page.getByTestId('tab:long.md').click();
    await expect(line).toBeInViewport();
    await expect(source(page)).toBeFocused();
    await page.keyboard.type('heron');
    await expect(source(page).locator('.cm-line', { hasText: 'A heron at the last mark.' })).toBeVisible();
  } finally {
    await host.close();
  }
});

test('a new document opened as source is written from its start', async ({ page }) => {
  const { host, dir } = await ownHost();
  try {
    await openAsSource(page, host);
    await page.keyboard.press('ControlOrMeta+Alt+n');
    await expect(source(page)).toBeFocused();
    await page.keyboard.type('# Kelp\n\nIn *fronds*.');
    const made = () => readdirSync(dir).filter((n) => n.endsWith('.md') && !['notes.md', 'long.md'].includes(n));
    // Under the header its file is made with (its id).
    await expect.poll(() => made().map((n) => readFileSync(join(dir, n), 'utf8').replace(/^---\n[^]*?\n---\n\n/, ''))).toEqual(['# Kelp\n\nIn *fronds*.\n']);
  } finally {
    await host.close();
  }
});
