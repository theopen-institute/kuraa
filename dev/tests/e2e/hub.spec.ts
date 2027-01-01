// A hub in the browser: no workspaces at first; one made from the app, another
// joined from an invite link; switching between them.
import { expect, test } from '@playwright/test';
import { KEYS } from './env.js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { startHost, startHub } from '../../../core/host/test/kuraa-host.js';
import { readPerson } from '../../../core/host/src/peers/person.js';
import { openSettings } from './settings.js';
import { openYourSettings } from './sidebar.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('workspaces are added from the app: a new folder, or one joined from a link', async ({ page }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const peers = { bootstrap: testnet.bootstrap as never };
  // Someone else's workspace, to join.
  const theirs = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-theirs-'));
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git(theirs, 'init', '-q', '-b', 'main');
  git(theirs, 'config', 'user.name', 'Bo');
  git(theirs, 'config', 'user.email', 'bo@example.org');
  writeFileSync(join(theirs, 'plan.md'), '---\ntitle: Survey plan\n---\n\nWalk the transect.\n');
  // Named by Bo, who made it (0061): whoever joins sees this name.
  mkdirSync(join(theirs, '.kuraa'));
  writeFileSync(join(theirs, '.kuraa', 'workspace.json'), '{"name":"Bo’s survey"}\n');
  git(theirs, 'add', '-A');
  git(theirs, 'commit', '-q', '-m', 'Initial');
  const other = await startHost({ features: standardFeatures, manifests: standardManifests, dir: theirs, timings: TIMINGS, peers });
  const link = await other.host.peers!.inviteLink({ hours: 1, once: true });

  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('no-workspace')).toContainText('No workspaces yet');

    // Settings › Components with no workspace (0874): nothing waits for the editor, as there is no workspace for it to
    // be on in, so nothing needs attention; the Workspace tab says to open one; a page says what it needs, and that
    // its settings show once a workspace is open.
    await openSettings(page);
    await page.getByTestId('settings-tab-components').click();
    await expect(page.getByTestId('components-you')).toBeVisible();
    await expect(page.getByTestId('show-attention')).toHaveCount(0);
    await expect(page.getByTestId('components-you').locator('[data-testid^="feature-needs-"]')).toHaveCount(0);
    await page.getByTestId('components-tab:workspace').click();
    await expect(page.getByTestId('components-empty')).toHaveText('Open a workspace to switch components for it.');
    await expect(page.getByTestId('components-workspace').locator('[data-testid^="component:feature:"]')).toHaveCount(0);
    await page.getByTestId('components-tab:you').click();
    await page.getByTestId('open-component-composition').click();
    await expect(page.getByTestId('feature-needs-composition')).toHaveText('Needs editor.');
    // Its settings are on its page and in Editor (1009, 1027), each saying when they show.
    await expect(page.getByTestId('component-settings-later')).toHaveText('Its settings show here once it’s on in an open workspace.');
    await page.getByTestId('settings-tab-editor').click();
    await expect(page.getByTestId('settings-title')).toHaveText('Editor');
    await expect(page.getByTestId('topic-off-why-composition')).toHaveText('Its settings show here once it’s on in an open workspace.');
    await expect(page.getByTestId('topic-turn-on-composition')).toHaveCount(0);
    await page.getByTestId('settings-close').click();

    // A new one.
    await page.getByTestId('add-workspace-button').click();
    const dialog = page.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-submit').click();
    await expect(dialog.getByRole('alert')).toContainText('Name the workspace');
    await dialog.getByTestId('add-workspace-name').fill('Field notes');
    await dialog.getByTestId('add-workspace-submit').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');
    expect(existsSync(join(root, 'field-notes', '.git'))).toBe(true);
    await page.getByRole('button', { name: 'New document', exact: true }).click();
    await expect(page.getByTestId('editor')).toBeFocused();
    await page.getByTestId('editor').locator('h1.editor-title').click();
    await page.keyboard.type('Day one');
    await expect(page.locator('[data-testid^="file:untitled-"]')).toContainText('Day one');
    // Read until it is there: the file list can name it before the host has written it (Firefox on CI, 0.34.0).
    await expect.poll(() => readdirSync(join(root, 'field-notes')).some((f) => /^untitled-\d{8}t\d{4}z-[a-z0-9]{5}\.md$/.test(f))).toBe(true);

    // Another, joined from Bo's link.
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace-add').click();
    await dialog.getByTestId('add-workspace-join').click();
    await dialog.getByTestId('add-workspace-invitation').fill(link);
    // Nobody joining names it: it is called what it calls itself.
    await expect(dialog.getByTestId('add-workspace-name')).toHaveCount(0);
    await dialog.getByTestId('add-workspace-submit').click();
    await expect(dialog).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('workspace-name')).toHaveText('Bo’s survey');
    await page.getByTestId('file:plan.md').click();
    await expect(page.getByTestId('editor')).toContainText('Walk the transect.');
    // It syncs: an edit here reaches Bo's copy.
    await page.getByTestId('editor').getByText('Walk the transect.').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' Then the dunes.');
    await expect.poll(() => readFileSync(join(theirs, 'plan.md'), 'utf8'), { timeout: 30_000 }).toContain('Then the dunes.');

    // Renamed here, in Workspace settings, for everyone: Bo's copy takes the new name.
    await openSettings(page);
    await page.getByTestId('settings-tab-workspace').click();
    await page.getByTestId('menu-rename-workspace').click();
    await expect(page.getByTestId('ask').locator('input')).toHaveValue('Bo’s survey');
    await page.getByTestId('ask').locator('input').fill('Dune survey');
    await page.getByTestId('ask').getByRole('button', { name: 'Rename' }).click();
    await expect(page.getByTestId('notice')).toContainText('Renamed to “Dune survey” for everyone.');
    // Settings says the new name too, and stays open until closed.
    await expect(page.getByTestId('settings-workspace-name')).toHaveText('Dune survey');
    await page.getByTestId('settings-close').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Dune survey');
    await expect.poll(() => other.host.sharedName, { timeout: 30_000 }).toBe('Dune survey');
    // Renamed on Bo's device: the page says so, in the list of workspaces too.
    await other.host.rename('Dune and shore survey');
    await expect(page.getByTestId('workspace-name')).toHaveText('Dune and shore survey', { timeout: 30_000 });
    await page.getByTestId('workspace-switcher').click();
    await expect(page.getByTestId('workspace:shared-workspace')).toContainText('Dune and shore survey');
    await page.keyboard.press('Escape');

    // Switching back opens the first, as it was.
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace:field-notes').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');
    // The new document kept its name: it was left for another workspace, not for a file beside it.
    await expect(page.locator('[data-testid^="file:untitled-"]')).toContainText('Day one');
    await expect(page.getByTestId('file:plan.md')).toHaveCount(0);
    // A reload stays in it.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');

    // The other workspace syncs on its own while another is open (0101, 0377): Bo's work comes into it without
    // switching to it, and no warning is on its row, in step with Bo's device.
    const made = await fetch(`${other.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${other.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path: 'shore.md', content: '# Shore\n' }) });
    expect(made.status).toBe(201);
    await expect.poll(() => existsSync(join(root, 'dune-and-shore-survey', 'shore.md')), { timeout: 30_000 }).toBe(true);
    await page.getByTestId('workspace-switcher').click();
    await expect(page.getByTestId('workspace:shared-workspace')).toBeVisible();
    await expect(page.getByTestId('workspace-trouble:shared-workspace')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');
    await expect(page.getByTestId('file:shore.md')).toHaveCount(0);
  } finally {
    await hub.close();
    await other.close();
    await testnet.destroy();
  }
});

test('joining says how it is going: looking, a slow network, copying; and why it failed', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  // The hub's answers, as the test sets them: a join that goes on until let go.
  let status: object | null = null;
  const asked = new Set<string>();
  await page.route('**/hub/api/joins/*', (route) => {
    asked.add(new URL(route.request().url()).pathname.split('/').pop()!);
    return status ? route.fulfill({ json: status }) : route.fulfill({ status: 404, json: { error: 'none' } });
  });
  let release!: () => void;
  const released = new Promise<void>((r) => (release = r));
  let progress = '';
  await page.route('**/hub/api/workspaces', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    progress = (route.request().postDataJSON() as { progress: string }).progress;
    await released;
    return route.fulfill({ status: 400, json: { error: 'Could not join. No device was online to let you in. Try again when the sender has Kuraa open, or ask for a new link.' } });
  });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await page.getByTestId('add-workspace-button').click();
    const dialog = page.getByTestId('add-workspace');
    await dialog.getByTestId('add-workspace-join').click();
    await dialog.getByTestId('add-workspace-invitation').fill('kuraa-invite:test');
    await dialog.getByTestId('add-workspace-submit').click();
    const shown = dialog.getByTestId('add-workspace-progress');
    await expect(shown).toContainText('Looking for a computer with the workspace…');
    status = { step: 'looking', slowNetwork: true };
    await expect(dialog.getByTestId('add-workspace-slow')).toContainText('take a minute or two');
    status = { step: 'copying', slowNetwork: false, from: 'bo' };
    await expect(shown).toContainText('Copying the workspace from bo…');
    await expect(dialog.getByTestId('add-workspace-slow')).toHaveCount(0);
    // It asked by the id it gave the join.
    expect(progress).toMatch(/^[0-9a-f]{24}$/);
    expect([...asked]).toEqual([progress]);
    release();
    await expect(dialog.getByRole('alert')).toContainText('No device was online to let you in');
    await expect(shown).toHaveCount(0);
  } finally {
    release();
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('your workspaces on your other devices are offered in Settings › You alone, not on the page with none here, in Add workspace or in the menu (0880)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  // The hub's answer, as the test sets it: a workspace your laptop holds.
  const answer = { workspaces: [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook'] }], arriving: false, computers: [{ name: 'MacBook', online: false, lastSeen: Date.now() - 2 * 3_600_000 }] };
  await page.route('**/hub/api/yours', (route) => route.fulfill({ json: answer }));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('no-workspace')).toBeVisible();
    await expect(page.getByTestId('empty-yours')).toHaveCount(0);
    await page.getByTestId('add-workspace-button').click();
    const dialog = page.getByTestId('add-workspace');
    await expect(dialog.getByTestId('add-workspace-new')).toBeVisible();
    await expect(dialog.getByTestId('add-workspace-yours:f00dfeedf00dfeed')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.getByTestId('workspace-switcher').click();
    await expect(page.getByTestId('workspace-add')).toBeVisible();
    await expect(page.getByTestId('workspace-yours:f00dfeedf00dfeed')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // In Settings › You, with Copy here…: choosing it closes Settings and asks first.
    await openYourSettings(page);
    const yours = page.getByTestId('settings-yours');
    await expect(yours).toContainText('Grant from MacBook');
    await yours.getByTestId('settings-yours:f00dfeedf00dfeed').click();
    await expect(page.getByTestId('settings-window')).toHaveCount(0);
    const ask = page.getByTestId('ask');
    await expect(ask).toContainText('Download “Grant” from MacBook, or from the workspace’s server if it is not on?');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(ask).toHaveCount(0);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('Settings › You says where else each workspace is (1025)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const grant = await hub.hub.create('Grant');
  const notes = await hub.hub.create('Field notes');
  // The hub's answer, as the test sets it.
  const answer = {
    workspaces: [], arriving: false, computers: [{ name: 'MacBook', online: false, lastSeen: Date.now() - 4 * 86_400_000 }],
    where: { [grant.id]: ['MacBook', 'kuraa.example.org'], [notes.id]: [] },
  };
  await page.route('**/hub/api/yours', (route) => route.fulfill({ json: answer }));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await openYourSettings(page);
    await expect(page.getByTestId(`workspace-where:${grant.id}`)).toHaveText('Also on MacBook and kuraa.example.org');
    await expect(page.getByTestId(`workspace-where:${notes.id}`)).toHaveText('Not on your other devices');
    if (process.env.KURAA_SHOTS) {
      await page.getByTestId('settings-workspace-keys').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(process.env.KURAA_SHOTS, 'where.png') });
    }
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('on a phone, a long line of where else a workspace is ends in its card, and the page does not slide sideways (1080)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const grant = await hub.hub.create('Grant');
  const answer = {
    workspaces: [], arriving: false, computers: [{ name: 'Laptop', online: true, lastSeen: Date.now() }],
    where: { [grant.id]: ['Laptop', 'consolidated-feb2024', 'kuraa.theopen.institute'] },
  };
  await page.route('**/hub/api/yours', (route) => route.fulfill({ json: answer }));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    // Settings opened, then the window made a phone's width: the gear is in the drawer there.
    await openYourSettings(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const where = page.getByTestId(`workspace-where:${grant.id}`);
    await expect(where).toHaveText('Also on Laptop, consolidated-feb2024 and kuraa.theopen.institute');
    await where.scrollIntoViewIfNeeded();
    // The row is no wider than its card, the line cut short within it, and its arrows are on the screen.
    const row = page.getByTestId(`workspace-row:${grant.id}`);
    const card = page.getByTestId('settings-workspace-keys');
    const edges = async (l: typeof row) => l.evaluate((e) => ({ left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right }));
    const [r, c] = [await edges(row), await edges(card)];
    expect(r.left).toBeGreaterThanOrEqual(c.left);
    expect(r.right).toBeLessThanOrEqual(c.right);
    expect((await edges(page.getByTestId(`workspace-up:${grant.id}`))).right).toBeLessThanOrEqual(390);
    expect(await where.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('the page stays as its host starts again at its address with its code, told it is back (1036: an iPhone)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const start = (at: { port?: number; token?: string } = {}) => startHub({ root, staticDir: STATIC, ...at, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  let hub = await start();
  const made = await hub.hub.create('Grant');
  try {
    const { port } = new URL(hub.url);
    const { token } = hub;
    writeFileSync(join(made.path, 'plan.md'), '---\ntitle: Plan\n---\n\nWalk the transect.\n');
    await page.goto(`${hub.url}/?token=${token}&name=Ada`);
    await page.getByTestId('file:plan.md').click();
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Walk the transect.');
    await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
    await hub.close();
    // Typed while there is no host: the page's, sent once there is one.
    await editor.getByText('Walk the transect.').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' Twice.');
    hub = await start({ port: Number(port), token });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('kuraa:back', { detail: { awayMs: 3_600_000 } })));
    await expect.poll(() => readFileSync(join(made.path, 'plan.md'), 'utf8'), { timeout: 20_000 }).toContain('Walk the transect. Twice.');
    await page.keyboard.type(' Then rest.');
    await expect.poll(() => readFileSync(join(made.path, 'plan.md'), 'utf8'), { timeout: 20_000 }).toContain('Twice. Then rest.');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

// An app begun again (1100): its page loaded with a document open as it was left, its host answering nothing yet, not
// even started; typed in meanwhile, and the file changed where it is since the host last ran.
for (const { what, file, typedIn, early, elsewhere, both, unheard } of [
  {
    what: 'what is typed and what changed elsewhere are both there',
    file: '# Plan\n\nWalk the transect.\n\nThen rest.\n',
    typedIn: 'Walk the transect.',
    early: ' Twice.',
    elsewhere: '# Plan\n\nWalk the transect.\n\nThen rest. An hour.\n',
    both: ['Walk the transect. Twice.', 'Then rest. An hour.'],
  },
  {
    what: 'the same words changed in both are kept as both have them',
    file: '# Plan\n\nWalk the transect.\n',
    typedIn: 'Walk the transect.',
    early: ' Twice.',
    elsewhere: '# Plan\n\nWalk the transect. Slowly.\n',
    both: ['Twice.', 'Slowly.'],
  },
  {
    // A phone's app swiped away (1103): stopped with its page never told, which has kept what it would by then.
    what: 'the page before was stopped without a word',
    file: '# Plan\n\nWalk the transect.\n\nThen rest.\n',
    typedIn: 'Walk the transect.',
    early: ' Twice.',
    elsewhere: '# Plan\n\nWalk the transect.\n\nThen rest. An hour.\n',
    both: ['Walk the transect. Twice.', 'Then rest. An hour.'],
    unheard: true,
  },
]) {
  test(`the page starts as it was left and is typed in before its host answers; ${what} (1100)`, async ({ page }) => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
    const start = (at: { port?: number; token?: string } = {}) => startHub({ root, staticDir: STATIC, ...at, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
    let hub = await start();
    const made = await hub.hub.create('Grant');
    const path = join(made.path, 'plan.md');
    const { port } = new URL(hub.url);
    const { token } = hub;
    try {
      if (unheard) await page.addInitScript(() => {
        for (const leaving of ['pagehide', 'visibilitychange']) window.addEventListener(leaving, (e) => e.stopImmediatePropagation(), { capture: true });
      });
      writeFileSync(path, file);
      await page.goto(`${hub.url}/?token=${token}&name=Ada`);
      await page.getByTestId('file:plan.md').click();
      const editor = page.getByTestId('editor');
      await expect(editor).toContainText(typedIn);
      if (unheard) await expect.poll(() => page.evaluate(() => localStorage.getItem('kuraa:last-answers') ?? '')).toContain(typedIn);
      let release = () => {};
      const held = new Promise<void>((r) => (release = r));
      await page.route(/\/api\//, async (route) => {
        await held;
        await route.continue().catch(() => undefined);
      });
      await page.reload();
      await expect(page.getByTestId('file:plan.md')).toBeVisible();
      await page.getByTestId('editor-preview-text').getByText(typedIn).click();
      await page.keyboard.press(KEYS.lineEnd);
      await page.keyboard.type(early);
      await expect(editor).toBeHidden();
      await hub.close();
      writeFileSync(path, elsewhere);
      hub = await start({ port: Number(port), token });
      release();
      await expect(editor).toBeFocused();
      for (const text of both) {
        await expect(editor).toContainText(text);
        await expect.poll(() => readFileSync(path, 'utf8'), { timeout: 20_000 }).toContain(text);
      }
    } finally {
      await hub.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
}

// Where the person was in it too: the text shown as the page starts is there from the first, not from its top until the
// live editor is ready, moving the page under them.
test('the page starts where its document was left, before its host answers (1106)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    const made = await hub.hub.create('Grant');
    writeFileSync(join(made.path, 'plan.md'), `# Plan\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1} of the plan, walked and written down.\n`).join('\n')}`);
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await page.getByTestId('file:plan.md').click();
    const editor = page.getByTestId('editor');
    await editor.getByText('Paragraph 80 of').click();
    const top = () => page.locator('.editor-scroll:not(.editor-preview)').evaluate((el) => el.scrollTop);
    const left = await top();
    expect(left).toBeGreaterThan(500);
    // Kept a moment after it was scrolled (this place, not the one it was opened at, kept before).
    await expect.poll(() => page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('kuraa:tab-places'))?.[1] ?? '')).toContain(`"scroll":${left}`);
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/api\//, async (route) => {
      await held;
      await route.continue().catch(() => undefined);
    });
    // Each place the text is at, as it is painted.
    await page.addInitScript(() => {
      const seen: [string, number][] = ((window as unknown as { seen: [string, number][] }).seen = []);
      const look = () => {
        const p = document.querySelector('.editor-preview');
        const l = [...document.querySelectorAll<HTMLElement>('.editor-scroll:not(.editor-preview)')].find((e) => e.offsetParent && e.querySelector('[data-testid="editor"]'));
        if (p) seen.push(['preview', p.scrollTop]);
        else if (l) seen.push(['live', l.scrollTop]);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.reload();
    await expect(page.getByTestId('editor-preview-text')).toBeVisible();
    await expect(page.getByTestId('editor-preview-text').getByText('Paragraph 80 of')).toBeInViewport();
    release();
    await expect(editor).toBeVisible();
    const seen = () => page.evaluate(() => (window as unknown as { seen: [string, number][] }).seen);
    // Some frames of the live editor too, as it may be moved a moment after it is shown.
    await expect.poll(async () => (await seen()).filter(([what]) => what === 'live').length).toBeGreaterThan(20);
    const all = await seen();
    expect(all[0]![0]).toBe('preview');
    expect(all.filter(([, at]) => Math.abs(at - left) > 2)).toEqual([]);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('people are invited from the app: a link for anyone, joined elsewhere, then revoked', async ({ page }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const peers = { bootstrap: testnet.bootstrap as never };
  const mine = await startHub({ root: mkdtempSync(join(tmpdir(), 'kuraa-e2e-inv-a-')), staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  const theirs = await startHub({ root: mkdtempSync(join(tmpdir(), 'kuraa-e2e-inv-b-')), hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  // A third, for the link once revoked: one in already is let in where it is by any link for the workspace (0883), so
  // only a stranger shows that a revoked link lets no one in.
  const stranger = await startHub({ root: mkdtempSync(join(tmpdir(), 'kuraa-e2e-inv-c-')), hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  const hubCall = (h: typeof mine, path: string, body?: object) =>
    fetch(h.url + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  try {
    await hubCall(mine, '/hub/api/workspaces', { kind: 'new', name: 'Field notes' });
    await page.goto(`${mine.url}/?token=${mine.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');

    // On this device only, so far: Workspace settings offer to invite people.
    await openSettings(page);
    await page.getByTestId('settings-tab-workspace').click();
    await expect(page.getByTestId('devices')).toContainText('Only on this computer');
    await page.getByTestId('invite-button').click();
    const dialog = page.getByTestId('invite');
    // As a member, unless the link says admin (0066).
    await expect(dialog).toContainText('Invite as an Administrator');
    await dialog.getByTestId('invite-admin').check();
    // Its (?) says what an admin may do, and leaves the box as it was.
    await dialog.getByTestId('help-tip').click();
    await expect(page.getByTestId('help-tip-text')).toContainText('invite and remove people');
    await expect(dialog.getByTestId('invite-admin')).toBeChecked();
    // A link for anyone makes no admins (0112): the choice goes, and the link is for members.
    await dialog.getByTestId('invite-anyone').click();
    await expect(dialog.getByTestId('invite-admin')).toHaveCount(0);
    await dialog.getByTestId('invite-expiry').selectOption({ label: 'in a day' });
    await dialog.getByTestId('invite-create').click();
    const code = await dialog.getByTestId('invite-code').inputValue();
    expect(code).toMatch(/^kuraa-invite:/);
    // The links made here on a panel of their own, by what each is now.
    await expect(dialog.getByTestId('invite-links-open')).toContainText('1 still works');
    await dialog.getByTestId('invite-links-open').click();
    await expect(dialog.getByTestId('invite-links-active').locator('li')).toHaveCount(1);
    await expect(dialog.getByTestId('invite-links-active')).toContainText('For anyone with the link');

    // Someone joins with it, on their own hub.
    const joined = await hubCall(theirs, '/hub/api/workspaces', { kind: 'join', invitation: code, name: 'Ada’s notes' });
    expect(joined.status).toBe(201);

    // Revoked here: it lets no one else in, and moves to Revoked.
    await dialog.getByTestId('invite-links').getByRole('button', { name: 'Revoke' }).click();
    await expect(dialog.getByTestId('invite-links-revoked').locator('li')).toHaveCount(1);
    await expect(dialog.getByTestId('invite-links-active')).toHaveCount(0);
    await dialog.getByTestId('invite-links-back').click();
    await expect(dialog.getByTestId('invite-links-open')).toContainText('none still work');
    await dialog.getByRole('button', { name: 'Done' }).click();
    const late = await hubCall(stranger, '/hub/api/workspaces', { kind: 'join', invitation: code, name: 'Too late' });
    expect(late.status).toBe(400);

    // Workspace settings now show the device that joined: the same person's (both hubs are theirs here), so another of
    // their computers, in their own view (0111).
    await openSettings(page);
    await page.getByTestId('settings-tab-workspace').click();
    await page.getByTestId('devices').locator('[data-testid^="person:"]').first().click();
    await expect(page.getByTestId('member-devices').locator('[data-testid^="state:"]')).toHaveText([/online/], { timeout: 15_000 });
  } finally {
    await stranger.close();
    await theirs.close();
    await mine.close();
    await testnet.destroy();
  }
});

test('an invite link shown as words, typed in another app’s Add workspace, which joins by it (0171)', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const peers = { bootstrap: testnet.bootstrap as never };
  const mine = await startHub({ root: mkdtempSync(join(tmpdir(), 'kuraa-e2e-words-a-')), staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  const theirs = await startHub({ root: mkdtempSync(join(tmpdir(), 'kuraa-e2e-words-b-')), staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers });
  try {
    await fetch(`${mine.url}/hub/api/workspaces`, { method: 'POST', headers: { authorization: `Bearer ${mine.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name: 'Field notes' }) });
    await page.goto(`${mine.url}/?token=${mine.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Field notes');
    await openSettings(page);
    await page.getByTestId('settings-tab-workspace').click();
    await page.getByTestId('invite-button').click();
    const invite = page.getByTestId('invite');
    // The words come as the link is made, beside it (0515).
    await invite.getByTestId('invite-create').click();
    const words = invite.getByTestId('pairing-code');
    await expect(words).toHaveText(/^[a-z]+ [a-z]+ [a-z]+ [a-z]+$/);
    await expect(invite.getByTestId('pairing-state')).toHaveAttribute('data-state', 'waiting');
    const code = (await words.textContent())!;

    // Bo, in their own app: Add a workspace › Invite link, the words typed there.
    const bo = await (await browser.newContext()).newPage();
    await bo.goto(`${theirs.url}/?token=${theirs.token}&name=Bo`);
    await bo.getByTestId('add-workspace-button').click();
    const add = bo.getByTestId('add-workspace');
    await add.getByTestId('add-workspace-join').click();
    await add.getByTestId('add-workspace-invitation').fill(code);
    await add.getByTestId('add-workspace-submit').click();
    await expect(add).toHaveCount(0, { timeout: 60_000 });
    await expect(bo.getByTestId('workspace-name')).toHaveText('Field notes');

    // Ada's dialog says, in the words' place, that the code was taken, and then who was let in by it (0518).
    const handed = invite.getByTestId('invite-handed');
    await expect(invite.getByTestId('pairing-code')).toHaveCount(0, { timeout: 15_000 });
    await expect(handed).toHaveAttribute('data-state', 'in', { timeout: 15_000 });
    // By the name the link's record gives whoever it let in (here both hubs are one person's, so not Bo's).
    await expect(handed).toContainText(/\S is in/);
  } finally {
    await theirs.close();
    await mine.close();
    await testnet.destroy();
  }
});

test('a workspace whose folder is gone is listed as such, asked after, and taken off the list from it (0700)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-gone-'));
  const first = await startHub({ root, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = (name: string) => fetch(`${first.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${first.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }),
  });
  expect((await add('Kept')).status).toBe(201);
  expect((await add('Gone')).status).toBe(201);
  await first.close();
  rmSync(join(root, 'gone'), { recursive: true, force: true });
  const hub = await startHub({ root, token: first.token, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace:gone').click();
    // Where did it go? Find it…, or taken off the list (deleted).
    await expect(page.getByTestId('ask')).toContainText('The folder of “Gone” is no longer');
    await expect(page.getByRole('button', { name: 'Find it…' })).toBeVisible();
    await page.getByTestId('ask-other').click();
    // Taken off by the hub first (its history put away, slow on a busy runner), then the list read again by the page: the
    // menu, which lists what the page had as it opened, opened again until then.
    await expect.poll(() => JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8')).map((w: { id: string }) => w.id), { timeout: 20_000 }).toEqual(['kept']);
    await expect(async () => {
      await page.keyboard.press('Escape');
      await page.getByTestId('workspace-switcher').click({ timeout: 2_000 });
      await expect(page.getByTestId('workspace:kept')).toBeVisible({ timeout: 2_000 });
      await expect(page.getByTestId('workspace:gone')).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 20_000 });
  } finally {
    await hub.close();
  }
});

test('the workspaces open by their places in the order, the first by ⌃⌘1 in a browser on a Mac, and follow it as it is arranged (0532)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-keys-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = (name: string) => fetch(`${hub.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }),
  });
  expect((await add('Thesis')).status).toBe(201);
  expect((await add('Fieldwork')).status).toBe(201);
  // A browser on a Mac, whatever this one runs on: ⌃⌘ with the number, as ⌘ with it is the browser's tabs'.
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    // Each has its key at first, by its place: Fieldwork, added second, by ⌃⌘2.
    await page.keyboard.press('Control+Meta+2');
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');

    // Shown beside each in Settings › You; moved first, Fieldwork takes ⌃⌘1.
    await openYourSettings(page);
    await expect(page.getByTestId('workspace-key:thesis')).toHaveText('⌃⌘1');
    await expect(page.getByTestId('workspace-key:fieldwork')).toHaveText('⌃⌘2');
    await page.getByTestId('workspace-up:fieldwork').click();
    await expect(page.getByTestId('workspace-key:fieldwork')).toHaveText('⌃⌘1');
    await expect(page.getByTestId('workspace-key:thesis')).toHaveText('⌃⌘2');
    await page.getByTestId('settings-close').click();

    await page.keyboard.press('Control+Meta+2');
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    // Shown beside it in the workspaces' menu, and in the shortcuts sheet.
    await page.getByTestId('workspace-switcher').click();
    await expect(page.getByTestId('workspace:fieldwork')).toContainText('⌃⌘1');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Meta+1');
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');
    // No third workspace: its key does nothing.
    await page.keyboard.press('Control+Meta+3');
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');
    // With Go to file open too (0902): that workspace opened, Go to file closed as it is.
    await page.keyboard.press('Meta+P');
    await expect(page.getByTestId('quick-open-input')).toBeFocused();
    await page.keyboard.press('Control+Meta+2');
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    await expect(page.getByTestId('quick-open')).toHaveCount(0);
    await page.keyboard.press('Control+Meta+1');
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');
    await page.keyboard.press('ControlOrMeta+/');
    await expect(page.locator('.help-row', { hasText: 'Open Thesis' })).toContainText('⌃⌘2');
  } finally {
    await hub.close();
  }
});

test('another workspace opened in Settings, by its key or the chooser, Settings staying open on it at the same section (0552)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-switch-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = (name: string) => fetch(`${hub.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }),
  });
  expect((await add('Thesis')).status).toBe(201);
  expect((await add('Fieldwork')).status).toBe(201);
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    await openSettings(page);
    await expect(page.getByTestId('settings-workspace-name')).toHaveText('Thesis');
    await expect(page.getByTestId('settings-switch-workspace')).toHaveValue('thesis');

    // Its key, with Settings open: Settings stays, at Workspace, now Fieldwork's; the page behind follows.
    await page.keyboard.press('Control+Meta+2');
    await expect(page.getByTestId('settings-workspace-name')).toHaveText('Fieldwork');
    await expect(page.getByTestId('settings-window')).toBeVisible();
    await expect(page.getByTestId('settings-switch-workspace')).toHaveValue('fieldwork');
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');

    // The chooser at the window's foot, from another section: it stays there.
    await page.getByTestId('settings-tab-components').click();
    await page.getByTestId('settings-switch-workspace').selectOption('thesis');
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    await expect(page.getByTestId('settings-tab-components')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('settings-tab-workspace')).toContainText('Thesis');
  } finally {
    await hub.close();
  }
});

test('how a workspace treats its files is set in Settings › Workspace: names from files, .txt files read as Markdown (1153)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-files-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const made = await hub.hub.create('Thesis');
  const dir = join(root, made.id);
  const kept = () => (JSON.parse(readFileSync(join(dir, '.kuraa', 'workspace.json'), 'utf8')) as { parameters?: unknown }).parameters;
  writeFileSync(join(dir, 'day.txt'), '# Harbour\n\nThe tide rose.\n');
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('file:day.txt')).toBeVisible();
    await openSettings(page);
    await expect(page.getByTestId('workspace-naming')).not.toBeChecked();
    await page.getByTestId('workspace-naming').check();
    await expect.poll(kept).toEqual({ naming: 'file' });
    await page.getByTestId('workspace-reads-txt').check();
    await expect.poll(kept).toEqual({ naming: 'file', reads: { '.txt': 'pandoc-markdown' } });
    await expect(page.getByTestId('workspace-naming')).toBeChecked();
    await page.getByTestId('settings-close').click();
    // Opened again for it: the note is a document in the editor, its heading one.
    await page.getByTestId('file:day.txt').click();
    await expect(page.getByTestId('editor').locator('h1, h2').getByText('Harbour')).toBeVisible({ timeout: 30_000 });
    // Off again, in writing: over what a kind of workspace would have it be.
    await openSettings(page);
    await page.getByTestId('workspace-naming').uncheck();
    await expect.poll(kept).toEqual({ naming: 'title', reads: { '.txt': 'pandoc-markdown' } });
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('a workspace taken off with its folder, and one deleted: each folder kept where there is no Trash, and said (0545)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-delete-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = (name: string) => fetch(`${hub.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }),
  });
  expect((await add('Thesis')).status).toBe(201);
  expect((await add('Fieldwork')).status).toBe(201);
  const kept = join(root, 'Deleted workspaces');
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');

    // Remove this device…, the box ticked: off the list, its folder kept (a browser's hub has no Trash), and said.
    await openSettings(page);
    await page.getByTestId('menu-remove-workspace').click();
    const ask = page.getByTestId('ask');
    await expect(ask).toContainText('You stay in the workspace');
    await ask.getByTestId('ask-check').check();
    await ask.getByRole('button', { name: 'Remove this device' }).click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');
    await expect(page.getByTestId('notice')).toContainText('is kept for 30 days');
    expect(existsSync(join(root, 'thesis'))).toBe(false);
    expect(readdirSync(kept)).toEqual([expect.stringMatching(/^thesis \(deleted \d{4}-\d{2}-\d{2}\)$/)]);

    // Delete this workspace…: no one else is in one that does not sync. Cancelled, nothing happens; then deleted.
    await openSettings(page);
    await page.getByTestId('menu-delete-workspace').click();
    await expect(ask).toContainText('deleted on all your devices');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    expect(existsSync(join(root, 'fieldwork'))).toBe(true);
    await openSettings(page);
    await page.getByTestId('menu-delete-workspace').click();
    await ask.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('notice')).toContainText('The folder of “Fieldwork” is kept for 30 days');
    expect(existsSync(join(root, 'fieldwork'))).toBe(false);
    await expect(page.getByText('Cannot reach the host')).toHaveCount(0);
    expect(readdirSync(kept)).toHaveLength(2);
    const list = await (await fetch(`${hub.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${hub.token}` } })).json() as { workspaces: unknown[] };
    expect(list.workspaces).toEqual([]);
  } finally {
    await hub.close();
  }
});

