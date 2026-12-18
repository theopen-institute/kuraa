// node dev/scripts/merge-independent.mjs <base> <main> <branch> (decision 0228), beside the release's
// tests as the repository's other tooling: run on a copy in a small repository made for the test,
// with tests of its own, browser specs and their test ids, merged as merge-to-main merges main into
// a branch. Two changes reaching no test in common are merged without testing again; anything else,
// or anything it cannot tell, is not.
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPTS = resolve(import.meta.dirname, '../../../dev/scripts');
// Never the settings or hooks of whoever runs the tests, nor a repository it was started in.
const ENV: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Mer Ge', GIT_AUTHOR_EMAIL: 'merge@example.org', GIT_COMMITTER_NAME: 'Mer Ge', GIT_COMMITTER_EMAIL: 'merge@example.org' };
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete ENV[k];
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: 'pipe' }).trim();

const FILES: Record<string, string> = {
  'package.json': '{ "name": "t", "private": true, "type": "module" }\n',
  'vitest.config.mjs': "export default { test: { include: ['core/*/test/*.test.ts'] } };\n",
  '.gitignore': 'node_modules\n',
  'docs/notes.md': 'Notes.\n',
  'core/core/package.json': '{ "name": "core", "version": "1.0.0" }\n',
  'core/core/src/a.ts': 'export const a = 1;\n',
  'core/core/src/b.ts': 'export const b = 2;\n',
  'core/core/test/a.test.ts': "import { expect, it } from 'vitest';\nimport { a } from '../src/a';\nit('a', () => expect(a).toBe(1));\n",
  'core/core/test/b.test.ts': "import { expect, it } from 'vitest';\nimport { b } from '../src/b';\nit('b', () => expect(b).toBe(2));\n",
  'core/core/test/run.test.ts': "import { it } from 'vitest';\n// Runs dev/scripts/run.mjs as a program.\nit('runs', () => {});\n",
  'dev/scripts/run.mjs': 'console.log(1);\n',
  'core/web/src/login.ts': 'export const login = \'<form data-testid="login-form"></form>\';\n',
  'core/web/src/list.ts': 'export const list = \'<ul data-testid="file-list"></ul>\';\n',
  'dev/tests/e2e/login.spec.ts': "// page.getByTestId('login-form')\n",
  'dev/tests/e2e/list.spec.ts': "// page.getByTestId('file-list')\n",
};

/** A repository whose main changed `ours` and a branch `theirs` (path → text, null: deleted), merged in a checkout. */
function merged(main: Record<string, string | null>, branch: Record<string, string | null>) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-merge-independent-'));
  git(dir, 'init', '-q', '-b', 'main');
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Base');
  const base = git(dir, 'rev-parse', 'HEAD');
  const side = (name: string, edits: Record<string, string | null>) => {
    git(dir, 'checkout', '-q', '-b', name, base);
    for (const [path, text] of Object.entries(edits)) {
      if (text === null) rmSync(join(dir, path));
      else {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
    }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', name);
    return git(dir, 'rev-parse', 'HEAD');
  };
  const ours = side('ours', main);
  const theirs = side('theirs', branch);
  // As merge-to-main leaves it: the branch, with main merged in (where they do not conflict).
  spawnMerge(dir, ours);
  // The scripts, and what they import, not committed.
  mkdirSync(join(dir, 'dev/scripts'), { recursive: true });
  for (const s of ['merge-independent.mjs', 'e2e-for.mjs', 'package-folders.mjs']) cpSync(join(SCRIPTS, s), join(dir, 'dev/scripts', s));
  symlinkSync(resolve(import.meta.dirname, '../../../node_modules'), join(dir, 'node_modules'), 'junction');
  return { dir, base, main: ours, branch: theirs };
}
function spawnMerge(dir: string, ours: string) {
  try {
    git(dir, 'merge', '-q', '--no-edit', ours);
  } catch {
    git(dir, 'merge', '--abort');
  }
}
const independent = ({ dir, base, main, branch }: ReturnType<typeof merged>) =>
  new Promise<{ status: number; said: string }>((done) => {
    const child = execFile(execPath, [join(dir, 'dev/scripts/merge-independent.mjs'), base, main, branch], { cwd: dir, env: ENV, encoding: 'utf8' }, (_e, stdout, stderr) =>
      done({ status: child.exitCode ?? 1, said: stdout + stderr }));
  });

