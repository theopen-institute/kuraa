// Themes (decision 0196, step 4): the app's colours and fonts, chosen in Settings › You for this person alone,
// among the host's owner's (a component with no code) and their own, added from a file; every one checked.
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SettingsStore, startHub, type RunningHub } from '../../../core/host/test/kuraa-host.js';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { BUNDLED_FONTS } from '../../../contracts/theme-kit/src/index.js';
import { openSettings } from './settings.js';
import { chooseFiles } from './choose.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const SEPIA = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-sepia', import.meta.url));
const FRAKTUR = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-fraktur', import.meta.url));
const COMPACT = fileURLToPath(new URL('../../../core/host/test/fixtures/acme-compact', import.meta.url));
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
    hosts: { features: [...standardFeatures, ...codeFeatures, ...deviceKinds], manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests], timings: TIMINGS, run: { components: [SEPIA, FRAKTUR, COMPACT] } },
  });
  await hub.hub.create('Notes');
  return hub;
}

/** A token of the page as it is now: what a theme sets, else the app's own. */
// A token as the page has it, its quotes as single ones: WebKit on Linux gives a font's name back in double quotes.
const token = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name).then((v) => v.replace(/"/g, "'"));
/** A list of fonts without its quotes, which each engine writes back its own way (WebKit's double, Chromium's as given). */
const unquoted = (fonts: string) => fonts.replace(/["']/g, '');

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
    expect(unquoted(await token(page, '--serif'))).toBe('Literata, Iowan Old Style, serif');
    // It gives light colours only: in dark, the app's own colours, its fonts still.
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    expect(unquoted(await token(page, '--serif'))).toBe('Literata, Iowan Old Style, serif');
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
    await chooseFiles(theme.getByTestId('theme-from-file'), file('faint.json', { label: 'Faint', light: { warn: '#f3f1ed' } }));
    await expect(theme.getByTestId('theme-problem')).toContainText('That theme was not added: its light "warn" (#f3f1ed) is too close to');
    await chooseFiles(theme.getByTestId('theme-from-file'), file('plum.json', { label: 'Plum', light: { accent: '#7a1f5c' } }));
    await expect(theme.getByTestId('theme-problem')).toBeHidden();
    await expect(choice.locator('option:checked')).toHaveText('Plum (yours)');
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    // Nothing of the host's theme left on the page.
    expect(await token(page, '--bg')).toBe('#fbfaf8');

    // Removed, once asked (0560): kept where Cancel is pressed; then the app's own again, at You.
    await theme.getByTestId('theme-edit').click();
    await page.getByTestId('theme-remove').click();
    await expect(page.getByTestId('ask')).toContainText('Remove the theme “Plum”? This can’t be undone');
    await page.getByTestId('ask').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('theme-editor')).toBeVisible();
    await page.getByTestId('theme-remove').click();
    await page.getByTestId('ask').getByRole('button', { name: 'Remove theme' }).click();
    await expect(page.getByTestId('theme-editor')).toBeHidden();
    await expect(theme).toBeVisible();
    await expect(choice).toHaveValue('');
    await expect.poll(() => token(page, '--accent')).toBe('#2f6f5e');
    await expect(choice.locator('option', { hasText: 'Plum' })).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('a theme based on another (0566): Edit… on a host’s theme makes one of your own based on it, its changes shown and put back, another base taken with them kept, the base kept beside it', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    const choice = theme.getByTestId('theme-choice');
    await choice.selectOption({ label: 'Sepia' });
    await expect(theme.getByTestId('theme-edit-copy')).toHaveAttribute('title', 'Edit a copy of Sepia');
    await theme.getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await expect(editor.getByTestId('theme-editor-base')).toHaveValue('host:acme.sepia');
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('The same as Sepia.');
    await expect(editor.getByTestId('theme-editor-reset-bg')).toBeDisabled();

    // A change, marked and counted; put back to Sepia's by Reset.
    await editor.getByTestId('theme-editor-hex-accent').fill('#8a4b12');
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('One change from Sepia.');
    await expect(editor.getByTestId('theme-editor-hex-accent')).toHaveClass(/theme-editor-given/);
    await editor.getByTestId('theme-editor-hex-bg').fill('#fafafa');
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('2 changes from Sepia.');
    await editor.getByTestId('theme-editor-reset-bg').click();
    await expect(editor.getByTestId('theme-editor-hex-bg')).toHaveValue('#f4ecd8');

    // Based on Kuraa's own instead: the accent kept, Sepia's page gone.
    await editor.getByTestId('theme-editor-base').selectOption({ label: 'Kuraa Default' });
    await expect(editor.getByTestId('theme-editor-hex-accent')).toHaveValue('#8a4b12');
    await expect(editor.getByTestId('theme-editor-hex-bg')).toHaveValue('');
    await expect.poll(() => token(page, '--bg')).toBe('#fbfaf8');
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('One change from Kuraa Default.');
    // Undone: Sepia's again.
    await editor.getByTestId('theme-editor-undo').click();
    await expect(editor.getByTestId('theme-editor-base')).toHaveValue('host:acme.sepia');
    await expect(editor.getByTestId('theme-editor-hex-bg')).toHaveValue('#f4ecd8');

    // Reset all: Sepia all over, its name its own.
    await editor.getByTestId('theme-editor-reset-all').click();
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('The same as Sepia.');
    await expect(editor.getByTestId('theme-editor-name')).toHaveValue('Sepia (copy)');
    await editor.getByTestId('theme-editor-hex-accent').fill('#225588');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();

    // Edited again: its base kept beside it, though its file says nothing of it.
    await expect(choice.locator('option:checked')).toHaveText('Sepia (copy) (yours)');
    await theme.getByTestId('theme-edit').click();
    await expect(editor.getByTestId('theme-editor-base')).toHaveValue('host:acme.sepia');
    await expect(editor.getByTestId('theme-editor-changes')).toHaveText('One change from Sepia.');
  } finally {
    await hub.close();
  }
});

test('a theme made in the theme editor (0212, 0405): the app shown in it as it goes, saved as it changes, a draft while too hard to read (0559), undone, reverted, saved as a file', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');

    // Edit… on Kuraa's own (0566): the editor in a window of its own over Settings (1008), on a theme of one's own based on it.
    await theme.getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await expect(editor).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Theme editor' })).toBeVisible();
    await expect(page.getByTestId('settings-you').getByTestId('theme-editor')).toHaveCount(0);
    // Nothing kept until something is changed.
    await expect(editor.getByTestId('theme-editor-kept')).toHaveCount(0);
    await expect(editor.getByTestId('theme-editor-undo')).toBeDisabled();
    await editor.getByTestId('theme-editor-name').fill('Plum');

    // A colour typed: the app shown in it at once; half a colour is not taken.
    const accent = editor.getByTestId('theme-editor-hex-accent');
    await accent.fill('#7a1');
    await accent.fill('#7a1f');
    await expect(accent).toHaveAttribute('aria-invalid', 'true');
    await accent.fill('#7a1f5c');
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');

    // Dark, edited while the system is light: the app shown in dark meanwhile.
    await editor.getByTestId('theme-editor-scheme-dark').click();
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    expect(await token(page, '--accent')).toBe('#7cc4ad');
    const muted = editor.getByTestId('theme-editor-hex-muted');
    await muted.fill('#333333');
    // Too hard to read: said, pair by pair; saved as a draft (0559), not in use until it can be read.
    await expect(editor.getByTestId('theme-editor-unreadable')).toContainText('Quieter text on Background');
    await expect(editor.getByTestId('theme-editor-held')).toContainText('Saved as a draft, not in use: its dark "muted" (#333333) is too close to "bg"');
    await expect(editor.getByTestId('theme-editor-problem')).toHaveCount(0);
    await editor.getByTestId('theme-editor-reset-muted').click();
    await expect(editor.getByTestId('theme-editor-readable')).toHaveCount(0);
    await expect(muted).toHaveValue('');

    // A document's text (0212, step 2): its size, the same in either scheme, shown as it is moved.
    const range = editor.getByTestId('theme-editor-range-doc-text');
    await range.fill('20');
    await expect.poll(() => token(page, '--doc-text')).toBe('calc(20rem / 16)');
    await expect(editor.getByTestId('theme-editor-size-doc-text')).toContainText('20 px');


    // Saved as it changed: one of yours, chosen, shown in the system's scheme; light alone, as dark gives nothing.
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    await expect(editor).toBeHidden();
    const choice = theme.getByTestId('theme-choice');
    await expect(choice.locator('option:checked')).toHaveText('Plum (yours)');
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    expect(await token(page, '--bg')).toBe('#fbfaf8');
    expect(await token(page, '--doc-text')).toBe('calc(20rem / 16)');

    // Edit…: its own values to start from; reverted, the theme as it was opened.
    await theme.getByTestId('theme-edit').click();
    await expect(editor.getByTestId('theme-editor-name')).toHaveValue('Plum');
    await expect(accent).toHaveValue('#7a1f5c');
    await accent.fill('#225588');
    await expect.poll(() => token(page, '--accent')).toBe('#225588');
    // Meanwhile, the interface's text, corners and spacing (0196, step 13): factors of the page's scale, every size following.
    const probe = () => page.evaluate(() => {
      const el = document.createElement('div');
      el.style.cssText = 'font-size: var(--fs-12); border-radius: var(--r-6); padding: var(--sp-8)';
      document.body.append(el);
      const s = getComputedStyle(el);
      const out = { text: s.fontSize, corner: s.borderTopLeftRadius, padding: s.paddingTop };
      el.remove();
      return out;
    });
    expect(await probe()).toEqual({ text: '12px', corner: '6px', padding: '8px' });
    await editor.getByTestId('theme-editor-range-ui-text').fill('1.25');
    await editor.getByTestId('theme-editor-range-radius').fill('0');
    await editor.getByTestId('theme-editor-range-density').fill('1.25');
    await expect.poll(probe).toEqual({ text: '15px', corner: '0px', padding: '10px' });
    await expect(editor.getByTestId('theme-editor-size-radius')).toContainText('square');
    await expect(editor.getByTestId('theme-editor-size-ui-text')).toContainText('125%');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await editor.getByTestId('theme-editor-revert').click();
    await expect(accent).toHaveValue('#7a1f5c');
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    await expect.poll(probe).toEqual({ text: '12px', corner: '6px', padding: '8px' });
    await expect(editor.getByTestId('theme-editor-revert')).toBeDisabled();
    // Revert undone with ⌘Z (the focus on a button in the editor): the changes back; and redone.
    await editor.getByTestId('theme-editor-undo').focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(accent).toHaveValue('#225588');
    await expect.poll(probe).toEqual({ text: '15px', corner: '0px', padding: '10px' });
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(accent).toHaveValue('#7a1f5c');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    // Left: the theme as saved, every size as it has them.
    await expect.poll(() => token(page, '--accent')).toBe('#7a1f5c');
    await expect.poll(probe).toEqual({ text: '12px', corner: '6px', padding: '8px' });

    // Saved as a file: what Add a theme from a file… takes.
    await theme.getByTestId('theme-edit').click();
    const download = page.waitForEvent('download');
    await editor.getByTestId('theme-editor-save-file').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('plum.json');
    const saved = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'))) as unknown;
    expect(saved).toEqual({ label: 'Plum', light: { accent: '#7a1f5c' }, sizes: { 'doc-text': 20 } });

    // Changed and closed at once, before it could settle: saved still, the same theme of yours, not a second. Escape
    // closes the editor's window alone, then Settings.
    await accent.fill('#225588');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('theme-window')).toHaveCount(0);
    await expect(page.getByTestId('settings-window')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-window')).toHaveCount(0);
    await expect.poll(() => token(page, '--accent')).toBe('#225588');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(choice.locator('option:checked')).toHaveText('Plum (yours)');
    await expect(choice.locator('option', { hasText: 'Plum' })).toHaveCount(1);

    // A host's theme is not yours to change: Edit… keeps a copy of your own, based on it, once something is changed (0566).
    await choice.selectOption({ label: 'Sepia' });
    await theme.getByTestId('theme-edit-copy').click();
    await expect(editor.getByTestId('theme-editor-name')).toHaveValue('Sepia (copy)');
    await expect(editor.getByTestId('theme-editor-hex-bg')).toHaveValue('#f4ecd8');
    await editor.getByTestId('theme-editor-hex-accent').fill('#8a4b12');
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option:checked')).toHaveText('Sepia (copy) (yours)');
    // Opened and left unchanged: nothing more kept.
    await theme.getByTestId('theme-edit').click();
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option', { hasText: 'Sepia (copy)' })).toHaveCount(1);

    // A copy made, then reverted (0409): forgotten, the theme chosen before chosen again, as if nothing had changed.
    await choice.selectOption({ label: 'Sepia' });
    await theme.getByTestId('theme-edit-copy').click();
    await editor.getByTestId('theme-editor-hex-accent').fill('#336699');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await expect(choice.locator('option', { hasText: 'Sepia (copy)' })).toHaveCount(2);
    await editor.getByTestId('theme-editor-revert').click();
    await expect(editor.getByTestId('theme-editor-kept')).toHaveCount(0);
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option:checked')).toHaveText('Sepia');
    await expect(choice.locator('option', { hasText: 'Sepia (copy)' })).toHaveCount(1);
    // A copy of Sepia, changed and undone back to where it started: forgotten too, even left at once.
    await theme.getByTestId('theme-edit-copy').click();
    await editor.getByTestId('theme-editor-name').fill('Passing');
    await expect(editor.getByTestId('theme-editor-hex-accent')).toBeVisible();
    await editor.getByTestId('theme-editor-range-doc-text').fill('22');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await expect(choice.locator('option', { hasText: 'Passing' })).toHaveCount(1);
    // Undone step by step (the name and the size may be one step or two, as close together as they came).
    const undo = editor.getByTestId('theme-editor-undo');
    while (await undo.isEnabled()) await undo.click();
    await expect(editor.getByTestId('theme-editor-revert')).toBeDisabled();
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option', { hasText: 'Passing' })).toHaveCount(0);
    await expect(choice.locator('option:checked')).toHaveText('Sepia');
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');
  } finally {
    await hub.close();
  }
});

