// Builds the libgit2 the host may ask in place of the git program (0221, step 3): es-git (toss/es-git, MIT, a
// Node-API binding of libgit2 through git2-rs), at the commit sources.json pins, with Kuraa's additions in
// es-git.patch (the object database, packs built and taken in, ref transactions, a commit's parents, ancestry;
// written as es-git's own, not offered upstream yet).
//
//   node core/git-native/build/build-es-git.mjs [--target <rust triple>]
//     → core/git-native/native/es-git.<platform>-<arch>[-abi].node, and src/es-git.d.ts as it generates it
//     and native/es-git.<platform>-<arch>.LICENSES.txt: the licences of es-git and of everything built into it
//     (libgit2, OpenSSL, libssh2, zlib, the Rust crates), from what cargo says the build used
//   … --target aarch64-apple-ios (and aarch64-apple-ios-sim), then --xcframework
//     → native/ios/<target>/es-git.framework, then native/es-git.xcframework (needs Xcode);
//     and native/es-git.ios-arm64[-simulator].LICENSES.txt, as for a computer's, which the iPhone app carries (0965)
//
// Needs Rust (rustup: es-git's rust-toolchain.toml picks the version), corepack (Yarn 4, es-git's), and a C
// compiler: libgit2 and OpenSSL are built from source, about a minute. The work folder (KURAA_ES_GIT_WORK, else
// build/work) is kept, and a build again is quicker.
//
// The patch is made again from a working clone of es-git whose branch has Kuraa's additions on the pinned commit:
//   node core/git-native/build/build-es-git.mjs --make-patch <clone>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { download } from '../../../dev/scripts/download.mjs';
import { licences } from './licences.mjs';
import { argv, arch, env, exit, platform, stdout } from 'node:process';

const HERE = import.meta.dirname;
const PKG = resolve(HERE, '..');
const { esGit } = JSON.parse(readFileSync(join(HERE, 'sources.json'), 'utf8'));
const WORK = resolve(env.KURAA_ES_GIT_WORK ?? join(HERE, 'work'));
const SRC = join(WORK, 'es-git');
const PATCH = join(HERE, 'es-git.patch');
/** Kuraa's changes to libgit2 itself, made in libgit2-sys's copy of it (libgit2Changes). */
const LIBGIT2_PATCH = join(HERE, 'libgit2.patch');
const NATIVE = join(PKG, 'native');
/** The oldest iOS the framework runs on (Info.plist's MinimumOSVersion, and what it is built for). */
const IOS_MIN = '15.0';

const say = (m) => stdout.write(`build-es-git: ${m}\n`);

/**
 * A CMake toolchain file for MSVC's static C runtime. The cmake crate says /MT itself, in CMAKE_C_FLAGS_RELEASE and
 * the like, only where it names the generator (not here: visualStudioGenerator); zlib-ng asks for CMake 3.5.1, so
 * those flags, not CMAKE_MSVC_RUNTIME_LIBRARY (CMP0091), choose it. Set in the cache first, CMake's defaults (/MD)
 * do not replace them; the variable too, for a project that reads it.
 */
function staticRuntimeToolchain() {
  const file = join(WORK, 'msvc-static-runtime.cmake');
  mkdirSync(WORK, { recursive: true });
  const configs = { RELEASE: '/MT /O2 /Ob2 /DNDEBUG', RELWITHDEBINFO: '/MT /Zi /O2 /Ob1 /DNDEBUG', MINSIZEREL: '/MT /O1 /Ob1 /DNDEBUG', DEBUG: '/MTd /Zi /Ob0 /Od /RTC1' };
  const lines = ['set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")'];
  for (const lang of ['C', 'CXX']) for (const [config, flags] of Object.entries(configs)) lines.push(`set(CMAKE_${lang}_FLAGS_${config} "${flags}" CACHE STRING "")`);
  writeFileSync(file, `${lines.join('\n')}\n`);
  say(`cmake's C runtime: static (${file})`);
  return { CMAKE_TOOLCHAIN_FILE: file.replace(/\\/g, '/') };
}

/**
 * CMake's name for the newest Visual Studio here (`Visual Studio 18 2026`): its version from vswhere, its name as
 * `cmake --help` lists it. None where either says none (said why), and the cmake crate tries its own.
 */
