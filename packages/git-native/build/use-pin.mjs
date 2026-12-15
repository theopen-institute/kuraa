// The pinned libgit2 for this computer, put where a build of this checkout's goes (build-es-git.mjs): native/
// es-git.<platform>-<arch>.node with its licences beside it, and prebuilds/<platform>-<arch>/kuraa-writer__git-native.node, the
// same bytes, where Bare finds the package's addon. For CI (check.yml, 0337): the tests try the bytes a release carries
// (carry.mjs), fetched and checked against sources.json, with no Rust build. Where no pin is this checkout's (pinned.mjs
// says why: none pinned, another es-git or es-git.patch, none for this platform), it fails: build es-git instead.
//
//   node packages/git-native/build/use-pin.mjs
//   node packages/git-native/build/use-pin.mjs --quiet-fail   as pnpm install runs it (0346): libgit2 is the host's git,
//                                                              so every checkout has it; offline or unpinned, say so and go on
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arch, argv, platform, stdout } from 'node:process';
import { fetched } from './carry.mjs';
import { builtFrom, published, readSources, unpinned } from './pins.mjs';

const PKG = join(import.meta.dirname, '..');
const p = `${platform}-${arch}`;

try {
  await usePin();
} catch (e) {
  if (!argv.includes('--quiet-fail')) throw e;
  stdout.write(`${e.message}\n  The host needs libgit2: run node packages/git-native/build/use-pin.mjs again, or build it (build-es-git.mjs).\n`);
}

async function usePin() {
  const sources = readSources();
  // A pin built before libgit2.patch was as it is (0832) is this computer's all the same, said: CI and a release
  // build or carry only one built with it.
  const why = unpinned(sources, builtFrom(), [p], { libgit2: false });
  if (why) throw new Error(`use-pin: no libgit2 for ${p}: ${why}. Build es-git (build-es-git.mjs)`);
  const older = unpinned(sources, builtFrom(), [p]);
  if (older) stdout.write(`use-pin: ${older}: taken here all the same, as a release will not be (build-es-git.mjs builds it with it)\n`);
  const { release } = sources;
  const files = release.platforms[p];

  const module = await fetched(release.tag, published(p, 'es-git.node'), files['es-git.node']);
  const licences = await fetched(release.tag, published(p, 'LICENSES.txt'), files['LICENSES.txt']);
  mkdirSync(join(PKG, 'native'), { recursive: true });
  writeFileSync(join(PKG, 'native', `es-git.${p}.node`), module);
  writeFileSync(join(PKG, 'native', `es-git.${p}.LICENSES.txt`), licences);
  mkdirSync(join(PKG, 'prebuilds', p), { recursive: true });
  writeFileSync(join(PKG, 'prebuilds', p, 'kuraa-writer__git-native.node'), module);
  stdout.write(`use-pin: ${release.tag} for ${p} → native/ and prebuilds/\n`);
}
