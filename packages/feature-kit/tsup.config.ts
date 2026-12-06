// The feature contract built to be published (0196, step 6): JavaScript and declarations in dist/, each entry its own.
// What it takes from packages that are not published (the kernel's types) is
// built into it; ProseMirror, and editor-kit (published too), are the page's and the host's, never copied.
import { defineConfig } from 'tsup';

const unpublished = /^@kuraa-writer\/(kernel|session)(\/|$)/;

export default defineConfig({
  entry: { index: 'src/index.ts', host: 'src/host.ts', client: 'src/client.ts', storage: 'src/storage.ts', theme: 'src/theme.ts', language: 'src/language.ts', platform: 'src/platform.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/, '@kuraa-writer/editor-kit', 'intl-messageformat'],
  // Declarations: scripts/contract-types.mjs, after (tsup's own cannot follow the kernel's imports).
  clean: true,
});
