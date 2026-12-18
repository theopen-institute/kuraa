// The component built, with Vite: each half one module in dist/, nothing of what Kuraa shares built in (the contracts,
// ProseMirror, Yjs, Vue: the host and the page give their own, one copy of each, as the host's table says), everything
// else it uses built into it. Vue's single-file components (.vue) are compiled, and a stylesheet imported as a string
// (`import STYLES from './styles.css?inline'`, returned as the page part's `styles`) is built in as one: the page loads
// no stylesheet a component brings (0426 §3).
//
//   node build.mjs            once
//   node build.mjs --watch    again at each change, for a host started with --component-dev <this folder>, which
//                             loads it again as its build changes (reload the page for its page part)
//
// Kuraa's own components are built by this same function in their test (dev/tools/component-test/test/sealed.test.ts),
// so what is checked there is what an author gets here.
import { existsSync, readFileSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import process from 'node:process';
import vue from '@vitejs/plugin-vue';
import { build } from 'vite';

/**
 * What a component never carries, for each half: what Kuraa gives it, as the Kuraa it is built for says (the table
 * the host keeps, `shared-modules.json`, 0403, 0434, which @kuraa-writer/component-test carries a copy of). Each by its
 * exact name: a module of a shared package that is not itself shared is built in.
 */
export function shared() {
  // From this file's folder, not the component's: an author's package has component-test, and so has the template's
  // in Kuraa's repository, where Kuraa's own components (which do not) are built by this same file.
  const table = JSON.parse(readFileSync(createRequire(import.meta.url).resolve('@kuraa-writer/component-test/shared-modules.json'), 'utf8'));
  return { host: table.modules.filter((m) => m.host).map((m) => m.name), page: table.modules.filter((m) => m.page).map((m) => m.name) };
}

/** Node's own modules, by either name: a host half imports them, and the host (Node's, or Bare's where its `runtimes` names bare) gives them. */
const NODE = new Set([...builtinModules, ...builtinModules.map((m) => `node:${m}`)]);

/**
 * Each half's Vite configuration: its entry (`src/host.ts`, `src/client.ts`, where there; or as `o` says) built into one
 * module, `host.js` or `client.js` in `o.outDir` (dist/), what that side shares left out by its exact name. The host half
 * is built for a server (Node's modules left as they are imported), the page half for the page.
 */
export function configs(root = import.meta.dirname, o = {}) {
  const { host, page } = shared();
  const outDir = o.outDir ?? join(root, 'dist');
  const entries = { host: o.host ?? 'src/host.ts', client: o.page ?? 'src/client.ts' };
  const half = (name, leftOut) => {
    const entry = resolve(root, entries[name]);
    const exact = new Set(leftOut);
    const server = name === 'host';
    return {
      configFile: false,
      root,
      logLevel: 'warning',
      plugins: [vue()],
      // A host half bundles all it uses but what is shared and Node's own; a page half everything but what is shared.
      ...(server ? { ssr: { noExternal: true, target: 'node' } } : {}),
      build: {
        outDir,
        emptyOutDir: false,
        copyPublicDir: false,
        minify: false,
        target: 'es2023',
        ...(server
          ? { ssr: entry, rolldownOptions: { external: (id) => exact.has(id) || NODE.has(id), output: { format: 'es', entryFileNames: 'host.js', codeSplitting: false } } }
          : { lib: { entry, formats: ['es'], fileName: () => 'client.js' }, rolldownOptions: { external: (id) => exact.has(id), output: { codeSplitting: false } } }),
      },
    };
  };
  return [
    ...(existsSync(resolve(root, entries.host)) ? [half('host', host)] : []),
    ...(existsSync(resolve(root, entries.client)) ? [half('client', page)] : []),
  ];
}

/** Build each half once (`o`: where from and to, as `configs` takes it). */
export async function buildComponent(root = import.meta.dirname, o = {}) {
  for (const c of configs(root, o)) await build(c);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--watch')) await Promise.all(configs().map((c) => build({ ...c, logLevel: 'info', build: { ...c.build, watch: {} } })));
  else await buildComponent();
}
