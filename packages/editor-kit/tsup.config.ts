// The editor contract built to be published (0196, step 6): JavaScript and declarations in dist/; ProseMirror is the
// page's, never copied.
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  external: [/^prosemirror-/],
  // Declarations: scripts/contract-types.mjs, after.
  clean: true,
});
