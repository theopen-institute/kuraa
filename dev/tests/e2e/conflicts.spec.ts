// Conflicts a merge kept: both versions in the page, who wrote each, what both
// started from (0247), and a way to choose; the sidebar counts them until they
// are settled.
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { KEYS } from './env.js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../../core/host/test/kuraa-host.js';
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

const version = (by: string, commit: string, text: string) => `::: {.version by="${by}" commit="${commit}"}\n${text}\n:::`;
const conflict = (a: string, b: string, original: string) => `:::: {.conflict}\n${version('Ada', '3f2c1e0', a)}\n\n${version('Bo', '9a41d7b', b)}\n\n::: {.original}\n${original}\n:::\n::::`;
const DOC = `---\ntitle: Field notes\n---\n\n# Methods\n\n${conflict('Collected in spring.', 'Collected over two weeks in March.', 'Collected.')}\n\nDried at 60 °C.\n\n${conflict('Ada counted.', 'Bo counted.', 'Someone counted.')}\n`;

test('a conflict block shows both versions, and choosing settles it for everyone', async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-conflicts-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'notes.md'), DOC);
  git('add', '-A');
  git('commit', '-q', '-m', 'Merged, with conflicts');
  const host = await startHost({ features: standardFeatures, manifests: standardManifests,
    dir,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 200, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
  const onDisk = () => readFileSync(join(dir, 'notes.md'), 'utf8');
  try {
    const open = async (name: string) => {
      const page = await (await ownContext(browser)).newPage();
      await page.goto(`${host.url}/?token=${host.token}&name=${name}`);
      await page.getByTestId('file:notes.md').click();
      return page;
    };
    const ada = await open('Ada');
    const bo = await open('Bo');
    await expect(ada.getByTestId('conflicts:notes.md')).toHaveText('2 conflicts');

    const first = ada.getByTestId('conflict').first();
    await expect(first.getByTestId('conflict-version')).toHaveCount(2);
    await expect(first.getByTestId('conflict-version').nth(0)).toContainText('Ada · 3f2c1e0');
    await expect(first.getByTestId('conflict-version').nth(1)).toContainText('Collected over two weeks in March.');
    await expect(first.getByTestId('conflict-original')).toContainText('Before both changes');
    await expect(first.getByTestId('conflict-original')).toContainText('Collected.');

    // The versions can be edited before choosing; the rest of the page as usual.
    await ada.getByText('Dried at 60 °C.').click();
    await ada.keyboard.press(KEYS.lineEnd);
    await ada.keyboard.type(' Then weighed.');

    // Keep Bo's version of the first.
    await first.getByTestId('conflict-version').nth(1).getByTestId('conflict-keep').click();
    await expect(ada.getByTestId('conflict')).toHaveCount(1);
    await expect(bo.getByTestId('conflict')).toHaveCount(1);
    await expect(ada.getByTestId('conflicts:notes.md')).toHaveText('1 conflict');
    // Keep both versions of the second, one after the other.
    await bo.getByTestId('conflict').getByTestId('conflict-keep-both').click();
    await expect(ada.getByTestId('conflict')).toHaveCount(0);
    await expect(ada.getByTestId('conflicts:notes.md')).toHaveCount(0);

    await expect.poll(onDisk).toBe('---\ntitle: Field notes\n---\n\n# Methods\n\nCollected over two weeks in March.\n\nDried at 60 °C. Then weighed.\n\nAda counted.\n\nBo counted.\n');
  } finally {
    await host.close();
  }
});

for (const at of ['as one types on', 'just after a space'] as const) test(`a conflict come over the passage being typed in, ${at}: typing goes on in one’s own version, and nothing goes to what both started from (1127)`, async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-conflicts-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Bo');
  git('config', 'user.email', 'bo@example.org');
  const text = (last: string) => `# Tides\n\nThe first paragraph.\n\n${last}\n`;
  writeFileSync(join(dir, 'notes.md'), text('The council m'));
  git('add', '-A');
  git('commit', '-q', '-m', 'Begun');
  const host = await startHost({ features: standardFeatures, manifests: standardManifests,
    dir,
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 200, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 1000 },
  });
  try {
    const page = await (await ownContext(browser)).newPage();
    await page.goto(`${host.url}/?token=${host.token}&name=Ada`);
    await page.getByTestId('file:notes.md').click();
    const editor = page.getByTestId('editor');
    await editor.getByText('The council m').click();
    await page.keyboard.press(KEYS.lineEnd);
    // Just after a space, which no version's text ends with: it is not lost.
    const [first, rest] = at === 'just after a space' ? ['easured the tide by ', 'hand all that winter, and nobody wrote it down'] : ['', 'easured the tide by hand all that winter, and nobody wrote it down'];
    await page.keyboard.type(first, { delay: 40 });
    const typing = first ? null : page.keyboard.type(rest, { delay: 40 });
    await page.waitForTimeout(first ? 0 : 700);
    // Bo's commit, come as another device's does: the file as committed, while Ada types on.
    writeFileSync(join(dir, 'notes.md'), text('The council mentions a list of boats.'));
    git('commit', '-q', '-am', 'Bo went on');
    await typing;
    const conflict = editor.getByTestId('conflict');
    await expect(conflict).toHaveCount(1);
    if (first) await page.keyboard.type(rest, { delay: 40 });
    await expect(conflict.getByTestId('conflict-version')).toHaveCount(2);
    await expect(conflict.getByTestId('conflict-version').nth(0)).toContainText('The council measured the tide by hand all that winter, and nobody wrote it down');
    await expect(conflict.getByTestId('conflict-version').nth(1)).toContainText('The council mentions a list of boats.');
    await expect(conflict.getByTestId('conflict-original')).not.toContainText('wrote it down');
  } finally {
    await host.close();
  }
});
