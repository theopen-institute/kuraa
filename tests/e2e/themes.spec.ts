// Themes (decision 0196, step 4): the app's colours and fonts, chosen in Settings › You for this person alone,
// among the host's owner's (a component with no code) and their own, added from a file; every one checked.
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../packages/host/src/index.js';
import { standardRunComponents } from '../../packages/run-components/src/index.js';
import { standardFeatures } from '../../packages/features/src/index.js';
import { openSettings } from './settings.js';

const STATIC = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const SEPIA = fileURLToPath(new URL('../../packages/host/test/fixtures/acme-sepia', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test.use({ colorScheme: 'light' });

/** A hub whose owner added a theme (the sepia fixture, a package with only a theme.json). */
async function withTheme(): Promise<RunningHub> {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-themes-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: standardFeatures, timings: TIMINGS, run: { components: [...standardRunComponents, SEPIA] } },
  });
  await hub.hub.create('Notes');
  return hub;
}

/** A token of the page as it is now: what a theme sets, else the app's own. */
// A token as the page has it, its quotes as single ones: WebKit on Linux gives a font's name back in double quotes.
const token = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name).then((v) => v.replace(/"/g, "'"));

test('a theme chosen in Settings › You: the host’s, one’s own from a file, light and dark, kept in this browser', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    expect(await token(page, '--bg')).toBe('#fbfaf8');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    const choice = theme.getByTestId('theme-choice');
    await expect(choice).toHaveValue('');

    // The host's: shown at once, with what it is like.
    await choice.selectOption({ label: 'Sepia' });
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');
    expect(await token(page, '--serif')).toBe("Literata, 'Iowan Old Style', serif");
    await expect(theme.getByTestId('theme-description')).toHaveText('Warm paper, dark brown ink.');
    // It gives light colours only: in dark, the app's own colours, its fonts still.
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    expect(await token(page, '--serif')).toBe("Literata, 'Iowan Old Style', serif");
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');

    // Kept in this browser: shown as the page opens again.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');

    // One's own, from a file: refused where it would hide the app's warnings, saying why.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const file = (name: string, theme: object) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(theme)) });
    await theme.getByTestId('theme-file').setInputFiles(file('faint.json', { label: 'Faint', light: { warn: '#f3f1ed' } }));
    await expect(theme.getByTestId('theme-problem')).toContainText('That theme was not added: its light "warn" (#f3f1ed) is too close to');
    await theme.getByTestId('theme-file').setInputFiles(file('plum.json', { label: 'Plum', light: { accent: '#7a1f5c' } }));
    await expect(theme.getByTestId('theme-problem')).toBeHidden();
    await expect(choice.locator('option:checked')).toHaveText('Plum (yours)');
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    // Nothing of the host's theme left on the page.
    expect(await token(page, '--bg')).toBe('#fbfaf8');

    // Removed: the app's own again.
    await theme.getByTestId('theme-remove').click();
    await expect(choice).toHaveValue('');
    await expect.poll(() => token(page, '--accent')).toBe('#2f6f5e');
    await expect(choice.locator('option', { hasText: 'Plum' })).toHaveCount(0);
  } finally {
    await hub.close();
  }
});