test('a document’s font (0274): Kuraa’s bundled faces served and loaded, Kuraa Default’s Inter, Recursive and Literata (0567); the theme’s alone, none chosen over it (0302)', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    // Every face in every style, as the built app serves them: a file missing or not a font loads nothing.
    const styles = ['400 normal', '400 italic', '700 normal', '700 italic'];
    for (const family of BUNDLED_FONTS) {
      for (const s of styles) {
        const [weight, style] = s.split(' ');
        const loaded = await page.evaluate((font) => document.fonts.load(font, 'Kuraa').then((faces) => faces.filter((f) => f.status === 'loaded').length), `${style} ${weight} 16px '${family}'`);
        expect(loaded, `${family} ${s}`).toBeGreaterThan(0);
      }
    }
    // Kuraa Default's (0567): the interface in Inter, a document's text in Recursive at its settings, its title in
    // Literata, its code in Plex Mono, with the system's after each for what it lacks.
    expect(unquoted(await token(page, '--font'))).toBe('Kuraa Face Inter, system-ui, -apple-system, Segoe UI, sans-serif');
    expect(unquoted(await token(page, '--serif'))).toBe('Kuraa Face Recursive, ui-monospace, SF Mono, Menlo, Consolas, monospace');
    // The engines write 0.25 back as .25.
    expect(await token(page, '--serif-axes')).toMatch(/^'MONO' 0?\.25, 'CASL' 0, 'CRSV' 0?\.5$/);
    expect(await token(page, '--serif-weight')).toBe('360');
    expect(unquoted(await token(page, '--title'))).toBe('Kuraa Face Literata, Charter, Iowan Old Style, Palatino Linotype, Georgia, serif');
    expect(unquoted(await token(page, '--mono'))).toMatch(/^Kuraa Face Plex Mono, ui-monospace/);

    // The theme's: no font of one's own chosen over it in Settings › You (0302).
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByTestId('settings-theme')).toBeVisible();
    await expect(page.getByTestId('settings-face')).toHaveCount(0);
    await page.getByTestId('theme-choice').selectOption({ label: 'Sepia' });
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toBe('Literata, Iowan Old Style, serif');
  } finally {
    await hub.close();
  }
});