function visualStudioGenerator() {
  const none = (why) => (say(`cmake's generator left to the cmake crate: ${why}`), {});
  const vswhere = join(env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  if (!existsSync(vswhere)) return none(`no ${vswhere}`);
  let version, generators;
  try {
    version = execFileSync(vswhere, ['-latest', '-products', '*', '-property', 'installationVersion'], { encoding: 'utf8' }).trim();
    generators = execFileSync('cmake', ['--help'], { encoding: 'utf8' });
  } catch (e) {
    return none(e.message);
  }
  const major = version.split('.')[0];
  const name = [...generators.matchAll(/Visual Studio (\d+) (\d{4})/g)].find((m) => m[1] === major)?.[0];
  if (!name) return none(`cmake --help names no generator for Visual Studio ${version || '(none found)'}`);
  say(`cmake's generator: ${name}`);
  return { CMAKE_GENERATOR: name };
}
/**
 * libgit2-sys (the crate that builds libgit2), taken from crates.io as es-git's Cargo.lock pins it, its checksum
 * checked, and unpacked in the work folder: the libgit2 the build is made of, to look at and change before it is built.
 * Its folder.
 */
async function libgit2Crate() {
  const sha256 = (b) => createHash('sha256').update(b).digest('hex');
  const lock = readFileSync(join(SRC, 'Cargo.lock'), 'utf8');
  const pinned = /name = "libgit2-sys"\r?\nversion = "([^"]+)"\r?\nsource = "registry\+[^"]+"\r?\nchecksum = "([0-9a-f]{64})"/.exec(lock);
  if (!pinned) throw new Error("es-git's Cargo.lock names no libgit2-sys from crates.io");
  const [, version, checksum] = pinned;
  const name = `libgit2-sys-${version}`;
  const crate = join(WORK, `${name}.crate`);
  if (!existsSync(crate) || sha256(readFileSync(crate)) !== checksum) {
    const bytes = await download(`https://static.crates.io/crates/libgit2-sys/${name}.crate`);
    if (sha256(bytes) !== checksum) throw new Error(`${name}.crate is not the one es-git's Cargo.lock pins (sha256 ${checksum})`);
    writeFileSync(crate, bytes);
  }
  rmSync(join(WORK, name), { recursive: true, force: true });
  // By a relative name: Git for Windows' tar takes the `C:` of a whole path for a host.
  run('tar', ['-xzf', `${name}.crate`], { cwd: WORK });
  return { dir: join(WORK, name), name };
}

/**
 * libgit2's own delta functions, which Kuraa's thin packs call (es-git.patch, src/thinpack.rs, 0724), declared in
 * libgit2 as thinpack.rs declares them: they are libgit2's insides, not its API, and a libgit2 that changed one would
 * still link, and be called wrongly. Refused here rather than built.
 */
function checkDeltaPrototypes(crate) {
  const header = join(crate.dir, 'libgit2', 'src', 'libgit2', 'delta.h');
  const text = readFileSync(header, 'utf8').replace(/\s+/g, ' ');
  const wanted = [
    'extern int git_delta_index_init( git_delta_index **out, const void *buf, size_t bufsize);',
    'extern void git_delta_index_free(git_delta_index *index);',
    'extern int git_delta_create_from_index( void **out, size_t *out_size, const struct git_delta_index *index, const void *buf, size_t bufsize, size_t max_delta_size);',
  ];
  const missing = wanted.filter((w) => !text.includes(w));
  if (missing.length) throw new Error(`${header} declares libgit2's delta functions otherwise than thinpack.rs calls them: ${missing.join(' ')}`);
  say(`libgit2: ${crate.name}, its delta functions as thin packs call them (0724)`);
}

/**
 * Kuraa's changes to libgit2 (libgit2.patch), made in the crate's copy of it and given es-git's build in its place
 * ([patch.crates-io] in es-git's .cargo/config.toml, which the checkout above resets each build). On every platform
 * (each change is for its own: the C compiler leaves the others out), and pinned with the release (pins.mjs):
 * - one way of comparing paths that ignore case on MSVC (0290). In a repository that ignores case (core.ignorecase,
 *   Windows' default) libgit2 sorts the index with strcasecmp, which it makes the C runtime's _stricmp on MSVC, and
 *   walks the working tree with its own git__strcasecmp. On Windows on Arm the two order a name with a letter beyond
 *   ASCII differently (the runtime's before `a`, libgit2's after `z`), and status then has such a file deleted and new
 *   at once, and a checkout refuses to overwrite it. Made libgit2's own, both.
 * - its fsync on Apple's systems F_FULLFSYNC (0832): plain fsync reaches the drive's cache alone, which writes it
 *   later and in any order, and a power cut could leave a ref naming an object that never reached the disk.
 * - a thin pack that has an object the receiver has too, as a delta of one made from it (1149): refused. libgit2 filled
 *   the object in from the receiver's own, then tried the pack's over and over for good, in new memory each time.
 * A patch that no longer applies (libgit2 changed there) is refused, not built without it.
 */
