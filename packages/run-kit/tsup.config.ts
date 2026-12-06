// The run contract built to be published (0196, step 6): JavaScript and declarations in dist/.
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', code: 'src/code.ts', syncs: 'src/syncs.ts', references: 'src/references.ts', devices: 'src/devices.ts', voices: 'src/voices.ts', formats: 'src/formats.ts', node: 'src/node.ts' },
  format: 'esm',
  target: 'es2023',
  platform: 'node',
  tsconfig: '../../tsconfig.contracts.json',
  // The kernel is not published: what the contract takes from it (commentMarks, drawingText) is built into it.
  noExternal: [/^@kuraa-writer\/kernel(\/|$)/],
  external: ['which'],
  // Declarations: scripts/contract-types.mjs, after.
  clean: true,
});