test('a theme too hard to read saved as a draft (0559): the readable colours kept in use, Done closes, Edit… resumes from the draft; made readable, the draft gone', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Plum');
    await editor.getByTestId('theme-editor-hex-accent').fill('#7a1f5c');
    await editor.getByTestId('theme-editor-scheme-dark').click();
    const muted = editor.getByTestId('theme-editor-hex-muted');
    await muted.fill('#a0a09a');
    type Kept = { theme: { light?: Record<string, string>; dark?: Record<string, string> }; draft?: { dark?: Record<string, string> } };
    const kept = () => page.evaluate(() => (JSON.parse(localStorage.getItem('kuraa:themes') ?? '[]') as Kept[])[0]);
    await expect.poll(async () => (await kept())?.theme.dark?.muted).toBe('#a0a09a');

    // Too hard to read: saved as a draft; the theme in use keeps the colours it could read.
    await muted.fill('#333333');
    await expect(editor.getByTestId('theme-editor-held')).toContainText('Saved as a draft');
    await expect.poll(async () => (await kept())?.draft?.dark?.muted).toBe('#333333');
    expect((await kept())?.theme.dark?.muted).toBe('#a0a09a');
    expect((await kept())?.theme.light?.accent).toBe('#7a1f5c');

    // Done: its window closes, nothing to warn of, Settings beneath as it was; then Settings.
    await page.getByTestId('theme-window-done').click();
    await expect(page.getByTestId('theme-window')).toHaveCount(0);
    await expect(page.getByTestId('settings-theme')).toBeVisible();
    await page.getByTestId('settings-close').click();

    // The theme says it has a draft; Edit… resumes from it.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    await expect(theme.getByTestId('theme-draft')).toContainText('Its latest colours aren’t in use yet: its dark "muted" (#333333)');
    await theme.getByTestId('theme-edit').click();
    await editor.getByTestId('theme-editor-scheme-dark').click();
    await expect(muted).toHaveValue('#333333');
    await expect(editor.getByTestId('theme-editor-held')).toBeVisible();

    // Made readable: in use, the draft gone.
    await muted.fill('#b0b0aa');
    await expect(editor.getByTestId('theme-editor-held')).toHaveCount(0);
    await expect.poll(async () => (await kept())?.theme.dark?.muted).toBe('#b0b0aa');
    expect((await kept())?.draft).toBeUndefined();
    await page.getByTestId('theme-window-done').click();
    await expect(theme.getByTestId('theme-draft')).toHaveCount(0);
  } finally {
    await hub.close();
  }
});

