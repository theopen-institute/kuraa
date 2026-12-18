// page-kit built to be published (0196 step 6, 0434): JavaScript and declarations in dist/. What it takes from packages
// that are not published (the kernel's types) is built into it; the other kits and ProseMirror are the page's and the
// host's, never copied.
import { defineConfig } from 'tsup';

export default defineConfig({
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [/^@kuraa-writer\/(kernel|session)(\/|$)/],
  external: [/^prosemirror-/, /^@kuraa-writer\/(feature-kit|format-kit|platform-kit|prosemirror-kit|theme-kit)(\/|$)/],
  entry: { index: 'src/index.ts' },
  clean: true,
  // Declarations: dev/scripts/contract-types.mjs, after (tsup's own cannot follow the kernel's imports).
});
