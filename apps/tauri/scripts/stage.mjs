// Gathers what the Tauri app is built from (decision 0127):
//
//   build/bridge.js, build/updates-bridge.js   the pages' bridges (src/bridge.ts, src/updates-bridge.ts),
//                                              which the shell puts in its windows (include_str!)
//   build/phone-bridge.js                      the iOS app's (src/phone-bridge.ts, 0399), which mobile.rs puts
//                                              in its window; in no computer's app
//   build/pages/                               the app's own pages (pages/: the starting page, the
//                                              launcher, the closing page, the updates window's)
//   src-tauri/staged/host/                     the hub (src/host.ts, bundled as kuraa-desktop-main.mjs and
//                                              started by kuraa-desktop.mjs, which first gives it and components
//                                              the modules they share, shared/: dev/scripts/host-shared.mjs), the
//                                              web client it serves, and this platform's native addons
//                                              (native/): the app's resources, host/ (pandoc and Typst
//                                              are fetched when first needed: 0135); and in web/, LICENSES.txt:
//                                              Kuraa's licence and those of everything the app is built with
//                                              (0965: dev/scripts/third-party-licences.mjs)
//
// No git program (0288): libgit2 is the app's git, carried in native/ (0281), and staging refuses a platform it
// has none for; the computer's own git program is used beside it where there is one (0283, 0285).
//
//   node scripts/stage.mjs              this computer's platform
//   node scripts/stage.mjs mac-x64      another's (its native addons)
//   node scripts/stage.mjs --bridge     only the bridges and pages (enough for `cargo check`)
//
// Build the web client first (pnpm --filter @kuraa-writer/web build).
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { arch, argv, exit, platform, stdout } from 'node:process';
import { buildHostShared, bundleGitWorker, sharedExternal, writeHostEntry } from '../../../dev/scripts/host-shared.mjs';
import { carryGitNative } from '../../../core/git-native/build/carry.mjs';
import { BINDING, NATIVE, nativePackageDir } from '../../../dev/scripts/native-addons.mjs';
import { LICENCES_FILE, writeLicences } from '../../../dev/scripts/third-party-licences.mjs';
import { NODE_VERSION, TARGETS } from './fetch-node.mjs';
import { binDir, bindingPlugin, runtimeFiles } from '../../../components/voice-kokoro/build/onnxruntime.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const APP = resolve(import.meta.dirname, '..');
const BUILD = join(APP, 'build');
const STAGED = join(APP, 'src-tauri/staged');
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };
const NODE_OS = { mac: 'darwin', win: 'win32', linux: 'linux' };

const onlyBridge = argv.includes('--bridge');
const target = argv.slice(2).find((a) => !a.startsWith('--')) ?? `${OS[platform] ?? platform}-${arch}`;
const [os, cpu] = target.split('-');
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;

// The bridges, run in the pages before their own scripts: one file each, nothing loaded.
rmSync(BUILD, { recursive: true, force: true });
const page = { bundle: true, platform: 'browser', format: 'iife', target: ['safari15', 'chrome110', 'firefox115'], logLevel: 'warning', legalComments: 'none' };
await build({ ...page, entryPoints: [join(APP, 'src/bridge.ts')], outfile: join(BUILD, 'bridge.js') });
await build({ ...page, entryPoints: [join(APP, 'src/updates-bridge.ts')], outfile: join(BUILD, 'updates-bridge.js') });
await build({ ...page, entryPoints: [join(APP, 'src/phone-bridge.ts')], outfile: join(BUILD, 'phone-bridge.js') });
mkdirSync(join(BUILD, 'pages'), { recursive: true });
for (const p of ['starting.html', 'launcher.html', 'closing.html', 'updates.html']) cpSync(join(APP, 'pages', p), join(BUILD, 'pages', p));
if (onlyBridge) {
  stdout.write(`stage: the bridges and pages, in ${BUILD}\n`);
  exit(0);
}

const web = join(ROOT, 'apps/web/dist');
if (!existsSync(join(web, 'index.html'))) throw new Error('Build the web client first: pnpm --filter @kuraa-writer/web build');

rmSync(STAGED, { recursive: true, force: true });
const host = join(STAGED, 'host');