test('light, dark or the system’s (0302): chosen in Settings › You whatever the theme, over the system’s, kept', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    // Chosen from Appearance's menu, a select (1028).
    const schemeChoice = async (c: 'light' | 'dark' | 'system') => {
      await theme.getByTestId('theme-scheme').selectOption(c);
    };
    // The system's to start with: light, as the system is.
    await expect(theme.getByTestId('theme-scheme')).toHaveValue('system');
    expect(await token(page, '--bg')).toBe('#fbfaf8');

    // Dark, the system light: the app's own dark colours, every one, and the page's controls dark too.
    await schemeChoice('dark');
    // The next opening's first screen, before the page's code (1134): in the scheme chosen, not the system's.
    await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('kuraa:first-screen')!) as { scheme: string }).scheme)).toBe('dark');
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    expect(await token(page, '--tok-keyword')).toBe('#d9a3e0');
    expect(await scheme()).toBe('dark');
    // A theme chosen: its dark colours (Sepia gives light alone, so the app's own), its fonts.
    await theme.getByTestId('theme-choice').selectOption({ label: 'Sepia' });
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toBe('Literata, Iowan Old Style, serif');
    expect(await token(page, '--bg')).toBe('#171716');
    // Its editor opened (0563): dark still, the scheme the page is in, though the theme gives light alone; light once picked.
    await theme.getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await expect(editor.getByTestId('theme-editor-scheme-dark')).toHaveAttribute('aria-checked', 'true');
    expect(await token(page, '--bg')).toBe('#171716');
    expect(await scheme()).toBe('dark');
    await editor.getByTestId('theme-editor-scheme-light').click();
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');
    await page.getByTestId('theme-window-done').click();
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    // The page's first screen, before its code runs, is dark too (1134), the system light: the script alone, run on its own page.
    const first = await page.context().newPage();
    await first.route('**/first-screen-test', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/first-screen.js"></script><p>Starting</p>' }));
    await first.goto(`${hub.url}/first-screen-test`);
    expect(await token(first, '--starting-bg')).toBe('#171716');
    await first.close();

    // Light, the system dark: the theme's light.
    await page.emulateMedia({ colorScheme: 'dark' });
    await schemeChoice('light');
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');
    expect(await scheme()).toBe('light');
    // Kept in this browser: so again as the page opens.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');

    // The system's again: dark, as the system is, and following it as it changes.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(theme.getByTestId('theme-scheme')).toHaveValue('light');
    await schemeChoice('system');
    await expect.poll(() => token(page, '--bg')).toBe('#171716');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => token(page, '--bg')).toBe('#f4ecd8');
  } finally {
    await hub.close();
  }
});

