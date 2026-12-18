// The editor's points (@kuraa-writer/editor/contract) built to be published (0417, after its build; 0196 step 6): JavaScript and declarations in dist/. What it takes
// from packages that are not published (the kernel's types) is built into it; the kits and ProseMirror are the page's,
// never copied. Declarations: dev/scripts/contract-types.mjs, after.
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { contract: 'src/contract.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'neutral',
  tsconfig: '../../tsconfig.contracts.json',
  noExternal: [/^@kuraa-writer\/kernel(\/|$)/],
  external: [/^prosemirror-/, /^@kuraa-writer\/(feature-kit|format-kit)(\/|$)/],
  clean: true,
});
