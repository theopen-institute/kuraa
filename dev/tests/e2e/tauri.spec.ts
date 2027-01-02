// The Tauri app (decision 0127), as the Electron app is tested (desktop.spec.ts):
// what the shell does, around the web client the browser tests cover (WebKit's
// among them, which is this app's webview on a Mac). It opens a folder and keeps
// what is written, through a reload and quitting; joins a shared host; opens
// folders with the system's dialog, from the page and from its launcher; renders
// with the pandoc and Typst it carries, and saves what it renders where the person
// says; takes the Electron app's flags; shows only its own pages; says how
// updating stands; keeps its preferences where the Electron app keeps them; makes
// you from your name; asks the system's spell checker.
//
// Driven through tauri-app.ts (the build `pnpm --filter @kuraa-writer/tauri build:test`
// makes, which beforeAll makes unless KURAA_TAURI_BUILT=1), on macOS, Windows and
// Linux (where a display is needed: xvfb-run in CI, and in apps/tauri/scripts/test-linux.mjs).
import { expect, test } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { NOTES } from './env.js';
import { APP_PAGES, appLog, connectControl, launchTauri, step, takeRan, TAURI_APP, watchApp, type Launched } from './tauri-app.js';
import { sayWorkspace } from '../../../core/host/test/workspaceSaid.js';

test.describe.configure({ mode: 'serial' });

