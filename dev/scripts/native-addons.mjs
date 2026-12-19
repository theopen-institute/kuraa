// The host's native addons a build carries in native/<platform>-<arch>/ beside its bundle (0280), each found as the host
// finds it: Hyperswarm's (through hyperdht), and the sealed packs' logs' (0757: RocksDB, file locks and bitfields,
// through corestore's hypercores, the host's only way to them since Autobase went, 0903). quickbit-native and simdle-native are tried and done without (in JavaScript) where they are not there,
// small enough to carry all the same. Used by build-server.mjs and the desktop app's stage.mjs.
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');

/** Each addon's package, and the packages it is found through, from the host's. */
const THROUGH = {
  'sodium-native': ['hyperdht'],
  'udx-native': ['hyperdht'],
  'rocksdb-native': ['corestore', 'hypercore', 'hypercore-storage'],
  'fs-native-extensions': ['corestore', 'hypercore', 'hypercore-storage', 'device-file'],
  'quickbit-native': ['corestore', 'hypercore', 'quickbit-universal'],
  'simdle-native': ['corestore', 'hypercore', 'quickbit-universal', 'simdle-universal'],
};

export const NATIVE = Object.keys(THROUGH);

/** Where a package is, looked for as Node looks for it from `from` (some export no package.json to resolve). */
function packageFrom(from, pkg) {
  const dir = from.resolve.paths(pkg).map((p) => join(p, pkg)).find((d) => existsSync(join(d, 'package.json')));
  if (!dir) throw new Error(`${pkg} is not installed where the host finds it`);
  // Where pnpm keeps it, whose node_modules hold what it uses.
  return realpathSync(dir);
}

/** Where a native package is, as the host finds it. */
export function nativePackageDir(pkg) {
  let dir = join(ROOT, 'core/host');
  for (const step of [...THROUGH[pkg], pkg]) dir = packageFrom(createRequire(join(dir, 'package.json')), step);
  return dir;
}

/** The esbuild filter for an addon's binding.js, its package's name the first group. */
export const BINDING = new RegExp(`[\\\\/](${NATIVE.join('|')})[\\\\/]binding\\.js$`);
