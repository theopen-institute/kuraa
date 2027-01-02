// node dev/scripts/stale-specs.mjs (decision 0472), beside the release's tests as the repository's other tooling: run on a
// small repository made for the test, with sources, browser specs and their fixtures. A test id or class the specs look
// for that the sources no longer have is stale, wherever the sources lost it; wording, where this checkout's change took
// it out. What it cannot tell (an id made at run time, a library's class, a name looked for to be gone) it passes over.
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/stale-specs.mjs');
// Never the settings or hooks of whoever runs the tests, nor a repository it was started in.
const ENV: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Sta Le', GIT_AUTHOR_EMAIL: 'stale@example.org', GIT_COMMITTER_NAME: 'Sta Le', GIT_COMMITTER_EMAIL: 'stale@example.org' };
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'KURAA_STALE_SPECS_BASE']) delete ENV[k];
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: 'pipe' }).trim();

const FILES: Record<string, string> = {
  'core/client/src/Files.vue': [
    '<template>',
    '  <ul data-testid="files-list" class="files-tree">',
    '    <li v-for="f in files" :key="f" :data-testid="`file:${f}`">{{ f }}</li>',
    '  </ul>',
    '  <YoursOffered testid="empty-yours" />',
    '  <button type="button" data-testid="add-device">{{ S.addDevice }}</button>',
    '</template>',
  ].join('\n'),
  'core/client/src/YoursOffered.vue': '<template><p :data-testid="`${testid}-sync`">{{ line }}</p></template>\n',
  'core/client/src/images.ts': "export const button = (align: string) => make(`image-align-${align}`);\nexport const node = (type: string) => `editor-code-node-${type}`;\n",
  'core/client/src/run.css': '.code-out-na { color: grey; }\n',
  'core/client/src/strings.ts': [
    'export const S = {',
    "  addDevice: 'Add a device…',",
    '  copyHere: (name: string, device: string) => `Copy “${name}” here from ${device}`,',
    "  saved: 'Saved',",
    '};',
  ].join('\n'),
  'dev/tests/e2e/fixtures/acme/client.mjs': "el.dataset.testid = 'acme-hello';\n",
  'dev/tests/e2e/files.spec.ts': [
    "test('files', async ({ page }) => {",
    "  await expect(page.getByTestId('files-list')).toBeVisible();",
    "  await page.getByTestId('file:notes.md').click();",
    "  await expect(page.getByTestId('empty-yours-sync')).toBeVisible();",
    "  await page.getByTestId('image-align-center').click();",
    "  await expect(page.getByTestId('acme-hello')).toBeVisible();",
    '  // Gone since 0192: looked for to be gone.',
    "  await expect(page.getByTestId('sidebar-strip')).toHaveCount(0);",
    "  await expect(page.locator('.cm-line').first()).toBeVisible();",
    "  await expect(page.locator('td.code-out-na')).toBeVisible();",
    "  await expect(page.locator('.editor-code-node-code_chunk')).toBeVisible();",
    "  await page.getByRole('button', { name: 'Add a device' }).click();",
    "  await page.keyboard.type('The tide was out.');",
    "  await expect(page.getByTestId('files-list')).toContainText('The tide was out.');",
    "  await expect(page.getByTestId('files-list')).toContainText('Copy “Notes” here from MacBook');",
    '});',
  ].join('\n'),
};