test('Kuraa’s faces in the theme editor (0274, step 8): offered beside each font by kind; chosen, the font’s list, shown as it goes and kept', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Reading');
    const serif = editor.getByTestId('theme-editor-face-serif');
    const offered = (f: string) => editor.getByTestId(`theme-editor-face-${f}`).locator('option:not([disabled])').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    // As it starts, Kuraa Default's: Recursive, a little monospaced, the interface in Inter (0567). Every face for a document's text; only the monospaced for its code, only
    // the sans serifs for the app's own words; and another, by name (0407). The list itself shown only for that.
    await expect(serif).toHaveValue('recursive-mono');
    expect(await offered('serif')).toHaveLength(16);
    expect(await offered('mono')).toEqual(['mono', 'atkinson-mono', 'courier-prime', 'dm-mono', 'drafting-mono', 'recursive-mono', '']);
    expect(await offered('font')).toEqual(['system', 'sans', 'atkinson-next', 'inter', 'recursive', '']);
    await expect(editor.getByTestId('theme-editor-face-font')).toHaveValue('inter');
    await expect(editor.getByTestId('theme-editor-font-serif')).toBeHidden();

    // Chosen: the page shown in it at once.
    await serif.selectOption('newsreader');
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa Face Newsreader, Charter, Iowan Old Style/);
    // By name: its list to write, as it is; another, none of Kuraa's.
    await serif.selectOption('');
    await expect(editor.getByTestId('theme-editor-font-serif')).toHaveValue("'Kuraa Face Newsreader', Charter, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif");
    await editor.getByTestId('theme-editor-font-serif').fill('Georgia, serif');
    await expect(serif).toHaveValue('');
    await serif.selectOption('source-serif');
    await expect(editor.getByTestId('theme-editor-font-serif')).toBeHidden();
    await editor.getByTestId('theme-editor-face-font').selectOption('atkinson-next');
    // A title and headings' font (0274, step 8): the text's until one is chosen; any face.
    const title = editor.getByTestId('theme-editor-face-title');
    await expect(title).toHaveValue('text');
    expect(await offered('title')).toHaveLength(17);
    await title.selectOption('inter');
    await title.selectOption('');
    await expect(editor.getByTestId('theme-editor-font-title')).toHaveValue("'Kuraa Face Inter', system-ui, -apple-system, 'Segoe UI', sans-serif");

    // Saved as it changed: the theme's, kept.
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    await expect(editor).toBeHidden();
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa Face Source Serif, /);
    expect(unquoted(await token(page, '--font'))).toMatch(/^Kuraa Face Atkinson Next, system-ui/);
    expect(unquoted(await token(page, '--title'))).toMatch(/^Kuraa Face Inter, system-ui/);
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa Face Source Serif, /);
  } finally {
    await hub.close();
  }
});

/** Whether the page has the font a theme brought, by the app's own name for it, loaded. */
const fraktur = (page: Page) => page.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Kuraa Fraktur' && f.status === 'loaded').length);

test('a host’s theme that brings a font (0212, step 3): loaded from the host, a document drawn in it, the app’s own font not', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('theme-choice').selectOption({ label: 'Fraktur' });
    // A document's fonts name it by the app's own name for it; the interface's are the app's own.
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toBe('Kuraa Fraktur, Iowan Old Style, serif');
    expect(unquoted(await token(page, '--font'))).toBe('Kuraa Face Inter, system-ui, -apple-system, Segoe UI, sans-serif');
    // Loaded from its bytes, which the host served.
    await expect.poll(() => fraktur(page)).toBe(1);
    // Again as the page opens, and gone with the theme.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(() => fraktur(page)).toBe(1);
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('theme-choice').selectOption({ label: 'Kuraa Default' });
    await expect.poll(() => fraktur(page)).toBe(0);
  } finally {
    await hub.close();
  }
});