test('the workspaces are arranged in Settings › You, by ↑ and ↓ or dragged, and the menu lists them so (0463)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-order-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = (name: string) => fetch(`${hub.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name }),
  });
  for (const name of ['Thesis', 'Fieldwork', 'Letters']) expect((await add(name)).status).toBe(201);
  const menuOrder = async () => {
    await page.getByTestId('workspace-switcher').click();
    const ids = await page.locator('[data-testid^="workspace:"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice('workspace:'.length)));
    await page.keyboard.press('Escape');
    return ids;
  };
  const rows = () => page.locator('[data-testid^="workspace-row:"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice('workspace-row:'.length)));
  try {
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    // As they were added, at first.
    expect(await menuOrder()).toEqual(['thesis', 'fieldwork', 'letters']);

    await openYourSettings(page);
    await expect(page.getByTestId('workspace-up:thesis')).toBeDisabled();
    await page.getByTestId('workspace-up:letters').click();
    await expect.poll(rows).toEqual(['thesis', 'letters', 'fieldwork']);
    // Dragged by its name: Fieldwork onto the top of Thesis's row, so first.
    await page.getByTestId('workspace-row:fieldwork').locator('.workspace-key-name').dragTo(page.getByTestId('workspace-row:thesis'), { targetPosition: { x: 40, y: 3 } });
    await expect.poll(rows).toEqual(['fieldwork', 'thesis', 'letters']);
    await page.getByTestId('settings-close').click();

    expect(await menuOrder()).toEqual(['fieldwork', 'thesis', 'letters']);
    // Kept with your settings: the same after the page is opened again.
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    expect(await menuOrder()).toEqual(['fieldwork', 'thesis', 'letters']);

    // Hidden from the menu by its box (0880): its row stays, greyed; the menu leaves it out; kept after a reload too.
    await openYourSettings(page);
    await page.getByTestId('workspace-in-menu:letters').uncheck();
    await expect(page.getByTestId('workspace-row:letters')).toHaveClass(/workspace-hidden/);
    await page.getByTestId('settings-close').click();
    expect(await menuOrder()).toEqual(['fieldwork', 'thesis']);
    await page.reload();
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    expect(await menuOrder()).toEqual(['fieldwork', 'thesis']);
    // The open one is listed whether or not: hidden, Thesis stays in the menu while open.
    await openYourSettings(page);
    await page.getByTestId('workspace-in-menu:thesis').uncheck();
    await page.getByTestId('workspace-in-menu:letters').check();
    await page.getByTestId('settings-close').click();
    expect(await menuOrder()).toEqual(['fieldwork', 'thesis', 'letters']);
  } finally {
    await hub.close();
  }
});

