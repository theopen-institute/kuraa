// The published contracts' declarations (docs/decisions/0196-components-from-elsewhere.md, step 6), each entry one
// file, needing nothing that is not published:
//
//   node scripts/contract-types.mjs <kit>     (a kit's build runs it after tsup has built its JavaScript)
//
// TypeScript first writes the declarations of every file the contracts reach, theirs and those of the packages that
// are not published (the kernel, the text format); rollup-plugin-dts then joins each entry's into one, taking in
// what those packages declare and leaving only what is published (ProseMirror, the other kits) as imports.
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';
import { dts } from 'rollup-plugin-dts';
import { kits } from './shared-table.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// The kits and their modules, from the table of what is shared (packages/feature-kit/shared-modules.json, 0403): the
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
/** What is not published: its declarations taken in, from its package's source. */
const UNPUBLISHED = { '@kuraa-writer/kernel': 'kernel/src/index.d.ts' };

const kit = process.argv[2];
if (!KITS[kit]) throw new Error(`Which kit? One of ${Object.keys(KITS).join(', ')}`);

const emitted = mkdtempSync(join(tmpdir(), 'kuraa-contract-types-'));
try {
  // Vue's own compiler for a kit with Vue components (feature-ui), TypeScript's for the rest.
  execFileSync(join(ROOT, 'node_modules/.bin', kit === 'feature-ui' ? 'vue-tsc' : 'tsc'), [
    '-p', join(ROOT, 'tsconfig.contracts.json'),
    '--declaration', '--emitDeclarationOnly', '--noEmit', 'false', '--outDir', emitted, '--rootDir', join(ROOT, 'packages'),
  ], { stdio: 'inherit' });
  const bundle = await rollup({
    input: Object.fromEntries(KITS[kit].map((e) => [e, join(emitted, kit, 'src', `${e}.d.ts`)])),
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
  await bundle.write({ dir: join(ROOT, 'packages', kit, 'dist'), format: 'es', entryFileNames: '[name].d.ts', chunkFileNames: '[name]-[hash].d.ts' });
  await bundle.close();
} finally {
  rmSync(emitted, { recursive: true, force: true });
}
