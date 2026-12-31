// Blocks drawn by block renderers (decision 0196, step 12): a ```mermaid block drawn by Kuraa's own renderer, and a
// ```shout one by a component's, from a package's client module; shown as their drawings, their code shown when
// clicked; what cannot be drawn said, its code shown. What is drawn is sent to the host, which keeps it, and Preview
// shows the drawings in place of the blocks.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import mermaidHost from '../../../components/blocks-mermaid/src/host.js';
import mermaidPackage from '../../../components/blocks-mermaid/package.json' with { type: 'json' };
import { openComponents } from './settings.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const SHOUT = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-shout', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };
const DOC = [
  '# Diagrams',
  '',
  '```mermaid',
  'graph TD',
  '  Start --> Finish',
  '```',
  '',
  'Between the drawings.',
  '',
  '```shout',
  'hello there',
  '```',
  '',
  '```shout',
  'fail',
  '```',
  '',
].join('\n');

test('blocks drawn by renderers: in the editor, kept by the host, and in Preview', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-blocks-'));
  const app = join(base, 'app');
  const hub: RunningHub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    // Mermaid's host part with them, which serves Mermaid to the page (0492): this checkout's own, placed where the host
    // keeps it by `pnpm install` (dev/scripts/fetch-render-tools.mjs), so drawn without a download.
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds, mermaidHost], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests, mermaidPackage.kuraa], timings: TIMINGS, run: { components: [SHOUT] } },
  });
  const w = await hub.hub.create('Drawings');
  writeFileSync(join(w.path, 'diagrams.md'), DOC);
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Drawings');
    await page.getByTestId('file:diagrams.md').click();
    const editor = page.getByTestId('editor');
    const blocks = editor.locator('.editor-code-node');
    const mermaid = blocks.nth(0);
    const shout = blocks.nth(1);
    const failing = blocks.nth(2);

    // Drawn, their code hidden: Mermaid's by Kuraa's own renderer, the shout by the component's.
    await expect(mermaid.locator('.editor-code-drawing svg')).toBeVisible({ timeout: 20_000 });
    await expect(mermaid.locator('.editor-code-drawing svg')).toContainText('Start');
    await expect(mermaid.locator('.cm-editor')).toBeHidden();
    await expect(shout.locator('.editor-code-drawing svg')).toContainText('HELLO THERE');
    await expect(shout.locator('.cm-editor')).toBeHidden();
    // What cannot be drawn is said, its code shown.
    await expect(failing.locator('.editor-code-drawing')).toContainText('Nothing to shout.');
    await expect(failing.locator('.cm-editor')).toBeVisible();

    // Clicked, the code is shown to change; drawn again as it is.
    await shout.locator('.editor-code-drawing').click();
    await expect(shout.locator('.cm-editor')).toBeVisible();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.type(' again');
    await expect(shout.locator('.editor-code-drawing svg')).toContainText('HELLO THERE AGAIN');
    // Left, the code is hidden again.
    await editor.getByText('Between the drawings.').click();
    await expect(shout.locator('.cm-editor')).toBeHidden();

    // What was drawn is kept by the host, for renders: the Mermaid diagram and the shout as it is now.
    // In its git folder, as git says (0700: beside the workspace's folder).
    const kept = join(execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: w.path, encoding: 'utf8' }).trim(), 'kuraa', 'cache', 'drawings');
    await expect.poll(() => {
      try {
        return readdirSync(kept).filter((f) => f.endsWith('.svg')).length;
      } catch {
        return 0;
      }
    }, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);

    // Preview: the drawings in place of the blocks; the one that cannot be drawn its text.
    await page.getByTestId('document-menu-button').click();
    await page.getByTestId('menu-export').click();
    const panel = page.getByTestId('preview-panel');
    await expect(panel.getByTestId('render-status')).toContainText('Rendered to HTML.', { timeout: 60_000 });
    const body = page.frameLocator('[data-testid="render-frame"]').locator('body');
    // Each an image, its data in the page.
    const images = body.locator('img.kuraa-drawing');
    await expect(images).toHaveCount(2);
    const drawn = await images.evaluateAll((els) => els.map((e) => atob((e as HTMLImageElement).src.replace(/^data:image\/svg\+xml;base64,/, ''))));
    expect(drawn.some((svg) => svg.includes('Start'))).toBe(true);
    expect(drawn.some((svg) => svg.includes('HELLO THERE AGAIN'))).toBe(true);
    await expect(body.locator('pre')).toContainText('fail');
    await panel.getByTestId('preview-close').click();

    // A drawn block deleted: clicked, its header shown, the header clicked to select it all, Delete.
    await mermaid.locator('.editor-code-drawing').click();
    await mermaid.getByTestId('code-header').click({ position: { x: 300, y: 8 } });
    await expect(mermaid).toHaveClass(/ProseMirror-selectednode/);
    await page.keyboard.press('Delete');
    await expect(editor.locator('.editor-code-drawing svg').filter({ hasText: 'Start' })).toHaveCount(0);
    await expect.poll(() => readFileSync(join(w.path, 'diagrams.md'), 'utf8'), { timeout: 10_000 }).not.toContain('mermaid');

    // Settings › Components › Host: Mermaid's blocks said in its feature's row (0585); a component of blocks alone, with
    // no feature to be said with, under Blocks.
    await openComponents(page);
    await expect(page.getByTestId('component:feature:blocks-mermaid').getByTestId('block:mermaid')).toHaveText('Draws ```mermaid blocks.');
    await expect(page.getByTestId('component:block:mermaid')).toHaveCount(0);
    await expect(page.getByTestId('component:block:acme.shout')).toContainText('Shout');
  } finally {
    await hub.close();
  }
});

