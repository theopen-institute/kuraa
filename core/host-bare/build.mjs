// node core/host-bare/build.mjs [--ios [--notes]]: the host packed for Bare, as a phone runs it (0221, 0265), into dist/:
//
//   <name>.cjs     each entry and what it uses, bundled by esbuild as CommonJS, so the packer sees every require; Node's
//                  modules, and the native addons, left to be found where it runs
//   <name>.meta.json   esbuild's account of <name>.cjs: what each module adds to it (0601 §4 read the notes host's by it)
//   <name>-entry.cjs   Bare's entry: Node's globals (bare-node-runtime), settings given as NAME=value arguments put in
//                  the environment (an app passes no environment), then it
//   <name>.bundle  all of it in one file (bare-pack), Node's module names mapped to Bare's (bare-node-runtime's map),
//                  the native addons beside it (on a computer)
//
// The entries: host (src/main.ts, a host of one workspace: the tests'), phone (src/phone.ts, the hub as the iOS app
// runs it), git-worker (libgit2's thread, 0266). With --ios, dist/ios/ has the phone's and the worker's bundles for iOS
// (their addons named as frameworks the app links) and addons/, every native addon made a framework (bare-link): what
// the iOS app (apps/ios, 0275) carries; and nothing packed for this computer, whose addons (libgit2 built for it) the
// iOS app does not need (a runner that builds it has libgit2 for iOS alone, 0308).
// With --ios --notes, dist/ios-notes/ has the notes app's host (src/notes.ts) and its addons so, for apps/notes-ios.
// With --reach, the notes app's host alone, bundled and not packed: dist/notes.meta.json, what Kuraa Notes is made of,
// for dev/scripts/notes-changed.mjs (0636), on any computer.
//
// What Bare's modules lack of Node's is put in for Node's names, from src/fills.ts, where Bare's has none.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { arch, argv, execPath, exit, platform, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { binDir, bindingPlugin } from '../../components/voice-kokoro/build/onnxruntime.mjs';
import { BARE_BUILTINS } from '../../dev/scripts/shared-table.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const OUT = join(HERE, 'dist');
const FILLS = join(HERE, 'src/fills.ts');
// The iOS hosts the app is built for: a device, and the simulator on Apple silicon (bare-pack's and bare-link's ios
// preset has the simulator on Intel too, for which libgit2 is not built: an addon a host lacks is left out of all).
const IOS_HOSTS = ['ios-arm64', 'ios-arm64-simulator'];
const say = (m) => stdout.write(`build (host under Bare): ${m}\n`);

// For the iOS app: what iOS's V8 cannot run (WebAssembly) left out.
const FOR_IOS = argv.includes('--ios');
// Node's modules, by either name, for which fills.ts has something Bare's lack, and what (null: not here at all).
const FILLED = {
  // Brotli (src/brotli.ts, 0365): a WebAssembly decoder, its bytes in the bundle; not for iOS, whose V8 runs none.
  zlib: { crc32: 'f.crc32', createBrotliDecompress: FOR_IOS ? "f.notUnderBare('zlib.createBrotliDecompress')" : '__brotli(__brotliWasm)' },
  // (A random integer and HKDF, the host makes itself: its one crypto interface, 0321.)
  crypto: { createPublicKey: "f.notUnderBare('crypto.createPublicKey')" },
  module: { register: "f.notUnderBare('module.register')" },
  util: { parseArgs: "f.notUnderBare('util.parseArgs')" },
  // An identity line held for the act it was pasted for (0454), as long as that act runs.
  async_hooks: { AsyncLocalStorage: 'f.AsyncLocalStorage' },
};
// Node's modules where Bare's has the name but not as Node's has it, and what is put in all the same, made of Bare's
// (c: src/child-process.ts, r: src/readdir.ts): starting programs on a computer (0366), promisify keeping execFile's
// promised form, a folder's listing read 1,024 names a request (0370 step 3), and statSync and lstatSync told not to
// throw for a path that is not there (`throwIfNoEntry: false`, which bare-fs's ignore: f, src/fills.ts).
const REPLACED = {
  child_process: { spawn: 'c.spawnLikeNode(m.spawn)', execFile: 'c.execFileLikeNode(spawn)', execFileSync: 'c.execFileSyncLikeNode(m.spawnSync)' },
  util: { promisify: 'c.promisifyLikeNode(m.promisify)' },
  fs: {
    readdir: 'r.listingWithCallback(r.listing(m.promises.opendir, m.promises.readdir))',
    readdirSync: 'r.listingSync(m.opendirSync, m.readdirSync)',
    statSync: 'f.statLikeNode(m.statSync)',
    lstatSync: 'f.statLikeNode(m.lstatSync)',
    promises: '({ ...m.promises, readdir: r.listing(m.promises.opendir, m.promises.readdir) })',
  },
  'fs/promises': { readdir: 'r.listing(m.opendir, m.readdir)' },
};
// What the replacements are made of, by the name REPLACED's use.
const REPLACING = { c: join(HERE, 'src/child-process.ts'), r: join(HERE, 'src/readdir.ts') };
// Node's modules a dependency may ask for by its own require (createRequire, below), and a component's host half by
// name (the table of what is shared, its `bare`: what kuraa-component check holds a host half for Bare to), where Bare's
// map has them.
const BUILTINS = BARE_BUILTINS
  .filter((n) => n in JSON.parse(readFileSync(join(HERE, 'node_modules/bare-node-runtime/imports.json'), 'utf8')));
