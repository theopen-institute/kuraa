// The pinned libgit2 for this computer, put where a build of this checkout's goes (build-es-git.mjs): native/
// es-git.<platform>-<arch>.node with its licences beside it, and prebuilds/<platform>-<arch>/kuraa__git-native.node, the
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
import { builtFrom, published, readSources } from './pins.mjs';

const PKG = join(import.meta.dirname, '..');
const p = `${platform}-${arch}`;

try {
  await usePin();
} catch (e) {
  if (!argv.includes('--quiet-fail')) throw e;
  stdout.write(`${e.message}\n  The host needs libgit2: run node packages/git-native/build/use-pin.mjs again, or build it (build-es-git.mjs).\n`);
}

async function usePin() {
  const { release } = readSources();
  const now = builtFrom();
  const files = release?.platforms?.[p];
  if (!files) throw new Error(`use-pin: ${release?.tag ?? 'no release'} pins no libgit2 for ${p}: build es-git (build-es-git.mjs)`);
  if (release.commit !== now.commit || release.patch !== now.patch) {
    throw new Error(`use-pin: ${release.tag} was built from another es-git commit or es-git.patch than this checkout's: build es-git (build-es-git.mjs)`);
  }

  const module = await fetched(release.tag, published(p, 'es-git.node'), files['es-git.node']);
  const licences = await fetched(release.tag, published(p, 'LICENSES.txt'), files['LICENSES.txt']);
  mkdirSync(join(PKG, 'native'), { recursive: true });
  writeFileSync(join(PKG, 'native', `es-git.${p}.node`), module);
  writeFileSync(join(PKG, 'native', `es-git.${p}.LICENSES.txt`), licences);
  mkdirSync(join(PKG, 'prebuilds', p), { recursive: true });
  writeFileSync(join(PKG, 'prebuilds', p, 'kuraa__git-native.node'), module);
  stdout.write(`use-pin: ${release.tag} for ${p} → native/ and prebuilds/\n`);
}
