// `pnpm dev`: one command gives a working client with no settings to enter, the
// host behind Vite's proxy, and a clean stop on Ctrl+C.
import { expect, test } from '@playwright/test';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { checkoutPort, NOTES } from './env.js';
import { openSettings } from './settings.js';

const ROOT = resolve(import.meta.dirname, '../..');
// `pnpm dev`'s page: 5199 in the main checkout; a worktree's own, in 5210–5789 (env.ts), or KURAA_E2E_DEV_PORT.
const PORT = Number(process.env.KURAA_E2E_DEV_PORT || checkoutPort(5199, 5210, 580));
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

test('pnpm dev serves the client against a live host with nothing to configure', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-dev-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Dev Person');
  git(dir, 'config', 'user.email', 'dev@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');

  // Its own process group, so the test can send Ctrl+C to all of it as a terminal would.
  const dev: ChildProcess = spawn(join(ROOT, 'node_modules/.bin/tsx'), ['scripts/dev.ts', '--dir', dir, '--port', String(PORT)], {
    cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  dev.stdout!.on('data', (d: Buffer) => (log += d));
  dev.stderr!.on('data', (d: Buffer) => (log += d));
  const exited = new Promise<void>((done) => dev.on('exit', () => done()));
  try {
    await expect.poll(() => log, { timeout: 30_000 }).toMatch(/\[web\][\s\S]*Local/);
    await expect.poll(() => log, { timeout: 30_000 }).toContain('[kuraa] url:');

    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.getByTestId('file:notes.md').click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await expect(page.getByTestId('peers')).toContainText('Dev Person');
    await page.getByTestId('editor').locator('p', { hasText: 'Light rain' }).click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
    await page.waitForTimeout(100);
    await page.keyboard.type(' Typed in dev.', { delay: 10 });
    await expect.poll(() => readFileSync(join(dir, 'notes.md'), 'utf8'), { timeout: 10_000 }).toContain('Light rain all morning. Typed in dev.');

    // One folder: the switcher shows it, and nothing can be added.
    await page.getByTestId('workspace-switcher').click();
    await expect(page.getByTestId(`workspace:${basename(dir).toLowerCase()}`)).toBeVisible();
    await expect(page.getByTestId('workspace-add')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // The dev server supplies the host, so Settings has no host or token.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    await expect(page.getByLabel('Host address')).toHaveCount(0);
  } finally {
    process.kill(-dev.pid!, 'SIGINT');
    await exited;
  }
  console.log(log);
  // The host committed the edit as it stopped.
  expect(git(dir, 'status', '--porcelain')).toBe('');
  expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Typed in dev.');
  expect(log).not.toContain('Force killing');
  console.log(log);
});

test('pnpm dev without --dir serves a folder of workspaces, starting with Scratch, and people may add more', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-dev-workspaces-'));
  // A person's key of its own (none yet), never that of whoever runs the tests.
  const person = join(mkdtempSync(join(tmpdir(), 'kuraa-dev-person-')), 'person.json');
  const dev: ChildProcess = spawn(join(ROOT, 'node_modules/.bin/tsx'), ['scripts/dev.ts', '--workspaces', root, '--port', String(PORT)], {
    cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, KURAA_PERSON: person },
  });
  let log = '';
  dev.stdout!.on('data', (d: Buffer) => (log += d));
  dev.stderr!.on('data', (d: Buffer) => (log += d));
  const exited = new Promise<void>((done) => dev.on('exit', () => done()));
  try {
    await expect.poll(() => log, { timeout: 30_000 }).toMatch(/\[web\][\s\S]*Local/);
    await expect.poll(() => log, { timeout: 30_000 }).toContain('[kuraa] url:');
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Scratch');
    await page.getByTestId('file:scratch.md').click();
    await expect(page.getByTestId('status')).toContainText('Connected');
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace-add').click();
    const dialog = page.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-name').fill('Field notes');
    await dialog.getByTestId('add-workspace-submit').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');
    expect(existsSync(join(root, 'field-notes', '.git'))).toBe(true);

    // You on this computer, in the browser too: pnpm dev runs the host on your own computer, and lets the app
    // manage it. Your identity is made for you from your name; the keys are in Sign in from another device, in Settings.
    await openSettings(page);
    await page.getByTestId('settings-tab-you').click();
    const key = page.getByTestId('person-key');
    await expect(key.getByTestId('you-here')).toContainText('Signed in as');
    await expect.poll(() => existsSync(person), { timeout: 10_000 }).toBe(true);
    await page.getByTestId('open-sign-in').click();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Sign in from another device');
    await expect(key.getByTestId('signing-key')).toBeHidden();
    await key.getByText('Keys', { exact: true }).click();
    await expect(key.getByTestId('signing-key')).toHaveText(/^[0-9a-f]{8}…$/);
    await page.getByTestId('subpanel-back').click();
    await expect(key.getByTestId('you-here')).toBeVisible();
    await page.getByTestId('settings-close').click();

    // A personal backup, added in Settings › Components › You (decisions 0059, 0084, 0422): a plain git repository each save is pushed to.
    const bare = mkdtempSync(join(tmpdir(), 'kuraa-dev-online-'));
    execFileSync('git', ['init', '-q', '--bare'], { cwd: bare });
    await openSettings(page);
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('tier:you').click();
    await expect(page.getByTestId('component-sync:sync-git.git')).toContainText('not set up');
    await page.getByTestId('sync-settings:sync-git.git').click();
    await expect(page.getByTestId('subpanel-title')).toHaveText('Personal backup');
    const online = page.getByTestId('subpanel-sync:sync-git.git').getByTestId('sync:sync-git.git');
    await online.getByTestId('sync-address').fill(bare);
    await online.getByTestId('sync-add').click();
    await expect(online).toContainText('up to date', { timeout: 15_000 });
    expect(execFileSync('git', ['log', '--all', '--format=%s'], { cwd: bare, encoding: 'utf8' })).toContain('Initialise workspace');
  } finally {
    process.kill(-dev.pid!, 'SIGINT');
    await exited;
  }
  expect(log).not.toContain('Force killing');
});

