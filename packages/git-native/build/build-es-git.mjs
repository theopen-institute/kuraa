// Builds the libgit2 the host may ask in place of the git program (0221, step 3): es-git (toss/es-git, MIT, a
// Node-API binding of libgit2 through git2-rs), at the commit sources.json pins, with Kuraa's additions in
// es-git.patch (the object database, packs built and taken in, ref transactions, a commit's parents, ancestry;
// offered upstream).
//
//   node packages/git-native/build/build-es-git.mjs [--target <rust triple>]
//     → packages/git-native/native/es-git.<platform>-<arch>[-abi].node, and src/es-git.d.ts as it generates it
//
// Needs Rust (rustup: es-git's rust-toolchain.toml picks the version), corepack (Yarn 4, es-git's), and a C
// compiler: libgit2 and OpenSSL are built from source, about a minute. The work folder (KURAA_ES_GIT_WORK, else
// build/work) is kept, and a build again is quicker.
//
// The patch is made again from a working clone of es-git whose branch has Kuraa's additions on the pinned commit:
//   node packages/git-native/build/build-es-git.mjs --make-patch <clone>
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { argv, arch, env, exit, platform, stdout } from 'node:process';

const HERE = import.meta.dirname;
const PKG = resolve(HERE, '..');
const { esGit } = JSON.parse(readFileSync(join(HERE, 'sources.json'), 'utf8'));
const WORK = resolve(env.KURAA_ES_GIT_WORK ?? join(HERE, 'work'));
const SRC = join(WORK, 'es-git');
const PATCH = join(HERE, 'es-git.patch');
const NATIVE = join(PKG, 'native');

const say = (m) => stdout.write(`build-es-git: ${m}\n`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });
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
  run('git', ['clone', '--filter=blob:none', '--no-checkout', esGit.repository, SRC]);
}
const pinned = (() => {
  try {
    return read('git', ['-C', SRC, 'cat-file', '-t', esGit.commit], { stdio: ['ignore', 'pipe', 'ignore'] }) === 'commit';
  } catch {
    return false;
  }
})();
if (!pinned) run('git', ['-C', SRC, 'fetch', 'origin', esGit.commit]);
run('git', ['-C', SRC, 'checkout', '--force', '--detach', esGit.commit]);
// Left by a build before: the patch's new files, and es-git's generated loader and types.
run('git', ['-C', SRC, 'clean', '-fdq', '--', 'src', 'tests']);
run('git', ['-C', SRC, 'apply', '--whitespace=nowarn', PATCH]);

// Rust as es-git's rust-toolchain.toml says, called directly: on a Mac with Apple silicon, rustup's own
// launcher may be an Intel one, and what it starts then runs as Intel too, which the Command Line Tools'
// linker cannot.
const path = [env.PATH];
try {
  path.unshift(dirname(read('rustup', ['which', 'cargo'], { cwd: SRC })));
} catch {
  // No rustup: cargo as it is on the PATH.
}
const buildEnv = {
  ...env,
  PATH: path.join(':'),
  // A Mac's build stripped as Rust does by default is refused by dyld ("mis-aligned LINKEDIT string pool",
  // Xcode 27's tools): left unstripped.
  ...(platform === 'darwin' ? { CARGO_PROFILE_RELEASE_STRIP: 'false' } : {}),
};

run('corepack', ['yarn', 'install', '--immutable'], { cwd: SRC, env: buildEnv });
const target = option('--target');
run('corepack', ['yarn', 'build', ...(target ? ['--target', target] : [])], { cwd: SRC, env: buildEnv });

mkdirSync(NATIVE, { recursive: true });
const built = readdirSync(SRC).filter((f) => f.startsWith('es-git.') && f.endsWith('.node'));
for (const f of built) copyFileSync(join(SRC, f), join(NATIVE, f));
say(`built ${built.join(', ')} → ${NATIVE}`);

// The types as es-git generates them, for the host to type-check against without a build of its own.
const types = join(PKG, 'src', 'es-git.d.ts');
const before = existsSync(types) ? readFileSync(types, 'utf8') : '';
const now = readFileSync(join(SRC, 'index.d.ts'), 'utf8');
if (before !== now) {
  writeFileSync(types, now);
  say('src/es-git.d.ts changed: commit it with the patch');
}
say(`for ${platform}-${arch}${target ? ` (${target})` : ''}: done`);
