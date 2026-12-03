// node packages/host-bare/build.mjs: the host packed for Bare, as a phone runs it (0221, 0265), into dist/:
//
//   host.cjs     the host and what it uses, bundled by esbuild as CommonJS (src/main.ts its entry), so the packer sees
//                every require; Node's modules, and the native addons, left to be found where it runs.
//   entry.cjs    Bare's entry: Node's globals (bare-node-runtime), settings given as NAME=value arguments put in the
//                environment (an app passes no environment), then the host.
//   host.bundle  all of it in one file (bare-pack), Node's module names mapped to Bare's (bare-node-runtime's map), the
//                native addons beside it (on a computer; an iOS app links them as frameworks: bare-link).
//
// What Bare's modules lack of Node's is put in for Node's names, from src/fills.ts, where Bare's has none.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join } from 'node:path';
import { execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'dist');
const FILLS = join(HERE, 'src/fills.ts');
const say = (m) => stdout.write(`build (host under Bare): ${m}\n`);

// Node's modules, by either name, for which fills.ts has something Bare's lack, and what (null: not here at all).
const FILLED = {
  zlib: { crc32: 'f.crc32', createBrotliDecompress: "f.notUnderBare('zlib.createBrotliDecompress')" },
  crypto: { randomInt: 'f.randomInt', hkdfSync: 'f.hkdfSync', createPublicKey: "f.notUnderBare('crypto.createPublicKey')" },
  child_process: { execFile: 'f.execFile', execFileSync: 'f.execFileSync' },
  module: { register: "f.notUnderBare('module.register')" },
  util: { parseArgs: "f.notUnderBare('util.parseArgs')" },
};
// Node's modules a dependency may ask for by its own require (createRequire, below), where Bare's map has them.
const BUILTINS = ['assert', 'buffer', 'child_process', 'crypto', 'dgram', 'dns', 'events', 'fs', 'fs/promises', 'http', 'https', 'module', 'net', 'os', 'path', 'process', 'querystring', 'stream', 'stream/promises', 'string_decoder', 'timers', 'tls', 'tty', 'url', 'util', 'worker_threads', 'zlib']
  .filter((n) => n in JSON.parse(readFileSync(join(HERE, 'node_modules/bare-node-runtime/imports.json'), 'utf8')));
const fills = {
  name: 'bare-fills',
  setup(b) {
    const names = Object.keys(FILLED).join('|');
    // Node's module as Bare has it, filled where Bare's lacks: for everything but the fills, and the filled module itself.
    b.onResolve({ filter: new RegExp(`^(node:)?(${names}|fs/promises)$`) }, (args) =>
      args.namespace === 'bare-fills' || args.importer === FILLS ? { path: args.path, external: true } : { path: args.path.replace(/^node:/, ''), namespace: 'bare-fills' });
    b.onLoad({ filter: /.*/, namespace: 'bare-fills' }, (args) => {
      const mod = `node:${args.path}`;
      const lines = [`import * as m from '${mod}';`, `import * as f from ${JSON.stringify(FILLS)};`, `export * from '${mod}';`, 'export default (m.default ?? m);'];
      // A file handle given what bare-fs's lack (readFile, writeFile).
      if (args.path === 'fs/promises') lines.push('export const open = async (...a) => f.fillHandle(await m.open(...a));');
      // A dependency's own require (createRequire), which the packer cannot follow (ws, prebuilt elsewhere, calls one by
      // another name): Node's modules by a static require each, which it maps as any; anything else, the bundle's own.
      if (args.path === 'module') {
        const table = BUILTINS.map((n) => `  ${JSON.stringify(n)}: () => require(${JSON.stringify(`node:${n}`)}),`).join('\n');
        lines.push(`const builtins = {\n${table}\n};`);
        lines.push('const own = (s) => { const b = builtins[String(s).replace(/^node:/, \'\')]; return b ? b() : require(s); };');
        lines.push('export const createRequire = () => Object.assign(own, { addon: require.addon, resolve: require.resolve });');
      }
      for (const [name, fill] of Object.entries(FILLED[args.path] ?? {})) lines.push(`export const ${name} = m.${name} ?? ${fill};`);
      return { contents: lines.join('\n'), loader: 'js', resolveDir: HERE };
    });
  },
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// bare-node-runtime's map, Bare's choice taken in each (`bare`, else the name as it is): the packer is given names alone.
const map = JSON.parse(readFileSync(join(HERE, 'node_modules/bare-node-runtime/imports.json'), 'utf8'));
const imports = Object.fromEntries(Object.entries(map).map(([name, to]) => [name, typeof to === 'string' ? to : (to.bare ?? to.default)]));
writeFileSync(join(OUT, 'imports.json'), `${JSON.stringify(imports, null, 2)}\n`);
// Optional dependencies of ws, tried and done without where they are not there.
const deferred = ['bufferutil', 'utf-8-validate'];

/** One of the bundles: `source` bundled as `name`.cjs, its entry (`start`: what runs before it), packed as `name`.bundle. */
async function bundle(name, source, start) {
  say(`bundling ${name}`);
  await build({
    entryPoints: [source],
    outfile: join(OUT, `${name}.cjs`),
    bundle: true,
    platform: 'node',
    target: 'es2023',
    format: 'cjs',
    external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`), 'sodium-native', 'udx-native', 'bare-*'],
    // import.meta, as CommonJS has it.
    define: { 'import.meta.url': '__kuraaMetaUrl', 'import.meta.dirname': '__dirname', 'import.meta.filename': '__filename' },
    banner: { js: "var __kuraaMetaUrl = 'file://' + __filename;" },
    plugins: [fills],
    logLevel: 'warning',
  });
  writeFileSync(join(OUT, `${name}-entry.cjs`), [...start, `require('./${name}.cjs')`, ''].join('\n'));
  say(`packing ${name} for Bare`);
  execFileSync(execPath, [
    join(HERE, 'node_modules/bare-pack/bin.js'),
    '--imports', join(OUT, 'imports.json'),
    // Every file it packs under one base, the repository's (pnpm keeps what it installs at its root), so that each is
    // found inside the bundle.
    '--base', join(HERE, '../..'),
    '--offload-addons',
    ...deferred.flatMap((d) => ['--defer', d]),
    '--out', join(OUT, `${name}.bundle`),
    join(OUT, `${name}-entry.cjs`),
  ], { cwd: OUT, stdio: 'inherit' });
}

// The host: Node's globals, the settings an app gives as NAME=value arguments, libgit2's thread beside it (where none
// is named), then the host.
await bundle('host', join(HERE, 'src/main.ts'), [
  "// Bare's entry (build.mjs): Node's globals, the settings an app gives as NAME=value arguments, then the host.",
  "require('bare-node-runtime/global')",
  'for (const a of Bare.argv) {',
  '  const m = /^([A-Z][A-Z0-9_]*)=([\\s\\S]*)$/.exec(a)',
  '  if (m) process.env[m[1]] = m[2]',
  '}',
  "if (!process.env.KURAA_GIT_WORKER && Bare.argv[1]) process.env.KURAA_GIT_WORKER = require('bare-path').join(require('bare-path').dirname(Bare.argv[1]), 'git-worker.bundle')",
]);
// libgit2's thread (repositoryThreaded.ts, 0266): Node's globals, then the worker.
await bundle('git-worker', join(HERE, '../host/src/libgitWorker.ts'), [
  "// libgit2's thread under Bare (build.mjs): Node's globals, then the worker.",
  "require('bare-node-runtime/global')",
]);
say(`done: ${join(OUT, 'host.bundle')}, ${join(OUT, 'git-worker.bundle')}`);