// A plain block's cue to its kind (0510): a language a letter from a kind drawn (```mermiad) offered put right, and drawn
// once it is; in R Markdown, a block shown in R (```r) said to be shown, not run, and made a chunk, with run controls.
test('a plain block’s cue to its kind: a misspelt kind put right, R shown made a chunk', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-cues-'));
  const app = join(base, 'app');
  const hub: RunningHub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    // Podman on, as R runs only where it is (0874: off until wanted), so that a block in R is said shown, not run.
    settings: new SettingsStore(join(app, 'settings.json'), { deviceFeatures: { 'env-podman': true } }, app),
    staticDir: STATIC,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds, mermaidHost], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests, mermaidPackage.kuraa], timings: TIMINGS, run: { engines: ['r'], dataDir: join(base, 'data') } },
  });
  const w = await hub.hub.create('Cues');
  writeFileSync(join(w.path, 'notes.md'), ['# Notes', '', '```mermiad', 'graph TD', '  Start --> Finish', '```', '', '```text', 'plain words', '```', ''].join('\n'));
  writeFileSync(join(w.path, 'analysis.Rmd'), ['# Analysis', '', '```r', 'x <- 1', '```', '', '```r {.numberLines}', 'shown <- TRUE', '```', ''].join('\n'));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Cues');
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    const misspelt = editor.locator('.editor-code-node').nth(0);
    const plain = editor.locator('.editor-code-node').nth(1);

    // ```mermiad: neither drawn nor highlighted; offered put right, and drawn once it is.
    await expect(misspelt.getByTestId('code-cue')).toHaveText('Did you mean mermaid?');
    // ```text: a word for plain text, though a letter from `tex`: no cue.
    await expect(plain.getByTestId('code-cue')).toBeHidden();
    await misspelt.getByTestId('code-cue').getByRole('button').click();
    await expect(editor.locator('.editor-code-drawing svg')).toContainText('Start', { timeout: 20_000 });
    await expect.poll(() => readFileSync(join(w.path, 'notes.md'), 'utf8'), { timeout: 10_000 }).toContain('```mermaid\n');

    // A fence as it is typed (1134): the kinds drawn offered after ```; a letter more, the languages too. Enter with none
    // chosen makes the block of what was typed; an arrow and Enter, or Tab, the one offered.
    await editor.locator('h1', { hasText: 'Notes' }).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('```');
    const kinds = page.getByTestId('fence-kinds');
    await expect(kinds.getByTestId('fence-kind:mermaid')).toContainText('Diagram');
    await page.keyboard.type('py');
    await expect(kinds.getByTestId('fence-kind:python')).toBeVisible();
    await expect(kinds.getByTestId('fence-kind:mermaid')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(kinds).toBeHidden();
    await expect.poll(() => readFileSync(join(w.path, 'notes.md'), 'utf8'), { timeout: 10_000 }).toContain('```python\n');

    await page.getByTestId('file:analysis.Rmd').click();
    const shown = editor.locator('.editor-code-node').nth(0);
    const numbered = editor.locator('.editor-code-node').nth(1);
    // ```r alone: shown, not run, where R runs; with more (```r {.numberLines}), written to be shown: no cue.
    await expect(shown.getByTestId('code-cue')).toContainText('Shown, not run');
    await expect(numbered.getByTestId('code-cue')).toBeHidden();
    await shown.getByTestId('code-cue').getByRole('button', { name: 'Make it a chunk' }).click();
    // Now a chunk: its header in braces, its code kept, run controls in its header.
    // stale-specs: editor-code-node-code_chunk is a code block's, by its node's name (nodeviews.ts).
    await expect(editor.locator('.editor-code-node-code_chunk')).toHaveCount(1);
    await expect(editor.locator('.editor-code-node-code_chunk .cm-content')).toContainText('x <- 1');
    await expect(editor.locator('.editor-code-node-code_chunk [data-testid="code-cue"]')).toHaveCount(0);
    await expect.poll(() => readFileSync(join(w.path, 'analysis.Rmd'), 'utf8'), { timeout: 10_000 }).toContain('```{r}\nx <- 1\n```');

    // Here the chunks that run are offered first (1134).
    await editor.locator('h1', { hasText: 'Analysis' }).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('```');
    await expect(kinds.getByTestId('fence-kind:{r}')).toContainText('Runs');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(editor.locator('.editor-code-node-code_chunk')).toHaveCount(2);
  } finally {
    await hub.close();
  }
});
