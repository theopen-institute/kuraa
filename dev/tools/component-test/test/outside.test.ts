// The template component made outside Kuraa's repository, from what would be published alone (docs/decisions/0196-
// components-from-elsewhere.md, step 11): the contracts and this kit as `pnpm pack` makes them, the template's sources
// copied out, built with Vite, checked, and tested on the real host the kit carries (it starts a host: startHost(),
// built into the kit), by plain Node with no TypeScript: as its author would.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packageDir } from '../../../scripts/package-folders.mjs';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { withKitsBuilt } from '../../../tests/kits-built.js';

const ROOT = join(import.meta.dirname, '../../../..');
// format-pandoc's contracts too: the host's standard types take R Markdown's from them (0428 §7), so the kit leaves them
// out, as it does the kits.
const PACKED = ['format-kit', 'prosemirror-kit', 'feature-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'run-kit', 'text-type', 'format-pandoc', 'component-test'];
/** What an author installs from npm beside the packed packages: the contracts' and the kit's peers and dependencies, and Vite (with Vue's plugin) to build. */
const INSTALLED = ['prosemirror-model', 'prosemirror-state', 'prosemirror-transform', 'prosemirror-view', 'sodium-native', 'udx-native', 'rocksdb-native', 'fs-native-extensions', 'quickbit-native', 'simdle-native', 'which', 'intl-messageformat', '@formatjs/icu-messageformat-parser', 'vite', '@vitejs/plugin-vue', 'vue', 'typescript', 'zod'];

let work: string;

/** A package's folder as the repository has it installed (its real path, so its own dependencies resolve beside it). */
function installed(name: string): string {
  // Found from a package of the repository's that depends on it.
  let dir: string | null = null;
  for (const from of ['component-test', 'host', 'run-kit', 'feature-kit', 'language-kit', 'page-kit']) {
    try {
      dir = dirname(realpathSync(createRequire(join(packageDir(from), 'package.json')).resolve(name)));
      break;
    } catch { /* not from here */ }
  }
  if (!dir) throw new Error(`${name} is not installed in the repository`);
  while (!existsSync(join(dir, 'package.json')) || (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string }).name !== name) dir = dirname(dir);
  return dir;
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'kuraa-outside-kit-'));
  const packs = join(work, 'packs');
  mkdirSync(packs);
  withKitsBuilt(() => {
    execFileSync('pnpm', ['build:contracts'], { cwd: ROOT, stdio: 'pipe' });
    execFileSync('pnpm', ['build'], { cwd: join(ROOT, 'dev/tools/component-test'), stdio: 'pipe' });
    for (const p of PACKED) execFileSync('pnpm', ['pack', '--pack-destination', packs], { cwd: packageDir(p), stdio: 'pipe' });
  });
  // The author's component: the template's sources and build, its node_modules what npm would install.
  const component = join(work, 'hello');
  mkdirSync(component);
  for (const f of ['package.json', 'build.mjs', 'src']) cpSync(join(ROOT, 'dev/tools/component-template', f), join(component, f), { recursive: true });
  const modules = join(component, 'node_modules');
  mkdirSync(join(modules, '@kuraa-writer'), { recursive: true });
  for (const tgz of readdirSync(packs)) {
    const name = /^kuraa-writer-(.+)-\d+\.\d+\.\d+\.tgz$/.exec(tgz)![1]!;
    mkdirSync(join(modules, '@kuraa-writer', name));
    execFileSync('tar', ['-xzf', join(packs, tgz), '-C', join(modules, '@kuraa-writer', name), '--strip-components=1']);
  }
  for (const name of INSTALLED) {
    mkdirSync(dirname(join(modules, name)), { recursive: true });
    symlinkSync(installed(name), join(modules, name), 'dir');
  }
  // Its test, in plain JavaScript, as its author's would be.
  writeFileSync(join(component, 'run.mjs'), `
    import { checkComponent, startTestHost } from '@kuraa-writer/component-test';
    import { buildComponent } from './build.mjs';
    await buildComponent(import.meta.dirname);
    const problems = await checkComponent(import.meta.dirname);
    const host = await startTestHost({ components: [import.meta.dirname] });
    try {
      const features = (await host.json('/api/features')).features.map((f) => [f.id, f.on]);
      const hello = await host.json('/api/features/example.hello/hello');
      const clients = (await host.json('/api/component-clients')).clients;
      console.log(JSON.stringify({ problems, features, hello, clients }));
    } finally {
      await host.close();
    }
  `);
}, 600_000);

afterAll(() => {
  if (work) rmSync(work, { recursive: true, force: true });
});

describe('a component made outside the repository, with the published kit (0196)', () => {
  it('is built, checked and tested on the kit’s real host, by plain Node', () => {
    const component = join(work, 'hello');
    expect(existsSync(join(component, 'node_modules/@kuraa-writer/component-test/dist/index.js'))).toBe(true);
    // As a component's author runs it: the kit's host asks the git program (it carries no libgit2), whichever git
    // these tests ask (KURAA_GIT).
    const env = { ...process.env };
    delete env.KURAA_GIT;
    const out = execFileSync(process.execPath, [join(component, 'run.mjs')], { cwd: component, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 }).toString();
    expect(JSON.parse(out.trim().split('\n').pop()!)).toEqual({
      problems: [],
      features: [['example.hello', true]],
      hello: { hello: 'from the host' },
      clients: [{ id: 'example.hello', url: '/components/example.hello/0.1.0/client.js', requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0', 'shell.menus': '2.0' } }],
    });
  });
});
