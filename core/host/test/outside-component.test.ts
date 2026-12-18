// A component built outside the repository, from the published contracts alone (docs/decisions/0196-components-from-
// elsewhere.md, step 6): the example feature's sources, copied out, typechecked against the contracts as `pnpm pack`
// makes them (nothing of the kernel, the formats or the host), built with esbuild as a third party would, and named
// to a host as a package with a manifest.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packageDir } from '../../../dev/scripts/package-folders.mjs';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { withKitsBuilt } from '../../../dev/tests/kits-built.js';

const ROOT = join(import.meta.dirname, '../../..');
// The contracts, and the type of lines the example feature makes its files' type with (0245): published as they are.
const CONTRACTS = ['editor', 'format-kit', 'prosemirror-kit', 'feature-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'run-kit', 'text-type'];
const PROSEMIRROR = ['prosemirror-model', 'prosemirror-state', 'prosemirror-transform', 'prosemirror-view'];

let work: string;

/** A package's folder as the repository has it installed (its real path, so its own dependencies resolve beside it). */
function installed(name: string, from = 'page-kit'): string {
  let dir = dirname(realpathSync(createRequire(join(packageDir(from), 'package.json')).resolve(name)));
  while (!existsSync(join(dir, 'package.json')) || (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string }).name !== name) dir = dirname(dir);
  return dir;
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
  // The contracts, built and packed as they would be published: those packed alone, not every kit build:contracts
  // builds (Kuraa's components' contracts too, 0426 H3), which with component-test's outside test building them at
  // the same time outlasted a busy runner's five minutes.
  const packs = join(work, 'packs');
  mkdirSync(packs);
  withKitsBuilt(() => {
    execFileSync('pnpm', [...CONTRACTS.flatMap((kit) => ['--filter', `@kuraa-writer/${kit}`]), 'build'], { cwd: ROOT, stdio: 'pipe' });
    for (const kit of CONTRACTS) execFileSync('pnpm', ['pack', '--pack-destination', packs], { cwd: packageDir(kit), stdio: 'pipe' });
  });
  // What a third party would have installed: the contracts from their tarballs, and ProseMirror (their peer).
  const modules = join(work, 'node_modules');
  mkdirSync(join(modules, '@kuraa-writer'), { recursive: true });
  for (const tgz of readdirSync(packs)) {
    const name = /^kuraa-writer-(.+)-\d+\.\d+\.\d+\.tgz$/.exec(tgz)![1]!;
    const to = join(modules, '@kuraa-writer', name);
    mkdirSync(to);
    execFileSync('tar', ['-xzf', join(packs, tgz), '-C', to, '--strip-components=1']);
  }
  for (const name of PROSEMIRROR) symlinkSync(installed(name), join(modules, name), 'dir');
  // And what the example itself depends on besides them (zod, for its routes' schemas: 0417 §6), bundled into it.
  const own = JSON.parse(readFileSync(join(ROOT, 'dev/tests/fixtures/feature-example/package.json'), 'utf8')) as { dependencies: Record<string, string> };
  for (const name of Object.keys(own.dependencies)) {
    if (name.startsWith('@kuraa-writer/') || existsSync(join(modules, name))) continue;
    symlinkSync(installed(name, 'feature-example'), join(modules, name), 'dir');
  }
  // And the contracts' own dependencies, as npm would install them with the contracts (language-kit's intl-messageformat,
  // for its languages: 0269).
  for (const kit of readdirSync(join(modules, '@kuraa-writer'))) {
    const pkg = JSON.parse(readFileSync(join(modules, '@kuraa-writer', kit, 'package.json'), 'utf8')) as { dependencies?: Record<string, string> };
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      if (name.startsWith('@kuraa-writer/') || existsSync(join(modules, name))) continue;
      mkdirSync(dirname(join(modules, name)), { recursive: true });
      symlinkSync(installed(name, kit), join(modules, name), 'dir');
    }
  }
  // The example feature's sources, as they are in the repository (its host module, src/host.ts, among them): what the host loads.
  const src = join(work, 'src');
  mkdirSync(src);
  const example = join(ROOT, 'dev/tests/fixtures/feature-example/src');
  for (const f of readdirSync(example)) copyFileSync(join(example, f), join(src, f));
  writeFileSync(join(work, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { target: 'ES2023', lib: ['ES2023', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'Bundler', strict: true, noEmit: true, skipLibCheck: false, types: [] },
    include: ['src'],
  }));
}, 600_000);

afterAll(() => {
  if (work) rmSync(work, { recursive: true, force: true });
});