const ROOT = resolve(import.meta.dirname, '../../..');
const TIMINGS = { flushMs: 300, idleCommitMs: 1000, maxCommitMs: 10_000, dropMs: 1000 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const read = (dir: string, file = 'notes.md') => readFileSync(join(dir, file), 'utf8');

test.beforeAll(() => {
  test.setTimeout(20 * 60_000);
  if (process.env.KURAA_TAURI_BUILT !== '1') execFileSync('pnpm', ['--filter', '@kuraa-writer/tauri', 'build:test'], { cwd: ROOT, stdio: 'inherit' });
});

/** A repository with notes.md; `shared`: a workspace shared between devices (as inviting someone makes it), which syncs. */
function makeRepo(shared = false): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-tauri-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Desk Top');
  git(dir, 'config', 'user.email', 'desk@example.org');
  if (shared) {
    sayWorkspace(dir, { workspace: randomBytes(16).toString('hex') });
    sayWorkspace(dir, { secret: randomBytes(32).toString('hex') });
  }
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

// What the page is asked, in its own terms: elements by test id, controls by their labels.
const PRELUDE = `
  const $t = (id) => document.querySelector('[data-testid="' + id + '"]');
  const byText = (selector, text) => [...document.querySelectorAll(selector)].find((e) => e.textContent.trim() === text);
  const byLabel = (text) => { const l = [...document.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(text)); return l ? (l.control ?? l.querySelector('input, select, textarea')) : null; };
  const shown = (e) => !!e && e.getClientRects().length > 0;
`;
const inPage = (body: string) => `(async () => { ${PRELUDE} ${body} })()`;

/** Click an element (by test id) once it is there. */
async function click(app: Launched, testid: string, timeout?: number): Promise<void> {
  await app.waitFor(inPage(`const e = $t(${JSON.stringify(testid)}); if (!shown(e)) return false; e.click(); return true;`), { timeout });
}

/** Click a button by its text once it is there. */
async function clickButton(app: Launched, text: string, within = 'body'): Promise<void> {
  await app.waitFor(inPage(`const e = byText(${JSON.stringify(`${within} button`)}, ${JSON.stringify(text)}); if (!shown(e)) return false; e.click(); return true;`));
}

/** A button of the launcher (the app's own page), once it shows: the window says its address as it starts going there. */
async function clickLauncher(app: Launched, id: string): Promise<void> {
  await app.waitFor(`(() => { const b = (location.protocol === 'tauri:' || location.hostname === 'tauri.localhost') && document.getElementById(${JSON.stringify(id)}); if (!b) return false; b.click(); return true; })()`);
}

const textOf = (app: Launched, testid: string) => app.evaluate<string>(inPage(`return $t(${JSON.stringify(testid)})?.textContent ?? '';`));

async function pressEscape(app: Launched): Promise<void> {
  await app.evaluate(`(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })), true`);
}

async function openNotes(app: Launched): Promise<void> {
  // Mostly the page's first load: on a busy Windows runner, over 15 s (joining a host, the page blank until then).
  await click(app, 'file:notes.md', 30_000);
  // Connected given as long: the file's first test, on a fresh macOS runner (0.27.1's candidate), showed the text at
  // once but said Connected only just after 20 s (it showed it as the wait gave up): late, not lost.
  await app.waitFor(inPage(`return shown($t('editor')) && ($t('status')?.textContent ?? '').includes('Connected');`), { timeout: 40_000 });
}

/** Settings, at You: the gear beside the workspace's name (0590; the name's menu's Settings… before, 0770), You clicked to be sure it is open. */
async function openSettings(app: Launched): Promise<void> {
  // The gear pressed again while Settings has not opened: on a busy Windows runner a first click can come before the
  // header listens.
  for (let tries = 1; ; tries++) {
    await click(app, 'sidebar-settings');
    try {
      await click(app, 'settings-tab-you', 5_000);
      return;
    } catch (e) {
      if (tries >= 4) throw e;
    }
  }
}

/** Type at the end of the paragraph that has `paragraph` in it, as the system would put typed text in. */
async function typeAtEnd(app: Launched, paragraph: string, text: string, window?: string): Promise<void> {
  // Its text may show a moment after the editor says it is connected.
  await app.waitFor(inPage(`return [...document.querySelectorAll('[data-testid="editor"] p')].some((p) => p.textContent.includes(${JSON.stringify(paragraph)}));`), { window });
  await app.evaluate(
    inPage(`
      const p = [...document.querySelectorAll('[data-testid="editor"] p')].find((p) => p.textContent.includes(${JSON.stringify(paragraph)}));
      if (!p) throw new Error('no paragraph with ${paragraph}');
      p.closest('[contenteditable="true"]').focus();
      const r = document.createRange();
      r.selectNodeContents(p);
      r.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      // ProseMirror reads a moved caret from selectionchange a moment later.
      await new Promise((d) => setTimeout(d, 150));
      document.execCommand('insertText', false, ${JSON.stringify(text)});
      return true;
    `),
    window,
  );
}

// A test that fails carries what every app it ran said, and each one's log (0145: what failed on Windows could only be
// read so, from the runner's report).
// eslint-disable-next-line no-empty-pattern -- Playwright passes fixtures first: none wanted here.
test.afterEach(async ({}, info) => {
  const ran = takeRan();
  if (info.status === info.expectedStatus) return;
  for (const r of ran) {
    await info.attach(`${r.label}: what it said`, { body: r.said() || '(nothing heard)', contentType: 'text/plain' });
    await info.attach(`${r.label}: its log`, { body: appLog(r.data), contentType: 'text/plain' });
  }
});

test('opens a local folder, edits and commits; a reload keeps the connection; quitting commits what is pending', async () => {
  const dir = makeRepo();
  // A long flush interval keeps the last edit pending when the app quits.
  const app = await launchTauri({ args: ['--open', dir], timings: { flushMs: 1500, idleCommitMs: 2500, maxCommitMs: 20_000, dropMs: 1000 } });
  let quit = false;
  try {
    await openNotes(app);
    // The window's title is the page's.
    await expect.poll(() => app.title()).toBe(`Field notes · ${basename(dir)} · Kuraa`);
    // Its connection is not in its address (taken from it at once), and a reload keeps it.
    expect(await app.url()).not.toContain('token');
    expect(await app.url()).not.toContain('kuraa-config');
    await app.evaluate(`(window.__beforeReload = true)`);
    await app.menu('reload');
    await app.waitFor(`!window.__beforeReload && document.readyState === 'complete'`);
    await openNotes(app);
    // Back on the window's first page (a mouse's back button, a Backspace the page did not catch, or reloaded there): the starting
    // page, which shows the workspaces again rather than saying "Opening your workspaces…" for good. Loaded here, not by
    // history.back(): WebKit need not keep an entry for the page before one the shell navigated to (CI's macOS did not).
    await app.evaluate(`(window.__beforeBack = true, setTimeout(() => location.assign('${APP_PAGES}starting.html'), 50), true)`);
    await app.waitFor(`!window.__beforeBack && location.protocol === 'http:' && document.readyState === 'complete'`, { timeout: 20_000 });
    await openNotes(app);
    await expect.poll(() => app.output()).toContain('[tauri] the window went back to the starting page');

    // The app manages this host: Settings has your name (git's) and no host or access code.
    await openSettings(app);
    await click(app, 'settings-tab-you');
    await app.waitFor(inPage(`return byLabel('Your name')?.value === 'Desk Top';`));
    expect(await app.evaluate(inPage(`return byLabel('Host address') === null;`))).toBe(true);
    await click(app, 'settings-tab-host');
    await app.waitFor(inPage(`return shown($t('preferences'));`));
    await pressEscape(app);

    // Edit and commit.
    await typeAtEnd(app, 'The tide', ' Desktop edit.');
    await expect.poll(() => read(dir), { timeout: 10_000 }).toContain('when we arrived. Desktop edit.');
    await expect.poll(() => git(dir, 'show', 'HEAD:notes.md'), { timeout: 15_000 }).toContain('Desktop edit.');

    // Another program edits the file: the editor shows it.
    writeFileSync(join(dir, 'notes.md'), read(dir).replace('Light rain all morning.', 'Heavy rain all morning.'));
    await app.waitFor(inPage(`return $t('editor').textContent.includes('Heavy rain all morning.');`));

    // Typed just before quitting: written and committed as it quits.
    await typeAtEnd(app, 'Mateus', ' Last words.');
    await app.quit();
    quit = true;
    expect(read(dir)).toContain('Last words.');
    expect(git(dir, 'status', '--porcelain', '--', 'notes.md')).toBe('');
    // What the hub said, it kept in its log too, with the app's data.
    expect(app.output()).toContain('[desktop] hub http://127.0.0.1:');
  } finally {
    if (!quit) await app.quit();
  }
});

test('closing the window quits, saying so, with the last edits saved (0131)', async () => {
  const dir = makeRepo();
  // No commit before quitting: closing commits the last edits.
  const app = await launchTauri({ args: ['--open', dir], timings: { flushMs: 300, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 } });
  try {
    await openNotes(app);
    await typeAtEnd(app, 'Light rain', ' Typed just before closing.');
    await expect.poll(() => read(dir), { timeout: 10_000 }).toContain('Typed just before closing.');
    // Not committed yet (the host's own commit as it opens the folder, 0208, aside): closing commits it.
    expect(git(dir, 'show', 'HEAD:notes.md')).not.toContain('Typed just before closing.');
    // The window closed (its close button), not Quit: the app quits all the same, the window saying so meanwhile.
    await app.close();
  } finally {
    await app.quit();
  }
  expect(app.output()).toContain('[tauri] closing: the window says so');
  expect(git(dir, 'status', '--porcelain', '--', 'notes.md')).toBe('');
  expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Typed just before closing.');
});

test('kept in the menu bar, closing the window hides it: the hub runs on, at the port and code it keeps, and Quit still saves (0244)', async () => {
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const dir = makeRepo();
  const timings = { flushMs: 300, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 };
  const hubOf = async (app: Launched) => new URL(await app.url()).port;
  const kept = () => JSON.parse(readFileSync(join(data, 'hub-address.json'), 'utf8')) as { port: number; token: string };
  let app = await launchTauri({ args: ['--open', dir], timings, data });
  let port: string;
  try {
    await openNotes(app);
    // The hub's address, kept with the app's data: the port the window shows it at, and a code for this user alone.
    port = await hubOf(app);
    expect(String(kept().port)).toBe(port);
    await app.menu('keep');
    expect(JSON.parse(readFileSync(join(data, 'menu-bar.json'), 'utf8'))).toEqual({ keep: true });
    await typeAtEnd(app, 'Light rain', ' Typed before the window closed.');
    await expect.poll(() => read(dir), { timeout: 10_000 }).toContain('Typed before the window closed.');
    // The close button: the window hidden, the app and its hub running on (not quitting, nothing said of closing).
    await app.closeWindow();
    await new Promise((done) => setTimeout(done, 1500));
    expect(app.process.exitCode).toBeNull();
    expect(app.output()).not.toContain('[tauri] closing');
    const res = await fetch(`http://127.0.0.1:${port}/hub/api/workspaces`, { headers: { authorization: `Bearer ${kept().token}` } });
    expect(res.status).toBe(200);
    // Not committed yet: Quit commits it, as ever.
    expect(git(dir, 'show', 'HEAD:notes.md')).not.toContain('Typed before the window closed.');
  } finally {
    await app.quit();
  }
  expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Typed before the window closed.');

  // Started again: the same port and code; still kept. Kept no longer, closing the window quits once more.
  const { token } = kept();
  app = await launchTauri({ args: ['--open', dir], timings, data });
  try {
    await openNotes(app);
    expect(await hubOf(app)).toBe(port);
    expect(kept()).toEqual({ port: Number(port), token });
    await app.menu('keep');
    expect(JSON.parse(readFileSync(join(data, 'menu-bar.json'), 'utf8'))).toEqual({ keep: false });
    await app.close();
  } finally {
    await app.quit();
  }
  expect(app.output()).toContain('[tauri] closing: the window says so');
});

test('joins a shared host without starting one, showing its own pages', async () => {
  const dir = makeRepo();
  const host: RunningHost = await startHost({ features: standardFeatures, manifests: standardManifests, dir, port: 0, host: '127.0.0.1', staticDir: join(ROOT, 'apps/web/dist'), timings: TIMINGS });
  try {
    const app = await launchTauri({ args: ['--join', host.url, '--token', host.token] });
    try {
      await openNotes(app);
      expect(new URL(await app.url()).origin).toBe(host.url);
      await expect.poll(() => app.title()).toBe(`Field notes · ${basename(dir)} · Kuraa`);
      await typeAtEnd(app, 'Light rain', ' Joined from the desktop.');
      await expect.poll(() => read(dir), { timeout: 10_000 }).toContain('Light rain all morning. Joined from the desktop.');
      // Joined, not managed: Settings shows the host and access code.
      await openSettings(app);
      await click(app, 'settings-tab-you');
      await app.waitFor(inPage(`return byLabel('Host address')?.value === ${JSON.stringify(host.url)};`));
      await pressEscape(app);
      // Its page is not this app's code: it may not pick folders, or restart the app. No page joins elsewhere: the
      // bridge has no join (0311).
      expect(await app.evaluate(`typeof window.kuraa.chooseFolder`)).toBe('undefined');
      expect(await app.evaluate(`typeof window.kuraa.join`)).toBe('undefined');
      expect(app.output()).not.toContain('[desktop] hub http');
    } finally {
      await app.quit();
    }
  } finally {
    await host.close();
  }
});

test('opens folders with the system’s dialog: from the page, from the menu, and from the launcher', async () => {
  const plain = mkdtempSync(join(tmpdir(), 'kuraa-plain-'));
  writeFileSync(join(plain, 'notes.md'), NOTES);
  const app = await launchTauri({ timings: TIMINGS });
  try {
    // It starts with its workspaces: none yet.
    await app.waitFor(inPage(`return ($t('no-workspace')?.textContent ?? '').includes('No workspaces yet');`), { timeout: 20_000 });
    // Open a folder…: the folder from the system's dialog, then the page asks, as in a browser (decision 0047).
    await app.answerFolder(plain);
    await clickButton(app, 'Open a folder…');
    await app.waitFor(inPage(`return ($t('ask')?.textContent ?? '').includes(${JSON.stringify(`Use “${basename(plain)}” as a workspace?`)});`));
    await clickButton(app, 'Use this folder', '[data-testid="ask"]');
    await openNotes(app);
    await app.waitFor(inPage(`return $t('workspace-name')?.textContent.trim() === ${JSON.stringify(basename(plain))};`));
    expect(git(plain, 'log', '--format=%s')).toBe('Initialise workspace');
    await typeAtEnd(app, 'Light rain', ' Opened with the dialog.');
    await expect.poll(() => read(plain), { timeout: 10_000 }).toContain('Opened with the dialog.');

    // File › Add a workspace… (0487): the page's dialog, its existing folder chosen with the system's dialog.
    const repo = makeRepo();
    await app.answerFolder(repo);
    await app.menu('kuraa:core:add-workspace');
    await click(app, 'add-workspace-folder');
    await click(app, 'add-workspace-submit');
    await app.waitFor(inPage(`return $t('workspace-name')?.textContent.trim() === ${JSON.stringify(basename(repo))};`));

    // Leaving goes to the launcher, this app's hub stopped; its Open folder… asks with the system's own question.
    await app.evaluate(`window.kuraa.leave(), true`);
    await expect.poll(() => app.url()).toBe(`${APP_PAGES}launcher.html`);
    await expect.poll(() => app.title()).toBe('Kuraa');
    const another = mkdtempSync(join(tmpdir(), 'kuraa-plain-'));
    writeFileSync(join(another, 'notes.md'), NOTES);
    await app.answerFolder(another);
    await app.answerConfirm(`Use “${basename(another)}”`, true);
    await clickLauncher(app, 'open');
    await openNotes(app);
    expect(await app.asked()).toContain(`Use “${basename(another)}” as a workspace?`);
    await app.waitFor(inPage(`return $t('workspace-name')?.textContent.trim() === ${JSON.stringify(basename(another))};`));
    expect(git(another, 'log', '--format=%s')).toBe('Initialise workspace');
    // Declined: nothing is added, and the launcher stays.
    await app.evaluate(`window.kuraa.leave(), true`);
    await expect.poll(() => app.url()).toBe(`${APP_PAGES}launcher.html`);
    const declined = mkdtempSync(join(tmpdir(), 'kuraa-plain-'));
    await app.answerFolder(declined);
    await app.answerConfirm(`Use “${basename(declined)}”`, false);
    await clickLauncher(app, 'open');
    await expect.poll(async () => (await app.asked()).includes(`Use “${basename(declined)}” as a workspace?`)).toBe(true);
    expect(existsSync(join(declined, '.git'))).toBe(false);
    expect(await app.url()).toBe(`${APP_PAGES}launcher.html`);
    // Your workspaces, from the launcher: all three.
    await clickLauncher(app, 'home');
    // The workspaces' menu, opened again should anything have closed it meanwhile (the window losing the focus).
    await click(app, 'workspace-switcher');
    for (const d of [plain, repo, another]) {
      await app.waitFor(inPage(`if (!$t('context-menu')) $t('workspace-switcher')?.click(); return document.body.textContent.includes(${JSON.stringify(basename(d))});`));
    }
  } finally {
    await app.quit();
  }
});

test('renders after downloading pandoc when first needed, and saves what it renders where the person says', async () => {
  const dir = makeRepo();
  // Nothing on this computer yet: the cache pointed at an empty folder (the app carries no pandoc: 0135).
  const cache = mkdtempSync(join(tmpdir(), 'kuraa-no-render-tools-'));
  const app = await launchTauri({ args: ['--open', dir, '--engine', 'none'], timings: TIMINGS, env: { KURAA_RENDER_TOOLS: cache } });
  try {
    await openNotes(app);
    await click(app, 'document-menu-button');
    await click(app, 'menu-export');
    // The render says it needs pandoc, and offers to download it; once downloaded (checked), it renders.
    await app.waitFor(inPage(`return ($t('render-download-tool')?.textContent ?? '').startsWith('Download pandoc');`), { timeout: 30_000 });
    await click(app, 'render-download-tool');
    await app.waitFor(inPage(`return ($t('render-status')?.textContent ?? '').includes('Rendered to HTML.');`), { timeout: 120_000 });
    expect(existsSync(join(cache, 'pandoc-3.14', 'pandoc.wasm'))).toBe(true);
    // Shown in a sandboxed frame (no script of the page's reaches it): what it was given.
    await app.waitFor(inPage(`return ($t('render-frame')?.srcdoc ?? '').includes('Field notes');`));
    // Saved as HTML…: the system's save dialog says where (answered here), and the file is there.
    const saved = join(mkdtempSync(join(tmpdir(), 'kuraa-saved-')), 'notes.html');
    await app.answerSave(saved);
    await click(app, 'save-html');
    await expect.poll(() => existsSync(saved), { timeout: 30_000 }).toBe(true);
    expect(readFileSync(saved, 'utf8')).toContain('Field notes');
  } finally {
    await app.quit();
  }
});

test('saves two downloads asked for at once, each where the person says, and none where they cancel (0446)', async () => {
  // On Windows too: WebView2, as Chromium, holds a page's second download begun with no click since the first behind a
  // question of its own (multiple automatic downloads), which the app answers (desktop.rs, on_permission_request).
  const dir = makeRepo();
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const app = await launchTauri({ args: ['--open', dir, '--engine', 'none'], timings: TIMINGS, data });
  try {
    await openNotes(app);
    // Each taken in, then asked where in turn, neither lost. (Asked by a dialog while the webview waited, a second
    // download re-entered the first's handler and the app aborted, 2026-12-06.)
    const both = mkdtempSync(join(tmpdir(), 'kuraa-saved-two-'));
    await app.answerSave(join(both, 'one.txt'));
    await app.answerSave(join(both, 'two.txt'));
    // Each download begun once the app has taken in the one before. In WebKit a link's download is a navigation until
    // the app has made it a download, and one begun meanwhile takes its place: the first lost, unsaid. That takes a
    // moment here, but on a busy runner half a second was not enough (the page's two timers half a second apart ran
    // together, and the cancel below took the one download left, 2026-12-08).
    const stamp = Date.now();
    const download = async (files: [string, string][]) => {
      for (const [name, text] of files) {
        await app.evaluate(`(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([${JSON.stringify(text)}])); a.download = ${JSON.stringify(name)}; document.body.append(a); a.click(); a.remove(); return true; })()`);
        await expect.poll(() => app.output(), { timeout: 30_000 }).toContain(`[tauri] taking in a download: ${name}`);
      }
    };
    // Names of their own: the webview numbers one the Downloads folder already has.
    await download([[`a-${stamp}.txt`, 'first'], [`b-${stamp}.txt`, 'second']]);
    await expect.poll(() => ['one.txt', 'two.txt'].filter((f) => existsSync(join(both, f))).length, { timeout: 30_000 }).toBe(2);
    expect(['one.txt', 'two.txt'].map((f) => readFileSync(join(both, f), 'utf8')).sort()).toEqual(['first', 'second']);
    // One of two cancelled (whichever finishes first: the same bytes, so either), the other saved: nothing more saved,
    // and neither left where they were taken in.
    const names = [`c-${stamp}.txt`, `d-${stamp}.txt`];
    await app.answerSave(null);
    await app.answerSave(join(both, 'three.txt'));
    await download(names.map((n) => [n, 'third'] as [string, string]));
    await expect.poll(() => existsSync(join(both, 'three.txt')), { timeout: 30_000 }).toBe(true);
    expect(readFileSync(join(both, 'three.txt'), 'utf8')).toBe('third');
    // Taken in where only this person reads them (0972): with the app's data given, in that folder.
    const takenIn = join(data, 'downloads');
    const left = () => {
      try {
        return readdirSync(takenIn, { recursive: true }).map((p) => basename(String(p)));
      } catch {
        return [];
      }
    };
    await expect.poll(() => left().filter((f) => names.includes(f)), { timeout: 30_000 }).toEqual([]);
    expect(readdirSync(both).sort()).toEqual(['one.txt', 'three.txt', 'two.txt']);
  } finally {
    await app.quit();
  }
});

test('flags set what runs; --format turns nothing off (0201); the window shows only the app', async () => {
  const dir = makeRepo();
  writeFileSync(join(dir, 'analysis.Rmd'), '# Analysis\n\n```{r}\n1 + 1\n```\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'An R Markdown file');
  const app = await launchTauri({ args: ['--open', dir, '--engine', 'none', '--format', 'pandoc-markdown', '--format', 'text'], timings: TIMINGS });
  try {
    // R Markdown stays on, whatever --format says: the file opens as R Markdown; nothing runs.
    await click(app, 'file:analysis.Rmd');
    await app.waitFor(inPage(`return !!$t('editor') && !$t('editor').classList.contains('editor-lines');`));
    await click(app, 'document-menu-button');
    expect(await app.evaluate(inPage(`return $t('r-state') === null;`))).toBe(true);
    await pressEscape(app);

    // A page cannot take the window elsewhere, or open another.
    const home = await app.url();
    await app.evaluate(`(location.href = 'file:///etc/hosts'), true`);
    await new Promise((r) => setTimeout(r, 500));
    expect(await app.url()).toBe(home);
    expect(await app.evaluate(`window.open('file:///etc/hosts') === null`)).toBe(true);
    expect(await app.windows()).toEqual(['main']);
    // Out of sight while testing: no window was shown.
    if (!process.env.KURAA_SHOW_WINDOWS) expect(await app.visible()).toBe(false);
  } finally {
    await app.quit();
  }
});

test('updates: Check for Updates… says this copy does not update itself; a ready update shows Restart now and its release notes', async () => {
  const dir = makeRepo();
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  try {
    await openNotes(app);
    await app.menu('updates');
    await expect.poll(() => app.windows()).toContain('updates');
    await app.waitFor(`document.getElementById('message')?.textContent === 'This copy of Kuraa does not update itself (built without a place to look for updates (KURAA_UPDATES)).'`, { window: 'updates' });
    expect(await app.evaluate(`document.getElementById('bar').hidden`, 'updates')).toBe(true);
    expect(await app.evaluate(`document.getElementById('notes').hidden`, 'updates')).toBe(true);
    // A release that says where its notes are, ready (as updates.rs tells the window): Release Notes beside its buttons (0143).
    await app.evaluate(`window.__kuraaUpdates({ kind: 'ready', version: '9.9.9', notes: 'https://example.com/notes' }), true`, 'updates');
    await app.waitFor(`!document.getElementById('notes').hidden && document.getElementById('notes').textContent === 'Release Notes'`, { window: 'updates' });
    // The window fits its page, not scrolled: its buttons all in view (on macOS 27 it was a title bar short).
    await app.waitFor(`innerHeight >= Math.ceil(document.getElementById('main').getBoundingClientRect().height) && scrollY === 0`, { window: 'updates' });
    // A release with its notes (0262): shown in the window, made safe; the link beside the buttons is to their page.
    await app.evaluate(`window.__kuraaUpdates({ kind: 'ready', version: '9.9.9', notes: 'https://example.com/notes', text: '## New\\n\\n- Kept in the menu bar\\n\\n<img src=x onerror=alert(1)>' }), true`, 'updates');
    await app.waitFor(`!document.getElementById('whatsnew').hidden && document.getElementById('whatsnew').querySelector('h2')?.textContent === 'New'`, { window: 'updates' });
    expect(await app.evaluate(`document.getElementById('whatsnew').querySelector('img') === null && document.getElementById('notes').textContent`, 'updates')).toBe('View on GitHub');
    await app.waitFor(`innerHeight >= Math.ceil(document.getElementById('main').getBoundingClientRect().height) && scrollY === 0`, { window: 'updates' });
    await app.evaluate(`window.__kuraaUpdates({ kind: 'off', why: '' }), true`, 'updates');
    // OK closes it.
    // Pressed a moment later: the window it closes would not answer.
    await app.evaluate(`setTimeout(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'OK').click(), 50), true`, 'updates');
    await expect.poll(() => app.windows()).toEqual(['main']);
    // An update downloaded (as updates.rs tells the page): the page says so, with Restart now and its release notes (0143).
    await app.emit('update-ready', { version: '9.9.9', notes: 'https://example.com/notes' });
    await app.waitFor(inPage(`return ($t('notice')?.textContent ?? '').includes('Kuraa 9.9.9 is ready');`));
    expect((await textOf(app, 'update-restart')).trim()).toBe('Restart now');
    expect((await textOf(app, 'update-notes')).trim()).toBe('Release notes');
    // With its notes (0262): Release notes shows them in the app, with the release's page and Restart now beside them.
    await app.emit('update-ready', { version: '9.9.10', notes: 'https://example.com/notes', text: '## Update every device\n\n- Kept in the menu bar' });
    await app.waitFor(inPage(`return ($t('notice')?.textContent ?? '').includes('Kuraa 9.9.10 is ready');`));
    await click(app, 'update-notes');
    await app.waitFor(inPage(`return ($t('release-notes')?.querySelector('h2')?.textContent ?? '') === 'What’s new in Kuraa 9.9.10';`));
    expect(await app.evaluate<string>(inPage(`return $t('release-notes').querySelector('.release-notes-body h2')?.textContent ?? '';`))).toBe('Update every device');
    expect((await textOf(app, 'release-notes-page')).trim()).toBe('View on GitHub');
    expect((await textOf(app, 'release-notes-restart')).trim()).toBe('Restart now');
    await app.evaluate(inPage(`[...$t('release-notes').querySelectorAll('button')].find((b) => b.textContent.trim() === 'Close').click(); return true;`));
    await app.waitFor(inPage(`return !$t('release-notes');`));
    // A newer one downloaded since (0296): said again, with its notes and those of each release since the version running, newest first.
    await app.emit('update-ready', {
      version: '9.9.12',
      notes: 'https://example.com/v9.9.12',
      text: '- Twelve',
      earlier: [{ version: '9.9.11', notes: 'https://example.com/v9.9.11', text: '## Update every device\n\n- Eleven' }, { version: '9.9.10', notes: null, text: '- Ten' }],
    });
    await app.waitFor(inPage(`return ($t('notice')?.textContent ?? '').includes('Kuraa 9.9.12 is ready');`));
    await click(app, 'update-notes');
    await app.waitFor(inPage(`return ($t('release-notes')?.querySelector('h2')?.textContent ?? '') === 'What’s new in Kuraa 9.9.10 to 9.9.12';`));
    expect(await app.evaluate<string[]>(inPage(`return [...$t('release-notes').querySelectorAll('.release-notes-version')].map((h) => h.textContent.trim());`))).toEqual(['Kuraa 9.9.12', 'Kuraa 9.9.11', 'Kuraa 9.9.10']);
    expect(await app.evaluate<string>(inPage(`return $t('release-notes').querySelector('[data-version="9.9.11"] h2:not(.release-notes-version)')?.textContent ?? '';`))).toBe('Update every device');
  } finally {
    await app.quit();
  }
});

test('⌘W closes the tab in the main window, and the focused window elsewhere; Close Window closes the focused window (0444)', async () => {
  const dir = makeRepo();
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  // notes.md's tab, as the page has it (the strip drawn only while there are several).
  const notesTab = () => app.evaluate<boolean>(inPage(`return !!$t('tab:notes.md');`));
  try {
    await openNotes(app);
    expect(await notesTab()).toBe(true);
    // ⌘W (File › Close this tab's keys) with Updates focused: Updates closes, and the main window keeps its tab.
    await app.menu('updates');
    await expect.poll(() => app.windows()).toContain('updates');
    await app.menu('kuraa:core:close-tab', { focused: 'updates' });
    await expect.poll(() => app.windows()).toEqual(['main']);
    expect(await notesTab()).toBe(true);
    // Close Window (⇧⌘W) with Updates focused: Updates closes, not the main window.
    await app.menu('updates');
    await expect.poll(() => app.windows()).toContain('updates');
    await app.menu('close-window', { focused: 'updates' });
    await expect.poll(() => app.windows()).toEqual(['main']);
    expect(await notesTab()).toBe(true);
    // ⌘W in the main window: its tab closes, and the window stays.
    await app.menu('kuraa:core:close-tab', { focused: 'main' });
    await expect.poll(() => notesTab()).toBe(false);
    expect(await app.windows()).toEqual(['main']);
  } finally {
    await app.quit();
  }
});

test('a document’s own window is opened again as the app next starts, showing what it last showed; one closed is not (1137)', async () => {
  const dir = makeRepo();
  const args = ['--open', dir];
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  let app = await launchTauri({ args, data, timings: TIMINGS });
  const own = async () => (await app.windows()).filter((w) => w.startsWith('window-'));
  /** Open notes.md in a window of its own, from its row's menu, as the app draws it. */
  const openWindow = async () => {
    const before = (await own()).length;
    // Asked for again where it has gone: a menu closes as its window loses the focus, which the window opened before this
    // one takes only after it is there (on Windows).
    await app.waitFor(inPage(`
      const e = $t('context:open-window');
      if (shown(e)) { e.click(); return true; }
      $t('file:notes.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 }));
      return false;`));
    await expect.poll(async () => (await own()).length).toBe(before + 1);
  };
  let quit = false;
  try {
    await openNotes(app);
    await openWindow();
    await openWindow();
    const [gone, kept] = await own();
    await app.menu('close-window', { focused: gone! });
    await expect.poll(own).toEqual([kept]);
    await app.quit();
    quit = true;
    app = await launchTauri({ args, data, timings: TIMINGS });
    quit = false;
    await expect.poll(own, { timeout: 30_000 }).toHaveLength(1);
    const [again] = await own();
    // Waited for so, as a script given to a page that is still loading is never answered.
    await app.waitFor(inPage(`return !!$t('editor')?.textContent.includes('The tide');`), { timeout: 40_000, window: again });
  } finally {
    if (!quit) await app.quit();
  }
});

test('two windows write in one document: each shows what the other types, both are kept, and Undo takes back a window’s own (1016)', async () => {
  const dir = makeRepo();
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  try {
    await openNotes(app);
    await app.waitFor(inPage(`
      const e = $t('context:open-window');
      if (shown(e)) { e.click(); return true; }
      $t('file:notes.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 }));
      return false;`));
    await expect.poll(async () => (await app.windows()).some((w) => w.startsWith('window-'))).toBe(true);
    const own = (await app.windows()).find((w) => w.startsWith('window-'))!;
    await app.waitFor(inPage(`return ($t('status')?.textContent ?? '').includes('Connected') && !!$t('editor')?.textContent.includes('The tide');`), { timeout: 40_000, window: own });
    // The paragraph's own text: a button over the text (Comment) is in the editor too, in whichever window shows it.
    const text = (window?: string) => app.evaluate<string>(inPage(`return [...$t('editor').querySelectorAll('p')].find((p) => p.textContent.includes('The tide'))?.textContent ?? '';`), window);

    // In the same paragraph, at once.
    await Promise.all([typeAtEnd(app, 'The tide', ' From the main window.'), typeAtEnd(app, 'The tide', ' From its own window.', own)]);
    for (const w of [undefined, own]) {
      await expect.poll(() => text(w)).toContain('From the main window.');
      await expect.poll(() => text(w)).toContain('From its own window.');
    }
    expect(await text()).toBe(await text(own));
    await expect.poll(() => read(dir)).toMatch(/From the main window\.[\s\S]*From its own window\.|From its own window\.[\s\S]*From the main window\./);

    // Undone in one: what was typed there, in both; what was typed in the other stays.
    await app.evaluate(inPage(`
      const mac = navigator.platform.startsWith('Mac');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', keyCode: 90, metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true }));
      return true;`), own);
    for (const w of [undefined, own]) await expect.poll(() => text(w)).not.toContain('From its own window.');
    expect(await text()).toContain('From the main window.');
    await expect.poll(() => read(dir)).not.toContain('From its own window.');
    expect(read(dir)).toContain('From the main window.');
  } finally {
    await app.quit();
  }
});

/** The platform as latest.json names it. */
const UPDATER_KEY = `${{ darwin: 'darwin', linux: 'linux', win32: 'windows' }[process.platform as string]}-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}`;
// On Windows pnpm is a .cmd, run through the shell, where an empty argument (`-p ''`, no password) would vanish: given as "".
const tauriCli = (...args: string[]) => {
  const win = process.platform === 'win32';
  return execFileSync('pnpm', ['--filter', '@kuraa-writer/tauri', 'exec', 'tauri', ...(win ? args.map((a) => (a === '' ? '""' : a)) : args)], { cwd: ROOT, stdio: 'pipe', shell: win });
};

/**
 * A release served on this computer, as GitHub serves one: latest.json, naming the whole app (never fetched here) and
 * this platform's code on its own, made from the code this app carries with a line of its own, signed with a key
 * made for the test. What was asked for, by path; and `publish`, a newer release in its place, with whatever more its
 * latest.json says (its notes, earlier releases' notes: 0296).
 */
async function serveCodeRelease(
  version: string,
  o: { broken?: 'at once' | 'its hub' } = {},
): Promise<{ url: string; key: string; asked: string[]; close: () => void; publish: (version: string, more?: object) => void }> {
  const { codeFiles, codeManifest, packBrotli } = (await import('../../../apps/tauri/scripts/code-package.mjs' as string)) as {
    codeFiles: (dir: string) => [string, string][];
    codeManifest: (files: [string, string][], shell: string, v: string) => object;
    packBrotli: (dir: string, files: [string, string][], archive: string, quality?: number) => void;
  };
  const { shellFingerprint } = (await import('../../../apps/tauri/scripts/shell-fingerprint.mjs' as string)) as { shellFingerprint: () => string };
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  const keyFile = join(dir, 'updater.key');
  tauriCli('signer', 'generate', '--ci', '-p', '', '-w', keyFile);
  /** A release's code, signed: the code as built, its native addons too (0280), with a line saying it is the code downloaded. */
  const pack = (version: string) => {
    const code = join(dir, `code-${version}`);
    cpSync(join(ROOT, 'apps/tauri/src-tauri/staged/host'), code, { recursive: true });
    // Broken at once: it stops before it has answered the shell. Its hub: it answers hello as ever, and stops as it is
    // asked to start its hub (hello does nothing else: 0145).
    const built = readFileSync(join(code, 'kuraa-desktop.mjs'), 'utf8');
    const body = {
      'at once': 'process.exit(3);\n',
      'its hub': `process.stdin.on('data', (d) => { if (String(d).includes('"op":"start"')) process.exit(4); });\n${built}`,
      none: built,
    }[o.broken ?? 'none'];
    writeFileSync(join(code, 'kuraa-desktop.mjs'), `console.error('[code-test] ${version} runs');\n${body}`);
    const files = codeFiles(code);
    const base = `Kuraa-${version}-code`;
    writeFileSync(join(dir, `${base}.json`), `${JSON.stringify(codeManifest(files, shellFingerprint(), version), null, 2)}\n`);
    tauriCli('signer', 'sign', '-f', keyFile, '-p', '', join(dir, `${base}.json`));
    // Quickly (quality 1, a second or two): a release's 11 took over a minute an archive here, three times over (0684).
    packBrotli(code, files, join(dir, `${base}.tar.br`), 1);
    return base;
  };
  const asked: string[] = [];
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).slice(1);
    asked.push(path);
    const file = join(dir, basename(path));
    if (!path || !existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const publish = (version: string, more: object = {}) => {
    const base = pack(version);
    const latest = {
      version,
      pub_date: new Date().toISOString(),
      platforms: { [UPDATER_KEY]: { signature: 'the whole app, never fetched here', url: `${url}/whole-app.tar.gz` } },
      code: { [UPDATER_KEY]: { shell: shellFingerprint(), manifest: `${url}/${base}.json`, signature: readFileSync(join(dir, `${base}.json.sig`), 'utf8').trim(), archive: `${url}/${base}.tar.br` } },
      ...more,
    };
    writeFileSync(join(dir, 'latest.json'), JSON.stringify(latest));
  };
  publish(version);
  return { url, key: readFileSync(`${keyFile}.pub`, 'utf8').trim(), asked, close: () => server.close(), publish };
}

test('updates: a release with code for this shell is taken as its code alone, run from the next start, and not if it changed since (0145)', async () => {
  // Two releases packed (Brotli, quickly), and three starts.
  test.setTimeout(420_000);
  const release = await serveCodeRelease('9.9.9');
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const env = { KURAA_TEST_UPDATES: release.url, KURAA_TEST_UPDATER_PUBKEY: release.key };
  // What the updates window says ('' while it opens).
  const updatesSay = (app: Launched) => app.evaluate<string>(`document.getElementById('message')?.textContent ?? ''`, 'updates').catch(() => '');
  try {
    // Check for Updates…: the code alone is downloaded, checked, and put in place for the next start.
    let app = await launchTauri({ args: ['--open', makeRepo()], timings: TIMINGS, data, env });
    try {
      await openNotes(app);
      await app.menu('updates');
      await expect.poll(() => app.windows()).toContain('updates');
      await expect.poll(() => updatesSay(app), { timeout: 60_000 }).toBe('Kuraa 9.9.9 is ready.');
      expect(existsSync(join(data, 'code/9.9.9/kuraa-desktop.mjs'))).toBe(true);
      expect(release.asked).toContain('Kuraa-9.9.9-code.tar.br');
      expect(release.asked).not.toContain('whole-app.tar.gz');
      expect(app.output()).not.toContain('[code-test] 9.9.9 runs');
      // A newer release while that one waits (0296): asked again, it is downloaded, and takes the place of the one
      // ready, its notes with those of the one before it, which never ran.
      release.publish('9.9.10', { notes: '- Ten', history: [{ version: '9.9.9', notes: '- Nine' }, { version: '0.0.1', notes: '- Older than the version running' }] });
      await app.menu('updates');
      await expect.poll(() => updatesSay(app), { timeout: 60_000 }).toBe('Kuraa 9.9.10 is ready.');
      expect(existsSync(join(data, 'code/9.9.10/kuraa-desktop.mjs'))).toBe(true);
      expect(await app.evaluate<string[]>(`[...document.querySelectorAll('#whatsnew h2.version')].map((h) => h.textContent)`, 'updates')).toEqual(['Kuraa 9.9.10', 'Kuraa 9.9.9']);
      await app.waitFor(inPage(`return ($t('notice')?.textContent ?? '').includes('Kuraa 9.9.10 is ready');`));
    } finally {
      await app.quit();
    }

    // Started again: the newest code downloaded runs, saying its version; nothing newer to have.
    app = await launchTauri({ args: ['--open', makeRepo()], timings: TIMINGS, data, env });
    try {
      await openNotes(app);
      expect(app.output()).toContain('[code-test] 9.9.10 runs');
      await app.menu('updates');
      await expect.poll(() => updatesSay(app), { timeout: 60_000 }).toBe('Kuraa 9.9.10 is the latest version.');
    } finally {
      await app.quit();
    }

    // Changed since it was downloaded: not run, and gone; the app runs the code it carries (both kept changed: the one
    // before the newest is kept to fall back on).
    for (const v of ['9.9.10', '9.9.9']) writeFileSync(join(data, `code/${v}/web/index.html`), '<!doctype html><p>changed</p>\n');
    app = await launchTauri({ args: ['--open', makeRepo()], timings: TIMINGS, data, env });
    try {
      await openNotes(app);
      expect(app.output()).not.toContain('[code-test] 9.9.10 runs');
      expect(app.output()).not.toContain('[code-test] 9.9.9 runs');
      expect(existsSync(join(data, 'code/9.9.10'))).toBe(false);
      expect(existsSync(join(data, 'code/9.9.9'))).toBe(false);
    } finally {
      await app.quit();
    }
  } finally {
    release.close();
  }
});

/**
 * The app that started again by itself (not the test's child), through the control file it says where it listens in
 * anew. Called once the first has gone: what answers at the address the file names is the one started again; until it
 * has written its own, the file names the first, whose port refuses or resets the connection (Windows), tried again.
 */
async function attach(control: string): Promise<{ ask: <T>(r: object) => Promise<T>; quit: () => Promise<void> }> {
  const c = await connectControl(control, { timeout: 30_000, label: 'app started again', whyGone: () => 'The app started again went away.' });
  step('app started again: answering');
  return { ask: (r) => c.ask(r), quit: async () => (await c.ask({ op: 'quit' }).catch(() => undefined), await c.closed) };
}

// Stopping before it answers the shell; and answering, then stopping as its hub starts, which hello alone did not show
// (hello does nothing else): code is on trial until it has run a minute and its hub has started.
for (const [broken, what] of [
  ['at once', 'does not start'],
  ['its hub', 'answers the shell, then stops as its hub starts,'],
] as const) {
  test(`updates: code downloaded that ${what} is marked bad, the app starts again with its own, and that code is not taken again (0145)`, async () => {
    test.setTimeout(300_000);
    const release = await serveCodeRelease('9.9.9', { broken });
    const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
    const env = { KURAA_TEST_UPDATES: release.url, KURAA_TEST_UPDATER_PUBKEY: release.key };
    // The app started by hand below, stopped should this fail before it goes by itself: else it runs on into the tests after.
    let stopFirst = () => {};
    try {
      const app = await launchTauri({ args: ['--open', makeRepo()], timings: TIMINGS, data, env });
      try {
        await app.menu('updates');
        await expect.poll(() => app.evaluate<string>(`document.getElementById('message')?.textContent ?? ''`, 'updates').catch(() => ''), { timeout: 60_000 }).toBe('Kuraa 9.9.9 is ready.');
      } finally {
        await app.quit();
      }

      // Started again: the code stops (before it answers, or as its hub starts); marked bad, and the app starts again by
      // itself, with its own.
      const control = join(mkdtempSync(join(tmpdir(), 'kuraa-tauri-control-')), 'control');
      step(`the app started on its downloaded code, which stops ${broken}`);
      const first = spawn(TAURI_APP, ['--workspaces', mkdtempSync(join(tmpdir(), 'kuraa-tauri-workspaces-'))], {
        env: { ...process.env, ...env, KURAA_TEST_CONTROL: control, KURAA_USER_DATA: data, KURAA_HIDDEN_WINDOWS: '1', KURAA_PERSON: join(mkdtempSync(join(tmpdir(), 'kuraa-tauri-person-')), 'person.json') },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      // What it says is kept, for the report should this fail (the app it starts again says it in its log).
      let firstSaid = '';
      const hear = (d: Buffer) => {
        firstSaid += d.toString();
        if (process.env.DEBUG) process.stderr.write(d);
      };
      first.stdout!.on('data', hear);
      first.stderr!.on('data', hear);
      first.once('exit', (code, signal) => step(`the first app exited (${signal ?? `code ${code}`})`));
      stopFirst = () => {
        if (first.exitCode === null && first.signalCode === null) first.kill('SIGKILL');
      };
      watchApp('the app on its downloaded code, and the one it started again', data, () => firstSaid);
      // Code downloaded starts slowly the first time on a busy runner (a Mac looking over its native code): its hello
      // may take most of a minute, its hub asked for only then, and on trial (0145, its minute from its hello).
      await expect.poll(() => existsSync(join(data, 'code/9.9.9/bad')), { timeout: 90_000 }).toBe(true);
      step('its code is marked bad');
      await expect.poll(() => first.exitCode !== null || first.signalCode !== null, { timeout: 30_000 }).toBe(true);
      const again = await attach(control);
      try {
        await expect.poll(() => again.ask<string>({ op: 'eval', js: 'location.href', window: 'main' }).catch(() => ''), { timeout: 30_000 }).toMatch(/127\.0\.0\.1/);
        // Started again once: the host stopping and its hello (or its hub's start) failing both say the code did not start
        // (0145; twice, the app started twice, one copy then giving way to the other). Said in the log by the copy that
        // started again; and by the first, when its host had answered and so kept a log.
        expect(appLog(data).match(/not running 9\.9\.9: it did not start before/g)).toHaveLength(1);
        expect(appLog(data).match(/\[code\] 9\.9\.9 did not start \(/g) ?? []).toHaveLength(broken === 'its hub' ? 1 : 0);
        // Asked again for updates: the same release, but not its code: the whole app (which this test does not serve).
        const archives = release.asked.filter((p) => p.endsWith('-code.tar.br')).length;
        await again.ask({ op: 'menu', id: 'updates' });
        await expect.poll(() => release.asked.includes('whole-app.tar.gz'), { timeout: 60_000 }).toBe(true);
        expect(release.asked.filter((p) => p.endsWith('-code.tar.br')).length).toBe(archives);
      } finally {
        await again.quit();
      }
    } finally {
      stopFirst();
      release.close();
    }
  });
}

test('started again on the same data, it gives the folder it was to open to the app already running, and goes; on other data it is another app (0136)', async () => {
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const [first, second] = [makeRepo(), makeRepo()];
  const app = await launchTauri({ args: ['--open', first], timings: TIMINGS, data });
  try {
    await openNotes(app);
    await app.waitFor(inPage(`return $t('workspace-name')?.textContent.trim() === ${JSON.stringify(basename(first))};`));
    // Started again, on the same data: no second hub on the same workspaces. It goes by itself, and its folder opens in the first.
    const again = spawn(TAURI_APP, ['--open', second], { env: { ...(process.env as Record<string, string>), KURAA_USER_DATA: data, KURAA_HIDDEN_WINDOWS: '1' }, stdio: 'ignore' });
    const code = await new Promise<number | string | null>((done) => {
      const late = setTimeout(() => {
        again.kill('SIGKILL');
        done('still running');
      }, 20_000);
      again.once('exit', (c) => {
        clearTimeout(late);
        done(c);
      });
    });
    expect(code).toBe(0);
    await app.waitFor(inPage(`return $t('workspace-name')?.textContent.trim() === ${JSON.stringify(basename(second))};`), { timeout: 20_000 });
    await openNotes(app);
    // With data of its own it is another app, running beside this one.
    const other = await launchTauri({ args: ['--open', makeRepo()], timings: TIMINGS });
    try {
      await openNotes(other);
      await openNotes(app);
    } finally {
      await other.quit();
    }
  } finally {
    await app.quit();
  }
});

test('preferences, from the menu, apply at once and are kept where the Electron app keeps them', async () => {
  const dir = makeRepo(true);
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tauri-data-'));
  const runOn = async (app: Launched) => {
    await openSettings(app);
    // Whether code runs: Settings › Running code (1009).
    await click(app, 'settings-tab-running-code');
    const on = await app.waitFor<{ on: boolean }>(inPage(`const c = $t('pref-run'); return c ? { on: c.checked } : false;`));
    await pressEscape(app);
    return on.on;
  };
  let app = await launchTauri({ args: ['--open', dir], timings: TIMINGS, data });
  try {
    await app.waitFor(inPage(`return shown($t('file:notes.md'));`), { timeout: 20_000 });
    expect(await runOn(app)).toBe(true);
    // Settings… in the app's menu, the System menu bar's (0369, step 4): the client's window, in the page.
    await app.menu('kuraa:core:settings');
    // Whether code runs: Settings › Running code (1009).
    await click(app, 'settings-tab-running-code');
    await app.waitFor(inPage(`const c = $t('pref-run'); if (!c) return false; if (c.checked) c.click(); return true;`));
    // The hub opens the workspaces again with them (writing and committing first), and the page reloads.
    await click(app, 'settings-close');
    await expect.poll(() => (existsSync(join(data, 'preferences.json')) ? JSON.parse(readFileSync(join(data, 'preferences.json'), 'utf8')).runCode : undefined), { timeout: 15_000 }).toBe(false);
    await app.waitFor(inPage(`return shown($t('file:notes.md'));`), { timeout: 20_000 });
  } finally {
    await app.quit();
  }
  // Kept for next time.
  app = await launchTauri({ args: ['--open', dir], timings: TIMINGS, data });
  try {
    await app.waitFor(inPage(`return shown($t('file:notes.md'));`), { timeout: 20_000 });
    expect(await runOn(app)).toBe(false);
  } finally {
    await app.quit();
  }
});

test('you on this computer: made from your name, and said in each workspace that syncs', async () => {
  const dir = makeRepo(true);
  const person = join(mkdtempSync(join(tmpdir(), 'kuraa-tauri-person-')), 'person.json');
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS, person });
  try {
    await app.waitFor(inPage(`return shown($t('file:notes.md'));`), { timeout: 20_000 });
    const name = () => {
      try {
        return (JSON.parse(readFileSync(person, 'utf8')) as { name: string }).name;
      } catch {
        return null;
      }
    };
    await expect.poll(name, { timeout: 15_000 }).toBe('Desk Top');
    const said = () => {
      try {
        return (JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'shared', 'records.json'), 'utf8')) as { kind: string; name?: string }[]).some((r) => r.kind === 'vouch' && r.name === 'Desk Top');
      } catch {
        return false;
      }
    };
    await expect.poll(said, { timeout: 15_000 }).toBe(true);
    await openSettings(app);
    await click(app, 'settings-tab-you');
    await app.waitFor(inPage(`return ($t('you-here')?.textContent ?? '').includes('Your identity key, for Desk Top, is on');`));
  } finally {
    await app.quit();
  }
});

