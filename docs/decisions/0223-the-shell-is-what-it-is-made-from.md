---
status: done
area: components
---
# 0223 · The shell is what it is made from

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0226](0226-what-the-audit-found-next.md), [0852](0852-a-releases-files-named-one-way.md) and [1049](1049-the-signer-is-the-shells.md).
<!-- /made -->

Interprets [0145](0145-code-only-updates.md) (code-only updates): which files the shell's fingerprint
takes in.

**Status: built.** The owner, updating from 0.18.0 to 0.19.1, saw a 47 MB download where the release's
code alone was 7.7 MB. Nothing was broken: the code was made for a shell whose fingerprint was not
0.18.0's. But no release since 0145 was built could be taken as code alone. Every release's fingerprint
differed from the one before:

| Release | What in the fingerprint changed | The shell itself? |
|---|---|---|
| 0.15.0 | `packages/client/src/shell.ts`, `apps/web/src/shell.ts` (signing in from a browser) | no |
| 0.16.0 | the same two (pairing codes, approving a server) | no |
| 0.17.0 | `src-tauri/src/shell.rs` (Open in Zotero) | yes |
| 0.18.0 | `stage.mjs` (the host's `assets/`, staged beside it) | no: that is the code |
| 0.19.1 | `stage.mjs` (the host's new layout), `src/host.ts` (flags, the Components folder), `FolderPurpose` | no |

0145 took in "the code's side of each edge with the shell" (`src/host.ts`, the client's `shell.ts`)
and the scripts that stage the app, to be sure that new code never ran on a shell it did not fit. But
those files are code, and change in most releases.

## The rule

**The fingerprint takes in what the shell is made from, and nothing of the code.** That is still
sound. If two shells are made from the same things, they are the same shell. And the release that
publishes the code alone also carries that code whole, on that very shell. So a copy that takes the
code alone runs a shell and code the release itself shipped together and started (the release's
smoke test, 0136), never a mix nobody ran. When the code's side of an edge changes and the shell's
does not, then either they still fit, or the release's own app is broken too, which code-only updates
neither cause nor hide.

What the shell is made from, as the fingerprint now takes it in:

- **its sources**: what git has in `src-tauri/` and `linux/`, the scripts that make the app from them
  (`build.mjs`, `package-mac.mjs`) and the fingerprint's own script (*narrowed by
  [0271](0271-onnx-runtime-fetched-with-kokoro.md): not `src-tauri/`'s tests and their fixtures, nor `linux/`, the
  container Linux is tested in; `package-mac.mjs` a Mac's alone*);
- **what it carries, built**: `build/` (its pages and the bridges put in its windows);
- **what it carries, fetched**: the Node program, and **everything staged that is not the code**
  (git, the native addons, and anything else put in `staged/` later: what is left out is the code,
  as `code-package.mjs` defines it, the host folder but its native addons). *Since
  [0280](0280-a-smaller-code-update-and-a-steadier-shell.md) the native addons are the code's: the host folder whole.*

Left out now: `src/host.ts`, `packages/client/src/shell.ts`, `apps/web/src/shell.ts`, and the scripts
whose parts of the shell are each hashed as made: `stage.mjs`, `fetch-node.mjs`, `fetch-git.mjs`,
`build-node.mjs`. The rule from 0145 still holds: take in more than may matter, never less. Anything
the shell is made from that is not in the list above must be added to it.

The next release is still a whole-app update for everyone, since its shell (`shell-fingerprint.mjs`
among its sources) is new. After that, a release that changes nothing the shell is made from is code
alone.

## Saying it at each release

So that a whole-app update is never again a surprise, each release now says, for each platform, whether
copies of the last release can take its code alone, and if not, which files in the shell changed:

- beside its code, each release publishes what the fingerprint took in, each file with its sha256
  (`Kuraa-<version>-code-<target>.shell.json`, made by `code-package.mjs`; nothing installed reads it);
- `scripts/shell-changes.mjs [target]` compares this build's shell with the shell of the last
  release's code (its `latest.json`), and names the files that differ from that release's list (many
  in one folder counted, not named). In the Release workflow it runs after each build, and the result
  goes to the run's summary and a notice; it never fails the release. Locally, once the app is staged
  (`pnpm --filter @kuraa/tauri gather`), `pnpm --filter @kuraa/tauri shell-changes` says the same for
  this computer's platform before a release is tagged.

A release from before this one published no list, so what changed since then cannot be said by file,
only that the shell changed.

## Where it is

- `apps/tauri/scripts/shell-fingerprint.mjs`: `SOURCES` narrowed; everything staged but the code;
  `--files` lists what it takes in.
- `apps/tauri/scripts/code-package.mjs`: the `.shell.json` beside the code.
- `apps/tauri/scripts/shell-changes.mjs`, and its step in `.github/workflows/release.yml`.

## Tests

`code-update.test.ts`: the fingerprint is unchanged by the code, the code's side of its edges
(`host.ts`, both `shell.ts`), how the code is staged (`stage.mjs`, a new folder in the host's), and the
version; it changes with each thing the shell is made from (`build.mjs`, a new folder staged beside
the code among them). The report says code alone when the shells match, names what changed, added
and went, counts many files by folder, and says what it cannot tell.