/** How many fonts by a family the page has loaded, by the app's own name for the fonts a theme brings. */
const loadedAs = (page: Page, family: string) => page.evaluate((f) => [...document.fonts].filter((x) => x.family.replace(/"/g, '') === f && x.status === 'loaded').length, family);

test('one’s own theme with a font (0212, step 3b): added in the editor, kept in this browser, saved and added again as a .zip', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    const choice = theme.getByTestId('theme-choice');
    await theme.getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Blackletter');

    // Not a font, though named like one: refused, saying why.
    await chooseFiles(editor.getByTestId('theme-editor-add-fonts'), { name: 'Fake-Regular.woff2', mimeType: 'font/woff2', buffer: Buffer.from('<svg/>') });
    await expect(editor.getByTestId('theme-editor-font-problem')).toContainText('Fake-Regular.woff2 was not added: it is not a WOFF2, TTF or OTF font');
    // A font: chosen for a document's text, first in its fonts, and the page drawn in it at once.
    await chooseFiles(editor.getByTestId('theme-editor-add-fonts'), join(FRAKTUR, 'fonts/KaTeX_Fraktur-Regular.woff2'));
    await expect(editor.getByTestId('theme-editor-family-0')).toContainText('KaTeX Fraktur');
    await expect(editor.getByTestId('theme-editor-family-0')).toContainText('Regular');
    await expect(editor.getByTestId('theme-editor-font-note')).toHaveText('KaTeX Fraktur added, and chosen for a document’s text.');
    await expect(editor.getByTestId('theme-editor-face-serif')).toHaveValue('brought:KaTeX Fraktur');
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa KaTeX Fraktur, Kuraa Face Recursive, /);
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(1);
    // Not for the app's own words: refused after what was kept, and taken back, it is as kept (1131).
    await editor.getByTestId('theme-editor-face-font').selectOption('');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await editor.getByTestId('theme-editor-font-font').fill('KaTeX Fraktur, sans-serif');
    await expect(editor.getByTestId('theme-editor-problem')).toContainText('may be a document\'s (serif, title, mono) but not the app\'s own (font)');
    // Not saved, so Done stays and says why (0557), until it can be kept.
    await page.getByTestId('theme-window-done').click();
    await expect(page.getByTestId('theme-unsaved')).toContainText('Your theme changes aren’t saved');
    await expect(page.getByTestId('theme-discard')).toBeVisible();
    await editor.getByTestId('theme-editor-font-font').fill('');
    await expect(page.getByTestId('theme-unsaved')).toHaveCount(0);

    // Kept as it changed, with its font, in this browser: there again as the page opens.
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option:checked')).toHaveText('Blackletter (yours)');
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(1);

    // Saved as a file: a .zip of it with its font beside it.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await theme.getByTestId('theme-edit').click();
    await expect(editor.getByTestId('theme-editor-family-0')).toContainText('KaTeX Fraktur');
    const download = page.waitForEvent('download');
    await editor.getByTestId('theme-editor-save-file').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('blackletter.zip');
    const zipPath = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-zip-')), 'blackletter.zip');
    await file.saveAs(zipPath);
    await page.getByTestId('theme-window-done').click();

    // Removed, its font with it; added again from the .zip.
    await theme.getByTestId('theme-edit').click();
    await page.getByTestId('theme-remove').click();
    await page.getByTestId('ask').getByRole('button', { name: 'Remove theme' }).click();
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(0);
    await chooseFiles(theme.getByTestId('theme-from-file'), zipPath);
    await expect(choice.locator('option:checked')).toHaveText('Blackletter (yours)');
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(1);
    // Its JSON alone, without the font it names: refused, saying how to add it.
    const json = { label: 'Bare', fonts: { serif: 'Lit, serif' }, fontFiles: [{ family: 'Lit', file: 'fonts/Lit.woff2' }] };
    await chooseFiles(theme.getByTestId('theme-from-file'), { name: 'bare.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    await expect(theme.getByTestId('theme-problem')).toContainText('it brings fonts: add it as a .zip with them beside its theme.json');
  } finally {
    await hub.close();
  }
});

const TTF = fileURLToPath(new URL('./fixtures/fonts/KaTeX_Fraktur-Regular.ttf', import.meta.url));

test('fonts of one’s own (0274, step 8): a TTF added in the theme editor as it is, the page drawn in it while its theme is shown, kept; let go with its theme', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const theme = page.getByTestId('settings-theme');
    const choice = theme.getByTestId('theme-choice');

    // A TrueType font added: kept as it is, the page drawn in it at once.
    await theme.getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Gothic');
    await chooseFiles(editor.getByTestId('theme-editor-add-fonts'), TTF);
    await expect(editor.getByTestId('theme-editor-family-0')).toContainText('KaTeX Fraktur');
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBeGreaterThan(0);
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    await expect(choice.locator('option:checked')).toHaveText('Gothic (yours)');

    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa KaTeX Fraktur, /);
    // Another theme shown: its font let go, the other theme's drawn.
    await choice.selectOption({ label: 'Sepia' });
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toBe('Literata, Iowan Old Style, serif');
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(0);
    // Its theme shown again, and kept: its file loaded again as the page opens.
    await choice.selectOption({ label: 'Gothic (yours)' });
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa KaTeX Fraktur, /);
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBeGreaterThan(0);

    // Its theme removed: the font no longer drawn; the app's own again.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(choice.locator('option:checked')).toHaveText('Gothic (yours)');
    await theme.getByTestId('theme-edit').click();
    await page.getByTestId('theme-remove').click();
    await page.getByTestId('ask').getByRole('button', { name: 'Remove theme' }).click();
    await expect.poll(async () => unquoted(await token(page, '--serif'))).toMatch(/^Kuraa Face Recursive, /);
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(0);
  } finally {
    await hub.close();
  }
});

const FONTS = fileURLToPath(new URL('../../../core/client/src/fonts', import.meta.url));

