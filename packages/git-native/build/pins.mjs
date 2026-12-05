// What release.mjs publishes and carry.mjs takes: libgit2's release of Kuraa's own (sources.json's `release`), its
// platforms and files, and what it was built from.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const HERE = import.meta.dirname;
export const SOURCES = join(HERE, 'sources.json');
const PATCH = join(HERE, 'es-git.patch');

export const readSources = () => JSON.parse(readFileSync(SOURCES, 'utf8'));
/** The platforms the desktop app and the server are released for (stage.mjs, build-server.mjs), as Node names them. */
export const PLATFORMS = ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64'];
/** Each platform's files, as a host carries them: native/<platform>/es-git.node, its licences beside it. */
export const FILES = ['es-git.node', 'LICENSES.txt'];
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** What es-git is built from here: sources.json's commit, and the patch's checksum (its bytes as committed: .gitattributes keeps them). */
export const builtFrom = () => ({ commit: readSources().esGit.commit, patch: sha256(readFileSync(PATCH)) });
/**
 * Why `sources` (sources.json's contents) pins no published libgit2 for each of `platforms`, built from es-git as
 * `sources` says and from the es-git.patch whose checksum is `patch`: none pinned, built from another commit or
 * patch, or none for a platform. Null when it does. The host's only git (0346): a release is not made without it.
 */
export function unpinned(sources, patch, platforms = PLATFORMS) {
  const { esGit, release } = sources;
  if (!release?.platforms) return `none pinned (${release?.tag ?? 'no release named'})`;
  if (release.commit !== esGit.commit || release.patch !== patch) return `${release.tag} was built from another es-git commit or es-git.patch than this one`;
  const missing = platforms.filter((p) => !release.platforms[p]);
  return missing.length ? `${release.tag} has none for ${missing.join(', ')}` : null;
}
/** What to do about it, said where a build or a release stops for it. */
export const PIN_HOW = 'publish a release of it (the "Dependency: libgit2" workflow, with a new release.tag in packages/git-native/build/sources.json), then pin it (node packages/git-native/build/release.mjs --pin)';
/** A file's name in the release. */
export const published = (p, f) => `es-git-${p}-${f}.br`;
export const releaseUrl = (tag, name) => `https://github.com/theopen-institute/kuraa/releases/download/${tag}/${name}`;
