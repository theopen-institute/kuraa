// The component built: each half one module in dist/, nothing of what Kuraa shares built in (the contracts, ProseMirror,
// Yjs, Vue: the host and the page give their own, one copy of each, as feature-kit's table says), everything else it
// uses built into it.
//
//   node build.mjs            once
//   node build.mjs --watch    again at each change, for a host started with --component-dev <this folder>, which
//                             loads it again as its build changes (reload the page for its page part)
import { build, context } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import process from 'node:process';

/**
 * What a component never carries, for each half: what Kuraa gives it, as the Kuraa it is built for says (the table
 * in @kuraa-writer/feature-kit, `shared-modules.json`: the host's and the page's, 0403). Each by its exact name: a module of a
 * shared package that is not itself shared is built in.
 */
export function shared(root) {
  const table = JSON.parse(readFileSync(createRequire(join(root, 'package.json')).resolve('@kuraa-writer/feature-kit/shared-modules.json'), 'utf8'));
  return { host: table.modules.filter((m) => m.host).map((m) => m.name), page: table.modules.filter((m) => m.page).map((m) => m.name) };
}

/** An esbuild plugin leaving out these modules, each by its exact name (esbuild's `external` would leave out every path under a name too). */
const leaveOut = (names) => ({
  name: 'kuraa-shared',
  setup(b) {
    const exact = new Set(names);
    b.onResolve({ filter: /.*/ }, (args) => (exact.has(args.path) ? { path: args.path, external: true } : undefined));
  },
});

/** Each half's build: its own module in dist/, what that side shares left out. */
const options = (root) => {
  const { host, page } = shared(root);
  const common = { absWorkingDir: root, outdir: 'dist', bundle: true, format: 'esm', platform: 'neutral', target: 'es2023', logLevel: 'info' };
  return [
    { ...common, entryPoints: { host: 'src/host.ts' }, plugins: [leaveOut(host)] },
    { ...common, entryPoints: { client: 'src/client.ts' }, plugins: [leaveOut(page)] },
  ];
};

export async function buildComponent(root = import.meta.dirname) {
  await Promise.all(options(root).map((o) => build({ ...o, logLevel: 'warning' })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--watch')) for (const o of options(import.meta.dirname)) await (await context(o)).watch();
  else await buildComponent();
}
