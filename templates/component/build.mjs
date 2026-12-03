// The component built: each half one module in dist/, nothing of what Kuraa shares built in (the contracts, ProseMirror,
// Yjs, Vue: the host and the page give their own, one copy of each), everything else it uses built into it.
//
//   node build.mjs            once
//   node build.mjs --watch    again at each change, for a host started with --component-dev <this folder>, which
//                             loads it again as its build changes (reload the page for its page half)
import { build, context } from 'esbuild';
import process from 'node:process';

/** What a component never carries: Kuraa gives it. */
export const SHARED = ['@kuraa/*', 'prosemirror-*', 'yjs', 'y-prosemirror', 'vue', '@codemirror/state', '@codemirror/view', '@codemirror/language', '@lezer/common', '@lezer/lr', '@lezer/highlight'];

const options = (root) => ({
  absWorkingDir: root,
  entryPoints: { host: 'src/host.ts', client: 'src/client.ts' },
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2023',
  external: SHARED,
  logLevel: 'info',
});

export async function buildComponent(root = import.meta.dirname) {
  await build({ ...options(root), logLevel: 'warning' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--watch')) await (await context(options(import.meta.dirname))).watch();
  else await buildComponent();
}
