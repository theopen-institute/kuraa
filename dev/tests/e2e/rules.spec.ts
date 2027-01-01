// Who can change what (0066): an admin says who may change a document, in
// Workspace settings; on another person's device it opens read only, saying
// who may, with nothing to edit it by; the admin's edits reach it. On a local DHT.
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { KEYS } from './env.js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet from 'hyperdht/testnet.js';
import { joinWorkspace, startHost } from '../../../core/host/test/kuraa-host.js';
import { createPerson } from '../../../core/host/src/peers/person.js';
import { keptKey } from '../../../core/host/src/base/keys.js';
import { openSettings } from './settings.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';

// Contexts a test opens are closed when it ends: left open, each keeps a page connected to the host for the rest of the run.
const contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts.splice(0)) await c.close().catch(() => undefined);
});
async function ownContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  contexts.push(context);
  return context;
}

const STATIC = fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));
const TIMINGS = { flushMs: 200, idleCommitMs: 800, maxCommitMs: 10_000, dropMs: 1000 };

test('an admin says who can change a document; to someone else it is read only, and her edits reach them', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-rules-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n\n```r\n1 + 1\n```\n');
  writeFileSync(join(dirA, 'other.md'), 'Anyone may write here.\n');
  // Annotations on: a reader comments on what they may not change (0082).
  mkdirSync(join(dirA, '.kuraa'));
  writeFileSync(join(dirA, '.kuraa/features.json'), '{\n  "annotations": {\n    "on": true\n  }\n}\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-rules-keys-'));
  const asAda = { ...peers, person: await createPerson('Ada', join(keys, 'ada', 'person.json')), signing: await keptKey(join(keys, 'ada', 'signing.json')) };
  const boPerson = await createPerson('Bo', join(keys, 'bo', 'person.json'));
  const asBo = { ...peers, person: boPerson, signing: await keptKey(join(keys, 'bo', 'signing.json')) };
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-rules-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: boPerson, signing: asBo.signing });
  git(dirB, 'config', 'user.name', 'Bo');
  git(dirB, 'config', 'user.email', 'bo@example.org');
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');

    // Ada, the workspace's admin: only she may change notes.md.
    await openSettings(ada);
    await ada.getByTestId('settings-tab-workspace').click();
    const rules = ada.getByTestId('rules');
    await expect(rules.getByTestId('changers-everyone')).toHaveAttribute('aria-pressed', 'true');
    await expect(rules.getByTestId('permission-list')).toHaveCount(0);
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 15_000 }).toBe(2);
    // Another file's permissions, from the overview: the same dialog as a document's.
    await rules.getByTestId('rule-path').fill('notes.md');
    await rules.getByTestId('rule-open').click();
    const perms = ada.getByTestId('permissions-dialog');
    await perms.getByTestId('write-me').check();
    await perms.getByTestId('permissions-save').click();
    await expect(perms).toBeHidden();
    // The overview lists it.
    await openSettings(ada);
    await ada.getByTestId('settings-tab-workspace').click();
    await expect(ada.getByTestId('rules').getByTestId('permission:notes.md')).toContainText('changed by Ada');
    await ada.keyboard.press('Escape');

    // On Bo's device: read only, saying who may change it.
    await expect(bo.getByTestId('read-only')).toContainText('Only Ada can change this document', { timeout: 20_000 });
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'false');
    // Nothing to edit it by (0072).
    await expect(bo.getByTestId('suggest')).toHaveCount(0);
    // But a reader comments (0082): a word of it selected, Comment is in its right-click menu (0791), which has Copy but
    // neither Cut nor Paste, and the comment is kept in a file of Bo's own, beside it.
    const word = await bo.getByTestId('editor').evaluate((ed) => {
      const p = [...ed.querySelectorAll('p')].find((x) => x.textContent?.includes('tide'))!;
      const n = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode()!;
      const r = document.createRange();
      r.setStart(n, n.textContent!.indexOf('tide'));
      r.setEnd(n, n.textContent!.indexOf('tide') + 4);
      const box = r.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
    await bo.mouse.dblclick(word.x, word.y);
    await bo.mouse.click(word.x, word.y, { button: 'right' });
    await expect(bo.getByTestId('text-menu:copy')).toBeVisible();
    await expect(bo.getByTestId('text-menu:paste')).toHaveCount(0);
    await bo.getByTestId('annotations-comment').click();
    await bo.getByTestId('comment-box-text').fill('Which tide?');
    await bo.getByTestId('comment-box-text').press('Enter');
    const mine = join(dirB, `notes.md.annotations/@${boPerson.id}.jsonld`);
    await expect.poll(() => (existsSync(mine) ? readFileSync(mine, 'utf8') : ''), { timeout: 15_000 }).toContain('Which tide?');
    expect(readFileSync(mine, 'utf8')).toMatch(/"exact": ?"tide"/);
    // Nor is anything offered that would change it (0136). Its code, which could be typed in when it was first
    // shown, cannot now, nor the language above it; a click below the last block adds no paragraph to type in;
    // and the menu (0192: about the document as a whole) opens as for anyone.
    await expect(bo.locator('.editor-code-node .cm-content')).toHaveAttribute('contenteditable', 'false');
    await expect(bo.locator('.editor-code-node-attr')).toHaveJSProperty('readOnly', true);
    const scroll = (await bo.locator('.editor-scroll').boundingBox())!;
    await bo.mouse.click(scroll.x + scroll.width / 2, scroll.y + scroll.height - 12);
    await bo.waitForTimeout(200);
    await expect(bo.getByTestId('editor').locator('p')).toHaveCount(1);
    await bo.getByTestId('document-menu-button').click();
    await expect(bo.getByTestId('menu-history')).toBeVisible();
    await bo.keyboard.press('Escape');
    // Nor does anything else on the page change it, typing or not (0066, as one rule): a target set in the Words
    // panel, which would be kept in its header, is not; its text, as Source shows it, as it was.
    await bo.getByTestId('document-menu-button').click();
    await bo.getByTestId('words-footer').click();
    await bo.getByTestId('words-document-target').fill('1,000');
    await bo.getByTestId('words-document-target').press('Enter');
    await bo.keyboard.press('Escape');
    await expect(bo.getByTestId('words-panel')).toBeHidden();
    await bo.getByTestId('document-menu-button').click();
    await bo.getByTestId('toggle-source').click();
    await expect(bo.locator('.editor-source')).toContainText('title: Field notes');
    await expect(bo.locator('.editor-source')).not.toContainText('target-words');
    await bo.getByTestId('document-menu-button').click();
    await bo.getByTestId('toggle-source').click();
    await expect(bo.getByTestId('editor')).toBeVisible();
    // Another document, which anyone may change, is not read only for the one before it having been; back, it is.
    await bo.getByTestId('file:other.md').click();
    await expect(bo.getByTestId('editor')).toContainText('Anyone may write here.');
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');
    await expect(bo.getByTestId('read-only')).toHaveCount(0);
    await bo.getByTestId('file:notes.md').click();
    await expect(bo.getByTestId('read-only')).toContainText('Only Ada can change this document');
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'false');
    await expect(bo.locator('.editor-code-node .cm-content')).toHaveAttribute('contenteditable', 'false');

    // Ada edits it.
    await ada.getByTestId('editor').getByText('The tide was out.').click();
    await ada.keyboard.press(KEYS.lineEnd);
    await ada.keyboard.type(' Bo saw a heron.');
    await expect(ada.getByTestId('editor')).toContainText('Bo saw a heron.');
    // It reaches Bo's device, still read only there.
    await expect(bo.getByTestId('editor')).toContainText('Bo saw a heron.', { timeout: 20_000 });
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'false');
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});

