// The feature contract built to be published (0196, step 6): JavaScript and declarations in dist/, each entry its own.
// What it takes from packages that are not published (the kernel's types) is
// built into it; ProseMirror's model (the kernel's types name it) is the page's and the host's, never copied. Each
// part's kit is a package of its own since 0434 (host-kit, page-kit, theme-kit, language-kit, platform-kit).
import { defineConfig, type Options } from 'tsup';

const unpublished = /^@kuraa-writer\/(kernel|session)(\/|$)/;

const kit: Options = {
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [unpublished],
  external: [/^prosemirror-/],
  // Declarations: dev/scripts/contract-types.mjs, after (tsup's own cannot follow the kernel's imports).
};

export default defineConfig([
  // Its workspace.js left in place: the build below writes it.
  { ...kit, entry: { index: 'src/index.ts', storage: 'src/storage.ts' }, clean: ['!workspace.js'] },
  // The workspace's conventions (0426, H2), built on their own: the kernel's code they carry is theirs alone (any-ascii's
  // tables were among it, for slugify, until 0946). Built with the others, it went into the chunk host.js and client.js
  // share, as they reach the same kernel modules for a constant or two (host-kit's and page-kit's since 0434).
  { ...kit, entry: { workspace: 'src/workspace.ts' }, clean: false },
]);
