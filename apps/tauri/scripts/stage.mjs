// Gathers what the Tauri app is built from (decision 0127):
//
//   build/bridge.js, build/updates-bridge.js   the pages' bridges (src/bridge.ts, src/updates-bridge.ts),
//                                              which the shell puts in its windows (include_str!)
//   build/pages/                               the app's own pages (pages/: the starting page, the
//                                              launcher, the closing page, the updates window's)
//   src-tauri/staged/host/                     the hub (src/host.ts, bundled as kuraa-desktop-main.mjs and
//                                              started by kuraa-desktop.mjs, which first gives it and components
//                                              the modules they share, shared/: scripts/host-shared.mjs), the
//                                              web client it serves, and this platform's native addons
//                                              (native/): the app's resources, host/ (pandoc and Typst
//                                              are fetched when first needed: 0135)
//   src-tauri/staged/git/                      the git it ships (scripts/fetch-git.mjs)
//
//   node scripts/stage.mjs              this computer's platform
//   node scripts/stage.mjs mac-x64      another's (its git and native addons)
//   node scripts/stage.mjs --bridge     only the bridges and pages (enough for `cargo check`)
//
// Build the web client first (pnpm --filter @kuraa/web build), and fetch git
// (node scripts/fetch-git.mjs <target>).
import { build } from 'esbuild';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { arch, argv, exit, platform, stdout } from 'node:process';
import { buildHostShared, bundleGitWorker, sharedExternal, writeHostEntry } from '../../../scripts/host-shared.mjs';
import { carryGitNative } from '../../../packages/git-native/build/carry.mjs';
import { binDir, bindingPlugin, runtimeFiles } from '../../../packages/voice-kokoro/build/onnxruntime.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const APP = resolve(import.meta.dirname, '..');
const BUILD = join(APP, 'build');
const STAGED = join(APP, 'src-tauri/staged');
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };
const NODE_OS = { mac: 'darwin', win: 'win32', linux: 'linux' };
const NATIVE = ['sodium-native', 'udx-native'];

const onlyBridge = argv.includes('--bridge');
const target = argv.slice(2).find((a) => !a.startsWith('--')) ?? `${OS[platform] ?? platform}-${arch}`;
const [os, cpu] = target.split('-');
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;

// The bridges, run in the pages before their own scripts: one file each, nothing loaded.
rmSync(BUILD, { recursive: true, force: true });
const page = { bundle: true, platform: 'browser', format: 'iife', target: ['safari15', 'chrome110', 'firefox115'], logLevel: 'warning', legalComments: 'none' };
await build({ ...page, entryPoints: [join(APP, 'src/bridge.ts')], outfile: join(BUILD, 'bridge.js') });
await build({ ...page, entryPoints: [join(APP, 'src/updates-bridge.ts')], outfile: join(BUILD, 'updates-bridge.js') });
mkdirSync(join(BUILD, 'pages'), { recursive: true });
for (const p of ['starting.html', 'launcher.html', 'closing.html', 'updates.html']) cpSync(join(APP, 'pages', p), join(BUILD, 'pages', p));
if (onlyBridge) {
  stdout.write(`stage: the bridges and pages, in ${BUILD}\n`);
  exit(0);
}

const web = join(ROOT, 'apps/web/dist');
if (!existsSync(join(web, 'index.html'))) throw new Error('Build the web client first: pnpm --filter @kuraa/web build');
const git = join(APP, 'vendor/git', target);
if (!existsSync(join(git, 'bin')) && !existsSync(join(git, 'cmd'))) throw new Error(`No git for ${target} at ${git}: run node apps/tauri/scripts/fetch-git.mjs ${target}`);

rmSync(STAGED, { recursive: true, force: true });
const host = join(STAGED, 'host');

