// The feature contract built to be published (0196, step 6): JavaScript and declarations in dist/, each entry its own.
// What it takes from packages that are not published (the kernel's types) is
// built into it; ProseMirror, and editor-kit (published too), are the page's and the host's, never copied.
import { defineConfig, type Options } from 'tsup';

const unpublished = /^@kuraa-writer\/(kernel|session)(\/|$)/;

const kit: Options = {
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/, '@kuraa-writer/editor-kit', 'intl-messageformat'],
  // Declarations: scripts/contract-types.mjs, after (tsup's own cannot follow the kernel's imports).
};

export default defineConfig([
  // Its workspace.js left in place: the build below writes it.
  { ...kit, entry: { index: 'src/index.ts', host: 'src/host.ts', client: 'src/client.ts', storage: 'src/storage.ts', theme: 'src/theme.ts', language: 'src/language.ts', platform: 'src/platform.ts' }, clean: ['!workspace.js'] },
  // The workspace's conventions (0426, H2), built on their own: the kernel's code they carry (any-ascii's tables, for
  // slugify, among it) is theirs alone. Built with the others, it went into the chunk host.js and client.js share, as
  // they reach the same kernel modules for a constant or two.
  { ...kit, entry: { workspace: 'src/workspace.ts' }, clean: false },
]);