function repository(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-stale-specs-'));
  git(dir, 'init', '-q', '-b', 'main');
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(join(dir, dirname(path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  git(dir, 'checkout', '-q', '-b', 'change');
  return dir;
}
/** The script on dir, as `pnpm lint` runs it there; more arguments after. */
const run = (dir: string, ...args: string[]) =>
  new Promise<{ status: number; said: string }>((done) => {
    const child = execFile(execPath, [SCRIPT, ...args], { cwd: dir, env: { ...ENV, KURAA_STALE_SPECS_ROOT: dir }, encoding: 'utf8' }, (_e, stdout, stderr) =>
      done({ status: child.exitCode ?? 1, said: stdout + stderr }));
  });
/** dir's file at path, with `from` replaced by `to` (uncommitted: a change as it is being made). */
function edit(dir: string, path: string, from: string, to: string) {
  const text = execFileSync('cat', [join(dir, path)], { encoding: 'utf8' });
  if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
  writeFileSync(join(dir, path), text.replace(from, to));
}

describe('dev/scripts/stale-specs.mjs', () => {
  it('passes specs that look for what the app has: ids made at run time, a fixture’s, a library’s class, what is looked for to be gone, text it typed', async () => {
    const dir = repository();
    const r = await run(dir, '--verbose');
    expect(r.said).toContain('0 stale');
    expect(r.status).toBe(0);
  });

  it('says a test id or a class the sources no longer have, wherever they lost it', async () => {
    const dir = repository();
    edit(dir, 'core/client/src/Files.vue', 'data-testid="files-list"', 'data-testid="file-list"');
    edit(dir, 'core/client/src/run.css', '.code-out-na', '.code-na');
    git(dir, 'commit', '-q', '-am', 'Renamed');
    // On main too, with no change to read: ids and classes are the whole repository's.
    git(dir, 'checkout', '-q', 'main');
    git(dir, 'merge', '-q', 'change');
    const r = await run(dir);
    expect(r.status).toBe(1);
    expect(r.said).toContain('dev/tests/e2e/files.spec.ts:2: test id "files-list" is defined nowhere in the app’s sources');
    expect(r.said).toContain('dev/tests/e2e/files.spec.ts:10: class "code-out-na" is named nowhere in the app’s sources');
    expect(r.said).toContain('2 names the specs look for');
    // Said where it comes from, on its line or the one above: passed over.
    edit(dir, 'dev/tests/e2e/files.spec.ts', "  await expect(page.locator('td.code-out-na'))", "  // stale-specs: code-out-na is the R engine's own\n  await expect(page.locator('td.code-out-na'))");
    expect((await run(dir)).said).toContain('1 name the specs look for');
  });

  it('says wording this change took out that a spec still reads, whole or in what it makes, and not where nothing changed', async () => {
    const dir = repository();
    edit(dir, 'core/client/src/strings.ts', "'Add a device…'", "'Add device…'");
    edit(dir, 'core/client/src/strings.ts', '`Copy “${name}” here from ${device}`', '`Copy “${name}” from ${device}`');
    edit(dir, 'core/client/src/strings.ts', "'Saved'", "'Saved just now'");
    const r = await run(dir);
    expect(r.status).toBe(1);
    expect(r.said).toContain('dev/tests/e2e/files.spec.ts:12: wording "Add a device" has “add a device…”, which this change took out of core/client/src/strings.ts');
    expect(r.said).toContain('dev/tests/e2e/files.spec.ts:15: wording "Copy “Notes” here from MacBook" has');
    // 'Saved' is still a stretch of the new wording: no spec reads it anyway; and the typed text is the spec's own.
    expect(r.said).toContain('2 names the specs look for');
    // Committed, the same: the change is what this branch has since it left main.
    git(dir, 'commit', '-q', '-am', 'Reworded');
    expect((await run(dir)).said).toContain('2 names the specs look for');
    // On main, merged: nothing to read the wording against (CI gives the push's base).
    git(dir, 'checkout', '-q', 'main');
    git(dir, 'merge', '-q', 'change');
    expect((await run(dir)).status).toBe(0);
    const base = git(dir, 'rev-parse', 'HEAD~1');
    expect((await run(dir, '--base', base)).said).toContain('2 names the specs look for');
  });

  it('says a spec no project of playwright.config.ts has, which no run would ever run', async () => {
    const dir = repository();
    const config = (names: string) => writeFileSync(join(dir, 'playwright.config.ts'), `const WEB = /(${names})\\.spec\\.ts/;\nexport default { projects: [{ name: 'web', testMatch: WEB }] };\n`);
    config('app|hub');
    const r = await run(dir);
    expect(r.status).toBe(1);
    expect(r.said).toContain('dev/tests/e2e/files.spec.ts: no project of playwright.config.ts has it');
    config('app|files|hub');
    expect((await run(dir)).status).toBe(0);
  });
});
