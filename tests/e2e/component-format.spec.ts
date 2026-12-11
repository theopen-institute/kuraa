// A format from a package (decision 0196, step 7): its type the host's, from the package's host module, and the
// page's, from its client module, with its editor module; a document of it opened and edited as any document is.
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEYS } from './env.js';
import { SettingsStore, startHub, type RunningHub } from '../../packages/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds } from '../../packages/run-components/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const LINES = fileURLToPath(new URL('../../packages/host/test/fixtures/acme-lines', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('a format from a package: its documents opened and edited, its type the host’s and the page’s', async ({ page }) => {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-format-'));
  const app = join(base, 'app');
  const hub: RunningHub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS, run: { components: [LINES] } },
  });
  const w = await hub.hub.create('Notes');
  writeFileSync(join(w.path, 'todo.lines'), 'bread\nmilk\n');
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await page.getByTestId('file:todo.lines').click();
    // Opened in the editor as its own type (the page has it from the package's client module), and edited.
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('milk');
    await editor.getByText('milk').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' and eggs');
    await expect.poll(() => readFileSync(join(w.path, 'todo.lines'), 'utf8'), { timeout: 10_000 }).toBe('bread\nmilk and eggs\n');
  } finally {
    await hub.close();
  }
});
