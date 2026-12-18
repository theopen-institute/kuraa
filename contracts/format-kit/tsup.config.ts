// The format contract built to be published (0196, steps 5 and 7): JavaScript and declarations in dist/. What it takes
// from packages that are not published (the kernel's types) is built into it;
// ProseMirror's model is the page's and the host's, never copied. Its editor module is prosemirror-kit's (0434 §6).
import { defineConfig } from 'tsup';

const unpublished = /^@kuraa-writer\/kernel(\/|$)/;

export default defineConfig({
  entry: { index: 'src/index.ts', host: 'src/host.ts', shapes: 'src/shapes.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/],
  // Declarations: dev/scripts/contract-types.mjs, after.
  clean: true,
});
