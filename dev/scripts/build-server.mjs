// Builds the server as released (decision 0052): kuraa (apps/kuraa/src/
// release.ts: one program, a host or, with `server`, a server, 0099) bundled into
// one file, with the web client beside it, pandoc.wasm and Typst's (0107, 0113), and
// Hyperswarm's native parts (and libgit2's, where its release is pinned:
// core/git-native/build/carry.mjs), in one folder that needs only Node 24
// and git; then that folder as an archive for each platform it is released for (Linux alone since 1108), with
// only that platform's native parts (0492) and, in web/, LICENSES.txt: Kuraa's
// licence and those of everything that archive is built with (0965:
// third-party-licences.mjs); and, with the release key, their
// signatures. (Their checksums are the ones GitHub lists for them.)
//
//   node dev/scripts/build-server.mjs       → dist/server/kuraa-server-<version>-<platform>-<arch>.tar.gz
//                                         for each platform it is released for: linux, x64 and arm64
//   node dev/scripts/build-server.mjs darwin-arm64 …
//                                         for those named, as Node names them, for a computer of your own (the
//                                         archive says mac or windows: 0852; inside, its native parts under Node's name)
//                                         (and .sig for each, with SERVER_SIGNING_KEY)
//
// The version is the app's (apps/tauri/package.json). KURAA_UPDATES
// (github:<owner>/<repo>) is where the server looks for newer releases;
// SERVER_SIGNING_KEY (an Ed25519 private key, PEM: dev/scripts/server-signing-key.mjs
// makes one) signs the archive, and its public half is built in, so the server
// takes only updates signed with it. Build the web client first (pnpm web:build).
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, sep } from 'node:path';
import process from 'node:process';
import { fetchFonts, fetchPandoc, FONTS_TAG, PANDOC, typstCompiler } from './fetch-render-tools.mjs';
import { buildHostShared, bundleGitWorker, sharedExternal, writeHostEntry } from './host-shared.mjs';
import { carryGitNative } from '../../core/git-native/build/carry.mjs';
import { BINDING, NATIVE, nativePackageDir } from './native-addons.mjs';
import { LICENCES_FILE, writeLicences } from './third-party-licences.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
/** The Rust target the signer is built for on each (release.yml's signer job: Linux's static, on musl), to list its crates' licences by. */
const SIGNER_TARGETS = { 'darwin-arm64': 'aarch64-apple-darwin', 'darwin-x64': 'x86_64-apple-darwin', 'win32-x64': 'x86_64-pc-windows-msvc', 'win32-arm64': 'aarch64-pc-windows-msvc', 'linux-x64': 'x86_64-unknown-linux-musl', 'linux-arm64': 'aarch64-unknown-linux-musl' };

/** The platforms built for: Linux's, a release's (1108: no server for a Mac or Windows was ever downloaded), or those named. */
const PLATFORMS = process.argv.length > 2 ? process.argv.slice(2) : ['linux-x64', 'linux-arm64'];
for (const p of PLATFORMS) if (!Object.hasOwn(SIGNER_TARGETS, p)) throw new Error(`No server is built for ${p}: one of ${Object.keys(SIGNER_TARGETS).join(', ')}`);

const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
const where = (process.env.KURAA_UPDATES || '').trim();
const gh = /^github:([\w.-]+\/[\w.-]+)$/.exec(where);
if (where && !gh) throw new Error(`KURAA_UPDATES should be github:<owner>/<repo> for the server, not "${where}"`);
const key = process.env.SERVER_SIGNING_KEY ? createPrivateKey(process.env.SERVER_SIGNING_KEY) : null;
if (key && key.asymmetricKeyType !== 'ed25519') throw new Error('SERVER_SIGNING_KEY should be an Ed25519 private key');
// Or only its public key (SERVER_PUBLIC_KEY, PEM), the archive to be signed apart (0112: the release workflow signs it in
// a job of its own, where no dependency's code runs beside the key).
const given = process.env.SERVER_PUBLIC_KEY ? createPublicKey(process.env.SERVER_PUBLIC_KEY) : null;
if (given && given.asymmetricKeyType !== 'ed25519') throw new Error('SERVER_PUBLIC_KEY should be an Ed25519 public key');
// A release servers update to (KURAA_UPDATES) is signed, or not made: unsigned, a server would take any archive matching GitHub's checksum (0099).
if (gh && !key && !given) throw new Error('KURAA_UPDATES names where servers update from, so SERVER_SIGNING_KEY must sign the release (or SERVER_PUBLIC_KEY name the key that will)');
const publicKey = key ? createPublicKey(key).export({ type: 'spki', format: 'pem' }).toString() : given ? given.export({ type: 'spki', format: 'pem' }).toString() : null;

const web = join(ROOT, 'apps/web/dist');
if (!existsSync(join(web, 'index.html'))) throw new Error('Build the web client first: pnpm web:build');