function libgit2Changes(crate) {
  // Applied as files of no repository (the work folder is in Kuraa's): its paths from the crate's folder.
  run('git', ['apply', '--whitespace=nowarn', LIBGIT2_PATCH], { cwd: crate.dir, env: { ...env, GIT_CEILING_DIRECTORIES: dirname(crate.dir) } });
  appendFileSync(join(SRC, '.cargo', 'config.toml'), `\n[patch.crates-io]\nlibgit2-sys = { path = "${join(WORK, crate.name).replace(/\\/g, '/')}" }\n`);
  say(`libgit2: ${crate.name}, with Kuraa's changes (libgit2.patch: 0290, 0832, 1149)`);
}

// corepack is a .cmd on Windows, which Node starts only through the shell (its arguments here need no quoting).
const viaShell = (cmd) => (platform === 'win32' && cmd === 'corepack' ? { shell: true } : {});
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...viaShell(cmd), ...o });
const read = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...o }).trim();
const option = (name) => {
  const at = argv.indexOf(name);
  return at > 0 ? argv[at + 1] : undefined;
};

const makePatch = option('--make-patch');
if (makePatch) {
  // What the clone's branch adds to the pinned commit; es-git's generated loader and types left out (built).
  const diff = read('git', ['-C', resolve(makePatch), 'diff', esGit.commit, 'HEAD', '--', '.', ':!index.js', ':!index.d.ts']);
  writeFileSync(PATCH, `${diff}\n`);
  say(`es-git.patch made from ${makePatch}`);
  exit(0);
}

// The source, at the pinned commit, with the patch.
if (!existsSync(join(SRC, '.git'))) {
  mkdirSync(WORK, { recursive: true });
  // Cloned beside it and its .git moved in: CI keeps a build's target/ between runs (check.yml), so the folder may be
  // there, holding that alone, and git clones only into a folder that is empty or not there.
  const beside = `${SRC}.clone`;
  rmSync(beside, { recursive: true, force: true });
  run('git', ['clone', '--filter=blob:none', '--no-checkout', esGit.repository, beside]);
  mkdirSync(SRC, { recursive: true });
  renameSync(join(beside, '.git'), join(SRC, '.git'));
  rmSync(beside, { recursive: true, force: true });
}
const pinned = (() => {
  try {
    return read('git', ['-C', SRC, 'cat-file', '-t', esGit.commit], { stdio: ['ignore', 'pipe', 'ignore'] }) === 'commit';
  } catch {
    return false;
  }
})();
// Files as they are, not with Windows' line ends (a runner's git converts them): the patch is made against those.
run('git', ['-C', SRC, 'config', 'core.autocrlf', 'false']);
if (!pinned) run('git', ['-C', SRC, 'fetch', 'origin', esGit.commit]);
run('git', ['-C', SRC, 'checkout', '--force', '--detach', esGit.commit]);
// Left by a build before: the patch's new files, and es-git's generated loader and types.
run('git', ['-C', SRC, 'clean', '-fdq', '--', 'src', 'tests']);
run('git', ['-C', SRC, 'apply', '--whitespace=nowarn', PATCH]);
const crate = await libgit2Crate();
checkDeltaPrototypes(crate);
libgit2Changes(crate);