const fills = {
  name: 'bare-fills',
  setup(b) {
    const names = [...new Set([...Object.keys(FILLED), ...Object.keys(REPLACED)])].join('|');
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
      if (args.path === 'zlib' && !FOR_IOS) {
        lines.push(`import { brotliDecompressor as __brotli } from ${JSON.stringify(join(HERE, 'src/brotli.ts'))};`);
        lines.push("import __brotliWasm from 'kuraa:brotli-wasm';");
      }
      for (const [name, fill] of Object.entries(FILLED[args.path] ?? {})) lines.push(`export const ${name} = m.${name} ?? ${fill};`);
      if (REPLACED[args.path]) for (const [as, file] of Object.entries(REPLACING)) lines.push(`import * as ${as} from ${JSON.stringify(file)};`);
      for (const [name, made] of Object.entries(REPLACED[args.path] ?? {})) lines.push(`export const ${name} = ${made};`);
      return { contents: lines.join('\n'), loader: 'js', resolveDir: HERE };
    });
  },
};

// fflate (zips: the host's, a render's) as browsers have it: its Node build asks for worker_threads as it loads (its own
// require, made by createRequire, so past lazyWorkers), for its asynchronous calls, which the host never makes; so a host
// under Bare loaded bare-worker at start, whether or not it ever had a thread (0601). Its browser build asks for a Worker
// only in those calls.
const fflateBrowser = {
  name: 'fflate-browser',
  setup(b) {
    b.onResolve({ filter: /^fflate$/ }, (args) => b.resolve('fflate/browser', { kind: args.kind, resolveDir: args.resolveDir }));
  },
};
// The phone's host without onnxruntime-node (0812): on an iPhone the app runs Kokoro's model (`platform.onnx`), and
// onnxruntime-node has no build for it, nor a binding the bundle could load. Asked for, it says so.
const noOnnxRuntime = {
  name: 'no-onnxruntime-node',
  setup(b) {
    b.onResolve({ filter: /^onnxruntime-node$/ }, () => ({ path: 'onnxruntime-node', namespace: 'no-onnxruntime-node' }));
    b.onLoad({ filter: /.*/, namespace: 'no-onnxruntime-node' }, () => ({
      contents: "throw new Error('ONNX Runtime is not in the phone’s host: the app runs the models')",
      loader: 'js',
    }));
  },
};
// Node's worker_threads, as Bare has it (bare-worker), loaded when first used, not when imported: bare-worker makes a
// broadcast channel as it loads, on a SharedArrayBuffer, which Bare on JavaScriptCore has not ("Unsupported operation",
// 0601 §5 step 3), so that a host there, with no thread of its own (KURAA_GIT_THREAD=0), never loads it.
const WORKER_NAMES = ['Worker', 'MessageChannel', 'MessagePort', 'BroadcastChannel', 'parentPort', 'workerData', 'isMainThread', 'setEnvironmentData', 'getEnvironmentData', 'preload'];
const lazyWorkers = {
  name: 'bare-lazy-workers',
  setup(b) {
    b.onResolve({ filter: /^(node:)?worker_threads$/ }, (args) =>
      args.namespace === 'bare-lazy-workers' ? { path: 'node:worker_threads', external: true } : { path: 'worker_threads', namespace: 'bare-lazy-workers' });
    b.onLoad({ filter: /.*/, namespace: 'bare-lazy-workers' }, () => ({
      contents: [
        "let m = null; const w = () => (m ??= require('node:worker_threads'));",
        `module.exports = Object.defineProperties({}, Object.fromEntries(${JSON.stringify(WORKER_NAMES)}.map((k) => [k, { enumerable: true, get: () => w()[k] }])));`,
      ].join('\n'),
      loader: 'js',
      resolveDir: HERE,
    }));
  },
};

