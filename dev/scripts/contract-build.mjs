// A component's contract (@kuraa-writer/<component>/contract) built to be published (0426, H3), as the editor's is
// (0417, after its build): its JavaScript in dist/, each module of the table of what is shared that it imports (the
// kits, other components' contracts, ProseMirror) left as an import, the page's or the host's when it runs; the rest
// it reaches (the kernel's code, a library of its own: yaml, zod) built in, so the published module asks for nothing
// but what its peers give. Each component's tsup.config.ts is this. Declarations: dev/scripts/contract-types.mjs, after.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

// Read from the package's folder, where tsup runs (two levels down, `components/<name>`, `core/editor`: 0844): tsup
// bundles its config with this file, so neither's own address is where it was written.
const SHARED = JSON.parse(readFileSync(join(process.cwd(), '../../core/host/shared-modules.json'), 'utf8')).modules;
const exact = SHARED.map((m) => m.name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');

/**
 * tsup's options for a component's contract, run in its package's folder: its `/contract`, or the entries named (each
 * `src/<name>.ts`, served at `/<name>`: format-pandoc's `/contract` and `/editor-contract`, 0428 §7).
 */
export function contractBuild(entries = ['contract']) {
  return {
    entry: Object.fromEntries(entries.map((e) => [e, `src/${e}.ts`])),
    format: 'esm',
    target: 'es2023',
    platform: 'neutral',
    tsconfig: '../../tsconfig.contracts.json',
    // By exact name: a module of a shared package that is not itself shared is built in, as any other.
    external: [new RegExp(`^(${exact})$`)],
    noExternal: [new RegExp(`^(?!(${exact})$)`)],
    clean: true,
  };
}