describe('a component built outside the repository (0196)', () => {
  it('typechecks against the published contracts alone, their declarations checked too', () => {
    const tsc = join(ROOT, 'node_modules/.bin/tsc');
    let out = '';
    try {
      execFileSync(tsc, ['-p', join(work, 'tsconfig.json')], { cwd: work, stdio: 'pipe' });
    } catch (e) {
      out = String((e as { stdout?: Buffer }).stdout ?? e);
    }
    expect(out).toBe('');
  });

  it('builds as a third party would, and runs on a host as any feature does, given the host’s own contracts', async () => {
    const pkg = join(work, 'pkg');
    // Its host half and its client half, each one module; the contracts and ProseMirror are the host's and the page's.
    await build({
      entryPoints: { host: join(work, 'src/host.ts'), client: join(work, 'src/client.ts') },
      outdir: join(pkg, 'dist'),
      bundle: true,
      format: 'esm',
      platform: 'neutral',
      external: ['@kuraa-writer/*', 'prosemirror-*'],
      logLevel: 'silent',
    });
    // Kuraa's own example, so its ids have no publisher.
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({
      name: '@kuraa-writer/feature-example',
      version: '1.0.0',
      type: 'module',
      kuraa: { id: 'marks', host: './dist/host.js', page: './dist/client.js', brings: { features: ['marks', 'mark-lengths'], formats: ['marks'] }, requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0' }, uses: { 'kuraa.commit-line': '1.0' }, provides: { 'marks.notes': '1.0' }, may: ['workspace.delete', 'notify'] },
    }));
    // Nothing installed beside it: what it imports by name, the contracts and ProseMirror, are the host's own (step 6).
    const dir = join(work, 'workspace');
    mkdirSync(dir);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide came in.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    // A host in a process of its own, as it runs (Node loads the component, with the host's resolve hook), from source.
    const script = join(work, 'run-host.mts');
    writeFileSync(script, `
      import { startHost } from ${JSON.stringify(join(ROOT, 'core/host/src/index.ts'))};
      const [dir, pkg] = process.argv.slice(2);
      const running = await startHost({ dir, features: [], run: { engines: [], components: [pkg] } });
      const api = (path, init = {}) => fetch(running.url + path, { ...init, headers: { authorization: 'Bearer ' + running.token, 'content-type': 'application/json' } });
      const features = (await (await api('/api/features')).json()).features.map((f) => f.id);
      const by = { name: 'T', email: 't@example.org', color: '#000' };
      const turned = (await api('/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status;
      const all = await api('/api/features/marks/all');
      console.log(JSON.stringify({ features, turned, all: all.status, marks: await all.json() }));
      await running.close();
    `);
    const out = execFileSync(join(ROOT, 'node_modules/.bin/tsx'), [script, dir, pkg], { cwd: work, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 }).toString();
    const result = JSON.parse(out.trim().split('\n').pop()!) as unknown;
    expect(result).toEqual({ features: ['marks', 'mark-lengths'], turned: 200, all: 200, marks: [] });
  });

  it('shares one copy of ProseMirror with a host shipped as the desktop app and the server ship it', async () => {
    // A host bundled as they bundle it (dev/scripts/host-shared.mjs): the shared modules left out of the bundle and
    // beside it, given by the entry's resolve hook to the bundle and to the component alike; run by plain Node.
    const shipped = join(work, 'shipped');
    mkdirSync(shipped);
    const { HOST_SHARED, NODE_BANNER, buildHostShared, writeHostEntry } = (await import(join(ROOT, 'dev/scripts/host-shared.mjs'))) as {
      HOST_SHARED: string[];
      NODE_BANNER: string;
      buildHostShared(dir: string): Promise<void>;
      writeHostEntry(dir: string, entry: string, bundle: string): void;
    };
    const main = join(work, 'main.ts');
    writeFileSync(main, `
      import { Node } from 'prosemirror-model';
      import { loadComponents } from ${JSON.stringify(join(ROOT, 'core/host/src/component-packages.ts'))};
      const { features } = await loadComponents([process.argv[2]]);
      const type = features[0].types[0];
      console.log(JSON.stringify({ features: features.map((f) => f.id), same: type.parse('{}\\n').doc instanceof Node }));
    `);
    await build({ entryPoints: [main], outfile: join(shipped, 'main.mjs'), bundle: true, platform: 'node', target: 'node24', format: 'esm', external: HOST_SHARED, banner: { js: NODE_BANNER }, logLevel: 'silent' });
    await buildHostShared(shipped);
    writeHostEntry(shipped, 'entry.mjs', 'main.mjs');
    const out = execFileSync(process.execPath, [join(shipped, 'entry.mjs'), join(work, 'pkg')], { cwd: shipped, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).toString();
    expect(JSON.parse(out.trim().split('\n').pop()!)).toEqual({ features: ['marks', 'mark-lengths'], same: true });
  });
});
