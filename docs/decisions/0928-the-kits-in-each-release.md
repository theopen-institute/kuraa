---
status: done
area: components
changes: [0926]
---
# 0928 · The kits in each release

**Status: decided by the owner (2026-12-19); built.** Told that `pnpm kits` (0926) still needed a clone of Kuraa, and
that an author's `package.json` would name files on their own disk, the owner: *"attach the kits to each release"*.

## Decided

1. **Each release carries the kits.** The release's `kits` job checks out its tag, packs every package an author
   installs with `pnpm kits --release <tag>` and adds them to the draft: the 32 packages' files, `kits.json` (the
   commit, the tag, each package's version) and `kits.txt` (each file's address in the release, a line each). Publish
   waits for it, as a published release takes no file: a release is not published without its kits. *Built.*
2. **`pnpm kits --release <tag>` packs only that tag, unchanged**: it refuses a checkout that is another commit or has
   changes not committed. *Built.*
3. **component-test carries every platform's libgit2** where a release packs it, the pinned builds fetched and checked
   as the server's build does (`carryGitNative`), so its test host uses the git the app uses on whichever computer an
   author builds (about 21 MB packed). Packed for oneself, it carries this computer's, as before. *Built.*
4. **An author installs from the release**: `npm install --save-dev $(curl -fsSL
   https://github.com/theopen-institute/kuraa/releases/download/<tag>/kits.txt)`. Their `package.json` then names each
   kit by its address in the release, so a collaborator or their CI installs the same with no clone of Kuraa. Before
   the first release that carries them, and for a commit between releases, `pnpm kits --out <folder>` from a clone, as
   0926 has it. *Built.*

## What is still npm's

A registry that tools watch for a newer version (Renovate, Dependabot, `npm outdated`): an author learns of new kits
from Kuraa's releases. Publishing to npm stays the owner's to decide (0196 step 3).
