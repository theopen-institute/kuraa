// What a shipped host carries beside its bundle for components' host halves (docs/decisions/0196-components-from-
// elsewhere.md, step 6), for the desktop app's build (apps/tauri/scripts/stage.mjs) and the server's
// (scripts/build-server.mjs):
//
//   shared/<module>.mjs   each module the host shares (packages/host/src/shared-modules.json), its own file, the
//                         others left out of it, so that each is in one file only
//   shared-hook.mjs       Node's resolve hook that gives each by its name (packages/host/src/shared-hook.mjs)
//   <entry>.mjs           the entry: the hook registered, then the bundle, which leaves them out too (HOST_SHARED
//                         its externals) and imports them by name, as components do: one copy of each
//
// And libgit2's thread (0266): kuraa-git-worker.mjs, beside the bundle, which the entry names (KURAA_GIT_WORKER); the
// module itself in native/<platform>/ (packages/git-native/build/carry.mjs).
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const HOST = join(ROOT, 'packages/host');

/** CommonJS dependencies, in an ES module: require, __dirname and __filename as they expect (as the hosts' bundles have). */
export const NODE_BANNER = [
  "import { createRequire as __kuraaRequire } from 'node:module';",
  "import { fileURLToPath as __kuraaPath } from 'node:url';",
  "import { dirname as __kuraaDir } from 'node:path';",
  'const require = __kuraaRequire(import.meta.url);',
  'const __filename = __kuraaPath(import.meta.url);',
  'const __dirname = __kuraaDir(__filename);',
].join('\n');

/** The modules shared, by name. */
export const HOST_SHARED = JSON.parse(readFileSync(join(HOST, 'src/shared-modules.json'), 'utf8')).modules;

/**
 * The shared modules left out of a host's bundle, each by its exact name: an esbuild plugin, in place of `external`,
 * which leaves out every path under a name too (`@kuraa/feature-kit/theme` with `@kuraa/feature-kit`), a module
 * shared-hook.mjs does not give, so the host could not start ("Cannot find package"). A module of a shared package
 * that is not itself shared is bundled, as any other.
 */
export const sharedExternal = {
  name: 'host-shared-external',
  setup(b) {
    const exact = new RegExp(`^(${HOST_SHARED.map((n) => n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')})$`);
    b.onResolve({ filter: exact }, (args) => ({ path: args.path, external: true }));
  },
};

/** A shared module's file in shared/. */
export const sharedFile = (name) => `${name.replace(/^@/, '').replace(/[/.]/g, '__')}.mjs`;

/** run-kit's kind modules (0326), each shared, and re-exported by its entry. */
const RUN_KINDS = ['code', 'syncs', 'references', 'devices', 'voices', 'formats'];

/** The source files that are themselves shared modules: imported from within their package, still the shared one. */
const ENTRY_FILES = new Map([
  [join(ROOT, 'packages/feature-kit/src/index.ts'), '@kuraa/feature-kit'],
  [join(ROOT, 'packages/feature-kit/src/host.ts'), '@kuraa/feature-kit/host'],
  ...['storage', 'theme', 'language', 'platform'].map((m) => [join(ROOT, `packages/feature-kit/src/${m}.ts`), `@kuraa/feature-kit/${m}`]),
  ...RUN_KINDS.concat('node').map((m) => [join(ROOT, `packages/run-kit/src/${m}.ts`), `@kuraa/run-kit/${m}`]),
]);

/**
 * What a shared module re-exports of another (its source's `export * from`), said again at its top: esbuild keeps a
 * re-export of a module it leaves out only there (deeper, it puts the names in an object at run time, out of reach of
 * an `import { … }`).
 */
const REEXPORTS = { '@kuraa/feature-kit/host': ['@kuraa/feature-kit'], '@kuraa/run-kit': RUN_KINDS.map((m) => `@kuraa/run-kit/${m}`) };