// What a component's host half is given by name under Bare (src/host-halves.ts, 0364): the host's own copy of each
// shared module given to host halves (core/host/shared-modules.json, 0403), resolved as the host resolves it (from the host, else through
// the feature contract, as host-shared.ts does), so that it is the one module the host itself uses; and Node's modules,
// by both names, as Bare has them (filled as for the host). Each got when first asked for.
const SHARED = JSON.parse(readFileSync(join(ROOT, 'core/host/shared-modules.json'), 'utf8')).modules.filter((m) => m.host).map((m) => m.name);
const halves = {
  name: 'host-halves-table',
  setup(b) {
    b.onResolve({ filter: /^kuraa:host-halves-table$/ }, () => ({ path: 'table', namespace: 'host-halves' }));
    // The Brotli decoder's WebAssembly (src/brotli.ts), its bytes.
    b.onResolve({ filter: /^kuraa:brotli-wasm$/ }, () => ({ path: createRequire(join(HERE, 'package.json')).resolve('brotli-dec-wasm/web/bg.wasm'), namespace: 'brotli-wasm' }));
    b.onLoad({ filter: /.*/, namespace: 'brotli-wasm' }, (args) => ({ contents: readFileSync(args.path), loader: 'binary' }));
    b.onLoad({ filter: /.*/, namespace: 'host-halves' }, async () => {
      const entries = [];
      for (const name of SHARED) {
        let found = null;
        for (const from of ['core/host/src', 'contracts/feature-kit/src', 'contracts/page-kit/src']) {
          const r = await b.resolve(name, { resolveDir: join(ROOT, from), kind: 'import-statement' });
          if (!r.errors.length) {
            found = r.path;
            break;
          }
        }
        if (!found) throw new Error(`host-halves-table: ${name}, a shared module, is not found from the host or the feature contract`);
        entries.push([name, `require(${JSON.stringify(found)})`]);
      }
      for (const n of BUILTINS) for (const name of [n, `node:${n}`]) entries.push([name, `require(${JSON.stringify(`node:${n}`)})`]);
      const lines = ['export const builtins = {};'];
      for (const [name, get] of entries) lines.push(`Object.defineProperty(builtins, ${JSON.stringify(name)}, { enumerable: true, get: () => ${get} });`);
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

/** One of the entries: `source` bundled as `name`.cjs, with its entry (`start`: what runs before it); `more` plugins. */
async function bundle(name, source, start, more = []) {
  say(`bundling ${name}`);
  const made = await build({
    entryPoints: [source],
    outfile: join(OUT, `${name}.cjs`),
    bundle: true,
    platform: 'node',
    target: 'es2023',
    format: 'cjs',
    // The native addons, found where it runs (each its prebuilds, by require.addon): Hyperswarm's, and the policy base's
    // (0504).
    external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`), 'sodium-native', 'udx-native', 'rocksdb-native', 'fs-native-extensions', 'quickbit-native', 'simdle-native', 'bare-*'],
    // import.meta, as CommonJS has it. Its resolve is Node's alone: called only on Node's paths (host-shared.ts, for
    // Node's host halves; repositoryThreaded.ts, for a worker in TypeScript), which say so should one be reached here.
    define: { 'import.meta.url': '__kuraaMetaUrl', 'import.meta.dirname': '__dirname', 'import.meta.filename': '__filename', 'import.meta.resolve': '__kuraaMetaResolve' },
    banner: { js: "var __kuraaMetaUrl = 'file://' + __filename; var __kuraaMetaResolve = (s) => { throw new Error('import.meta.resolve(' + s + '): Node\\'s, not under Bare'); };" },
    plugins: [lazyWorkers, fflateBrowser, fills, halves, ...more],
    logLevel: 'warning',
    // What each module adds, for esbuild's analyser (`esbuild --analyze`, or esbuild.github.io/analyze): <name>.meta.json.
    metafile: true,
  });
  writeFileSync(join(OUT, `${name}.meta.json`), JSON.stringify(made.metafile));
  writeFileSync(join(OUT, `${name}-entry.cjs`), [...start, `require('./${name}.cjs')`, ''].join('\n'));
}

/**
 * An entry packed for Bare, `name`.bundle in `dir`: on a computer its native addons beside it (offloaded); for iOS,
 * named as frameworks the app links (bare-link makes them), the bundle carrying none.
 */
function pack(name, dir, ios = false) {
  say(`packing ${name} for Bare${ios ? ' on iOS' : ''}`);
  mkdirSync(dir, { recursive: true });
  for (;;) {
    try {
      execFileSync(execPath, [
        join(HERE, 'node_modules/bare-pack/bin.js'),
        '--imports', join(OUT, 'imports.json'),
        // Every file it packs under one base, the repository's (pnpm keeps what it installs at its root), so that each
        // is found inside the bundle.
        '--base', ROOT,
        ...(ios ? [...IOS_HOSTS.flatMap((h) => ['--host', h]), '--linked'] : ['--offload-addons']),
        ...deferred.flatMap((d) => ['--defer', d]),
        '--out', join(dir, `${name}.bundle`),
        join(OUT, `${name}-entry.cjs`),
      ], { cwd: OUT, stdio: ['ignore', 'pipe', 'pipe'] });
      return;
    } catch (e) {
      // A module a dependency tries and does without where it is not there (optional: canvas for PDFs, say): left out,
      // and said. Anything else stops the build.
      const missing = /Cannot find module '([^']+)'/.exec(String(e.stderr ?? ''))?.[1];
      if (!missing || deferred.includes(missing) || missing.startsWith('.') || missing.startsWith('/') || missing.startsWith('file:')) throw new Error(`bare-pack failed for ${name}: ${String(e.stderr ?? e.message).split('\n').find((l) => /Error|Bail/.test(l)) ?? e.message}`, { cause: e });
      say(`  ${missing} is not there: left out (an optional dependency's)`);
      deferred.push(missing);
    }
  }
}

/** The packages with native addons a packed bundle carries or names (its header's files), by name. */
function addonsOf(file) {
  const b = readFileSync(file);
  const nl = b.indexOf(10);
  const header = JSON.parse(b.subarray(nl + 1, b.indexOf(10, nl + 1)).toString());
  const names = [];
  for (const path of Object.keys(header.files)) {
    if (!path.endsWith('/package.json')) continue;
    const pkg = JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
    if (pkg.addon === true) names.push(pkg.name);
  }
  // And a package whose addon is asked for by its name (require.addon('@kuraa-writer/git-native')): its package.json is not
  // among the files.
  for (const resolved of Object.values(header.resolutions)) {
    for (const [specifier, to] of Object.entries(resolved)) {
      if (to && typeof to === 'object' && typeof to.addon === 'string' && !specifier.startsWith('.') && !specifier.startsWith('/')) names.push(specifier);
    }
  }
  return names;
}

// Node's globals, as bare-node-runtime/global sets them, but those the host does not use at its start (fetch, web
// crypto, MessageChannel and WebSocket: 135 ms of modules loaded from files, 13 ms from the bundle, 0358) loaded when
// first asked for (0370). With --eager-globals (for profile.ts to compare), bare-node-runtime/global itself.
const NODE_VERSION = /process\.versions\.node = '([^']+)'/.exec(readFileSync(join(HERE, 'node_modules/bare-node-runtime/global.js'), 'utf8'))?.[1];
if (!NODE_VERSION) throw new Error('bare-node-runtime/global sets the globals otherwise than build.mjs knows: look at it');
const GLOBALS = !argv.includes('--eager-globals')
  ? [
      "require('bare-abort-controller/global'); require('bare-encoding/global'); require('bare-events/global'); require('bare-performance/global'); require('bare-process/global'); require('bare-stream/global')",
      'const __lazy = (names, load) => { for (const n of names) Object.defineProperty(globalThis, n, { configurable: true, get() { const m = load(); for (const k of names) Object.defineProperty(globalThis, k, { value: m[k], writable: true, configurable: true }); return globalThis[n] }, set(v) { Object.defineProperty(globalThis, n, { value: v, writable: true, configurable: true }) } }) }',
      "__lazy(['fetch', 'Request', 'Response', 'Headers'], () => { const f = require('bare-fetch'); return { fetch: f, Request: f.Request, Response: f.Response, Headers: f.Headers } })",
      "__lazy(['crypto', 'Crypto', 'CryptoKey', 'SubtleCrypto'], () => { const c = require('bare-crypto/web'); return { crypto: c, Crypto: c.Crypto, CryptoKey: c.CryptoKey, SubtleCrypto: c.SubtleCrypto } })",
      "__lazy(['MessageChannel', 'MessagePort', 'BroadcastChannel'], () => require('bare-worker'))",
      "__lazy(['WebSocket'], () => ({ WebSocket: require('bare-ws').Socket }))",
      `process.versions.node = '${NODE_VERSION}'`,
    ]
  : ["require('bare-node-runtime/global')"];
// And how much a stream holds, as Node's say it (`_readableState.length`, `_writableState.length`), which Bare's
// (streamx) keep by another name: ws asks it of a socket as it closes, and one that had died without a word was read
// with nothing there, and the null written on, which threw (0934, 1085). For every copy of ws in the bundle, as crossws
// (the rooms') carries one of its own. None once the stream is over: nothing of it can be read then.
GLOBALS.push("{ const d = new (require('bare-stream').Duplex)(); for (const s of [d._readableState, d._writableState]) Object.defineProperty(Object.getPrototypeOf(s), 'length', { configurable: true, get() { return this.stream.destroying ? 0 : this.buffered } }) }");

// Each entry: Node's globals, the settings an app gives as NAME=value arguments, libgit2's thread beside it (where none
// is named), then the host.
const start = [
  "// Bare's entry (build.mjs): Node's globals, the settings an app gives as NAME=value arguments, then the host.",
  ...GLOBALS,
  'for (const a of Bare.argv) {',
  '  const m = /^([A-Z][A-Z0-9_]*)=([\\s\\S]*)$/.exec(a)',
  '  if (m) process.env[m[1]] = m[2]',
  '}',
  "if (!process.env.KURAA_GIT_WORKER && Bare.argv[1]) process.env.KURAA_GIT_WORKER = require('bare-path').join(require('bare-path').dirname(Bare.argv[1]), 'git-worker.bundle')",
  // espeak's runner (src/espeak-runner.ts, 0367), beside it.
  "if (!process.env.KURAA_ESPEAK_RUNNER && Bare.argv[1]) process.env.KURAA_ESPEAK_RUNNER = require('bare-path').join(require('bare-path').dirname(Bare.argv[1]), 'espeak.bundle')",
];
const REACH = argv.includes('--reach');
if (!REACH) await bundle('host', join(HERE, 'src/main.ts'), start);
if (!REACH) await bundle('phone', join(HERE, 'src/phone.ts'), start, [noOnnxRuntime]);
// The notes app's host (src/notes.ts, 0601): one workspace synced, serving nothing; and the floor under it, the sync
// stack alone (src/sync-floor-probe.ts), on a computer. The notes host runs libgit2 on the host's thread, not on a
// thread of libgit2's (0266), as a notes workspace's git calls take milliseconds and that thread is a second V8 of its
// own, about 25 MB of the notes host's memory (0601 §5); but its long calls (housekeeping, a pack made for another
// device) on a thread started for them and let go once idle (KURAA_GIT_THREAD=long), so that they never hold the host's
// thread, the one that answers the app and the other devices. The app may ask for all on a thread (1) or none (0).
const NOTES_ALONE = "if (process.env.KURAA_GIT_THREAD === undefined) process.env.KURAA_GIT_THREAD = 'long'";
await bundle('notes', join(HERE, 'src/notes.ts'), [...start.slice(0, -2), NOTES_ALONE, ...start.slice(-2)]);
if (REACH) exit(0);
if (!argv.includes('--ios')) await bundle('sync-floor-probe', join(HERE, 'src/sync-floor-probe.ts'), start);
// What starting programs does under Bare (src/programs-probe.ts, 0366), for bare.test.ts: on a computer.
if (!argv.includes('--ios')) await bundle('programs-probe', join(HERE, 'src/programs-probe.ts'), start);
// A space's pack log sealed by epoch, carried by a device with no key (../host/spike/sealed, 0073's spike), under Bare.
if (!argv.includes('--ios')) await bundle('sealed-carrier-probe', join(HERE, '../host/spike/sealed/carrier-probe.ts'), start);
// Large files read out of a pack (src/pack-entries-probe.ts, 0756 step 8) under Bare, whose zlib is bare-zlib.
if (!argv.includes('--ios')) await bundle('pack-entries-probe', join(HERE, 'src/pack-entries-probe.ts'), start);
// What a push by libgit2 says of each ref under Bare, with no callbacks (src/git-push-probe.ts, 1000 A9).
if (!argv.includes('--ios')) await bundle('git-push-probe', join(HERE, 'src/git-push-probe.ts'), start);
// espeak's process under Bare (src/espeak-runner.ts, 0367), and Kokoro saying a passage (src/kokoro-probe.ts), for
// bare.test.ts: ONNX Runtime's binding from onnxruntime-node's own folder for this computer, as the app's bundle loads it
// from where it was fetched (its bindingPlugin). On a computer: a phone starts no program, and speaks with its own.
if (!argv.includes('--ios')) {
  await bundle('espeak', join(HERE, 'src/espeak-runner.ts'), GLOBALS);
  await bundle('kokoro-probe', join(HERE, 'src/kokoro-probe.ts'), start, [bindingPlugin(JSON.stringify(binDir(`${platform}-${arch}`)))]);
}
// libgit2's thread (repositoryThreaded.ts, 0266): Node's globals, then the worker.
await bundle('git-worker', join(HERE, '../host/src/libgitWorker.ts'), [
  "// libgit2's thread under Bare (build.mjs): Node's globals, then the worker.",
  ...GLOBALS,
]);
// With --measure, what profile.ts runs under each runtime: bench.ts by itself, the parts timed alone (micro.ts) and its
// worker, and main.ts with its start profiled.
const measured = argv.includes('--measure') ? ['bench', 'micro', 'micro-worker', 'start', 'wire-probe'] : [];
if (measured.length) {
  await bundle('bench', join(HERE, 'src/bench-main.ts'), start);
  await bundle('micro', join(HERE, 'src/micro.ts'), start);
  await bundle('start', join(HERE, 'src/start-main.ts'), start);
  await bundle('micro-worker', join(HERE, 'src/micro-worker.ts'), GLOBALS);
  await bundle('wire-probe', join(HERE, 'src/wire-probe.ts'), GLOBALS);
}
if (!argv.includes('--ios')) for (const name of ['host', 'phone', 'notes', 'sync-floor-probe', 'git-worker', 'programs-probe', 'sealed-carrier-probe', 'pack-entries-probe', 'git-push-probe', 'espeak', 'kokoro-probe', ...measured]) pack(name, OUT);
else {
  // For the iOS app (apps/ios, 0275): the phone's host and libgit2's thread, and every native addon they load made a
  // framework by bare-link, as the app links them. bare-link follows no map of Node's names, so it is given an entry
  // that asks for each addon by name: those the packed bundles carry.
  // With --notes, the notes app's host alone (apps/notes-ios, 0601 §5.9), into ios-notes/: Kuraa's iOS app unchanged.
  const notesApp = argv.includes('--notes');
  const IOS = join(OUT, notesApp ? 'ios-notes' : 'ios');
  const names = notesApp ? ['notes'] : ['phone', 'git-worker'];
  for (const name of names) pack(name, IOS, true);
  const addons = [...new Set(names.flatMap((name) => addonsOf(join(IOS, `${name}.bundle`))))].sort();
  writeFileSync(join(OUT, 'addons-entry.cjs'), [...addons.map((a) => `require.addon(${JSON.stringify(a)})`), ''].join('\n'));
  say(`linking ${addons.length} addons for iOS`);
  execFileSync(execPath, [join(HERE, 'node_modules/bare-link/bin.js'), ...IOS_HOSTS.flatMap((h) => ['--host', h]), '--out', join(IOS, 'addons'), join(OUT, 'addons-entry.cjs')], { cwd: OUT, stdio: 'inherit' });
}
say(`done: ${OUT}`);
