// The format contract built to be published (0196, steps 5 and 7): JavaScript and declarations in dist/. What it takes
// from packages that are not published (the kernel's types, the text format's createTextType) is built into it;
// ProseMirror is the page's and the host's, never copied.
import { defineConfig } from 'tsup';

const unpublished = /^@kuraa\/(kernel|format-text)(\/|$)/;

export default defineConfig({
  entry: { index: 'src/index.ts', drawing: 'src/drawing.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/, 'htmlparser2', 'domhandler', 'postcss'],
  // Declarations: scripts/contract-types.mjs, after.
  clean: true,
});
