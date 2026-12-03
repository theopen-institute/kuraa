// Whether sources.json pins a published libgit2 for this checkout's es-git (its commit and es-git.patch) and this
// computer's platform: what carry.mjs would carry. For CI (tauri.yml): where none is, it builds es-git and stages that
// build in its place (KURAA_GIT_NATIVE_LOCAL=1), so the desktop app's tests run before a pin, as they could not while
// 0288 waited for one. A release carries the pin alone (release.yml), never a build of CI's.
//
//   node packages/git-native/build/pinned.mjs   → `pinned=true` or `pinned=false` (for $GITHUB_OUTPUT), and why on stderr
import { arch, platform, stderr, stdout } from 'node:process';
import { builtFrom, readSources } from './pins.mjs';

const { release } = readSources();
const p = `${platform}-${arch}`;
const now = builtFrom();
const why = !release?.platforms
  ? `none pinned (${release?.tag ?? 'no release named'})`
  : release.commit !== now.commit || release.patch !== now.patch
    ? `${release.tag} was built from another es-git commit or es-git.patch than this checkout's`
    : !release.platforms[p]
      ? `${release.tag} has none for ${p}`
      : null;
stderr.write(`pinned: ${why ? `no: ${why}` : `${release.tag} for ${p}`}\n`);
stdout.write(`pinned=${why ? 'false' : 'true'}\n`);
