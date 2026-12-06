// The format contract built to be published (0196, steps 5 and 7): JavaScript and declarations in dist/. What it takes
// from packages that are not published (the kernel's types) is built into it;
// ProseMirror is the page's and the host's, never copied.
import { defineConfig } from 'tsup';

const unpublished = /^@kuraa-writer\/kernel(\/|$)/;

export default defineConfig({
  entry: { index: 'src/index.ts', prosemirror: 'src/prosemirror.ts', host: 'src/host.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/],
  // Declarations: scripts/contract-types.mjs, after.
  clean: true,
});