// Rust as es-git's rust-toolchain.toml says, called directly: on a Mac with Apple silicon, rustup's own
// launcher may be an Intel one, and what it starts then runs as Intel too, which the Command Line Tools'
// linker cannot.
const path = [env.PATH ?? env.Path];
try {
  path.unshift(dirname(read('rustup', ['which', 'cargo'], { cwd: SRC })));
} catch {
  // No rustup: cargo as it is on the PATH.
}
const buildEnv = {
  ...env,
  // (Windows names it Path; Node's env takes either name there, but a copy of it does not.)
  PATH: path.join(delimiter),
  // A Mac's build stripped as Rust does by default is refused by dyld ("mis-aligned LINKEDIT string pool",
  // Xcode 27's tools): left unstripped.
  ...(platform === 'darwin' ? { CARGO_PROFILE_RELEASE_STRIP: 'false' } : {}),
  // zlib-ng is built by cmake, through the cmake crate, which names the Visual Studio generator from the version it
  // finds and knows none after 2022: on a newer one (GitHub's windows-latest has Visual Studio 2026) it panics
  // ("couldn't determine visual studio generator"). Named here from vswhere, as cmake names it, unless set already.
  ...(platform === 'win32' && !env.CMAKE_GENERATOR ? visualStudioGenerator() : {}),
  // es-git links the C runtime statically on x86_64-pc-windows-msvc (its .cargo/config.toml: +crt-static), and zlib-ng,
  // built by cmake, takes CMake's default, the runtime's DLL: the link then fails (__imp__aligned_malloc unresolved).
  // A toolchain file has cmake build it with the static runtime too, as Rust's own C (the cc crate) is.
  ...(platform === 'win32' && !env.CMAKE_TOOLCHAIN_FILE && (option('--target') ?? (arch === 'x64' ? 'x86_64-pc-windows-msvc' : '')) === 'x86_64-pc-windows-msvc' ? staticRuntimeToolchain() : {}),
};
// One PATH: on Windows the environment's own is Path, and a child given both takes either.
for (const k of Object.keys(buildEnv)) if (k !== 'PATH' && k.toUpperCase() === 'PATH') delete buildEnv[k];

const target = option('--target');
if (target?.includes('-apple-ios')) {
  // One iOS version for the C (libgit2, OpenSSL, libssh2: the cc crate takes the SDK's own, else) and the Rust alike,
  // the one the framework says (Info.plist below): a C object built for a newer one than the link asks for wants
  // helpers the older one has not (___chkstk_darwin).
  buildEnv.IPHONEOS_DEPLOYMENT_TARGET = IOS_MIN;
  // Node-API's names left for the app to provide, as napi-build leaves them on a Mac (`-undefined dynamic_lookup`):
  // bare-kit provides them in the app the framework is linked into.
  buildEnv[`CARGO_TARGET_${target.toUpperCase().replace(/-/g, '_')}_RUSTFLAGS`] = ['-C', 'link-arg=-Wl,-undefined,dynamic_lookup'].join(' ');
  // OpenSSL's build takes a `makedepend` it finds (XQuartz puts one in /opt/X11/bin), which fails on the iOS
  // compiler's flags: without one, it has the compiler say what each file depends on.
  buildEnv.PATH = buildEnv.PATH.split(delimiter).filter((d) => !/\/X11\b/.test(d)).join(delimiter);
  // The target's standard library, for the toolchain es-git's rust-toolchain.toml names (a runner has the host's
  // alone). Nothing where it is there already; no rustup: cargo as it is, which says what is missing.
  try {
    run('rustup', ['target', 'add', target], { cwd: SRC, env: buildEnv });
  } catch {
    say(`rustup could not add ${target}: built with the targets the toolchain has`);
  }
}
run('corepack', ['yarn', 'install', '--immutable'], { cwd: SRC, env: buildEnv });
// For iOS, only the library (made a framework below): napi's own build knows no iOS names to copy it by, and the
// loader and types it writes are a Node module's.
// Built from the crates its Cargo.lock names, and no others (as cargo's --locked would, were it not for libgit2-sys):
// a lock cargo had to change, the patch's and the build's crates no longer agreeing, is refused, not built from.
// libgit2-sys is given from a folder of the build's (libgit2Changes: [patch.crates-io]), which cargo writes into the
// lock as a crate of no source and no checksum: those two lines of that one crate are not compared. So no build passes
// cargo --locked, which refuses that change too (the iOS build did, once libgit2.patch was applied on every platform:
// 0832): the comparison below stands for it.
const lockAsBuilt = (text) => text.split('\n\n').map((block) => (/^\[\[package\]\]\nname = "libgit2-sys"\n/.test(block) ? block.split('\n').filter((l) => !/^(source|checksum) = /.test(l)).join('\n') : block)).join('\n\n');
const locked = lockAsBuilt(readFileSync(join(SRC, 'Cargo.lock'), 'utf8'));
if (target?.includes('-apple-ios')) run('cargo', ['build', '--release', '--target', target], { cwd: SRC, env: buildEnv });
else run('corepack', ['yarn', 'build', ...(target ? ['--target', target] : [])], { cwd: SRC, env: buildEnv });
if (lockAsBuilt(readFileSync(join(SRC, 'Cargo.lock'), 'utf8')) !== locked) throw new Error("es-git's Cargo.lock changed as it was built: es-git.patch's Cargo.lock is not the one its crates need");

