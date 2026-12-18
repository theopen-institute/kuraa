// Kuraa's components (0424, 0426 §3), every one sealed, each checked as one from elsewhere is: every package with a
// component's manifest (a host or a page half), read from the packages themselves, as the lint reads them, so a new one
// is sealed from its first commit. For each:
//
// - its halves are built by the template's build (dev/tools/component-template/build.mjs: with Vite and Vue's plugin, what
//   feature-kit's table shares left out by exact name, everything else built in), so what is checked is what an
//   author gets;
// - the bundle brings no stylesheet (its look is its page part's `styles`, from its styles.css) and its page half
//   imports nothing of Kuraa's the page does not share;
// - checkComponent passes on it, as on one from elsewhere: what its halves import against what is shared (and against
//   Bare's modules, where its `runtimes` names bare), its class names (each its own, every selector of its styles under
//   one), its kits among its peers, the host loading its manifest; and its sources are read for the versions they use.
//
// Each component has a `describe` of its own, so that one is run alone: `vitest run dev/tools/component-test -t sidebar`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import table from '@kuraa-writer/host/shared-modules.json' with { type: 'json' };
import { checkComponent, checkSources, importsOf } from '../src/index.js';
import { KITS } from '../src/kits.js';
import { packageDir } from '../../../scripts/package-folders.mjs';

const PACKAGES = join(import.meta.dirname, '../../../../components');
const TEMPLATE = join(import.meta.dirname, '../../../tools/component-template/build.mjs');

interface Manifest { id: string; host?: string; page?: string; runtimes?: string[]; requires?: { [p: string]: string } }
interface Package { name: string; version: string; kuraa?: Manifest; dependencies?: { [name: string]: string }; optionalDependencies?: { [name: string]: string }; peerDependencies?: { [name: string]: string } }

/** The template's build (dev/tools/component-template/build.mjs), as an author runs it. */
type BuildComponent = (root: string, o: { outDir: string; host?: string; page?: string }) => Promise<void>;

/** A package of Kuraa's own by its folder's name, in whichever of core/, contracts/, components/, tools/ it is (0844). */
const read = (dir: string) => JSON.parse(readFileSync(join(packageDir(dir), 'package.json'), 'utf8')) as Package;
const SEALED = readdirSync(PACKAGES).flatMap((dir) => {
  let pkg: Package;
  try {
    pkg = read(dir);
  } catch {
    return [];
  }
  return pkg.kuraa && (pkg.kuraa.host || pkg.kuraa.page) ? [{ dir, pkg, m: pkg.kuraa }] : [];
});

const modules = table.modules as { name: string; host?: boolean; page?: boolean; range?: string }[];
/** What the page shares with every component, by exact name (its import map). */
const PAGE = new Set(modules.filter((m) => m.page).map((m) => m.name));
const packageOf = (spec: string) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!);

/**
 * Its peers as a component from elsewhere names them: each package it depends on, or names as a peer already (a host
 * half alone names feature-kit so, as run-kit does), that the host or the page shares, at the range the table says;
 * a kit `>=` its major (0434 §3: its points say where it runs, not the kit's number); else at its own version's major
 * (a component's contract).
 */
function peers(pkg: Package): { [name: string]: string } {
  const out: { [name: string]: string } = {};
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies })) {
    if (!modules.some((m) => packageOf(m.name) === name)) continue;
    const own = name.startsWith('@kuraa-writer/') ? read(name.slice('@kuraa-writer/'.length)).version : null;
    out[name] = modules.find((m) => packageOf(m.name) === name && m.range)?.range ?? (KITS.includes(name) ? `>=${own!.split('.')[0]}.0.0` : `^${own}`);
  }
  return out;
}

it('finds the components by their packages: the sidebar, the editor and the formats among them', () => {
  expect(SEALED.map((s) => s.dir)).toEqual(expect.arrayContaining(['sidebar', 'text-editor', 'format-pandoc', 'format-rmarkdown']));
});

for (const { dir, pkg, m } of SEALED) {
  describe(`${m.id}, sealed (0426)`, () => {
    let out: string;

    beforeAll(async () => {
      out = mkdtempSync(join(tmpdir(), `kuraa-sealed-${m.id}-`));
      const { buildComponent } = (await import(pathToFileURL(TEMPLATE).href)) as { buildComponent: BuildComponent };
      await buildComponent(join(PACKAGES, dir), { outDir: join(out, 'dist'), ...(m.host ? { host: m.host } : {}), ...(m.page ? { page: m.page } : {}) });
      // Its package as it would be published: its halves built, its kits and shared libraries its peers, and what a
      // library it bundles asks for only where it is there its optional dependencies (pdf.js's `@napi-rs/canvas`, in Node).
      const kuraa = { ...m, ...(m.host ? { host: './dist/host.js' } : {}), ...(m.page ? { page: './dist/client.js' } : {}) };
      writeFileSync(join(out, 'package.json'), JSON.stringify({ name: pkg.name, version: pkg.version, type: 'module', kuraa, peerDependencies: peers(pkg), ...(pkg.optionalDependencies ? { optionalDependencies: pkg.optionalDependencies } : {}) }, null, 2));
      // Its peers where the host loads its host half from: a host gives a component's imports of what it shares by Node's
      // resolve hook (host-shared.ts), which the test's module runner does not take, so they are found beside it, in
      // its own package's node_modules (the workspace's copies, the ones the host itself runs with).
      if (m.host) symlinkSync(join(PACKAGES, dir, 'node_modules'), join(out, 'node_modules'), 'dir');
    }, 120_000);

    afterAll(() => {
      if (out) rmSync(out, { recursive: true, force: true });
    });

    it('built as a component from elsewhere, brings no stylesheet, and its page half imports nothing of Kuraa’s the page does not share', () => {
      // Its look is in its page part's `styles` (0417 §3, 0426 §3), not a stylesheet the page would never load.
      expect(readdirSync(join(out, 'dist')).sort()).toEqual([...(m.page ? ['client.js'] : []), ...(m.host ? ['host.js'] : [])]);
      if (m.page) {
        const imports = importsOf(readFileSync(join(out, 'dist/client.js'), 'utf8'));
        expect(imports.filter((spec) => !PAGE.has(spec))).toEqual([]);
      }
    });

    it('passes kuraa-component check, as a component from elsewhere does', async () => {
      expect(await checkComponent(out, { sources: false })).toEqual([]);
      // Its sources, read for the versions of the points they use against those its manifest requires.
      expect(checkSources(join(PACKAGES, dir), m)).toEqual([]);
    });
  });
}
