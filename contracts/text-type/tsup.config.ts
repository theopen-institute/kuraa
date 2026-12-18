// The type of lines built to be published (0245), as the contracts are: what it takes from the kernel (its types) is
// built into it; ProseMirror is the page's and the host's, never copied.
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [/^@kuraa-writer\/kernel(\/|$)/],
  external: [/^prosemirror-/],
  // Declarations: dev/scripts/contract-types.mjs, after.
  clean: true,
});