test('the system’s spell checker (a Mac’s), for the editor’s own menus; the Help menu shows the page’s sheet, the System menu bar’s (0369)', async () => {
  const dir = makeRepo();
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  try {
    await openNotes(app);
    // Misspelled: its suggestions; spelled right: none. Only a Mac's is offered yet (0127, 0369): elsewhere the app
    // reports none, and the editor's menus offer no suggestions (the webview still checks as you type).
    const report = await app.evaluate<Record<string, string>>(`window.kuraaPlatform.report`);
    // The app's menu bar, on every system (0369, step 4); each service at `major.minor` (0403).
    expect(report.menuBar).toBe('1.1');
    if (process.platform === 'darwin') {
      expect(report).toMatchObject({ spelling: '1.0' });
      const suggestions = await app.evaluate<string[] | null>(`window.kuraaPlatform.call('spelling', 'suggest', ['recieve'])`);
      expect(suggestions).toContain('receive');
      expect(await app.evaluate(`window.kuraaPlatform.call('spelling', 'suggest', ['receive'])`)).toBeNull();
      // The device's power and network (0389): Low Power Mode and the network's path, as the system says them.
      expect(report.device).toBe('1.0');
      const facts = await app.evaluate<Record<string, unknown>>(`window.kuraaPlatform.call('device', 'facts', [])`);
      expect(typeof facts.lowPower).toBe('boolean');
      expect(facts.online).toBe(true);
      // A tap felt on the trackpad, and the system's pop-up menus (0369, step 4): each command answered, not refused.
      // A menu itself is not shown: it would wait for a choice.
      expect(report).toMatchObject({ haptics: '1.0', popupMenus: '1.3' });
      expect(await app.evaluate(`window.kuraaPlatform.call('haptics', 'impact', ['light']).then(() => 'felt')`)).toBe('felt');
    } else {
      expect(report.spelling).toBeUndefined();
    }
    // Help › Markdown and Shortcuts, put there by the System menu bar (0369, step 4): the page's own sheet.
    await app.menu('kuraa:core:help');
    await app.waitFor(inPage(`return shown($t('help'));`));
  } finally {
    await app.quit();
  }
});