/** The faces by a family the page has loaded, each with the characters it is used for. */
const rangesOf = (page: Page, family: string) => page.evaluate((f) => [...document.fonts].filter((x) => x.family.replace(/"/g, '') === f && x.status === 'loaded').map((x) => x.unicodeRange), family);

test('fonts added several at once, dropped, or a folder’s (0407): by family, as the fonts say, a variable font’s static weights left out, a face in pieces each drawn for its own', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Pieces');

    // Several at once, named as Fontsource names its pieces: the family the font says, not its name's first word; one
    // monospaced, chosen for code; two files of one face, each loaded for its own characters.
    await chooseFiles(editor.getByTestId('theme-editor-add-fonts'), [
      join(FONTS, 'atkinson-hyperlegible-mono-latin-700-normal.woff2'),
      join(FONTS, 'atkinson-hyperlegible-mono-latin-ext-700-normal.woff2'),
    ]);
    const family = editor.getByTestId('theme-editor-family-0');
    await expect(family).toContainText('Atkinson Hyperlegible Mono');
    await expect(family).toContainText('Bold · 2 files');
    await expect(editor.getByTestId('theme-editor-face-mono')).toHaveValue('brought:Atkinson Hyperlegible Mono');
    await expect.poll(() => rangesOf(page, 'Kuraa Atkinson Hyperlegible Mono')).toHaveLength(2);
    const ranges = await rangesOf(page, 'Kuraa Atkinson Hyperlegible Mono');
    expect(ranges.every((r) => r && !/^U\+0-10FFFF$/i.test(r))).toBe(true);
    expect(new Set(ranges).size).toBe(2);

    // Dropped: a font and a file that is not one (left out, said nothing of), on the fonts it brings.
    const ttf = readFileSync(TTF).toString('base64');
    await editor.getByTestId('theme-editor-brought').evaluate(async (zone, b64) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'KaTeX_Fraktur-Regular.ttf', { type: 'font/ttf' }));
      data.items.add(new File(['SIL Open Font License'], 'OFL.txt', { type: 'text/plain' }));
      // As the browser sends them: entered, over, dropped (the page's drags, 0426 H4, begin as files enter the window).
      const box = zone.getBoundingClientRect();
      const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
      for (const type of ['dragenter', 'dragover', 'dragover', 'drop']) zone.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, composed: true, ...at }));
    }, ttf);
    await expect(editor.getByTestId('theme-editor-family-1')).toContainText('KaTeX Fraktur');
    await expect(editor.getByTestId('theme-editor-face-serif')).toHaveValue('brought:KaTeX Fraktur');
    await expect(editor.getByTestId('theme-editor-font-problem')).toHaveCount(0);

    // A folder: its variable font taken, chosen for a document's text, the same weights again in static/ left out.
    const folder = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-fonts-')), 'Inter');
    mkdirSync(join(folder, 'static'), { recursive: true });
    copyFileSync(join(FONTS, 'inter-greek-opsz-normal.woff2'), join(folder, 'inter-greek-opsz-normal.woff2'));
    copyFileSync(join(FONTS, 'IBMPlexSerif-Regular-Latin3.woff2'), join(folder, 'static', 'IBMPlexSerif-Regular-Latin3.woff2'));
    writeFileSync(join(folder, 'OFL.txt'), 'SIL Open Font License');
    await chooseFiles(editor.getByTestId('theme-editor-add-font-folder'), folder);
    const inter = editor.getByTestId('theme-editor-family-2');
    await expect(inter).toContainText('Inter');
    await expect(inter).toContainText('100–900');
    await expect(editor.getByTestId('theme-editor-family-3')).toHaveCount(0);
    await expect(editor.getByTestId('theme-editor-font-note')).toHaveText(['Inter added, and chosen for a document’s text.', 'One static font was left out: the variable fonts cover it.']);
    await expect(editor.getByTestId('theme-editor-face-serif')).toHaveValue('brought:Inter');
    // Another chosen in its place: Inter in no list, said so, and the theme kept still, Inter with it (0556).
    await editor.getByTestId('theme-editor-face-serif').selectOption('brought:KaTeX Fraktur');
    await expect(inter).toContainText('not chosen above');
    await expect(editor.getByTestId('theme-editor-problem')).toHaveCount(0);
    const keptTheme = () => page.evaluate(() => (JSON.parse(localStorage.getItem('kuraa:themes') ?? '[]') as { theme: { fonts?: { serif?: string }; fontFiles?: { family: string }[] } }[]).find((t) => t.theme.fontFiles?.length)?.theme);
    await expect.poll(async () => (await keptTheme())?.fonts?.serif).toMatch(/^'KaTeX Fraktur',/);
    expect((await keptTheme())?.fontFiles?.some((f) => f.family === 'Inter')).toBe(true);
    await editor.getByTestId('theme-editor-face-title').selectOption('brought:Inter');
    await expect(inter).not.toContainText('not chosen above');

    // Kept; a family removed with its files and from every list.
    await editor.getByTestId('theme-editor-remove-family-1').click();
    await expect(editor.getByTestId('theme-editor-family-2')).toHaveCount(0);
    // The list it was put first in left: Kuraa Default's Recursive (0567), written out, at its own settings.
    await expect(editor.getByTestId('theme-editor-face-serif')).toHaveValue('recursive');
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
    await page.getByTestId('theme-window-done').click();
    await expect(editor).toBeHidden();
    await expect.poll(async () => unquoted(await token(page, '--mono'))).toMatch(/^Kuraa Atkinson Hyperlegible Mono, /);
    expect(unquoted(await token(page, '--title'))).toMatch(/^Kuraa Inter, /);
    await expect.poll(() => loadedAs(page, 'Kuraa KaTeX Fraktur')).toBe(0);
  } finally {
    await hub.close();
  }
});