/** Each shared module built as its own file in `<dir>/shared/`, every other shared one left out of it. */
export async function buildHostShared(dir) {
  const out = join(dir, 'shared');
  mkdirSync(out, { recursive: true });
  for (const name of HOST_SHARED) {
    // Found from a package of the host's that depends on it (the host, or the contract that takes it in).
    const pkg = name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/');
    const from = [HOST, join(ROOT, 'packages/feature-kit')].find((d) => existsSync(join(d, 'node_modules', pkg)));
    if (!from) throw new Error(`The shared module ${name} is not found from the host's packages`);
    await build({
      stdin: { contents: [name, ...(REEXPORTS[name] ?? [])].map((n) => `export * from ${JSON.stringify(n)};\n`).join(''), resolveDir: from, sourcefile: `${name} (shared)`, loader: 'js' },
      outfile: join(out, sharedFile(name)),
      bundle: true,
      platform: 'node',
      target: 'node24',
      format: 'esm',
      logLevel: 'warning',
      banner: { js: NODE_BANNER },
      plugins: [{
        name: 'host-shared',
        setup(b) {
          b.onResolve({ filter: /.*/ }, async (args) => {
            // Another shared module, by its name: the shared one. Its own (the entry's one import): built in.
            if (HOST_SHARED.includes(args.path) && args.path !== name) return { path: args.path, external: true };
            // One of a shared package's own files that is itself shared, imported from within it.
            if (args.path.startsWith('.') && args.importer) {
              const file = resolve(dirname(args.importer), args.path).replace(/\.js$/, '.ts');
              const other = ENTRY_FILES.get(file);
              if (other && other !== name) return { path: other, external: true };
            }
            return undefined;
          });
        },
      }],
    });
  }
}

/** libgit2's thread's module, by the name the entry gives it. */
export const GIT_WORKER = 'kuraa-git-worker.mjs';

/**
 * libgit2's thread (packages/host/src/libgitWorker.ts, 0266) bundled beside a host's bundle, in `dir`: where libgit2 is
 * the host's git, every call of it is made there. Whole: it shares nothing with components.
 */
export async function bundleGitWorker(dir) {
  await build({
    entryPoints: [join(HOST, 'src/libgitWorker.ts')],
    outfile: join(dir, GIT_WORKER),
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    logLevel: 'warning',
    minifyWhitespace: true,
    minifySyntax: true,
    banner: { js: NODE_BANNER },
  });
}

/** The entry that gives components the host's own shared modules, then runs the bundle (beside it, by its name). */
export function writeHostEntry(dir, entry, bundle) {
  copyFileSync(join(HOST, 'src/shared-hook.mjs'), join(dir, 'shared-hook.mjs'));
  const map = Object.fromEntries(HOST_SHARED.map((n) => [n, `./shared/${sharedFile(n)}`]));
  // libgit2's thread, where the build put it beside the bundle (bundleGitWorker).
  const worker = existsSync(join(dir, GIT_WORKER))
    ? `// libgit2's thread (0266), beside the bundle: where libgit2 is the host's git, its calls are made there.
process.env.KURAA_GIT_WORKER ||= fileURLToPath(new URL(${JSON.stringify(`./${GIT_WORKER}`)}, import.meta.url));
`
    : '';
  writeFileSync(join(dir, entry), `// The host's entry (docs/decisions/0196-components-from-elsewhere.md, step 6): the modules it shares with
// components' host halves given by their names (shared-hook.mjs), to the bundle and to every component alike; then the bundle.
import { register } from 'node:module';
${worker ? "import { fileURLToPath } from 'node:url';\n" : ''}const shared = Object.fromEntries(Object.entries(${JSON.stringify(map)}).map(([name, file]) => [name, new URL(file, import.meta.url).href]));
globalThis[Symbol.for('kuraa.sharedModules')] = true;
register(new URL('./shared-hook.mjs', import.meta.url), { data: { shared } });
${worker}await import(${JSON.stringify(`./${bundle}`)});
`);
}