// Native addons load from native/<platform>-<arch>/ beside the bundle, as in the server: the code's own, wherever it
// runs from (code downloaded on its own brings them: 0280).
const nativeAddons = {
  name: 'native-addons',
  setup(b) {
    b.onLoad({ filter: BINDING }, (args) => {
      const pkg = BINDING.exec(args.path)[1];
      return { loader: 'js', contents: `const path = require('node:path'); module.exports = require(path.join(__dirname, 'native', process.platform + '-' + process.arch, ${JSON.stringify(`${pkg}.node`)}));` };
    });
  },
};
// ONNX Runtime, which runs Kokoro's voices: fetched with Kokoro's model where the release of Kuraa's own has this
// platform's (0271), so not in the app; else carried as before (0254), in native/ with the app's other addons and signed
// with it (the hardened runtime lets Node load no library of another team's), where onnxruntime-node has a build (not
// for an Intel Mac: Kokoro says it cannot run there).
const native = `${NODE_OS[os]}-${cpu}`;
const ortPinned = Object.keys(JSON.parse(readFileSync(join(ROOT, 'components/voice-kokoro/src/sources.json'), 'utf8')).onnxruntime.platforms[native] ?? {}).length > 0;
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
  // Apple's push service's library (the wake relay's, a server's component: 1001 §6), loaded only as a server makes its
  // part, which no desktop host does: left out, never asked for here.
  external: ['apns2'],
  // What it shares with components' host halves: beside it, given by name (0196), each by its exact name.
  plugins: [
    nativeAddons,
    bindingPlugin(ortCarried ? "require('node:path').join(__dirname, 'native', process.platform + '-' + process.arch)" : null),
    sharedExternal,
  ],
  // Whether Kokoro fetches ONNX Runtime with its model (@kuraa-writer/voice-kokoro's download.ts).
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
// code's, 0280, and signed with the app on a Mac), and its thread's module beside the bundle (0266). The app's only
// git since it brings no git program (0288): no app is staged without it (carryGitNative refuses, saying why).
await carryGitNative(host, [native], (m) => stdout.write(`stage: ${m}\n`));
await bundleGitWorker(host);
writeHostEntry(host, 'kuraa-desktop.mjs', 'kuraa-desktop-main.mjs');
for (const pkg of NATIVE) {
  const addon = join(nativePackageDir(pkg), 'prebuilds', native, `${pkg}.node`);
  if (!existsSync(addon)) throw new Error(`${pkg} has no build for ${native}`);
  mkdirSync(join(host, 'native', native), { recursive: true });
  cpSync(addon, join(host, 'native', native, `${pkg}.node`));
}
if (ortCarried) {
  for (const f of runtimeFiles(native)) cpSync(join(binDir(native), f), join(host, 'native', native, f), { dereference: true });
} else if (!ortPinned) stdout.write(`stage: no ONNX Runtime for ${native}: Kokoro's voices will say they cannot run there\n`);
cpSync(web, join(host, 'web'), { recursive: true });
// Kuraa's licence and those of everything the app is built with (0965), in the page's folder, where the host serves
// it with the page: the packages from npm, the crates the app's program links for this platform, and what the app
// carries as others built it. The code's, as the page is (0280): the same list while the shell is the same.
const nodeLicence = join(APP, 'src-tauri/binaries/NODE-LICENSE');
if (!TARGETS[target]) throw new Error(`No Rust target is known for ${target}, to list its crates' licences by: ${Object.keys(TARGETS).join(', ')}`);
writeLicences(join(host, 'web', LICENCES_FILE), {
  for: 'desktop',
  platform: target,
  triple: TARGETS[target][1],
  carried: [
    // Node's own, with those of what it is built with (fetch-node.mjs keeps it beside the program).
    ...(existsSync(nodeLicence) ? [{ name: `Node.js ${NODE_VERSION}`, licence: 'MIT', url: 'https://nodejs.org', about: 'The program the app runs its hub in, as nodejs.org built it; its licence names what it is built with (V8, OpenSSL, ICU…), each with its own.', files: [nodeLicence] }] : []),
    { name: 'libgit2, through es-git', licence: 'GPL-2.0 with its linking exception, and others', url: 'https://libgit2.org', about: 'The app’s git: es-git (toss/es-git, MIT) with Kuraa’s additions, with libgit2, OpenSSL, libssh2, zlib and the Rust crates built into it (0281).', where: `native/${native}/es-git.LICENSES.txt, beside the hub's code` },
    ...(ortCarried ? [{ name: 'ONNX Runtime', licence: 'MIT', url: 'https://onnxruntime.ai', about: 'Runs Kokoro’s voices; Microsoft’s, as onnxruntime-node (among the packages from npm, below) carries it.' }] : []),
  ],
}, (m) => stdout.write(`stage: ${m}\n`));
// Files the components bundled into it read at run time, beside the bundle: the reMarkable's font for the comments it
// draws into PDFs (0181; its own since 0242, the host's before).
cpSync(join(ROOT, 'components/device-remarkable/assets'), join(host, 'assets'), { recursive: true });
// And rmapi-js's core (0277), which the component loads from there too: the package's own loader looks for it by a path
// relative to itself, which the bundle does not keep.
mkdirSync(join(host, 'assets', 'rmapi'), { recursive: true });
cpSync(createRequire(join(ROOT, 'components/device-remarkable/package.json')).resolve('rmapi-js/wasm'), join(host, 'assets', 'rmapi', 'rmapi_wasm_bg.wasm'));
// Not pandoc or Typst (and its fonts): the app fetches them when they are first needed (0135).
stdout.write(`stage: ${STAGED} (kuraa ${version}, native ${native}, ${target})\n`);