/** A plain button's corners on the page, as drawn now: one put there to ask, then taken away. */
const corners = (page: Page) => page.evaluate(() => {
  const b = document.body.appendChild(document.createElement('button'));
  const r = getComputedStyle(b).borderTopLeftRadius;
  b.remove();
  return r;
});

test('a host’s style (0212, step 4): shown only once chosen, said plainly to be full access, kept, and let go', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    // Not shown unasked.
    expect(await corners(page)).toBe('6px');
    expect(await token(page, '--doc-leading')).toBe('1.6');
    await openSettings(page);
    await page.getByTestId('settings-tab-host').click();
    // Its warning behind the (?) beside its heading (0657); Escape closes the tip alone.
    await page.getByTestId('host-styles').getByTestId('help-tip').first().click();
    await expect(page.getByTestId('help-tip-text')).toContainText('can change anything on the page');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('host-style-acme.compact')).toHaveText('Compact');

    await page.getByTestId('settings-tab-you').click();
    const style = page.getByTestId('settings-style');
    await expect(style.getByTestId('style-warning')).toBeHidden();
    await style.getByTestId('style-choice').selectOption({ label: 'Compact' });
    await expect(style.getByTestId('style-description')).toHaveText('Tighter lines and square corners.');
    await expect(style.getByTestId('style-warning')).toContainText('can change anything on the page');
    await expect.poll(() => corners(page)).toBe('0px');
    expect(await token(page, '--doc-leading')).toBe('1.35');
    // A theme's values win over a style's.
    await page.getByTestId('theme-edit-copy').click();
    await page.getByTestId('theme-editor-range-doc-leading').fill('1.8');
    await expect.poll(() => token(page, '--doc-leading')).toBe('1.8');
    // Reverted: the style's again, and the theme it made forgotten (0409).
    await page.getByTestId('theme-editor-revert').click();
    await page.getByTestId('theme-window-done').click();
    await expect.poll(() => token(page, '--doc-leading')).toBe('1.35');
    await expect(page.getByTestId('theme-choice').locator('option', { hasText: '(yours)' })).toHaveCount(0);

    // Kept in this browser: there at once as the page opens.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    expect(await corners(page)).toBe('0px');

    // None: gone.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await style.getByTestId('style-choice').selectOption({ label: 'None' });
    await expect.poll(() => corners(page)).toBe('6px');
    expect(await page.evaluate(() => document.getElementById('kuraa-host-style'))).toBeNull();
  } finally {
    await hub.close();
  }
});

test('a variable face’s axes set in the theme editor (0561): Recursive casual and monospace, Drafting Mono’s weight', async ({ page }) => {
  const hub = await withTheme();
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Owner`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await page.getByTestId('settings-theme').getByTestId('theme-edit-copy').click();
    const editor = page.getByTestId('theme-editor');
    await editor.getByTestId('theme-editor-name').fill('Casual');

    // Recursive for the text: its four axes, as its own; Casual moved, the page drawn so, the weight as the text's.
    // Kuraa Default's text is Recursive already (0567), its sliders shown from the start.
    await expect(editor.getByTestId('theme-editor-axes-serif').locator('label')).toHaveText(['Weight', 'Casual', 'Cursive', 'Monospace']);
    await editor.getByTestId('theme-editor-face-serif').selectOption('recursive');
    const axes = editor.getByTestId('theme-editor-axes-serif');
    await expect(axes.locator('label')).toHaveText(['Weight', 'Casual', 'Cursive', 'Monospace']);
    await expect(axes.getByTestId('theme-editor-axis-serif-CRSV').locator('output')).toHaveText('in italics');
    await axes.getByTestId('theme-editor-axis-range-serif-CASL').fill('1');
    await axes.getByTestId('theme-editor-axis-range-serif-wght').fill('350');
    await expect.poll(() => token(page, '--serif-axes')).toBe("'MONO' 0, 'CASL' 1");
    expect(await token(page, '--serif-weight')).toBe('350');
    await expect(axes.getByTestId('theme-editor-axis-serif-CASL').locator('output')).toHaveText('100%');
    // Put back: the face's own again.
    await axes.getByTestId('theme-editor-axis-reset-serif-CASL').click();
    await expect.poll(() => token(page, '--serif-axes')).toBe("'MONO' 0");

    // Recursive Mono for code: the same family, monospaced; Drafting Mono, its weight alone.
    await editor.getByTestId('theme-editor-face-mono').selectOption('recursive-mono');
    await expect.poll(() => token(page, '--mono-axes')).toBe("'MONO' 1");
    await expect(editor.getByTestId('theme-editor-face-mono')).toHaveValue('recursive-mono');
    await editor.getByTestId('theme-editor-face-mono').selectOption('drafting-mono');
    await expect(editor.getByTestId('theme-editor-axes-mono').locator('label')).toHaveText(['Weight']);
    await expect.poll(() => token(page, '--mono-axes')).toBe('normal');
    expect(unquoted(await token(page, '--mono'))).toMatch(/^Kuraa Face Drafting Mono,/);
    // The app's own words in Recursive: its axes, not its weight.
    await editor.getByTestId('theme-editor-face-font').selectOption('recursive');
    await expect(editor.getByTestId('theme-editor-axes-font').locator('label')).toHaveText(['Casual', 'Cursive', 'Monospace']);
    await expect(editor.getByTestId('theme-editor-kept')).toHaveText('Saved as one of your themes.');
  } finally {
    await hub.close();
  }
});
