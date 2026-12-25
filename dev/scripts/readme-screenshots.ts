// pnpm exec tsx dev/scripts/readme-screenshots.ts [--out <folder>]
//
// Takes the README's screenshots again (docs/images/): the sample workspace in dev/readme-sample/, copied to a
// folder of its own and served by a host with keys of its own, in the web client as built
// (`pnpm --filter @kuraa-writer/web build` first). The sample is Bronislaw Malinowski's "Argonauts of the Western
// Pacific" (1922, in the public domain), its words as he wrote them: nothing in the screenshots is made up.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../..');
const { values } = parseArgs({ options: { out: { type: 'string', default: join(ROOT, 'docs/images') } } });
const tmp = mkdtempSync(join(tmpdir(), 'kuraa-readme-'));
// Never the keys or the catalogue of whoever runs this (as the browser tests, playwright.config.ts).
process.env.KURAA_PERSON = join(tmp, 'person.json');
process.env.KURAA_CATALOGUE_URL = 'off';
process.env.GIT_CONFIG_PARAMETERS = "'credential.helper='";

const { startHost } = await import('../../core/host/src/index.js');
const { nodeFeatures, nodeManifests, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } = await import('../../core/own-components/src/node.js');
const { standardLanguages } = await import('../../components/language-en/src/index.js');
const { createPerson } = await import('../../core/host/src/peers/person.js');

// The workspace's name is its folder's.
const dir = join(tmp, 'Argonauts');
cpSync(join(ROOT, 'dev/readme-sample'), dir, { recursive: true, filter: (from) => !from.endsWith('SOURCE.txt') });
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'B. Malinowski');
git('config', 'user.email', 'bm@example.org');
git('add', '-A');
git('commit', '-q', '-m', 'Argonauts of the Western Pacific');
await createPerson('B. Malinowski');

const token = 'readme';
const running = await startHost({
  dir,
  port: 0,
  host: '127.0.0.1',
  token,
  types: standardTypes,
  formatServices: standardFormatServices,
  features: [...standardFeatures, ...nodeFeatures],
  manifests: [...standardManifests, ...nodeManifests, ...standardFormatManifests],
  languages: standardLanguages,
  staticDir: join(ROOT, 'apps/web/dist'),
  log: () => {},
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 }, reducedMotion: 'reduce' });
  const shot = (name: string, clip?: { x: number; y: number; width: number; height: number }) => page.screenshot({ path: join(values.out!, name), clip });
  await page.goto(`${running.url}/?token=${token}&name=B.%20Malinowski&email=bm%40example.org`);

  // Writing: the Introduction, at "Imagine yourself suddenly set down…".
  await page.getByTestId('file:Chapters/Introduction.md').click();
  const editor = page.locator('.ProseMirror').first();
  await editor.getByText('Imagine yourself suddenly set down').waitFor();
  // Once the page has put the document where it opens (its top), the section's heading near the top.
  await page.waitForTimeout(1500);
  await editor.locator('h2', { hasText: /^III$/ }).evaluate((h) => { (h as HTMLElement).style.scrollMarginTop = '30px'; h.scrollIntoView({ block: 'start' }); });
  await page.mouse.move(700, 400);
  await page.waitForTimeout(500);
  await shot('writing.png');

  // Export: the same chapter from its top, beside how it will look.
  await editor.locator('h2').first().evaluate((h) => h.scrollIntoView({ block: 'center' }));
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const panel = page.getByTestId('preview-panel');
  await panel.getByTestId('render-status').waitFor({ timeout: 120_000 });
  // The paragraph with its citations, as they will read.
  await page.frameLocator('[data-testid="render-frame"]').getByText('Definite forms of exchange').evaluate((p) => window.scrollTo(0, (p as HTMLElement).offsetTop - 28));
  await page.waitForTimeout(1500);
  await shot('export.png');
  await page.keyboard.press('Escape');

  // The corkboard: the chapters as cards.
  await page.evaluate(() => localStorage.removeItem('kuraa:folder-view'));
  await page.getByTestId('folder:Chapters').click();
  await page.getByTestId('cork-title').waitFor();
  await page.waitForTimeout(500);
  await shot('corkboard.png', { x: 0, y: 0, width: 1360, height: 320 });
} finally {
  await browser.close();
  await running.close();
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(0);
