// @kuraa-writer/component-test built to be published (0196, step 11): its API and its command in dist/, with Kuraa's own host
// built into them (as the server's release bundles it: dev/scripts/build-server.mjs), so that a component's author tests
// against a real host without Kuraa's repository. Left out of it, and named in its package.json:
//
// - what the host shares with components (the contracts, ProseMirror's own): peers, the author's own copies, one of
//   each, which the host's resolve hook gives the component too (shared-hook.mjs, beside the bundle);
// - the host's native addons, Hyperswarm's and the policy base's (0504: RocksDB and the rest, through autobase), as
//   dev/scripts/native-addons.mjs lists them for the server and the app: dependencies, which npm installs for the author's
//   platform;
// - TypeScript, which the check reads a component's sources with (0403, step 6): a dependency, as large as the rest.
//
// libgit2, the host's only git (0346), is carried beside the bundle where a shipped host has it (native/<platform>-<arch>/
// es-git.node, as core/git-native/build/carry.mjs puts it for the app and the server): this computer's, the one this
// checkout's host uses; in the kit a release carries (KURAA_KIT_RELEASE=1, pnpm kits --release: 0928), each platform's
// from the pinned libgit2 release, fetched and checked as the server's build does, as its authors build on any of them.
//
// The host's own files read at run time (its font for what it draws into PDFs) are beside the bundle, as in the app.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arch, env, platform, stdout } from 'node:process';
import { carryGitNative } from '../../../core/git-native/build/carry.mjs';
import { PLATFORMS } from '../../../core/git-native/build/pins.mjs';
import { NODE_BANNER, sharedExternal } from '../../scripts/host-shared.mjs';
import { NATIVE } from '../../scripts/native-addons.mjs';

const HERE = import.meta.dirname;
const ROOT = resolve(HERE, '../../..');

rmSync(join(HERE, 'dist'), { recursive: true, force: true });
mkdirSync(join(HERE, 'dist'), { recursive: true });
const common = { absWorkingDir: HERE, bundle: true, platform: 'node', target: 'node24', format: 'esm', banner: { js: NODE_BANNER }, logLevel: 'warning' };
// One module, not split: the host's modules start in the order they do from source (split into chunks, the links'
// kinds registered themselves before the list they go in was there).
// What the host shares left out by exact name (a module of a shared package that is not itself shared, built in).
// The check starts a component's page part with the fakes (0426 §3), built in here, and gives its page module the
// author's page-kit, the fakes' own: a peer, as the other kits.
await build({ ...common, entryPoints: { index: 'src/index.ts' }, outdir: 'dist', external: [...NATIVE, 'typescript', '@kuraa-writer/page-kit'], plugins: [sharedExternal] });
// The command, using that module beside it.
await build({ ...common, entryPoints: { cli: 'src/cli.ts' }, outdir: 'dist', external: ['./index.js'] });
// The fakes (0417 §12), for an author's tests in Node or a page-like environment: no host in them and nothing of Node's,
// @kuraa-writer/component-fakes built in, every package it imports the author's own (the kits, ProseMirror: peers).
await build({ absWorkingDir: HERE, bundle: true, platform: 'neutral', target: 'es2023', format: 'esm', logLevel: 'warning', entryPoints: { fakes: 'src/fakes.ts' }, outdir: 'dist', external: ['@kuraa-writer/feature-kit', '@kuraa-writer/feature-kit/*', ...['host', 'page', 'platform', 'theme', 'language', 'format', 'prosemirror'].map((k) => `@kuraa-writer/${k}-kit`), 'prosemirror-*'] });
cpSync(join(ROOT, 'core/host/src/shared-hook.mjs'), join(HERE, 'dist/shared-hook.mjs'));
// What pnpm compat knows of Kuraa's packages with points, as this release has it: the check holds a component's own points
// to the version published (1000).
cpSync(join(ROOT, 'contracts/compat/declarations/kits.json'), join(HERE, 'dist/compat-kits.json'));
// libgit2: for a release, every platform's, pinned (carryGitNative refuses where none is: 0408); else this computer's,
// as the host finds it in the checkout (core/git-native/src/index.ts, libgitPath).
const platformArch = `${platform}-${arch}`;
const libgitDir = join(ROOT, 'core/git-native/native');
const libgit = env.KURAA_KIT_RELEASE !== '1' && existsSync(libgitDir) && readdirSync(libgitDir).find((f) => (f === `es-git.${platformArch}.node` || f.startsWith(`es-git.${platformArch}-`)) && f.endsWith('.node'));
if (env.KURAA_KIT_RELEASE === '1') {
  await carryGitNative(join(HERE, 'dist'), PLATFORMS, (m) => stdout.write(`component-test: ${m}\n`));
} else if (libgit) {
  mkdirSync(join(HERE, 'dist/native', platformArch), { recursive: true });
  cpSync(join(libgitDir, libgit), join(HERE, 'dist/native', platformArch, 'es-git.node'));
}