test('from a document’s settings: an admin says only she can change it; then back to what the workspace says', async ({ browser }) => {
  test.setTimeout(120_000);
  const testnet = await createTestnet(3);
  const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const dirA = mkdtempSync(join(tmpdir(), 'kuraa-e2e-perm-a-'));
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe tide was out.\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const peers = { bootstrap: testnet.bootstrap as never };
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-e2e-perm-keys-'));
  const asAda = { ...peers, person: await createPerson('Ada', join(keys, 'ada', 'person.json')), signing: await keptKey(join(keys, 'ada', 'signing.json')) };
  const boPerson = await createPerson('Bo', join(keys, 'bo', 'person.json'));
  const asBo = { ...peers, person: boPerson, signing: await keptKey(join(keys, 'bo', 'signing.json')) };
  const a = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirA, staticDir: STATIC, timings: TIMINGS, peers: asAda, invites: { peers: asAda } });
  const dirB = join(mkdtempSync(join(tmpdir(), 'kuraa-e2e-perm-b-')), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'laptop', bootstrap: peers.bootstrap, timeoutMs: 20_000, person: boPerson, signing: asBo.signing });
  const b = await startHost({ features: standardFeatures, manifests: standardManifests, dir: dirB, staticDir: STATIC, timings: TIMINGS, peers: asBo, invites: { peers: asBo } });
  try {
    const open = async (h: typeof a, name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${h.url}/?token=${h.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      await expect(page.getByTestId('editor')).toContainText('The tide was out.');
      return page;
    };
    const ada = await open(a, 'Ada');
    const bo = await open(b, 'Bo');
    await expect.poll(async () => (await a.host.peers!.people()).people.length, { timeout: 20_000 }).toBe(2);

    // Ada, from the document's settings (0646): only she can change it.
    await ada.getByTestId('document-menu-button').click();
    await ada.getByTestId('menu-document').click();
    await ada.getByTestId('document-permissions').click();
    const dialog = ada.getByTestId('permissions-dialog');
    // No rule of its own: the choice is named by whom that comes to (0876).
    await expect(dialog.getByTestId('permissions-write').getByRole('radio', { name: 'Everyone in the workspace' })).toBeChecked();
    await dialog.getByTestId('write-me').check();
    await dialog.getByTestId('permissions-save').click();
    await expect(dialog).toBeHidden();
    // Kept as a rule for the file, in the workspace's rules too.
    await expect.poll(async () => (await a.host.peers!.rules()).rules).toEqual([{ path: 'notes.md', by: [asAda.person.id] }]);

    // Bo: read only; the document's settings say who reads it and who can change it (0691), with no Change… for him.
    await expect(bo.getByTestId('read-only')).toContainText('Only Ada can change this document', { timeout: 20_000 });
    await bo.getByTestId('document-menu-button').click();
    await bo.getByTestId('menu-document').click();
    const his = bo.getByTestId('settings-document-permissions');
    await expect(his.getByTestId('document-writers')).toHaveText('Ada');
    await expect(his.getByTestId('document-readers')).toHaveText('Everyone in the workspace');
    await expect(his.getByTestId('document-permissions')).toHaveCount(0);
    await bo.keyboard.press('Escape');

    // Ada sets it back: as the workspace says (no rule of its own). Bo can change it again. Who reads it is answered late:
    // the dialog shows no choice before it knows them all, or the one made here would be put back.
    await ada.route('**/api/access?*', async (r) => {
      await new Promise((done) => setTimeout(done, 700));
      await r.continue();
    });
    await ada.getByTestId('document-menu-button').click();
    await ada.getByTestId('menu-document').click();
    await ada.getByTestId('document-permissions').click();
    // Read once, as soon as it is there: what it is now, not what it comes to.
    expect(await dialog.getByTestId('write-me').isChecked()).toBe(true);
    await dialog.getByTestId('write-inherit').check();
    await dialog.getByTestId('permissions-save').click();
    await expect(dialog).toBeHidden();
    await expect(bo.getByTestId('read-only')).toHaveCount(0, { timeout: 20_000 });
    await expect(bo.getByTestId('editor')).toHaveAttribute('contenteditable', 'true');
  } finally {
    await b.close();
    await a.close();
    await testnet.destroy();
  }
});