mkdirSync(NATIVE, { recursive: true });
if (target?.includes('-apple-ios')) {
  // On iOS, Bare loads no native module from disk: native code is linked into the app ahead of time and named
  // by `linked:` specifiers, `<name>.framework/<name>` on Apple's systems (bare-kit). So each iOS target's library
  // is made a framework of its own (native/ios/<target>/es-git.framework), and --xcframework makes the device's and
  // the simulator's one es-git.xcframework for the app to link (needs Xcode's iOS SDK).
  const fw = join(NATIVE, 'ios', target, 'es-git.framework');
  rmSync(fw, { recursive: true, force: true });
  mkdirSync(fw, { recursive: true });
  copyFileSync(join(SRC, 'target', target, 'release', 'libes_git.dylib'), join(fw, 'es-git'));
  // And as Bare's linker takes an addon package's build (prebuilds/<host>/<name>.bare): it makes the framework an iOS app
  // links, as every other addon's (0275).
  const host = { 'aarch64-apple-ios': 'ios-arm64', 'aarch64-apple-ios-sim': 'ios-arm64-simulator', 'x86_64-apple-ios': 'ios-x64-simulator' }[target];
  if (host) {
    mkdirSync(join(PKG, 'prebuilds', host), { recursive: true });
    copyFileSync(join(SRC, 'target', target, 'release', 'libes_git.dylib'), join(PKG, 'prebuilds', host, 'kuraa-writer__git-native.bare'));
    // Its licences, as a computer's build has them (0281): the iPhone app carries them (apps/ios/build.mjs, 0965).
    writeFileSync(join(NATIVE, `es-git.${host}.LICENSES.txt`), licences(SRC, buildEnv, target));
  }
  run('install_name_tool', ['-id', '@rpath/es-git.framework/es-git', join(fw, 'es-git')]);
  writeFileSync(join(fw, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>es-git</string>
  <key>CFBundleIdentifier</key><string>org.kuraa.es-git</string>
  <key>CFBundleName</key><string>es-git</string>
  <key>CFBundlePackageType</key><string>FMWK</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>MinimumOSVersion</key><string>${IOS_MIN}</string>
</dict>
</plist>
`);
  say(`built ${fw}`);
} else {
  const built = readdirSync(SRC).filter((f) => f.startsWith('es-git.') && f.endsWith('.node'));
  for (const f of built) {
    copyFileSync(join(SRC, f), join(NATIVE, f));
    // And where Bare looks for the package's addon (prebuilds/<platform>-<arch>/kuraa-writer__git-native, 0266): so Bare's
    // packer knows it, and a bundle, a worker's too, may load it.
    const host = f.slice('es-git.'.length, -'.node'.length).replace(/-(gnu|musl|msvc|eabihf)$/, '');
    mkdirSync(join(PKG, 'prebuilds', host), { recursive: true });
    copyFileSync(join(SRC, f), join(PKG, 'prebuilds', host, 'kuraa-writer__git-native.node'));
    writeFileSync(join(NATIVE, `es-git.${host}.LICENSES.txt`), licences(SRC, buildEnv, target));
  }
  say(`built ${built.join(', ')} → ${NATIVE}, and prebuilds/ for Bare`);
}
if (argv.includes('--xcframework')) {
  const frameworks = existsSync(join(NATIVE, 'ios')) ? readdirSync(join(NATIVE, 'ios')).map((t) => join(NATIVE, 'ios', t, 'es-git.framework')).filter((f) => existsSync(f)) : [];
  const out = join(NATIVE, 'es-git.xcframework');
  rmSync(out, { recursive: true, force: true });
  run('xcodebuild', ['-create-xcframework', ...frameworks.flatMap((f) => ['-framework', f]), '-output', out]);
  say(`made ${out} of ${frameworks.length} framework(s)`);
}

// The types as es-git generates them, for the host to type-check against without a build of its own.
// Only from napi's own build (not an iOS one: cargo alone writes none, and the checkout's are es-git's own).
const types = join(PKG, 'src', 'es-git.d.ts');
const before = existsSync(types) ? readFileSync(types, 'utf8') : '';
const now = !target?.includes('-apple-ios') && existsSync(join(SRC, 'index.d.ts')) ? readFileSync(join(SRC, 'index.d.ts'), 'utf8') : before;
if (before !== now) {
  writeFileSync(types, now);
  say('src/es-git.d.ts changed: commit it with the patch');
}
say(`for ${platform}-${arch}${target ? ` (${target})` : ''}: done`);
