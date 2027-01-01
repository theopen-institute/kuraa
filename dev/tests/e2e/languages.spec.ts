// Languages (decision 0269): the app's words in the language chosen in Settings › You for this person alone, among
// Kuraa's own English (built in), the host's owner's packs (a component with no code) and their own, from a file;
// every translation checked against the English, the English shown where one is not usable.
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { standardLanguages } from '../../../components/language-en/src/index.js';
import { openSettings } from './settings.js';
import { chooseFiles } from './choose.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const FRENCH = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-french', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

/** A hub with Kuraa's own English and a French pack its owner added (the fixture, a package with only fr.json). */
async function withFrench(): Promise<RunningHub> {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-languages-'));
  const app = join(base, 'app');
  const hub = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    staticDir: STATIC,
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], languages: standardLanguages, timings: TIMINGS, run: { components: [FRENCH] } },
  });
  await hub.hub.create('Notes');
  return hub;
}

async function you(page: Page) {
  await openSettings(page);
  await page.getByTestId('settings-tab-you').click();
  return page.getByTestId('settings-language');
}

test('a language chosen in Settings › You: the host’s, one’s own from a file, the English where a pack gives nothing usable', async ({ page }) => {
  const hub = await withFrench();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    let language = await you(page);
    const choice = language.getByTestId('language-choice');
    await expect(choice).toHaveValue('');
    await expect(choice.locator('option')).toHaveText(['English', 'Français']);
    await expect(language.locator('legend')).toHaveText(/^Language/);

    // The host's French: the page opens again in it, its words where the pack gives them, the English elsewhere.
    await choice.selectOption({ label: 'Français' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    language = await you(page);
    await expect(language.locator('legend')).toHaveText(/^Langue/);
    await expect(page.getByTestId('settings-theme').locator('legend')).toHaveText(/^Thème/);
    await expect(language.getByTestId('language-choice')).toHaveValue('fr');
    // The next opening's first screen, before the page's code, in it too (1155): the script alone, on a page of its own.
    const first = await page.context().newPage();
    await first.route('**/first-screen-test', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/first-screen.js"></script><p>Starting</p>' }));
    await first.goto(`${new URL(page.url()).origin}/first-screen-test`);
    expect(await first.evaluate(() => document.documentElement.style.getPropertyValue('--starting-words'))).toBe('"Kuraa démarre…"');
    await first.close();
    await expect(language.getByTestId('language-coverage')).toContainText('messages translated');
    // Its translation that drops a value the English has is not used, and is said, for whoever mends the pack.
    await expect(language.getByTestId('language-refused')).toContainText('One translation is not used');
    await language.getByTestId('language-refused').locator('summary').click();
    await expect(language.getByTestId('language-refused')).toContainText('core › common.aboutThis: it leaves out {what}');
    // In its place the English, given the French value.
    await expect(language.getByRole('button', { name: 'About Langue' })).toBeVisible();

    // One's own, from a file: refused where it is not a pack, saying why; else kept, chosen, and the page opens in it.
    const file = (name: string, pack: object) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) });
    await chooseFiles(language.getByTestId('language-add'), file('bad.json', { locale: 'de_DE', label: 'Deutsch', messages: {} }));
    await expect(language.getByTestId('language-problem')).toHaveText('That language pack was not added: its "locale" is a language tag, such as "fr" or "pt-BR".');
    await chooseFiles(language.getByTestId('language-add'), file('de.json', { locale: 'de', label: 'Deutsch', messages: { core: { 'language.legend': 'Sprache' } } }));
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    language = await you(page);
    await expect(language.locator('legend')).toHaveText(/^Sprache/);
    await expect(language.getByTestId('language-choice').locator('option:checked')).toHaveText('Deutsch (yours)');

    // Removed: no pack left for German, so Kuraa's own English.
    await language.getByTestId('language-remove').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    language = await you(page);
    await expect(language.locator('legend')).toHaveText(/^Language/);
    await expect(language.getByTestId('language-choice').locator('option')).toHaveText(['English', 'Français']);
  } finally {
    await hub.close();
  }
});
