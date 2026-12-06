// Kuraa's sidebar sealed (0424): a component like any other, checked here as one from elsewhere is. Its page module
// (packages/sidebar, by its folder: no package of Kuraa's depends on it but the list of Kuraa's own) is built as a
// component from elsewhere is built (the template's rule, build.mjs: what feature-kit's table shares with the page
// left out, imported by name, everything else built in; with Vite, as its .vue files need), and the bundle is checked
// as one from elsewhere is checked, by checkComponent: it imports nothing of Kuraa's the page does not share, it
// names the kits of its points, and the host loads its manifest. Its sources are read for the versions they use. Whatever it reaches of the app is
// then through its frame and its context, as a component's must be.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import table from '@kuraa-writer/feature-kit/shared-modules.json' with { type: 'json' };
import { checkComponent, checkSources } from '../src/index.js';

const ROOT = join(import.meta.dirname, '../../sidebar');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { name: string; version: string; kuraa: { page: string; requires?: { [p: string]: string } }; dependencies: { [name: string]: string } };
const modules = table.modules as { name: string; page?: boolean; range?: string }[];
/** What the page shares with every component, by exact name (its import map). */
const PAGE = new Set(modules.filter((m) => m.page).map((m) => m.name));
const packageOf = (spec: string) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!);

/**
 * Its peers as a component from elsewhere names them: each package it depends on that the page shares, at the range
 * the table says, else at its own version's major (a kit's).
 */
function peers(): { [name: string]: string } {
  const out: { [name: string]: string } = {};
  for (const name of Object.keys(pkg.dependencies)) {
    const shared = modules.find((m) => m.page && packageOf(m.name) === name);
    if (!shared) continue;
    const own = name.startsWith('@kuraa-writer/') ? (JSON.parse(readFileSync(join(ROOT, '..', name.slice('@kuraa-writer/'.length), 'package.json'), 'utf8')) as { version: string }).version : null;
    out[name] = modules.find((m) => packageOf(m.name) === name && m.range)?.range ?? `^${own}`;
  }
  return out;
}

let dir: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-sidebar-sealed-'));
  await build({
    configFile: false,
    root: ROOT,
    logLevel: 'silent',
    plugins: [vue()],
    build: {
      outDir: join(dir, 'dist'),
      emptyOutDir: true,
      copyPublicDir: false,
      minify: false,
      lib: { entry: join(ROOT, pkg.kuraa.page), formats: ['es'], fileName: () => 'client.js' },
      // Each shared module by its exact name, as build.mjs leaves them out: a module of a shared package that is not
      // itself shared is built in.
      rollupOptions: { external: (id) => PAGE.has(id) },
    },
  });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: pkg.name, version: pkg.version, type: 'module', kuraa: { ...pkg.kuraa, page: './dist/client.js' }, peerDependencies: peers() }, null, 2));
}, 120_000);

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the sidebar, sealed (0424)', () => {
  it('built as a component from elsewhere, imports nothing of Kuraa’s but what the page shares, and brings no stylesheet', () => {
    const built = readdirSync(join(dir, 'dist'));
    // Its look is in its page part's `styles` (0417 §3), not a stylesheet the page would never load.
    expect(built).toEqual(['client.js']);
    const imports = ts.preProcessFile(readFileSync(join(dir, 'dist/client.js'), 'utf8'), true, true).importedFiles.map((f) => f.fileName);
    expect(imports.filter((spec) => !PAGE.has(spec))).toEqual([]);
    // What it reaches of the app it reaches through the kit (its frame, its context), drawn with feature-ui and Vue.
    expect(new Set(imports)).toEqual(new Set(['@kuraa-writer/feature-kit/client', '@kuraa-writer/feature-ui/FileIcon.vue', 'vue']));
  });

  it('passes kuraa-component check, as a component from elsewhere does', async () => {
    expect(await checkComponent(dir, { sources: false })).toEqual([]);
    // Its sources, read for the versions of the points they use against those its manifest requires.
    expect(checkSources(ROOT, pkg.kuraa)).toEqual([]);
  });
});
