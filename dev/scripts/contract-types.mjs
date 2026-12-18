// The published contracts' declarations (docs/decisions/0196-components-from-elsewhere.md, step 6), each entry one
// file, needing nothing that is not published:
//
//   node dev/scripts/contract-types.mjs <kit>     (a kit's build runs it after tsup has built its JavaScript)
//
// and, for the release check of the kits' declarations (dev/scripts/compat.ts), as a function: bundleDeclarations.
//
// TypeScript first writes the declarations of every file the contracts reach, theirs and those of the packages that
// are not published (the kernel, the text format); rollup-plugin-dts then joins each entry's into one, taking in
// what those packages declare and leaving only what is published (ProseMirror, the other kits) as imports.
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rollup } from 'rollup';
import { dts } from 'rollup-plugin-dts';
import { packageDir } from './package-folders.mjs';
import { kits } from './shared-table.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// The kits and their modules, from the table of what is shared (core/host/shared-modules.json, 0403, 0434): the
// contracts, the type of lines (text-type, 0245) and the look (feature-ui, its Vue components' declarations written
// by vue-tsc). And the test kit (step 11), not shared: its own API alone (the host it carries is built in).
const TABLE = kits();
const KITS = {
  ...Object.fromEntries([...TABLE].map(([pkg, entries]) => [pkg.replace(/^@kuraa-writer\//, ''), entries])),
  'component-test': ['index'],
};
/**
 * What a kit may import in its declarations: what is published, and what its users have. zod: the schemas of the routes
 * a component's contract defines (annotations' `SHOWN`, 0417 §8), among that component's dependencies.
 */
const PUBLISHED = [/^prosemirror-/, new RegExp(`^(${[...TABLE.keys()].join('|')})(/|$)`), /^node:/, /^which$/, /^vue$/, /^pdfjs-dist(\/|$)/, /^intl-messageformat$/, /^typescript$/, /^zod$/];
/** What is not published: its declarations taken in, from its package's source; the kernel's entry and its parts (0601). */
const KERNEL_EXPORTS = JSON.parse(readFileSync(join(ROOT, 'core/kernel/package.json'), 'utf8')).exports;
const UNPUBLISHED = Object.fromEntries(
  Object.entries(KERNEL_EXPORTS).map(([at, file]) => [`@kuraa-writer/kernel${at.slice(1)}`, `core/kernel/${file.slice(2).replace(/\.ts$/, '.d.ts')}`]),
);

/**
 * An entry's declarations as TypeScript wrote them, and the name its bundle is written under: a module of its own file
 * (`icons`: src/icons.d.ts, bundled as icons.d.ts), or a folder's index (feature-ui's `header-form`, 0766:
 * src/header-form/index.d.ts, bundled as header-form/index.d.ts, where its package's publishConfig says its types are).
 */
function entryOf(emitted, kit, e) {
  // Written where its package is in the repository (core/, contracts/, components/ or tools/: 0844).
  const at = relative(ROOT, packageDir(kit));
  const file = join(emitted, at, 'src', `${e}.d.ts`);
  if (existsSync(file)) return [e, file];
  const index = join(emitted, at, 'src', e, 'index.d.ts');
  if (existsSync(index)) return [`${e}/index`, index];
  throw new Error(`${kit}'s entry ${e}: its declarations were not written (${file}, nor ${index})`);
}

/**
 * Each kit's declarations bundled, one file for each of its entries, into the folder `outDirOf(kit)` gives: TypeScript
 * run once over every file the contracts reach (Vue's own compiler where a kit has Vue components, feature-ui), then
 * rollup-plugin-dts for each kit. Read by each kit's build (below) and by the release check of the kits' declarations
 * (dev/scripts/compat.ts, 0434 §7), whose chunks are named without a hash (`o.chunkFileNames`), as they are committed.
 */
export async function bundleDeclarations(kitNames, outDirOf, o = {}) {
  for (const kit of kitNames) if (!KITS[kit]) throw new Error(`Which kit? One of ${Object.keys(KITS).join(', ')}`);
  const emitted = mkdtempSync(join(tmpdir(), 'kuraa-contract-types-'));
  try {
    execFileSync(join(ROOT, 'node_modules/.bin', kitNames.includes('feature-ui') ? 'vue-tsc' : 'tsc'), [
      '-p', join(ROOT, 'tsconfig.contracts.json'),
      '--declaration', '--emitDeclarationOnly', '--noEmit', 'false', '--outDir', emitted, '--rootDir', ROOT,
    ], { stdio: 'inherit' });
    for (const kit of kitNames) {
      const bundle = await rollup({
        input: Object.fromEntries(KITS[kit].map((e) => entryOf(emitted, kit, e))),
        external: (id) => PUBLISHED.some((p) => p.test(id)),
        plugins: [
          {
            name: 'unpublished',
            resolveId(id) {
              const at = UNPUBLISHED[id];
              if (!at) return null;
              const file = join(emitted, at);
              if (!existsSync(file)) throw new Error(`${id}'s declarations were not written (${file})`);
              return file;
            },
          },
          dts({ respectExternal: true }),
        ],
        onwarn(w, warn) {
          // Anything left unresolved would be an import of what is not published: never quietly.
          if (w.code === 'UNRESOLVED_IMPORT') throw new Error(`${kit}: its declarations import ${w.exporter ?? w.id}, which is not published`);
          warn(w);
        },
      });
      await bundle.write({ dir: outDirOf(kit), format: 'es', entryFileNames: '[name].d.ts', chunkFileNames: o.chunkFileNames ?? '[name]-[hash].d.ts' });
      await bundle.close();
    }
  } finally {
    rmSync(emitted, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const kit = process.argv[2];
  if (!KITS[kit]) throw new Error(`Which kit? One of ${Object.keys(KITS).join(', ')}`);
  await bundleDeclarations([kit], (k) => join(packageDir(k), 'dist'));
}