/** Where a native package is, as Hyperswarm finds it (through hyperdht). */
function packageDir(pkg) {
  const from = createRequire(join(ROOT, 'packages/host/package.json'));
  return dirname(createRequire(from.resolve('hyperdht')).resolve(`${pkg}/package.json`));
}
// Native addons load from native/<platform>-<arch>/ beside the bundle, as in the server: the code's own, wherever it
// runs from (code downloaded on its own brings them: 0280).
const nativeAddons = {
  name: 'native-addons',
  setup(b) {
    b.onLoad({ filter: new RegExp(`[\\\\/](${NATIVE.join('|')})[\\\\/]binding\\.js$`) }, (args) => {
      const pkg = NATIVE.find((n) => args.path.includes(n));
      return { loader: 'js', contents: `const path = require('node:path'); module.exports = require(path.join(__dirname, 'native', process.platform + '-' + process.arch, ${JSON.stringify(`${pkg}.node`)}));` };
    });
  },
};
// ONNX Runtime, which runs Kokoro's voices: fetched with Kokoro's model where the release of Kuraa's own has this
// platform's (0271), so not in the app; else carried as before (0254), in native/ with the app's other addons and signed
// with it (the hardened runtime lets Node load no library of another team's), where onnxruntime-node has a build (not
// for an Intel Mac: Kokoro says it cannot run there).
const native = `${NODE_OS[os]}-${cpu}`;
const ortPinned = Object.keys(JSON.parse(readFileSync(join(ROOT, 'packages/voice-kokoro/src/sources.json'), 'utf8')).onnxruntime.platforms[native] ?? {}).length > 0;
const ortCarried = !ortPinned && existsSync(join(binDir(native), 'onnxruntime_binding.node'));
await build({
  entryPoints: [join(APP, 'src/host.ts')],
  outfile: join(host, 'kuraa-desktop-main.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  logLevel: 'warning',
  // Smaller (0280: 3.4 MB to 2.9 MB compressed, in every code update), its names kept: a stack trace in a log still
  // says which functions it went through.
  minifyWhitespace: true,
  minifySyntax: true,
  // What it shares with components' host halves: beside it, given by name (0196), each by its exact name.
  plugins: [
    nativeAddons,
    bindingPlugin(ortCarried ? "require('node:path').join(__dirname, 'native', process.platform + '-' + process.arch)" : null),
    sharedExternal,
  ],
  // Whether Kokoro fetches ONNX Runtime with its model (@kuraa/voice-kokoro's download.ts).
  ...(ortPinned ? { define: { 'process.env.KURAA_ONNXRUNTIME_FETCHED': '"1"' } } : {}),
  // CommonJS dependencies, in an ES module: require, __dirname and __filename as they expect.
  banner: {
    js: [
      "import { createRequire as __kuraaRequire } from 'node:module';",
      "import { fileURLToPath as __kuraaPath } from 'node:url';",
      "import { dirname as __kuraaDir } from 'node:path';",
      'const require = __kuraaRequire(import.meta.url);',
      'const __filename = __kuraaPath(import.meta.url);',
      'const __dirname = __kuraaDir(__filename);',
    ].join('\n'),
  },
});
await buildHostShared(host);
// libgit2 (0248): this platform's build from the release sources.json pins, in native/ with the other addons (so the
// code's, 0280, and signed with the app on a Mac), and its thread's module beside the bundle (0266): the host's git
// wherever it carries it (0283), the git program beside it.
const gitNative = await carryGitNative(host, [native], (m) => stdout.write(`stage: ${m}\n`));
if (gitNative.length) await bundleGitWorker(host);
writeHostEntry(host, 'kuraa-desktop.mjs', 'kuraa-desktop-main.mjs');
for (const pkg of NATIVE) {
  const addon = join(packageDir(pkg), 'prebuilds', native, `${pkg}.node`);
  if (!existsSync(addon)) throw new Error(`${pkg} has no build for ${native}`);
  mkdirSync(join(host, 'native', native), { recursive: true });
  cpSync(addon, join(host, 'native', native, `${pkg}.node`));
}
if (ortCarried) {
  for (const f of runtimeFiles(native)) cpSync(join(binDir(native), f), join(host, 'native', native, f), { dereference: true });
} else if (!ortPinned) stdout.write(`stage: no ONNX Runtime for ${native}: Kokoro's voices will say they cannot run there\n`);
cpSync(web, join(host, 'web'), { recursive: true });
// Files the components bundled into it read at run time, beside the bundle: the reMarkable's font for the comments it
// draws into PDFs (0181; its own since 0242, the host's before).
cpSync(join(ROOT, 'packages/device-remarkable/assets'), join(host, 'assets'), { recursive: true });
// And rmapi-js's core (0277), which the component loads from there too: the package's own loader looks for it by a path
// relative to itself, which the bundle does not keep.
mkdirSync(join(host, 'assets', 'rmapi'), { recursive: true });
cpSync(createRequire(join(ROOT, 'packages/device-remarkable/package.json')).resolve('rmapi-js/wasm'), join(host, 'assets', 'rmapi', 'rmapi_wasm_bg.wasm'));
// Not pandoc or Typst (and its fonts): the app fetches them when they are first needed (0135).
// Git's symbolic links (libexec/git-core: 145 of its commands by name, each a link to git, and git-remote-https
// and the like to git-remote-http) become two-line scripts that run what they pointed at: Tauri's bundler copies a
// link as the file it points at (148 copies of a 3.5 MB program: 520 MB), on every platform, in every package. Git
// runs its own commands as `git <command>`; a name like git-fetch is for whoever runs it by that name.
cpSync(git, join(STAGED, 'git'), { recursive: true, verbatimSymlinks: true, filter: (p) => !p.endsWith('.kuraa-git') });
let scripts = 0;
(function unlink(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory()) unlink(p);
    else if (st.isSymbolicLink()) {
      const to = basename(readlinkSync(p));
      const command = to === 'git' && name.startsWith('git-') ? `"$(dirname "$0")/git" ${name.slice(4)} "$@"` : `"$(dirname "$0")/${to}" "$@"`;
      rmSync(p);
      writeFileSync(p, `#!/bin/sh\nexec ${command}\n`, { mode: 0o755 });
      scripts++;
    }
  }
})(join(STAGED, 'git'));
stdout.write(`stage: ${STAGED} (kuraa ${version}, native ${native}, git ${target}, ${scripts} of its links made scripts)\n`);