describe('merge-independent', () => {
  it('takes apart changes whose tests and specs are apart', async () => {
    const r = await independent(merged({ 'core/core/src/a.ts': 'export const a = 1; // more\n' }, { 'core/core/src/b.ts': 'export const b = 2; // more\n' }));
    expect(r.said).toContain('no test in common');
    expect(r.status).toBe(0);
    const docs = await independent(merged({ 'docs/notes.md': 'More notes.\n' }, { 'core/web/src/login.ts': 'export const login = \'<form data-testid="login-form" class="x"></form>\';\n' }));
    expect(docs.status).toBe(0);
  });

  it('does not when both reach one test', async () => {
    const r = await independent(merged({ 'core/core/src/a.ts': 'export const a = 1; // more\n' }, { 'core/core/test/a.test.ts': `${FILES['core/core/test/a.test.ts']}// more\n` }));
    expect(r.said).toContain('both reach 1 test file: core/core/test/a.test.ts');
    expect(r.status).toBe(1);
  });

  it('does not when both reach one browser spec', async () => {
    const r = await independent(merged({ 'core/web/src/login.ts': 'export const login = \'<form data-testid="login-form" class="x"></form>\';\n' }, { 'dev/tests/e2e/login.spec.ts': "// page.getByTestId('login-form').click()\n" }));
    expect(r.said).toContain('both reach the browser spec dev/tests/e2e/login.spec.ts');
    expect(r.status).toBe(1);
  });

  it('counts a script by the tests that name it', async () => {
    const r = await independent(merged({ 'dev/scripts/run.mjs': 'console.log(2);\n' }, { 'core/core/test/run.test.ts': `${FILES['core/core/test/run.test.ts']}// more\n` }));
    expect(r.said).toContain('core/core/test/run.test.ts');
    expect(r.status).toBe(1);
  });

  it('passes over a file deleted that the other side’s changes do not name (0888)', async () => {
    const gone = await independent(merged({ 'core/core/src/b.ts': null, 'core/core/test/b.test.ts': null }, { 'core/core/src/a.ts': 'export const a = 3;\n' }));
    expect(gone.status).toBe(0);
  });

  it('does not when the other side’s changes name a file deleted, or its folder is gone', async () => {
    const imported = await independent(merged({ 'core/core/src/b.ts': null, 'core/core/test/b.test.ts': null }, { 'core/core/src/c.ts': "export { b } from './b';\n" }));
    expect(imported.said).toContain('main deletes or moves core/core/src/b.ts, and core/core/src/c.ts names it');
    expect(imported.status).toBe(1);
    const folder = await independent(merged({ 'core/web/src/login.ts': null, 'core/web/src/list.ts': null }, { 'core/core/src/a.ts': 'export const a = 3;\n' }));
    expect(folder.said).toContain('its folder core/web/src is gone as a whole');
    expect(folder.status).toBe(1);
  });

  it('does not when both change one file, or what every test stands on changes', async () => {
    const same = await independent(merged({ 'core/core/src/a.ts': 'export const a = 1; // main\n' }, { 'core/core/src/a.ts': 'export const a = 1;\n// branch\n' }));
    expect(same.said).toContain('both change core/core/src/a.ts');
    expect(same.status).toBe(1);
    const deps = await independent(merged({ 'package.json': '{ "name": "t", "private": true, "type": "module", "dependencies": { "x": "1" } }\n' }, { 'core/core/src/a.ts': 'export const a = 3;\n' }));
    expect(deps.said).toContain('main changes what every test stands on: package.json');
    expect(deps.status).toBe(1);
  });

  it('passes over prose both change (the decision records’ index), but not a test’s fixture', async () => {
    const r = await independent(merged({ 'docs/notes.md': 'Main.\n\nNotes.\n', 'core/core/src/a.ts': 'export const a = 3;\n' }, { 'docs/notes.md': 'Notes.\n\nBranch.\n', 'core/core/src/b.ts': 'export const b = 3;\n' }));
    expect(r.said).toContain('no test in common');
    expect(r.status).toBe(0);
    const fixture = await independent(merged({ 'core/core/test/fixture.md': 'Main.\n\nFixture.\n' }, { 'core/core/test/fixture.md': 'Fixture.\n\nBranch.\n' }));
    expect(fixture.said).toContain('both change core/core/test/fixture.md');
    expect(fixture.status).toBe(1);
  });

  it('passes over a package.json whose version alone changed (a release merged into main)', async () => {
    const r = await independent(merged({ 'core/core/package.json': '{ "name": "core", "version": "1.1.0" }\n' }, { 'core/core/src/a.ts': 'export const a = 3;\n' }));
    expect(r.status).toBe(0);
  });
});