test('pnpm dev inside a git repository (a checkout of Kuraa): Scratch a repository of its own, never the checkout, and a list naming the checkout mended', async () => {
  // A checkout, its workspaces folder inside it, as .dev-workspaces is.
  const checkout = mkdtempSync(join(tmpdir(), 'kuraa-dev-checkout-'));
  git(checkout, 'init', '-q', '-b', 'main');
  git(checkout, 'config', 'user.name', 'Dev Person');
  git(checkout, 'config', 'user.email', 'dev@example.org');
  writeFileSync(join(checkout, 'README.md'), '# A checkout\n');
  git(checkout, 'add', '-A');
  git(checkout, 'commit', '-q', '-m', 'Initial');
  const root = join(checkout, '.dev-workspaces');
  const listFile = join(root, '.kuraa-workspaces.json');
  const scratch = join(root, 'scratch');
  const listed = () => (JSON.parse(readFileSync(listFile, 'utf8')) as { name: string; dir: string }[]).map((w) => [w.name, realpathSync(w.dir)]);

  /** pnpm dev over `root` until its hub is up, then stopped as Ctrl+C would. */
  async function runDev(): Promise<void> {
    const person = join(mkdtempSync(join(tmpdir(), 'kuraa-dev-person-')), 'person.json');
    const dev: ChildProcess = spawn(join(ROOT, 'node_modules/.bin/tsx'), ['scripts/dev.ts', '--workspaces', root, '--port', String(PORT)], {
      cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, KURAA_PERSON: person },
    });
    let log = '';
    dev.stdout!.on('data', (d: Buffer) => (log += d));
    dev.stderr!.on('data', (d: Buffer) => (log += d));
    const exited = new Promise<void>((done) => dev.on('exit', () => done()));
    try {
      await expect.poll(() => log, { timeout: 30_000 }).toContain('[kuraa] url:');
    } finally {
      process.kill(-dev.pid!, 'SIGINT');
      await exited;
    }
  }
  /** Scratch on the list (after any others), a repository of its own; the checkout neither a workspace nor changed. */
  const scratchApart = (others: [string, string][] = []) => {
    expect(listed()).toEqual([...others, ['Scratch', realpathSync(scratch)]]);
    expect(realpathSync(git(scratch, 'rev-parse', '--show-toplevel'))).toBe(realpathSync(scratch));
    expect(git(checkout, 'log', '--format=%s')).toBe('Initial');
    expect(existsSync(join(checkout, '.kuraa'))).toBe(false);
  };

  // The first time.
  await runDev();
  scratchApart();

  // A list from before the fix, naming the checkout as Scratch beside another workspace: the checkout taken off,
  // the other kept, and Scratch as it should be added again.
  const notes = join(root, 'field-notes');
  mkdirSync(notes);
  writeFileSync(join(notes, 'notes.md'), NOTES);
  git(notes, 'init', '-q', '-b', 'main');
  git(notes, 'add', '-A');
  git(notes, 'commit', '-q', '-m', 'Initial');
  const added = new Date().toISOString();
  writeFileSync(listFile, `${JSON.stringify([
    { id: 'scratch-2', name: 'Scratch', dir: checkout, added },
    { id: 'field-notes', name: 'Field notes', dir: notes, added },
  ], null, 2)}\n`);
  rmSync(scratch, { recursive: true, force: true });
  await runDev();
  scratchApart([['Field notes', realpathSync(notes)]]);
});