const out = join(ROOT, 'dist/server');
const name = `kuraa-server-${version}`;
const dir = join(out, name);
rmSync(out, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

// Native addons load from native/<platform>-<arch>/ beside the bundle, as in the desktop app.
const nativeAddons = {
  name: 'native-addons',
  setup(b) {
    b.onLoad({ filter: BINDING }, (args) => {
      const pkg = BINDING.exec(args.path)[1];
      return { loader: 'js', contents: `module.exports = require(require('node:path').join(__dirname, 'native', process.platform + '-' + process.arch, ${JSON.stringify(`${pkg}.node`)}));` };
    });
    // Not ONNX Runtime, which runs Kokoro's voices (0254): a server reads aloud for nobody it serves, and its library
    // for every platform is some 250 MB. Kokoro says it cannot run here.
    b.onLoad({ filter: /[\\/]onnxruntime-node[\\/]dist[\\/]binding\.js$/ }, () => ({ loader: 'js', contents: "throw new Error('this build of Kuraa has no ONNX Runtime');" }));
  },
};

await build({
  entryPoints: [join(ROOT, 'apps/kuraa/src/release.ts')],
  // Started by kuraa-host.mjs, which first gives it and components the modules they share (0196: host-shared.mjs).
  outfile: join(dir, 'kuraa-host-main.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  // No source map (0492: it was 36 MB, and Node never read it): names kept, as the desktop app's host has them (0280),
  // so a stack trace in a log still says which functions it went through. Anyone who wants one builds the server.
  minifyWhitespace: true,
  minifySyntax: true,
  logLevel: 'warning',
  // The modules it shares with components (0196), each by its exact name: left out, given by kuraa-host.mjs.
  plugins: [nativeAddons, sharedExternal],
  define: { __KURAA_SERVER__: JSON.stringify({ version, repo: gh ? gh[1] : null, publicKey }) },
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
await buildHostShared(dir);
// libgit2 (0248), each platform's from the release sources.json pins, in native/ with the other addons, and its
// thread's module beside the bundle (0266): the host's only git (0346), the git program beside it where a server has
// one. No server is built without it (carryGitNative refuses, saying why: 0408).
await carryGitNative(dir, PLATFORMS, (m) => process.stdout.write(`server: ${m}\n`));
await bundleGitWorker(dir);
writeHostEntry(dir, 'kuraa-host.mjs', 'kuraa-host-main.mjs');
for (const pkg of NATIVE) {
  for (const p of PLATFORMS) {
    const addon = join(nativePackageDir(pkg), 'prebuilds', p, `${pkg}.node`);
    if (!existsSync(addon)) throw new Error(`${pkg} has no build for ${p}`);
    mkdirSync(join(dir, 'native', p), { recursive: true });
    cpSync(addon, join(dir, 'native', p, `${pkg}.node`));
  }
}
// The signer (0743, step 3), each platform's program beside its native parts, which the host starts as it starts and
// asks for every signature (core/host/src/signerProgram.ts): built by the release (release.yml's signer job) into
// KURAA_SIGNER_BUILDS/<platform>/. Every platform's is carried where that is given; none without it (a build here: the
// host then signs itself, as before 0743).
const signers = process.env.KURAA_SIGNER_BUILDS;
if (signers) {
  for (const p of PLATFORMS) {
    const program = p.startsWith('win32') ? 'kuraa-signer.exe' : 'kuraa-signer';
    const built = join(signers, p, program);
    if (!existsSync(built)) throw new Error(`No signer was built for ${p} (${built})`);
    mkdirSync(join(dir, 'native', p), { recursive: true });
    cpSync(built, join(dir, 'native', p, program));
    // An artifact's files lose their modes on the way: the program is a program again.
    chmodSync(join(dir, 'native', p, program), 0o755);
  }
} else process.stdout.write('server: no signer carried (KURAA_SIGNER_BUILDS not given): its host signs itself\n');
cpSync(web, join(dir, 'web'), { recursive: true });
// Files the components bundled into it read at run time, beside the bundle: the reMarkable's font for the comments it
// draws into PDFs (0181; its own since 0242, the host's before).
cpSync(join(ROOT, 'components/device-remarkable/assets'), join(dir, 'assets'), { recursive: true });
// And rmapi-js's core (0277), which the component loads from there too: the package's own loader looks for it by a path
// relative to itself, which the bundle does not keep.
mkdirSync(join(dir, 'assets', 'rmapi'), { recursive: true });
cpSync(createRequire(join(ROOT, 'components/device-remarkable/package.json')).resolve('rmapi-js/wasm'), join(dir, 'assets', 'rmapi', 'rmapi_wasm_bg.wasm'));
// pandoc.wasm, with its licence, and Typst's (typst.ts) with its fonts, where @kuraa-writer/render-pandoc looks
// beside the bundle (render/): Markdown rendered without Podman (0107, 0113), the same on every platform.
const fetched = (p) => !p.endsWith('.kuraa-fetched');
cpSync(await fetchPandoc(), join(dir, 'render', 'pandoc'), { recursive: true, filter: fetched });
cpSync(await fetchFonts(), join(dir, 'render', 'typst-fonts'), { recursive: true, filter: fetched });
cpSync(typstCompiler(), join(dir, 'render', 'typst'), { recursive: true, filter: (p) => !/\.d\.ts$|wasm-pack-shim/.test(p) });
writeFileSync(join(dir, 'VERSION'), `${version}\n`);
// How its devices speak to each other (link.ts, PROTOCOL), and the oldest they still sync with (MIN_PROTOCOL): a server
// waits to take a release that would no longer sync with its devices until a device of its workspaces runs it
// (selfupdate.ts, 0112); one that changes the protocol but still speaks the server's, it takes at once (0264).
const link = readFileSync(join(ROOT, 'core/host/src/peers/link.ts'), 'utf8');
for (const name of ['PROTOCOL', 'MIN_PROTOCOL']) {
  const n = new RegExp(`export const ${name} = (\\d+);`).exec(link)?.[1];
  if (!n) throw new Error(`No ${name} in core/host/src/peers/link.ts`);
  writeFileSync(join(dir, name), `${n}\n`);
}
// The Node it needs: a server does not switch to a release its Node cannot run (selfupdate.ts).
writeFileSync(join(dir, 'package.json'), `${JSON.stringify({ name: 'kuraa-server', version, type: 'module', private: true, engines: { node: '>=24' } }, null, 2)}\n`);

// One archive for each platform, its native parts alone (0492: each platform's libgit2 is 3 to 9 MB), the folder in it
// named as before. (The one with every platform's, which servers before 0492 looked for, is no longer made: 0754.)
const archives = [];
const pack = (file, from) => {
  const archive = join(out, file);
  execFileSync('tar', ['-czf', archive, '-C', from, name]);
  if (key) writeFileSync(`${archive}.sig`, `${sign(null, readFileSync(archive), key).toString('base64')}\n`);
  archives.push(archive);
};
const one = join(out, '.one');
/** What the archives' lists of licences hold, said once, and each licence in them not known to go with the AGPL. */
const licences = { said: undefined, notKnown: new Set() };
for (const p of PLATFORMS) {
  rmSync(one, { recursive: true, force: true });
  mkdirSync(one);
  cpSync(dir, join(one, name), { recursive: true, filter: (f) => !f.startsWith(join(dir, 'native') + sep) || f.startsWith(join(dir, 'native', p)) });
  // Kuraa's licence and those of everything this archive is built with (0965), in the page's folder, where the server
  // serves it with the page: the packages from npm, the crates the signer links for this platform (where one is
  // carried), and what the archive carries as others built it.
  const made = writeLicences(join(one, name, 'web', LICENCES_FILE), {
    for: 'server',
    platform: p.replace(/^darwin-/, 'mac-').replace(/^win32-/, 'windows-'),
    triple: signers ? SIGNER_TARGETS[p] : undefined,
    carried: [
      { name: 'libgit2, through es-git', licence: 'GPL-2.0 with its linking exception, and others', url: 'https://libgit2.org', about: 'The server’s git: es-git (toss/es-git, MIT) with Kuraa’s additions, with libgit2, OpenSSL, libssh2, zlib and the Rust crates built into it (0281).', where: `native/${p}/es-git.LICENSES.txt` },
      { name: `pandoc ${PANDOC.version}`, licence: 'GPL-2.0-or-later', url: 'https://pandoc.org', about: `Renders documents: its WebAssembly build, as its makers built it. Its source: https://github.com/jgm/pandoc, at the tag ${PANDOC.version}.`, where: 'render/pandoc/COPYING.md and COPYRIGHT' },
      { name: `The fonts Typst comes with (typst-assets ${FONTS_TAG})`, url: 'https://github.com/typst/typst-assets', about: 'DejaVu Sans Mono, Libertinus Serif and New Computer Modern, in render/typst-fonts/: each under its own licence (Bitstream Vera’s, the SIL Open Font License, the GUST Font License), which its files carry.' },
    ],
  });
  licences.said ??= `web/${LICENCES_FILE} in each archive: Kuraa's licence and those of ${made.npm} packages from npm${signers ? ` and the Rust crates its signer links (${made.crates} for ${p})` : ''}`;
  for (const line of made.notKnown) licences.notKnown.add(line);
  pack(`${name}-${p.replace(/^darwin-/, 'mac-').replace(/^win32-/, 'windows-')}.tar.gz`, one);
}
rmSync(one, { recursive: true, force: true });
process.stdout.write(`server: ${licences.said}\n`);
for (const line of licences.notKnown) process.stdout.write(`server: a licence not known to go with the AGPL: ${line}\n`);
for (const a of archives) process.stdout.write(`server: ${a}${key ? ' (signed)' : ''}\n`);
process.stdout.write(`server: ${key ? 'signed' : given ? 'not signed yet: to be signed with the key SERVER_PUBLIC_KEY names' : 'not signed: no SERVER_SIGNING_KEY'}${gh ? `, updating from ${gh[1]}` : ', not updating itself (no KURAA_UPDATES)'}\n`);
