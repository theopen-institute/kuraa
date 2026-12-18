// The lists made from the table of what is shared (core/host/shared-modules.json, 0403 step 1, 0434) that are
// files of their own, not read from it as a build runs: the reference's entry points (typedoc.json), the kits the
// root's build:contracts builds (package.json), and component-test's copy of the table, which it publishes for an
// author's build (the component template's build.mjs reads it there: 0434 §1).
//
//   node dev/scripts/shared-lists.mjs           says whether they are as the table makes them (exit 1 if not)
//   node dev/scripts/shared-lists.mjs --write   writes them so
import console from 'node:console';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import process from 'node:process';
import { ROOT, kits, packageDir, sourceOf } from './shared-table.mjs';

/** The look's kit: Vue components, which the reference (TypeScript's) does not read. */
const NOT_IN_REFERENCE = new Set(['@kuraa-writer/feature-ui']);

/**
 * The reference's entry points: each kit's modules' source files, but those its main entry exports whole (`export *
 * from './x.js'`: run-kit's code and devices), which the reference shows there.
 */
export function referenceEntries() {
  const out = [];
  for (const [pkg, entries] of kits()) {
    if (NOT_IN_REFERENCE.has(pkg)) continue;
    // A kit with a main entry (the contracts whose packages are only a /contract have none: the editor's).
    const index = entries.includes('index') ? readFileSync(sourceOf(pkg), 'utf8') : '';
    const whole = new Set([...index.matchAll(/^export \* from '\.\/([^']+)\.js';$/gm)].map((m) => m[1]));
    for (const e of entries) {
      const file = sourceOf(e === 'index' ? pkg : `${pkg}/${e}`);
      const base = relative(join(packageDir(pkg), 'src'), file).replace(/\.ts$/, '');
      if (e !== 'index' && whole.has(base)) continue;
      out.push(relative(ROOT, file).split('\\').join('/'));
    }
  }
  return out;
}

/** The root's build:contracts: every kit's build. */
export const buildContracts = () => `pnpm ${[...kits().keys()].map((pkg) => `--filter ${pkg}`).join(' ')} build`;

const TYPEDOC = join(ROOT, 'typedoc.json');
const PACKAGE = join(ROOT, 'package.json');
const TABLE = join(ROOT, 'core/host/shared-modules.json');
const TABLE_COPY = join(ROOT, 'dev/tools/component-test/shared-modules.json');

/** What differs from the table: one line each. */
export function drift() {
  const out = [];
  const typedoc = JSON.parse(readFileSync(TYPEDOC, 'utf8'));
  if (JSON.stringify(typedoc.entryPoints) !== JSON.stringify(referenceEntries())) out.push("typedoc.json's entryPoints");
  const pkg = JSON.parse(readFileSync(PACKAGE, 'utf8'));
  if (pkg.scripts['build:contracts'] !== buildContracts()) out.push("package.json's build:contracts");
  if (!existsSync(TABLE_COPY) || readFileSync(TABLE_COPY, 'utf8') !== readFileSync(TABLE, 'utf8')) out.push("component-test's copy of the table");
  return out;
}

function write() {
  const typedoc = JSON.parse(readFileSync(TYPEDOC, 'utf8'));
  typedoc.entryPoints = referenceEntries();
  writeFileSync(TYPEDOC, `${JSON.stringify(typedoc, null, 2)}\n`);
  const pkg = JSON.parse(readFileSync(PACKAGE, 'utf8'));
  pkg.scripts['build:contracts'] = buildContracts();
  writeFileSync(PACKAGE, `${JSON.stringify(pkg, null, 2)}\n`);
  writeFileSync(TABLE_COPY, readFileSync(TABLE, 'utf8'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--write')) write();
  else {
    const off = drift();
    if (off.length) {
      console.error(`Not as core/host/shared-modules.json makes them: ${off.join(', ')}. Run node dev/scripts/shared-lists.mjs --write.`);
      process.exit(1);
    }
  }
}