test('Edit › Undo in the menu bar: the text’s where it is typed, else the last change to files (0398)', async () => {
  const dir = makeRepo();
  writeFileSync(join(dir, 'spare.md'), '# Spare\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'A spare');
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  const editorHas = (text: string) => inPage(`return ($t('editor')?.textContent ?? '').includes(${JSON.stringify(text)});`);
  try {
    await openNotes(app);
    // In the text: the text's undo, the session's.
    await typeAtEnd(app, 'The tide', ' Brine.');
    await app.waitFor(editorHas(' Brine.'));
    await app.menu('kuraa:core:undo');
    await app.waitFor(inPage(`return !($t('editor')?.textContent ?? '').includes(' Brine.');`));
    await app.menu('kuraa:core:redo');
    await app.waitFor(editorHas(' Brine.'));
    // Where no text is typed: a file deleted from its menu, and put back from the menu bar.
    await app.evaluate(
      inPage(`
        const row = document.querySelector('[role="treeitem"][data-path="spare.md"]');
        const box = row.getBoundingClientRect();
        row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + 5, clientY: box.top + 5 }));
        return true;
      `),
    );
    await click(app, 'context:delete');
    await app.waitFor(inPage(`return !$t('file:spare.md');`));
    // Undoable once said (the step is kept as the host answers): the row may go first, as the change feed tells of it.
    await app.waitFor(inPage(`return ($t('notice')?.textContent ?? '').includes('Deleted');`));
    await app.evaluate(`(document.activeElement instanceof HTMLElement && document.activeElement.blur(), true)`);
    await app.menu('kuraa:core:undo');
    await app.waitFor(inPage(`return shown($t('file:spare.md'));`), { timeout: 20_000 });
    expect(existsSync(join(dir, 'spare.md'))).toBe(true);
  } finally {
    await app.quit();
  }
});

// eslint-disable-next-line no-empty-pattern -- as above.
test('Edit › Copy on an image puts it on the system’s clipboard, as Kuraa reads it back (0543)', async ({}, info) => {
  // This computer's own clipboard is written to: on a runner alone, not over what someone has copied.
  test.skip(process.platform !== 'darwin' || !process.env.CI, 'a Mac’s, and only in CI: it replaces what is on the clipboard');
  const dir = makeRepo();
  writeFileSync(join(dir, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  writeFileSync(join(dir, 'notes.md'), `${NOTES}\n![A dot](dot.png)\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'A dot');
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  const clipboard = (kind: string) => execFileSync('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('AppKit'); const d = $.NSPasteboard.generalPasteboard.dataForType('${kind}'); d.isNil() ? '' : ObjC.unwrap(d.base64EncodedStringWithOptions(0))`], { encoding: 'utf8' }).trim();
  const text = (kind: string) => Buffer.from(clipboard(kind), 'base64').toString('utf8');
  try {
    await openNotes(app);
    await app.waitFor(inPage(`return !!document.querySelector('[data-testid="image"] img')?.naturalWidth;`));
    await app.evaluate(inPage(`
      const image = document.querySelector('[data-testid="image"]');
      image.closest('[contenteditable="true"]').focus();
      getSelection().selectAllChildren(image.parentElement);
      const b = image.getBoundingClientRect();
      for (const type of ['mousedown', 'mouseup', 'click']) image.querySelector('img').dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }));
      return true;
    `));
    await app.waitFor(inPage(`return !!document.querySelector('[data-testid="image"].ProseMirror-selectednode');`));
    await app.copy();
    await expect.poll(() => text('public.utf8-plain-text')).toBe('![A dot](dot.png)');
    await expect.poll(() => text('public.html')).toContain('data-kuraa-image');
    // Whether WebKit takes the picture too from a menu's copy, said in the report: what 0543 leaves open.
    await expect.poll(() => clipboard('public.png') !== '', { timeout: 5_000 }).toBe(true).then(
      () => info.annotations.push({ type: 'the picture', description: 'on the clipboard' }),
      () => info.annotations.push({ type: 'the picture', description: 'not on the clipboard: HTML and Markdown alone' }),
    );
  } finally {
    await app.quit();
  }
});

test('the system’s voices (a Mac’s), for reading aloud: a passage rendered with its marks, and a document read with each word marked (0254)', async () => {
  test.skip(process.platform !== 'darwin', 'Only a Mac’s voices are offered yet (0254).');
  const dir = makeRepo();
  const app = await launchTauri({ args: ['--open', dir], timings: TIMINGS });
  try {
    await openNotes(app);
    expect(await app.evaluate<Record<string, string>>(`window.kuraaPlatform.report`)).toMatchObject({ speech: '1.2' }); // 1.1: with the app's own player (0695); 1.2: the player asks the host for each passage itself (0811)
    const voices = await app.evaluate<{ id: string; language: string; quality: string }[]>(`window.kuraaPlatform.call('speech', 'voices', [])`);
    expect(voices.length).toBeGreaterThan(0);
    // Rendered: its audio, and a mark at each word, as ranges of the passage, in order. Not every voice says where its
    // words are (the spike: Eloquence's Japanese gives no ranges), and a CI runner's Mac had only voices that gave none:
    // the first few English voices tried until one does; with none, the audio alone is checked, and that is said.
    const text = 'The tide came in. Then it went out again.';
    type Said = { sampleRate: number; audio: string; marks: { from: number; to: number; at: number; kind: string }[] };
    const english = voices.filter((v) => v.language.startsWith('en'));
    let said: Said | null = null;
    for (const voice of (english.length ? english : voices).slice(0, 6)) {
      said = await app.evaluate<Said>(`window.kuraaPlatform.call('speech', 'speak', [${JSON.stringify(voice.id)}, ${JSON.stringify(text)}])`);
      expect(said.sampleRate).toBeGreaterThanOrEqual(8000);
      expect((said.audio.length * 0.75) / 2 / said.sampleRate).toBeGreaterThan(1);
      if (said.marks.some((m) => m.kind === 'word')) break;
    }
    const seconds = (said!.audio.length * 0.75) / 2 / said!.sampleRate;
    const words = said!.marks.filter((m) => m.kind === 'word');
    if (!words.length) test.info().annotations.push({ type: 'voices', description: 'none of this Mac’s voices tried said where its words are: the audio alone checked' });
    else {
      expect(words.map((m) => text.slice(m.from, m.to).replace(/[.,]$/, ''))).toEqual(expect.arrayContaining(['tide', 'came', 'Then', 'again']));
      expect(words.every((m, i) => i === 0 || m.at >= words[i - 1]!.at)).toBe(true);
      expect(words.at(-1)!.at).toBeLessThan(seconds);
    }
    // Read from the ⋯ menu: handed to the app's own player (0695), each word marked as it tells the page. Only where the
    // page is seen (the window shown, KURAA_SHOW_WINDOWS, and the screen not locked): a page not seen is told no words.
    if (!(await app.visible()) || (await app.evaluate<string>('document.visibilityState')) !== 'visible') return;
    await click(app, 'document-menu-button');
    await click(app, 'menu-read-aloud');
    // The word marked: painted over the text (0790), else its span.
    const word = `(() => { const h = window.CSS?.highlights?.get('read-aloud-word'); return h ? ([...h][0]?.toString() ?? '') : (document.querySelector('.read-aloud-word')?.textContent ?? ''); })()`;
    await app.waitFor(inPage(`return $t('read-aloud-player')?.dataset.state === 'playing' && !!${word};`), { timeout: 30_000 });
    const first = await app.evaluate<string>(word);
    await app.waitFor(`(() => { const w = ${word}; return !!w && w !== ${JSON.stringify(first)}; })()`, { timeout: 15_000 });
    await click(app, 'read-aloud-stop');
    await app.waitFor(`!${word}`);
  } finally {
    await app.quit();
  }
});