test('a first copy waiting for its history shows how far it has come, from none to all, and says when nothing has come for a while (0927)', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-copied-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const add = await fetch(`${hub.url}/hub/api/workspaces`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name: 'App Testing' }),
  });
  expect(add.status).toBe(201);
  // The hub's list, as a copy waiting for its history says it, its count as the test sets it: none yet at first.
  const MB = 1024 ** 2;
  let waits: object | null = { why: 'arriving' };
  await page.route('**/hub/api/workspaces', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const list = (await (await route.fetch()).json()) as { workspaces: Record<string, unknown>[] };
    return route.fulfill({ json: { ...list, workspaces: list.workspaces.map((w) => (waits ? { ...w, awaiting: true, waits } : w)) } });
  });
  try {
    // At a phone's width, as on the iPhone where it was asked for.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await page.getByTestId('show-navigation').click();
    const band = page.getByTestId('workspace-waiting');
    const words = page.getByTestId('workspace-progress-words');
    const line = page.getByTestId('workspace-waiting-line');
    await expect(band).toContainText('Still being copied');
    await expect(line).toHaveText('Its history is coming in.');
    await expect(page.getByTestId('workspace-progress')).toHaveCount(0);
    // What there is said: a bar from none, filling as it comes, in the band and on the row in the menu.
    waits = { why: 'arriving', came: { came: 0, of: 480 * MB, quiet: 0 } };
    await expect(words).toHaveText('0 of 480 MB', { timeout: 10_000 });
    waits = { why: 'arriving', came: { came: 120 * MB, of: 480 * MB, quiet: 1000 } };
    await expect(words).toHaveText('120 of 480 MB', { timeout: 10_000 });
    const bar = page.getByTestId('workspace-progress').getByRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow', '25');
    const fill = await bar.evaluate((b) => (b.firstElementChild as HTMLElement).getBoundingClientRect().width / b.getBoundingClientRect().width);
    expect(fill).toBeGreaterThan(0.2);
    expect(fill).toBeLessThan(0.3);
    // The bar and its words within the band, at a phone's width.
    const box = (await band.boundingBox())!;
    for (const shown of [bar, words]) {
      const b = (await shown.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(box.x);
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    }
    await page.getByTestId('workspace-switcher').click();
    await expect(page.locator('[data-testid^="workspace-progress:"]')).toContainText('120 of 480 MB');
    await page.keyboard.press('Escape');
    // Nothing come for a while, connected: said, the bar kept.
    waits = { why: 'arriving', came: { came: 120 * MB, of: 480 * MB, quiet: 45_000 } };
    await expect(line).toHaveText('Nothing has arrived for half a minute. It carries on by itself.', { timeout: 10_000 });
    await expect(words).toHaveText('120 of 480 MB');
    // All of it here: being opened. Then come: the band gone.
    waits = { why: 'arriving', came: { came: 480 * MB, of: 480 * MB, quiet: 0 } };
    await expect(words).toHaveText('480 of 480 MB', { timeout: 10_000 });
    await expect(line).toHaveText('All here. Opening…');
    waits = null;
    await expect(band).toHaveCount(0, { timeout: 10_000 });
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('at a phone\'s width (0294), another workspace chosen in the drawer leaves it open; a file opened from it still closes it', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-drawer-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  const call = (path: string, body: object) => fetch(`${hub.url}${path}`, {
    method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  for (const name of ['Thesis', 'Fieldwork']) expect((await call('/hub/api/workspaces', { kind: 'new', name })).status).toBe(201);
  expect((await call('/w/thesis/api/files', { path: 'chapter.md', content: '---\ntitle: Chapter one\n---\n\nIt begins.\n' })).status).toBe(201);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    const show = page.getByTestId('show-navigation');
    const scrim = page.getByTestId('nav-scrim');
    // A file open in Thesis, so that each workspace's panes show something else.
    await show.click();
    await page.getByTestId('file:chapter.md').click();
    await expect(page.getByTestId('editor')).toContainText('It begins.');
    await expect(scrim).toBeHidden();

    // Fieldwork chosen in the drawer: the drawer stays open, on Fieldwork.
    await show.click();
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace:fieldwork').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Fieldwork');
    await expect(page.getByTestId('sidebar')).toBeVisible();
    await expect(scrim).toBeVisible();
    // And back to Thesis, its file shown again behind it: still open.
    await page.getByTestId('workspace-switcher').click();
    await page.getByTestId('workspace:thesis').click();
    await expect(page.getByTestId('workspace-name')).toHaveText('Thesis');
    await expect(page.getByTestId('editor')).toContainText('It begins.');
    await expect(scrim).toBeVisible();
    await expect(page.getByTestId('file:chapter.md')).toBeVisible();

    // A file opened from it closes it, as before.
    await page.getByTestId('file:chapter.md').click();
    await expect(scrim).toBeHidden();
  } finally {
    await hub.close();
  }
});

test('a workspace in a folder a cloud service keeps is said to be, and moved out of it into the workspaces’ folder (0103)', async ({ page }) => {
  // A home of the test's own, with a Dropbox folder in it: found as Dropbox's by its name (cloud.ts).
  const home = mkdtempSync(join(tmpdir(), 'kuraa-e2e-home-'));
  const inCloud = join(home, 'Dropbox', 'notes');
  mkdirSync(inCloud, { recursive: true });
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git(inCloud, 'init', '-q', '-b', 'main');
  git(inCloud, 'config', 'user.name', 'Ada');
  git(inCloud, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(inCloud, 'plan.md'), '---\ntitle: The plan\n---\n\nKept in the cloud.\n');
  git(inCloud, 'add', '-A');
  git(inCloud, 'commit', '-q', '-m', 'Initial');
  const was = process.env.HOME;
  process.env.HOME = home;
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    const w = await hub.hub.places.openFolder(inCloud, false);
    expect(w.cloud).toBe('Dropbox');
    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('notes');
    const notice = page.getByTestId('notice');
    await expect(notice).toContainText('in a Dropbox folder');
    await notice.getByTestId('move-out-of-cloud').click();
    await expect(page.getByTestId('ask')).toContainText(`into ${root}`);
    await page.getByTestId('ask').getByRole('button', { name: 'Move', exact: true }).click();
    await expect(notice).toContainText('Moved “notes” to', { timeout: 60_000 });
    // Where the workspaces are now, its history with it; nothing left in the cloud's folder; open again, as it was.
    expect(existsSync(inCloud)).toBe(false);
    const moved = readdirSync(root).find((d) => existsSync(join(root, d, 'plan.md')))!;
    expect(git(join(root, moved), 'log', '--format=%s')).toContain('Initial');
    await expect(page.getByTestId('workspace-name')).toHaveText('notes');
    await page.getByTestId('file:plan.md').click();
    await expect(page.getByTestId('editor')).toContainText('Kept in the cloud.');
  } finally {
    process.env.HOME = was;
    await hub.close();
    rmSync(home, { recursive: true, force: true });
  }
});

