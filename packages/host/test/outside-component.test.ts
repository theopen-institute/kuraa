// A component built outside the repository, from the published contracts alone (docs/decisions/0196-components-from-
// elsewhere.md, step 6): the example feature's sources, copied out, typechecked against the contracts as `pnpm pack`
// makes them (nothing of the kernel, the formats or the host), built with esbuild as a third party would, and named
// to a host as a package with a manifest.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { startHost, type RunningHost } from '../src/index.js';

const ROOT = join(import.meta.dirname, '../../..');
const CONTRACTS = ['editor-kit', 'feature-kit', 'run-kit'];
const PROSEMIRROR = ['prosemirror-model', 'prosemirror-state', 'prosemirror-transform', 'prosemirror-view'];

let work: string;
let running: RunningHost | undefined;

/** A package's folder as the repository has it installed (its real path, so its own dependencies resolve beside it). */
function installed(name: string): string {
  let dir = dirname(realpathSync(createRequire(join(ROOT, 'packages/feature-kit/package.json')).resolve(name)));
  while (!existsSync(join(dir, 'package.json')) || (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string }).name !== name) dir = dirname(dir);
  return dir;
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
  // The contracts, built and packed as they would be published.
  execFileSync('pnpm', ['build:contracts'], { cwd: ROOT, stdio: 'pipe' });
  const packs = join(work, 'packs');
  mkdirSync(packs);
  for (const kit of CONTRACTS) execFileSync('pnpm', ['pack', '--pack-destination', packs], { cwd: join(ROOT, 'packages', kit), stdio: 'pipe' });
  // What a third party would have installed: the contracts from their tarballs, and ProseMirror (their peer).
  const modules = join(work, 'node_modules');
  mkdirSync(join(modules, '@kuraa'), { recursive: true });
  for (const tgz of readdirSync(packs)) {
    const name = /^kuraa-(.+)-\d+\.\d+\.\d+\.tgz$/.exec(tgz)![1]!;
    const to = join(modules, '@kuraa', name);
    mkdirSync(to);
    execFileSync('tar', ['-xzf', join(packs, tgz), '-C', to, '--strip-components=1']);
  }
  for (const name of PROSEMIRROR) symlinkSync(installed(name), join(modules, name), 'dir');
  // The example feature's sources, as they are in the repository, and the one file its author adds: what the host loads.
  const src = join(work, 'src');
  mkdirSync(src);
  const example = join(ROOT, 'packages/feature-example/src');
  for (const f of readdirSync(example)) copyFileSync(join(example, f), join(src, f));
  writeFileSync(join(src, 'host.ts'), "import { markLengthsFeature, marksFeature } from './index.js';\nexport default [marksFeature, markLengthsFeature];\n");
  writeFileSync(join(work, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { target: 'ES2023', lib: ['ES2023', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'Bundler', strict: true, noEmit: true, skipLibCheck: false, types: [] },
    include: ['src'],
  }));
}, 300_000);

afterAll(async () => {
  await running?.close();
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

  it('builds as a third party would, and runs on a host as any feature does', async () => {
    const pkg = join(work, 'pkg');
    // Its host half and its client half, each one module; the contracts and ProseMirror are the host's and the page's.
    await build({
      entryPoints: { host: join(work, 'src/host.ts'), client: join(work, 'src/client.ts') },
      outdir: join(pkg, 'dist'),
      bundle: true,
      format: 'esm',
      platform: 'neutral',
      external: ['@kuraa/*', 'prosemirror-*'],
      logLevel: 'silent',
    });
    // Kuraa's own example, so its ids have no publisher.
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({
      name: '@kuraa/feature-example',
      version: '1.0.0',
      type: 'module',
      kuraa: { id: 'marks', host: './dist/host.js', client: './dist/client.js', contracts: { feature: '2.0' } },
    }));
    // Until the host gives a component its own copies of the contracts (step 7), it finds them installed beside it.
    symlinkSync(join(work, 'node_modules'), join(pkg, 'node_modules'), 'dir');

    const dir = join(work, 'workspace');
    mkdirSync(dir);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide came in.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [pkg] } });
    const api = (path: string, init: RequestInit = {}) =>
      fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
    const status = (await (await api('/api/features')).json()) as { features: { id: string; on: boolean }[] };
    expect(status.features.map((f) => f.id)).toEqual(['marks', 'mark-lengths']);
    const by = { name: 'T', email: 't@example.org', color: '#000' };
    expect((await api('/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    const all = await api('/api/features/marks/all');
    expect(all.status).toBe(200);
    expect(await all.json()).toEqual([]);
  });
});
