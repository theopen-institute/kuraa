// Which of a sealed component's files each half reaches, as the lint reads it (dev/scripts/sealed-reach.mjs, eslint.config.js,
// 0426 §3): a file only the page half reaches is held to the page's shared modules, one only the host half reaches to
// the host's. A type's import reaches nothing, so a page half taking a type from the host's module leaves that module the
// host's (acme-type-import).
import { describe, expect, it } from 'vitest';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '../../../..');
const FIXTURE = join(import.meta.dirname, 'fixtures/acme-type-import');
const { reachedFrom, reachingImports } = (await import(join(ROOT, 'dev/scripts/sealed-reach.mjs'))) as {
  reachedFrom: (dir: string, entry: string) => Set<string>;
  reachingImports: (text: string, file: string) => string[];
};

const reached = (entry: string) => [...reachedFrom(FIXTURE, entry)].map((f) => relative(FIXTURE, f)).sort();

describe('what each half of a sealed component reaches, for the lint (0426 §3)', () => {
  it('leaves the host’s module out of the page half that takes only types from it', () => {
    expect(reached('./src/client.ts')).toEqual(['src/Panel.vue', 'src/client.ts', 'src/shapes.ts']);
    expect(reached('./src/host.ts')).toEqual(['src/host.ts']);
  });

  it('reads a type’s import as reaching nothing, and an import the build keeps as reaching its module', () => {
    const text = [
      "import type { A } from './a.js';",
      "export type { B } from './b.js';",
      "import { type C } from './c.js';",
      "import { type D, e } from './d.js';",
      "import './f.js';",
      "export * from './g.js';",
      "const h = await import('./h.js');",
      "type I = typeof import('./i.js');",
      "import { j } from 'vue';",
    ].join('\n');
    // In a .ts file an import whose every member is a type written inline is kept (`import {} from './c.js'`).
    expect(reachingImports(text, 'x.ts')).toEqual(['./c.js', './d.js', './f.js', './g.js', './h.js']);
    // In a .vue file's script, Vue's compiler drops it.
    expect(reachingImports(text, 'x.vue')).toEqual(['./d.js', './f.js', './g.js', './h.js']);
  });
});