test('a file moved to another workspace by Move to…: its folders offered once it is chosen, the file there and gone from here (0393)', async ({ page }) => {
  test.setTimeout(60_000);
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-move-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    const one = await hub.hub.create('One');
    const two = await hub.hub.create('Two');
    const add = async (id: string, path: string, content: string) => {
      const r = await fetch(`${hub.url}/w/${id}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content }) });
      expect(r.status).toBe(201);
    };
    await add(one.id, 'Notes/leaving.md', '---\ntitle: Leaving\n---\n\nOff to the other one.\n');
    await add(two.id, 'Inbox/kept.md', '---\ntitle: Kept\n---\n\nStays.\n');

    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('One');
    await page.getByTestId('file:Notes/leaving.md').click({ button: 'right' });
    await page.getByTestId('context:move-to').click();
    const dialog = page.getByTestId('move-to');
    // This workspace's folders first, its own marked.
    await expect(dialog.getByTestId('move-to:Notes')).toBeDisabled();
    await expect(dialog.getByTestId('move-to:Inbox')).toHaveCount(0);
    // The other's, once chosen: every one offered.
    await dialog.getByTestId('move-to-workspace').selectOption({ label: 'Two' });
    await expect(dialog.getByTestId('move-to:Inbox')).toBeEnabled();
    await expect(dialog.getByTestId('move-to:Notes')).toHaveCount(0);
    await dialog.getByTestId('move-to:Inbox').click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('notice')).toContainText('to Two');
    await expect(page.getByTestId('file:Notes/leaving.md')).toHaveCount(0);
    expect(readFileSync(join(two.path!, 'Inbox', 'leaving.md'), 'utf8')).toContain('Off to the other one.');
    expect(existsSync(join(one.path!, 'Notes', 'leaving.md'))).toBe(false);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('several chosen together moved by Move to…: within the workspace, still chosen where they went; then to another workspace (0542)', async ({ page }) => {
  test.setTimeout(60_000);
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-move-all-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    const one = await hub.hub.create('One');
    const two = await hub.hub.create('Two');
    const add = async (id: string, path: string, content: string) => {
      const r = await fetch(`${hub.url}/w/${id}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content }) });
      expect(r.status).toBe(201);
    };
    await add(one.id, 'a.md', '---\ntitle: Alpha\n---\n\nFirst.\n');
    await add(one.id, 'b.md', '---\ntitle: Beta\n---\n\nSecond.\n');
    await add(one.id, 'Notes/kept.md', '---\ntitle: Kept\n---\n\nStays.\n');
    await add(one.id, 'Drafts/c.md', '---\ntitle: Gamma\n---\n\nThird.\n');
    await add(two.id, 'Inbox/there.md', '---\ntitle: There\n---\n\nAlready.\n');

    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('One');
    const chosenRows = () => page.locator('.files-tree .files-chosen').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path));

    // Two chosen, moved into a folder of this workspace together: still chosen, where they are now.
    await page.getByTestId('file:a.md').click();
    await page.getByTestId('file:b.md').click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await expect.poll(chosenRows).toEqual(['a.md', 'b.md']);
    await page.getByTestId('file:b.md').click({ button: 'right' });
    await expect(page.getByTestId('context:move-to')).toHaveText('Move 2 items to…');
    await page.getByTestId('context:move-to').click();
    const dialog = page.getByTestId('move-to');
    await expect(dialog.getByRole('heading')).toHaveText('Move 2 items to');
    await expect(dialog.getByTestId('move-to:')).toBeDisabled();
    await dialog.getByTestId('move-to:Notes').click();
    await expect(page.getByTestId('file:Notes/a.md')).toBeVisible();
    await expect(page.getByTestId('file:Notes/b.md')).toBeVisible();
    await expect.poll(chosenRows).toEqual(['Notes/a.md', 'Notes/b.md']);

    // A folder and a file chosen, moved to the other workspace together.
    await page.getByTestId('file:Notes/a.md').click();
    await page.getByTestId('folder:Drafts').click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await page.getByTestId('folder:Drafts').click({ button: 'right' });
    await expect(page.getByTestId('context:move-folder-to')).toHaveText('Move 2 items to…');
    await page.getByTestId('context:move-folder-to').click();
    await dialog.getByTestId('move-to-workspace').selectOption({ label: 'Two' });
    await dialog.getByTestId('move-to:Inbox').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('notice')).toContainText('Moved 2 items to Two.');
    await expect(page.getByTestId('file:Notes/a.md')).toHaveCount(0);
    await expect(page.getByTestId('folder:Drafts')).toHaveCount(0);
    await expect(page.getByTestId('file:Notes/b.md')).toBeVisible();
    expect(readFileSync(join(two.path!, 'Inbox', 'a.md'), 'utf8')).toContain('First.');
    expect(readFileSync(join(two.path!, 'Inbox', 'Drafts', 'c.md'), 'utf8')).toContain('Third.');
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('several chosen together deleted: files at once, said once and undone together; with a folder among them, asked once (0989)', async ({ page }) => {
  test.setTimeout(60_000);
  const root = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-delete-all-'));
  const hub = await startHub({ root, staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS } });
  try {
    const one = await hub.hub.create('One');
    const add = async (path: string, content: string) => {
      const r = await fetch(`${hub.url}/w/${one.id}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content }) });
      expect(r.status).toBe(201);
    };
    await add('a.md', '---\ntitle: Alpha\n---\n\nFirst.\n');
    await add('b.md', '---\ntitle: Beta\n---\n\nSecond.\n');
    await add('kept.md', '---\ntitle: Kept\n---\n\nStays.\n');
    await add('Drafts/c.md', '---\ntitle: Gamma\n---\n\nThird.\n');

    await page.goto(`${hub.url}/?token=${hub.token}&name=Ada`);
    await expect(page.getByTestId('workspace-name')).toHaveText('One');

    // Two files chosen, deleted together from the menu: not asked, said once, one Undo bringing both back.
    await page.getByTestId('file:a.md').click();
    await page.getByTestId('file:b.md').click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await page.getByTestId('file:b.md').click({ button: 'right' });
    await expect(page.getByTestId('context:delete')).toHaveText('Delete 2 items');
    await page.getByTestId('context:delete').click();
    await expect(page.getByTestId('notice')).toContainText('Deleted 2 items.');
    await expect(page.getByTestId('file:a.md')).toHaveCount(0);
    await expect(page.getByTestId('file:b.md')).toHaveCount(0);
    expect(existsSync(join(one.path!, 'a.md'))).toBe(false);
    await page.getByTestId('notice-undo').click();
    await expect(page.getByTestId('file:a.md')).toBeVisible();
    await expect(page.getByTestId('file:b.md')).toBeVisible();
    await expect.poll(() => existsSync(join(one.path!, 'b.md'))).toBe(true);

    // A folder and a file chosen: asked once, then both gone, the file not chosen kept.
    await page.getByTestId('file:a.md').click();
    await page.getByTestId('folder:Drafts').click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await page.getByTestId('folder:Drafts').click({ button: 'right' });
    await expect(page.getByTestId('context:delete-folder')).toHaveText('Delete 2 items…');
    await page.getByTestId('context:delete-folder').click();
    await expect(page.getByTestId('ask')).toContainText('Delete 2 items? They are deleted for everyone.');
    await page.getByTestId('ask').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('folder:Drafts')).toHaveCount(0);
    await expect(page.getByTestId('file:a.md')).toHaveCount(0);
    await expect(page.getByTestId('file:kept.md')).toBeVisible();
    expect(existsSync(join(one.path!, 'Drafts', 'c.md'))).toBe(false);
  } finally {
    await hub.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('the welcome on a hub with no workspace shows its words for another device of yours, nothing to paste (0386, 0702)', async ({ page }) => {
  test.setTimeout(120_000);
  const base = mkdtempSync(join(tmpdir(), 'kuraa-e2e-hub-welcome-'));
  const was = process.env.KURAA_PERSON;
  process.env.KURAA_PERSON = join(base, 'kuraa', 'person.json');
  // Its words shown once they can be found (0748): on a network of the test's own, not the public one.
  const testnet = await createTestnet(3);
  const hub = await startHub({ root: join(base, 'workspaces'), token: 'tok', staticDir: STATIC, hosts: { features: standardFeatures, manifests: standardManifests, timings: TIMINGS }, peers: { bootstrap: testnet.bootstrap as never } });
  try {
    await page.goto(`${hub.url}/?token=tok`);
    const welcome = page.getByRole('dialog', { name: 'Welcome to Kuraa' });
    await expect(welcome.getByLabel('Your name')).toBeVisible();
    await welcome.getByTestId('welcome-existing').click();
    await welcome.getByTestId('welcome-other-device').click();
    // This hub's words, for the device holding your identity to type (pairing's own tests pair two hosts).
    await expect(welcome.getByTestId('pairing-code')).toHaveText(/^\S+ \S+ \S+ \S+$/);
    await expect(welcome.getByTestId('welcome-paste')).toHaveCount(0);
    expect(await readPerson(process.env.KURAA_PERSON)).toBeNull();
    await welcome.getByTestId('welcome-back').click();
    await welcome.getByTestId('welcome-new').click();
    await expect(welcome.getByLabel('Your name')).toBeVisible();
  } finally {
    await hub.close();
    await testnet.destroy();
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
    rmSync(base, { recursive: true, force: true });
  }
});
